import type { DocumentEvidenceAnchor, DocumentPageRect, DocumentPageText } from "./documentReaderContract";

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function computeOcrSelectionRects(
  pageText: Pick<DocumentPageText, "spans">,
  startOffsetUtf16: number,
  endOffsetUtf16: number,
): DocumentPageRect[] {
  return pageText.spans.flatMap((span) => {
    const overlapStart = Math.max(startOffsetUtf16, span.startOffsetUtf16);
    const overlapEnd = Math.min(endOffsetUtf16, span.endOffsetUtf16);
    if (overlapEnd <= overlapStart) return [];
    const spanLength = Math.max(1, span.endOffsetUtf16 - span.startOffsetUtf16);
    const startRatio = clamp((overlapStart - span.startOffsetUtf16) / spanLength, 0, 1);
    const endRatio = clamp((overlapEnd - span.startOffsetUtf16) / spanLength, startRatio, 1);
    return [{
      x: clamp(span.x + span.width * startRatio, 0, 1),
      y: clamp(span.y, 0, 1),
      width: clamp(span.width * (endRatio - startRatio), 0, 1),
      height: clamp(span.height, 0, 1),
    }];
  }).filter((rect) => rect.width > 0 && rect.height > 0);
}

async function sha256Hex(value: string) {
  if (!crypto.subtle) throw new Error("SIDERA_DOCUMENT_EVIDENCE_HASH_UNAVAILABLE");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function boundedUtf16Prefix(value: string, offsetUtf16: number, limitUtf16 = 48) {
  const before = value.slice(0, offsetUtf16);
  const output: string[] = [];
  let used = 0;
  for (const character of Array.from(before).reverse()) {
    const width = character.length;
    if (used + width > limitUtf16) break;
    used += width;
    output.push(character);
  }
  return output.reverse().join("");
}

function boundedUtf16Suffix(value: string, offsetUtf16: number, limitUtf16 = 48) {
  const after = value.slice(offsetUtf16);
  let output = "";
  let used = 0;
  for (const character of after) {
    const width = character.length;
    if (used + width > limitUtf16) break;
    used += width;
    output += character;
  }
  return output;
}

type PageSelection = {
  pageNumber: number;
  startOffsetUtf16: number;
  endOffsetUtf16: number;
  selectedText: string;
  rects: DocumentPageRect[];
};

export async function evidenceAnchorFromSelection(
  selection: PageSelection,
  pageText: DocumentPageText,
): Promise<DocumentEvidenceAnchor> {
  if (selection.pageNumber !== pageText.pageIndex + 1) {
    throw new Error("SIDERA_DOCUMENT_EVIDENCE_PAGE_MISMATCH");
  }
  const startOffsetUtf16 = clamp(selection.startOffsetUtf16, 0, pageText.text.length);
  const endOffsetUtf16 = clamp(selection.endOffsetUtf16, startOffsetUtf16, pageText.text.length);
  const quote = pageText.text.slice(startOffsetUtf16, endOffsetUtf16);
  if (!quote.trim()) throw new Error("SIDERA_DOCUMENT_EVIDENCE_ANCHOR_INVALID");
  const normalizedSelected = selection.selectedText.replace(/\s+/g, "");
  const normalizedQuote = quote.replace(/\s+/g, "");
  if (!normalizedSelected || normalizedSelected !== normalizedQuote) {
    throw new Error("SIDERA_DOCUMENT_EVIDENCE_SELECTION_MISMATCH");
  }
  const quoteSha256 = await sha256Hex(quote);
  const stableParts = [
    pageText.documentVersionId,
    pageText.documentSha256,
    String(pageText.pageIndex),
    pageText.sourceKind,
    String(startOffsetUtf16),
    String(endOffsetUtf16),
    quoteSha256,
  ];
  const anchorDigest = await sha256Hex(stableParts.map((part) => `${part}\0`).join(""));
  return {
    id: `doc-anchor-${anchorDigest.slice(0, 24)}`,
    documentVersionId: pageText.documentVersionId,
    documentSha256: pageText.documentSha256,
    pageIndex: pageText.pageIndex,
    pageLabel: pageText.pageLabel,
    sourceKind: pageText.sourceKind,
    startOffsetUtf16,
    endOffsetUtf16,
    quote,
    quoteSha256,
    prefix: boundedUtf16Prefix(pageText.text, startOffsetUtf16),
    suffix: boundedUtf16Suffix(pageText.text, endOffsetUtf16),
    rects: selection.rects,
  };
}

export function pagePassageAnchor(page: DocumentPageText, start: number, original: string) {
  const end = start + original.length;
  const rects = computeOcrSelectionRects(page, start, end);
  if (!rects.length) throw Error("这段原文缺少可定位的选区坐标，请打开原页核对。");
  return evidenceAnchorFromSelection({ pageNumber: page.pageIndex + 1, startOffsetUtf16: start,
    endOffsetUtf16: end, selectedText: original, rects }, page);
}
