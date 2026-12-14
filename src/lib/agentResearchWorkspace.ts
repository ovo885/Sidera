import type { SideraReadingContextScope, DocumentEvidenceAnchor, DocumentReaderState } from "./documentReaderContract.ts";
import type { AgentEvidenceViewState } from "./projectSavedEvidence.ts";
import type { DiscoveryRequest, DiscoverySource, LiteratureRank, ResearchOutput } from "./projectLiterature.ts";
import { normalizeLiteratureDoi, researchOutputLabels } from "./projectLiterature.ts";

export type AgentToolKind = "hotspots" | "reader" | "evidence" | "institution" | "tasks";
export type PaperResearchContext =
  | { kind: "hotspot"; snapshotId: string; hotspotId: string }
  | { kind: "paper"; paperId: string };
export type AgentReadingRequest = SideraReadingContextScope | { selections: SideraReadingContextScope[] };
export type AgentResearchContext = {
  workspaceKey: string;
  label: string;
  /** Memory-only document identity, not sent as retrieval authority. */
  documentSha256?: string;
} & (PaperResearchContext | { kind: "document"; readingContext: SideraReadingContextScope }
  | { kind: "evidence-group"; groupId: string; selections: SideraReadingContextScope[] }
  | { kind: "institution"; institutionContext: import("./agentInstitution.ts").InstitutionContext });
export type AgentHotspotViewState = { focusId: string; page: number; query: string; selectedPaperId: string };
export type AgentReaderRequest = { paperId: string; title?: string; versionId?: string; anchor?: DocumentEvidenceAnchor;
  citationSummary?: string; anchorConsumed?: boolean; view?: DocumentReaderState; returnTool?: "evidence"; nonce: number };
export type AgentToolWorkspaceState = {
  open: boolean;
  expanded: boolean;
  tool: AgentToolKind;
  intentNonce: number;
  hotspotRequest: { hotspotId: string; nonce: number } | null;
  hotspot: AgentHotspotViewState;
  reader: AgentReaderRequest | null;
  evidence: AgentEvidenceViewState;
  institutionEvidence?: import("./agentInstitution.ts").InstitutionAbstractEvidence | null;
};
export const emptyAgentToolWorkspace = (): AgentToolWorkspaceState => ({
  open: false, expanded: false, tool: "institution", intentNonce: 0, hotspotRequest: null,
  hotspot: { focusId: "", page: 0, query: "", selectedPaperId: "" }, reader: null,
  evidence: { query: "", paperId: "", paperTitle: "", cursors: [null], selectedId: "", scrollOffset: 0, refreshRevision: 0 },
});
export function openAgentTool(state: AgentToolWorkspaceState, tool: AgentToolKind): AgentToolWorkspaceState {
  return { ...state, open: true, tool, intentNonce: state.intentNonce + 1 };
}
export function openAgentPaper(state: AgentToolWorkspaceState, request: Omit<AgentReaderRequest, "nonce">): AgentToolWorkspaceState {
  const previous = state.reader;
  const sameDocument = previous?.paperId === request.paperId && previous.versionId === request.versionId;
  return { ...openAgentTool(state, "reader"), reader: { ...request,
    title: request.title ?? (sameDocument ? previous?.title : undefined),
    view: request.view ?? (sameDocument ? previous?.view : undefined),
    nonce: (previous?.nonce ?? 0) + 1 } };
}
export function focusAgentHotspot(state: AgentToolWorkspaceState, hotspotId: string): AgentToolWorkspaceState {
  return { ...openAgentTool(state, "hotspots"),
    hotspotRequest: { hotspotId, nonce: state.intentNonce + 1 },
    hotspot: { ...state.hotspot, focusId: hotspotId, page: 0, selectedPaperId: "" } };
}
export function closeAgentTools(state: AgentToolWorkspaceState): AgentToolWorkspaceState {
  return { ...state, open: false, expanded: false,
    reader: state.reader && (state.reader.anchor || state.reader.citationSummary !== undefined)
      ? { ...state.reader, anchor: undefined, citationSummary: undefined, anchorConsumed: undefined }
      : state.reader };
}
export function rememberAgentReaderView(state: AgentToolWorkspaceState, nonce: number, view: DocumentReaderState): AgentToolWorkspaceState {
  if (!state.reader || state.reader.nonce !== nonce || !Number.isFinite(view.pageNumber)
    || view.pageNumber < 1 || !Number.isFinite(view.scale) || view.scale <= 0
    || !Number.isFinite(view.scrollOffset) || view.scrollOffset < 0) return state;
  const previous = state.reader.view;
  if (previous?.documentVersionId === view.documentVersionId && previous.pageNumber === view.pageNumber
    && previous.scale === view.scale && previous.scrollOffset === view.scrollOffset) return state;
  return { ...state, reader: { ...state.reader, view: { ...view } } };
}
export function agentResearchWorkspaceKey(databaseDir: string, projectId: string) {
  return JSON.stringify([databaseDir.trim().replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase(), projectId]);
}
export function isAgentResearchContextCurrent(context: AgentResearchContext, workspaceKey: string, snapshotId?: string) {
  return context.workspaceKey === workspaceKey && (context.kind !== "hotspot" || context.snapshotId === snapshotId);
}
/** No label, local path or client membership list is sent as authority. */
export function requestsInstitutionSearch(text: string) {
  if (/(?:不要|不用|别|无需|不必|不查|不搜|不联网|只查本地|仅查本地|不使用|离线)/u.test(text) || withSourceExclusions(text).exclude.has("whu")) return false;
  const source = /(?:武大(?:在线|图书馆|馆藏)|武汉大学(?:图书馆|馆藏)|在线图书馆|学校图书馆|校图书馆)/u;
  const operation = /(?:检索|搜索|查找|查一下|查一查|查询|查文献|查论文|找.{0,25}(?:文章|文献|论文)|读.{0,12}摘要|有哪些.{0,35}(?:文献|论文|相关工作)[？?。]?$)/u;
  return source.test(text) && operation.test(text);
}

export type AgentProjectTask = { kind: "track-weekly"; query: string; sources?: DiscoverySource[] } | { kind: "meeting"; query: string }
  | { kind: "report"; query: string; purpose: ResearchOutput }
  | { kind: "reading-list"; action: "read" | "compare" | "translate" | "prepare" }
  | { kind: "hotspot-update" }
  | { kind: "discover"; request: DiscoveryRequest; rank: LiteratureRank };

export type ReadingTranslationRequest = { paperId: string; versionId: string; page: number } & (
  { range: "selection"; anchor: DocumentEvidenceAnchor } | { range: "page" | "all" }
);

export function requestedReadingTranslation(text: string, context?: AgentResearchContext | null): ReadingTranslationRequest | undefined {
  if (context?.kind !== "document") return;
  const scope = context.readingContext;
  const command = text.trim().replace(/^(?:请帮我|帮我|请)\s*/u, "").replace(/[。！!]+$/u, "").trim();
  const page = scope.pageIndex === undefined ? undefined : scope.pageIndex + 1;
  const file = { paperId: scope.paperId, versionId: scope.documentVersionId };
  const current = /^(?:打开|进入|开始)?双语阅读$/u.test(command);
  if (/^翻译(?:这篇(?:论文|文献)的?)?全文$/u.test(command)) return { ...file, page: page ?? 1, range: "all" };
  if ((current || /^翻译(?:这个选段|选段|这段(?:原文)?|选中的(?:原文|文字))$/u.test(command))
    && scope.kind === "selected-anchor" && scope.anchor && scope.anchor.documentVersionId === file.versionId &&
    scope.anchor.pageIndex === scope.pageIndex && page) {
    return { ...file, page, range: "selection", anchor: scope.anchor };
  }
  if (current && scope.kind === "selected-anchor") return;
  const explicit = command.match(/^翻译(?:这篇(?:论文|文献)的?)?第\s*([1-9]\d{0,5})\s*页$/u);
  if (explicit) return { ...file, page: Number(explicit[1]), range: "page" };
  if (current || (page && /^翻译(?:当前页|这一?页)$/u.test(command))) return { ...file, page: page ?? 1, range: "page" };
}

const yearCounts: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const recentYears = /(?:最近|过去|近)\s*([1-9]\d?|[一二两三四五六七八九十])\s*年(?:内|来|间)?(?:的)?|(?:\b(?:in|from|over|during)\s+)?\b(?:the\s+)?(?:last|past)\s+([1-9]\d?|one|two|three|four|five|six|seven|eight|nine|ten)\s+years?\b/iu;
const localLibrary = /(?:[只仅]?(?:在|从)(?:我的)?|[只仅](?:查(?:找)?|搜(?:索)?|检索|看|用|限))本地(?:文献库|论文库|库|(?=$|[，,。；;？?\s]|查|搜|找|检索|近|过去|还?有哪))[中里]?|离线(?=检索|搜索|[，,\s])|\b(?:in|from) (?:my |the )?local library(?: only)?\b/iu;
const namedIndex = /(?:[只仅]?(?:在|从|用|查|搜(?:索)?|检索)\s*|\b(?:in|from|on)\s+)(arxiv|openalex)(?:上|中)?/iu;

const sourceNames = new Map<string, DiscoverySource>([
  ["本地", "local"], ["本地库", "local"], ["本地论文库", "local"], ["本地文献库", "local"],
  ["武大", "whu"], ["武大图书馆", "whu"], ["武汉大学图书馆", "whu"], ["武大馆藏", "whu"],
  ["在线图书馆", "whu"], ["学校图书馆", "whu"], ["校图书馆", "whu"],
  ["arxiv", "arxiv"], ["openalex", "openalex"],
]);
const sourceName = [...sourceNames.keys()].sort((a, b) => b.length - a.length).join("|");
const joinSources = /\s*(?:以及|和|与|及|、|，|,|\+|＋)\s*/u;
const sourcePrefix = new RegExp(`^((?:${sourceName})(?:${joinSources.source}(?:${sourceName}))*)(?:里|中|上)?`, "iu");
const findAction = /^(?:联合检索|同时检索|跨库检索|检索|搜索|查询|查找|查一下|查一查|查|搜|找一下|找)\s*/u;

function namedSearch(prompt: string) {
  const text = prompt.replace(/^(?:请帮我|帮我|请)?\s*(?:只|仅仅?)?\s*(?:同时|分别|联合)?\s*/u, "");
  const leading = text.match(findAction)?.[0] ?? "";
  const rest = text.slice(leading.length).replace(/^(?:在|从|用|通过)\s*/u, "");
  const prefix = rest.match(sourcePrefix);
  if (!prefix) return;
  const sources = [...new Set(prefix[1].split(joinSources).map(name => sourceNames.get(name.toLowerCase())!))];
  const after = rest.slice(prefix[0].length);
  const topic = after.replace(/^[\s，,：:]+/u, "");
  const trailing = topic.match(findAction)?.[0] ?? "";
  if (!trailing && (!leading || !/^[\s，,：:]/u.test(after))) return;
  return { sources, text: topic.slice(trailing.length).trim() };
}

const excludedSource = new RegExp(`^(?:请)?(?:不要|不必|无需|不用|不|别|排除|去掉)(?:再)?(?:查找|搜索|查询|检索|使用|查|搜|用|联网查)?\\s*(${sourceName}|联网|在线来源|网络来源|外部来源)$`, "iu");

function withSourceExclusions(prompt: string) {
  const exclude = new Set<DiscoverySource>();
  const remaining = prompt.split(/[，,；;。]/u).filter(part => {
    const source = part.trim().replace(/[！!？?]+$/u, "").match(excludedSource)?.[1].toLowerCase();
    if (!source) return true;
    const named = sourceNames.get(source);
    if (named) exclude.add(named);
    else for (const online of ["whu", "openalex", "arxiv"] as const) exclude.add(online);
    return false;
  });
  if (!exclude.size) return { prompt, exclude };
  return { prompt: remaining.join("，").trim(), exclude };
}

function discoveryTopic(part: string) {
  const topic = part.trim().replace(/^[，,\s]+|[，,\s]+$/gu, "").replace(/^(?:关于|围绕|针对|有关)\s*/u, "")
    .replace(/^与(.+?)相关(?:的)?$/u, "$1").replace(/(?:方面的|方向的|相关的|的相关|相关|的)$/u, "")
    .trim().replace(/^[“「"](.+)[”」"]$/u, "$1");
  return /^(?:(?:这个|这一|当前|本|该)(?:课题|主题|方向|研究问题)|相关)$/u.test(topic) ? "" : topic;
}

function requestedDiscovery(prompt: string, projectQuestion: string, currentYear: number): AgentProjectTask | undefined {
  if (/这篇(?:论文|文献)|\b(?:don't|do not)\b/iu.test(prompt)) return;
  const named = namedSearch(prompt);
  if (requestsInstitutionSearch(prompt) && (!named || named.sources.length === 1)) return;
  const candidate = (named?.text ?? prompt.replace(/^(?:请帮我|帮我|请)?\s*(?:检索|搜索|查找|查询|查一下|查)\s*/u, ""))
    .replace(/[。！!？?]+$/u, "").replace(/^DOI\s*[：:]?\s*/iu, "");
  const doi = normalizeLiteratureDoi(candidate);
  if (doi) return { kind: "discover", request: { query: doi, sources: named?.sources ?? ["local", "openalex"] }, rank: "relevance" };
  const span = prompt.match(recentYears);
  const count = span && (yearCounts[(span[1] ?? span[2]).toLowerCase()] ?? Number(span[1] ?? span[2]));
  const recent = Boolean(count) || /近期|最近|最新|\brecent\b/iu.test(prompt);
  if (named) {
    const subject = named.text.replace(recentYears, " ").replace(/^(?:近期|最近|最新)的?/u, "")
      .replace(/[。！!？?]+$/u, "").replace(/(?:相关工作|论文|文献)$/u, "");
    const query = discoveryTopic(subject) || projectQuestion.trim();
    return { kind: "discover", request: { query, sources: named.sources,
      ...(count ? { yearFrom: currentYear - count + 1, yearTo: currentYear } : {}) }, rank: recent ? "newest" : "relevance" };
  }
  const local = localLibrary.test(prompt);
  const index = prompt.match(namedIndex);
  if (local && index) return;
  const text = prompt.replace(recentYears, " ").replace(localLibrary, " ").replace(namedIndex, " ").replace(/(?:近期|最近|最新)的?/u, "")
    .replace(/^(?:请帮我|请|帮我|please\s+)\s*/iu, "").replace(/^[\s，,；;]+|[\s，,；;。！!？?.]+$/gu, "");
  if (/^(?:写|撰写|解释|总结|翻译|比较|分析)|(?:只|仅)(?:查|搜|用|在)/u.test(text)) return;
  const command = /^(?:检索|搜索|查找|查一下|找找|找(?:一下)?|列出|推荐)\s*/u;
  const subject = text.replace(command, "");
  const question = subject.match(/^(.*?)\s*还?有(?:哪些|什么)\s*(.*?)\s*(?:相关工作|论文|文献|研究)$/u);
  const action = command.test(text) || /[只仅](?:查|搜|检索)|用\s*(?:arxiv|openalex)\s*查/iu.test(prompt);
  const lookup = action && subject.match(/^(.*?)\s*(?:相关工作|论文|文献|研究)$/u);
  const en = text.match(/^(?:what|which|find|list|show me|search for)\s+(?:(?:other|recent|related|relevant)\s+)*(?:related work|papers|studies|publications|research)(?:\s+(?:on|about)\s+(.+?))?(?:\s+(?:are there|is there|have been published|has been published))?$/iu);
  if (!question && !lookup && !en) return;
  const query = question ? [discoveryTopic(question[1]), discoveryTopic(question[2])].filter(Boolean).join(" ")
    : lookup ? discoveryTopic(lookup[1]) : en?.[1]?.trim() ?? "";
  const sources: DiscoverySource[] = local ? ["local"] : index ? [index[1].toLowerCase() === "arxiv" ? "arxiv" : "openalex"] : ["local", "openalex"];
  return { kind: "discover", request: { query: query || projectQuestion.trim(), sources, ...(count ? { yearFrom: currentYear - count + 1, yearTo: currentYear } : {}) },
    rank: recent ? "newest" : "relevance" };
}

export function meetingComparisonId(tables: { id: string; question: string }[], query: string, recentId?: string) {
  const named = tables.filter((t) => t.question.trim() && query.includes(t.question.trim()));
  if (named.length) return named.find((t) => t.id === recentId)?.id ?? (named.length === 1 ? named[0].id : undefined);
  if (!/^(?:这张|该|当前|目前)(?:文献)?(?:比较|对照)?表$/u.test(query)) return undefined;
  return tables.find((t) => t.id === recentId)?.id ?? (tables.length === 1 ? tables[0].id : undefined);
}
function projectRequest(prompt: string, projectQuestion: string, currentYear: number): AgentProjectTask | undefined {
  if (!prompt || /不要|不用|不必|无需|别再|别(?:帮我)?(?:找|查|搜)|不查|不搜|不使用|不联网|如何|怎么|怎样|是否|能否|为什么/u.test(prompt)) return;
  if (/[?？]/u.test(prompt)) return requestedDiscovery(prompt, projectQuestion, currentYear);
  const command = prompt.replace(/^(?:请帮我|帮我|请)?\s*/u, "").replace(/[。！!]+$/u, "");
  if (/^(?:更新|重新生成|重新计算|重新分析)(?:当前|这个|本)?(?:课题|项目)?的?(?:科研星图|热点|研究热点|热点快照|热点分析)$/u.test(command)) {
    return { kind: "hotspot-update" };
  }
  const list = command.match(/^(?:批量)?(翻译|提取|解析|对读|并排阅读|比较|对比|分析)(?:当前|本)?(?:课题)?(?:的)?待读(?:清单|列表)?(?:中|里)?(?:的)?(?:全部|所有)?(?:论文|文献|全文|PDF)?$/iu);
  if (list) {
    const action = list[1] === "翻译" ? "translate" : /提取|解析/u.test(list[1]) ? "prepare"
      : /对读|阅读/u.test(list[1]) ? "read" : "compare";
    return { kind: "reading-list", action };
  }
  const weekly = prompt.match(/^(?:请帮我|请|帮我)?(?:以后|今后)?每周(?:帮我)?(.+)$/u);
  if (weekly) {
    const named = namedSearch(weekly[1].replace(/补查|跟踪/u, "检索"));
    if (named?.text) return { kind: "track-weekly", sources: named.sources,
      query: discoveryTopic(named.text.replace(/[。！!]+$/u, "")) || projectQuestion.trim() };
  }
  const query = prompt.match(/^(?:请|帮我|请帮我)?(?:以后|今后)?每周(?:帮我)?(?:补查|跟踪|检索|查找)\s*[：:“「"]?\s*(.+?)[」”"。！!]*$/u)?.[1]?.trim();
  if (query) return { kind: "track-weekly", query };
  const report = command.match(/^(?:用|根据|基于)\s*(.+?)\s*(?:生成|整理|写)(?:一份|一个)?(组会简报|开题综述|复现清单|相关工作)(?:草稿)?$/u);
  if (report?.[1].includes("表")) {
    const purpose = (Object.keys(researchOutputLabels) as ResearchOutput[]).find(key => researchOutputLabels[key] === report[2]);
    const query = report[1].trim();
    if (purpose === "meeting") return { kind: "meeting", query };
    if (purpose) return { kind: "report", query, purpose };
  }
  return requestedDiscovery(prompt, projectQuestion, currentYear);
}

export function requestedProjectTask(text: string, projectQuestion = "", currentYear = new Date().getFullYear()): AgentProjectTask | undefined {
  const { prompt, exclude } = withSourceExclusions(text.trim());
  const task = projectRequest(prompt, projectQuestion, currentYear);
  if (!task || !exclude.size || (task.kind !== "discover" && task.kind !== "track-weekly")) return task;
  const requested: DiscoverySource[] = task.kind === "discover" ? task.request.sources : task.sources ?? ["local"];
  const sources = requested.filter(source => !exclude.has(source));
  if (!sources.length) return;
  return task.kind === "discover" ? { ...task, request: { ...task.request, sources } } : { ...task, sources };
}

export function agentResearchPromptContext(context?: AgentResearchContext | null): {
  researchContext?: PaperResearchContext; readingContext?: AgentReadingRequest;
  institutionContext?: import("./agentInstitution.ts").InstitutionContext;
} {
  if (!context) return {};
  if (context.kind === "institution") return { institutionContext: structuredClone(context.institutionContext) };
  if (context.kind === "document") return { readingContext: structuredClone(context.readingContext) };
  if (context.kind === "evidence-group") return { readingContext: { selections: structuredClone(context.selections) } };
  if (context.kind === "hotspot") return { researchContext: { kind: "hotspot", snapshotId: context.snapshotId, hotspotId: context.hotspotId } };
  return { researchContext: { kind: "paper", paperId: context.paperId } };
}
