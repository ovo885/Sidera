import {
  forwardRef,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { AgentWorkspaceMemory, validateRememberedResearchScope } from "./lib/agentWorkspaceMemory";
import { withDocumentReadingDeadline } from "./lib/documentEvidenceNavigation";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { InstitutionRecordNavigationAction } from "./components/InstitutionRecordNavigationAction";
import { InstitutionSinglePaperAcquisition } from "./components/InstitutionSinglePaperAcquisition";
import { LocalPaperPdfReview } from "./components/LocalPaperPdfReview";
import { createSinglePaperAcquisition, singlePaperAcquisitionCurrent, singlePaperReviewReady,
  singlePaperReviewCommitted, boundedAcquisitionOperation, type SinglePaperAcquisition } from "./lib/singlePaperAcquisition";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Atom,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Copy,
  Database,
  Download,
  Edit3,
  FileText,
  FileCode2,
  FileUp,
  FolderKanban,
  FlaskConical,
  Globe2,
  Home,
  Loader2,
  ListChecks,
  Link2,
  LocateFixed,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Network,
  Orbit,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import * as THREE from "three";

import {
  App17GalaxyCanvas,
  type GalaxyExplorationState,
  type GalaxyPaperInspectionMode,
  type GalaxyPaperPanelState,
  type GalaxyPaperFocusState,
  type GalaxyPaperDetailCacheState,
  type GalaxyPerformanceSnapshot,
  type GalaxyReviewCameraPreset,
  type GalaxyCameraPose,
  type GalaxySystemViewMode,
  type GalaxyContextRailMode,
  type GalaxyBirthObserverDiagnostics,
} from "./components/App17GalaxyCanvas";
import { GALAXY_SHARED_CLOSEUP_ASSET_MODE, resolveGalaxyDetailedAssetMode } from "./visuals/galaxyDetails/galaxyDetailedAssets";
import { AgentWorkspace } from "./components/AgentWorkspace";
import { DocumentReaderShell, type DocumentReaderShellProps } from "./components/DocumentReaderShell";
import { SavedEvidenceComparison } from "./components/SavedEvidenceComparison";
import { ComparisonReportContent, NumberedReportContent } from "./components/ComparisonReportContent";
import { ComparisonReportRevision } from "./components/ComparisonReportRevision";
import { ReportRevisionChanges } from "./components/ReportRevisionChanges";
import { NumberedReportEditor } from "./components/NumberedReportEditor";
import { MeetingHandout } from "./components/MeetingHandout";
import type { VersionReviewVisit } from "./components/VersionReviewResolution";
import type { OpenEditionPair } from "./components/LiteratureOverview";
import { ReportMeasurementRevision } from "./components/ReportMeasurementRevision";
import { writingOrigin } from "./lib/relatedWriting";
import { proposalGapOrigin } from "./lib/proposalGaps";
import { ReportQuestionsPanel } from "./components/ReportQuestions";
import { ReportQuestionAppendix } from "./components/ReportQuestionAppendix";
import { reportBodyWithAnswers, reportInLiteratureWorkspace } from "./lib/reportAnswers";
import { ComparisonReadingWorkspace, QuestionReadingWorkspace, SectionAlignment, saveComparisonExcerpt,
  type ComparisonCellLocation, type ComparisonCellReading, type ComparisonReadingSession } from "./components/ComparisonReadingWorkspace";
import { LiteratureDiscoveryPanel, type DiscoverySelectionReturn, type DiscoveryReadingReturn, type DiscoveryReviewContext } from "./components/LiteratureDiscoveryPanel";
import { ReviewedMaterialPanel } from "./components/ReviewedMaterialPanel";
import { prepareSavedCandidateReview } from "./lib/literatureReview";
import type { ReviewSavedCandidate } from "./components/SavedCandidateReview";
import type { ReviewQuestionMaterial } from "./components/ReportQuestionMaterials";
import { ComparisonImportPanel } from "./components/ComparisonImportPanel";
import type { ComparisonImport } from "./lib/comparisonImport";
import { LocalPdfFolderPanel, type FolderAttachment, type PdfFolderSession } from "./components/LocalPdfFolderPanel";
import { ProjectDocumentReuse } from "./components/ProjectDocumentReuse";
import { OpenPdfAcquisition } from "./components/OpenPdfAcquisition";
import { TranslationJobActions, TranslationTaskList, type OpenTranslation } from "./components/DocumentTranslationPanel";
import { displayTranslationLog } from "./lib/documentTranslationJobs";
import { BatchDocumentPanel, BatchDocumentTasks, useDocumentProcessing, type DocumentProcessing } from "./components/BatchDocumentPanel";
import { EvidenceGroupsPanel } from "./components/EvidenceGroupsPanel";
import { ReportWritingDrafts } from "./components/ReportWritingDrafts";
import type { SavedExcerptSearch } from "./components/SavedExcerptPicker";
import type { WritingSearchReturn } from "./components/RelatedWritingEditor";
import { SnapshotComparisonPanel } from "./components/SnapshotComparisonPanel";
import type { SnapshotReportActions } from "./components/SnapshotMemberList";
import { snapshotChangeLabel } from "./lib/projectLiterature";
import { FollowHotspotButton, HotspotFollows } from "./components/HotspotFollows";
import { reportCitationAudit } from "./lib/literatureFollowUp";
import { ReportAbstractViewer } from "./components/ComparisonAbstractSource";
import { meetingComparisonId } from "./lib/agentResearchWorkspace";
import { emptyGalaxySources, filterGalaxyLiterature, type GalaxyPaperFilter } from "./lib/galaxyLiteratureFilter";
import { GalaxyLiteratureList } from "./components/GalaxyLiteratureList";
import { LiteratureTrackingPanel, TrackingTaskList, useLiteratureTracking } from "./components/LiteratureTrackingPanel";
import { watchRunsByLog } from "./lib/literatureFollowUp";
import { recordReadingMarks, type ReadingListReturn, type SaveReadingMarks } from "./lib/literatureReading";
import { loadProjectReadingFile, loadReadingListPapers } from "./lib/projectReadingFile";
import { BrowsePaperReading, BrowseReadingProvider, browseReturnLabel, type BrowseReadingOrigin, type BrowseReadingTrip, type BrowseView } from "./components/BrowsePaperReading";
import { LiteratureComparisonPanel, ProjectLiteraturePanel, useProjectLiterature, workspaceComparisonTables,
  type ProjectLiteratureState, type ReadingListAction } from "./components/ProjectLiteraturePanels";
import { comparisonAnchorKey, judgmentOrigin } from "./lib/comparisonJudgments";
import { reproductionEvidenceOrigin, tableEvidencePrefix } from "./lib/comparisonCells";
import { addLocalPapersToReadingList, addReviewedVersionEvidence, adoptedForQuestion, attachAdoptedQuestionEvidence, attachQuestionEvidence, candidateLocalIds, citationSeedWork, comparisonCsv, comparisonOutputLabel, comparisonReport, institutionCandidateId, institutionLiteratureRecord, institutionRecordKey, matchLiteratureDoi, normalizeLiteratureDoi, linkReviewedLiterature, literatureSearchId,
  isOnReadingList, isStandaloneWritingDraft, literatureRankLabels, paperRankReasons, recordLiteratureSearch, recordLocalLiterature, researchOutputLabels, saveInstitutionSelection, updateLocalReadingFiles, upsertLiteratureCandidate, type ComparisonEvidence, type LiteratureCandidate,
  reportQuestionOrigin, type EvidenceContainer, type EvidenceGroup, type LiteratureComparison, type LiteratureOrigin, type LiteratureSearch, type LiteratureSearchPrefill, type OpenQuestionSearch, type ReportQuestion, type ReportQuestionDocument,
  hotspotSearchLocation, type HotspotFollowLocation, type HotspotRunLocation, type RecentReading, type SnapshotComparisonFocus, type SnapshotViewFocus, type TranslationJob, type DiscoverySource } from "./lib/projectLiterature";
import { agentResearchWorkspaceKey, isAgentResearchContextCurrent,
  openAgentTool, openAgentPaper, focusAgentHotspot, closeAgentTools,
  type AgentResearchContext, type AgentReaderRequest, type ReadingTranslationRequest } from "./lib/agentResearchWorkspace";
import type { InstitutionAcquisitionHandoff } from "./lib/agentInstitution";
import { acceptAgentReadingDraft, createAgentReadingDraftIntent, createGroupReadingIntent, readingOriginsEqual,
  type AgentReadingDraftIntent, type AgentReadingOrigin } from "./lib/agentReadingActions";
import { useAgentConversationTools } from "./components/useAgentConversationTools";
const AgentResearchTools = lazy(() => import("./components/AgentResearchTools").then((module) => ({ default: module.AgentResearchTools })));
import {
  AgentDualBackgroundPage,
  type AgentPromptSubmitEvent,
  type SideraConversationTurn,
} from "./components/AgentDualBackgroundPage";
import { SideraSplash, type SideraBootPhase } from "./components/SideraSplash";
import { SideraTitleBar } from "./components/SideraTitleBar";
import { WorkbenchSideSheet } from "./components/WorkbenchSideSheet";
import type { BundledPdfJsModule } from "./lib/documentPdfJsAdapter";
import type {
  DocumentEvidenceAnchor,
  DocumentIndexSnapshot,
  DocumentReaderState,
  DocumentSavedEvidence,
  SideraReadingContextScope,
} from "./lib/documentReaderContract";
import { createDesktopDocumentReaderComposition } from "./lib/documentReaderDesktopService";
import { readAgentVisualReviewScenario } from "./lib/agentVisualReview";
import {
  agentBackgroundLibraryIdentity,
  agentBackgroundMountKey,
  isCurrentAgentBackgroundEpoch,
  transitionAgentBackgroundLibrary,
  type AgentBackgroundLibraryLifecycle,
} from "./lib/agentBackgroundLifecycle";
import type {
  SideraNavigationLayout,
  SideraPipelineSpatialState,
  SideraShellScene,
} from "./lib/sideraShell";
import {
  abortSideraPiTurn,
  decideSideraToolApproval,
  describeSideraPiError,
  getSideraPiStatus,
  getSideraPiSessionStats,
  listenSideraPiEvents,
  startSideraPiSession,
  stopSideraPiSession,
  submitSideraPiPrompt,
  type SideraPiSessionInfo,
  type SideraSessionStats,
  type SideraToolApprovalRequest,
} from "./lib/sideraPi";
import { PiConversationRuntimes, type PiConversationRuntime, type PiConversationActivity } from "./lib/piConversationRuntime";
import {
  archiveSideraConversation,
  checkSideraAgentLocalReadiness,
  conversationTurnsFromSnapshot,
  createSideraConversation,
  deleteSideraConversation,
  listSideraConversations,
  openRecentSideraConversation,
  recoverInterruptedSideraConversationTurns,
  openSideraConversation,
  renameSideraConversation,
  restoreSideraConversation,
  upsertSideraConversationTurn,
  type SideraConversationSnapshot,
  type SideraConversationSummary,
  type SideraAgentLocalReadiness,
} from "./lib/sideraConversations";
import {
  SIDERA_INSTITUTION_ACADEMIC_ADAPTER_ID,
  SIDERA_INSTITUTION_CATALOG_ADAPTER_ID,
  SIDERA_RESEARCH_ACADEMIC_CONNECTOR_ID,
  beginSideraInstitutionConnection,
  cancelSideraInstitutionSessionRestore,
  cancelSideraResearchSearch,
  cancelSideraInstitutionConnection,
  cancelSideraInstitutionAuth,
  cancelSideraInstitutionBrowserAuth,
  cancelSideraInstitutionDownload,
  cancelSideraInstitutionSearch,
  closeSideraInstitutionBrowserTab,
  createSideraInstitutionBrowserTab,
  ensureSideraInstitutionSession,
  ensureSideraInstitutionBrowser,
  getSideraInstitutionBrowserState,
  getSideraInstitutionSessionState,
  getSideraResearchSearchState,
  goBackSideraInstitutionBrowser,
  goForwardSideraInstitutionBrowser,
  listenSideraInstitutionBrowser,
  listenSideraInstitutionDownloads,
  listenSideraInstitutionSearch,
  listenSideraInstitutionSession,
  listenSideraResearchSearch,
  navigateSideraInstitutionBrowserTab,
  listSideraInstitutionDownloads,
  openSideraInstitutionCurrentSource,
  openSideraInstitutionDownload,
  openSideraInstitutionResult,
  openSideraResearchResult,
  getInstitutionReadingRoute,
  probeSideraInstitution,
  reloadSideraInstitutionBrowser,
  revealSideraInstitutionDownload,
  resetSideraInstitutionBrowser,
  resetSideraInstitutionSession,
  restoreSideraInstitutionSession,
  retrySideraInstitutionDownload,
  selectSideraInstitutionBrowserTab,
  setSideraInstitutionBrowserShellBounds,
  setSideraInstitutionBrowserShellVisible,
  setSideraInstitutionBrowserVisible,
  shouldAcceptSideraResearchSearchState,
  shouldAcceptSideraInstitutionSearchEvent,
  sideraResearchSearchStateCursor,
  sideraInstitutionSearchStreamKey,
  startSideraInstitutionSearch,
  startSideraResearchSearch,
  stopSideraInstitutionBrowser,
  type SideraInstitutionCapabilityStatus,
  type SideraInstitutionAuthKind,
  type SideraInstitutionAuthState,
  type SideraInstitutionAuthStatus,
  type SideraInstitutionClientStatus,
  type SideraInstitutionEndpointStatus,
  type SideraInstitutionProbeResult,
  type SideraInstitutionBrowserState,
  type SideraInstitutionDownloadRecord,
  type SideraInstitutionSearchSnapshot,
  type SideraInstitutionSearchSource,
  type SideraInstitutionSessionState,
  type SideraInstitutionSearchEventCursor,
  type SideraNormalizedCandidateDraft,
  type SideraResearchSearchEventCursor,
  DEFAULT_SIDERA_RESEARCH_FILTERS,
  type SideraResearchSearchFilters,
  type SideraResearchSearchStartReason,
  type SideraResearchSearchState,
  type SideraResearchSearchSnapshot,
} from "./lib/sideraInstitution";
import {
  SIDERA_INSTITUTION_BROWSER_DEFAULT_RATIO,
  SIDERA_INSTITUTION_BROWSER_DIVIDER_WIDTH,
  SIDERA_INSTITUTION_BROWSER_LAYOUT_STORAGE_KEY,
  parseSideraInstitutionBrowserLayout,
  resolveSideraInstitutionSplitLayout,
  serializeSideraInstitutionBrowserLayout,
  type SideraInstitutionBrowserPresentation,
  type SideraInstitutionNarrowPane,
} from "./lib/sideraInstitutionLayout";
import {
  orderSideraResearchCandidates,
  paginateSideraResearchCandidates,
  shouldResetSideraResearchPresentation,
  sideraResearchFiltersAreActive,
  sideraResearchSnapshotKey,
  toggleSideraResearchPageSelection,
  type SideraResearchDisplayOrder,
} from "./lib/sideraResearchPresentation";

const SIDERA_AGENT_MOUNT_DEADLINE_MS = 20_000;
const SIDERA_IMMERSIVE_VISUAL_SOURCE_MISSING = "AGENT_IMMERSIVE_VISUAL_SOURCE_MISSING";

function isMissingImmersiveVisualSource(message: string) {
  return message.includes(SIDERA_IMMERSIVE_VISUAL_SOURCE_MISSING);
}

const documentReaderComposition = createDesktopDocumentReaderComposition({
  loadPdfJs: async () => await import("pdfjs-dist") as unknown as BundledPdfJsModule,
  workerUrl: pdfWorkerUrl,
  parserVersion: "pdfjs-dist@5.4.149",
});

const threeConsole = (THREE as unknown as {
  setConsoleFunction?: (handler: ((type: string, message: string, ...args: unknown[]) => void) | null) => void;
}).setConsoleFunction;

threeConsole?.((type, message, ...args) => {
  if (type === "warn" && message === "THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.") return;
  if (type === "error") {
    console.error(message, ...args);
    return;
  }
  if (type === "warn") {
    console.warn(message, ...args);
    return;
  }
  console.log(message, ...args);
});

import {
  clearTaskLogs,
  approveReport,
  countIndexedDbPapers,
  createProject,
  initializeDevAcceptanceProjects,
  deleteProject,
  exportBackupData,
  forEachIndexedDbPaperBatch,
  getActiveProject,
  getAiSettings,
  getAllTaskLogs,
  getHotspots,
  getPipelineJobs,
  getProjects,
  getReports,
  getTaskLogs,
  importMarkdownReports,
  replaceHotspots,
  replaceV20HotspotCache,
  replacePaperLibrary,
  reconcileInterruptedAiTaskLogs,
  reconcileInterruptedPipelineJobs,
  renameProject,
  restoreBackupData,
  saveAiSettings,
  saveHotspot,
  saveReport,
  DEFAULT_PROJECT_ID, saveProjectLiteratureReport,
  scopedId,
  saveReportWithTaskLog,
  saveTaskLog,
  seedResearchDataIfEmpty,
  setActiveProject as activateProject,
  updatePipelineJob,
} from "./data/researchStore";
import {
  generateBilingualKeyword,
  generateResearchReport,
  reviseResearchReport,
  testAiConnection,
} from "./ai/deepseek";
import { searchAcademicSources } from "./lib/searchSources";
import { deriveAnalysisProgress } from "./lib/analysisProgress";
import { GalaxyResultBrowser } from "./components/GalaxyResultBrowser";
import { resolveGalaxyResultPaperIntent, shouldShowGalaxyResultBrowser, type GalaxyResultPaperIntent } from "./lib/galaxyResultPresentation";
import { buildOfflineHotspotReport, formatHotspotEvidenceMarkdown, hotspotEvidenceToPapers } from "./lib/hotspotEvidenceReport";
import {
  loadPersistedHotspotEvidence,
  type HotspotEvidenceDiagnostics,
  type HotspotEvidenceLoadStatus,
} from "./lib/hotspotEvidenceLoader";
import {
  backupPaperLibrary,
  cancelAiTask,
  chooseChromeDriverFile,
  chooseExportDirectory,
  choosePaperImportFile,
  choosePdfFile,
  documentVersionKindLabels,
  paperReadingVersions, documentRoleLabels, saveDocumentVersionPreference, type DocumentVersionRole,
  chooseSqliteBackupFile,
  cloneImportReviewBatch,
  confirmDesktopAction,
  controlPaperFileImport,
  controlSemanticModeling,
  createImportReviewBatch,
  createImportReviewBatchFromSearch,
  deletePapersFromLibrary,
  discardImportReviewBatch,
  executeImportReviewCommit,
  checkSingleFullTextLibrary,
  getApp17GalaxyPayload,
  getImportReviewCommitStatus,
  getImportReviewCommitReceipt,
  getV20GalaxyPayload,
  getV20HotspotSnapshot,
  getLibraryMutationStatus,
  getLibrarySetupState,
  getSemanticEmbeddingCapabilities,
  getSemanticModelingPreview,
  getSemanticModelingStatus,
  getPaperLibraryFacets,
  getPaperLibraryStatus,
  getAppCredentialStatus,
  getPapersByIds,
  getDemoPaperSamplePath,
  isGalaxyVisualReviewMode,
  isDesktopRuntime,
  initializeLibrary,
  prepareLibraryDatabase,
  inspectPaperLibraryBackup,
  getPaperDocumentSnapshot,
  loadPdfMatchingCatalog,
  attachInstitutionDownloadToPaper,
  armImportReadFaultFixture,
  openInstitutionPaperSource,
  listImportReviewBatches,
  listImportReviewCommitHistory,
  loadApp17Galaxy,
  openExternalUrl,
  openPaperDocumentVersion,
  openImportReviewBatch,
  prepareImportReviewCommit,
  queryPaperLibrary,
  readMarkdownExports,
  runCleanerWorker,
  runClusterWorker,
  runDesktopHealthCheck,
  runLibraryCleanerWorker,
  runLibraryClusterWorker,
  setAppCredential,
  runLibraryPressureTest,
  startPaperFileImport,
  startMysqlPaperImport,
  restorePaperLibrary,
  rollbackImportReviewCommit,
  clearImportReadFaultFixture,
  saveImportReviewDecision,
  validateLibraryLocation,
  upsertPaperLibrary,
  writeTextFile,
  writeReportDocx,
  writeReportPdf,
  type DesktopHealthResult,
  type LibraryLocationValidation,
  type LibraryPressureTestResult,
  type LibrarySetupMode,
  type LibrarySetupState,
  type LibraryMutationStatus,
  type InitializeLibraryResult,
  type PaperFileImportProgress,
  type SideraImportCommitHistory,
  type SideraImportCommitPreview,
  type SideraImportCommitResult,
  type SideraImportCommitStatus,
  type SideraImportRollbackResult,
  type SideraImportCandidate,
  type SideraImportDecisionKind,
  type SideraImportReadFaultTarget,
  type SideraImportReviewBatch,
  type SideraDocumentVersionKind,
  type SideraPaperDocumentSnapshot,
  type SideraPaperSourceRecord,
  type SemanticEmbeddingCapabilities,
  type SemanticModelingStatus,
} from "./lib/desktop";
import { formatDateTime, nowIso } from "./lib/dates";
import { useModelingPreviewRuntime, type UseModelingPreviewRuntimeResult } from "./lib/useModelingPreviewRuntime";
import {
  galaxyBirthRunKey,
  reduceGalaxyBirthVisualState,
  type GalaxyBirthVisualStateV1,
} from "./lib/galaxyBirthVisualState";
import { createGalaxyBirthDevelopmentReviewFrames } from "./lib/galaxyBirthReviewFixture";
import {
  armGalaxyBirthAutoExpand,
  clearArmedGalaxyBirthAutoExpand,
  createGalaxyBirthAutoExpandState,
  dismissGalaxyBirthAutoExpand,
  observeGalaxyBirthRun,
  type GalaxyBirthAutoExpandState,
} from "./lib/galaxyBirthAutoExpand";
import { analyzePaperImport } from "./lib/importers";
import { auditReport, buildReportEvidenceProfile, evaluateReportQuality, literatureBibliography, reportToHtml } from "./lib/references";
import type {
  ActiveView,
  AiSettings,
  AiParameterTemplate,
  App17GalaxyHotspotPoint,
  App17GalaxyPayload,
  DataBackup,
  DashboardData,
  Hotspot,
  HotspotEvidenceBundle,
  ImportPreview,
  Paper,
  PaperLibraryFacets,
  PaperLibrarySort,
  PaperLibraryStatus,
  PaperQueryInput,
  PaperQueryResult,
  PipelineJob,
  Project,
  ReportAudit,
  ReportGenerationOptions,
  ResearchReport,
  SearchOptions,
  SourceKind,
  TaskLog,
  V20HotspotSnapshot,
} from "./types";
import { DISCIPLINES } from "./types";

const navItems: Array<{ id: ActiveView; label: string; icon: LucideIcon; hint: string }> = [
  { id: "dashboard", label: "总览", icon: Home, hint: "流程与状态" },
  { id: "agent", label: "研究 Agent", icon: Bot, hint: "监督式研究" },
  { id: "search", label: "文献工作台", icon: Search, hint: "检索与导入" },
  { id: "pipeline", label: "分析流水线", icon: Activity, hint: "清洗与建模" },
  { id: "galaxy", label: "科研星图", icon: Orbit, hint: "热点空间" },
  { id: "hotspots", label: "热点库", icon: Atom, hint: "编辑与报告" },
  { id: "reports", label: "报告库", icon: FileText, hint: "历史产物" },
  { id: "logs", label: "任务日志", icon: Database, hint: "输入输出" },
  { id: "health", label: "健康检查", icon: ShieldCheck, hint: "系统诊断" },
  { id: "about", label: "关于", icon: BookOpen, hint: "架构依赖" },
  { id: "settings", label: "设置", icon: Settings, hint: "模型目录" },
];

const sourceOptions: Array<{ id: SourceKind; label: string; description: string }> = [
  { id: "openalex", label: "OpenAlex", description: "开放学术知识图谱" },
  { id: "arxiv", label: "arXiv", description: "预印本与前沿论文" },
  { id: "cnki", label: "CNKI", description: "桌面端后台检索" },
];

const paperSourceOptions: Array<{ value: SourceKind; label: string }> = [
  { value: "openalex", label: "OpenAlex" },
  { value: "arxiv", label: "arXiv" },
  { value: "cnki", label: "CNKI" },
  { value: "local", label: "本地导入" },
  { value: "institution", label: "机构资源" },
];

const librarySortLabels: Record<PaperLibrarySort, string> = {
  newest: literatureRankLabels.newest, foundation: literatureRankLabels.foundation, reproduce: literatureRankLabels.reproduce,
  oldest: "年份最早", title: "标题",
};
const librarySortOptions = Object.entries(librarySortLabels).map(([value, label]) => ({ value, label }));

const defaultReportOptions: ReportGenerationOptions = {
  structure: "standard",
  targetLength: "medium",
  citationDensity: "medium",
  tone: "formal",
  includeFutureDirections: true,
};

const reportTemplates: AiParameterTemplate[] = [
  {
    id: "quick-draft",
    name: "快速草稿",
    description: "中等篇幅、标准结构、适合先看方向。",
    options: { structure: "standard", targetLength: "short", citationDensity: "medium", tone: "draft", includeFutureDirections: true },
  },
  {
    id: "strict-review",
    name: "严谨综述",
    description: "高引用密度、正式语气、适合课程设计正文。",
    options: { structure: "problem-method", targetLength: "medium", citationDensity: "high", tone: "formal", includeFutureDirections: true },
  },
  {
    id: "long-depth",
    name: "长篇深度报告",
    description: "长篇、比较结构、强化证据差异和未来方向。",
    options: { structure: "comparison", targetLength: "long", citationDensity: "high", tone: "critical", includeFutureDirections: true },
  },
];

const reportTemplateStorageKey = "research-hotspots-report-templates-v7";
const importRecoveryGuidance = {
  safeToRerun: true,
  batchSize: 1000,
  strategy: "如果导入中断或被取消，可重新选择同一个源文件执行大文件直导；已写入的记录会更新，未写入的记录会继续插入。",
};

type ImportJobState = {
  status: "running" | "paused" | "cancelled" | "done" | "failed";
  total: number;
  written: number;
  inserted: number;
  updated: number;
  invalidRows?: number;
  duplicateRows?: number;
  startedAt: number;
  taskId?: string;
  fileName?: string;
  message?: string;
  recovery?: typeof importRecoveryGuidance;
};

type PaperGroupVisit = { id: string; returnTo: ReadingListReturn; fromOverview: boolean };

type SearchFocusIntent = {
  query: string;
  paperGroup?: PaperGroupVisit;
  evidenceGroupId?: string;
  questionId?: string;
  materialId?: string;
  questionReportId?: string;
  questionBatchId?: string;
  returnToGalaxy?: boolean;
  returnToOnlineLibrary?: boolean;
  comparisonPaperIds?: string[];
  readSelectedPapers?: boolean;
  readingListAction?: ReadingListAction;
  readingListCandidateId?: string;
  trackingCandidateOrigin?: string;
  hotspotRun?: HotspotRunLocation;
  field?: string;
  paperId?: string;
  exactResultPaper?: GalaxyResultPaperIntent;
  literatureScopeKey?: string;
  timestamp: number;
};

type AppNoticeKind = "success" | "info" | "error";
type AppNoticeScope = "institution-sso" | "institution-search" | "import-review";

type AppNotice = {
  id: number;
  message: string;
  kind: AppNoticeKind;
  scope?: AppNoticeScope;
  scopeRevision?: number;
  dismissAfterMs?: number;
};

type AppNoticeHandler = (
  message: string,
  kind?: AppNoticeKind,
  options?: { scope?: AppNoticeScope; scopeRevision?: number; dismissAfterMs?: number },
) => void;

type AppNoticeScopeClearHandler = (scope: AppNoticeScope) => number;

type ImportReviewReadDiagnostic = {
  state: "idle" | "ready" | "error";
  message?: string;
};

type ImportReviewReadDiagnostics = {
  batches: ImportReviewReadDiagnostic;
  status: ImportReviewReadDiagnostic;
  history: ImportReviewReadDiagnostic;
};

type SideraAgentActivityStatus =
  | "idle"
  | "generating"
  | "awaiting-approval"
  | "complete"
  | "failed";

type SideraAgentTerminalActivity = Extract<SideraAgentActivityStatus, "complete" | "failed"> | null;

type SideraAgentActivity = {
  status: SideraAgentActivityStatus;
  label: string;
  canStop: boolean;
};

function resolveSideraAgentActivity(input: {
  generating: boolean;
  toolApproval: SideraToolApprovalRequest | null;
  terminal: SideraAgentTerminalActivity;
}): SideraAgentActivity {
  if (input.toolApproval) {
    return { status: "awaiting-approval", label: "Agent 等待工具审批", canStop: false };
  }
  if (input.generating) {
    return { status: "generating", label: "Agent 正在回答", canStop: true };
  }
  if (input.terminal === "complete") {
    return { status: "complete", label: "Agent 回答已完成", canStop: false };
  }
  if (input.terminal === "failed") {
    return { status: "failed", label: "Agent 回答失败", canStop: false };
  }
  return { status: "idle", label: "", canStop: false };
}

type HotspotFocusIntent = {
  hotspotId: string;
  timestamp: number;
};

type DocumentEvidenceFocusIntent = {
  paperId: string;
  materialId?: string;
  companion?: ReportQuestionDocument["companion"];
  readingListId?: string;
  readingListFilter?: ReadingListReturn["filter"];
  usage?: ReadingListReturn["usage"];
  overviewOrigin?: string;
  startPage?: number;
  questionId?: string;
  trackingOrigin?: string;
  editionPair?: { original: DocumentEvidenceAnchor; visit?: VersionReviewVisit; cell?: ComparisonCellLocation };
  versionEvidence?: EvidenceContainer & { originalKey: string; label: string };
  versionId: string;
  title: string;
  anchor?: DocumentEvidenceAnchor;
  initialReaderState?: DocumentReaderState;
  translationJobId?: string;
  prepareOnly?: boolean;
  translationRequest?: ReadingTranslationRequest;
  scopeKey: string;
  returnView: ActiveView;
  timestamp: number;
};

function exactLiteratureReadingState(item: RecentReading): DocumentReaderState {
  return { documentVersionId: item.versionId, pageNumber: item.page,
    updatedAtMs: item.updatedAt, scrollOffset: item.scrollOffset ?? 0, scale: item.scale ?? 1 };
}

type LiteratureWorkspaceTab = "library" | "institution" | "ingest" | "analysis";

type LiteratureReportFocus = {
  reportId: string;
  scopeKey: string;
  origin?: string;
  referenceIndex?: number;
  reviewVisit?: VersionReviewVisit;
};

type PaperLibraryBootstrapSnapshot = {
  identity: string;
  databasePath: string;
  projectId: string;
  libraryRevision: number;
  facets: PaperLibraryFacets;
  page: PaperQueryResult;
};

type PaperDocumentPanelLoadResult = {
  snapshot: SideraPaperDocumentSnapshot;
  downloads: SideraInstitutionDownloadRecord[];
};

type PipelineStepId = "prepare" | "clean" | "cluster" | "result";

type PipelineStepState = "pending" | "running" | "done" | "failed";

const PIPELINE_EXECUTION_SESSION_ID = globalThis.crypto?.randomUUID?.()
  ?? `pipeline-${Date.now()}-${Math.random().toString(36).slice(2)}`;

type GalaxyLoadPhase = "idle" | "cache" | "mysql" | "ready" | "error";

type GalaxySessionState = {
  payload: App17GalaxyPayload | null;
  loading: boolean;
  error: string;
  notice: string;
  phase: GalaxyLoadPhase;
};

type GalaxyVisualReviewIntent = {
  field?: string;
  topic?: number;
  paperId?: string;
  stage: "overview" | "system" | "paper";
  preset?: GalaxyReviewCameraPreset;
};

function readGalaxyVisualReviewIntent(): GalaxyVisualReviewIntent | undefined {
  if (!isGalaxyVisualReviewMode() || typeof window === "undefined") return undefined;
  const params = new URLSearchParams(window.location.search);
  const parsedTopic = Number(params.get("topic"));
  const requestedStage = params.get("stage");
  const requestedPreset = params.get("preset");
  const preset: GalaxyReviewCameraPreset | undefined = requestedPreset === "global"
    || requestedPreset === "interwoven"
    || requestedPreset === "system-small"
    || requestedPreset === "system-medium"
    || requestedPreset === "system-large"
    ? requestedPreset
    : undefined;
  return {
    field: params.get("field")?.trim() || undefined,
    topic: params.has("topic") && Number.isFinite(parsedTopic) ? parsedTopic : undefined,
    paperId: params.get("paperId")?.trim() || undefined,
    stage: requestedStage === "system" || requestedStage === "paper" ? requestedStage : "overview",
    preset,
  };
}

function formatVisualReviewTimestamp(value?: string) {
  if (!value) return "未知时间";
  const unixMatch = /^unix-ms:(\d+)$/.exec(value);
  const date = unixMatch ? new Date(Number(unixMatch[1])) : new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("zh-CN", { hour12: false });
}

const EMPTY_GALAXY_SESSION: GalaxySessionState = {
  payload: null,
  loading: false,
  error: "",
  notice: "",
  phase: "idle",
};

function galaxySessionCacheKey(databaseDir: string, projectId: string) {
  return `${databaseDir.trim().toLowerCase()}::${projectId}`;
}

function normalizePaperLibraryPath(value?: string) {
  return (value ?? "").trim().replace(/\\/g, "/").toLowerCase();
}

function paperLibraryReadIdentity(databasePath: string, projectId: string, libraryRevision: number) {
  return `${normalizePaperLibraryPath(databasePath)}::${projectId}::r${libraryRevision}`;
}

function paperLibraryQueryKey(identity: string, input: PaperQueryInput) {
  return JSON.stringify([
    identity,
    input.query?.trim() ?? "",
    input.source ?? "all",
    input.field ?? "all",
    input.year ?? null,
    input.limit ?? 20,
    input.offset ?? 0,
    input.sort ?? "newest",
  ]);
}

function paperPageFromBootstrap(
  bootstrap: PaperLibraryBootstrapSnapshot | null,
  input: PaperQueryInput,
) {
  if (!bootstrap) return null;
  if (
    input.query?.trim()
    || (input.source && input.source !== "all")
    || (input.field && input.field !== "all")
    || input.year !== undefined
    || (input.sort && input.sort !== "newest")
  ) return null;
  const limit = Math.max(1, input.limit ?? 20);
  const offset = Math.max(0, input.offset ?? 0);
  const requiredRows = Math.min(bootstrap.page.total, offset + limit);
  if (offset < bootstrap.page.total && requiredRows > bootstrap.page.rows.length) return null;
  return {
    rows: bootstrap.page.rows.slice(offset, offset + limit),
    total: bootstrap.page.total,
    limit,
    offset,
    queryMs: bootstrap.page.queryMs,
  } satisfies PaperQueryResult;
}

type SharedInFlightRequest<T> = {
  promise: Promise<T>;
  started: boolean;
};

const EMPTY_BIRTH_OBSERVER_PAYLOAD: App17GalaxyPayload = {
  ready: false,
  message: "星系诞生观测站正在等待真实建模事件。",
  source: "none",
  mode: "nebula",
  generatedAt: "",
  paperCount: 0,
  hotspotCount: 0,
  topicCount: 0,
  fields: [],
  papers: [],
  hotspots: [],
};

const BIRTH_OBSERVER_COMMAND = { kind: "fit", nonce: 0 } as const;

function shareInFlight<T>(
  requests: Map<string, Promise<T>>,
  key: string,
  start: () => Promise<T>,
): SharedInFlightRequest<T> {
  const current = requests.get(key);
  if (current) return { promise: current, started: false };
  const promise = start();
  requests.set(key, promise);
  const clear = () => {
    if (requests.get(key) === promise) requests.delete(key);
  };
  void promise.then(clear, clear);
  return { promise, started: true };
}

const paperLibraryPageRequests = new Map<string, Promise<PaperQueryResult>>();
const paperDocumentPanelRequests = new Map<string, Promise<PaperDocumentPanelLoadResult>>();

function requestPaperLibraryPageOnce(identity: string, input: PaperQueryInput) {
  return shareInFlight(
    paperLibraryPageRequests,
    paperLibraryQueryKey(identity, input),
    () => queryPaperLibrary(input),
  );
}

function requestPaperDocumentPanelOnce(input: {
  databaseDir?: string;
  projectId: string;
  paperId: string;
  refreshRevision: number;
}) {
  const key = JSON.stringify([
    normalizePaperLibraryPath(input.databaseDir),
    input.projectId,
    input.paperId,
    input.refreshRevision,
  ]);
  return shareInFlight(
    paperDocumentPanelRequests,
    key,
    async () => {
      const [snapshot, downloads] = await Promise.all([
        getPaperDocumentSnapshot({
          databaseDir: input.databaseDir,
          projectId: input.projectId,
          paperId: input.paperId,
        }),
        listSideraInstitutionDownloads(),
      ]);
      return { snapshot, downloads };
    },
  ).promise;
}

export default function App() {
  const galaxyVisualReview = isGalaxyVisualReviewMode();
  const agentVisualReviewScenario = useMemo(readAgentVisualReviewScenario, []);
  const galaxyVisualReviewIntent = useMemo(readGalaxyVisualReviewIntent, []);
  const bypassSideraBoot = galaxyVisualReview || Boolean(agentVisualReviewScenario);
  const [activeView, setActiveView] = useState<ActiveView>(() => galaxyVisualReview ? "galaxy" : "agent");
  const [galaxyVisited, setGalaxyVisited] = useState(galaxyVisualReview);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [libraryBootstrap, setLibraryBootstrap] = useState<PaperLibraryBootstrapSnapshot | null>(null);
  const [libraryStatus, setLibraryStatus] = useState<PaperLibraryStatus | null>(null);
  const [librarySetupState, setLibrarySetupState] = useState<LibrarySetupState | null>(null);
  const [librarySetupRequired, setLibrarySetupRequired] = useState(false);
  const [libraryFacets, setLibraryFacets] = useState<PaperLibraryFacets | null>(null);
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [v20Snapshot, setV20Snapshot] = useState<V20HotspotSnapshot | null>(null);
  const [libraryMutationStatus, setLibraryMutationStatus] = useState<LibraryMutationStatus | null>(null);
  const [reports, setReports] = useState<ResearchReport[]>([]);
  const [jobs, setJobs] = useState<PipelineJob[]>([]);
  const [storedTaskLogs, setTaskLogs] = useState<TaskLog[]>([]);
  const [storedAllTaskLogs, setAllTaskLogs] = useState<TaskLog[]>([]);
  const [translationLogReturn, setTranslationLogReturn] = useState<{ scope: string; id: string }>();
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [piConversationTurns, setPiConversationTurns] = useState<SideraConversationTurn[]>([]);
  const [piConversations, setPiConversations] = useState<SideraConversationSummary[]>([]);
  const [piActiveConversation, setPiActiveConversation] = useState<SideraConversationSummary | null>(null);
  const [piConversationLoading, setPiConversationLoading] = useState(false);
  const [piSessionStats, setPiSessionStats] = useState<SideraSessionStats | null>(null);
  const [piToolApproval, setPiToolApproval] = useState<SideraToolApprovalRequest | null>(null);
  const [piGenerating, setPiGenerating] = useState(false);
  const [piConversationError, setPiConversationError] = useState("");
  const [piConversationActivities, setPiConversationActivities] = useState<Record<string, PiConversationActivity>>({});
  const [agentToolsKey, setAgentToolsKey] = useState("");
  const [agentResearchContext, setAgentResearchContext] = useState<AgentResearchContext | null>(null);
  const agentWorkspaceMemoryRef = useRef(new AgentWorkspaceMemory());
  const [agentScopeRestoreIssue, setAgentScopeRestoreIssue] = useState("");
  const agentResearchContextRef = useRef(agentResearchContext);
  agentResearchContextRef.current = agentResearchContext;
  const [agentReadingDraftIntent, setAgentReadingDraftIntent] = useState<AgentReadingDraftIntent | null>(null);
  const [institutionSourceRequestNonce, setInstitutionSourceRequestNonce] = useState(0);
  const [topicQuestion, setTopicQuestion] = useState<{
    context: Extract<AgentResearchContext, { kind: "hotspot" }>; origin: AgentReadingOrigin;
    from: "galaxy" | "hotspots"; pending: boolean;
  }>();
  const [institutionAcquisitionHandoff, setInstitutionAcquisitionHandoff] = useState<InstitutionAcquisitionHandoff | null>(null);
  const institutionHandoffNonce = useRef(0);
  const agentReadingNonceRef = useRef(0);
  const agentReadingAcceptedNonceRef = useRef(0);
  const agentReadingConversationRevisionRef = useRef(0);
  const agentDatabaseDir = libraryStatus?.databaseDir.trim() || settings?.databaseDir.trim() || "";
  const agentWorkspaceKey = agentResearchWorkspaceKey(agentDatabaseDir, activeProject?.id ?? "");
  const workspaceReports = useMemo(() => reports.filter((report) =>
    (report.projectId ?? DEFAULT_PROJECT_ID) === activeProject?.id && reportInLiteratureWorkspace(report, agentWorkspaceKey)),
  [reports, activeProject?.id, agentWorkspaceKey]);
  const { state: agentTools, update: setAgentTools, ready: agentToolsReady,
    notice: agentToolRestoreNotice, sessionKey: agentToolSessionKey,
    adoptInitialConversation: adoptAgentToolsForConversation } =
    useAgentConversationTools({ workspaceKey: agentWorkspaceKey, conversationId: piActiveConversation?.id ?? null },
      { snapshotId: v20Snapshot?.projectId === activeProject?.id ? v20Snapshot?.snapshotId : undefined,
        hotspotIds: v20Snapshot?.projectId === activeProject?.id ? v20Snapshot?.hotspots.map((hotspot) => hotspot.id) ?? null : null });
  const currentAgentWorkspaceKey = useRef(agentWorkspaceKey);
  const agentWorkspaceEpoch = useRef(0);
  if (currentAgentWorkspaceKey.current !== agentWorkspaceKey) agentWorkspaceEpoch.current += 1;
  currentAgentWorkspaceKey.current = agentWorkspaceKey;
  const agentToolsVisible = activeView === "agent" && agentTools.open && agentToolsKey === agentWorkspaceKey;
  useEffect(() => {
    agentWorkspaceMemoryRef.current.invalidateRestores();
    setAgentScopeRestoreIssue("");
    setAgentToolsKey(""); setAgentResearchContext(null);
    setAgentReadingDraftIntent(null);
    setInstitutionAcquisitionHandoff(null);
  }, [agentWorkspaceKey]);
  const researchConversationRef = useRef(piActiveConversation?.id);
  useEffect(() => {
    const previous = researchConversationRef.current;
    researchConversationRef.current = piActiveConversation?.id;
    if (previous !== piActiveConversation?.id) setAgentReadingDraftIntent(null);
    if (previous !== piActiveConversation?.id) {
      // applyPiConversationSnapshot restores this conversation's own scope.
      // Invalidate view handoffs only; do not clear the scope after restoring it.
      setInstitutionAcquisitionHandoff(null);
    }
  }, [piActiveConversation?.id, agentWorkspaceKey]);
  const openAgentReader = (request: Omit<AgentReaderRequest, "nonce">) => {
    setAgentToolsKey(agentWorkspaceKey);
    setAgentTools((value) => openAgentPaper(value, request));
  };
  const openExistingAgentDocument = (paperId: string, versionId: string, title: string) => {
    openAgentReader({ paperId, versionId, title });
    setActiveView("agent");
  };
  const [piAgentTerminalActivity, setPiAgentTerminalActivity] =
    useState<SideraAgentTerminalActivity>(null);
  const [searchFocusIntent, setSearchFocusIntent] = useState<SearchFocusIntent | null>(null);
  const [browseReadingTrip, setBrowseReadingTrip] = useState<BrowseReadingTrip>();
  const browseReading = browseReadingTrip?.scope === agentWorkspaceKey ? browseReadingTrip : undefined;
  useEffect(() => {
    if (browseReadingTrip && (browseReadingTrip.scope !== agentWorkspaceKey || (activeView !== "search" && activeView !== browseReadingTrip.view))) {
      setBrowseReadingTrip(undefined);
    }
  }, [activeView, agentWorkspaceKey, browseReadingTrip]);
  const [documentEvidenceFocusIntent, setDocumentEvidenceFocusIntent] =
    useState<DocumentEvidenceFocusIntent | null>(null);
  const [literatureReportFocus, setLiteratureReportFocus] = useState<LiteratureReportFocus | null>(null);
  const [literatureComparisonId, setLiteratureComparisonId] = useState("");
  const [overviewReadingReturn, setOverviewReadingReturn] = useState<{ scope: string; target: ReadingListReturn }>();
  const [overviewReviewReturn, setOverviewReviewReturn] = useState<{ scope: string; visit: VersionReviewVisit }>();
  const [literatureCellFocus, setLiteratureCellFocus] = useState<{ scope: string; origin: string } | null>(null);
  const [snapshotComparisonFocus, setSnapshotComparisonFocus] = useState<{ scope: string; focus: SnapshotViewFocus } | null>(null);
  const [hotspotRunFocus, setHotspotRunFocus] = useState<{ scope: string; location: HotspotFollowLocation }>();
  useEffect(() => {
    if (activeView !== "hotspots" && !(activeView === "search" && browseReading?.view === "hotspots")) setSnapshotComparisonFocus(null);
    if (activeView !== "dashboard") setHotspotRunFocus(undefined);
  }, [activeView, browseReading?.view]);
  const [discoveryPrefill, setDiscoveryPrefill] = useState<(LiteratureSearchPrefill & { scope: string }) | null>(null);
  const [overviewQuestion, setOverviewQuestion] = useState<{ scope: string; id: string } | null>(null);
  const [trackingReturn, setTrackingReturn] = useState<{ scope: string; origin: string } | null>(null);
  const [watchTaskVisit, setWatchTaskVisit] = useState<{ scope: string; view: "logs" | "pipeline"; itemId: string; origin: string }>();
  const activeWatchTask = watchTaskVisit?.scope === agentWorkspaceKey ? watchTaskVisit : undefined;
  useEffect(() => { if (activeView !== "dashboard") setOverviewQuestion(null); }, [activeView]);
  const [weeklyDraft, setWeeklyDraft] = useState<{ scope: string; query: string; sources?: DiscoverySource[] } | null>(null);
  const [recentComparison, setRecentComparison] = useState<{ scope: string; id: string } | null>(null);
  const [literatureWorkspaceTab, setLiteratureWorkspaceTab] = useState<LiteratureWorkspaceTab | null>(null);
  useEffect(() => {
    if (searchFocusIntent?.paperGroup && (activeView !== "search" || literatureWorkspaceTab !== "analysis")) setSearchFocusIntent(null);
  }, [activeView, literatureWorkspaceTab, searchFocusIntent]);
  const [documentReaderActive, setDocumentReaderActive] = useState(false);
  const [documentIndexActivity, setDocumentIndexActivity] = useState<DocumentIndexSnapshot | null>(null);
  const [institutionSession, setInstitutionSession] = useState<SideraInstitutionSessionState | null>(null);
  const [institutionSearchSnapshots, setInstitutionSearchSnapshots] = useState<
    Record<SideraInstitutionSearchSource, SideraInstitutionSearchSnapshot | null>
  >({ "academic-discovery": null, catalog: null });
  const [researchSearchState, setResearchSearchState] = useState<SideraResearchSearchState | null>(null);
  const [researchSearchQuery, setResearchSearchQuery] = useState("人工智能");
  const [selectedResearchCandidateIds, setSelectedResearchCandidateIds] = useState<string[]>([]);
  const [institutionBrowserPresentation, setInstitutionBrowserPresentation] =
    useState<SideraInstitutionBrowserPresentation>("closed");
  const [institutionTerminalActivity, setInstitutionTerminalActivity] = useState<"complete" | "failed" | null>(null);
  const [hotspotFocusIntent, setHotspotFocusIntent] =
    useState<HotspotFocusIntent | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<AppNotice | null>(null);
  const [agentNavigationOpen, setAgentNavigationOpen] = useState(false);
  const [edgeNavigationPhase, setEdgeNavigationPhase] = useState<"idle" | "arming" | "open">("idle");
  const [edgeNavigationOpenedBy, setEdgeNavigationOpenedBy] = useState<"edge" | "keyboard" | null>(null);
  const [titleBarToolsHost, setTitleBarToolsHost] = useState<HTMLDivElement | null>(null);
  const [windowGeometryTransitionActive, setWindowGeometryTransitionActive] = useState(false);
  const [sideraBootPhase, setSideraBootPhase] = useState<SideraBootPhase>(
    bypassSideraBoot ? "ready" : "booting-data",
  );
  const [sideraSplashMounted, setSideraSplashMounted] = useState(!bypassSideraBoot);
  const [sideraSplashExiting, setSideraSplashExiting] = useState(false);
  const [sideraBootStatusVisible, setSideraBootStatusVisible] = useState(false);
  const [sideraBootError, setSideraBootError] = useState("");
  const [sideraStaticBackground, setSideraStaticBackground] = useState(false);
  const [sideraStaticFallbackAllowed, setSideraStaticFallbackAllowed] = useState(false);
  const [sideraBootRevision, setSideraBootRevision] = useState(0);
  const [agentMountRevision, setAgentMountRevision] = useState(0);
  const [pipelineSpatialState, setPipelineSpatialState] = useState<SideraPipelineSpatialState>({
    active: false,
    progress: 0,
    paused: false,
  });
  const sideraBootStartedAtRef = useRef(performance.now());
  const sideraSplashMountedRef = useRef(!bypassSideraBoot);
  const sideraAgentStartupSettledRef = useRef(bypassSideraBoot);
  const sideraAgentFirstFrameReadyRef = useRef(bypassSideraBoot);
  const sideraMissingVisualFallbackStartedRef = useRef(false);
  const agentBackgroundLifecycleRef = useRef<AgentBackgroundLibraryLifecycle>({
    identity: "",
    epoch: 0,
  });
  const edgeNavigationTimerRef = useRef<number | null>(null);
  const edgeNavigationCloseTimerRef = useRef<number | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const institutionWorkbenchScrollTopRef = useRef(0);
  const institutionBrowserImmersiveActiveRef = useRef(false);
  const galaxySessionsRef = useRef(new Map<string, GalaxySessionState>());
  const galaxyRequestsRef = useRef(new Map<string, Promise<void>>());
  const galaxyRequestTokensRef = useRef(new Map<string, object>());
  const refreshRequestSequenceRef = useRef(0);
  const piSessionRef = useRef<SideraPiSessionInfo | null>(null);
  const piRuntimesRef = useRef(new PiConversationRuntimes());
  const piPersistQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const piRuntimeResetRef = useRef<Promise<void>>(Promise.resolve());
  const piActiveConversationRef = useRef<SideraConversationSummary | null>(null);
  const piConversationTurnsRef = useRef<SideraConversationTurn[]>([]);
  const piCheckpointTimerRef = useRef(0);
  const piPendingCheckpointIdsRef = useRef(new Set<string>());
  const piConversationScopeRevisionRef = useRef(0);
  const piConversationNavigationRequestRef = useRef(0);
  const getAgentReadingOrigin = (): AgentReadingOrigin => ({
    workspaceKey: currentAgentWorkspaceKey.current, workspaceEpoch: agentWorkspaceEpoch.current,
    conversationId: piActiveConversationRef.current?.id ?? null,
    conversationRevision: piConversationScopeRevisionRef.current + agentReadingConversationRevisionRef.current,
  });
  const agentReadingOrigin = getAgentReadingOrigin();
  const piActiveTurnRef = useRef<{ sessionId: string; messageId: string; revision: number } | null>(null);
  const piTurnSettledWaitersRef = useRef(new Map<string, Set<() => void>>());
  const piConfigKeyRef = useRef("");
  const activeViewRef = useRef(activeView);
  const piAgentActivityTimerRef = useRef(0);
  const institutionActivityTimerRef = useRef(0);
  const institutionSearchEventCursorsRef = useRef(
    new Map<string, SideraInstitutionSearchEventCursor>(),
  );
  const institutionSessionRef = useRef<SideraInstitutionSessionState | null>(null);
  const institutionRestoreAttemptedRef = useRef(false);
  const researchSearchEventCursorRef = useRef<SideraResearchSearchEventCursor | null>(null);
  const researchSearchStateRef = useRef<SideraResearchSearchState | null>(null);
  const researchSearchSubmitRef = useRef<{
    query: string;
    requestKey: string;
    startReason: SideraResearchSearchStartReason;
    clientRequestId: string;
    pending: boolean;
  } | null>(null);
  const researchDisplayedSnapshotKeyRef = useRef<string | null>(null);
  const noticeSequenceRef = useRef(0);
  const noticeScopeRevisionsRef = useRef(new Map<AppNoticeScope, number>());
  const [, refreshGalaxySessions] = useState(0);
  const piDatabaseDir = libraryStatus?.databaseDir.trim()
    || settings?.databaseDir.trim()
    || "";
  const modelingPreviewRuntime = useModelingPreviewRuntime({
    databaseDir: settings?.databaseDir,
    projectId: activeProject?.id,
    enabled: !galaxyVisualReview,
  });
  const [galaxyBirthVisualState, setGalaxyBirthVisualState] = useState<GalaxyBirthVisualStateV1 | null>(null);

  useEffect(() => {
    setGalaxyBirthVisualState((current) => reduceGalaxyBirthVisualState(current, {
      snapshot: modelingPreviewRuntime.snapshot,
      lastEventKind: modelingPreviewRuntime.lastEventKind,
      recoveredFromBackend: modelingPreviewRuntime.recoveredFromBackend,
      updateMeta: modelingPreviewRuntime.updateMeta,
    }));
  }, [
    modelingPreviewRuntime.lastEventKind,
    modelingPreviewRuntime.recoveredFromBackend,
    modelingPreviewRuntime.scopeKey,
    modelingPreviewRuntime.snapshot,
    modelingPreviewRuntime.updateMeta,
  ]);

  useEffect(() => {
    if (
      !settings
      || !activeProject
      || agentBackgroundLifecycleRef.current.identity
    ) return;
    agentBackgroundLifecycleRef.current = {
      ...agentBackgroundLifecycleRef.current,
      identity: agentBackgroundLibraryIdentity(settings.databaseDir, activeProject.id),
    };
  }, [activeProject, settings]);

  const showNotice = useCallback<AppNoticeHandler>((message, kind = "info", options) => {
    if (
      kind === "error"
      && options?.scope === "institution-sso"
      && institutionSessionRef.current?.databaseAuth.status === "ready"
    ) return;
    const currentScopeRevision = options?.scope
      ? noticeScopeRevisionsRef.current.get(options.scope) ?? 0
      : undefined;
    if (
      options?.scope
      && options.scopeRevision !== undefined
      && options.scopeRevision !== currentScopeRevision
    ) return;
    noticeSequenceRef.current += 1;
    const scopeRevision = options?.scope
      ? options.scopeRevision ?? (currentScopeRevision ?? 0) + 1
      : undefined;
    if (options?.scope && scopeRevision !== undefined) {
      noticeScopeRevisionsRef.current.set(options.scope, scopeRevision);
    }
    setNotice({
      id: noticeSequenceRef.current,
      message,
      kind,
      scope: options?.scope,
      scopeRevision,
      dismissAfterMs: options?.dismissAfterMs,
    });
  }, []);

  const projectLiterature = useProjectLiterature(activeProject?.id ?? "", agentWorkspaceKey,
    Boolean(activeProject?.id && agentDatabaseDir && settings?.databaseDir) && isDesktopRuntime(), showNotice);
  const literatureTracking = useLiteratureTracking(projectLiterature, agentDatabaseDir, activeProject?.id ?? "", (text) => showNotice(text, "info"));
  const documentProcessing = useDocumentProcessing(projectLiterature, activeProject?.id ?? "", settings ?? undefined, documentReaderComposition);
  useEffect(() => {
    if (activeView !== "logs" || !activeProject?.id) return;
    let current = true;
    void getAllTaskLogs().then(rows => {
      if (!current || currentAgentWorkspaceKey.current !== agentWorkspaceKey) return;
      setAllTaskLogs(rows); setTaskLogs(rows.filter(log => (log.projectId ?? DEFAULT_PROJECT_ID) === activeProject.id));
    }).catch(error => {
      if (current) showNotice(error instanceof Error ? error.message : "任务日志读取失败。", "error");
    });
    return () => { current = false; };
  }, [activeView, activeProject?.id, agentWorkspaceKey, literatureTracking.running, documentProcessing.active, showNotice]);
  const watchLogRuns = useMemo(() => watchRunsByLog(projectLiterature.data?.watches, activeProject?.id ?? ""),
    [projectLiterature.data?.watches, activeProject?.id]);
  const translationJobs = projectLiterature.data?.translationJobs;
  const translationByLog = useMemo(() => {
    const jobs = new Map<string, TranslationJob>();
    if (activeProject) {
      for (const job of translationJobs ?? []) jobs.set(scopedId(activeProject.id, job.id), job);
    }
    return jobs;
  }, [translationJobs, activeProject?.id]);
  const { taskLogs, allTaskLogs } = useMemo(() => {
    const display = (log: TaskLog) => displayTranslationLog(log,
      (log.projectId ?? DEFAULT_PROJECT_ID) === activeProject?.id ? translationByLog.get(log.id) : undefined);
    return { taskLogs: storedTaskLogs.map(display), allTaskLogs: storedAllTaskLogs.map(display) };
  }, [storedTaskLogs, storedAllTaskLogs, translationByLog, activeProject?.id]);
  const openTranslation: OpenTranslation = (job, page) => {
    if (!activeProject || translationByLog.get(scopedId(activeProject.id, job.id)) !== job || !job.pages.includes(page)) return;
    setDocumentEvidenceFocusIntent({ paperId: job.paperId, versionId: job.versionId, title: job.title, translationJobId: job.id, prepareOnly: job.prepareOnly,
      initialReaderState: { documentVersionId: job.versionId, pageNumber: page, scrollOffset: 0, scale: 1, updatedAtMs: Date.now() },
      scopeKey: agentWorkspaceKey, returnView: activeView, timestamp: Date.now() });
    setActiveView("search");
  };
  const translationTasks = <>
    <BatchDocumentTasks runner={documentProcessing} onOpen={openTranslation} />
    <TranslationTaskList key={agentWorkspaceKey} jobs={translationJobs?.filter(job => !job.batchId)} onOpen={openTranslation} />
  </>;
  function openAgentTranslation(request: ReadingTranslationRequest) {
    if (piConversationLoading || activeViewRef.current !== "agent" || !readingOriginsEqual(agentReadingOrigin, getAgentReadingOrigin())) return;
    const { paperId, versionId, page } = request;
    if (!projectLiterature.data || !paperId || !versionId || !Number.isInteger(page) || page < 1) {
      showNotice("请等课题载入后，在原文中重新选择翻译范围。", "info");
      return;
    }
    const anchor = request.range === "selection" ? request.anchor : undefined;
    if (anchor && (anchor.documentVersionId !== versionId || anchor.pageIndex !== page - 1)) {
      showNotice("选段与原页不一致，请重新选择。", "error");
      return;
    }
    const title = agentTools.reader?.paperId === paperId ? agentTools.reader.title : undefined;
    setDocumentEvidenceFocusIntent({ paperId, versionId, title: title || papers.find(paper => paper.id === paperId)?.title || paperId,
      scopeKey: agentWorkspaceKey, timestamp: Date.now(), returnView: "agent", startPage: page,
      anchor, translationRequest: structuredClone(request) });
    setActiveView("search");
  }
  const savedSearchRun = useRef<{ scope: string; id: string; startedAt: number } | null>(null);
  const displayedLiteratureSearch = researchSearchState?.displayedSnapshot;
  useEffect(() => {
    const pending = savedSearchRun.current;
    if (!pending || pending.scope !== agentWorkspaceKey || !displayedLiteratureSearch
      || displayedLiteratureSearch.startedAtMs < pending.startedAt
      || literatureSearchId(displayedLiteratureSearch.request) !== pending.id) return;
    if (displayedLiteratureSearch.status !== "complete" && displayedLiteratureSearch.status !== "partial") return;
    savedSearchRun.current = null;
    void projectLiterature.update((current) => recordLiteratureSearch(current, displayedLiteratureSearch)).catch(() => {});
  }, [agentWorkspaceKey, displayedLiteratureSearch, projectLiterature.update]);

  function openLiteratureDocument(paperId: string, versionId: string, title: string, returnView: ActiveView, anchor?: DocumentEvidenceAnchor, trackingOrigin?: string) {
    setDocumentEvidenceFocusIntent({ paperId, versionId, title, returnView, anchor, trackingOrigin, scopeKey: agentWorkspaceKey, timestamp: Date.now() });
    setActiveView("search");
  }

  function resumeLiteratureDocument(item: RecentReading) {
    setDocumentEvidenceFocusIntent({ paperId: item.paperId, versionId: item.versionId, title: item.title,
      initialReaderState: exactLiteratureReadingState(item), scopeKey: agentWorkspaceKey, returnView: "dashboard", timestamp: Date.now() });
    setActiveView("search");
  }

  function openBrowseReading(view: BrowseView, origin: BrowseReadingOrigin, versionId?: string, startPage?: number) {
    if (activeView !== view || currentAgentWorkspaceKey.current !== agentWorkspaceKey) return;
    setBrowseReadingTrip({ ...origin, view, scope: agentWorkspaceKey });
    if (versionId) {
      setSearchFocusIntent(null);
      setDocumentEvidenceFocusIntent({ paperId: origin.paperId, title: origin.title, versionId, startPage,
        scopeKey: agentWorkspaceKey, returnView: view, timestamp: Date.now() });
    } else {
      setDocumentEvidenceFocusIntent(null);
      setSearchFocusIntent({ paperId: origin.paperId, query: "", literatureScopeKey: agentWorkspaceKey, timestamp: Date.now() });
      setLiteratureWorkspaceTab("library");
    }
    setActiveView("search");
  }

  function returnFromBrowseReading() {
    if (!browseReading) return;
    setDocumentEvidenceFocusIntent(null);
    setSearchFocusIntent(null);
    setActiveView(browseReading.view);
  }

  useEffect(() => {
    if (activeView !== "search") {
      setDocumentEvidenceFocusIntent(null);
      setSearchFocusIntent((current) => current?.readSelectedPapers ? { ...current, readSelectedPapers: false } : current);
    }
  }, [activeView, agentWorkspaceKey]);

  function openLiteraturePaper(item: LiteratureCandidate) {
    if (!item.paperId) return;
    setSearchFocusIntent({ paperId: item.paperId, query: "", literatureScopeKey: agentWorkspaceKey, timestamp: Date.now() });
    setLiteratureWorkspaceTab("library");
    setActiveView("search");
  }

  async function rerunLiteratureSearch(search: LiteratureSearch) {
    if (researchSearchStateRef.current?.activeAttempt || researchSearchSubmitRef.current?.pending) {
      throw new Error("当前有机构检索，完成或停止后可以重新检索。");
    }
    const pending = { scope: agentWorkspaceKey, id: search.id, startedAt: Date.now() };
    savedSearchRun.current = pending;
    setResearchSearchQuery(search.request.query);
    setLiteratureWorkspaceTab("institution");
    setActiveView("search");
    try {
      const filters = search.request.filters;
      const recordKinds = filters.recordKinds.filter((kind) =>
        kind === "journal-article" || kind === "conference-paper" || kind === "thesis");
      await submitResearchSearch(search.request.query, "user-search", { ...filters, recordKinds }, search.request.resultLimit);
    } catch (failure) {
      if (savedSearchRun.current === pending) savedSearchRun.current = null;
      showNotice(failure instanceof Error ? failure.message : String(failure), "error");
    }
  }

  function openHotspotRun(location: HotspotFollowLocation) {
    if (currentAgentWorkspaceKey.current !== agentWorkspaceKey) return;
    setSearchFocusIntent(null); setDocumentEvidenceFocusIntent(null); setTrackingReturn(null);
    setHotspotRunFocus({ scope: agentWorkspaceKey, location }); setActiveView("dashboard");
  }
  function openSnapshotComparison(focus: SnapshotViewFocus) {
    if (currentAgentWorkspaceKey.current !== agentWorkspaceKey) return;
    setSnapshotComparisonFocus({ scope: agentWorkspaceKey, focus }); setHotspotFocusIntent(null); setActiveView("hotspots");
  }
  function openPaperGroup(id: string, returnTo: ReadingListReturn, fromOverview: boolean) {
    setSearchFocusIntent({ query: "", paperGroup: { id, returnTo, fromOverview }, literatureScopeKey: agentWorkspaceKey, timestamp: Date.now() });
    setLiteratureComparisonId(""); setLiteratureCellFocus(null);
    setLiteratureWorkspaceTab("analysis"); setActiveView("search");
  }

  function openLiteratureComparison(comparisonId = "", origin?: string) {
    setLiteratureComparisonId(comparisonId);
    setLiteratureCellFocus(origin ? { scope: agentWorkspaceKey, origin } : null);
    setSearchFocusIntent(null);
    setLiteratureWorkspaceTab("analysis");
    setActiveView("search");
  }

  function openReadingListTask(readingListAction: ReadingListAction, comparisonPaperIds?: string[]) {
    setDocumentEvidenceFocusIntent(null);
    setLiteratureComparisonId(""); setLiteratureCellFocus(null);
    setSearchFocusIntent({ query: "", literatureScopeKey: agentWorkspaceKey, readingListAction, comparisonPaperIds,
      readSelectedPapers: !!comparisonPaperIds?.length && readingListAction === "read", timestamp: Date.now() });
    setLiteratureWorkspaceTab(comparisonPaperIds?.length ? "analysis" : "library");
    setActiveView("search");
  }

  function openLiteratureReport(reportId: string, origin?: string, referenceIndex?: number, reviewVisit?: VersionReviewVisit) {
    setLiteratureReportFocus({ reportId, scopeKey: agentWorkspaceKey, origin, referenceIndex, reviewVisit });
    setActiveView("reports");
  }

  const openEditionPair: OpenEditionPair = (target, versionId, title, trackingOrigin, visit) => {
    const original = target.ref.anchor;
    if (!versionId || original.documentVersionId === versionId || !projectLiterature.data) return;
    const record = target.container === "group" ? projectLiterature.data.evidenceGroups?.find((g) => g.id === target.id)
      : projectLiterature.data.reportQuestions?.find((q) => q.id === target.id);
    const revised = record?.evidence?.find((ref) => ref.paperId === target.ref.paperId && ref.anchor.documentVersionId === versionId);
    setSearchFocusIntent(null);
    setDocumentEvidenceFocusIntent({ paperId: target.ref.paperId, title, versionId, trackingOrigin,
      editionPair: { original, visit }, anchor: revised?.anchor, startPage: revised ? undefined : original.pageIndex + 1,
      versionEvidence: { container: target.container, id: target.id, label: target.title, originalKey: comparisonAnchorKey(target.ref) },
      returnView: "dashboard", scopeKey: agentWorkspaceKey, timestamp: Date.now() });
    setActiveView("search");
  };

  function openOverviewQuestion(id: string) {
    setOverviewQuestion({ scope: agentWorkspaceKey, id }); setActiveView("dashboard");
  }

  function openLiteratureWatch(id: string, runId?: string) {
    setHotspotRunFocus(undefined);
    setTrackingReturn({ scope: agentWorkspaceKey, origin: runId ? JSON.stringify([id, runId]) : id });
    setActiveView("dashboard");
  }

  function openWatchTaskResult(view: "logs" | "pipeline", itemId: string, watchId: string, runId: string) {
    const origin = JSON.stringify([watchId, runId]);
    setWatchTaskVisit({ scope: agentWorkspaceKey, view, itemId, origin });
    setTrackingReturn({ scope: agentWorkspaceKey, origin }); setActiveView("dashboard");
  }

  function openQuestionDocument(target: ReportQuestionDocument, fromReport = false) {
    const question = projectLiterature.data?.reportQuestions?.find((q) => q.id === target.questionId);
    if (!question || currentAgentWorkspaceKey.current !== agentWorkspaceKey) return;
    const returnToReport = fromReport || target.returnToReport;
    if (returnToReport) setLiteratureReportFocus({ reportId: question.reportId, scopeKey: agentWorkspaceKey, origin: `question-${question.id}` });
    if (target.versionId) {
      setSearchFocusIntent(null);
      setDocumentEvidenceFocusIntent({ ...target, versionId: target.versionId, scopeKey: agentWorkspaceKey,
        returnView: returnToReport ? "reports" : "dashboard", timestamp: Date.now() });
    } else {
      setDocumentEvidenceFocusIntent(null);
      setSearchFocusIntent({ paperId: target.paperId, query: "", questionId: question.id, materialId: target.materialId,
        questionReportId: returnToReport ? question.reportId : undefined, literatureScopeKey: agentWorkspaceKey, timestamp: Date.now() });
      setLiteratureWorkspaceTab("library");
    }
    setActiveView("search");
  }

  async function reviewQuestionMaterial(question: ReportQuestion, item: LiteratureCandidate, origin: LiteratureOrigin,
    signal: AbortSignal, fromReport: boolean) {
    if (!activeProject || !agentDatabaseDir || !projectLiterature.data?.reportQuestions?.some(q => q.id === question.id && q.reportId === question.reportId)) {
      throw Error("问题所属的课题已变化，请重新打开。");
    }
    const scope = agentWorkspaceKey, target = { projectId: activeProject.id, databaseDir: agentDatabaseDir };
    const check = () => {
      signal.throwIfAborted();
      if (currentAgentWorkspaceKey.current !== scope) throw Error("课题已切换，请重新打开本问题。");
    };
    if (!adoptedForQuestion(item, question.id)) throw Error("请先在这条问题中采用论文。");
    const batch = await prepareSavedCandidateReview(target, projectLiterature, item, origin, check);
    check();
    setDocumentEvidenceFocusIntent(null);
    setSearchFocusIntent({ query: "", questionId: question.id, materialId: item.id, questionBatchId: batch.id,
      questionReportId: fromReport ? question.reportId : undefined, literatureScopeKey: scope, timestamp: Date.now() });
    setLiteratureWorkspaceTab("ingest"); setActiveView("search");
  }

  function openLiteratureDiscovery(prefill: LiteratureSearchPrefill) {
    setDiscoveryPrefill({ ...prefill, scope: agentWorkspaceKey });
    setSearchFocusIntent(null);
    setDocumentEvidenceFocusIntent(null);
    setLiteratureWorkspaceTab("ingest");
    setActiveView("search");
  }

  const findLiteratureGap: OpenQuestionSearch = (query, question, savedHit, options) => {
    openLiteratureDiscovery({ ...options, query, questionId: question?.id, savedHit, returnToReportQuestion: activeView === "reports" && !!question,
      report: question && reports.some((r) => r.id === question.reportId) ? { reportId: question.reportId, line: question.line } : undefined });
  };

  useEffect(() => {
    if (!agentResearchContext || isAgentResearchContextCurrent(agentResearchContext, agentWorkspaceKey, v20Snapshot?.snapshotId)) return;
    // A workspace transition retains the old owner's memory. A changed snapshot
    // within this workspace instead invalidates only this conversation's scope.
    if (agentResearchContext.workspaceKey === agentWorkspaceKey) {
      const memory = agentWorkspaceMemoryRef.current;
      const id = piActiveConversationRef.current?.id;
      memory.rememberScope(agentWorkspaceKey, id, agentResearchContext);
      void memory.restoreScope(agentWorkspaceKey, id, async () => { throw new Error("SCOPE_SNAPSHOT_STALE"); })
        .then(result => { if (result.status === "invalid" && currentAgentWorkspaceKey.current === agentWorkspaceKey
          && piActiveConversationRef.current?.id === id && memory.blockReason(agentWorkspaceKey, id) === result.message) setAgentScopeRestoreIssue(result.message); });
    }
    setAgentResearchContext(null);
    showNotice("文献库、项目或热点快照已变更，旧研究范围已清除；请重新选择。", "info");
  }, [agentResearchContext, agentWorkspaceKey, v20Snapshot?.snapshotId, showNotice]);

  const restoreAgentResearchScope = useCallback((owner: { workspaceKey: string; databaseDir: string; projectId: string; conversationId?: string }, captureIdentity = false) => {
    const memory = agentWorkspaceMemoryRef.current;
    const isCurrent = () => currentAgentWorkspaceKey.current === owner.workspaceKey
      && piActiveConversationRef.current?.id === owner.conversationId;
    const pending = memory.restoreScope(owner.workspaceKey, owner.conversationId, context =>
      withDocumentReadingDeadline(() => validateRememberedResearchScope(context, owner.workspaceKey, owner.projectId, {
        paperExists: async paperId => (await getPapersByIds(owner.databaseDir, owner.projectId, [paperId]))
          .some(paper => paper.id === paperId && (!paper.projectId || paper.projectId === owner.projectId)),
        hotspotExists: async (snapshotId, hotspotId) => {
          const snapshot = await getV20HotspotSnapshot({ databaseDir: owner.databaseDir, projectId: owner.projectId });
          return snapshot?.projectId === owner.projectId && snapshot.snapshotId === snapshotId
            && snapshot.hotspots.some(hotspot => hotspot.id === hotspotId);
        },
        manifest: (paperId, versionId) => documentReaderComposition.service.loadManifest({
          databaseDir: owner.databaseDir, projectId: owner.projectId, paperId, versionId }),
        pageText: (paperId, versionId, pageIndex, sourceKind) => documentReaderComposition.service.loadPageText({
          databaseDir: owner.databaseDir, projectId: owner.projectId, paperId, versionId, pageIndex, sourceKind }),
      }, captureIdentity), new AbortController()));
    if (isCurrent()) setAgentScopeRestoreIssue(memory.blockReason(owner.workspaceKey, owner.conversationId));
    void pending.then(result => {
      if (!isCurrent() || result.status === "superseded") return;
      const context = result.status === "ready" ? result.context : null;
      agentResearchContextRef.current = context;
      setAgentResearchContext(context);
      const entry = owner.conversationId ? piRuntimesRef.current.get(owner.workspaceKey, owner.conversationId) : undefined;
      if (entry) entry.researchContext = context;
      setAgentScopeRestoreIssue(result.status === "invalid" ? result.message : "");
      if (result.status === "invalid") showNotice(result.message, "info");
    });
  }, [showNotice]);

  const chooseAgentResearchContext = useCallback((context: AgentResearchContext | null) => {
    const workspaceKey = currentAgentWorkspaceKey.current;
    const conversationId = piActiveConversationRef.current?.id;
    agentWorkspaceMemoryRef.current.rememberScope(workspaceKey, conversationId, context);
    agentResearchContextRef.current = context;
    setAgentResearchContext(context);
    setAgentScopeRestoreIssue("");
    const entry = conversationId ? piRuntimesRef.current.get(workspaceKey, conversationId) : undefined;
    if (entry) entry.researchContext = context;
    if (context?.kind === "document" || context?.kind === "evidence-group") {
      const [databaseDir, projectId] = JSON.parse(workspaceKey) as [string, string];
      restoreAgentResearchScope({ workspaceKey, databaseDir, projectId, conversationId }, true);
    }
  }, [restoreAgentResearchScope]);

  function askAboutGroup(group: EvidenceGroup) {
    if (piConversationLoading || !readingOriginsEqual(agentReadingOrigin, getAgentReadingOrigin())) {
      showNotice("正在切换对话，请稍后再选择原文。", "info");
      return;
    }
    try {
      const intent = createGroupReadingIntent(group, agentReadingOrigin, ++agentReadingNonceRef.current);
      setTopicQuestion(undefined);
      setAgentReadingDraftIntent(intent);
      setAgentTools(closeAgentTools);
      setActiveView("agent");
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "证据组问题准备失败。", "error");
    }
  }

  function askAboutTopic(from: "galaxy" | "hotspots", id: string, snapshotId: string) {
    const topic = v20Snapshot?.hotspots.find(item => item.id === id);
    if (!topic || v20Snapshot?.snapshotId !== snapshotId || v20Snapshot.projectId !== activeProject?.id) {
      showNotice("热点快照已变化，请重新选择主题。", "info");
      return;
    }
    if (piConversationLoading || !readingOriginsEqual(agentReadingOrigin, getAgentReadingOrigin())) {
      showNotice("正在切换对话，请稍后再选择提问范围。", "info");
      return;
    }
    const context = { kind: "hotspot" as const, workspaceKey: agentWorkspaceKey, snapshotId, hotspotId: id,
      label: `热点 · ${topic.title} · ${topic.paperCount} 篇 · 题录和可用摘要` };
    const pending = !!agentWorkspaceMemoryRef.current.draft(agentWorkspaceKey, agentReadingOrigin.conversationId).trim();
    if (!pending) chooseAgentResearchContext(context);
    setTopicQuestion({ context, origin: agentReadingOrigin, from, pending });
    setAgentTools(closeAgentTools);
    setActiveView("agent");
  }

  const requestedTopic = topicQuestion && readingOriginsEqual(topicQuestion.origin, agentReadingOrigin)
    && isAgentResearchContextCurrent(topicQuestion.context, agentWorkspaceKey, v20Snapshot?.snapshotId) ? topicQuestion : undefined;
  useEffect(() => {
    if (topicQuestion && (!requestedTopic || activeView !== "agent")) setTopicQuestion(undefined);
  }, [activeView, requestedTopic, topicQuestion]);

  const clearNoticeScope = useCallback<AppNoticeScopeClearHandler>((scope) => {
    const scopeRevision = (noticeScopeRevisionsRef.current.get(scope) ?? 0) + 1;
    noticeScopeRevisionsRef.current.set(scope, scopeRevision);
    setNotice((current) => current?.scope === scope ? null : current);
    return scopeRevision;
  }, []);

  const dismissNotice = useCallback((noticeId?: number) => {
    setNotice((current) => {
      if (!current || (noticeId !== undefined && current.id !== noticeId)) return current;
      if (current.scope) {
        const nextRevision = Math.max(
          noticeScopeRevisionsRef.current.get(current.scope) ?? 0,
          current.scopeRevision ?? 0,
        ) + 1;
        noticeScopeRevisionsRef.current.set(current.scope, nextRevision);
      }
      return null;
    });
  }, []);

  const acceptResearchSearchState = useCallback((next: SideraResearchSearchState) => {
    if (!shouldAcceptSideraResearchSearchState(researchSearchEventCursorRef.current, next)) return;
    researchSearchEventCursorRef.current = sideraResearchSearchStateCursor(next);
    researchSearchStateRef.current = next;
    if (next.displayedSnapshot) {
      const nextKey = sideraResearchSnapshotKey(next.displayedSnapshot);
      const previousKey = researchDisplayedSnapshotKeyRef.current;
      researchDisplayedSnapshotKeyRef.current = nextKey;
      if (shouldResetSideraResearchPresentation(previousKey, next.displayedSnapshot)) {
        setSelectedResearchCandidateIds([]);
      }
    }
    setResearchSearchState(next);
    if (next.displayedSnapshot && (
      next.displayedSnapshot.status === "complete"
      || next.displayedSnapshot.status === "partial"
    )) {
      clearNoticeScope("institution-sso");
      clearNoticeScope("institution-search");
    }
  }, [clearNoticeScope]);

  const applyInstitutionSessionState = useCallback((next: SideraInstitutionSessionState) => {
    if (!shouldAcceptInstitutionSessionState(institutionSessionRef.current, next)) return;
    institutionSessionRef.current = next;
    setInstitutionSession(next);
    if (next.databaseAuth.status === "ready") clearNoticeScope("institution-sso");
  }, [clearNoticeScope]);

  const submitResearchSearch = useCallback(async (
    query: string,
    startReason: SideraResearchSearchStartReason,
    filters: SideraResearchSearchFilters,
    resultLimit: 40 | 100,
  ) => {
    const normalizedQuery = query.trim();
    const requestKey = JSON.stringify([normalizedQuery, filters, resultLimit]);
    const currentAttempt = researchSearchStateRef.current?.activeAttempt;
    const pending = researchSearchSubmitRef.current;
    const currentAttemptKey = currentAttempt
      ? JSON.stringify([currentAttempt.request.query, currentAttempt.request.filters, currentAttempt.request.resultLimit])
      : null;
    const clientRequestId = currentAttempt && currentAttemptKey === requestKey
      ? currentAttempt.clientRequestId
      : pending?.pending && pending.requestKey === requestKey && pending.startReason === startReason
        ? pending.clientRequestId
        : globalThis.crypto?.randomUUID?.()
          ?? `research-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    researchSearchSubmitRef.current = {
      query: normalizedQuery,
      requestKey,
      startReason,
      clientRequestId,
      pending: true,
    };
    try {
      const next = await startSideraResearchSearch({
        query: normalizedQuery,
        clientRequestId,
        startReason,
        filters,
        resultLimit,
      });
      acceptResearchSearchState(next);
      return next;
    } finally {
      if (researchSearchSubmitRef.current?.clientRequestId === clientRequestId) {
        researchSearchSubmitRef.current = {
          query: normalizedQuery,
          requestKey,
          startReason,
          clientRequestId,
          pending: false,
        };
      }
    }
  }, [acceptResearchSearchState]);

  const stopResearchSearch = useCallback(async () => {
    const next = await cancelSideraResearchSearch(
      researchSearchStateRef.current?.activeAttempt?.taskId,
    );
    acceptResearchSearchState(next);
    return next;
  }, [acceptResearchSearchState]);

  const handleBeforeToggleMaximize = useCallback(async () => {
    setWindowGeometryTransitionActive(true);
    await new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => {
        if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
          resolve();
          return;
        }
        window.setTimeout(resolve, 140);
      });
    });
  }, []);

  const handleAfterToggleMaximize = useCallback(() => {
    setWindowGeometryTransitionActive(false);
  }, []);

  activeViewRef.current = activeView;

  const publishPiAgentTerminalActivity = useCallback((status: Exclude<SideraAgentTerminalActivity, null>) => {
    window.clearTimeout(piAgentActivityTimerRef.current);
    setPiAgentTerminalActivity(status);
    if (status === "complete") {
      piAgentActivityTimerRef.current = window.setTimeout(() => {
        setPiAgentTerminalActivity((current) => current === "complete" ? null : current);
      }, 3_000);
    }
  }, []);

  const replacePiConversationTurns = useCallback((turns: SideraConversationTurn[]) => {
    piConversationTurnsRef.current = turns;
    setPiConversationTurns(turns);
  }, []);

  const syncPiConversationRuntime = useCallback((entry: PiConversationRuntime) => {
    if (!piRuntimesRef.current.has(entry) || entry.owner.workspaceKey !== currentAgentWorkspaceKey.current) return;
    const activity = entry.activity;
    if (activity) setPiConversationActivities(current => current[entry.owner.conversationId] === activity
      ? current : { ...current, [entry.owner.conversationId]: activity });
    if (entry.owner.conversationId !== piActiveConversationRef.current?.id) return;
    replacePiConversationTurns(entry.turns);
    piSessionRef.current = entry.session;
    piActiveTurnRef.current = entry.active;
    setPiGenerating(Boolean(entry.active));
    setPiToolApproval(entry.approval);
    setPiSessionStats(entry.stats);
    setPiConversationError(entry.error);
  }, [replacePiConversationTurns]);

  const applyPiConversationSnapshot = useCallback((snapshot: SideraConversationSnapshot) => {
    const previous = piActiveConversationRef.current;
    if (previous) {
      const entry = piRuntimesRef.current.get(currentAgentWorkspaceKey.current, previous.id);
      if (entry) entry.researchContext = agentResearchContextRef.current;
    }
    const existing = piRuntimesRef.current.get(currentAgentWorkspaceKey.current, snapshot.conversation.id);
    const entry = piRuntimesRef.current.ensure({ workspaceKey: currentAgentWorkspaceKey.current,
      databaseDir: piDatabaseDir, projectId: snapshot.conversation.projectId,
      conversationId: snapshot.conversation.id }, snapshot.conversation, conversationTurnsFromSnapshot(snapshot));
    if (!previous && agentResearchContextRef.current?.workspaceKey === entry.owner.workspaceKey) {
      entry.researchContext = agentResearchContextRef.current;
      agentWorkspaceMemoryRef.current.rememberScope(entry.owner.workspaceKey, entry.owner.conversationId, entry.researchContext);
    }
    piActiveConversationRef.current = snapshot.conversation;
    setPiActiveConversation(snapshot.conversation);
    if (!snapshot.conversation.contextAvailable && !entry.active && snapshot.conversation.turnCount > 0) {
      entry.error = "该会话的 Pi 上下文文件不可用；历史仍可阅读，请新建对话后继续。";
    }
    agentResearchContextRef.current = entry.researchContext;
    setAgentResearchContext(entry.researchContext);
    syncPiConversationRuntime(entry);
    setAgentScopeRestoreIssue(agentWorkspaceMemoryRef.current.blockReason(entry.owner.workspaceKey, entry.owner.conversationId));
    if (!existing && !entry.researchContext) restoreAgentResearchScope(entry.owner);
  }, [piDatabaseDir, restoreAgentResearchScope, syncPiConversationRuntime]);

  const refreshPiConversationList = useCallback(async () => {
    if (!settings || !activeProject || !piDatabaseDir || !isDesktopRuntime()) return;
    const workspaceEpoch = agentWorkspaceEpoch.current;
    const conversationRevision = agentReadingConversationRevisionRef.current;
    const scopeRevision = piConversationScopeRevisionRef.current;
    if (agentWorkspaceKey !== currentAgentWorkspaceKey.current) return;
    const rows = await listSideraConversations({
      databaseDir: piDatabaseDir,
      projectId: activeProject.id,
      status: "all",
    });
    if (agentWorkspaceKey !== currentAgentWorkspaceKey.current || workspaceEpoch !== agentWorkspaceEpoch.current
      || conversationRevision !== agentReadingConversationRevisionRef.current
      || scopeRevision !== piConversationScopeRevisionRef.current) return;
    setPiConversations(rows);
    const active = piActiveConversationRef.current;
    if (active) {
      const refreshed = rows.find((row) => row.id === active.id);
      if (refreshed) {
        piActiveConversationRef.current = refreshed;
        setPiActiveConversation(refreshed);
      }
    }
  }, [activeProject, agentWorkspaceKey, piDatabaseDir, settings]);

  const persistPiTurn = useCallback(async (turn: SideraConversationTurn) => {
    const entry = piRuntimesRef.current.forMessage(turn.id);
    if (!entry || !isDesktopRuntime()) return;
    const owner = { ...entry.owner };
    const frozen = structuredClone(turn);
    // Serialize snapshots so an older streaming save cannot overwrite a terminal save.
    const pending = piPersistQueueRef.current.catch(() => undefined).then(() => upsertSideraConversationTurn({
      databaseDir: owner.databaseDir, projectId: owner.projectId, conversationId: owner.conversationId,
      id: frozen.id, submittedAtMs: frozen.submittedAtMs, userText: frozen.userText,
      assistantStatus: frozen.assistant.status, assistantMarkdown: frozen.assistant.markdown,
      entityRefs: frozen.assistant.entityRefs, retrievalMode: frozen.assistant.retrievalMode,
      citationStatus: frozen.assistant.citationStatus, evidenceGateStatus: frozen.assistant.evidenceGateStatus,
      usage: frozen.assistant.usage,
    }));
    piPersistQueueRef.current = pending;
    await pending;
  }, []);

  const flushPiTurnCheckpoints = useCallback(async () => {
    window.clearTimeout(piCheckpointTimerRef.current);
    piCheckpointTimerRef.current = 0;
    const ids = Array.from(piPendingCheckpointIdsRef.current);
    piPendingCheckpointIdsRef.current.clear();
    await Promise.all(ids.map(async id => {
      const entry = piRuntimesRef.current.forMessage(id);
      const turn = entry?.turns.find(value => value.id === id);
      if (!entry || !turn) return;
      try { await persistPiTurn(turn); }
      catch (error) {
        entry.error = `对话保存失败：${describeSideraPiError(error)}`;
        syncPiConversationRuntime(entry);
      }
    }));
    // A terminal flush may already have drained the pending IDs; still await
    // its queued writes before workspace recovery, deletion, or teardown.
    await piPersistQueueRef.current.catch(() => undefined);
  }, [persistPiTurn, syncPiConversationRuntime]);

  const checkpointPiTurn = useCallback((turnId: string, immediate = false) => {
    piPendingCheckpointIdsRef.current.add(turnId);
    window.clearTimeout(piCheckpointTimerRef.current);
    if (immediate) {
      void flushPiTurnCheckpoints();
    } else {
      piCheckpointTimerRef.current = window.setTimeout(() => {
        void flushPiTurnCheckpoints();
      }, 500);
    }
  }, [flushPiTurnCheckpoints]);

  const updatePiConversationTurn = useCallback((
    messageId: string,
    updater: (turn: SideraConversationTurn) => SideraConversationTurn,
    immediate = false,
  ) => {
    const entry = piRuntimesRef.current.update(messageId, updater);
    if (entry) {
      syncPiConversationRuntime(entry);
      checkpointPiTurn(messageId, immediate);
    }
  }, [checkpointPiTurn, syncPiConversationRuntime]);

  const notifyPiTurnSettled = useCallback((messageId: string) => {
    for (const resolve of piTurnSettledWaitersRef.current.get(messageId) ?? []) resolve();
    piTurnSettledWaitersRef.current.delete(messageId);
  }, []);

  const resetPiConversationRuntimes = useCallback((clearWorkspace = false) => {
    for (const entry of piRuntimesRef.current.values()) {
      if (entry.active) {
        const messageId = entry.active.messageId;
        piRuntimesRef.current.cancel(entry, "模型或项目设置已变化，本轮已停止；不会自动重发。");
        checkpointPiTurn(messageId, true);
        notifyPiTurnSettled(messageId);
      }
      entry.session = null;
      entry.stats = null;
      entry.generation += 1;
      syncPiConversationRuntime(entry);
    }
    const previous = piRuntimeResetRef.current;
    const reset = previous.catch(() => undefined).then(async () => {
      await flushPiTurnCheckpoints();
      await stopSideraPiSession();
      if (clearWorkspace) {
        piRuntimesRef.current.clear();
        setPiConversationActivities({});
      }
    });
    piRuntimeResetRef.current = reset;
    return reset;
  }, [checkpointPiTurn, flushPiTurnCheckpoints, notifyPiTurnSettled, syncPiConversationRuntime]);

  useEffect(() => {
    if (!notice) return undefined;
    const dismissAfterMs = notice.dismissAfterMs
      ?? (notice.kind === "error" ? undefined : 3000);
    if (dismissAfterMs === undefined) return undefined;
    const noticeId = notice.id;
    const timer = window.setTimeout(() => {
      dismissNotice(noticeId);
    }, dismissAfterMs);
    return () => window.clearTimeout(timer);
  }, [dismissNotice, notice]);

  function updateGalaxySession(key: string, next: GalaxySessionState) {
    galaxySessionsRef.current.set(key, next);
    refreshGalaxySessions((revision) => revision + 1);
  }

  async function ensureGalaxySession(nextSettings: AiSettings, project: Project, forceMysqlRefresh = false) {
    const key = galaxySessionCacheKey(nextSettings.databaseDir, project.id);
    const current = galaxySessionsRef.current.get(key);
    if (!forceMysqlRefresh && current?.payload?.ready) return;
    const pending = galaxyRequestsRef.current.get(key);
    if (pending) return pending;

    const requestToken = {};
    galaxyRequestTokensRef.current.set(key, requestToken);
    const publish = (next: GalaxySessionState) => {
      if (galaxyRequestTokensRef.current.get(key) === requestToken) updateGalaxySession(key, next);
    };

    const task = (async () => {
      let previous = galaxySessionsRef.current.get(key) ?? EMPTY_GALAXY_SESSION;

      if (galaxyVisualReview) {
        publish({
          ...previous,
          loading: true,
          error: "",
          notice: forceMysqlRefresh ? "正在重新读取浏览器视觉快照…" : "正在读取浏览器视觉快照…",
          phase: "cache",
        });
        try {
          const payload = forceMysqlRefresh
            ? await loadApp17Galaxy({ projectId: project.id, mode: "nebula" })
            : await getApp17GalaxyPayload({ projectId: project.id, mode: "nebula" });
          if (!payload.ready || payload.hotspots.length === 0) throw new Error(payload.message || "视觉快照中没有 app17 热点。");
          publish({
            payload,
            loading: false,
            error: "",
            notice: payload.message,
            phase: "ready",
          });
        } catch (error) {
          publish({
            ...previous,
            loading: false,
            error: error instanceof Error ? error.message : String(error),
            notice: "",
            phase: "error",
          });
        }
        return;
      }

      publish({ ...previous, loading: true, error: "", notice: "正在读取统一 V20 星图快照…", phase: "cache" });
      try {
        const payload = await getV20GalaxyPayload({ databaseDir: nextSettings.databaseDir, projectId: project.id, mode: "nebula" });
        publish({
          payload,
          loading: false,
          error: payload.ready ? "" : payload.message,
          notice: payload.message,
          phase: payload.ready ? "ready" : "error",
        });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error || "统一 V20 星图快照读取失败。");
        publish({ ...previous, loading: false, error: errorMessage, notice: "", phase: "error" });
      }
    })();

    galaxyRequestsRef.current.set(key, task);
    try {
      await task;
    } finally {
      if (galaxyRequestsRef.current.get(key) === task) galaxyRequestsRef.current.delete(key);
      if (galaxyRequestTokensRef.current.get(key) === requestToken) galaxyRequestTokensRef.current.delete(key);
    }
  }

  async function refreshAll() {
    const requestSequence = refreshRequestSequenceRef.current + 1;
    refreshRequestSequenceRef.current = requestSequence;
    const [nextProjects, nextProject, nextReports, nextJobs, nextTaskLogs, nextAllTaskLogs, nextSettings] = await Promise.all([
      getProjects(),
      getActiveProject(),
      getReports(),
      getPipelineJobs(),
      getTaskLogs(),
      getAllTaskLogs(),
      getAiSettings(),
    ]);
    let nextV20Snapshot: V20HotspotSnapshot | null = null;
    let nextLibraryMutationStatus: LibraryMutationStatus | null = null;
    if (isDesktopRuntime() && !galaxyVisualReview) {
      const [snapshot, mutationStatus] = await Promise.all([
        getV20HotspotSnapshot({ databaseDir: nextSettings.databaseDir, projectId: nextProject.id }),
        getLibraryMutationStatus(nextSettings.databaseDir),
      ]);
      nextV20Snapshot = snapshot ?? null;
      nextLibraryMutationStatus = mutationStatus;
      if (requestSequence !== refreshRequestSequenceRef.current) return;
      if (snapshot) {
        await replaceV20HotspotCache(snapshot);
        const sessionKey = galaxySessionCacheKey(nextSettings.databaseDir, nextProject.id);
        const currentSession = galaxySessionsRef.current.get(sessionKey);
        if (currentSession?.payload?.snapshotId !== snapshot.snapshotId) {
          galaxySessionsRef.current.delete(sessionKey);
          galaxyRequestTokensRef.current.delete(sessionKey);
          galaxyRequestsRef.current.delete(sessionKey);
          refreshGalaxySessions((revision) => revision + 1);
        }
      }
    }
    if (requestSequence !== refreshRequestSequenceRef.current) return;
    const nextHotspots = await getHotspots();
    const nextStatus = await ensurePaperLibraryReady(nextSettings, nextProject);
    const [nextFacets, paperPage] = await Promise.all([
      getPaperLibraryFacets(nextSettings.databaseDir, nextProject.id),
      queryPaperLibrary({
        databaseDir: nextSettings.databaseDir,
        projectId: nextProject.id,
        limit: 80,
        offset: 0,
        sort: "newest",
      }),
    ]);
    if (requestSequence !== refreshRequestSequenceRef.current) return;
    setProjects(nextProjects);
    setActiveProject(nextProject);
    setDashboard(buildDashboardFromLibrary(nextStatus, nextFacets, nextHotspots, nextReports, nextJobs));
    setPapers(paperPage.rows);
    setLibraryBootstrap({
      identity: paperLibraryReadIdentity(
        nextStatus.databasePath,
        nextProject.id,
        nextStatus.libraryRevision,
      ),
      databasePath: nextStatus.databasePath,
      projectId: nextProject.id,
      libraryRevision: nextStatus.libraryRevision,
      facets: nextFacets,
      page: paperPage,
    });
    setLibraryStatus(nextStatus);
    setLibraryFacets(nextFacets);
    setHotspots(nextHotspots);
    setV20Snapshot(nextV20Snapshot);
    setLibraryMutationStatus(nextLibraryMutationStatus);
    setReports(nextReports);
    setJobs(nextJobs);
    setTaskLogs(nextTaskLogs);
    setAllTaskLogs(nextAllTaskLogs);
    setSettings(nextSettings);
  }

  async function ensurePaperLibraryReady(nextSettings: AiSettings, nextProject: Project) {
    let status = await getPaperLibraryStatus(nextSettings.databaseDir, nextProject.id);
    if (status.paperCount > 0) return status;

    if (nextSettings.librarySetupCompleted) return status;

    const legacyCount = await countIndexedDbPapers();
    if (legacyCount === 0) return status;

    let migrated = 0;
    await forEachIndexedDbPaperBatch(1000, async (batch) => {
      const result = await upsertPaperLibrary(nextSettings.databaseDir, nextProject.id, batch);
      migrated += result.total;
    });
    if (migrated > 0) {
      status = await getPaperLibraryStatus(nextSettings.databaseDir, nextProject.id);
    }
    return status;
  }

  useEffect(() => {
    let mounted = true;
    async function boot() {
      if (!bypassSideraBoot) {
        sideraAgentStartupSettledRef.current = false;
        sideraAgentFirstFrameReadyRef.current = false;
        sideraMissingVisualFallbackStartedRef.current = false;
        setSideraBootPhase("booting-data");
        setSideraBootError("");
        setSideraStaticFallbackAllowed(false);
      }
      setLoading(true);
      try {
        const acceptance = import.meta.env.DEV && isDesktopRuntime()
          ? (await getLibrarySetupState()).devAcceptance : undefined;
        if (acceptance) await initializeDevAcceptanceProjects(acceptance);
        else await seedResearchDataIfEmpty();
        await reconcileInterruptedAiTaskLogs();
        let nextSettings = await getAiSettings();
        const nextProject = await getActiveProject();
        if (isDesktopRuntime()) {
          let migrated = false;
          let apiCredentialConfigured = nextSettings.apiCredentialConfigured ?? false;
          let mysqlCredentialConfigured = nextSettings.mysql.credentialConfigured ?? false;
          if (nextSettings.manualApiKey.trim()) {
            apiCredentialConfigured = (await setAppCredential(nextProject.id, `ai-${nextSettings.provider}`, nextSettings.manualApiKey)).configured;
            migrated = true;
          } else {
            apiCredentialConfigured = (await getAppCredentialStatus(nextProject.id, `ai-${nextSettings.provider}`)).configured;
          }
          if (nextSettings.mysql.password.trim()) {
            mysqlCredentialConfigured = (await setAppCredential(nextProject.id, "mysql", nextSettings.mysql.password)).configured;
            migrated = true;
          } else {
            mysqlCredentialConfigured = (await getAppCredentialStatus(nextProject.id, "mysql")).configured;
          }
          if (migrated || apiCredentialConfigured !== nextSettings.apiCredentialConfigured || mysqlCredentialConfigured !== nextSettings.mysql.credentialConfigured) {
            nextSettings = await saveAiSettings({ ...nextSettings, manualApiKey: "", apiCredentialConfigured, mysql: { ...nextSettings.mysql, password: "", credentialConfigured: mysqlCredentialConfigured } });
          }
        }
        if (isDesktopRuntime()) {
          if (!galaxyVisualReview) {
            const nextSetupState = await getLibrarySetupState(nextSettings.databaseDir);
            if (!mounted) return;
            if (!nextSetupState.configured || (!import.meta.env.DEV && !nextSettings.librarySetupCompleted && !nextSettings.databaseDir.trim())) {
              setSettings(nextSettings);
              setLibrarySetupState(nextSetupState);
              setLibrarySetupRequired(true);
              if (!bypassSideraBoot) setSideraBootPhase("ready");
              return;
            }
          }
          await prepareLibraryDatabase(nextSettings.databaseDir);
          if (!mounted) return;
          if (!galaxyVisualReview && !nextSettings.librarySetupCompleted && nextSettings.databaseDir.trim()) {
            await saveAiSettings({
              ...nextSettings,
              librarySetupCompleted: true,
              librarySetupMode: "existing",
            });
          }
        }
        const recoveredPreview = isDesktopRuntime() && !galaxyVisualReview
          ? await getSemanticModelingPreview(nextSettings.databaseDir, nextProject.id).catch(() => undefined)
          : undefined;
        await reconcileInterruptedPipelineJobs({
          executionSessionId: PIPELINE_EXECUTION_SESSION_ID,
          recoveredOperationId: recoveredPreview?.operationId,
          recoveredStatus: recoveredPreview?.status,
          databaseKey: nextSettings.databaseDir,
          projectId: nextProject.id,
        });
        if (mounted) {
          await refreshAll();
          if (!bypassSideraBoot) {
            if (sideraAgentFirstFrameReadyRef.current) {
              setSideraBootPhase("ready");
            } else if (!sideraAgentStartupSettledRef.current) {
              setSideraBootPhase("mounting-agent");
            }
          }
        }
      } catch (error) {
        if (!mounted) return;
        const message = error instanceof Error ? error.message : "桌面端初始化失败。";
        showNotice(message, "error");
        if (!bypassSideraBoot) {
          setSideraBootError(message);
          setSideraBootPhase("failed");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void boot();
    return () => {
      mounted = false;
    };
  }, [bypassSideraBoot, showNotice, sideraBootRevision]);

  useEffect(() => {
    sideraSplashMountedRef.current = sideraSplashMounted;
  }, [sideraSplashMounted]);

  useEffect(() => {
    if (!sideraSplashMounted || sideraBootPhase === "ready" || sideraBootPhase === "failed") {
      setSideraBootStatusVisible(false);
      return undefined;
    }
    const elapsed = performance.now() - sideraBootStartedAtRef.current;
    const timer = window.setTimeout(
      () => setSideraBootStatusVisible(true),
      Math.max(0, 2000 - elapsed),
    );
    return () => window.clearTimeout(timer);
  }, [sideraBootPhase, sideraSplashMounted]);

  useEffect(() => {
    if (
      bypassSideraBoot
      || !sideraSplashMounted
      || sideraBootPhase !== "mounting-agent"
    ) return undefined;
    const timer = window.setTimeout(() => {
      if (
        sideraAgentStartupSettledRef.current
        || !sideraSplashMountedRef.current
      ) return;
      sideraAgentStartupSettledRef.current = true;
      const message = `SIDERA_AGENT_MOUNT_TIMEOUT:${SIDERA_AGENT_MOUNT_DEADLINE_MS}ms:`
        + "动态背景未在期限内提交首个真实帧。";
      setSideraBootError(message);
      setSideraStaticFallbackAllowed(true);
      setSideraBootPhase((current) => (
        current === "mounting-agent" ? "failed" : current
      ));
    }, SIDERA_AGENT_MOUNT_DEADLINE_MS);
    return () => window.clearTimeout(timer);
  }, [bypassSideraBoot, sideraBootPhase, sideraSplashMounted]);

  useEffect(() => {
    if (!sideraSplashMounted || sideraBootPhase !== "ready") return undefined;
    const elapsed = performance.now() - sideraBootStartedAtRef.current;
    let unmountTimer = 0;
    const exitTimer = window.setTimeout(() => {
      setSideraSplashExiting(true);
      unmountTimer = window.setTimeout(() => setSideraSplashMounted(false), 420);
    }, Math.max(0, 1000 - elapsed));
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(unmountTimer);
    };
  }, [sideraBootPhase, sideraSplashMounted]);

  useEffect(() => {
    if (!workspaceRef.current) return;
    workspaceRef.current.parentElement?.scrollTo({ top: 0, left: 0 });
    workspaceRef.current.scrollTo({ top: 0, left: 0 });
  }, [activeView]);

  useEffect(() => {
    if (activeView === "galaxy") setGalaxyVisited(true);
  }, [activeView]);

  useEffect(() => {
    if (!isDesktopRuntime()) return undefined;
    let disposed = false;
    const unlistens: Array<() => void> = [];
    void Promise.all([
      listenSideraInstitutionSession((next) => {
        if (!disposed) applyInstitutionSessionState(next);
      }),
      listenSideraInstitutionSearch((next) => {
        if (disposed) return;
        const streamKey = sideraInstitutionSearchStreamKey(next);
        const cursor = institutionSearchEventCursorsRef.current.get(streamKey);
        if (!shouldAcceptSideraInstitutionSearchEvent(cursor, next)) return;
        institutionSearchEventCursorsRef.current.set(streamKey, {
          epoch: next.epoch,
          sequence: next.sequence,
        });
        setInstitutionSearchSnapshots((current) => ({ ...current, [next.source]: next }));
        window.clearTimeout(institutionActivityTimerRef.current);
        if (next.status === "searching") {
          setInstitutionTerminalActivity(null);
        } else if (next.status === "complete" || next.status === "partial") {
          setInstitutionTerminalActivity("complete");
          institutionActivityTimerRef.current = window.setTimeout(
            () => setInstitutionTerminalActivity((current) => current === "complete" ? null : current),
            3_000,
          );
        } else if (next.status === "failed") {
          setInstitutionTerminalActivity("failed");
        }
      }),
      listenSideraResearchSearch((next) => {
        if (!disposed) acceptResearchSearchState(next);
      }),
    ]).then((rows) => unlistens.push(...rows)).catch(() => undefined);
    void getSideraInstitutionSessionState().then((next) => {
      if (!disposed) applyInstitutionSessionState(next);
    }).catch(() => undefined);
    void getSideraResearchSearchState().then((next) => {
      if (!disposed) acceptResearchSearchState(next);
    }).catch(() => undefined);
    return () => {
      disposed = true;
      unlistens.forEach((unlisten) => unlisten());
    };
  }, [acceptResearchSearchState, applyInstitutionSessionState]);

  const resolvedLiteratureWorkspaceTab = literatureWorkspaceTab
    ?? ((libraryStatus?.paperCount ?? 0) > 0 ? "library" : "ingest");
  const institutionWorkspaceVisible = !librarySetupRequired && activeView === "search"
    && resolvedLiteratureWorkspaceTab === "institution";
  useEffect(() => {
    if (!isDesktopRuntime() || !institutionWorkspaceVisible) return undefined;
    if (institutionRestoreAttemptedRef.current) return undefined;
    let disposed = false;
    let restoreStarted = false;
    // StrictMode cancels the first setup before this timer runs.
    const restoreTimer = window.setTimeout(() => {
      if (disposed || institutionRestoreAttemptedRef.current) return;
      const current = institutionSessionRef.current;
      institutionRestoreAttemptedRef.current = true;
      if (current && current.status !== "uninitialized") return;
      restoreStarted = true;
      void restoreSideraInstitutionSession()
        .then((next) => {
          if (!disposed) applyInstitutionSessionState(next);
        })
        .catch((error) => {
          if (!disposed) {
            showNotice(
              error instanceof Error ? error.message : "机构会话静默恢复启动失败。",
              "error",
              { scope: "institution-sso" },
            );
          }
        });
    }, 0);
    return () => {
      disposed = true;
      window.clearTimeout(restoreTimer);
      if (restoreStarted) {
        void cancelSideraInstitutionSessionRestore().catch(() => undefined);
      }
    };
  }, [applyInstitutionSessionState, institutionWorkspaceVisible, showNotice]);
  const institutionBrowserVisible = activeView === "search"
    && resolvedLiteratureWorkspaceTab === "institution"
    && institutionBrowserPresentation !== "closed"
    && !agentNavigationOpen;
  const institutionBrowserImmersiveVisible = institutionBrowserVisible
    && institutionBrowserPresentation === "immersive";

  function updateInstitutionBrowserPresentation(next: SideraInstitutionBrowserPresentation) {
    if (next === "immersive" && institutionBrowserPresentation !== "immersive") {
      institutionWorkbenchScrollTopRef.current = workspaceRef.current?.scrollTop ?? 0;
    }
    setInstitutionBrowserPresentation(next);
  }

  async function loadExactCommittedGalaxyPayload(
    nextSettings: AiSettings,
    project: Project,
    expectedSnapshotId: string,
  ) {
    const payload = await getV20GalaxyPayload({
      databaseDir: nextSettings.databaseDir,
      projectId: project.id,
      mode: "nebula",
    });
    if (!payload.ready || !payload.snapshotId) {
      throw new Error(payload.message || "正式 V20 星图载荷尚未准备好。");
    }
    if (payload.snapshotId !== expectedSnapshotId) {
      throw new Error(`正式载荷快照不匹配：期望 ${expectedSnapshotId}，实际 ${payload.snapshotId}。`);
    }
    const key = galaxySessionCacheKey(nextSettings.databaseDir, project.id);
    updateGalaxySession(key, {
      payload,
      loading: false,
      error: "",
      notice: payload.message,
      phase: "ready",
    });
    return payload;
  }

  useLayoutEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const wasImmersive = institutionBrowserImmersiveActiveRef.current;
    if (institutionBrowserImmersiveVisible && !wasImmersive) {
      workspace.scrollTo({ top: 0, left: 0, behavior: "auto" });
    } else if (!institutionBrowserImmersiveVisible && wasImmersive) {
      workspace.scrollTo({
        top: institutionWorkbenchScrollTopRef.current,
        left: 0,
        behavior: "auto",
      });
    }
    institutionBrowserImmersiveActiveRef.current = institutionBrowserImmersiveVisible;
  }, [institutionBrowserImmersiveVisible]);

  useLayoutEffect(() => {
    if (!isDesktopRuntime()) return;
    void setSideraInstitutionBrowserVisible(false).catch(() => undefined);
    if (!institutionBrowserVisible) {
      void setSideraInstitutionBrowserShellVisible(false).catch(() => undefined);
    }
  }, [institutionBrowserVisible]);

  useEffect(() => {
    if (!settings || !activeProject || !isDesktopRuntime() || !piDatabaseDir) return;
    const revision = piConversationScopeRevisionRef.current + 1;
    piConversationScopeRevisionRef.current = revision;
    const navigationRequest = ++piConversationNavigationRequestRef.current;
    const workspaceEpoch = agentWorkspaceEpoch.current;
    let disposed = false;
    const initializationIsCurrent = () => !disposed && revision === piConversationScopeRevisionRef.current
      && navigationRequest === piConversationNavigationRequestRef.current
      && agentWorkspaceKey === currentAgentWorkspaceKey.current && workspaceEpoch === agentWorkspaceEpoch.current;
    setPiConversationLoading(true);
    setPiToolApproval(null);
    piSessionRef.current = null;
    piActiveTurnRef.current = null;
    setPiGenerating(false);
    void (async () => {
      try {
        await resetPiConversationRuntimes(true);
        if (!initializationIsCurrent()) return;
        if ((await getSideraPiStatus()).supportsBackgroundSessions) {
          await recoverInterruptedSideraConversationTurns({ databaseDir: piDatabaseDir, projectId: activeProject.id });
          if (!initializationIsCurrent()) return;
        }
        let snapshot = await openRecentSideraConversation({
          databaseDir: piDatabaseDir,
          projectId: activeProject.id,
        });
        if (!initializationIsCurrent()) return;
        if (!snapshot) {
          snapshot = await createSideraConversation({
            databaseDir: piDatabaseDir,
            projectId: activeProject.id,
            conversationId: globalThis.crypto?.randomUUID?.(),
            provider: settings.provider,
            model: settings.model,
          });
        }
        if (!initializationIsCurrent()) return;
        const conversations = await listSideraConversations({
          databaseDir: piDatabaseDir,
          projectId: activeProject.id,
          status: "all",
        });
        if (!initializationIsCurrent()) return;
        applyPiConversationSnapshot(snapshot);
        setPiConversations(conversations);
      } catch (error) {
        if (initializationIsCurrent()) setPiConversationError(`对话历史初始化失败：${describeSideraPiError(error)}`);
      } finally {
        if (initializationIsCurrent()) setPiConversationLoading(false);
      }
    })();
    return () => {
      disposed = true;
    };
  }, [
    activeProject?.id,
    agentWorkspaceKey,
    applyPiConversationSnapshot,
    piDatabaseDir,
    resetPiConversationRuntimes,
    Boolean(settings),
  ]);

  useEffect(() => () => {
    window.clearTimeout(piCheckpointTimerRef.current);
    window.clearTimeout(piAgentActivityTimerRef.current);
    window.clearTimeout(institutionActivityTimerRef.current);
    if (isDesktopRuntime()) void setSideraInstitutionBrowserVisible(false).catch(() => undefined);
    void flushPiTurnCheckpoints();
  }, [flushPiTurnCheckpoints]);

  useEffect(() => {
    if (!isDesktopRuntime()) return undefined;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listenSideraPiEvents((event) => {
      if (disposed) return;
      const entry = piRuntimesRef.current.accept(event);
      if (!entry) return;
      const visible = entry.owner.workspaceKey === currentAgentWorkspaceKey.current
        && entry.owner.conversationId === piActiveConversationRef.current?.id;
      if (event.type === "runtime-error") {
        entry.error = describeSideraPiError(new Error(`${event.code}:${event.message}`));
      }
      syncPiConversationRuntime(entry);
      const messageId = ("messageId" in event ? event.messageId : undefined)
        ?? (event.type === "runtime-error" ? entry.turns.at(-1)?.id : undefined);
      if (messageId) {
        const terminal = event.type === "turn-complete" || event.type === "turn-cancelled" || event.type === "runtime-error";
        if (event.type !== "turn-start") checkpointPiTurn(messageId, terminal || event.type === "assistant-replace");
        if (terminal) {
          notifyPiTurnSettled(messageId);
          const generation = entry.generation;
          void getSideraPiSessionStats(entry.owner.conversationId).then(stats => {
            if (!piRuntimesRef.current.has(entry) || entry.generation !== generation
              || stats.sessionId !== entry.owner.conversationId) return;
            entry.stats = stats;
            syncPiConversationRuntime(entry);
          }).catch(() => undefined);
          void refreshPiConversationList().catch(() => undefined);
        }
      }
      if (!visible) return; // Background A never changes B's global notices or approval UI.
      if (event.type === "turn-start" || event.type === "tool-approval-requested" || event.type === "turn-cancelled") {
        window.clearTimeout(piAgentActivityTimerRef.current);
        setPiAgentTerminalActivity(null);
      } else if (event.type === "turn-complete") {
        publishPiAgentTerminalActivity("complete");
      } else if (event.type === "runtime-error") {
        publishPiAgentTerminalActivity("failed");
        if (activeViewRef.current !== "agent") showNotice(entry.error, "error");
      }
    }).then(dispose => {
      if (disposed) dispose();
      else unlisten = dispose;
    }).catch(error => {
      if (!disposed) setPiConversationError(describeSideraPiError(error));
    });
    return () => { disposed = true; unlisten?.(); };
  }, [checkpointPiTurn, notifyPiTurnSettled, publishPiAgentTerminalActivity,
    refreshPiConversationList, showNotice, syncPiConversationRuntime]);

  const piConfigKey = settings && activeProject
    ? [
        activeProject.id,
        piDatabaseDir,
        settings.provider,
        settings.baseUrl.trim(),
        settings.model.trim(),
        settings.sideraCacheRetention,
        settings.useEnvKey ? "env" : "keyring",
      ].join("\u0000")
    : "";

  useEffect(() => {
    if (!piConfigKey) return;
    const previous = piConfigKeyRef.current;
    piConfigKeyRef.current = piConfigKey;
    if (!previous || previous === piConfigKey || !piRuntimesRef.current.values().some(entry => entry.session || entry.active)) return;
    void resetPiConversationRuntimes().catch(error => setPiConversationError(describeSideraPiError(error)));
  }, [piConfigKey, resetPiConversationRuntimes]);

  const submitSideraPrompt = useCallback(async (event: AgentPromptSubmitEvent) => {
    const submittedWorkspaceEpoch = agentWorkspaceEpoch.current;
    const workspaceKey = currentAgentWorkspaceKey.current;
    const submittedTurns = piConversationTurnsRef.current;
    const submissionIsCurrent = () => submittedWorkspaceEpoch === agentWorkspaceEpoch.current
      && workspaceKey === currentAgentWorkspaceKey.current
      && (!event.researchWorkspaceKey || event.researchWorkspaceKey === workspaceKey);
    if (!submissionIsCurrent()) {
      setPiConversationError("研究范围所属库或项目已切换，请重新选择。"); return;
    }
    const scopeIssue = agentWorkspaceMemoryRef.current.blockReason(workspaceKey, piActiveConversationRef.current?.id);
    if (scopeIssue) { setPiConversationError(scopeIssue); return; }
    const messageId = globalThis.crypto?.randomUUID?.()
      ?? `sidera-pi-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let conversation = piActiveConversationRef.current;
    let entry: PiConversationRuntime | undefined;
    try {
      await piRuntimeResetRef.current;
      if (!submissionIsCurrent()) return;
      if (!settings || !activeProject) throw new Error("当前项目或模型设置尚未就绪，请先打开设置完成配置。");
      if (!conversation) {
        const snapshot = await createSideraConversation({
          databaseDir: piDatabaseDir, projectId: activeProject.id,
          conversationId: globalThis.crypto?.randomUUID?.(), provider: settings.provider, model: settings.model,
        });
        if (!submissionIsCurrent()) return;
        adoptAgentToolsForConversation(snapshot.conversation.id);
        applyPiConversationSnapshot(snapshot);
        conversation = snapshot.conversation;
      }
      entry = piRuntimesRef.current.ensure({ workspaceKey, databaseDir: piDatabaseDir,
        projectId: activeProject.id, conversationId: conversation.id }, conversation, submittedTurns);
      const nextTurn: SideraConversationTurn = {
        id: messageId, submittedAtMs: event.submittedAtMs, userText: event.text,
        researchScopeLabel: event.researchScopeLabel,
        assistant: { id: messageId, status: "streaming", markdown: "", entityRefs: [] },
      };
      piRuntimesRef.current.begin(entry, nextTurn);
      syncPiConversationRuntime(entry);
      window.clearTimeout(piAgentActivityTimerRef.current);
      setPiAgentTerminalActivity(null);
      if (!conversation.contextAvailable && conversation.turnCount > 0) {
        // A first-turn cancellation can settle before Pi flushes its new
        // session file. Recheck the exact owner before trusting that snapshot.
        const recoveryOwner = { ...entry.owner };
        const recovered = (await listSideraConversations({
          databaseDir: recoveryOwner.databaseDir, projectId: recoveryOwner.projectId, status: "all",
        })).find(row => row.id === recoveryOwner.conversationId && row.projectId === recoveryOwner.projectId);
        if (!submissionIsCurrent() || !piRuntimesRef.current.has(entry)
          || entry.active?.messageId !== messageId) return;
        if (!recovered?.contextAvailable) {
          throw new Error("该会话的 Pi 上下文不可恢复，请新建对话后继续。");
        }
        entry.conversation = recovered;
        setPiConversations(rows => rows.map(row => row.id === recovered.id
          && row.projectId === recovered.projectId ? recovered : row));
        if (piActiveConversationRef.current?.id === recovered.id) {
          piActiveConversationRef.current = recovered;
          setPiActiveConversation(recovered);
        }
      }
      await persistPiTurn(nextTurn);
      if (!submissionIsCurrent() || !piRuntimesRef.current.has(entry) || entry.active?.messageId !== messageId) return;
      if (piRuntimesRef.current.values().some(other => other !== entry && other.active)) {
        const status = await getSideraPiStatus();
        // A live Vite frontend can temporarily be paired with the old desktop.
        // Never let an old singleton runtime replace A when B is submitted.
        if (!status.supportsBackgroundSessions) throw new Error("当前桌面运行时尚未更新为后台多会话版本；A 已保留，请更新开发版后再发送 B。");
      }
      if (!submissionIsCurrent() || !piRuntimesRef.current.has(entry) || entry.active?.messageId !== messageId) return;
      const session = await startSideraPiSession({
        projectId: entry.owner.projectId, conversationId: entry.owner.conversationId,
        databaseDir: entry.owner.databaseDir, provider: settings.provider,
        baseUrl: settings.baseUrl, model: settings.model, useEnvKey: settings.useEnvKey,
        cacheRetention: settings.sideraCacheRetention,
      });
      if (!submissionIsCurrent() || !piRuntimesRef.current.has(entry) || entry.active?.messageId !== messageId) {
        if (session.processEpoch !== undefined) await stopSideraPiSession(session.sessionId, {
          databaseDir: entry.owner.databaseDir, projectId: entry.owner.projectId, processEpoch: session.processEpoch,
        });
        return;
      }
      entry.session = session;
      syncPiConversationRuntime(entry);
      await submitSideraPiPrompt({
        sessionId: session.sessionId, messageId, prompt: event.text,
        readingContext: event.readingContext, researchContext: event.researchContext,
        institutionContext: event.institutionContext,
      }, { databaseDir: entry.owner.databaseDir, projectId: entry.owner.projectId, processEpoch: session.processEpoch });
    } catch (error) {
      const message = describeSideraPiError(error);
      if (entry && piRuntimesRef.current.has(entry) && entry.active?.messageId === messageId) {
        entry.active = null;
        entry.approval = null;
        entry.activity = "failed";
        entry.error = message;
        updatePiConversationTurn(messageId, turn => ({ ...turn, assistant: { ...turn.assistant,
          status: "failed", markdown: turn.assistant.markdown || message,
          entityRefs: [], evidenceGateStatus: "invalid" } }), true);
        notifyPiTurnSettled(messageId);
      } else if (submissionIsCurrent() && !entry) setPiConversationError(message);
    }
  }, [activeProject, adoptAgentToolsForConversation, applyPiConversationSnapshot, notifyPiTurnSettled,
    persistPiTurn, piDatabaseDir, settings, syncPiConversationRuntime, updatePiConversationTurn]);

  const stopSideraGeneration = useCallback(() => {
    const id = piActiveConversationRef.current?.id;
    const entry = id ? piRuntimesRef.current.get(currentAgentWorkspaceKey.current, id) : undefined;
    const active = entry?.active;
    if (!entry || !active) return;
    const pendingStart = active.revision === 0;
    if (pendingStart) {
      piRuntimesRef.current.cancel(entry);
      syncPiConversationRuntime(entry);
      checkpointPiTurn(active.messageId, true);
      notifyPiTurnSettled(active.messageId);
    }
    void abortSideraPiTurn({ sessionId: active.sessionId, messageId: active.messageId }).catch(error => {
      if (pendingStart && String(error).includes("SIDERA_PI_SESSION_NOT_STARTED")) return;
      entry.error = describeSideraPiError(error);
      syncPiConversationRuntime(entry);
    });
  }, [checkpointPiTurn, notifyPiTurnSettled, syncPiConversationRuntime]);

  const preparePiConversationChange = useCallback(async (_reason: string, isCurrent: () => boolean = () => true) => {
    if (!isCurrent()) return false;
    // Navigation invalidates only view-owned intents, never conversation-owned work.
    agentReadingConversationRevisionRef.current += 1;
    setAgentReadingDraftIntent(null);
    setAgentTools(value => value.reader ? { ...value, reader: { ...value.reader, anchor: undefined } } : value);
    await piRuntimeResetRef.current;
    if (!isCurrent()) return false;
    // Checkpoints already carry immutable owners and are serialized. A slow A
    // save must not prevent the user from opening B.
    void flushPiTurnCheckpoints();
    return isCurrent();
  }, [flushPiTurnCheckpoints, setAgentTools]);

  const beginPiConversationNavigation = useCallback(() => {
    if (agentWorkspaceKey !== currentAgentWorkspaceKey.current) return () => false;
    const request = ++piConversationNavigationRequestRef.current;
    const workspaceEpoch = agentWorkspaceEpoch.current;
    const scopeRevision = piConversationScopeRevisionRef.current;
    return () => request === piConversationNavigationRequestRef.current
      && agentWorkspaceKey === currentAgentWorkspaceKey.current && workspaceEpoch === agentWorkspaceEpoch.current
      && scopeRevision === piConversationScopeRevisionRef.current;
  }, [agentWorkspaceKey]);

  const createNewPiConversation = useCallback(async () => {
    if (!settings || !activeProject || !piDatabaseDir || !isDesktopRuntime()) return;
    const navigationIsCurrent = beginPiConversationNavigation();
    if (!await preparePiConversationChange("新建对话", navigationIsCurrent) || !navigationIsCurrent()) {
      if (navigationIsCurrent()) setPiConversationLoading(false);
      return;
    }
    setPiConversationLoading(true);
    try {
      const snapshot = await createSideraConversation({
        databaseDir: piDatabaseDir,
        projectId: activeProject.id,
        conversationId: globalThis.crypto?.randomUUID?.(),
        provider: settings.provider,
        model: settings.model,
      });
      if (!navigationIsCurrent()) return;
      applyPiConversationSnapshot(snapshot);
      await refreshPiConversationList();
    } catch (error) {
      if (navigationIsCurrent()) setPiConversationError(`新对话创建失败：${describeSideraPiError(error)}`);
    } finally {
      if (navigationIsCurrent()) setPiConversationLoading(false);
    }
  }, [activeProject, applyPiConversationSnapshot, beginPiConversationNavigation, piDatabaseDir, preparePiConversationChange, refreshPiConversationList, settings]);

  const openPiConversationById = useCallback(async (conversationId: string) => {
    if (!settings || !activeProject || !piDatabaseDir || !isDesktopRuntime()) return;
    if (piActiveConversationRef.current?.id === conversationId) return;
    const navigationIsCurrent = beginPiConversationNavigation();
    if (!await preparePiConversationChange("切换对话", navigationIsCurrent) || !navigationIsCurrent()) {
      if (navigationIsCurrent()) setPiConversationLoading(false);
      return;
    }
    setPiConversationLoading(true);
    try {
      const snapshot = await openSideraConversation({
        databaseDir: piDatabaseDir,
        projectId: activeProject.id,
        conversationId,
      });
      if (!navigationIsCurrent()) return;
      applyPiConversationSnapshot(snapshot);
      await refreshPiConversationList();
    } catch (error) {
      if (navigationIsCurrent()) setPiConversationError(`对话打开失败：${describeSideraPiError(error)}`);
    } finally {
      if (navigationIsCurrent()) setPiConversationLoading(false);
    }
  }, [activeProject, applyPiConversationSnapshot, beginPiConversationNavigation, piDatabaseDir, preparePiConversationChange, refreshPiConversationList, settings]);

  const renamePiConversationById = useCallback(async (conversationId: string, title: string) => {
    if (!settings || !activeProject || !piDatabaseDir || !title.trim() || !isDesktopRuntime()) return;
    try {
      const summary = await renameSideraConversation({
        databaseDir: piDatabaseDir,
        projectId: activeProject.id,
        conversationId,
        title: title.trim(),
      });
      setPiConversations((rows) => rows.map((row) => row.id === summary.id ? summary : row));
      if (piActiveConversationRef.current?.id === summary.id) {
        piActiveConversationRef.current = summary;
        setPiActiveConversation(summary);
      }
    } catch (error) {
      setPiConversationError(`重命名失败：${describeSideraPiError(error)}`);
    }
  }, [activeProject, piDatabaseDir, settings]);

  const archivePiConversationById = useCallback(async (conversationId: string) => {
    if (!settings || !activeProject || !piDatabaseDir || !isDesktopRuntime()) return;
    const isCurrent = piActiveConversationRef.current?.id === conversationId;
    if (isCurrent && !await preparePiConversationChange("归档当前对话")) return;
    setPiConversationLoading(true);
    try {
      await archiveSideraConversation({
        databaseDir: piDatabaseDir,
        projectId: activeProject.id,
        conversationId,
      });
      if (isCurrent) {
        let snapshot = await openRecentSideraConversation({
          databaseDir: piDatabaseDir,
          projectId: activeProject.id,
        });
        if (!snapshot) {
          snapshot = await createSideraConversation({
            databaseDir: piDatabaseDir,
            projectId: activeProject.id,
            conversationId: globalThis.crypto?.randomUUID?.(),
            provider: settings.provider,
            model: settings.model,
          });
        }
        applyPiConversationSnapshot(snapshot);
      }
      await refreshPiConversationList();
    } catch (error) {
      setPiConversationError(`归档失败：${describeSideraPiError(error)}`);
    } finally {
      setPiConversationLoading(false);
    }
  }, [activeProject, applyPiConversationSnapshot, piDatabaseDir, preparePiConversationChange, refreshPiConversationList, settings]);

  const restorePiConversationById = useCallback(async (conversationId: string) => {
    if (!settings || !activeProject || !piDatabaseDir || !isDesktopRuntime()) return;
    try {
      await restoreSideraConversation({
        databaseDir: piDatabaseDir,
        projectId: activeProject.id,
        conversationId,
      });
      await refreshPiConversationList();
    } catch (error) {
      setPiConversationError(`恢复失败：${describeSideraPiError(error)}`);
    }
  }, [activeProject, piDatabaseDir, refreshPiConversationList, settings]);

  const deletePiConversationById = useCallback(async (conversationId: string) => {
    if (!settings || !activeProject || !piDatabaseDir || !isDesktopRuntime()) return;
    const row = piConversations.find((conversation) => conversation.id === conversationId);
    if (!row || row.status !== "archived") return;
    if (!window.confirm(`永久删除“${row.title}”？该操作会同时删除对应的 Pi 上下文文件，且无法恢复。`)) return;
    const isCurrent = piActiveConversationRef.current?.id === conversationId;
    if (isCurrent && !await preparePiConversationChange("删除当前归档对话")) return;
    setPiConversationLoading(true);
    try {
      const entry = piRuntimesRef.current.get(currentAgentWorkspaceKey.current, conversationId);
      if (entry) {
        if (entry.active || entry.session && (await getSideraPiStatus()).supportsBackgroundSessions) {
          await stopSideraPiSession(conversationId, { databaseDir: entry.owner.databaseDir,
            projectId: entry.owner.projectId, processEpoch: entry.session?.processEpoch });
        }
        if (entry.active) {
          const messageId = entry.active.messageId;
          piRuntimesRef.current.cancel(entry);
          checkpointPiTurn(messageId, true);
          notifyPiTurnSettled(messageId);
        }
        await flushPiTurnCheckpoints();
        piRuntimesRef.current.remove(entry);
      }
      await deleteSideraConversation({
        databaseDir: piDatabaseDir,
        projectId: activeProject.id,
        conversationId,
      });
      if (isCurrent) {
        let snapshot = await openRecentSideraConversation({
          databaseDir: piDatabaseDir,
          projectId: activeProject.id,
        });
        if (!snapshot) {
          snapshot = await createSideraConversation({
            databaseDir: piDatabaseDir,
            projectId: activeProject.id,
            conversationId: globalThis.crypto?.randomUUID?.(),
            provider: settings.provider,
            model: settings.model,
          });
        }
        applyPiConversationSnapshot(snapshot);
      }
      await refreshPiConversationList();
    } catch (error) {
      setPiConversationError(`永久删除失败：${describeSideraPiError(error)}`);
    } finally {
      setPiConversationLoading(false);
    }
  }, [activeProject, applyPiConversationSnapshot, checkpointPiTurn, flushPiTurnCheckpoints, notifyPiTurnSettled,
    piConversations, piDatabaseDir, preparePiConversationChange, refreshPiConversationList, settings]);

  const decidePiToolApproval = useCallback(async (decision: "approved" | "rejected") => {
    const approval = piToolApproval;
    if (!approval) return;
    try {
      await decideSideraToolApproval({ approvalId: approval.approvalId, decision });
    } catch (error) {
      setPiConversationError(describeSideraPiError(error));
    }
  }, [piToolApproval]);

  const cancelEdgeNavigationArm = useCallback(() => {
    if (edgeNavigationTimerRef.current !== null) {
      window.clearTimeout(edgeNavigationTimerRef.current);
      edgeNavigationTimerRef.current = null;
    }
    setEdgeNavigationPhase((current) => current === "open" ? current : "idle");
  }, []);

  const openAgentNavigation = useCallback((openedBy: "edge" | "keyboard") => {
    if (edgeNavigationTimerRef.current !== null) {
      window.clearTimeout(edgeNavigationTimerRef.current);
      edgeNavigationTimerRef.current = null;
    }
    if (edgeNavigationCloseTimerRef.current !== null) {
      window.clearTimeout(edgeNavigationCloseTimerRef.current);
      edgeNavigationCloseTimerRef.current = null;
    }
    if (isDesktopRuntime()) {
      void setSideraInstitutionBrowserVisible(false).catch(() => undefined);
    }
    setAgentNavigationOpen(true);
    setEdgeNavigationPhase("open");
    setEdgeNavigationOpenedBy(openedBy);
  }, []);

  const closeAgentNavigation = useCallback(() => {
    if (edgeNavigationTimerRef.current !== null) {
      window.clearTimeout(edgeNavigationTimerRef.current);
      edgeNavigationTimerRef.current = null;
    }
    if (edgeNavigationCloseTimerRef.current !== null) {
      window.clearTimeout(edgeNavigationCloseTimerRef.current);
      edgeNavigationCloseTimerRef.current = null;
    }
    setAgentNavigationOpen(false);
    setEdgeNavigationPhase("idle");
    setEdgeNavigationOpenedBy(null);
  }, []);

  const cancelNavigationAutoClose = useCallback(() => {
    if (edgeNavigationCloseTimerRef.current === null) return;
    window.clearTimeout(edgeNavigationCloseTimerRef.current);
    edgeNavigationCloseTimerRef.current = null;
  }, []);

  const scheduleNavigationAutoClose = useCallback(() => {
    cancelNavigationAutoClose();
    edgeNavigationCloseTimerRef.current = window.setTimeout(() => {
      edgeNavigationCloseTimerRef.current = null;
      closeAgentNavigation();
    }, 220);
  }, [cancelNavigationAutoClose, closeAgentNavigation]);

  const armEdgeNavigation = useCallback(() => {
    if (agentNavigationOpen || edgeNavigationTimerRef.current !== null) return;
    setEdgeNavigationPhase("arming");
    edgeNavigationTimerRef.current = window.setTimeout(() => {
      edgeNavigationTimerRef.current = null;
      openAgentNavigation("edge");
    }, 150);
  }, [agentNavigationOpen, openAgentNavigation]);

  useEffect(() => {
    const handleGlobalNavigationKey = (event: KeyboardEvent) => {
      if (event.altKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (agentNavigationOpen) closeAgentNavigation();
        else openAgentNavigation("keyboard");
        return;
      }
      if (event.key !== "Escape" || !agentNavigationOpen) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeAgentNavigation();
    };
    window.addEventListener("keydown", handleGlobalNavigationKey, true);
    return () => {
      window.removeEventListener("keydown", handleGlobalNavigationKey, true);
      if (edgeNavigationTimerRef.current !== null) window.clearTimeout(edgeNavigationTimerRef.current);
      if (edgeNavigationCloseTimerRef.current !== null) window.clearTimeout(edgeNavigationCloseTimerRef.current);
    };
  }, [agentNavigationOpen, closeAgentNavigation, openAgentNavigation]);

  const handleAgentInitialReady = useCallback((lifecycleEpoch: number) => {
    if (!isCurrentAgentBackgroundEpoch(
      lifecycleEpoch,
      agentBackgroundLifecycleRef.current.epoch,
    )) return;
    if (bypassSideraBoot || sideraAgentStartupSettledRef.current) return;
    sideraAgentStartupSettledRef.current = true;
    sideraAgentFirstFrameReadyRef.current = true;
    setSideraBootPhase((current) => (
      current === "mounting-agent" ? "ready" : current
    ));
  }, [bypassSideraBoot]);

  const handleAgentInitialError = useCallback((lifecycleEpoch: number, message: string) => {
    if (!isCurrentAgentBackgroundEpoch(
      lifecycleEpoch,
      agentBackgroundLifecycleRef.current.epoch,
    )) return;
    if (
      isMissingImmersiveVisualSource(message)
      && !sideraMissingVisualFallbackStartedRef.current
    ) {
      sideraMissingVisualFallbackStartedRef.current = true;
      sideraAgentFirstFrameReadyRef.current = false;
      setSideraStaticBackground(true);
      setSideraStaticFallbackAllowed(false);
      setSideraBootError("");
      if (sideraSplashMountedRef.current && !bypassSideraBoot) {
        setSideraBootPhase("mounting-agent");
      }
      showNotice(
        "当前论文库尚未生成可用动态星图，已使用静态背景进入应用。",
        "info",
        { dismissAfterMs: 8_000 },
      );
      return;
    }
    if (
      !sideraSplashMountedRef.current
      || bypassSideraBoot
      || sideraAgentStartupSettledRef.current
    ) return;
    sideraAgentStartupSettledRef.current = true;
    setSideraBootError(message);
    setSideraStaticFallbackAllowed(true);
    setSideraBootPhase("failed");
  }, [bypassSideraBoot, showNotice]);

  const agentInitialCallbacks = useMemo(() => {
    const lifecycleEpoch = agentMountRevision;
    return {
      ready: () => handleAgentInitialReady(lifecycleEpoch),
      error: (message: string) => handleAgentInitialError(lifecycleEpoch, message),
    };
  }, [agentMountRevision, handleAgentInitialError, handleAgentInitialReady]);

  const advanceAgentBackgroundLibrary = useCallback((databaseDir: string, projectId: string) => {
    const transition = transitionAgentBackgroundLibrary(
      agentBackgroundLifecycleRef.current,
      databaseDir,
      projectId,
    );
    if (!transition.changed) return false;
    agentBackgroundLifecycleRef.current = transition.current;
    sideraMissingVisualFallbackStartedRef.current = false;
    setSideraStaticBackground(false);
    setSideraStaticFallbackAllowed(false);
    setSideraBootError("");
    setAgentMountRevision(transition.current.epoch);
    return true;
  }, []);

  const retrySideraBoot = () => {
    sideraBootStartedAtRef.current = performance.now();
    sideraAgentStartupSettledRef.current = false;
    sideraAgentFirstFrameReadyRef.current = false;
    sideraMissingVisualFallbackStartedRef.current = false;
    setSideraSplashMounted(true);
    setSideraSplashExiting(false);
    setSideraBootStatusVisible(false);
    setSideraBootError("");
    setSideraStaticBackground(false);
    setSideraStaticFallbackAllowed(false);
    setSideraBootPhase("booting-data");
    const nextEpoch = agentBackgroundLifecycleRef.current.epoch + 1;
    agentBackgroundLifecycleRef.current = {
      ...agentBackgroundLifecycleRef.current,
      epoch: nextEpoch,
    };
    setAgentMountRevision(nextEpoch);
    setSideraBootRevision((value) => value + 1);
  };

  const openSettingsFromSplash = async () => {
    try {
      if (!settings) setSettings(await getAiSettings());
      if (!activeProject) setActiveProject(await getActiveProject());
      setActiveView("settings");
      sideraAgentStartupSettledRef.current = true;
      setSideraBootPhase("ready");
    } catch (error) {
      setSideraBootError(error instanceof Error ? error.message : "无法打开设置。");
      setSideraBootPhase("failed");
    }
  };

  const sideraSplash = sideraSplashMounted ? (
    <SideraSplash
      phase={sideraBootPhase}
      exiting={sideraSplashExiting}
      showStatus={sideraBootStatusVisible}
      error={sideraBootError}
      allowStaticFallback={sideraStaticFallbackAllowed}
      onRetry={retrySideraBoot}
      onOpenSettings={() => void openSettingsFromSplash()}
      onUseStaticBackground={() => {
        sideraMissingVisualFallbackStartedRef.current = true;
        sideraAgentStartupSettledRef.current = false;
        sideraAgentFirstFrameReadyRef.current = false;
        setSideraStaticBackground(true);
        setSideraBootError("");
        setSideraBootPhase("mounting-agent");
      }}
      onOpenSource={() => void openExternalUrl("https://ctext.org/wiki.pl?chapter=795512&if=en")}
    />
  ) : null;

  if (librarySetupRequired && settings && librarySetupState) {
    return (
      <>
        <SideraTitleBar variant="transparent" />
        <div className="sidera-library-setup-frame">
          <LibrarySetupView
            state={librarySetupState}
            onComplete={async (result) => {
              await saveAiSettings({
                ...settings,
                databaseDir: result.databaseDir,
                dataDir: result.databaseDir,
                librarySetupCompleted: true,
                librarySetupMode: result.mode,
              });
              setLoading(true);
              try {
                await prepareLibraryDatabase(result.databaseDir);
                await refreshAll();
                setLibrarySetupRequired(false);
                setLibrarySetupState(null);
                showNotice(result.summary, "success");
                sideraAgentStartupSettledRef.current = false;
                sideraAgentFirstFrameReadyRef.current = false;
                setSideraBootPhase("mounting-agent");
              } finally {
                setLoading(false);
              }
            }}
          />
        </div>
        {sideraSplash}
      </>
    );
  }

  const renderSidebarContents = () => (
    <>
      <div className="sidera-navigation-drawer__header">
        <span>导航</span>
        <button
          type="button"
          className="agent-navigation-drawer__close"
          title="关闭导航"
          aria-label="关闭导航"
          onClick={closeAgentNavigation}
        >
          <X size={15} />
        </button>
      </div>

      <ProjectSwitcher
        projects={projects}
        activeProject={activeProject}
        onSwitch={switchProject}
        onCreate={createNewProject}
        onRename={renameActiveProject}
        onDelete={deleteActiveProject}
      />

      <nav className="mt-5 space-y-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.id === activeView || (item.id === "agent" && activeView === "agent-runs");
          return (
            <button
              key={item.id}
              className={`nav-row ${active ? "nav-row-active" : ""}`}
              onClick={() => {
                setActiveView(item.id);
                closeAgentNavigation();
              }}
            >
              <Icon size={17} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{item.label}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="mt-auto rounded-[14px] border border-white/[0.07] bg-white/[0.025] p-3 text-xs text-ink/55">
        <div className="mb-2 flex items-center gap-2 text-ink/75">
          <Database size={14} />
          本地数据层
        </div>
        <div>SQLite 承载论文主库与 Agent 运行，IndexedDB 保留界面设置和兼容数据。</div>
        <div className="mt-2 text-ink/35">v{__APP_VERSION__} · {libraryStatus ? formatBytes(libraryStatus.sizeBytes) : "loading"}</div>
      </div>
    </>
  );

  const shellScene: SideraShellScene = activeView === "agent"
    ? "agent"
    : activeView === "galaxy"
      ? "research-galaxy"
      : activeView === "pipeline" && pipelineSpatialState.active
        ? "pipeline-formation"
        : "workbench";
  const usesWorkbenchBackground = shellScene === "workbench" || shellScene === "pipeline-formation";
  const navigationLayout: SideraNavigationLayout = shellScene === "workbench"
    ? "workbench-reserve"
    : "spatial-overlay";
  const piAgentActivity = resolveSideraAgentActivity({
    generating: piGenerating,
    toolApproval: piToolApproval,
    terminal: piAgentTerminalActivity,
  });
  const activeInstitutionSearch = Object.values(institutionSearchSnapshots)
    .find((snapshot) => snapshot?.status === "searching") ?? null;
  const institutionActivity = activeInstitutionSearch?.status === "searching"
    ? { status: "generating" as const, label: "机构资源正在检索", canStop: true }
    : institutionTerminalActivity === "complete"
      ? { status: "complete" as const, label: "机构检索已完成", canStop: false }
      : institutionTerminalActivity === "failed"
        ? { status: "failed" as const, label: "机构检索失败", canStop: false }
        : { status: "idle" as const, label: "", canStop: false };
  return (
    <main
      className={`app-shell app-shell--${shellScene}`}
      data-shell-scene={shellScene}
      data-navigation-open={agentNavigationOpen ? "true" : "false"}
      data-navigation-layout={navigationLayout}
      data-navigation-opened-by={edgeNavigationOpenedBy ?? "none"}
    >
      <SideraTitleBar
        variant="transparent"
        toolsHostRef={setTitleBarToolsHost}
        onBeforeToggleMaximize={handleBeforeToggleMaximize}
        onAfterToggleMaximize={handleAfterToggleMaximize}
      />
      {activeView !== "agent" && titleBarToolsHost && piAgentActivity.status !== "idle" ? createPortal(
        <div
          className="sidera-agent-activity"
          data-status={piAgentActivity.status}
          role={piAgentActivity.status === "failed" ? "alert" : "status"}
          aria-live={piAgentActivity.status === "failed" ? "assertive" : "polite"}
        >
          <button
            type="button"
            className="sidera-agent-activity__return"
            title="返回研究 Agent"
            onClick={() => {
              setPiAgentTerminalActivity(null);
              setActiveView("agent");
            }}
          >
            {piAgentActivity.status === "generating" ? <Loader2 className="sidera-agent-activity__spinner" size={12} /> : null}
            {piAgentActivity.status === "awaiting-approval" || piAgentActivity.status === "failed" ? <AlertTriangle size={12} /> : null}
            {piAgentActivity.status === "complete" ? <Check size={12} /> : null}
            <span>{piAgentActivity.label}</span>
          </button>
          {piAgentActivity.canStop ? (
            <button
              type="button"
              className="sidera-agent-activity__stop"
              title="停止当前回答"
              aria-label="停止当前 Agent 回答"
              onClick={stopSideraGeneration}
            >
              <Square size={10} fill="currentColor" />
            </button>
          ) : null}
        </div>,
        titleBarToolsHost,
      ) : null}
      {!institutionWorkspaceVisible && titleBarToolsHost && institutionActivity.status !== "idle" ? createPortal(
        <div
          className="sidera-agent-activity sidera-institution-activity"
          data-status={institutionActivity.status}
          role={institutionActivity.status === "failed" ? "alert" : "status"}
          aria-live={institutionActivity.status === "failed" ? "assertive" : "polite"}
        >
          <button
            type="button"
            className="sidera-agent-activity__return"
            title="返回机构资源"
            onClick={() => {
              setInstitutionTerminalActivity(null);
              setLiteratureWorkspaceTab("institution");
              setActiveView("search");
            }}
          >
            {institutionActivity.status === "generating" ? <Loader2 className="sidera-agent-activity__spinner" size={12} /> : null}
            {institutionActivity.status === "failed" ? <AlertTriangle size={12} /> : null}
            {institutionActivity.status === "complete" ? <Check size={12} /> : null}
            <span>{institutionActivity.label}</span>
          </button>
          {institutionActivity.canStop ? (
            <button
              type="button"
              className="sidera-agent-activity__stop"
              title="停止当前机构检索"
              aria-label="停止当前机构检索"
              onClick={() => void cancelSideraInstitutionSearch(activeInstitutionSearch?.taskId)}
            >
              <Square size={10} fill="currentColor" />
            </button>
          ) : null}
        </div>,
        titleBarToolsHost,
      ) : null}
      <div
        className="sidera-edge-navigation-hotzone"
        data-phase={edgeNavigationPhase}
        onPointerEnter={armEdgeNavigation}
        onPointerLeave={cancelEdgeNavigationArm}
        aria-hidden="true"
      />
      {agentNavigationOpen ? (
        <>
          <button
            type="button"
            className="agent-navigation-scrim"
            aria-label="关闭导航抽屉"
            onClick={closeAgentNavigation}
          />
          <aside
            className="sidebar-surface agent-navigation-drawer"
            onPointerEnter={cancelNavigationAutoClose}
            onPointerLeave={scheduleNavigationAutoClose}
          >
            {renderSidebarContents()}
          </aside>
        </>
      ) : null}

      <section
        ref={workspaceRef}
        className={`workspace workspace--${shellScene} ${usesWorkbenchBackground ? "workspace--workbench" : ""} ${documentReaderActive ? "workspace--reader-active" : ""} ${institutionBrowserVisible ? `workspace--institution-browser-${institutionBrowserPresentation}` : ""}`}
      >
        {settings && activeProject && (
          <div
            className={`sidera-shell-background-layer ${activeView === "agent" ? "sidera-shell-background-layer--agent" : "sidera-shell-background-layer--workbench"}`}
            aria-hidden={activeView !== "agent"}
          >
            <AgentDualBackgroundPage
              projectQuestion={projectLiterature.data?.question}
              key={agentBackgroundMountKey(
                settings.databaseDir,
                activeProject.id,
                agentMountRevision,
              )}
              settings={settings}
              workspaceMemory={agentWorkspaceMemoryRef.current}
              researchWorkspaceKey={agentWorkspaceKey}
              researchScopeRestoreIssue={agentScopeRestoreIssue}
              activeProject={activeProject}
              hotspots={hotspots}
              shellPresentation={institutionBrowserVisible || documentReaderActive ? "suspended" : activeView === "agent" ? "agent" : usesWorkbenchBackground ? "workbench" : "suspended"}
              windowGeometryTransitionActive={windowGeometryTransitionActive}
              backgroundSuspended={agentToolsVisible}
              toolWorkspaceOpen={agentToolsVisible}
              retainToolPanel={activeView === "agent" && agentToolsReady && agentToolsKey === agentWorkspaceKey
                && agentTools.tool === "reader" && Boolean(agentTools.reader?.versionId)}
              toolWorkspaceExpanded={agentToolsVisible && agentTools.expanded}
              toolIntentNonce={agentTools.intentNonce}
              researchContext={agentResearchContext && isAgentResearchContextCurrent(agentResearchContext, agentWorkspaceKey, v20Snapshot?.snapshotId) ? agentResearchContext : null}
              onClearResearchContext={() => chooseAgentResearchContext(null)}
              topicRequest={requestedTopic?.pending ? requestedTopic.context : undefined}
              onChooseTopic={accept => {
                if (accept && requestedTopic && !piConversationLoading && readingOriginsEqual(requestedTopic.origin, getAgentReadingOrigin())) {
                  chooseAgentResearchContext(requestedTopic.context);
                  setTopicQuestion({ ...requestedTopic, pending: false });
                  return;
                }
                setTopicQuestion(undefined);
              }}
              scopeReturn={agentResearchContext?.kind === "evidence-group" ? {
                label: "返回证据组",
                open: () => {
                  setSearchFocusIntent({ query: "", evidenceGroupId: agentResearchContext.groupId,
                    literatureScopeKey: agentWorkspaceKey, timestamp: Date.now() });
                  setLiteratureComparisonId(""); setLiteratureCellFocus(null);
                  setLiteratureWorkspaceTab("analysis"); setActiveView("search");
                },
              } : requestedTopic && !requestedTopic.pending && agentResearchContext?.kind === "hotspot"
                && requestedTopic.context.hotspotId === agentResearchContext.hotspotId ? {
                  label: requestedTopic.from === "galaxy" ? "返回星团" : "返回热点库",
                  open: () => {
                    if (requestedTopic.from === "hotspots") setHotspotFocusIntent({ hotspotId: requestedTopic.context.hotspotId, timestamp: Date.now() });
                    setActiveView(requestedTopic.from);
                  },
                } : undefined}
              onOpenTranslation={projectLiterature.data ? openAgentTranslation : undefined}
              institutionSourceRequestNonce={institutionSourceRequestNonce}
              onChooseInstitutionSource={() => {
                if (piConversationLoading) return;
                chooseAgentResearchContext({ kind: "institution", workspaceKey: agentWorkspaceKey,
                  institutionContext: { institutionId: "whu" }, label: "武大在线 · 题录／摘要" });
              }}
              readingDraftIntent={agentReadingDraftIntent} readingDraftOrigin={agentReadingOrigin}
              onAcceptReadingDraft={(intent) => {
                const update = acceptAgentReadingDraft(intent, getAgentReadingOrigin());
                if (!update || intent.nonce !== agentReadingNonceRef.current
                  || intent.nonce <= agentReadingAcceptedNonceRef.current || piConversationLoading) return false;
                agentReadingAcceptedNonceRef.current = intent.nonce;
                chooseAgentResearchContext(update.context); return true;
              }}
              onReadingDraftIntentHandled={(nonce) => setAgentReadingDraftIntent((value) => value?.nonce === nonce ? null : value)}
              onOpenTool={(tool) => { setAgentToolsKey(agentWorkspaceKey); setAgentTools((value) => openAgentTool(value, tool)); }}
              onCloseTools={() => setAgentTools(closeAgentTools)}
              onExitToolExpanded={() => setAgentTools((value) => value.expanded ? ({ ...value, expanded: false }) : value)}
              toolPanel={(showConversation, toolActive) => <Suspense fallback={<p role="status">正在加载研究工具…</p>}>
                {agentToolsReady ? <AgentResearchTools key={agentToolSessionKey} databaseDir={agentDatabaseDir} projectId={activeProject.id}
                  active={toolActive}
                  onOpenTranslation={projectLiterature.data ? openAgentTranslation : undefined}
                  institutionScope={piActiveConversation ? { databaseDir: agentDatabaseDir, projectId: activeProject.id, conversationId: piActiveConversation.id } : null}
                  onUseInstitutionSource={() => { if (!piConversationLoading) { setInstitutionSourceRequestNonce((n) => n + 1); showConversation(); } }}
                  literature={projectLiterature}
                  onAskGroup={askAboutGroup}
                  onOpenCandidate={id => {
                    if (!readingOriginsEqual(agentReadingOrigin, getAgentReadingOrigin())) return;
                    setSearchFocusIntent({ query: "", readingListCandidateId: id, returnToOnlineLibrary: true,
                      literatureScopeKey: agentWorkspaceKey, timestamp: Date.now() });
                    setLiteratureWorkspaceTab("library"); setActiveView("search");
                  }}
                  onAcquireInstitutionPaper={(snapshot, candidate, evidenceId, reviewIds) => {
                    if (piConversationLoading || !piActiveConversation || !readingOriginsEqual(agentReadingOrigin, getAgentReadingOrigin())) return;
                    setInstitutionAcquisitionHandoff({ nonce: ++institutionHandoffNonce.current, origin: { ...agentReadingOrigin },
                      owner: { databaseDir: agentDatabaseDir, projectId: activeProject.id, conversationId: piActiveConversation.id },
                      snapshot: structuredClone(snapshot), candidate: structuredClone(candidate), evidenceId, reviewIds });
                    setLiteratureWorkspaceTab("ingest"); setActiveView("search");
                  }}
                  workspaceKey={agentWorkspaceKey} snapshotId={v20Snapshot?.snapshotId} state={agentTools}
                  restoreNotice={agentToolRestoreNotice}
                  onChange={(update) => { if (!piConversationLoading && readingOriginsEqual(agentReadingOrigin, getAgentReadingOrigin())) setAgentTools(update); }}
                  readingOrigin={agentReadingOrigin}
                  onPrepareReadingAction={(action, scope, title, origin) => {
                    if (!readingOriginsEqual(origin, getAgentReadingOrigin()) || piConversationLoading) return;
                    try {
                      setAgentReadingDraftIntent(createAgentReadingDraftIntent(action, scope, title, origin, ++agentReadingNonceRef.current));
                    } catch (error) { showNotice(error instanceof Error ? error.message : "阅读问题准备失败。", "error"); }
                  }}
                  onUseScope={(scope) => {
                    if (!readingOriginsEqual(agentReadingOrigin, getAgentReadingOrigin())) return;
                    if (!isAgentResearchContextCurrent(scope, currentAgentWorkspaceKey.current, v20Snapshot?.snapshotId)) return;
                    chooseAgentResearchContext(structuredClone(scope)); showConversation();
                  }} onShowConversation={showConversation}
                  onClose={() => { showConversation(); setAgentTools(closeAgentTools); }}
                  onOpenPipeline={() => setActiveView("pipeline")} onOpenSemantic={() => setActiveView("galaxy")}
                  onTrackProject={() => { setActiveView("dashboard"); requestAnimationFrame(() => document.querySelector('[aria-label="课题跟踪"]')?.scrollIntoView({ block: "center" })); }}
                  onCompareProject={() => openLiteratureComparison()}
                  onOpenHotspot={(hotspotId) => { setHotspotFocusIntent({ hotspotId, timestamp: Date.now() }); setActiveView("hotspots"); }}
                  onOpenPaperPage={(paperId) => { setSearchFocusIntent({ paperId, query: "", timestamp: Date.now() }); setActiveView("search"); }}
                  onRefresh={refreshAll} onNotice={(message, tone) => showNotice(message, tone === "error" ? "error" : "info")}
                  service={documentReaderComposition.service} pdfAdapter={documentReaderComposition.pdfAdapter}
                  onIndexActivityChange={setDocumentIndexActivity} /> : <p role="status">正在切换会话工具…</p>}
              </Suspense>}
              navigationOpen={agentNavigationOpen}
              onCloseNavigation={closeAgentNavigation}
              onPromptSubmit={(event) => void submitSideraPrompt(event)}
              onPrepareProjectTask={(task) => {
                if (task.kind === "track-weekly") {
                  const query = /^(?:这个|当前)(?:主题|课题|方向)$/u.test(task.query) ? projectLiterature.data?.question ?? "" : task.query;
                  setWeeklyDraft({ scope: agentWorkspaceKey, query, sources: task.sources }); setActiveView("dashboard");
                } else if (task.kind === "discover") {
                  openLiteratureDiscovery({ ...task.request, rank: task.rank });
                  if (!task.request.query) showNotice("填写研究主题后，即可按所选年份和来源检索。", "info");
                } else if (task.kind === "reading-list") {
                  openReadingListTask(task.action);
                } else if (task.kind === "hotspot-update") {
                  setActiveView("pipeline");
                  requestAnimationFrame(() => document.querySelector('[aria-label="分析流水线进度"]')?.scrollIntoView({ block: "start" }));
                } else {
                  const tables = workspaceComparisonTables(projectLiterature);
                  const id = meetingComparisonId(tables, task.query, recentComparison?.scope === agentWorkspaceKey ? recentComparison.id : undefined);
                  const purpose = task.kind === "meeting" ? "meeting" : task.purpose;
                  openLiteratureComparison(id, id ? `output-${purpose}` : undefined);
                  showNotice(id ? `已打开比较表，核对后可生成${researchOutputLabels[purpose]}。` : `请选择用于${researchOutputLabels[purpose]}的比较表。`, "info");
                }
              }}
              conversationTurns={piConversationTurns}
              conversationGenerating={piGenerating}
              conversationActivities={piConversationActivities}
              conversationError={piConversationError}
              conversations={piConversations}
              activeConversationId={piActiveConversation?.id}
              conversationLoading={piConversationLoading}
              sessionStats={piSessionStats}
              toolApproval={piToolApproval}
              onNewConversation={() => void createNewPiConversation()}
              onSelectConversation={(conversationId) => void openPiConversationById(conversationId)}
              onRenameConversation={(conversationId, title) => void renamePiConversationById(conversationId, title)}
              onArchiveConversation={(conversationId) => void archivePiConversationById(conversationId)}
              onRestoreConversation={(conversationId) => void restorePiConversationById(conversationId)}
              onDeleteConversation={(conversationId) => void deletePiConversationById(conversationId)}
              onDecideToolApproval={(decision) => void decidePiToolApproval(decision)}
              onStopGeneration={stopSideraGeneration}
              onOpenSettings={() => setActiveView("settings")}
              onInitialReady={agentInitialCallbacks.ready}
              onInitialError={agentInitialCallbacks.error}
              forceStaticBackground={sideraStaticBackground}
              onOpenPaperDetail={(paperId, title) => {
                openAgentReader({ paperId, title });
              }}
              onOpenHotspotDetail={(hotspotId) => {
                setAgentToolsKey(agentWorkspaceKey);
                setAgentTools((value) => focusAgentHotspot(value, hotspotId));
              }}
              onOpenDocumentEvidence={(reference) => {
                if (!reference.paperId || !reference.documentVersionId || !reference.anchor) return;
                openAgentReader({ paperId: reference.paperId, versionId: reference.documentVersionId,
                  anchor: reference.anchor, citationSummary: reference.relationSummary });
              }}
              onOpenInstitutionEvidence={(reference) => {
                if (!reference.institutionEvidence || piConversationLoading) return;
                setAgentToolsKey(agentWorkspaceKey);
                setAgentTools((value) => ({ ...openAgentTool(value, "institution"), institutionEvidence: structuredClone(reference.institutionEvidence) }));
              }}
              onOpenRunCenter={() => setActiveView("agent-runs")}
              onOpenPipeline={() => setActiveView("pipeline")}
            />
          </div>
        )}
        {activeView === "dashboard" && (
          <DashboardView dashboard={dashboard} papers={papers} hotspots={hotspots} reports={workspaceReports} jobs={jobs} taskLogs={taskLogs} settings={settings} libraryMutationStatus={libraryMutationStatus} libraryStatus={libraryStatus} v20Snapshot={v20Snapshot} loading={loading} onNavigate={setActiveView}
            literaturePanel={<><TranslationTaskList key={`resume-${agentWorkspaceKey}`} jobs={translationJobs} onOpen={openTranslation} resumeOnly />
              <ProjectLiteraturePanel key={agentWorkspaceKey} state={projectLiterature} overview
              initialReadingList={overviewReadingReturn?.scope === agentWorkspaceKey ? overviewReadingReturn.target : undefined}
              onBatch={(ids, action) => openReadingListTask(action, ids)}
              onOpenGroup={(id, target) => openPaperGroup(id, target, true)}
              onReadingReturnHandled={() => setOverviewReadingReturn(undefined)}
              onReadFromList={(target) => {
                setDocumentEvidenceFocusIntent({ ...target, scopeKey: agentWorkspaceKey,
                  returnView: "dashboard", timestamp: Date.now() });
                setActiveView("search");
              }}
              sourceLibrary={settings && activeProject ? { databaseDir: settings.databaseDir, projectId: activeProject.id } : undefined}
              onReviewQuestionMaterial={(q, item, origin, signal) => reviewQuestionMaterial(q, item, origin, signal, false)}
              onOpenWatch={openLiteratureWatch} onHotspotRun={openHotspotRun}
              questionFocus={overviewQuestion?.scope === agentWorkspaceKey ? overviewQuestion.id : undefined}
              reviewReturn={overviewReviewReturn?.scope === agentWorkspaceKey ? overviewReviewReturn.visit : undefined}
              onCompareEditions={openEditionPair}
              onReviewRestored={() => setOverviewReviewReturn(undefined)}
              reports={workspaceReports}
              onOpenReport={openLiteratureReport} onSearch={findLiteratureGap} onQuestionDocument={openQuestionDocument}
              onReviewQuestion={openOverviewQuestion} onReviewVersion={(version, ref, title) => openLiteratureDocument(ref.paperId, version, title,
                "dashboard", version === ref.anchor.documentVersionId ? ref.anchor : undefined)}
              onOpenPaper={openLiteraturePaper} onResume={resumeLiteratureDocument}
              onInstitutionReadingOpened={() => { setLiteratureWorkspaceTab("institution"); setActiveView("search"); updateInstitutionBrowserPresentation("split"); }}
              onRunSearch={rerunLiteratureSearch} onOpenComparison={openLiteratureComparison} />
              {projectLiterature.data && <LiteratureTrackingPanel key={`tracking-${agentWorkspaceKey}`} state={projectLiterature} runner={literatureTracking}
                library={settings && activeProject ? { databaseDir: settings.databaseDir, projectId: activeProject.id } : undefined}
                onHotspotSource={openHotspotRun}
                onOpenCandidate={(candidateId, origin) => {
                  setDocumentEvidenceFocusIntent(null);
                  setSearchFocusIntent({ query: "", literatureScopeKey: agentWorkspaceKey, readingListCandidateId: candidateId, trackingCandidateOrigin: origin, timestamp: Date.now() });
                  setLiteratureWorkspaceTab("library"); setActiveView("search");
                }}
                weeklyQuery={weeklyDraft?.scope === agentWorkspaceKey ? weeklyDraft.query : undefined} onWeeklyHandled={() => setWeeklyDraft(null)}
                weeklySources={weeklyDraft?.scope === agentWorkspaceKey ? weeklyDraft.sources : undefined}
                reports={workspaceReports}
                onComparison={openLiteratureComparison} onReport={openLiteratureReport} onCompareEditions={openEditionPair}
                onCompareCellEditions={({ cell, title, original, versionId, revised, trackingOrigin }) => {
                  setSearchFocusIntent(null);
                  setDocumentEvidenceFocusIntent({ paperId: cell.paperId, title, versionId, trackingOrigin,
                    editionPair: { original: original.anchor, cell }, anchor: revised?.anchor,
                    startPage: revised ? undefined : original.anchor.pageIndex + 1,
                    returnView: "dashboard", scopeKey: agentWorkspaceKey, timestamp: Date.now() });
                  setActiveView("search");
                }}
                returnOrigin={trackingReturn?.scope === agentWorkspaceKey ? trackingReturn.origin : undefined} onReturned={() => setTrackingReturn(null)}
                taskReturn={activeWatchTask && { origin: activeWatchTask.origin, open: () => setActiveView(activeWatchTask.view),
                  label: activeWatchTask.view === "logs" ? "返回本次任务日志" : "返回流水线补查任务" }}
                onOpenExcerpt={(ref, title, origin) => openLiteratureDocument(ref.paperId, ref.anchor.documentVersionId, title, "dashboard", ref.anchor, origin)}
                onCollectVersion={(item, versionId, title, trackingOrigin) => {
                  setDocumentEvidenceFocusIntent({ paperId: item.ref.paperId, versionId, title, trackingOrigin,
                    versionEvidence: { container: item.container, id: item.id, label: item.title, originalKey: comparisonAnchorKey(item.ref) },
                    returnView: "dashboard", scopeKey: agentWorkspaceKey, timestamp: Date.now() });
                  setActiveView("search");
                }}
                onOpenVersion={(paperId, versionId, title) => openLiteratureDocument(paperId, versionId, title, "dashboard")}
                onSearch={() => { setLiteratureWorkspaceTab("ingest"); setActiveView("search"); }} />}
              {settings && activeProject && <HotspotFollows key={`hotspot-follows-${agentWorkspaceKey}`} state={projectLiterature}
                focus={hotspotRunFocus?.scope === agentWorkspaceKey ? hotspotRunFocus.location : undefined} onSnapshot={openSnapshotComparison}
                onWatch={openLiteratureWatch} onDiscover={(hotspot) => openLiteratureDiscovery({ query: hotspot.title, hotspot, sources: ["local", "openalex"] })}
                databaseDir={settings.databaseDir} projectId={activeProject.id} onPaper={(id, hotspotRun) => {
                  setDocumentEvidenceFocusIntent(null);
                  setSearchFocusIntent({ paperId: id, query: "", hotspotRun, literatureScopeKey: agentWorkspaceKey, timestamp: Date.now() });
                  setLiteratureWorkspaceTab("library"); setActiveView("search");
                }} />}</>} />
        )}
        {activeView === "agent-runs" && settings && activeProject && (
          <AgentWorkspace
            settings={settings}
            activeProject={activeProject}
            libraryStatus={libraryStatus}
            v20Snapshot={v20Snapshot}
            documentIndexActivity={documentIndexActivity}
            visualReviewScenario={agentVisualReviewScenario}
            onNavigate={setActiveView}
            onOpenPaper={(paperId, title) => {
              setSearchFocusIntent({ query: title || "", paperId, timestamp: Date.now() });
              setActiveView("search");
            }}
            onNotice={showNotice}
          />
        )}
        {activeView === "search" && settings && activeProject && (
          <SearchWorkspace
            key={agentWorkspaceKey}
            onHotspotRun={openHotspotRun} onOpenWatch={openLiteratureWatch}
            onReturnToTrackedCandidate={origin => {
              setTrackingReturn({ scope: agentWorkspaceKey, origin }); setSearchFocusIntent(null);
              setDocumentEvidenceFocusIntent(null); setActiveView("dashboard");
            }}
            browseReading={browseReading} onReturnFromBrowseReading={returnFromBrowseReading}
            settings={settings}
            activeProject={activeProject}
            libraryStatus={libraryStatus}
            libraryFacets={libraryFacets}
            libraryBootstrap={libraryBootstrap}
            searchFocusIntent={searchFocusIntent}
            onOpenPaperGroup={(id, target) => openPaperGroup(id, target, false)}
            onAskGroup={askAboutGroup}
            onFinishPaperGroup={(visit) => {
              setSearchFocusIntent((current) => current?.paperGroup ? null : current);
              if (visit?.fromOverview) {
                setOverviewReadingReturn({ scope: agentWorkspaceKey, target: visit.returnTo }); setActiveView("dashboard");
              }
            }}
            documentEvidenceFocusIntent={documentEvidenceFocusIntent?.scopeKey === agentWorkspaceKey ? documentEvidenceFocusIntent : null}
            onClearDocumentEvidenceFocus={(returnView) => {
              if (returnView === "logs" && activeProject && documentEvidenceFocusIntent?.scopeKey === agentWorkspaceKey && documentEvidenceFocusIntent.translationJobId) {
                setTranslationLogReturn({ scope: agentWorkspaceKey, id: scopedId(activeProject.id, documentEvidenceFocusIntent.translationJobId) });
              }
              if (returnView === "dashboard" && documentEvidenceFocusIntent?.scopeKey === agentWorkspaceKey && documentEvidenceFocusIntent.editionPair?.visit) {
                setOverviewReviewReturn({ scope: agentWorkspaceKey, visit: documentEvidenceFocusIntent.editionPair.visit });
              }
              if (returnView === "dashboard" && documentEvidenceFocusIntent?.scopeKey === agentWorkspaceKey && documentEvidenceFocusIntent.trackingOrigin) {
                setTrackingReturn({ scope: agentWorkspaceKey, origin: documentEvidenceFocusIntent.trackingOrigin });
              }
              if (returnView === "dashboard" && documentEvidenceFocusIntent?.scopeKey === agentWorkspaceKey && documentEvidenceFocusIntent.readingListId) {
                setOverviewReadingReturn({ scope: agentWorkspaceKey, target: {
                  candidateId: documentEvidenceFocusIntent.readingListId, filter: documentEvidenceFocusIntent.readingListFilter,
                  overviewOrigin: documentEvidenceFocusIntent.overviewOrigin, usage: documentEvidenceFocusIntent.usage } });
              }
              setDocumentEvidenceFocusIntent(null);
              if (returnView) setActiveView(returnView);
            }}
            literature={projectLiterature}
            documentProcessing={documentProcessing}
            onListBatch={(ids, action) => openReadingListTask(action, ids)}
            literatureScopeKey={agentWorkspaceKey}
            literatureReports={workspaceReports}
            onOpenSnapshot={openSnapshotComparison}
            literatureComparisonId={literatureComparisonId}
            onViewedComparison={(id) => setRecentComparison((current) => current?.scope === agentWorkspaceKey && current.id === id
              ? current : { scope: agentWorkspaceKey, id })}
            initialComparisonOrigin={literatureCellFocus?.scope === agentWorkspaceKey ? literatureCellFocus.origin : undefined}
            initialDiscovery={discoveryPrefill?.scope === agentWorkspaceKey ? discoveryPrefill : undefined}
            onQuestionDocument={openQuestionDocument} onOverviewQuestion={openOverviewQuestion}
            onConsumeLiteratureFocus={() => { setLiteratureCellFocus(null); setDiscoveryPrefill(null); }}
            onRunSavedSearch={rerunLiteratureSearch}
            onOpenLiteratureReport={(id, origin) => {
              if (currentAgentWorkspaceKey.current !== agentWorkspaceKey) return;
              openLiteratureReport(id, origin);
            }}
            workspaceTab={literatureWorkspaceTab}
            onWorkspaceTabChange={setLiteratureWorkspaceTab}
            institutionSession={institutionSession}
            institutionSearchSnapshots={institutionSearchSnapshots}
            researchSearchState={researchSearchState}
            researchSearchQuery={researchSearchQuery}
            selectedResearchCandidateIds={selectedResearchCandidateIds}
            institutionBrowserPresentation={institutionBrowserPresentation}
            onInstitutionSessionChange={applyInstitutionSessionState}
            onInstitutionSearchSnapshotChange={(next) => {
              setInstitutionSearchSnapshots((current) => ({ ...current, [next.source]: next }));
            }}
            onResearchSearchQueryChange={setResearchSearchQuery}
            onSelectedResearchCandidateIdsChange={setSelectedResearchCandidateIds}
            onStartResearchSearch={submitResearchSearch}
            onStopResearchSearch={stopResearchSearch}
            onInstitutionBrowserPresentationChange={updateInstitutionBrowserPresentation}
            onDocumentReaderActiveChange={setDocumentReaderActive}
            onDocumentIndexActivityChange={setDocumentIndexActivity}
            agentConversationTurns={piConversationTurns}
            agentGenerating={piGenerating}
            agentError={piConversationError}
            acquisitionOrigin={agentReadingOrigin}
            institutionAcquisitionHandoff={institutionAcquisitionHandoff}
            onInstitutionHandoffHandled={(nonce) => setInstitutionAcquisitionHandoff((value) => value?.nonce === nonce ? null : value)}
            onOpenAcquiredDocument={openExistingAgentDocument}
            onAskEvidence={(prompt, readingContext) => void submitSideraPrompt({
              text: prompt,
              backgroundMode: "immersive",
              submittedAtMs: Date.now(),
              readingContext,
            })}
            onStopEvidenceAnswer={stopSideraGeneration}
            onNavigate={setActiveView}
            onRefresh={refreshAll}
            onNotice={showNotice}
            onClearNoticeScope={clearNoticeScope}
          />
        )}
        <BrowseReadingProvider key={`browse-${agentWorkspaceKey}`}
          databaseDir={settings?.databaseDir} projectId={activeProject?.id} literature={projectLiterature}
          activeView={activeView === "galaxy" || activeView === "hotspots" || activeView === "reports" ? activeView : undefined}
          returned={browseReading?.view === activeView ? browseReading : undefined} onRestored={() => setBrowseReadingTrip(undefined)} onOpen={openBrowseReading}>
        {settings && activeProject && (activeView === "galaxy" || galaxyVisited) && (
          <div className={activeView === "galaxy" ? "contents" : "hidden"} aria-hidden={activeView !== "galaxy"}>
            <GalaxyView
              key={galaxySessionCacheKey(settings.databaseDir, activeProject.id)}
              active={activeView === "galaxy"}
              readingAway={activeView === "search" && browseReading?.view === "galaxy"}
              navigationOpen={agentNavigationOpen}
              titleBarToolsHost={titleBarToolsHost}
              hotspots={hotspots}
              papers={papers}
              settings={settings}
              activeProject={activeProject}
              libraryStatus={libraryStatus}
              v20Snapshot={v20Snapshot}
              app17Session={galaxySessionsRef.current.get(galaxySessionCacheKey(settings.databaseDir, activeProject.id)) ?? EMPTY_GALAXY_SESSION}
              app17SessionKey={galaxySessionCacheKey(settings.databaseDir, activeProject.id)}
              visualReview={galaxyVisualReview}
              visualReviewIntent={galaxyVisualReviewIntent}
              onEnsureApp17={() => ensureGalaxySession(settings, activeProject)}
              onRefreshApp17={() => ensureGalaxySession(settings, activeProject, true)}
              onAskTopic={(id, snapshotId) => askAboutTopic("galaxy", id, snapshotId)}
              onOpenPipeline={() => setActiveView("pipeline")}
              onOpenPaperList={(hotspot) => {
                setSearchFocusIntent({ query: hotspot.keywords[0] || hotspot.title, field: hotspot.field, literatureScopeKey: agentWorkspaceKey,
                  returnToGalaxy: true, timestamp: Date.now() });
                setLiteratureWorkspaceTab("library");
                setActiveView("search");
              }}
              onOpenPaper={(paper) => {
                setSearchFocusIntent({ query: paper.title, field: paper.field, paperId: paper.id, literatureScopeKey: agentWorkspaceKey, returnToGalaxy: true, timestamp: Date.now() });
                setLiteratureWorkspaceTab("library");
                setActiveView("search");
              }}
              literature={projectLiterature}
              onOpenReadingList={(candidateId) => {
                setSearchFocusIntent({ query: "", readingListCandidateId: candidateId, literatureScopeKey: agentWorkspaceKey, returnToGalaxy: true, timestamp: Date.now() });
                setLiteratureWorkspaceTab("library"); setActiveView("search");
              }}
              onComparePapers={(ids, readSelectedPapers) => {
                setSearchFocusIntent({ query: "", comparisonPaperIds: ids, readSelectedPapers, literatureScopeKey: agentWorkspaceKey, returnToGalaxy: true, timestamp: Date.now() });
                setLiteratureWorkspaceTab("analysis"); setActiveView("search");
              }}
              onSaveLiterature={projectLiterature.data ? (paperId) => {
                void getPapersByIds(settings.databaseDir, activeProject.id, [paperId]).then(async (rows) => {
                  if (currentAgentWorkspaceKey.current !== agentWorkspaceKey) return;
                  const paper = rows.find((row) => row.id === paperId);
                  if (!paper) throw new Error("该星图论文在当前课题库中不可用。");
                  const document = await getPaperDocumentSnapshot({ databaseDir: settings.databaseDir,
                    projectId: activeProject.id, paperId }).catch(() => undefined);
                  if (currentAgentWorkspaceKey.current !== agentWorkspaceKey) return;
                  await projectLiterature.update((current) => recordLocalLiterature(current, paper,
                    document ? document.versions.length > 0 : undefined));
                  showNotice("已从科研星图保存到当前课题文献记录。", "success");
                }).catch((failure) => {
                  if (currentAgentWorkspaceKey.current === agentWorkspaceKey) {
                    showNotice(failure instanceof Error ? failure.message : String(failure), "error");
                  }
                });
              } : undefined}
            />
          </div>
        )}
        {settings && activeProject && (activeView === "hotspots" || (activeView === "search" && browseReading?.view === "hotspots")) &&
          <div className={activeView === "hotspots" ? "contents" : "hidden"} aria-hidden={activeView !== "hotspots"}>
          <HotspotLibrary active={activeView === "hotspots"} hotspots={hotspots} settings={settings} activeProject={activeProject} literature={projectLiterature}
          snapshotReports={{ libraryKey: agentWorkspaceKey, open: openLiteratureReport, refresh: refreshAll }}
          onAskTopic={(id, snapshotId) => askAboutTopic("hotspots", id, snapshotId)}
          onHotspotRun={openHotspotRun}
          onHistoryPaper={(paperId) => { setSearchFocusIntent({ paperId, query: "", timestamp: Date.now() }); setLiteratureWorkspaceTab("library"); setActiveView("search"); }}
          focusIntent={hotspotFocusIntent} snapshotFocus={snapshotComparisonFocus?.scope === agentWorkspaceKey ? snapshotComparisonFocus.focus : undefined}
          onOpenComparison={openLiteratureComparison} onNavigate={setActiveView} onRefresh={refreshAll} onNotice={showNotice} /></div>}
        {(activeView === "reports" || (activeView === "search" && browseReading?.view === "reports")) &&
          <div className={activeView === "reports" ? "contents" : "hidden"} aria-hidden={activeView !== "reports"}>
          <ReportLibrary key={agentWorkspaceKey} libraryKey={agentWorkspaceKey} reports={workspaceReports}
          onOpenSnapshot={openSnapshotComparison}
          papers={papers} settings={settings} activeProject={activeProject} literature={projectLiterature}
          onReviewQuestionMaterial={(q, item, origin, signal) => reviewQuestionMaterial(q, item, origin, signal, true)}
          onQuestionSearch={findLiteratureGap}
          onOpenWatch={openLiteratureWatch}
          onOverviewQuestion={openOverviewQuestion} onQuestionDocument={(target) => openQuestionDocument(target, true)}
          focus={literatureReportFocus?.scopeKey === agentWorkspaceKey ? literatureReportFocus : null}
          onFocusRestored={(restored) => setLiteratureReportFocus((current) => current === restored
            ? { reportId: restored.reportId, scopeKey: restored.scopeKey, reviewVisit: restored.reviewVisit } : current)}
          onReturnToReview={(visit) => {
            setOverviewReviewReturn({ scope: agentWorkspaceKey, visit });
            setLiteratureReportFocus(null);
            setActiveView("dashboard");
          }}
          onOpenComparison={openLiteratureComparison}
          onOpenEvidence={(item, reportId, origin, referenceIndex) => {
            setLiteratureReportFocus((current) => ({ reportId, scopeKey: agentWorkspaceKey, origin, referenceIndex,
              reviewVisit: current?.reportId === reportId && current.scopeKey === agentWorkspaceKey ? current.reviewVisit : undefined }));
            openLiteratureDocument(item.paperId, item.anchor.documentVersionId, item.title, "reports", item.anchor);
          }}
          onRefresh={refreshAll} onNotice={showNotice} /></div>}
        </BrowseReadingProvider>
        {activeView === "pipeline" && settings && activeProject && <PipelineView
          translationTasks={translationTasks}
          trackingTasks={<TrackingTaskList watches={projectLiterature.data?.watches} runner={literatureTracking}
            onOpen={(watchId, runId) => openWatchTaskResult("pipeline", watchId, watchId, runId)}
            focusRule={activeWatchTask?.view === "pipeline" ? activeWatchTask.itemId : undefined} onRestored={() => setWatchTaskVisit(undefined)} />}
          key={galaxySessionCacheKey(settings.databaseDir, activeProject.id)}
          jobs={jobs} taskLogs={taskLogs} papers={papers} hotspots={hotspots} settings={settings} activeProject={activeProject}
          libraryMutationStatus={libraryMutationStatus} libraryStatus={libraryStatus} v20Snapshot={v20Snapshot}
          modelingPreviewRuntime={modelingPreviewRuntime} galaxyBirthVisualState={galaxyBirthVisualState}
          onLoadCommittedGalaxyPayload={(snapshotId) => loadExactCommittedGalaxyPayload(settings, activeProject, snapshotId)}
          onOpenResultHotspot={(hotspotId) => {
            setHotspotFocusIntent(hotspotId ? { hotspotId, timestamp: Date.now() } : null);
            setActiveView("hotspots");
          }}
          onOpenResultPaper={(paper, snapshotId) => {
            setSearchFocusIntent({ query: paper.title, field: paper.field, paperId: paper.id, timestamp: Date.now(),
              exactResultPaper: { scope: { databaseDir: settings.databaseDir, projectId: activeProject.id, snapshotId }, paper } });
            setLiteratureWorkspaceTab("library");
            setActiveView("search");
          }}
          onNavigate={setActiveView} onRefresh={refreshAll} onNotice={showNotice} onSpatialStateChange={setPipelineSpatialState} />}
        {activeView === "logs" && settings && <LogsView translationTasks={translationTasks} taskLogs={taskLogs} allTaskLogs={allTaskLogs}
          projects={projects} activeProject={activeProject} papers={papers} settings={settings} onRefresh={refreshAll} onNotice={showNotice}
          translationByLog={translationByLog} onOpenTranslation={openTranslation}
          watchRuns={watchLogRuns} initialLogId={translationLogReturn?.scope === agentWorkspaceKey ? translationLogReturn.id :
            activeWatchTask?.view === "logs" ? activeWatchTask.itemId : undefined}
          onLogRestored={() => { setWatchTaskVisit(undefined); setTranslationLogReturn(undefined); }}
          onWatchRun={(logId, watchId, runId) => openWatchTaskResult("logs", logId, watchId, runId)} />}
        {activeView === "health" && settings && <HealthView settings={settings} papers={papers} libraryStatus={libraryStatus} onNavigate={setActiveView} onRefresh={refreshAll} onNotice={showNotice} />}
        {activeView === "about" && <AboutView settings={settings} libraryStatus={libraryStatus} hotspots={hotspots} reports={reports} />}
        {activeView === "settings" && settings && (
          <SettingsView
            settings={settings}
            institutionSession={institutionSession}
            onOpenInstitutionResources={() => {
              setLiteratureWorkspaceTab("institution");
              setActiveView("search");
            }}
            onSave={saveSettings}
            onRefresh={refreshAll}
            onNotice={showNotice}
          />
        )}
      </section>

      {loading && !sideraSplashMounted && (
        <div className="startup-overlay">
          <div className="panel-card flex min-w-[320px] items-center gap-3">
            <Loader2 className="animate-spin text-cyan" size={20} />
            <div>
              <div className="text-sm font-semibold text-ink">正在加载本地科研工作台</div>
              <div className="mt-1 text-xs text-ink/45">初始化 IndexedDB、设置与任务日志</div>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div
          className={`toast toast--${notice.kind}`}
          role={notice.kind === "error" ? "alert" : "status"}
          aria-live={notice.kind === "error" ? "assertive" : "polite"}
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              dismissNotice(notice.id);
            }
          }}
        >
          <span className="toast__message">{notice.message}</span>
          <button
            type="button"
            className="toast__close"
            aria-label="关闭通知"
            onClick={() => dismissNotice(notice.id)}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
      {sideraSplash}
    </main>
  );

  async function saveSettings(next: AiSettings) {
    const currentLibraryIdentity = settings && activeProject
      ? agentBackgroundLibraryIdentity(settings.databaseDir, activeProject.id)
      : "";
    const nextLibraryIdentity = activeProject
      ? agentBackgroundLibraryIdentity(next.databaseDir, activeProject.id)
      : "";
    const changesLibrary = Boolean(
      settings
      && activeProject
      && currentLibraryIdentity !== nextLibraryIdentity,
    );
    const changesPiSession = Boolean(settings && (
      next.provider !== settings.provider
      || next.baseUrl.trim() !== settings.baseUrl.trim()
      || next.model.trim() !== settings.model.trim()
      || next.useEnvKey !== settings.useEnvKey
      || next.sideraCacheRetention !== settings.sideraCacheRetention
      || changesLibrary
    ));
    if (changesPiSession && !await preparePiConversationChange("修改 Agent 配置")) {
      showNotice("已保留当前 Agent 回答，设置未保存。", "info");
      return;
    }
    let effectiveSettings = next;
    if (activeProject && isDesktopRuntime()) {
      const apiCredentialConfigured = next.manualApiKey.trim()
        ? (await setAppCredential(activeProject.id, `ai-${next.provider}`, next.manualApiKey)).configured
        : (await getAppCredentialStatus(activeProject.id, `ai-${next.provider}`)).configured;
      const mysqlCredentialConfigured = next.mysql.password.trim()
        ? (await setAppCredential(activeProject.id, "mysql", next.mysql.password)).configured
        : (await getAppCredentialStatus(activeProject.id, "mysql")).configured;
      effectiveSettings = {
        ...next,
        manualApiKey: "",
        apiCredentialConfigured,
        mysql: { ...next.mysql, password: "", credentialConfigured: mysqlCredentialConfigured },
      };
    }
    if (settings && changesLibrary) {
      const nextDir = next.databaseDir.trim();
      if (!nextDir) throw new Error("SQLite 论文库目录不能为空。");
      const useExisting = await validateLibraryLocation(nextDir, "existing");
      if (!useExisting.valid) {
        const canMigrate = await validateLibraryLocation(nextDir, "empty");
        if (!canMigrate.valid) throw new Error(canMigrate.message);
        if (!window.confirm("新目录中没有现有论文库。是否将当前 SQLite 论文库复制到新目录？原目录数据会保留。")) {
          throw new Error("已取消论文库目录迁移。");
        }
        const backup = await backupPaperLibrary({
          databaseDir: settings.databaseDir,
          backupDir: nextDir,
          projectId: settings.projectId,
        });
        await restorePaperLibrary({
          databaseDir: nextDir,
          backupPath: backup.backupPath,
          projectId: settings.projectId,
        });
      }
      await prepareLibraryDatabase(nextDir);
      effectiveSettings = {
        ...effectiveSettings,
        dataDir: nextDir,
        databaseDir: nextDir,
        librarySetupCompleted: true,
        librarySetupMode: "existing",
      };
    }
    await saveAiSettings(effectiveSettings);
    await refreshAll();
    if (changesLibrary && activeProject) {
      advanceAgentBackgroundLibrary(effectiveSettings.databaseDir, activeProject.id);
    }
    showNotice("设置已保存。", "success");
  }

  async function switchProject(projectId: string) {
    if (!await preparePiConversationChange("切换项目")) return;
    await activateProject(projectId);
    await refreshAll();
    showNotice("项目已切换。", "success");
  }

  async function createNewProject() {
    const name = window.prompt("新项目名称", "新的科研课题");
    if (name === null) return;
    if (!await preparePiConversationChange("创建并切换项目")) return;
    await createProject(name);
    await refreshAll();
    showNotice("项目已创建并切换。", "success");
  }

  async function renameActiveProject() {
    if (!activeProject) return;
    const name = window.prompt("项目新名称", activeProject.name);
    if (name === null) return;
    await renameProject(activeProject.id, name);
    await refreshAll();
    showNotice("项目已重命名。", "success");
  }

  async function deleteActiveProject() {
    if (!activeProject) return;
    if (!window.confirm(`确认删除项目“${activeProject.name}”？该项目下的文献、热点、报告和日志都会删除。`)) return;
    if (!await preparePiConversationChange("删除当前项目")) return;
    try {
      await deleteProject(activeProject.id);
      await refreshAll();
      showNotice("项目已删除。", "success");
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "项目删除失败。", "error");
    }
  }
}

function LibrarySetupView({
  state,
  onComplete,
}: {
  state: LibrarySetupState;
  onComplete: (result: InitializeLibraryResult) => Promise<void>;
}) {
  const [databaseDir, setDatabaseDir] = useState(state.databaseDir ?? "");
  const [mode, setMode] = useState<LibrarySetupMode>(state.databaseExists ? "existing" : state.seedAvailable ? "seed" : "empty");
  const [validation, setValidation] = useState<LibraryLocationValidation | null>(null);
  const [validationBusy, setValidationBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(state.message);
  const [error, setError] = useState("");
  const validationRequestRef = useRef(0);

  const normalizedDatabaseDir = databaseDir.trim().replace(/[\\/]+$/, "").toLocaleLowerCase();
  const normalizedInitialDatabaseDir = (state.databaseDir ?? "").trim().replace(/[\\/]+$/, "").toLocaleLowerCase();
  const validationMatchesCurrentDir = Boolean(
    validation
      && validation.databaseDir.trim().replace(/[\\/]+$/, "").toLocaleLowerCase() === normalizedDatabaseDir,
  );
  const existingDatabaseDetected = Boolean(
    (validationMatchesCurrentDir && validation?.existingDatabase)
    || (state.databaseExists && normalizedInitialDatabaseDir && normalizedInitialDatabaseDir === normalizedDatabaseDir),
  );
  const knownPrecontractV14 = validationMatchesCurrentDir
    && validation?.schemaContractStatus === "known-precontract-v14";

  useEffect(() => {
    const trimmedDir = databaseDir.trim();
    const requestId = ++validationRequestRef.current;
    if (!trimmedDir) {
      setValidation(null);
      setValidationBusy(false);
      return;
    }

    setValidationBusy(true);
    const timer = window.setTimeout(() => {
      setError("");
      void validateLibraryLocation(trimmedDir, mode)
        .then((result) => {
          if (requestId !== validationRequestRef.current) return;
          setValidation(result);
          if (result.existingDatabase && mode !== "existing") {
            setMode("existing");
            setMessage(
              result.schemaContractStatus === "known-precontract-v14"
                ? "检测到开发版早期 v14，可先备份并安全补全；现有论文不会被覆盖。"
                : "所选目录已包含论文库，已切换为“使用现有 SQLite 论文库”；默认数据和空白库不会覆盖它。",
            );
            return;
          }
          setMessage(result.message);
        })
        .catch((reason) => {
          if (requestId !== validationRequestRef.current) return;
          setValidation(null);
          setMessage(reason instanceof Error ? reason.message : String(reason));
        })
        .finally(() => {
          if (requestId === validationRequestRef.current) setValidationBusy(false);
        });
    }, 180);

    return () => window.clearTimeout(timer);
  }, [databaseDir, mode]);

  const options: Array<{ id: LibrarySetupMode; title: string; description: string; disabled?: boolean }> = [
    {
      id: "seed",
      title: "安装默认论文数据",
      description: state.seedAvailable
        ? `V20 快照包含 ${state.seedPaperCount?.toLocaleString("zh-CN") ?? "-"} 篇论文、${state.seedHotspotCount?.toLocaleString("zh-CN") ?? "-"} 个热点与 ${state.seedMembershipCount?.toLocaleString("zh-CN") ?? "-"} 条归属，约 ${formatBytes(state.seedSizeBytes ?? 0)}。`
        : "当前 Lite 安装包未包含默认数据。",
      disabled: !state.seedAvailable || existingDatabaseDetected,
    },
    {
      id: "empty",
      title: "空白开始",
      description: "创建完整但不含论文的本地 SQLite 库，稍后自行导入数据。",
      disabled: existingDatabaseDetected,
    },
    {
      id: "existing",
      title: "使用现有 SQLite 论文库",
      description: knownPrecontractV14
        ? "检测到开发版早期 v14；完成配置时会先生成带 SHA-256 的独立备份，再原地补全最终契约。"
        : "所选目录必须包含 research-hotspots-v7.sqlite。合法旧库可接入，但没有 V20 快照时需稍后显式运行热点建模。",
    },
  ];

  async function chooseDirectory() {
    const selected = await chooseExportDirectory("选择论文数据库目录");
    if (!selected) return;
    setDatabaseDir(selected);
    setError("");
    setMessage("目录已选择，开始前会检查写入权限、剩余空间与现有数据库。 ");
  }

  async function submit() {
    if (!databaseDir.trim()) {
      setError("请先选择数据库目录。");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("正在检查目录与论文库状态...");
    try {
      const validation = await validateLibraryLocation(databaseDir, mode);
      if (!validation.valid) throw new Error(validation.message);
      setMessage(
        mode === "seed"
          ? "正在复制并校验默认论文库，请勿关闭应用..."
          : mode === "empty"
            ? "正在创建空白论文库..."
            : validation.schemaContractStatus === "known-precontract-v14"
              ? "正在备份并安全补全开发版早期 v14；现有论文不会被覆盖..."
              : "正在迁移、严格校验并接入现有论文库...",
      );
      const result = await initializeLibrary(databaseDir, mode);
      setMessage(result.summary);
      await onComplete(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setMessage("初始化未完成。数据目录中的已有论文库不会被覆盖。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="library-setup-shell">
      <section className="library-setup-workspace" aria-labelledby="library-setup-title">
        <header className="library-setup-header">
          <div className="brand-mark"><Sparkles size={22} /></div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan/80">Sidera</div>
            <h1 id="library-setup-title">配置本地论文库</h1>
            <p>论文数据存放在您选择的目录中。升级或卸载应用不会删除该目录。</p>
          </div>
          <span className="library-setup-edition">{state.seedAvailable ? "Full" : "Lite"} · v{__APP_VERSION__}</span>
        </header>

        <div className="library-setup-section">
          <div className="library-setup-section-title">
            <span>1</span>
            <div><strong>选择数据库目录</strong><small>建议选择空间充足、长期保留且当前用户可写的目录。</small></div>
          </div>
          <div className="library-setup-path-row">
            <div className="library-setup-path" title={databaseDir}>{databaseDir || "尚未选择目录"}</div>
            <button className="icon-text-button" type="button" onClick={chooseDirectory} disabled={busy}>
              <FolderKanban size={16} /> 选择目录
            </button>
          </div>
        </div>

        <div className="library-setup-section">
          <div className="library-setup-section-title">
            <span>2</span>
            <div><strong>选择初始化方式</strong><small>已有同名数据库时，应用始终拒绝覆盖。</small></div>
          </div>
          <div className="library-setup-options">
            {options.map((option) => (
              <button
                key={option.id}
                type="button"
                disabled={busy || option.disabled}
                className={`library-setup-option ${mode === option.id ? "library-setup-option-active" : ""}`}
                onClick={() => { setMode(option.id); setError(""); }}
              >
                <span className="library-setup-radio">{mode === option.id ? <Check size={14} /> : null}</span>
                <span><strong>{option.title}</strong><small>{option.description}</small></span>
              </button>
            ))}
          </div>
          {knownPrecontractV14 && (
            <div className="library-setup-message" role="status">
              <ShieldCheck size={16} />
              <span>检测到开发版早期 v14，可先备份并安全补全；现有论文不会被覆盖。</span>
            </div>
          )}
        </div>

        <footer className="library-setup-footer">
          <div className={`library-setup-message ${error ? "library-setup-error" : ""}`}>
            {error ? <AlertTriangle size={16} /> : <ShieldCheck size={16} />}
            <span>{error || message}</span>
          </div>
          <button className="primary-button" type="button" disabled={busy || validationBusy || !databaseDir.trim()} onClick={submit}>
            {busy ? <Loader2 className="animate-spin" size={16} /> : <Database size={16} />}
            {busy ? "正在初始化" : validationBusy ? "正在检查目录" : "完成配置并进入应用"}
          </button>
        </footer>
      </section>
    </main>
  );
}

function buildDashboardFromLibrary(status: PaperLibraryStatus, facets: PaperLibraryFacets, hotspots: Hotspot[], reports: ResearchReport[], jobs: PipelineJob[]): DashboardData {
  return {
    paperCount: status.paperCount,
    hotspotCount: hotspots.length,
    reportCount: reports.length,
    fieldCount: facets.fields.length,
    latestReport: reports[0],
    latestJob: jobs.at(-1),
    sourceCounts: facets.sources.map((row) => ({ source: row.value as SourceKind, count: row.count })),
    yearlyCounts: facets.years
      .map((row) => ({ year: Number(row.value), count: row.count }))
      .filter((row) => Number.isFinite(row.year))
      .sort((a, b) => a.year - b.year),
  };
}

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function ProjectSwitcher({
  projects,
  activeProject,
  onSwitch,
  onCreate,
  onRename,
  onDelete,
}: {
  projects: Project[];
  activeProject: Project | null;
  onSwitch: (projectId: string) => Promise<void>;
  onCreate: () => Promise<void>;
  onRename: () => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  return (
    <section className="project-card">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-ink/70">
        <FolderKanban size={14} />
        当前项目
      </div>
      <SelectControl
        className="h-9 text-xs"
        value={activeProject?.id ?? ""}
        options={projects.map((project) => ({ value: project.id, label: project.name }))}
        onChange={(value) => void onSwitch(value)}
      />
      <FoldSection title="项目操作" compact>
      <div className="grid grid-cols-3 gap-2">
        <button className="secondary-action h-8 px-2" onClick={() => void onCreate()} title="创建项目">
          <Plus size={14} />
        </button>
        <button className="secondary-action h-8 px-2" onClick={() => void onRename()} disabled={!activeProject} title="重命名项目">
          <Edit3 size={14} />
        </button>
        <button className="danger-action h-8 px-2" onClick={() => void onDelete()} disabled={!activeProject} title="删除项目">
          <Trash2 size={14} />
        </button>
      </div>
      <div className="mt-2 truncate text-[11px] text-ink/35">{activeProject?.description || "文献、热点、报告、日志和设置按项目隔离。"}</div>
      </FoldSection>
    </section>
  );
}

type SelectOption = {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
};

function SelectControl({
  value,
  options,
  onChange,
  className = "h-10 text-sm",
  placeholder = "请选择",
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const ref = useRef<HTMLDivElement | null>(null);
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(Math.max(0, options.findIndex((option) => option.value === value)));
    function handlePointerDown(event: MouseEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open, options, value]);

  function commit(nextIndex: number) {
    const option = options[nextIndex];
    if (!option || option.disabled) return;
    onChange(option.value);
    setOpen(false);
  }

  function selectableIndex(start: number, direction: -1 | 1) {
    let index = start;
    while (index >= 0 && index < options.length) {
      if (!options[index]?.disabled) return index;
      index += direction;
    }
    return Math.max(0, Math.min(options.length - 1, start));
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) setOpen(true);
      setActiveIndex((current) => selectableIndex(Math.min(options.length - 1, current + 1), 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) setOpen(true);
      setActiveIndex((current) => selectableIndex(Math.max(0, current - 1), -1));
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open) commit(activeIndex);
      else setOpen(true);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="select-wrap" ref={ref}>
      <button
        type="button"
        className={`select-trigger ${open ? "select-open" : ""} ${className} px-3`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={handleKeyDown}
      >
        <span className="min-w-0 truncate">{selected?.label ?? placeholder}</span>
        <ChevronDown className={`shrink-0 text-ink/40 transition ${open ? "rotate-180" : ""}`} size={15} />
      </button>
      {open && (
        <div className="select-popover" role="listbox">
          {options.map((option, index) => {
            const selectedOption = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={selectedOption}
                aria-disabled={option.disabled || undefined}
                disabled={option.disabled}
                className={`select-option ${index === activeIndex ? "select-option-active" : ""} ${selectedOption ? "select-option-selected" : ""} disabled:cursor-not-allowed disabled:opacity-45`}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => commit(index)}
              >
                <span className="min-w-0">
                  <span className="block truncate">{option.label}</span>
                  {option.description && <span className="block truncate text-[11px] text-ink/[0.38]">{option.description}</span>}
                </span>
                {selectedOption && <Check size={14} className="shrink-0 text-cyan" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function FoldSection({
  title,
  children,
  defaultOpen = false,
  compact = false,
  flush = false,
  right,
  onOpenChange,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  compact?: boolean;
  flush?: boolean;
  right?: ReactNode;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`fold-section ${compact ? "fold-section-compact" : ""} ${flush ? "fold-section-flush" : ""}`} data-open={open}>
      <button
        type="button"
        className="fold-header"
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          onOpenChange?.(nextOpen);
        }}
        aria-expanded={open}
      >
        <span className="min-w-0 truncate">{title}</span>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {right}
          <ChevronDown className={`text-ink/38 transition ${open ? "rotate-180" : ""}`} size={15} />
        </span>
      </button>
      {open && <div className="fold-content">{children}</div>}
    </section>
  );
}

type DashboardStage = "prepare" | "clean" | "cluster" | "hotspot" | "report";
type DashboardStepState = "pending" | "running" | "done" | "failed";

type DashboardPrimaryAction = {
  stage: DashboardStage;
  stageLabel: string;
  title: string;
  description: string;
  buttonLabel: string;
  target: ActiveView;
  icon: LucideIcon;
  tone: "default" | "running" | "error" | "ready";
};

type DashboardProgressStep = {
  id: DashboardStage;
  title: string;
  detail: string;
  state: DashboardStepState;
};

function dashboardStepStateLabel(state: DashboardStepState) {
  if (state === "done") return "已完成";
  if (state === "running") return "进行中";
  if (state === "failed") return "失败";
  return "未开始";
}

function dashboardSourceLabel(source: SourceKind) {
  if (source === "arxiv") return "arXiv";
  if (source === "openalex") return "OpenAlex";
  if (source === "cnki") return "CNKI";
  if (source === "institution") return "机构资源";
  return "本地导入";
}

function reportReviewGate(content: string, papers: Paper[]) {
  const auditSnapshot = auditReport(content, papers);
  const approved = auditSnapshot.riskLevel !== "high";
  return {
    reviewStatus: approved ? "approved" as const : "needs-review" as const,
    auditSnapshot,
    reviewedAt: approved ? nowIso() : undefined,
    reviewedBy: approved ? "system-quality-gate" : undefined,
  };
}

function dashboardReportModeLabel(mode: ResearchReport["mode"]) {
  if (mode === "deep") return "深版";
  if (mode === "revised") return "修订版";
  return "简版";
}

function DashboardView({
  dashboard,
  papers,
  hotspots,
  reports,
  jobs,
  taskLogs,
  settings,
  libraryMutationStatus,
  libraryStatus,
  v20Snapshot,
  loading,
  onNavigate,
  literaturePanel,
}: {
  dashboard: DashboardData | null;
  papers: Paper[];
  hotspots: Hotspot[];
  reports: ResearchReport[];
  jobs: PipelineJob[];
  taskLogs: TaskLog[];
  settings: AiSettings | null;
  libraryMutationStatus: LibraryMutationStatus | null;
  libraryStatus: PaperLibraryStatus | null;
  v20Snapshot: V20HotspotSnapshot | null;
  loading: boolean;
  onNavigate: (view: ActiveView) => void;
  literaturePanel: React.ReactNode;
}) {
  const paperCount = libraryStatus?.paperCount ?? dashboard?.paperCount ?? papers.length;
  const analysisProgress = useMemo(() => deriveAnalysisProgress({
    paperCount,
    hotspotCount: hotspots.length,
    jobs,
    snapshot: v20Snapshot,
    databaseKey: settings?.databaseDir,
    executionSessionId: PIPELINE_EXECUTION_SESSION_ID,
    activeMutationKind: libraryMutationStatus?.operationKind,
  }), [hotspots.length, jobs, libraryMutationStatus?.operationKind, paperCount, settings?.databaseDir, v20Snapshot]);
  const { cleanJob, clusterJob } = analysisProgress;
  const cleanRunning = analysisProgress.cleanState === "running";
  const clusterRunning = analysisProgress.clusterState === "running";
  const cleanDone = analysisProgress.cleanState === "done";
  const clusterDone = analysisProgress.clusterState === "done";
  const latestTaskLog = useMemo(
    () => taskLogs.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0],
    [taskLogs],
  );
  const topHotspot = useMemo(
    () => hotspots.slice().sort((a, b) => b.paperCount - a.paperCount || (b.confidence ?? 0) - (a.confidence ?? 0) || a.title.localeCompare(b.title))[0],
    [hotspots],
  );
  const latestReport = useMemo(
    () => reports.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0],
    [reports],
  );
  const sourceRows = (dashboard?.sourceCounts ?? []).slice().sort((a, b) => b.count - a.count).slice(0, 5);
  const sourceMax = Math.max(1, ...sourceRows.map((row) => row.count));
  const yearRows = dashboard?.yearlyCounts ?? [];
  const firstYear = yearRows[0];
  const latestYear = yearRows.at(-1);
  const yearRange = firstYear && latestYear ? `${firstYear.year}-${latestYear.year}` : "暂无年份";

  const cleanStepState: DashboardStepState = analysisProgress.cleanState;
  const clusterStepState: DashboardStepState = analysisProgress.clusterState;
  const progressSteps: DashboardProgressStep[] = [
    {
      id: "prepare",
      title: "文献准备",
      detail: paperCount > 0 ? `${paperCount.toLocaleString()} 篇已入库` : "等待导入文献",
      state: paperCount > 0 ? "done" : "pending",
    },
    {
      id: "clean",
      title: "清洗去重",
      detail: cleanJob?.detail || "规范化并去除重复记录",
      state: cleanStepState,
    },
    {
      id: "cluster",
      title: "热点建模",
      detail: clusterDone
        ? `${hotspots.length} 个热点 · V20 快照已同步`
        : analysisProgress.snapshotStale
          ? "论文库已变化，需要重新运行热点建模"
          : clusterJob?.detail || "生成热点与演化趋势",
      state: clusterStepState,
    },
    {
      id: "report",
      title: "报告成果",
      detail: latestReport ? `${reports.length} 份报告` : "等待生成首份报告",
      state: latestReport ? "done" : "pending",
    },
  ];
  const completedStepCount = progressSteps.filter((step) => step.state === "done").length;
  const workflowComplete = completedStepCount === progressSteps.length;

  let primaryAction: DashboardPrimaryAction;
  if (paperCount === 0) {
    primaryAction = {
      stage: "prepare",
      stageLabel: "文献准备",
      title: "从建立本地文献库开始",
      description: "检索在线来源或导入本地文件，为清洗、建模和证据报告准备数据。",
      buttonLabel: "前往检索与导入",
      target: "search",
      icon: Search,
      tone: "default",
    };
  } else if (cleanRunning) {
    primaryAction = {
      stage: "clean",
      stageLabel: "清洗去重",
      title: "清洗任务正在进行",
      description: cleanJob?.detail || "正在规范化文献字段并处理重复记录。",
      buttonLabel: "查看清洗进度",
      target: "pipeline",
      icon: Loader2,
      tone: "running",
    };
  } else if (cleanStepState === "failed") {
    primaryAction = {
      stage: "clean",
      stageLabel: "清洗去重",
      title: "上次清洗未完成",
      description: cleanJob?.detail || "进入分析流水线查看失败原因并重试当前步骤。",
      buttonLabel: "处理清洗问题",
      target: "pipeline",
      icon: RefreshCw,
      tone: "error",
    };
  } else if (!cleanDone) {
    primaryAction = {
      stage: "clean",
      stageLabel: "清洗去重",
      title: "文献已就绪，下一步进行清洗",
      description: `本地库已有 ${paperCount.toLocaleString()} 篇文献，建议先规范字段并去除重复记录。`,
      buttonLabel: "开始清洗去重",
      target: "pipeline",
      icon: RefreshCw,
      tone: "default",
    };
  } else if (clusterRunning) {
    primaryAction = {
      stage: "cluster",
      stageLabel: "热点建模",
      title: "热点建模正在进行",
      description: clusterJob?.detail || "正在生成热点、关键词权重和演化趋势。",
      buttonLabel: "查看建模进度",
      target: "pipeline",
      icon: Loader2,
      tone: "running",
    };
  } else if (clusterStepState === "failed") {
    primaryAction = {
      stage: "cluster",
      stageLabel: "热点建模",
      title: "上次热点建模未完成",
      description: clusterJob?.detail || "进入分析流水线查看失败原因并重新运行热点建模。",
      buttonLabel: "处理建模问题",
      target: "pipeline",
      icon: Network,
      tone: "error",
    };
  } else if (!clusterDone) {
    primaryAction = {
      stage: "cluster",
      stageLabel: "热点建模",
      title: "清洗完成，可以生成科研热点",
      description: "运行热点建模，生成关键词、置信度、演化趋势和星图坐标。",
      buttonLabel: "开始热点建模",
      target: "pipeline",
      icon: Network,
      tone: "default",
    };
  } else if (!latestReport) {
    primaryAction = {
      stage: "hotspot",
      stageLabel: "热点证据",
      title: "热点已经生成，下一步确认研究证据",
      description: `当前已有 ${hotspots.length} 个热点，可选择热点查看代表论文并生成首份报告。`,
      buttonLabel: "查看热点结果",
      target: "hotspots",
      icon: Atom,
      tone: "ready",
    };
  } else {
    primaryAction = {
      stage: "report",
      stageLabel: "报告成果",
      title: "最新报告已经就绪",
      description: `${latestReport.topic} · ${dashboardReportModeLabel(latestReport.mode)} · ${formatDateTime(latestReport.createdAt)}`,
      buttonLabel: "阅读最新报告",
      target: "reports",
      icon: FileText,
      tone: "ready",
    };
  }

  const PrimaryActionIcon = primaryAction.icon;
  const taskSummary = latestTaskLog
    ? latestTaskLog.status === "failed"
      ? taskErrorSummary(latestTaskLog.error || latestTaskLog.outputSummary || "任务执行失败。")
      : latestTaskLog.outputSummary || "该任务没有输出摘要。"
    : "运行清洗、建模、备份或健康检查后，这里会显示最近结果。";

  return (
    <div className="page-grid dashboard-page">
      <header className="page-header">
        <div>
          <h1>总览</h1>
          <p className="page-subtitle">查看当前项目阶段、下一步行动和最近科研成果。</p>
        </div>
      </header>

      {literaturePanel}
      <section className={`dashboard-action-panel dashboard-action-${primaryAction.tone}`}>
        <div className="dashboard-action-copy">
          <div className="dashboard-action-stage">当前阶段 · {primaryAction.stageLabel}</div>
          <h2>{primaryAction.title}</h2>
          <p>{primaryAction.description}</p>
        </div>
        <button type="button" className="primary-action dashboard-primary-action h-10 gap-2" onClick={() => onNavigate(primaryAction.target)}>
          <PrimaryActionIcon className={primaryAction.tone === "running" ? "animate-spin" : ""} size={16} />
          {primaryAction.buttonLabel}
        </button>
      </section>

      <section className="dashboard-status-strip" aria-label="项目状态摘要">
        <div><span>SQLite 文献</span><strong>{loading ? "..." : paperCount.toLocaleString()}</strong></div>
        <div><span>数据库体积</span><strong>{loading ? "..." : formatBytes(libraryStatus?.sizeBytes ?? 0)}</strong></div>
        <div><span>学科</span><strong>{dashboard?.fieldCount ?? 0}</strong></div>
        <div><span>热点</span><strong>{hotspots.length}</strong></div>
        <div><span>报告</span><strong>{reports.length}</strong></div>
      </section>

      {workflowComplete ? (
        <section className="dashboard-progress-complete">
          <div><CheckCircle2 size={17} /><strong>项目流程已完成</strong><span>文献准备、清洗、建模和报告成果均已就绪。</span></div>
          <button type="button" onClick={() => onNavigate("pipeline")}>查看分析流水线<ArrowRight size={14} /></button>
        </section>
      ) : (
        <section className="dashboard-progress-panel">
          <div className="dashboard-section-heading">
            <div><h2>项目进度</h2><p>完成 {completedStepCount} / {progressSteps.length} 个阶段</p></div>
            <button type="button" onClick={() => onNavigate("pipeline")}>查看分析流水线<ArrowRight size={14} /></button>
          </div>
          <div className="dashboard-progress-steps">
            {progressSteps.map((step, index) => (
              <div key={step.id} className={`dashboard-progress-step dashboard-progress-${step.state}`}>
                <div className="dashboard-progress-marker">
                  {step.state === "done" ? <Check size={14} /> : step.state === "running" ? <Loader2 className="animate-spin" size={14} /> : step.state === "failed" ? <AlertTriangle size={14} /> : index + 1}
                </div>
                <div className="min-w-0"><strong>{step.title}</strong><span>{dashboardStepStateLabel(step.state)}</span><p>{step.detail}</p></div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="dashboard-results-section">
        <div className="dashboard-section-heading">
          <div><h2>最近成果</h2><p>结果优先展示，点击可进入对应工作区。</p></div>
        </div>
        <div className="dashboard-results-grid">
          <button type="button" className={`dashboard-result-card ${latestTaskLog?.status === "failed" ? "dashboard-result-failed" : ""}`} onClick={() => onNavigate("logs")}>
            <div className="dashboard-result-heading"><span><Activity size={16} />最近任务</span><ArrowRight size={15} /></div>
            {latestTaskLog ? (
              <>
                <h3>{latestTaskLog.title}</h3>
                <div className="dashboard-result-meta"><span>{taskStageLabel(latestTaskLog.stage)}</span><span>{taskStatusLabel(latestTaskLog.status)}</span><span>{formatTaskDuration(latestTaskLog.durationMs)}</span></div>
                <p>{taskSummary}</p>
                <small>{formatDateTime(latestTaskLog.createdAt)}</small>
              </>
            ) : (
              <div className="dashboard-result-empty"><strong>尚无任务记录</strong><p>{taskSummary}</p></div>
            )}
          </button>

          <button type="button" className="dashboard-result-card" onClick={() => onNavigate("hotspots")}>
            <div className="dashboard-result-heading"><span><Atom size={16} />主要热点</span><ArrowRight size={15} /></div>
            {topHotspot ? (
              <>
                <h3>{topHotspot.title}</h3>
                <div className="dashboard-result-meta"><span>{topHotspot.field}</span><span>{hotspotTrendLabel(topHotspot.trend)}</span><span>{topHotspot.paperCount.toLocaleString()} 篇</span></div>
                <p>{topHotspot.summary}</p>
                <small>置信度 {Math.round((topHotspot.confidence ?? 0) * 100)}%</small>
              </>
            ) : (
              <div className="dashboard-result-empty"><strong>尚无热点结果</strong><p>完成热点建模后，这里会显示论文规模最大的研究热点。</p></div>
            )}
          </button>

          <button type="button" className="dashboard-result-card" onClick={() => onNavigate("reports")}>
            <div className="dashboard-result-heading"><span><FileText size={16} />最新报告</span><ArrowRight size={15} /></div>
            {latestReport ? (
              <>
                <h3>{latestReport.topic}</h3>
                <div className="dashboard-result-meta"><span>{latestReport.discipline}</span><span>{dashboardReportModeLabel(latestReport.mode)}</span></div>
                <p>{latestReport.content.replace(/[#*`]/g, "").replace(/\s+/g, " ").trim().slice(0, 180)}</p>
                <small>{formatDateTime(latestReport.createdAt)}</small>
              </>
            ) : (
              <div className="dashboard-result-empty"><strong>尚无研究报告</strong><p>确认热点证据后，可在热点库生成离线或 AI 报告。</p></div>
            )}
          </button>
        </div>
      </section>

      <div className="dashboard-data-overview">
        <FoldSection title="数据概况" compact right={<span className="text-xs font-normal text-ink/40">{yearRange}</span>}>
          <div className="dashboard-data-grid">
            <section>
              <h3>来源分布</h3>
              <div className="dashboard-source-list">
                {sourceRows.map((row) => (
                  <div key={row.source} className="dashboard-source-row">
                    <span>{dashboardSourceLabel(row.source)}</span>
                    <div><i style={{ width: `${Math.max(4, (row.count / sourceMax) * 100)}%` }} /></div>
                    <strong>{row.count.toLocaleString()}</strong>
                  </div>
                ))}
                {sourceRows.length === 0 && <p>暂无可统计的数据来源。</p>}
              </div>
            </section>
            <section className="dashboard-year-section">
              <h3>年份覆盖</h3>
              <div className="dashboard-year-summary">
                <div><span>覆盖范围</span><strong>{yearRange}</strong></div>
                <div><span>有效年份</span><strong>{yearRows.length}</strong></div>
                <div><span>最近年份文献</span><strong>{latestYear?.count.toLocaleString() ?? 0}</strong></div>
              </div>
            </section>
          </div>
        </FoldSection>
      </div>
    </div>
  );
}

function SearchWorkspace({
  onReturnToTrackedCandidate,
  onOpenPaperGroup,
  onAskGroup,
  onFinishPaperGroup,
  onHotspotRun,
  onOpenWatch,
  browseReading, onReturnFromBrowseReading,
  settings,
  activeProject,
  libraryStatus,
  libraryFacets,
  libraryBootstrap,
  searchFocusIntent,
  documentEvidenceFocusIntent,
  onClearDocumentEvidenceFocus,
  literature,
  documentProcessing,
  onListBatch,
  literatureScopeKey,
  literatureReports,
  onOpenSnapshot,
  literatureComparisonId,
  onViewedComparison,
  initialComparisonOrigin,
  initialDiscovery,
  onOverviewQuestion,
  onQuestionDocument,
  onConsumeLiteratureFocus,
  onRunSavedSearch,
  onOpenLiteratureReport,
  workspaceTab,
  onWorkspaceTabChange,
  institutionSession,
  institutionSearchSnapshots,
  researchSearchState,
  researchSearchQuery,
  selectedResearchCandidateIds,
  institutionBrowserPresentation,
  onInstitutionSessionChange,
  onInstitutionSearchSnapshotChange,
  onResearchSearchQueryChange,
  onSelectedResearchCandidateIdsChange,
  onStartResearchSearch,
  onStopResearchSearch,
  onInstitutionBrowserPresentationChange,
  onDocumentReaderActiveChange,
  onDocumentIndexActivityChange,
  agentConversationTurns,
  agentGenerating,
  agentError,
  acquisitionOrigin,
  institutionAcquisitionHandoff,
  onInstitutionHandoffHandled,
  onOpenAcquiredDocument,
  onAskEvidence,
  onStopEvidenceAnswer,
  onNavigate,
  onRefresh,
  onNotice,
  onClearNoticeScope,
}: {
  settings: AiSettings;
  activeProject: Project;
  libraryStatus: PaperLibraryStatus | null;
  libraryFacets: PaperLibraryFacets | null;
  libraryBootstrap: PaperLibraryBootstrapSnapshot | null;
  searchFocusIntent: SearchFocusIntent | null;
  documentEvidenceFocusIntent: DocumentEvidenceFocusIntent | null;
  browseReading?: BrowseReadingTrip;
  onReturnFromBrowseReading: () => void;
  onReturnToTrackedCandidate: (origin: string) => void;
  onOpenPaperGroup: (id: string, target: ReadingListReturn) => void;
  onAskGroup: (group: EvidenceGroup) => void;
  onFinishPaperGroup: (visit?: PaperGroupVisit) => void;
  onHotspotRun: (location: HotspotFollowLocation) => void;
  onOpenWatch: (id: string, runId?: string) => void;
  onClearDocumentEvidenceFocus: (returnView?: ActiveView) => void;
  literature: ProjectLiteratureState;
  documentProcessing: DocumentProcessing;
  onListBatch: (ids: string[], action: ReadingListAction) => void;
  literatureScopeKey: string;
  literatureReports: ResearchReport[];
  onOpenSnapshot: (focus: SnapshotComparisonFocus) => void;
  literatureComparisonId: string;
  onViewedComparison: (id: string) => void;
  initialComparisonOrigin?: string;
  initialDiscovery?: LiteratureSearchPrefill;
  onOverviewQuestion: (id: string) => void;
  onQuestionDocument: (target: ReportQuestionDocument) => void;
  onConsumeLiteratureFocus: () => void;
  onRunSavedSearch: (search: LiteratureSearch) => Promise<void>;
  onOpenLiteratureReport: (reportId: string, origin?: string) => void;
  workspaceTab: LiteratureWorkspaceTab | null;
  onWorkspaceTabChange: (tab: LiteratureWorkspaceTab) => void;
  institutionSession: SideraInstitutionSessionState | null;
  institutionSearchSnapshots: Record<
    SideraInstitutionSearchSource,
    SideraInstitutionSearchSnapshot | null
  >;
  researchSearchState: SideraResearchSearchState | null;
  researchSearchQuery: string;
  selectedResearchCandidateIds: string[];
  institutionBrowserPresentation: SideraInstitutionBrowserPresentation;
  onInstitutionSessionChange: (state: SideraInstitutionSessionState) => void;
  onInstitutionSearchSnapshotChange: (snapshot: SideraInstitutionSearchSnapshot) => void;
  onResearchSearchQueryChange: (query: string) => void;
  onSelectedResearchCandidateIdsChange: (ids: string[]) => void;
  onStartResearchSearch: (
    query: string,
    startReason: SideraResearchSearchStartReason,
    filters: SideraResearchSearchFilters,
    resultLimit: 40 | 100,
  ) => Promise<SideraResearchSearchState>;
  onStopResearchSearch: () => Promise<SideraResearchSearchState>;
  onInstitutionBrowserPresentationChange: (presentation: SideraInstitutionBrowserPresentation) => void;
  onDocumentReaderActiveChange: (active: boolean) => void;
  onDocumentIndexActivityChange: (snapshot: DocumentIndexSnapshot) => void;
  agentConversationTurns: SideraConversationTurn[];
  agentGenerating: boolean;
  agentError: string;
  acquisitionOrigin: AgentReadingOrigin;
  institutionAcquisitionHandoff: InstitutionAcquisitionHandoff | null;
  onInstitutionHandoffHandled: (nonce: number) => void;
  onOpenAcquiredDocument: (paperId: string, versionId: string, title: string) => void;
  onAskEvidence: (prompt: string, scope: SideraReadingContextScope) => void;
  onStopEvidenceAnswer: () => void;
  onNavigate: (view: ActiveView) => void;
  onRefresh: () => Promise<void>;
  onNotice: AppNoticeHandler;
  onClearNoticeScope: AppNoticeScopeClearHandler;
}) {
  const libraryReadIdentity = libraryStatus
    ? paperLibraryReadIdentity(
        libraryStatus.databasePath,
        activeProject.id,
        libraryStatus.libraryRevision,
      )
    : "";
  const matchingLibraryBootstrap = libraryBootstrap?.identity === libraryReadIdentity
    ? libraryBootstrap
    : null;
  const initialLibraryPage = paperPageFromBootstrap(matchingLibraryBootstrap, {
    databaseDir: settings.databaseDir,
    projectId: activeProject.id,
    source: "all",
    field: "all",
    limit: 20,
    offset: 0,
    sort: "newest",
  });
  const [query, setQuery] = useState("verifiable scientific agents");
  const [discipline, setDiscipline] = useState<string>(DISCIPLINES[2]);
  const [sources, setSources] = useState<SourceKind[]>(["openalex", "arxiv"]);
  const [maxResults, setMaxResults] = useState(12);
  const [libraryQueryDraft, setLibraryQueryDraft] = useState("");
  const [libraryQuery, setLibraryQuery] = useState("");
  const [libraryQueryComposing, setLibraryQueryComposing] = useState(false);
  const [libraryQueryExecutionCount, setLibraryQueryExecutionCount] = useState(0);
  const [librarySource, setLibrarySource] = useState<SourceKind | "all">("all");
  const [libraryField, setLibraryField] = useState("all");
  const [libraryYear, setLibraryYear] = useState("all");
  const [librarySort, setLibrarySort] = useState<PaperLibrarySort>("newest");
  const [page, setPage] = useState(1);
  const [pageJump, setPageJump] = useState("1");
  const [pageSize, setPageSize] = useState(20);
  const [selectedPaperId, setSelectedPaperId] = useState("");
  const [locatedPaper, setLocatedPaper] = useState<{ scope: string; paper: Paper } | null>(null);
  const pendingLocatedPaper = useRef<Paper | undefined>(undefined);
  const literatureLookupSequence = useRef(0);
  const [libraryDiagnosticsOpen, setLibraryDiagnosticsOpen] = useState(false);
  const [pendingPaperSelectionId, setPendingPaperSelectionId] = useState("");
  const [pendingPaperSave, setPendingPaperSave] = useState(false);
  const [pendingFocusPaperId, setPendingFocusPaperId] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedPapers, setSelectedPapers] = useState<Paper[]>([]);
  const queueRequest = useRef<AbortController | null>(null);
  const [addingToList, setAddingToList] = useState(false);
  const [libraryQueueReceipt, setLibraryQueueReceipt] = useState<{ scope: string; ids: string[]; candidateId?: string; message: string }>();
  useEffect(() => {
    setAddingToList(false);
    return () => { queueRequest.current?.abort(); queueRequest.current = null; };
  }, [literatureScopeKey]);
  const [libraryPage, setLibraryPage] = useState<PaperQueryResult>(initialLibraryPage ?? { rows: [], total: 0, limit: 20, offset: 0, queryMs: 0 });
  const [facets, setFacets] = useState<PaperLibraryFacets>(matchingLibraryBootstrap?.facets ?? libraryFacets ?? { sources: [], fields: [], years: [] });
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [reportMode, setReportMode] = useState<"simple" | "deep">("deep");
  const [searchRows, setSearchRows] = useState<Paper[]>([]);
  const [currentReport, setCurrentReport] = useState<ResearchReport | null>(null);
  const [reportOptions, setReportOptions] = useState<ReportGenerationOptions>(defaultReportOptions);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importProgress, setImportProgress] = useState("");
  const [importJob, setImportJob] = useState<ImportJobState | null>(null);
  const [importReviewBatches, setImportReviewBatches] = useState<SideraImportReviewBatch[]>([]);
  const [activeImportReviewBatch, setActiveImportReviewBatch] = useState<SideraImportReviewBatch | null>(null);
  const [importReviewBusy, setImportReviewBusy] = useState("");
  const [importCommitPreview, setImportCommitPreview] = useState<SideraImportCommitPreview | null>(null);
  const [importCommitStatus, setImportCommitStatus] = useState<SideraImportCommitStatus | null>(null);
  const [importCommitHistory, setImportCommitHistory] = useState<SideraImportCommitHistory>({ entries: [] });
  const [importCommitReadDiagnostics, setImportCommitReadDiagnostics] = useState<ImportReviewReadDiagnostics>({
    batches: { state: "idle" },
    status: { state: "idle" },
    history: { state: "idle" },
  });
  const [importCommitResult, setImportCommitResult] = useState<SideraImportCommitResult | null>(null);
  const [importRollbackResult, setImportRollbackResult] = useState<SideraImportRollbackResult | null>(null);
  const [localPdfReview, setLocalPdfReview] = useState<{ filePath: string; paper?: Paper; scope: string; acquisitionNonce?: number; folder?: PdfFolderSession; targetId?: string; expectedSha256?: string } | null>(null);
  const [folderAttachment, setFolderAttachment] = useState<FolderAttachment>();
  const [folderReturn, setFolderReturn] = useState<PdfFolderSession>();
  const localPdfPicker = useRef<AbortController | null>(null);
  const [pickingLocalPdf, setPickingLocalPdf] = useState(false);
  useEffect(() => {
    setLocalPdfReview(null); setFolderAttachment(undefined); setFolderReturn(undefined); setPickingLocalPdf(false);
    return () => { localPdfPicker.current?.abort(); localPdfPicker.current = null; };
  }, [literatureScopeKey]);
  const [singleAcquisition, setSingleAcquisition] = useState<SinglePaperAcquisition | null>(null);
  const singleAcquisitionRef = useRef<SinglePaperAcquisition | null>(null);
  const acquisitionOriginRef = useRef(acquisitionOrigin);
  acquisitionOriginRef.current = acquisitionOrigin;
  const acquisitionNonce = useRef(0);
  function updateSingleAcquisition(next: SinglePaperAcquisition) {
    if (singleAcquisitionRef.current?.nonce !== next.nonce
      || !singlePaperAcquisitionCurrent(singleAcquisitionRef.current, acquisitionOriginRef.current)) return;
    singleAcquisitionRef.current = next;
    setSingleAcquisition(next);
  }
  useEffect(() => {
    if (singleAcquisitionRef.current && !singlePaperAcquisitionCurrent(singleAcquisitionRef.current, acquisitionOrigin)) {
      singleAcquisitionRef.current = null;
      setSingleAcquisition(null);
      setLocalPdfReview(review => review?.acquisitionNonce !== undefined ? null : review);
    }
  }, [acquisitionOrigin.workspaceKey, acquisitionOrigin.workspaceEpoch, acquisitionOrigin.conversationId, acquisitionOrigin.conversationRevision]);
  useEffect(() => () => { singleAcquisitionRef.current = null; }, []);
  const [documentRefreshRevision, setDocumentRefreshRevision] = useState(0);
  const [documentReaderTarget, setDocumentReaderTarget] = useState<{
    paperId: string;
    questionId?: string;
    materialId?: string;
    versionId: string;
    title: string;
    initialEvidenceAnchor?: DocumentEvidenceAnchor;
    initialReaderState?: DocumentReaderState;
    comparisonOrigin?: string;
    writing?: { search?: SavedExcerptSearch };
    evidenceGroupId?: string;
    evidenceGroupSearch?: SavedExcerptSearch;
    readingListId?: string;
    readingListFilter?: ReadingListReturn["filter"];
    usage?: ReadingListReturn["usage"];
    startPage?: number;
    comparisonCell?: ComparisonCellReading;
    discovery?: DiscoveryReadingReturn | DiscoverySelectionReturn;
  } | null>(null);
  const [comparisonReader, setComparisonReader] = useState<(ComparisonReadingSession & { discovery?: DiscoverySelectionReturn }) | null>(null);
  const [editionJump, setEditionJump] = useState<{ visit: number; jump: DocumentReaderShellProps["sectionJump"] }>();
  const [evidenceGroupFocus, setEvidenceGroupFocus] = useState(
    searchFocusIntent?.literatureScopeKey === literatureScopeKey ? searchFocusIntent.evidenceGroupId ?? "" : "");
  const paperGroup = searchFocusIntent?.literatureScopeKey === literatureScopeKey ? searchFocusIntent.paperGroup : undefined;
  const [groupSearchReturn, setGroupSearchReturn] = useState<{ libraryKey: string; groupId: string; search: SavedExcerptSearch }>();
  const [writingSearchReturn, setWritingSearchReturn] = useState<WritingSearchReturn>();
  const [materialForCell, setMaterialForCell] = useState<ComparisonCellReading>();
  const [readingSource, setReadingSource] = useState<{ scope: string; paperId: string; returnTo: ReadingListReturn }>();
  const listSource = readingSource?.scope === literatureScopeKey ? readingSource : undefined;
  const [localComparisonId, setLocalComparisonId] = useState<string>();
  const currentTableId = localComparisonId ?? literatureComparisonId;
  const currentTable = literature.drafts.rows.get(currentTableId)?.comparison ?? literature.data?.comparisons.find((table) => table.id === currentTableId);
  const writingOnly = isStandaloneWritingDraft(currentTable);
  const [comparisonReturnOrigin, setComparisonReturnOrigin] = useState(initialComparisonOrigin ?? "");
  const [discoveryPrefill, setDiscoveryPrefill] = useState(initialDiscovery);
  const [discoveryReturn, setDiscoveryReturn] = useState<DiscoveryReadingReturn | DiscoverySelectionReturn>();
  const [reviewDiscovery, setReviewDiscovery] = useState<{ scope: string; batchId: string; context: DiscoveryReviewContext }>();
  const discoveryForBatch = reviewDiscovery?.scope === literatureScopeKey && reviewDiscovery.batchId === activeImportReviewBatch?.id
    ? reviewDiscovery.context : undefined;
  const [materialVisit, setMaterialVisit] = useState<{ scope: string; paperId: string; sourceId?: string; view?: DiscoverySelectionReturn }>();
  const activeMaterial = materialVisit?.scope === literatureScopeKey ? materialVisit : undefined;
  const [comparisonSelection, setComparisonSelection] = useState<{ scope: string; tableId: string; view: DiscoverySelectionReturn }>();
  const listAction = searchFocusIntent?.literatureScopeKey === literatureScopeKey ? searchFocusIntent.readingListAction : undefined;
  const [initialReadingList, setInitialReadingList] = useState<ReadingListReturn | undefined>(() =>
    listAction ? { filter: "reading-list" } : searchFocusIntent?.literatureScopeKey === literatureScopeKey && searchFocusIntent.readingListCandidateId
      ? { candidateId: searchFocusIntent.readingListCandidateId,
          filter: searchFocusIntent.trackingCandidateOrigin || searchFocusIntent.returnToOnlineLibrary ? "all" : "reading-list" } : undefined);
  const [gapReturn, setGapReturn] = useState<{ tableId: string; field: string; origin: string } | null>(null);
  const gapTable = gapReturn && (literature.drafts.rows.get(gapReturn.tableId)?.comparison
    ?? literature.data?.comparisons.find((table) => table.id === gapReturn.tableId));
  const [recentComparisonImport, setRecentComparisonImport] = useState<{ batchId: string; link: ComparisonImport }>();
  const comparisonImport = activeImportReviewBatch && (literature.data?.comparisonImports?.[activeImportReviewBatch.id]
    ?? (recentComparisonImport?.batchId === activeImportReviewBatch.id ? recentComparisonImport.link : undefined));
  const listImport = activeImportReviewBatch && literature.data?.readingListImports?.[activeImportReviewBatch.id];
  const currentCommitStatus = activeImportReviewBatch && importCommitStatus?.batchId === activeImportReviewBatch.id
    && importCommitStatus.projectId === activeImportReviewBatch.projectId && importCommitStatus.batchVersion >= activeImportReviewBatch.batchVersion
    ? importCommitStatus : null;
  const reviewStatus = currentCommitStatus?.batchStatus ?? activeImportReviewBatch?.status;
  const listReviewOwner = useRef(0);
  useEffect(() => () => { listReviewOwner.current++; }, [literatureScopeKey, activeImportReviewBatch?.id, workspaceTab]);
  function openReviewedComparison(id: string, origin?: string) {
    setLocalComparisonId(id);
    setComparisonReturnOrigin(origin ?? "");
    setGapReturn(null);
    setMaterialForCell(undefined);
    setWorkspaceTab("analysis");
  }
  function canLeaveEditedPaper() {
    if (!paperDetailEditorRef.current?.dirty) return true;
    paperDetailScrollRef.current?.scrollIntoView({ block: "nearest" });
    onNotice("请先保存或撤销题录中正在编辑的内容。", "info");
    return false;
  }
  function readerTableExcerpt(preferredTableId?: string, preferredField?: string): DocumentReaderShellProps["renderTableExcerpt"] {
    if (!literature.data) return;
    return (group, saved) => <SavedEvidenceComparison key={group.id} state={literature}
      library={{ databaseDir: settings.databaseDir, projectId: activeProject.id }} source={{ container: "group", id: group.id }}
      question={group.title} evidence={group.evidence} group={group} onCaptureSaved={saved}
      preferredTableId={preferredTableId} preferredField={preferredField} onOpen={(id, origin) => {
        setDocumentReaderTarget(null); setComparisonReader(null); setFolderReturn(undefined);
        if (documentEvidenceFocusIntent) onClearDocumentEvidenceFocus();
        openReviewedComparison(id, origin);
      }} />;
  }
  useEffect(() => {
    if (initialComparisonOrigin) setComparisonReturnOrigin(initialComparisonOrigin);
    if (initialDiscovery) { setDiscoveryPrefill(initialDiscovery); setGapReturn(initialDiscovery.comparison ?? null); }
    if (initialComparisonOrigin || initialDiscovery) onConsumeLiteratureFocus();
  }, [initialComparisonOrigin, initialDiscovery, onConsumeLiteratureFocus]);
  const externalReaderTarget = documentEvidenceFocusIntent ? {
    ...documentEvidenceFocusIntent, initialEvidenceAnchor: documentEvidenceFocusIntent.anchor,
  } : null;
  const readerTarget = externalReaderTarget ?? documentReaderTarget;
  const readerQuestion = readerTarget?.questionId ? literature.data?.reportQuestions?.find((q) => q.id === readerTarget.questionId) : undefined;
  const questionVisit = searchFocusIntent?.literatureScopeKey === literatureScopeKey && searchFocusIntent.questionId ? searchFocusIntent : undefined;
  function returnToQuestion(id: string) {
    if (questionVisit?.questionId === id && questionVisit.questionReportId) onOpenLiteratureReport(questionVisit.questionReportId, `question-${id}`);
    else onOverviewQuestion(id);
  }
  const versionEvidence = externalReaderTarget?.versionEvidence;
  function questionForRecord(paperId: string) {
    return searchFocusIntent?.literatureScopeKey === literatureScopeKey && searchFocusIntent.paperId === paperId ? searchFocusIntent.questionId : undefined;
  }
  function readLibraryVersion(paper: Pick<Paper, "id" | "title">, versionId: string) {
    if (activeMaterial?.paperId === paper.id && activeMaterial.view) {
      setDocumentReaderTarget({ paperId: paper.id, title: paper.title, versionId, discovery: activeMaterial.view,
        questionId: discoveryPrefill?.questionId });
      return;
    }
    const comparisonCell = materialForCell?.paperId === paper.id ? materialForCell : undefined;
    const fromList = !comparisonCell && listSource?.paperId === paper.id ? listSource.returnTo : undefined;
    const questionId = !comparisonCell && questionForRecord(paper.id);
    if (questionId && questionVisit?.questionReportId) {
      onQuestionDocument({ paperId: paper.id, title: paper.title, versionId, questionId, materialId: questionVisit.materialId, returnToReport: true });
      return;
    }
    setDocumentReaderTarget({ paperId: paper.id, title: paper.title, versionId, comparisonCell,
      readingListId: fromList?.candidateId, readingListFilter: fromList?.filter,
      questionId: questionId || undefined, materialId: questionId ? questionVisit?.materialId : undefined });
  }
  function returnToMaterialCell(target: ComparisonCellLocation) {
    openReviewedComparison(target.tableId, JSON.stringify([target.tableId, target.paperId, target.field]));
  }

  useEffect(() => {
    onDocumentReaderActiveChange(Boolean(readerTarget || comparisonReader));
    return () => onDocumentReaderActiveChange(false);
  }, [Boolean(readerTarget || comparisonReader), onDocumentReaderActiveChange]);

  function rememberLiteratureReading(target: { paperId: string; title: string }, state: DocumentReaderState) {
    if (!literature.data) return;
    return literature.update((current) => {
      let next = current;
      const marks = current.readingMarks?.[state.documentVersionId];
      if (marks?.progress?.paperId === target.paperId && marks.progress.updatedAt <= state.updatedAtMs) {
        next = { ...current, readingMarks: { ...current.readingMarks, [state.documentVersionId]: {
          ...marks, progress: { ...marks.progress, page: state.pageNumber, updatedAt: state.updatedAtMs },
        } } };
      }
      if (next.recentReading && next.recentReading.updatedAt > state.updatedAtMs) return next;
      return { ...next, recentReading: { paperId: target.paperId, title: target.title, versionId: state.documentVersionId,
        page: state.pageNumber, updatedAt: state.updatedAtMs, scrollOffset: state.scrollOffset, scale: state.scale } };
    }).then(() => undefined).catch(() => {});
  }

  const saveReadingMarks: SaveReadingMarks = async (file, page, outline, change) => {
    const known = literature.data?.candidates.some((item) => candidateLocalIds(item).includes(file.paperId));
    const records = known ? [] : await getPapersByIds(settings.databaseDir, activeProject.id, [file.paperId]);
    const paper = records.find((row) => row.id === file.paperId && (!row.projectId || row.projectId === activeProject.id));
    const at = Date.now();
    await literature.update((current) => recordReadingMarks(current, file, page, outline, change, paper, at));
  };

  const translationConfig = documentProcessing.config;
  const importCommitClientIdRef = useRef<{ previewId: string; clientCommitId: string } | null>(null);
  const importRollbackClientIdsRef = useRef<Map<string, string>>(new Map());
  const importReviewNoticeRevisionRef = useRef(0);
  const libraryLoadSequenceRef = useRef(0);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const literaturePageRef = useRef<HTMLDivElement | null>(null);
  const paperListScrollRef = useRef<HTMLDivElement | null>(null);
  const paperDetailScrollRef = useRef<HTMLElement | null>(null);
  const paperDetailEditorRef = useRef<PaperDetailEditorHandle | null>(null);
  const unsavedPaperDialogRef = useRef<HTMLDialogElement | null>(null);
  const importControlRef = useRef({ paused: false, cancelled: false });
  const desktopImportTaskIdRef = useRef("");
  const setWorkspaceTab = (tab: LiteratureWorkspaceTab, readingList?: ReadingListReturn) => {
    if (tab !== "analysis" && paperGroup) onFinishPaperGroup();
    setReadingSource(undefined);
    setMaterialVisit(undefined);
    setInitialReadingList(readingList);
    if (tab !== "institution") {
      if (isDesktopRuntime()) {
        void setSideraInstitutionBrowserVisible(false).catch(() => undefined);
      }
    }
    onWorkspaceTabChange(tab);
  };

  const fields = useMemo(() => facets.fields.map((row) => row.value).sort(), [facets]);
  const years = useMemo(() => facets.years.map((row) => Number(row.value)).filter((year) => Number.isFinite(year)).sort((a, b) => b - a), [facets]);
  const filterIndex = useMemo(
    () => ({
      sources: facets.sources.length,
      fields: facets.fields.length,
      years: facets.years.length,
      keywords: facets.fields.reduce((sum, row) => sum + Math.min(12, row.count), 0),
    }),
    [facets],
  );
  const visibleLibraryPapers = libraryPage.rows;
  const libraryRanking = libraryPage.ranking?.sort === librarySort ? libraryPage.ranking : undefined;
  const qualityHints = useMemo(() => buildPaperQualityHints(visibleLibraryPapers), [visibleLibraryPapers]);
  const pageCount = Math.max(1, Math.ceil(libraryPage.total / pageSize));
  const pageStart = libraryPage.total === 0 ? 0 : libraryPage.offset + 1;
  const pageEnd = Math.min(libraryPage.offset + visibleLibraryPapers.length, libraryPage.total);
  const selectedOnPageCount = visibleLibraryPapers.filter((paper) => selectedIds.includes(paper.id)).length;
  const allVisiblePapersSelected = visibleLibraryPapers.length > 0
    && selectedOnPageCount === visibleLibraryPapers.length;
  const activeFilterLabels = useMemo(
    () =>
      [
        libraryQuery.trim() ? `关键词：${libraryQuery.trim()}` : "",
        librarySource !== "all" ? `来源：${librarySource}` : "",
        libraryField !== "all" ? `学科：${libraryField}` : "",
        libraryYear !== "all" ? `年份：${libraryYear}` : "",
        librarySort !== "newest" ? `排序：${librarySortLabels[librarySort]}` : "",
      ].filter(Boolean),
    [libraryField, libraryQuery, librarySort, librarySource, libraryYear],
  );
  const exactResultPaper = resolveGalaxyResultPaperIntent(searchFocusIntent?.exactResultPaper,
    settings.databaseDir, activeProject.id);
  const [savedResultPaper, setSavedResultPaper] = useState<{ intent: SearchFocusIntent; paper: Paper } | null>(null);
  const scopedLocatedPaper = locatedPaper?.scope === literatureScopeKey ? locatedPaper.paper : undefined;
  const selectedPaper = visibleLibraryPapers.find((paper) => paper.id === selectedPaperId)
    ?? (scopedLocatedPaper?.id === selectedPaperId ? scopedLocatedPaper : undefined)
    ?? (exactResultPaper?.id === selectedPaperId
      ? savedResultPaper && savedResultPaper.intent === searchFocusIntent && savedResultPaper.paper.id === exactResultPaper.id
        ? savedResultPaper.paper : exactResultPaper
      : undefined);
  const reportPapers = useMemo(() => {
    const byId = new Map([...searchRows, ...visibleLibraryPapers, ...selectedPapers]
      .filter((paper) => !paper.projectId || paper.projectId === activeProject.id).map((paper) => [paper.id, paper]));
    return selectedIds.flatMap((id) => {
      const paper = byId.get(id);
      return paper ? [paper] : [];
    });
  }, [activeProject.id, searchRows, selectedIds, selectedPapers, visibleLibraryPapers]);
  const workload = useMemo(() => estimateReportWorkload(reportPapers.length, reportOptions), [reportOptions, reportPapers.length]);
  const reportEvidenceSummary = useMemo(() => {
    const validYears = reportPapers.map((paper) => paper.year).filter((year): year is number => Number.isFinite(year));
    const sourceCounts = countBy(reportPapers, (paper) => paper.source);
    return {
      years: validYears.length > 0 ? `${Math.min(...validYears)}-${Math.max(...validYears)}` : "暂无年份",
      sources: sourceCounts.slice(0, 4).map(([source, count]) => `${source} ${count}`).join(" / ") || "暂无来源",
    };
  }, [reportPapers]);
  const terminalTargetRows = 100_000;
  const currentLibraryRows = libraryStatus?.paperCount ?? libraryPage.total;
  const activeWorkspaceTab = workspaceTab ?? (currentLibraryRows > 0 ? "library" : "ingest");
  const comparisonPairKey = activeWorkspaceTab === "analysis" && !readerTarget && selectedIds.length >= 2 && reportPapers.length === selectedIds.length
    ? JSON.stringify([literatureScopeKey, ...reportPapers.map((paper) => paper.id)]) : "";
  const comparisonReaderRequest = useRef<AbortController | null>(null);
  const [openingPair, setOpeningPair] = useState(false);
  useLayoutEffect(() => {
    setOpeningPair(false);
    return () => {
      comparisonReaderRequest.current?.abort();
      comparisonReaderRequest.current = null;
    };
  }, [comparisonPairKey, activeWorkspaceTab, localComparisonId, literatureScopeKey]);
  const handledGalaxyReading = useRef<SearchFocusIntent | null>(null);
  useEffect(() => {
    if (!searchFocusIntent?.readSelectedPapers || !searchFocusIntent.comparisonPaperIds || !literature.data
      || searchFocusIntent.literatureScopeKey !== literatureScopeKey || handledGalaxyReading.current === searchFocusIntent
      || comparisonPairKey !== JSON.stringify([literatureScopeKey, ...searchFocusIntent.comparisonPaperIds])) return;
    handledGalaxyReading.current = searchFocusIntent;
    void openComparisonReader();
  }, [comparisonPairKey, literature.data, literatureScopeKey, searchFocusIntent]);
  const terminalImportPercent = Math.min(100, Math.round((currentLibraryRows / terminalTargetRows) * 100));
  const terminalImportActive = importJob?.status === "running" || importJob?.status === "paused";
  const terminalImportGuidance = terminalImportActive
    ? {
        title: importJob?.status === "paused" ? "大文件直导已暂停" : "大文件直导运行中",
        status: importJob?.status === "paused" ? "paused" : "running",
        detail: `${importJob?.fileName ?? "论文数据文件"} 已处理 ${(importJob?.written ?? 0).toLocaleString()} 行，新增 ${(importJob?.inserted ?? 0).toLocaleString()}，更新 ${(importJob?.updated ?? 0).toLocaleString()}。`,
        action: "继续观察导入进度",
      }
    : currentLibraryRows >= terminalTargetRows
      ? {
          title: "10 万级规模已达标",
          status: "ready",
          detail: `当前 SQLite 主库已有 ${currentLibraryRows.toLocaleString()} 篇文献，可进入清洗、聚类、星图证据和终局验收。`,
          action: "运行大库清洗与聚类",
        }
      : currentLibraryRows > 0
        ? {
            title: "当前仍是小库规模",
            status: "partial",
            detail: `当前 SQLite 主库有 ${currentLibraryRows.toLocaleString()} 篇文献，距离 100,000 篇还差 ${(terminalTargetRows - currentLibraryRows).toLocaleString()} 篇。`,
            action: "继续大文件直导",
          }
        : {
            title: "等待真实论文库",
            status: "empty",
            detail: "终局验收需要真实 CSV / JSONL / BibTeX / RIS 论文源进入 SQLite 主库。",
            action: "选择真实论文文件",
          };
  const terminalNextSteps = terminalImportActive
    ? [
        ["保持导入任务可见", "等待 Tauri/Rust 侧继续分批写入 SQLite，必要时使用暂停/继续/取消控制。"],
        ["导入完成后刷新库状态", "完成事件会自动刷新分页和总量；如果数量异常，重新选择同一文件可安全恢复。"],
        ["达标后进入分析流水线", "100,000 篇达标后，先运行大库清洗，再运行 V20 热点聚类。"],
      ]
    : currentLibraryRows >= terminalTargetRows
      ? [
          ["运行大库清洗", "进入分析流水线页，先规范化标题、摘要并处理空记录与重复记录。"],
          ["运行热点聚类", "生成真实热点、代表论文、年度演化与星图坐标。"],
          ["导出终局证据", "刷新 About 就绪矩阵后，使用 acceptance:terminal-config 跑最终验收。"],
        ]
      : [
          ["准备真实论文源", "优先使用 Zotero / Web of Science / OpenAlex 等导出的 CSV、JSONL、BibTeX 或 RIS。"],
          ["使用大文件直导", "不要用浏览器预览导入 10 万级文件，直接让桌面端流式写入 SQLite。"],
          ["导入后检查差距", "当数量未达 100,000 时继续导入下一批；达标后再进入分析流水线。"],
        ];

  useEffect(() => {
    importReviewNoticeRevisionRef.current = onClearNoticeScope("import-review");
    setImportCommitReadDiagnostics({
      batches: { state: "idle" },
      status: { state: "idle" },
      history: { state: "idle" },
    });
    return () => {
      importReviewNoticeRevisionRef.current = onClearNoticeScope("import-review");
    };
  }, [activeProject.id, activeWorkspaceTab, onClearNoticeScope, settings.databaseDir]);

  useEffect(() => {
    if (activeWorkspaceTab !== "ingest" || !isDesktopRuntime()) return;
    let disposed = false;
    void listImportReviewBatches({ databaseDir: settings.databaseDir, projectId: activeProject.id })
      .then(async (batches) => {
        if (disposed) return;
        setImportReviewBatches(batches);
        setImportCommitReadDiagnostics((current) => ({
          ...current,
          batches: { state: "ready" },
        }));
        const currentId = activeImportReviewBatch?.projectId === activeProject.id
          ? activeImportReviewBatch.id
          : "";
        const requested = questionVisit?.questionBatchId;
        if (requested && !batches.some(batch => batch.id === requested)) throw Error("这条问题的审查批次已不可用，请返回问题重新选择。");
        const selected = batches.find((batch) => batch.id === (requested ?? currentId))
          ?? batches.find((batch) => matchesEditableImportReviewStatus(batch.status))
          ?? batches[0];
        if (!selected) {
          setActiveImportReviewBatch(null);
          return;
        }
        const opened = await openImportReviewBatch({
          databaseDir: settings.databaseDir,
          projectId: activeProject.id,
          batchId: selected.id,
        });
        if (!disposed) {
          setActiveImportReviewBatch(opened);
          setImportCommitReadDiagnostics((current) => ({
            ...current,
            batches: { state: "ready" },
          }));
        }
      })
      .catch((error) => {
        if (!disposed) {
          const message = error instanceof Error ? error.message : "题录审查批次读取失败。";
          setImportCommitReadDiagnostics((current) => ({
            ...current,
            batches: { state: "error", message },
          }));
          onNotice("题录审查批次读取失败，请查看读取诊断。", "error", {
            scope: "import-review",
            scopeRevision: importReviewNoticeRevisionRef.current,
            dismissAfterMs: 8000,
          });
        }
      });
    return () => {
      disposed = true;
    };
  }, [activeProject.id, activeWorkspaceTab, settings.databaseDir, questionVisit?.questionBatchId]);

  useEffect(() => {
    if (activeWorkspaceTab !== "ingest" || !isDesktopRuntime()) return;
    let disposed = false;
    const noticeScopeRevision = onClearNoticeScope("import-review");
    importReviewNoticeRevisionRef.current = noticeScopeRevision;
    const isCurrent = () => !disposed
      && importReviewNoticeRevisionRef.current === noticeScopeRevision;
    const batchId = activeImportReviewBatch?.id;
    void (async () => {
      const readErrors = await refreshImportReviewCommitState(
        batchId,
        (_kind, noticeMessage) => {
          if (disposed) return;
          onNotice(noticeMessage, "error", {
            scope: "import-review",
            scopeRevision: noticeScopeRevision,
            dismissAfterMs: 8000,
          });
        },
        isCurrent,
      );
      if (disposed || readErrors.stale) return;
      let batchError: string | undefined;
      try {
        await refreshImportReviewBatches(batchId, isCurrent);
        if (!isCurrent()) return;
        setImportCommitReadDiagnostics((current) => ({
          ...current,
          batches: { state: "ready" },
        }));
      } catch (error) {
        if (!isCurrent()) return;
        batchError = error instanceof Error ? error.message : "审查批次对账读取失败。";
        setImportCommitReadDiagnostics((current) => ({
          ...current,
          batches: { state: "error", message: batchError },
        }));
        onNotice("题录审查批次对账读取失败，请查看读取诊断。", "error", {
          scope: "import-review",
          scopeRevision: noticeScopeRevision,
          dismissAfterMs: 8000,
        });
      }
      if (!isCurrent()) return;
      if (!readErrors.statusError && !readErrors.historyError && !batchError) {
        importReviewNoticeRevisionRef.current = onClearNoticeScope("import-review");
      }
    })();
    return () => {
      disposed = true;
      importReviewNoticeRevisionRef.current = onClearNoticeScope("import-review");
    };
  }, [
    activeImportReviewBatch?.id,
    activeImportReviewBatch?.status,
    activeProject.id,
    activeWorkspaceTab,
    onClearNoticeScope,
    onNotice,
    settings.databaseDir,
  ]);

  useEffect(() => {
    setImportCommitPreview(null);
    setImportCommitResult(null);
    setImportRollbackResult(null);
    importCommitClientIdRef.current = null;
  }, [activeImportReviewBatch?.id]);

  useEffect(() => {
    setFacets(matchingLibraryBootstrap?.facets ?? libraryFacets ?? { sources: [], fields: [], years: [] });
  }, [libraryFacets, matchingLibraryBootstrap]);

  useEffect(() => {
    setPage(1);
  }, [libraryField, libraryQuery, librarySource, libraryYear, librarySort, pageSize]);

  useEffect(() => {
    setPageJump(String(page));
  }, [page]);

  const selectLocatedPaper = useRef(requestPaperSelection);
  selectLocatedPaper.current = requestPaperSelection;
  const openLiteratureRecord = useCallback(async (id: string) => {
    const owner = ++literatureLookupSequence.current;
    try {
      const rows = await getPapersByIds(settings.databaseDir, activeProject.id, [id]);
      if (owner !== literatureLookupSequence.current) return;
      const paper = rows.find((row) => row.projectId === activeProject.id && row.id === id)
        ?? rows.find((row) => row.projectId === activeProject.id && row.id === `${activeProject.id}:${id}`);
      if (!paper) {
        onNotice("该记录在当前课题的论文库中找不到，请核对题录或导入记录。", "info");
        return;
      }
      selectLocatedPaper.current(paper.id, paper);
    } catch (error) {
      if (owner === literatureLookupSequence.current) onNotice(error instanceof Error ? error.message : "读取课题文献失败。", "error");
    }
  }, [activeProject.id, onNotice, settings.databaseDir]);
  useEffect(() => {
    if (searchFocusIntent?.literatureScopeKey !== literatureScopeKey || !searchFocusIntent.comparisonPaperIds?.length) return;
    let live = true;
    const ids = searchFocusIntent.comparisonPaperIds;
    void getPapersByIds(settings.databaseDir, activeProject.id, ids).then((found) => {
      if (!live) return;
      const rows = found.filter((p) => p.projectId === activeProject.id && ids.includes(p.id));
      if (rows.length !== ids.length) throw new Error("部分选中文献在当前课题中已不可用，请重新选择。");
      setLocalComparisonId("");
      setSelectedIds(ids); setSelectedPapers(rows); setWorkspaceTab("analysis");
    }).catch((e) => { if (live) onNotice(String(e), "error"); });
    return () => { live = false; };
  }, [searchFocusIntent, literatureScopeKey, settings.databaseDir, activeProject.id]);
  useEffect(() => {
    if (searchFocusIntent?.literatureScopeKey === literatureScopeKey && searchFocusIntent.paperId) {
      void openLiteratureRecord(searchFocusIntent.paperId);
    }
    return () => { literatureLookupSequence.current += 1; };
  }, [literatureScopeKey, openLiteratureRecord, searchFocusIntent]);

  useEffect(() => {
    if (!searchFocusIntent || searchFocusIntent.literatureScopeKey) return;
    setWorkspaceTab("library");
    setLibraryQueryDraft(searchFocusIntent.query);
    setLibraryQuery(searchFocusIntent.query);
    if (searchFocusIntent.field) setLibraryField(searchFocusIntent.field);
    setPendingFocusPaperId(searchFocusIntent.paperId ?? "");
    if (exactResultPaper) {
      setSelectedPaperId(exactResultPaper.id);
      setPendingFocusPaperId("");
      setLibrarySource("all"); setLibraryYear("all"); setLibraryField("all");
    }
    setPage(1);
  }, [searchFocusIntent, exactResultPaper]);

  useEffect(() => {
    if (activeWorkspaceTab !== "library") return;
    void loadLibraryPage();
  }, [
    activeProject.id,
    activeWorkspaceTab,
    settings.databaseDir,
    libraryReadIdentity,
    matchingLibraryBootstrap,
    libraryField,
    libraryQuery,
    librarySource,
    libraryYear,
    librarySort,
    librarySort === "reproduce" ? documentRefreshRevision : 0,
    page,
    pageSize,
  ]);

  useEffect(() => {
    if (pendingFocusPaperId) {
      const target = visibleLibraryPapers.find((paper) => (
        paper.id === pendingFocusPaperId
        || paper.id.endsWith(`:${pendingFocusPaperId}`)
        || pendingFocusPaperId.endsWith(`:${paper.id}`)
      ));
      if (target) {
        setSelectedPaperId(target.id);
        setPendingFocusPaperId("");
      }
      return;
    }
    if (selectedPaperId && selectedPaperId !== scopedLocatedPaper?.id && selectedPaperId !== exactResultPaper?.id && !visibleLibraryPapers.some((paper) => paper.id === selectedPaperId)) {
      setSelectedPaperId("");
    }
  }, [pendingFocusPaperId, selectedPaperId, visibleLibraryPapers, exactResultPaper, scopedLocatedPaper]);

  useEffect(() => {
    paperListScrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [activeProject.id, libraryField, libraryQuery, librarySort, librarySource, libraryYear, page, pageSize]);

  useEffect(() => {
    paperDetailScrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [selectedPaper?.id]);

  useEffect(() => {
    if (activeWorkspaceTab !== "library") return;
    literaturePageRef.current?.parentElement?.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [activeWorkspaceTab]);

  useEffect(() => {
    const dialog = unsavedPaperDialogRef.current;
    if (!dialog) return;
    if (pendingPaperSelectionId) {
      if (!dialog.open) dialog.showModal();
      return;
    }
    if (dialog.open) dialog.close();
  }, [pendingPaperSelectionId]);

  useEffect(() => {
    let mounted = true;
    async function loadSelectedPapers() {
      if (selectedIds.length === 0) {
        setSelectedPapers([]);
        return;
      }
      try {
        const rows = await getPapersByIds(settings.databaseDir, activeProject.id, selectedIds);
        if (mounted) setSelectedPapers(rows);
      } catch (error) {
        if (mounted) {
          setSelectedPapers([]);
          onNotice(error instanceof Error ? error.message : "读取已选文献失败。", "error");
        }
      }
    }
    void loadSelectedPapers();
    return () => {
      mounted = false;
    };
  }, [activeProject.id, selectedIds, settings.databaseDir, onNotice]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let mounted = true;
    void import("@tauri-apps/api/event").then(async ({ listen }) => {
      unlisten = await listen<PaperFileImportProgress>("paper-import-progress", (event) => {
        const payload = event.payload;
        if (desktopImportTaskIdRef.current && payload.taskId !== desktopImportTaskIdRef.current) return;
        if (!desktopImportTaskIdRef.current) desktopImportTaskIdRef.current = payload.taskId;
        const finalStatus = payload.status === "done" || payload.status === "failed" || payload.status === "cancelled";
        setImportJob((current) => ({
          status: payload.status,
          total: payload.totalRows ?? current?.total ?? 0,
          written: payload.processedRows,
          inserted: payload.inserted,
          updated: payload.updated,
          invalidRows: payload.invalidRows,
          duplicateRows: payload.duplicateRows,
          startedAt: current?.startedAt ?? performance.now(),
          taskId: payload.taskId,
          fileName: payload.fileName,
          message: payload.message,
          recovery: current?.recovery ?? importRecoveryGuidance,
        }));
        setImportProgress(`${payload.fileName}：已处理 ${payload.processedRows}，新增 ${payload.inserted}，更新 ${payload.updated}，无效 ${payload.invalidRows}，重复 ${payload.duplicateRows}`);
        if (finalStatus) {
          setBusy("");
          void (async () => {
            await loadLibraryPage({ force: true });
            await onRefresh();
            await saveTaskLog({
              stage: "crawl",
              title: "SQLite 大文件直导",
              status: payload.status === "done" ? "done" : "failed",
              inputSummary: `${payload.fileName} / task=${payload.taskId}`,
              outputSummary: `${payload.message}；恢复策略：${importRecoveryGuidance.strategy}`,
              rawOutput: JSON.stringify({ ...payload, recovery: importRecoveryGuidance }, null, 2),
              durationMs: payload.elapsedMs,
            });
            await onRefresh();
            if (mounted) {
              onNotice(
                payload.status === "done"
                  ? "大文件直导完成。"
                  : payload.status === "cancelled"
                    ? "大文件直导已取消。"
                    : payload.message,
                payload.status === "failed"
                  ? "error"
                  : payload.status === "done"
                    ? "success"
                    : "info",
              );
            }
            desktopImportTaskIdRef.current = "";
          })();
        }
      });
    }).catch(() => undefined);
    return () => {
      mounted = false;
      void unlisten?.();
    };
  }, [activeProject.id, settings.databaseDir]);

  async function loadLibraryPage(options?: { force?: boolean }) {
    const requestSequence = ++libraryLoadSequenceRef.current;
    const input: PaperQueryInput = {
      databaseDir: settings.databaseDir,
      projectId: activeProject.id,
      query: libraryQuery,
      source: librarySource,
      field: libraryField,
      year: libraryYear === "all" ? undefined : Number(libraryYear),
      limit: pageSize,
      offset: (Math.max(1, page) - 1) * pageSize,
      sort: librarySort,
    };
    const bootstrapPage = options?.force
      ? null
      : paperPageFromBootstrap(matchingLibraryBootstrap, input);
    if (bootstrapPage) {
      if (requestSequence !== libraryLoadSequenceRef.current) return;
      setLibraryPage(bootstrapPage);
      setLibraryLoading(false);
      const nextPageCount = Math.max(1, Math.ceil(bootstrapPage.total / pageSize));
      if (page > nextPageCount) setPage(nextPageCount);
      return;
    }
    const request = options?.force
      ? { promise: queryPaperLibrary(input), started: true }
      : requestPaperLibraryPageOnce(libraryReadIdentity, input);
    if (request.started) {
      setLibraryQueryExecutionCount((current) => current + 1);
    }
    setLibraryLoading(true);
    try {
      const nextPage = await request.promise;
      if (requestSequence !== libraryLoadSequenceRef.current) return;
      setLibraryPage(nextPage);
      const nextPageCount = Math.max(1, Math.ceil(nextPage.total / pageSize));
      if (page > nextPageCount) setPage(nextPageCount);
    } catch (error) {
      if (requestSequence !== libraryLoadSequenceRef.current) return;
      onNotice(error instanceof Error ? error.message : "文献库分页查询失败。", "error");
    } finally {
      if (requestSequence === libraryLoadSequenceRef.current) setLibraryLoading(false);
    }
  }

  function executeLibraryKeywordSearch() {
    if (libraryQueryComposing) return;
    const nextQuery = libraryQueryDraft.trim();
    if (!nextQuery || nextQuery === libraryQuery.trim()) return;
    setPage(1);
    setLibraryQuery(nextQuery);
  }

  function refreshLibraryKeywordSearch() {
    if (libraryQueryComposing || libraryLoading) return;
    void loadLibraryPage({ force: true });
  }

  async function stageLocalPdfImport(paper?: Paper, acquisition?: SinglePaperAcquisition, expectedSha256?: string) {
    if (localPdfPicker.current || localPdfReview) return;
    const request = new AbortController();
    localPdfPicker.current = request;
    setPickingLocalPdf(true);
    const current = () => !request.signal.aborted && (!acquisition
      || (singleAcquisitionRef.current?.nonce === acquisition.nonce && singlePaperAcquisitionCurrent(singleAcquisitionRef.current, acquisitionOriginRef.current)));
    try {
      if (acquisition) {
        if (!acquisition.paperId || !current()) return;
        const rows = await getPapersByIds(acquisition.databaseDir, acquisition.projectId, [acquisition.paperId]);
        if (!current()) return;
        paper = rows.find(row => row.id === acquisition.paperId && row.projectId === acquisition.projectId);
        if (!paper) throw new Error("当前课题中找不到已提交的题录。");
      }
      const filePath = await choosePdfFile(paper ? `为《${paper.title}》选择 PDF` : "选择待关联的本地 PDF");
      if (!filePath || !current()) return;
      setWorkspaceTab("library");
      setLocalPdfReview({ filePath, paper, scope: literatureScopeKey, acquisitionNonce: acquisition?.nonce, expectedSha256 });
    } catch (failure) {
      if (current()) onNotice(failure instanceof Error ? failure.message : String(failure), "error");
    } finally {
      if (localPdfPicker.current === request) { localPdfPicker.current = null; setPickingLocalPdf(false); }
    }
  }

  function finishLocalPdfReview(paper: Paper, snapshot: SideraPaperDocumentSnapshot, versionId: string, read: boolean, queueMessage?: string) {
    if (!localPdfReview || localPdfReview.scope !== literatureScopeKey || snapshot.projectId !== activeProject.id
      || paper.projectId !== activeProject.id || snapshot.paperId !== paper.id || (localPdfReview.paper && paper.id !== localPdfReview.paper.id)) return;
    const { acquisitionNonce, filePath } = localPdfReview;
    const acquisition = singleAcquisitionRef.current;
    if (acquisition && acquisition.nonce === acquisitionNonce && singlePaperAcquisitionCurrent(acquisition, acquisitionOriginRef.current)) {
      updateSingleAcquisition({ ...acquisition, phase: "attached", versionId, message: "手动选择的本地 PDF 已核对并关联。" });
    }
    updateTrackedDocument(paper.id, snapshot);
    setDocumentRefreshRevision(r => r + 1);
    setLocalPdfReview(null);
    if (localPdfReview.folder) {
      const version = snapshot.versions.find(v => v.id === versionId);
      if (version) setFolderAttachment({ path: filePath, file: paper, sha256: version.sha256, versionId });
      if (read) setFolderReturn(localPdfReview.folder);
    }
    if (!localPdfReview.folder) selectLocatedPaper.current(paper.id, paper);
    if (read && localPdfReview.folder) setDocumentReaderTarget({ paperId: paper.id, title: paper.title, versionId });
    else if (read) readLibraryVersion(paper, versionId);
    if (!read || queueMessage) onNotice(`已确认《${paper.title}》的全文版本。${queueMessage ?? ""}`, "success");
  }

  async function refreshImportReviewBatches(
    preferredBatchId?: string,
    isCurrent: () => boolean = () => true,
  ) {
    const batches = await listImportReviewBatches({
      databaseDir: settings.databaseDir,
      projectId: activeProject.id,
    });
    if (!isCurrent()) return;
    setImportReviewBatches(batches);
    const selected = batches.find((batch) => batch.id === preferredBatchId)
      ?? batches.find((batch) => batch.id === activeImportReviewBatch?.id)
      ?? batches.find((batch) => matchesEditableImportReviewStatus(batch.status))
      ?? batches[0];
    if (!selected) {
      if (!isCurrent()) return;
      setActiveImportReviewBatch(null);
      return;
    }
    const opened = await openImportReviewBatch({
      databaseDir: settings.databaseDir,
      projectId: activeProject.id,
      batchId: selected.id,
    });
    if (!isCurrent()) return;
    setActiveImportReviewBatch(opened);
  }

  async function createReviewBatchFromFile(selectFile: () => Promise<string | undefined>) {
    const origin = acquisitionOriginRef.current;
    const isCurrent = () => readingOriginsEqual(origin, acquisitionOriginRef.current);
    setImportReviewBusy("正在解析候选并比对身份...");
    try {
      const filePath = await selectFile();
      if (!filePath || !isCurrent()) return;
      const batch = await createImportReviewBatch({
        databaseDir: settings.databaseDir,
        projectId: activeProject.id,
        filePath,
      });
      if (!isCurrent()) return;
      setActiveImportReviewBatch(batch);
      await refreshImportReviewBatches(batch.id, isCurrent);
      if (isCurrent()) onNotice(`已创建题录审查批次：${batch.counts.total} 条候选，尚未写入论文库。`, "success");
    } catch (error) {
      if (isCurrent()) onNotice(error instanceof Error ? error.message : String(error), "error");
    } finally {
      setImportReviewBusy("");
    }
  }

  function showReviewBatch(batch: SideraImportReviewBatch) {
    setActiveImportReviewBatch(batch);
    setImportReviewBatches(current => [{ ...batch, candidates: [] }, ...current.filter(item => item.id !== batch.id)]);
    setWorkspaceTab("ingest");
    requestAnimationFrame(() => document.getElementById("literature-import-review")?.scrollIntoView({ block: "start" }));
  }

  function showDiscoveryReview(batch: SideraImportReviewBatch, link?: ComparisonImport, context?: DiscoveryReviewContext) {
    if (batch.projectId !== activeProject.id) return;
    setReviewDiscovery(context ? { scope: literatureScopeKey, batchId: batch.id, context } : undefined);
    if (link) {
      setRecentComparisonImport({ batchId: batch.id, link });
      void literature.update(current => ({ ...current, comparisonImports: { ...current.comparisonImports, [batch.id]: link } }))
        .catch(() => onNotice("审查批次已创建。补查目标只保留在本次工作台中，仍可在提交后带回比较项。", "info"));
    }
    showReviewBatch(batch);
  }

  function returnToDiscovery(view: DiscoverySelectionReturn) {
    if (!canLeaveEditedPaper()) return;
    setDiscoveryReturn(view);
    setWorkspaceTab("ingest");
  }

  function openMaterial(paperId: string, view?: DiscoverySelectionReturn, sourceId?: string, paper?: Paper) {
    setWorkspaceTab("library");
    setMaterialForCell(undefined);
    setMaterialVisit({ scope: literatureScopeKey, paperId, sourceId, view });
    if (paper) selectLocatedPaper.current(paperId, paper);
    else void openLiteratureRecord(paperId);
  }

  function openReviewedMaterial(paper: Paper, sourceId: string, candidateId: string) {
    const hit = discoveryForBatch?.hitByCandidate.get(candidateId);
    const view = discoveryForBatch && hit ? { ...discoveryForBatch.view, candidateId: hit } : undefined;
    const candidate = activeImportReviewBatch?.candidates.find(row => row.id === candidateId);
    if (candidate && literature.data) {
      const link = { paperId: paper.id, doi: candidate.doi, sourceDatabase: candidate.sourceDatabase, providerRecordId: candidate.providerRecordId };
      void literature.update(current => linkReviewedLiterature(current, [link])).catch(() => {});
    }
    openMaterial(paper.id, view, sourceId, paper);
    if (!view && listImport?.reviewCandidateId === candidateId) {
      const row = literature.data?.candidates.find(item => item.id === listImport.candidateId || item.aliases?.includes(listImport.candidateId));
      if (row) setReadingSource({ scope: literatureScopeKey, paperId: paper.id,
        returnTo: { candidateId: row.id, filter: isOnReadingList(row) ? "reading-list" : "all" } });
    }
  }

  const reviewSavedCandidate: ReviewSavedCandidate = async (item, origin, signal) => {
    const owner = ++listReviewOwner.current;
    const ensureCurrent = () => {
      signal.throwIfAborted();
      if (owner !== listReviewOwner.current) throw Error("已切换审查对象。");
    };
    const batch = await prepareSavedCandidateReview({ databaseDir: settings.databaseDir, projectId: activeProject.id }, literature, item, origin, ensureCurrent);
    showReviewBatch(batch);
  };

  async function returnToReviewedCandidate() {
    if (!activeImportReviewBatch || !listImport || !literature.data) return;
    const owner = ++listReviewOwner.current;
    const candidate = activeImportReviewBatch.candidates.find(c => c.id === listImport.reviewCandidateId);
    if (!candidate) return;
    try {
      const target = { databaseDir: settings.databaseDir, projectId: activeProject.id, batchId: activeImportReviewBatch.id };
      const receipt = await getImportReviewCommitReceipt(target);
      if (owner !== listReviewOwner.current) return;
      let data = literature.data;
      if (receipt && (receipt.projectId !== target.projectId || receipt.batchId !== target.batchId)) throw Error("入库记录与当前审查批次不一致。");
      const saved = receipt?.status === "committed" && receipt.items.find(entry => entry.candidateId === candidate.id && entry.action !== "skip");
      if (saved && saved.paperId && saved.sourceRecordId) {
        const link = { paperId: saved.paperId, doi: candidate.doi, sourceDatabase: candidate.sourceDatabase, providerRecordId: candidate.providerRecordId };
        data = await literature.update(current => linkReviewedLiterature(current, [link]));
      }
      if (owner !== listReviewOwner.current) return;
      const item = data.candidates.find(c => (c.id === listImport.candidateId || c.aliases?.includes(listImport.candidateId)) && c.origins?.some(o => o.key === listImport.sourceKey));
      if (!item || (saved && saved.paperId && !candidateLocalIds(item).includes(saved.paperId))) throw Error("无法定位原清单条目，请核对题录与保存的来源。");
      if (questionVisit?.questionBatchId === activeImportReviewBatch.id && questionVisit.questionId) {
        returnToQuestion(questionVisit.questionId);
        return;
      }
      setWorkspaceTab("library", { candidateId: item.id, filter: isOnReadingList(item) ? "reading-list" : "all" });
    } catch (error) {
      if (owner === listReviewOwner.current) onNotice(error instanceof Error ? error.message : String(error), "error");
    }
  }

  async function createReviewBatchFromInstitutionSearch(
    snapshot: SideraResearchSearchSnapshot,
    candidateIds: string[],
    single?: SinglePaperAcquisition,
    handoff?: InstitutionAcquisitionHandoff,
  ) {
    const stillCurrent = () => (!handoff || readingOriginsEqual(handoff.origin, acquisitionOriginRef.current))
      && (!single || (singleAcquisitionRef.current?.nonce === single.nonce
        && singlePaperAcquisitionCurrent(singleAcquisitionRef.current, acquisitionOriginRef.current)));
    const rejectPreparation = (message: string) => {
      if (single && stillCurrent()) updateSingleAcquisition({ ...single, phase: "failed", message });
      onNotice(message, "error");
    };
    if (candidateIds.length === 0) {
      rejectPreparation("请至少选择一条论文候选；本次未创建审查批次。");
      return;
    }
    const selectedCandidates = snapshot.candidates.filter((candidate) => candidateIds.includes(candidate.id));
    if ((single && candidateIds.length !== 1) || selectedCandidates.length !== candidateIds.length ||
        new Set(selectedCandidates.map(item => item.id)).size !== candidateIds.length) {
      rejectPreparation("所选候选在本次结果中缺失或重复，请重新勾选。");
      return;
    }
    const selectedSourceIds = new Set(selectedCandidates.flatMap((candidate) => candidate.sourceIds));
    const producerVersions = new Set(
      selectedCandidates.flatMap((candidate) => candidate.producerVersions ?? []),
    );
    if (producerVersions.size === 0) {
      snapshot.sourceReports
        .filter((report) => selectedSourceIds.has(report.sourceId))
        .forEach((report) => {
          if (report.connectorVersion) producerVersions.add(report.connectorVersion);
        });
    }
    if (producerVersions.size !== 1) {
      rejectPreparation("所选候选来自不同或未确认的生产适配器，不能合并为一个审查批次。");
      return;
    }
    const connectorVersion = Array.from(producerVersions)[0];
    setImportReviewBusy("正在保存机构检索候选并比对身份...");
    try {
      const request = createImportReviewBatchFromSearch({
        databaseDir: single?.databaseDir ?? handoff?.owner.databaseDir ?? settings.databaseDir,
        projectId: single?.projectId ?? activeProject.id,
        searchId: snapshot.taskId,
        generation: snapshot.epoch,
        connectorVersion,
        candidateIds,
        ...(single ? { singlePaperAcquisition: true } : {}),
        ...(single?.institutionOwner ? { owner: single.institutionOwner, evidenceId: single.institutionEvidenceId } : {}),
        ...(handoff ? { owner: handoff.owner, evidenceId: handoff.evidenceId } : {}),
      });
      const batch = single ? await boundedAcquisitionOperation(request) : await request;
      if (!stillCurrent()) return;
      if (single) updateSingleAcquisition(singlePaperReviewReady(single, batch));
      setActiveImportReviewBatch(batch);
      setImportReviewBatches((current) => [
        { ...batch, candidates: [] },
        ...current.filter((item) => item.id !== batch.id),
      ]);
      setWorkspaceTab("ingest");
      onNotice(`已将 ${candidateIds.length} 条机构候选加入导入审查；主论文库尚未写入。`, "success");
    } catch (error) {
      if (!stillCurrent()) return;
      if (single) updateSingleAcquisition({ ...single, phase: "failed", message: `单篇审查准备失败：${error instanceof Error ? error.message : String(error)}。未自动提交题录或下载。` });
      onNotice(error instanceof Error ? error.message : "机构检索候选加入审查失败。", "error");
    } finally {
      if (!single || !singleAcquisitionRef.current || singleAcquisitionRef.current.nonce === single.nonce) setImportReviewBusy("");
    }
  }

  async function beginSinglePaperAcquisition(snapshot: SideraResearchSearchSnapshot, candidate: SideraNormalizedCandidateDraft, handoff?: InstitutionAcquisitionHandoff) {
    if (importReviewBusy || (singleAcquisitionRef.current && !["attached", "failed", "cancelled"].includes(singleAcquisitionRef.current.phase))) {
      onNotice("请先完成或取消当前单篇准备，一次只处理一篇论文。", "info"); return;
    }
    let intent: SinglePaperAcquisition;
    try { intent = createSinglePaperAcquisition(acquisitionOriginRef.current, libraryStatus?.databaseDir || settings.databaseDir, activeProject.id, snapshot, candidate, ++acquisitionNonce.current); }
    catch (error) { onNotice(error instanceof Error ? error.message : String(error), "error"); return; }
    if (handoff) intent = { ...intent, institutionOwner: { ...handoff.owner }, institutionEvidenceId: handoff.evidenceId };
    singleAcquisitionRef.current = intent; setSingleAcquisition(intent);
    try {
      await boundedAcquisitionOperation(checkSingleFullTextLibrary(intent.databaseDir));
      if (singleAcquisitionRef.current?.nonce !== intent.nonce || !singlePaperAcquisitionCurrent(singleAcquisitionRef.current, acquisitionOriginRef.current)) return;
      await createReviewBatchFromInstitutionSearch(snapshot, [candidate.id], intent);
    } catch (error) {
      updateSingleAcquisition({ ...intent, phase: "failed", message: `无法准备单篇全文。${error instanceof Error ? error.message : String(error)}` });
    }
  }

  const consumedInstitutionHandoff = useRef(0);
  useEffect(() => {
    if (!institutionAcquisitionHandoff || institutionAcquisitionHandoff.nonce <= consumedInstitutionHandoff.current) return;
    const handoff = institutionAcquisitionHandoff;
    consumedInstitutionHandoff.current = handoff.nonce;
    onInstitutionHandoffHandled(handoff.nonce);
    if (!readingOriginsEqual(handoff.origin, acquisitionOriginRef.current)
      || handoff.owner.projectId !== activeProject.id) return;
    if (handoff.reviewIds) {
      if (importReviewBusy || (singleAcquisitionRef.current && !["attached", "failed", "cancelled"].includes(singleAcquisitionRef.current.phase))) {
        onNotice("请先完成当前审查或单篇全文任务，再从在线图书馆送审。", "info");
        return;
      }
      void createReviewBatchFromInstitutionSearch(handoff.snapshot, handoff.reviewIds, undefined, handoff);
      return;
    }
    void beginSinglePaperAcquisition(handoff.snapshot, handoff.candidate, handoff);
  }, [institutionAcquisitionHandoff]);

  async function openReviewBatch(batchId: string, comparison?: { tableId: string; field: string; origin: string }) {
    const owner = literatureLookupSequence.current;
    const pending = singleAcquisitionRef.current;
    if (pending && pending.batchId !== batchId) updateSingleAcquisition({ ...pending, phase: "cancelled", message: "已切换审查批次，本次单篇准备失效。" });
    setImportReviewBusy("正在恢复审查批次...");
    try {
      const batch = await openImportReviewBatch({
        databaseDir: settings.databaseDir,
        projectId: activeProject.id,
        batchId,
      });
      if (owner !== literatureLookupSequence.current || batch.projectId !== activeProject.id || batch.id !== batchId) return;
      if (comparison) setGapReturn(comparison);
      showReviewBatch(batch);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "题录审查批次打开失败。", "error");
    } finally {
      setImportReviewBusy("");
    }
  }

  async function cloneReadOnlyReviewBatch() {
    if (!activeImportReviewBatch
      || (activeImportReviewBatch.status !== "committed" && activeImportReviewBatch.status !== "rolled-back")) return;
    setImportReviewBusy("正在复制为新的审查批次...");
    try {
      const batch = await cloneImportReviewBatch({
        databaseDir: settings.databaseDir,
        projectId: activeProject.id,
        batchId: activeImportReviewBatch.id,
      });
      const pending = singleAcquisitionRef.current;
      if (pending) updateSingleAcquisition({ ...pending, phase: "cancelled", message: "已复制为另一审查批次，本次单篇准备失效。" });
      setActiveImportReviewBatch(batch);
      await refreshImportReviewBatches(batch.id);
      setImportCommitPreview(null);
      setImportCommitStatus(null);
      setImportCommitResult(null);
      setImportRollbackResult(null);
      importCommitClientIdRef.current = null;
      onNotice("已复制为新的可编辑审查批次；原提交与回滚历史保持不变。", "success");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "审查批次复制失败。", "error");
    } finally {
      setImportReviewBusy("");
    }
  }

  async function decideImportCandidate(
    candidate: SideraImportCandidate,
    decision?: SideraImportDecisionKind,
    targetPaperId?: string,
  ) {
    if (!activeImportReviewBatch || !matchesEditableImportReviewStatus(activeImportReviewBatch.status)) return;
    const mergeTarget = decision === "accept-merge"
      ? targetPaperId
        ?? candidate.identityMatches.find((match) => match.preferred)?.paperId
        ?? candidate.identityMatches[0]?.paperId
      : undefined;
    setImportReviewBusy(`正在保存第 ${candidate.rowIndex} 条决定...`);
    try {
      const batch = await saveImportReviewDecision({
        databaseDir: settings.databaseDir,
        projectId: activeProject.id,
        batchId: activeImportReviewBatch.id,
        candidateId: candidate.id,
        decision,
        targetPaperId: mergeTarget,
      });
      setActiveImportReviewBatch(batch);
      setImportCommitPreview(null);
      setImportCommitResult(null);
      setImportRollbackResult(null);
      importCommitClientIdRef.current = null;
      setImportReviewBatches((current) => current.map((item) => (
        item.id === batch.id ? { ...batch, candidates: [] } : item
      )));
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "审查决定保存失败。", "error");
    } finally {
      setImportReviewBusy("");
    }
  }

  async function discardActiveReviewBatch() {
    if (!activeImportReviewBatch || !matchesEditableImportReviewStatus(activeImportReviewBatch.status)) return;
    const confirmed = await confirmDesktopAction(
      `放弃审查批次“${activeImportReviewBatch.fileName}”？这不会修改主论文库。`,
      "放弃题录审查批次",
    );
    if (!confirmed) return;
    setImportReviewBusy("正在放弃审查批次...");
    try {
      await discardImportReviewBatch({
        databaseDir: settings.databaseDir,
        projectId: activeProject.id,
        batchId: activeImportReviewBatch.id,
      });
      const pending = singleAcquisitionRef.current;
      if (pending?.batchId === activeImportReviewBatch.id) updateSingleAcquisition({ ...pending, phase: "cancelled", message: "审查已取消，本次全文准备结束；不会启动下载。" });
      await refreshImportReviewBatches();
      setImportCommitPreview(null);
      setImportCommitStatus(null);
      setImportCommitResult(null);
      setImportRollbackResult(null);
      importCommitClientIdRef.current = null;
      onNotice("审查批次已放弃，主论文库未发生变化。", "success");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "审查批次放弃失败。", "error");
    } finally {
      setImportReviewBusy("");
    }
  }

  async function refreshImportReviewCommitState(
    batchId?: string,
    reportError?: (kind: "status" | "history", message: string) => void,
    isCurrent: () => boolean = () => true,
  ) {
    let statusError: string | undefined;
    let historyError: string | undefined;
    if (batchId) {
      try {
        const status = await getImportReviewCommitStatus({
          databaseDir: settings.databaseDir,
          projectId: activeProject.id,
          batchId,
        });
        if (!isCurrent()) return { statusError, historyError, stale: true };
        setImportCommitStatus(status ?? null);
        setImportCommitReadDiagnostics((current) => ({
          ...current,
          status: { state: "ready" },
        }));
      } catch (error) {
        if (!isCurrent()) return { statusError, historyError, stale: true };
        statusError = error instanceof Error ? error.message : "题录提交状态读取失败。";
        setImportCommitReadDiagnostics((current) => ({
          ...current,
          status: { state: "error", message: statusError },
        }));
        reportError?.("status", "题录提交状态读取失败，请查看读取诊断。");
      }
    } else {
      if (!isCurrent()) return { statusError, historyError, stale: true };
      setImportCommitStatus(null);
      setImportCommitReadDiagnostics((current) => ({
        ...current,
        status: { state: "idle" },
      }));
    }
    if (!isCurrent()) return { statusError, historyError, stale: true };
    try {
      const history = await listImportReviewCommitHistory({
        databaseDir: settings.databaseDir,
        projectId: activeProject.id,
        batchId,
        limit: 50,
      });
      if (!isCurrent()) return { statusError, historyError, stale: true };
      setImportCommitHistory(history);
      setImportCommitReadDiagnostics((current) => ({
        ...current,
        history: { state: "ready" },
      }));
    } catch (error) {
      if (!isCurrent()) return { statusError, historyError, stale: true };
      historyError = error instanceof Error ? error.message : "题录提交历史读取失败。";
      setImportCommitReadDiagnostics((current) => ({
        ...current,
        history: { state: "error", message: historyError },
      }));
      reportError?.("history", "题录提交历史读取失败，请查看读取诊断。");
    }
    return { statusError, historyError, stale: false };
  }

  async function runImportReadFaultFixture(target: SideraImportReadFaultTarget) {
    if (!import.meta.env.DEV || !isDesktopRuntime() || importReviewBusy) return;
    const noticeScopeRevision = onClearNoticeScope("import-review");
    importReviewNoticeRevisionRef.current = noticeScopeRevision;
    const labels: Record<SideraImportReadFaultTarget, string> = {
      "batch-list": "题录审查批次读取失败，请查看读取诊断。",
      "commit-status": "题录提交状态读取失败，请查看读取诊断。",
      "commit-history": "题录提交历史读取失败，请查看读取诊断。",
    };
    const diagnosticKey = target === "batch-list"
      ? "batches"
      : target === "commit-status"
        ? "status"
        : "history";
    setImportReviewBusy("正在运行一次性只读故障夹具…");
    try {
      await armImportReadFaultFixture({
        databaseDir: settings.databaseDir,
        projectId: activeProject.id,
        target,
      });
      if (target === "batch-list") {
        await listImportReviewBatches({
          databaseDir: settings.databaseDir,
          projectId: activeProject.id,
        });
      } else if (target === "commit-status") {
        await getImportReviewCommitStatus({
          databaseDir: settings.databaseDir,
          projectId: activeProject.id,
          batchId: activeImportReviewBatch?.id ?? "fixture-read",
        });
      } else {
        await listImportReviewCommitHistory({
          databaseDir: settings.databaseDir,
          projectId: activeProject.id,
          batchId: activeImportReviewBatch?.id,
          limit: 50,
        });
      }
      throw new Error("SIDERA_IMPORT_READ_FAULT_FIXTURE_NOT_TRIGGERED");
    } catch (error) {
      const message = error instanceof Error ? error.message : "SIDERA_IMPORT_READ_FAULT_FIXTURE_FAILED";
      setImportCommitReadDiagnostics((current) => ({
        ...current,
        [diagnosticKey]: { state: "error", message },
      }));
      onNotice(labels[target], "error", {
        scope: "import-review",
        scopeRevision: noticeScopeRevision,
        dismissAfterMs: 8000,
      });
    } finally {
      await clearImportReadFaultFixture().catch(() => undefined);
      setImportReviewBusy("");
    }
  }

  async function rereadImportReviewState() {
    if (importReviewBusy) return;
    const noticeScopeRevision = onClearNoticeScope("import-review");
    importReviewNoticeRevisionRef.current = noticeScopeRevision;
    setImportReviewBusy("正在重新读取题录状态…");
    try {
      const readErrors = await refreshImportReviewCommitState(activeImportReviewBatch?.id);
      await refreshImportReviewBatches(activeImportReviewBatch?.id);
      setImportCommitReadDiagnostics((current) => ({
        ...current,
        batches: { state: "ready" },
      }));
      if (!readErrors.statusError && !readErrors.historyError) {
        importReviewNoticeRevisionRef.current = onClearNoticeScope("import-review");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "题录状态重新读取失败。";
      setImportCommitReadDiagnostics((current) => ({
        ...current,
        batches: { state: "error", message },
      }));
      onNotice("题录状态重新读取失败，请查看读取诊断。", "error", {
        scope: "import-review",
        scopeRevision: noticeScopeRevision,
        dismissAfterMs: 8000,
      });
    } finally {
      setImportReviewBusy("");
    }
  }

  async function refreshAfterImportMutation(batchId: string) {
    const readErrors = await refreshImportReviewCommitState(batchId);
    const errors = [
      readErrors.statusError ? "题录提交状态刷新失败，请查看读取诊断。" : "",
      readErrors.historyError ? "题录提交历史刷新失败，请查看读取诊断。" : "",
    ].filter(Boolean);
    const refreshSteps = [
      ["审查批次", () => refreshImportReviewBatches(batchId)],
      ["本地文献页", () => loadLibraryPage({ force: true })],
      ["论文库状态", () => onRefresh()],
    ] as const;
    for (const [label, refresh] of refreshSteps) {
      try {
        await refresh();
      } catch (error) {
        errors.push(`${label}刷新失败：${error instanceof Error ? error.message : "未知错误"}`);
      }
    }
    return errors;
  }

  async function prepareActiveImportCommit() {
    if (!activeImportReviewBatch || !matchesEditableImportReviewStatus(activeImportReviewBatch.status)) return;
    setImportReviewBusy("正在核对主论文库 revision、身份匹配与字段变更...");
    try {
      const preview = await prepareImportReviewCommit({
        databaseDir: settings.databaseDir,
        projectId: activeProject.id,
        batchId: activeImportReviewBatch.id,
      });
      setImportCommitPreview(preview);
      importCommitClientIdRef.current = {
        previewId: preview.previewId,
        clientCommitId: globalThis.crypto?.randomUUID?.()
          ?? `commit-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      };
      setImportCommitResult(null);
      setImportRollbackResult(null);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "正式提交预览生成失败。", "error");
    } finally {
      setImportReviewBusy("");
    }
  }

  async function executeActiveImportCommit() {
    if (!activeImportReviewBatch || !importCommitPreview) return;
    if (importCommitPreview.batchId !== activeImportReviewBatch.id) {
      onNotice("提交预览与当前审查批次不一致，请重新生成预览。", "error");
      return;
    }
    const blockingCount = importCommitPreview.counts.unresolvedCount
      + importCommitPreview.items.filter((item) => item.blockingCodes.length > 0).length;
    if (blockingCount > 0) {
      onNotice("当前预览仍有待处理或身份漂移项，不能正式提交。无效候选必须明确跳过。", "error");
      return;
    }
    const single = singleAcquisitionRef.current?.phase === "review"
      && singleAcquisitionRef.current.batchId === activeImportReviewBatch.id ? singleAcquisitionRef.current : null;
    const confirmed = await confirmDesktopAction(
      importCommitPreview.counts.changedCount === 0
        ? "确认关闭这个全跳过审查批次？本次操作不会新增或合并论文，也不会修改主论文库 revision。"
        : single ? `确认将《${single.title}》的已审查题录提交到当前课题？提交后可前往官方来源查看全文。`
          : `确认将 ${importCommitPreview.counts.changedCount} 条已审查决定一次性提交到主论文库？提交后不会自动运行热点建模。`,
      importCommitPreview.counts.changedCount === 0 ? "确认全跳过并关闭批次" : "确认正式提交题录",
    );
    if (!confirmed) return;
    if (single && (singleAcquisitionRef.current?.nonce !== single.nonce
      || !singlePaperAcquisitionCurrent(singleAcquisitionRef.current, acquisitionOriginRef.current))) return;
    setImportReviewBusy(single ? "正在保存这篇论文的审查决定..." : "正在以单一事务写入主论文库...");
    try {
      const clientCommitId = importCommitClientIdRef.current?.previewId === importCommitPreview.previewId
        ? importCommitClientIdRef.current.clientCommitId
        : globalThis.crypto?.randomUUID?.()
          ?? `commit-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      importCommitClientIdRef.current = { previewId: importCommitPreview.previewId, clientCommitId };
      const request = executeImportReviewCommit({
        databaseDir: single?.databaseDir ?? settings.databaseDir,
        projectId: single?.projectId ?? activeProject.id,
        batchId: activeImportReviewBatch.id,
        previewId: importCommitPreview.previewId,
        previewHash: importCommitPreview.previewHash,
        batchVersion: importCommitPreview.batchVersion,
        expectedRevision: importCommitPreview.expectedRevision,
        clientCommitId,
        ...(single ? { singlePaperAcquisition: true } : {}),
      });
      const result = single ? await boundedAcquisitionOperation(request) : await request;
      if (single && (singleAcquisitionRef.current?.nonce !== single.nonce
        || !singlePaperAcquisitionCurrent(singleAcquisitionRef.current, acquisitionOriginRef.current))) return;
      if (single && singleAcquisitionRef.current?.nonce === single.nonce
        && singlePaperAcquisitionCurrent(singleAcquisitionRef.current, acquisitionOriginRef.current)) {
        updateSingleAcquisition(singlePaperReviewCommitted(single, result));
      }
      setImportCommitResult(result);
      if (result.projectId === activeProject.id && result.status === "committed") {
        const sourceCandidates = new Map(activeImportReviewBatch.candidates.map((item) => [item.id, item]));
        const links = result.items.flatMap((item) => {
          const source = sourceCandidates.get(item.candidateId);
          return item.paperId && source && item.action !== "skip"
            ? [{ paperId: item.paperId, doi: source.doi, sourceDatabase: source.sourceDatabase, providerRecordId: source.providerRecordId }] : [];
        });
        if (links.length) void literature.update((current) => linkReviewedLiterature(current, links)).catch(() => {});
      }
      setImportCommitPreview(null);
      importCommitClientIdRef.current = null;
      setImportRollbackResult(null);
      const refreshErrors = await refreshAfterImportMutation(activeImportReviewBatch.id);
      if (refreshErrors.length > 0) {
        onNotice(
          `题录已由主库账本确认提交（revision ${result.beforeRevision} → ${result.afterRevision}）；${refreshErrors.join("；")}`,
          "info",
        );
      } else {
        onNotice(
          result.counts.changedCount === 0
            ? `全跳过审查批次已关闭，主论文库 revision 保持 ${result.afterRevision}。`
            : `题录已提交：新增 ${result.counts.insertCount} 条，合并 ${result.counts.mergeCount} 条，主库 revision ${result.beforeRevision} → ${result.afterRevision}。`,
          "success",
        );
      }
    } catch (error) {
      const failureMessage = error instanceof Error ? error.message : "题录正式提交失败。";
      if (single && (singleAcquisitionRef.current?.nonce !== single.nonce
        || !singlePaperAcquisitionCurrent(singleAcquisitionRef.current, acquisitionOriginRef.current))) return;
      if (single) updateSingleAcquisition({ ...single, phase: "failed", message: `${failureMessage}。如账本已提交，题录仍保留；未取得精确返回身份，本次不继续下载或猜测关联。` });
      if (single) { onNotice(`${failureMessage}；请重新打开审查批次核对提交历史，不自动重试。`, "error"); return; }
      try {
        const reconciled = await getImportReviewCommitStatus({
          databaseDir: settings.databaseDir,
          projectId: activeProject.id,
          batchId: activeImportReviewBatch.id,
        });
        if (reconciled?.batchStatus === "committed" && reconciled.commitId) {
          setImportCommitStatus(reconciled);
          setImportCommitPreview(null);
          setImportCommitResult(null);
          importCommitClientIdRef.current = null;
          const refreshErrors = await refreshAfterImportMutation(activeImportReviewBatch.id);
          onNotice(
            refreshErrors.length === 0
              ? `提交响应异常，但主库账本已确认提交 ${reconciled.commitId}，界面已完成对账。`
              : `主库账本已确认提交 ${reconciled.commitId}；${refreshErrors.join("；")}`,
            refreshErrors.length === 0 ? "success" : "info",
          );
        } else {
          onNotice(failureMessage, "error");
        }
      } catch {
        onNotice(`${failureMessage}；提交状态自动对账也未完成，请重新打开批次核对提交历史。`, "error");
      }
    } finally {
      setImportReviewBusy("");
    }
  }

  async function rollbackImportCommit(entry: SideraImportCommitStatus) {
    if (!entry.commitId || entry.afterRevision === undefined || entry.batchStatus !== "committed") return;
    const confirmed = await confirmDesktopAction(
      "确认整次回滚该提交？若任一论文在提交后又被修改，回滚会整体停止并列出冲突，不会强制覆盖。",
      "确认回滚题录提交",
    );
    if (!confirmed) return;
    setImportReviewBusy("正在校验提交后的论文指纹并准备整次回滚...");
    try {
      const clientRollbackId = importRollbackClientIdsRef.current.get(entry.commitId)
        ?? globalThis.crypto?.randomUUID?.()
        ?? `rollback-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      importRollbackClientIdsRef.current.set(entry.commitId, clientRollbackId);
      const result = await rollbackImportReviewCommit({
        databaseDir: settings.databaseDir,
        projectId: activeProject.id,
        batchId: entry.batchId,
        commitId: entry.commitId,
        expectedRevision: entry.afterRevision,
        clientRollbackId,
      });
      const pending = singleAcquisitionRef.current;
      if (pending?.batchId === entry.batchId && result.status === "rolled-back") updateSingleAcquisition({ ...pending, phase: "cancelled", message: "题录提交已回滚，本次全文准备失效；暂存下载仍保留。" });
      setImportRollbackResult(result);
      if (result.rollbackConflicts.length > 0 || result.status === "blocked") {
        onNotice("回滚被后续修改阻止；主论文库未被强制覆盖，请查看冲突详情。", "error");
        await refreshImportReviewCommitState(entry.batchId);
        return;
      }
      setImportCommitResult(null);
      setImportCommitPreview(null);
      importRollbackClientIdsRef.current.delete(entry.commitId);
      const refreshErrors = await refreshAfterImportMutation(entry.batchId);
      if (refreshErrors.length > 0) {
        onNotice(
          `主库账本已确认整次回滚（新 revision ${result.rollbackRevision ?? "已生成"}）；${refreshErrors.join("；")}`,
          "info",
        );
      } else {
        onNotice(
          `整次提交已回滚：恢复 ${result.restoredCount} 条，删除 ${result.deletedCount} 条；未自动运行热点建模。`,
          "success",
        );
      }
    } catch (error) {
      const failureMessage = error instanceof Error ? error.message : "题录提交回滚失败。";
      try {
        const reconciled = await getImportReviewCommitStatus({
          databaseDir: settings.databaseDir,
          projectId: activeProject.id,
          batchId: entry.batchId,
        });
        if (reconciled?.batchStatus === "rolled-back" || reconciled?.rolledBackAtMs !== undefined) {
          setImportCommitStatus(reconciled ?? null);
          setImportCommitPreview(null);
          setImportCommitResult(null);
          importRollbackClientIdsRef.current.delete(entry.commitId);
          const refreshErrors = await refreshAfterImportMutation(entry.batchId);
          onNotice(
            refreshErrors.length === 0
              ? `回滚响应异常，但主库账本已确认提交 ${entry.commitId} 已回滚，界面已完成对账。`
              : `主库账本已确认提交 ${entry.commitId} 已回滚；${refreshErrors.join("；")}`,
            refreshErrors.length === 0 ? "success" : "info",
          );
        } else {
          onNotice(failureMessage, "error");
        }
      } catch {
        onNotice(`${failureMessage}；回滚状态自动对账也未完成，请重新打开批次核对提交历史。`, "error");
      }
    } finally {
      setImportReviewBusy("");
    }
  }

  async function viewCommittedImportPapers(inputPaperIds: string[]) {
    const paperIds = Array.from(new Set(inputPaperIds.filter(Boolean)));
    if (paperIds.length === 0) {
      onNotice("该提交没有可定位的入库论文；全跳过批次不会产生论文实体。", "info");
      return;
    }

    setImportReviewBusy("正在本地论文库中定位已提交论文...");
    try {
      const rows = await getPapersByIds(settings.databaseDir, activeProject.id, paperIds);
      const firstPaper = rows[0];
      setLibraryQueryDraft(firstPaper?.title ?? "");
      setLibraryQuery(firstPaper?.title ?? "");
      setLibrarySource("all");
      setLibraryField("all");
      setLibraryYear("all");
      setLibrarySort("newest");
      setPage(1);
      setSelectedIds(paperIds);
      setSelectedPapers(rows);
      setPendingFocusPaperId(firstPaper?.id ?? paperIds[0]);
      setWorkspaceTab("library");
      onNotice(
        `已进入本地文献库，并保留 ${paperIds.length} 个已提交论文 ID${firstPaper ? "；当前定位到首条记录" : ""}。`,
        "success",
      );
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "已提交论文定位失败。", "error");
    } finally {
      setImportReviewBusy("");
    }
  }

  async function runSearch() {
    if (!query.trim()) {
      onNotice("请先输入科研主题。");
      return;
    }
    if (sources.length === 0) {
      onNotice("请至少选择一个文献来源。");
      return;
    }

    setBusy("正在检索文献...");
    try {
      const doi = normalizeLiteratureDoi(query);
      let searchQuery = doi ?? query.trim();
      if (!doi && (settings.apiCredentialConfigured || settings.useEnvKey)) {
        searchQuery = await generateBilingualKeyword(query, settings);
      }
      const options: SearchOptions = {
        query: searchQuery,
        sources,
        maxResults,
        startYear: doi ? 1000 : 2020,
        endYear: new Date().getFullYear(),
        cnki: settings.cnki,
      };
      const rows = await searchAcademicSources(options);
      const timestamp = nowIso();
      const savedRows = rows.map((row) => ({ ...row, createdAt: timestamp, updatedAt: timestamp }));
      await upsertPaperLibrary(settings.databaseDir, activeProject.id, savedRows);
      setSearchRows(savedRows);
      setSelectedIds((current) => Array.from(new Set([...current, ...savedRows.map((paper) => paper.id)])));
      await loadLibraryPage({ force: true });
      await onRefresh();
      onNotice(`检索完成：${rows.length} 篇文献已入库。`, "success");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "检索失败。", "error");
    } finally {
      setBusy("");
    }
  }

  async function previewLocalPapers(file?: File) {
    if (!file) return;
    setBusy("正在解析导入文件...");
    try {
      const text = await file.text();
      setImportPreview(analyzePaperImport(file.name, text, []));
      setImportProgress("");
      setImportJob(null);
      onNotice("导入预览已生成，请确认后入库。");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "本地文件解析失败。", "error");
    } finally {
      setBusy("");
      if (importInputRef.current) importInputRef.current.value = "";
    }
  }

  async function startDesktopFileImport() {
    const filePath = await choosePaperImportFile();
    if (!filePath) return;
    setBusy("正在由桌面端分批导入 SQLite...");
    setImportPreview(null);
    setImportProgress("正在启动大文件直导任务...");
    try {
      const started = await startPaperFileImport({ databaseDir: settings.databaseDir, projectId: activeProject.id, filePath });
      desktopImportTaskIdRef.current = started.taskId;
      importControlRef.current = { paused: false, cancelled: false };
      setImportJob({
        status: "running",
        total: 0,
        written: 0,
        inserted: 0,
        updated: 0,
        invalidRows: 0,
        duplicateRows: 0,
        startedAt: performance.now(),
        taskId: started.taskId,
        fileName: started.fileName,
        message: "任务已启动。",
        recovery: importRecoveryGuidance,
      });
    } catch (error) {
      setBusy("");
      setImportProgress("");
      onNotice(error instanceof Error ? error.message : "大文件直导启动失败。", "error");
    }
  }

  async function importDemoPapers() {
    setBusy("正在导入 80 条演示文献...");
    setImportPreview(null);
    setImportProgress("正在定位演示数据...");
    try {
      const filePath = await getDemoPaperSamplePath();
      const started = await startPaperFileImport({ databaseDir: settings.databaseDir, projectId: activeProject.id, filePath });
      desktopImportTaskIdRef.current = started.taskId;
      importControlRef.current = { paused: false, cancelled: false };
      setImportJob({
        status: "running",
        total: 80,
        written: 0,
        inserted: 0,
        updated: 0,
        invalidRows: 0,
        duplicateRows: 0,
        startedAt: performance.now(),
        taskId: started.taskId,
        fileName: started.fileName,
        message: "演示数据导入已启动。",
        recovery: importRecoveryGuidance,
      });
    } catch (error) {
      setBusy("");
      setImportProgress("");
      onNotice(error instanceof Error ? error.message : "演示数据导入启动失败。", "error");
    }
  }

  async function importMysqlPapers() {
    const configured = settings.mysql;
    setBusy("正在从本地 MySQL 分批导入 SQLite...");
    setImportPreview(null);
    setImportProgress("正在启动 MySQL 后台导入任务...");
    try {
      const started = await startMysqlPaperImport({
        databaseDir: settings.databaseDir,
        projectId: activeProject.id,
        workerTempDir: settings.workerTempDir,
        host: configured.host,
        port: configured.port,
        user: configured.user,
        password: undefined,
        database: configured.database,
        batchSize: configured.batchSize,
      });
      desktopImportTaskIdRef.current = started.taskId;
      importControlRef.current = { paused: false, cancelled: false };
      setImportJob({
        status: "running",
        total: 0,
        written: 0,
        inserted: 0,
        updated: 0,
        invalidRows: 0,
        duplicateRows: 0,
        startedAt: performance.now(),
        taskId: started.taskId,
        fileName: started.fileName,
        message: "MySQL 导入任务已启动。",
        recovery: importRecoveryGuidance,
      });
    } catch (error) {
      setBusy("");
      setImportProgress("");
      onNotice(error instanceof Error ? error.message : "MySQL 导入启动失败。", "error");
    }
  }

  async function confirmImport() {
    if (!importPreview) return;
    if (importPreview.validRows.length === 0) {
      onNotice("没有可入库的有效文献。");
      return;
    }
    setBusy("正在分批写入 SQLite 文献库...");
    importControlRef.current = { paused: false, cancelled: false };
    setImportJob({ status: "running", total: importPreview.validRows.length, written: 0, inserted: 0, updated: 0, startedAt: performance.now() });
    try {
      let inserted = 0;
      let updated = 0;
      let written = 0;
      const chunkSize = 1000;
      for (let index = 0; index < importPreview.validRows.length; index += chunkSize) {
        while (importControlRef.current.paused && !importControlRef.current.cancelled) {
          setImportJob((current) => current ? { ...current, status: "paused" } : current);
          setImportProgress(`已暂停：${written} / ${importPreview.validRows.length}`);
          await sleep(200);
        }
        if (importControlRef.current.cancelled) {
          const summary = `导入已取消：已写入 ${written} / ${importPreview.validRows.length}，新增 ${inserted}，更新 ${updated}。`;
          setImportJob((current) => current ? { ...current, status: "cancelled", written, inserted, updated } : current);
          setImportProgress(summary);
          await loadLibraryPage({ force: true });
          await onRefresh();
          onNotice(summary);
          return;
        }
        setImportJob((current) => current ? { ...current, status: "running" } : current);
        const chunk = importPreview.validRows.slice(index, index + chunkSize);
        const result = await upsertPaperLibrary(settings.databaseDir, activeProject.id, chunk);
        inserted += result.inserted;
        updated += result.updated;
        written = Math.min(index + chunk.length, importPreview.validRows.length);
        setImportProgress(`已写入 ${written} / ${importPreview.validRows.length}，新增 ${inserted}，更新 ${updated}`);
        setImportJob((current) => current ? { ...current, status: "running", written, inserted, updated } : current);
        await sleep(0);
      }
      await loadLibraryPage({ force: true });
      await onRefresh();
      onNotice(`导入完成：新增 ${inserted} 篇，更新 ${updated} 篇，文件内重复 ${importPreview.duplicateRows.length} 篇，无效 ${importPreview.invalidRows.length} 行。`);
      setImportJob((current) => current ? { ...current, status: "done", written: importPreview.validRows.length, inserted, updated } : current);
      setImportPreview(null);
      setImportProgress("");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "导入入库失败。", "error");
    } finally {
      setBusy("");
    }
  }

  function pauseImport() {
    if (importJob?.taskId) void controlPaperFileImport(importJob.taskId, "pause");
    importControlRef.current.paused = true;
    setImportJob((current) => current ? { ...current, status: "paused" } : current);
  }

  function resumeImport() {
    if (importJob?.taskId) void controlPaperFileImport(importJob.taskId, "resume");
    importControlRef.current.paused = false;
    setImportJob((current) => current ? { ...current, status: "running" } : current);
  }

  function cancelImport() {
    if (importJob?.taskId) void controlPaperFileImport(importJob.taskId, "cancel");
    importControlRef.current.cancelled = true;
    importControlRef.current.paused = false;
    setImportJob((current) => current ? { ...current, status: "cancelled" } : current);
  }

  function closeImportPreview() {
    if (importJob?.status === "running" || importJob?.status === "paused") {
      cancelImport();
      return;
    }
    setImportPreview(null);
    setImportProgress("");
    setImportJob(null);
  }

  async function deleteSelected() {
    if (selectedIds.length === 0) return;
    setBusy("正在删除选中文献...");
    try {
      const count = await deletePapersFromLibrary(settings.databaseDir, activeProject.id, selectedIds);
      setSelectedIds([]);
      await loadLibraryPage({ force: true });
      await onRefresh();
      onNotice(`已删除 ${count} 篇文献。`);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "删除失败。", "error");
    } finally {
      setBusy("");
    }
  }

  async function runReport(mode: Extract<ResearchReport["mode"], "simple" | "deep">) {
    if (reportPapers.length === 0) {
      onNotice("没有可用于综述的文献。");
      return;
    }
    const started = performance.now();
    const rawInput = JSON.stringify({ topic: query, mode, discipline, options: reportOptions, paperIds: reportPapers.map((paper) => paper.id) }, null, 2);
    setBusy(mode === "deep" ? "正在生成深版综述..." : "正在生成简版综述...");
    try {
      const generated = await generateResearchReport({ topic: query, papers: reportPapers, mode, discipline, settings, options: reportOptions });
      const reviewGate = reportReviewGate(generated.content, reportPapers);
      const { report: saved } = await saveReportWithTaskLog({
        topic: query, mode, discipline, content: generated.content,
        paperIds: reportPapers.map((paper) => paper.id), metrics: generated.metrics,
        evidenceProfile: generated.evidenceProfile, ...reviewGate,
      }, {
        stage: "review", title: "AI 综述生成", status: "done",
        inputSummary: `${query} / ${mode} / ${reportPapers.length} 篇文献`,
        outputSummary: reviewGate.reviewStatus === "needs-review" ? "报告已保存为待复核草稿。" : `已生成并保存报告：${query}`,
        rawInput, rawOutput: generated.content, durationMs: Math.round(performance.now() - started),
      });
      setCurrentReport(saved);
      await onRefresh();
      onNotice(reviewGate.reviewStatus === "needs-review" ? "综述风险较高，已保存为待复核草稿并禁止正式导出。" : "综述已保存到报告库。");
    } catch (error) {
      const message = error instanceof Error ? error.message : "报告生成失败。";
      await saveTaskLog({
        stage: "review",
        title: "AI 综述生成",
        status: "failed",
        inputSummary: `${query} / ${mode} / ${reportPapers.length} 篇文献`,
        outputSummary: "",
        rawInput,
        error: message,
        durationMs: Math.round(performance.now() - started),
      });
      await onRefresh();
      onNotice(error instanceof Error ? error.message : "报告生成失败。", "error");
    } finally {
      setBusy("");
    }
  }

  async function runRevision() {
    if (!currentReport) return;
    setBusy("正在修订综述...");
    try {
      const generated = await reviseResearchReport({
        topic: currentReport.topic,
        papers: reportPapers,
        originalReport: currentReport.content,
        feedback: "强化证据比较、局限性和未来路线，保留真实引用编号。",
        discipline,
        settings,
      });
      const saved = await saveReport({
        topic: currentReport.topic,
        mode: "revised",
        discipline,
        content: generated.content,
        paperIds: reportPapers.map((paper) => paper.id),
        metrics: generated.metrics,
        evidenceProfile: generated.evidenceProfile,
        ...reportReviewGate(generated.content, reportPapers),
      });
      setCurrentReport(saved);
      await onRefresh();
      onNotice("修订版已保存。");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "修订失败。", "error");
    } finally {
      setBusy("");
    }
  }

  function toggleSelected(id: string) {
    setSelectedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function applyPaperSelection(id: string, exact?: Paper) {
    setMaterialForCell((current) => current?.paperId === id ? current : undefined);
    setMaterialVisit(current => current?.paperId === id ? current : undefined);
    setReadingSource(current => current?.paperId === id ? current : undefined);
    setPendingFocusPaperId("");
    setLocatedPaper(exact ? { scope: literatureScopeKey, paper: exact } : null);
    setSelectedPaperId(id);
    if (exact) requestAnimationFrame(() => paperDetailScrollRef.current?.scrollIntoView({ block: "nearest" }));
  }

  function requestPaperSelection(id: string, exact?: Paper) {
    literatureLookupSequence.current += 1;
    if (!id || (id === selectedPaper?.id && !exact)) return;
    if (id === selectedPaper?.id) {
      paperDetailScrollRef.current?.scrollIntoView({ block: "nearest" });
      return;
    }
    pendingLocatedPaper.current = exact;
    if (paperDetailEditorRef.current?.dirty) {
      setPendingPaperSelectionId(id);
      return;
    }
    applyPaperSelection(id, exact);
  }

  function cancelPendingPaperSelection() {
    setReadingSource(current => current?.paperId === pendingPaperSelectionId ? undefined : current);
    setMaterialVisit(current => current?.paperId === pendingPaperSelectionId ? undefined : current);
    if (pendingPaperSave) return;
    setMaterialForCell((current) => current?.paperId === pendingPaperSelectionId ? undefined : current);
    pendingLocatedPaper.current = undefined;
    setPendingPaperSelectionId("");
  }

  async function saveAndSelectPendingPaper() {
    const nextPaperId = pendingPaperSelectionId;
    if (!nextPaperId || pendingPaperSave) return;
    setPendingPaperSave(true);
    try {
      const saved = await paperDetailEditorRef.current?.save();
      if (!saved) return;
      setPendingPaperSelectionId("");
      applyPaperSelection(nextPaperId, pendingLocatedPaper.current);
      pendingLocatedPaper.current = undefined;
    } finally {
      setPendingPaperSave(false);
    }
  }

  function discardAndSelectPendingPaper() {
    const nextPaperId = pendingPaperSelectionId;
    if (!nextPaperId || pendingPaperSave) return;
    paperDetailEditorRef.current?.discard();
    setPendingPaperSelectionId("");
    applyPaperSelection(nextPaperId, pendingLocatedPaper.current);
    pendingLocatedPaper.current = undefined;
  }

  function selectCurrentPage() {
    setSelectedIds((current) => Array.from(new Set([...current, ...visibleLibraryPapers.map((paper) => paper.id)])));
  }

  function deselectCurrentPage() {
    const visibleIds = new Set(visibleLibraryPapers.map((paper) => paper.id));
    setSelectedIds((current) => current.filter((id) => !visibleIds.has(id)));
  }

  function clearLibraryFilters() {
    setLibraryQueryDraft("");
    setLibraryQuery("");
    setLibrarySource("all");
    setLibraryField("all");
    setLibraryYear("all");
    setLibrarySort("newest");
    setPage(1);
  }

  function jumpToLibraryPage() {
    const nextPage = clamp(Number(pageJump) || 1, 1, pageCount);
    setPage(nextPage);
    setPageJump(String(nextPage));
  }

  function runTerminalImportAction() {
    if (terminalImportActive) {
      onNotice("大文件直导任务正在进行，可在下方进度卡片中暂停、继续或取消。");
      return;
    }
    if (currentLibraryRows >= terminalTargetRows) {
      onNavigate("pipeline");
      return;
    }
    void startDesktopFileImport();
  }

  function trackLibraryPaper(paper: Paper, hasDocument?: boolean) {
    void literature.update((current) => recordLocalLiterature(current, paper, hasDocument))
      .then(() => onNotice("已保存到当前课题文献记录。", "success")).catch(() => {});
  }

  async function queueLocalPapers(records: { paper: Paper; hasDocument?: boolean }[], signal?: AbortSignal) {
    let result: ReturnType<typeof addLocalPapersToReadingList>["receipt"] | undefined;
    await literature.update(current => {
      signal?.throwIfAborted();
      const { data, receipt } = addLocalPapersToReadingList(current, records);
      result = receipt;
      return data;
    });
    if (!result) throw Error("未取得待读清单的保存结果，请重新打开课题清单核对。");
    return result;
  }

  async function queueLibrarySelection() {
    if (queueRequest.current || !selectedIds.length || !literature.data) return;
    const request = new AbortController();
    queueRequest.current = request; setAddingToList(true);
    try {
      const records = await loadReadingListPapers(settings.databaseDir, activeProject.id, selectedIds, request.signal);
      const receipt = await queueLocalPapers(records, request.signal);
      if (!request.signal.aborted) setLibraryQueueReceipt({ scope: literatureScopeKey, ids: selectedIds, ...receipt });
    } catch (failure) {
      if (!request.signal.aborted) onNotice(failure instanceof Error ? failure.message : String(failure), "error");
    } finally {
      if (queueRequest.current === request) { queueRequest.current = null; setAddingToList(false); }
    }
  }

  function updateTrackedDocument(paperId: string, snapshot: SideraPaperDocumentSnapshot) {
    if (snapshot.paperId !== paperId || snapshot.projectId !== activeProject.id
      || !literature.data?.candidates.some((item) => candidateLocalIds(item).includes(paperId))) return;
    const files = paperReadingVersions(snapshot).map(v => ({ id: v.id, label: v.originalFileName || v.id }));
    void literature.update(current => updateLocalReadingFiles(current, paperId, files)).catch(() => {});
  }

  async function saveInstitutionCandidates(snapshot: SideraResearchSearchSnapshot, ids: string[], onlineOnly = false) {
    const selected = snapshot.candidates.filter((candidate) => ids.includes(candidate.id));
    let onlineReading: LiteratureOrigin["onlineReading"];
    if (onlineOnly) {
      if (ids.length !== 1 || selected.length !== 1) return;
      try {
        const route = await getInstitutionReadingRoute(snapshot.taskId, snapshot.epoch, selected[0].id);
        onlineReading = { checkedAt: Date.now(), route };
      } catch {
        onNotice("原始记录已失效，请重新检索并核对这篇文献。", "error");
        return;
      }
    }
    await literature.update(current => saveInstitutionSelection(current, snapshot, ids, { onlineReading }).data)
      .then(() => onNotice(onlineOnly ? "已将官网阅读入口保存到课题清单。" : selected.length ? `已保存 ${selected.length} 篇候选及检索条件。` : "已保存检索条件。", "success")).catch(() => {});
  }

  async function finishOnlineReading(pending: SinglePaperAcquisition) {
    const { paperId, sourceRecordId } = pending;
    const isCurrent = () => singleAcquisitionRef.current?.nonce === pending.nonce
      && singlePaperAcquisitionCurrent(singleAcquisitionRef.current, acquisitionOriginRef.current);
    if (!paperId || !sourceRecordId || !isCurrent()) return;
    const checkedAt = Date.now();
    const record = institutionLiteratureRecord(pending.candidate, pending.searchId, { checkedAt, paperId, sourceRecordId }, pending.generation);
    await literature.update((current) => isCurrent() ? { ...current,
      candidates: upsertLiteratureCandidate(current.candidates, { ...record, paperId }, undefined, checkedAt),
    } : current);
    if (!isCurrent()) return;
    singleAcquisitionRef.current = null;
    setSingleAcquisition(null);
    setWorkspaceTab("library");
    onNotice("已保存官网阅读入口，可继续筛读这篇论文。", "success");
    await openLiteratureRecord(paperId);
  }

  async function openComparisonMaterial(table: LiteratureComparison, paperId: string, field: string, versionId?: string) {
    const column = table.papers.find((p) => p.id === paperId);
    if (!column || comparisonReaderRequest.current) return;
    const request = new AbortController();
    comparisonReaderRequest.current = request;
    try {
      const [files, papers] = await Promise.all([
        getPaperDocumentSnapshot({ databaseDir: settings.databaseDir, projectId: activeProject.id, paperId }),
        getPapersByIds(settings.databaseDir, activeProject.id, [paperId]),
      ]);
      if (request.signal.aborted) return;
      const paper = papers.find((p) => p.id === paperId && p.projectId === activeProject.id);
      if (!paper || files.projectId !== activeProject.id || files.paperId !== paper.id) {
        throw Error("当前课题找不到这个比较项的题录。");
      }
      const reviewedSources = column.discoverySources?.flatMap((source) =>
        source.field === field && source.review ? [source.review.sourceRecordId] : []);
      const target: ComparisonCellReading = { tableId: table.id, paperId, field, sourceIds: [...new Set(reviewedSources)] };
      const version = versionId ? files.versions.find((file) => file.id === versionId) : paperReadingVersions(files)[0];
      if (versionId && !version) throw Error("所选 PDF 版本已移出这篇论文，请重新选择版本。");
      if (version) {
        setDocumentReaderTarget({ paperId, versionId: version.id, title: paper.title, comparisonCell: target });
      } else {
        setMaterialForCell(target);
        setWorkspaceTab("library");
        selectLocatedPaper.current(paperId, paper);
      }
    } catch (error) {
      if (!request.signal.aborted) onNotice(error instanceof Error ? error.message : String(error), "error");
    } finally {
      if (comparisonReaderRequest.current === request) comparisonReaderRequest.current = null;
    }
  }

  async function openComparisonReader(source?: { table: LiteratureComparison; field: string; origin: string; evidence: ComparisonEvidence[]; exactPair?: boolean },
    discovery?: { papers: LiteratureComparison["papers"]; view: DiscoverySelectionReturn }) {
    if ((!source && !discovery && !comparisonPairKey) || comparisonReaderRequest.current) return;
    const request = new AbortController();
    comparisonReaderRequest.current = request;
    setOpeningPair(true);
    try {
      const papers = source?.exactPair ? source.evidence.flatMap((ref) => source.table.papers.filter((paper) => paper.id === ref.paperId))
        : source?.table.papers ?? discovery?.papers ?? reportPapers;
      const anchors = new Map(source?.evidence.map((item) => [item.paperId, item.anchor]));
      const ready: ComparisonReadingSession["documents"] = [];
      const missing: string[] = [], failed: string[] = [];
      for (let start = 0; start < papers.length && !request.signal.aborted; start += 6) {
        const batch = papers.slice(start, start + 6);
        const results = await Promise.allSettled(batch.map(async (paper) => {
          const initialEvidenceAnchor = anchors.get(paper.id);
          if (initialEvidenceAnchor) return { paperId: paper.id, title: paper.title, versionId: initialEvidenceAnchor.documentVersionId, initialEvidenceAnchor };
          const version = await loadProjectReadingFile({ databaseDir: settings.databaseDir, projectId: activeProject.id },
            paper.id, literature, { resume: !source, signal: request.signal });
          return version ? { paperId: paper.id, title: paper.title, versionId: version.id } : undefined;
        }));
        results.forEach((result, index) => {
          if (result.status === "rejected") failed.push(batch[index].title);
          else if (!result.value) missing.push(batch[index].title);
          else ready.push(result.value);
        });
      }
      if (request.signal.aborted) return;
      const unavailable = [missing.length ? `尚未关联 PDF：${missing.join("、")}` : "", failed.length ? `未能读取版本：${failed.join("、")}` : ""].filter(Boolean).join("。");
      if (discovery && unavailable) {
        onNotice(`${unavailable}。可以调整勾选后再对读。`, failed.length ? "error" : "info");
        return;
      }
      if (ready.length < 2) {
        onNotice(`对读需要两篇可打开的 PDF。${unavailable}`, failed.length ? "error" : "info");
        return;
      }
      if (unavailable) onNotice(unavailable, "info");
      ready.sort((a, b) => Number(anchors.has(b.paperId)) - Number(anchors.has(a.paperId)));
      setComparisonReader({ documents: ready, papers: papers.map(({ id, title, doi }) => ({ id, title, doi })),
        tableId: discovery ? undefined : source?.table.id || currentTableId, field: source?.field, origin: source?.origin, discovery: discovery?.view });
    } catch (failure) {
      if (!request.signal.aborted) onNotice(failure instanceof Error ? failure.message : String(failure), "error");
    } finally {
      if (comparisonReaderRequest.current === request) {
        comparisonReaderRequest.current = null;
        setOpeningPair(false);
      }
    }
  }

  async function collectResearchEvidence(target: Pick<DocumentEvidenceFocusIntent, "paperId" | "versionId" | "materialId" | "questionId" | "versionEvidence">,
    evidence: DocumentSavedEvidence) {
    const review = target.versionEvidence;
    if (evidence.status !== "active" || evidence.projectId !== activeProject.id || evidence.paperId !== target.paperId
      || evidence.documentVersionId !== evidence.anchor.documentVersionId || evidence.documentSha256 !== evidence.anchor.documentSha256
      || (review && target.versionId !== evidence.documentVersionId)) throw Error("原文与当前课题、论文或文件版本不匹配。");
    const records = await getPapersByIds(settings.databaseDir, activeProject.id, [evidence.paperId]);
    const paper = records.find(row => row.id === evidence.paperId && (!row.projectId || row.projectId === activeProject.id));
    if (!paper) throw Error("本地题录已变化，请重新打开这篇论文。");
    const ref = { id: evidence.id, paperId: paper.id, title: paper.title, doi: paper.doi, anchor: evidence.anchor };
    await literature.update(current => {
      if (review) return addReviewedVersionEvidence(current, review, review.originalKey, target.versionId, ref);
      if (!target.questionId) throw Error("请重新打开要补充依据的课题问题。");
      return target.materialId ? attachAdoptedQuestionEvidence(current, target.questionId, target.materialId, ref)
        : attachQuestionEvidence(current, target.questionId, ref);
    });
    onNotice(`已关联到${review?.container === "group" ? "证据组" : "课题问题"} · ${paper.title}第 ${ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页`, "success");
  }

  if (externalReaderTarget?.companion && externalReaderTarget.materialId && readerQuestion) {
    const target = externalReaderTarget;
    const fromReport = target.returnView === "reports";
    return <QuestionReadingWorkspace key={target.timestamp}
      documents={[{ paperId: target.paperId, title: target.title, materialId: externalReaderTarget.materialId, versionId: target.versionId, anchor: target.anchor }, externalReaderTarget.companion]}
      question={readerQuestion.text} backLabel={fromReport ? "返回报告中的问题" : "返回待补问题"}
      databaseDir={settings.databaseDir} projectId={activeProject.id} translation={translationConfig}
      readingMarks={literature.data?.readingMarks} onSaveReadingMarks={literature.data ? saveReadingMarks : undefined}
      service={documentReaderComposition.service} pdfAdapter={documentReaderComposition.pdfAdapter} onNotice={onNotice}
      renderTableExcerpt={readerTableExcerpt()} onRemember={rememberLiteratureReading} onAdd={(doc, evidence) => collectResearchEvidence({ ...doc, questionId: readerQuestion.id }, evidence)}
      onBack={() => {
        onClearDocumentEvidenceFocus(fromReport ? "reports" : undefined);
        if (!fromReport) onOverviewQuestion(readerQuestion.id);
      }} />;
  }

  if (readerTarget) {
    const returnVersionId = readerTarget.versionId;
    const editionPair = externalReaderTarget?.editionPair;
    const sectionJump = editionPair && editionJump?.visit === externalReaderTarget.timestamp ? editionJump?.jump : undefined;
    const readingFromBrowse = !editionPair && !externalReaderTarget?.translationJobId && !externalReaderTarget?.translationRequest
      && browseReading?.paperId === readerTarget.paperId ? browseReading : undefined;
    const cell = externalReaderTarget ? editionPair?.cell : documentReaderTarget?.comparisonCell;
    const cellTable = cell && (literature.drafts.rows.get(cell.tableId)?.comparison ?? literature.data?.comparisons.find(t => t.id === cell.tableId));
    const writing = !externalReaderTarget ? documentReaderTarget?.writing : undefined;
    const fromGroup = !externalReaderTarget ? documentReaderTarget?.evidenceGroupId : undefined;
    const fromFolder = !externalReaderTarget && Boolean(folderReturn);
    const editionBack = externalReaderTarget?.trackingOrigin ? "返回补查记录" : "返回这条新版复核";
    const reportBack = externalReaderTarget?.returnView === "reports"
      ? (readerQuestion ? "返回报告中的问题" : "返回报告")
      : readerQuestion ? "返回待补问题" : undefined;
    const translationBack = externalReaderTarget?.translationRequest ? "返回研究 Agent" : externalReaderTarget?.translationJobId && (externalReaderTarget.returnView === "logs"
      ? "返回任务日志" : externalReaderTarget.returnView === "pipeline" ? "返回分析流水线" : "返回课题总览");
    const reader = (
      <DocumentReaderShell
        key={JSON.stringify([literatureScopeKey, readerTarget.paperId, readerTarget.versionId, documentEvidenceFocusIntent?.timestamp])}
        onIndexActivityChange={onDocumentIndexActivityChange}
        databaseDir={settings.databaseDir}
        projectId={activeProject.id}
        paperId={readerTarget.paperId}
        versionId={readerTarget.versionId}
        editionRole={editionPair ? "revised" : undefined}
        sectionJump={sectionJump}
        evidenceSheetId={editionPair ? "revision-new-evidence" : undefined}
        title={readerTarget.title}
        initialEvidenceAnchor={readerTarget.initialEvidenceAnchor}
        initialReaderState={readerTarget.initialReaderState}
        initialPage={readerTarget.startPage}
        initialTranslationJobId={externalReaderTarget?.prepareOnly ? undefined : externalReaderTarget?.translationJobId}
        initialTranslation={externalReaderTarget?.translationRequest}
        renderTableExcerpt={readerTableExcerpt(cell?.tableId, cell?.field)}
        prepareNativeTextOnOpen={Boolean(cell || versionEvidence || readerQuestion)}
        backLabel={editionPair ? editionBack : fromFolder ? "返回 PDF 匹配" : readingFromBrowse ? browseReturnLabel[readingFromBrowse.view] : fromGroup ? "返回课题证据组" : cell ? "返回原比较项" : externalReaderTarget?.trackingOrigin ? "返回补查记录" : readerTarget.readingListId ?
          externalReaderTarget?.returnView === "dashboard" ? "返回课题总览" : documentReaderTarget?.readingListFilter === "reading-list" ? "返回课题待读" : "返回课题清单"
          : !externalReaderTarget && documentReaderTarget?.discovery ? "返回检索结果"
          : writing ? "返回写作段落" : !externalReaderTarget && documentReaderTarget?.comparisonOrigin ? "返回原比较项" : translationBack || reportBack}
        evidenceDestination={cell ? { label: `补到「${cell.field}」`, title: `将所选原文加入「${cell.field}」`,
          context: `比较项 · ${cell.field} · ${readerTarget.title}`, add: async (evidence) => {
            if (evidence.paperId !== cell.paperId) throw Error("所选原文与这个比较项的论文不符。");
            await saveComparisonExcerpt(literature, cellTable, cell.field, activeProject.id, evidence,
              editionPair && { original: editionPair.original, versionId: readerTarget.versionId });
            onNotice(`第 ${evidence.anchor.pageLabel || evidence.anchor.pageIndex + 1} 页原文已加入「${cell.field}」。`, "success");
          } } : versionEvidence || readerQuestion ? {
          label: versionEvidence ? `补充到${versionEvidence.container === "group" ? "证据组" : "课题问题"}` : "用作问题依据",
          title: `保存到「${versionEvidence?.label ?? readerQuestion?.text}」`,
          context: versionEvidence ? `新版补证 · ${versionEvidence.label}` : `待补问题 · ${readerQuestion?.text}`,
          add: evidence => collectResearchEvidence({ ...readerTarget, versionEvidence }, evidence) } : undefined}
        onReaderStateSaved={(state) => rememberLiteratureReading(readerTarget, state)}
        readingMarks={literature.data?.readingMarks} onSaveReadingMarks={literature.data ? saveReadingMarks : undefined}
        translation={translationConfig}
        service={documentReaderComposition.service}
        pdfAdapter={documentReaderComposition.pdfAdapter}
        onNotice={onNotice}
        onBack={() => {
          setDocumentReaderTarget(null);
          if (editionPair) { onClearDocumentEvidenceFocus("dashboard"); return; }
          if (fromFolder) { setWorkspaceTab("ingest"); return; }
          if (readingFromBrowse) { onReturnFromBrowseReading(); return; }
          if (fromGroup) {
            setEvidenceGroupFocus(fromGroup);
            const search = documentReaderTarget?.evidenceGroupSearch;
            setGroupSearchReturn(search ? { libraryKey: literatureScopeKey, groupId: fromGroup, search } : undefined);
            return;
          }
          if (cell) { returnToMaterialCell(cell); return; }
          if (!externalReaderTarget && documentReaderTarget?.discovery) {
            setDiscoveryReturn(documentReaderTarget.discovery); setWorkspaceTab("ingest"); return;
          }
          if (!externalReaderTarget && documentReaderTarget?.readingListId) {
            setWorkspaceTab("library", { candidateId: documentReaderTarget.readingListId, filter: documentReaderTarget.readingListFilter, usage: documentReaderTarget.usage }); return;
          }
          const returnView = documentEvidenceFocusIntent?.returnView;
          if (readerQuestion && returnView !== "reports") {
            onClearDocumentEvidenceFocus(); onOverviewQuestion(readerQuestion.id); return;
          }
          onClearDocumentEvidenceFocus(returnView);
          if (returnView && returnView !== "search") return;
          if (!externalReaderTarget && documentReaderTarget?.comparisonOrigin) {
            setWritingSearchReturn(writing?.search ? { origin: documentReaderTarget.comparisonOrigin, search: writing.search } : undefined);
            setComparisonReturnOrigin(documentReaderTarget.comparisonOrigin);
            return;
          }
          requestAnimationFrame(() => {
            const trigger = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-document-reader-version]"))
              .find((button) => button.dataset.documentReaderVersion === returnVersionId);
            trigger?.focus();
          });
        }}
        agentConversationTurns={agentConversationTurns}
        agentGenerating={agentGenerating}
        agentError={agentError}
        onAskEvidence={onAskEvidence}
        onStopEvidenceAnswer={onStopEvidenceAnswer}
      />
    );
    if (!editionPair) return reader;
    const currentCell = cell && cellTable?.rows[cell.paperId]?.[cell.field];
    const revisedCount = currentCell?.evidence.filter(ref => ref.paperId === readerTarget.paperId
      && ref.anchor.documentVersionId === readerTarget.versionId).length ?? 0;
    return <section className="project-literature-dual-reader" aria-label="新旧全文对照">
      <header className="project-literature-dual-reader__toolbar flex flex-wrap items-center gap-3">
        <h1>新旧全文对照</h1>
        {cell && cellTable ? <>
          <span className="max-w-sm truncate" title={cellTable.question}>{cellTable.question} · {cell.field}</span>
          <span className="max-w-sm truncate" title={currentCell?.conditions}>
            {[currentCell?.value, currentCell?.unit, currentCell?.conditions].filter(v => v?.trim()).join(" · ")}
          </span>
          <span role="status">新版已补 {revisedCount} 条</span>
          <button type="button" className="secondary-action" onClick={() => {
            onClearDocumentEvidenceFocus(); returnToMaterialCell(cell);
          }}>打开原比较项</button>
        </> : <span>{versionEvidence?.label}</span>}
        <SectionAlignment onJump={jump => setEditionJump({ visit: externalReaderTarget.timestamp, jump })} />
        <button type="button" className="secondary-action" onClick={() => onClearDocumentEvidenceFocus("dashboard")}>{editionBack}</button>
      </header>
      <DocumentReaderShell key={JSON.stringify([literatureScopeKey, readerTarget.paperId, editionPair.original.documentVersionId, documentEvidenceFocusIntent?.timestamp])}
        databaseDir={settings.databaseDir} projectId={activeProject.id} paperId={readerTarget.paperId}
        versionId={editionPair.original.documentVersionId} title={readerTarget.title} initialEvidenceAnchor={editionPair.original}
        editionRole="original" sectionJump={sectionJump} evidenceSheetId="revision-original-evidence" backLabel={editionBack} renderTableExcerpt={readerTableExcerpt()}
        readingMarks={literature.data?.readingMarks} onSaveReadingMarks={literature.data ? saveReadingMarks : undefined}
        service={documentReaderComposition.service} pdfAdapter={documentReaderComposition.pdfAdapter} translation={translationConfig}
        onBack={() => onClearDocumentEvidenceFocus("dashboard")} onNotice={onNotice} />
      {reader}
    </section>;
  }

  if (comparisonReader) return <ComparisonReadingWorkspace session={comparisonReader} literature={literature} renderTableExcerptForField={readerTableExcerpt}
    databaseDir={settings.databaseDir} projectId={activeProject.id} translation={translationConfig}
    readingMarks={literature.data?.readingMarks} onSaveReadingMarks={literature.data ? saveReadingMarks : undefined}
    service={documentReaderComposition.service} pdfAdapter={documentReaderComposition.pdfAdapter} onNotice={onNotice}
    onReturnToGalaxy={!folderReturn && searchFocusIntent?.returnToGalaxy && searchFocusIntent.literatureScopeKey === literatureScopeKey ? () => onNavigate("galaxy") : undefined}
    returnToSource={comparisonReader.discovery ? { label: "返回检索结果", open: () => {
      setDiscoveryReturn(comparisonReader.discovery); setWorkspaceTab("ingest"); setComparisonReader(null);
    } } : folderReturn ? { label: "返回 PDF 匹配", open: () => { setWorkspaceTab("ingest"); setComparisonReader(null); } } : undefined}
    onOpenGroup={(groupId) => {
      setFolderReturn(undefined); setWorkspaceTab("analysis"); setEvidenceGroupFocus(groupId); setComparisonReader(null);
    }}
    onReturn={(id, origin) => {
      setFolderReturn(undefined); setWorkspaceTab("analysis"); setEvidenceGroupFocus("");
      if (id) setLocalComparisonId(id);
      setComparisonReturnOrigin(origin ?? ""); setComparisonReader(null);
    }} />;

  return (
    <div ref={literaturePageRef} className={`page-grid literature-workspace-page ${activeWorkspaceTab === "library" ? "literature-workspace-library" : ""} ${activeWorkspaceTab === "institution" ? "literature-workspace-institution" : ""}`}>
      {localPdfReview?.scope === literatureScopeKey && (localPdfReview.acquisitionNonce === undefined
        || (singleAcquisition?.nonce === localPdfReview.acquisitionNonce && singlePaperAcquisitionCurrent(singleAcquisition, acquisitionOrigin)))
        && <LocalPaperPdfReview databaseDir={settings.databaseDir} projectId={activeProject.id}
        paper={localPdfReview.paper} filePath={localPdfReview.filePath} initialTargetId={localPdfReview.targetId} expectedSha256={localPdfReview.expectedSha256}
        validate={documentReaderComposition.validateStagedPdf}
        onClose={() => setLocalPdfReview(null)} onAttached={finishLocalPdfReview}
        onQueue={literature.data ? async (paper, hasDocument) => (await queueLocalPapers([{ paper, hasDocument }])).message : undefined}
        onRecord={() => { void loadLibraryPage({ force: true }).catch(() => {}); void onRefresh().catch(() => {}); }} />}
      <header className="page-header">
        <div>
          <p className="eyebrow">文献中心</p>
          <h1>文献工作台</h1>
          <p className="page-subtitle">管理本地文献、完成检索导入，并将选中证据生成研究报告。</p>
        </div>
        {browseReading && <button className="secondary-action" onClick={onReturnFromBrowseReading}>{browseReturnLabel[browseReading.view]}</button>}
        {searchFocusIntent?.literatureScopeKey === literatureScopeKey && searchFocusIntent.trackingCandidateOrigin &&
          <button type="button" className="secondary-action" onClick={() => onReturnToTrackedCandidate(searchFocusIntent.trackingCandidateOrigin!)}>返回本次补查</button>}
        {searchFocusIntent?.literatureScopeKey === literatureScopeKey && searchFocusIntent.returnToOnlineLibrary &&
          <button type="button" className="secondary-action" onClick={() => onNavigate("agent")}>返回在线图书馆</button>}
        {searchFocusIntent?.literatureScopeKey === literatureScopeKey && searchFocusIntent.hotspotRun &&
          <button type="button" className="secondary-action" onClick={() => onHotspotRun(searchFocusIntent.hotspotRun!)}>返回本次热点更新</button>}
        {!browseReading && searchFocusIntent?.returnToGalaxy && searchFocusIntent.literatureScopeKey === literatureScopeKey &&
          <button className="secondary-action" onClick={() => onNavigate("galaxy")}>返回科研星图</button>}
      </header>

      <nav className="literature-tabs" aria-label="文献工作台任务">
        {([
          ["library", "本地文献库"],
          ["institution", "机构资源"],
          ["ingest", "检索与导入"],
          ["analysis", "批量分析"],
        ] as Array<[LiteratureWorkspaceTab, string]>).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={`literature-tab ${activeWorkspaceTab === value ? "literature-tab-active" : ""}`}
            aria-pressed={activeWorkspaceTab === value}
            onClick={() => {
              if (value === "analysis" && writingOnly) { setLocalComparisonId(""); setComparisonReturnOrigin(""); }
              setWorkspaceTab(value);
            }}
          >
            {label}
            {value === "analysis" && selectedIds.length > 0 && <span>{selectedIds.length}</span>}
          </button>
        ))}
      </nav>

      {activeWorkspaceTab === "library" && selectedPaper && questionForRecord(selectedPaper.id) && <button className="secondary-action"
        onClick={() => returnToQuestion(questionForRecord(selectedPaper.id)!)}>{questionVisit?.questionReportId ? "返回报告中的问题" : "返回待补问题"}</button>}
      {activeWorkspaceTab === "library" && <ProjectLiteraturePanel key={literatureScopeKey} state={literature} initialReadingList={initialReadingList}
        listAction={listAction} onBatch={(ids, action) => { if (canLeaveEditedPaper()) onListBatch(ids, action); }}
        onOpenGroup={(id, target) => {
          if (!canLeaveEditedPaper()) return;
          setLocalComparisonId(""); setEvidenceGroupFocus(id); setGroupSearchReturn(undefined); onOpenPaperGroup(id, target);
        }}
        onHotspotRun={onHotspotRun} onOpenWatch={onOpenWatch}
        reports={literatureReports} onOpenReport={onOpenLiteratureReport}
        onReviewSaved={reviewSavedCandidate} onOpenReviewBatch={id => void openReviewBatch(id)}
        onFindSavedSource={request => { setGapReturn(null); setDiscoveryPrefill(request); setWorkspaceTab("ingest"); }}
        onReadingReturnHandled={() => setInitialReadingList(undefined)}
        onReadFromList={(target) => {
          if (!canLeaveEditedPaper()) return;
          setDocumentReaderTarget({ ...target, initialEvidenceAnchor: target.anchor });
        }}
        sourceLibrary={{ databaseDir: settings.databaseDir, projectId: activeProject.id }}
        onOpenPaper={(item, returnTo) => {
          if (!item.paperId) return;
          setReadingSource(returnTo ? { scope: literatureScopeKey, paperId: item.paperId, returnTo } : undefined);
          if (returnTo) setMaterialForCell(undefined);
          void openLiteratureRecord(item.paperId);
        }}
        onInstitutionReadingOpened={() => { setWorkspaceTab("institution"); onInstitutionBrowserPresentationChange("split"); }}
        onResume={(item) => setDocumentReaderTarget({ paperId: item.paperId, versionId: item.versionId,
          title: item.title, initialReaderState: exactLiteratureReadingState(item) })}
        onSearch={(query) => { setGapReturn(null); setDiscoveryPrefill({ query }); setWorkspaceTab("ingest"); }}
        onRunSearch={onRunSavedSearch} onOpenComparison={(id, origin) => {
          setLocalComparisonId(id ?? "");
          setComparisonReturnOrigin(origin ?? ""); setWorkspaceTab("analysis");
        }} />}

      {singleAcquisition && <InstitutionSinglePaperAcquisition key={singleAcquisition.nonce}
        intent={singleAcquisition} origin={acquisitionOrigin} onChange={updateSingleAcquisition}
        onFinishOnlineReading={() => finishOnlineReading(singleAcquisition)}
        validatePdf={documentReaderComposition.validateStagedPdf}
        onOpenPublisher={normalizeLiteratureDoi(singleAcquisition.doi) ? async () => {
          const pending = singleAcquisitionRef.current;
          if (!pending || !singlePaperAcquisitionCurrent(pending, acquisitionOriginRef.current)) return;
          const doi = normalizeLiteratureDoi(pending.doi);
          if (doi) await openExternalUrl(`https://doi.org/${doi.split("/").map(encodeURIComponent).join("/")}`);
        } : undefined}
        onChooseLocalPdf={() => void stageLocalPdfImport(undefined, singleAcquisition)}
        onOpenSource={async () => {
          const pending = singleAcquisitionRef.current;
          if (!pending?.paperId || !pending.sourceRecordId || !singlePaperAcquisitionCurrent(pending, acquisitionOriginRef.current)) return;
          setWorkspaceTab("institution");
          await openInstitutionPaperSource({ databaseDir: pending.databaseDir, projectId: pending.projectId,
            paperId: pending.paperId, sourceRecordId: pending.sourceRecordId });
          if (singleAcquisitionRef.current?.nonce === pending.nonce && singlePaperAcquisitionCurrent(singleAcquisitionRef.current, acquisitionOriginRef.current))
            onInstitutionBrowserPresentationChange("split");
        }}
        onRead={(paperId, versionId, title) => {
          const pending = singleAcquisitionRef.current;
          if (pending?.phase === "attached" && pending.paperId === paperId && pending.versionId === versionId
            && singlePaperAcquisitionCurrent(pending, acquisitionOriginRef.current)) onOpenAcquiredDocument(paperId, versionId, title);
        }} />}

      {activeWorkspaceTab === "institution" && (
        <InstitutionResourceWorkspace
          session={institutionSession}
          snapshots={institutionSearchSnapshots}
          researchSearchState={researchSearchState}
          researchSearchQuery={researchSearchQuery}
          selectedResearchCandidateIds={selectedResearchCandidateIds}
          browserPresentation={institutionBrowserPresentation}
          onSessionChange={onInstitutionSessionChange}
          onSnapshotChange={onInstitutionSearchSnapshotChange}
          onResearchSearchQueryChange={onResearchSearchQueryChange}
          onSelectedResearchCandidateIdsChange={onSelectedResearchCandidateIdsChange}
          onStartResearchSearch={onStartResearchSearch}
          onStopResearchSearch={onStopResearchSearch}
          onBrowserPresentationChange={onInstitutionBrowserPresentationChange}
          onCreateReviewBatch={createReviewBatchFromInstitutionSearch}
          onSaveLiterature={literature.data ? saveInstitutionCandidates : undefined}
          literatureSearches={literature.data?.searches}
          literatureCandidates={literature.data?.candidates}
          onAcquireSinglePaper={beginSinglePaperAcquisition}
          onNotice={onNotice}
        />
      )}

      {literature.data && <div hidden={activeWorkspaceTab !== "ingest"}>
        {discoveryPrefill?.hotspot && <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="break-all">检索起点 · {discoveryPrefill.hotspot.title} · 快照 {discoveryPrefill.hotspot.snapshot}</span>
          <button type="button" className="secondary-action" onClick={() => onHotspotRun(hotspotSearchLocation(discoveryPrefill.hotspot!))}>返回热点来源</button>
        </div>}
        {discoveryPrefill?.seedPaper && <button type="button" className="secondary-action" onClick={() => {
          const paper = discoveryPrefill.seedPaper!;
          setWorkspaceTab("library"); void openLiteratureRecord(paper.id);
        }}>返回种子文献 · {discoveryPrefill.seedPaper.title}</button>}
        {discoveryPrefill?.questionId && <button type="button" className="secondary-action" onClick={() => {
          if (discoveryPrefill.returnToReportQuestion && discoveryPrefill.report) onOpenLiteratureReport(discoveryPrefill.report.reportId, `question-${discoveryPrefill.questionId}`);
          else onOverviewQuestion(discoveryPrefill.questionId!);
        }}>{discoveryPrefill.returnToReportQuestion ? "返回报告中的问题" : "回到这条待补问题"}</button>}
        {discoveryPrefill?.report && <button type="button" className="secondary-action" onClick={() => {
          const report = discoveryPrefill.report!;
          onOpenLiteratureReport(report.reportId, reportQuestionOrigin(report));
        }}>返回问题来源 · {discoveryPrefill.report.line === undefined ? "原报告" : "报告原段"}</button>}
        {gapReturn && <button className="secondary-action" onClick={() => {
          setLocalComparisonId(gapReturn.tableId); setComparisonReturnOrigin(gapReturn.origin); setGapReturn(null); setWorkspaceTab("analysis");
        }}>返回比较项 · {gapReturn.field}</button>}
        <LiteratureDiscoveryPanel prefill={discoveryPrefill} settings={settings} projectId={activeProject.id} literature={literature}
          comparisonTarget={gapReturn && gapTable ? { table: gapTable, field: gapReturn.field, origin: gapReturn.origin, onOpen: openReviewedComparison } : undefined}
          onOpenReadingList={() => setWorkspaceTab("library", {})}
          readingReturn={discoveryReturn} onReadingRestored={() => setDiscoveryReturn(undefined)}
          onReadSelection={(papers, view) => openComparisonReader(undefined, { papers, view })}
          onCompareSelection={activeWorkspaceTab === "ingest" ? (tableId, origin, view) => {
            setComparisonSelection({ scope: literatureScopeKey, tableId, view });
            openReviewedComparison(tableId, origin);
          } : undefined}
          onRead={(view, title) => setDocumentReaderTarget({ paperId: view.paperId, versionId: view.versionId, title,
            questionId: discoveryPrefill?.questionId, discovery: view })}
          onOpenLocal={(id, title, view) => {
            if (discoveryPrefill?.questionId) onQuestionDocument({ questionId: discoveryPrefill.questionId, paperId: id, title, returnToReport: discoveryPrefill.returnToReportQuestion });
            else openMaterial(id, view);
          }}
          onInstitution={() => setWorkspaceTab("institution")} onReview={showDiscoveryReview} />
      </div>}
      {activeWorkspaceTab === "ingest" && (
        <>
          <div id="literature-import-review">
            {discoveryForBatch && <button type="button" className="secondary-action" disabled={!!importReviewBusy}
              onClick={() => returnToDiscovery(discoveryForBatch.view)}>返回本轮检索</button>}
            {activeImportReviewBatch && activeImportReviewBatch.projectId === activeProject.id && reviewStatus === "committed" &&
              <ReviewedMaterialPanel key={JSON.stringify([literatureScopeKey, activeImportReviewBatch.id])} databaseDir={settings.databaseDir}
                batch={activeImportReviewBatch} disabled={!!importReviewBusy} onOpen={openReviewedMaterial} />}
            {listImport && activeImportReviewBatch && <div className="flex flex-wrap items-center gap-3 py-2">
            <span>{activeImportReviewBatch.candidates.find(c => c.id === listImport.reviewCandidateId)?.title}</span>
            <button type="button" className="secondary-action" disabled={!!importReviewBusy} onClick={() => void returnToReviewedCandidate()}>
              {questionVisit?.questionBatchId === activeImportReviewBatch.id ? questionVisit.questionReportId ? "返回报告中的问题" : "返回待补问题" : "返回课题条目"}</button>
          </div>}<ImportReviewWorkspace
            batches={importReviewBatches}
            activeBatch={activeImportReviewBatch}
            comparisonPanel={activeImportReviewBatch && comparisonImport && <ComparisonImportPanel key={activeImportReviewBatch.id}
              databaseDir={settings.databaseDir} batch={activeImportReviewBatch} link={comparisonImport} literature={literature}
              status={reviewStatus ?? activeImportReviewBatch.status}
              onOpen={openReviewedComparison} />}
            busy={importReviewBusy}
            commitPreview={importCommitPreview}
            commitStatus={currentCommitStatus}
            commitHistory={importCommitHistory}
            readDiagnostics={importCommitReadDiagnostics}
            commitResult={importCommitResult}
            rollbackResult={importRollbackResult}
            onCreate={() => void createReviewBatchFromFile(() => choosePaperImportFile("选择待审查的 CSV / JSON / JSONL / BibTeX / RIS 题录文件"))}
            onCreateMeetingSample={isDesktopRuntime() ? () => void createReviewBatchFromFile(() => getDemoPaperSamplePath("meeting-records")) : undefined}
            onOpen={(batchId) => void openReviewBatch(batchId)}
            onDecide={(candidate, decision, targetPaperId) => void decideImportCandidate(candidate, decision, targetPaperId)}
            onDiscard={() => void discardActiveReviewBatch()}
            onClone={() => void cloneReadOnlyReviewBatch()}
            onPrepareCommit={() => void prepareActiveImportCommit()}
            onExecuteCommit={() => void executeActiveImportCommit()}
            onRollback={(entry) => void rollbackImportCommit(entry)}
            onViewImportedPapers={(paperIds) => void viewCommittedImportPapers(paperIds)}
            onRefreshReads={() => void rereadImportReviewState()}
            onRunReadFaultFixture={import.meta.env.DEV
              ? (target) => void runImportReadFaultFixture(target)
              : undefined}
          /></div>
          <LocalPdfFolderPanel key={JSON.stringify([settings.databaseDir, activeProject.id])}
            databaseDir={settings.databaseDir} projectId={activeProject.id} validatePdf={documentReaderComposition.validateStagedPdf}
            attachment={folderAttachment}
            resume={folderReturn} onRestored={() => setFolderReturn(undefined)}
            onReview={(filePath, targetId, folder) => setLocalPdfReview({ filePath, scope: literatureScopeKey, folder, targetId })}
            onRead={(paper, versionId, session) => {
              setFolderReturn(session); setDocumentReaderTarget({ paperId: paper.id, title: paper.title, versionId });
            }}
            onQueue={literature.data ? async records => (await queueLocalPapers(records)).message : undefined}
            onReadTogether={({ papers, documents }, session) => {
              setFolderReturn(session); setSelectedIds(papers.map(paper => paper.id)); setSelectedPapers(papers);
              setComparisonReader({ documents, papers: papers.map(({ id, title, doi }) => ({ id, title, doi })) });
            }}
            onAttached={(paperId, snapshot) => { updateTrackedDocument(paperId, snapshot); setDocumentRefreshRevision((revision) => revision + 1); }} />
          <section className="panel-card">
            <div className="panel-title">
              <Search size={17} />
              在线主题检索
            </div>
            <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_220px_180px]">
              <input className="field-control h-11 px-3" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="输入科研主题" />
              <SelectControl className="h-11 text-sm" value={discipline} options={DISCIPLINES.map((item) => ({ value: item, label: item }))} onChange={setDiscipline} />
              <button className="primary-action h-11 gap-2" onClick={() => void runSearch()} disabled={Boolean(busy)}>
                {busy ? <Loader2 className="animate-spin" size={16} /> : <Search size={16} />}
                检索入库
              </button>
            </div>
            <FoldSection title="检索来源与参数" compact>
              <div className="flex flex-wrap items-center gap-2">
                {sourceOptions.map((source) => (
                  <label key={source.id} className={`source-toggle ${sources.includes(source.id) ? "source-toggle-active" : ""}`}>
                    <input
                      type="checkbox"
                      checked={sources.includes(source.id)}
                      onChange={(event) => setSources((current) => event.target.checked ? [...current, source.id] : current.filter((item) => item !== source.id))}
                    />
                    <span>
                      <strong>{source.label}</strong>
                      <small>{source.description}</small>
                    </span>
                  </label>
                ))}
                <label className="ml-auto flex items-center gap-2 text-sm text-ink/50">
                  每个来源数量
                  <input className="field-control h-9 w-20 px-2" type="number" min={5} max={50} value={maxResults} onChange={(event) => setMaxResults(Math.max(5, Math.min(50, Number(event.target.value) || 12)))} />
                </label>
              </div>
            </FoldSection>
            <FoldSection title="导入数据" compact>
              <input ref={importInputRef} className="hidden" type="file" accept=".csv,.json,.jsonl,.ndjson" onChange={(event) => void previewLocalPapers(event.target.files?.[0])} />
              <div className="flex flex-wrap items-center gap-2">
                <button className="secondary-action h-9 gap-2" onClick={() => importInputRef.current?.click()} disabled={Boolean(busy)}>
                  <FileUp size={15} />
                  预览文件导入
                </button>
                <button className="secondary-action h-9 gap-2" onClick={() => void startDesktopFileImport()} disabled={Boolean(busy)}>
                  <Database size={15} />
                  大文件直导
                </button>
                <button className="secondary-action h-9 gap-2" onClick={() => void importMysqlPapers()} disabled={Boolean(busy)}>
                  <Database size={15} />
                  从 MySQL 导入
                </button>
                <button className="secondary-action h-9 gap-2" onClick={() => void importDemoPapers()} disabled={Boolean(busy)}>
                  <FlaskConical size={15} />
                  导入演示数据
                </button>
              </div>
              <p className="mt-3 text-xs leading-5 text-ink/45">大文件直导支持 CSV、JSON、JSONL、NDJSON、BibTeX 和 RIS。</p>
              <p className="mt-2 text-xs leading-5 text-amber">正式题录导入将从上方审查批次进入；这里的既有直导入口仅保留兼容用途，P2a 不会自动触发。</p>
            </FoldSection>
          </section>

          {importPreview && <ImportPreviewPanel preview={importPreview} job={importJob} progress={importProgress} onConfirm={confirmImport} onPause={pauseImport} onResume={resumeImport} onCancel={closeImportPreview} busy={Boolean(busy)} />}
          {!importPreview && importJob && <ImportProgressPanel job={importJob} progress={importProgress} onPause={pauseImport} onResume={resumeImport} onCancel={cancelImport} />}

          <section className="panel-card">
            <FoldSection
              title="大库验收"
              compact
              right={<span className={terminalImportGuidance.status === "ready" ? "text-xs text-cyan" : "text-xs text-amber"}>{terminalImportGuidance.title}</span>}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <p className="max-w-3xl text-sm leading-6 text-ink/55">{terminalImportGuidance.detail}</p>
                <button className="secondary-action h-9 gap-2" onClick={runTerminalImportAction} disabled={Boolean(busy) && !terminalImportActive}>
                  <FileUp size={14} />
                  {terminalImportGuidance.action}
                </button>
              </div>
              <div className="progress-track mt-4"><div style={{ width: `${terminalImportPercent}%` }} /></div>
              <div className="mt-3 text-xs text-ink/50">
                当前 {currentLibraryRows.toLocaleString()} / 100,000 篇 · 数据库 {formatBytes(libraryStatus?.sizeBytes ?? 0)} · 进度 {terminalImportPercent}% · 每批 {importRecoveryGuidance.batchSize.toLocaleString()} 行
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                {terminalNextSteps.map(([title, detail], index) => (
                  <div key={title} className="acceptance-step">
                    <div className="flex items-center gap-2 text-sm font-medium text-ink">
                      <span>{index + 1}</span>
                      {title}
                      {index === 0 && terminalImportGuidance.status === "ready" && <CheckCircle2 className="ml-auto text-cyan" size={15} />}
                    </div>
                    <div className="mt-2 text-xs leading-5 text-ink/45">{detail}</div>
                  </div>
                ))}
              </div>
            </FoldSection>
          </section>
        </>
      )}

      {activeWorkspaceTab === "library" && (
        <>
          <div className="library-status-line" role="status">
            <span>总文献数 <strong>{currentLibraryRows.toLocaleString()}</strong></span>
            <span>数据库体积 <strong>{formatBytes(libraryStatus?.sizeBytes ?? 0)}</strong></span>
            <span>当前结果 <strong>{libraryPage.total.toLocaleString()}</strong></span>
          </div>

          <div className="two-column literature-library-layout">
            <section className="panel-card literature-library-panel">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="panel-title">
                  <BookOpen size={17} />
                  本地文献库
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    className="primary-action h-8 gap-2 px-3"
                    onClick={() => void stageLocalPdfImport()}
                    disabled={pickingLocalPdf}
                  >
                    <FileUp size={14} />
                    导入本地 PDF
                  </button>
                  <button
                    type="button"
                    className="secondary-action h-8 gap-2 px-3"
                    aria-expanded={libraryDiagnosticsOpen}
                    aria-controls="library-diagnostics-panel"
                    onClick={() => setLibraryDiagnosticsOpen((current) => !current)}
                  >
                    库诊断
                    <ChevronDown className={`transition-transform ${libraryDiagnosticsOpen ? "rotate-180" : ""}`} size={14} />
                  </button>
                  <button
                    type="button"
                    className="secondary-action h-8 gap-2 px-3"
                    onClick={allVisiblePapersSelected ? deselectCurrentPage : selectCurrentPage}
                    disabled={visibleLibraryPapers.length === 0}
                  >
                    {allVisiblePapersSelected ? <Square size={14} /> : <CheckSquare size={14} />}
                    {allVisiblePapersSelected ? "取消本页" : "选中本页"}
                  </button>
                  <label className="flex items-center gap-2 text-xs text-ink/45">
                    每页
                    <div className="w-20">
                      <SelectControl className="h-8 text-xs" value={String(pageSize)} options={[12, 20, 40, 80].map((count) => ({ value: String(count), label: String(count) }))} onChange={(value) => setPageSize(Number(value))} />
                    </div>
                  </label>
                </div>
              </div>

              <div className="library-toolbar-sticky">
                <div className="grid gap-2 lg:grid-cols-[minmax(280px,1fr)_128px_150px_128px_128px]">
                  <div className="flex min-w-0 gap-2">
                    <input
                      className="field-control h-9 min-w-0 flex-1 px-3 text-sm"
                      value={libraryQueryDraft}
                      onChange={(event) => setLibraryQueryDraft(event.target.value)}
                      onCompositionStart={() => setLibraryQueryComposing(true)}
                      onCompositionEnd={(event) => {
                        setLibraryQueryComposing(false);
                        setLibraryQueryDraft(event.currentTarget.value);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.nativeEvent.isComposing) executeLibraryKeywordSearch();
                      }}
                      placeholder="输入后按 Enter 或点击检索"
                      aria-label="本地文献关键词"
                    />
                    <button
                      type="button"
                      className="primary-action h-9 shrink-0 gap-1.5 px-3"
                      onClick={executeLibraryKeywordSearch}
                      disabled={libraryQueryComposing || !libraryQueryDraft.trim() || libraryQueryDraft.trim() === libraryQuery.trim()}
                    >
                      <Search size={14} />
                      检索
                    </button>
                    <button
                      type="button"
                      className="secondary-action h-9 w-9 shrink-0 p-0"
                      aria-label="重新检索当前条件"
                      title="重新检索当前条件"
                      onClick={refreshLibraryKeywordSearch}
                      disabled={libraryQueryComposing || libraryLoading}
                    >
                      <RefreshCw className={libraryLoading ? "animate-spin" : ""} size={14} />
                    </button>
                  </div>
                  <SelectControl className="h-9 text-sm" value={librarySource} options={[{ value: "all", label: "全部来源" }, ...paperSourceOptions]} onChange={(value) => setLibrarySource(value as SourceKind | "all")} />
                  <SelectControl className="h-9 text-sm" value={libraryField} options={[{ value: "all", label: "全部学科" }, ...fields.map((field) => ({ value: field, label: field }))]} onChange={setLibraryField} />
                  <SelectControl className="h-9 text-sm" value={libraryYear} options={[{ value: "all", label: "全部年份" }, ...years.map((year) => ({ value: String(year), label: String(year) }))]} onChange={setLibraryYear} />
                  <SelectControl className="h-9 text-sm" value={librarySort} options={librarySortOptions} onChange={(value) => setLibrarySort(value as PaperLibrarySort)} />
                </div>
                <div className="library-filter-strip">
                  {libraryQueryDraft.trim() !== libraryQuery.trim() && <span>待检索：{libraryQueryDraft.trim() || "空"}</span>}
                  {activeFilterLabels.length > 0 ? activeFilterLabels.map((label) => <span key={label}>{label}</span>) : <span>当前为全库视图</span>}
                  {activeFilterLabels.length > 0 && <button type="button" onClick={clearLibraryFilters}>清空筛选</button>}
                  <strong>{pageStart.toLocaleString()}-{pageEnd.toLocaleString()} / {libraryPage.total.toLocaleString()}</strong>
                </div>
              </div>

              {libraryDiagnosticsOpen && <div id="library-diagnostics-panel" className="library-diagnostics-panel">
                <div className="library-diagnostics">
                  <span>查询耗时：{libraryLoading ? "查询中" : `${libraryPage.queryMs} ms`}</span>
                  <span>本次会话查询次数：{libraryQueryExecutionCount}</span>
                  <span>排序标准：{librarySortLabels[librarySort]}</span>
                  <span>来源索引：{filterIndex.sources}</span>
                  <span>学科索引：{filterIndex.fields}</span>
                  <span>年份索引：{filterIndex.years}</span>
                  <span>关键词估算：{filterIndex.keywords}</span>
                </div>
                <DataQualityPanel hints={qualityHints} />
              </div>}

              <div ref={paperListScrollRef} className="library-paper-scroll space-y-2">
                {visibleLibraryPapers.map((paper, index) => (
                  <article key={paper.id} className={`paper-row ${selectedPaper?.id === paper.id ? "paper-row-active" : ""}`}>
                    <button
                      type="button"
                      className={`paper-index ${selectedIds.includes(paper.id) ? "paper-index-active" : ""}`}
                      aria-label={selectedIds.includes(paper.id) ? `取消批量选择：${paper.title}` : `加入批量选择：${paper.title}`}
                      aria-pressed={selectedIds.includes(paper.id)}
                      onClick={() => toggleSelected(paper.id)}
                    >
                      {selectedIds.includes(paper.id) ? <CheckSquare size={14} /> : (page - 1) * pageSize + index + 1}
                    </button>
                    <button
                      type="button"
                      className="paper-row-main"
                      aria-controls="paper-detail-panel"
                      aria-pressed={selectedPaper?.id === paper.id}
                      onClick={() => requestPaperSelection(paper.id)}
                    >
                      <span className="paper-row-title">{paper.title}</span>
                      <span className="mt-1 block text-xs text-ink/40">{paper.source} | {paper.year ?? "未知年份"} | {paper.field}</span>
                      {libraryRanking && <span className="mt-1 block text-xs text-ink/70">{libraryRanking.reasons[paper.id]?.length
                        ? libraryRanking.reasons[paper.id].map(signal => paperRankReasons[signal]).join(" · ")
                        : librarySort === "foundation" ? "同级按发表年份排序" : "暂无代码、数据集或可读全文线索"}</span>}
                      <span className="paper-row-abstract">{paper.abstract}</span>
                    </button>
                  </article>
                ))}
                {!libraryLoading && visibleLibraryPapers.length === 0 && <EmptyState title="没有匹配文献" description="调整筛选条件，或前往“检索与导入”添加文献。" />}
              </div>

              {selectedIds.length > 0 && (
                <div className="library-bulk-bar">
                  <strong>已选 {selectedIds.length} 篇</strong>
                  <button type="button" className="secondary-action h-8 gap-2 px-3" disabled={!literature.data || addingToList || Boolean(busy)}
                    onClick={() => void queueLibrarySelection()}>{addingToList ? "正在加入…" : "加入课题待读"}</button>
                  <button className="secondary-action h-8 gap-2 px-3" onClick={() => setSelectedIds([])}>
                    <X size={14} />
                    清空选择
                  </button>
                  <button className="danger-action h-8 gap-2 px-3" onClick={() => void deleteSelected()} disabled={Boolean(busy)}>
                    <Trash2 size={14} />
                    删除选中
                  </button>
                  <button className="primary-action ml-auto h-8 gap-2 px-3" onClick={() => setWorkspaceTab("analysis")}>
                    <FlaskConical size={14} />
                    前往批量分析
                  </button>
                  {libraryQueueReceipt?.scope === literatureScopeKey && libraryQueueReceipt.ids === selectedIds && <div className="flex w-full flex-wrap items-center gap-2 text-sm">
                    <span role="status">{libraryQueueReceipt.message}</span>
                    {libraryQueueReceipt.candidateId && <button type="button" className="secondary-action h-8 px-3"
                      onClick={() => setInitialReadingList({ filter: "reading-list", candidateId: libraryQueueReceipt.candidateId })}>查看课题待读</button>}
                  </div>}
                </div>
              )}

              <div className="library-pagination">
                <span>第 {Math.min(page, pageCount)} / {pageCount} 页，共 {libraryPage.total.toLocaleString()} 篇</span>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    className="field-control h-8 w-16 px-2 text-xs"
                    value={pageJump}
                    onChange={(event) => setPageJump(event.target.value.replace(/[^\d]/g, ""))}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") jumpToLibraryPage();
                    }}
                  />
                  <button className="secondary-action h-8 px-3" onClick={jumpToLibraryPage}>跳转</button>
                  <button className="secondary-action h-8 px-3" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>上一页</button>
                  <button className="secondary-action h-8 px-3" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount}>下一页</button>
                </div>
              </div>
            </section>

            <section id="paper-detail-panel" ref={paperDetailScrollRef} className="panel-card literature-detail-panel">
              {activeMaterial?.view && selectedPaper?.id === activeMaterial.paperId && <button type="button" className="secondary-action mb-2"
                onClick={() => returnToDiscovery(activeMaterial.view!)}>返回本轮检索</button>}
              {listSource && selectedPaper?.id === listSource.paperId && <button type="button" className="secondary-action mb-2"
                onClick={() => setWorkspaceTab("library", listSource.returnTo)}>返回课题条目</button>}
              <PaperDetailEditor
                ref={paperDetailEditorRef}
                paper={selectedPaper}
                qualityHints={qualityHints.filter((hint) => !hint.paperId || hint.paperId === selectedPaper?.id)}
                onSave={async (paper) => {
                  try {
                    await upsertPaperLibrary(settings.databaseDir, activeProject.id, [paper]);
                    if (scopedLocatedPaper?.id === paper.id) setLocatedPaper({ scope: literatureScopeKey, paper });
                    if (searchFocusIntent && paper.id === exactResultPaper?.id) {
                      setSavedResultPaper({ intent: searchFocusIntent, paper });
                    }
                    await loadLibraryPage({ force: true });
                    await onRefresh();
                    onNotice("文献详情已保存。");
                  } catch (error) {
                    onNotice(error instanceof Error ? error.message : "文献保存失败。", "error");
                    throw error;
                  }
                }}
              />
              {selectedPaper && (
                <PaperDocumentPanel
                  key={JSON.stringify([settings.databaseDir, activeProject.id, selectedPaper.id])}
                  databaseDir={settings.databaseDir}
                  projectId={activeProject.id}
                  paper={selectedPaper}
                  refreshRevision={documentRefreshRevision}
                  onChooseLocalPdf={(expected) => void stageLocalPdfImport(selectedPaper, undefined, expected)}
                  onReadVersion={(versionId) => readLibraryVersion(selectedPaper, versionId)}
                  comparisonCell={materialForCell?.paperId === selectedPaper.id ? materialForCell : undefined}
                  focusSourceId={activeMaterial?.paperId === selectedPaper.id ? activeMaterial.sourceId : undefined}
                  focusFromBrowse={browseReading?.paperId === selectedPaper.id || listSource?.paperId === selectedPaper.id || activeMaterial?.paperId === selectedPaper.id}
                  onBackToComparison={returnToMaterialCell}
                  onReadInAgent={(versionId) => onOpenAcquiredDocument(selectedPaper.id, versionId, selectedPaper.title)}
                  onTrackPaper={literature.data ? (hasDocument) => trackLibraryPaper(selectedPaper, hasDocument) : undefined}
                  onTraceCitations={literature.data ? seed => {
                    if (paperDetailEditorRef.current?.dirty) {
                      onNotice("当前题录有未保存的编辑，请保存或撤销后继续查找。", "info");
                      return;
                    }
                    setGapReturn(null);
                    setDiscoveryReturn(undefined);
                    setDiscoveryPrefill({ query: selectedPaper.title, sources: ["openalex"], seed, rank: "relevance",
                      seedPaper: { id: selectedPaper.id, title: selectedPaper.title } });
                    setWorkspaceTab("ingest");
                  } : undefined}
                  onDocumentAttached={(snapshot) => {
                    updateTrackedDocument(selectedPaper.id, snapshot);
                    setDocumentRefreshRevision(revision => revision + 1);
                  }}
                  onInstitutionSourceOpened={() => {
                    setWorkspaceTab("institution");
                    onInstitutionBrowserPresentationChange("split");
                  }}
                  onNotice={onNotice}
                />
              )}
            </section>
          </div>
        </>
      )}

      <dialog
        ref={unsavedPaperDialogRef}
        className="unsaved-paper-dialog"
        aria-labelledby="unsaved-paper-dialog-title"
        aria-describedby="unsaved-paper-dialog-description"
        onCancel={(event) => {
          event.preventDefault();
          cancelPendingPaperSelection();
        }}
        onClose={() => {
          if (!pendingPaperSave) setPendingPaperSelectionId("");
        }}
      >
        <div className="unsaved-paper-dialog-body">
          <div>
            <h2 id="unsaved-paper-dialog-title">当前修改尚未保存</h2>
            <p id="unsaved-paper-dialog-description">切换论文前，请选择保存当前修改、放弃修改，或继续编辑。</p>
          </div>
          <div className="unsaved-paper-dialog-actions">
            <button type="button" className="secondary-action h-9 px-3" onClick={cancelPendingPaperSelection} disabled={pendingPaperSave}>继续编辑</button>
            <button type="button" className="danger-action h-9 px-3" onClick={discardAndSelectPendingPaper} disabled={pendingPaperSave}>放弃修改</button>
            <button type="button" className="primary-action h-9 gap-2 px-3" onClick={() => void saveAndSelectPendingPaper()} disabled={pendingPaperSave}>
              {pendingPaperSave && <Loader2 className="animate-spin" size={14} />}
              {pendingPaperSave ? "正在保存" : "保存并切换"}
            </button>
          </div>
        </div>
      </dialog>

      {activeWorkspaceTab === "analysis" && paperGroup && <button type="button" className="secondary-action justify-self-start"
        onClick={() => {
          if (paperGroup.fromOverview) onFinishPaperGroup(paperGroup);
          else setWorkspaceTab("library", paperGroup.returnTo);
        }}>{paperGroup.fromOverview ? "返回总览中的文献条目" : "返回文献条目的用途记录"}</button>}
      {activeWorkspaceTab === "analysis" && !writingOnly && reportPapers.length === selectedIds.length &&
        <BatchDocumentPanel key={JSON.stringify([literatureScopeKey, selectedIds, listAction])} papers={reportPapers} runner={documentProcessing}
          initialMode={listAction === "prepare" || listAction === "translate" ? listAction : undefined} />}
      {activeWorkspaceTab === "analysis" && (!writingOnly || paperGroup) && literature.data && <EvidenceGroupsPanel key={`evidence-groups:${literatureScopeKey}`} state={literature} databaseDir={settings.databaseDir}
        focusGroupId={evidenceGroupFocus || paperGroup?.id} onAskGroup={onAskGroup}
        restoreSearch={groupSearchReturn?.libraryKey === literatureScopeKey && groupSearchReturn.groupId === evidenceGroupFocus
          && literature.data.evidenceGroups?.some((group) => group.id === evidenceGroupFocus) ? groupSearchReturn.search : undefined}
        onSearchRestored={() => setGroupSearchReturn(undefined)}
        onOpenComparison={(id, origin) => { setLocalComparisonId(id); setComparisonReturnOrigin(origin); }}
        projectId={activeProject.id} onOriginal={(reference, title, groupId, search) => {
          setEvidenceGroupFocus(groupId);
          setDocumentReaderTarget({ paperId: reference.paperId, title, versionId: reference.anchor.documentVersionId,
            initialEvidenceAnchor: reference.anchor, evidenceGroupId: groupId, evidenceGroupSearch: search });
        }} />}
      {activeWorkspaceTab === "analysis" && <LiteratureComparisonPanel key={literatureScopeKey} state={literature}
        onOpenWatch={onOpenWatch}
        onReviewPending={showDiscoveryReview}
        searchSelection={comparisonSelection?.scope === literatureScopeKey ? { tableId: comparisonSelection.tableId, open: () => {
          setDiscoveryReturn(comparisonSelection.view); setGapReturn(null); setWorkspaceTab("ingest");
        } } : undefined}
        onReadCell={openComparisonMaterial}
        onOpenImportReview={(batchId, tableId, field, origin) => openReviewBatch(batchId, { tableId, field, origin })}
        reports={literatureReports} onOpenReport={onOpenLiteratureReport} onWritingLibrary={() => onNavigate("reports")} onOpenSnapshot={onOpenSnapshot}
        onFindGap={(query, tableId, field, origin, request) => {
          setGapReturn({ tableId, field, origin }); setDiscoveryPrefill(request ? { ...request } : { query }); setWorkspaceTab("ingest");
        }}
        onViewed={(id) => { setLocalComparisonId(id); onViewedComparison(id); }}
        returnOrigin={comparisonReturnOrigin} writingSearchReturn={writingSearchReturn} onReturned={() => {
          setComparisonReturnOrigin(""); setWritingSearchReturn(undefined);
        }}
        papers={reportPapers} databaseDir={settings.databaseDir} projectId={activeProject.id} focusId={currentTableId}
        onOpenEvidence={(item, title, comparisonId, comparisonOrigin, writing) => {
          setLocalComparisonId(comparisonId);
          setDocumentReaderTarget({ paperId: item.paperId, versionId: item.anchor.documentVersionId, title, initialEvidenceAnchor: item.anchor, comparisonOrigin, writing });
        }}
        onCompareEvidence={(evidence, table, field, origin, exactPair) => openComparisonReader({ table, field, origin, evidence, exactPair })}
        onExportCsv={async (comparison) => {
          const directory = settings.exportDir || await chooseExportDirectory("选择比较表导出目录");
          if (!directory) return;
          const filename = `${comparison.question.replace(/[\\/:*?"<>|]/g, "_").slice(0, 60)}_${comparison.id.slice(-12)}.csv`;
          await writeTextFile(`${directory}\\${filename}`, comparisonCsv(comparison));
          onNotice("CSV 比较表已导出。", "success");
        }}
        onCreateReport={async (comparison, purpose, meetingFields) => {
          const generated = comparisonReport(comparison, purpose, meetingFields);
          const report = await saveProjectLiteratureReport(activeProject.id, {
            topic: generated.meetingFields ? `${comparison.question} · ${generated.meetingFields.join("、")}`
              : purpose && purpose !== "meeting" ? `${({ proposal: "开题综述", reproduction: "复现清单", related: "相关工作" })[purpose]} · ${comparison.question}` : comparison.question,
            discipline, mode: "simple", content: generated.content,
            paperIds: generated.paperIds,
            metrics: { citationCoverage: 0, citationAccuracy: 0, consistencyScore: 0 },
            literatureComparison: { libraryKey: literatureScopeKey, comparisonId: comparison.id, purpose: purpose ?? "meeting",
              meetingFields: generated.meetingFields, references: generated.references, abstractReferences: generated.abstractReferences,
              citations: generated.citations, paragraphs: generated.paragraphs },
          });
          await onRefresh();
          onOpenLiteratureReport(report.id);
        }} />}

      {activeWorkspaceTab === "analysis" && !writingOnly && (
        <section className="panel-card literature-analysis">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="panel-title">
                <FlaskConical size={17} />
                批量证据分析
              </div>
              <p className="mt-2 text-sm text-ink/55">用选中文献构建证据包，并生成可保存到报告库的研究综述。</p>
              <button className="secondary-action mt-2" disabled={!comparisonPairKey || openingPair} aria-busy={openingPair}
                onClick={() => void openComparisonReader()}>{openingPair ? "正在读取文献版本…" : selectedIds.length > 2 ? "对读已选文献" : "并排阅读两篇已选文献"}</button>
            </div>
            {reportPapers.length > 0 && (
              <div className="analysis-evidence-summary">
                <span><strong>{reportPapers.length}</strong> 篇文献</span>
                <span>{reportEvidenceSummary.years}</span>
                <span>{reportEvidenceSummary.sources}</span>
              </div>
            )}
          </div>

          {reportPapers.length === 0 ? (
            <div className="analysis-empty">
              <EmptyState title="尚未选择文献" description="返回本地文献库选中一组文献，再在这里设置报告深度与证据参数。" />
              <button className="primary-action h-10 gap-2" onClick={() => setWorkspaceTab("library")}>
                <BookOpen size={15} />
                返回文献库选择
              </button>
            </div>
          ) : (
            <>
              <div className="mt-5 grid gap-3 lg:grid-cols-[1fr_220px]">
                <label className="field-label">
                  报告主题
                  <input className="field-control h-11 px-3" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="输入研究主题" />
                </label>
                <label className="field-label">
                  研究领域
                  <SelectControl className="h-11 text-sm" value={discipline} options={DISCIPLINES.map((item) => ({ value: item, label: item }))} onChange={setDiscipline} />
                </label>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-y border-line/40 py-4">
                <div>
                  <div className="text-sm font-medium text-ink/80">报告深度</div>
                  <div className="mt-1 text-xs text-ink/45">预估 {workload.words} 字 / {workload.tokens} tokens / {workload.minutes} 分钟</div>
                </div>
                <div className="analysis-mode-switch" role="group" aria-label="报告深度">
                  <button type="button" className={reportMode === "simple" ? "active" : ""} onClick={() => setReportMode("simple")}>简版</button>
                  <button type="button" className={reportMode === "deep" ? "active" : ""} onClick={() => setReportMode("deep")}>深版</button>
                </div>
              </div>

              <ReportOptionsPanel options={reportOptions} onChange={setReportOptions} />
              <EvidenceMini papers={reportPapers} />

              <div className="mt-5 flex flex-wrap items-center gap-2">
                <button className="primary-action h-10 gap-2" onClick={() => void runReport(reportMode)} disabled={Boolean(busy)}>
                  {busy ? <Loader2 className="animate-spin" size={15} /> : <Sparkles size={15} />}
                  生成报告
                </button>
                {currentReport && (
                  <button className="secondary-action h-10 gap-2" onClick={() => void runRevision()} disabled={Boolean(busy)}>
                    <RefreshCw size={15} />
                    修订当前报告
                  </button>
                )}
              </div>
              {busy && <div className="mt-4 rounded-[8px] border border-cyan/20 bg-cyan/5 p-3 text-sm text-cyan">{busy}</div>}

              {currentReport && (
                <div className="report-preview mt-5">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-ink">{currentReport.topic}</div>
                      <div className="text-xs text-ink/40">{currentReport.mode} | {formatDateTime(currentReport.createdAt)}</div>
                    </div>
                    <div className="text-xs text-cyan/80">{Math.round(currentReport.metrics.consistencyScore * 100)}% 可信度</div>
                  </div>
                  <pre>{currentReport.content}</pre>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

type SideraResearchFilterKind = SideraResearchSearchFilters["recordKinds"][number];

function isTerminalInstitutionConnectionPhase(
  phase: NonNullable<SideraInstitutionSessionState["activeConnection"]>["phase"],
) {
  return phase === "ready" || phase === "cancelled" || phase === "failed";
}

function shouldAcceptInstitutionSessionState(
  current: SideraInstitutionSessionState | null,
  next: SideraInstitutionSessionState,
) {
  if (!current) return true;
  if (next.updatedAtMs < current.updatedAtMs) return false;

  const currentConnection = current.activeConnection;
  const nextConnection = next.activeConnection;
  if (!currentConnection || !nextConnection
    || currentConnection.transactionId !== nextConnection.transactionId) {
    return true;
  }
  if (isTerminalInstitutionConnectionPhase(currentConnection.phase)
    && nextConnection.phase !== currentConnection.phase) {
    return false;
  }
  if (nextConnection.updatedAtMs < currentConnection.updatedAtMs) return false;

  const phaseOrder: Record<NonNullable<SideraInstitutionSessionState["activeConnection"]>["phase"], number> = {
    opening: 0,
    "awaiting-user": 1,
    verifying: 2,
    "refreshing-parent": 3,
    ready: 4,
    cancelled: 4,
    failed: 4,
  };
  return phaseOrder[nextConnection.phase] >= phaseOrder[currentConnection.phase];
}

function InstitutionResourceWorkspace({
  session,
  snapshots,
  researchSearchState,
  researchSearchQuery,
  selectedResearchCandidateIds,
  browserPresentation,
  onSessionChange,
  onSnapshotChange,
  onResearchSearchQueryChange,
  onSelectedResearchCandidateIdsChange,
  onStartResearchSearch,
  onStopResearchSearch,
  onBrowserPresentationChange,
  onCreateReviewBatch,
  onSaveLiterature,
  literatureSearches,
  literatureCandidates,
  onAcquireSinglePaper,
  onNotice,
}: {
  session: SideraInstitutionSessionState | null;
  snapshots: Record<SideraInstitutionSearchSource, SideraInstitutionSearchSnapshot | null>;
  researchSearchState: SideraResearchSearchState | null;
  researchSearchQuery: string;
  selectedResearchCandidateIds: string[];
  browserPresentation: SideraInstitutionBrowserPresentation;
  onSessionChange: (state: SideraInstitutionSessionState) => void;
  onSnapshotChange: (snapshot: SideraInstitutionSearchSnapshot) => void;
  onResearchSearchQueryChange: (query: string) => void;
  onSelectedResearchCandidateIdsChange: (ids: string[]) => void;
  onStartResearchSearch: (
    query: string,
    startReason: SideraResearchSearchStartReason,
    filters: SideraResearchSearchFilters,
    resultLimit: 40 | 100,
  ) => Promise<SideraResearchSearchState>;
  onStopResearchSearch: () => Promise<SideraResearchSearchState>;
  onBrowserPresentationChange: (presentation: SideraInstitutionBrowserPresentation) => void;
  onCreateReviewBatch: (
    snapshot: SideraResearchSearchSnapshot,
    candidateIds: string[],
  ) => Promise<void>;
  onSaveLiterature?: (snapshot: SideraResearchSearchSnapshot, ids: string[], onlineOnly?: boolean) => void;
  literatureSearches?: LiteratureSearch[];
  literatureCandidates?: LiteratureCandidate[];
  onAcquireSinglePaper: (snapshot: SideraResearchSearchSnapshot, candidate: SideraNormalizedCandidateDraft) => Promise<void>;
  onNotice: AppNoticeHandler;
}) {
  type InstitutionWorkspaceMode = SideraInstitutionSearchSource | "database-direct";
  const [selectedSource, setSelectedSource] = useState<InstitutionWorkspaceMode>("academic-discovery");
  const [sessionBusy, setSessionBusy] = useState(false);
  const [researchReviewBusy, setResearchReviewBusy] = useState(false);
  const [connectionDrawerOpen, setConnectionDrawerOpen] = useState(false);
  const [connectionDrawerSurfaceHeld, setConnectionDrawerSurfaceHeld] = useState(false);
  const connectionDrawerReleaseTimerRef = useRef<number | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [researchRecordKinds, setResearchRecordKinds] = useState<SideraResearchFilterKind[]>(
    DEFAULT_SIDERA_RESEARCH_FILTERS.recordKinds,
  );
  const [researchYearFrom, setResearchYearFrom] = useState("");
  const [researchYearTo, setResearchYearTo] = useState("");
  const [researchResultLimit, setResearchResultLimit] = useState<40 | 100>(40);
  const [researchDisplayOrder, setResearchDisplayOrder] = useState<SideraResearchDisplayOrder>("source-return-order");
  const [browserState, setBrowserState] = useState<SideraInstitutionBrowserState | null>(null);
  const [browserAddressDraft, setBrowserAddressDraft] = useState("");
  const [browserBusy, setBrowserBusy] = useState(false);
  const [browserVisibilityDiagnostic, setBrowserVisibilityDiagnostic] = useState<{
    target: "visible" | "hidden";
    attempts: number;
    message: string;
  } | null>(null);
  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const [splitRatio, setSplitRatio] = useState(() => {
    try {
      return parseSideraInstitutionBrowserLayout(
        window.localStorage.getItem(SIDERA_INSTITUTION_BROWSER_LAYOUT_STORAGE_KEY),
      );
    } catch {
      return SIDERA_INSTITUTION_BROWSER_DEFAULT_RATIO;
    }
  });
  const [splitHostWidth, setSplitHostWidth] = useState(() => window.innerWidth);
  const [narrowPane, setNarrowPane] = useState<SideraInstitutionNarrowPane>("native");
  const browserHostRef = useRef<HTMLDivElement | null>(null);
  const splitHostRef = useRef<HTMLDivElement | null>(null);
  const browserBoundsRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const browserVisibilitySequenceRef = useRef(0);
  const browserVisibilityDesiredRef = useRef(false);
  const dividerFrameRef = useRef(0);
  const dividerClientXRef = useRef<number | null>(null);
  const searchSource = selectedSource === "database-direct" ? null : selectedSource;
  const snapshot = searchSource ? snapshots[searchSource] : null;
  const activeSearch = snapshots.catalog?.status === "searching" ? snapshots.catalog : null;
  const displayedResearchSnapshot = researchSearchState?.displayedSnapshot ?? null;
  const activeResearchAttempt = researchSearchState?.activeAttempt ?? null;
  const researchSearchActive = Boolean(activeResearchAttempt);
  const searching = researchSearchActive || Boolean(activeSearch);
  const databaseAuth = session?.databaseAuth;
  const academicDiscoveryAuth = session?.academicDiscoveryAuth;
  const libraryAccountAuth = session?.libraryAccountAuth;
  const databaseSessionReady = databaseAuth?.status === "ready";
  const activeConnection = session?.activeConnection ?? null;
  const activeDatabaseConnection = activeConnection?.goal === "database-access"
    ? activeConnection
    : null;
  const activeDiscoveryConnection = activeConnection?.goal === "discovery-fulltext"
    && !isTerminalInstitutionConnectionPhase(activeConnection.phase)
    && session?.discoveryAuthWindowVisible
    ? activeConnection
    : null;
  const activeAuth = session?.authModalVisible && session.activeAuthKind === "library-account"
    ? libraryAccountAuth
    : selectedSource === "academic-discovery"
      ? academicDiscoveryAuth
      : databaseAuth;
  const sourceReadiness = searchSource
    ? session?.sourceReadiness?.find((value) => value.source === searchSource)
    : null;
  const academicBackendReadiness = researchSearchActive
    ? "starting"
    : displayedResearchSnapshot?.status === "complete"
      ? "ready"
      : displayedResearchSnapshot?.status === "partial"
        ? "partial"
        : researchSearchState?.lastFailure?.status === "failed"
          ? "failed"
          : "uninitialized";
  const adapterId = selectedSource === "academic-discovery"
    ? SIDERA_RESEARCH_ACADEMIC_CONNECTOR_ID
    : selectedSource === "catalog"
      ? SIDERA_INSTITUTION_CATALOG_ADAPTER_ID
      : "whu-database-directory-v1";
  const activeBrowserTab = browserState?.tabs.find((tab) => tab.id === browserState.activeTabId) ?? null;
  const managedPopupNotices = (browserState?.popups ?? [])
    .filter((popup) => popup.phase !== "closed")
    .slice(-3);
  const splitLayout = useMemo(
    () => resolveSideraInstitutionSplitLayout(splitHostWidth, splitRatio),
    [splitHostWidth, splitRatio],
  );
  const setConnectionDrawerPresentation = useCallback((open: boolean) => {
    if (connectionDrawerReleaseTimerRef.current !== null) {
      window.clearTimeout(connectionDrawerReleaseTimerRef.current);
      connectionDrawerReleaseTimerRef.current = null;
    }
    if (open) {
      setConnectionDrawerSurfaceHeld(true);
      setConnectionDrawerOpen(true);
      return;
    }
    setConnectionDrawerOpen(false);
    const releaseDelay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 230;
    connectionDrawerReleaseTimerRef.current = window.setTimeout(() => {
      setConnectionDrawerSurfaceHeld(false);
      connectionDrawerReleaseTimerRef.current = null;
    }, releaseDelay);
  }, []);

  useEffect(() => () => {
    if (connectionDrawerReleaseTimerRef.current !== null) {
      window.clearTimeout(connectionDrawerReleaseTimerRef.current);
    }
  }, []);

  const browserSurfaceVisible = browserPresentation !== "closed"
    && !connectionDrawerSurfaceHeld
    && (browserPresentation === "immersive" || !splitLayout.narrow || narrowPane === "browser");
  const workspaceStyle = {
    "--institution-native-pane-width": `${splitLayout.nativeWidth}px`,
  } as CSSProperties;

  useEffect(() => {
    if (!isDesktopRuntime()) return undefined;
    let disposed = false;
    const unlistens: Array<() => void> = [];
    void Promise.all([
      listenSideraInstitutionBrowser((next) => {
        if (!disposed) setBrowserState(next);
      }),
      listenSideraInstitutionDownloads((record) => {
        if (disposed) return;
        setBrowserState((current) => current ? {
          ...current,
          downloads: [record, ...current.downloads.filter((item) => item.id !== record.id)]
            .sort((left, right) => right.createdAtMs - left.createdAtMs),
          updatedAtMs: Date.now(),
        } : current);
      }),
    ]).then((rows) => unlistens.push(...rows)).catch(() => undefined);
    void getSideraInstitutionBrowserState().then((next) => {
      if (!disposed) setBrowserState(next);
    }).catch(() => undefined);
    return () => {
      disposed = true;
      unlistens.forEach((unlisten) => unlisten());
    };
  }, []);

  useEffect(() => {
    setBrowserAddressDraft(activeBrowserTab?.address ?? "");
  }, [activeBrowserTab?.id, activeBrowserTab?.address]);

  const reconcileBrowserSurfaceVisibility = useCallback(async (
    visible: boolean,
    reportFailure = true,
  ) => {
    const sequence = browserVisibilitySequenceRef.current + 1;
    browserVisibilitySequenceRef.current = sequence;
    browserVisibilityDesiredRef.current = visible;
    const retryDelays = visible ? [0] : [0, 45, 120];
    let failureMessage = visible
      ? "SIDERA_INSTITUTION_BROWSER_SHOW_FAILED"
      : "SIDERA_INSTITUTION_BROWSER_HIDE_FAILED";
    for (let attempt = 0; attempt < retryDelays.length; attempt += 1) {
      const delay = retryDelays[attempt];
      if (delay > 0) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, delay));
      }
      if (
        sequence !== browserVisibilitySequenceRef.current
        || browserVisibilityDesiredRef.current !== visible
      ) return false;
      try {
        const next = await setSideraInstitutionBrowserShellVisible(visible);
        if (
          sequence !== browserVisibilitySequenceRef.current
          || browserVisibilityDesiredRef.current !== visible
        ) return false;
        if (next.visible !== visible) {
          failureMessage = visible
            ? "SIDERA_INSTITUTION_BROWSER_SHOW_STATE_MISMATCH"
            : "SIDERA_INSTITUTION_BROWSER_HIDE_STATE_MISMATCH";
          continue;
        }
        setBrowserState(next);
        setBrowserVisibilityDiagnostic(null);
        return true;
      } catch (error) {
        failureMessage = error instanceof Error
          ? error.message
          : typeof error === "string"
            ? error
            : failureMessage;
      }
    }
    if (
      sequence !== browserVisibilitySequenceRef.current
      || browserVisibilityDesiredRef.current !== visible
    ) return false;
    setBrowserVisibilityDiagnostic({
      target: visible ? "visible" : "hidden",
      attempts: retryDelays.length,
      message: failureMessage,
    });
    if (reportFailure) {
      onNotice(
        visible
          ? "机构浏览器显示失败，请查看技术诊断后重试。"
          : "机构浏览器未能安全隐藏；页面保持当前布局，请查看技术诊断后重试。",
        "error",
        { dismissAfterMs: 8_000 },
      );
    }
    return false;
  }, [onNotice]);

  async function setBrowserPresentation(next: SideraInstitutionBrowserPresentation) {
    if (next === "closed" && isDesktopRuntime()) {
      const hidden = await reconcileBrowserSurfaceVisibility(false);
      if (!hidden) return false;
    }
    if (next !== "closed" && splitLayout.narrow) setNarrowPane("browser");
    onBrowserPresentationChange(next);
    return true;
  }

  useLayoutEffect(() => {
    const host = splitHostRef.current;
    if (!host) return undefined;
    const update = () => {
      const width = host.getBoundingClientRect().width;
      if (width > 0) setSplitHostWidth((current) => Math.abs(current - width) < 1 ? current : width);
    };
    const observer = new ResizeObserver(update);
    observer.observe(host);
    window.addEventListener("resize", update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  useLayoutEffect(() => {
    if (!isDesktopRuntime()) return undefined;
    void reconcileBrowserSurfaceVisibility(browserSurfaceVisible);
    return undefined;
  }, [browserSurfaceVisible, reconcileBrowserSurfaceVisibility]);

  useEffect(() => () => {
    if (!isDesktopRuntime()) return;
    const sequence = browserVisibilitySequenceRef.current + 1;
    browserVisibilitySequenceRef.current = sequence;
    browserVisibilityDesiredRef.current = false;
    void (async () => {
      for (const delay of [0, 45, 120]) {
        if (delay > 0) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, delay));
        }
        if (sequence !== browserVisibilitySequenceRef.current) return;
        try {
          await setSideraInstitutionBrowserShellVisible(false);
          return;
        } catch {
          // Unmount cleanup is bounded; an active workspace reports its own diagnostic.
        }
      }
    })();
  }, []);

  useEffect(() => {
    if (!browserSurfaceVisible || !browserHostRef.current || !isDesktopRuntime()) return undefined;
    let frame = 0;
    browserBoundsRef.current = null;
    const update = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const rect = browserHostRef.current?.getBoundingClientRect();
        if (!rect || rect.width < 120 || rect.height < 120) return;
        const nextBounds = {
          x: Math.max(0, rect.left),
          y: Math.max(0, rect.top),
          width: rect.width,
          height: rect.height,
        };
        const currentBounds = browserBoundsRef.current;
        if (currentBounds && [
          Math.abs(currentBounds.x - nextBounds.x),
          Math.abs(currentBounds.y - nextBounds.y),
          Math.abs(currentBounds.width - nextBounds.width),
          Math.abs(currentBounds.height - nextBounds.height),
        ].every((delta) => delta < 1)) return;
        browserBoundsRef.current = nextBounds;
        void setSideraInstitutionBrowserShellBounds(nextBounds).catch(() => undefined);
      });
    };
    const observer = new ResizeObserver(update);
    observer.observe(browserHostRef.current);
    window.addEventListener("resize", update);
    update();
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [browserSurfaceVisible]);

  function persistSplitRatio(nextRatio: number) {
    try {
      window.localStorage.setItem(
        SIDERA_INSTITUTION_BROWSER_LAYOUT_STORAGE_KEY,
        serializeSideraInstitutionBrowserLayout(nextRatio),
      );
    } catch {
      // A blocked storage backend must not prevent the workspace from resizing.
    }
  }

  function ratioFromClientX(clientX: number) {
    const rect = splitHostRef.current?.getBoundingClientRect();
    if (!rect) return splitLayout.ratio;
    const availableWidth = Math.max(1, rect.width - SIDERA_INSTITUTION_BROWSER_DIVIDER_WIDTH);
    return resolveSideraInstitutionSplitLayout(
      rect.width,
      (clientX - rect.left) / availableWidth,
    ).ratio;
  }

  function handleDividerPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    dividerClientXRef.current = event.clientX;
    if (dividerFrameRef.current) return;
    dividerFrameRef.current = window.requestAnimationFrame(() => {
      dividerFrameRef.current = 0;
      const clientX = dividerClientXRef.current;
      if (clientX !== null) setSplitRatio(ratioFromClientX(clientX));
    });
  }

  function finishDividerDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (dividerFrameRef.current) window.cancelAnimationFrame(dividerFrameRef.current);
    dividerFrameRef.current = 0;
    dividerClientXRef.current = null;
    const nextRatio = ratioFromClientX(event.clientX);
    setSplitRatio(nextRatio);
    persistSplitRatio(nextRatio);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleDividerKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home"].includes(event.key)) return;
    event.preventDefault();
    const requestedRatio = event.key === "Home"
      ? SIDERA_INSTITUTION_BROWSER_DEFAULT_RATIO
      : splitLayout.ratio + (event.key === "ArrowLeft" ? -0.02 : 0.02);
    const nextRatio = resolveSideraInstitutionSplitLayout(splitHostWidth, requestedRatio).ratio;
    setSplitRatio(nextRatio);
    persistSplitRatio(nextRatio);
  }

  async function openInstitutionConnection(
    goal: "database-access" | "library-account" | "discovery-fulltext" = "database-access",
  ) {
    setSessionBusy(true);
    try {
      const next = await beginSideraInstitutionConnection(goal);
      onSessionChange(next);
    } catch (error) {
      onNotice(
        error instanceof Error
          ? error.message
          : goal === "database-access"
            ? "机构连接初始化失败。"
            : goal === "library-account"
              ? "个人图书馆连接初始化失败。"
              : "统一发现全文认证初始化失败。",
        "error",
        goal === "database-access" ? { scope: "institution-sso" } : undefined,
      );
    } finally {
      setSessionBusy(false);
    }
  }

  async function cancelActiveInstitutionConnection() {
    const transactionId = session?.activeConnection?.transactionId;
    if (!transactionId) {
      onNotice("当前没有可取消的机构连接事务。", "info");
      return;
    }
    try {
      const next = await cancelSideraInstitutionConnection(transactionId);
      onSessionChange(next);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "取消机构连接失败。", "error");
    }
  }

  async function cancelLegacyInstitutionAuthModal() {
    try {
      const next = await cancelSideraInstitutionAuth(session?.activeAuthKind ?? "library-account");
      onSessionChange(next);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "取消旧版认证窗口失败。", "error");
    }
  }

  async function cancelInstitutionBrowserAuthModal() {
    setBrowserBusy(true);
    try {
      setBrowserState(await cancelSideraInstitutionBrowserAuth());
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "取消机构浏览器认证窗口失败。", "error");
    } finally {
      setBrowserBusy(false);
    }
  }

  function selectedResearchFilters(): SideraResearchSearchFilters | null {
    if (researchRecordKinds.length === 0) {
      onNotice("请至少选择一种文献类型。", "info");
      return null;
    }
    const yearFrom = researchYearFrom.trim() ? Number(researchYearFrom) : null;
    const yearTo = researchYearTo.trim() ? Number(researchYearTo) : null;
    if ((yearFrom !== null && !Number.isInteger(yearFrom)) || (yearTo !== null && !Number.isInteger(yearTo))) {
      onNotice("年份必须填写为整数。", "info");
      return null;
    }
    if (yearFrom !== null && yearTo !== null && yearFrom > yearTo) {
      onNotice("起始年份不能晚于结束年份。", "info");
      return null;
    }
    return {
      recordKinds: researchRecordKinds,
      yearFrom,
      yearTo,
      fullTextOnly: false,
    };
  }

  async function runInstitutionSearch(
    startReason: SideraResearchSearchStartReason = "user-search",
  ) {
    if (!searchSource) return;
    if (searching) return;
    if (!researchSearchQuery.trim()) {
      onNotice("请输入机构检索词。", "info");
      return;
    }
    try {
      if (searchSource === "academic-discovery") {
        const filters = selectedResearchFilters();
        if (!filters) return;
        await onStartResearchSearch(
          researchSearchQuery.trim(),
          startReason,
          filters,
          researchResultLimit,
        );
        return;
      }
      let nextSession = session;
      if (!nextSession || nextSession.databaseAuth.status !== "ready") {
        nextSession = await beginSideraInstitutionConnection("database-access");
        onSessionChange(nextSession);
      }
      if (nextSession.databaseAuth.status !== "ready") {
        onNotice("请先完成数据库 SSO 登录；个人图书馆登录不能替代数据库检索会话。", "info");
        return;
      }
      const next = await startSideraInstitutionSearch(researchSearchQuery, searchSource);
      onSnapshotChange(next);
    } catch (error) {
      onNotice(
        error instanceof Error ? error.message : "机构检索启动失败。",
        "error",
        { scope: session?.databaseAuth.status === "ready" ? "institution-search" : "institution-sso" },
      );
    }
  }

  async function stopInstitutionSearch() {
    try {
      if (selectedSource === "academic-discovery" && researchSearchActive) {
        await onStopResearchSearch();
        return;
      }
      const next = await cancelSideraInstitutionSearch(activeSearch?.taskId);
      onSnapshotChange(next);
    } catch (error) {
      onNotice(
        error instanceof Error ? error.message : "停止机构检索失败。",
        "error",
        { scope: "institution-search" },
      );
    }
  }

  async function openRawResult(
    resultId: string,
    target: "record" | "full-text" = "record",
    mode: "embedded" | "system" = "embedded",
  ) {
    if (!searchSource) return;
    try {
      if (searchSource === "academic-discovery" && displayedResearchSnapshot) {
        const candidate = displayedResearchSnapshot.candidates.find((item) =>
          item.id === resultId
          || item.detailLocator === resultId
          || item.fullTextLocator === resultId
        );
        if (!candidate) throw new Error("原生论文候选已失效，请重新检索。");
        await openSideraResearchResult({
          candidateId: candidate.id,
          target,
          mode,
        });
        if (target === "record") {
          onNotice("已打开官方记录网页，仍需核对题名、DOI 与摘要；打开网页不等于核对成功或全文可用。", "info");
        }
        setBrowserState(await getSideraInstitutionBrowserState());
        void setBrowserPresentation("split");
        return;
      }
      await openSideraInstitutionResult({
        resultId,
        mode,
        source: searchSource,
        target,
      });
      setBrowserState(await getSideraInstitutionBrowserState());
      void setBrowserPresentation("split");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "原始记录已失效，请重新检索。", "error");
    }
  }

  async function addSelectedResearchCandidatesToReview() {
    if (!displayedResearchSnapshot || selectedResearchCandidateIds.length === 0) {
      onNotice("请先选择要加入审查的论文候选。", "info");
      return;
    }
    setResearchReviewBusy(true);
    try {
      await onCreateReviewBatch(displayedResearchSnapshot, selectedResearchCandidateIds);
    } finally {
      setResearchReviewBusy(false);
    }
  }

  async function resetInstitutionSession() {
    const previousPresentation = browserPresentation;
    const hidden = await setBrowserPresentation("closed");
    if (!hidden) return;
    if (!window.confirm("清除机构会话会移除 Sidera 内独立保存的武汉大学登录数据。论文库、设置和系统浏览器会话不受影响。是否继续？")) {
      void setBrowserPresentation(previousPresentation);
      return;
    }
    setSessionBusy(true);
    try {
      setBrowserState(await resetSideraInstitutionBrowser());
      const next = await resetSideraInstitutionSession();
      onSessionChange(next);
      for (const source of ["academic-discovery", "catalog"] as const) {
        onSnapshotChange({
          institutionId: "whu",
          adapterId: source === "academic-discovery"
            ? SIDERA_INSTITUTION_ACADEMIC_ADAPTER_ID
            : SIDERA_INSTITUTION_CATALOG_ADAPTER_ID,
          source,
          taskId: null,
          epoch: 0,
          sequence: 0,
          query: "",
          status: "idle",
          stage: "idle",
          sourceBuckets: [],
          items: [],
          code: "SIDERA_INSTITUTION_SEARCH_IDLE",
          message: "尚未开始机构检索。",
          startedAtMs: null,
          updatedAtMs: Date.now(),
          finishedAtMs: null,
        });
      }
      onNotice("机构会话数据已清除；下次使用需要重新认证。", "success");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "机构会话清除失败。", "error");
    } finally {
      setSessionBusy(false);
    }
  }

  async function openBlockedFallback() {
    if (!session?.fallbackTargetId) return;
    try {
      await openSideraInstitutionResult({
        resultId: session.fallbackTargetId,
        mode: "embedded",
      });
      setBrowserState(await getSideraInstitutionBrowserState());
      void setBrowserPresentation("split");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "机构浏览器备用入口打开失败。", "error");
    }
  }

  async function showCurrentInstitutionPage() {
    if (browserPresentation !== "closed") {
      if (splitLayout.narrow) setNarrowPane("browser");
      return;
    }
    setBrowserBusy(true);
    try {
      try {
        await openSideraInstitutionCurrentSource();
        setBrowserState(await getSideraInstitutionBrowserState());
      } catch {
        setBrowserState(await ensureSideraInstitutionBrowser(
          selectedSource === "database-direct" ? "database-sso" : "library-home",
        ));
      }
      void setBrowserPresentation("split");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "机构浏览器打开失败。", "error");
    } finally {
      setBrowserBusy(false);
    }
  }

  async function createBrowserTab(address?: string) {
    setBrowserBusy(true);
    try {
      setBrowserState(await createSideraInstitutionBrowserTab(address));
      void setBrowserPresentation("split");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "新建机构浏览器标签页失败。", "error");
    } finally {
      setBrowserBusy(false);
    }
  }

  async function selectBrowserTab(tabId: string) {
    try {
      setBrowserState(await selectSideraInstitutionBrowserTab(tabId));
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "机构浏览器标签页已失效。", "error");
    }
  }

  async function closeBrowserTab(tabId: string) {
    try {
      const next = await closeSideraInstitutionBrowserTab(tabId);
      setBrowserState(next);
      if (next.tabs.length === 0) setBrowserPresentation("closed");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "关闭机构浏览器标签页失败。", "error");
    }
  }

  async function submitBrowserAddress() {
    if (!activeBrowserTab || !browserAddressDraft.trim()) return;
    setBrowserBusy(true);
    try {
      setBrowserState(await navigateSideraInstitutionBrowserTab({
        tabId: activeBrowserTab.id,
        address: browserAddressDraft,
      }));
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "地址无法打开。", "error");
    } finally {
      setBrowserBusy(false);
    }
  }

  async function runBrowserNavigation(
    action: "back" | "forward" | "reload" | "stop",
  ) {
    if (!activeBrowserTab) return;
    try {
      const next = action === "back"
        ? await goBackSideraInstitutionBrowser(activeBrowserTab.id)
        : action === "forward"
          ? await goForwardSideraInstitutionBrowser(activeBrowserTab.id)
          : action === "stop"
            ? await stopSideraInstitutionBrowser(activeBrowserTab.id)
            : await reloadSideraInstitutionBrowser(activeBrowserTab.id);
      setBrowserState(next);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "机构浏览器导航操作失败。", "error");
    }
  }

  async function runDownloadAction(
    record: SideraInstitutionDownloadRecord,
    action: "cancel" | "retry" | "open" | "reveal",
  ) {
    try {
      if (action === "cancel") await cancelSideraInstitutionDownload(record.id);
      if (action === "retry") setBrowserState(await retrySideraInstitutionDownload(record.id));
      if (action === "open") await openSideraInstitutionDownload(record.id);
      if (action === "reveal") await revealSideraInstitutionDownload(record.id);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "下载操作失败。", "error");
    }
  }

  return (
    <section
      className="institution-workspace"
      data-browser-visible={browserPresentation !== "closed" ? "true" : "false"}
      data-browser-presentation={browserPresentation}
      data-narrow-pane={narrowPane}
    >
      {browserPresentation === "split" && splitLayout.narrow ? (
        <nav className="institution-narrow-switch" aria-label="机构资源工作面">
          <button
            type="button"
            className={narrowPane === "native" ? "is-active" : ""}
            aria-pressed={narrowPane === "native"}
            onClick={() => setNarrowPane("native")}
          >
            原生研究
          </button>
          <button
            type="button"
            className={narrowPane === "browser" ? "is-active" : ""}
            aria-pressed={narrowPane === "browser"}
            onClick={() => setNarrowPane("browser")}
          >
            机构网页
          </button>
        </nav>
      ) : null}
      <div ref={splitHostRef} className="institution-workspace__split" style={workspaceStyle}>
      <div className="institution-primary-command panel-card">
        <div className="institution-primary-command__heading">
          <Network size={16} />
          <div>
            <strong>{selectedSource === "catalog" ? "馆藏目录" : "统一学术发现"}</strong>
            <span>{selectedSource === "catalog" ? "图书与馆藏信息的次级工具" : "结构化论文检索"}</span>
          </div>
        </div>
        <div className="institution-primary-command__search">
          <input
            className="field-control"
            value={researchSearchQuery}
            maxLength={200}
            onChange={(event) => onResearchSearchQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void runInstitutionSearch("user-search");
            }}
            placeholder={selectedSource === "catalog"
              ? "检索图书与馆藏，例如：人工智能"
              : "检索期刊、会议和学位论文"}
            aria-label="武汉大学机构资源检索词"
          />
          {selectedSource === "academic-discovery" ? (
            <div className="institution-filter-anchor">
              <button
                type="button"
                className={filtersOpen ? "secondary-action is-active" : "secondary-action"}
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen((value) => !value)}
              >
                <SlidersHorizontal size={14} />筛选
              </button>
              {filtersOpen ? (
                <div className="institution-filter-popover" role="dialog" aria-label="机构论文筛选">
                  <strong>文献类型</strong>
                  <div className="institution-filter-kinds">
                    {([
                      ["journal-article", "期刊论文"],
                      ["conference-paper", "会议论文"],
                      ["thesis", "学位论文"],
                    ] as Array<[SideraResearchFilterKind, string]>).map(([kind, label]) => (
                      <label key={kind}>
                        <input
                          type="checkbox"
                          checked={researchRecordKinds.includes(kind)}
                          onChange={(event) => setResearchRecordKinds((current) => event.target.checked
                            ? [...current, kind]
                            : current.filter((value) => value !== kind))}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                  <strong>年份范围</strong>
                  <div className="institution-filter-years">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1000}
                      max={9999}
                      value={researchYearFrom}
                      onChange={(event) => setResearchYearFrom(event.target.value)}
                      placeholder="起始"
                      aria-label="起始年份"
                    />
                    <span>至</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1000}
                      max={9999}
                      value={researchYearTo}
                      onChange={(event) => setResearchYearTo(event.target.value)}
                      placeholder="结束"
                      aria-label="结束年份"
                    />
                  </div>
                  <strong>结果目标</strong>
                  <div className="institution-filter-limit" role="radiogroup" aria-label="结果目标上限">
                    {([40, 100] as const).map((limit) => (
                      <label key={limit}>
                        <input
                          type="radio"
                          name="institution-result-limit"
                          checked={researchResultLimit === limit}
                          onChange={() => setResearchResultLimit(limit)}
                        />
                        <span>{limit} 条</span>
                      </label>
                    ))}
                  </div>
                  <small>上限作用于过滤、归一化和去重后的论文候选。</small>
                </div>
              ) : null}
            </div>
          ) : null}
          {selectedSource === "academic-discovery" ? (
            <label className="institution-display-order">
              <span className="sr-only">展示排序</span>
              <select
                value={researchDisplayOrder}
                onChange={(event) => setResearchDisplayOrder(event.target.value as SideraResearchDisplayOrder)}
                aria-label="论文展示排序"
              >
                <option value="source-return-order">来源返回顺序</option>
                <option value="newest">最新</option>
                <option value="oldest">最早</option>
                <option value="title">题名</option>
              </select>
            </label>
          ) : null}
          <button
            className="primary-action"
            type="button"
            onClick={() => void runInstitutionSearch("user-search")}
            disabled={searching || sessionBusy}
          >
            {searching ? <Loader2 className="animate-spin" size={15} /> : <Search size={15} />}
            {searching ? "检索中" : "检索"}
          </button>
          {searching ? (
            <button className="secondary-action" type="button" onClick={() => void stopInstitutionSearch()}>
              <Square size={12} fill="currentColor" />停止
            </button>
          ) : null}
        </div>
      </div>

      <div className="institution-connection-strip panel-card" data-status={databaseAuth?.status ?? "idle"}>
        <div>
          <i aria-hidden="true" />
          <div>
            <strong>武汉大学 · {databaseSessionReady ? "已连接" : "未连接"}</strong>
            <span>{activeDatabaseConnection
              ? `${institutionConnectionPhaseLabel(activeDatabaseConnection.phase)} · ${activeDatabaseConnection.message}`
              : databaseAuth?.message ?? "连接状态尚未确认"}</span>
          </div>
        </div>
        <nav>
          <button
            type="button"
            className="secondary-action"
            onClick={() => void openInstitutionConnection("database-access")}
            disabled={sessionBusy}
          >
            {sessionBusy ? <Loader2 className="animate-spin" size={14} /> : <Link2 size={14} />}
            {databaseSessionReady ? "修复连接" : "连接机构"}
          </button>
          {activeDatabaseConnection && !isTerminalInstitutionConnectionPhase(activeDatabaseConnection.phase) ? (
            <button type="button" className="secondary-action" onClick={() => void cancelActiveInstitutionConnection()}>
              <X size={14} />取消
            </button>
          ) : null}
          <button
            type="button"
            className="secondary-action"
            aria-haspopup="dialog"
            aria-expanded={connectionDrawerOpen}
            aria-controls="institution-connections-sheet"
            onClick={() => setConnectionDrawerPresentation(true)}
          >
            <Settings size={14} />连接与来源
          </button>
        </nav>
      </div>

      <WorkbenchSideSheet
        id="institution-connections-sheet"
        open={connectionDrawerOpen}
        onOpenChange={setConnectionDrawerPresentation}
        title="连接与来源"
        description="认证能力、辅助入口与脱敏诊断"
        closeLabel="关闭连接与来源"
        bodyClassName="institution-connection-drawer-content"
      >
            <section>
              <h3>机构能力</h3>
              <div className="institution-capability-list">
                {([
                  ["数据库访问", databaseAuth],
                  ["统一发现全文", academicDiscoveryAuth],
                  ["个人图书馆", libraryAccountAuth],
                ] as Array<[string, SideraInstitutionAuthState | undefined]>).map(([label, state]) => (
                  <div key={label} data-status={state?.status ?? "idle"}>
                    <span>{label}</span><strong>{institutionAuthStatusLabel(state?.status)}</strong><small>{state?.message ?? "尚未观察"}</small>
                  </div>
                ))}
              </div>
              <div className="institution-drawer-actions">
                <button type="button" onClick={() => void openInstitutionConnection("database-access")}>连接数据库</button>
                <button type="button" onClick={() => void openInstitutionConnection("library-account")}>登录个人图书馆</button>
                {activeDiscoveryConnection ? (
                  <button type="button" onClick={() => void openInstitutionConnection("discovery-fulltext")}>聚焦全文身份验证</button>
                ) : null}
              </div>
            </section>
            <section>
              <h3>来源与次级工具</h3>
              <button
                type="button"
                className="institution-source-tool"
                onClick={() => { setSelectedSource("academic-discovery"); setConnectionDrawerPresentation(false); }}
              ><strong>统一学术发现</strong><span>当前唯一自动结构化检索连接器</span></button>
              <button
                type="button"
                className="institution-source-tool"
                onClick={() => { setSelectedSource("catalog"); setConnectionDrawerPresentation(false); }}
              ><strong>馆藏目录</strong><span>图书与馆藏信息，不进入论文题录</span></button>
              <div className="institution-manual-sources">
                {[
                  ["Web of Science", "仅人工访问 · 尚无连接器"],
                  ["中国知网", "仅人工访问 · 尚无连接器"],
                  ["Scopus", "仅人工访问 · 尚无连接器"],
                ].map(([name, status]) => <div key={name}><strong>{name}</strong><span>{status}</span></div>)}
              </div>
              <div className="institution-drawer-actions">
                <button type="button" onClick={() => {
                  void showCurrentInstitutionPage();
                  setConnectionDrawerPresentation(false);
                }}>{browserPresentation === "closed" ? "显示机构浏览器" : "聚焦机构浏览器"}</button>
                {browserPresentation !== "closed" ? <button type="button" onClick={() => void setBrowserPresentation("closed")}>隐藏机构浏览器</button> : null}
              </div>
            </section>
            <details>
              <summary>技术诊断</summary>
              <code>{adapterId}</code>
              <p>{sourceReadiness?.message ?? "来源状态等待检索验证。"}</p>
              {browserVisibilityDiagnostic ? (
                <p>
                  <code>
                    browser-surface-{browserVisibilityDiagnostic.target}
                    {` · attempts=${browserVisibilityDiagnostic.attempts} · ${browserVisibilityDiagnostic.message}`}
                  </code>
                </p>
              ) : null}
              {session?.activeConnection ? (
                <p><code>{session.activeConnection.phase} · {session.activeConnection.code}</code></p>
              ) : null}
              {session?.connectionVerificationTrace?.length ? (
                <ol className="institution-verification-trace">
                  {session.connectionVerificationTrace.slice(-12).map((event, index) => (
                    <li key={`${event.transactionId}-${event.timestampMs}-${index}`}>
                      <code>{event.stage}</code>
                      {` · ${event.surface} · ${event.verdict} · ${event.reasonCode} · #${event.attempt || "-"} · ${event.elapsedMs}ms`}
                    </li>
                  ))}
                </ol>
              ) : null}
              {session?.navigationTrace?.length ? (
                <ol>{session.navigationTrace.slice(-7).map((event, index) => <li key={`${event.generation}-${event.timestampMs}-${index}`}>{event.phase} · {event.host}{event.path}</li>)}</ol>
              ) : null}
              <small>仅显示脱敏判定码、耗时、主机、路径和状态；不保存页面文本、查询参数、ticket、Cookie、表单、账号或凭据。</small>
            </details>
            <footer>
              <button
                type="button"
                className="danger-action"
                onClick={() => void resetInstitutionSession()}
                disabled={sessionBusy || searching}
              >显式清除机构会话</button>
            </footer>
      </WorkbenchSideSheet>

      <div className="institution-hero panel-card">
        <div className="institution-hero__copy">
          <div className="panel-title"><Network size={17} />武汉大学机构资源</div>
          <p>后台连接器复用隔离的官方机构会话，原生检索结果仅保存在当前运行内存中。</p>
          <div className="institution-boundary-note">正常检索不会打开网页；只有官方登录、原始记录核对和全文跳转会显示机构页面。所选结果可加入独立审查库，但不会写入主论文库或调用 AI Provider。</div>
        </div>
        <div className="institution-session-state" data-status={databaseAuth?.status ?? "idle"}>
          <span>数据库 SSO · {institutionAuthStatusLabel(databaseAuth?.status)}</span>
          <strong>{databaseAuth?.message ?? "首次检索前需要在 Sidera 内完成数据库 SSO。"}</strong>
          <small>
            统一发现全文身份 · {academicDiscoveryAuth?.status && academicDiscoveryAuth.status !== "idle"
              ? institutionAuthStatusLabel(academicDiscoveryAuth.status)
              : "待确认"}
            {academicDiscoveryAuth?.currentHost ? ` · ${academicDiscoveryAuth.currentHost}` : ""}
            <br />个人图书馆 · {institutionAuthStatusLabel(libraryAccountAuth?.status)}
            {libraryAccountAuth?.currentHost ? ` · ${libraryAccountAuth.currentHost}` : ""}
          </small>
          {session?.navigationTrace?.length ? (
            <details>
              <summary>脱敏导航轨迹 · 最近 {session.navigationTrace.length} 条</summary>
              <ol>
                {session.navigationTrace.slice(-10).map((event, index) => (
                  <li key={`${event.generation}-${event.navigationId ?? "none"}-${event.timestampMs}-${index}`}>
                    <code>{event.phase}</code>
                    {` · ${event.host}${event.path}`}
                    {event.redirected ? " · redirect" : ""}
                    {event.webErrorStatus ? ` · ${event.webErrorStatus}` : ""}
                  </li>
                ))}
              </ol>
              <small>轨迹仅保留主机与路径；查询参数、ticket、Cookie、账号和密码不会进入前端。</small>
            </details>
          ) : null}
        </div>
      </div>

      <div className="institution-toolbar panel-card">
        <div className="institution-source-switch" role="tablist" aria-label="机构检索来源">
          {([
            ["academic-discovery", "统一学术发现", "原生论文结果与全文路线"],
            ["database-direct", "数据库直达", "WOS 等官方数据库入口"],
            ["catalog", "馆藏目录", "图书与馆藏信息"],
          ] as const).map(([source, label, description]) => {
            const readiness = source === "database-direct"
              ? null
              : session?.sourceReadiness?.find((value) => value.source === source);
            const sourceSnapshot = source === "database-direct" ? null : snapshots[source];
            return (
              <button
                key={source}
                type="button"
                role="tab"
                aria-selected={selectedSource === source}
                className={selectedSource === source ? "is-active" : ""}
                onClick={() => setSelectedSource(source)}
              >
                <span>{label}</span>
                <small>{description}</small>
                <em data-status={source === "academic-discovery"
                  ? academicBackendReadiness
                  : source === "database-direct" && databaseAuth?.status === "ready"
                    ? "ready"
                    : readiness?.status ?? "uninitialized"}>
                  {source === "academic-discovery" && researchSearchActive
                    ? "检索中"
                    : source === "academic-discovery" && (displayedResearchSnapshot?.status === "complete" || displayedResearchSnapshot?.status === "partial")
                      ? `${displayedResearchSnapshot.candidates.length} 条候选`
                    : sourceSnapshot?.status === "searching"
                    ? "检索中"
                    : source === "database-direct" && databaseAuth?.status === "ready"
                      ? "入口已就绪"
                    : source === "database-direct"
                      ? "待登录"
                    : readiness?.status === "ready"
                      ? source === "academic-discovery" ? "检索可用" : "已确认"
                      : readiness?.status === "partial"
                        ? "部分可用"
                        : readiness?.status === "failed"
                          ? "不可用"
                          : "待检查"}
                </em>
              </button>
            );
          })}
        </div>
        <div className="institution-source-readiness" data-status={selectedSource === "academic-discovery"
          ? academicBackendReadiness
          : selectedSource === "database-direct" && databaseAuth?.status === "ready"
            ? "ready"
            : sourceReadiness?.status ?? "uninitialized"}>
          <strong>{selectedSource === "academic-discovery" ? "统一学术发现" : selectedSource === "database-direct" ? "数据库直达" : "馆藏目录"}</strong>
          <span>{selectedSource === "database-direct"
            ? "仅登记官方入口、资源类型和当前能力；WOS 等供应商高级检索适配器留到 P6。"
            : selectedSource === "academic-discovery"
              ? activeResearchAttempt?.message
                ?? displayedResearchSnapshot?.message
                ?? researchSearchState?.lastFailure?.message
                ?? "由后台连接器解析期刊论文、会议论文和学位论文；类型不明记录会被排除并标记部分完成。"
              : sourceReadiness?.message ?? "用于查询图书、期刊馆藏和索书信息，不进入论文题录导入。"}</span>
          {selectedSource === "academic-discovery" ? (
            <small data-status={academicDiscoveryAuth?.status ?? "idle"}>
              机构全文身份 · {academicDiscoveryAuth?.status && academicDiscoveryAuth.status !== "idle"
                ? institutionAuthStatusLabel(academicDiscoveryAuth.status)
                : "待确认"} · {academicDiscoveryAuth?.message ?? "检索可用性与全文身份将分别确认。"}
              {session?.discoveryAuthWindowVisible ? " · 认证窗口已打开" : ""}
            </small>
          ) : null}
        </div>
        {selectedSource !== "database-direct" ? <div className="institution-search-row">
          <input
            className="field-control"
            value={researchSearchQuery}
            maxLength={200}
            onChange={(event) => onResearchSearchQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void runInstitutionSearch("user-search");
            }}
            placeholder={selectedSource === "academic-discovery"
              ? "检索学术论文，例如：人工智能 / machine learning"
              : "检索图书与馆藏，例如：人工智能 / machine learning"}
            aria-label="武汉大学机构资源检索词"
          />
          <button className="primary-action" type="button" onClick={() => void runInstitutionSearch("user-search")} disabled={searching || sessionBusy}>
            {searching ? <Loader2 className="animate-spin" size={15} /> : <Search size={15} />}
            {searching ? "检索中" : selectedSource === "academic-discovery" ? "检索学术论文" : "检索馆藏目录"}
          </button>
          {searching ? (
            <button className="secondary-action" type="button" onClick={() => void stopInstitutionSearch()}>
              <Square size={12} fill="currentColor" />停止
            </button>
          ) : null}
        </div> : null}
        <div className="institution-toolbar__actions">
          <button className="secondary-action" type="button" onClick={() => void openInstitutionConnection("database-access")} disabled={sessionBusy}>
            {sessionBusy ? <Loader2 className="animate-spin" size={14} /> : <Globe2 size={14} />}
            {databaseSessionReady ? "打开数据库会话" : "登录数据库 SSO"}
          </button>
          <button className="secondary-action" type="button" onClick={() => void openInstitutionConnection("library-account")} disabled={sessionBusy}>
            <BookOpen size={14} />
            {libraryAccountAuth?.status === "ready" ? "打开我的图书馆" : "登录我的图书馆"}
          </button>
          <button
            className="secondary-action"
            type="button"
            onClick={() => void showCurrentInstitutionPage()}
            disabled={browserBusy}
          >
            {browserBusy ? <Loader2 className="animate-spin" size={14} /> : <Globe2 size={14} />}
            {browserPresentation === "closed" ? "打开机构浏览器" : splitLayout.narrow && narrowPane === "native" ? "查看机构网页" : "机构网页已在侧栏"}
          </button>
          {browserState?.authModalVisible ? (
            <button className="secondary-action" type="button" onClick={() => void cancelInstitutionBrowserAuthModal()} disabled={browserBusy}>
              <X size={14} />取消浏览器认证
            </button>
          ) : null}
          {session?.authModalVisible ? (
            <button className="secondary-action" type="button" onClick={() => void cancelLegacyInstitutionAuthModal()}>
              <X size={14} />取消旧版认证
            </button>
          ) : null}
          <button className="secondary-action" type="button" onClick={() => void resetInstitutionSession()} disabled={sessionBusy || searching}>
            <RefreshCw size={14} />清除机构会话
          </button>
          <span className="institution-adapter-badge">{adapterId}</span>
        </div>
      </div>

      {session?.fallbackTargetId ? (
        <div className="institution-fallback" role="status">
          <AlertTriangle size={15} />
          <span>{session.code === "SIDERA_INSTITUTION_AUTH_NAVIGATION_FAILED"
            ? `官方认证跳转失败：${session.fallbackDisplayUrl ?? "外部页面"}`
            : `当前跳转不受内嵌连接器支持：${session.fallbackDisplayUrl ?? "外部页面"}`}</span>
          <button type="button" onClick={() => void openBlockedFallback()}>在机构浏览器打开</button>
        </div>
      ) : null}

      {browserPresentation === "split" && !splitLayout.narrow ? (
        <div
          className="institution-browser-resizer"
          role="separator"
          aria-label="调整原生研究与机构网页宽度"
          aria-orientation="vertical"
          aria-valuemin={30}
          aria-valuemax={70}
          aria-valuenow={Math.round(splitLayout.ratio * 100)}
          tabIndex={0}
          onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
          onPointerMove={handleDividerPointerMove}
          onPointerUp={finishDividerDrag}
          onPointerCancel={finishDividerDrag}
          onKeyDown={handleDividerKeyDown}
        >
          <span />
        </div>
      ) : null}

      {browserPresentation !== "closed" ? (
        <div className="institution-browser-shell" aria-label="Sidera 共享机构浏览器">
          <div className="institution-browser-tabs" role="tablist" aria-label="机构浏览器标签页">
            <div className="institution-browser-tabs__scroll">
              {browserState?.tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={browserState.activeTabId === tab.id}
                  className={browserState.activeTabId === tab.id ? "is-active" : ""}
                  onClick={() => void selectBrowserTab(tab.id)}
                  title={tab.title || tab.address}
                >
                  {tab.loading ? <Loader2 className="animate-spin" size={12} /> : <Globe2 size={12} />}
                  <span>{tab.title || tab.address || "新标签页"}</span>
                  <X
                    size={12}
                    role="button"
                    aria-label={`关闭 ${tab.title || "标签页"}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      void closeBrowserTab(tab.id);
                    }}
                  />
                </button>
              ))}
            </div>
            <button type="button" className="institution-browser-icon-button" onClick={() => void createBrowserTab()} title="新标签页">
              <Plus size={15} />
            </button>
            <button
              type="button"
              className={downloadsOpen ? "institution-browser-icon-button is-active" : "institution-browser-icon-button"}
              onClick={() => setDownloadsOpen((value) => !value)}
              title="下载"
            >
              <Download size={15} />
              {browserState?.downloads.some((item) => item.status === "downloading") ? <i /> : null}
            </button>
            <button
              type="button"
              className="institution-browser-return"
              onClick={() => void setBrowserPresentation(browserPresentation === "immersive" ? "split" : "immersive")}
            >
              {browserPresentation === "immersive" ? "返回双栏" : "沉浸网页"}
            </button>
            <button
              type="button"
              className="institution-browser-icon-button"
              onClick={() => void setBrowserPresentation("closed")}
              title="关闭网页"
              aria-label="关闭机构网页"
            >
              <X size={15} />
            </button>
          </div>
          <div className="institution-browser-navigation">
            <button type="button" onClick={() => void runBrowserNavigation("back")} disabled={!activeBrowserTab?.canGoBack} title="后退"><ArrowLeft size={15} /></button>
            <button type="button" onClick={() => void runBrowserNavigation("forward")} disabled={!activeBrowserTab?.canGoForward} title="前进"><ArrowRight size={15} /></button>
            <button type="button" onClick={() => void runBrowserNavigation(activeBrowserTab?.loading ? "stop" : "reload")} disabled={!activeBrowserTab} title={activeBrowserTab?.loading ? "停止" : "刷新"}>
              {activeBrowserTab?.loading ? <X size={15} /> : <RefreshCw size={15} />}
            </button>
            <button type="button" onClick={() => void openInstitutionConnection("database-access")} title="数据库导航"><Home size={15} /></button>
            <form onSubmit={(event) => { event.preventDefault(); void submitBrowserAddress(); }}>
              <Globe2 size={14} />
              <input
                value={browserAddressDraft}
                onChange={(event) => setBrowserAddressDraft(event.target.value)}
                spellCheck={false}
                aria-label="机构浏览器地址"
                placeholder="输入网址或域名"
              />
            </form>
            <span>{browserState?.profileId ?? "institution-shared-v1"}</span>
          </div>
          {browserState?.authModalVisible ? (
            <div className="institution-browser-auth-status" role="status">
              <Loader2 className="animate-spin" size={14} />
              <span>认证窗口正在处理必须保留弹窗语义的官方登录。</span>
              <code>{browserState.authModalAddress ?? "official-auth"}</code>
              <button type="button" onClick={() => void cancelInstitutionBrowserAuthModal()} disabled={browserBusy}>取消</button>
            </div>
          ) : null}
          {managedPopupNotices.length ? (
            <div className="institution-browser-popup-status" role="status">
              {managedPopupNotices.map((popup) => (
                <div key={`${popup.popupId}-${popup.generation}`} data-phase={popup.phase}>
                  <span>{popup.phase === "transient" ? "兼容桥接窗口" : popup.phase === "failed" ? "弹窗导航失败" : "兼容弹窗已保留"}</span>
                  <code>{popup.location.origin}{popup.location.path}</code>
                  <small>{popup.code}</small>
                </div>
              ))}
            </div>
          ) : null}
          {downloadsOpen ? (
            <div className="institution-download-drawer" aria-label="机构下载暂存区">
              <header>
                <div><strong>机构下载暂存区</strong><span>文件、哈希与来源清单为后续沉浸式阅读准备。</span></div>
                <button type="button" onClick={() => setDownloadsOpen(false)}><X size={14} /></button>
              </header>
              <div className="institution-download-list">
                {browserState?.downloads.length ? browserState.downloads.map((record) => (
                  <article key={record.id} data-status={record.status}>
                    <Download size={15} />
                    <div>
                      <strong>{record.fileName}</strong>
                      <span>{institutionDownloadStatusLabel(record.status)} · {formatInstitutionFileSize(record.sizeBytes)} · {record.provenance.resultTitle ?? record.provenance.sourceTitle ?? record.provenance.safeSourceUrl}</span>
                      {record.sha256 ? <code>SHA-256 {record.sha256}</code> : <small>{record.message}</small>}
                    </div>
                    <nav>
                      {record.status === "downloading" ? <button type="button" onClick={() => void runDownloadAction(record, "cancel")}>取消</button> : null}
                      {(record.status === "failed" || record.status === "cancelled") && record.retryable ? <button type="button" onClick={() => void runDownloadAction(record, "retry")}>重试</button> : null}
                      {record.status === "complete" ? <button type="button" onClick={() => void runDownloadAction(record, "open")}>打开</button> : null}
                      {record.status === "complete" ? <button type="button" onClick={() => void runDownloadAction(record, "reveal")}>定位</button> : null}
                    </nav>
                  </article>
                )) : <div className="institution-download-empty">尚无下载。网页触发的 PDF 或附件会进入此处，不会自动写入论文库。</div>}
              </div>
            </div>
          ) : null}
          <div ref={browserHostRef} className="institution-browser-host" aria-label="机构浏览器网页内容">
            <div className="institution-browser-host__placeholder">
              {activeAuth?.status === "failed" || activeAuth?.status === "cancelled" ? (
                <>
                  <AlertTriangle size={18} />
                  <div><strong>{activeAuth.code}</strong><span>{activeAuth.message}</span></div>
                </>
              ) : activeBrowserTab ? (
                <><Loader2 className="animate-spin" size={18} /><span>{activeBrowserTab.loading ? "网页正在加载…" : "网页表面正在同步…"}</span></>
              ) : (
                <><Globe2 size={18} /><span>新建标签页或打开数据库会话开始浏览。</span></>
              )}
            </div>
          </div>
        </div>
      ) : null}
      <div className="institution-native-results">
          {selectedSource === "academic-discovery" ? (
            <ResearchSearchNativeResults
              state={researchSearchState}
              selectedIds={selectedResearchCandidateIds}
              busy={researchReviewBusy}
              displayOrder={researchDisplayOrder}
              onSelectedIdsChange={onSelectedResearchCandidateIdsChange}
              onStop={() => void stopInstitutionSearch()}
              onRetry={() => void runInstitutionSearch("retry")}
              onAddToReview={() => void addSelectedResearchCandidatesToReview()}
              onSaveLiterature={onSaveLiterature}
              literatureSearches={literatureSearches}
              literatureCandidates={literatureCandidates}
              onAcquireSinglePaper={(candidate) => {
                const snapshot = researchSearchState?.displayedSnapshot;
                if (snapshot) void onAcquireSinglePaper(snapshot, candidate);
              }}
              onOpen={(candidate, target) => void openRawResult(
                target === "full-text"
                  ? candidate.fullTextLocator ?? candidate.detailLocator ?? candidate.id
                  : candidate.detailLocator ?? candidate.id,
                target,
              )}
            />
          ) : null}
          {selectedSource === "database-direct" ? (
            <div className="institution-result-list" aria-label="数据库直达登记">
              <article className="institution-result-item">
                <div className="institution-result-item__meta"><span>引文与题录数据库</span><span>浏览器辅助访问</span></div>
                <h3>Web of Science</h3>
                <p>入口：武汉大学官方数据库门户 → 数据库卡片 → 详情 → 访问地址</p>
                <div className="institution-result-item__footer">
                  <span>能力：官方入口与会话复用；供应商高级检索适配器计划于 P6</span>
                  <button type="button" onClick={() => void openInstitutionConnection("database-access")}>打开数据库门户</button>
                </div>
              </article>
              <article className="institution-result-item">
                <div className="institution-result-item__meta"><span>机构数据库导航</span><span>只读入口登记</span></div>
                <h3>武汉大学数据库导航</h3>
                <p>保留馆方数据库卡片、详情页与供应商访问地址的既有链路，不与统一发现或馆藏结果合并。</p>
                <div className="institution-result-item__footer">
                  <span>{databaseAuth?.status === "ready" ? "数据库 SSO 会话已就绪" : "首次访问需完成数据库 SSO"}</span>
                  <button type="button" onClick={() => void openInstitutionConnection("database-access")}>打开官方入口</button>
                </div>
              </article>
            </div>
          ) : null}
          {selectedSource === "catalog" && snapshot?.status === "searching" ? (
            <div className="institution-search-progress" role="status" aria-live="polite">
              <Loader2 className="animate-spin" size={16} />
               <div><strong>馆藏目录正在检索</strong><span>{snapshot.message}</span></div>
            </div>
          ) : null}

          {selectedSource === "catalog" && snapshot && snapshot.status !== "idle" && snapshot.status !== "searching" ? (
            <div className="institution-result-summary" data-status={snapshot.status}>
              <div>
                 <span>{institutionSearchStageLabel(snapshot.stage)}</span>
                 <strong>{snapshot.status === "complete" || snapshot.status === "partial"
                   ? `“${snapshot.query}” · ${snapshot.items.length} 条馆藏结构化预览`
                   : `“${snapshot.query}” · ${institutionSearchStatusLabel(snapshot.status)}`}</strong>
              </div>
              <p>{snapshot.message}</p>
            </div>
          ) : null}

          {selectedSource === "catalog" && snapshot?.sourceBuckets.length ? (
            <div className="institution-source-buckets" aria-label="机构资源来源桶">
              {snapshot.sourceBuckets.map((bucket) => (
                <div key={bucket.id} data-status={bucket.status}>
                  <span>{bucket.label || "未标明来源"}</span>
                  <strong>{bucket.returned} / {bucket.count ?? "?"}</strong>
                  {bucket.code ? <small>{bucket.code}</small> : null}
                </div>
              ))}
            </div>
          ) : null}

          {selectedSource === "catalog" && snapshot?.items.length ? (
            <div className="institution-result-list">
              {snapshot.items.map((item) => (
                <article key={item.id} className="institution-result-item">
                  <div className="institution-result-item__meta">
                    <span>{institutionRecordKindLabel(item.recordKind)}</span>
                    {item.year ? <span>{item.year}</span> : null}
                    {(item.sourceProvider ? [item.sourceProvider] : item.sourceBuckets).map((source) => <span key={source}>{source}</span>)}
                  </div>
                  <h3>{item.title}</h3>
                  <p>{institutionResultCitationLine(item)}</p>
                  {item.abstractSnippet ? <div className="institution-result-item__abstract">{item.abstractSnippet}</div> : null}
                  <div className="institution-result-item__footer">
                    <span>{item.doi ? `DOI ${item.doi}` : item.availability || "馆藏状态待原始记录确认"}</span>
                    <div>
                      <InstitutionRecordNavigationAction locator={item.detailLocator} onOpen={() => void openRawResult(item.detailLocator)} label="查看原始记录" />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : selectedSource !== "catalog" ? null : snapshot?.status === "complete" ? (
            <EmptyState title="没有匹配的首屏结果" description="官方结果页明确返回 0 条记录；可调整检索词后重试。" />
          ) : snapshot?.status === "failed" ? (
            <div className="institution-error-state">
              <AlertTriangle size={18} />
              <div><strong>{snapshot.code}</strong><p>{snapshot.message}</p></div>
              <button type="button" className="secondary-action" onClick={() => void openInstitutionConnection("database-access")}>打开数据库会话检查</button>
            </div>
          ) : (
            <EmptyState
              title="图书与馆藏信息将在这里显示"
              description="馆藏目录仅用于辅助查找图书和馆藏位置，结果不会进入论文题录导入。"
            />
          )}
      </div>
      </div>
    </section>
  );
}

function institutionAuthStatusLabel(status?: SideraInstitutionAuthStatus) {
  if (status === "ready") return "已就绪";
  if (status === "login-required") return "需要认证";
  if (status === "starting") return "认证中";
  if (status === "cancelled") return "已取消";
  if (status === "failed") return "异常";
  return "尚未初始化";
}

function institutionConnectionPhaseLabel(phase: NonNullable<SideraInstitutionSessionState["activeConnection"]>["phase"]) {
  if (phase === "opening") return "正在打开";
  if (phase === "awaiting-user") return "等待用户认证";
  if (phase === "verifying") return "正在验证";
  if (phase === "refreshing-parent") return "正在刷新业务页";
  if (phase === "ready") return "连接就绪";
  if (phase === "cancelled") return "连接已取消";
  return "连接失败";
}

function ResearchSearchNativeResults({
  state,
  selectedIds,
  busy,
  displayOrder,
  onSelectedIdsChange,
  onStop,
  onRetry,
  onAddToReview,
  onSaveLiterature,
  literatureSearches,
  literatureCandidates,
  onAcquireSinglePaper,
  onOpen,
}: {
  state: SideraResearchSearchState | null;
  selectedIds: string[];
  busy: boolean;
  displayOrder: SideraResearchDisplayOrder;
  onSelectedIdsChange: (ids: string[]) => void;
  onStop: () => void;
  onRetry: () => void;
  onAddToReview: () => void;
  onSaveLiterature?: (snapshot: SideraResearchSearchSnapshot, ids: string[], onlineOnly?: boolean) => void;
  literatureSearches?: LiteratureSearch[];
  literatureCandidates?: LiteratureCandidate[];
  onAcquireSinglePaper: (candidate: SideraNormalizedCandidateDraft) => void;
  onOpen: (candidate: SideraNormalizedCandidateDraft, target: "record" | "full-text") => void;
}) {
  const snapshot = state?.displayedSnapshot ?? null;
  const requestedDoi = normalizeLiteratureDoi(snapshot?.request.query);
  const onlineReadingSources = useMemo(() => new Set(literatureCandidates?.flatMap((row) =>
    (row.origins ?? []).filter((origin) => origin.onlineReading).map((origin) => JSON.stringify([origin.key, row.doi ?? ""])))), [literatureCandidates]);
  const trackedSearch = snapshot && literatureSearches?.find((search) => search.id === literatureSearchId(snapshot.request)
    && search.checkedAt === (snapshot.finishedAtMs ?? snapshot.updatedAtMs));
  const newCandidates = new Set(trackedSearch ? trackedSearch.newCandidateIds : []);
  const activeAttempt = state?.activeAttempt ?? null;
  const lastFailure = !activeAttempt
    && state?.lastFailure
    && (!snapshot || state.lastFailure.failedAtMs >= snapshot.updatedAtMs)
    ? state.lastFailure
    : null;
  const failedTerminalSnapshot = lastFailure?.terminalSnapshot ?? null;
  const [page, setPage] = useState(1);
  const snapshotKey = sideraResearchSnapshotKey(snapshot);
  useEffect(() => setPage(1), [snapshotKey]);
  const orderedCandidates = useMemo(
    () => orderSideraResearchCandidates(snapshot?.candidates ?? [], displayOrder),
    [displayOrder, snapshot],
  );
  const {
    currentPage,
    pageCount,
    candidates: pageCandidates,
  } = paginateSideraResearchCandidates(orderedCandidates, page, 10);
  const selectedSet = new Set(selectedIds);
  const allSelected = Boolean(pageCandidates.length)
    && pageCandidates.every((candidate) => selectedSet.has(candidate.id));
  const failedSources = snapshot?.sourceReports.filter((report) => report.status === "failed") ?? [];

  if (!state || (!snapshot && !activeAttempt && !lastFailure)) {
    return (
      <EmptyState
        title="后台学术论文结果将在这里显示"
        description="蓝色检索按钮只调用后台连接器；除官方登录、原始记录核对或全文跳转外，不会打开机构网页。"
      />
    );
  }

  return (
    <div
      className="research-search-native"
      data-status={activeAttempt?.status ?? lastFailure?.status ?? snapshot?.status ?? "idle"}
    >
      {activeAttempt ? (
        <div className="research-search-native__summary" role="status" aria-live="polite">
          <div>
            <span>{researchSearchStatusLabel(activeAttempt.status)}</span>
            <strong>“{activeAttempt.request.query}” · 正在执行新查询</strong>
            <p>
              {snapshot
                ? `仍展示上次成功结果（“${snapshot.request.query}” · ${snapshot.candidates.length} 条），完成后才会原子替换。`
                : activeAttempt.message}
            </p>
          </div>
          <div className="research-search-native__actions">
            <button type="button" className="secondary-action" onClick={onStop}>
              <Square size={12} fill="currentColor" />停止
            </button>
          </div>
        </div>
      ) : null}

      {activeAttempt?.status === "awaiting-user-auth" ? (
        <div className="research-search-native__auth" role="status">
          <Loader2 className="animate-spin" size={16} />
          <div>
            <strong>{researchSearchAuthPhaseLabel(activeAttempt.authContext?.phase)}</strong>
            <span>认证等待不占用90秒检索预算；成功后恢复同一 searchId，不会重复提交查询。</span>
          </div>
        </div>
      ) : null}

      {activeAttempt?.sourceReports.length ? (
        <details className="research-search-diagnostics research-search-diagnostics--attempt">
          <summary>本次检索来源进度（{activeAttempt.sourceReports.length}）</summary>
          <div className="research-search-sources" aria-label="本次后台检索来源进度">
            {activeAttempt.sourceReports.map((report) => (
              <article key={`attempt-${report.connectorId}-${report.sourceId}`} data-status={report.status}>
                <div><strong>{report.sourceName || report.sourceId}</strong><span>{report.connectorVersion ?? report.connectorId}</span></div>
                <span>{researchSearchSourceStatusLabel(report.status)}</span>
                <p>{report.recordsAccepted} / {report.recordsReceived} 条接收 · 扫描 {report.pagesScanned} 页</p>
                <small>{report.message}{report.code ? ` · ${report.code}` : ""}</small>
              </article>
            ))}
          </div>
        </details>
      ) : null}

      {lastFailure ? (
        <>
          <div className="institution-error-state" role="alert">
            <AlertTriangle size={18} />
            <div>
              <strong>{lastFailure.code}</strong>
              <p>
                “{lastFailure.query}”{lastFailure.status === "cancelled" ? "已取消" : "检索失败"}。{lastFailure.message}
                {snapshot ? " 上一份成功结果已保留，可继续查看或加入导入审查。" : ""}
              </p>
              {failedTerminalSnapshot ? (
                <small>
                  失败尝试真值：扫描 {failedTerminalSnapshot.truth.pagesScanned} 页
                  {` · 接收 ${failedTerminalSnapshot.truth.recordsReceived} 条`}
                  {` · 接受 ${failedTerminalSnapshot.truth.recordsAccepted} 条`}
                  {` · 合并 ${failedTerminalSnapshot.truth.duplicatesMerged} 条重复`}
                  {` · 覆盖 ${failedTerminalSnapshot.truth.coverage} 个供应商`}
                  {` · ${researchCompletionReasonLabel(failedTerminalSnapshot.truth.completionReason)}`}
                </small>
              ) : null}
            </div>
            <button type="button" className="secondary-action" onClick={onRetry}>重新检索</button>
          </div>
          {failedTerminalSnapshot?.sourceReports.length ? (
            <details className="research-search-diagnostics research-search-diagnostics--failure">
              <summary>查看失败检索真值与来源</summary>
              <div className="research-search-sources" aria-label="失败后台检索来源">
                {failedTerminalSnapshot.sourceReports.map((report) => (
                  <article key={`failure-${report.connectorId}-${report.sourceId}`} data-status={report.status}>
                    <div><strong>{report.sourceName || report.sourceId}</strong><span>{report.connectorVersion ?? report.connectorId}</span></div>
                    <span>{researchSearchSourceStatusLabel(report.status)}</span>
                    <p>{report.recordsAccepted} / {report.recordsReceived} 条接收 · 扫描 {report.pagesScanned} 页</p>
                    {report.providerBreakdown.length ? (
                      <div className="research-provider-breakdown">
                        {report.providerBreakdown.map((provider) => (
                          <span key={provider.providerId}>{provider.providerName} · {provider.recordsAccepted}/{provider.recordsReceived}</span>
                        ))}
                      </div>
                    ) : null}
                    <small>{report.message}{report.code ? ` · ${report.code}` : ""}</small>
                  </article>
                ))}
              </div>
            </details>
          ) : null}
        </>
      ) : null}

      {snapshot ? (
        <div className="research-search-truth" aria-live="polite">
          <div>
            <strong>
              已取得 {snapshot.candidates.length} 条
              {` · ${snapshot.truth.totalHits == null ? "总命中未知" : `总命中 ${snapshot.truth.totalHits} 条`}`}
              {" · 来源返回顺序"}
              {displayOrder === "source-return-order" ? "" : ` · 本地展示：${researchDisplayOrderLabel(displayOrder)}`}
              {` · 目标 ${snapshot.truth.resultLimit} 条${snapshot.truth.targetReached ? "已达" : "未达"}`}
              {` · ${snapshot.truth.hasMore == null ? "后续结果未知" : snapshot.truth.hasMore ? "来源仍有后续结果" : "来源已无后续结果"}`}
              {` · 扫描 ${snapshot.truth.pagesScanned} 页`}
              {` · 覆盖 ${snapshot.truth.coverage} 个供应商`}
              {` · ${researchCompletionReasonLabel(snapshot.truth.completionReason)}`}
            </strong>
            <span>“{snapshot.request.query}” · {snapshot.message}</span>
            {requestedDoi && <span>馆方返回 {snapshot.candidates.length} 条题录，其中 {matchLiteratureDoi(snapshot.candidates, requestedDoi).length} 条 DOI 相符。</span>}
          </div>
          {failedSources.length > 0 && !activeAttempt ? (
            <div className="research-search-native__actions">
              <button type="button" className="secondary-action" onClick={onRetry}>
                <RefreshCw size={14} />重试失败来源
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {snapshot?.sourceReports.length ? (
        <details className="research-search-diagnostics">
          <summary>来源、传输与排除诊断</summary>
          <div className="research-search-sources" aria-label="后台检索来源">
            {snapshot.sourceReports.map((report) => (
              <article key={`${report.connectorId}-${report.sourceId}`} data-status={report.status}>
                <div><strong>{report.sourceName || report.sourceId}</strong><span>{report.connectorVersion ?? report.connectorId}</span></div>
                <span>{researchSearchSourceStatusLabel(report.status)}</span>
                <p>{report.recordsAccepted} / {report.recordsReceived} 条接收 · 扫描 {report.pagesScanned} 页</p>
                {report.providerBreakdown.length ? (
                  <div className="research-provider-breakdown">
                    {report.providerBreakdown.map((provider) => (
                      <span key={provider.providerId}>{provider.providerName} · {provider.recordsAccepted}/{provider.recordsReceived}</span>
                    ))}
                  </div>
                ) : null}
                <small>
                  实际传输：{researchSearchTransportLabel(report.transport)}
                  {report.observedTransport && report.observedTransport !== report.transport
                    ? ` · 协议勘察候选：${researchSearchTransportLabel(report.observedTransport)}`
                    : ""}
                </small>
                <small>
                  {(() => {
                    const positions = snapshot.candidates
                      .filter((candidate) => candidate.connectorIds.includes(report.connectorId))
                      .map((candidate) => candidate.retrievalPosition.basis);
                    const observed = positions.filter((basis) => basis === "observed").length;
                    return `位置真值：observed ${observed} · synthesized ${positions.length - observed}`;
                  })()}
                </small>
                <small>{report.message}{report.code ? ` · ${report.code}` : ""}</small>
              </article>
            ))}
          </div>
        </details>
      ) : null}

      {snapshot && onSaveLiterature && (snapshot.status === "complete" || snapshot.status === "partial") &&
        <button type="button" className="secondary-action" onClick={() => onSaveLiterature(snapshot, selectedIds)}>
          {selectedIds.length ? `保存 ${selectedIds.length} 篇候选与检索条件` : "保存本次检索条件"}
        </button>}
      {snapshot?.candidates.length ? (
        <>
          <div className="research-search-selection">
            <label>
              <input
                type="checkbox"
                checked={allSelected}
                onChange={(event) => onSelectedIdsChange(toggleSideraResearchPageSelection(
                  selectedIds,
                  pageCandidates,
                  event.target.checked,
                ))}
              />
              <span>全选本页 {pageCandidates.length} 条</span>
            </label>
            <span>已选择 {selectedIds.length} 条</span>
            <button
              type="button"
              className="primary-action"
              disabled={selectedIds.length === 0 || busy}
              onClick={onAddToReview}
            >
              {busy ? <Loader2 className="animate-spin" size={14} /> : <ListChecks size={14} />}
              加入导入审查
            </button>
          </div>
          <div className="institution-result-list">
            {pageCandidates.map((candidate) => (
              <article key={candidate.id} className="institution-result-item research-search-candidate" data-selected={selectedSet.has(candidate.id)}>
                <label className="research-search-candidate__select" aria-label={`选择 ${candidate.title}`}>
                  <input
                    type="checkbox"
                    checked={selectedSet.has(candidate.id)}
                    onChange={(event) => onSelectedIdsChange(event.target.checked
                      ? [...selectedIds, candidate.id]
                      : selectedIds.filter((id) => id !== candidate.id))}
                  />
                </label>
                <div className="institution-result-item__meta">
                  {requestedDoi && normalizeLiteratureDoi(candidate.doi) === requestedDoi && <span>DOI 精确匹配</span>}
                  {newCandidates.has(institutionCandidateId(candidate)) && <span>本次新增</span>}
                  {onlineReadingSources.has(JSON.stringify([institutionRecordKey(candidate), normalizeLiteratureDoi(candidate.doi) ?? ""])) && <span>已核对 · 官网仅在线阅读</span>}
                  <span>{institutionRecordKindLabel(candidate.recordKind)}</span>
                  {candidate.year ? <span>{candidate.year}</span> : null}
                  <span>{candidate.sourceDatabase}</span>
                  {candidate.connectorIds.map((connector) => <span key={connector}>{connector}</span>)}
                </div>
                <h3>{candidate.title}</h3>
                <p>{researchCandidateCitationLine(candidate)}</p>
                {candidate.abstractText ? <div className="institution-result-item__abstract">{candidate.abstractText}</div> : null}
                <div className="institution-result-item__footer">
                  <span>{candidate.doi ? `DOI ${candidate.doi}` : institutionFullTextStatusLabel(candidate.fullTextStatus)}</span>
                  <div>
                    <InstitutionRecordNavigationAction locator={candidate.detailLocator} onOpen={() => onOpen(candidate, "record")} />
                    <button type="button" disabled={busy || !candidate.detailLocator} onClick={() => onAcquireSinglePaper(candidate)}>获取单篇全文</button>
                    {onSaveLiterature && <button type="button" disabled={busy || !candidate.detailLocator}
                      title="已在官网核对后，将此来源的阅读入口保存到课题清单"
                      onClick={() => onSaveLiterature(snapshot, [candidate.id], true)}>标记仅在线阅读</button>}
                    {candidate.fullTextLocator ? (
                      <button type="button" onClick={() => onOpen(candidate, "full-text")}>
                        查看全文入口 · {institutionFullTextRouteLabel(candidate.fullTextRoute)}
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            ))}
          </div>
          {pageCount > 1 ? (
            <nav className="research-search-pagination" aria-label="机构论文结果分页">
              <button type="button" disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>上一页</button>
              <span>第 {currentPage} / {pageCount} 页 · 每页 10 条</span>
              <button type="button" disabled={currentPage >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}>下一页</button>
            </nav>
          ) : null}
        </>
      ) : snapshot && (snapshot.status === "complete" || snapshot.status === "partial") ? (
        <EmptyState
          title="没有正式论文候选"
          description={sideraResearchFiltersAreActive(snapshot.request.filters)
            ? "来源检索已完成，但当前文献类型、年份或全文筛选下没有候选；可调整筛选后重新检索。"
            : "来源明确返回零结果，或返回记录均因非论文、类型不明或身份信息不足而被排除。"}
        />
      ) : null}
    </div>
  );
}

function researchSearchStatusLabel(status: SideraResearchSearchSnapshot["status"]) {
  if (status === "checking-session") return "正在检查机构会话";
  if (status === "awaiting-user-auth") return "等待官方登录";
  if (status === "resolving-connectors") return "正在解析后台连接器";
  if (status === "searching") return "正在检索真实来源";
  if (status === "normalizing") return "正在归一化与去重";
  if (status === "complete") return "后台检索完成";
  if (status === "partial") return "后台检索部分完成";
  if (status === "failed") return "后台检索失败";
  if (status === "cancelled") return "检索已停止";
  return "等待检索";
}

function researchSearchAuthPhaseLabel(
  phase?: "awaiting-user" | "verifying" | "refreshing-parent" | "resuming",
) {
  if (phase === "verifying") return "正在核验统一发现身份";
  if (phase === "refreshing-parent") return "正在刷新绑定结果页";
  if (phase === "resuming") return "认证完成，正在恢复检索";
  return "等待官方机构认证";
}

function researchSearchSourceStatusLabel(status: SideraResearchSearchSnapshot["sourceReports"][number]["status"]) {
  if (status === "complete") return "完成";
  if (status === "partial") return "部分完成";
  return "失败";
}

function researchSearchTransportLabel(transport?: SideraResearchSearchSnapshot["sourceReports"][number]["transport"] | null) {
  if (transport === "structured-api") return "结构化接口";
  if (transport === "session-web-request") return "同会话后台请求";
  if (transport === "dom-fallback") return "实验性隐藏网页抽取";
  return "未确认";
}

function researchDisplayOrderLabel(order: SideraResearchDisplayOrder) {
  if (order === "newest") return "最新";
  if (order === "oldest") return "最早";
  if (order === "title") return "题名";
  return "来源返回顺序";
}

function researchCompletionReasonLabel(reason: SideraResearchSearchSnapshot["truth"]["completionReason"]) {
  if (reason === "result-limit") return "达到结果上限";
  if (reason === "page-limit") return "达到页面预算";
  if (reason === "timeout") return "达到时间预算";
  if (reason === "explicit-zero-results") return "来源明确零结果";
  if (reason === "source-exhausted") return "来源已耗尽";
  if (reason === "partial-failure") return "部分来源失败";
  return "正在采集";
}

function researchCandidateCitationLine(candidate: SideraNormalizedCandidateDraft) {
  const venue = candidate.venue || candidate.journal || candidate.conference || candidate.degreeInstitution || "";
  return [candidate.authors.join("; "), venue, candidate.volume ? `卷 ${candidate.volume}` : "", candidate.issue ? `期 ${candidate.issue}` : "", candidate.pages ? `页 ${candidate.pages}` : ""]
    .filter(Boolean)
    .join(" · ") || "作者与来源信息未提供";
}

function institutionDownloadStatusLabel(status: SideraInstitutionDownloadRecord["status"]) {
  if (status === "downloading") return "下载中";
  if (status === "cancel-requested") return "正在取消";
  if (status === "complete") return "已完成";
  if (status === "cancelled") return "已取消";
  return "失败";
}

function formatInstitutionFileSize(size?: number | null) {
  if (!size || size < 0) return "大小待确认";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KiB`;
  if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MiB`;
  return `${(size / 1024 / 1024 / 1024).toFixed(2)} GiB`;
}

function institutionSearchStatusLabel(status: SideraInstitutionSearchSnapshot["status"]) {
  if (status === "complete") return "检索完成";
  if (status === "partial") return "部分完成";
  if (status === "cancelled") return "已停止";
  if (status === "failed") return "检索失败";
  return "检索中";
}

function institutionSearchStageLabel(stage: SideraInstitutionSearchSnapshot["stage"]) {
  if (stage === "opening-web-result") return "正在提交官方检索";
  if (stage === "web-result-available") return "网页结果可用";
  if (stage === "awaiting-auth") return "统一发现认证中";
  if (stage === "resuming-after-auth") return "正在恢复检索";
  if (stage === "facet-processing") return "分面处理中";
  if (stage === "extracting") return "正在抽取";
  if (stage === "native-snapshot-complete") return "原生结果完成";
  if (stage === "filter-unconfirmed") return "筛选未确认";
  if (stage === "adapter-drift") return "适配器漂移";
  if (stage === "cancelled") return "已停止";
  if (stage === "failed") return "检索失败";
  return "等待检索";
}

function institutionRecordKindLabel(kind: SideraInstitutionSearchSnapshot["items"][number]["recordKind"]) {
  if (kind === "journal-article") return "期刊论文";
  if (kind === "conference-paper") return "会议论文";
  if (kind === "thesis") return "学位论文";
  if (kind === "book") return "图书";
  if (kind === "journal-holding") return "期刊馆藏";
  return "类型待确认";
}

function institutionFullTextStatusLabel(
  status: SideraInstitutionSearchSnapshot["items"][number]["fullTextStatus"],
) {
  if (status === "available") return "全文可用";
  if (status === "link-only") return "可跳转全文入口";
  if (status === "unavailable") return "未提供全文";
  return "全文状态未知";
}

function institutionFullTextRouteLabel(
  route: SideraInstitutionSearchSnapshot["items"][number]["fullTextRoute"],
) {
  if (route === "direct-html-pdf") return "直接 HTML/PDF";
  if (route === "doi") return "DOI";
  if (route === "openurl-link-resolver") return "OpenURL/链接解析器";
  if (route === "provider-record") return "供应商记录";
  if (route === "publisher-page") return "出版社页面";
  return "浏览器回退";
}

function institutionResultCitationLine(
  item: SideraInstitutionSearchSnapshot["items"][number],
) {
  const venue = item.publication || item.journal || item.conference || item.degreeInstitution || "";
  const normalizedVenue = venue.toLocaleLowerCase();
  const parts = [item.authors, venue || null];
  if (item.volume && !normalizedVenue.includes(`vol.${item.volume}`) && !normalizedVenue.includes(`卷 ${item.volume}`)) {
    parts.push(`卷 ${item.volume}`);
  }
  if (item.issue && !normalizedVenue.includes(`(${item.issue})`) && !normalizedVenue.includes(`期 ${item.issue}`)) {
    parts.push(`期 ${item.issue}`);
  }
  if (item.pages && !normalizedVenue.includes(`p.${item.pages}`) && !normalizedVenue.includes(`页 ${item.pages}`)) {
    parts.push(`页 ${item.pages}`);
  }
  return Array.from(new Set(parts.filter((part): part is string => Boolean(part)))).join(" · ")
    || "作者与来源信息未提供";
}

function ImportReviewWorkspace({
  batches,
  activeBatch,
  comparisonPanel,
  busy,
  commitPreview,
  commitStatus,
  commitHistory,
  readDiagnostics,
  commitResult,
  rollbackResult,
  onCreate,
  onCreateMeetingSample,
  onOpen,
  onDecide,
  onDiscard,
  onClone,
  onPrepareCommit,
  onExecuteCommit,
  onRollback,
  onViewImportedPapers,
  onRefreshReads,
  onRunReadFaultFixture,
}: {
  batches: SideraImportReviewBatch[];
  activeBatch: SideraImportReviewBatch | null;
  comparisonPanel?: ReactNode;
  busy: string;
  commitPreview: SideraImportCommitPreview | null;
  commitStatus: SideraImportCommitStatus | null;
  commitHistory: SideraImportCommitHistory;
  readDiagnostics: ImportReviewReadDiagnostics;
  commitResult: SideraImportCommitResult | null;
  rollbackResult: SideraImportRollbackResult | null;
  onCreate: () => void;
  onCreateMeetingSample?: () => void;
  onOpen: (batchId: string) => void;
  onDecide: (
    candidate: SideraImportCandidate,
    decision?: SideraImportDecisionKind,
    targetPaperId?: string,
  ) => void;
  onDiscard: () => void;
  onClone: () => void;
  onPrepareCommit: () => void;
  onExecuteCommit: () => void;
  onRollback: (entry: SideraImportCommitStatus) => void;
  onViewImportedPapers: (paperIds: string[]) => void;
  onRefreshReads: () => void;
  onRunReadFaultFixture?: (target: SideraImportReadFaultTarget) => void;
}) {
  const [page, setPage] = useState(1);
  const pageSize = 40;
  const pageCount = Math.max(1, Math.ceil((activeBatch?.candidates.length ?? 0) / pageSize));
  const visibleCandidates = activeBatch?.candidates.slice((page - 1) * pageSize, page * pageSize) ?? [];
  const previewBlockingItems = commitPreview?.items.filter((item) => item.blockingCodes.length > 0) ?? [];
  const previewBlocked = Boolean(commitPreview && (
    commitPreview.counts.unresolvedCount > 0
    || previewBlockingItems.length > 0
  ));
  const batchEditable = activeBatch ? matchesEditableImportReviewStatus(activeBatch.status) : false;
  const readDiagnosticRows = [
    ["batches", "审查批次", readDiagnostics.batches],
    ["status", "提交状态", readDiagnostics.status],
    ["history", "提交历史", readDiagnostics.history],
  ] as const;

  useEffect(() => {
    setPage(1);
  }, [activeBatch?.id]);

  return (
    <section className="panel-card import-review-workspace" aria-labelledby="import-review-title">
      <div className="import-review-header">
        <div>
          <p className="eyebrow">P2a–P2b · 题录审查与正式提交</p>
          <h2 id="import-review-title">先审查与预览，再以单一事务进入论文库</h2>
          <p>支持 CSV、JSON、JSONL、NDJSON、BibTeX 与 RIS。待处理项和未明确跳过的无效项会阻止提交；正式提交保留历史，并支持带指纹保护的整次回滚。</p>
          {onCreateMeetingSample && <p>组会样例有三条自制题录。提交后，在下方匹配两份样例 PDF，第三篇用于摘要筛读。</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="primary-action h-10 gap-2" onClick={onCreate} disabled={Boolean(busy)}>
            {busy ? <Loader2 className="animate-spin" size={15} /> : <FileUp size={15} />}
            创建审查批次
          </button>
          {onCreateMeetingSample && <button type="button" className="secondary-action h-10" onClick={onCreateMeetingSample}
            disabled={Boolean(busy)}>审查组会样例题录</button>}
        </div>
      </div>

      {busy ? <div className="import-review-busy" role="status">{busy}</div> : null}

      <details className="mini-card mb-4" aria-label="题录读取诊断">
        <summary className="cursor-pointer text-xs text-ink/55">
          读取诊断 · {readDiagnosticRows.map(([, label, diagnostic]) => (
            `${label}${diagnostic.state === "ready" ? "正常" : diagnostic.state === "error" ? "失败" : "待读取"}`
          )).join(" · ")}
        </summary>
        <div className="mt-3 grid gap-2 md:grid-cols-3">
          {readDiagnosticRows.map(([key, label, diagnostic]) => (
            <div key={key} className="rounded-lg border border-line/50 bg-black/10 p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <strong>{label}</strong>
                <span className={diagnostic.state === "error" ? "text-danger" : "text-ink/45"}>
                  {diagnostic.state === "ready" ? "正常" : diagnostic.state === "error" ? "失败" : "待读取"}
                </span>
              </div>
              {diagnostic.message ? (
                <code className="mt-2 block break-all text-[11px] leading-5 text-danger" role="alert">
                  {diagnostic.message}
                </code>
              ) : null}
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/40 pt-3">
          <button type="button" className="secondary-action h-8" onClick={onRefreshReads} disabled={Boolean(busy)}>
            正常重读
          </button>
          {onRunReadFaultFixture ? (
            <>
              <span className="text-[11px] text-ink/35">开发夹具（内存一次性，不写数据库）</span>
              <button type="button" className="secondary-action h-8" onClick={() => onRunReadFaultFixture("batch-list")} disabled={Boolean(busy)}>
                批次故障
              </button>
              <button type="button" className="secondary-action h-8" onClick={() => onRunReadFaultFixture("commit-status")} disabled={Boolean(busy)}>
                状态故障
              </button>
              <button type="button" className="secondary-action h-8" onClick={() => onRunReadFaultFixture("commit-history")} disabled={Boolean(busy)}>
                历史故障
              </button>
            </>
          ) : null}
        </div>
      </details>

      <div className="import-review-layout">
        <aside className="import-review-batches" aria-label="题录审查批次">
          <strong>审查批次</strong>
          {batches.length > 0 ? batches.map((batch) => (
            <button
              type="button"
              key={batch.id}
              className={activeBatch?.id === batch.id ? "is-active" : ""}
              onClick={() => onOpen(batch.id)}
              disabled={Boolean(busy)}
            >
              <span>{batch.fileName}</span>
              <small>{batch.status === "active" ? `${batch.counts.decidedCount}/${batch.counts.total} 已决定` : importReviewBatchStatusLabel(batch.status)} · {batch.format.toUpperCase()}</small>
            </button>
          )) : <p>尚无批次。选择一个小型真实题录文件开始。</p>}
        </aside>

        <div className="import-review-detail">
          {activeBatch ? (
            <>
              <div className="import-review-summary">
                <div>
                  <span>{activeBatch.fileName}</span>
                  <strong>{importReviewBatchStatusLabel(activeBatch.status)}</strong>
                </div>
                <div className="import-review-counts" aria-label="候选分类统计">
                  <span data-kind="new">新记录 {activeBatch.counts.newCount}</span>
                  <span data-kind="merge">可合并 {activeBatch.counts.mergeCount}</span>
                  <span data-kind="conflict">冲突 {activeBatch.counts.conflictCount}</span>
                  <span data-kind="invalid">无效 {activeBatch.counts.invalidCount}</span>
                  <span>已决定 {activeBatch.counts.decidedCount}/{activeBatch.counts.total}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {batchEditable ? (
                    <>
                      <button type="button" className="primary-action h-8" onClick={onPrepareCommit} disabled={Boolean(busy)}>
                        生成提交预览
                      </button>
                      <button type="button" className="secondary-action h-8" onClick={onDiscard} disabled={Boolean(busy)}>放弃批次</button>
                    </>
                  ) : (
                    <>
                      <span className="text-xs text-ink/55">该批次已经进入只读状态，历史决定不会被继续修改。</span>
                      {(activeBatch.status === "committed" || activeBatch.status === "rolled-back") ? (
                        <button type="button" className="secondary-action h-8" onClick={onClone} disabled={Boolean(busy)}>
                          复制为新审查批次
                        </button>
                      ) : null}
                    </>
                  )}
                </div>
              </div>

              {comparisonPanel}
              {commitStatus?.batchId === activeBatch.id ? (
                <div className="mini-card mb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>主库提交状态 · {importReviewBatchStatusLabel(commitStatus.batchStatus)}</strong>
                    <span className="text-xs text-ink/55">批次版本 {commitStatus.batchVersion}</span>
                  </div>
                  <p className="mt-2 text-sm text-ink/65">
                    {commitStatus.beforeRevision != null && commitStatus.afterRevision != null
                      ? `论文库 revision ${commitStatus.beforeRevision} → ${commitStatus.afterRevision}`
                      : "尚未产生正式主库提交。"}
                    {commitStatus.rollbackRevision != null ? ` · 回滚后 revision ${commitStatus.rollbackRevision}` : ""}
                  </p>
                </div>
              ) : null}

              {commitPreview?.batchId === activeBatch.id ? (
                <ImportCommitPreviewPanel
                  preview={commitPreview}
                  blocked={previewBlocked}
                  blockingItems={previewBlockingItems.length}
                  busy={Boolean(busy)}
                  onExecute={onExecuteCommit}
                />
              ) : null}

              {commitResult?.batchId === activeBatch.id ? (
                <div className="mini-card mb-4" role="status">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>提交完成 · {commitResult.counts.changedCount} 条主库变更</strong>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-ink/55">操作 {commitResult.commitId}</span>
                      {commitResult.items.some((item) => Boolean(item.paperId)) ? (
                        <button
                          type="button"
                          className="secondary-action h-8"
                          onClick={() => onViewImportedPapers(commitResult.items.flatMap((item) => item.paperId ? [item.paperId] : []))}
                          disabled={Boolean(busy)}
                        >
                          查看已入库论文
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-ink/65">
                    新增 {commitResult.counts.insertCount} · 合并 {commitResult.counts.mergeCount} · 独立保留 {commitResult.counts.keepSeparateCount} · 跳过 {commitResult.counts.skipCount}
                  </p>
                  <p className="mt-1 text-xs text-ink/50">
                    论文数 {commitResult.paperCountBefore} → {commitResult.paperCountAfter}；revision {commitResult.beforeRevision} → {commitResult.afterRevision}。热点模型未自动运行。
                  </p>
                  {commitResult.items.some((item) => Boolean(item.paperId)) ? (
                    <details className="mt-2 text-xs text-ink/45">
                      <summary className="cursor-pointer">已提交论文 ID</summary>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {Array.from(new Set(commitResult.items.flatMap((item) => item.paperId ? [item.paperId] : []))).map((paperId) => (
                          <code key={paperId} className="quiet-chip">{paperId}</code>
                        ))}
                      </div>
                    </details>
                  ) : null}
                </div>
              ) : null}

              {rollbackResult?.batchId === activeBatch.id ? (
                <ImportRollbackResultPanel result={rollbackResult} />
              ) : null}

              <div className="import-review-candidates">
                {visibleCandidates.map((candidate) => (
                  <article key={candidate.id} className="import-review-candidate" data-kind={candidate.classification}>
                    <div className="import-review-candidate__topline">
                      <span>第 {candidate.rowIndex} 条</span>
                      <strong>{importCandidateClassificationLabel(candidate.classification)}</strong>
                      {candidate.decision ? <em>{importDecisionLabel(candidate.decision.kind)}</em> : <em>待决定</em>}
                    </div>
                    <h3>{candidate.title || "无题名候选"}</h3>
                    <p>{[
                      candidate.authors.join("; "),
                      candidate.year?.toString(),
                      candidate.venue,
                      candidate.sourceDatabase,
                    ].filter(Boolean).join(" · ") || candidate.invalidReason || "无可展示元数据"}</p>
                    <div className="import-review-evidence">
                      {candidate.identityEvidence.map((evidence) => (
                        <span key={`${evidence.kind}:${evidence.value}`} title={evidence.value}>{evidence.rank}. {evidence.label}</span>
                      ))}
                    </div>
                    {candidate.identityMatches.length > 0 ? (
                      <div className="import-review-matches">
                        {candidate.identityMatches.map((match) => (
                          <div key={match.paperId}>
                            <span>{match.preferred ? "优先匹配" : "候选匹配"} · {match.title}</span>
                            <small>{match.matchedBy.map(importIdentityKindLabel).join(" + ")}</small>
                            {batchEditable ? (
                              <button type="button" onClick={() => onDecide(candidate, "accept-merge", match.paperId)} disabled={Boolean(busy)}>合并到此记录</button>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {batchEditable ? (
                      <div className="import-review-actions">
                        {candidate.classification !== "invalid" ? (
                          <button
                            type="button"
                            onClick={() => onDecide(
                              candidate,
                              candidate.classification === "new" ? "accept-new" : "keep-separate",
                            )}
                            disabled={Boolean(busy)}
                          >
                            {candidate.classification === "new" ? "确认作为新记录" : "作为独立记录"}
                          </button>
                        ) : null}
                        <button type="button" onClick={() => onDecide(candidate, "skip")} disabled={Boolean(busy)}>跳过</button>
                        {candidate.classification !== "invalid" ? (
                          <button type="button" onClick={() => onDecide(candidate, "unresolved")} disabled={Boolean(busy)}>保留待处理</button>
                        ) : null}
                        {candidate.decision ? <button type="button" onClick={() => onDecide(candidate)} disabled={Boolean(busy)}>清除决定</button> : null}
                      </div>
                    ) : null}
                  </article>
                ))}
                {activeBatch.candidates.length === 0 ? <div className="import-review-empty">该批次没有可显示候选。</div> : null}
              </div>

              {pageCount > 1 ? (
                <div className="import-review-pagination">
                  <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>上一页</button>
                  <span>{page}/{pageCount}</span>
                  <button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount}>下一页</button>
                </div>
              ) : null}

              <ImportCommitHistoryPanel
                entries={commitHistory.entries.filter((entry) => entry.batchId === activeBatch.id)}
                busy={Boolean(busy)}
                onRollback={onRollback}
                onViewImportedPapers={onViewImportedPapers}
              />
            </>
          ) : (
            <div className="import-review-empty">
              <Database size={24} />
              <strong>尚未创建审查批次</strong>
              <span>文件解析与身份匹配结果会保存在独立的 Sidera/import-review-v1.sqlite 中。</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ImportCommitPreviewPanel({
  preview,
  blocked,
  blockingItems,
  busy,
  onExecute,
}: {
  preview: SideraImportCommitPreview;
  blocked: boolean;
  blockingItems: number;
  busy: boolean;
  onExecute: () => void;
}) {
  const revisionDrift = preview.baseRevision !== undefined && preview.baseRevision !== preview.expectedRevision;
  const identityDrift = preview.items.some((item) => item.blockingCodes.some((code) => code.includes("IDENTITY")));

  return (
    <section className="mini-card mb-4" aria-label="题录正式提交预览">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">P2b · 主论文库提交预览</p>
          <strong>预览 {preview.previewId}</strong>
          <p className="mt-1 text-xs text-ink/50">
            预期 revision {preview.expectedRevision}
            {preview.baseRevision !== undefined ? ` · 审查基线 ${preview.baseRevision}` : ""}
            {` · 批次版本 ${preview.batchVersion}`}
          </p>
        </div>
        <button
          type="button"
          className="primary-action h-9"
          onClick={onExecute}
          disabled={busy || blocked}
        >
          {preview.counts.changedCount === 0 ? "确认全跳过并关闭批次" : "最终确认并提交"}
        </button>
      </div>

      <div className="import-review-counts mt-3" aria-label="提交动作统计">
        <span data-kind="new">新增 {preview.counts.insertCount}</span>
        <span data-kind="merge">合并 {preview.counts.mergeCount}</span>
        <span>独立 {preview.counts.keepSeparateCount}</span>
        <span>跳过 {preview.counts.skipCount}</span>
        <span data-kind="conflict">待处理 {preview.counts.unresolvedCount}</span>
        <span data-kind="invalid">无效 {preview.counts.invalidCount}</span>
        <span>实际变更 {preview.counts.changedCount}</span>
      </div>

      {revisionDrift || identityDrift || blocked ? (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/5 p-3 text-sm text-ink/70" role="alert">
          <AlertTriangle className="mt-0.5 shrink-0 text-amber" size={16} />
          <div>
            {revisionDrift ? <p>论文库 revision 已偏离审查基线，提交时会再次校验；若继续变化，当前预览将失效。</p> : null}
            {identityDrift ? <p>存在身份匹配漂移，请返回候选决定重新确认目标记录。</p> : null}
            {blocked ? <p>当前有 {preview.counts.unresolvedCount} 条待处理、{blockingItems} 条带阻塞码的预览项，不能提交。{preview.counts.invalidCount > 0 ? `另有 ${preview.counts.invalidCount} 条无效候选，只能明确跳过。` : ""}</p> : null}
          </div>
        </div>
      ) : (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3 text-sm text-ink/65">
          <CheckCircle2 className="mt-0.5 shrink-0 text-emerald-300" size={16} />
          <span>身份与 revision 预检通过；最终提交仍会重新校验预览哈希和主库状态。</span>
        </div>
      )}

      <div className="mt-3 grid gap-2">
        {preview.items.map((item) => (
          <details key={item.candidateId} className="rounded-xl border border-line/60 bg-black/10 px-3 py-2">
            <summary className="cursor-pointer text-sm text-ink/75">
              第 {item.rowIndex} 条 · {importCommitActionLabel(item.action)}
              {item.effectivePaperId ? ` · 目标 ${item.effectivePaperId}` : ""}
              {item.blockingCodes.length > 0 ? ` · 阻塞 ${item.blockingCodes.length}` : ""}
            </summary>
            <div className="mt-3 grid gap-3">
              <div>
                <strong className="text-xs text-ink/55">身份与来源摘要</strong>
                <div className="mt-1 flex flex-wrap gap-2">
                  {item.identityEvidence.length > 0 ? item.identityEvidence.map((evidence) => (
                    <span className="quiet-chip" key={`${item.candidateId}:${evidence.kind}:${evidence.value}`} title={evidence.value}>
                      {evidence.rank}. {evidence.label}
                    </span>
                  )) : <span className="text-xs text-ink/45">无可用身份依据</span>}
                </div>
              </div>
              {item.fieldChanges.length > 0 ? (
                <div className="grid gap-2">
                  {item.fieldChanges.map((change) => (
                    <div key={`${item.candidateId}:${change.field}`} className="grid gap-1 rounded-lg border border-line/40 p-2 text-xs md:grid-cols-[120px_1fr_1fr]">
                      <strong>{change.field} · {importCommitFieldActionLabel(change.action)}</strong>
                      <span title={change.existingValue}>现有：{change.existingValue || "空"}</span>
                      <span title={change.incomingValue}>候选：{change.incomingValue || "空"}</span>
                    </div>
                  ))}
                </div>
              ) : <span className="text-xs text-ink/45">该项不会产生字段变更。</span>}
              {item.blockingCodes.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {item.blockingCodes.map((code) => <code key={code} className="quiet-chip">{code}</code>)}
                </div>
              ) : null}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

function ImportCommitHistoryPanel({
  entries,
  busy,
  onRollback,
  onViewImportedPapers,
}: {
  entries: SideraImportCommitStatus[];
  busy: boolean;
  onRollback: (entry: SideraImportCommitStatus) => void;
  onViewImportedPapers: (paperIds: string[]) => void;
}) {
  return (
    <section className="mini-card mt-4" aria-label="题录提交历史">
      <div className="flex items-center justify-between gap-2">
        <strong>提交与回滚历史</strong>
        <span className="text-xs text-ink/45">{entries.length} 次操作</span>
      </div>
      {entries.length > 0 ? (
        <div className="mt-3 grid gap-2">
          {entries.map((entry, index) => (
            <article key={`${entry.commitId ?? entry.batchId}:${entry.completedAtMs ?? index}`} className="rounded-xl border border-line/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong>{importReviewBatchStatusLabel(entry.batchStatus)}</strong>
                  <p className="mt-1 text-xs text-ink/45">
                    {entry.completedAtMs ? formatDateTime(new Date(entry.completedAtMs).toISOString()) : "尚无提交时间"}
                    {entry.commitId ? ` · ${entry.commitId}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {entry.batchStatus === "committed" && (entry.paperIds?.length ?? 0) > 0 ? (
                    <button type="button" className="secondary-action h-8" onClick={() => onViewImportedPapers(entry.paperIds ?? [])} disabled={busy}>
                      查看已入库论文
                    </button>
                  ) : null}
                  {entry.batchStatus === "committed" && entry.commitId && entry.afterRevision !== undefined ? (
                    <button type="button" className="secondary-action h-8" onClick={() => onRollback(entry)} disabled={busy}>
                      整次回滚
                    </button>
                  ) : <span className="text-xs text-ink/45">只读</span>}
                </div>
              </div>
              <p className="mt-2 text-xs text-ink/55">
                {entry.beforeRevision !== undefined && entry.afterRevision !== undefined
                  ? `revision ${entry.beforeRevision} → ${entry.afterRevision}`
                  : "尚未产生主库 revision 变更"}
                {entry.rollbackRevision !== undefined ? ` · 回滚至新 revision ${entry.rollbackRevision}` : ""}
              </p>
              {entry.counts ? (
                <p className="mt-1 text-xs text-ink/55">
                  新增 {entry.counts.insertCount} · 合并 {entry.counts.mergeCount} · 独立 {entry.counts.keepSeparateCount} · 跳过 {entry.counts.skipCount}
                </p>
              ) : null}
              {entry.errorCode ? <code className="mt-2 block text-xs text-red-300">{entry.errorCode}</code> : null}
            </article>
          ))}
        </div>
      ) : <p className="mt-2 text-sm text-ink/45">该批次尚无正式提交或回滚历史。</p>}
    </section>
  );
}

function ImportRollbackResultPanel({ result }: { result: SideraImportRollbackResult }) {
  return (
    <section className="mini-card mb-4" aria-label="题录回滚结果">
      <div className="flex items-center gap-2">
        {result.rollbackConflicts.length > 0 ? <AlertTriangle className="text-amber" size={16} /> : <CheckCircle2 className="text-emerald-300" size={16} />}
        <strong>{result.rollbackConflicts.length > 0 ? "整次回滚已被阻止" : "整次提交已回滚"}</strong>
      </div>
      <p className="mt-2 text-sm text-ink/60">
        恢复 {result.restoredCount} 条 · 删除 {result.deletedCount} 条
        {result.rollbackRevision !== undefined ? ` · 回滚 revision ${result.rollbackRevision}` : ""}
      </p>
      {result.rollbackConflicts.length > 0 ? (
        <div className="mt-3 grid gap-2">
          {result.rollbackConflicts.map((conflict) => (
            <div key={`${conflict.candidateId}:${conflict.paperId}:${conflict.code}`} className="rounded-lg border border-amber-400/20 p-2 text-xs text-ink/65">
              <strong>{conflict.code}</strong>
              <span className="ml-2">论文 {conflict.paperId}</span>
              {conflict.fields.length > 0 ? <p className="mt-1">发生漂移的字段：{conflict.fields.join("、")}</p> : null}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function importReviewBatchStatusLabel(value: SideraImportReviewBatch["status"]) {
  return {
    active: "审查中",
    discarded: "已放弃",
    committing: "提交中 · 只读",
    committed: "已提交 · 只读",
    "commit-failed": "提交失败",
    "rolled-back": "已回滚 · 只读",
  }[value];
}

function matchesEditableImportReviewStatus(value: SideraImportReviewBatch["status"]) {
  return value === "active" || value === "commit-failed";
}

function importCommitActionLabel(value: string) {
  return {
    insert: "新增记录",
    merge: "合并记录",
    "keep-separate": "独立记录",
    skip: "跳过",
  }[value] ?? value;
}

function importCommitFieldActionLabel(value: string) {
  return {
    insert: "写入",
    "fill-empty": "填补空字段",
    "preserve-existing": "保留现有值",
    unchanged: "不变",
    skip: "跳过",
  }[value] ?? value;
}

function importCandidateClassificationLabel(value: SideraImportCandidate["classification"]) {
  return { new: "新记录", merge: "建议合并", conflict: "身份冲突", invalid: "无效候选" }[value];
}

function importDecisionLabel(value: SideraImportDecisionKind) {
  return {
    "accept-new": "已确认新记录",
    "accept-merge": "已确认合并",
    "keep-separate": "保留独立",
    skip: "已跳过",
    unresolved: "待后续处理",
  }[value];
}

function importIdentityKindLabel(value: string) {
  return {
    doi: "DOI",
    "provider-record": "供应商记录",
    "canonical-url": "详情 URL",
    "title-author-year": "题名作者年份",
  }[value] ?? value;
}

function ImportPreviewPanel({
  preview,
  job,
  progress,
  onConfirm,
  onPause,
  onResume,
  onCancel,
  busy,
}: {
  preview: ImportPreview;
  job: ImportJobState | null;
  progress: string;
  onConfirm: () => void;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const importing = job?.status === "running" || job?.status === "paused";
  const percent = job ? Math.round((job.written / Math.max(1, job.total)) * 100) : 0;
  return (
    <section className="panel-card">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="panel-title">
            <FileUp size={17} />
            导入预览：{preview.fileName}
          </div>
          <p className="mt-2 text-sm text-ink/55">总行数 {preview.totalRows}，有效 {preview.validRows.length}，重复 {preview.duplicateRows.length}，无效 {preview.invalidRows.length}。</p>
        </div>
        <div className="flex gap-2">
          {importing ? (
            job?.status === "paused" ? (
              <button className="primary-action h-10 gap-2" onClick={onResume}>
                <Play size={15} />
                继续
              </button>
            ) : (
              <button className="secondary-action h-10 gap-2" onClick={onPause}>
                <Pause size={15} />
                暂停
              </button>
            )
          ) : (
            <button className="primary-action h-10 gap-2" onClick={() => void onConfirm()} disabled={busy || preview.validRows.length === 0}>
              <Save size={15} />
              确认入库
            </button>
          )}
          <button className="secondary-action h-10 gap-2" onClick={onCancel}>
            <X size={15} />
            {importing ? "取消导入" : "取消"}
          </button>
        </div>
      </div>
      {job && (
        <div className="mt-4 rounded-[8px] border border-cyan/20 bg-cyan/5 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-cyan">
            <span>{progress || `已写入 ${job.written} / ${job.total}`}</span>
            <span>{job.status} · {percent}% · 新增 {job.inserted} · 更新 {job.updated}</span>
          </div>
          <div className="progress-track mt-3"><div style={{ width: `${percent}%` }} /></div>
        </div>
      )}
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <div className="mini-card">
          <div className="text-sm font-medium text-ink">学科分布</div>
          <div className="mt-2 space-y-1 text-xs text-ink/55">{preview.fieldCounts.slice(0, 6).map((row) => <div key={row.field}>{row.field}: {row.count}</div>)}</div>
        </div>
        <div className="mini-card">
          <div className="text-sm font-medium text-ink">来源分布</div>
          <div className="mt-2 space-y-1 text-xs text-ink/55">{preview.sourceCounts.map((row) => <div key={row.source}>{row.source}: {row.count}</div>)}</div>
        </div>
        <div className="mini-card">
          <div className="text-sm font-medium text-ink">错误行示例</div>
          <div className="mt-2 space-y-1 text-xs text-ink/55">{preview.invalidRows.slice(0, 4).map((row) => <div key={row.index}>第 {row.index} 行：{row.reason}</div>) || "无"}</div>
        </div>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {preview.validRows.slice(0, 6).map((paper) => (
          <div key={paper.id} className="mini-card">
            <div className="line-clamp-2 text-sm font-medium text-ink">{paper.title}</div>
            <div className="mt-2 text-xs text-ink/45">{paper.source} | {paper.year ?? "未知年份"} | {paper.field}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function ImportProgressPanel({
  job,
  progress,
  onPause,
  onResume,
  onCancel,
}: {
  job: ImportJobState;
  progress: string;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
}) {
  const active = job.status === "running" || job.status === "paused";
  const percent = job.total > 0 ? Math.min(100, Math.round((job.written / job.total) * 100)) : job.status === "done" ? 100 : 0;
  return (
    <section className="panel-card">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="panel-title">
            <Database size={17} />
            大文件直导：{job.fileName ?? "论文数据文件"}
          </div>
          <p className="mt-2 text-sm text-ink/55">{progress || job.message || "正在由 Tauri/Rust 侧读取文件并分批写入 SQLite。"}</p>
        </div>
        <div className="flex gap-2">
          {active && (job.status === "paused" ? (
            <button className="primary-action h-10 gap-2" onClick={onResume}><Play size={15} />继续</button>
          ) : (
            <button className="secondary-action h-10 gap-2" onClick={onPause}><Pause size={15} />暂停</button>
          ))}
          {active && <button className="secondary-action h-10 gap-2" onClick={onCancel}><X size={15} />取消</button>}
        </div>
      </div>
      <div className="mt-4 rounded-[8px] border border-cyan/20 bg-cyan/5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-cyan">
          <span>{job.status} · 已处理 {job.written.toLocaleString()} 行</span>
          <span>新增 {job.inserted.toLocaleString()} · 更新 {job.updated.toLocaleString()} · 无效 {(job.invalidRows ?? 0).toLocaleString()} · 重复 {(job.duplicateRows ?? 0).toLocaleString()}</span>
        </div>
        <div className="progress-track mt-3"><div style={{ width: `${percent}%` }} /></div>
        {job.recovery?.safeToRerun && (
          <div className="mt-3 rounded-[6px] border border-white/10 bg-black/18 px-3 py-2 text-xs leading-5 text-ink/55">
            恢复策略：每 {job.recovery.batchSize.toLocaleString()} 行左右分批写入；{job.recovery.strategy}
          </div>
        )}
      </div>
    </section>
  );
}

const GALAXY_FIELD_COLORS = ["#8EA7FF", "#B58DFF", "#F3B75D", "#F47A9C", "#58D4F2", "#D8E2F4"];
const GALAXY_BG = "#01040d";
const GALAXY_LAYOUT_STORAGE_KEY = "research-hotspots:galaxy-layout";

function galaxyLoadPhaseLabel(phase: GalaxyLoadPhase) {
  if (phase === "cache") return "正在读取 SQLite 星图缓存";
  if (phase === "mysql") return "正在连接 MySQL 并更新缓存";
  return "正在构建 app17 星图";
}

type GalaxySelectedPaperDetail = {
  id: string;
  title: string;
  source: string;
  year?: number;
  field: string;
  abstractText: string;
  authors?: string;
  doi?: string;
  url?: string;
  categories?: string;
  publishedDate?: string;
  createdAt?: string;
  updatedAt?: string;
  kind: "ordinary" | "representative";
};

function galaxyPaperPanelClass(state: GalaxyPaperPanelState) {
  if (state === "staged") return "galaxy-paper-reading-panel-staged";
  if (state === "entering") return "galaxy-paper-reading-panel-entering";
  if (state === "visible") return "galaxy-paper-reading-panel-visible";
  if (state === "exiting") return "galaxy-paper-reading-panel-exiting";
  return "galaxy-paper-reading-panel-hidden";
}

function galaxyPaperInspectorClass(state: GalaxyPaperPanelState) {
  if (state === "staged") return "galaxy-inspector-paper-reading-staged";
  if (state === "entering") return "galaxy-inspector-paper-reading-entering";
  if (state === "visible") return "galaxy-inspector-paper-reading-visible";
  if (state === "exiting") return "galaxy-inspector-paper-reading-exiting";
  return "galaxy-inspector-paper-reading-hidden";
}

function GalaxyPaperReadingPanel({
  paper,
  paperId,
  fallbackYear,
  representative,
  status,
  error,
  inspectionMode,
  panelState,
  onToggleInspection,
  onReturn,
  onOpenPaper,
  fullscreen = false,
}: {
  paper?: GalaxySelectedPaperDetail;
  paperId: string;
  fallbackYear?: number;
  representative: boolean;
  status: "idle" | "loading" | "ready" | "missing" | "error";
  error: string;
  inspectionMode: GalaxyPaperInspectionMode;
  panelState: GalaxyPaperPanelState;
  onToggleInspection: () => void;
  onReturn: () => void;
  onOpenPaper: (paper: { id: string; title: string; field: string }) => void;
  fullscreen?: boolean;
}) {
  const loading = !paper && (status === "idle" || status === "loading");
  const displayTitle = paper?.title || (representative ? "代表论文" : "普通论文");
  const displayYear = paper?.year ?? fallbackYear;
  return (
    <section className={`galaxy-paper-reading-panel ${galaxyPaperPanelClass(panelState)} ${fullscreen ? "galaxy-paper-reading-panel-fullscreen" : ""}`} aria-label="论文近景详情">
      <header className="galaxy-paper-reading-header">
        <div className="galaxy-paper-reading-kicker">{representative ? "代表论文能量光核" : "普通论文近景"}</div>
        <h2>{displayTitle}</h2>
        <div className="galaxy-paper-reading-status">
          <span>{paper?.source || "来源待读取"}</span>
          <span>{displayYear ?? "未知年份"}</span>
          <span>{paper?.field || "当前热点学科"}</span>
        </div>
      </header>
      <div className="galaxy-paper-reading-scroll">
        {loading ? (
          <div className="galaxy-paper-reading-skeleton" aria-label="正在读取论文详情">
            <span /><span /><span /><span />
            <p>正在从 SQLite 读取论文完整信息...</p>
          </div>
        ) : paper ? (
          <>
            <section className="galaxy-paper-reading-section">
              <h3>摘要</h3>
              <p>{paper.abstractText || "暂无摘要。"}</p>
            </section>
            <section className="galaxy-paper-reading-section galaxy-paper-reading-metadata">
              <h3>论文信息</h3>
              <dl>
                <div><dt>作者</dt><dd>{paper.authors || "暂无作者信息"}</dd></div>
                <div><dt>分类</dt><dd>{paper.categories || "暂无分类信息"}</dd></div>
                <div><dt>发布日期</dt><dd>{paper.publishedDate || paper.year || "未知"}</dd></div>
                <div><dt>DOI</dt><dd>{paper.doi || "暂无 DOI"}</dd></div>
                <div><dt>URL</dt><dd>{paper.url || "暂无原文链接"}</dd></div>
              </dl>
            </section>
            <details className="galaxy-paper-record-details">
              <summary>记录信息</summary>
              <dl>
                <div><dt>论文 ID</dt><dd>{paper.id}</dd></div>
                <div><dt>创建时间</dt><dd>{paper.createdAt || "证据快照未提供"}</dd></div>
                <div><dt>更新时间</dt><dd>{paper.updatedAt || "证据快照未提供"}</dd></div>
              </dl>
            </details>
          </>
        ) : (
          <div className="galaxy-paper-reading-error">
            <strong>完整记录暂不可用</strong>
            <p>{error || "SQLite 中未找到该论文的完整记录，但仍可继续观察其星图坐标。"}</p>
            <small>论文 ID：{paperId}</small>
          </div>
        )}
        <p className="galaxy-paper-visual-note">
          {representative
            ? "能量光核仅为代表论文视觉标记，不表示引用量、影响力或真实能量。"
            : "近景球面为视觉映射，不表示论文具有真实物理尺度或行星属性。"}
        </p>
      </div>
      <footer className="galaxy-paper-reading-actions">
        {paper && <BrowsePaperReading list="galaxy-paper" paperId={paper.id} title={paper.title} />}
        {paper && <button className="secondary-action h-9 gap-2 px-3" onClick={() => onOpenPaper(paper)}><BookOpen size={15} />进入文献列表</button>}
        {paper?.url && <button className="secondary-action h-9 gap-2 px-3" onClick={() => void openExternalUrl(paper.url!)}><Globe2 size={15} />打开原文</button>}
        <button className="secondary-action h-9 gap-2 px-3" onClick={onToggleInspection}>
          {inspectionMode === "centered" ? <><ArrowRight size={15} />展开详情</> : <><LocateFixed size={15} />居中观察</>}
        </button>
        <button className="secondary-action h-9 gap-2 px-3" onClick={onReturn}><ArrowLeft size={15} />返回系统中心</button>
      </footer>
    </section>
  );
}

type GalaxyToolbarPopover = "closed" | "field-filter" | "filters" | "more";

type GalaxyContextRailState =
  | { mode: "closed" }
  | { mode: "hotspot"; hotspotId: string }
  | { mode: "paper-summary"; hotspotId: string; paperId: string }
  | { mode: "paper-reading"; hotspotId: string; paperId: string };

function GalaxyView({
  active,
  readingAway,
  navigationOpen,
  titleBarToolsHost,
  hotspots,
  papers,
  settings,
  activeProject,
  libraryStatus,
  v20Snapshot,
  app17Session,
  app17SessionKey,
  visualReview,
  visualReviewIntent,
  onEnsureApp17,
  onRefreshApp17,
  onAskTopic,
  onOpenPipeline,
  onOpenPaperList,
  onOpenPaper,
  onSaveLiterature,
  literature, onComparePapers, onOpenReadingList,
}: {
  active: boolean;
  readingAway: boolean;
  navigationOpen: boolean;
  titleBarToolsHost: HTMLDivElement | null;
  hotspots: Hotspot[];
  papers: Paper[];
  settings: AiSettings;
  activeProject: Project;
  libraryStatus: PaperLibraryStatus | null;
  v20Snapshot: V20HotspotSnapshot | null;
  app17Session: GalaxySessionState;
  app17SessionKey: string;
  visualReview: boolean;
  visualReviewIntent?: GalaxyVisualReviewIntent;
  onEnsureApp17: () => Promise<void>;
  onRefreshApp17: () => Promise<void>;
  onAskTopic: (id: string, snapshotId: string) => void;
  onOpenPipeline: () => void;
  onOpenPaperList: (hotspot: Hotspot) => void;
  onOpenPaper: (paper: { id: string; title: string; field: string }) => void;
  onSaveLiterature?: (paperId: string) => void;
  literature: ProjectLiteratureState;
  onComparePapers: (ids: string[], readSelectedPapers: boolean) => void;
  onOpenReadingList: (candidateId: string) => void;
}) {
  const literatureData = literature.data;
  const visualReviewCapture = visualReview
    && typeof window !== "undefined"
    && new URLSearchParams(window.location.search).get("capture") === "clean";
  const [field, setField] = useState("all");
  const [paperFilters, setPaperFilters] = useState<GalaxyPaperFilter>({ year: "", source: "", reading: "", method: "" });
  const [paperList, setPaperList] = useState(false), [listPage, setListPage] = useState(0), [picked, setPicked] = useState<string[]>([]);
  const app17Payload = app17Session.payload;
  const snapshotKey = app17Payload?.snapshotId || app17Payload?.generatedAt || "";
  const [topicFilter, setTopicFilter] = useState<{ snapshot: string; id: string }>();
  const topicId = topicFilter?.snapshot === snapshotKey ? topicFilter.id : "";
  const facets = useMemo(() => {
    const years = new Set<number>();
    let missingSources = false;
    for (const paper of app17Payload?.papers ?? []) {
      if (paper.year) years.add(paper.year);
      if (!paper.source) missingSources = true;
    }
    return { years: [...years].sort((a, b) => b - a), missingSources };
  }, [app17Payload]);
  const [legacyCatalog, setLegacyCatalog] = useState<{ key: string; payload: App17GalaxyPayload; sources: Map<string, string>; error?: string }>();
  const currentCatalog = legacyCatalog?.payload === app17Payload && legacyCatalog?.key === app17SessionKey ? legacyCatalog : undefined;
  const needCatalog = Boolean(paperFilters.source) && facets.missingSources;
  useEffect(() => {
    if (!active || !needCatalog || !app17Payload?.ready || currentCatalog) return;
    let live = true;
    const read = visualReview
      ? getPapersByIds(settings.databaseDir, activeProject.id, app17Payload.papers.filter((p) => !p.source).map((p) => p.rawPaperId))
      : loadPdfMatchingCatalog(settings.databaseDir, activeProject.id).then((catalog) => catalog.papers);
    read.then((rows) => {
      if (live) setLegacyCatalog({ key: app17SessionKey, payload: app17Payload, sources: new Map(rows.map((p) => [p.id, p.source])) });
    }).catch((error) => {
      if (live) setLegacyCatalog({ key: app17SessionKey, payload: app17Payload, sources: new Map(), error: String(error) });
    });
    return () => { live = false; };
  }, [active, needCatalog, currentCatalog, app17Payload, app17SessionKey, visualReview, settings.databaseDir, activeProject.id]);
  const [layoutMode, setLayoutMode] = useState<GalaxyLayoutMode>("semantic");
  const [visualMode, setVisualMode] = useState<GalaxyVisualMode>(
    visualReviewIntent?.preset ? "galaxy" : "nebula",
  );
  const [minPaperCount, setMinPaperCount] = useState(1);
  const [minConfidence, setMinConfidence] = useState(0);
  useEffect(() => { setListPage(0); setPicked([]); }, [field, topicId, paperFilters, minPaperCount, minConfidence, activeProject.id, settings.databaseDir, v20Snapshot?.activeSnapshotId]);
  const [selectedId, setSelectedId] = useState("");
  const [selectionActive, setSelectionActive] = useState(false);
  const [galaxyExplorationState, setGalaxyExplorationState] = useState<GalaxyExplorationState>("overview");
  const [galaxySystemViewMode, setGalaxySystemViewMode] = useState<GalaxySystemViewMode>("system");
  const [galaxyPaperFocusState, setGalaxyPaperFocusState] = useState<GalaxyPaperFocusState>("idle");
  const [galaxyPaperInspectionMode, setGalaxyPaperInspectionMode] = useState<GalaxyPaperInspectionMode>("none");
  const [galaxyPaperPanelState, setGalaxyPaperPanelState] = useState<GalaxyPaperPanelState>("hidden");
  const [galaxyContextRailState, setGalaxyContextRailState] = useState<GalaxyContextRailState>({ mode: "closed" });
  const [galaxyToolbarPopover, setGalaxyToolbarPopover] = useState<GalaxyToolbarPopover>("closed");
  const [galaxyFocusedPaperId, setGalaxyFocusedPaperId] = useState("");
  const [selectedGalaxyPaperId, setSelectedGalaxyPaperId] = useState("");
  const [selectedOrdinaryGalaxyPaper, setSelectedOrdinaryGalaxyPaper] = useState<Paper | null>(null);
  const [galaxyPaperDetailStatus, setGalaxyPaperDetailStatus] = useState<"idle" | "loading" | "ready" | "missing" | "error">("idle");
  const [galaxyPaperDetailError, setGalaxyPaperDetailError] = useState("");
  const [galaxyPaperDetailPerformance, setGalaxyPaperDetailPerformance] = useState<{ queryMs: number; cacheState: GalaxyPaperDetailCacheState }>({ queryMs: 0, cacheState: "idle" });
  const [hotspotEvidence, setHotspotEvidence] = useState<HotspotEvidenceBundle | null>(null);
  const [hotspotEvidenceStatus, setHotspotEvidenceStatus] = useState<"idle" | "loading" | "ready" | "unavailable">("idle");
  const [galaxyEvidencePerformance, setGalaxyEvidencePerformance] = useState<GalaxyEvidencePerformance>({ cacheState: "idle", queryMs: 0, pendingQueries: 0 });
  const [galaxyFullscreen, setGalaxyFullscreen] = useState(false);
  const [galaxyLayoutClassic, setGalaxyLayoutClassic] = useState(() => {
    if (!import.meta.env.DEV) return false;
    return new URLSearchParams(window.location.search).get("galaxyLayout") === "classic";
  });
  const [galaxyCameraPose, setGalaxyCameraPose] = useState<GalaxyCameraPose | undefined>();
  const [cameraCommand, setCameraCommand] = useState<GalaxyCameraCommand>({ kind: "reset", target: [0, 0, 0], distance: 78, nonce: 0 });
  const [galaxyDiagnosticsOpen, setGalaxyDiagnosticsOpen] = useState(false);
  const [galaxyDiagnosticsResetNonce, setGalaxyDiagnosticsResetNonce] = useState(0);
  const [galaxyPerformance, setGalaxyPerformance] = useState<GalaxyPerformanceSnapshot | null>(null);
  const [galaxyDiagnosticsCopyStatus, setGalaxyDiagnosticsCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const galaxyProductSpatialPresentation = !visualReview && !galaxyLayoutClassic;
  const galaxyPresentationFullscreen = galaxyProductSpatialPresentation || galaxyFullscreen;
  const app17Loading = app17Session.loading;
  const app17Error = app17Session.error;
  const app17Notice = app17Session.notice;
  const evidenceCacheRef = useRef(new Map<string, HotspotEvidenceBundle>());
  const evidenceRequestSequenceRef = useRef(0);
  const evidencePendingRequestsRef = useRef(new Set<number>());
  const galaxyPaperDetailCacheRef = useRef(new Map<string, Paper>());
  const galaxyPaperDetailRequestSequenceRef = useRef(0);
  const visualReviewAutomationRef = useRef({ key: "", hotspotSelected: false, systemRequested: false, paperSelected: false, paperRequested: false });
  const galaxyInspectorScrollRef = useRef<HTMLDivElement>(null);
  const galaxyToolbarRef = useRef<HTMLDivElement>(null);
  const cachedSnapshotIds = useMemo(() => Array.from(new Set(hotspots.map((hotspot) => hotspot.snapshotId).filter(Boolean))), [hotspots]);
  const cachedSnapshotId = v20Snapshot?.snapshotId ?? (cachedSnapshotIds.length === 1 ? cachedSnapshotIds[0] : undefined);
  const v20SnapshotConsistent = visualReview || !app17Payload?.ready || Boolean(
    app17Payload.snapshotId && cachedSnapshotId && app17Payload.snapshotId === cachedSnapshotId,
  );
  const app17Available = Boolean(app17Payload?.ready && app17Payload.hotspots.length > 0 && v20SnapshotConsistent);
  const app17Hotspots = useMemo(() => (app17Payload?.ready && v20SnapshotConsistent
    ? (app17Payload.hotspotRecords?.length ? app17Payload.hotspotRecords : app17Payload.hotspots.map(app17HotspotToHotspot))
    : []), [app17Payload, v20SnapshotConsistent]);
  const paperScope = useMemo(() => {
    if (!app17Payload?.ready || !v20SnapshotConsistent || (needCatalog && (!currentCatalog || currentCatalog.error))) return null;
    return filterGalaxyLiterature(app17Payload, paperFilters, currentCatalog?.sources ?? emptyGalaxySources,
      literatureData?.candidates ?? [], literatureData?.comparisons ?? []);
  }, [app17Payload, v20SnapshotConsistent, needCatalog, currentCatalog, paperFilters, literatureData]);
  const displayHotspots = useMemo(() => paperScope === app17Payload ? app17Hotspots :
    paperScope?.hotspotRecords?.length ? paperScope.hotspotRecords : paperScope?.hotspots.map(app17HotspotToHotspot) ?? [],
    [paperScope, app17Payload, app17Hotspots]);
  const visualReviewTargetHotspot = useMemo(() => {
    if (!visualReview || !visualReviewIntent || app17Hotspots.length === 0) return undefined;
    const exact = app17Hotspots.find((hotspot) =>
      (visualReviewIntent.field === undefined || hotspot.field === visualReviewIntent.field)
      && (visualReviewIntent.topic === undefined || hotspot.topicId === visualReviewIntent.topic));
    if (exact) return exact;
    const fieldCandidates = visualReviewIntent.field
      ? app17Hotspots.filter((hotspot) => hotspot.field === visualReviewIntent.field)
      : app17Hotspots;
    return fieldCandidates.slice().sort((left, right) => right.paperCount - left.paperCount)[0]
      ?? app17Hotspots.slice().sort((left, right) => right.paperCount - left.paperCount)[0];
  }, [app17Hotspots, visualReview, visualReviewIntent]);
  const fields = useMemo(() => Array.from(new Set(app17Hotspots.map((hotspot) => hotspot.field))).sort(), [app17Hotspots]);
  const filteredHotspots = useMemo(
    () =>
      displayHotspots.filter((hotspot) => {
        const matchesField = field === "all" || hotspot.field === field;
        const matchesCount = hotspot.paperCount >= minPaperCount;
        const matchesConfidence = (hotspot.confidence ?? 0) >= minConfidence / 100;
        return matchesField && matchesCount && matchesConfidence && (!topicId || hotspot.id === topicId);
      }),
    [displayHotspots, field, minConfidence, minPaperCount, topicId],
  );
  const app17FilteredPayload = useMemo(() => filterApp17Payload(paperScope, filteredHotspots), [paperScope, filteredHotspots]);
  const visiblePapers = app17FilteredPayload?.papers;
  useEffect(() => {
    if (!visiblePapers) return;
    setPicked((ids) => {
      if (!ids.length) return ids;
      const missing = new Set(ids);
      for (const point of visiblePapers) {
        missing.delete(point.rawPaperId); missing.delete(point.scopedPaperId);
        if (!missing.size) return ids;
      }
      return ids.filter((id) => !missing.has(id));
    });
  }, [visiblePapers]);
  function showTopicPapers(hotspot: Hotspot) {
    if (!app17FilteredPayload?.ready) { onOpenPaperList(hotspot); return; }
    setTopicFilter({ snapshot: snapshotKey, id: hotspot.id });
    setPaperList(true);
  }
  const nodes = useMemo(() => buildGalaxyNodes(filteredHotspots, layoutMode, visualMode, GALAXY_FIELD_COLORS), [filteredHotspots, layoutMode, visualMode]);
  const links = useMemo(() => buildHotspotLinks(nodes), [nodes]);
  const galaxyBounds = useMemo(() => calculateGalaxyBounds(nodes), [nodes]);
  const selected = selectedId ? filteredHotspots.find((hotspot) => hotspot.id === selectedId) : undefined;
  const topicQuestionButton = selected && app17Payload?.snapshotId && v20Snapshot?.snapshotId === app17Payload.snapshotId &&
    <button type="button" className="secondary-action h-8 px-3"
      onClick={() => onAskTopic(selected.id, app17Payload.snapshotId!)}>按整个星团提问</button>;
  const selectedNode = nodes.find((node) => node.hotspot.id === selected?.id);
  const selectedLinks = useMemo(
    () =>
      selected
        ? links
            .filter((link) => link.source.hotspot.id === selected.id || link.target.hotspot.id === selected.id)
            .sort((a, b) => b.score - a.score)
        : [],
    [links, selected],
  );
  const similarHotspots = useMemo(
    () =>
      selected
        ? (selected.similarHotspots?.length
            ? selected.similarHotspots
                .map((relation) => ({ hotspot: filteredHotspots.find((hotspot) => hotspot.id === relation.hotspotId), score: relation.score }))
                .filter((item): item is { hotspot: Hotspot; score: number } => Boolean(item.hotspot))
            : nodes
                .filter((node) => node.hotspot.id !== selected.id)
                .map((node) => ({
                  hotspot: node.hotspot,
                  score: keywordSimilarity(selected.keywords, node.hotspot.keywords) + (selected.field === node.hotspot.field ? 0.08 : 0),
                })))
            .filter((item) => item.score > 0.02)
            .sort((a, b) => b.score - a.score)
            .slice(0, 6)
        : [],
    [filteredHotspots, nodes, selected],
  );
  const relatedLinkIds = useMemo(
    () =>
      new Set(
        selectedLinks.flatMap((link) => [
          link.source.hotspot.id,
          link.target.hotspot.id,
        ]),
      ),
    [selectedLinks],
  );
  const activeSelectedId = selectionActive ? selected?.id ?? "" : "";
  // In the immersive layout the inspector is a floating panel: it slides in for
  // a live selection or a paper being read, and stays out of the way otherwise.
  const galaxyContextRailMode = galaxyContextRailState.mode;
  const galaxyInspectorOpen = galaxyContextRailMode !== "closed";
  const visibleRelatedIds = useMemo(() => (selectionActive ? relatedLinkIds : new Set<string>()), [relatedLinkIds, selectionActive]);
  const visibleRelatedIdList = useMemo(() => Array.from(visibleRelatedIds), [visibleRelatedIds]);
  const galaxyLabelIds = useMemo(() => {
    const topIds = filteredHotspots
      .slice()
      .sort((a, b) => (b.paperCount * ((b.confidence ?? 0.5) + 0.5)) - (a.paperCount * ((a.confidence ?? 0.5) + 0.5)))
      .slice(0, 6)
      .map((hotspot) => hotspot.id);
    const selectedIds = selected ? [selected.id] : [];
    const relatedIds = selectionActive ? similarHotspots.slice(0, 4).map((item) => item.hotspot.id) : [];
    return Array.from(new Set([...selectedIds, ...relatedIds, ...topIds])).slice(0, 10);
  }, [filteredHotspots, selected, selectionActive, similarHotspots]);
  const galaxyPaperCount = useMemo(
    () => (app17FilteredPayload?.ready ? app17FilteredPayload.paperCount : 0),
    [app17FilteredPayload],
  );
  const visibleGalaxyHotspotCount = app17FilteredPayload?.ready
    ? visualMode === "nebula"
      ? Math.min(50, app17FilteredPayload.hotspotCount)
      : app17FilteredPayload.hotspotCount
    : Math.min(filteredHotspots.length, 50);
  const representativeIds = useMemo(
    () => (hotspotEvidence && hotspotEvidence.selectedHotspotId === selected?.id ? hotspotEvidence.representativeIds.slice(0, 12) : []),
    [hotspotEvidence, selected?.id],
  );
  const representativeGalaxyPapers = useMemo(
    () => (hotspotEvidence && hotspotEvidence.selectedHotspotId === selected?.id ? hotspotEvidence.representativePapers.slice(0, 10) : []),
    [hotspotEvidence, selected?.id],
  );
  const selectedRepresentativeGalaxyPaper = useMemo(
    () => representativeGalaxyPapers.find((paper) => paper.id === selectedGalaxyPaperId),
    [representativeGalaxyPapers, selectedGalaxyPaperId],
  );
  const selectedGalaxyPaper = useMemo(() => {
    if (selectedRepresentativeGalaxyPaper) {
      return {
        id: selectedRepresentativeGalaxyPaper.id,
        title: selectedRepresentativeGalaxyPaper.title,
        source: selectedRepresentativeGalaxyPaper.source,
        year: selectedRepresentativeGalaxyPaper.year,
        field: selectedRepresentativeGalaxyPaper.field,
        abstractText: selectedRepresentativeGalaxyPaper.abstractText,
        authors: selectedRepresentativeGalaxyPaper.authors,
        doi: selectedRepresentativeGalaxyPaper.doi,
        url: selectedRepresentativeGalaxyPaper.url,
        categories: selectedRepresentativeGalaxyPaper.categories,
        publishedDate: selectedRepresentativeGalaxyPaper.publishedDate,
        createdAt: undefined,
        updatedAt: undefined,
        kind: "representative" as const,
      };
    }
    if (!selectedOrdinaryGalaxyPaper || selectedOrdinaryGalaxyPaper.id !== selectedGalaxyPaperId) return undefined;
    return {
      id: selectedOrdinaryGalaxyPaper.id,
      title: selectedOrdinaryGalaxyPaper.title,
      source: selectedOrdinaryGalaxyPaper.source,
      year: selectedOrdinaryGalaxyPaper.year,
      field: selectedOrdinaryGalaxyPaper.field,
      abstractText: selectedOrdinaryGalaxyPaper.abstract,
      authors: selectedOrdinaryGalaxyPaper.authors,
      doi: selectedOrdinaryGalaxyPaper.doi,
      url: selectedOrdinaryGalaxyPaper.url,
      categories: selectedOrdinaryGalaxyPaper.categories,
      publishedDate: selectedOrdinaryGalaxyPaper.publishedDate,
      createdAt: selectedOrdinaryGalaxyPaper.createdAt,
      updatedAt: selectedOrdinaryGalaxyPaper.updatedAt,
      kind: "ordinary" as const,
    };
  }, [selectedGalaxyPaperId, selectedOrdinaryGalaxyPaper, selectedRepresentativeGalaxyPaper]);
  const selectedGalaxyPaperCoordinate = useMemo(
    () => app17FilteredPayload?.papers.find((paper) => (
      paper.scopedPaperId === selectedGalaxyPaperId || paper.rawPaperId === selectedGalaxyPaperId
    )),
    [app17FilteredPayload, selectedGalaxyPaperId],
  );
  const selectedGalaxyPaperVisual = useMemo(
    () => selectedGalaxyPaperId
      ? {
          id: selectedGalaxyPaperId,
          year: selectedGalaxyPaper?.year ?? selectedGalaxyPaperCoordinate?.year,
          source: selectedGalaxyPaper?.source,
          representative: Boolean(selectedRepresentativeGalaxyPaper),
        }
      : undefined,
    [selectedGalaxyPaper, selectedGalaxyPaperCoordinate?.year, selectedGalaxyPaperId, selectedRepresentativeGalaxyPaper],
  );
  const evidenceBundlePapers = useMemo(() => hotspotEvidenceToPapers(hotspotEvidence), [hotspotEvidence]);
  const fallbackPapersByField = useMemo(() => {
    const index = new Map<string, Paper[]>();
    for (const paper of papers) {
      const rows = index.get(paper.field) ?? [];
      if (rows.length < 8) {
        rows.push(paper);
        index.set(paper.field, rows);
      }
    }
    return index;
  }, [papers]);
  const inspectorRelatedPapers = evidenceBundlePapers.length > 0
    ? evidenceBundlePapers
    : hotspotEvidenceStatus === "unavailable" && selected
      ? fallbackPapersByField.get(selected.field) ?? []
      : [];
  const sourceDistribution = useMemo(
    () =>
      hotspotEvidence?.sourceDistribution?.length
        ? hotspotEvidence.sourceDistribution.map((row) => [row.value, row.count] as [string, number])
        : selected?.sourceDistribution?.length
          ? selected.sourceDistribution.map((row) => [row.value, row.count] as [string, number])
          : countBy(inspectorRelatedPapers, (paper) => paper.source).slice(0, 5),
    [hotspotEvidence, inspectorRelatedPapers, selected],
  );
  const yearDistribution = useMemo(() => (hotspotEvidence?.yearEvolution?.length ? hotspotEvidence.yearEvolution : selected?.evolution ?? []).slice().sort((a, b) => a.year - b.year).slice(-8), [hotspotEvidence, selected]);

  useEffect(() => {
    if (!active) return;
    void onEnsureApp17();
    // The view stays mounted while hidden. A committed snapshot invalidates its
    // cached payload without changing the database/project key.
  }, [active, app17SessionKey, v20Snapshot?.snapshotId]);

  useEffect(() => {
    if (!active && !readingAway) setGalaxyFullscreen(false);
  }, [active, readingAway]);

  useEffect(() => {
    galaxyPaperDetailCacheRef.current.clear();
    galaxyPaperDetailRequestSequenceRef.current += 1;
    setSelectedOrdinaryGalaxyPaper(null);
    setGalaxyPaperDetailStatus("idle");
    setGalaxyPaperDetailError("");
    setGalaxyPaperDetailPerformance({ queryMs: 0, cacheState: "idle" });
  }, [app17SessionKey, app17Payload?.generatedAt]);

  useEffect(() => {
    galaxyInspectorScrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
    setSelectedGalaxyPaperId("");
    setSelectedOrdinaryGalaxyPaper(null);
    setGalaxyPaperDetailStatus("idle");
    setGalaxyPaperDetailError("");
    setGalaxySystemViewMode("system");
    setGalaxyPaperFocusState("idle");
    setGalaxyPaperInspectionMode("none");
    setGalaxyPaperPanelState("hidden");
    setGalaxyFocusedPaperId("");
  }, [selected?.id]);

  useEffect(() => {
    const requestSequence = ++galaxyPaperDetailRequestSequenceRef.current;
    if (!selectedGalaxyPaperId) {
      setSelectedOrdinaryGalaxyPaper(null);
      setGalaxyPaperDetailStatus("idle");
      setGalaxyPaperDetailError("");
      setGalaxyPaperDetailPerformance({ queryMs: 0, cacheState: "idle" });
      return;
    }
    if (selectedRepresentativeGalaxyPaper) {
      setSelectedOrdinaryGalaxyPaper(null);
      setGalaxyPaperDetailStatus("ready");
      setGalaxyPaperDetailError("");
      setGalaxyPaperDetailPerformance({ queryMs: 0, cacheState: "representative" });
      return;
    }

    const cached = galaxyPaperDetailCacheRef.current.get(selectedGalaxyPaperId);
    if (cached) {
      galaxyPaperDetailCacheRef.current.delete(selectedGalaxyPaperId);
      galaxyPaperDetailCacheRef.current.set(selectedGalaxyPaperId, cached);
      setSelectedOrdinaryGalaxyPaper(cached);
      setGalaxyPaperDetailStatus("ready");
      setGalaxyPaperDetailError("");
      setGalaxyPaperDetailPerformance({ queryMs: 0, cacheState: "hit" });
      return;
    }

    setSelectedOrdinaryGalaxyPaper(null);
    setGalaxyPaperDetailStatus("loading");
    setGalaxyPaperDetailError("");
    setGalaxyPaperDetailPerformance({ queryMs: 0, cacheState: "miss" });
    const startedAt = performance.now();
    void getPapersByIds(settings.databaseDir, activeProject.id, [selectedGalaxyPaperId])
      .then((rows) => {
        if (requestSequence !== galaxyPaperDetailRequestSequenceRef.current) return;
        const queryMs = performance.now() - startedAt;
        const paper = rows[0];
        if (!paper) {
          setGalaxyPaperDetailStatus("missing");
          setGalaxyPaperDetailError("SQLite 中未找到该论文的完整记录。");
          setGalaxyPaperDetailPerformance({ queryMs, cacheState: "missing" });
          return;
        }
        const cache = galaxyPaperDetailCacheRef.current;
        cache.delete(selectedGalaxyPaperId);
        cache.set(selectedGalaxyPaperId, paper);
        while (cache.size > 128) {
          const oldestKey = cache.keys().next().value as string | undefined;
          if (!oldestKey) break;
          cache.delete(oldestKey);
        }
        setSelectedOrdinaryGalaxyPaper(paper);
        setGalaxyPaperDetailStatus("ready");
        setGalaxyPaperDetailPerformance({ queryMs, cacheState: "miss" });
      })
      .catch((error) => {
        if (requestSequence !== galaxyPaperDetailRequestSequenceRef.current) return;
        setGalaxyPaperDetailStatus("error");
        setGalaxyPaperDetailError(error instanceof Error ? error.message : String(error));
        setGalaxyPaperDetailPerformance({ queryMs: performance.now() - startedAt, cacheState: "error" });
      });
  }, [activeProject.id, representativeGalaxyPapers, selectedGalaxyPaperId, selectedRepresentativeGalaxyPaper, settings.databaseDir]);

  function commandCamera(kind: GalaxyCameraCommand["kind"]) {
    const target = kind === "reset" ? [0, 0, 0] as [number, number, number] : galaxyBounds.center;
    const distance = kind === "reset" ? 78 : galaxyBounds.distance;
    setCameraCommand((current) => ({ kind, target, distance, nonce: current.nonce + 1 }));
  }

  function selectGalaxyHotspot(hotspotId: string) {
    if (galaxyExplorationState !== "overview") return;
    setSelectedId(hotspotId);
    setSelectionActive(true);
    setGalaxyContextRailState({ mode: "hotspot", hotspotId });
  }

  function closeGalaxyContextRail() {
    setGalaxyContextRailState({ mode: "closed" });
    if (galaxyExplorationState === "overview") setSelectionActive(false);
  }

  function handleGalaxyDiagnosticsOpenChange(open: boolean) {
    setGalaxyDiagnosticsOpen(open);
    setGalaxyDiagnosticsCopyStatus("idle");
    if (open) {
      setGalaxyPerformance(null);
      setGalaxyDiagnosticsResetNonce((value) => value + 1);
    }
  }

  function resetGalaxyDiagnostics() {
    setGalaxyPerformance(null);
    setGalaxyEvidencePerformance((current) => ({ ...current, cacheState: "idle", queryMs: 0 }));
    setGalaxyDiagnosticsCopyStatus("idle");
    setGalaxyDiagnosticsResetNonce((value) => value + 1);
  }

  async function copyGalaxyDiagnostics() {
    if (!galaxyPerformance || !navigator.clipboard) {
      setGalaxyDiagnosticsCopyStatus("failed");
      return;
    }
    try {
      await navigator.clipboard.writeText(formatGalaxyPerformanceSummary(galaxyPerformance, galaxyEvidencePerformance));
      setGalaxyDiagnosticsCopyStatus("copied");
    } catch {
      setGalaxyDiagnosticsCopyStatus("failed");
    }
  }

  useEffect(() => {
    if (!selectedId) {
      setSelectedId(filteredHotspots[0]?.id ?? "");
      return;
    }
    if (!filteredHotspots.some((hotspot) => hotspot.id === selectedId)) setSelectedId(filteredHotspots[0]?.id ?? "");
  }, [filteredHotspots, selectedId]);

  useEffect(() => {
    if (!visualReview || !visualReviewIntent || !visualReviewTargetHotspot || !app17Payload?.generatedAt) return;
    const automationKey = [
      app17Payload.generatedAt,
      visualReviewTargetHotspot.id,
      visualReviewIntent.stage,
      visualReviewIntent.paperId ?? "",
      visualReviewIntent.preset ?? "",
    ].join("::");
    if (visualReviewAutomationRef.current.key !== automationKey) {
      visualReviewAutomationRef.current = {
        key: automationKey,
        hotspotSelected: false,
        systemRequested: false,
        paperSelected: false,
        paperRequested: false,
      };
    }
    if (visualReviewAutomationRef.current.hotspotSelected) return;
    visualReviewAutomationRef.current.hotspotSelected = true;
    setField(visualReviewIntent.preset === "global"
      ? "all"
      : visualReviewTargetHotspot.field);
    setSelectedId(visualReviewTargetHotspot.id);
    setSelectionActive(
      visualReviewIntent.preset !== "global"
      && visualReviewIntent.preset !== "interwoven",
    );
  }, [app17Payload?.generatedAt, visualReview, visualReviewIntent, visualReviewTargetHotspot]);

  useEffect(() => {
    if (!visualReview || !visualReviewIntent || !visualReviewTargetHotspot) return;
    if (selected?.id !== visualReviewTargetHotspot.id || visualReviewIntent.stage === "overview") return;
    const automation = visualReviewAutomationRef.current;
    if (
      galaxyExplorationState === "overview"
      && !automation.systemRequested
      && (hotspotEvidenceStatus === "ready" || hotspotEvidenceStatus === "unavailable")
    ) {
      automation.systemRequested = true;
      commandCamera("enter-system");
      return;
    }
    if (visualReviewIntent.stage !== "paper" || galaxyExplorationState !== "system") return;
    const topicPoints = app17FilteredPayload?.papers.filter((paper) =>
      paper.field === visualReviewTargetHotspot.field && paper.topicId === visualReviewTargetHotspot.topicId) ?? [];
    const requestedPoint = visualReviewIntent.paperId
      ? topicPoints.find((paper) => paper.scopedPaperId === visualReviewIntent.paperId || paper.rawPaperId === visualReviewIntent.paperId)
      : undefined;
    const targetPaperId = requestedPoint?.scopedPaperId
      ?? representativeGalaxyPapers[0]?.id
      ?? topicPoints[0]?.scopedPaperId
      ?? "";
    if (!targetPaperId) return;
    if (!automation.paperSelected) {
      automation.paperSelected = true;
      setSelectedGalaxyPaperId(targetPaperId);
      return;
    }
    if (!automation.paperRequested && galaxyPaperFocusState === "idle") {
      automation.paperRequested = true;
      commandCamera("focus-paper");
    }
  }, [
    app17FilteredPayload,
    galaxyExplorationState,
    galaxyPaperFocusState,
    hotspotEvidenceStatus,
    representativeGalaxyPapers,
    selected?.id,
    selectedGalaxyPaperId,
    visualReview,
    visualReviewIntent,
    visualReviewTargetHotspot,
  ]);

  // Camera fitting is an explicit user action. Filtering and display/theory
  // layer swaps must not enqueue a second camera writer or replay the initial fit.

  useEffect(() => {
    if (!active && !readingAway) {
      setGalaxyContextRailState({ mode: "closed" });
      setGalaxyToolbarPopover("closed");
    }
  }, [active, readingAway]);

  useEffect(() => {
    evidenceRequestSequenceRef.current += 1;
    evidenceCacheRef.current.clear();
    setHotspotEvidence(null);
    setHotspotEvidenceStatus("idle");
    setGalaxyEvidencePerformance({ cacheState: "idle", queryMs: 0, pendingQueries: evidencePendingRequestsRef.current.size });
  }, [activeProject.id, app17Payload?.generatedAt, settings.databaseDir]);

  useEffect(() => {
    const requestSequence = evidenceRequestSequenceRef.current + 1;
    evidenceRequestSequenceRef.current = requestSequence;
    if (!selected) {
      setHotspotEvidence(null);
      setHotspotEvidenceStatus("idle");
      setGalaxyEvidencePerformance((current) => ({ ...current, cacheState: "idle", queryMs: 0 }));
      return;
    }

    const cacheKey = app17EvidenceCacheKey(activeProject.id, selected.field, selected.topicId);
    const cached = readApp17EvidenceCache(evidenceCacheRef.current, cacheKey);
    if (cached) {
      setHotspotEvidence(cached);
      setHotspotEvidenceStatus("ready");
      setGalaxyEvidencePerformance((current) => ({ ...current, cacheState: "hit", queryMs: 0 }));
      return;
    }

    setHotspotEvidence(null);
    setHotspotEvidenceStatus("loading");
    setGalaxyEvidencePerformance((current) => ({ ...current, cacheState: "pending", queryMs: 0 }));
    const timeoutId = window.setTimeout(() => {
      const queryStartedAt = performance.now();
      evidencePendingRequestsRef.current.add(requestSequence);
      setGalaxyEvidencePerformance((current) => ({ ...current, cacheState: "miss", pendingQueries: evidencePendingRequestsRef.current.size }));
      void loadPersistedHotspotEvidence({
        databaseDir: settings.databaseDir,
        projectId: activeProject.id,
        hotspot: selected,
        hotspots: displayHotspots,
        requestSequence,
        maxPapers: 12,
        fetchPapersByIds: (ids) => getPapersByIds(settings.databaseDir, activeProject.id, ids),
      })
        .then((result) => {
          if (requestSequence !== evidenceRequestSequenceRef.current) return;
          const queryMs = performance.now() - queryStartedAt;
          const bundle = result.bundle;
          if (!bundle || result.status !== "ready" || bundle.selectedHotspotId !== selected.id) {
            setHotspotEvidence(null);
            setHotspotEvidenceStatus("unavailable");
            setGalaxyEvidencePerformance((current) => ({ ...current, cacheState: "error", queryMs }));
            return;
          }
          writeApp17EvidenceCache(evidenceCacheRef.current, cacheKey, bundle);
          setHotspotEvidence(bundle);
          setHotspotEvidenceStatus("ready");
          setGalaxyEvidencePerformance((current) => ({ ...current, cacheState: "miss", queryMs }));
        })
        .catch(() => {
          if (requestSequence !== evidenceRequestSequenceRef.current) return;
          setHotspotEvidence(null);
          setHotspotEvidenceStatus("unavailable");
          setGalaxyEvidencePerformance((current) => ({ ...current, cacheState: "error", queryMs: performance.now() - queryStartedAt }));
        })
        .finally(() => {
          evidencePendingRequestsRef.current.delete(requestSequence);
          setGalaxyEvidencePerformance((current) => ({ ...current, pendingQueries: evidencePendingRequestsRef.current.size }));
        });
    }, APP17_EVIDENCE_DEBOUNCE_MS);

    return () => window.clearTimeout(timeoutId);
  }, [activeProject.id, app17Payload?.generatedAt, displayHotspots, selected, settings.databaseDir]);

  useEffect(() => {
    if (!active || !galaxyFullscreen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setGalaxyFullscreen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [active, galaxyFullscreen]);

  useEffect(() => {
    if (navigationOpen) setGalaxyToolbarPopover("closed");
  }, [navigationOpen]);

  useEffect(() => {
    if (!active || galaxyToolbarPopover === "closed") return undefined;
    const closePopover = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setGalaxyToolbarPopover("closed");
    };
    window.addEventListener("keydown", closePopover, true);
    return () => window.removeEventListener("keydown", closePopover, true);
  }, [active, galaxyToolbarPopover]);

  return (
    <div
      className={galaxyLayoutClassic ? "page-grid galaxy-layout-classic" : "galaxy-layout-immersive"}
      data-navigation-open={navigationOpen ? "true" : "false"}
      data-context-rail={galaxyContextRailMode}
    >
      {active && galaxyProductSpatialPresentation && titleBarToolsHost ? createPortal(
        <div ref={galaxyToolbarRef} className="galaxy-titlebar-tools" data-popover={galaxyToolbarPopover}>
          <GalaxyModeSwitch
            mode={visualMode}
            disabled={galaxyExplorationState !== "overview"}
            onChange={setVisualMode}
          />
          <button
            type="button"
            className="galaxy-titlebar-tool"
            aria-expanded={galaxyToolbarPopover === "filters"}
            onClick={() => setGalaxyToolbarPopover((current) => current === "filters" ? "closed" : "filters")}
          >
            <Search size={13} />
            <span>{field === "all" ? "全部学科" : field}</span>
            <strong>{visibleGalaxyHotspotCount}/{filteredHotspots.length}</strong>
          </button>
          <button type="button" className="galaxy-titlebar-tool" onClick={() => commandCamera("fit")}>适配全图</button>
          {galaxyExplorationState === "overview" && selectedNode ? (
            <button type="button" className="galaxy-titlebar-tool" onClick={() => { setSelectionActive(true); commandCamera("enter-system"); }}>进入热点</button>
          ) : galaxyExplorationState === "system" ? (
            galaxyPaperFocusState === "focused" ? (
              <button type="button" className="galaxy-titlebar-tool" onClick={() => commandCamera("return-system-center")}>返回系统</button>
            ) : (
              <button type="button" className="galaxy-titlebar-tool" onClick={() => commandCamera("exit-system")}>返回全图</button>
            )
          ) : galaxyExplorationState !== "overview" ? (
            <button type="button" className="galaxy-titlebar-tool" onClick={() => commandCamera("exit-system")}>取消过渡</button>
          ) : null}
          <button
            type="button"
            className="galaxy-titlebar-tool galaxy-titlebar-tool--icon"
            aria-label="更多星图工具"
            title="更多星图工具"
            aria-expanded={galaxyToolbarPopover === "more"}
            onClick={() => setGalaxyToolbarPopover((current) => current === "more" ? "closed" : "more")}
          >
            <MoreHorizontal size={15} />
          </button>
          {galaxyToolbarPopover === "more" ? (
            <div className="galaxy-titlebar-popover galaxy-titlebar-popover--more">
              <button type="button" onClick={() => void onRefreshApp17()} disabled={app17Loading}><RefreshCw size={14} />刷新星图数据</button>
              <button type="button" onClick={() => commandCamera("reset")}>重置视角</button>
              <button type="button" onClick={() => commandCamera("top")}>俯视图</button>
              <button type="button" onClick={() => setGalaxyToolbarPopover("filters")}>高级筛选与诊断</button>
              <div className="galaxy-titlebar-popover__divider" />
              <small>{visualMode === "nebula" ? "展示星图" : "理论星图"} · 粒子密度=论文数 · 核心亮度=置信度</small>
              <small>快照 {app17Payload?.snapshotId || "未载入"} · SQLite {libraryStatus ? formatBytes(libraryStatus.sizeBytes) : "loading"}</small>
            </div>
          ) : null}
        </div>,
        titleBarToolsHost,
      ) : null}
      {!galaxyLayoutClassic && galaxyToolbarPopover !== "closed" ? (
        <button
          type="button"
          className="galaxy-toolbar-popover-scrim"
          aria-label="关闭星图工具弹层"
          onClick={() => setGalaxyToolbarPopover("closed")}
        />
      ) : null}
      {galaxyLayoutClassic && (
        <header className="page-header">
          <div>
            <p className="eyebrow">Research Galaxy</p>
            {visualReview && (
              <div className="mb-3 mt-2 inline-flex items-center gap-2 rounded-[6px] border border-cyan/20 bg-cyan/[0.06] px-3 py-2 text-xs text-cyan/80">
                <Database size={13} />
                浏览器视觉快照 · 数据 {formatVisualReviewTimestamp(app17Payload?.generatedAt)} · 构建 {formatVisualReviewTimestamp(__BUILD_TIME__)} · {__BUILD_REVISION__}
              </div>
            )}
            <h1>科研星图</h1>
            <p className="page-subtitle">星图以锐利点阵、星场密度和克制的三色温体系呈现科研热点关系，避免大面积光晕和雾化发光团。</p>
          </div>
        </header>
      )}
      <section
        className={galaxyLayoutClassic ? "panel-card" : "galaxy-filter-bar galaxy-titlebar-filter-popover"}
        data-open={galaxyLayoutClassic || galaxyToolbarPopover === "filters" ? "true" : "false"}
        aria-hidden={!galaxyLayoutClassic && galaxyToolbarPopover !== "filters"}
      >
        <div className="galaxy-filter-expanded-content">
        {!galaxyLayoutClassic && (
          <div className="galaxy-filter-bar-title">
            <span className="eyebrow">Research Galaxy</span>
            <h2>科研星图</h2>
            {visualReview && (
              <span className="galaxy-filter-bar-review">
                <Database size={12} />
                快照 {formatVisualReviewTimestamp(app17Payload?.generatedAt)} · {__BUILD_REVISION__}
              </span>
            )}
          </div>
        )}
        <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
          <SelectControl className="h-10 text-sm" value={field} options={[{ value: "all", label: "全部学科" }, ...fields.map((item) => ({ value: item, label: item }))]} onChange={setField} />
          <div className="flex flex-wrap items-center justify-end gap-2 self-end">
            <div className="quiet-chip">画布 {visibleGalaxyHotspotCount} / {filteredHotspots.length} 个热点</div>
            <button
              type="button"
              className="secondary-action h-8 gap-1.5 px-3"
              disabled={app17Loading}
              onClick={() => void onRefreshApp17()}
              title="重新读取当前统一 V20 星图快照"
            >
              <RefreshCw className={app17Loading && app17Session.phase === "mysql" ? "animate-spin" : ""} size={14} />
              刷新星图数据
            </button>
          </div>
        </div>
        <details className="galaxy-filter-popover">
          <summary>筛选与诊断</summary>
          <div className="galaxy-filter-popover-content">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {app17Available ? (
            <span className="quiet-chip">V20 SQLite 快照：{(app17FilteredPayload?.paperCount ?? app17Payload?.paperCount ?? 0).toLocaleString()} 论文星 / {(app17FilteredPayload?.hotspotCount ?? app17Payload?.hotspotCount ?? 0).toLocaleString()} 热点</span>
          ) : (
            <>
              <span className="quiet-chip">{!v20SnapshotConsistent ? "正在同步 V20 快照，暂不渲染混合数据" : app17Loading ? galaxyLoadPhaseLabel(app17Session.phase) : "统一 V20 星图未就绪"}</span>
            </>
          )}
          {app17Notice && <span className="text-ink/45">{app17Notice}</span>}
          {app17Error && <span className="text-amber-100/75">{app17Error}</span>}
        </div>
        {app17Payload?.ready && <div className="flex flex-wrap items-end gap-2">
          <button className="secondary-action" aria-pressed={paperList} onClick={() => setPaperList(!paperList)}>{paperList ? "返回星图" : "同范围文献列表"}</button>
          <label className="field-label">星团<select className="field-control max-w-56" value={topicId}
            onChange={(event) => setTopicFilter({ snapshot: snapshotKey, id: event.target.value })}>
            <option value="">全部星团</option>{app17Hotspots.map((hotspot) => <option key={hotspot.id} value={hotspot.id}>{hotspot.title}</option>)}</select></label>
          <label className="field-label">年份<select className="field-control" value={paperFilters.year} onChange={(e) => setPaperFilters({ ...paperFilters, year: e.target.value })}>
            <option value="">全部年份</option>{facets.years.map((y) => <option key={y}>{y}</option>)}</select></label>
          <label className="field-label">来源<select className="field-control" value={paperFilters.source} onChange={(e) => setPaperFilters({ ...paperFilters, source: e.target.value })}>
            <option value="">全部来源</option>{["local","institution","openalex","arxiv","cnki"].map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="field-label">阅读状态<select className="field-control" value={paperFilters.reading} onChange={(e) => setPaperFilters({ ...paperFilters, reading: e.target.value })}>
            <option value="">全部状态</option><option value="untracked">未加入清单</option><option value="reading-list">课题待读</option><option value="unread">尚未阅读</option><option value="abstract">已读摘要</option>
            <option value="partial">已读部分</option><option value="complete">已完成精读</option></select></label>
          <label className="field-label">方法记录<input className="field-control" placeholder="匹配方法标签或比较表" value={paperFilters.method} onChange={(e) => setPaperFilters({ ...paperFilters, method: e.target.value })} /></label>
          {needCatalog && !currentCatalog && <span role="status">正在读取旧快照的文献来源…</span>}
          {needCatalog && currentCatalog?.error && <span role="alert">{currentCatalog.error}<button onClick={() => setLegacyCatalog(undefined)}>重读题录</button></span>}
        </div>}
        <FoldSection title="高级筛选" compact>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="field-label text-xs">最少文献<input className="field-control h-9 px-3" type="number" min={1} value={minPaperCount} onChange={(event) => setMinPaperCount(Math.max(1, Number(event.target.value) || 1))} /></label>
            <label className="field-label text-xs">最低置信度<input className="field-control h-9 px-3" type="range" min={0} max={100} value={minConfidence} onChange={(event) => setMinConfidence(Number(event.target.value))} /></label>
          </div>
        </FoldSection>
        <FoldSection
          title="星图性能诊断"
          compact
          onOpenChange={handleGalaxyDiagnosticsOpenChange}
          right={galaxyDiagnosticsOpen && galaxyPerformance ? <span className="quiet-chip">{galaxyPerformance.currentFps.toFixed(0)} FPS</span> : undefined}
        >
          {galaxyPerformance ? (
            <>
              <dl className="galaxy-diagnostics-grid">
                <GalaxyDiagnosticMetric label="当前场景" value={galaxyPerformanceScenarioLabel(galaxyPerformance.scenario)} />
                <GalaxyDiagnosticMetric label="采样窗口" value={`${(galaxyPerformance.sampleDurationMs / 1_000).toFixed(1)} s · ${galaxyPerformance.fullscreen ? "全屏" : "窗口"}`} />
                <GalaxyDiagnosticMetric label="实时 / 平均 FPS" value={`${galaxyPerformance.currentFps.toFixed(1)} / ${galaxyPerformance.averageFps.toFixed(1)}`} />
                <GalaxyDiagnosticMetric label="平均 / P95 / 最大帧" value={`${formatPerformanceMs(galaxyPerformance.averageFrameMs)} / ${formatPerformanceMs(galaxyPerformance.p95FrameMs)} / ${formatPerformanceMs(galaxyPerformance.maxFrameMs)}`} />
                <GalaxyDiagnosticMetric label="WebGL / 标签耗时" value={`${formatPerformanceMs(galaxyPerformance.averageWebglMs)} / ${formatPerformanceMs(galaxyPerformance.averageLabelMs)}`} />
                <GalaxyDiagnosticMetric label="局部辉光 / 渐入" value={`${galaxyBloomModeLabel(galaxyPerformance.bloomEffectiveMode)} / ${Math.round(galaxyPerformance.bloomBlend * 100)}%`} />
                <GalaxyDiagnosticMetric label="Bloom 平均 / P95" value={`${formatPerformanceMs(galaxyPerformance.averageBloomMs)} / ${formatPerformanceMs(galaxyPerformance.p95BloomMs)}`} />
                <GalaxyDiagnosticMetric label="Bloom 阈值 / 强度 / 半径" value={`${galaxyPerformance.bloomThreshold.toFixed(2)} / ${galaxyPerformance.bloomStrength.toFixed(2)} / ${galaxyPerformance.bloomRadius.toFixed(2)}`} />
                <GalaxyDiagnosticMetric label="基础 / Bloom DPR" value={`${galaxyPerformance.pixelRatio.toFixed(2)} / ${galaxyPerformance.bloomBufferPixelRatio.toFixed(2)} · ${galaxyPerformance.bloomAvailable ? "可用" : "不可用"}`} />
                <GalaxyDiagnosticMetric
                  label={galaxyPerformance.ambientTargetFps > 0 || galaxyPerformance.environmentTargetFps > 0 ? "环境目标 / 节拍偏离" : "长帧 >50 / >100 ms"}
                  value={galaxyPerformance.ambientTargetFps > 0 || galaxyPerformance.environmentTargetFps > 0
                    ? `${Math.max(galaxyPerformance.ambientTargetFps, galaxyPerformance.environmentTargetFps)} FPS / ${galaxyPerformance.ambientCadenceMisses}`
                    : `${galaxyPerformance.longFrames50} / ${galaxyPerformance.longFrames100}`}
                />
                <GalaxyDiagnosticMetric label="Draw calls / 点" value={`${galaxyPerformance.drawCalls} / ${galaxyPerformance.renderedPoints.toLocaleString()}`} />
                <GalaxyDiagnosticMetric label="论文点 / 热点" value={`${galaxyPerformance.paperCount.toLocaleString()} / ${galaxyPerformance.hotspotCount.toLocaleString()}`} />
                <GalaxyDiagnosticMetric label="Geometry / Texture" value={`${galaxyPerformance.geometries} / ${galaxyPerformance.textures}`} />
                <GalaxyDiagnosticMetric label="画布 / DPR" value={`${galaxyPerformance.width}×${galaxyPerformance.height} / ${galaxyPerformance.pixelRatio.toFixed(2)}`} />
                <GalaxyDiagnosticMetric label="投影倍率" value={`${galaxyPerformance.projectionZoom.toFixed(2)}×`} />
                <GalaxyDiagnosticMetric label="深空源 球壳 / 视野估算" value={`${galaxyPerformance.environmentStarCount.toLocaleString()} / ${galaxyPerformance.environmentVisibleStarEstimate.toLocaleString()}`} />
                <GalaxyDiagnosticMetric label="深空源 微星 / 紧凑 / 锚点" value={`${galaxyPerformance.environmentMicroCount.toLocaleString()} / ${galaxyPerformance.environmentCompactCount.toLocaleString()} / ${galaxyPerformance.environmentAnchorCount.toLocaleString()}`} />
                <GalaxyDiagnosticMetric label="深空场动态" value={galaxyEnvironmentMotionLabel(galaxyPerformance.environmentMotion)} />
                <GalaxyDiagnosticMetric label="远景动态" value={galaxyAmbientMotionLabel(galaxyPerformance.ambientMotion)} />
                <GalaxyDiagnosticMetric label="选择到首帧" value={galaxyPerformance.selectionToFirstFrameMs > 0 ? formatPerformanceMs(galaxyPerformance.selectionToFirstFrameMs) : "待采样"} />
                <GalaxyDiagnosticMetric label="页面恢复到首帧" value={galaxyPerformance.resumeToFirstFrameMs > 0 ? formatPerformanceMs(galaxyPerformance.resumeToFirstFrameMs) : "待采样"} />
                <GalaxyDiagnosticMetric label="星系跃迁" value={galaxyPerformance.focusTransitionActive ? "进行中" : galaxyPerformance.focusTransitionMs > 0 ? formatPerformanceMs(galaxyPerformance.focusTransitionMs) : "待采样"} />
                <GalaxyDiagnosticMetric label="局部系统准备" value={galaxyPerformance.systemPrepareMs > 0 ? `${formatPerformanceMs(galaxyPerformance.systemPrepareMs)} · ${galaxyPerformance.systemCacheHit ? "缓存命中" : "新建"}` : galaxyPerformance.systemCacheHit ? "缓存命中" : "待采样"} />
                <GalaxyDiagnosticMetric label="局部视觉 / 主星批次" value={`${galaxyPerformance.systemVisualMode === "display" ? "展示图共面" : galaxyPerformance.systemVisualMode === "theory" ? "理论图三维" : "未进入"} / ${galaxyPerformance.systemStarDrawCalls}+${galaxyPerformance.systemStarBloomDrawCalls}`} />
                <GalaxyDiagnosticMetric label="运动论文 / 局部目标" value={`${galaxyPerformance.systemMovingPaperCount} / ${galaxyPerformance.systemTargetFps || 0} FPS`} />
                <GalaxyDiagnosticMetric label="主星直径 / 视口" value={galaxyPerformance.systemStarLod === "none" ? "未进入" : `${galaxyPerformance.systemStarProjectedDiameter.toFixed(1)} px / ${(galaxyPerformance.systemStarViewportRatio * 100).toFixed(1)}%`} />
                <GalaxyDiagnosticMetric label="LOD 混合 / 自转" value={galaxyPerformance.systemStarLod === "none" ? "未进入" : `${Math.round(galaxyPerformance.systemStarLodBlend * 100)}% / ${galaxyPerformance.systemStarRotationDegrees.toFixed(1)}° · ${galaxyPerformance.systemStarMotionActive ? "动态" : "冻结"}`} />
                <GalaxyDiagnosticMetric label="点光 / 光球 / 日冕" value={galaxyPerformance.systemStarLod === "none" ? "未进入" : `${Math.round(galaxyPerformance.systemStarFarCoreBlend * 100)}% / ${Math.round(galaxyPerformance.systemStarLodBlend * 100)}% / ${Math.round(galaxyPerformance.systemStarCoronaBlend * 100)}%`} />
                <GalaxyDiagnosticMetric label="表面细节 / 遮挡" value={galaxyPerformance.systemStarLod === "none" ? "未进入" : `${Math.round(galaxyPerformance.systemStarSurfaceDetailBlend * 100)}% / ${galaxyPerformance.systemStarDepthOcclusionActive ? "启用" : "等待近景"}`} />
                <GalaxyDiagnosticMetric label="表面辉光 / 日冕近景" value={galaxyPerformance.systemStarLod === "none" ? "未进入" : `${Math.round(galaxyPerformance.systemStarSurfaceBloomBlend * 100)}% / ${Math.round(galaxyPerformance.systemStarCoronaCloseupBlend * 100)}%`} />
                <GalaxyDiagnosticMetric label="全景 topic / 局部云" value={`${Math.round(galaxyPerformance.overviewSelectedTopicOpacity * 100)}% / ${Math.round(galaxyPerformance.systemCloudOpacity * 100)}%`} />
                <GalaxyDiagnosticMetric label="非选中论文 / 热点" value={`${Math.round(galaxyPerformance.systemNonSelectedPaperOpacity * 100)}% / ${Math.round(galaxyPerformance.systemNonSelectedHotspotOpacity * 100)}%`} />
                <GalaxyDiagnosticMetric label="进入位移 / 世界漂移" value={`${galaxyPerformance.systemEntryCameraTravelDistance.toFixed(3)} / ${galaxyPerformance.systemEntryNonSelectedWorldDrift.toExponential(2)}`} />
                <GalaxyDiagnosticMetric label="进入射线偏差 / 距离违规" value={`${galaxyPerformance.systemEntryCameraRayDeviation.toExponential(2)} / ${galaxyPerformance.systemEntryDistanceMonotonicViolations}`} />
                <GalaxyDiagnosticMetric label="入口尺度 / 重基准" value={`${galaxyPerformance.systemEntryScale.toFixed(6)} / ${galaxyPerformance.systemCanonicalRebaseCount}`} />
                <GalaxyDiagnosticMetric label="重基准像素 / 云直径比" value={`${galaxyPerformance.systemCanonicalRebaseProjectionDeltaPx.toFixed(3)} px / ${galaxyPerformance.systemEntryCloudDiameterRatio.toFixed(4)}`} />
                <GalaxyDiagnosticMetric label="远景热点 / 论文样本" value={`${galaxyPerformance.farBackgroundHotspotCount} / ${galaxyPerformance.farBackgroundPaperSampleCount}`} />
                <GalaxyDiagnosticMetric label="远景退远 / 交织淡入" value={`${galaxyPerformance.farBackgroundRetreatHotspotCount} / ${galaxyPerformance.farBackgroundCrossfadeHotspotCount}`} />
                <GalaxyDiagnosticMetric label="远景最近 / 最远半径" value={`${galaxyPerformance.farBackgroundNearestRadius.toFixed(2)} / ${galaxyPerformance.farBackgroundFarthestRadius.toFixed(2)}`} />
                <GalaxyDiagnosticMetric label="远景局部向量 / 重基准误差" value={`${galaxyPerformance.farBackgroundLocalOffsetError.toExponential(2)} / ${galaxyPerformance.farBackgroundRebaseProjectionDeltaPx.toFixed(3)} px`} />
                <GalaxyDiagnosticMetric label="中央遮罩可见代理" value={String(galaxyPerformance.farBackgroundCentralMaskVisibleCount)} />
                <GalaxyDiagnosticMetric label="远景论文 / 核心呼吸范围" value={`${(galaxyPerformance.farBackgroundPaperBrightnessMin * 100).toFixed(2)}–${(galaxyPerformance.farBackgroundPaperBrightnessMax * 100).toFixed(2)}% / ${(galaxyPerformance.farBackgroundHotspotCoreBrightnessMin * 100).toFixed(2)}–${(galaxyPerformance.farBackgroundHotspotCoreBrightnessMax * 100).toFixed(2)}%`} />
                <GalaxyDiagnosticMetric label="远景光晕呼吸范围" value={`${(galaxyPerformance.farBackgroundHotspotHaloBrightnessMin * 100).toFixed(2)}–${(galaxyPerformance.farBackgroundHotspotHaloBrightnessMax * 100).toFixed(2)}%`} />
                <GalaxyDiagnosticMetric label="真实概览可见 / 可拾取" value={`${galaxyPerformance.systemOverviewVisibleObjectCount} / ${galaxyPerformance.systemOverviewPickableObjectCount}`} />
                <GalaxyDiagnosticMetric label="理论初始视角" value={`${galaxyPerformance.theoryViewAzimuthDegrees.toFixed(1)}° / ${galaxyPerformance.theoryViewElevationDegrees.toFixed(1)}°${galaxyPerformance.theoryViewOptimized ? " · 优化" : " · 基线"}`} />
                <GalaxyDiagnosticMetric label="构图评分 / 改善" value={`${galaxyPerformance.theoryViewSelectedScore.toFixed(4)} / ${(galaxyPerformance.theoryViewImprovementRatio * 100).toFixed(1)}%`} />
                <GalaxyDiagnosticMetric label="唯一论文 / 去重" value={`${galaxyPerformance.systemUniquePaperCount.toLocaleString()} / ${galaxyPerformance.systemDuplicatePaperCount.toLocaleString()}`} />
                <GalaxyDiagnosticMetric label="隐藏代表 / 未匹配" value={`${galaxyPerformance.systemHiddenRepresentativeCount} / ${galaxyPerformance.systemUnresolvedRepresentativeCount}`} />
                <GalaxyDiagnosticMetric label="代表交接 所有权 / 外观" value={`${Math.round(galaxyPerformance.representativeOwnershipBlend * 100)}% / ${Math.round(galaxyPerformance.representativeStyleBlend * 100)}%`} />
                <GalaxyDiagnosticMetric label="代表交接 轨道 / 运动" value={`${Math.round(galaxyPerformance.representativeOrbitReveal * 100)}% / ${Math.round(galaxyPerformance.representativeOrbitMotionBlend * 100)}%`} />
                <GalaxyDiagnosticMetric label="语义轨道 / 交接投影" value={`${galaxyPerformance.representativeSemanticOrbitError.toExponential(2)} / ${galaxyPerformance.representativeHandoffProjectionDeltaPx.toFixed(3)} px`} />
                <GalaxyDiagnosticMetric label="安全轨道 / 最大亮度步进" value={`${galaxyPerformance.representativeSafeOrbitCaptureCount} / ${galaxyPerformance.representativeMaxLuminanceStep.toFixed(4)}`} />
                <GalaxyDiagnosticMetric label="论文星 LOD / 混合" value={`${galaxySystemPaperLodLabel(galaxyPerformance.systemPaperLod)} / ${Math.round(galaxyPerformance.systemPaperLodBlend * 100)}%`} />
                <GalaxyDiagnosticMetric label="普通论文星尺寸" value={galaxyPerformance.systemPaperLod === "none" ? "未进入" : `${galaxyPerformance.systemPaperMinPointSize.toFixed(2)}–${galaxyPerformance.systemPaperMaxPointSize.toFixed(2)} px`} />
                <GalaxyDiagnosticMetric label="论文云显现 / 曝光" value={`${Math.round(galaxyPerformance.systemPaperRevealProgress * 100)}% / ${galaxyPerformance.systemPaperExposure.toFixed(2)}×（目标 ${galaxyPerformance.systemPaperTargetExposure.toFixed(2)}×）`} />
                <GalaxyDiagnosticMetric label="论文云深层亮度 / 尺寸" value={`${Math.round(galaxyPerformance.systemPaperDepthBrightnessFloor * 100)}% / ${Math.round(galaxyPerformance.systemPaperDepthSizeFloor * 100)}%`} />
                <GalaxyDiagnosticMetric label="代表论文焦点" value={`${galaxySystemPaperFocusLabel(galaxyPerformance.systemRepresentativeFocusMode)} / ${galaxyPerformance.systemRepresentativeFocusRank >= 0 ? `#${galaxyPerformance.systemRepresentativeFocusRank + 1}` : "无"} / ${Math.round(galaxyPerformance.systemRepresentativeDimFactor * 100)}%`} />
                <GalaxyDiagnosticMetric label="代表论文局部辉光" value={galaxyPerformance.systemRepresentativeBloomActive ? "启用" : "关闭"} />
                <GalaxyDiagnosticMetric label="论文拾取 当前 / P95 / 候选" value={`${formatPerformanceMs(galaxyPerformance.systemPaperPickMs)} / ${formatPerformanceMs(galaxyPerformance.systemPaperPickP95Ms)} / ${galaxyPerformance.systemPaperPickCandidateCount}`} />
                <GalaxyDiagnosticMetric label="当前论文 / 详情缓存" value={`${galaxyPerformance.systemSelectedPaperType === "representative" ? "代表论文" : galaxyPerformance.systemSelectedPaperType === "ordinary" ? "普通论文" : "未选择"} / ${galaxyPaperDetailCacheStateLabel(galaxyPerformance.systemPaperDetailCacheState)}`} />
                <GalaxyDiagnosticMetric label="论文详情查询" value={galaxyPerformance.systemPaperDetailQueryMs > 0 ? formatPerformanceMs(galaxyPerformance.systemPaperDetailQueryMs) : "未查询"} />
                <GalaxyDiagnosticMetric label="论文旅程 / 进度 / 路径" value={`${galaxyPerformance.systemPaperJourneyState} / ${Math.round(galaxyPerformance.systemPaperJourneyProgress * 100)}% / ${galaxyPerformance.systemPaperJourneyPathMode}`} />
                <GalaxyDiagnosticMetric label="兼容飞行状态 / 补间" value={`${galaxyPaperFocusStateLabel(galaxyPerformance.systemPaperFocusState)} / ${galaxyPerformance.systemPaperFocusTransitionMs > 0 ? formatPerformanceMs(galaxyPerformance.systemPaperFocusTransitionMs) : "未执行"}`} />
                <GalaxyDiagnosticMetric label="起始 / 目标距离 / 目标尺寸" value={`${galaxyPerformance.systemPaperFocusStartDistance > 0 ? galaxyPerformance.systemPaperFocusStartDistance.toFixed(2) : "-"} / ${galaxyPerformance.systemPaperFocusTargetDistance > 0 ? galaxyPerformance.systemPaperFocusTargetDistance.toFixed(2) : "-"} / ${galaxyPerformance.systemPaperFocusTargetScreenSize > 0 ? `${galaxyPerformance.systemPaperFocusTargetScreenSize.toFixed(1)} px` : "-"}`} />
                <GalaxyDiagnosticMetric label="相机真实位移 / 到目标 / 投影直径" value={`${galaxyPerformance.systemPaperCameraTravelDistance.toFixed(3)} / ${galaxyPerformance.systemPaperCameraDistanceToTarget.toFixed(3)} / ${galaxyPerformance.systemPaperProjectedTargetDiameter.toFixed(2)} px`} />
                <GalaxyDiagnosticMetric label="目标坐标漂移 / 平滑延长" value={`${galaxyPerformance.systemPaperTargetWorldPositionDrift.toExponential(2)} / ${formatPerformanceMs(galaxyPerformance.systemPaperSmoothnessExtensionMs)}`} />
                <GalaxyDiagnosticMetric label="返回位置 / 角度误差" value={`${galaxyPerformance.systemPaperReturnPositionError.toExponential(2)} / ${galaxyPerformance.systemPaperReturnAngleErrorDegrees.toFixed(4)}°`} />
                <GalaxyDiagnosticMetric label="主星最小净空 / 视锥 / 绘制" value={`${galaxyPerformance.systemPaperMinimumStarClearance.toFixed(3)} / ${galaxyPerformance.systemPaperStarInFrustum ? "视锥内" : "视锥外"} / ${galaxyPerformance.systemPaperStarDrawCalls}`} />
                <GalaxyDiagnosticMetric label="主体目标 / 实际直径" value={`${galaxyPerformance.systemPaperTargetBodyDiameterPx.toFixed(1)} px / ${galaxyPerformance.systemPaperActualBodyDiameterPx.toFixed(1)} px`} />
                <GalaxyDiagnosticMetric label="代表载体 / 主星退出边距" value={`${(galaxyPerformance.systemPaperRepresentativeCarrierRatio * 100).toFixed(1)}% / ${galaxyPerformance.systemPaperEndpointStarExitMarginPx.toFixed(1)} px`} />
                <GalaxyDiagnosticMetric label="终点候选 / 方向偏转 / 拒绝" value={`${galaxyPerformance.systemPaperEndpointCandidateCount} / ${galaxyPerformance.systemPaperEndpointDirectionDeviationDegrees.toFixed(1)}° / ${galaxyPerformance.systemPaperEndpointCompositionRejected ? "是" : "否"}`} />
                <GalaxyDiagnosticMetric label="邻域 / 远景亮度" value={`${Math.round(galaxyPerformance.systemPaperFocusNeighborBrightness * 100)}% / ${Math.round(galaxyPerformance.systemPaperFocusContextBrightness * 100)}%${galaxyPerformance.systemPaperFocusCanceled ? " · 已取消" : ""}`} />
                <GalaxyDiagnosticMetric label="论文阅读空间" value={`${galaxyPaperInspectionModeLabel(galaxyPerformance.systemPaperInspectionMode)} / ${galaxyPerformance.systemPaperInspectionVisualType === "paper03-star" ? "Paper03" : galaxyPerformance.systemPaperInspectionVisualType === "energy-core" ? "能量光核" : galaxyPerformance.systemPaperInspectionVisualType === "data-sphere" ? "数据球" : "未建立"} / ${Math.round(galaxyPerformance.systemPaperInspectionBlend * 100)}%`} />
                <GalaxyDiagnosticMetric label="Blender R0 / 资产状态" value={`${galaxyPerformance.detailedAssets.mode} / ${galaxyPerformance.detailedAssets.paperStatus} / ${galaxyPerformance.detailedAssets.solarStatus}`} />
                <GalaxyDiagnosticMetric label="Blender R0 / 加载耗时" value={`${formatPerformanceMs(galaxyPerformance.detailedAssets.paperLoadMs)} / ${formatPerformanceMs(galaxyPerformance.detailedAssets.solarLoadMs)}`} />
                <GalaxyDiagnosticMetric label="停靠 / 球面 / 批次" value={`${Math.round(galaxyPerformance.systemPaperInspectionDockBlend * 100)}% / ${galaxyPerformance.systemPaperInspectionDiameter > 0 ? `${galaxyPerformance.systemPaperInspectionDiameter.toFixed(1)} px` : "-"} / ${galaxyPerformance.systemPaperInspectionDrawCalls}`} />
                <GalaxyDiagnosticMetric label="详情面板 / 进度" value={`${galaxyPerformance.systemPaperPanelState === "hidden" ? "隐藏" : galaxyPerformance.systemPaperPanelState === "staged" ? "待显现" : galaxyPerformance.systemPaperPanelState === "entering" ? "进入" : galaxyPerformance.systemPaperPanelState === "visible" ? "可见" : "退出"} / ${Math.round(galaxyPerformance.systemPaperPanelProgress * 100)}%`} />
                <GalaxyDiagnosticMetric label="面板标题 / 正文" value={`${Math.round(galaxyPerformance.systemPaperPanelHeaderProgress * 100)}% / ${Math.round(galaxyPerformance.systemPaperPanelBodyProgress * 100)}%`} />
                <GalaxyDiagnosticMetric label="阅读锚点 / 偏差" value={`${galaxyPerformance.systemPaperTargetAnchorX.toFixed(2)} / ${galaxyPerformance.systemPaperAnchorErrorPx.toFixed(1)} px`} />
                <GalaxyDiagnosticMetric label="相机写入源 / 返回反转" value={`${galaxyPerformance.systemPaperCameraWriter} / ${galaxyPerformance.systemPaperReturnHorizontalReversals}`} />
                <GalaxyDiagnosticMetric label="相机切换 / 四元数 / 锚点位移" value={`${galaxyPerformance.systemPaperCameraWriterChanges} / ${galaxyPerformance.systemPaperQuaternionDeltaDegrees.toFixed(3)}° / ${galaxyPerformance.systemPaperAnchorDeltaPx.toFixed(2)}px`} />
                <GalaxyDiagnosticMetric label="论文视觉所有权 / 专用对象" value={`${galaxyPerformance.systemPaperVisualOwnerState} / ${Math.round(galaxyPerformance.systemPaperVisualOwnerOpacity * 100)}%`} />
                <GalaxyDiagnosticMetric label="紧凑 / 近景 LOD / 可见能量" value={`${Math.round(galaxyPerformance.systemPaperVisualCompactLod * 100)}% / ${galaxyPerformance.systemPaperVisibleEnergyRatio.toFixed(2)}×`} />
                <GalaxyDiagnosticMetric label="光学尺寸 Point / 专用对象" value={`${galaxyPerformance.systemPaperHandoffPointDiameter.toFixed(1)}px / ${galaxyPerformance.systemPaperHandoffCloseupDiameter.toFixed(1)}px`} />
                <GalaxyDiagnosticMetric label="光学重心差" value={`${galaxyPerformance.systemPaperHandoffPositionDeltaPx.toFixed(2)}px`} />
                <GalaxyDiagnosticMetric label="视觉所有权 Point / 专用对象 / 总和" value={`${galaxyPerformance.systemPaperHandoffPointAlpha.toFixed(3)} / ${galaxyPerformance.systemPaperHandoffCloseupAlpha.toFixed(3)} / ${galaxyPerformance.systemPaperHandoffAlphaSum.toFixed(3)}`} />
                <GalaxyDiagnosticMetric label="代表能量核 / 近景辉光" value={`${galaxyPerformance.systemRepresentativeEnergyCoreDrawCalls} / ${galaxyPerformance.systemPaperInspectionBloomDrawCalls}`} />
                <GalaxyDiagnosticMetric label="能量核细节 / Bloom / 能量丝" value={`${Math.round(galaxyPerformance.systemRepresentativeEnergyDetailBlend * 100)}% / ${Math.round(galaxyPerformance.systemRepresentativeEnergyBloomOpacity * 100)}% / ${galaxyPerformance.systemRepresentativeEnergyWispCount}`} />
                <GalaxyDiagnosticMetric label="能量核承载范围" value={`${galaxyPerformance.systemRepresentativeEnergyCarrierScale.toFixed(2)}×`} />
                <GalaxyDiagnosticMetric label="近景压缩 / 可见半径 / 轨道" value={`${Math.round(galaxyPerformance.systemRepresentativeEnergyCloseupCompactness * 100)}% / ${Math.round(galaxyPerformance.systemRepresentativeEnergyVisibleRadius * 100)}% / ${Math.round(galaxyPerformance.systemRepresentativeEnergyOrbitAttenuation * 100)}%`} />
                <GalaxyDiagnosticMetric label="星核主体 / LOD" value={`${galaxyPerformance.systemRepresentativeEnergyBodyCoreDiameter.toFixed(1)}px / ${Math.round(galaxyPerformance.systemRepresentativeEnergyBodyCoreBlend * 100)}%`} />
                <GalaxyDiagnosticMetric label="白热中心 / Fresnel / 外晕" value={`${galaxyPerformance.systemRepresentativeEnergyMicroCoreDiameter.toFixed(1)}px / ${galaxyPerformance.systemRepresentativeEnergyFresnelWidth.toFixed(1)}px / ${galaxyPerformance.systemRepresentativeEnergyOuterGlowDiameter.toFixed(1)}px`} />
                <GalaxyDiagnosticMetric label="外晕径向衰减" value={galaxyPerformance.systemRepresentativeEnergyOuterGlowMonotonic ? "单调" : "异常"} />
                <GalaxyDiagnosticMetric label="软核心 / 光球亮度 / Bloom" value={`${Math.round(galaxyPerformance.systemRepresentativeEnergySoftCoreAttenuation * 100)}% / ${Math.round(galaxyPerformance.systemRepresentativeEnergyMicroCoreBrightness * 100)}% / ${Math.round(galaxyPerformance.systemRepresentativeEnergyBloomOpacity * 100)}%`} />
                <GalaxyDiagnosticMetric label="论文角尺寸 / 帧增长" value={`${(galaxyPerformance.systemPaperAngularSizeRatio * 100).toFixed(1)}% / ${formatSignedPercent(galaxyPerformance.systemPaperAngularGrowthRatio)}`} />
                <GalaxyDiagnosticMetric label="论文直飞路径 / 距离" value={`${galaxyPerformance.systemPaperFlightPathMode === "avoidance" ? "避障" : galaxyPerformance.systemPaperFlightPathMode === "direct" ? "直飞" : "未执行"} / ${galaxyPerformance.systemPaperCameraDistance > 0 ? galaxyPerformance.systemPaperCameraDistance.toFixed(3) : "-"}`} />
                <GalaxyDiagnosticMetric label="中心偏差 / 主星净空" value={`${galaxyPerformance.systemPaperCenterErrorPx.toFixed(1)} px / ${galaxyPerformance.systemPaperStarClearance.toFixed(3)}`} />
                <GalaxyDiagnosticMetric label="代表资源 准备 / 提交" value={`${formatPerformanceMs(galaxyPerformance.representativePrepareMs)} / ${formatPerformanceMs(galaxyPerformance.representativeCommitMs)}`} />
                <GalaxyDiagnosticMetric label="滚轮输入 / 距离" value={`${galaxyPerformance.lastNormalizedWheelDelta.toFixed(1)} / ${formatSignedPercent(galaxyPerformance.lastWheelDistanceRatio)}`} />
                <GalaxyDiagnosticMetric label="跃迁 P95 / >50ms" value={`${formatPerformanceMs(galaxyPerformance.transitionP95Ms)} / ${galaxyPerformance.transitionLongFrames50}`} />
                <GalaxyDiagnosticMetric label="跃迁末段 P95 / >50ms" value={`${formatPerformanceMs(galaxyPerformance.transitionTailP95Ms)} / ${galaxyPerformance.transitionTailLongFrames50}`} />
                <GalaxyDiagnosticMetric label="末段 Resize / 顶部 / scrollY" value={`${galaxyPerformance.transitionCanvasResizeCount} / ${galaxyPerformance.transitionCanvasTopDelta.toFixed(1)} px / ${galaxyPerformance.transitionScrollDelta.toFixed(1)} px`} />
                <GalaxyDiagnosticMetric label="证据查询" value={galaxyEvidencePerformance.queryMs > 0 ? formatPerformanceMs(galaxyEvidencePerformance.queryMs) : "未查询"} />
                <GalaxyDiagnosticMetric label="证据缓存 / 待处理" value={`${galaxyEvidenceCacheStateLabel(galaxyEvidencePerformance.cacheState)} / ${galaxyEvidencePerformance.pendingQueries}`} />
                <GalaxyDiagnosticMetric label="证据延迟应用" value={galaxyPerformance.evidenceUpdateDeferred ? "等待跃迁完成" : "无"} />
                <GalaxyDiagnosticMetric className="md:col-span-2" label="WebGL Renderer" value={galaxyPerformance.gpuRenderer} />
                <GalaxyDiagnosticMetric className="md:col-span-2" label="WebGL Vendor" value={galaxyPerformance.gpuVendor} />
              </dl>
              {galaxyPerformance.bloomEffectiveMode !== "none" && galaxyPerformance.p95BloomMs > 33 && (
                <div className="mt-3 rounded-[6px] border border-warning/25 bg-warning/5 px-3 py-2 text-xs text-warning">
                  局部辉光 P95 为 {formatPerformanceMs(galaxyPerformance.p95BloomMs)}，已超过 33 ms 目标；基础画面仍保持完整，可在后续调低离屏分辨率。
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="secondary-action h-8 gap-1.5 px-3" onClick={resetGalaxyDiagnostics}><RefreshCw size={14} />重置样本</button>
                <button type="button" className="secondary-action h-8 gap-1.5 px-3" onClick={() => void copyGalaxyDiagnostics()}><Copy size={14} />{galaxyDiagnosticsCopyStatus === "copied" ? "已复制" : galaxyDiagnosticsCopyStatus === "failed" ? "复制失败" : "复制摘要"}</button>
              </div>
            </>
          ) : (
            <div className="py-2 text-xs text-ink/45">正在采集性能样本…</div>
          )}
        </FoldSection>
          </div>
        </details>
        </div>
      </section>
      <section className={`galaxy-workspace-grid grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] ${galaxyPaperInspectionMode === "centered" ? "galaxy-workspace-paper-centered" : ""}`}>
        <div className={`galaxy-panel galaxy-panel-3d ${galaxyFullscreen ? "galaxy-panel-fullscreen" : ""} ${visualReviewCapture ? "galaxy-panel-review-capture" : ""} ${galaxyPaperPanelState !== "hidden" && galaxyPaperPanelState !== "staged" && galaxyPaperInspectionMode !== "centered" ? "galaxy-panel-paper-docked" : galaxyPaperInspectionMode === "centered" ? "galaxy-panel-paper-centered" : ""}`}>
          <div className={`galaxy-stage galaxy-stage-3d galaxy-stage-reference galaxy-stage-${visualMode}`}>
            {(active || readingAway) && paperList && app17FilteredPayload?.ready ? <GalaxyLiteratureList key={app17SessionKey}
              points={app17FilteredPayload.papers} databaseDir={settings.databaseDir} projectId={activeProject.id} literature={literature}
              page={listPage} changePage={setListPage} picked={picked}
              togglePaper={(id) => setPicked((ids) => ids.includes(id) ? ids.filter((key) => key !== id) : [...ids, id])}
              compare={(readNow) => onComparePapers(picked, readNow)} openPaper={onOpenPaper} savePaper={onSaveLiterature} openReadingList={onOpenReadingList} />
            : (active || readingAway) && app17FilteredPayload?.ready ? (
              <App17GalaxyCanvas
                active={active}
                payload={app17FilteredPayload}
                farBackgroundPayload={app17Payload?.ready ? app17Payload : app17FilteredPayload}
                selectedId={activeSelectedId}
                visualMode={visualMode}
                detailedAssetMode={resolveGalaxyDetailedAssetMode(
                  import.meta.env.DEV
                    ? new URLSearchParams(window.location.search).get("galaxy-assets")
                    : null,
                  GALAXY_SHARED_CLOSEUP_ASSET_MODE,
                )}
                reviewCameraPreset={visualReviewIntent?.preset}
                initialCameraPose={galaxyCameraPose}
                onCameraPoseChange={setGalaxyCameraPose}
                contextRailMode={galaxyContextRailMode as GalaxyContextRailMode}
                command={cameraCommand}
                representativePapers={representativeGalaxyPapers}
                selectedPaperId={selectedGalaxyPaperId}
                selectedPaperVisual={selectedGalaxyPaperVisual}
                paperDetailQueryMs={galaxyPaperDetailPerformance.queryMs}
                paperDetailCacheState={galaxyPaperDetailPerformance.cacheState}
                diagnosticsResetNonce={galaxyDiagnosticsResetNonce}
                fullscreen={galaxyPresentationFullscreen}
                onPerformanceSnapshot={active && galaxyDiagnosticsOpen ? setGalaxyPerformance : undefined}
                onSelect={selectGalaxyHotspot}
                onSelectPaper={(paperId) => {
                  setSelectedGalaxyPaperId(paperId);
                  if (selected) setGalaxyContextRailState({ mode: "paper-summary", hotspotId: selected.id, paperId });
                }}
                onExplorationStateChange={(state) => {
                  setGalaxyExplorationState(state);
                  if (state === "overview") {
                    setSelectedGalaxyPaperId("");
                    setGalaxySystemViewMode("system");
                    setGalaxyPaperFocusState("idle");
                    setGalaxyPaperInspectionMode("none");
                    setGalaxyPaperPanelState("hidden");
                    setGalaxyFocusedPaperId("");
                    setGalaxyContextRailState(selectionActive && selected
                      ? { mode: "hotspot", hotspotId: selected.id }
                      : { mode: "closed" });
                  }
                }}
                onSystemViewModeChange={setGalaxySystemViewMode}
                onPaperFocusStateChange={(state, paperId) => {
                  setGalaxyPaperFocusState(state);
                  setGalaxyFocusedPaperId(paperId);
                  if (state === "entering" && selected && paperId) {
                    setGalaxyContextRailState({ mode: "paper-reading", hotspotId: selected.id, paperId });
                  } else if (state === "exiting" && selected) {
                    setGalaxyContextRailState({ mode: "hotspot", hotspotId: selected.id });
                  } else if (state === "idle") {
                    setGalaxyPaperInspectionMode("none");
                    setGalaxyPaperPanelState("hidden");
                    setGalaxyContextRailState(selected
                      ? { mode: "hotspot", hotspotId: selected.id }
                      : { mode: "closed" });
                  }
                }}
                onPaperInspectionModeChange={(mode) => {
                  setGalaxyPaperInspectionMode(mode);
                  if (mode === "centered" && selected && selectedGalaxyPaperId) {
                    setGalaxyContextRailState({ mode: "paper-summary", hotspotId: selected.id, paperId: selectedGalaxyPaperId });
                  } else if (mode === "docked" && selected && selectedGalaxyPaperId) {
                    setGalaxyContextRailState({ mode: "paper-reading", hotspotId: selected.id, paperId: selectedGalaxyPaperId });
                  }
                }}
                onPaperPanelStateChange={(state) => {
                  setGalaxyPaperPanelState(state);
                  if (
                    (state === "entering" || state === "visible")
                    && galaxyPaperInspectionMode !== "centered"
                    && selected
                    && selectedGalaxyPaperId
                  ) {
                    setGalaxyContextRailState({ mode: "paper-reading", hotspotId: selected.id, paperId: selectedGalaxyPaperId });
                  }
                }}
                onClearSelection={() => {
                  setSelectionActive(false);
                  setGalaxyContextRailState({ mode: "closed" });
                }}
              />
            ) : (
              <div className="absolute inset-0 z-[3] flex items-center justify-center px-6 text-center">
                <div className="max-w-xl rounded-[8px] border border-white/10 bg-black/45 p-5 shadow-[0_18px_60px_rgba(0,0,0,0.35)]">
                  <p className="eyebrow">{app17Loading ? "Loading V20 Snapshot" : "V20 Snapshot Required"}</p>
                  <h2 className="mt-2 text-xl font-semibold text-ink">{app17Loading ? "正在读取统一 V20 星图快照" : "需要生成统一星图快照"}</h2>
                  <p className="mt-3 text-sm leading-6 text-ink/55">{app17Error || app17Notice || "页面不会自动聚类。请前往分析流水线显式运行热点建模。"}</p>
                  {!app17Loading && <button type="button" className="primary-action mt-4" onClick={onOpenPipeline}>前往热点建模</button>}
                </div>
              </div>
            )}
            {galaxyLayoutClassic ? <div className="galaxy-hud">
              <GalaxyModeSwitch
                mode={visualMode}
                disabled={galaxyExplorationState !== "overview"}
                onChange={(nextMode) => {
                  setVisualMode(nextMode);
                }}
              />
              {galaxyExplorationState === "overview" ? (
                <>
                  <button className="secondary-action galaxy-view-tool galaxy-view-tool--secondary h-8 px-3" onClick={() => commandCamera("reset")}>重置视角</button>
                  <button className="secondary-action galaxy-view-tool h-8 px-3" onClick={() => commandCamera("fit")}>适配全图</button>
                  <button className="secondary-action galaxy-view-tool galaxy-view-tool--secondary h-8 px-3" onClick={() => commandCamera("top")}>俯视图</button>
                  {selectedNode && <button className="secondary-action galaxy-focus-action h-8 px-3" onClick={() => { setSelectionActive(true); commandCamera("enter-system"); }}>进入热点星系</button>}
                </>
              ) : galaxyExplorationState === "system" ? (
                <>
                  <span className="galaxy-system-mode-label">热点星系</span>
                  {galaxyPaperFocusState === "entering" ? (
                    <button className="secondary-action h-8 px-3" onClick={() => commandCamera("return-system-center")}>取消靠近</button>
                  ) : galaxyPaperFocusState === "exiting" ? (
                    <button className="secondary-action h-8 px-3" disabled>正在返回…</button>
                  ) : galaxyPaperFocusState === "focused" && selectedGalaxyPaperId === galaxyFocusedPaperId ? (
                    <>
                      <button className="secondary-action h-8 gap-1.5 px-3" onClick={() => commandCamera("toggle-paper-inspection")}>
                        {galaxyPaperInspectionMode === "centered" ? <><ArrowRight size={14} />展开详情</> : <><LocateFixed size={14} />居中观察</>}
                      </button>
                      <button className="secondary-action h-8 px-3" onClick={() => commandCamera("return-system-center")}>返回系统中心</button>
                    </>
                  ) : galaxyPresentationFullscreen && selectedGalaxyPaperId ? (
                    <button className="secondary-action h-8 gap-1.5 px-3" onClick={() => commandCamera("focus-paper")}><LocateFixed size={14} />靠近论文</button>
                  ) : null}
                  {galaxyPaperFocusState === "focused" && selectedGalaxyPaperId !== galaxyFocusedPaperId && (
                    <button className="secondary-action h-8 px-3" onClick={() => commandCamera("return-system-center")}>返回系统中心</button>
                  )}
                  <button className="secondary-action galaxy-view-tool--secondary h-8 px-3" onClick={() => commandCamera("reset-system")}>重置系统视角</button>
                  <button className="secondary-action h-8 px-3" onClick={() => commandCamera("exit-system")}>返回全图</button>
                </>
              ) : (
                <>
                  <span className="galaxy-system-mode-label">
                    {galaxyExplorationState === "preparing" ? "正在准备热点星系" : galaxyExplorationState === "entering" ? "正在飞入" : "正在返回"}
                  </span>
                  <button className="secondary-action h-8 px-3" onClick={() => commandCamera("exit-system")}>
                    {galaxyExplorationState === "preparing" ? "取消准备" : galaxyExplorationState === "entering" ? "取消进入" : "返回中…"}
                  </button>
                </>
              )}
              {import.meta.env.DEV && (visualReview || galaxyLayoutClassic) ? (
                <button
                  className="secondary-action h-8 px-3"
                  data-galaxy-fullscreen-toggle
                  onClick={() => setGalaxyFullscreen((value) => !value)}
                  disabled={galaxyPaperFocusState === "entering" || galaxyPaperFocusState === "exiting"}
                  aria-pressed={galaxyFullscreen}
                  title={galaxyFullscreen ? "退出星图全屏" : "星图全屏"}
                >
                  {galaxyFullscreen ? "退出全屏" : "全屏"}
                </button>
              ) : null}
              {import.meta.env.DEV && visualReview ? (
                <button
                  className="secondary-action h-8 px-3"
                  onClick={() => setGalaxyLayoutClassic((value) => !value)}
                  aria-pressed={galaxyLayoutClassic}
                  title={galaxyLayoutClassic ? "切换到沉浸布局：星图铺满窗口" : "开发回归：切换到经典布局"}
                >
                  {galaxyLayoutClassic ? "沉浸布局" : "经典布局"}
                </button>
              ) : null}
            </div> : null}
            {galaxyLayoutClassic ? <div className="galaxy-legend" data-collapsed={navigationOpen ? "true" : "false"}>
              {navigationOpen ? <button type="button" className="galaxy-legend-collapsed">图例</button> : null}
              <div className="galaxy-legend-content">
              {galaxyExplorationState === "overview" ? (
                <>
                  <span>{visualMode === "nebula" ? "展示星图" : "理论星图"}</span>
                  <span>粒子密度=论文数</span>
                  <span>核心亮度=置信度</span>
                  <span>色系=学科 · 呼吸=趋势</span>
                </>
              ) : (
                <>
                  <span>热点星系</span>
                  <span>{visualMode === "nebula" ? "代表轨道=共面" : "代表轨道=三维倾斜"}</span>
                  <span title="能量光核只用于区分前十篇代表论文，不表示引用量、影响力或真实能量">代表论文=能量光核</span>
                  <span>论文星大小=代表顺序</span>
                  <span>色温=年份 · 轨道色=来源</span>
                  <span title="轨道和极慢公转仅用于区分代表论文，不表示真实时间演化或引用关系">
                    {visualMode === "nebula" ? "轨道=代表性排序" : "轨道=语义原位成轨"}
                  </span>
                  <span title="日冕、磁场弧线和 Bloom 仅用于增强空间与能量层次，不表示额外科研数据">辉光=视觉增强</span>
                </>
              )}
              </div>
            </div> : null}
            {galaxyLayoutClassic && <div className="galaxy-evidence-card" tabIndex={0} aria-label={selected ? `当前证据链：${selected.title}` : "星图筛选摘要"}>
              {selected ? (
                <>
                  <div className="galaxy-evidence-summary">
                    <span className="galaxy-evidence-summary-title">{selected.title}</span>
                    <span>{selected.paperCount} 篇</span>
                    <span>{representativeIds.length} 代表</span>
                  </div>
                  <div className="galaxy-evidence-expanded">
                    <div className="galaxy-evidence-kicker">当前证据链</div>
                    <div className="galaxy-evidence-title">{selected.title}</div>
                    <div className="galaxy-evidence-meta">
                      <span>{selected.paperCount} 篇文献</span>
                      <span>{representativeIds.length} 篇代表论文</span>
                      <span>{hotspotEvidenceStatusLabel(hotspotEvidenceStatus)}</span>
                      <span>{selectedLinks.length} 条语义连接</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button className="secondary-action h-8 px-3" onClick={() => showTopicPapers(selected)}>查看星团文献</button>
                      {topicQuestionButton}
                      {selectedNode && galaxyExplorationState === "overview" && <button className="secondary-action galaxy-focus-action h-8 px-3" onClick={() => { setSelectionActive(true); commandCamera("enter-system"); }}>进入热点星系</button>}
                      {galaxyExplorationState === "system" && <button className="secondary-action h-8 px-3" onClick={() => commandCamera("exit-system")}>返回全图</button>}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="galaxy-evidence-summary">
                    <span className="galaxy-evidence-summary-title">{filteredHotspots.length} 个热点</span>
                    <span>{galaxyPaperCount.toLocaleString()} 篇</span>
                    <span>{field === "all" ? "全部学科" : field}</span>
                  </div>
                  <div className="galaxy-evidence-expanded">
                    <div className="galaxy-evidence-kicker">星图筛选</div>
                    <div className="galaxy-evidence-title">{filteredHotspots.length} 个热点 · {galaxyPaperCount.toLocaleString()} 篇文献</div>
                    <div className="galaxy-evidence-meta">
                      <span>{field === "all" ? "全部学科" : field}</span>
                      <span>{galaxyLayoutOptions.find((item) => item.id === layoutMode)?.label}</span>
                      <span>置信度 ≥ {minConfidence}%</span>
                    </div>
                  </div>
                </>
              )}
            </div>}
          </div>
        </div>
        <aside
          className={`panel-card galaxy-inspector ${galaxyContextRailMode === "paper-reading" ? `galaxy-inspector-paper-reading ${galaxyPaperInspectorClass(galaxyPaperPanelState)}` : ""}`}
          data-open={galaxyInspectorOpen}
          data-mode={galaxyContextRailMode}
        >
          {galaxyInspectorOpen && (
            <button type="button" className="galaxy-context-rail-close" onClick={closeGalaxyContextRail} aria-label="关闭详情"><X size={16} /></button>
          )}
          {galaxyContextRailMode === "paper-reading" && selectedGalaxyPaperId ? (
            <GalaxyPaperReadingPanel
              paper={selectedGalaxyPaper}
              paperId={selectedGalaxyPaperId}
              fallbackYear={selectedGalaxyPaperCoordinate?.year}
              representative={Boolean(selectedRepresentativeGalaxyPaper)}
              status={galaxyPaperDetailStatus}
              error={galaxyPaperDetailError}
              inspectionMode={galaxyPaperInspectionMode}
              panelState={galaxyPaperPanelState}
              onToggleInspection={() => commandCamera("toggle-paper-inspection")}
              onReturn={() => commandCamera("return-system-center")}
              onOpenPaper={onOpenPaper}
            />
          ) : selected ? (
            <>
              <div className="galaxy-inspector-header">
                <p className="eyebrow">{selected.field}</p>
                <h2 className="galaxy-inspector-title mt-2 text-2xl font-semibold text-ink">{selected.title}</h2>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="quiet-chip">{selected.paperCount} 篇文献</span>
                  <span className="quiet-chip">置信度 {Math.round((selected.confidence ?? 0) * 100)}%</span>
                  <span className="quiet-chip">{selected.trend}</span>
                  <span className="quiet-chip">{hotspotEvidenceStatusLabel(hotspotEvidenceStatus)}</span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className="secondary-action h-9 gap-2 px-3" onClick={() => showTopicPapers(selected)}>
                    <BookOpen size={15} />
                    查看星团文献
                  </button>
                  {topicQuestionButton}
                  {selectedNode && galaxyExplorationState === "overview" && <button className="secondary-action galaxy-focus-action h-9 gap-2 px-3" onClick={() => { setSelectionActive(true); commandCamera("enter-system"); }}><Orbit size={15} />进入热点星系</button>}
                  {galaxyExplorationState === "system" && <button className="secondary-action h-9 gap-2 px-3" onClick={() => commandCamera("exit-system")}><ArrowLeft size={15} />返回全图</button>}
                </div>
              </div>
              <div ref={galaxyInspectorScrollRef} className="galaxy-inspector-scroll">
                {galaxyExplorationState === "system" && (
                  <div className="galaxy-system-paper-detail">
                    <div className="inspector-section-title">当前论文</div>
                    {selectedGalaxyPaperId ? (
                      <div className="mini-card mt-2">
                        <div className="text-[11px] font-semibold text-cyan/75">{selectedRepresentativeGalaxyPaper ? "代表论文" : "普通论文"}</div>
                        {selectedGalaxyPaper ? (
                          <>
                            <div className="font-medium leading-6 text-ink">{selectedGalaxyPaper.title}</div>
                            <div className="mt-1 text-xs text-ink/45">{selectedGalaxyPaper.source} · {selectedGalaxyPaper.year ?? "未知年份"}</div>
                            {selectedGalaxyPaper.authors && <div className="mt-1 line-clamp-2 text-xs leading-5 text-ink/45">{selectedGalaxyPaper.authors}</div>}
                            <p className="mt-2 line-clamp-3 text-xs leading-5 text-ink/55">{selectedGalaxyPaper.abstractText || "暂无摘要。"}</p>
                            {(selectedGalaxyPaper.doi || selectedGalaxyPaper.url) && <div className="mt-2 truncate text-[11px] text-ink/35">{selectedGalaxyPaper.doi ? `DOI ${selectedGalaxyPaper.doi}` : selectedGalaxyPaper.url}</div>}
                          </>
                        ) : galaxyPaperDetailStatus === "loading" || galaxyPaperDetailStatus === "idle" ? (
                          <div className="mt-1 text-sm leading-6 text-ink/45">正在从 SQLite 读取论文详情…</div>
                        ) : (
                          <div className="mt-1 text-sm leading-6 text-danger/80">{galaxyPaperDetailError || "SQLite 中未找到该论文的完整记录。"}</div>
                        )}
                        <div className="mt-3 flex flex-wrap gap-2">
                          {selectedGalaxyPaper && <button className="secondary-action h-8 gap-1.5 px-3" onClick={() => onOpenPaper(selectedGalaxyPaper)}><BookOpen size={14} />进入文献列表</button>}
                          {selectedGalaxyPaper && <BrowsePaperReading list="galaxy-selection" paperId={selectedGalaxyPaper.id} title={selectedGalaxyPaper.title} />}
                          {selectedGalaxyPaper && onSaveLiterature && <button className="secondary-action h-8 gap-1.5 px-3"
                            onClick={() => onSaveLiterature(selectedGalaxyPaper.id)}><BookOpen size={14} />保存到课题清单</button>}
                          {galaxyPaperFocusState === "entering" ? (
                            <button className="secondary-action h-8 px-3" onClick={() => commandCamera("return-system-center")}>取消靠近</button>
                          ) : galaxyPaperFocusState === "exiting" ? (
                            <button className="secondary-action h-8 px-3" disabled>正在返回…</button>
                          ) : galaxyPaperFocusState !== "focused" || selectedGalaxyPaperId !== galaxyFocusedPaperId ? (
                            <button className="secondary-action h-8 gap-1.5 px-3" onClick={() => commandCamera("focus-paper")}><LocateFixed size={14} />靠近论文</button>
                          ) : null}
                          {galaxyPaperFocusState === "focused" && <button className="secondary-action h-8 px-3" onClick={() => commandCamera("return-system-center")}>返回系统中心</button>}
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 text-sm leading-6 text-ink/45">点击普通论文星或轨道上的代表论文星，可在此查看完整信息。</div>
                    )}
                  </div>
                )}
                <p className="text-sm leading-7 text-ink/[0.58]">{selected.summary}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {selected.keywords.slice(0, 8).map((keyword) => <span key={keyword} className="quiet-chip">{keyword}</span>)}
                  {selected.keywords.length > 8 && <span className="quiet-chip">+{selected.keywords.length - 8}</span>}
                </div>
                <div className="inspector-metrics mt-5">
                  <div className="inspector-metric">
                    <span>年份分布</span>
                    <strong>{yearDistribution.map((item) => `${item.year}:${item.count}`).join(" / ") || "无"}</strong>
                  </div>
                  <div className="inspector-metric">
                    <span>来源分布</span>
                    <strong>{sourceDistribution.map(([source, count]) => `${source}:${count}`).join(" / ") || "待加载"}</strong>
                  </div>
                </div>
                <div className="mt-5">
                  <div className="inspector-section-title">语义连接</div>
                  <div className="mt-2 space-y-2">
                    {selectedLinks.slice(0, 4).map((link) => {
                      const peer = link.source.hotspot.id === selected.id ? link.target.hotspot : link.source.hotspot;
                      return (
                        <button key={`${selected.id}-${peer.id}`} className="inspector-related-row" onClick={() => selectGalaxyHotspot(peer.id)}>
                          <span>{peer.title}</span>
                          <small>{peer.field} | {peer.paperCount} 篇 | 连接强度 {Math.round(link.score * 100)}%</small>
                        </button>
                      );
                    })}
                    {selectedLinks.length === 0 && <div className="text-sm leading-6 text-ink/45">暂无可视化语义连接，尝试降低筛选条件。</div>}
                  </div>
                </div>
                <div className="mt-5">
                  <div className="inspector-section-title">代表论文</div>
                  <div className="mt-2 min-h-[76px] space-y-2">
                    {hotspotEvidenceStatus === "loading" && inspectorRelatedPapers.length === 0 && (
                      <div className="mini-card flex min-h-[76px] items-center text-sm leading-6 text-ink/45">正在读取 V20 热点证据与代表论文…</div>
                    )}
                    {inspectorRelatedPapers.slice(0, 6).map((paper) => (
                      <div key={paper.id} className="mini-card flex items-start gap-2 text-sm leading-6 text-ink/65">
                        <button
                          type="button"
                          className="min-w-0 flex-1 text-left"
                          onClick={() => {
                            setSelectedGalaxyPaperId(paper.id);
                            if (galaxyExplorationState === "system") window.requestAnimationFrame(() => commandCamera("focus-paper"));
                          }}
                        >
                          <div className="font-medium text-ink">{paper.title}</div>
                          <div className="text-xs text-ink/40">{paper.source} | {paper.year ?? "未知年份"} | {paper.field}</div>
                        </button>
                        <BrowsePaperReading list={`galaxy-representatives-${selected.id}`} paperId={paper.id} title={paper.title} />
                        {paper.url && <button type="button" className="secondary-action h-7 shrink-0 px-2 text-xs" onClick={() => void openExternalUrl(paper.url!)}>打开原文</button>}
                      </div>
                    ))}
                    {hotspotEvidenceStatus !== "loading" && inspectorRelatedPapers.length === 0 && <div className="text-sm leading-6 text-ink/45">暂无可直接读取的代表论文，进入文献列表可按关键词继续筛选。</div>}
                  </div>
                </div>
                <div className="mt-5">
                  <div className="inspector-section-title">相似热点</div>
                  <div className="mt-2 space-y-2">
                    {similarHotspots.map(({ hotspot, score }) => (
                      <button key={hotspot.id} className="inspector-related-row" onClick={() => selectGalaxyHotspot(hotspot.id)}>
                        <span>{hotspot.title}</span>
                        <small>{hotspot.field} | {hotspot.paperCount} 篇 | 相似度 {Math.round(score * 100)}%</small>
                      </button>
                    ))}
                    {similarHotspots.length === 0 && <div className="text-sm leading-6 text-ink/45">暂无高相似度连接。</div>}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="galaxy-inspector-empty">
              <EmptyState title="暂无热点" description="调整筛选条件或先运行热点聚类。" />
            </div>
          )}
        </aside>
      </section>
    </div>
  );
}

type GalaxyEvidenceCacheState = "idle" | "pending" | "hit" | "miss" | "error";

type GalaxyEvidencePerformance = {
  cacheState: GalaxyEvidenceCacheState;
  queryMs: number;
  pendingQueries: number;
};

const APP17_EVIDENCE_DEBOUNCE_MS = 250;
const APP17_EVIDENCE_CACHE_LIMIT = 64;

function app17EvidenceCacheKey(projectId: string, field: string, topicId: number) {
  return `${projectId}\u0000${field}\u0000${topicId}`;
}

function readApp17EvidenceCache(cache: Map<string, HotspotEvidenceBundle>, key: string) {
  const bundle = cache.get(key);
  if (!bundle) return undefined;
  cache.delete(key);
  cache.set(key, bundle);
  return bundle;
}

function writeApp17EvidenceCache(cache: Map<string, HotspotEvidenceBundle>, key: string, bundle: HotspotEvidenceBundle) {
  cache.delete(key);
  cache.set(key, bundle);
  while (cache.size > APP17_EVIDENCE_CACHE_LIMIT) {
    const oldestKey = cache.keys().next().value as string | undefined;
    if (!oldestKey) break;
    cache.delete(oldestKey);
  }
}

function hotspotEvidenceStatusLabel(status: "idle" | "loading" | "ready" | "unavailable") {
  if (status === "loading") return "证据包加载中";
  if (status === "ready") return "V20 快照证据";
  if (status === "unavailable") return "领域回退数据";
  return "证据待选择";
}

function app17HotspotToHotspot(hotspot: App17GalaxyHotspotPoint): Hotspot {
  const keywords = hotspot.keywords.length > 0 ? hotspot.keywords : hotspot.label.split(/\s+/).filter(Boolean).slice(0, 8);
  return {
    id: hotspot.id,
    field: hotspot.field,
    topicId: hotspot.topicId,
    title: hotspot.title || hotspot.label,
    label: hotspot.label,
    summary: hotspot.summary || hotspot.review || `app17 topic ${hotspot.topicId} from ${hotspot.paperCount.toLocaleString()} papers.`,
    keywords,
    paperCount: hotspot.paperCount,
    trend: mapApp17Trend(hotspot.trend),
    confidence: 0.92,
    source: "worker",
    coordinates: {
      x: hotspot.x * 0.045,
      y: hotspot.y * 0.045,
      z: hotspot.z * 0.045,
    },
    evolution: [],
    sourceDistribution: [],
    similarHotspots: [],
    analysis: {
      keywordFocus: 0.82,
      representativeCoverage: 0,
      recentMomentum: 0.6,
      sourceDiversity: 0,
      evidencePaperIds: [],
      warnings: [],
    },
    updatedAt: nowIso(),
  };
}

function mapApp17Trend(value: string): Hotspot["trend"] {
  const normalized = value.toLowerCase();
  if (normalized.includes("declin") || normalized.includes("下降")) return "Declining";
  if (normalized.includes("stable") || normalized.includes("稳定")) return "Stable";
  if (normalized.includes("surg") || normalized.includes("hot") || normalized.includes("爆")) return "Surging";
  return "Unknown";
}

function filterApp17Payload(payload: App17GalaxyPayload | null, hotspots: Hotspot[]) {
  if (!payload?.ready) return null;
  const allowedIds = new Set(hotspots.map((hotspot) => hotspot.id));
  if (allowedIds.size === payload.hotspots.length && payload.hotspots.every((hotspot) => allowedIds.has(hotspot.id))) return payload;
  const allowedTopics = new Set(hotspots.map((hotspot) => `${hotspot.field}::${hotspot.topicId}`));
  const filteredHotspots = payload.hotspots.filter((hotspot) => allowedIds.has(hotspot.id));
  const filteredPapers = payload.papers.filter((paper) => allowedTopics.has(`${paper.field}::${paper.topicId}`));
  return {
    ...payload,
    paperCount: filteredPapers.length,
    hotspotCount: filteredHotspots.length,
    topicCount: allowedTopics.size,
    papers: filteredPapers,
    hotspots: filteredHotspots,
    fields: [...new Set(filteredHotspots.map((hotspot) => hotspot.field))],
    hotspotRecords: payload.hotspotRecords?.filter((hotspot) => allowedIds.has(hotspot.id)),
  } satisfies App17GalaxyPayload;
}

function GalaxyDiagnosticMetric({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className={`galaxy-diagnostics-metric ${className}`}>
      <dt>{label}</dt>
      <dd title={value}>{value}</dd>
    </div>
  );
}

function galaxyPerformanceScenarioLabel(scenario: GalaxyPerformanceSnapshot["scenario"]) {
  const labels: Record<GalaxyPerformanceSnapshot["scenario"], string> = {
    "overview-auto": "全图旋转",
    interacting: "拖动缩放",
    "system-exploration": "热点星系",
    "top-static": "俯视静止",
    "theory-static": "理论星图",
  };
  return labels[scenario];
}

function formatPerformanceMs(value: number) {
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ms`;
}

function formatSignedPercent(value: number) {
  const percentage = value * 100;
  return `${percentage > 0 ? "+" : ""}${percentage.toFixed(1)}%`;
}

function galaxyAmbientMotionLabel(motion: GalaxyPerformanceSnapshot["ambientMotion"]) {
  const labels: Record<GalaxyPerformanceSnapshot["ambientMotion"], string> = {
    none: "关闭",
    "rotation-breath": "远景旋转与呼吸",
    breath: "远景低频呼吸",
  };
  return labels[motion];
}

function galaxyEnvironmentMotionLabel(motion: GalaxyPerformanceSnapshot["environmentMotion"]) {
  return motion === "twinkle" ? "异步深空呼吸" : "静态";
}

function galaxyBloomModeLabel(mode: GalaxyPerformanceSnapshot["bloomEffectiveMode"]) {
  const labels: Record<GalaxyPerformanceSnapshot["bloomEffectiveMode"], string> = {
    none: "关闭",
    local: "自动局部",
  };
  return labels[mode];
}

function galaxyEvidenceCacheStateLabel(state: GalaxyEvidenceCacheState) {
  const labels: Record<GalaxyEvidenceCacheState, string> = {
    idle: "空闲",
    pending: "防抖等待",
    hit: "命中",
    miss: "未命中",
    error: "查询失败",
  };
  return labels[state];
}

function galaxySystemStarLodLabel(lod: GalaxyPerformanceSnapshot["systemStarLod"]) {
  const labels: Record<GalaxyPerformanceSnapshot["systemStarLod"], string> = {
    none: "未进入",
    far: "远景点光",
    transition: "平滑混合",
    near: "近景光球",
    surface: "恒星表面",
  };
  return labels[lod];
}

function galaxySystemPaperLodLabel(lod: GalaxyPerformanceSnapshot["systemPaperLod"]) {
  const labels: Record<GalaxyPerformanceSnapshot["systemPaperLod"], string> = {
    none: "未进入",
    far: "远景星群",
    medium: "中景点光",
    near: "近景锐核",
  };
  return labels[lod];
}

function galaxySystemPaperFocusLabel(mode: GalaxyPerformanceSnapshot["systemRepresentativeFocusMode"]) {
  const labels: Record<GalaxyPerformanceSnapshot["systemRepresentativeFocusMode"], string> = {
    none: "无",
    hover: "悬停",
    selected: "选中",
  };
  return labels[mode];
}

function galaxyPaperFocusStateLabel(state: GalaxyPaperFocusState) {
  const labels: Record<GalaxyPaperFocusState, string> = {
    idle: "系统中心",
    entering: "正在靠近",
    focused: "论文近景",
    exiting: "正在返回",
  };
  return labels[state];
}

function galaxyPaperInspectionModeLabel(mode: GalaxyPerformanceSnapshot["systemPaperInspectionMode"]) {
  const labels: Record<GalaxyPerformanceSnapshot["systemPaperInspectionMode"], string> = {
    none: "未进入",
    docked: "停靠阅读",
    centered: "居中观察",
  };
  return labels[mode];
}

function galaxyPaperDetailCacheStateLabel(state: GalaxyPaperDetailCacheState) {
  const labels: Record<GalaxyPaperDetailCacheState, string> = {
    idle: "未查询",
    representative: "代表证据",
    hit: "缓存命中",
    miss: "SQLite 查询",
    missing: "记录缺失",
    error: "查询失败",
  };
  return labels[state];
}

function formatGalaxyPerformanceSummary(snapshot: GalaxyPerformanceSnapshot, evidence: GalaxyEvidencePerformance) {
  return [
    "科研星图性能摘要",
    `记录时间: ${new Date().toLocaleString()}`,
    `场景: ${galaxyPerformanceScenarioLabel(snapshot.scenario)} (${snapshot.fullscreen ? "全屏" : "窗口"})`,
    `采样窗口: ${(snapshot.sampleDurationMs / 1_000).toFixed(1)} s`,
    `实时 FPS: ${snapshot.currentFps.toFixed(1)}`,
    `平均 FPS: ${snapshot.averageFps.toFixed(1)}`,
    `帧耗时 平均/P95/最大: ${formatPerformanceMs(snapshot.averageFrameMs)} / ${formatPerformanceMs(snapshot.p95FrameMs)} / ${formatPerformanceMs(snapshot.maxFrameMs)}`,
    `WebGL/标签平均耗时: ${formatPerformanceMs(snapshot.averageWebglMs)} / ${formatPerformanceMs(snapshot.averageLabelMs)}`,
    `局部辉光/渐入: ${galaxyBloomModeLabel(snapshot.bloomEffectiveMode)} / ${Math.round(snapshot.bloomBlend * 100)}%`,
    `Bloom 平均/P95: ${formatPerformanceMs(snapshot.averageBloomMs)} / ${formatPerformanceMs(snapshot.p95BloomMs)}`,
    `Bloom 阈值/强度/半径/分辨率: ${snapshot.bloomThreshold.toFixed(2)} / ${snapshot.bloomStrength.toFixed(2)} / ${snapshot.bloomRadius.toFixed(2)} / ${Math.round(snapshot.bloomResolutionScale * 100)}%`,
    `Draw calls/渲染点: ${snapshot.drawCalls} / ${snapshot.renderedPoints}`,
    `论文点/热点: ${snapshot.paperCount} / ${snapshot.hotspotCount}`,
    `Geometry/Texture: ${snapshot.geometries} / ${snapshot.textures}`,
    `Blender R0 模式/论文/中心星: ${snapshot.detailedAssets.mode} / ${snapshot.detailedAssets.paperStatus} / ${snapshot.detailedAssets.solarStatus}`,
    `Blender R0 加载 Paper/Solar: ${formatPerformanceMs(snapshot.detailedAssets.paperLoadMs)} / ${formatPerformanceMs(snapshot.detailedAssets.solarLoadMs)}`,
    `Blender R0 所有者 Paper/Solar: ${snapshot.detailedAssets.paperOwnerId || "-"} / ${snapshot.detailedAssets.solarOwnerId || "-"}`,
    `Blender R0 Draw/Bloom/资源增量: ${snapshot.detailedAssets.paperDrawCalls + snapshot.detailedAssets.solarDrawCalls} / ${snapshot.detailedAssets.paperBloomDrawCalls + snapshot.detailedAssets.solarBloomDrawCalls} / G${snapshot.detailedAssets.geometryDelta} T${snapshot.detailedAssets.textureDelta}`,
    `Blender R0 回退: ${snapshot.detailedAssets.fallbackReason || "无"}`,
    `画布/基础DPR/Bloom DPR: ${snapshot.width}×${snapshot.height} / ${snapshot.pixelRatio.toFixed(2)} / ${snapshot.bloomBufferPixelRatio.toFixed(2)}`,
    `投影倍率: ${snapshot.projectionZoom.toFixed(2)}×`,
    `深空源 球壳/视野估算: ${snapshot.environmentStarCount} / ${snapshot.environmentVisibleStarEstimate}`,
    `深空源 微星/紧凑/锚点: ${snapshot.environmentMicroCount} / ${snapshot.environmentCompactCount} / ${snapshot.environmentAnchorCount}`,
    `深空场动态: ${galaxyEnvironmentMotionLabel(snapshot.environmentMotion)}`,
    `远景动态: ${galaxyAmbientMotionLabel(snapshot.ambientMotion)}`,
    `环境目标 FPS/节拍偏离: ${Math.max(snapshot.ambientTargetFps, snapshot.environmentTargetFps)} / ${snapshot.ambientCadenceMisses}`,
    snapshot.ambientTargetFps > 0 || snapshot.environmentTargetFps > 0
      ? `主动限帧原始间隔 >50/>100 ms: ${snapshot.longFrames50} / ${snapshot.longFrames100}（不等同于渲染卡顿）`
      : `长帧 >50/>100 ms: ${snapshot.longFrames50} / ${snapshot.longFrames100}`,
    `选择到首帧: ${snapshot.selectionToFirstFrameMs > 0 ? formatPerformanceMs(snapshot.selectionToFirstFrameMs) : "待采样"}`,
    `页面恢复到首帧: ${snapshot.resumeToFirstFrameMs > 0 ? formatPerformanceMs(snapshot.resumeToFirstFrameMs) : "待采样"}`,
    `星系跃迁: ${snapshot.focusTransitionActive ? "进行中" : snapshot.focusTransitionMs > 0 ? formatPerformanceMs(snapshot.focusTransitionMs) : "待采样"}`,
    `局部系统准备: ${snapshot.systemPrepareMs > 0 ? formatPerformanceMs(snapshot.systemPrepareMs) : "待采样"} / ${snapshot.systemCacheHit ? "缓存命中" : "新建"}`,
    `局部视觉/主星基础+Bloom批次: ${snapshot.systemVisualMode} / ${snapshot.systemStarDrawCalls}+${snapshot.systemStarBloomDrawCalls}`,
    `运动论文/局部目标 FPS: ${snapshot.systemMovingPaperCount} / ${snapshot.systemTargetFps}`,
    `主星直径/视口/LOD: ${snapshot.systemStarProjectedDiameter.toFixed(1)} px / ${(snapshot.systemStarViewportRatio * 100).toFixed(1)}% / ${galaxySystemStarLodLabel(snapshot.systemStarLod)}`,
    `LOD 混合/自转: ${Math.round(snapshot.systemStarLodBlend * 100)}% / ${snapshot.systemStarRotationDegrees.toFixed(1)}° / ${snapshot.systemStarMotionActive ? "动态" : "冻结"}`,
    `点光/光球/日冕: ${Math.round(snapshot.systemStarFarCoreBlend * 100)}% / ${Math.round(snapshot.systemStarLodBlend * 100)}% / ${Math.round(snapshot.systemStarCoronaBlend * 100)}%`,
    `表面细节/遮挡/辉光: ${Math.round(snapshot.systemStarSurfaceDetailBlend * 100)}% / ${snapshot.systemStarDepthOcclusionActive ? "启用" : "等待近景"} / ${Math.round(snapshot.systemStarSurfaceBloomBlend * 100)}%`,
    `日冕近景保留: ${Math.round(snapshot.systemStarCoronaCloseupBlend * 100)}%`,
    `全景 topic/局部云可见度: ${Math.round(snapshot.overviewSelectedTopicOpacity * 100)}% / ${Math.round(snapshot.systemCloudOpacity * 100)}%`,
    `远景热点/论文样本/退远/交织淡入: ${snapshot.farBackgroundHotspotCount} / ${snapshot.farBackgroundPaperSampleCount} / ${snapshot.farBackgroundRetreatHotspotCount} / ${snapshot.farBackgroundCrossfadeHotspotCount}`,
    `远景最近/最远半径: ${snapshot.farBackgroundNearestRadius.toFixed(2)} / ${snapshot.farBackgroundFarthestRadius.toFixed(2)}`,
    `远景局部向量/重基准误差: ${snapshot.farBackgroundLocalOffsetError.toExponential(2)} / ${snapshot.farBackgroundRebaseProjectionDeltaPx.toFixed(3)}px`,
    `中央遮罩可见代理/真实概览可见/可拾取: ${snapshot.farBackgroundCentralMaskVisibleCount} / ${snapshot.systemOverviewVisibleObjectCount} / ${snapshot.systemOverviewPickableObjectCount}`,
    `远景论文呼吸: ${(snapshot.farBackgroundPaperBrightnessMin * 100).toFixed(2)}-${(snapshot.farBackgroundPaperBrightnessMax * 100).toFixed(2)}%`,
    `远景核心/光晕呼吸: ${(snapshot.farBackgroundHotspotCoreBrightnessMin * 100).toFixed(2)}-${(snapshot.farBackgroundHotspotCoreBrightnessMax * 100).toFixed(2)}% / ${(snapshot.farBackgroundHotspotHaloBrightnessMin * 100).toFixed(2)}-${(snapshot.farBackgroundHotspotHaloBrightnessMax * 100).toFixed(2)}%`,
    `局部唯一论文/去重: ${snapshot.systemUniquePaperCount} / ${snapshot.systemDuplicatePaperCount}`,
    `隐藏代表论文/未匹配: ${snapshot.systemHiddenRepresentativeCount} / ${snapshot.systemUnresolvedRepresentativeCount}`,
    `论文星 LOD/混合/尺寸: ${galaxySystemPaperLodLabel(snapshot.systemPaperLod)} / ${Math.round(snapshot.systemPaperLodBlend * 100)}% / ${snapshot.systemPaperMinPointSize.toFixed(2)}–${snapshot.systemPaperMaxPointSize.toFixed(2)} px`,
    `论文云显现/曝光/目标: ${Math.round(snapshot.systemPaperRevealProgress * 100)}% / ${snapshot.systemPaperExposure.toFixed(2)}x / ${snapshot.systemPaperTargetExposure.toFixed(2)}x`,
    `论文云深层亮度/尺寸下限: ${Math.round(snapshot.systemPaperDepthBrightnessFloor * 100)}% / ${Math.round(snapshot.systemPaperDepthSizeFloor * 100)}%`,
    `代表论文焦点/名次/降亮: ${galaxySystemPaperFocusLabel(snapshot.systemRepresentativeFocusMode)} / ${snapshot.systemRepresentativeFocusRank >= 0 ? `#${snapshot.systemRepresentativeFocusRank + 1}` : "无"} / ${Math.round(snapshot.systemRepresentativeDimFactor * 100)}%`,
    `代表论文局部辉光: ${snapshot.systemRepresentativeBloomActive ? "启用" : "关闭"}`,
    `论文拾取当前/P95/候选: ${formatPerformanceMs(snapshot.systemPaperPickMs)} / ${formatPerformanceMs(snapshot.systemPaperPickP95Ms)} / ${snapshot.systemPaperPickCandidateCount}`,
    `当前论文/详情缓存: ${snapshot.systemSelectedPaperType} / ${galaxyPaperDetailCacheStateLabel(snapshot.systemPaperDetailCacheState)}`,
    `论文详情查询: ${snapshot.systemPaperDetailQueryMs > 0 ? formatPerformanceMs(snapshot.systemPaperDetailQueryMs) : "未查询"}`,
    `论文旅程/进度/路径: ${snapshot.systemPaperJourneyState} / ${Math.round(snapshot.systemPaperJourneyProgress * 100)}% / ${snapshot.systemPaperJourneyPathMode}`,
    `兼容飞行状态/补间: ${galaxyPaperFocusStateLabel(snapshot.systemPaperFocusState)} / ${formatPerformanceMs(snapshot.systemPaperFocusTransitionMs)}`,
    `论文飞行起始/目标距离/目标尺寸: ${snapshot.systemPaperFocusStartDistance.toFixed(2)} / ${snapshot.systemPaperFocusTargetDistance.toFixed(2)} / ${snapshot.systemPaperFocusTargetScreenSize.toFixed(1)}px`,
    `论文相机真实位移/到目标距离/投影直径: ${snapshot.systemPaperCameraTravelDistance.toFixed(3)} / ${snapshot.systemPaperCameraDistanceToTarget.toFixed(3)} / ${snapshot.systemPaperProjectedTargetDiameter.toFixed(2)}px`,
    `论文目标世界坐标漂移/平滑延长: ${snapshot.systemPaperTargetWorldPositionDrift.toExponential(2)} / ${formatPerformanceMs(snapshot.systemPaperSmoothnessExtensionMs)}`,
    `论文返回位置/角度误差: ${snapshot.systemPaperReturnPositionError.toExponential(2)} / ${snapshot.systemPaperReturnAngleErrorDegrees.toFixed(4)}deg`,
    `论文主星最小净空/视锥/绘制批次: ${snapshot.systemPaperMinimumStarClearance.toFixed(3)} / ${snapshot.systemPaperStarInFrustum ? "in" : "out"} / ${snapshot.systemPaperStarDrawCalls}`,
    `论文主体目标/实际直径: ${snapshot.systemPaperTargetBodyDiameterPx.toFixed(1)}px / ${snapshot.systemPaperActualBodyDiameterPx.toFixed(1)}px`,
    `论文代表载体/主星退出边距: ${(snapshot.systemPaperRepresentativeCarrierRatio * 100).toFixed(1)}% / ${snapshot.systemPaperEndpointStarExitMarginPx.toFixed(1)}px`,
    `论文终点候选/方向偏转/构图拒绝: ${snapshot.systemPaperEndpointCandidateCount} / ${snapshot.systemPaperEndpointDirectionDeviationDegrees.toFixed(1)}deg / ${snapshot.systemPaperEndpointCompositionRejected ? "是" : "否"}`,
    `论文飞行邻域/远景亮度/取消: ${Math.round(snapshot.systemPaperFocusNeighborBrightness * 100)}% / ${Math.round(snapshot.systemPaperFocusContextBrightness * 100)}% / ${snapshot.systemPaperFocusCanceled ? "是" : "否"}`,
    `论文阅读空间/类型/实体化/停靠: ${galaxyPaperInspectionModeLabel(snapshot.systemPaperInspectionMode)} / ${snapshot.systemPaperInspectionVisualType} / ${Math.round(snapshot.systemPaperInspectionBlend * 100)}% / ${Math.round(snapshot.systemPaperInspectionDockBlend * 100)}%`,
    `论文近景直径/基础+辉光批次: ${snapshot.systemPaperInspectionDiameter.toFixed(1)}px / ${snapshot.systemPaperInspectionDrawCalls}+${snapshot.systemPaperInspectionBloomDrawCalls}`,
    `详情面板/外壳/标题/正文: ${snapshot.systemPaperPanelState} / ${Math.round(snapshot.systemPaperPanelProgress * 100)}% / ${Math.round(snapshot.systemPaperPanelHeaderProgress * 100)}% / ${Math.round(snapshot.systemPaperPanelBodyProgress * 100)}%`,
    `阅读锚点/偏差/相机写入源: ${snapshot.systemPaperTargetAnchorX.toFixed(2)} / ${snapshot.systemPaperAnchorErrorPx.toFixed(1)}px / ${snapshot.systemPaperCameraWriter}`,
    `相机切换/四元数变化/锚点位移: ${snapshot.systemPaperCameraWriterChanges} / ${snapshot.systemPaperQuaternionDeltaDegrees.toFixed(3)}deg / ${snapshot.systemPaperAnchorDeltaPx.toFixed(2)}px`,
    `论文视觉所有权/专用对象/紧凑LOD: ${snapshot.systemPaperVisualOwnerState} / ${Math.round(snapshot.systemPaperVisualOwnerOpacity * 100)}% / ${Math.round(snapshot.systemPaperVisualCompactLod * 100)}%`,
    `论文光学尺寸 Point/专用对象/重心差: ${snapshot.systemPaperHandoffPointDiameter.toFixed(1)}px / ${snapshot.systemPaperHandoffCloseupDiameter.toFixed(1)}px / ${snapshot.systemPaperHandoffPositionDeltaPx.toFixed(2)}px`,
    `论文视觉所有权 Point/专用对象/总和/能量: ${snapshot.systemPaperHandoffPointAlpha.toFixed(3)} / ${snapshot.systemPaperHandoffCloseupAlpha.toFixed(3)} / ${snapshot.systemPaperHandoffAlphaSum.toFixed(3)} / ${snapshot.systemPaperVisibleEnergyRatio.toFixed(2)}x`,
    `返回水平反转/代表能量核批次: ${snapshot.systemPaperReturnHorizontalReversals} / ${snapshot.systemRepresentativeEnergyCoreDrawCalls}`,
    `代表能量核细节/Bloom/能量丝/承载: ${Math.round(snapshot.systemRepresentativeEnergyDetailBlend * 100)}% / ${Math.round(snapshot.systemRepresentativeEnergyBloomOpacity * 100)}% / ${snapshot.systemRepresentativeEnergyWispCount} / ${snapshot.systemRepresentativeEnergyCarrierScale.toFixed(2)}x`,
    `代表能量核近景压缩/可见半径/轨道: ${Math.round(snapshot.systemRepresentativeEnergyCloseupCompactness * 100)}% / ${Math.round(snapshot.systemRepresentativeEnergyVisibleRadius * 100)}% / ${Math.round(snapshot.systemRepresentativeEnergyOrbitAttenuation * 100)}%`,
    `代表能量核主体/LOD: ${snapshot.systemRepresentativeEnergyBodyCoreDiameter.toFixed(1)}px / ${Math.round(snapshot.systemRepresentativeEnergyBodyCoreBlend * 100)}%`,
    `代表能量核白热中心/Fresnel/外晕: ${snapshot.systemRepresentativeEnergyMicroCoreDiameter.toFixed(1)}px / ${snapshot.systemRepresentativeEnergyFresnelWidth.toFixed(1)}px / ${snapshot.systemRepresentativeEnergyOuterGlowDiameter.toFixed(1)}px`,
    `代表能量核外晕径向衰减: ${snapshot.systemRepresentativeEnergyOuterGlowMonotonic ? "单调" : "异常"}`,
    `代表能量核软核心/Bloom: ${Math.round(snapshot.systemRepresentativeEnergySoftCoreAttenuation * 100)}% / ${Math.round(snapshot.systemRepresentativeEnergyBloomOpacity * 100)}%`,
    `论文角尺寸/逐帧增长: ${(snapshot.systemPaperAngularSizeRatio * 100).toFixed(1)}% / ${formatSignedPercent(snapshot.systemPaperAngularGrowthRatio)}`,
    `论文直飞路径/相机距离: ${snapshot.systemPaperFlightPathMode} / ${snapshot.systemPaperCameraDistance.toFixed(3)}`,
    `论文中心偏差/主星净空: ${snapshot.systemPaperCenterErrorPx.toFixed(1)}px / ${snapshot.systemPaperStarClearance.toFixed(3)}`,
    `代表资源准备/提交: ${formatPerformanceMs(snapshot.representativePrepareMs)} / ${formatPerformanceMs(snapshot.representativeCommitMs)}`,
    `滚轮输入/距离变化: ${snapshot.lastNormalizedWheelDelta.toFixed(1)} / ${formatSignedPercent(snapshot.lastWheelDistanceRatio)}`,
    `跃迁 P95/>50ms: ${formatPerformanceMs(snapshot.transitionP95Ms)} / ${snapshot.transitionLongFrames50}`,
    `跃迁末段 P95/>50ms: ${formatPerformanceMs(snapshot.transitionTailP95Ms)} / ${snapshot.transitionTailLongFrames50}`,
    `跃迁 Resize/Canvas top/scrollY: ${snapshot.transitionCanvasResizeCount} / ${snapshot.transitionCanvasTopDelta.toFixed(1)}px / ${snapshot.transitionScrollDelta.toFixed(1)}px`,
    `证据延迟应用: ${snapshot.evidenceUpdateDeferred ? "等待跃迁完成" : "无"}`,
    `证据查询: ${evidence.queryMs > 0 ? formatPerformanceMs(evidence.queryMs) : "未查询"}`,
    `证据缓存/待处理: ${galaxyEvidenceCacheStateLabel(evidence.cacheState)} / ${evidence.pendingQueries}`,
    `WebGL Renderer: ${snapshot.gpuRenderer}`,
    `WebGL Vendor: ${snapshot.gpuVendor}`,
  ].join("\n");
}

type GalaxyLayoutMode = "semantic" | "spiral" | "timeline" | "confidence";
type GalaxyVisualMode = "nebula" | "galaxy";

type GalaxyNodeData = {
  hotspot: Hotspot;
  index: number;
  position: [number, number, number];
  radius: number;
  cloudRadius: number;
  color: string;
  confidence: number;
  influence: number;
};

type GalaxyCameraCommand = {
  kind: "reset" | "fit" | "top" | "enter-system" | "exit-system" | "reset-system" | "focus-paper" | "return-system-center" | "toggle-paper-inspection";
  target: [number, number, number];
  distance: number;
  nonce: number;
};

const galaxyLayoutOptions: Array<{ id: GalaxyLayoutMode; label: string }> = [
  { id: "semantic", label: "语义星团" },
  { id: "spiral", label: "银河旋臂" },
  { id: "timeline", label: "年度演化" },
  { id: "confidence", label: "置信空间" },
];

function buildGalaxyNodes(hotspots: Hotspot[], layoutMode: GalaxyLayoutMode, visualMode: GalaxyVisualMode, colors: string[]): GalaxyNodeData[] {
  const fields = Array.from(new Set(hotspots.map((hotspot) => hotspot.field))).sort();
  const years = hotspots.flatMap((hotspot) => hotspot.evolution.map((item) => item.year)).filter(Boolean);
  const minYear = Math.min(...years, new Date().getFullYear() - 4);
  const maxYear = Math.max(...years, new Date().getFullYear());
  const maxPaperCount = Math.max(1, ...hotspots.map((hotspot) => hotspot.paperCount));

  return hotspots.map((hotspot, index) => {
    const fieldIndex = Math.max(0, fields.indexOf(hotspot.field));
    const fieldAngle = (fieldIndex / Math.max(1, fields.length)) * Math.PI * 2;
    const confidence = hotspot.confidence ?? 0.5;
    const influence = Math.sqrt(hotspot.paperCount / maxPaperCount);
    const radius = 0.28 + influence * 0.5;
    const cloudRadius = 2.35 + influence * 3.35;
    const color = colors[fieldIndex % colors.length] ?? colors[index % colors.length];
    const yearCenter = hotspot.evolution.length > 0 ? hotspot.evolution.reduce((sum, item) => sum + item.year * item.count, 0) / Math.max(1, hotspot.evolution.reduce((sum, item) => sum + item.count, 0)) : minYear;
    const normalizedYear = (yearCenter - minYear) / Math.max(1, maxYear - minYear);
    const baseX = hotspot.coordinates.x * 0.42;
    const baseY = hotspot.coordinates.y * 0.42;
    const baseZ = hotspot.coordinates.z * 0.58;

    let position: [number, number, number];
    if (layoutMode === "spiral") {
      const seed = hashString(`${hotspot.id}:${hotspot.title}`);
      const jitter = ((seed % 17) - 8) * 0.11;
      const turn = index * 0.76 + fieldAngle + jitter;
      const distance = 8 + Math.sqrt(index + 1) * 8.4 + fieldIndex * 1.1;
      const armTwist = turn + distance * 0.085;
      position = [
        Math.cos(armTwist) * distance,
        Math.sin(armTwist) * distance * 0.72,
        (confidence - 0.5) * 8 + ((seed >> 4) % 9 - 4) * 0.22,
      ];
    } else if (layoutMode === "timeline") {
      position = [(normalizedYear - 0.5) * 58, Math.sin(fieldAngle) * 18 + (confidence - 0.5) * 8, Math.cos(fieldAngle) * 18 + (fieldIndex % 3) * 4];
    } else if (layoutMode === "confidence") {
      const shell = 34 - confidence * 24 + index * 0.22;
      position = [Math.cos(fieldAngle + index * 0.31) * shell, (confidence - 0.5) * 32, Math.sin(fieldAngle + index * 0.31) * shell];
    } else {
      position = [baseX, baseY, baseZ];
    }

    return { hotspot, index, position, radius, cloudRadius, color, confidence, influence };
  });
}

function calculateGalaxyBounds(nodes: GalaxyNodeData[]) {
  if (nodes.length === 0) return { center: [0, 0, 0] as [number, number, number], distance: 78 };
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  nodes.forEach((node) => {
    const point = new THREE.Vector3(...node.position);
    min.min(point);
    max.max(point);
  });
  const center = min.clone().add(max).multiplyScalar(0.5);
  const diagonal = Math.max(42, min.distanceTo(max));
  return {
    center: [center.x, center.y, center.z] as [number, number, number],
    distance: Math.min(150, Math.max(64, diagonal * 1.35)),
  };
}

function GalaxyModeSwitch({ mode, onChange, disabled = false }: { mode: GalaxyVisualMode; onChange: (mode: GalaxyVisualMode) => void; disabled?: boolean }) {
  return (
    <div className={`galaxy-mode-switch ${disabled ? "galaxy-mode-switch-disabled" : ""}`} aria-label="星图模式" aria-disabled={disabled}>
      <button disabled={disabled} className={mode === "nebula" ? "galaxy-mode-active" : ""} onClick={() => onChange("nebula")}>展示星图</button>
      <button disabled={disabled} className={mode === "galaxy" ? "galaxy-mode-active" : ""} onClick={() => onChange("galaxy")}>理论星图</button>
    </div>
  );
}

type HotspotReportMode = "offline" | "simple" | "deep";

function hotspotTrendLabel(trend: Hotspot["trend"]) {
  if (trend === "Surging") return "快速上升";
  if (trend === "Stable") return "稳定发展";
  if (trend === "Declining") return "热度下降";
  return "趋势待定";
}

function hotspotSourceLabel(source: Hotspot["source"]) {
  if (source === "worker") return "聚类生成";
  if (source === "manual") return "手动维护";
  if (source === "seed") return "样例数据";
  return "来源待定";
}

function HotspotLibrary({
  active,
  literature,
  snapshotReports,
  onAskTopic,
  hotspots,
  settings,
  activeProject,
  focusIntent,
  snapshotFocus,
  onHotspotRun,
  onOpenComparison,
  onHistoryPaper,
  onNavigate,
  onRefresh,
  onNotice,
}: {
  hotspots: Hotspot[];
  active: boolean;
  literature: ProjectLiteratureState;
  settings: AiSettings;
  activeProject: Project;
  focusIntent?: HotspotFocusIntent | null;
  snapshotFocus?: SnapshotViewFocus;
  snapshotReports: SnapshotReportActions;
  onAskTopic: (id: string, snapshotId: string) => void;
  onHotspotRun: (location: HotspotFollowLocation) => void;
  onOpenComparison: (id: string, origin?: string) => void;
  onHistoryPaper: (paperId: string) => void;
  onNavigate: (view: ActiveView) => void;
  onRefresh: () => Promise<void>;
  onNotice: AppNoticeHandler;
}) {
  const [selectedId, setSelectedId] = useState(hotspots[0]?.id ?? "");
  const [hotspotQuery, setHotspotQuery] = useState("");
  const [hotspotField, setHotspotField] = useState("all");
  const [hotspotTrend, setHotspotTrend] = useState<Hotspot["trend"] | "all">("all");
  const hotspotFields = useMemo(() => Array.from(new Set(hotspots.map((hotspot) => hotspot.field))).sort(), [hotspots]);
  const seedHotspotCount = useMemo(() => hotspots.filter((hotspot) => hotspot.source === "seed").length, [hotspots]);
  const hasSeedHotspots = seedHotspotCount > 0;
  const onlySeedHotspots = hasSeedHotspots && seedHotspotCount === hotspots.length;
  const filteredHotspots = useMemo(() => {
    const normalizedQuery = hotspotQuery.trim().toLowerCase();
    return hotspots.filter((hotspot) => {
      const matchesQuery = !normalizedQuery || `${hotspot.title} ${hotspot.summary} ${hotspot.keywords.join(" ")}`.toLowerCase().includes(normalizedQuery);
      const matchesField = hotspotField === "all" || hotspot.field === hotspotField;
      const matchesTrend = hotspotTrend === "all" || hotspot.trend === hotspotTrend;
      return matchesQuery && matchesField && matchesTrend;
    });
  }, [hotspotField, hotspotQuery, hotspots, hotspotTrend]);
  const selected = filteredHotspots.find((hotspot) => hotspot.id === selectedId) ?? filteredHotspots[0];
  const [draft, setDraft] = useState<Hotspot | null>(selected ?? null);
  const [busy, setBusy] = useState("");
  const [activeAiTaskKey, setActiveAiTaskKey] = useState("");
  const [reportMode, setReportMode] = useState<HotspotReportMode>("offline");
  const [reportOptions, setReportOptions] = useState<ReportGenerationOptions>(defaultReportOptions);
  const [hotspotEvidence, setHotspotEvidence] = useState<HotspotEvidenceBundle | null>(null);
  const [hotspotEvidenceStatus, setHotspotEvidenceStatus] = useState<"idle" | "loading" | HotspotEvidenceLoadStatus>("idle");
  const [hotspotEvidenceDiagnostics, setHotspotEvidenceDiagnostics] = useState<HotspotEvidenceDiagnostics | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const evidenceRequestSequenceRef = useRef(0);
  const hotspotsRef = useRef(hotspots);
  hotspotsRef.current = hotspots;
  const activeHotspotEvidence = hotspotEvidence && hotspotEvidence.selectedHotspotId === selected?.id
    && hotspotEvidence.projectId === activeProject.id && hotspotEvidence.snapshotId === selected.snapshotId ? hotspotEvidence : null;
  const evidencePapers = useMemo(() => hotspotEvidenceToPapers(activeHotspotEvidence), [activeHotspotEvidence]);
  const reportPapers = evidencePapers;
  const workload = useMemo(() => estimateReportWorkload(reportPapers.length, reportOptions), [reportOptions, reportPapers.length]);
  const displayEvolution = activeHotspotEvidence?.yearEvolution ?? selected?.evolution ?? [];
  const displaySources = activeHotspotEvidence?.sourceDistribution ?? selected?.sourceDistribution ?? [];
  const evolutionMax = Math.max(1, ...displayEvolution.map((item) => item.count));
  const sourceMax = Math.max(1, ...displaySources.map((item) => item.count));
  const reportModeReady = hotspotEvidenceStatus === "ready" && Boolean(activeHotspotEvidence) && reportPapers.length > 0;
  const reportGenerationBusy = busy === "offline-report" || busy === "simple" || busy === "deep";
  const reportModeHint = reportMode === "offline"
    ? hotspotEvidenceStatus === "loading"
      ? "正在按持久化代表论文 ID 读取 SQLite 证据，完成后可生成离线报告。"
      : hotspotEvidenceStatus === "ready" && activeHotspotEvidence
        ? "使用 SQLite 中按代表 ID 精确读取的论文生成，无需 AI API key。"
        : hotspotEvidenceStatus === "missing-evidence"
          ? "当前热点没有持久化代表论文 ID，请先在流水线中重新运行热点聚类。"
          : "当前热点的持久化 SQLite 证据不可用，请检查论文库或重新运行热点聚类。"
    : hotspotEvidenceStatus === "ready" && reportPapers.length > 0
      ? `将使用 ${reportPapers.length} 篇真实代表论文生成 AI ${reportMode === "deep" ? "深版" : "简版"}报告。`
      : "当前热点没有可验证的代表论文，AI 报告已禁用。";

  useEffect(() => {
    const hotspotId = focusIntent?.hotspotId;
    if (!hotspotId || !hotspots.some((hotspot) => hotspot.id === hotspotId)) {
      return;
    }
    setHotspotQuery("");
    setHotspotField("all");
    setHotspotTrend("all");
    setSelectedId(hotspotId);
  }, [focusIntent?.hotspotId, focusIntent?.timestamp, hotspots]);

  useEffect(() => {
    setDraft(selected ? { ...selected, keywords: [...selected.keywords] } : null);
  }, [selected]);

  useEffect(() => {
    if (filteredHotspots.length === 0) {
      if (selectedId) setSelectedId("");
      return;
    }
    if (!filteredHotspots.some((hotspot) => hotspot.id === selectedId)) setSelectedId(filteredHotspots[0].id);
  }, [filteredHotspots, selectedId]);

  useEffect(() => {
    setMoreMenuOpen(false);
  }, [selected?.id]);

  useEffect(() => {
    if (!active || (!moreMenuOpen && !editorOpen)) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMoreMenuOpen(false);
      setEditorOpen(false);
    }
    function handlePointerDown(event: MouseEvent) {
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) setMoreMenuOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [active, editorOpen, moreMenuOpen]);

  useEffect(() => {
    const requestSequence = evidenceRequestSequenceRef.current + 1;
    evidenceRequestSequenceRef.current = requestSequence;
    const selectedHotspot = selected;
    if (!selectedHotspot) {
      setHotspotEvidence(null);
      setHotspotEvidenceDiagnostics(null);
      setHotspotEvidenceStatus("idle");
      return;
    }

    let active = true;
    setHotspotEvidence(null);
    setHotspotEvidenceDiagnostics(null);
    setHotspotEvidenceStatus("loading");
    void loadPersistedHotspotEvidence({
      databaseDir: settings.databaseDir,
      projectId: activeProject.id,
      hotspot: selectedHotspot,
      hotspots: hotspotsRef.current,
      requestSequence,
      maxPapers: 18,
      fetchPapersByIds: (ids) => getPapersByIds(settings.databaseDir, activeProject.id, ids),
    }).then((result) => {
      if (!active || requestSequence !== evidenceRequestSequenceRef.current) return;
      setHotspotEvidence(result.bundle);
      setHotspotEvidenceDiagnostics(result.diagnostics);
      setHotspotEvidenceStatus(result.status);
      if (import.meta.env.DEV) {
        console.info("[hotspot-evidence]", {
          hotspotId: selectedHotspot.id,
          cacheState: result.diagnostics.evidenceCacheState,
          queryMs: Number(result.diagnostics.evidenceLoadMs.toFixed(2)),
          requested: result.diagnostics.requestedRepresentativeCount,
          found: result.diagnostics.foundRepresentativeCount,
          missing: result.diagnostics.missingRepresentativeCount,
          requestSequence,
          fullReclusterTriggeredByNavigation: false,
        });
      }
    });
    return () => {
      active = false;
    };
  }, [activeProject.id, selected?.id, selected?.snapshotId, selected?.updatedAt, settings.databaseDir]);

  async function saveDraft() {
    if (!draft) return;
    await saveHotspot({ ...draft, updatedAt: nowIso() });
    await onRefresh();
    setEditorOpen(false);
    onNotice("热点已保存。");
  }

  async function generateFromHotspot(mode: Extract<ResearchReport["mode"], "simple" | "deep">) {
    if (!selected) return;
    if (reportPapers.length === 0) {
      onNotice("该热点暂无可用于综述的代表文献。");
      return;
    }
    const started = performance.now();
    const evidenceSource = "sqlite-persisted-hotspot-ids";
    const rawInput = JSON.stringify({ topic: selected.title, mode, discipline: selected.field, options: reportOptions, evidenceSource, paperIds: reportPapers.map((paper) => paper.id) }, null, 2);
    const taskLogId = crypto.randomUUID();
    let taskKey = "";
    let runningLogPromise: Promise<unknown> | null = null;
    setBusy(mode);
    try {
      const generated = await generateResearchReport({
        topic: selected.title,
        papers: reportPapers,
        mode,
        discipline: selected.field,
        settings,
        options: reportOptions,
        hotspot: selected,
        onTaskStarted: (startedTaskKey) => {
          taskKey = startedTaskKey;
          setActiveAiTaskKey(startedTaskKey);
          runningLogPromise = saveTaskLog({
            id: taskLogId,
            stage: "review",
            title: "热点 AI 综述生成",
            status: "running",
            taskKey: startedTaskKey,
            inputSummary: `${selected.title} / ${mode} / ${reportPapers.length} 篇文献 / ${evidenceSource}`,
            outputSummary: "AI 后台任务正在运行，可在任务日志中取消。",
            rawInput,
            durationMs: 0,
          }).then(() => onRefresh());
        },
      });
      await runningLogPromise;
      const reviewGate = reportReviewGate(generated.content, reportPapers);
      await saveReportWithTaskLog({
        projectId: activeProject.id, snapshotId: selected.snapshotId,
        topic: selected.title, mode, discipline: selected.field, content: generated.content,
        paperIds: reportPapers.map((paper) => paper.id), metrics: generated.metrics,
        evidenceProfile: generated.evidenceProfile, ...reviewGate,
      }, {
        id: taskLogId,
        stage: "review", title: "热点 AI 综述生成", status: "done",
        inputSummary: `${selected.title} / ${mode} / ${reportPapers.length} 篇文献 / ${evidenceSource}`,
        outputSummary: reviewGate.reviewStatus === "needs-review" ? "热点综述已保存为待复核草稿。" : "热点综述已保存到报告库。",
        rawInput, rawOutput: generated.content, durationMs: Math.round(performance.now() - started),
      });
      await onRefresh();
      onNotice(reviewGate.reviewStatus === "needs-review" ? "报告风险较高，已保存为待复核草稿。" : `已按热点生成 ${mode === "deep" ? "深版" : "简版"}综述。`);
    } catch (error) {
      await runningLogPromise;
      const message = error instanceof Error ? error.message : typeof error === "string" ? error : "热点综述生成失败。";
      const cancelled = message.includes("AI_TASK_CANCELLED");
      await saveTaskLog({
        id: taskLogId,
        stage: "review",
        title: "热点 AI 综述生成",
        status: cancelled ? "cancelled" : "failed",
        taskKey: taskKey || undefined,
        inputSummary: `${selected.title} / ${mode} / ${reportPapers.length} 篇文献`,
        outputSummary: "",
        rawInput,
        error: message,
        durationMs: Math.round(performance.now() - started),
      });
      await onRefresh();
      onNotice(
        cancelled
          ? "AI 报告任务已取消。"
          : error instanceof Error
            ? error.message
            : "热点综述生成失败。",
        cancelled ? "info" : "error",
      );
    } finally {
      setActiveAiTaskKey("");
      setBusy("");
    }
  }

  async function cancelActiveAiReport() {
    if (!activeAiTaskKey) return;
    const cancelled = await cancelAiTask(activeAiTaskKey);
    onNotice(cancelled ? "已请求取消 AI 报告任务。" : "AI 任务已经结束或不再运行。");
  }

  async function exportSelectedEvidenceBundle() {
    if (!selected) return;
    setBusy("evidence-export");
    const started = performance.now();
    try {
      const bundle = activeHotspotEvidence;
      if (!bundle || bundle.representativePapers.length === 0) {
        onNotice("当前热点没有可导出的持久化代表论文证据，请先在流水线中重新运行热点聚类。");
        return;
      }
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const baseName = `hotspot-evidence-${selected.title}-${timestamp}`.replace(/[\\/:*?"<>|]/g, "_");
      const dir = settings.exportDir || await chooseExportDirectory("选择热点证据包导出目录");
      const jsonPath = dir ? `${dir}\\${baseName}.json` : `${baseName}.json`;
      const mdPath = dir ? `${dir}\\${baseName}.md` : `${baseName}.md`;
      await writeTextFile(jsonPath, JSON.stringify(bundle, null, 2));
      await writeTextFile(mdPath, formatHotspotEvidenceMarkdown(bundle));
      await saveTaskLog({
        stage: "export",
        title: "热点 SQLite 证据包导出",
        status: "done",
        inputSummary: `${selected.title} / ${bundle.representativePapers.length} 篇代表论文`,
        outputSummary: `${jsonPath}\n${mdPath}`,
        rawOutput: JSON.stringify({ jsonPath, mdPath, selectedHotspotId: bundle.selectedHotspotId, representativePapers: bundle.representativePapers.length }, null, 2),
        durationMs: Math.round(performance.now() - started),
      });
      await onRefresh();
      onNotice("热点证据包 JSON / Markdown 已导出。");
    } catch (error) {
      const message = error instanceof Error ? error.message : "热点证据包导出失败。";
      await saveTaskLog({
        stage: "export",
        title: "热点 SQLite 证据包导出",
        status: "failed",
        inputSummary: selected.title,
        outputSummary: "",
        error: message,
        durationMs: Math.round(performance.now() - started),
      });
      await onRefresh();
      onNotice(message, "error");
    } finally {
      setBusy("");
    }
  }

  async function generateOfflineEvidenceReport() {
    if (!selected || !activeHotspotEvidence) return;
    const papersFromEvidence = hotspotEvidenceToPapers(activeHotspotEvidence);
    if (papersFromEvidence.length === 0) {
      onNotice("当前 SQLite 证据包没有代表论文，无法生成离线报告。");
      return;
    }
    setBusy("offline-report");
    const started = performance.now();
    try {
      const content = buildOfflineHotspotReport(selected, activeHotspotEvidence, papersFromEvidence);
      const evidenceProfile = buildReportEvidenceProfile(papersFromEvidence, selected);
      const { report: saved } = await saveReportWithTaskLog({
        projectId: activeProject.id, snapshotId: selected.snapshotId, topic: selected.title,
        mode: "simple",
        discipline: selected.field,
        content,
        paperIds: papersFromEvidence.map((paper) => paper.id),
        metrics: evaluateReportQuality(content, papersFromEvidence),
        evidenceProfile,
        ...reportReviewGate(content, papersFromEvidence),
      }, {
        stage: "review",
        title: "热点离线证据报告生成",
        status: "done",
        inputSummary: `${selected.title} / SQLite 证据包 / ${papersFromEvidence.length} 篇代表论文`,
        outputSummary: "已从 SQLite 热点证据包生成离线报告并保存到报告库。",
        rawInput: JSON.stringify({ hotspotId: selected.id, evidenceSource: "sqlite-hotspot-evidence", paperIds: papersFromEvidence.map((paper) => paper.id) }, null, 2),
        rawOutput: content,
        durationMs: Math.round(performance.now() - started),
      });
      await onRefresh();
      snapshotReports.open(saved.id);
      onNotice("已保存热点报告。点击代表论文编号可查阅题录和全文。");
    } catch (error) {
      const message = error instanceof Error ? error.message : "离线证据报告生成失败。";
      await saveTaskLog({
        stage: "review",
        title: "热点离线证据报告生成",
        status: "failed",
        inputSummary: selected.title,
        outputSummary: "",
        error: message,
        durationMs: Math.round(performance.now() - started),
      });
      await onRefresh();
      onNotice(message, "error");
    } finally {
      setBusy("");
    }
  }

  async function generateSelectedHotspotReport() {
    if (!reportModeReady || busy) return;
    if (reportMode === "offline") {
      await generateOfflineEvidenceReport();
      return;
    }
    await generateFromHotspot(reportMode);
  }

  return (
    <div className="split-workspace hotspot-library-workspace">
      <aside className="list-panel hotspot-list-panel">
        <div className="flex items-center justify-between gap-3 px-4 pt-4">
          <div className="panel-title">
            <Atom size={17} />
            热点库
          </div>
          <span className="text-xs text-ink/45">
            {onlySeedHotspots
              ? `样例热点 ${filteredHotspots.length} / ${hotspots.length}`
              : hasSeedHotspots
                ? `${filteredHotspots.length} / ${hotspots.length}（样例 ${seedHotspotCount}）`
                : `${filteredHotspots.length} / ${hotspots.length}`}
          </span>
        </div>
        {hasSeedHotspots && (
          <div className="mx-3 mt-3 rounded-[10px] border border-amber/20 bg-amber/[0.055] p-3" role="note" aria-label="样例热点说明">
            <div className="flex items-start gap-2.5">
              <FlaskConical className="mt-0.5 shrink-0 text-amber/80" size={16} />
              <div className="min-w-0 flex-1">
                <strong className="block text-xs font-semibold text-amber/90">
                  {onlySeedHotspots ? "当前展示的是内置样例热点" : `当前包含 ${seedHotspotCount} 个样例热点`}
                </strong>
                <p className="mt-1 text-xs leading-5 text-ink/55">
                  {onlySeedHotspots
                    ? `这 ${seedHotspotCount} 个热点用于演示界面，并非基于当前 SQLite 论文库生成。运行“热点建模”后，样例会由真实聚类结果替换。`
                    : "带“样例”标记的内容仅用于演示，不代表本地论文聚类结果。"}
                </p>
                <button
                  type="button"
                  className="mt-2 inline-flex items-center gap-1.5 rounded-[6px] text-xs font-medium text-cyan/85 transition hover:text-cyan focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan/45"
                  onClick={() => onNavigate("pipeline")}
                >
                  前往热点建模
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>
          </div>
        )}
        <div className="space-y-2 p-3">
          <input className="field-control h-10 w-full px-3 text-sm" value={hotspotQuery} onChange={(event) => setHotspotQuery(event.target.value)} placeholder="搜索标题、摘要、关键词" />
          <div className="grid grid-cols-2 gap-2">
            <SelectControl className="h-10 text-sm" value={hotspotField} options={[{ value: "all", label: "全部学科" }, ...hotspotFields.map((field) => ({ value: field, label: field }))]} onChange={setHotspotField} />
            <SelectControl
              className="h-10 text-sm"
              value={hotspotTrend}
              options={[
                { value: "all", label: "全部趋势" },
                { value: "Surging", label: "快速上升" },
                { value: "Stable", label: "稳定发展" },
                { value: "Declining", label: "热度下降" },
                { value: "Unknown", label: "趋势待定" },
              ]}
              onChange={(value) => setHotspotTrend(value as Hotspot["trend"] | "all")}
            />
          </div>
        </div>
        <div className="space-y-2 px-3 pb-4">
          {filteredHotspots.map((hotspot) => (
            <button
              key={hotspot.id}
              type="button"
              className={`hotspot-row ${selected?.id === hotspot.id ? "hotspot-row-active" : ""}`}
              data-hotspot-source={hotspot.source ?? "unknown"}
              onClick={() => setSelectedId(hotspot.id)}
            >
              <div className="flex items-start justify-between gap-2">
                <span>{hotspot.title}</span>
                {hotspot.source === "seed" && (
                  <em className="shrink-0 rounded-[6px] border border-amber/25 bg-amber/[0.08] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-amber/85 not-italic">
                    样例
                  </em>
                )}
              </div>
              <small>{hotspotTrendLabel(hotspot.trend)} · {hotspot.paperCount} 篇 · {Math.round((hotspot.confidence ?? 0) * 100)}%</small>
            </button>
          ))}
          {filteredHotspots.length === 0 && <div className="px-2 py-8 text-center text-sm leading-6 text-ink/45">没有匹配的科研热点。</div>}
        </div>
      </aside>

      <section className="detail-panel hotspot-detail-panel">
        <SnapshotComparisonPanel key={JSON.stringify([settings.databaseDir, activeProject.id])} databaseDir={settings.databaseDir}
          reports={snapshotReports}
          projectId={activeProject.id} onPaper={onHistoryPaper} literature={literature} focus={snapshotFocus} onComparison={onOpenComparison} onHotspotRun={onHotspotRun} />
        {selected && draft ? (
          <div
            className={`hotspot-detail-shell ${editorOpen ? "hotspot-editor-active" : ""}`}
            data-evidence-cache-state={hotspotEvidenceDiagnostics?.evidenceCacheState ?? "none"}
            data-evidence-request-sequence={hotspotEvidenceDiagnostics?.requestSequence ?? 0}
            data-evidence-requested={hotspotEvidenceDiagnostics?.requestedRepresentativeCount ?? 0}
            data-evidence-found={hotspotEvidenceDiagnostics?.foundRepresentativeCount ?? 0}
            data-evidence-missing={hotspotEvidenceDiagnostics?.missingRepresentativeCount ?? 0}
            data-evidence-full-recluster="false"
          >
            <main className="hotspot-results-pane">
              <div className="hotspot-results-inner">
                <div className="hotspot-result-header">
                  <div className="min-w-0">
                    <p className="eyebrow">{selected.field}</p>
                    <h1>{selected.title}</h1>
                    {selected.snapshotId && <FollowHotspotButton state={literature} snapshot={selected.snapshotId} topic={selected.id} title={selected.title} onOpen={onHotspotRun} />}
                    {selected.snapshotId && <button type="button" className="secondary-action ml-2"
                      onClick={() => onAskTopic(selected.id, selected.snapshotId!)}>按此热点提问</button>}
                    <p className="hotspot-result-summary">{selected.summary}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button className={`secondary-action h-10 gap-2 ${editorOpen ? "border-cyan/35 text-cyan" : ""}`} onClick={() => setEditorOpen((value) => !value)} aria-expanded={editorOpen}>
                      <Edit3 size={15} />
                      编辑热点
                    </button>
                    <div className="report-export-control" ref={moreMenuRef}>
                      <button className="secondary-action h-10 gap-2" onClick={() => setMoreMenuOpen((value) => !value)} aria-expanded={moreMenuOpen} aria-haspopup="menu">
                        <MoreHorizontal size={15} />
                        更多操作
                        <ChevronDown className={moreMenuOpen ? "rotate-180 transition" : "transition"} size={14} />
                      </button>
                      {moreMenuOpen && (
                        <div className="report-export-menu hotspot-more-menu" role="menu">
                          <button type="button" role="menuitem" disabled={Boolean(busy) || hotspotEvidenceStatus !== "ready" || !activeHotspotEvidence} onClick={() => { setMoreMenuOpen(false); void exportSelectedEvidenceBundle(); }}>
                            {busy === "evidence-export" ? <Loader2 className="animate-spin" size={15} /> : <Download size={15} />}
                            <span><strong>导出 SQLite 证据包</strong><small>{hotspotEvidenceStatus === "ready" && activeHotspotEvidence ? "导出 JSON 与 Markdown" : "证据包尚未就绪"}</small></span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="report-status-line hotspot-status-line">
                  <span>{selected.field}</span>
                  <span>{hotspotTrendLabel(selected.trend)}</span>
                  <span><strong>{selected.paperCount}</strong> 篇论文</span>
                  <span>置信度 <strong>{Math.round((selected.confidence ?? 0) * 100)}%</strong></span>
                  <span className={hotspotEvidenceStatus === "ready" && activeHotspotEvidence ? "text-cyan/80" : hotspotEvidenceStatus === "loading" ? "text-ink/55" : "text-amber/80"}>
                    {hotspotEvidenceStatus === "loading"
                      ? "正在按代表 ID 查询"
                      : hotspotEvidenceStatus === "ready" && activeHotspotEvidence
                        ? `代表 ID 证据就绪 · ${activeHotspotEvidence.representativePapers.length} 篇 · ${hotspotEvidenceDiagnostics?.evidenceCacheState ?? "miss"} ${Math.round(hotspotEvidenceDiagnostics?.evidenceLoadMs ?? 0)}ms`
                        : hotspotEvidenceStatus === "missing-evidence"
                          ? "缺少持久化代表 ID"
                          : "持久化证据不可用"}
                  </span>
                </div>
                <div className="hotspot-keyword-line">
                  <span>关键词</span>
                  <p>{selected.keywords.join("、") || "暂无关键词"}</p>
                  <small>{hotspotSourceLabel(selected.source)}</small>
                </div>

                {hotspotEvidenceStatus === "loading" && <div className="hotspot-evidence-notice">正在按持久化代表论文 ID 精确读取 SQLite，页面导航不会触发全库聚类。</div>}
                {hotspotEvidenceStatus === "missing-evidence" && <div className="hotspot-evidence-notice hotspot-evidence-warning">当前热点没有持久化代表论文 ID。请前往流水线重新运行热点聚类；报告和证据导出已禁用。</div>}
                {hotspotEvidenceStatus === "unavailable" && <div className="hotspot-evidence-notice hotspot-evidence-warning">持久化代表论文在 SQLite 中不可用。请检查论文库或重新运行热点聚类；不会使用同领域论文替代。</div>}
                {hotspotEvidenceStatus === "ready" && (hotspotEvidenceDiagnostics?.missingRepresentativeCount ?? 0) > 0 && <div className="hotspot-evidence-notice hotspot-evidence-warning">已按 ID 找到 {hotspotEvidenceDiagnostics?.foundRepresentativeCount} 篇代表论文，另有 {hotspotEvidenceDiagnostics?.missingRepresentativeCount} 个持久化 ID 在当前 SQLite 中缺失。</div>}

                <div className="hotspot-result-grid">
                  <section className="hotspot-result-block">
                    <div className="panel-title">
                      <Activity size={16} />
                      年份演化
                    </div>
                    <div className="hotspot-evolution-list">
                      {displayEvolution.slice(-8).map((item) => (
                        <div key={item.year} className="hotspot-evolution-row">
                          <span>{item.year}</span>
                          <div><i style={{ width: `${Math.max(4, (item.count / evolutionMax) * 100)}%` }} /></div>
                          <strong>{item.count}</strong>
                          <small>{item.keywords.slice(0, 2).join("、") || "无关键词"}</small>
                        </div>
                      ))}
                      {displayEvolution.length === 0 && <div className="hotspot-result-empty">暂无年份演化数据。</div>}
                    </div>
                  </section>

                  <section className="hotspot-result-block">
                    <div className="panel-title">
                      <Database size={16} />
                      来源分布
                    </div>
                    <div className="hotspot-source-list">
                      {displaySources.map((item) => (
                        <div key={item.value} className="source-row">
                          <span>{item.value}</span>
                          <div className="source-bar"><div style={{ width: `${Math.max(4, (item.count / sourceMax) * 100)}%` }} /></div>
                          <strong>{item.count}</strong>
                        </div>
                      ))}
                      {displaySources.length === 0 && <div className="hotspot-result-empty">暂无来源分布数据。</div>}
                    </div>
                  </section>
                </div>

                <section className="hotspot-result-block hotspot-paper-section">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="panel-title">
                      <BookOpen size={16} />
                      代表论文
                    </div>
                    <span className="text-xs text-ink/45">展示 {Math.min(8, reportPapers.length)} / {reportPapers.length}</span>
                  </div>
                  {hotspotEvidenceStatus === "loading" ? (
                    <div className="hotspot-paper-loading" aria-label="正在加载代表论文">
                      {[0, 1, 2, 3].map((item) => <span key={item} />)}
                    </div>
                  ) : (
                    <div className="hotspot-paper-list">
                      {reportPapers.slice(0, 8).map((paper, index) => (
                        <article key={paper.id} className="hotspot-paper-result">
                          <span>{String(index + 1).padStart(2, "0")}</span>
                          <div>
                            <div className="text-sm font-medium leading-6 text-ink">{paper.title}</div>
                            <div className="mt-1 text-xs text-ink/40">{paper.source} · {paper.year ?? "未知年份"} · {paper.field}</div>
                            <p className="mt-2 line-clamp-2 text-sm leading-6 text-ink/55">{paper.abstract}</p>
                            <BrowsePaperReading list={`hotspot-representatives-${selected.id}`} paperId={paper.id} title={paper.title} />
                          </div>
                        </article>
                      ))}
                      {reportPapers.length === 0 && <div className="hotspot-result-empty">暂无可验证的持久化代表论文，请先在流水线中重新运行热点聚类。</div>}
                    </div>
                  )}
                </section>

                <section className="hotspot-report-generator">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="panel-title">
                        <FlaskConical size={16} />
                        生成热点报告
                      </div>
                      <p className="mt-2 text-sm leading-6 text-ink/50">{reportModeHint}</p>
                    </div>
                    <div className="hotspot-report-mode-switch" role="group" aria-label="热点报告模式">
                      <button type="button" className={reportMode === "offline" ? "active" : ""} onClick={() => setReportMode("offline")}>离线证据</button>
                      <button type="button" className={reportMode === "simple" ? "active" : ""} onClick={() => setReportMode("simple")}>AI 简版</button>
                      <button type="button" className={reportMode === "deep" ? "active" : ""} onClick={() => setReportMode("deep")}>AI 深版</button>
                    </div>
                  </div>

                  {reportMode !== "offline" && (
                    <>
                      <div className="hotspot-workload-line">预估 {workload.words} 字 · {workload.tokens} tokens · {workload.minutes} 分钟</div>
                      <FoldSection title="AI 报告参数" compact>
                        <ReportOptionsPanel options={reportOptions} onChange={setReportOptions} />
                      </FoldSection>
                    </>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button className="primary-action h-10 gap-2" onClick={() => void generateSelectedHotspotReport()} disabled={Boolean(busy) || !reportModeReady}>
                      {reportGenerationBusy ? <Loader2 className="animate-spin" size={15} /> : <Sparkles size={15} />}
                      生成报告
                    </button>
                    {activeAiTaskKey && (
                      <button className="secondary-action h-10 gap-2" onClick={() => void cancelActiveAiReport()}>
                        <Square size={14} />取消 AI 任务
                      </button>
                    )}
                  </div>
                </section>
              </div>
            </main>

            {editorOpen && <button type="button" className="report-tools-backdrop" aria-label="关闭热点编辑" onClick={() => setEditorOpen(false)} />}
            {editorOpen && (
              <aside className="report-tools-drawer hotspot-editor-drawer" aria-label="编辑热点">
                <div className="report-tools-header">
                  <div>
                    <div className="panel-title">
                      <Edit3 size={16} />
                      编辑热点
                    </div>
                    <p>修订热点标题、学科、摘要与关键词</p>
                  </div>
                  <button type="button" onClick={() => setEditorOpen(false)} aria-label="关闭热点编辑"><X size={17} /></button>
                </div>
                <div className="report-tools-content">
                  <div className="grid gap-3">
                    <label className="field-label">标题<input className="field-control h-10 px-3" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
                    <label className="field-label">学科<input className="field-control h-10 px-3" value={draft.field} onChange={(event) => setDraft({ ...draft, field: event.target.value })} /></label>
                    <label className="field-label">摘要<textarea className="field-control min-h-[150px] p-3" value={draft.summary} onChange={(event) => setDraft({ ...draft, summary: event.target.value })} /></label>
                    <label className="field-label">关键词（逗号分隔）<input className="field-control h-10 px-3" value={draft.keywords.join(", ")} onChange={(event) => setDraft({ ...draft, keywords: event.target.value.split(/[,，]/).map((item) => item.trim()).filter(Boolean) })} /></label>
                    <button className="primary-action h-10 gap-2" onClick={() => void saveDraft()}>
                      <Save size={15} />
                      保存热点
                    </button>
                  </div>
                </div>
              </aside>
            )}
          </div>
        ) : (
          <div className="p-5"><EmptyState title="暂无热点" description={hotspots.length === 0 ? "运行热点聚类 worker 后可查看真实聚类结果。" : "当前筛选条件下没有匹配的热点。"} /></div>
        )}
      </section>
    </div>
  );
}

function ReportLibrary({ reports, papers, settings, activeProject, libraryKey, literature, focus, onFocusRestored, onReturnToReview, onOpenEvidence, onOpenComparison, onOpenSnapshot, onOverviewQuestion, onQuestionDocument, onReviewQuestionMaterial, onQuestionSearch, onOpenWatch, onRefresh, onNotice }: {
  reports: ResearchReport[]; papers: Paper[]; settings: AiSettings | null; activeProject: Project | null;
  onOpenSnapshot: (focus: SnapshotViewFocus) => void;
  literature: ProjectLiteratureState; libraryKey: string;
  onOverviewQuestion: (id: string) => void;
  onQuestionDocument: (target: ReportQuestionDocument) => void;
  onReviewQuestionMaterial: ReviewQuestionMaterial; onQuestionSearch: OpenQuestionSearch;
  onOpenWatch: (id: string) => void;
  focus: LiteratureReportFocus | null;
  onFocusRestored: (focus: LiteratureReportFocus) => void;
  onReturnToReview: (visit: VersionReviewVisit) => void;
  onOpenEvidence: (item: ComparisonEvidence & { title: string }, reportId: string, origin: string, referenceIndex: number) => void;
  onOpenComparison: (comparisonId: string, origin?: string) => void;
  onRefresh: () => Promise<void>; onNotice: AppNoticeHandler;
}) {
  const comparisons = literature.data?.comparisons;
  const [questionSource, setQuestionSource] = useState<{ reportId: string; line: number; excerpt: string; question?: string }>();
  const [selectedId, setSelectedId] = useState(focus?.reportId || reports[0]?.id || "");
  const reportPane = useRef<HTMLElement>(null);
  const [openAbstract, setOpenAbstract] = useState<{ reportId: string; index: number }>();
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<ResearchReport["mode"] | "all">("all");
  const [sort, setSort] = useState<"newest" | "oldest" | "topic">("newest");
  const [busy, setBusy] = useState(false);
  const [sectionRequest, setSectionRequest] = useState<{ reportId: string; offset?: number }>();
  const [selectedPapers, setSelectedPapers] = useState<Paper[]>([]);
  const [missingPaperIds, setMissingPaperIds] = useState<string[]>([]);
  const [referenceVersions, setReferenceVersions] = useState<{
    reportId: string; statuses: Record<string, "current" | "newer" | "missing" | "unknown">;
  } | null>(null);
  const [bindingLoading, setBindingLoading] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const filteredReports = useMemo(() => {
    const value = query.trim().toLowerCase();
    const rows = reports.filter((report) => {
      const matchesText = !value || `${report.topic} ${report.discipline} ${reportBodyWithAnswers(report)}`.toLowerCase().includes(value);
      const matchesMode = mode === "all" || report.mode === mode;
      return matchesText && matchesMode;
    });
    return rows.sort((a, b) => sort === "topic" ? a.topic.localeCompare(b.topic) : sort === "oldest" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt));
  }, [mode, query, reports, sort]);
  const selected = filteredReports.find((report) => report.id === selectedId) ?? filteredReports[0] ?? reports[0];
  function selectReportVersion(id: string) {
    if (!filteredReports.some((report) => report.id === id)) { setQuery(""); setMode("all"); }
    setSelectedId(id);
  }
  const canUseEvidence = Boolean(selected && !bindingLoading && selectedPapers.length > 0 && missingPaperIds.length === 0);
  const bodyPapers = useMemo(() => {
    if (!selected?.questionAppendix) return selectedPapers;
    const ids = new Set(selected.questionAppendix.bodyPaperIds);
    return selectedPapers.filter((paper) => ids.has(paper.id));
  }, [selected, selectedPapers]);
  const audit = useMemo<ReportAudit | null>(() => (selected ? selected.auditSnapshot ?? auditReport(selected.content, bodyPapers) : null), [selected, bodyPapers]);
  const formalExportAllowed = selected?.reviewStatus === "approved";
  const evidenceProfile = useMemo(() => (selected ? selected.evidenceProfile ?? buildReportEvidenceProfile(selectedPapers) : null), [selected, selectedPapers]);
  const selectedModeLabel = selected ? ({ simple: "简版", deep: "深版", revised: "修订版" } as Record<ResearchReport["mode"], string>)[selected.mode] : "";
  const boundPaperIdCount = selected ? new Set(selected.paperIds ?? []).size : 0;
  const literatureComparison = selected?.literatureComparison;
  const showAbstract = (index: number) => { if (selected) setOpenAbstract({ reportId: selected.id, index }); };
  const citationCheck = useMemo(() => selected && reportCitationAudit(selected, selectedPapers), [selected, selectedPapers]);
  const canExportCitedPapers = citationCheck?.citedOnly
    ? !bindingLoading && citationCheck.citedPaperIds.length > 0 && !citationCheck.invalid && !citationCheck.missingPapers.length
    : canUseEvidence;

  useLayoutEffect(() => {
    if (!focus?.origin || focus.reportId !== selected?.id) return;
    const trigger = reportPane.current?.querySelector<HTMLButtonElement>(`[data-report-origin="${CSS.escape(focus.origin)}"]`)
      ?? reportPane.current?.querySelector<HTMLButtonElement>(`[data-report-origin="${focus.origin.startsWith("abstract-") ? "abstract-source" : "source"}-${focus.referenceIndex}"]`);
    if (!trigger) return;
    for (let parent = trigger.parentElement; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    }
    trigger.focus({ preventScroll: true });
    trigger.scrollIntoView({ block: "center", behavior: "instant" });
    if (trigger.dataset.reportOrigin?.startsWith("revise-")) trigger.click();
    onFocusRestored(focus);
  }, [focus, selected?.id, comparisons, onFocusRestored]);

  useEffect(() => {
    if (!selected || !literatureComparison || !activeProject || !settings || !isDesktopRuntime()) return;
    let cancelled = false;
    const paperIds = [...new Set(literatureComparison.references.map((item) => item.paperId))];
    const statuses: Record<string, "current" | "newer" | "missing" | "unknown"> = {};
    void Promise.all(paperIds.map(async (paperId) => {
      const items = literatureComparison.references.filter((item) => item.paperId === paperId);
      try {
        const snapshot = await getPaperDocumentSnapshot({ databaseDir: settings.databaseDir, projectId: activeProject.id, paperId });
        for (const item of items) {
          const version = snapshot.versions.find((entry) => entry.id === item.anchor.documentVersionId && entry.sha256 === item.anchor.documentSha256);
          statuses[item.id] = !version ? "missing" : snapshot.versions.some((other) =>
            other.role !== "supplement" && other.createdAtMs > version.createdAtMs) ? "newer" : "current";
        }
      } catch {
        for (const item of items) statuses[item.id] = "unknown";
      }
    })).then(() => { if (!cancelled) setReferenceVersions({ reportId: selected.id, statuses }); });
    return () => { cancelled = true; };
  }, [activeProject, literatureComparison, selected, settings]);

  useEffect(() => {
    if (!filteredReports.some((report) => report.id === selectedId)) setSelectedId(filteredReports[0]?.id ?? "");
  }, [filteredReports, selectedId]);

  useEffect(() => {
    setExportMenuOpen(false);
  }, [selected?.id]);

  useEffect(() => {
    if (!exportMenuOpen && !toolsOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setExportMenuOpen(false);
      setToolsOpen(false);
    }
    function handlePointerDown(event: MouseEvent) {
      if (exportMenuOpen && exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setExportMenuOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [exportMenuOpen, toolsOpen]);

  useEffect(() => {
    let cancelled = false;
    async function loadBoundPapers() {
      if (!selected) {
        setSelectedPapers([]);
        setMissingPaperIds([]);
        setBindingLoading(false);
        return;
      }
      const paperIds = Array.from(new Set(selected.paperIds ?? []));
      if (paperIds.length === 0) {
        setSelectedPapers([]);
        setMissingPaperIds([]);
        setBindingLoading(false);
        return;
      }

      setBindingLoading(true);
      try {
        const rows = settings && activeProject
          ? await getPapersByIds(settings.databaseDir, activeProject.id, paperIds)
          : papers.filter((paper) => paperIds.includes(paper.id));
        if (cancelled) return;
        const byId = new Map(rows.map((paper) => [paper.id, paper]));
        setSelectedPapers(paperIds.flatMap((id) => byId.has(id) ? [byId.get(id)!] : []));
        setMissingPaperIds(paperIds.filter((id) => !byId.has(id)));
      } catch (error) {
        if (cancelled) return;
        setSelectedPapers([]);
        setMissingPaperIds(paperIds);
        onNotice(error instanceof Error ? error.message : "报告绑定文献加载失败。", "error");
      } finally {
        if (!cancelled) setBindingLoading(false);
      }
    }

    void loadBoundPapers();
    return () => {
      cancelled = true;
    };
  }, [activeProject, onNotice, papers, selected, settings]);

  async function exportSelected(format: "md" | "html" | "ris" | "bib" | "docx" | "pdf" | "print", handoutHtml?: string) {
    if (!selected) return;
    if (!formalExportAllowed) {
      onNotice("该报告仍是待复核草稿，人工确认或修订后才能正式导出。");
      return;
    }
    const bibliography = format === "ris" || format === "bib";
    if (format !== "md" && !(bibliography ? canExportCitedPapers : canUseEvidence)) {
      onNotice("请先恢复报告绑定文献，再导出证据报告或题录。");
      return;
    }
    if (format === "print") {
      try { await (await import("./lib/reportDocuments")).printReportPdf(selected, selectedPapers); }
      catch (error) { onNotice(error instanceof Error ? error.message : String(error), "error"); }
      return;
    }
    try {
      const dir = settings?.exportDir || await chooseExportDirectory("选择报告导出目录");
      if (!dir) return;
      const revision = selected.literatureComparison || selected.questionAppendix || selected.parentReportId || selected.snapshotComparison ? `_${selected.id.slice(-12)}` : "";
      const variant = handoutHtml ? `_一页组会_${Date.now()}` : "";
      const fileName = `${selected.topic}_${selected.mode}_${selected.createdAt.slice(0, 10)}${revision}${variant}.${format}`.replace(/[\\/:*?"<>|]/g, "_");
      const path = `${dir}\\${fileName}`;
      if (format === "docx") await writeReportDocx(path, (await import("./lib/reportDocuments")).reportToDocx(selected, selectedPapers));
      else if (format === "pdf") await writeReportPdf(path, handoutHtml ?? (await import("./lib/reportDocuments")).reportPrintHtml(selected, selectedPapers));
      else await writeTextFile(path, format === "html" ? reportToHtml(selected, selectedPapers)
        : format === "md" ? reportBodyWithAnswers(selected) : literatureBibliography(citationCheck?.citedOnly
          ? citationCheck.citedPaperIds.flatMap((id) => selectedPapers.filter((p) => p.id === id)) : selectedPapers, format));
      onNotice(handoutHtml ? `一页组会简报已保存到 ${path}` :
        `${({ html: "HTML 报告", md: "Markdown 报告", ris: "RIS 题录", bib: "BibTeX 题录", docx: "Word 文稿", pdf: "PDF 报告" })[format]}已导出。`);
    } catch (failure) {
      onNotice(failure instanceof Error ? failure.message : String(failure), "error");
    }
  }

  async function approveSelectedReport() {
    if (!selected) return;
    await approveReport(selected.id, "local-user");
    await onRefresh();
    onNotice("已人工确认报告，可进行正式导出。");
  }

  function editSection(offset?: number) {
    if (!selected) return;
    setToolsOpen(false);
    setSectionRequest({ reportId: selected.id, offset });
  }

  async function importHistoryReports() {
    setBusy(true);
    try {
      const rows = await readMarkdownExports();
      const count = await importMarkdownReports(rows);
      await onRefresh();
      onNotice(`历史 Markdown 报告导入完成：新增 ${count} 份。`);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "历史报告导入失败。", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="split-workspace report-library-workspace">
      <aside className="list-panel report-list-panel">
        <div className="flex items-center justify-between gap-3 px-4 pt-4">
          <div className="panel-title">
            <FileText size={17} />
            报告库
          </div>
          <span className="text-xs text-ink/45">{filteredReports.length} 份</span>
        </div>
        <div className="space-y-2 p-3">
          {activeProject && <ReportWritingDrafts key={libraryKey} state={literature} onOpen={onOpenComparison} />}
          <input className="field-control h-10 w-full px-3 text-sm" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索主题、学科、正文" />
          <div className="grid grid-cols-2 gap-2">
            <SelectControl className="h-10 text-sm" value={mode} options={[{ value: "all", label: "全部类型" }, { value: "simple", label: "简版" }, { value: "deep", label: "深版" }, { value: "revised", label: "修订版" }]} onChange={(value) => setMode(value as ResearchReport["mode"] | "all")} />
            <SelectControl className="h-10 text-sm" value={sort} options={[{ value: "newest", label: "最新" }, { value: "oldest", label: "最早" }, { value: "topic", label: "主题" }]} onChange={(value) => setSort(value as "newest" | "oldest" | "topic")} />
          </div>
          <FoldSection title="更多操作" compact>
            <button className="secondary-action h-9 w-full gap-2" onClick={() => void importHistoryReports()} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" size={15} /> : <FileUp size={15} />}
              导入历史 Markdown
            </button>
          </FoldSection>
        </div>
        <div className="space-y-2 px-3 pb-4">
          {filteredReports.map((report) => (
            <button key={report.id} data-report-id={report.id} aria-current={selected?.id === report.id ? "true" : undefined}
              className={`hotspot-row ${selected?.id === report.id ? "hotspot-row-active" : ""}`} onClick={() => setSelectedId(report.id)}>
              <span>{report.topic}</span>
              <small>{report.mode === "simple" ? "简版" : report.mode === "deep" ? "深版" : "修订版"} | {report.reviewStatus === "approved" ? "已批准" : "待复核"} | {formatDateTime(report.createdAt)}
                {!!report.questionAppendix?.answers.length && ` · 会后补查 ${report.questionAppendix.answers.length} 项`}</small>
            </button>
          ))}
          {filteredReports.length === 0 && <div className="px-2 py-8 text-center text-sm text-ink/45">没有匹配的报告。</div>}
        </div>
      </aside>

      <section className="detail-panel report-detail-panel">
        {selected ? (
          <div className={`report-detail-shell ${toolsOpen ? "report-tools-active" : ""}`}>
            <main className="report-reader-pane" ref={reportPane}>
              <div className="report-reader-inner">
                <div className="report-reader-header">
                  <div className="min-w-0">
                    <p className="eyebrow">{selected.discipline} / {selectedModeLabel}</p>
                    <h1>{selected.topic}</h1>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button className={`secondary-action h-10 gap-2 ${toolsOpen ? "border-cyan/35 text-cyan" : ""}`} onClick={() => setToolsOpen((value) => !value)} aria-expanded={toolsOpen}>
                      <Settings size={15} />
                      报告工具
                    </button>
                    <div className="report-export-control" ref={exportMenuRef}>
                      <button className="primary-action h-10 gap-2" disabled={!formalExportAllowed} onClick={() => setExportMenuOpen((value) => !value)} aria-expanded={exportMenuOpen} aria-haspopup="menu" title={formalExportAllowed ? "导出正式报告" : "待复核草稿禁止正式导出"}>
                        <Download size={15} />
                        导出报告
                        <ChevronDown className={exportMenuOpen ? "rotate-180 transition" : "transition"} size={14} />
                      </button>
                      {exportMenuOpen && (
                        <div className="report-export-menu" role="menu">
                          <button type="button" role="menuitem" disabled={!canUseEvidence} onClick={() => { setExportMenuOpen(false); void exportSelected("docx"); }}>
                            <FileText size={15} /><span><strong>Word 文稿</strong><small>可编辑，引用与出处双向跳转</small></span></button>
                          {isDesktopRuntime() && <button type="button" role="menuitem" disabled={!canUseEvidence} onClick={() => { setExportMenuOpen(false); void exportSelected("pdf"); }}>
                            <FileText size={15} /><span><strong>PDF 证据报告</strong><small>保存到报告导出目录</small></span></button>}
                          <button type="button" role="menuitem" disabled={!canUseEvidence} onClick={() => { setExportMenuOpen(false); void exportSelected("print"); }}>
                            <FileText size={15} /><span><strong>打印或另存 PDF</strong><small>在系统打印窗口选择 PDF</small></span></button>
                          <button type="button" role="menuitem" onClick={() => { setExportMenuOpen(false); void exportSelected("md"); }}>
                            <FileText size={15} />
                            <span><strong>Markdown 原文</strong><small>保留当前报告内容</small></span>
                          </button>
                          <button type="button" role="menuitem" disabled={!canUseEvidence} onClick={() => { setExportMenuOpen(false); void exportSelected("html"); }}>
                            <FileCode2 size={15} />
                            <span><strong>HTML 证据报告</strong><small>{canUseEvidence ? "包含完整绑定证据" : "需要完整绑定文献"}</small></span>
                          </button>
                          <button type="button" role="menuitem" disabled={!canExportCitedPapers} onClick={() => { setExportMenuOpen(false); void exportSelected("ris"); }}>
                            <FileText size={15} /><span><strong>RIS 题录</strong><small>{citationCheck?.citedOnly ? "仅导出实际引用" : "导出报告绑定文献"}</small></span>
                          </button>
                          <button type="button" role="menuitem" disabled={!canExportCitedPapers} onClick={() => { setExportMenuOpen(false); void exportSelected("bib"); }}>
                            <FileText size={15} /><span><strong>BibTeX 题录</strong><small>{citationCheck?.citedOnly ? "仅导出实际引用" : "导出报告绑定文献"}</small></span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="report-status-line">
                  <span>{formatDateTime(selected.createdAt)}</span>
                  {literatureComparison ? <span>{comparisonOutputLabel(selected)} · {literatureComparison.references.length} 条页级依据
                    {!!literatureComparison.abstractReferences?.length && ` · ${literatureComparison.abstractReferences.length} 条摘要依据`}</span> : <>
                    <span>覆盖率 <strong>{Math.round(selected.metrics.citationCoverage * 100)}%</strong></span>
                    <span>引用准确率 <strong>{Math.round(selected.metrics.citationAccuracy * 100)}%</strong></span>
                    <span>一致性 <strong>{Math.round(selected.metrics.consistencyScore * 100)}%</strong></span>
                  </>}
                  <span className={canUseEvidence ? "text-cyan/80" : "text-amber/80"}>
                    {bindingLoading ? "正在加载绑定文献" : canUseEvidence ? `已绑定 ${selectedPapers.length} 篇文献` : boundPaperIdCount === 0 ? "未绑定证据文献" : "绑定文献不完整"}
                  </span>
                </div>

                {(bindingLoading || !canUseEvidence) && (
                  <div className="report-binding-alert">
                    <div className="flex items-center gap-2 font-medium text-ink">
                      {bindingLoading ? <Loader2 className="animate-spin" size={15} /> : <AlertTriangle size={15} />}
                      {bindingLoading ? "正在从 SQLite 加载绑定文献..." : boundPaperIdCount === 0 ? "报告未绑定证据文献" : "报告绑定文献不完整"}
                    </div>
                    {!bindingLoading && (
                      <div className="mt-2">
                        {boundPaperIdCount === 0 ? "该报告没有可加载的文献 ID。" : `已加载 ${selectedPapers.length} 篇，缺失 ${missingPaperIds.length} 篇。`}Markdown 原文仍可导出，HTML 证据导出和 AI 重写已禁用。
                        {missingPaperIds.length > 0 && <div className="mt-1 break-all text-xs text-ink/45">缺失 ID：{missingPaperIds.slice(0, 8).join("、")}{missingPaperIds.length > 8 ? " ..." : ""}</div>}
                      </div>
                    )}
                  </div>
                )}

                {literatureComparison && comparisonOutputLabel(selected) === "组会简报" && isDesktopRuntime() &&
                  <MeetingHandout key={`handout-${selected.id}`} report={selected} ready={formalExportAllowed && canUseEvidence}
                    onExport={html => exportSelected("pdf", html)} />}
                {!!selected.snapshotComparison?.members.length && <details className="space-y-2 border-t border-line/40 py-2">
                  <summary>回看快照中的论文变化（{selected.snapshotComparison.members.length} 篇）</summary>
                  {selected.snapshotComparison.members.map((member, index) =>
                    <button key={member.memberId} type="button" className="secondary-action mr-2"
                      data-report-origin={`snapshot-member-${member.memberId}`}
                      onClick={() => onOpenSnapshot({ reportId: selected.id, source: member })}>
                      [{index + 1}] {snapshotChangeLabel(member)} · {selectedPapers.find(p => p.id === member.memberId)?.title || member.memberId}
                    </button>)}
                </details>}
                {!literatureComparison && activeProject && <NumberedReportEditor key={`edit-${selected.id}`} report={selected}
                  papers={bodyPapers} loading={bindingLoading} settings={settings} projectId={activeProject.id} libraryKey={libraryKey}
                  request={sectionRequest?.reportId === selected.id ? sectionRequest : undefined} refresh={onRefresh}
                  onSaved={id => {
                    setSectionRequest(undefined); selectReportVersion(id);
                    onNotice("已保存修订版，可在「与上一版的差异」核对修改。");
                  }} />}
                {literatureComparison ? <ComparisonReportContent report={selected} onOpenAbstract={showAbstract}
                  source={comparisons?.find((item) => item.id === literatureComparison.comparisonId)}
                  onOpen={(index, origin) => onOpenEvidence(literatureComparison.references[index], selected.id, origin, index)} />
                  : <NumberedReportContent key={selected.id} report={selected} papers={selectedPapers} loading={bindingLoading}
                      onEdit={activeProject ? editSection : undefined}
                      onQuestion={literature.data ? (line, excerpt) => setQuestionSource({ reportId: selected.id, line, excerpt }) : undefined} />}
                {literatureComparison && <ReportAbstractViewer excerpt={openAbstract?.reportId === selected.id
                  ? literatureComparison.abstractReferences?.[openAbstract.index] : undefined} onClose={() => setOpenAbstract(undefined)} />}
                <ReportQuestionAppendix key={`appendix-${selected.id}`} report={selected} reports={reports} questions={literature.data?.reportQuestions}
                  libraryKey={libraryKey} projectId={activeProject?.id} databaseDir={settings?.databaseDir}
                  onOpen={(ref, origin, index) => onOpenEvidence(ref, selected.id, origin, index)}
                  onRefresh={onRefresh} onSelect={selectReportVersion} />
                {literatureComparison && <ReportMeasurementRevision key={`measurements-${selected.id}`} report={selected}
                  table={comparisons?.find((table) => table.id === literatureComparison.comparisonId)}
                  refresh={onRefresh} onSelect={selectReportVersion} />}
                {citationCheck && <details className="space-y-2 border-t border-line/40 py-2"><summary>校对正文引用与题录</summary>
                  {citationCheck.citedOnly ? <><p>{citationCheck.verifiedOffsets ? `正文 ${citationCheck.links.length} 处页级引用${citationCheck.abstractLinks.length ? ` · ${citationCheck.abstractLinks.length} 处摘要引用` : ""}` : literatureComparison
                    ? "旧版正文未记录引用位置" : `正文 ${citationCheck.numberedCount} 个引文编号`}{selected.questionAppendix &&
                    ` · 补查依据 ${citationCheck.appendixCount} 处`} · 可核实题录 {citationCheck.citedPaperIds.length} 篇</p>
                    {citationCheck.invalid > 0 && <p role="alert">{citationCheck.invalid} 处引用的位置或编号与保存的原文记录不符。</p>}
                    {citationCheck.missingPapers.length > 0 && !bindingLoading && <p>当前论文库缺少 {citationCheck.missingPapers.length} 篇被引论文的题录。</p>}
                    {citationCheck.unused.map(({ ref, index }) => <p key={index}>文末依据 {index + 1} · {ref.title} · 正文尚未引用</p>)}
                  </> : <p>这份历史报告未保存正文引用位置，可从文末逐份核对原文。</p>}
                </details>}
                {focus?.reviewVisit && focus.reportId === selected.id && <button type="button" className="secondary-action"
                  onClick={() => onReturnToReview(focus.reviewVisit!)}>返回这条新版复核</button>}
                {selected.parentReportId && <ReportRevisionChanges key={`diff-${selected.id}`} report={selected}
                  previous={reports.find((r) => r.id === selected.parentReportId)} onPrevious={selectReportVersion}
                  review={focus?.reportId === selected.id && focus.reviewVisit ? literature.data?.versionEvidenceReviews?.[focus.reviewVisit.key] : undefined}
                  returnOrigin={focus?.reportId === selected.id ? focus.origin : undefined}
                  restoreOpen={focus?.reportId === selected.id && (Boolean(focus.reviewVisit) || !!focus.origin?.startsWith("revision-source-"))}
                  onOpenSource={(item, origin, index) => onOpenEvidence(item, selected.id, origin, index)} />}
                {literatureComparison && <ComparisonReportRevision key={selected.id} report={selected} onOpenAbstract={showAbstract}
                  databaseDir={settings?.databaseDir} drafts={literature.drafts} comparison={comparisons?.find((table) => table.id === literatureComparison.comparisonId)}
                  onReproductionEvidence={(paperId, field) => onOpenComparison(literatureComparison.comparisonId,
                    reproductionEvidenceOrigin(literatureComparison.comparisonId, paperId, field))}
                  onComparisonCell={(paperId, field) => onOpenComparison(literatureComparison.comparisonId, JSON.stringify([literatureComparison.comparisonId, paperId, field]))}
                  onJudgmentSource={(field) => onOpenComparison(literatureComparison.comparisonId, judgmentOrigin(literatureComparison.comparisonId, field))}
                  onWritingSource={(sectionId, paragraphId) => onOpenComparison(literatureComparison.comparisonId, writingOrigin(literatureComparison.comparisonId, sectionId, paragraphId))}
                  onGapSource={(gapId) => onOpenComparison(literatureComparison.comparisonId, proposalGapOrigin(literatureComparison.comparisonId, gapId))}
                  onQuestion={literature.data ? (line, excerpt, question) => setQuestionSource({ reportId: selected.id, line, excerpt, question }) : undefined}
                  refresh={onRefresh} onRevision={selectReportVersion} onOpen={(index, origin) => onOpenEvidence(literatureComparison.references[index], selected.id, origin, index)} />}
                <ReportQuestionsPanel key={`questions-${selected.id}`} report={selected} state={literature}
                  library={settings && activeProject ? { databaseDir: settings.databaseDir, projectId: activeProject.id } : undefined}
                  onOpenComparison={onOpenComparison}
                  onReviewMaterial={onReviewQuestionMaterial} onSearch={onQuestionSearch} onOpenWatch={onOpenWatch}
                  source={questionSource?.reportId === selected.id ? questionSource : undefined} onWholeReport={() => setQuestionSource(undefined)}
                  onOverview={onOverviewQuestion} onDocument={onQuestionDocument} />
                {literatureComparison && <section className="space-y-2" aria-label="简报原文依据">
                  <h2 className="panel-title">核对原文</h2>
                  {literatureComparison.references.map((item, index) => {
                    const status = referenceVersions?.reportId === selected.id ? referenceVersions.statuses[item.id] : undefined;
                    return <div className="flex flex-wrap items-center gap-2" key={item.id}>
                      <button className="secondary-action" data-report-origin={`source-${index}`}
                        onClick={() => onOpenEvidence(item, selected.id, `source-${index}`, index)}>
                        〔{index + 1}〕{tableEvidencePrefix(item)}{item.title} · 第 {item.anchor.pageLabel || item.anchor.pageIndex + 1} 页
                      </button>
                      {status === "newer" && <span className="text-amber/80">已有较新文件版本，待复核</span>}
                      {status === "missing" && <span className="text-amber/80">原引用版本缺失或指纹不同</span>}
                      {status === "unknown" && <span className="text-amber/80">暂时无法核对原引用版本</span>}
                    </div>;
                  })}
                  {literatureComparison.abstractReferences?.map((ref, i) => <div key={`abstract-${i}`}>
                    <button type="button" className="secondary-action" data-report-origin={`abstract-source-${i}`} onClick={() => showAbstract(i)}>
                      〔摘{i+1}〕{ref.title} · 题录摘要</button></div>)}
                  <button className="secondary-action" onClick={() => onOpenComparison(literatureComparison.comparisonId)}>返回比较表</button>
                </section>}
              </div>
            </main>

            {toolsOpen && <button type="button" className="report-tools-backdrop" aria-label="关闭报告工具" onClick={() => setToolsOpen(false)} />}
            {toolsOpen && (
              <aside className="report-tools-drawer" aria-label="报告工具">
                <div className="report-tools-header">
                  <div>
                    <div className="panel-title">
                      <Settings size={16} />
                      报告工具
                    </div>
                    <p>证据、审计与指定章节修订</p>
                  </div>
                  <button type="button" onClick={() => setToolsOpen(false)} aria-label="关闭报告工具"><X size={17} /></button>
                </div>

                <div className="report-tools-content">
                  <FoldSection title="绑定文献与证据概览" defaultOpen flush>
                    <div className={`report-binding-summary ${canUseEvidence ? "report-binding-ready" : "report-binding-warning"}`}>
                      {bindingLoading ? "正在读取绑定文献" : canUseEvidence ? `绑定完整，已读取 ${selectedPapers.length} 篇文献` : boundPaperIdCount === 0 ? "当前报告未绑定证据文献" : `已读取 ${selectedPapers.length} 篇，缺失 ${missingPaperIds.length} 篇`}
                    </div>
                    {evidenceProfile && (
                      <>
                        <div className="report-tool-metrics">
                          <div><span>绑定文献</span><strong>{evidenceProfile.paperCount}</strong></div>
                          <div><span>年份范围</span><strong>{evidenceProfile.yearRange}</strong></div>
                          <div><span>代表证据</span><strong>{evidenceProfile.representativePaperIds.length}</strong></div>
                        </div>
                        <div className="report-tool-detail"><span>关联热点</span><p>{evidenceProfile.hotspot?.title ?? "未绑定热点"}</p></div>
                        <div className="report-tool-detail"><span>来源分布</span><p>{evidenceProfile.sourceCounts.map((item) => `${item.value} ${item.count}`).join(" / ") || "暂无"}</p></div>
                        <div className="report-tool-detail"><span>领域分布</span><p>{evidenceProfile.fieldCounts.map((item) => `${item.value} ${item.count}`).join(" / ") || "暂无"}</p></div>
                        <div className="report-tool-detail"><span>关键词网络</span><p>{evidenceProfile.keywordHighlights.slice(0, 10).join("、") || "暂无"}</p></div>
                      </>
                    )}
                  </FoldSection>

                  <FoldSection title="可信度审计" compact>
                    {literatureComparison ? <div className="space-y-2">
                      <p>请核对每条原文的位置，并检查原文是否支持简报里的判断。</p>
                      {selected.reviewStatus !== "approved" && <button type="button" className="secondary-action"
                        onClick={() => void approveSelectedReport()}>人工确认并允许导出</button>}
                    </div> : audit && (
                      <>
                        <div className="report-tool-metrics report-audit-metrics">
                          <div><span>风险</span><strong>{audit.riskLevel}</strong></div>
                          <div><span>有效引用</span><strong>{audit.validCitationCount}</strong></div>
                          <div><span>无效引用</span><strong>{audit.invalidCitationCount}</strong></div>
                          <div><span>未覆盖文献</span><strong>{audit.uncitedPaperCount}</strong></div>
                        </div>
                        <p className="mt-3 text-sm leading-6 text-ink/55">{audit.coverageExplanation}</p>
                        <div className="report-audit-line">证据概览：{audit.evidenceProfilePresent ? "已写入" : "缺失"} · 缺失章节 {audit.missingRequiredSections.length}</div>
                        <div className="report-audit-line">复核状态：{selected.reviewStatus === "approved" ? `已批准${selected.reviewedBy ? ` · ${selected.reviewedBy}` : ""}` : "待人工复核，正式导出已锁定"}</div>
                        {audit.missingRequiredSections.length > 0 && <div className="report-tool-warning">缺少核心章节：{audit.missingRequiredSections.join("、")}。</div>}
                        {audit.unreferencedParagraphs.length > 0 && <div className="report-tool-warning">有 {audit.unreferencedParagraphs.length} 段可能缺少引用或证据支撑，建议人工确认。</div>}
                        {selected.reviewStatus !== "approved" && <button type="button" className="secondary-action mt-3 h-9 w-full" onClick={() => void approveSelectedReport()}>人工确认并允许导出</button>}
                      </>
                    )}
                  </FoldSection>

                  {!literatureComparison && activeProject && <button type="button" className="secondary-action"
                    onClick={() => editSection()}>修订章节或段落</button>}
                </div>
              </aside>
            )}
          </div>
        ) : (
          <div className="p-5"><EmptyState title="暂无报告" description="从文献工作台或热点库生成第一份报告。" /></div>
        )}
      </section>
    </div>
  );
}

function formatTaskDuration(durationMs: number) {
  if (durationMs < 1000) return `${durationMs} ms`;
  if (durationMs < 60_000) return `${(durationMs / 1000).toFixed(durationMs < 10_000 ? 1 : 0)} 秒`;
  const minutes = Math.floor(durationMs / 60_000);
  const seconds = Math.round((durationMs % 60_000) / 1000);
  return `${minutes} 分 ${seconds} 秒`;
}

function taskStageLabel(stage: TaskLog["stage"]) {
  const labels: Record<TaskLog["stage"], string> = {
    crawl: "文献采集",
    clean: "清洗去重",
    cluster: "热点建模",
    name: "热点命名",
    review: "AI 报告",
    translation: "文献翻译",
    "document-text": "文献解析与识别",
    export: "结果导出",
    backup: "数据备份",
    restore: "数据恢复",
    health: "健康检查",
  };
  return labels[stage];
}

function taskStatusLabel(status: TaskLog["status"]) {
  const labels: Record<TaskLog["status"], string> = {
    queued: "等待中",
    running: "进行中",
    paused: "已暂停",
    interrupted: "已中断",
    cancelled: "已取消",
    done: "已完成",
    failed: "失败",
  };
  return labels[status];
}

function taskErrorSummary(value: string) {
  const firstLine = value.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || value.trim();
  return firstLine.length > 360 ? `${firstLine.slice(0, 360)}…` : firstLine;
}

function PipelineView({
  translationTasks,
  trackingTasks,
  jobs,
  taskLogs,
  papers,
  hotspots,
  settings,
  activeProject,
  libraryMutationStatus,
  libraryStatus,
  v20Snapshot,
  modelingPreviewRuntime,
  galaxyBirthVisualState,
  onLoadCommittedGalaxyPayload,
  onOpenResultHotspot,
  onOpenResultPaper,
  onNavigate,
  onRefresh,
  onNotice,
  onSpatialStateChange,
}: {
  translationTasks?: ReactNode;
  trackingTasks?: ReactNode;
  jobs: PipelineJob[];
  taskLogs: TaskLog[];
  papers: Paper[];
  hotspots: Hotspot[];
  settings: AiSettings;
  activeProject: Project;
  libraryMutationStatus: LibraryMutationStatus | null;
  libraryStatus: PaperLibraryStatus | null;
  v20Snapshot: V20HotspotSnapshot | null;
  modelingPreviewRuntime: UseModelingPreviewRuntimeResult;
  galaxyBirthVisualState: GalaxyBirthVisualStateV1 | null;
  onLoadCommittedGalaxyPayload: (snapshotId: string) => Promise<App17GalaxyPayload>;
  onOpenResultHotspot: (hotspotId: string) => void;
  onOpenResultPaper: (paper: Paper, snapshotId: string) => void;
  onNavigate: (view: ActiveView) => void;
  onRefresh: () => Promise<void>;
  onNotice: AppNoticeHandler;
  onSpatialStateChange?: (state: SideraPipelineSpatialState) => void;
}) {
  const [busyStage, setBusyStage] = useState<string>("");
  const [semanticModeling, setSemanticModeling] = useState<SemanticModelingStatus | null>(null);
  const [birthMotionPaused, setBirthMotionPaused] = useState(false);
  const [birthObserverExpanded, setBirthObserverExpanded] = useState(false);
  const [birthObserverFramingMode, setBirthObserverFramingMode] = useState<"auto" | "global" | "primary">("auto");
  const [birthCameraFitNonce, setBirthCameraFitNonce] = useState(0);
  const [birthSkipNonce, setBirthSkipNonce] = useState(0);
  const [birthHandoffPayload, setBirthHandoffPayload] = useState<App17GalaxyPayload | null>(null);
  const [birthHandoffError, setBirthHandoffError] = useState("");
  const [birthHandoffLoading, setBirthHandoffLoading] = useState(false);
  const [birthHandoffRetryNonce, setBirthHandoffRetryNonce] = useState(0);
  const [birthCanvasDiagnostics, setBirthCanvasDiagnostics] = useState<GalaxyBirthObserverDiagnostics | null>(null);
  const [birthReviewFrameIndex, setBirthReviewFrameIndex] = useState(0);
  const [resultBrowserIntent, setResultBrowserIntent] = useState<"auto" | "open" | "observe">("auto");
  const birthHandoffTokenRef = useRef(0);
  const birthObserverRef = useRef<HTMLElement | null>(null);
  const birthExpandButtonRef = useRef<HTMLButtonElement | null>(null);
  const birthAutoExpandRef = useRef<GalaxyBirthAutoExpandState>(createGalaxyBirthAutoExpandState());
  const birthMountRef = useRef<{ runKey: string; mode: "live-run" | "hydrate-latest" } | null>(null);
  const semanticModelingRequest = useRef(0);
  const modelingPreview = modelingPreviewRuntime.snapshot;
  const modelingPreviewRecovered = modelingPreviewRuntime.recoveredFromBackend;
  const birthReviewEnabled = import.meta.env.DEV
    && typeof window !== "undefined"
    && new URLSearchParams(window.location.search).get("galaxy-birth-review") === "1";
  const birthReviewFrames = useMemo(
    () => birthReviewEnabled ? createGalaxyBirthDevelopmentReviewFrames() : [],
    [birthReviewEnabled],
  );
  const effectiveGalaxyBirthVisualState = galaxyBirthVisualState
    ?? (birthReviewEnabled ? birthReviewFrames[birthReviewFrameIndex] ?? birthReviewFrames[0] ?? null : null);
  const birthRunIdentity = effectiveGalaxyBirthVisualState
    ? galaxyBirthRunKey(effectiveGalaxyBirthVisualState.runKey)
    : "";
  // A query is not a playback reset. Only a newly mounted view without a local
  // start intent hydrates; subsequent runs in this mounted view play normally.
  if (birthRunIdentity && birthMountRef.current?.runKey !== birthRunIdentity) {
    birthMountRef.current = {
      runKey: birthRunIdentity,
      mode: birthReviewEnabled || birthAutoExpandRef.current.phase === "armed" || birthMountRef.current
        ? "live-run" : "hydrate-latest",
    };
  }
  const hotspotQuality = useMemo(() => buildHotspotQualitySummary(hotspots), [hotspots]);
  const paperCount = libraryStatus?.paperCount ?? papers.length;
  const modeledHotspotCount = hotspots.filter((hotspot) => (
    hotspot.source === "worker"
    || (hotspot.source !== "seed" && Boolean(hotspot.analysis?.evidencePaperIds.length))
  )).length;
  const hasModeledHotspotResult = modeledHotspotCount > 0;
  const analysisProgress = useMemo(() => deriveAnalysisProgress({
    paperCount,
    hotspotCount: hotspots.length,
    jobs,
    snapshot: v20Snapshot,
    databaseKey: settings.databaseDir,
    executionSessionId: PIPELINE_EXECUTION_SESSION_ID,
    activeMutationKind: libraryMutationStatus?.operationKind,
  }), [hotspots.length, jobs, libraryMutationStatus?.operationKind, paperCount, settings.databaseDir, v20Snapshot]);
  const { cleanJob, clusterJob } = analysisProgress;
  const cleanState: PipelineStepState = analysisProgress.cleanState;
  const clusterState: PipelineStepState = analysisProgress.clusterState;
  const currentStepId: PipelineStepId = paperCount === 0
    ? "prepare"
    : cleanState !== "done"
      ? "clean"
      : clusterState !== "done"
        ? "cluster"
        : "result";
  const latestTaskLog = useMemo(
    () => taskLogs
      .filter((log) => log.stage === "clean" || log.stage === "cluster")
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0],
    [taskLogs],
  );
  const anyStageRunning = Boolean(busyStage) || cleanState === "running" || clusterState === "running";
  const resultSnapshotId = !birthReviewEnabled && v20Snapshot?.projectId === activeProject.id
    && analysisProgress.snapshotCurrent ? v20Snapshot.activeSnapshotId : "";
  const showResultBrowser = shouldShowGalaxyResultBrowser({
    intent: resultBrowserIntent, snapshotId: resultSnapshotId, stageRunning: anyStageRunning,
    terminalUncommitted: Boolean(effectiveGalaxyBirthVisualState?.terminal && !effectiveGalaxyBirthVisualState.handoffReady),
    liveRunKey: birthMountRef.current?.mode === "live-run" ? birthRunIdentity : undefined,
    settledRunKey: birthCanvasDiagnostics?.handoffState === "complete" ? birthCanvasDiagnostics.runKey : undefined,
  });
  const currentJob = currentStepId === "clean" ? cleanJob : currentStepId === "cluster" ? clusterJob : undefined;
  const currentState: PipelineStepState = currentStepId === "prepare"
    ? (paperCount > 0 ? "done" : "pending")
    : currentStepId === "clean"
      ? cleanState
      : currentStepId === "cluster"
        ? clusterState
        : (hasModeledHotspotResult ? "done" : "pending");

  useEffect(() => {
    if (!isDesktopRuntime() || (clusterState !== "running" && busyStage !== "cluster")) {
      setSemanticModeling(null);
      return;
    }
    let disposed = false;
    let timer = 0;
    const requestId = ++semanticModelingRequest.current;
    const refresh = async () => {
      try {
        const status = await getSemanticModelingStatus(settings.databaseDir, activeProject.id);
        if (!disposed && requestId === semanticModelingRequest.current) {
          setSemanticModeling(status ?? null);
        }
      } catch {
        // The cluster command remains the authority for final failures; polling is only progress UI.
      }
      if (!disposed) timer = window.setTimeout(() => void refresh(), 650);
    };
    void refresh();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [activeProject.id, busyStage, clusterState, settings.databaseDir]);

  const semanticStageLabel = semanticModeling
    ? ({
        preparing: "准备建模",
        "text-preparation": "准备论文文本",
        "cache-check": "检查 Embedding 缓存",
        embedding: semanticModeling.paused ? "Embedding 推理已暂停" : "分批生成 Embedding",
        projection: "计算语义三维投影",
        committing: "正在安全提交",
        complete: "语义快照已完成",
      } as Record<string, string>)[semanticModeling.stage] ?? semanticModeling.stage
    : "";
  const semanticProgress = semanticModeling
    ? (() => {
        const ratio = semanticModeling.total > 0
          ? Math.min(1, semanticModeling.processed / semanticModeling.total)
          : 0;
        if (semanticModeling.stage === "preparing") return 3;
        if (semanticModeling.stage === "text-preparation") return 7;
        if (semanticModeling.stage === "cache-check") return 10;
        if (semanticModeling.stage === "embedding") return Math.round(10 + ratio * 78);
        if (semanticModeling.stage === "projection") return 91;
        if (semanticModeling.stage === "committing") return 97;
        if (semanticModeling.stage === "complete") return 100;
        return Math.round(ratio * 90);
      })()
    : currentJob?.progress ?? 0;
  const modelingPreviewStatusLabel = modelingPreview
    ? ({
        running: "运行中",
        paused: "已暂停",
        committing: "提交中",
        committed: "已提交",
        cancelled: "已取消",
        failed: "失败",
        interrupted: "已中断",
      } as Record<string, string>)[modelingPreview.status] ?? modelingPreview.status
    : "";
  const modelingPreviewRecoveryLabel = ({
    subscribing: "正在连接",
    live: "实时事件",
    recovering: "正在恢复",
    recovered: "权威快照",
    error: "恢复受限",
    disposed: "未启用",
  } as Record<UseModelingPreviewRuntimeResult["recoveryState"], string>)[modelingPreviewRuntime.recoveryState];

  function dismissBirthObserver() {
    setBirthObserverExpanded(false);
    birthAutoExpandRef.current = dismissGalaxyBirthAutoExpand(
      birthAutoExpandRef.current,
      birthRunIdentity,
    );
  }

  function toggleBirthObserverExpanded() {
    if (birthObserverExpanded) {
      dismissBirthObserver();
      return;
    }
    setBirthObserverExpanded(true);
  }

  useEffect(() => {
    birthHandoffTokenRef.current += 1;
    setBirthMotionPaused(false);
    setBirthObserverFramingMode("auto");
    const autoExpand = observeGalaxyBirthRun(birthAutoExpandRef.current, birthRunIdentity);
    birthAutoExpandRef.current = autoExpand.state;
    if (autoExpand.shouldExpand) {
      setBirthObserverExpanded(true);
    } else if (autoExpand.shouldCollapse) {
      setBirthObserverExpanded(false);
    }
    setBirthHandoffPayload(null);
    setBirthHandoffError("");
    setBirthHandoffLoading(false);
    setBirthCanvasDiagnostics(null);
    setBirthSkipNonce(0);
  }, [birthRunIdentity]);

  useEffect(() => {
    if (!birthObserverExpanded) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    birthObserverRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      dismissBirthObserver();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      window.requestAnimationFrame(() => birthExpandButtonRef.current?.focus({ preventScroll: true }));
    };
  }, [birthObserverExpanded]);

  useEffect(() => {
    const snapshotId = effectiveGalaxyBirthVisualState?.snapshotId;
    if (showResultBrowser || birthReviewEnabled || !effectiveGalaxyBirthVisualState?.handoffReady || !snapshotId) return undefined;
    const token = birthHandoffTokenRef.current + 1;
    birthHandoffTokenRef.current = token;
    let disposed = false;
    setBirthHandoffLoading(true);
    setBirthHandoffError("");
    void onLoadCommittedGalaxyPayload(snapshotId).then((payload) => {
      if (disposed || birthHandoffTokenRef.current !== token) return;
      if (payload.snapshotId !== snapshotId) {
        throw new Error(`正式载荷快照不匹配：期望 ${snapshotId}，实际 ${payload.snapshotId ?? "缺失"}。`);
      }
      setBirthHandoffPayload(payload);
      setBirthHandoffLoading(false);
    }).catch((error) => {
      if (disposed || birthHandoffTokenRef.current !== token) return;
      setBirthHandoffPayload(null);
      setBirthHandoffLoading(false);
      setBirthHandoffError(error instanceof Error ? error.message : String(error));
    });
    return () => {
      disposed = true;
    };
  }, [showResultBrowser, birthHandoffRetryNonce, birthReviewEnabled, birthRunIdentity, effectiveGalaxyBirthVisualState?.handoffReady, effectiveGalaxyBirthVisualState?.snapshotId]);

  useEffect(() => {
    const active = clusterState === "running" || busyStage === "cluster";
    onSpatialStateChange?.({
      active,
      runId: clusterJob?.id,
      stage: semanticModeling?.stage ?? (active ? "cluster" : undefined),
      progress: active ? semanticProgress : clusterState === "done" ? 100 : 0,
      paused: Boolean(semanticModeling?.paused),
    });
  }, [
    busyStage,
    clusterJob?.id,
    clusterState,
    onSpatialStateChange,
    semanticModeling?.paused,
    semanticModeling?.stage,
    semanticProgress,
  ]);

  useEffect(() => () => {
    onSpatialStateChange?.({ active: false, progress: 0, paused: false });
  }, [onSpatialStateChange]);

  async function controlSemanticTask(action: "pause" | "resume" | "cancel") {
    try {
      const status = await controlSemanticModeling(settings.databaseDir, activeProject.id, action);
      setSemanticModeling(status);
      onNotice(
        action === "pause"
          ? "热点建模将在当前批次边界暂停。"
          : action === "resume"
            ? "热点建模已恢复。"
            : "热点建模将在安全边界取消。",
      );
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "无法控制当前热点建模任务。", "error");
    }
  }

  const stepStateLabels: Record<PipelineStepState, string> = {
    pending: "未开始",
    running: "进行中",
    done: "已完成",
    failed: "失败",
  };

  const steps: Array<{
    id: PipelineStepId;
    title: string;
    description: string;
    state: PipelineStepState;
    icon: LucideIcon;
  }> = [
    {
      id: "prepare",
      title: "文献准备",
      description: paperCount > 0 ? `${paperCount.toLocaleString()} 篇文献已进入本地库` : "从检索或导入开始",
      state: paperCount > 0 ? "done" : "pending",
      icon: Search,
    },
    {
      id: "clean",
      title: "清洗去重",
      description: cleanJob?.detail || "规范化标题、摘要并去除重复记录",
      state: cleanState,
      icon: RefreshCw,
    },
    {
      id: "cluster",
      title: "热点建模",
      description: clusterJob?.detail || "生成关键词、演化趋势和热点坐标",
      state: clusterState,
      icon: Network,
    },
    {
      id: "result",
      title: "查看结果",
      description: hasModeledHotspotResult
        ? `已生成 ${modeledHotspotCount} 个热点${analysisProgress.snapshotCurrent ? "，V20 快照已同步" : ""}`
        : hotspots.length > 0
          ? "当前仅有样例热点，请先运行热点建模"
          : "建模完成后查看热点证据",
      state: hasModeledHotspotResult ? "done" : "pending",
      icon: Atom,
    },
  ];

  async function runCleanTask() {
    await runLoggedWorker("clean", papers, settings, onRefresh, onNotice, setBusyStage, activeProject);
  }

  async function runClusterTask() {
    setResultBrowserIntent("auto");
    birthAutoExpandRef.current = armGalaxyBirthAutoExpand();
    setBirthObserverFramingMode("auto");
    try {
      await runLoggedWorker("cluster", papers, settings, onRefresh, onNotice, setBusyStage, activeProject);
    } finally {
      birthAutoExpandRef.current = clearArmedGalaxyBirthAutoExpand(birthAutoExpandRef.current);
    }
  }

  const primaryTask = currentStepId === "prepare"
    ? {
        title: "先准备分析文献",
        description: "当前项目还没有可处理的文献。请先完成在线检索、文件导入或 MySQL 导入。",
        buttonLabel: "前往检索与导入",
        icon: Search,
        action: () => onNavigate("search"),
      }
    : currentStepId === "clean"
      ? {
          title: cleanState === "failed" ? "清洗未完成" : "清洗并规范化本地文献",
          description: cleanState === "failed"
            ? "上次清洗没有完成。请查看下方错误摘要，确认后重新运行当前步骤。"
            : `将处理当前项目的 ${paperCount.toLocaleString()} 篇文献。本次只运行清洗，不会自动开始热点建模。`,
          buttonLabel: cleanState === "running" ? "正在清洗文献" : cleanState === "failed" ? "重试清洗去重" : "开始清洗",
          icon: Play,
          action: () => void runCleanTask(),
        }
      : currentStepId === "cluster"
        ? {
            title: clusterState === "failed" ? "热点建模未完成" : "从清洗结果生成科研热点",
            description: clusterState === "failed"
              ? "上次热点建模没有完成。请查看下方错误摘要，确认后重新运行当前步骤。"
              : "清洗已经完成。开始后将生成热点、代表论文、年度演化与星图坐标。",
            buttonLabel: clusterState === "running" ? "正在生成热点" : clusterState === "failed" ? "重试热点建模" : "开始热点建模",
            icon: Network,
            action: () => void runClusterTask(),
          }
        : {
            title: "热点结果已经准备好",
            description: `当前项目已有 ${hotspots.length} 个热点。选择热点浏览论文，再进入详情、证据与阅读；原有语义星图仍可使用。`,
            buttonLabel: "查看热点结果",
            icon: Atom,
            action: () => {
              if (!resultSnapshotId) { onNavigate("hotspots"); return; }
              setResultBrowserIntent("open");
              birthObserverRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
            },
          };
  const PrimaryTaskIcon = primaryTask.icon;
  const currentTaskRunning = currentState === "running" || Boolean(busyStage);
  const canRerunClean = cleanState === "done";
  const canRerunCluster = clusterState === "done";
  const birthObserverVisible = Boolean(effectiveGalaxyBirthVisualState);
  const birthObserverTerminalUncommitted = Boolean(
    effectiveGalaxyBirthVisualState?.terminal && !effectiveGalaxyBirthVisualState.handoffReady,
  );
  const birthObserverStatus = birthHandoffLoading
    ? "正在校验正式快照"
    : birthHandoffError
      ? "正式交接待重试"
      : birthCanvasDiagnostics?.handoffState === "complete"
        ? "已原子交接"
        : effectiveGalaxyBirthVisualState?.handoffReady
          && birthCanvasDiagnostics?.narrativePhase !== "complete"
          ? "计算已完成，视觉正在收敛"
        : effectiveGalaxyBirthVisualState?.status === "committing"
          ? "最终布局收敛中，正在提交"
          : birthObserverTerminalUncommitted
            ? "未提交，保留最后真实状态"
            : birthMotionPaused
              ? "画面已暂停，后台任务继续"
              : "实时观测";

  return (
    <div className="page-grid pipeline-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">数据处理</p>
          <h1>分析流水线</h1>
          <p className="page-subtitle">按顺序完成文献准备、清洗去重和热点建模，每一步完成后再确认下一步。</p>
        </div>
        <button
          type="button"
          className="secondary-action h-10 gap-2"
          onClick={() => onNavigate("search")}
        >
          <ArrowLeft size={16} />
          返回文献工作台
        </button>
      </header>

      {translationTasks}
      {trackingTasks}
      <ol className="pipeline-stepper" aria-label="分析流水线进度">
        {steps.map((step, index) => {
          const StepIcon = step.icon;
          return (
            <li key={step.id} className={`pipeline-step pipeline-step-${step.state} ${currentStepId === step.id ? "pipeline-step-current" : ""}`}>
              <div className="pipeline-step-marker" aria-hidden="true">
                {step.state === "done" ? <CheckCircle2 size={18} /> : step.state === "running" ? <Loader2 className="animate-spin" size={18} /> : step.state === "failed" ? <AlertTriangle size={18} /> : <StepIcon size={17} />}
              </div>
              <div className="min-w-0">
                <div className="pipeline-step-heading">
                  <span>{index + 1}. {step.title}</span>
                  <small>{stepStateLabels[step.state]}</small>
                </div>
                <p>{step.description}</p>
              </div>
            </li>
          );
        })}
      </ol>

      {showResultBrowser ? (
        <section ref={birthObserverRef} tabIndex={-1}
          className={`pipeline-birth-observer ${birthObserverExpanded ? "pipeline-birth-observer--expanded" : ""}`}>
          <GalaxyResultBrowser scope={{ databaseDir: settings.databaseDir, projectId: activeProject.id, snapshotId: resultSnapshotId }}
            expanded={birthObserverExpanded} expandButtonRef={birthExpandButtonRef} loadPayload={() => getV20GalaxyPayload({
              databaseDir: settings.databaseDir, projectId: activeProject.id, mode: "nebula",
            })}
            onToggleExpanded={toggleBirthObserverExpanded} onRefresh={onRefresh}
            onOpenHotspot={onOpenResultHotspot}
            onOpenPaper={(paper) => onOpenResultPaper(paper, resultSnapshotId)}
            onOpenSemantic={() => onNavigate("galaxy")}
            onObserve={birthObserverVisible ? () => setResultBrowserIntent("observe") : undefined} />
        </section>
      ) : birthObserverVisible && effectiveGalaxyBirthVisualState && (
        <section
          ref={birthObserverRef}
          tabIndex={-1}
          className={`pipeline-birth-observer ${birthObserverExpanded ? "pipeline-birth-observer--expanded" : ""}`}
          data-galaxy-birth-presentation="birth-observer"
          data-galaxy-birth-run-key={birthRunIdentity}
          data-galaxy-birth-sequence={effectiveGalaxyBirthVisualState.sequence}
          data-galaxy-birth-handoff={birthCanvasDiagnostics?.handoffState ?? (birthHandoffLoading ? "loading" : "preview")}
          data-galaxy-birth-identity-replacements={birthCanvasDiagnostics?.identityReplacementCount ?? effectiveGalaxyBirthVisualState.diagnostics.identityReplacementCount}
        >
          <div className="pipeline-birth-observer-header">
            <div>
              <div className="panel-title"><Orbit size={15} />星系诞生观测站</div>
              <p>只呈现阶段 7 已产生的真实论文、归属、坐标与谱系；当前状态不会覆盖旧 V20。</p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <span className={`quiet-chip ${birthObserverTerminalUncommitted || birthHandoffError ? "text-amber" : "text-cyan"}`}>{birthObserverStatus}</span>
              {birthReviewEnabled && (
                <>
                  <span className="quiet-chip text-amber">开发回放，不代表实时建模</span>
                  <button
                    type="button"
                    className="secondary-action h-8 px-2"
                    onClick={() => setBirthReviewFrameIndex((index) => Math.max(0, index - 1))}
                    disabled={birthReviewFrameIndex <= 0}
                  >
                    上一阶段
                  </button>
                  <button
                    type="button"
                    className="secondary-action h-8 px-2"
                    onClick={() => setBirthReviewFrameIndex((index) => Math.min(birthReviewFrames.length - 1, index + 1))}
                    disabled={birthReviewFrameIndex >= birthReviewFrames.length - 1}
                  >
                    下一阶段
                  </button>
                </>
              )}
              <button
                type="button"
                className="secondary-action h-8 gap-1.5"
                onClick={() => setBirthMotionPaused((paused) => !paused)}
                aria-pressed={birthMotionPaused}
              >
                {birthMotionPaused ? <Play size={13} /> : <Pause size={13} />}
                {birthMotionPaused ? "继续画面" : "暂停画面"}
              </button>
              {birthCanvasDiagnostics?.narrativePhase !== "complete" && (
                <button
                  type="button"
                  className="secondary-action h-8 gap-1.5"
                  onClick={() => setBirthSkipNonce((nonce) => nonce + 1)}
                >
                  <SkipForward size={13} />立即完成动画
                </button>
              )}
              {birthObserverExpanded && semanticModeling && (
                <>
                  <button
                    type="button"
                    className="secondary-action h-8 gap-1.5"
                    onClick={() => void controlSemanticTask(semanticModeling.paused ? "resume" : "pause")}
                    disabled={!semanticModeling.cancellable}
                  >
                    {semanticModeling.paused ? <Play size={13} /> : <Pause size={13} />}
                    {semanticModeling.paused ? "恢复任务" : "暂停任务"}
                  </button>
                  <button
                    type="button"
                    className="secondary-action h-8 gap-1.5"
                    onClick={() => void controlSemanticTask("cancel")}
                    disabled={!semanticModeling.cancellable}
                  >
                    <Square size={12} />取消任务
                  </button>
                </>
              )}
              <button
                type="button"
                className="secondary-action h-8 gap-1.5"
                onClick={() => setBirthCameraFitNonce((nonce) => nonce + 1)}
              >
                <LocateFixed size={13} />适配当前
              </button>
              <button
                type="button"
                className="secondary-action h-8 gap-1.5"
                onClick={() => setBirthObserverFramingMode(
                  birthCanvasDiagnostics?.cameraFramingMode === "primary" ? "global" : "primary",
                )}
              >
                <LocateFixed size={13} />
                {birthCanvasDiagnostics?.cameraFramingMode === "primary" ? "查看全局" : "返回主热点"}
              </button>
              <button
                ref={birthExpandButtonRef}
                type="button"
                className="secondary-action h-8 gap-1.5"
                onClick={toggleBirthObserverExpanded}
                aria-pressed={birthObserverExpanded}
              >
                {birthObserverExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                {birthObserverExpanded ? "退出铺满" : "铺满观测"}
              </button>
              {birthHandoffError && (
                <button
                  type="button"
                  className="secondary-action h-8 gap-1.5"
                  onClick={() => setBirthHandoffRetryNonce((nonce) => nonce + 1)}
                >
                  <RefreshCw size={13} />
                  重试交接
                </button>
              )}
            </div>
          </div>
          <div className="pipeline-birth-observer-viewport">
            <App17GalaxyCanvas
              active
              payload={birthHandoffPayload ?? EMPTY_BIRTH_OBSERVER_PAYLOAD}
              selectedId=""
              selectedPaperId=""
              visualMode="galaxy"
              presentationMode="birth-observer"
              birthVisualState={effectiveGalaxyBirthVisualState}
              birthMountMode={birthMountRef.current?.mode ?? "hydrate-latest"}
              birthHandoffPayload={birthHandoffPayload}
              birthHandoffError={birthHandoffError}
              birthMotionPaused={birthMotionPaused}
              birthCameraFitNonce={birthCameraFitNonce}
              birthSkipNonce={birthSkipNonce}
              birthObserverExpanded={birthObserverExpanded}
              birthObserverFramingMode={birthObserverFramingMode}
              detailedAssetMode="native"
              command={BIRTH_OBSERVER_COMMAND}
              onSelect={() => undefined}
              onSelectPaper={() => undefined}
              onClearSelection={() => undefined}
              onBirthDiagnostics={setBirthCanvasDiagnostics}
              interactionMode="explore"
              labelsVisible={false}
            />
            <div className="pipeline-birth-observer-hud" aria-live="polite">
              <span>{effectiveGalaxyBirthVisualState.stage}</span>
              <span>叙事 {({ chaos: "环境尘埃", condensing: "论文星凝聚", attracting: "热点牵引", stabilizing: "稳定成系", complete: "完成" } as Record<string, string>)[birthCanvasDiagnostics?.narrativePhase ?? "chaos"]}</span>
              <span>文献总数 {effectiveGalaxyBirthVisualState.counts.paperTotal.toLocaleString()}</span>
              <span>建模处理量 {effectiveGalaxyBirthVisualState.counts.paperProcessed.toLocaleString()}</span>
              <span>预览实体 {effectiveGalaxyBirthVisualState.papers.length.toLocaleString()}</span>
              <span>当前可见 {birthCanvasDiagnostics?.visiblePaperCount.toLocaleString() ?? "0"}</span>
              <span>{effectiveGalaxyBirthVisualState.hotspots.filter((hotspot) => hotspot.targetPosition).length} 坐标热点</span>
              <span>{birthCanvasDiagnostics?.lineageCount ?? 0} 条真实谱系</span>
              {effectiveGalaxyBirthVisualState.layoutCheckpoint && (
                <span>
                  计算检查点 {birthCanvasDiagnostics?.authoritativeCheckpointId ?? effectiveGalaxyBirthVisualState.layoutCheckpoint.id}
                  {` · 已使用 ${effectiveGalaxyBirthVisualState.layoutCheckpoint.processed.toLocaleString()}/${effectiveGalaxyBirthVisualState.layoutCheckpoint.total.toLocaleString()} 篇`}
                </span>
              )}
              <span>视觉检查点 {birthCanvasDiagnostics?.visualCheckpointId ?? 0}</span>
              <span>排队 {birthCanvasDiagnostics?.narrativeQueueLength ?? 0}</span>
              <span>环境尘埃 {birthCanvasDiagnostics?.ambientDustCount ?? 0}（非数据）</span>
              {birthCanvasDiagnostics && (
                <span>
                  展示尺度已展开 · 全局 {birthCanvasDiagnostics.presentationGlobalScale.toFixed(2)}×
                  {` · 局部 ${birthCanvasDiagnostics.presentationLocalScaleMin.toFixed(2)}–${birthCanvasDiagnostics.presentationLocalScaleMax.toFixed(2)}×`}
                </span>
              )}
              <span>
                镜头 {birthCanvasDiagnostics?.cameraFramingMode === "primary" ? "主热点近景" : "多热点全局"}
              </span>
            </div>
          </div>
          <div className="pipeline-birth-observer-footer">
            <span>后台任务控制位于建模进度区；“暂停画面”只冻结视觉运动。</span>
            {!effectiveGalaxyBirthVisualState.layoutCheckpoint && effectiveGalaxyBirthVisualState.terminal && (
              <span className="text-ink/55">数据量较小或任务较快，已直接完成布局。</span>
            )}
            {birthObserverTerminalUncommitted && <span className="text-amber/80">论文详情、报告与证据跳转在未提交状态下保持禁用。</span>}
            {birthHandoffError && <span className="text-danger">{birthHandoffError}</span>}
          </div>
        </section>
      )}

      <section className={`pipeline-primary-panel pipeline-primary-${currentState}`}>
        <div className="pipeline-primary-copy">
          <div className="pipeline-current-label">当前任务 · {stepStateLabels[currentState]}</div>
          <h2>{primaryTask.title}</h2>
          <p>{primaryTask.description}</p>
          {currentState === "failed" && currentJob?.detail && (
            <div className="pipeline-error-summary"><AlertTriangle size={16} />{currentJob.detail}</div>
          )}
          {currentState === "running" && currentJob && (
            <div className="pipeline-running-progress">
              <div className="flex items-center justify-between gap-3 text-xs text-ink/45">
                <span>{semanticStageLabel || currentJob.detail}</span>
                <span>{semanticProgress}%</span>
              </div>
              <div className="progress-track mt-2"><div style={{ width: `${semanticProgress}%` }} /></div>
              {semanticModeling && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink/45">
                  <span>
                    {semanticModeling.processed.toLocaleString()} / {semanticModeling.total.toLocaleString()}
                    {semanticModeling.cached > 0 ? ` · 缓存 ${semanticModeling.cached.toLocaleString()}` : ""}
                    {semanticModeling.inferred > 0 ? ` · 推理 ${semanticModeling.inferred.toLocaleString()}` : ""}
                    {semanticModeling.provider ? ` · ${semanticModeling.provider}` : ""}
                  </span>
                  <span className="flex gap-2">
                    <button
                      className="secondary-action h-8 gap-1.5"
                      onClick={() => void controlSemanticTask(semanticModeling.paused ? "resume" : "pause")}
                      disabled={!semanticModeling.cancellable}
                    >
                      {semanticModeling.paused ? <Play size={13} /> : <Pause size={13} />}
                      {semanticModeling.paused ? "恢复" : "暂停"}
                    </button>
                    <button
                      className="secondary-action h-8 gap-1.5"
                      onClick={() => void controlSemanticTask("cancel")}
                      disabled={!semanticModeling.cancellable}
                    >
                      <Square size={12} />
                      取消
                    </button>
                  </span>
                </div>
              )}
            </div>
          )}
          {modelingPreview && (
            <div
              className="mini-card mt-4"
              data-modeling-preview-protocol={modelingPreview.protocolVersion}
              data-modeling-preview-runtime-listener={modelingPreviewRuntime.listenerActive ? "active" : "inactive"}
              data-galaxy-birth-identity-replacements={effectiveGalaxyBirthVisualState?.diagnostics.identityReplacementCount ?? 0}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="panel-title">
                  <Network size={15} />
                  真实建模预览
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-ink/45">
                  {modelingPreviewRecovered && <span className="quiet-chip text-cyan">已从后端恢复</span>}
                  <span>{modelingPreviewRecoveryLabel}</span>
                  <span>{modelingPreviewStatusLabel}</span>
                  <span>序列 {modelingPreview.sequence}</span>
                </div>
              </div>
              <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2 xl:grid-cols-4">
                <div><span className="text-ink/35">阶段</span><div className="mt-1 text-ink/70">{modelingPreview.stage}</div></div>
                <div><span className="text-ink/35">输入修订</span><div className="mt-1 text-ink/70">{modelingPreview.inputLibraryRevision}</div></div>
                <div><span className="text-ink/35">Operation</span><div className="mt-1 font-mono text-ink/70">{modelingPreview.operationId.slice(0, 18)}</div></div>
                <div><span className="text-ink/35">视觉实体</span><div className="mt-1 text-ink/70">{(effectiveGalaxyBirthVisualState?.diagnostics.paperEntities ?? 0).toLocaleString()} 篇</div></div>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink/50">
                <span>论文 {modelingPreview.counts.paperProcessed.toLocaleString()} / {modelingPreview.counts.paperTotal.toLocaleString()}</span>
                <span>缓存 {modelingPreview.counts.paperCached.toLocaleString()}</span>
                <span>推理 {modelingPreview.counts.paperInferred.toLocaleString()}</span>
                <span>临时热点 {modelingPreview.counts.protoHotspots.toLocaleString()}</span>
                <span>归属 {modelingPreview.counts.assignments.toLocaleString()}</span>
                <span>布局 {modelingPreview.counts.layouts.toLocaleString()}</span>
                <span>Lineage {modelingPreview.counts.lineage.toLocaleString()}</span>
                <span>身份替换 {effectiveGalaxyBirthVisualState?.diagnostics.identityReplacementCount ?? 0}</span>
                <span>恢复合并 {effectiveGalaxyBirthVisualState?.diagnostics.recoveryMergeCount ?? 0}</span>
              </div>
              {modelingPreview.terminalReason && (
                <div className="mt-3 text-xs text-danger">{modelingPreview.terminalReason}</div>
              )}
              {modelingPreview.snapshotId && (
                <div className="mt-2 text-xs text-cyan">活动快照：{modelingPreview.snapshotId}</div>
              )}
            </div>
          )}
        </div>
        <button className="primary-action pipeline-primary-button h-10 gap-2" onClick={primaryTask.action} disabled={(currentStepId === "clean" || currentStepId === "cluster") && anyStageRunning}>
          {currentTaskRunning ? <Loader2 className="animate-spin" size={16} /> : <PrimaryTaskIcon size={16} />}
          {primaryTask.buttonLabel}
        </button>
      </section>

      <section className="pipeline-result-panel">
        <div className="pipeline-result-heading">
          <div>
            <p className="eyebrow">最近执行结果</p>
            <h2>{latestTaskLog?.title ?? "尚无处理记录"}</h2>
          </div>
          <button className="pipeline-detail-link" onClick={() => onNavigate("logs")}>查看任务日志</button>
        </div>
        {latestTaskLog ? (
          <>
            <p className={latestTaskLog.status === "failed" ? "text-danger" : "text-ink/60"}>{latestTaskLog.outputSummary || latestTaskLog.error || "该任务没有输出摘要。"}</p>
            <div className="pipeline-result-meta">
              <span>{taskStatusLabel(latestTaskLog.status)}</span>
              <span>{formatTaskDuration(latestTaskLog.durationMs)}</span>
              <span>{formatDateTime(latestTaskLog.createdAt)}</span>
            </div>
          </>
        ) : (
          <p className="text-ink/45">运行清洗或热点建模后，这里会优先显示结果摘要；原始输入输出保留在任务日志中。</p>
        )}
      </section>

      <div className="pipeline-secondary-sections">
        {(canRerunClean || canRerunCluster) && (
          <FoldSection title="更多操作" compact>
            <div className="flex flex-wrap gap-2">
              {canRerunClean && <button className="secondary-action h-9 gap-2" onClick={() => void runCleanTask()} disabled={anyStageRunning}><RefreshCw size={15} />重新清洗</button>}
              {canRerunCluster && <button className="secondary-action h-9 gap-2" onClick={() => void runClusterTask()} disabled={anyStageRunning}><Network size={15} />重新建模</button>}
            </div>
          </FoldSection>
        )}
        <FoldSection title="质量诊断" compact right={<span className="text-xs font-normal text-ink/40">{hotspotQuality.count > 0 ? `${hotspotQuality.count} 个热点` : "等待建模"}</span>}>
          <div className="pipeline-quality-grid">
            <div className="pipeline-quality-metric"><span>平均置信度</span><strong>{formatPercent(hotspotQuality.confidence)}</strong></div>
            <div className="pipeline-quality-metric"><span>关键词集中度</span><strong>{formatPercent(hotspotQuality.keywordFocus)}</strong></div>
            <div className="pipeline-quality-metric"><span>代表论文覆盖</span><strong>{formatPercent(hotspotQuality.representativeCoverage)}</strong></div>
            <div className="pipeline-quality-metric"><span>证据论文</span><strong>{hotspotQuality.evidenceCount}</strong></div>
            <div className="pipeline-quality-metric"><span>趋势分布</span><strong>{hotspotQuality.trendText}</strong></div>
          </div>
          {hotspotQuality.warningText && <p className="mt-3 text-sm leading-6 text-amber/80">{hotspotQuality.warningText}</p>}
        </FoldSection>
      </div>
    </div>
  );
}

function LogsView({
  translationTasks, translationByLog, onOpenTranslation,
  watchRuns, initialLogId, onLogRestored, onWatchRun,
  taskLogs,
  allTaskLogs,
  projects,
  activeProject,
  papers,
  settings,
  onRefresh,
  onNotice,
}: {
  translationTasks?: ReactNode;
  translationByLog: Map<string, TranslationJob>;
  onOpenTranslation: OpenTranslation;
  watchRuns: ReturnType<typeof watchRunsByLog>; initialLogId?: string; onLogRestored: () => void;
  onWatchRun: (logId: string, watchId: string, runId: string) => void;
  taskLogs: TaskLog[];
  allTaskLogs: TaskLog[];
  projects: Project[];
  activeProject: Project | null;
  papers: Paper[];
  settings: AiSettings;
  onRefresh: () => Promise<void>;
  onNotice: AppNoticeHandler;
}) {
  const [selectedId, setSelectedId] = useState(initialLogId ?? taskLogs[0]?.id ?? "");
  const list = useRef<HTMLDivElement>(null);
  const [projectFilter, setProjectFilter] = useState("current");
  const [stageFilter, setStageFilter] = useState<TaskLog["stage"] | "all">("all");
  const [statusFilter, setStatusFilter] = useState<TaskLog["status"] | "all">("all");
  const [busy, setBusy] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const rerunSnapshotRef = useRef<{ stage: TaskLog["stage"]; projectId?: string; existingIds: Set<string> } | null>(null);
  const filteredLogs = useMemo(() => {
    const base = projectFilter === "current" ? taskLogs : allTaskLogs;
    return base
      .filter((log) => {
        const matchesProject = projectFilter === "all" || projectFilter === "current" || log.projectId === projectFilter;
        const matchesStage = stageFilter === "all" || log.stage === stageFilter;
        const matchesStatus = statusFilter === "all" || log.status === statusFilter;
        return matchesProject && matchesStage && matchesStatus;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [allTaskLogs, projectFilter, stageFilter, statusFilter, taskLogs]);
  const selected = filteredLogs.find((log) => log.id === selectedId) ?? filteredLogs[0];
  const selectedProjectName = selected ? projectName(selected.projectId, projects) : "";
  const selectedBelongsToActiveProject = Boolean(selected && activeProject && (selected.projectId ?? DEFAULT_PROJECT_ID) === activeProject.id);
  const linkedWatch = selectedBelongsToActiveProject && selected?.stage === "crawl" ? watchRuns.get(selected.id) : undefined;
  const linkedTranslation = selectedBelongsToActiveProject && (selected?.stage === "translation" || selected?.stage === "document-text")
    ? translationByLog.get(selected.id) : undefined;
  useLayoutEffect(() => {
    if (!initialLogId) return;
    const row = list.current?.querySelector<HTMLButtonElement>(`[data-task-log="${CSS.escape(initialLogId)}"]`);
    if (row) {
      setSelectedId(initialLogId); row.focus({ preventScroll: true }); row.scrollIntoView({ block: "nearest" });
    }
    onLogRestored();
  }, [initialLogId, onLogRestored, filteredLogs]);
  const selectedSupportsRerun = Boolean(selected && (["clean", "cluster", "review", "export"] as TaskLog["stage"][]).includes(selected.stage));
  const selectedCanRerun = Boolean(selected && selectedSupportsRerun && selectedBelongsToActiveProject && (selected.status === "done" || selected.status === "failed" || selected.status === "cancelled"));
  const showPrimaryRerun = Boolean(selectedCanRerun && selected?.status === "failed");
  const showSecondaryRerun = Boolean(selectedCanRerun && selected?.status === "done");
  const suggestions = selected?.status === "failed" && selected.stage !== "translation" ? buildLogFixSuggestions(selected.error || selected.outputSummary) : [];
  const resultText = selected
    ? selected.status === "failed"
      ? taskErrorSummary(selected.error || selected.outputSummary || "任务未完成，且没有可用的错误摘要。")
      : selected.status === "running"
        ? selected.outputSummary || "任务正在运行，完成后会在这里显示结果。"
        : selected.status === "queued"
          ? "任务正在等待执行。"
          : selected.status === "cancelled"
            ? selected.outputSummary || "任务已由用户取消。"
          : selected.outputSummary || "任务已完成，但没有输出摘要。"
    : "";
  const ResultIcon = selected?.status === "failed" ? AlertTriangle : selected?.status === "done" ? CheckCircle2 : selected?.status === "running" ? Loader2 : selected?.status === "cancelled" ? X : Square;

  useEffect(() => {
    if (!filteredLogs.some((log) => log.id === selectedId)) setSelectedId(filteredLogs[0]?.id ?? "");
  }, [filteredLogs, selectedId]);

  useEffect(() => {
    const pending = rerunSnapshotRef.current;
    if (!pending) return;
    const nextLog = allTaskLogs.find((log) => log.stage === pending.stage && log.projectId === pending.projectId && !pending.existingIds.has(log.id));
    if (!nextLog) return;
    rerunSnapshotRef.current = null;
    setProjectFilter("current");
    setStatusFilter("all");
    setSelectedId(nextLog.id);
  }, [allTaskLogs]);

  useEffect(() => {
    if (!exportMenuOpen && !moreMenuOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setExportMenuOpen(false);
      setMoreMenuOpen(false);
    }
    function handlePointerDown(event: MouseEvent) {
      if (exportMenuOpen && exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) setExportMenuOpen(false);
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) setMoreMenuOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [exportMenuOpen, moreMenuOpen]);

  async function clearLogs() {
    if (taskLogs.length === 0) return;
    const confirmed = window.confirm(`确定清空当前项目“${activeProject?.name ?? "未命名"}”的 ${taskLogs.length} 条任务日志吗？此操作不可撤销。`);
    if (!confirmed) return;
    setMoreMenuOpen(false);
    await clearTaskLogs();
    setSelectedId("");
    await onRefresh();
    onNotice("当前项目的任务日志已清空。");
  }

  async function cancelSelectedTask() {
    if (!selected?.taskKey || selected.status !== "running" || busy) return;
    setBusy(true);
    try {
      const cancelled = await cancelAiTask(selected.taskKey);
      onNotice(cancelled ? "已请求取消 AI 任务。" : "AI 任务已经结束或不再运行。");
      await new Promise((resolve) => window.setTimeout(resolve, 250));
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function rerunSelected() {
    if (!selected || busy) return;
    if (!selectedSupportsRerun) {
      onNotice("该日志类型不支持重新运行。");
      return;
    }
    if (!selectedBelongsToActiveProject) {
      onNotice(`请先切换到项目“${selectedProjectName}”，再重新运行该任务。`);
      return;
    }
    if (selected.status !== "done" && selected.status !== "failed") {
      onNotice("等待中或运行中的任务不能重复启动。");
      return;
    }
    const logToRerun = selected;
    rerunSnapshotRef.current = {
      stage: logToRerun.stage,
      projectId: activeProject?.id,
      existingIds: new Set(allTaskLogs.map((log) => log.id)),
    };
    setMoreMenuOpen(false);
    setBusy(true);
    try {
      if (logToRerun.stage === "clean" || logToRerun.stage === "cluster") {
        await runLoggedWorker(logToRerun.stage, papers, settings, onRefresh, onNotice, () => undefined, activeProject ?? undefined);
      } else if (logToRerun.stage === "export") {
        const rows = await readMarkdownExports();
        const count = await importMarkdownReports(rows);
        await saveTaskLog({ stage: "export", title: "重跑历史报告导入", status: "done", inputSummary: `${rows.length} 个 Markdown 文件`, outputSummary: `新增 ${count} 份`, durationMs: 0 });
        await onRefresh();
      } else if (logToRerun.stage === "review") {
        const payload = JSON.parse(logToRerun.rawInput || "{}") as {
          topic?: string;
          mode?: Extract<ResearchReport["mode"], "simple" | "deep">;
          discipline?: string;
          options?: ReportGenerationOptions;
          paperIds?: string[];
        };
        const paperIds = Array.from(new Set(payload.paperIds ?? []));
        if (!payload.topic || !payload.mode || paperIds.length === 0) throw new Error("日志缺少可重跑的报告参数或文献。");
        const reviewPapers = activeProject
          ? await getPapersByIds(settings.databaseDir, activeProject.id, paperIds)
          : papers.filter((paper) => paperIds.includes(paper.id));
        const foundIds = new Set(reviewPapers.map((paper) => paper.id));
        const missingIds = paperIds.filter((id) => !foundIds.has(id));
        if (reviewPapers.length === 0 || missingIds.length > 0) {
          throw new Error(`日志绑定文献缺失 ${missingIds.length}/${paperIds.length}：${missingIds.slice(0, 8).join("、")}${missingIds.length > 8 ? " ..." : ""}`);
        }
        const started = performance.now();
        const generated = await generateResearchReport({
          topic: payload.topic,
          papers: reviewPapers,
          mode: payload.mode,
          discipline: payload.discipline ?? "未指定学科",
          settings,
          options: payload.options ?? defaultReportOptions,
        });
        await saveReport({
          topic: payload.topic,
          mode: payload.mode,
          discipline: payload.discipline ?? "未指定学科",
          content: generated.content,
          paperIds: reviewPapers.map((paper) => paper.id),
          metrics: generated.metrics,
          evidenceProfile: generated.evidenceProfile,
          ...reportReviewGate(generated.content, reviewPapers),
        });
        await saveTaskLog({
          stage: "review",
          title: "重跑 AI 综述生成",
          status: "done",
          inputSummary: `${payload.topic} / ${payload.mode} / ${reviewPapers.length} 篇文献`,
          outputSummary: "已从日志参数重跑并保存报告。",
          rawInput: logToRerun.rawInput,
          rawOutput: generated.content,
          durationMs: Math.round(performance.now() - started),
        });
        await onRefresh();
        onNotice("AI 综述已从日志重跑并保存。");
      }
    } catch (error) {
      rerunSnapshotRef.current = null;
      onNotice(error instanceof Error ? error.message : "任务重跑失败。", "error");
    } finally {
      setBusy(false);
    }
  }

  function copySelected() {
    if (!selected) return;
    const content = [
      selected.title,
      `项目：${selectedProjectName}`,
      `类型：${taskStageLabel(selected.stage)}`,
      `状态：${taskStatusLabel(selected.status)}`,
      `时间：${formatDateTime(selected.createdAt)}`,
      `耗时：${formatTaskDuration(selected.durationMs)}`,
      `输入摘要：\n${selected.inputSummary || "无"}`,
      `输出摘要：\n${selected.outputSummary || "无"}`,
      selected.error ? `完整错误：\n${selected.error}` : "",
      selected.rawInput ? `原始输入：\n${selected.rawInput}` : "",
      selected.rawOutput ? `原始输出：\n${selected.rawOutput}` : "",
    ].filter(Boolean).join("\n\n");
    void navigator.clipboard?.writeText(content);
    onNotice("日志内容已复制。");
  }

  async function exportLogs(format: "json" | "md") {
    setExportMenuOpen(false);
    const rows = filteredLogs;
    const fileName = `research-task-logs-${new Date().toISOString().replace(/[:.]/g, "-")}.${format}`;
    const content =
      format === "json"
        ? JSON.stringify(rows, null, 2)
        : rows.map((log) => `## ${log.title}\n\n- 项目：${projectName(log.projectId, projects)}\n- 类型：${taskStageLabel(log.stage)}\n- 状态：${taskStatusLabel(log.status)}\n- 时间：${formatDateTime(log.createdAt)}\n- 耗时：${formatTaskDuration(log.durationMs)}\n\n### 输入摘要\n${log.inputSummary || "无"}\n\n### 执行结果\n${log.outputSummary || log.error || "无"}\n`).join("\n");
    const dir = settings.exportDir || await chooseExportDirectory("选择日志导出目录");
    await writeTextFile(dir ? `${dir}\\${fileName}` : fileName, content);
    onNotice(format === "json" ? "日志 JSON 已导出。" : "日志 Markdown 已导出。");
  }

  return (
    <div className="split-workspace log-workspace">
      <aside className="list-panel log-list-panel">
        {(projectFilter === "current" || projectFilter === "all" || projectFilter === activeProject?.id) && translationTasks}
        <div className="log-list-header">
          <div className="panel-title"><Database size={17} />任务日志</div>
          <span>{filteredLogs.length} 条</span>
        </div>
        <div className="space-y-2 p-3">
          <SelectControl className="h-10 text-sm" value={projectFilter} options={[{ value: "current", label: `当前项目：${activeProject?.name ?? "未命名"}` }, { value: "all", label: "全部项目" }, ...projects.map((project) => ({ value: project.id, label: project.name }))]} onChange={setProjectFilter} />
          <div className="grid grid-cols-2 gap-2">
            <SelectControl className="h-10 text-sm" value={stageFilter} options={[{ value: "all", label: "全部类型" }, ...(["crawl", "clean", "cluster", "name", "review", "translation", "document-text", "export", "backup", "restore", "health"] as TaskLog["stage"][]).map((stage) => ({ value: stage, label: taskStageLabel(stage) }))]} onChange={(value) => setStageFilter(value as TaskLog["stage"] | "all")} />
            <SelectControl className="h-10 text-sm" value={statusFilter} options={[{ value: "all", label: "全部状态" }, ...(["queued", "running", "paused", "interrupted", "cancelled", "done", "failed"] as TaskLog["status"][]).map((status) => ({ value: status, label: taskStatusLabel(status) }))]} onChange={(value) => setStatusFilter(value as TaskLog["status"] | "all")} />
          </div>
        </div>
        <div className="log-list-actions">
          <div className="report-export-control" ref={exportMenuRef}>
            <button className="secondary-action h-9 gap-2" onClick={() => { setMoreMenuOpen(false); setExportMenuOpen((value) => !value); }} disabled={filteredLogs.length === 0} aria-expanded={exportMenuOpen} aria-haspopup="menu">
              <Download size={15} />导出日志<ChevronDown className={exportMenuOpen ? "rotate-180 transition" : "transition"} size={14} />
            </button>
            {exportMenuOpen && (
              <div className="report-export-menu log-list-menu" role="menu">
                <button type="button" role="menuitem" onClick={() => void exportLogs("json")}>
                  <FileCode2 size={15} />
                  <span><strong>JSON 数据</strong><small>导出当前筛选的 {filteredLogs.length} 条完整日志</small></span>
                </button>
                <button type="button" role="menuitem" onClick={() => void exportLogs("md")}>
                  <FileText size={15} />
                  <span><strong>Markdown 摘要</strong><small>使用中文任务类型与状态</small></span>
                </button>
              </div>
            )}
          </div>
          <div className="report-export-control" ref={moreMenuRef}>
            <button className="secondary-action h-9 gap-2" onClick={() => { setExportMenuOpen(false); setMoreMenuOpen((value) => !value); }} aria-expanded={moreMenuOpen} aria-haspopup="menu">
              <MoreHorizontal size={15} />更多操作<ChevronDown className={moreMenuOpen ? "rotate-180 transition" : "transition"} size={14} />
            </button>
            {moreMenuOpen && (
              <div className="report-export-menu log-list-menu" role="menu">
                <button className="log-danger-menu-item" type="button" role="menuitem" onClick={() => void clearLogs()} disabled={taskLogs.length === 0 || busy}>
                  <Trash2 size={15} />
                  <span><strong>清空当前项目日志</strong><small>{taskLogs.length > 0 ? `将清除 ${taskLogs.length} 条记录，需要再次确认` : "当前项目没有可清理的日志"}</small></span>
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="log-list-rows" ref={list}>
          {filteredLogs.map((log) => (
            <button key={log.id} data-task-log={log.id} className={`log-row log-row-${log.status} ${selected?.id === log.id ? "log-row-active" : ""}`} onClick={() => setSelectedId(log.id)}>
              <span className="log-row-heading"><strong>{log.title}</strong><small>{taskStatusLabel(log.status)}</small></span>
              <span className="log-row-meta"><small>{formatDateTime(log.createdAt)}</small><small>{formatTaskDuration(log.durationMs)}</small></span>
            </button>
          ))}
          {filteredLogs.length === 0 && <div className="log-list-empty">没有匹配的任务日志。</div>}
        </div>
      </aside>
      <section className="detail-panel log-detail-panel">
        {selected ? (
          <div className="log-detail-inner">
            <div className="log-detail-header">
              <div className="min-w-0"><p className="eyebrow">{taskStageLabel(selected.stage)}</p><h1>{selected.title}</h1></div>
              {showPrimaryRerun && (
                <button className="primary-action h-10 shrink-0 gap-2" onClick={() => void rerunSelected()} disabled={busy}>
                  {busy ? <Loader2 className="animate-spin" size={15} /> : <RefreshCw size={15} />}
                  {busy ? "正在重新运行" : "重新运行"}
                </button>
              )}
              {selected.status === "running" && selected.taskKey && (
                <button className="secondary-action h-10 shrink-0 gap-2" onClick={() => void cancelSelectedTask()} disabled={busy}>
                  {busy ? <Loader2 className="animate-spin" size={15} /> : <Square size={14} />}
                  取消 AI 任务
                </button>
              )}
            </div>
            <div className="log-status-line">
              <span className={`log-status-${selected.status}`}>{taskStatusLabel(selected.status)}</span>
              <span>{taskStageLabel(selected.stage)}</span>
              <span>{selectedProjectName}</span>
              <span>{formatDateTime(selected.createdAt)}</span>
              <span>{formatTaskDuration(selected.durationMs)}</span>
            </div>
            {selectedSupportsRerun && !selectedBelongsToActiveProject && (selected.status === "done" || selected.status === "failed") && (
              <div className="log-project-warning">该日志属于项目“{selectedProjectName}”。请先在左侧项目选择器切换到该项目，再重新运行。</div>
            )}

            <section className={`log-result-section log-result-${selected.status}`}>
              <div className="log-result-title">
                <ResultIcon className={selected.status === "running" ? "animate-spin" : ""} size={18} />
                <span>{selected.status === "failed" ? "错误摘要" : selected.status === "done" ? "执行结果" : "任务状态"}</span>
              </div>
              <p>{resultText}</p>
              {linkedTranslation && <TranslationJobActions job={linkedTranslation} onOpen={onOpenTranslation} />}
              {selected.stage === "translation" && !linkedTranslation && <p>{selectedBelongsToActiveProject
                ? "当前文献库中找不到对应的翻译任务。" : `请切换到项目“${selectedProjectName}”查看译文。`}</p>}
              {linkedWatch && <button type="button" className="secondary-action"
                onClick={() => onWatchRun(selected.id, linkedWatch.watchId, linkedWatch.run.runId)}>查看本次补查结果</button>}
            </section>

            {suggestions.length > 0 && (
              <section className="log-fix-section">
                <div className="panel-title text-amber"><AlertTriangle size={16} />修复建议</div>
                <div>{suggestions.map((item) => <p key={item}>{item}</p>)}</div>
              </section>
            )}

            <section className="log-input-summary">
              <span>输入摘要</span>
              <p>{selected.inputSummary || "没有输入摘要。"}</p>
            </section>

            <div className="log-technical-section">
              <FoldSection title="技术详情" compact>
                <div className="log-technical-toolbar">
                  <span>原始数据仅用于排查问题</span>
                  <button className="secondary-action h-8 gap-2" onClick={copySelected}><Copy size={14} />复制详情</button>
                </div>
                <div className="log-technical-grid">
                  <div className="log-technical-block"><span>原始输入</span><pre>{selected.rawInput || "无原始输入"}</pre></div>
                  <div className="log-technical-block"><span>原始输出</span><pre>{selected.rawOutput || "无原始输出"}</pre></div>
                  {selected.error && <div className="log-technical-block log-technical-error"><span>完整错误</span><pre>{selected.error}</pre></div>}
                </div>
              </FoldSection>
            </div>

            {showSecondaryRerun && (
              <div className="log-secondary-actions">
                <FoldSection title="更多操作" compact>
                  <button className="secondary-action h-9 gap-2" onClick={() => void rerunSelected()} disabled={busy}>
                    {busy ? <Loader2 className="animate-spin" size={15} /> : <RefreshCw size={15} />}
                    再次运行该任务
                  </button>
                </FoldSection>
              </div>
            )}
          </div>
        ) : (
          <EmptyState title="暂无任务日志" description="运行清洗、聚类、导入、备份或健康检查后会在这里记录输入、输出、错误、耗时与状态。" />
        )}
      </section>
    </div>
  );
}

type HealthItemState = "untested" | "ok" | "warning" | "error";
type HealthSummaryState = "untested" | "checking" | "ok" | "warning" | "error";

type HealthCheckItem = {
  id: string;
  label: string;
  state: HealthItemState;
  detail: string;
  actionLabel?: string;
};

function healthStateLabel(state: HealthItemState) {
  if (state === "ok") return "正常";
  if (state === "warning") return "警告";
  if (state === "error") return "故障";
  return "未检测";
}

function findHealthError(errors: string[] | undefined, keywords: string[], fallback: string) {
  const normalizedKeywords = keywords.map((keyword) => keyword.toLowerCase());
  return errors?.find((error) => normalizedKeywords.some((keyword) => error.toLowerCase().includes(keyword))) ?? fallback;
}

function HealthView({
  settings,
  papers,
  libraryStatus,
  onNavigate,
  onRefresh,
  onNotice,
}: {
  settings: AiSettings;
  papers: Paper[];
  libraryStatus: PaperLibraryStatus | null;
  onNavigate: (view: ActiveView) => void;
  onRefresh: () => Promise<void>;
  onNotice: AppNoticeHandler;
}) {
  const [checking, setChecking] = useState(false);
  const [pressureTesting, setPressureTesting] = useState(false);
  const [includeClustering, setIncludeClustering] = useState(true);
  const [result, setResult] = useState<DesktopHealthResult | null>(null);
  const [pressureResult, setPressureResult] = useState<LibraryPressureTestResult | null>(null);
  const [checkError, setCheckError] = useState("");
  const [pressureError, setPressureError] = useState("");
  const [lastCheckedAt, setLastCheckedAt] = useState("");
  const aiReady = Boolean(settings.apiCredentialConfigured || settings.useEnvKey);
  const libraryPaperCount = libraryStatus?.paperCount ?? papers.length;

  async function runCheck() {
    const started = performance.now();
    setChecking(true);
    setResult(null);
    setCheckError("");
    try {
      const next = await runDesktopHealthCheck({ databaseDir: settings.databaseDir, workerTempDir: settings.workerTempDir, exportDir: settings.exportDir, backupDir: settings.backupDir });
      setResult(next);
      setLastCheckedAt(nowIso());
      await saveTaskLog({
        stage: "health",
        title: "系统健康检查",
        status: next.errors.length === 0 ? "done" : "failed",
        inputSummary: `文献 ${libraryPaperCount} 篇；数据库目录=${settings.databaseDir || "默认 SQLite 目录"}；检测 SQLite、Python、worker 和目录状态。`,
        outputSummary: next.errors.length === 0 ? "全部检查通过。" : next.errors.join("\n"),
        rawOutput: JSON.stringify(next, null, 2),
        durationMs: Math.round(performance.now() - started),
      });
      await onRefresh();
      onNotice(
        next.errors.length === 0 ? "健康检查通过。" : "健康检查发现问题，请查看详情。",
        next.errors.length === 0 ? "success" : "error",
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "健康检查失败。";
      setCheckError(message);
      setLastCheckedAt(nowIso());
      onNotice(message, "error");
    } finally {
      setChecking(false);
    }
  }

  async function runPressureTest() {
    const started = performance.now();
    setPressureTesting(true);
    setPressureResult(null);
    setPressureError("");
    try {
      const next = await runLibraryPressureTest({ databaseDir: settings.databaseDir, rows: 100_000, includeClustering });
      setPressureResult(next);
      await saveTaskLog({
        stage: "health",
        title: "10 万级 SQLite 压力测试",
        status: "done",
        inputSummary: `${next.rows.toLocaleString()} 篇 · ${includeClustering ? "含语义聚类" : "写入与查询"} · ${settings.databaseDir || "默认 SQLite 目录"}`,
        outputSummary: next.summary,
        rawOutput: JSON.stringify(next, null, 2),
        durationMs: Math.round(performance.now() - started),
      });
      await onRefresh();
      onNotice("10 万级压力测试完成。");
    } catch (error) {
      const message = error instanceof Error ? error.message : "10 万级压力测试失败。";
      setPressureError(message);
      await saveTaskLog({
        stage: "health",
        title: "10 万级 SQLite 压力测试",
        status: "failed",
        inputSummary: `100,000 篇 · ${includeClustering ? "含语义聚类" : "写入与查询"} · ${settings.databaseDir || "默认 SQLite 目录"}`,
        outputSummary: "",
        error: message,
        durationMs: Math.round(performance.now() - started),
      });
      await onRefresh();
      onNotice(message, "error");
    } finally {
      setPressureTesting(false);
    }
  }

  const untestedDetail = "等待运行健康检查。";
  const exportReady = Boolean(result) && (!settings.exportDir || result?.exportDirWritable !== false);
  const backupReady = Boolean(result) && (!settings.backupDir || result?.backupDirWritable !== false);
  const groups: Array<{ id: string; title: string; items: HealthCheckItem[] }> = [
    {
      id: "core",
      title: "核心环境",
      items: [
        {
          id: "sqlite",
          label: "SQLite 主库",
          state: !result ? "untested" : result.databaseDirWritable ? "ok" : "error",
          detail: !result
            ? untestedDetail
            : result.databaseDirWritable
              ? result.databasePath ?? result.databaseDir ?? "SQLite 数据目录可写。"
              : findHealthError(result.errors, ["sqlite", "database", "数据库"], "SQLite 数据目录不可写，请检查目录权限。"),
          actionLabel: result && !result.databaseDirWritable ? "前往设置" : undefined,
        },
        {
          id: "python",
          label: "Python 环境",
          state: !result ? "untested" : result.workerOk ? "ok" : "error",
          detail: !result
            ? untestedDetail
            : result.workerOk
              ? `运行环境可用：${result.pythonPath}`
              : findHealthError(result.errors, ["python"], `Python 环境不可用：${result.pythonPath || "未找到可执行路径"}`),
          actionLabel: result && !result.workerOk ? "前往设置" : undefined,
        },
        {
          id: "worker",
          label: "任务 worker",
          state: !result ? "untested" : result.taskWorkerFound ? "ok" : "error",
          detail: !result
            ? untestedDetail
            : result.taskWorkerFound
              ? "task_worker.py 已找到。"
              : findHealthError(result.errors, ["worker", "task_worker"], "未找到 task_worker.py，请确认程序文件完整。"),
          actionLabel: result && !result.taskWorkerFound ? "前往设置" : undefined,
        },
      ],
    },
    {
      id: "directories",
      title: "文件与目录",
      items: [
        {
          id: "temp",
          label: "临时目录",
          state: !result ? "untested" : result.tempDirWritable ? "ok" : "error",
          detail: !result
            ? untestedDetail
            : result.tempDirWritable
              ? settings.workerTempDir || "临时目录可写。"
              : findHealthError(result.errors, ["temp", "临时"], "临时目录不可写，请更换目录。"),
          actionLabel: result && !result.tempDirWritable ? "前往设置" : undefined,
        },
        {
          id: "export",
          label: "导出目录",
          state: !result ? "untested" : exportReady ? "ok" : "error",
          detail: !result
            ? untestedDetail
            : !settings.exportDir
              ? "未固定目录，导出时由用户选择可写位置。"
              : exportReady
                ? settings.exportDir
                : findHealthError(result.errors, ["export", "导出"], "导出目录不可写，请更换目录。"),
          actionLabel: result && !exportReady ? "前往设置" : undefined,
        },
        {
          id: "backup",
          label: "备份目录",
          state: !result ? "untested" : backupReady ? "ok" : "error",
          detail: !result
            ? untestedDetail
            : !settings.backupDir
              ? "未固定目录，备份时由用户选择可写位置。"
              : backupReady
                ? settings.backupDir
                : findHealthError(result.errors, ["backup", "备份"], "备份目录不可写，请更换目录。"),
          actionLabel: result && !backupReady ? "前往设置" : undefined,
        },
      ],
    },
    {
      id: "optional",
      title: "可选能力",
      items: [
        {
          id: "ai",
          label: "AI 模型配置",
          state: !result ? "untested" : aiReady ? "ok" : "warning",
          detail: !result
            ? untestedDetail
            : aiReady
              ? "模型服务凭据已配置，可使用 AI 简版和深版报告。"
              : "未配置 AI Key，仍可使用离线证据报告。",
          actionLabel: result && !aiReady ? "配置模型" : undefined,
        },
      ],
    },
  ];
  const items = groups.flatMap((group) => group.items);
  const okCount = items.filter((item) => item.state === "ok").length;
  const warningCount = items.filter((item) => item.state === "warning").length;
  const itemErrorCount = items.filter((item) => item.state === "error").length;
  const rawErrors = Array.from(new Set([checkError, ...(result?.errors ?? [])].filter(Boolean)));
  const errorCount = Math.max(itemErrorCount, rawErrors.length);
  const inspected = Boolean(result || checkError);
  const summaryState: HealthSummaryState = checking
    ? "checking"
    : errorCount > 0
      ? "error"
      : !result
        ? "untested"
        : warningCount > 0
          ? "warning"
          : "ok";
  const summaryCopy = summaryState === "checking"
    ? { title: "正在检查系统环境", detail: "正在读取本地数据库、Python、worker 与目录状态。" }
    : summaryState === "error"
      ? { title: "发现需要处理的故障", detail: rawErrors[0] || `有 ${errorCount} 项核心能力未通过检查。` }
      : summaryState === "warning"
        ? { title: "核心环境正常，存在可选项提醒", detail: "离线主流程可正常使用，可按需要补充模型配置。" }
        : summaryState === "ok"
          ? { title: "系统运行正常", detail: "本地数据库、任务环境和目录状态均已通过检查。" }
          : { title: "尚未检查", detail: "运行一次健康检查，确认本地分析环境是否完整可用。" };
  const technicalOutput = rawErrors.length > 0
    ? rawErrors.join("\n")
    : result
      ? JSON.stringify(result, null, 2)
      : "暂无检查结果。";

  return (
    <div className="page-grid health-page">
      <header className="page-header">
        <div>
          <h1>健康检查</h1>
          <p className="page-subtitle">检查本地数据库、任务运行环境和目录状态，并在发现问题时给出处理入口。</p>
        </div>
        <button type="button" className="primary-action h-10 gap-2" onClick={() => void runCheck()} disabled={checking || pressureTesting}>
          {checking ? <Loader2 className="animate-spin" size={16} /> : <ShieldCheck size={16} />}
          运行健康检查
        </button>
      </header>

      <section className={`health-summary health-summary-${summaryState}`}>
        <div className="health-summary-main">
          <div className="health-summary-icon" aria-hidden="true">
            {summaryState === "checking" ? <Loader2 className="animate-spin" size={20} /> : summaryState === "ok" ? <CheckCircle2 size={20} /> : summaryState === "warning" || summaryState === "error" ? <AlertTriangle size={20} /> : <ShieldCheck size={20} />}
          </div>
          <div className="min-w-0">
            <div className="health-summary-kicker">系统状态</div>
            <h2>{summaryCopy.title}</h2>
            <p>{summaryCopy.detail}</p>
          </div>
        </div>
        <div className="health-summary-metrics">
          <div><span>本地文献</span><strong>{libraryPaperCount.toLocaleString()}</strong></div>
          <div><span>正常</span><strong>{okCount}</strong></div>
          <div><span>警告</span><strong>{warningCount}</strong></div>
          <div><span>故障</span><strong>{errorCount}</strong></div>
        </div>
        <div className="health-summary-footer">
          <span>{lastCheckedAt ? `最近检查：${formatDateTime(lastCheckedAt)}` : "尚无检查记录"}</span>
          {inspected && <button type="button" onClick={() => onNavigate("logs")}>查看任务日志</button>}
        </div>
      </section>

      <section className="panel-card health-check-panel">
        <div className="health-check-panel-heading">
          <div>
            <div className="panel-title"><Activity size={17} />检查项目</div>
            <p>核心故障会影响本地任务，可选能力不会阻断离线工作流。</p>
          </div>
          <span>{items.length} 项</span>
        </div>
        <div className="health-check-groups">
          {groups.map((group) => (
            <section key={group.id} className="health-check-group">
              <div className="health-check-group-heading">
                <h3>{group.title}</h3>
                <span>{group.items.length} 项</span>
              </div>
              <div>
                {group.items.map((item) => (
                  <div key={item.id} className={`health-check-row health-check-row-${item.state}`}>
                    <span className="health-check-dot" aria-hidden="true" />
                    <div className="health-check-copy">
                      <strong>{item.label}</strong>
                      <p>{item.detail}</p>
                    </div>
                    <div className="health-check-actions">
                      <span className={`health-state-label health-state-${item.state}`}>{healthStateLabel(item.state)}</span>
                      {item.actionLabel && (
                        <button type="button" onClick={() => onNavigate("settings")}>
                          <Settings size={13} />
                          {item.actionLabel}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>

      <div className="health-secondary-sections">
        {inspected && (
          <FoldSection
            title="技术详情"
            compact
            right={<span className={rawErrors.length > 0 ? "text-xs text-danger/75" : "text-xs text-ink/38"}>{rawErrors.length > 0 ? `${rawErrors.length} 条错误` : "无错误"}</span>}
          >
            <pre className={`health-technical-output ${rawErrors.length > 0 ? "health-technical-error" : ""}`}>{technicalOutput}</pre>
          </FoldSection>
        )}

        <FoldSection
          title="高级诊断与工程验收"
          compact
          right={pressureTesting ? <span className="text-xs text-cyan/75">运行中</span> : pressureResult ? <span className="text-xs text-ink/45">已完成</span> : undefined}
        >
          <div className="health-advanced-heading">
            <div>
              <h3>10 万级 SQLite 压力测试</h3>
              <label className="field-label">测试范围<select className="field-control" disabled={pressureTesting} value={includeClustering ? "full" : "sqlite"}
                onChange={(e) => setIncludeClustering(e.target.value === "full")}><option value="full">写入、查询及语义聚类</option>
                <option value="sqlite">写入、组合查询与分页</option></select></label>
              <p>使用 100,000 条合成题录测量本机耗时。语义聚类需要已准备的本地模型。</p>
            </div>
            <button type="button" className="secondary-action h-9 shrink-0 gap-2" onClick={() => void runPressureTest()} disabled={checking || pressureTesting}>
              {pressureTesting ? <Loader2 className="animate-spin" size={15} /> : <Database size={15} />}
              {pressureTesting ? "正在测试" : "开始压力测试"}
            </button>
          </div>
          {pressureError && <div className="health-pressure-error"><AlertTriangle size={15} />{pressureError}</div>}
          {pressureResult && (
            <div className="health-pressure-result">
              <div className="health-pressure-result-heading">
                <div>
                  <strong>压力测试完成</strong>
                  <p>{pressureResult.summary}</p>
                </div>
                <span>{pressureResult.cleanupDone ? "临时库已清理" : "临时库保留"}</span>
              </div>
              <div className="health-pressure-grid">
                <div><span>写入</span><strong>{pressureResult.insertMs} ms</strong></div>
                <div><span>查询</span><strong>{pressureResult.queryMs} ms</strong><small>{pressureResult.queryCount.toLocaleString()} 命中</small></div>
                {pressureResult.includeClustering && <div><span>聚类</span><strong>{pressureResult.clusterMs} ms</strong><small>{pressureResult.clusterCount} 个热点</small></div>}
                <div><span>总耗时</span><strong>{pressureResult.totalMs} ms</strong></div>
                <div><span>临时库</span><strong>{formatBytes(pressureResult.sizeBytes)}</strong></div>
              </div>
              <div className="health-pressure-samples">{pressureResult.includeClustering ? "样例结果" : "分页命中示例"} · {pressureResult.sampleHotspots.slice(0, 5).join(" / ") || "无"}</div>
            </div>
          )}
        </FoldSection>
      </div>
    </div>
  );
}

type SettingsAgentReadiness = {
  provider: { status: "pass" | "fail"; detail: string };
  local: SideraAgentLocalReadiness;
  ready: boolean;
};

function SettingsView({
  settings,
  institutionSession,
  onOpenInstitutionResources,
  onSave,
  onRefresh,
  onNotice,
}: {
  settings: AiSettings;
  institutionSession: SideraInstitutionSessionState | null;
  onOpenInstitutionResources: () => void;
  onSave: (settings: AiSettings) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotice: AppNoticeHandler;
}) {
  const [draft, setDraft] = useState(settings);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [agentReadiness, setAgentReadiness] = useState<SettingsAgentReadiness>();
  const [institutionTesting, setInstitutionTesting] = useState(false);
  const [institutionProbe, setInstitutionProbe] = useState<SideraInstitutionProbeResult>();
  const [institutionError, setInstitutionError] = useState("");
  const [semanticCapabilities, setSemanticCapabilities] = useState<SemanticEmbeddingCapabilities>();
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => setDraft(settings), [settings]);
  useEffect(() => {
    let active = true;
    void getSemanticEmbeddingCapabilities()
      .then((value) => {
        if (!active) return;
        setSemanticCapabilities(value);
        if (!value.gpuAvailable) {
          setDraft((current) => current.semanticEmbeddingDevice === "gpu"
            ? { ...current, semanticEmbeddingDevice: "cpu" }
            : current);
        }
      })
      .catch(() => {
        if (active) setSemanticCapabilities(undefined);
      });
    return () => {
      active = false;
    };
  }, []);

  async function test() {
    setTesting(true);
    setMessage("");
    setAgentReadiness(undefined);
    let effective = draft;
    try {
      if (draft.manualApiKey.trim() && draft.projectId && isDesktopRuntime()) {
        const status = await setAppCredential(draft.projectId, `ai-${draft.provider}`, draft.manualApiKey);
        effective = { ...draft, manualApiKey: "", apiCredentialConfigured: status.configured };
        setDraft(effective);
      }
      const [provider, local] = await Promise.all([
        testAiConnection(effective)
          .then((detail) => ({ status: "pass" as const, detail }))
          .catch((error) => ({
            status: "fail" as const,
            detail: error instanceof Error ? error.message : "Provider 连接失败。",
          })),
        checkSideraAgentLocalReadiness({
          databaseDir: effective.databaseDir,
          projectId: effective.projectId || "project-default",
        }).catch((error): SideraAgentLocalReadiness => {
          const detail = error instanceof Error ? error.message : "Agent 本地检测失败。";
          return {
            conversationStore: {
              status: "fail",
              code: "SIDERA_AGENT_LOCAL_READINESS_FAILED",
              detail,
              repaired: false,
            },
            piRuntime: {
              status: "fail",
              code: "SIDERA_AGENT_LOCAL_READINESS_FAILED",
              detail,
            },
          };
        }),
      ]);
      const ready = provider.status === "pass"
        && local.conversationStore.status !== "fail"
        && local.piRuntime.status === "pass";
      setAgentReadiness({ provider, local, ready });
      setMessage(ready ? "Agent 可以对话。" : "Agent 尚未就绪，请查看失败项。");
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Agent 本地检测失败。";
      setMessage("Agent 尚未就绪，请查看失败项。");
      setAgentReadiness({
        provider: { status: "fail", detail: "Provider 尚未完成检测。" },
        local: {
          conversationStore: {
            status: "fail",
            code: "SIDERA_AGENT_LOCAL_READINESS_FAILED",
            detail,
            repaired: false,
          },
          piRuntime: {
            status: "fail",
            code: "SIDERA_AGENT_LOCAL_READINESS_FAILED",
            detail,
          },
        },
        ready: false,
      });
    } finally {
      setTesting(false);
    }
  }

  async function testInstitution() {
    setInstitutionTesting(true);
    setInstitutionError("");
    try {
      setInstitutionProbe(await probeSideraInstitution("whu"));
    } catch (error) {
      setInstitutionProbe(undefined);
      setInstitutionError(error instanceof Error ? error.message : "机构资源检测失败。");
    } finally {
      setInstitutionTesting(false);
    }
  }

  async function openInstitutionUrl(url: string) {
    try {
      await openExternalUrl(url);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "机构入口打开失败。", "error");
    }
  }

  async function openInstitutionTarget(id: "database-directory" | "unified-discovery") {
    const target = institutionProbe?.navigationTargets.find((item) => item.id === id);
    if (target) {
      await openInstitutionUrl(target.openUrl);
      return;
    }
    onNotice(
      id === "database-directory"
        ? "尚未解析到正式数据库 SSO，已打开图书馆主页；请从“常用数据库”进入。"
        : "尚未解析到稳定的统一发现入口，已打开图书馆主页。",
      "info",
    );
    await openInstitutionUrl("https://www.lib.whu.edu.cn/");
  }

  async function chooseDir(key: "databaseDir" | "exportDir" | "workerTempDir" | "backupDir") {
    const dir = await chooseExportDirectory(key === "databaseDir" ? "选择 SQLite 论文库目录" : key === "workerTempDir" ? "选择任务临时目录" : key === "backupDir" ? "选择备份目录" : "选择导出目录");
    if (dir) setDraft((current) => ({ ...current, [key]: dir }));
  }

  async function saveDraft() {
    setSaving(true);
    try {
      await onSave(draft);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "设置保存失败。", "error");
    } finally {
      setSaving(false);
    }
  }

  function updateCnki(patch: Partial<AiSettings["cnki"]>) {
    setDraft((current) => ({ ...current, cnki: { ...current.cnki, ...patch } }));
  }

  function updateMysql(patch: Partial<AiSettings["mysql"]>) {
    setDraft((current) => ({ ...current, mysql: { ...current.mysql, ...patch } }));
  }

  async function chooseCnkiDriver() {
    const file = await chooseChromeDriverFile();
    if (file) updateCnki({ chromeDriverPath: file });
  }

  async function chooseCnkiDir(key: "chromeUserDataDir" | "debugDir") {
    const dir = await chooseExportDirectory(key === "chromeUserDataDir" ? "选择 Chrome 用户数据目录" : "选择 CNKI 调试快照目录");
    if (dir) updateCnki({ [key]: dir });
  }

  async function exportBackup() {
    const started = performance.now();
    try {
      const backup = await exportBackupData();
      const fileName = `research-hotspots-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      const dir = draft.backupDir || draft.exportDir || draft.databaseDir || draft.dataDir;
      await writeTextFile(dir ? `${dir}\\${fileName}` : fileName, JSON.stringify(backup, null, 2));
      await saveTaskLog({ stage: "backup", title: "IndexedDB JSON 备份", status: "done", inputSummary: "导出文献、热点、报告、任务、设置和日志。", outputSummary: dir ? `${dir}\\${fileName}` : fileName, rawOutput: JSON.stringify({ fileName, version: backup.version, exportedAt: backup.exportedAt }, null, 2), durationMs: Math.round(performance.now() - started) });
      await onRefresh();
      onNotice("JSON 备份已导出。");
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "备份导出失败。";
      await saveTaskLog({ stage: "backup", title: "IndexedDB JSON 备份", status: "failed", inputSummary: "导出 IndexedDB 备份。", outputSummary: "", error: errorMessage, durationMs: Math.round(performance.now() - started) });
      await onRefresh();
      onNotice(errorMessage, "error");
    }
  }

  async function exportSqliteBackup() {
    const started = performance.now();
    try {
      const result = await backupPaperLibrary({ databaseDir: draft.databaseDir, backupDir: draft.backupDir || draft.exportDir || draft.databaseDir, projectId: draft.projectId });
      await saveTaskLog({
        stage: "backup",
        title: "SQLite 论文库备份",
        status: "done",
        inputSummary: `数据库=${result.databasePath}`,
        outputSummary: result.backupPath,
        rawOutput: JSON.stringify(result, null, 2),
        durationMs: Math.round(performance.now() - started),
      });
      await onRefresh();
      onNotice(result.summary);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "SQLite 论文库备份失败。";
      await saveTaskLog({ stage: "backup", title: "SQLite 论文库备份", status: "failed", inputSummary: draft.databaseDir || "默认 SQLite 目录", outputSummary: "", error: errorMessage, durationMs: Math.round(performance.now() - started) });
      await onRefresh();
      onNotice(errorMessage, "error");
    }
  }

  async function restoreSqliteBackup() {
    const backupPath = await chooseSqliteBackupFile();
    if (!backupPath) return;
    const started = performance.now();
    try {
      onNotice("正在检查 SQLite 备份完整性…");
      const inspection = await inspectPaperLibraryBackup({ backupPath, projectId: draft.projectId });
      const snapshotSummary = inspection.snapshotId
        ? `${inspection.hotspotCount} 个热点、${inspection.membershipCount} 条归属`
        : "无 V20 快照；恢复后需要重新运行热点建模";
      onNotice(`SQLite 备份检查通过：${inspection.paperCount.toLocaleString()} 篇论文，${snapshotSummary}。`);
      if (!(await confirmDesktopAction(
        `确认恢复这个 SQLite 备份？\n\n论文：${inspection.paperCount.toLocaleString()} 篇\n项目：${inspection.projectCount}\n快照：${snapshotSummary}\n\n当前论文库会先保留为安全副本。`,
        "确认恢复 SQLite 主库",
      ))) return;
      const result = await restorePaperLibrary({ databaseDir: draft.databaseDir, backupPath, projectId: draft.projectId });
      await saveTaskLog({
        stage: "restore",
        title: "SQLite 论文库恢复",
        status: "done",
        inputSummary: backupPath,
        outputSummary: result.summary,
        rawOutput: JSON.stringify(result, null, 2),
        durationMs: Math.round(performance.now() - started),
      });
      await onRefresh();
      onNotice(result.previousBackupPath ? `${result.summary} 恢复前副本：${result.previousBackupPath}` : result.summary);
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : "SQLite 论文库恢复失败。";
      const errorMessage = rawMessage.includes("LIBRARY_BUSY") ? "论文库正在执行导入、清洗或聚类，请任务完成后再恢复。" : rawMessage;
      await saveTaskLog({ stage: "restore", title: "SQLite 论文库恢复", status: "failed", inputSummary: backupPath, outputSummary: "", error: errorMessage, durationMs: Math.round(performance.now() - started) });
      await onRefresh();
      onNotice(errorMessage, "error");
    }
  }

  async function restoreBackup(file?: File) {
    if (!file) return;
    const started = performance.now();
    try {
      const backup = JSON.parse(await file.text()) as DataBackup;
      const projectCount = Array.isArray(backup.projects) ? backup.projects.length : 1;
      const paperCount = Array.isArray(backup.papers) ? backup.papers.length : 0;
      const reportCount = Array.isArray(backup.reports) ? backup.reports.length : 0;
      if (!(await confirmDesktopAction(
        `确认用这个 JSON 备份替换当前工作台数据？\n\n项目：${projectCount}\n文献：${paperCount.toLocaleString()}\n报告：${reportCount}\n\n恢复采用原子事务；V20 热点缓存将从 SQLite 重新同步。`,
        "确认恢复 JSON 备份",
      ))) return;
      const result = await restoreBackupData(backup);
      if (isDesktopRuntime()) {
        const restoredSettings = await getAiSettings();
        const restoredProjectId = restoredSettings.projectId || draft.projectId || "project-default";
        const [apiStatus, mysqlStatus] = await Promise.all([
          getAppCredentialStatus(restoredProjectId, `ai-${restoredSettings.provider}`),
          getAppCredentialStatus(restoredProjectId, "mysql"),
        ]);
        await saveAiSettings({
          ...restoredSettings,
          apiCredentialConfigured: apiStatus.configured,
          mysql: { ...restoredSettings.mysql, credentialConfigured: mysqlStatus.configured, password: "" },
        });
      }
      await saveTaskLog({ stage: "restore", title: "IndexedDB JSON 恢复", status: "done", inputSummary: file.name, outputSummary: `文献=${result.paperCount}，热点=${result.hotspotCount}，报告=${result.reportCount}，日志=${result.taskLogCount}`, rawInput: file.name, durationMs: Math.round(performance.now() - started) });
      await onRefresh();
      onNotice("JSON 备份已恢复。");
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "备份恢复失败。";
      await saveTaskLog({ stage: "restore", title: "IndexedDB JSON 恢复", status: "failed", inputSummary: file.name, outputSummary: "", error: errorMessage, durationMs: Math.round(performance.now() - started) });
      await onRefresh();
      onNotice(errorMessage, "error");
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = "";
    }
  }

  const aiReady = Boolean(draft.apiCredentialConfigured || draft.manualApiKey.trim() || draft.useEnvKey);
  const directoryCount = [draft.databaseDir, draft.exportDir, draft.workerTempDir, draft.backupDir].filter(Boolean).length;
  const hasUnsavedChanges = JSON.stringify(draft) !== JSON.stringify(settings);

  return (
    <div className="page-grid settings-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">本地配置</p>
          <h1>系统设置</h1>
          <p className="page-subtitle">配置模型服务与本地目录；高级数据源和备份恢复可按需展开。</p>
        </div>
        <button className="primary-action h-10 gap-2" onClick={() => void saveDraft()} disabled={saving || !hasUnsavedChanges}>
          {saving ? <Loader2 className="animate-spin" size={16} /> : hasUnsavedChanges ? <Save size={16} /> : <CheckCircle2 size={16} />}
          {saving ? "正在保存" : hasUnsavedChanges ? "保存设置" : "设置已保存"}
        </button>
      </header>
      <div className="settings-layout">
        <div className="settings-main">
          <section className="panel-card settings-section">
            <div className="settings-section-header">
              <div>
                <div className="panel-title"><Settings size={17} />模型服务</div>
                <p>配置报告生成使用的模型和认证方式。</p>
              </div>
              <button className="secondary-action h-9 gap-2" onClick={() => void test()} disabled={testing}>
                {testing ? <Loader2 className="animate-spin" size={15} /> : <Play size={15} />}
                {testing ? "正在检测" : "检测 Agent"}
              </button>
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <label className="field-label">
                服务商
                <SelectControl
                  className="h-11 text-sm"
                  value={draft.provider}
                  options={[{ value: "deepseek", label: "DeepSeek" }, { value: "openai-compatible", label: "OpenAI 兼容模型" }]}
                  onChange={(value) => setDraft({ ...draft, provider: value as AiSettings["provider"] })}
                />
              </label>
              <label className="field-label">模型名称<input className="field-control h-11 px-3" value={draft.model} onChange={(event) => setDraft({ ...draft, model: event.target.value })} /></label>
              <label className="field-label">
                Pi 提示缓存
                <SelectControl
                  className="h-11 text-sm"
                  value={draft.sideraCacheRetention}
                  options={[
                    { value: "long", label: "长缓存（默认，推荐）" },
                    { value: "auto", label: "兼容模式（上游不支持长缓存时使用）" },
                  ]}
                  onChange={(value) => setDraft({ ...draft, sideraCacheRetention: value === "long" ? "long" : "auto" })}
                />
              </label>
              <label className="field-label">服务地址（Base URL）<input className="field-control h-11 px-3" value={draft.baseUrl} onChange={(event) => setDraft({ ...draft, baseUrl: event.target.value })} /></label>
              <label className="field-label lg:col-span-2">API 密钥<input className="field-control h-11 px-3" type="password" value={draft.manualApiKey} onChange={(event) => setDraft({ ...draft, manualApiKey: event.target.value })} placeholder={draft.apiCredentialConfigured ? "已安全保存到 Windows 凭据管理器；输入新值可替换" : "输入后保存到 Windows 凭据管理器"} /></label>
              <label className="field-label">生成温度<input className="field-control h-11 px-3" type="number" step={0.05} min={0} max={1} value={draft.temperature} onChange={(event) => setDraft({ ...draft, temperature: Number(event.target.value) })} /></label>
              <label className="settings-toggle-row"><input type="checkbox" checked={draft.useEnvKey} onChange={(event) => setDraft({ ...draft, useEnvKey: event.target.checked })} />允许后端开发环境读取 DEEPSEEK_API_KEY</label>
            </div>
            {message && (
              <div
                className={`settings-connection-message ${agentReadiness?.ready ? "is-ready" : "is-failed"}`}
                role={agentReadiness?.ready ? "status" : "alert"}
              >
                <strong>{message}</strong>
              </div>
            )}
            {agentReadiness ? (
              <div className="settings-agent-readiness" aria-label="Agent 可用性检测结果">
                <AgentReadinessRow
                  label="Provider"
                  status={agentReadiness.provider.status}
                  summary={agentReadiness.provider.status === "pass" ? "连接正常" : "连接失败"}
                  detail={agentReadiness.provider.detail}
                />
                <AgentReadinessRow
                  label="会话存储"
                  status={agentReadiness.local.conversationStore.status}
                  summary={agentReadiness.local.conversationStore.status === "repaired"
                    ? "已原地修复"
                    : agentReadiness.local.conversationStore.status === "pass"
                      ? "可用"
                      : "不可用"}
                  detail={agentReadiness.local.conversationStore.detail}
                  code={agentReadiness.local.conversationStore.code}
                />
                <AgentReadinessRow
                  label="Pi 运行时"
                  status={agentReadiness.local.piRuntime.status}
                  summary={agentReadiness.local.piRuntime.status === "pass" ? "可用" : "不可用"}
                  detail={agentReadiness.local.piRuntime.detail}
                  code={agentReadiness.local.piRuntime.code}
                />
              </div>
            ) : null}
          </section>

          <section className="panel-card settings-section settings-institution-section">
            <div className="settings-section-header">
              <div>
                <div className="panel-title"><Network size={17} />武汉大学机构资源</div>
                <p>aTrust 登录由学校客户端完成；这里仅检测客户端与公开入口，不读取 Cookie，也不判断浏览器是否已经登录。</p>
              </div>
              <button className="secondary-action h-9 gap-2" onClick={() => void testInstitution()} disabled={institutionTesting}>
                {institutionTesting ? <Loader2 className="animate-spin" size={15} /> : <ShieldCheck size={15} />}
                {institutionTesting ? "正在检测" : institutionProbe ? "重新检测" : "检测机构资源"}
              </button>
            </div>
            <div className="settings-institution-actions">
              <button type="button" className="primary-action h-9 gap-2" onClick={onOpenInstitutionResources}>
                <Network size={15} />前往机构资源
              </button>
              <button type="button" className="secondary-action h-9 gap-2" onClick={() => void openInstitutionUrl("https://www.lib.whu.edu.cn/")}>
                <Globe2 size={15} />在系统浏览器打开图书馆
              </button>
              <button type="button" className="secondary-action h-9 gap-2" onClick={() => void openInstitutionTarget("database-directory")}>
                <BookOpen size={15} />{institutionProbe?.navigationTargets.some((item) => item.id === "database-directory") ? "在系统浏览器打开数据库导航" : "在系统浏览器从图书馆进入数据库"}
              </button>
            </div>
            <div className="settings-agent-readiness" aria-label="应用内机构会话状态">
              <AgentReadinessRow
                label="数据库 SSO 会话"
                status={institutionAuthRowStatus(institutionSession?.databaseAuth.status)}
                summary={institutionAuthSummary(institutionSession?.databaseAuth.status)}
                detail={institutionAuthDetail(institutionSession?.databaseAuth, "数据库检索")}
                code={institutionSession?.databaseAuth.status === "failed"
                  || institutionSession?.databaseAuth.status === "cancelled"
                  ? institutionSession.databaseAuth.code
                  : undefined}
              />
              <AgentReadinessRow
                label="统一发现机构全文身份"
                status={institutionAuthRowStatus(institutionSession?.academicDiscoveryAuth.status)}
                summary={institutionAuthSummary(institutionSession?.academicDiscoveryAuth.status)}
                detail={institutionAuthDetail(institutionSession?.academicDiscoveryAuth, "统一发现机构全文")}
                code={institutionSession?.academicDiscoveryAuth.status === "failed"
                  || institutionSession?.academicDiscoveryAuth.status === "cancelled"
                  ? institutionSession.academicDiscoveryAuth.code
                  : undefined}
              />
              <AgentReadinessRow
                label="个人图书馆会话"
                status={institutionAuthRowStatus(institutionSession?.libraryAccountAuth.status)}
                summary={institutionAuthSummary(institutionSession?.libraryAccountAuth.status)}
                detail={institutionAuthDetail(institutionSession?.libraryAccountAuth, "个人图书馆")}
                code={institutionSession?.libraryAccountAuth.status === "failed"
                  || institutionSession?.libraryAccountAuth.status === "cancelled"
                  ? institutionSession.libraryAccountAuth.code
                  : undefined}
              />
            </div>
            {institutionError ? <div className="settings-connection-message is-failed" role="alert"><strong>{institutionError}</strong></div> : null}
            {institutionProbe ? (
              <>
                <div
                  className={`settings-connection-message ${institutionProbe.status === "ready" ? "is-ready" : institutionProbe.status === "unavailable" ? "is-failed" : "is-partial"}`}
                  role={institutionProbe.status === "unavailable" ? "alert" : "status"}
                >
                  <strong>{institutionProbe.summary}</strong>
                  <small>检测时间：{new Date(institutionProbe.checkedAtMs).toLocaleString()}</small>
                </div>
                <div className="settings-agent-readiness" aria-label="武汉大学机构资源检测结果">
                  <AgentReadinessRow
                    label="aTrust 客户端"
                    status={institutionClientRowStatus(institutionProbe.client.status)}
                    summary={institutionClientSummary(institutionProbe.client.status)}
                    detail={institutionProbe.client.executablePath
                      ? `${institutionProbe.client.detail} 路径：${institutionProbe.client.executablePath}`
                      : institutionProbe.client.detail}
                    code={institutionProbe.client.code}
                  />
                  {institutionProbe.endpoints.map((endpoint) => (
                    <AgentReadinessRow
                      key={endpoint.id}
                      label={endpoint.label}
                      status={institutionEndpointRowStatus(endpoint.status)}
                      summary={institutionEndpointSummary(endpoint.status, endpoint.code)}
                      detail={`${endpoint.detail}${endpoint.detectedEntry ? ` 已解析入口：${endpoint.detectedEntry}` : ""}${endpoint.latencyMs != null ? ` 耗时：${endpoint.latencyMs} ms。` : ""}`}
                      code={endpoint.code}
                    />
                  ))}
                </div>
                <div className="settings-institution-capabilities" aria-label="机构资源能力报告">
                  <div className="settings-institution-capabilities__header">
                    <div>
                      <span>全馆能力报告</span>
                      <strong>{institutionRouteLabel(institutionProbe.capabilities.routeRecommendation)}</strong>
                    </div>
                    <small>{institutionProbe.capabilities.catalogEntryCount != null
                      ? `识别 ${institutionProbe.capabilities.catalogEntryCount.toLocaleString()} 条目录记录`
                      : "目录数量待公开入口解析"}</small>
                  </div>
                  <div className="settings-institution-capabilities__grid">
                    <InstitutionCapability label="统一发现" status={institutionProbe.capabilities.unifiedDiscovery} />
                    <InstitutionCapability label="题录导出" status={institutionProbe.capabilities.metadataExport} />
                    <InstitutionCapability label="在线跳转" status={institutionProbe.capabilities.onlineNavigation} />
                    <InstitutionCapability label="全文解析入口" status={institutionProbe.capabilities.fullTextResolution} />
                    <InstitutionCapability label="专用适配器" status={institutionProbe.capabilities.dedicatedAdapters} />
                  </div>
                  {institutionProbe.catalog.structured ? (
                    <div className="settings-institution-catalog">
                      <span>结构化目录样例</span>
                      <strong>{institutionProbe.catalog.sampleEntries.map((entry) => entry.name).join(" · ")}</strong>
                      {institutionProbe.catalog.categories.length > 0 ? (
                        <small>类别：{institutionProbe.catalog.categories.join("、")}</small>
                      ) : null}
                    </div>
                  ) : null}
                  <p>以上是无 Cookie 的入口与能力探测，不代表系统浏览器或应用内会话已经登录。真实会话状态以上方“应用内机构会话”为准。</p>
                </div>
              </>
            ) : (
              <p className="settings-institution-empty">重新检测只刷新 aTrust 与公开入口状态，不会读取系统浏览器或应用内 WebView 的 Cookie，也不会改变登录状态。</p>
            )}
          </section>

          <section className="panel-card settings-section">
            <div className="settings-section-header">
              <div>
                <div className="panel-title"><Database size={17} />本地目录</div>
                <p>论文库、导出、临时文件和备份分别保存到指定目录。</p>
              </div>
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <DirField label="SQLite 论文库目录" value={draft.databaseDir} onChange={(value) => setDraft({ ...draft, databaseDir: value })} onChoose={() => void chooseDir("databaseDir")} />
              <DirField label="导出目录" value={draft.exportDir} onChange={(value) => setDraft({ ...draft, exportDir: value })} onChoose={() => void chooseDir("exportDir")} />
              <DirField label="任务临时目录" value={draft.workerTempDir} onChange={(value) => setDraft({ ...draft, workerTempDir: value })} onChoose={() => void chooseDir("workerTempDir")} />
              <DirField label="备份目录" value={draft.backupDir} onChange={(value) => setDraft({ ...draft, backupDir: value })} onChoose={() => void chooseDir("backupDir")} />
              <label className="field-label">
                语义建模设备
                <SelectControl
                  className="h-11 text-sm"
                  value={draft.semanticEmbeddingDevice}
                  options={[
                    { value: "cpu", label: "CPU（默认稳定）" },
                    {
                      value: "gpu",
                      label: semanticCapabilities?.gpuAvailable
                        ? "GPU（DirectML，失败回退 CPU）"
                        : "GPU（当前安装不可用）",
                      description: semanticCapabilities?.gpuAvailable
                        ? "使用 Full 安装包内置的 DirectML 模型。"
                        : "Lite 仅内置 CPU 模型；安装 Full 后可启用。",
                      disabled: !semanticCapabilities?.gpuAvailable,
                    },
                  ]}
                  onChange={(value) => setDraft({ ...draft, semanticEmbeddingDevice: value === "gpu" ? "gpu" : "cpu" })}
                />
                <span className="text-xs leading-5 text-ink/40">
                  {semanticCapabilities
                    ? semanticCapabilities.gpuAvailable
                      ? "当前安装包含 CPU 与 DirectML GPU 模型。"
                      : semanticCapabilities.cpuAvailable
                        ? "当前安装为 CPU 模型版本；GPU 建模仅在 Full 安装包中提供。"
                        : "未检测到语义模型资源，热点建模前请修复安装。"
                    : "正在检查本地语义模型资源…"}
                </span>
              </label>
            </div>
          </section>

          <FoldSection title="高级数据源" right={<span className="text-xs font-normal text-ink/40">MySQL · CNKI</span>}>
            <section className="settings-advanced-source">
              <div className="settings-subsection-heading"><Database size={16} />MySQL 导入源</div>
              <p>只作为按需导入源；导入后程序仍以 SQLite 为主库。密码留空时尝试环境变量 MYSQL_PASSWORD 或 DB_PASSWORD。</p>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <label className="field-label">主机地址<input className="field-control h-11 px-3" value={draft.mysql.host} onChange={(event) => updateMysql({ host: event.target.value })} placeholder="127.0.0.1" /></label>
                <label className="field-label">端口<input className="field-control h-11 px-3" type="number" min={1} max={65535} value={draft.mysql.port} onChange={(event) => updateMysql({ port: Number(event.target.value) || 3306 })} /></label>
                <label className="field-label">用户名<input className="field-control h-11 px-3" value={draft.mysql.user} onChange={(event) => updateMysql({ user: event.target.value })} placeholder="root" /></label>
                <label className="field-label">数据库<input className="field-control h-11 px-3" value={draft.mysql.database} onChange={(event) => updateMysql({ database: event.target.value })} placeholder="research_hotspots" /></label>
                <label className="field-label">密码<input className="field-control h-11 px-3" type="password" value={draft.mysql.password} onChange={(event) => updateMysql({ password: event.target.value })} placeholder={draft.mysql.credentialConfigured ? "已安全保存；输入新值可替换" : "输入后保存到 Windows 凭据管理器"} /></label>
                <label className="field-label">每批数量<input className="field-control h-11 px-3" type="number" min={100} max={5000} step={100} value={draft.mysql.batchSize} onChange={(event) => updateMysql({ batchSize: Math.max(100, Math.min(5000, Number(event.target.value) || 1000)) })} /></label>
              </div>
            </section>

            <section className="settings-advanced-source settings-advanced-source-divider">
              <div className="settings-subsection-heading"><Search size={16} />CNKI 后台检索</div>
              <p>仅复用本机已有合法访问权限；不保存账号密码，也不自动处理验证码或访问限制。</p>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <DirField label="ChromeDriver 路径" value={draft.cnki.chromeDriverPath} onChange={(value) => updateCnki({ chromeDriverPath: value })} onChoose={() => void chooseCnkiDriver()} />
                <DirField label="Chrome 用户数据目录" value={draft.cnki.chromeUserDataDir} onChange={(value) => updateCnki({ chromeUserDataDir: value })} onChoose={() => void chooseCnkiDir("chromeUserDataDir")} />
                <label className="field-label">Chrome 配置文件<input className="field-control h-11 px-3" value={draft.cnki.chromeProfile} onChange={(event) => updateCnki({ chromeProfile: event.target.value })} placeholder="Default" /></label>
                <DirField label="调试快照目录" value={draft.cnki.debugDir} onChange={(value) => updateCnki({ debugDir: value })} onChoose={() => void chooseCnkiDir("debugDir")} />
                <label className="field-label">等待超时（秒）<input className="field-control h-11 px-3" type="number" min={3} max={120} value={draft.cnki.waitTimeoutSec} onChange={(event) => updateCnki({ waitTimeoutSec: Number(event.target.value) })} /></label>
                <label className="field-label">页面加载超时（秒）<input className="field-control h-11 px-3" type="number" min={5} max={180} value={draft.cnki.pageLoadTimeoutSec} onChange={(event) => updateCnki({ pageLoadTimeoutSec: Number(event.target.value) })} /></label>
                <label className="field-label">隐式等待（秒）<input className="field-control h-11 px-3" type="number" min={0} max={30} value={draft.cnki.implicitWaitSec} onChange={(event) => updateCnki({ implicitWaitSec: Number(event.target.value) })} /></label>
                <label className="settings-toggle-row"><input type="checkbox" checked={draft.cnki.headless} onChange={(event) => updateCnki({ headless: event.target.checked })} />启用后台模式</label>
              </div>
            </section>
          </FoldSection>

          <FoldSection title="备份与恢复" right={<span className="text-xs font-normal text-ink/40">JSON · SQLite</span>}>
            <div className="settings-backup-grid">
              <section>
                <div className="settings-subsection-heading"><Download size={16} />创建备份</div>
                <p>分别备份轻量状态数据与 SQLite 论文主库。</p>
                <div className="settings-action-row">
                  <button className="secondary-action h-9 gap-2" onClick={() => void exportBackup()}><Download size={15} />导出 JSON 备份</button>
                  <button className="secondary-action h-9 gap-2" onClick={() => void exportSqliteBackup()}><Database size={15} />备份 SQLite 主库</button>
                </div>
              </section>
              <section>
                <div className="settings-subsection-heading"><FileUp size={16} />恢复数据</div>
                <p>恢复会改变当前项目数据，请确认备份文件和项目范围。</p>
                <div className="settings-action-row">
                  <input ref={restoreInputRef} className="hidden" type="file" accept=".json,application/json" onChange={(event) => void restoreBackup(event.target.files?.[0])} />
                  <button className="secondary-action h-9 gap-2" onClick={() => restoreInputRef.current?.click()}><FileUp size={15} />恢复 JSON 备份</button>
                  <button className="secondary-action h-9 gap-2" onClick={() => void restoreSqliteBackup()}><FileUp size={15} />恢复 SQLite 主库</button>
                </div>
              </section>
            </div>
          </FoldSection>
        </div>

        <aside className="settings-side">
          <div className="settings-summary-header">
            <div className="panel-title"><ShieldCheck size={17} />配置概览</div>
            <span className={hasUnsavedChanges ? "settings-unsaved" : "settings-saved"}>{hasUnsavedChanges ? "有未保存修改" : "已保存"}</span>
          </div>
          <div className="settings-summary-list">
            <div className="settings-summary-row">
              <span>AI 密钥</span>
              <strong className={aiReady ? "text-cyan/85" : "text-amber/85"}>{aiReady ? "已就绪" : "未配置"}</strong>
              <small>{aiReady ? "可以测试连接并生成报告" : "报告生成前需要配置密钥"}</small>
            </div>
            <div className="settings-summary-row">
              <span>本地目录</span>
              <strong>{directoryCount}/4 已明确</strong>
              <small>空目录将沿用程序默认位置</small>
            </div>
            <div className="settings-summary-row">
              <span>当前模型</span>
              <strong>{draft.model || "未填写"}</strong>
              <small>{draft.baseUrl || "尚未填写服务地址"}</small>
            </div>
          </div>
          <p className="settings-summary-note">设置按当前项目保存在本机；数据库、导出和备份目录建议优先放在 D 盘。</p>
        </aside>
      </div>
    </div>
  );
}

function AgentReadinessRow({
  label,
  status,
  summary,
  detail,
  code,
}: {
  label: string;
  status: "pass" | "repaired" | "partial" | "fail";
  summary: string;
  detail: string;
  code?: string;
}) {
  const successful = status === "pass" || status === "repaired";
  return (
    <div className="settings-agent-readiness__row" data-status={status}>
      <span className="settings-agent-readiness__icon" aria-hidden="true">
        {successful ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
      </span>
      <div>
        <span>{label}</span>
        <strong>{summary}</strong>
        {code ? (
          <details>
            <summary>技术详情 · {code}</summary>
            <pre>{detail}</pre>
          </details>
        ) : (
          <small>{detail}</small>
        )}
      </div>
    </div>
  );
}

function institutionAuthRowStatus(
  status?: SideraInstitutionAuthStatus,
): "pass" | "partial" | "fail" {
  if (status === "ready") return "pass";
  if (status === "failed") return "fail";
  return "partial";
}

function institutionAuthSummary(status?: SideraInstitutionAuthStatus) {
  if (status === "ready") return "已就绪";
  if (status === "starting" || status === "login-required") return "正在登录";
  if (status === "cancelled") return "已取消";
  if (status === "failed") return "异常";
  return "未初始化";
}

function institutionAuthDetail(
  auth: SideraInstitutionAuthState | undefined,
  label: string,
) {
  if (!auth || auth.status === "idle") {
    return `${label}会话尚未创建；系统浏览器登录状态不会迁移到 Sidera。`;
  }
  if (auth.status === "ready") {
    return `${label}会话可用${auth.currentHost ? `，当前站点：${auth.currentHost}` : ""}。`;
  }
  return auth.message;
}

function institutionClientRowStatus(status: SideraInstitutionClientStatus): "pass" | "partial" | "fail" {
  if (status === "installed-running" || status === "running-path-unknown") return "pass";
  if (status === "installed-stopped") return "partial";
  return "fail";
}

function institutionClientSummary(status: SideraInstitutionClientStatus) {
  if (status === "installed-running") return "已安装并运行";
  if (status === "running-path-unknown") return "正在运行";
  if (status === "installed-stopped") return "已安装，未运行";
  if (status === "detection-failed") return "检测失败";
  return "未检测到";
}

function institutionEndpointRowStatus(status: SideraInstitutionEndpointStatus): "pass" | "partial" | "fail" {
  if (status === "native-direct") return "pass";
  if (status === "browser-required" || status === "unresolved") return "partial";
  return "fail";
}

function institutionEndpointSummary(status: SideraInstitutionEndpointStatus, code?: string) {
  if (code === "SIDERA_INSTITUTION_DATABASE_SSO_REQUIRED") return "正式 SSO 路由已解析";
  if (code === "SIDERA_INSTITUTION_DISCOVERY_UNRESOLVED") return "公开统一发现入口尚未解析";
  if (code === "SIDERA_INSTITUTION_DATABASE_CONFIG_UNRESOLVED") return "正式 SSO 入口待解析";
  if (code === "SIDERA_INSTITUTION_DATABASE_CONFIG_FETCH_FAILED") return "官网配置读取失败";
  if (status === "native-direct") return "后台可直接读取";
  if (status === "browser-required") return "需要交互式页面确认";
  if (status === "unresolved") return "入口待解析";
  return "当前不可达";
}

function institutionCapabilityLabel(status: SideraInstitutionCapabilityStatus) {
  if (status === "available") return "可用";
  if (status === "browser-required") return "交互页面确认";
  return "待确认";
}

function institutionRouteLabel(route: SideraInstitutionProbeResult["capabilities"]["routeRecommendation"]) {
  if (route === "direct-unified-search") return "建议：统一检索直连";
  if (route === "hybrid") return "建议：元数据直连＋浏览器全文";
  return "建议：可见浏览器＋题录导入";
}

function InstitutionCapability({ label, status }: { label: string; status: SideraInstitutionCapabilityStatus }) {
  return (
    <div data-status={status}>
      <span>{label}</span>
      <strong>{institutionCapabilityLabel(status)}</strong>
    </div>
  );
}

function AboutView({
  settings,
  libraryStatus,
  hotspots,
  reports,
}: {
  settings: AiSettings | null;
  libraryStatus: PaperLibraryStatus | null;
  hotspots: Hotspot[];
  reports: ResearchReport[];
}) {
  const layers = [
    ["前端", "React 19 + Vite + Tailwind CSS + lucide-react + Three.js App17GalaxyCanvas"],
    ["桌面后端", "Tauri 2 / Rust / SQLite，负责窗口、文件写入、本地论文库、目录选择、健康检查与 Python worker 调用"],
    ["本地数据", "SQLite 保存 10 万级 papers 主库；IndexedDB / idb 保存 hotspots、reports、pipelineJobs、settings、taskLogs"],
    ["Python worker", "workers/task_worker.py 调度 cleaner_worker.py 与 cluster_worker.py"],
    ["历史方案", "Streamlit / Docker / MySQL 文件保留为 legacy 参考，不作为桌面端运行依赖"],
  ];
  const dependencies = ["@tauri-apps/api / cli / dialog / opener", "react / react-dom", "three", "vite / typescript", "tailwindcss / postcss / autoprefixer", "idb", "lucide-react", "rusqlite bundled SQLite", "Python stdlib worker scripts"];
  const releaseChecks = [
    ["版本统一", `package / Vite / Cargo / Tauri 均使用 v${__APP_VERSION__}`],
    ["桌面打包", "Tauri release exe，最终检查 Windows GUI 子系统，避免额外 cmd 窗口"],
    ["主数据层", "SQLite 承载论文主库，健康检查覆盖数据库目录可写性"],
    ["轻量状态层", "IndexedDB 保存项目、热点、报告、任务日志和设置，可导出 JSON 备份"],
    ["备份恢复", "设置页提供 JSON 备份恢复与 SQLite 主库备份恢复"],
    ["性能验收", "健康检查页保留 10 万级 SQLite 压力测试入口"],
    ["视觉主线", "全局暗色高质感界面，星图沿用锐利深空科研星场方向"],
    ["依赖边界", "不新增大型运行时依赖，legacy Python/Docker/MySQL 文件不作为桌面端主依赖"],
  ];
  const paperCount = libraryStatus?.paperCount ?? 0;
  const largeLibraryReady = paperCount >= 100_000;
  const evidenceHotspots = hotspots.filter((hotspot) => {
    const representativeIds = new Set([
      ...(hotspot.analysis?.evidencePaperIds ?? []),
      ...hotspot.evolution.flatMap((item) => item.representativeIds),
    ]);
    return representativeIds.size > 0 && hotspot.evolution.length > 0 && (hotspot.sourceDistribution?.length ?? 0) > 0;
  });
  const starMapEvidenceReady = largeLibraryReady && evidenceHotspots.length >= 10;
  const reportEvidenceReady = reports.some((report) => {
    const profile = report.evidenceProfile;
    return Boolean(profile && profile.paperCount >= 3 && profile.representativePaperIds.length >= 3 && report.metrics.citationAccuracy >= 0.8);
  });
  const aiConfigured = Boolean(settings?.apiCredentialConfigured || settings?.useEnvKey);
  const runtimeSummary = [
    ["当前 SQLite 论文", paperCount.toLocaleString()],
    ["热点证据覆盖", `${evidenceHotspots.length}/${hotspots.length}`],
    ["证据型报告", `${reports.filter((report) => report.evidenceProfile).length}/${reports.length}`],
    ["AI Key", aiConfigured ? "已配置" : "未配置"],
  ];
  const terminalReadiness = [
    {
      area: "真实 10 万级论文源",
      state: largeLibraryReady ? "规模达标" : paperCount > 0 ? "小库运行" : "待导入",
      tone: largeLibraryReady ? "ok" : "warn",
      detail: largeLibraryReady ? `当前 SQLite 主库已有 ${paperCount.toLocaleString()} 篇文献，已达到终局规模门槛；仍需用终局验收脚本证明源文件非 sample/demo。` : "需要接入非 sample/demo 的真实 CSV、JSONL、BibTeX 或 RIS 文件，并通过 100000+ 有效行预检。",
      evidence: "pnpm discover:real-data / pnpm acceptance:terminal-config",
    },
    {
      area: "SQLite 主库导入",
      state: largeLibraryReady ? "已达规模" : paperCount > 0 ? "样例/小库" : "未导入",
      tone: largeLibraryReady ? "ok" : "warn",
      detail: largeLibraryReady ? `当前项目主库 paperCount=${paperCount.toLocaleString()}；下一步应跑 audit_library 证明索引、查询和聚类烟测。` : "当前样例链路可跑通，但最终完成必须证明真实导入库中 paperCount >= 100000。",
      evidence: "outputs/v20_sqlite_library_audit_final.json",
    },
    {
      area: "科研星图语义证据",
      state: starMapEvidenceReady ? "证据充足" : evidenceHotspots.length > 0 ? "局部具备" : "待聚类",
      tone: starMapEvidenceReady ? "ok" : "warn",
      detail: starMapEvidenceReady ? `已有 ${evidenceHotspots.length} 个热点带代表论文、年度演化和来源分布，可进入真实星图导出验收。` : "星图 UI 与全屏交互已有烟测，最终还需真实热点、代表论文 ID、年度演化和来源分布覆盖。",
      evidence: "outputs/v20_star_map_export_final.json",
    },
    {
      area: "热点证据包",
      state: evidenceHotspots.length >= 1 ? "可抽取" : "待生成",
      tone: evidenceHotspots.length >= 1 && largeLibraryReady ? "ok" : "warn",
      detail: evidenceHotspots.length >= 1 ? `当前内存热点中已有 ${evidenceHotspots.length} 个具备基础证据结构；终局仍需从真实 SQLite 导出证据包。` : "需要从真实 SQLite 热点导出代表论文、缺失 ID 检查、相似热点、年度趋势和来源分布。",
      evidence: "outputs/v20_hotspot_evidence_final.json",
    },
    {
      area: "报告证据链",
      state: reportEvidenceReady ? "已有证据报告" : reports.length > 0 ? "待审计" : "待生成",
      tone: reportEvidenceReady && largeLibraryReady ? "ok" : "warn",
      detail: reportEvidenceReady ? "已发现包含证据概览、代表论文和较高引用准确度的报告；终局仍需绑定真实 10 万级热点证据链。" : "报告结构已可审计，最终必须绑定真实热点证据并通过引用、参考文献和语义章节检查。",
      evidence: "outputs/v20_report_export_audit_final.json",
    },
    {
      area: "Live AI 配置",
      state: aiConfigured ? "已配置待验收" : "待配置",
      tone: "warn",
      detail: aiConfigured ? "检测到环境变量或手动 Key；最终仍需要执行一次 network-enabled live smoke，证明报告生成可用。" : "需要用户确认可用的 VITE_DEEPSEEK_* 或手动 Key，并执行一次 network-enabled smoke。",
      evidence: "outputs/v20_ai_live_report_smoke.json",
    },
    {
      area: "工程与打包",
      state: "已证明",
      tone: "ok",
      detail: "版本统一、GUI 子系统、样例验收、导入恢复、100000 行压力测试和配置校验已有证据。",
      evidence: "outputs/V20_GOAL_READINESS_AUDIT.md",
    },
  ];

  return (
    <div className="page-grid">
      <header className="page-header">
        <div>
          <p className="eyebrow">About V20</p>
          <h1>版本 / 架构 / 依赖</h1>
          <p className="page-subtitle">当前主线是 Tauri exe。V20 聚焦最终工程收尾：版本、依赖、数据目录、备份恢复、健康检查和打包产物保持清晰可靠。</p>
        </div>
        <div className="flex flex-wrap gap-2"><span className="quiet-chip">v{__APP_VERSION__}</span><span className="quiet-chip">build {formatDateTime(__BUILD_TIME__)}</span></div>
      </header>
      <section className="panel-card"><div className="panel-title"><Network size={17} />架构分层</div><div className="mt-4 grid gap-3 lg:grid-cols-2">{layers.map(([name, detail]) => <div key={name} className="mini-card"><div className="text-sm font-medium text-ink">{name}</div><div className="mt-2 text-sm leading-6 text-ink/55">{detail}</div></div>)}</div></section>
      <section className="panel-card"><div className="panel-title"><CheckCircle2 size={17} />V20 最终工程验收清单</div><div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">{releaseChecks.map(([name, detail]) => <div key={name} className="mini-card"><div className="text-sm font-medium text-ink">{name}</div><div className="mt-2 text-sm leading-6 text-ink/55">{detail}</div></div>)}</div></section>
      <section className="panel-card">
        <div className="panel-title"><ShieldCheck size={17} />终极目标就绪矩阵</div>
        <p className="mt-3 max-w-4xl text-sm leading-6 text-ink/55">这里展示的是最终科研热点工作站的完成证据，不把样例数据或局部烟测当作终局完成。当前工程链路已具备，真正缺口集中在真实 10 万级论文库、真实热点证据、报告证据链和 live AI。</p>
        <div className="mt-4 grid gap-3 md:grid-cols-4">
          {runtimeSummary.map(([label, value]) => (
            <div key={label} className="mini-card">
              <div className="text-xs text-ink/40">{label}</div>
              <div className="mt-1 text-lg font-semibold text-ink">{value}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {terminalReadiness.map((item) => {
            const ready = item.tone === "ok";
            return (
              <div key={item.area} className="mini-card">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-ink">{item.area}</div>
                    <div className="mt-2 text-sm leading-6 text-ink/55">{item.detail}</div>
                  </div>
                  <span className={`quiet-chip shrink-0 ${ready ? "text-cyan" : "text-amber"}`}>
                    {ready ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                    {item.state}
                  </span>
                </div>
                <div className="mt-3 border-t border-white/[0.06] pt-3 text-xs leading-5 text-ink/40">证据：{item.evidence}</div>
              </div>
            );
          })}
        </div>
      </section>
      <section className="panel-card"><div className="panel-title"><Globe2 size={17} />依赖库说明</div><div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">{dependencies.map((item) => <div key={item} className="mini-card text-sm leading-6 text-ink/65">{item}</div>)}</div></section>
    </div>
  );
}

async function runLoggedWorker(stage: "clean" | "cluster", papers: Paper[], settings: AiSettings, onRefresh: () => Promise<void>, onNotice: AppNoticeHandler, setBusyStage: (value: string) => void, activeProject?: Project) {
  const started = performance.now();
  const isLibraryTask = Boolean(activeProject);
  const inputSummary = isLibraryTask
    ? `SQLite 项目库${stage === "clean" ? "清洗" : "聚合"}；项目=${activeProject?.name ?? "当前项目"}；目录=${settings.databaseDir || "默认 SQLite 目录"}`
    : `${papers.length} 篇文献；临时目录=${settings.workerTempDir || "系统临时目录"}`;
  const rawInputForLog = isLibraryTask
    ? JSON.stringify({ databaseDir: settings.databaseDir || "默认 SQLite 目录", projectId: activeProject?.id, projectName: activeProject?.name }, null, 2)
    : JSON.stringify(papers.slice(0, 20), null, 2);
  setBusyStage(stage);
  try {
    const pipelineJob = await updatePipelineJob(stage, {
      projectId: activeProject?.id,
      status: "running",
      databaseKey: settings.databaseDir,
      executionSessionId: PIPELINE_EXECUTION_SESSION_ID,
      progress: stage === "clean" ? 35 : 45,
      detail: stage === "clean" ? "正在 SQLite 论文库中规范化标题、摘要并删除空记录和重复记录。" : "正在运行 V20 热点分析：聚合关键词、筛选代表论文、判断趋势并生成星图坐标。",
    });
    await onRefresh();
    if (stage === "clean") {
      const result = activeProject ? await runLibraryCleanerWorker(settings.databaseDir, activeProject.id) : await runCleanerWorker(papers, settings.workerTempDir);
      if (!activeProject) {
        await replacePaperLibrary(result.cleanedPapers);
      }
      await updatePipelineJob("clean", {
        projectId: activeProject?.id,
        databaseKey: settings.databaseDir,
        executionSessionId: PIPELINE_EXECUTION_SESSION_ID,
        status: "done",
        progress: 100,
        detail: result.summary,
      });
      await saveTaskLog({
        stage,
        title: activeProject ? "SQLite 大库清洗去重" : "清洗去重 worker",
        status: "done",
        inputSummary,
        outputSummary: result.summary,
        rawInput: rawInputForLog,
        rawOutput: JSON.stringify({
          beforeCount: result.beforeCount,
          afterCount: result.afterCount,
          removedCount: result.removedCount,
          updatedCount: result.updatedCount ?? 0,
          emptyRemovedCount: result.emptyRemovedCount ?? 0,
          duplicateRemovedCount: result.duplicateRemovedCount ?? 0,
          duplicateIds: result.duplicateIds.slice(0, 50),
          cleanedPapers: activeProject ? [] : result.cleanedPapers.slice(0, 20),
        }, null, 2),
        durationMs: Math.round(performance.now() - started),
      });
      onNotice(result.summary);
    } else {
      const result = activeProject
        ? await runLibraryClusterWorker(
            settings.databaseDir,
            activeProject.id,
            settings.semanticEmbeddingDevice,
            pipelineJob.id,
          )
        : await runClusterWorker(papers, settings.workerTempDir);
      if (activeProject && isDesktopRuntime()) {
        const snapshot = await getV20HotspotSnapshot({ databaseDir: settings.databaseDir, projectId: activeProject.id });
        if (!snapshot || snapshot.snapshotId !== result.snapshotId) throw new Error("聚类完成后无法读取一致的 V20 活动快照。");
        await replaceV20HotspotCache(snapshot);
      } else {
        await replaceHotspots(result.hotspots.map((hotspot) => ({ ...hotspot, snapshotId: result.snapshotId })));
      }
      await updatePipelineJob("cluster", {
        projectId: activeProject?.id,
        databaseKey: settings.databaseDir,
        executionSessionId: PIPELINE_EXECUTION_SESSION_ID,
        status: "done",
        progress: 100,
        detail: result.summary,
      });
      await saveTaskLog({ stage, title: activeProject ? "SQLite 大库 V20 热点分析" : "热点聚类 worker", status: "done", inputSummary, outputSummary: result.summary, rawInput: rawInputForLog, rawOutput: JSON.stringify({ beforeCount: result.beforeCount, clusterCount: result.clusterCount, hotspots: result.hotspots.slice(0, 20) }, null, 2), durationMs: Math.round(performance.now() - started) });
      onNotice(result.summary);
    }
    await onRefresh();
  } catch (error) {
    const message = error instanceof Error ? error.message : `${stage} worker 执行失败。`;
    if (stage === "cluster" && message.includes("CLUSTER_ALREADY_RUNNING")) {
      await onRefresh();
      onNotice("该项目正在后台聚类，请等待当前任务完成。");
      return;
    }
    await updatePipelineJob(stage, {
      projectId: activeProject?.id,
      databaseKey: settings.databaseDir,
      executionSessionId: PIPELINE_EXECUTION_SESSION_ID,
      status: "failed",
      progress: 100,
      detail: message,
    });
    await saveTaskLog({ stage, title: stage === "clean" ? (activeProject ? "SQLite 大库清洗去重" : "清洗去重 worker") : (activeProject ? "SQLite 大库热点聚类" : "热点聚类 worker"), status: "failed", inputSummary, outputSummary: "", rawInput: rawInputForLog, error: message, durationMs: Math.round(performance.now() - started) });
    await onRefresh();
    onNotice(message, "error");
  } finally {
    setBusyStage("");
  }
}

function EvidenceMini({ papers }: { papers: Paper[] }) {
  const yearCounts = countBy(papers.filter((paper) => paper.year), (paper) => String(paper.year));
  const sourceCounts = countBy(papers, (paper) => paper.source);
  return (
    <div className="mt-4 grid gap-3 md:grid-cols-3">
      <div className="mini-card"><div className="text-xs text-ink/40">文献数</div><div className="mt-1 text-xl font-semibold text-ink">{papers.length}</div></div>
      <div className="mini-card"><div className="text-xs text-ink/40">年份分布</div><div className="mt-1 text-xs leading-5 text-ink/55">{yearCounts.slice(0, 4).map(([year, count]) => `${year}: ${count}`).join(" / ") || "无"}</div></div>
      <div className="mini-card"><div className="text-xs text-ink/40">来源分布</div><div className="mt-1 text-xs leading-5 text-ink/55">{sourceCounts.map(([source, count]) => `${source}: ${count}`).join(" / ") || "无"}</div></div>
    </div>
  );
}

type PaperQualityHint = {
  level: "warning" | "danger";
  label: string;
  detail: string;
  paperId?: string;
};

function DataQualityPanel({ hints }: { hints: PaperQualityHint[] }) {
  const dangerCount = hints.filter((hint) => hint.level === "danger").length;
  return (
    <div className="mt-4 rounded-[8px] border border-line bg-surface/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="panel-title">
          <ShieldCheck size={16} />
          数据质量提示
        </div>
        <span className="quiet-chip">{hints.length === 0 ? "暂无问题" : `${hints.length} 项 / 高风险 ${dangerCount}`}</span>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {hints.slice(0, 6).map((hint, index) => (
          <div key={`${hint.label}-${index}`} className={`mini-card text-sm leading-6 ${hint.level === "danger" ? "border-danger/40 text-danger" : "text-ink/[0.62]"}`}>
            <div className="font-medium">{hint.label}</div>
            <div className="text-xs text-ink/45">{hint.detail}</div>
          </div>
        ))}
        {hints.length === 0 && <div className="text-sm text-ink/45">摘要、年份、DOI/URL 和重复项暂未发现明显异常。</div>}
      </div>
    </div>
  );
}

type PaperDetailEditorHandle = {
  dirty: boolean;
  save: () => Promise<boolean>;
  discard: () => void;
};

function comparablePaperDetails(paper: Paper | null | undefined) {
  return {
    title: paper?.title ?? "",
    abstract: paper?.abstract ?? "",
    authors: paper?.authors ?? "",
    year: paper?.year ?? null,
    field: paper?.field ?? "",
    source: paper?.source ?? "",
    doi: paper?.doi ?? "",
    url: paper?.url ?? "",
  };
}

const PaperDetailEditor = forwardRef<PaperDetailEditorHandle, {
  paper?: Paper;
  qualityHints: PaperQualityHint[];
  onSave: (paper: Paper) => Promise<void>;
}>(function PaperDetailEditor({ paper, qualityHints, onSave }, ref) {
  const [baseline, setBaseline] = useState<Paper | null>(paper ? { ...paper } : null);
  const [draft, setDraft] = useState<Paper | null>(paper ? { ...paper } : null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setBaseline(paper ? { ...paper } : null);
    setDraft(paper ? { ...paper } : null);
  }, [paper]);

  const dirty = useMemo(
    () => JSON.stringify(comparablePaperDetails(draft)) !== JSON.stringify(comparablePaperDetails(baseline)),
    [baseline, draft],
  );

  async function saveDraft() {
    if (!draft || saving) return false;
    const normalizedDraft: Paper = {
      ...draft,
      title: draft.title.trim() || "未命名文献",
      abstract: draft.abstract.trim(),
      year: draft.year ? Number(draft.year) : undefined,
    };
    setSaving(true);
    try {
      await onSave(normalizedDraft);
      setBaseline({ ...normalizedDraft });
      setDraft({ ...normalizedDraft });
      return true;
    } catch {
      return false;
    } finally {
      setSaving(false);
    }
  }

  function discardDraft() {
    setDraft(baseline ? { ...baseline } : null);
  }

  useImperativeHandle(ref, () => ({
    dirty,
    save: saveDraft,
    discard: discardDraft,
  }));

  if (!draft) return <EmptyState title="未选择文献" description="点击左侧论文卡片后，可在这里编辑详情和查看数据质量提示。" />;

  return (
    <>
      <div className="panel-title">
        <Edit3 size={17} />
        文献详情治理
      </div>
      <div className="mt-4 grid gap-3">
        <label className="field-label">标题<input className="field-control h-10 px-3" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
        <label className="field-label">摘要<textarea className="field-control min-h-[120px] p-3" value={draft.abstract} onChange={(event) => setDraft({ ...draft, abstract: event.target.value })} /></label>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="field-label">作者<input className="field-control h-10 px-3" value={draft.authors ?? ""} onChange={(event) => setDraft({ ...draft, authors: event.target.value })} /></label>
          <label className="field-label">年份<input className="field-control h-10 px-3" type="number" value={draft.year ?? ""} onChange={(event) => setDraft({ ...draft, year: Number(event.target.value) || undefined })} /></label>
          <label className="field-label">学科<input className="field-control h-10 px-3" value={draft.field} onChange={(event) => setDraft({ ...draft, field: event.target.value })} /></label>
          <label className="field-label">
            来源
            <SelectControl className="h-10 text-sm" value={draft.source} options={paperSourceOptions} onChange={(value) => setDraft({ ...draft, source: value as SourceKind })} />
          </label>
        </div>
        <label className="field-label">DOI<input className="field-control h-10 px-3" value={draft.doi ?? ""} onChange={(event) => setDraft({ ...draft, doi: event.target.value })} /></label>
        <label className="field-label">URL<input className="field-control h-10 px-3" value={draft.url ?? ""} onChange={(event) => setDraft({ ...draft, url: event.target.value })} /></label>
        {qualityHints.length > 0 && <DataQualityPanel hints={qualityHints} />}
        <div className="flex flex-wrap gap-2">
          <button className="primary-action h-10 gap-2" onClick={() => void saveDraft()} disabled={saving || !dirty}>
            {saving ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />}
            保存文献
          </button>
          <button className="secondary-action h-10 gap-2" onClick={() => draft.url && void openExternalUrl(draft.url)} disabled={!draft.url}>
            <Globe2 size={15} />
            打开链接
          </button>
        </div>
      </div>
    </>
  );
});

function PaperDocumentPanel({
  databaseDir,
  projectId,
  paper,
  refreshRevision = 0,
  onChooseLocalPdf,
  onReadVersion,
  comparisonCell,
  focusSourceId,
  focusFromBrowse,
  onBackToComparison,
  onReadInAgent,
  onTrackPaper,
  onTraceCitations,
  onDocumentAttached,
  onInstitutionSourceOpened,
  onNotice,
}: {
  databaseDir?: string;
  projectId: string;
  paper: Paper;
  refreshRevision?: number;
  onChooseLocalPdf: (expectedSha256?: string) => void;
  onReadVersion: (versionId: string) => void;
  comparisonCell?: ComparisonCellReading;
  focusSourceId?: string;
  focusFromBrowse?: boolean;
  onBackToComparison?: (cell: ComparisonCellReading) => void;
  onReadInAgent?: (versionId: string) => void;
  onTrackPaper?: (hasDocument: boolean) => void;
  onTraceCitations?: (seed: NonNullable<LiteratureSearchPrefill["seed"]>) => void;
  onDocumentAttached?: (snapshot: SideraPaperDocumentSnapshot) => void;
  onInstitutionSourceOpened: () => void;
  onNotice: AppNoticeHandler;
}) {
  const [snapshot, setSnapshot] = useState<SideraPaperDocumentSnapshot | null>(null);
  const [downloads, setDownloads] = useState<SideraInstitutionDownloadRecord[]>([]);
  const [selectedDownloadId, setSelectedDownloadId] = useState("");
  const [institutionVersionKind, setInstitutionVersionKind] = useState<SideraDocumentVersionKind>("unknown");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const loadSequenceRef = useRef(0);
  const materialPanel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if ((!focusFromBrowse && comparisonCell?.paperId !== paper.id) || snapshot?.paperId !== paper.id) return;
    const selector = focusSourceId ? "[data-reviewed-source]" : "[data-comparison-source]";
    const entry = materialPanel.current?.querySelector<HTMLElement>(selector) ?? materialPanel.current;
    entry?.focus({ preventScroll: true });
    entry?.scrollIntoView({ block: "nearest" });
  }, [comparisonCell, focusFromBrowse, focusSourceId, paper.id, snapshot?.paperId]);

  const completedPdfDownloads = useMemo(
    () => downloads.filter((record) => (
      record.status === "complete"
      && (record.fileName.toLowerCase().endsWith(".pdf") || record.mimeType?.toLowerCase().includes("pdf"))
    )),
    [downloads],
  );

  const load = useCallback(async () => {
    const sequence = ++loadSequenceRef.current;
    setLoading(true);
    setError("");
    try {
      const { snapshot: nextSnapshot, downloads: nextDownloads } = await requestPaperDocumentPanelOnce({
        databaseDir,
        projectId,
        paperId: paper.id,
        refreshRevision,
      });
      if (sequence !== loadSequenceRef.current) return;
      setSnapshot(nextSnapshot);
      setDownloads(nextDownloads);
      const available = nextDownloads.filter((record) => (
        record.status === "complete"
        && (record.fileName.toLowerCase().endsWith(".pdf") || record.mimeType?.toLowerCase().includes("pdf"))
      ));
      setSelectedDownloadId((current) => (
        available.some((record) => record.id === current) ? current : (available[0]?.id ?? "")
      ));
    } catch (loadError) {
      if (sequence !== loadSequenceRef.current) return;
      setError(loadError instanceof Error ? loadError.message : "全文记录读取失败。");
    } finally {
      if (sequence === loadSequenceRef.current) setLoading(false);
    }
  }, [databaseDir, paper.id, projectId, refreshRevision]);

  useEffect(() => {
    setSnapshot(null);
    setDownloads([]);
    setSelectedDownloadId("");
    void load();
    return () => {
      loadSequenceRef.current += 1;
    };
  }, [load]);

  async function changeVersion(versionId: string, change: { role?: DocumentVersionRole; preferred?: boolean }) {
    const sequence = loadSequenceRef.current;
    setBusy("version-preference"); setError("");
    try {
      const next = await saveDocumentVersionPreference({ databaseDir, projectId, paperId: paper.id, versionId, ...change });
      if (sequence === loadSequenceRef.current) {
        setSnapshot(next);
        onDocumentAttached?.(next);
      }
    } catch (failure) {
      if (sequence === loadSequenceRef.current) setError(failure instanceof Error ? failure.message : String(failure));
    } finally { setBusy(""); }
  }

  async function attachInstitutionPdf() {
    if (!selectedDownloadId) return;
    setBusy("institution");
    setError("");
    try {
      const next = await attachInstitutionDownloadToPaper({
        databaseDir,
        projectId,
        paperId: paper.id,
        downloadId: selectedDownloadId,
        versionKind: institutionVersionKind,
      });
      setSnapshot(next);
      onDocumentAttached?.(next);
      onNotice("机构 PDF 已验证并形成不可变文档版本。", "success");
    } catch (attachError) {
      const message = attachError instanceof Error ? attachError.message : "机构 PDF 关联失败。";
      setError(message);
      onNotice(message, "error");
      await load();
    } finally {
      setBusy("");
    }
  }

  async function openInstitutionSource(source: SideraPaperSourceRecord) {
    setBusy(`source:${source.id}`);
    setError("");
    try {
      await openInstitutionPaperSource({
        databaseDir,
        projectId,
        paperId: paper.id,
        sourceRecordId: source.id,
      });
      onInstitutionSourceOpened();
      onNotice("已打开当前论文的机构来源。请在官方页面完成单篇全文跳转和下载，随后回到论文详情关联 PDF。", "info");
    } catch (openError) {
      const message = openError instanceof Error ? openError.message : "机构来源打开失败。";
      setError(message);
      onNotice(message, "error");
      await load();
    } finally {
      setBusy("");
    }
  }

  async function openVersion(versionId: string) {
    try {
      await openPaperDocumentVersion({ databaseDir, projectId, paperId: paper.id, versionId });
    } catch (openError) {
      onNotice(openError instanceof Error ? openError.message : "原始文档打开失败。", "error");
    }
  }

  const seedWork = citationSeedWork(paper.doi, [paper.url, ...(snapshot?.sources ?? [])
    .filter(source => source.sourceDatabase.toLowerCase() === "openalex").map(source => source.providerRecordId)]);
  return (
    <div ref={materialPanel} tabIndex={-1} className="mt-6 border-t border-line pt-5">
      {onTraceCitations && seedWork && <details className="mb-3 space-y-2">
        <summary className="cursor-pointer">从这篇论文找相关工作</summary>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="secondary-action" disabled={Boolean(busy)}
            onClick={() => onTraceCitations({ work: seedWork, relation: "references" })}>查参考文献</button>
          <button type="button" className="secondary-action" disabled={Boolean(busy)}
            onClick={() => onTraceCitations({ work: seedWork, relation: "citing" })}>查引用它的论文</button>
          <button type="button" className="secondary-action" disabled={Boolean(busy)}
            onClick={() => onTraceCitations({ work: seedWork, relation: "related" })}>查主题相关论文</button>
        </div>
      </details>}
      {comparisonCell && <div className="mb-3 flex flex-wrap items-center gap-2" aria-label="比较项所需材料">
        <strong>为「{comparisonCell.field}」补证</strong>
        <span className="text-sm">可关联本地 PDF 或查看这篇文献的全文来源。</span>
        {onBackToComparison && <button type="button" className="secondary-action" onClick={() => onBackToComparison(comparisonCell)}>返回原比较项</button>}
      </div>}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="panel-title"><FileText size={17} />全文与文档版本</div>
          <p className="mt-1 text-xs leading-5 text-ink/45">原始 PDF 按 SHA-256 不可变保存；相同内容不会重复占用空间。</p>
        </div>
        <button className="secondary-action h-8 gap-2 px-3" onClick={() => void load()} disabled={loading || Boolean(busy)}>
          <RefreshCw className={loading ? "animate-spin" : ""} size={14} />刷新
        </button>
      </div>

      <ProjectDocumentReuse key={JSON.stringify([databaseDir,projectId,paper.id])} databaseDir={databaseDir} projectId={projectId} paper={paper}
        onAttached={(next) => { setSnapshot(next); onDocumentAttached?.(next); }} />
      <div className="mt-4 grid gap-3 xl:grid-cols-2">
        <div className="flex min-w-0 gap-2">
          <button className="primary-action h-10 shrink-0 gap-2 px-3" type="button" onClick={() => onChooseLocalPdf()} disabled={Boolean(busy)}>
            <FileUp size={15} />
            导入本地全文
          </button>
          {onTrackPaper && <button type="button" className="secondary-action shrink-0" disabled={loading || !snapshot}
            onClick={() => onTrackPaper(Boolean(snapshot && paperReadingVersions(snapshot).length))}>保存到课题清单</button>}
        </div>
        <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(140px,0.55fr)_auto]">
          <select
            className="field-control h-10 min-w-0 flex-1 px-3 text-xs"
            value={selectedDownloadId}
            onChange={(event) => setSelectedDownloadId(event.target.value)}
            aria-label="选择已完成的机构 PDF 下载"
          >
            <option value="">{completedPdfDownloads.length > 0 ? "选择已完成的机构 PDF" : "暂无已完成的机构 PDF"}</option>
            {completedPdfDownloads.map((record) => (
              <option key={record.id} value={record.id}>{record.fileName}</option>
            ))}
          </select>
          <select
            className="field-control h-10 min-w-0 px-3 text-xs"
            value={institutionVersionKind}
            onChange={(event) => setInstitutionVersionKind(event.target.value as SideraDocumentVersionKind)}
            aria-label="选择机构全文版本类型"
          >
            {Object.entries(documentVersionKindLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <button className="secondary-action h-10 shrink-0 gap-2 px-3" type="button" onClick={() => void attachInstitutionPdf()} disabled={!selectedDownloadId || Boolean(busy)}>
            {busy === "institution" ? <Loader2 className="animate-spin" size={15} /> : <Database size={15} />}
            关联已下载机构 PDF
          </button>
        </div>
      </div>

      {error && <div className="mt-3 rounded-[7px] border border-danger/30 bg-danger/5 px-3 py-2 text-xs leading-5 text-danger">{error}</div>}

      <div className="mt-5">
        <div className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/45">论文来源与全文获取 · {snapshot?.sources.length ?? 0}</div>
        {loading && !snapshot ? (
          <div className="mt-3 flex items-center gap-2 text-xs text-ink/45"><Loader2 className="animate-spin" size={14} />正在读取来源记录</div>
        ) : (snapshot?.sources.length ?? 0) === 0 ? (
            <p className="mt-3 text-xs leading-5 text-ink/40">当前题录没有已记录的在线来源，可关联手头的 PDF。</p>
        ) : (
          <div className="mt-3 grid gap-2">
            {snapshot?.sources.map((source) => {
              const openSource = source.producerVersion === "sidera-open-academic-v1";
              const fromComparison = comparisonCell?.sourceIds.includes(source.id);
              const fromReview = focusSourceId === source.id;
              if (source.producerVersion === "sidera-local-pdf-v1") {
                const version = snapshot.versions.find(item => item.sha256 === source.providerRecordId);
                return <div key={source.id} tabIndex={fromComparison || fromReview ? -1 : undefined} data-comparison-source={fromComparison ? source.id : undefined}
                  data-reviewed-source={fromReview ? source.id : undefined}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-line bg-surface/55 p-3">
                  <div><strong className="text-sm">本地 PDF 题录</strong>
                    <p className="text-xs text-ink/60">{version?.originalFileName || (version ? "已关联本地全文" : "题录已保存，待关联原文件")}</p></div>
                  <button type="button" className="secondary-action" onClick={() => version ? onReadVersion(version.id) : onChooseLocalPdf(source.providerRecordId)}>
                    {version ? "阅读来源 PDF" : "选择原文件"}</button>
                </div>;
              }
              const actionLabel = openSource ? "查看来源记录" : source.fullTextStatus === "available"
                ? "获取机构全文"
                : source.fullTextStatus === "link-only"
                  ? "打开全文解析"
                  : "核对机构题录";
              return (
                <div key={source.id} tabIndex={fromComparison || fromReview ? -1 : undefined} data-comparison-source={fromComparison ? source.id : undefined}
                  data-reviewed-source={fromReview ? source.id : undefined}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-line bg-surface/55 p-3">
                  <div className="min-w-0">
                    {fromComparison && <span className="text-xs">本比较项采用的题录来源</span>}
                    {fromReview && <span className="text-xs">本次入库的题录来源</span>}
                    <div className="text-sm font-medium text-ink">{source.sourceDatabase || "机构来源"}</div>
                    <div className="mt-1 text-xs text-ink/45">
                      {source.recordType || "记录类型待确认"} · 全文状态 {source.fullTextStatus || "unknown"} · {source.producerVersion}
                    </div>
                    {source.displayLocator && <code className="mt-2 block break-all text-[11px] text-ink/35">{source.displayLocator}</code>}
                  </div>
                  <button
                    className="secondary-action h-8 shrink-0 gap-2 px-3"
                    type="button"
                    onClick={() => openSource && source.displayLocator
                      ? void openExternalUrl(source.displayLocator).catch((e) => setError(String(e)))
                      : void openInstitutionSource(source)}
                    disabled={!(openSource ? source.displayLocator : source.canOpenRecord) || Boolean(busy)}
                  >
                    {busy === `source:${source.id}` ? <Loader2 className="animate-spin" size={14} /> : <Globe2 size={14} />}
                    {actionLabel}
                  </button>
                  {source.openPdfUrl && <OpenPdfAcquisition key={JSON.stringify([databaseDir, projectId, paper.id, source.id])}
                    databaseDir={databaseDir} projectId={projectId} paper={paper} source={source}
                    failed={snapshot?.acquisitions.find((r) => r.sourceRecordId === source.id && r.kind === "open-download")?.status === "failed"}
                    linkedVersionId={snapshot?.acquisitions.find((r) => r.sourceRecordId === source.id && r.kind === "open-download" &&
                      r.status === "complete" && snapshot.versions.some((v) => v.id === r.documentVersionId))?.documentVersionId}
                    validate={documentReaderComposition.validateStagedPdf} onRead={onReadVersion} onFailure={() => void load()}
                    onAttached={(next) => { setSnapshot(next); onDocumentAttached?.(next); }} />}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-5">
        <div className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/45">文档版本 · {snapshot?.versions.length ?? 0}</div>
        {loading && !snapshot ? (
          <div className="mt-3 flex items-center gap-2 text-xs text-ink/45"><Loader2 className="animate-spin" size={14} />正在读取文档记录</div>
        ) : (snapshot?.versions.length ?? 0) === 0 ? (
          <p className="mt-3 text-xs leading-5 text-ink/40">当前论文尚未关联 PDF。可导入本地文件，或先在机构浏览器中显式下载单篇 PDF。</p>
        ) : (
          <div className="mt-3 grid gap-2">
            {snapshot?.versions.map((version) => (
              <div key={version.id} className="rounded-[8px] border border-line bg-surface/55 p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-ink">{version.originalFileName ?? "PDF 文档"}</div>
                    <label className="field-label">版本用途<select className="field-control" value={version.role ?? ""} disabled={Boolean(busy)}
                      onChange={(event) => void changeVersion(version.id, { role: event.target.value as DocumentVersionRole })}>
                      {Object.entries(documentRoleLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
                    <div className="mt-1 text-xs text-ink/45">
                      {formatInstitutionFileSize(version.byteSize)} · {documentVersionKindLabels[version.versionKind] ?? "版本类型待确认"} · {version.firstAcquisitionKind === "project-reuse" ? "课题间复用" : version.firstAcquisitionKind === "open-download" ? "开放全文" : version.firstAcquisitionKind === "local-import" ? "本地导入" : "机构获取"}
                    </div>
                    <code className="mt-2 block break-all text-[11px] text-ink/35">SHA-256 {version.sha256}</code>
                    {snapshot.reuseSources?.filter((r) => r.targetVersionId === version.id).map((r) =>
                      <p className="mt-1 text-xs text-ink/55" key={r.sourceVersionId}>复用自《{r.sourceTitle}》 · 来源课题 {r.sourceProjectId}
                        {" · "}{new Date(r.reusedAtMs).toLocaleDateString()} · 版本 {r.sourceVersionId}</p>)}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      className="primary-action h-8 gap-2 px-3"
                      type="button"
                      data-document-reader-version={version.id}
                      onClick={() => onReadVersion(version.id)}
                    >
                      <BookOpen size={14} />阅读全文
                    </button>
                    {onReadInAgent ? (
                      <button className="secondary-action h-8 gap-2 px-3" type="button"
                        data-agent-reader-version={version.id} onClick={() => onReadInAgent(version.id)}>
                        <BookOpen size={14} />在 Agent 中阅读
                      </button>
                    ) : null}
                    <button className="secondary-action h-8 gap-2 px-3" type="button" onClick={() => void openVersion(version.id)}>
                      打开原始文件
                    </button>
                    <button className="secondary-action h-8 px-3" type="button" disabled={Boolean(busy)}
                      onClick={() => void changeVersion(version.id, { preferred: snapshot.defaultVersionId !== version.id })}>
                      {snapshot.defaultVersionId === version.id ? "取消默认阅读版本" : "设为默认阅读版本"}</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {(snapshot?.acquisitions.length ?? 0) > 0 && (
        <div className="mt-5">
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/45">获取记录</div>
          <div className="mt-3 grid gap-2">
            {snapshot?.acquisitions.map((record) => (
              <div key={record.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[7px] border border-line px-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className={record.status === "complete" ? "text-ink/65" : "text-danger"}>
                    {record.stage === "project-reuse" ? "课题间复用" : record.kind === "open-download" ? "开放全文" : record.kind === "local-import" ? "本地导入" : "机构获取"} · {record.status === "complete" ? "已完成" : "失败"} · {record.stage}
                  </div>
                  <div className="mt-1 break-all text-ink/35">
                    {record.originLabel ?? record.id}{record.errorCode ? ` · ${record.errorCode}` : ""}
                  </div>
                </div>
                {record.kind === "institution-download" && record.status === "failed" && record.retryable && (
                  record.sourceRecordId && ["source-route", "source-navigation"].includes(record.stage) ? (
                    <button
                      className="secondary-action h-8 shrink-0 gap-2 px-3"
                      type="button"
                      onClick={() => {
                        const source = snapshot?.sources.find((candidate) => candidate.id === record.sourceRecordId);
                        if (source) void openInstitutionSource(source);
                      }}
                      disabled={Boolean(busy) || !snapshot?.sources.some((candidate) => candidate.id === record.sourceRecordId)}
                    >
                      {busy === `source:${record.sourceRecordId}` ? <Loader2 className="animate-spin" size={14} /> : <RefreshCw size={14} />}
                      重试打开来源
                    </button>
                  ) : selectedDownloadId ? (
                    <button className="secondary-action h-8 shrink-0 gap-2 px-3" type="button" onClick={() => void attachInstitutionPdf()} disabled={Boolean(busy)}>
                      {busy === "institution" ? <Loader2 className="animate-spin" size={14} /> : <RefreshCw size={14} />}
                      重试关联
                    </button>
                  ) : null
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ReportOptionsPanel({ options, onChange }: { options: ReportGenerationOptions; onChange: (options: ReportGenerationOptions) => void }) {
  const [userTemplates, setUserTemplates] = useState<AiParameterTemplate[]>([]);
  const templates = [...reportTemplates, ...userTemplates];

  useEffect(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(reportTemplateStorageKey) || "[]") as AiParameterTemplate[];
      setUserTemplates(Array.isArray(parsed) ? parsed : []);
    } catch {
      setUserTemplates([]);
    }
  }, []);

  function saveCurrentTemplate() {
    const name = window.prompt("模板名称", "我的常用模板");
    if (!name?.trim()) return;
    const next = [
      ...userTemplates,
      {
        id: `custom-${crypto.randomUUID()}`,
        name: name.trim(),
        description: "用户保存的生成参数模板。",
        options,
      },
    ];
    setUserTemplates(next);
    localStorage.setItem(reportTemplateStorageKey, JSON.stringify(next));
  }

  return (
    <div className="mt-4 rounded-[8px] border border-line bg-surface/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="panel-title">
          <Settings size={16} />
          生成参数模板
        </div>
        <button className="secondary-action h-8 gap-2 px-3" onClick={saveCurrentTemplate} type="button">
          <Save size={14} />
          保存当前
        </button>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-3">
        {templates.map((template) => (
          <button key={template.id} className="mini-card text-left hover:border-cyan/40" onClick={() => onChange(template.options)} type="button">
            <div className="text-sm font-medium text-ink">{template.name}</div>
            <div className="mt-1 text-xs leading-5 text-ink/45">{template.description}</div>
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        <label className="field-label text-xs">结构<SelectControl className="h-10 text-sm" value={options.structure} options={[{ value: "standard", label: "标准" }, { value: "problem-method", label: "问题-方法" }, { value: "timeline", label: "时间线" }, { value: "comparison", label: "对比" }]} onChange={(value) => onChange({ ...options, structure: value as ReportGenerationOptions["structure"] })} /></label>
        <label className="field-label text-xs">篇幅<SelectControl className="h-10 text-sm" value={options.targetLength} options={[{ value: "short", label: "短" }, { value: "medium", label: "中" }, { value: "long", label: "长" }]} onChange={(value) => onChange({ ...options, targetLength: value as ReportGenerationOptions["targetLength"] })} /></label>
        <label className="field-label text-xs">引用密度<SelectControl className="h-10 text-sm" value={options.citationDensity} options={[{ value: "low", label: "低" }, { value: "medium", label: "中" }, { value: "high", label: "高" }]} onChange={(value) => onChange({ ...options, citationDensity: value as ReportGenerationOptions["citationDensity"] })} /></label>
        <label className="field-label text-xs">语气<SelectControl className="h-10 text-sm" value={options.tone} options={[{ value: "draft", label: "草稿" }, { value: "formal", label: "正式" }, { value: "critical", label: "审慎批判" }]} onChange={(value) => onChange({ ...options, tone: value as ReportGenerationOptions["tone"] })} /></label>
        <label className="flex items-center gap-2 rounded-[7px] border border-line bg-surface px-3 text-xs text-ink/65"><input type="checkbox" checked={options.includeFutureDirections} onChange={(event) => onChange({ ...options, includeFutureDirections: event.target.checked })} />未来方向</label>
      </div>
    </div>
  );
}

function DirField({ label, value, onChange, onChoose }: { label: string; value: string; onChange: (value: string) => void; onChoose: () => void }) {
  return (
    <label className="field-label">
      {label}
      <div className="flex gap-2">
        <input className="field-control h-11 min-w-0 flex-1 px-3" value={value} onChange={(event) => onChange(event.target.value)} />
        <button className="secondary-action h-11 px-3" onClick={onChoose} type="button"><Download size={15} /></button>
      </div>
    </label>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="empty-state">
      <div className="mb-3 rounded-full border border-line bg-surface p-3 text-ink/50"><Sparkles size={18} /></div>
      <div className="font-medium text-ink">{title}</div>
      <p className="mt-2 max-w-md text-center text-sm leading-6 text-ink/50">{description}</p>
    </div>
  );
}

function buildHotspotQualitySummary(hotspots: Hotspot[]) {
  if (hotspots.length === 0) {
    return {
      count: 0,
      confidence: 0,
      keywordFocus: 0,
      representativeCoverage: 0,
      evidenceCount: 0,
      trendText: "暂无热点",
      warningText: "导入或检索文献后，运行大库清洗与 V20 热点聚类。",
    };
  }

  const evidenceIds = new Set<string>();
  const warnings = new Map<string, number>();
  let confidenceTotal = 0;
  let keywordFocusTotal = 0;
  let representativeCoverageTotal = 0;

  for (const hotspot of hotspots) {
    confidenceTotal += hotspot.confidence ?? 0;
    keywordFocusTotal += hotspot.analysis?.keywordFocus ?? estimateKeywordFocus(hotspot);
    representativeCoverageTotal += hotspot.analysis?.representativeCoverage ?? estimateRepresentativeCoverage(hotspot);
    for (const id of hotspot.analysis?.evidencePaperIds ?? hotspot.evolution.flatMap((item) => item.representativeIds)) {
      evidenceIds.add(id);
    }
    for (const warning of hotspot.analysis?.warnings ?? []) {
      warnings.set(warning, (warnings.get(warning) ?? 0) + 1);
    }
  }

  const trendText = countBy(hotspots, (hotspot) => hotspot.trend)
    .map(([trend, count]) => `${trend} ${count}`)
    .join(" / ");
  const warningText = Array.from(warnings.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([warning, count]) => `${warning}：${count}`)
    .join("；");

  return {
    count: hotspots.length,
    confidence: confidenceTotal / hotspots.length,
    keywordFocus: keywordFocusTotal / hotspots.length,
    representativeCoverage: representativeCoverageTotal / hotspots.length,
    evidenceCount: evidenceIds.size,
    trendText,
    warningText,
  };
}

function estimateKeywordFocus(hotspot: Hotspot) {
  const weights = hotspot.keywordWeights ?? [];
  if (weights.length === 0) return 0;
  const total = weights.reduce((sum, item) => sum + item.weight, 0) || 1;
  return weights.slice(0, 3).reduce((sum, item) => sum + item.weight, 0) / total;
}

function estimateRepresentativeCoverage(hotspot: Hotspot) {
  const ids = new Set(hotspot.evolution.flatMap((item) => item.representativeIds));
  return ids.size / Math.max(1, Math.min(18, hotspot.paperCount));
}

function formatPercent(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0%";
  return `${Math.round(value * 100)}%`;
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function buildFilterIndex(papers: Paper[]) {
  const keywords = new Set<string>();
  for (const paper of papers) {
    for (const token of `${paper.title} ${paper.abstract} ${paper.categories ?? ""}`.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}-]{2,}/gu) ?? []) {
      keywords.add(token);
    }
  }
  return {
    sources: new Set(papers.map((paper) => paper.source)).size,
    fields: new Set(papers.map((paper) => paper.field).filter(Boolean)).size,
    years: new Set(papers.map((paper) => paper.year).filter(Boolean)).size,
    keywords: keywords.size,
  };
}

function buildPaperQualityHints(papers: Paper[]): PaperQualityHint[] {
  const hints: PaperQualityHint[] = [];
  const currentYear = new Date().getFullYear();
  const titleBuckets = new Map<string, Paper[]>();
  const doiBuckets = new Map<string, Paper[]>();

  for (const paper of papers) {
    const titleKey = normalizePaperTitle(paper.title);
    if (titleKey) titleBuckets.set(titleKey, [...(titleBuckets.get(titleKey) ?? []), paper]);
    const doiKey = paper.doi?.trim().toLowerCase();
    if (doiKey) doiBuckets.set(doiKey, [...(doiBuckets.get(doiKey) ?? []), paper]);
    if (!paper.abstract?.trim()) hints.push({ level: "danger", label: "缺少摘要", detail: paper.title, paperId: paper.id });
    if (!paper.year) hints.push({ level: "warning", label: "缺少年份", detail: paper.title, paperId: paper.id });
    if (paper.year && (paper.year < 1900 || paper.year > currentYear + 1)) hints.push({ level: "danger", label: "年份异常", detail: `${paper.title}：${paper.year}`, paperId: paper.id });
    if (!paper.doi?.trim()) hints.push({ level: "warning", label: "缺少 DOI", detail: paper.title, paperId: paper.id });
    if (!paper.url?.trim()) hints.push({ level: "warning", label: "缺少 URL", detail: paper.title, paperId: paper.id });
  }

  for (const rows of titleBuckets.values()) {
    if (rows.length > 1) hints.unshift({ level: "danger", label: "疑似重复标题", detail: rows.map((paper) => paper.title).slice(0, 2).join(" / "), paperId: rows[0].id });
  }
  for (const rows of doiBuckets.values()) {
    if (rows.length > 1) hints.unshift({ level: "danger", label: "疑似重复 DOI", detail: rows.map((paper) => paper.title).slice(0, 2).join(" / "), paperId: rows[0].id });
  }

  return hints.slice(0, 80);
}

function buildHotspotLinks<T extends { hotspot: Hotspot }>(nodes: T[]) {
  const links: Array<{ source: (typeof nodes)[number]; target: (typeof nodes)[number]; score: number }> = [];
  for (let index = 0; index < nodes.length; index += 1) {
    for (let nextIndex = index + 1; nextIndex < nodes.length; nextIndex += 1) {
      const source = nodes[index];
      const target = nodes[nextIndex];
      const keywordScore = keywordSimilarity(source.hotspot.keywords, target.hotspot.keywords);
      const sameFieldBoost = source.hotspot.field === target.hotspot.field ? 0.09 : 0;
      const distance = Math.hypot(
        source.hotspot.coordinates.x - target.hotspot.coordinates.x,
        source.hotspot.coordinates.y - target.hotspot.coordinates.y,
        source.hotspot.coordinates.z - target.hotspot.coordinates.z,
      );
      const spatialScore = Math.max(0, 0.18 - distance / 420);
      const score = Math.min(0.62, keywordScore + sameFieldBoost + spatialScore);
      if (score >= 0.1) links.push({ source, target, score });
    }
  }
  return links.sort((a, b) => b.score - a.score).slice(0, 44);
}

function keywordSimilarity(left: string[], right: string[]) {
  const a = new Set(left.map((item) => item.toLowerCase()));
  const b = new Set(right.map((item) => item.toLowerCase()));
  const shared = Array.from(a).filter((item) => b.has(item)).length;
  const union = new Set([...a, ...b]).size || 1;
  return shared / union;
}

function estimateReportWorkload(paperCount: number, options: ReportGenerationOptions) {
  const lengthBase = options.targetLength === "long" ? 6500 : options.targetLength === "short" ? 1800 : 3200;
  const densityFactor = options.citationDensity === "high" ? 1.18 : options.citationDensity === "low" ? 0.88 : 1;
  const words = Math.round((lengthBase + Math.min(paperCount, 60) * 35) * densityFactor);
  const tokens = Math.round(words * 1.7 + paperCount * 220);
  const minutes = Math.max(1, Math.round(tokens / 2800));
  return { words, tokens, minutes };
}

function projectName(projectId: string | undefined, projects: Project[]) {
  return projects.find((project) => project.id === projectId)?.name ?? "默认/未知项目";
}

function buildLogFixSuggestions(text: string | undefined) {
  if (!text) return [];
  const value = text.toLowerCase();
  const suggestions: string[] = [];
  if (value.includes("python") || value.includes("worker")) suggestions.push("检查设置页的 worker 临时目录，并确认 Python worker 文件仍在 workers 目录。");
  if (value.includes("api key") || value.includes("401") || value.includes("unauthorized")) suggestions.push("请在设置页重新保存 API Key；开发环境也可检查后端 DEEPSEEK_API_KEY 是否可用。");
  if (value.includes("permission") || value.includes("access") || value.includes("denied") || value.includes("eacces")) suggestions.push("把导出、备份、临时目录改到 D 盘可写目录，避免系统目录权限限制。");
  if (value.includes("network") || value.includes("fetch") || value.includes("timeout")) suggestions.push("检查网络连接、Base URL 和模型服务是否可访问，必要时降低检索数量后重试。");
  if (value.includes("json") || value.includes("parse")) suggestions.push("检查导入文件或 worker 输出是否为合法 UTF-8 JSON。");
  return suggestions.length > 0 ? suggestions : ["查看原始输入/输出，确认数据格式、目录权限和外部服务连接后重试。"];
}

function normalizePaperTitle(value: string) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function countBy<T>(rows: T[], getKey: (row: T) => string) {
  const counts = new Map<string, number>();
  rows.forEach((row) => {
    const key = getKey(row);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function hashString(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}


