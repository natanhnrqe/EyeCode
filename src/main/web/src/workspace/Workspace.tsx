import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import type { MotionValue } from 'motion/react';
import { BookOpen, Coffee, Files, GraduationCap, Search, Settings, Trophy } from 'lucide-react';
import { bridge, WebShellRequestError } from '../bridge/EyeCodeBridge';
import type { ShellBootstrap, WebShellEnvelope } from '../bridge/protocol';
import type { CompletionPopupState } from '../completion/protocol';
import { CompletionPopup } from '../completion/CompletionPopup';
import { EditorDiagnosticStrip } from '../diagnostics/EditorDiagnosticStrip';
import type { DiagnosticsViewState, WebDiagnostic } from '../diagnostics/protocol';
import type { DocumentPayload, DocumentSnapshot } from '../document/protocol';
import { DocumentationArticleTab } from '../documentation/DocumentationArticleTab';
import { DocumentationExplorer } from '../documentation/DocumentationExplorer';
import type { DocumentationPage } from '../documentation/protocol';
import { LearningCard } from '../learning/LearningCard';
import type { LearningPopupState } from '../learning/protocol';
import { LearnExplorer, LearnWorkspace, type LearnNavigationState, type LearnTopicNavigation } from '../lessons/LearnWorkspace';
import { canFinishLesson } from '../lessons/learnExplorerModel';
import { LessonAnnotation } from '../lessons/LessonAnnotation';
import { LessonPresentationGuide } from '../lessons/LessonGuides';
import type { PracticeGuideProgress } from '../lessons/protocol';
import { selectLessonDiagnosticEducation } from '../lessons/lessonEducationModel';
import { LessonEditorController } from '../lessons/LessonEditorController';
import { LearningPanel } from '../lessons/LearningPanel';
import { LearnContextPanel, type LearnContextTab } from '../lessons/LearnContextPanel';
import type { LessonDescriptor, LessonFile, LessonsCatalog, LessonSession, LessonTracePayload, LessonVerificationResponse, PracticeVerificationResult } from '../lessons/protocol';
import { useChallenge } from '../challenge/useChallenge';
import { ChallengeRightPanel } from '../challenge/ChallengeRightPanel';
import { ChallengeRunDetails, ChallengeTestProgress } from '../challenge/ChallengeRunFeedback';
import type { ChallengeWorkspaceData } from '../challenge/types';
import { MonacoWorkspaceService } from '../monaco/MonacoWorkspaceService';
import { SignaturePopup } from '../signature/SignaturePopup';
import type { SignaturePopupState } from '../signature/protocol';
import { AppBackdrop } from './AppBackdrop';
import { BottomPanel } from './BottomPanel';
import { DockLayout } from './DockLayout';
import { DocumentationTab } from './DocumentationTab';
import { EditorGroupPane } from './EditorGroupPane';
import { EditorTabs, EDITOR_TABS_LIST_ID, EDITOR_TABS_PANEL_ID } from './EditorTabs';
import { tabIdFor } from './ariaTabs';
import { PRIMARY_EDITOR_GROUP_ID, editorGroupResizeRatio, editorGroupSeparatorSize, insertEditorGroup, primaryEditorGroup, pruneEditorGroups, removeEditorGroup, setEditorGroupUri, updateEditorGroupRatio, type EditorGroupNode, type EditorGroupOrientation } from './editorGroups';
import type { EditorGroupDropTarget } from './editorSplitDnd';
import { EyeCodeIcon } from './EyeCodeIcon';
import { MonacoHost } from './MonacoHost';
import { NewProjectDialog } from './NewProjectDialog';
import { NewJavaClassDialog } from './NewJavaClassDialog';
import { PanelEmptyState } from './PanelEmptyState';
import { ProjectExplorer } from './ProjectExplorer';
import { StatusBar } from './StatusBar';
import { TopToolbar } from './TopToolbar';
import { WelcomeScreen } from './WelcomeScreen';
import { challengeDockRules, challengeDockTree, learnPracticeDockRules, learnPracticeDockTree, moveDockPane, projectDockRules, projectDockTree, theoryDockTree, updateDockSplitRatio, type DockNode, type DockRules, type WorkspacePaneId } from './WorkspacePane';
import type { ProjectNode, RunState, TerminalState, TreeReveal, WorkspaceSnapshot } from './protocol';
import { appendRunOutput, emptyRunOutput, type RunOutputState } from './runOutputModel';

type DocumentTab = Omit<DocumentSnapshot, 'content'>;
type BottomPanelId = 'run' | 'terminal' | 'problems' | 'git';
type SidePanelId = 'project' | 'search' | 'documentation' | 'settings';
type AppMode = 'WELCOME' | 'PROJECT' | 'LEARN';
type ExplorerOperation = 'createFile' | 'createDirectory' | 'createJavaClass' | 'createPackage' | 'rename' | 'delete' | 'duplicate';
type ExplorerOperationResult = { path?: string; parent?: string; openFile?: boolean; ancestors?: string[] };
type EditorSurfaceBounds = { key: string; left: number; top: number; width: number; height: number };

const emptyRunState: RunState = { running: false, phase: 'IDLE', finished: false, exitCode: null, stopped: false, rerunAvailable: false, configurations: [], selectedConfigurationId: '' };
const emptyTerminalState: TerminalState = { requested: false, running: false, workingDirectory: '' };
const emptyCompletedLessonIds: ReadonlySet<string> = new Set();

export type WorkspaceChallengeContext = ChallengeWorkspaceData & {
  id: string;
  backLabel?: string;
  onExit(): void;
  onWelcome(): void;
  onLeave(): void;
};

export function Workspace({ onOpenChallenges, onReturnToWelcome, challenge, initialLearnTopic,
  completedLessonIds = emptyCompletedLessonIds, onLessonCompleted, onOpenTopicChallenge }: {
  onOpenChallenges?: () => void;
  onReturnToWelcome?: () => void;
  challenge?: WorkspaceChallengeContext | null;
  initialLearnTopic?: LearnTopicNavigation;
  completedLessonIds?: ReadonlySet<string>;
  onLessonCompleted?(id: string): void;
  onOpenTopicChallenge?(challengeId: string, topic: LearnTopicNavigation): void;
} = {}) {
  const service = useRef(new MonacoWorkspaceService()).current;
  const challengeController = useChallenge(challenge, () => service.saveWorkspaceDocuments());
  const lessonEditor = useRef(new LessonEditorController(service)).current;
  const selectCompletion = useRef((index: number) => service.selectCompletion(index)).current;
  const acceptCompletion = useRef(() => service.acceptSelectedCompletion()).current;
  const [guidePages, setGuidePages] = useState<Record<string, DocumentationPage>>({});
  const [activeLessonFileId, setActiveLessonFileId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [bootstrap, setBootstrap] = useState<ShellBootstrap | null>(null);
  const [message, setMessage] = useState('');
  const [completion, setCompletion] = useState<CompletionPopupState | null>(null);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsViewState | null>(null);
  const [learning, setLearning] = useState<LearningPopupState | null>(null);
  const [signature, setSignature] = useState<SignaturePopupState | null>(null);
  const [backdropScale, setBackdropScale] = useState<MotionValue<number> | null>(null);
  const childrenCache = useRef<Record<string, ProjectNode[]>>({});
  const pendingChildren = useRef(new Map<string, Promise<void>>());
  const [treeChangedPath, setTreeChangedPath] = useState<string | undefined>(undefined);
  const [treeRefreshRevision, setTreeRefreshRevision] = useState(0);
  const [runState, setRunState] = useState<RunState>(emptyRunState);
  const [runOutputState, setRunOutputState] = useState<RunOutputState>(emptyRunOutput());
  const [lessonHasRun, setLessonHasRun] = useState(false);
  const [lessonOutputStale, setLessonOutputStale] = useState(false);
  const [lessonTrace, setLessonTrace] = useState<LessonTracePayload | null>(null);
  const [lessonTraceCapturing, setLessonTraceCapturing] = useState(false);
  const expectedTraceIdRef = useRef(0);
  const [terminalState, setTerminalState] = useState<TerminalState>(emptyTerminalState);
  const [bottomPanel, setBottomPanel] = useState<BottomPanelId>('terminal');
  const [challengeOutputVisible, setChallengeOutputVisible] = useState(false);
  const [learnContextTab, setLearnContextTab] = useState<LearnContextTab>('problems');
  const [sidePanel, setSidePanel] = useState<SidePanelId>('project');
  const [sidePanelCollapsed, setSidePanelCollapsed] = useState(false);
  const [caret, setCaret] = useState({ line: 1, column: 1 });
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newJavaClassOpen, setNewJavaClassOpen] = useState(false);
  const [selectedLearnLesson, setSelectedLearnLesson] = useState<LessonDescriptor | null>(null);
  const [selectedLearnRoadmapItemId, setSelectedLearnRoadmapItemId] = useState<string | null>(null);
  const [learnPath, setLearnPath] = useState<string[]>(['Java', 'Fundamentos', 'Tipos Primitivos']);
  const [learnNavigation, setLearnNavigation] = useState<LearnNavigationState>(initialLearnTopic ?? { screen: 'HOME' });
  const [activeLearnTrackId, setActiveLearnTrackId] = useState<string | null>(initialLearnTopic?.categoryId ?? null);
  const [lessonOrigin, setLessonOrigin] = useState<LearnNavigationState>({ screen: 'HOME' });
  const [lessonSession, setLessonSession] = useState<LessonSession | null>(null);
  const [lessonPresentationReady, setLessonPresentationReady] = useState(false);
  const lessonSessionRef = useRef<LessonSession | null>(null);
  const lessonRequest = useRef(0);
  const [lessonBusy, setLessonBusy] = useState(false);
  const [lessonsCatalog, setLessonsCatalog] = useState<LessonsCatalog | null>(null);
  const [lessonsError, setLessonsError] = useState('');
  const [practiceVerification, setPracticeVerification] = useState<PracticeVerificationResult | null>(null);
  const [practiceVerifying, setPracticeVerifying] = useState(false);
  const [lessonRevision, setLessonRevision] = useState(0);
  const [practiceGuide, setPracticeGuide] = useState<(PracticeGuideProgress & { sessionId: string; revision: number }) | null>(null);
  const practiceSessionId = lessonSession?.phase === 'PRACTICE' ? lessonSession.sessionId : undefined;
  const activePracticeId = lessonSession?.phase === 'PRACTICE' ? lessonSession.practice?.id : undefined;
  const lessonControlsBusy = lessonBusy || practiceVerifying;
  const [projectDockLayout, setProjectDockLayout] = useState<DockNode>(() => projectDockTree);
  const [learnPracticeDockLayout, setLearnPracticeDockLayout] = useState<DockNode>(() => learnPracticeDockTree);
  const [challengeDockLayout, setChallengeDockLayout] = useState<DockNode>(() => challengeDockTree);
  const [learnExplorerCollapsed, setLearnExplorerCollapsed] = useState(false);
  const [documents, setDocuments] = useState<DocumentTab[]>([]);
  const [activeUri, setActiveUri] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>({ recentProjects: [] });
  const [challengeReveal, setChallengeReveal] = useState<TreeReveal>();
  const [childrenByPath, setChildrenByPath] = useState<Record<string, ProjectNode[]>>({});
  const [mode, setMode] = useState<AppMode>(initialLearnTopic ? 'LEARN' : 'WELCOME');
  const [challengePanelCollapsed, setChallengePanelCollapsed] = useState(false);
  const [leavingChallenge, setLeavingChallenge] = useState(false);
  const closedChallengePath = useRef<string | null>(null);
  const [editorGroupTree, setEditorGroupTree] = useState<EditorGroupNode>(primaryEditorGroup);
  const editorGroupCounter = useRef(0);
  const activeSplitResize = useRef<{ pointerId: number; splitPath: string; orientation: EditorGroupOrientation; bounds: DOMRect; separator: HTMLDivElement; pendingRatio: number | null; frame: number | null } | null>(null);
  const [activeSplitPath, setActiveSplitPath] = useState<string | null>(null);
  const [docsFullscreen, setDocsFullscreen] = useState(false);
  const [lessonDocumentation, setLessonDocumentation] = useState<{ sessionId?: string; page: DocumentationPage } | null>(null);
  const lessonDocumentationRequest = useRef(0);
  const shellWorkspace = useRef<HTMLDivElement>(null);
  const [editorSurfaceBounds, setEditorSurfaceBounds] = useState<EditorSurfaceBounds | null>(null);

  useEffect(() => () => service.dispose(), [service]);

  useEffect(() => {
    lessonEditor.setPresentationReadyHandler(ready => {
      setLessonPresentationReady(ready);
      if (ready) {
        setActiveUri(lessonEditor.lessonUri());
        setActiveLessonFileId(lessonEditor.activeFileId());
      }
    });
    return () => lessonEditor.setPresentationReadyHandler(null);
  }, [lessonEditor]);

  useEffect(() => {
    if (mode !== 'LEARN' || lessonsCatalog || lessonsError) return;
    let cancelled = false;
    void bridge.request<LessonsCatalog>('lessons', 'catalog', {})
      .then(catalog => { if (!cancelled) setLessonsCatalog(catalog); })
      .catch(reason => { if (!cancelled) setLessonsError(reason instanceof Error ? reason.message : 'Não foi possível carregar as aulas.'); });
    return () => { cancelled = true; };
  }, [mode, lessonsCatalog, lessonsError]);

  const updateDocument = useCallback((document: DocumentSnapshot) => {
    const tab: DocumentTab = { ...document };
    delete (tab as Partial<DocumentSnapshot>).content;
    setDocuments(items => {
      const index = items.findIndex(item => item.uri === tab.uri);
      if (index < 0) return [...items, tab];
      const next = [...items];
      next[index] = tab;
      return next;
    });
  }, []);

  const replaceChildren = useCallback((update: (current: Record<string, ProjectNode[]>) => Record<string, ProjectNode[]>) => {
    const next = update(childrenCache.current);
    childrenCache.current = next;
    setChildrenByPath(next);
  }, []);

  const readDocumentationPage = useCallback(async (id: string): Promise<DocumentationPage> =>
    guidePages[`guide://${id}`] ?? bridge.request<DocumentationPage>('docs', 'read', { id }), [guidePages]);

  const openDocumentationPage = useCallback(async (id: string): Promise<boolean> => {
    const uri = `guide://${id}`;
    if (guidePages[uri]) {
      setActiveUri(uri);
      return true;
    }
    try {
      const page = await readDocumentationPage(id);
      setGuidePages(current => ({ ...current, [uri]: page }));
      updateDocument({
        uri,
        displayName: page.title,
        content: '',
        language: 'markdown',
        version: 0,
        dirty: false,
        readOnly: true,
        kind: 'guide',
      });
      setActiveUri(uri);
      setMessage('');
      return true;
    } catch (error) {
      setMessage(formatError(error));
      return false;
    }
  }, [guidePages, readDocumentationPage, updateDocument]);

  const openLessonDocumentation = useCallback(async (id: string) => {
    const sessionId = lessonSessionRef.current?.sessionId;
    const request = ++lessonDocumentationRequest.current;
    const isCurrent = () => request === lessonDocumentationRequest.current && lessonSessionRef.current?.sessionId === sessionId;
    try {
      const page = await readDocumentationPage(id);
      if (!isCurrent()) return;
      setLessonDocumentation({ sessionId, page });
      setMessage('');
    } catch (error) {
      if (isCurrent()) setMessage(formatError(error));
    }
  }, [readDocumentationPage]);

  const dismissLessonDocumentation = useCallback(() => {
    lessonDocumentationRequest.current++;
    setLessonDocumentation(null);
  }, []);

  useEffect(() => {
    if (mode !== 'LEARN') dismissLessonDocumentation();
  }, [mode, dismissLessonDocumentation]);

  const loadChildren = useCallback((path: string, force = false): Promise<void> => {
    if (!force && childrenCache.current[path] !== undefined) return Promise.resolve();
    const pending = pendingChildren.current.get(path);
    if (pending) return pending;
    const request = bridge.request<{ parent: string; children: ProjectNode[] }>('workspace', 'children', { path })
      .then(response => replaceChildren(current => ({ ...current, [response.parent]: response.children })))
      .catch(error => { setMessage(formatError(error)); throw error; })
      .finally(() => pendingChildren.current.delete(path));
    pendingChildren.current.set(path, request);
    return request;
  }, [replaceChildren]);

  const refreshWorkspace = useCallback(async () => {
    try {
      const snapshot = await bridge.request<WorkspaceSnapshot>('workspace', 'snapshot', {});
      setWorkspace(snapshot);
      if (snapshot.project) void loadChildren(snapshot.project.root.path);
    } catch (error) { setMessage(formatError(error)); }
  }, [loadChildren]);

  useEffect(() => {
    service.setDocumentChangeHandler(document => { updateDocument(document); if (document.dirty) setMessage(''); });
    service.setLessonEditHandler(() => {
      const session = lessonSessionRef.current;
      if (session?.phase !== 'PRACTICE') return;
      setLessonRevision(revision => revision + 1);
      setPracticeVerification(null);
      setLessonOutputStale(true);
      if (session.practiceCompleted) {
        const updated = { ...session, practiceCompleted: false, canNext: false };
        lessonSessionRef.current = updated;
        setLessonSession(updated);
      }
    });
    service.setCaretPositionHandler(setCaret);
    service.setErrorHandler(setMessage);
    service.setCompletionStateHandler(setCompletion);
    service.setDiagnosticsStateHandler(setDiagnostics);
    service.setLearningStateHandler(setLearning);
    service.setSignatureStateHandler(setSignature);
    return () => {
      service.setLessonEditHandler(null);
      service.setCaretPositionHandler(null);
      service.setCompletionStateHandler(null);
      service.setDiagnosticsStateHandler(null);
      service.setLearningStateHandler(null);
      service.setSignatureStateHandler(null);
    };
  }, [service, updateDocument]);

  useEffect(() => {
    const session = lessonSessionRef.current;
    if (lessonBusy || session?.phase !== 'PRACTICE' || !session.practice?.guideSteps?.length
        || (session.practice.checksOutput && runState.running)) return;
    const practiceId = session.practice.id;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const source = lessonEditor.practiceSource();
      if (source === null) return;
      const execution = lessonExecutionPayload(session);
      const sources = JSON.stringify(execution.lessonWorkspace.files);
      void bridge.request<PracticeGuideProgress>('lessons', 'session/practiceGuide', {
        ...execution, practiceId, source
      }).then(progress => {
        const current = lessonSessionRef.current;
        if (!cancelled && current?.sessionId === session.sessionId && current.phase === 'PRACTICE'
            && current.practice?.id === practiceId && progress.practiceId === practiceId
            && JSON.stringify(lessonEditor.executionFiles()) === sources) {
          setPracticeGuide({ ...progress, sessionId: session.sessionId, revision: lessonRevision });
        }
      }).catch(() => undefined);
    }, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [practiceSessionId, activePracticeId, lessonRevision, runState.running, runState.finished, lessonBusy, lessonEditor]);

  useEffect(() => {
    if (completion) service.hideSignatureHelp();
  }, [completion, service]);

  useEffect(() => {
    const unsubscribe = bridge.subscribe((event: WebShellEnvelope) => {
      if (event.channel === 'shell' && event.name === 'bootstrap') {
        setBootstrap(event.payload as ShellBootstrap);
        setConnected(true);
        void refreshWorkspace();
        void refreshRunState();
        void refreshTerminalState();
      }
      if (event.channel === 'workspace' && event.name === 'changed') {
        const next = event.payload as WorkspaceSnapshot;
        setWorkspace(next);
        childrenCache.current = {};
        pendingChildren.current.clear();
        setChildrenByPath({});
        setTreeChangedPath(undefined);
        setTreeRefreshRevision(0);
        service.clearDiagnostics();
      }
      if (event.channel === 'workspace' && event.name === 'reset') {
        ++lessonRequest.current;
        setLessonBusy(false);
        setPracticeVerification(null);
        setPracticeVerifying(false);
        const session = lessonSessionRef.current;
        if (session) {
          void bridge.request('lessons', 'session/close', { sessionId: session.sessionId });
          lessonEditor.exit();
          lessonSessionRef.current = null;
          setLessonSession(null);
          setLessonDocumentation(null);
        }
        service.resetWorkspace();
        setDocuments([]);
        setGuidePages({});
        setActiveUri(null);
        setCompletion(null);
        setLearning(null);
        setSignature(null);
        setDiagnostics(null);
        setMessage('');
        setMode('WELCOME');
      }
      if (event.channel === 'workspace' && event.name === 'treeChanged') {
        const parent = String((event.payload as { parent?: string }).parent ?? '');
        if (parent) {
          setTreeChangedPath(parent);
          setTreeRefreshRevision(current => current + 1);
        }
      }
      if (event.channel === 'run' && event.name === 'state') setRunState(event.payload as RunState);
      if (event.channel === 'run' && event.name === 'trace') {
        const tracePayload = event.payload as LessonTracePayload;
        if (Number(tracePayload.traceId ?? 0) !== expectedTraceIdRef.current) return;
        setLessonTrace(tracePayload);
        setLessonTraceCapturing(false);
      }
      if (event.channel === 'run' && event.name === 'output') {
        const payload = event.payload as { text?: string; error?: boolean; clear?: boolean };
        if (payload.clear) {
          setRunOutputState(emptyRunOutput());
          setBottomPanel('run');
          return;
        }
        const text = payload.text;
        if (typeof text === 'string') {
          setRunOutputState(state => appendRunOutput(state, { text, error: payload.error === true }));
          setBottomPanel('run');
        }
      }
      if (event.channel === 'terminal' && event.name === 'state') setTerminalState(event.payload as TerminalState);
      if (event.channel !== 'document') return;
      const payload = event.payload as DocumentPayload;
      if (event.name === 'closed') {
        const uri = String(payload.uri ?? '');
        service.close(uri);
        setDocuments(items => items.filter(item => item.uri !== uri));
        setActiveUri(current => current === uri ? null : current);
        return;
      }
      if (event.name === 'activeChanged') {
        const uri = String(payload.uri ?? '');
        setActiveUri(uri);
        service.activate(uri);
        return;
      }
      if (event.name === 'reidentified') {
        const previousUri = String(payload.previousUri ?? '');
        const document = payload.document;
        if (!document?.uri || !previousUri) return;
        service.reidentify(previousUri, document);
        updateDocument(document);
        setDocuments(items => items.filter(item => item.uri !== previousUri));
        setActiveUri(current => current === previousUri ? document.uri : current);
        return;
      }
      const document = event.name === 'saved' || event.name === 'saveFailed' ? payload.document : payload as DocumentSnapshot;
      if (!document?.uri) return;
      if (event.name === 'opened' && document.kind === 'documentation') {
        updateDocument(document);
        return;
      }
      if (service.apply(document, event.name === 'opened' || event.name === 'externalChanged')) updateDocument(document);
      if (event.name === 'saveFailed') setMessage('Não foi possível salvar o documento');
    });
    bridge.emit('shell', 'ready', {});
    return unsubscribe;
  }, [lessonEditor, loadChildren, refreshWorkspace, service, updateDocument]);

  useEffect(() => {
    const initialFile = bootstrap?.initialFile;
    if (initialFile) void bridge.request('document', 'open', { path: initialFile }).catch(error => setMessage(formatError(error)));
  }, [bootstrap]);

  async function refreshRunState() {
    try { setRunState(await bridge.request<RunState>('run', 'state', {})); }
    catch (error) { setMessage(formatError(error)); }
  }

  async function refreshTerminalState() {
    try { setTerminalState(await bridge.request<TerminalState>('terminal', 'state', {})); }
    catch (error) { setMessage(formatError(error)); }
  }

  async function openProject(path?: string) {
    try {
      const revealPath = challenge && path && isSameProjectPath(challenge.path, path) ? challenge.mainFilePath : undefined;
      const snapshot = await bridge.request<WorkspaceSnapshot>('workspace', 'openProject', path ? { path, revealPath } : {}, { timeoutMs: null });
      if (snapshot.project) {
        setChallengeReveal(revealPath ? snapshot.reveal : undefined);
        setWorkspace(snapshot);
        childrenCache.current = {};
        pendingChildren.current.clear();
        setChildrenByPath({});
        setTreeChangedPath(undefined);
        setTreeRefreshRevision(0);
      service.clearDiagnostics();
      setMode('PROJECT');
      if (challenge && !isSameProjectPath(challenge.path, snapshot.project.root.path)) challenge.onLeave();
    }
    setMessage('');
  } catch (error) {
      if (path && error instanceof WebShellRequestError && error.code === 'INVALID_PROJECT') {
        try { setWorkspace(await bridge.request<WorkspaceSnapshot>('workspace', 'removeRecent', { path })); }
        catch { setMessage(formatError(error)); }
      }
      setMessage(formatError(error));
    }
  }

  const challengeOpenPath = useRef<string | null>(null);
  useEffect(() => {
    const path = challenge?.path;
    if (!path || challengeOpenPath.current === path) return;
    challengeOpenPath.current = path;
    void openProject(path);
  }, [challenge?.path]);

  useEffect(() => {
    const challengePath = challenge?.path;
    if (!challengePath) return undefined;
    return () => {
      if (closedChallengePath.current === challengePath) return;
      void bridge.request('workspace', 'closeProject', { path: challengePath }).catch(() => undefined);
    };
  }, [challenge?.path]);

  async function chooseProjectLocation(): Promise<string | undefined> {
    const response = await bridge.request<{ path?: string; cancelled?: boolean }>('workspace', 'chooseDirectory', {}, { timeoutMs: null });
    return response.path;
  }

  async function createProject(request: { name: string; location: string; groupId: string }) {
    const snapshot = await bridge.request<WorkspaceSnapshot>('workspace', 'createProject', request, { timeoutMs: null });
    if (snapshot.project) {
      setWorkspace(snapshot);
      childrenCache.current = {};
      pendingChildren.current.clear();
      setChildrenByPath({});
      setTreeChangedPath(undefined);
      setTreeRefreshRevision(0);
      service.clearDiagnostics();
      setMode('PROJECT');
      setNewProjectOpen(false);
      setMessage('');
      if (challenge && !isSameProjectPath(challenge.path, snapshot.project.root.path)) challenge.onLeave();
    }
  }

  async function removeRecentProject(path: string) {
    try {
      setWorkspace(await bridge.request<WorkspaceSnapshot>('workspace', 'removeRecent', { path }));
      setMessage('');
    } catch (error) { setMessage(formatError(error)); }
  }

  async function newDocument() {
    try { await bridge.request('document', 'new', {}); setMessage(''); }
    catch (error) { setMessage(formatError(error)); }
  }

  async function createJavaClass(name: string) {
    const root = workspace.project?.root.path;
    if (!root) return;
    const result = await operateProject('createJavaClass', root, name);
    if (result.path && result.openFile) await openFile(result.path);
    setNewJavaClassOpen(false);
  }

  async function openFile(path: string) {
    try {
      await bridge.request('workspace', 'openFile', { path });
      setChallengeReveal(current => current?.targetPath === path ? undefined : current);
      setMessage('');
    }
    catch (error) { setMessage(formatError(error)); }
  }

  async function refreshProject(paths: string[]): Promise<string[]> {
    try {
      const snapshot = await bridge.request<WorkspaceSnapshot>('workspace', 'refresh', { paths });
      setWorkspace(snapshot);
      const validPaths = snapshot.validPaths ?? [];
      setTreeChangedPath(validPaths[0]);
      setTreeRefreshRevision(current => current + 1);
      return validPaths;
    } catch (error) {
      setMessage(formatError(error));
      return [];
    }
  }

  async function operateProject(operation: ExplorerOperation, target: string, name?: string): Promise<ExplorerOperationResult> {
    try {
      const result = await bridge.request<ExplorerOperationResult>('workspace', operation, {
        target,
        ...(name ? { name } : {}),
      });
      if (result.parent) void loadChildren(result.parent, true);
      setMessage('');
      return result;
    } catch (error) {
      setMessage(formatError(error));
      throw error;
    }
  }

  async function activate(uri: string): Promise<boolean> {
    if (uri.startsWith('guide://')) {
      setActiveUri(uri);
      return true;
    }
    if (uri.startsWith('lesson://')) {
      return activateLessonFile(uri);
    }
    try { await bridge.request('document', 'activate', { uri }); return true; }
    catch (error) { setMessage(formatError(error)); return false; }
  }

  async function navigateProblem(uri: string, diagnostic: WebDiagnostic) {
    if (await activate(uri)) service.revealDiagnostic(uri, diagnostic);
  }

  function splitEditorTab(uri: string, side: 'RIGHT' | 'BOTTOM') {
    setEditorGroupTree(tree => insertEditorGroup(tree, PRIMARY_EDITOR_GROUP_ID, side, ++editorGroupCounter.current, uri) ?? tree);
  }

  function handleTabSplitDrop(uri: string, drop: EditorGroupDropTarget) {
    if (drop.zone === 'CENTER' && drop.groupId === PRIMARY_EDITOR_GROUP_ID) {
      void activate(uri);
      return;
    }
    setEditorGroupTree(tree => drop.zone === 'CENTER'
      ? setEditorGroupUri(tree, drop.groupId, uri)
      : insertEditorGroup(tree, drop.groupId, drop.zone, ++editorGroupCounter.current, uri) ?? tree);
  }

  function closeEditorGroup(groupId: number) {
    setEditorGroupTree(tree => removeEditorGroup(tree, groupId));
  }

  useEffect(() => () => {
    const active = activeSplitResize.current;
    if (active && active.frame !== null) cancelAnimationFrame(active.frame);
  }, []);

  function beginSplitResize(event: ReactPointerEvent<HTMLDivElement>, splitPath: string, orientation: EditorGroupOrientation) {
    if (event.button !== 0) return;
    const separator = event.currentTarget;
    const bounds = separator.parentElement?.getBoundingClientRect();
    if (!bounds) return;
    event.preventDefault();
    separator.setPointerCapture(event.pointerId);
    activeSplitResize.current = { pointerId: event.pointerId, splitPath, orientation, bounds, separator, pendingRatio: null, frame: null };
    setActiveSplitPath(splitPath);
  }

  function scheduleSplitRatio(active: NonNullable<typeof activeSplitResize.current>, ratio: number) {
    active.pendingRatio = ratio;
    if (active.frame !== null) return;
    active.frame = requestAnimationFrame(() => {
      active.frame = null;
      if (active.pendingRatio === null) return;
      const pending = active.pendingRatio;
      active.pendingRatio = null;
      setEditorGroupTree(tree => updateEditorGroupRatio(tree, active.splitPath, pending));
    });
  }

  function moveSplitResize(event: ReactPointerEvent<HTMLDivElement>) {
    const active = activeSplitResize.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const horizontal = active.orientation === 'horizontal';
    const size = horizontal ? active.bounds.width : active.bounds.height;
    const pointer = horizontal ? event.clientX - active.bounds.left : event.clientY - active.bounds.top;
    scheduleSplitRatio(active, editorGroupResizeRatio(pointer, size));
  }

  function finishSplitResize(event: ReactPointerEvent<HTMLDivElement>) {
    const active = activeSplitResize.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if (active.frame !== null) {
      cancelAnimationFrame(active.frame);
      active.frame = null;
    }
    if (active.pendingRatio !== null) {
      const pending = active.pendingRatio;
      active.pendingRatio = null;
      setEditorGroupTree(tree => updateEditorGroupRatio(tree, active.splitPath, pending));
    }
    if (active.separator.hasPointerCapture(event.pointerId)) active.separator.releasePointerCapture(event.pointerId);
    activeSplitResize.current = null;
    setActiveSplitPath(null);
    service.layout();
  }

  useEffect(() => {
    setEditorGroupTree(tree => pruneEditorGroups(tree, uri => documents.some(document => document.uri === uri)));
  }, [documents]);

  async function close(uri: string) {
    if (uri.startsWith('guide://')) {
      const remaining = documents.filter(item => item.uri !== uri);
      setDocuments(remaining);
      setGuidePages(current => {
        const next = { ...current };
        delete next[uri];
        return next;
      });
      setActiveUri(current => current === uri
        ? (remaining.find(item => item.kind !== 'guide')?.uri ?? null)
        : current);
      return;
    }
    try { await bridge.request('document', 'close', { uri }); }
    catch (error) { setMessage(formatError(error)); }
  }

  function lessonExecutionPayload(session: LessonSession) {
    const practice = session.phase === 'PRACTICE' ? session.practice : undefined;
    return {
      context: 'lesson',
      sessionId: session.sessionId,
      practiceId: practice?.id ?? '',
      lessonWorkspace: { files: lessonEditor.executionFiles(), mainClass: practice?.mainClass ?? session.workspace!.mainClass }
    };
  }

  async function run(name: 'run' | 'rerun' | 'stop') {
    if (challenge && name !== 'stop') setChallengeOutputVisible(false);
    const session = lessonSessionRef.current;
    const lessonPayload = name !== 'stop' && lessonRunAvailable && session ? lessonExecutionPayload(session) : null;
    if (mode === 'LEARN' && name !== 'stop' && !lessonPayload) return;
    if (lessonPayload) setLearnContextTab('output');
    try {
      const response = await bridge.request<{ started?: boolean }>('run', name, lessonPayload ?? {});
      const activeSession = lessonSessionRef.current;
      if (!lessonPayload || !response.started || !session || activeSession?.sessionId !== session.sessionId
          || activeSession.currentStep !== session.currentStep || activeSession.phase !== session.phase) return;
      setLessonHasRun(true);
      setLessonOutputStale(JSON.stringify(lessonPayload.lessonWorkspace.files) !== JSON.stringify(lessonEditor.executionFiles()));
      setLessonTrace(null);
      expectedTraceIdRef.current = 0;
      if (session.phase !== 'PRACTICE' || session.practice?.checksOutput) return;
      setLessonTraceCapturing(true);
      bridge.request<{ started: boolean; traceId: number }>('run', 'trace', lessonPayload).then(result => {
        if (lessonSessionRef.current?.sessionId !== session.sessionId) return;
        if (result?.started) {
          expectedTraceIdRef.current = result.traceId;
        } else {
          expectedTraceIdRef.current = 0;
          setLessonTraceCapturing(false);
        }
      }, () => {
        if (lessonSessionRef.current?.sessionId !== session.sessionId) return;
        expectedTraceIdRef.current = 0;
        setLessonTraceCapturing(false);
      });
    } catch (error) { setMessage(formatError(error)); }
  }

  async function terminal(name: 'show' | 'restart' | 'stop') {
    try {
      await bridge.request('terminal', name, {});
      setMessage('');
    } catch (error) { setMessage(formatError(error)); }
  }

  function selectBottomPanel(id: BottomPanelId) {
    setBottomPanel(id);
    if (id === 'terminal' && !terminalState.running) void terminal('show');
  }

  const challengeTerminalPath = useRef<string | undefined>(undefined);
  const challengePath = challenge?.path;
  const currentProjectPath = workspace.project?.root.path;
  useEffect(() => {
    if (!challengePath || !currentProjectPath || mode !== 'PROJECT' || challengeTerminalPath.current === challengePath
      || !isSameProjectPath(challengePath, currentProjectPath)) return;
    challengeTerminalPath.current = challengePath;
    if (!terminalState.requested) void terminal('show');
  }, [challengePath, currentProjectPath, mode, terminalState.requested]);

  const challengeExitBlocked = leavingChallenge || challengeController?.operation === 'restoring' || challengeController?.operation === 'saving';

  async function exitChallenge(destination: 'back' | 'welcome' = 'back') {
    if (!challenge || challengeExitBlocked || lessonControlsBusy) return;
    setLeavingChallenge(true);
    try {
      if (!await service.saveWorkspaceDocuments()) {
        setMessage('Não foi possível salvar os arquivos do desafio.');
        return;
      }
      await challengeController?.stopChallenge();
      if (lessonSessionRef.current) await closeLesson();
      await bridge.request('workspace', 'closeProject', { path: challenge.path });
      closedChallengePath.current = challenge.path;
      if (destination === 'welcome') challenge.onWelcome();
      else challenge.onExit();
    } catch (error) {
      setMessage(formatError(error));
    } finally {
      setLeavingChallenge(false);
    }
  }

  function verifyChallenge() {
    if (runState.running || leavingChallenge) return;
    setChallengeOutputVisible(true);
    void challengeController?.submitChallenge();
  }

  function selectLearnContextTab(id: LearnContextTab) {
    setLearnContextTab(id);
  }

  async function selectConfiguration(id: string) {
    try { await bridge.request('run', 'selectConfiguration', { id }); }
    catch (error) { setMessage(formatError(error)); }
  }

  async function windowAction(action: 'windowMinimize' | 'windowToggleMaximize' | 'windowClose') {
    try { await bridge.request('native', action, {}); }
    catch (error) { setMessage(formatError(error)); }
  }

  function openLessons() {
    setMessage('');
    setActiveLearnTrackId(null);
    setLearnNavigation({ screen: 'HOME' });
    setMode('LEARN');
  }

  function openLearnDocumentation() {
    const topicId = learnNavigation.screen === 'TOPIC' ? learnNavigation.topicId : undefined;
    const references = lessonSessionRef.current ? selectedLearnLesson?.documentationReferences
      : lessonsCatalog?.categories.flatMap(category => category.topics).find(topic => topic.id === topicId)?.lessons
        .flatMap(lesson => lesson.documentationReferences ?? []);
    const articleId = references?.find(reference => reference.id)?.id ?? 'java/jdk/fundamentos/variables';
    void openLessonDocumentation(articleId);
  }

  async function returnToWelcome() {
    if (lessonControlsBusy) return;
    if (challenge) {
      await exitChallenge('welcome');
      return;
    }
    if (lessonSessionRef.current) await closeLesson();
    setMode('WELCOME');
    onReturnToWelcome?.();
  }

  function selectSidePanel(id: SidePanelId) {
    if (lessonSession) void closeLesson();
    if (id === sidePanel && !sidePanelCollapsed) {
      setSidePanelCollapsed(true);
      return;
    }
    setSidePanel(id);
    setSidePanelCollapsed(false);
  }

  async function startLesson(lesson: LessonDescriptor) {
    const requestId = ++lessonRequest.current;
    setMessage('');
    setPracticeVerification(null);
    setPracticeVerifying(false);
    setLessonBusy(true);
    try {
      const session = await bridge.request<LessonSession>('lessons', 'session/start', { lessonId: lesson.id });
      if (requestId !== lessonRequest.current) return;
      setLessonPresentationReady(false);
      setLessonHasRun(false);
      setLessonOutputStale(false);
      if (session.kind === 'THEORY') lessonEditor.exit();
      else if (session.workspace) openLessonWorkspace(session);
      setActiveLessonFileId(lessonEditor.activeFileId());
      lessonSessionRef.current = session;
      setLessonSession(session);
      setLearnNavigation({ screen: 'LESSON' });
      setLearnContextTab(session.canRunExample ? 'output' : 'problems');
    } catch (error) { if (requestId === lessonRequest.current) setMessage(formatError(error)); }
    finally { if (requestId === lessonRequest.current) setLessonBusy(false); }
  }

  async function changeLessonStep(action: 'next' | 'previous') {
    const current = lessonSessionRef.current;
    if (!current || lessonControlsBusy || runState.running || !(action === 'next' ? current.canNext : current.canPrevious)) return;
    lessonEditor.cancelAnimation();
    setPracticeVerification(null);
    setPracticeVerifying(false);
    const requestId = ++lessonRequest.current;
    setLessonBusy(true);
    try {
      const session = await bridge.request<LessonSession>('lessons', `session/${action}`, { sessionId: current.sessionId });
      if (requestId !== lessonRequest.current || lessonSessionRef.current?.sessionId !== session.sessionId) return;
      setLessonRevision(revision => revision + 1);
      if (session.kind === 'THEORY') lessonEditor.exit();
      else if (!lessonEditor.lessonUri() && session.workspace) openLessonWorkspace(session);
      else {
        lessonEditor.applySession(session);
        syncLessonDocuments();
      }
      setLessonOutputStale(true);
      setLessonTrace(null);
      setLessonTraceCapturing(false);
      expectedTraceIdRef.current = 0;
      lessonSessionRef.current = session;
      setLessonSession(session);
      setActiveLessonFileId(lessonEditor.activeFileId());
    } catch (error) { if (requestId === lessonRequest.current) setMessage(formatError(error)); }
    finally { if (requestId === lessonRequest.current) setLessonBusy(false); }
  }

  async function verifyPractice() {
    const current = lessonSessionRef.current;
    const source = lessonEditor.practiceSource();
    if (!current || current.phase !== 'PRACTICE' || !current.practice || source === null || lessonControlsBusy || runState.running) return;
    const requestId = ++lessonRequest.current;
    const sessionId = current.sessionId;
    const practiceId = current.practice.id;
    const execution = lessonExecutionPayload(current);
    const sources = JSON.stringify(execution.lessonWorkspace.files);
    setPracticeVerification(null);
    setPracticeVerifying(true);
    try {
      const response = await bridge.request<LessonVerificationResponse>('lessons', 'session/verify', {
        ...execution, sessionId, practiceId, source
      });
      if (requestId !== lessonRequest.current || lessonSessionRef.current?.sessionId !== sessionId
          || JSON.stringify(lessonEditor.executionFiles()) !== sources || response.session.sessionId !== sessionId
          || response.session.phase !== 'PRACTICE' || response.session.practice?.id !== practiceId) return;
      lessonSessionRef.current = response.session;
      setLessonSession(response.session);
      setPracticeVerification(response.verification);
    } catch (error) { if (requestId === lessonRequest.current) setMessage(formatError(error)); }
    finally { if (requestId === lessonRequest.current) setPracticeVerifying(false); }
  }

  async function closeLesson() {
    const session = lessonSessionRef.current;
    if (!session) return;
    dismissLessonDocumentation();
    const requestId = ++lessonRequest.current;
    setLessonBusy(true);
    lessonEditor.cancelAnimation();
    setPracticeVerification(null);
    setPracticeVerifying(false);
    if (runState.running) {
      try { await bridge.request('run', 'stop', {}); }
      catch (error) { if (requestId === lessonRequest.current) setMessage(formatError(error)); }
    }
    if (requestId !== lessonRequest.current) return;
    setLessonTrace(null);
    setLessonTraceCapturing(false);
    expectedTraceIdRef.current = 0;
    try { await bridge.request('lessons', 'session/close', { sessionId: session.sessionId }); }
    catch (error) { if (requestId === lessonRequest.current) setMessage(formatError(error)); }
    finally {
      if (requestId === lessonRequest.current) {
        const lessonUris = lessonEditor.documents().map(document => document.uri);
        lessonEditor.exit();
        setDocuments(items => items.filter(document => !lessonUris.includes(document.uri)));
        setActiveUri(service.activeModelUri());
        lessonSessionRef.current = null;
        setLessonSession(null);
        setActiveLessonFileId(null);
        setLessonBusy(false);
      }
    }
  }

  async function leaveLearn() {
    if (!challenge) {
      await returnToWelcome();
      return;
    }
    if (lessonControlsBusy) return;
    await closeLesson();
    setMode('PROJECT');
  }

  async function returnToLearnTopic() {
    if (lessonControlsBusy) return;
    await closeLesson();
    setLearnNavigation(lessonOrigin.screen === 'LESSON' ? { screen: 'HOME' } : lessonOrigin);
  }

  function finishLesson() {
    const session = lessonSessionRef.current;
    if (!session || lessonControlsBusy || !canFinishLesson(session)) return;
    onLessonCompleted?.(session.lessonId);
    void returnToLearnTopic();
  }

  function activateLessonFile(uri: string): boolean {
    if (!lessonEditor.activateLessonFile(uri)) return false;
    setActiveUri(uri);
    setActiveLessonFileId(lessonEditor.activeFileId());
    return true;
  }

  function openLessonWorkspace(session: LessonSession): void {
    lessonEditor.openWorkspace(session);
    lessonEditor.applySession(session);
    syncLessonDocuments();
  }

  function syncLessonDocuments(): void {
    const tabs = lessonEditor.documents().map(({ content, ...tab }) => tab);
    setDocuments(items => [...items.filter(item => item.kind !== 'lesson'), ...tabs]);
    setActiveUri(lessonEditor.lessonUri());
    setActiveLessonFileId(lessonEditor.activeFileId());
  }

  async function returnToLearnHome() {
    if (lessonControlsBusy) return;
    await closeLesson();
    setActiveLearnTrackId(null);
    setLearnNavigation({ screen: 'HOME' });
  }

  async function returnToLearnRoadmap() {
    if (lessonControlsBusy) return;
    const lesson = selectedLearnLesson;
    await closeLesson();
    if (!lesson) return setLearnNavigation({ screen: 'HOME' });
    setActiveLearnTrackId(lesson.categoryId);
    setLearnNavigation({ screen: 'ROADMAP', categoryId: lesson.categoryId });
  }

  async function returnToLearnTopicFromBreadcrumb() {
    if (lessonControlsBusy) return;
    const lesson = selectedLearnLesson;
    await closeLesson();
    if (!lesson) return setLearnNavigation({ screen: 'HOME' });
    setActiveLearnTrackId(lesson.categoryId);
    setLearnNavigation({ screen: 'TOPIC', categoryId: lesson.categoryId, topicId: lesson.topicId });
  }

  async function openLearnLesson(lesson: LessonDescriptor, path: string[]) {
    if (!lesson.executable || lessonControlsBusy) return;
    const currentSession = lessonSessionRef.current;
    if (currentSession?.lessonId === lesson.id) return;
    if (currentSession) await closeLesson();
    setSelectedLearnLesson(lesson);
    setActiveLearnTrackId(lesson.categoryId);
    setLearnPath(path);
    setSelectedLearnRoadmapItemId(null);
    if (learnNavigation.screen !== 'LESSON') setLessonOrigin(learnNavigation);
    await startLesson(lesson);
  }

  const activeDocument = documents.find(document => document.uri === activeUri);
  const guidePage = activeDocument?.kind === 'guide' ? guidePages[activeDocument.uri] : undefined;
  const lessonDocuments = documents.filter(document => document.kind === 'lesson');
  const activeLessonDocument = activeDocument?.kind === 'lesson' ? activeDocument : null;
  const activeEditorDocument = activeDocument?.kind === 'documentation' || activeDocument?.kind === 'guide'
    ? undefined : activeDocument;
  const projectMode = mode === 'PROJECT';
  const docsFullscreenActive = docsFullscreen && !!guidePage;
  const lessonGuidePage = mode === 'LEARN' && lessonDocumentation && lessonDocumentation.sessionId === lessonSession?.sessionId
    ? lessonDocumentation.page : undefined;
  const fullscreenGuidePage = lessonGuidePage ?? (docsFullscreenActive ? guidePage : undefined);
  const openFullscreenDocumentation = lessonGuidePage ? openLessonDocumentation : openDocumentationPage;
  const closeFullscreenDocumentation = lessonGuidePage ? dismissLessonDocumentation : () => setDocsFullscreen(false);
  const renderGuideArticle = guidePage ? (
    <DocumentationArticleTab page={guidePage} fullscreen={false}
      onOpenRelated={id => void openDocumentationPage(id)}
      onToggleFullscreen={() => setDocsFullscreen(value => !value)} />
  ) : null;
  const learnMode = mode === 'LEARN';
  const layoutKind = learnMode && lessonSession?.kind === 'THEORY' ? 'THEORY' : learnMode ? 'LEARN' : challenge ? 'CHALLENGE' : 'PROJECT';
  const challengeMode = layoutKind === 'CHALLENGE' && challenge && challengeController
    && workspace.project && isSameProjectPath(challenge.path, workspace.project.root.path);
  const learnNavigationVisible = learnMode && learnNavigation.screen !== 'LESSON';
  const editorVisible = (projectMode && activeDocument?.kind !== 'documentation' && activeDocument?.kind !== 'guide')
    || (learnMode && !learnNavigationVisible && lessonSession?.kind !== 'THEORY');
  const lessonRunAvailable = learnMode && !!lessonSession?.workspace && !!lessonEditor.lessonUri() && !lessonControlsBusy
    && (lessonSession.phase === 'PRACTICE' || !!lessonSession.canRunExample && lessonPresentationReady);
  const completedGuideSteps = practiceGuide && practiceGuide.sessionId === practiceSessionId
    && practiceGuide.practiceId === activePracticeId && practiceGuide.revision === lessonRevision
    && !(lessonSession?.practice?.checksOutput && runState.running) ? practiceGuide.completedSteps : 0;
  const lessonDiagnostic = learnMode && lessonPresentationReady
    ? selectLessonDiagnosticEducation(diagnostics, lessonEditor.lessonUri()) : null;
  const lessonMainClass = (lessonSession?.phase === 'PRACTICE' ? lessonSession.practice?.mainClass : undefined)
    ?? lessonSession?.workspace?.mainClass;
  const runAvailable = projectMode ? runState.configurations.length > 0 : lessonRunAvailable;
  useEffect(() => {
    if (!challengeMode || !challengeController?.tests.length) return;
    const runShortcut = (event: KeyboardEvent) => {
      if (event.key !== 'F10' || !event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat && !challengeController.operation && !runState.running) verifyChallenge();
    };
    window.addEventListener('keydown', runShortcut, true);
    return () => window.removeEventListener('keydown', runShortcut, true);
  }, [challengeMode, challengeController, runState.running]);

  const toolbar = <TopToolbar learnMode={learnMode} projectName={projectMode || challenge ? workspace.project?.name : undefined} projectPath={projectMode ? workspace.project?.path : undefined} recentProjects={workspace.recentProjects} runState={runState} runAvailable={runAvailable}
    lessonMainClass={learnMode ? lessonMainClass : undefined}
    onOpenLearnDocumentation={openLearnDocumentation}
    onNewProject={() => setNewProjectOpen(true)} onOpenProject={() => void openProject()} onNewFile={() => void newDocument()}
    onOpenRecentProject={path => void openProject(path)} onRemoveRecentProject={path => void removeRecentProject(path)}
    onWelcome={mode === 'WELCOME' ? undefined : () => void returnToWelcome()}
    welcomeDisabled={lessonControlsBusy || challengeExitBlocked}
    onRun={() => void run('run')} onRerun={() => void run('rerun')}
    onStop={() => void run('stop')} onSelectConfiguration={id => void selectConfiguration(id)}
    onOpenSearch={() => setSidePanel('search')} onOpenSettings={() => setSidePanel('settings')}
    onWindowAction={action => void windowAction(action)}
    learnBack={learnMode ? {
      label: learnNavigationVisible ? challenge ? 'Voltar ao desafio' : 'Voltar à tela inicial' : 'Voltar às aulas',
      disabled: lessonControlsBusy,
      onBack: () => void (learnNavigationVisible ? leaveLearn() : returnToLearnTopic())
    } : undefined}
    challenge={challengeMode && challenge && challengeController ? {
      className: challenge.mainFilePath.split(/[/\\]/).pop()?.replace(/\.java$/, '') ?? challengeController.challenge.title,
      operation: leavingChallenge ? 'leaving' : challengeController.operation,
      backLabel: challenge.backLabel,
      canRun: challengeController.tests.length > 0,
      saved: !documents.some(document => document.dirty),
      onRun: verifyChallenge,
      onStop: () => void challengeController.stopChallenge(),
      onRestore: () => void challengeController.restoreStarter(),
      onBack: () => void exitChallenge()
    } : undefined} />;
  const challengeFeedback = challengeMode && challenge && challengeController ? {
    progress: <ChallengeTestProgress controller={challengeController} />,
    details: challengeController.run || challengeController.error
      ? <ChallengeRunDetails controller={challengeController} javaRelease={challenge.javaRelease}
        onOpenOutput={() => { setChallengeOutputVisible(true); setBottomPanel('run'); }} /> : undefined,
    console: challengeOutputVisible
      ? <div className="challenge-run-console">
        <pre className="run-output" aria-label="Saída do Maven">{challengeController.run?.output
          || challengeController.error || challengeController.run?.message || 'Aguardando a saída do Maven…'}</pre>
      </div> : undefined
  } : undefined;
  const renderPane = (paneId: WorkspacePaneId) => {
    if (paneId === 'explorer') return <aside className="side-panel">
      {learnMode ? (!learnNavigationVisible ? <LearnExplorer activeTrackId={activeLearnTrackId} catalog={lessonsCatalog} selectedLessonId={lessonSession?.lessonId ?? selectedLearnLesson?.id ?? null}
        completedLessonIds={completedLessonIds} busy={lessonControlsBusy}
        files={lessonSession?.kind === 'PRACTICE' ? lessonEditor.lessonFiles() : []} activeFileId={activeLessonFileId}
        onOpenFile={fileId => { const uri = lessonEditor.lessonUriFor(fileId); if (uri) activateLessonFile(uri); }} onOpenLesson={openLearnLesson} /> : null) : sidePanel === 'project' ? <ProjectExplorer project={workspace.project} childrenByPath={childrenByPath}
        reveal={challengeMode ? challengeReveal : workspace.reveal} treeChangedPath={treeChangedPath} treeRefreshRevision={treeRefreshRevision} onLoadChildren={loadChildren} onOpenFile={openFile}
        onRefresh={refreshProject} onOperation={operateProject} onOpenProject={() => void openProject()} onNewFile={() => void newDocument()}
        challengeRuntime={challengeMode && challenge ? <><span><Coffee size={13} aria-hidden /> Java {challenge.javaRelease} · Maven</span><small>Alterações salvas automaticamente</small></> : undefined} /> : sidePanel === 'documentation' ? <DocumentationExplorer
        activeId={activeDocument?.kind === 'guide' && activeUri ? activeUri.slice('guide://'.length) : null}
        onOpen={id => void openDocumentationPage(id)} /> : <section className="auxiliary-panel">
        <header className="panel-heading"><span>{sideTitle(sidePanel)}</span></header>
        {sidePanel === 'search' ? <PanelEmptyState icon="search" title="Busca no projeto"
          description="Aqui você vai encontrar arquivos, símbolos e trechos de código em todo o projeto. Esta visão ainda está sendo construída."
          meantime={[<><kbd>Ctrl+F</kbd> abre a busca no arquivo aberto no editor.</>, 'A Documentação tem busca própria nas páginas de referência.']}
          action={{ label: 'Buscar na Documentação', run: () => setSidePanel('documentation') }} />
        : <PanelEmptyState icon="settings" title="Configurações do EyeCode"
          description="Aqui vão morar as preferências do editor, os atalhos e a aparência do EyeCode. Esta visão ainda está sendo construída."
          meantime={['O autosave já guarda suas edições automaticamente.', 'O JDK já vem embutido — nada a configurar antes de programar.']} />}
      </section>}
    </aside>;
    if (paneId === 'editor') {
      const primaryRegion = <section className="editor-region" data-editor-group-id={PRIMARY_EDITOR_GROUP_ID} data-editor-region-slot>
        {projectMode && activeDocument?.kind === 'documentation' && <DocumentationTab document={activeDocument} />}
        {projectMode && activeDocument?.kind === 'guide' && !docsFullscreenActive && renderGuideArticle}
        {projectMode && !documents.length && <div className="workspace-empty"><div className="empty-mark">EC</div><h1>Comece a programar</h1>
          <span>Abra um arquivo pelo painel Projeto ou crie algo novo.</span><div><button type="button" className="primary-action" onClick={() => setNewJavaClassOpen(true)}>Nova Classe Java</button></div></div>}
        {learnMode && !lessonSession && <div className="workspace-empty"><h1>{selectedLearnLesson?.title ?? 'Aulas'}</h1>
          {lessonBusy ? <span role="status">Abrindo aula…</span> : <>
            {message && <span role="alert">{message}</span>}
            {selectedLearnLesson?.executable && <button type="button" className="primary-action" onClick={() => startLesson(selectedLearnLesson)}>Iniciar aula</button>}
          </>}
        </div>}
        {projectMode && <EditorDiagnosticStrip state={diagnostics} onNavigate={navigateProblem} />}
      </section>;
      const renderGroupNode = (node: EditorGroupNode, splitPath: string): ReactNode => {
        if (node.type === 'group') {
          return node.groupId === PRIMARY_EDITOR_GROUP_ID ? primaryRegion : <EditorGroupPane group={node} documents={documents}
            guidePages={guidePages} service={service} onOpenRelated={id => void openDocumentationPage(id)}
            onCloseGroup={() => closeEditorGroup(node.groupId)} />;
        }
        const splitStyle = node.orientation === 'horizontal'
          ? { gridTemplateColumns: `${node.ratio}fr ${editorGroupSeparatorSize}px ${1 - node.ratio}fr` }
          : { gridTemplateRows: `${node.ratio}fr ${editorGroupSeparatorSize}px ${1 - node.ratio}fr` };
        return <div className={`editor-group-split is-${node.orientation}`} style={splitStyle}>
          <div className="editor-group-split-child">{renderGroupNode(node.first, splitPath ? `${splitPath}/first` : 'first')}</div>
          <div className={`dock-split-separator dock-split-separator-${node.orientation}${activeSplitPath === splitPath ? ' is-active' : ''} editor-group-separator`}
            role="separator" aria-orientation={node.orientation === 'horizontal' ? 'vertical' : 'horizontal'}
            aria-valuenow={Math.round(node.ratio * 100)}
            onPointerDown={event => beginSplitResize(event, splitPath, node.orientation)} onPointerMove={moveSplitResize}
            onPointerUp={finishSplitResize} onPointerCancel={finishSplitResize}>
            <span className="dock-split-grip" aria-hidden="true" />
          </div>
          <div className="editor-group-split-child">{renderGroupNode(node.second, splitPath ? `${splitPath}/second` : 'second')}</div>
        </div>;
      };
      const editorTabStripMounted = projectMode || !!(lessonSession?.kind === 'PRACTICE' && lessonSession.workspace);
      return <section className="main-workspace" data-pane-id="editor">
        <div className="editor-stack">
          {projectMode ? <EditorTabs documents={documents} activeUri={activeUri} onActivate={uri => void activate(uri)} onClose={uri => void close(uri)}
            onSplitRight={uri => splitEditorTab(uri, 'RIGHT')} onSplitDown={uri => splitEditorTab(uri, 'BOTTOM')}
            onTabSplitDrop={handleTabSplitDrop} toolbarActions={!!challengeMode} /> : lessonSession?.kind === 'PRACTICE' && lessonSession.workspace ? <>
            <EditorTabs documents={lessonDocuments} activeUri={activeUri} onActivate={uri => void activate(uri)} onClose={() => undefined} closable={false} />
          </> : <header className="learn-editor-tabs" data-dock-handle>{learnPath.join(' / ')}</header>}
          <div className="editor-groups" id={EDITOR_TABS_PANEL_ID}
            role={editorTabStripMounted ? 'tabpanel' : undefined}
            aria-labelledby={editorTabStripMounted && activeUri && (projectMode ? documents : lessonDocuments).some(document => document.uri === activeUri) ? tabIdFor(EDITOR_TABS_LIST_ID, activeUri) : undefined}>
            {renderGroupNode(editorGroupTree, '')}
          </div>
          {learnMode && lessonSession?.phase === 'PRESENTATION' && lessonSession.workspace &&
            <LessonPresentationGuide session={lessonSession} ready={lessonPresentationReady} busy={lessonControlsBusy || runState.running}
              onFocus={(range, fileId) => { lessonEditor.focusExample(range, fileId); syncLessonDocuments(); }}
              onReplay={() => { lessonEditor.replayPresentation(lessonSession); syncLessonDocuments(); }}
              onPrevious={() => void changeLessonStep('previous')} onNext={() => void changeLessonStep('next')} onFinish={finishLesson} />}
        </div>
      </section>;
    }
    if (paneId === 'bottom') return learnMode ? <LearnContextPanel active={learnContextTab} output={lessonHasRun ? runOutputState.chunks : []}
      outputDropped={lessonHasRun ? runOutputState.droppedChars : 0} runState={lessonHasRun ? runState : emptyRunState}
      staleOutput={lessonOutputStale} mainClass={lessonMainClass} diagnostics={diagnostics} documents={documents}
      trace={lessonTrace} capturing={lessonTraceCapturing} onSelect={selectLearnContextTab}
      onNavigateProblem={(uri, diagnostic) => void navigateProblem(uri, diagnostic)}
      onOpenRelated={id => void openLessonDocumentation(id)} /> : <BottomPanel active={bottomPanel} output={runOutputState.chunks} outputDropped={runOutputState.droppedChars} runState={runState} terminalState={terminalState}
      terminalEnabled={mode !== 'WELCOME'} diagnostics={diagnostics} documents={documents} onSelect={selectBottomPanel}
      onNavigateProblem={(uri, diagnostic) => void navigateProblem(uri, diagnostic)}
      onNewTerminal={() => { setBottomPanel('terminal'); void terminal('show'); }}
      onRestartTerminal={() => void terminal('restart')}
      onStopTerminal={() => void terminal('stop')}
      onClearRunOutput={() => setRunOutputState(emptyRunOutput())}
      toolbarStatus={challengeFeedback?.progress} terminalDetails={challengeFeedback?.details} runContent={challengeFeedback?.console} />;
    if (paneId === 'lesson') {
      if (challenge && layoutKind === 'CHALLENGE' && challengeController) {
        return challengePanelCollapsed
            ? <nav className="challenge-rail" aria-label="Painel do desafio recolhido">
                <button type="button" className="challenge-rail-expand" onClick={() => setChallengePanelCollapsed(false)}
                  aria-label="Mostrar painel do desafio" title="Mostrar painel do desafio"><span aria-hidden="true">❮</span></button>
              </nav>
            : <ChallengeRightPanel controller={challengeController} onCollapse={() => setChallengePanelCollapsed(true)}
                onRun={verifyChallenge} runBlocked={runState.running || leavingChallenge} onOpenDocumentation={id => { void openDocumentationPage(id); }} />;
      }
      return lessonSession ? <LearningPanel session={lessonSession} lessonTitle={selectedLearnLesson?.title} busy={lessonBusy || runState.running}
        verification={practiceVerification} completedGuideSteps={completedGuideSteps}
        verifying={practiceVerifying} onVerify={() => void verifyPractice()} onPrevious={() => void changeLessonStep('previous')}
        onNext={() => void changeLessonStep('next')} onFinish={finishLesson} hasDiagnostics={(diagnostics?.results ?? []).some(result => result.diagnostics.length > 0)}
        category={learnPath[0]} topic={learnPath[1]}
        documentationReferences={selectedLearnLesson?.documentationReferences} onOpenDocumentation={id => void openLessonDocumentation(id)}
        onShowProblems={() => selectLearnContextTab('problems')} /> : null;
    }
    return null;
  };
  const dockTree = layoutKind === 'CHALLENGE' ? challengeDockLayout : layoutKind === 'THEORY' ? theoryDockTree : layoutKind === 'LEARN' ? learnPracticeDockLayout : projectDockLayout;
  const dockRules: DockRules | null = layoutKind === 'CHALLENGE' ? challengeDockRules : layoutKind === 'LEARN' ? learnPracticeDockRules : layoutKind === 'PROJECT' ? projectDockRules : null;
  const updateDockRatio = (splitId: string, ratio: number) => {
    if (layoutKind === 'LEARN') setLearnPracticeDockLayout(current => updateDockSplitRatio(current, splitId, ratio));
    if (layoutKind === 'CHALLENGE') setChallengeDockLayout(current => updateDockSplitRatio(current, splitId, ratio));
    if (layoutKind === 'PROJECT') setProjectDockLayout(current => updateDockSplitRatio(current, splitId, ratio));
  };
 const editorSurfaceKey = `${mode}:${learnNavigation.screen}:${layoutKind}`;

  const editorSurfaceVisible =
   editorVisible &&
   editorSurfaceBounds !== null &&
   editorSurfaceBounds.width > 0 &&
    editorSurfaceBounds.height > 0;
  const learnStatusBreadcrumbs = learnMode && lessonSession ? [
    { label: 'Aulas', onClick: lessonControlsBusy ? undefined : () => void returnToLearnHome() },
    { label: learnPath[0], onClick: lessonControlsBusy ? undefined : () => void returnToLearnRoadmap() },
    { label: learnPath[1], onClick: lessonControlsBusy ? undefined : () => void returnToLearnTopicFromBreadcrumb() },
    { label: learnPath[2] ?? lessonSession.title },
    ...(activeLessonDocument ? [{ label: activeLessonDocument.displayName }] : [])
  ] : undefined;
  const canDockDrop = (paneId: WorkspacePaneId, targetId: WorkspacePaneId, side: 'LEFT' | 'RIGHT' | 'TOP' | 'BOTTOM') =>
    dockRules !== null && moveDockPane(dockTree, paneId, targetId, side, dockRules) !== null;
  const resolveDockPreview = (paneId: WorkspacePaneId, targetId: WorkspacePaneId, side: 'LEFT' | 'RIGHT' | 'TOP' | 'BOTTOM', ratio: number) =>
    dockRules === null ? null : moveDockPane(dockTree, paneId, targetId, side, dockRules, ratio);
  const handleDockDrop = (paneId: WorkspacePaneId, targetId: WorkspacePaneId, side: 'LEFT' | 'RIGHT' | 'TOP' | 'BOTTOM', ratio: number) => {
    if (!dockRules) return;
    if (layoutKind === 'LEARN') setLearnPracticeDockLayout(current => moveDockPane(current, paneId, targetId, side, learnPracticeDockRules, ratio) ?? current);
    if (layoutKind === 'CHALLENGE') setChallengeDockLayout(current => moveDockPane(current, paneId, targetId, side, challengeDockRules, ratio) ?? current);
    if (layoutKind === 'PROJECT') setProjectDockLayout(current => moveDockPane(current, paneId, targetId, side, projectDockRules, ratio) ?? current);
  };
  useLayoutEffect(() => {
    const shell = shellWorkspace.current;
    if (!shell) {
      setEditorSurfaceBounds(null);
      return;
    }
    let frame: number | null = null;
    let layoutFrame: number | null = null;
    const measure = () => {
      const slot = shell.querySelector<HTMLElement>('[data-editor-region-slot]');
      if (!slot) {
        setEditorSurfaceBounds(null);
        return;
      }
      const shellBounds = shell.getBoundingClientRect();
      const slotBounds = slot.getBoundingClientRect();
      const next = {
        key: editorSurfaceKey,
        left: slotBounds.left - shellBounds.left,
        top: slotBounds.top - shellBounds.top,
        width: slotBounds.width,
        height: slotBounds.height
      };
      setEditorSurfaceBounds(current => current && current.key === next.key && current.left === next.left && current.top === next.top
        && current.width === next.width && current.height === next.height ? current : next);
      bridge.emit('document', 'layout', { x: slotBounds.left, y: slotBounds.top, width: slotBounds.width, height: slotBounds.height });
      if (editorVisible && slotBounds.width > 0 && slotBounds.height > 0) {
        if (layoutFrame !== null) cancelAnimationFrame(layoutFrame);
        layoutFrame = requestAnimationFrame(() => {
          layoutFrame = null;
          service.layout();
        });
      }
    };
    const schedule = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = null;
        measure();
      });
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(shell);
    const slot = shell.querySelector<HTMLElement>('[data-editor-region-slot]');
    if (slot) observer.observe(slot);
    measure();
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      if (layoutFrame !== null) cancelAnimationFrame(layoutFrame);
      observer.disconnect();
    };
  }, [dockTree, editorSurfaceKey, editorVisible, service, editorGroupTree]);
  if (challenge && (!workspace.project || !isSameProjectPath(challenge.path, workspace.project.root.path) || mode === 'WELCOME')) {
    return <main className="challenge-arena-gate" role={message && !leavingChallenge ? 'alert' : undefined} aria-busy={leavingChallenge || !message}>
      {(!message || leavingChallenge) && <span className="challenge-spinner" aria-hidden="true" />}
      <p>{leavingChallenge ? 'Fechando o ambiente do desafio…' : message || 'Preparando o ambiente do desafio...'}</p>
      {!leavingChallenge && message && <button type="button" className="quiet-action" onClick={() => void openProject(challenge.path)}>Tentar novamente</button>}
      {!leavingChallenge && <button type="button" className="quiet-action" onClick={challenge.onExit}>{challenge.backLabel ?? 'Voltar aos desafios'}</button>}
    </main>;
  }
  return <main className={`app-shell${challengeMode ? ' is-challenge-workspace' : ''}`}>
    <AppBackdrop scale={backdropScale} />
    {toolbar}
    <span className="visually-hidden" aria-live="polite">{projectMode ? `Painel ${sideTitle(sidePanel)} aberto` : ''}</span>
    <div ref={shellWorkspace} className={`shell-workspace${mode === 'WELCOME' ? ' is-welcome' : ''}${learnNavigationVisible ? ' is-learn-navigation' : ''}`} aria-hidden={mode === 'WELCOME'}>
      {projectMode ? <nav className="activity-bar" aria-label="Exibições do workspace">
        {activityItems.map(id => <button key={id}
          type="button" className={sidePanel === id && !sidePanelCollapsed ? 'is-active' : ''} onClick={() => selectSidePanel(id)}
          aria-label={activityLabel(id)} aria-expanded={sidePanel === id ? !sidePanelCollapsed : undefined}>
          {activityIcon(id)}
          <span className="activity-label">{activityLabel(id)}</span>
        </button>)}
        {challengeMode && <>
          <span className="challenge-activity-divider" aria-hidden />
          <button type="button" onClick={() => { if (!challengeController?.operation) openLessons(); }}>
            <GraduationCap size={17} aria-hidden /><span className="activity-label">Aulas</span>
          </button>
          <button type="button" onClick={() => void exitChallenge()}>
            <Trophy size={17} aria-hidden /><span className="activity-label">{challenge?.backLabel ?? 'Desafios'}</span>
          </button>
          <button type="button" className="challenge-activity-settings" onClick={() => selectSidePanel('settings')} aria-label="Configurações" title="Configurações">
            <Settings size={16} aria-hidden />
          </button>
        </>}
      </nav> : !learnNavigationVisible && <nav className="activity-bar learn-activity-bar" aria-label="Navegação da aula"><button type="button" className={!learnExplorerCollapsed ? 'is-active' : ''} onClick={() => setLearnExplorerCollapsed(value => !value)} aria-label={learnExplorerCollapsed ? 'Mostrar aulas' : 'Ocultar aulas'} aria-expanded={!learnExplorerCollapsed}><EyeCodeIcon name="learn" /><span className="activity-label">Aulas</span></button></nav>}
      {learnNavigationVisible && <LearnWorkspace navigation={learnNavigation} catalog={lessonsCatalog} error={lessonsError}
        completedLessonIds={completedLessonIds} busy={lessonBusy} actionError={message} onRetry={() => setLessonsError('')}
        onHome={() => { setActiveLearnTrackId(null); setLearnNavigation({ screen: 'HOME' }); }}
        onOpenRoadmap={categoryId => { setActiveLearnTrackId(categoryId); setLearnNavigation({ screen: 'ROADMAP', categoryId }); }}
        onOpenTopic={(categoryId, topicId) => { setActiveLearnTrackId(categoryId); setLearnNavigation({ screen: 'TOPIC', categoryId, topicId }); }}
        onOpenLesson={openLearnLesson} onOpenTopicChallenge={onOpenTopicChallenge} />}
      <DockLayout tree={dockTree} renderPane={renderPane} layoutKind={layoutKind}
        className={[(learnExplorerCollapsed && learnMode) || (projectMode && sidePanelCollapsed) ? 'is-learn-explorer-collapsed' : undefined,
          layoutKind === 'CHALLENGE' && challengePanelCollapsed ? 'is-challenge-panel-collapsed' : undefined].filter(Boolean).join(' ') || undefined}
        canDockDrop={dockRules ? canDockDrop : undefined} resolveDockPreview={dockRules ? resolveDockPreview : undefined} onDockDrop={handleDockDrop}
        onRatioChange={updateDockRatio} onEditorGeometryChange={() => service.layout()} />
      <section className={`persistent-editor-surface${editorSurfaceVisible ? '' : ' is-hidden'}`} style={editorSurfaceBounds ? {
        left: editorSurfaceBounds.left,
        top: editorSurfaceBounds.top,
        width: editorSurfaceBounds.width,
        height: editorSurfaceBounds.height
      } : undefined} aria-hidden={!editorSurfaceVisible}>
        <MonacoHost service={service} />
      </section>
    </div>
    {projectMode ? <StatusBar activeUri={activeEditorDocument?.uri} displayName={activeEditorDocument?.displayName}
      projectRoot={workspace.project?.root.path} projectName={workspace.project?.name} caret={caret} message={message} runState={runState}
      javaRelease={challengeMode && challenge ? challenge.javaRelease : undefined}
      breadcrumbs={challengeMode && challengeController ? [
        { label: 'Aprender', onClick: () => { if (!challengeController.operation) openLessons(); } },
        { label: challenge?.backLabel ?? 'Desafios', onClick: () => void exitChallenge() },
        ...(challengeController.challenge.metadata?.track ? [{ label: challengeController.challenge.metadata.track }] : [])
      ] : undefined} />
      : learnMode && lessonSession ? <StatusBar breadcrumbs={learnStatusBreadcrumbs} caret={caret} message={message} runState={runState} /> : <div className="shell-status-spacer" />}
    {mode === 'WELCOME' && <section className="welcome-mode"><WelcomeScreen recentProjects={workspace.recentProjects} onNewProject={() => setNewProjectOpen(true)} onOpenProject={() => void openProject()}
      onOpenRecentProject={path => void openProject(path)} onRemoveRecentProject={path => void removeRecentProject(path)} onLessons={openLessons}
      onChallenges={onOpenChallenges} onBackdropScale={setBackdropScale}
      onDocumentation={() => { void openDocumentationPage('java/jdk/fundamentos/variables').then(opened => { if (opened) setDocsFullscreen(true); }); }} /></section>}
    <div className="overlay-root">
      {signature && !completion && <SignaturePopup state={signature} />}
      {completion && <CompletionPopup state={completion} onSelect={selectCompletion} onAccept={acceptCompletion} />}
      {learning && !signature && <LearningCard state={learning} onNavigate={identifier => service.navigateLearning(identifier)}
        onAction={action => service.openLearningAction(action)} onHover={hovered => service.setLearningHovered(hovered)} />}
      {lessonDiagnostic && <LessonAnnotation service={service} lessonUri={lessonEditor.lessonUri()} diagnostic={lessonDiagnostic} />}
      {newProjectOpen && <NewProjectDialog onCancel={() => setNewProjectOpen(false)} onBrowse={chooseProjectLocation} onCreate={createProject} />}
      {newJavaClassOpen && <NewJavaClassDialog onCancel={() => setNewJavaClassOpen(false)} onCreate={createJavaClass} />}
    </div>
    {fullscreenGuidePage && <section className="docs-immersive" aria-label="Documentação">
      <DocumentationExplorer
        activeId={fullscreenGuidePage.id}
        onOpen={id => void openFullscreenDocumentation(id)} />
      <section className="docs-immersive-reader">
        <DocumentationArticleTab page={fullscreenGuidePage} fullscreen
          onOpenRelated={id => void openFullscreenDocumentation(id)}
          onToggleFullscreen={closeFullscreenDocumentation} />
      </section>
      <button type="button" className="docs-immersive-exit" onClick={closeFullscreenDocumentation} autoFocus={!!lessonGuidePage}>
        {lessonGuidePage ? lessonSession ? 'Voltar à aula' : 'Voltar às aulas' : 'Sair da tela cheia'}
      </button>
    </section>}
  </main>;
}

function isSameProjectPath(a: string, b: string): boolean {
  const normalize = (path: string) => path.replace(/\//g, '\\').toLowerCase();
  return normalize(a) === normalize(b);
}

const activityItems: SidePanelId[] = ['project', 'search', 'documentation'];

function activityIcon(id: SidePanelId) {
  if (id === 'project') return <Files size={19} aria-hidden />;
  if (id === 'search') return <Search size={19} aria-hidden />;
  return <BookOpen size={19} aria-hidden />;
}

function activityLabel(id: SidePanelId): string {
  return ({ project: 'Projeto', search: 'Busca', documentation: 'Docs', settings: 'Configurações' })[id];
}


function sideTitle(id: SidePanelId): string {
  return ({ project: 'Projeto', search: 'Busca', documentation: 'Documentação', settings: 'Configurações' })[id];
}

function formatError(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && 'message' in error) {
    const value = error as { code: string; message: string };
    return `${value.code}: ${value.message}`;
  }
  return error instanceof Error ? error.message : String(error);
}
