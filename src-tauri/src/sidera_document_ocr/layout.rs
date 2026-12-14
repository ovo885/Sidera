use super::SideraDocumentOcrSpanInput as Span;

fn center_y(span: &Span) -> f64 {
    span.rect.y + span.rect.height / 2.0
}

fn text_rows(mut spans: Vec<Span>) -> Vec<Vec<Span>> {
    spans.sort_by(|a, b| center_y(a).total_cmp(&center_y(b)));
    let mut rows: Vec<Vec<Span>> = Vec::new();
    for span in spans {
        if let Some(row) = rows.last_mut() {
            let first = &row[0];
            if center_y(&span) - center_y(first) <= 0.5 * span.rect.height.min(first.rect.height) {
                row.push(span);
                continue;
            }
        }
        rows.push(vec![span]);
    }
    for row in &mut rows {
        row.sort_by(|a, b| a.rect.x.total_cmp(&b.rect.x));
    }
    rows
}

fn has_prose(span: &Span) -> bool {
    span.rect.width >= 0.10 && span.text.chars().filter(|c| c.is_alphabetic()).take(5).count() == 5
}

// Require a continuous blank gutter through overlapping runs of prose. Numeric
// tables and lines spanning the page retain their original row and cell order.
fn column_gutter(block: &[Span]) -> Option<f64> {
    if block.len() < 6 {
        return None;
    }
    let mut by_x: Vec<_> = block.iter().collect();
    by_x.sort_by(|a, b| a.rect.x.total_cmp(&b.rect.x));
    let mut right_edge = by_x[0].rect.x + by_x[0].rect.width;
    let mut best = None;
    let mut widest = 0.0;
    for (index, span) in by_x.iter().enumerate().skip(1) {
        let gap = span.rect.x - right_edge;
        let midpoint = right_edge + gap / 2.0;
        if gap >= 0.025 && gap > widest && (0.25..=0.75).contains(&midpoint) {
            let extent = |column: &[&Span]| {
                let mut count = 0;
                let (mut top, mut bottom) = (1.0_f64, 0.0_f64);
                for line in column.iter().filter(|line| has_prose(line)) {
                    count += 1;
                    top = top.min(center_y(line));
                    bottom = bottom.max(center_y(line));
                }
                (count, top, bottom)
            };
            let (left_count, left_top, left_bottom) = extent(&by_x[..index]);
            let (right_count, right_top, right_bottom) = extent(&by_x[index..]);
            let overlap = left_bottom.min(right_bottom) - left_top.max(right_top);
            let shorter = (left_bottom - left_top).min(right_bottom - right_top);
            if left_count >= 3 && right_count >= 3 && overlap > 0.0 && overlap >= shorter / 2.0 {
                widest = gap;
                best = Some(midpoint);
            }
        }
        right_edge = right_edge.max(span.rect.x + span.rect.width);
    }
    best
}

fn append_block(output: &mut Vec<Span>, block: &mut Vec<Span>) {
    if let Some(gutter) = column_gutter(block) {
        // Stable partition preserves the order within each column and moves the
        // original rectangle, text and confidence together before offsets are assigned.
        block.sort_by_key(|span| span.rect.x >= gutter);
    }
    output.append(block);
}

pub(super) fn reading_order(spans: Vec<Span>) -> Vec<Span> {
    let mut output = Vec::with_capacity(spans.len());
    let mut block = Vec::new();
    let mut previous_bottom = 0.0;
    let mut previous_height = 0.0_f64;
    for mut row in text_rows(spans) {
        let top = row.iter().map(|span| span.rect.y).fold(1.0_f64, f64::min);
        let height = row.iter().map(|span| span.rect.height).fold(0.0_f64, f64::max);
        let separator = row.len() > 2 || row.iter().any(|span| span.rect.width >= 0.60)
            || (row.len() == 2 && row.iter().any(|span| !has_prose(span)));
        if separator || top - previous_bottom > 2.0 * height.max(previous_height) {
            append_block(&mut output, &mut block);
        }
        previous_bottom = row.iter().map(|span| span.rect.y + span.rect.height).fold(top, f64::max);
        previous_height = height;
        if separator {
            output.append(&mut row);
        } else {
            block.append(&mut row);
        }
    }
    append_block(&mut output, &mut block);
    output
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sidera_document_ocr::SideraDocumentEvidenceRect;

    fn line(text: &str, x: f64, y: f64, width: f64) -> Span {
        Span {
            text: text.into(),
            rect: SideraDocumentEvidenceRect { x, y, width, height: 0.016 },
            confidence: 0.97,
        }
    }

    #[test]
    fn staggered_columns_preserve_rectangles_headings_and_footer() {
        let heading = line("Page heading", 0.1, 0.06, 0.8);
        let footer = line("Page footer", 0.1, 0.70, 0.32);
        let left = [0.22, 0.25, 0.28, 0.31].map(|y| line("左栏实验原文", 0.08, y, 0.27));
        let right = [0.23, 0.26, 0.29].map(|y| line("Right column", 0.49, y, 0.36));
        let mut input = vec![footer.clone()];
        input.extend(right.iter().rev().cloned());
        input.extend(left.iter().rev().cloned());
        input.push(heading.clone());
        let expected: Vec<_> = [heading].into_iter().chain(left).chain(right).chain([footer]).collect();
        assert_eq!(reading_order(input), expected);
    }

    #[test]
    fn table_values_stay_with_their_row_and_a_spanning_heading_splits_columns() {
        let mut input = Vec::new();
        for (label, value, y) in [("训练集样本数", "100", 0.1), ("验证集样本数", "40", 0.13), ("推理平均耗时", "12.5 ms", 0.16)] {
            input.extend([line(label, 0.08, y, 0.32), line(value, 0.55, y, 0.18)]);
        }
        let mut expected = input.clone();
        for (section, y) in [("Methods", 0.20), ("Results", 0.32)] {
            let title = line(section, 0.08, y, 0.80);
            expected.push(title.clone());
            input.push(title);
            let left = [0.025, 0.05, 0.075].map(|dy| line("Left paragraph", 0.08, y + dy, 0.33));
            let right = [0.025, 0.05, 0.075].map(|dy| line("Right paragraph", 0.52, y + dy, 0.34));
            for (a, b) in left.iter().zip(&right) {
                input.extend([b.clone(), a.clone()]);
            }
            expected.extend(left);
            expected.extend(right);
        }
        assert_eq!(reading_order(input), expected);
    }
}
