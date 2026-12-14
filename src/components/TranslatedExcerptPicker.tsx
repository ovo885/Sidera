import { useMemo } from "react";
import { getDocumentPageText, getPapersByIds, listDocumentSavedEvidence, saveDocumentEvidence } from "../lib/desktop";
import { validateDocumentEvidenceText } from "../lib/documentEvidenceNavigation";
import { pagePassageAnchor } from "../lib/documentSelectionGeometry";
import { originalTranslationPassage, projectTranslationPages } from "../lib/documentTranslationSearch";
import type { ProjectLiterature } from "../lib/projectLiterature";
import type { ProjectEvidenceDetail, ProjectEvidenceTarget } from "../lib/projectSavedEvidence";
import type { WritingExcerpt } from "../lib/relatedWriting";
import { TranslationSearch, type TranslationAction } from "./TranslationSearch";

type Props = {
  data: ProjectLiterature;
  library: ProjectEvidenceTarget;
  paperId?: string;
  versionId?: string;
  disabled?: boolean;
  actionLabel: string;
  onBusy: (active: boolean) => void;
  onUse: (ref: WritingExcerpt, detail: ProjectEvidenceDetail, signal: AbortSignal) => Promise<unknown>;
};

export function TranslatedExcerptPicker({ data, library, paperId, versionId, disabled, actionLabel, onBusy, onUse }: Props) {
  const pages = useMemo(() => projectTranslationPages(data, paperId, versionId), [data, paperId, versionId]);
  const cite: TranslationAction = async (hit, selection, signal) => {
    const owner = hit.paperId;
    if (!owner || (paperId && owner !== paperId) || (versionId && hit.translation.versionId !== versionId)) {
      throw Error("论文或版本已切换，请重新选择译段。");
    }
    const file = { ...library, paperId: owner, versionId: hit.translation.versionId };
    const [papers, page] = await Promise.all([
      getPapersByIds(library.databaseDir, library.projectId, [owner]),
      getDocumentPageText({ ...file, pageIndex: hit.translation.page - 1 }),
    ]);
    signal.throwIfAborted();
    const paper = papers.find(item => item.id === owner && (!item.projectId || item.projectId === library.projectId));
    if (!paper) throw Error("当前课题中找不到对应的论文。");
    const passage = originalTranslationPassage(hit, page, data.translationJobs, selection);
    const anchor = await validateDocumentEvidenceText(await pagePassageAnchor(page, passage.start, passage.text), page);
    if (anchor.rects.length > 64) throw Error("这段原文包含较多文本框，请选取其中需要引用的一句。");
    signal.throwIfAborted();
    const entries = await listDocumentSavedEvidence(file);
    signal.throwIfAborted();
    const matches = (item: typeof entries[number]) => item.projectId === library.projectId && item.paperId === owner &&
      item.documentVersionId === file.versionId && item.documentSha256 === page.documentSha256 &&
      item.status === "active" && item.resolution === "exact" && item.anchor.id === anchor.id;
    const existing = entries.find(matches);
    const detail = existing ?? await saveDocumentEvidence({ ...file, evidenceId: crypto.randomUUID(), anchor });
    signal.throwIfAborted();
    if (!matches(detail) || detail.anchor.quote !== anchor.quote || detail.anchor.startOffsetUtf16 !== anchor.startOffsetUtf16) {
      throw Error("证据回执与当前选段不一致，请重新核对。");
    }
    await onUse({ id: detail.id, paperId: owner, title: paper.title, doi: paper.doi, anchor }, detail, signal);
  };
  return <TranslationSearch key={JSON.stringify([library.databaseDir, library.projectId, paperId, versionId])}
    pages={pages} showPaper onSave={cite} saveLabel={actionLabel} disabled={disabled} onBusy={onBusy} />;
}
