"use strict";
(async function () {
  const lookup = (id) => document.getElementById(id);
  const original = lookup("original");
  const viewport = lookup("viewport");
  const sheet = lookup("sheet");
  const quote = lookup("quote");
  const marks = lookup("marks");
  const choices = Array.from(document.querySelectorAll(".citation"));
  const records = [{"id":"retrieval-a","title":"摘要语义检索","englishTitle":"Semantic Retrieval over Abstracts","abstract":"在摘要上使用向量相似度排序，并记录检索结果进入前五名的比例。","citationLabel":"论文 A · 结果","version":"1.0","pageCount":2,"citation":{"page":2,"quote":"Method A found the target in its top five results for 72 of 100 queries on an abstract-only test set.","rects":[{"x":0.088235,"y":0.257576,"width":0.475279,"height":0.018939},{"x":0.088235,"y":0.284091,"width":0.437511,"height":0.018939}]}},{"id":"retrieval-b","title":"全文段落混合检索","englishTitle":"Hybrid Retrieval over Full-Text Passages","abstract":"对全文段落融合关键词得分和语义得分，并记录目标段落进入前五名的比例。","citationLabel":"论文 B · 结果","version":"1.0","pageCount":2,"citation":{"page":2,"quote":"Method B found the target in its top five results for 60 of 80 queries on a full-text passage test set.","rects":[{"x":0.088235,"y":0.257576,"width":0.475279,"height":0.018939},{"x":0.088235,"y":0.284091,"width":0.446964,"height":0.018939}]}}];
  const papers = new Map(records.map(p => [p.id, p]));
  let paper = records[0], page = 1, revision = 0;
  async function render(selected, number, cited, reveal) {
    const token = ++revision;
    paper = selected;
    page = number;
    lookup("paperTitle").textContent = paper.title;
    lookup("edition").textContent = "教学 PDF · 版本 " + paper.version;
    lookup("pageCount").textContent = `${page} / ${paper.pageCount}`;
    lookup("prev").disabled = page === 1;
    lookup("next").disabled = page === paper.pageCount;
    lookup("raw").href = `./assets/${paper.id}.pdf#page=${page}`;
    original.src = `./assets/${paper.id}-${page}.webp`;
    original.alt = `${paper.title}，第 ${page} 页${cited ? "，已高亮引用原文" : ""}`;
    quote.textContent = cited ? paper.citation.quote : "";
    quote.hidden = !cited;
    choices.forEach(b => b.setAttribute("aria-pressed", String(cited && b.dataset.paper === paper.id)));
    marks.replaceChildren();
    if (cited) for (const {x, y, width, height} of paper.citation.rects) {
      const box = document.createElement("span");
      Object.assign(box.style, {left:`${100*x}%`,top:`${100*y}%`,width:`${100*width}%`,height:`${100*height}%`});
      marks.appendChild(box);
    }
    try { await original.decode(); } catch { /* The original PDF link remains available. */ }
    if (token !== revision) return;
    viewport.scrollTop = cited ? Math.max(0, paper.citation.rects[0].y * sheet.clientHeight - 40) : 0;
    lookup("spoken").textContent = `${paper.citationLabel.split(" · ")[0]} · 第 ${page} 页${cited ? " · 已定位原句" : ""}`;
    if (reveal && matchMedia("(max-width:800px)").matches) lookup("paperTitle").scrollIntoView({block:"start"});
  }
  for (const button of choices) button.addEventListener("click", () => {
    const item = papers.get(button.dataset.paper);render(item, item.citation.page, true, true);
  });
  lookup("prev").addEventListener("click", () => { if(page>1) render(paper,page-1,false,false); });
  lookup("next").addEventListener("click", () => { if(page<paper.pageCount) render(paper,page+1,false,false); });
  render(paper,1,false,false); choices.forEach(button => { button.disabled = false; });
})();
