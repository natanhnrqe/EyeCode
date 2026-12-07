import { bridge } from '../bridge/EyeCodeBridge';
import type { WebShellEnvelope } from '../bridge/protocol';
import type { DocumentSnapshot } from '../document/protocol';
import type { CompletionGeometry, CompletionPopupState, CompletionResponse } from '../completion/protocol';
import type { LearningPopupState, LearningResponse, LearningCardPayload } from '../learning/protocol';
import type { SignaturePopupState } from '../signature/protocol';
import { signatureHoverRegionAt } from '../signature/callContext';
import { monacoLocations } from '../navigation/navigationTarget';
import type { NavigationResponsePayload } from '../navigation/navigationTarget';
import { renderHoverContent } from './hoverContent';
import { canResolveCandidate, createResolvePrefetchCache, mergeDocumentation, toMonacoEdits, truncateDocumentation } from './autoImportResolve';
import type { CompletionResolveResult, ResolveEdits } from './autoImportResolve';
import type { DiagnosticsViewState, DiagnosticsPublish, WebDiagnostic } from '../diagnostics/protocol';
import { parseJdtPublish, parseQuickFixes, jdtWebDiagnostics, overlappingMarkers, quickFixRequestSpan, toMonacoCodeActions } from '../diagnostics/quickFixes';
import { parseLessonRunDiagnostics } from '../diagnostics/lessonRunDiagnostics';
import type { JdtQuickFix } from '../diagnostics/quickFixes';
import type { Disposable, MonacoApi, MonacoCodeActionContext, MonacoCodeActionList, MonacoContentChangeEvent, MonacoCursorPositionEvent, MonacoEditor, MonacoInlayHint, MonacoInlayHintList, MonacoKeyEvent, MonacoLocation, MonacoModel, MonacoMouseEvent, MonacoRange, MonacoRenameLocation, MonacoSnippetController, MonacoWorkspaceEdit } from './api';
import { isValidJavaIdentifier, renameFailureMessage, toMonacoRenameLocation, type PrepareRenamePayload, type RenameResponsePayload } from '../refactor/applyRename';
import type { LessonEditorRange, PresentationProgram } from '../lessons/protocol';

type DocumentChangeHandler = (document: DocumentSnapshot) => void;
type CaretPositionHandler = (position: { line: number; column: number }) => void;
type PendingCompletion = {
  uri: string;
  modelVersion: number;
  editor: MonacoEditor;
  model: MonacoModel;
  position: { lineNumber: number; column: number };
  caretOffset: number;
};

type PendingLearning = PendingCompletion & {
  key: string;
  anchor?: { left: number; top: number };
};
type LearningRequestTarget = Omit<PendingLearning, 'modelVersion'> & {
  startOffset?: number;
  endOffset?: number;
};
type PendingDiagnostics = { uri: string; model: MonacoModel; modelVersion: number };
type PendingEphemeralModel = { content: string; language: string; readOnly: boolean };
type LearningOutcome = { key: string; found: boolean | null };
type HoverResponse = {
  contents?: Array<{ kind?: string; value?: string }>;
  rangeStart?: number;
  rangeEnd?: number;
};
type SignatureResponse = {
  signatures?: Array<{
    label?: string;
    documentation?: string;
    parameters?: Array<{ label?: string; labelStart?: number; labelEnd?: number; documentation?: string }>;
  }>;
  activeSignature?: number;
  activeParameter?: number;
};

const LEARNING_CARD_OPEN_DELAY_MS = 200;
const LEARNING_CARD_CLOSE_DELAY_MS = 10;
const LESSON_TYPING_CADENCE_MS = 32;
const INLAY_HINT_MODE = 'type';

type InlayHintsResponse = { hints?: Array<{ offset: number; label: string }> };

export class MonacoWorkspaceService {
  private readonly models = new Map<string, MonacoModel>();
  private readonly ephemeralModels = new Map<string, MonacoModel>();
  private readonly ephemeralReadOnly = new Map<string, boolean>();
  private readonly pendingEphemeralModels = new Map<string, PendingEphemeralModel>();
  private pendingEphemeralActiveUri: string | null = null;
  private readonly lessonPracticeUris = new Set<string>();
  private readonly ephemeralDecorations = new Map<string, string[]>();
  private readonly viewStates = new Map<string, unknown>();
  private readonly pendingReveals = new Map<string, { line: number; column: number }>();
  private readonly pending = new Map<string, DocumentSnapshot>();
  private readonly confirmedVersions = new Map<string, number>();
  private readonly readOnly = new Map<string, boolean>();
  private readonly changeQueues = new Map<string, Promise<void>>();
  private readonly modelContentListeners = new Map<string, Disposable>();
  private editor: MonacoEditor | null = null;
  private api: MonacoApi | null = null;
  private keyListener: Disposable | null = null;
  private cursorListener: Disposable | null = null;
  private mouseMoveListener: Disposable | null = null;
  private mouseLeaveListener: Disposable | null = null;
  private scrollListener: Disposable | null = null;
  private signatureMouseListener: Disposable | null = null;
  private signatureModelListener: Disposable | null = null;
  private signatureScrollListener: Disposable | null = null;
  private signatureKeyListener: Disposable | null = null;
  private inlayHintsProvider: Disposable | null = null;
  private definitionProvider: Disposable | null = null;
  private referencesProvider: Disposable | null = null;
  private quickFixProvider: Disposable | null = null;
  private renameProvider: Disposable | null = null;
  private readonly viewportListeners = new Set<() => void>();
  private lessonTyping: { uri: string; frame: number; finalCode: string; resolve: (finished: boolean) => void } | null = null;
  private completionMessageUnsubscribe: (() => void) | null = null;
  private suppressContentChange = false;
  private disposed = false;
  private onDocumentChange: DocumentChangeHandler | null = null;
  private onLessonEdit: (() => void) | null = null;
  private onCaretPosition: CaretPositionHandler | null = null;
  private onError: ((message: string) => void) | null = null;
  private onDiagnosticsState: ((state: DiagnosticsViewState | null) => void) | null = null;
  private readonly diagnosticsByUri = new Map<string, DiagnosticsPublish>();
  private readonly jdtPublishesByUri = new Map<string, DiagnosticsPublish>();
  private readonly pendingDiagnostics = new Map<string, PendingDiagnostics>();
  private readonly latestDiagnosticsRequestIds = new Map<string, string>();
  private readonly diagnosticsTimers = new Map<string, number>();
  private jdtMessageUnsubscribe: (() => void) | null = null;
  private onCompletionState: ((state: CompletionPopupState | null) => void) | null = null;
  private completionState: CompletionPopupState | null = null;
  private readonly pendingCompletions = new Map<string, PendingCompletion>();
  private latestCompletionRequestId: string | null = null;
  private readonly resolvePrefetch = createResolvePrefetchCache(item => this.requestCompletionResolve(item));
  private completionResolvePrefetchRequest: string | null = null;
  private completionNavigationFrame: number | null = null;
  private completionNavigationDelta = 0;
  private completionNavigationSession: string | null = null;
  private suppressCompletionTrigger = false;
  private onLearningState: ((state: LearningPopupState | null) => void) | null = null;
  private learningState: LearningPopupState | null = null;
  private readonly pendingLearning = new Map<string, PendingLearning>();
  private latestLearningRequestId: string | null = null;
  private hoverKey: string | null = null;
  private learningOutcome: LearningOutcome | null = null;
  private readonly pendingJavadoc = new Map<string, Promise<LearningCardPayload | null>>();
  private onSignatureState: ((state: SignaturePopupState | null) => void) | null = null;
  private signatureState: SignaturePopupState | null = null;
  private signatureCallKey: string | null = null;
  private latestSignatureRequestId: string | null = null;
  private editorHovered = false;
  private learningHovered = false;
  private learningHideTimer: number | null = null;
  private learningOpenTimer: number | null = null;

  setDocumentChangeHandler(handler: DocumentChangeHandler): void {
    this.onDocumentChange = handler;
  }

  setLessonEditHandler(handler: (() => void) | null): void {
    this.onLessonEdit = handler;
  }

  setCaretPositionHandler(handler: CaretPositionHandler | null): void {
    this.onCaretPosition = handler;
  }

  setErrorHandler(handler: ((message: string) => void) | null): void {
    this.onError = handler;
  }

  setCompletionStateHandler(handler: ((state: CompletionPopupState | null) => void) | null): void {
    this.onCompletionState = handler;
  }

  setLearningStateHandler(handler: ((state: LearningPopupState | null) => void) | null): void {
    this.onLearningState = handler;
  }

  setSignatureStateHandler(handler: ((state: SignaturePopupState | null) => void) | null): void {
    this.onSignatureState = handler;
  }

  setDiagnosticsStateHandler(handler: ((state: DiagnosticsViewState | null) => void) | null): void {
    this.onDiagnosticsState = handler;
  }

  activeModelUri(): string | null {
    return this.documentUri(this.editor?.getModel() ?? null);
  }

  clearActiveModel(): void {
    this.cancelLessonTyping();
    this.hideCompletion();
    this.hideLearning();
    this.editor?.setModel(null);
    this.publishDiagnosticsForActiveModel();
  }

  activateWorkspaceModel(uri: string | null): void {
    if (uri) this.activate(uri);
    else this.clearActiveModel();
  }

  lessonAnnotationAnchor(uri: string, range: LessonEditorRange): { left: number; top: number } | null {
    if (this.activeModelUri() !== uri || !this.editor) return null;
    const caret = this.editor.getScrolledVisiblePosition({ lineNumber: range.startLineNumber, column: range.startColumn });
    const node = this.editor.getDomNode();
    if (!caret || !node) return null;
    const bounds = node.getBoundingClientRect();
    return { left: bounds.left + caret.left, top: bounds.top + caret.top + caret.height };
  }

  subscribeViewport(listener: () => void): () => void {
    this.viewportListeners.add(listener);
    return () => this.viewportListeners.delete(listener);
  }

  layout(): void {
    this.editor?.layout();
    this.refreshCompletionGeometry();
  }

  async saveWorkspaceDocuments(): Promise<boolean> {
    const uris = [...this.models.keys()].filter(uri => uri.startsWith('eyecode://workspace/') || uri.startsWith('file:'));
    const results = await Promise.all(uris.map(async uri => {
      try {
        await this.changeQueues.get(uri);
        await bridge.request('document', 'save', { uri }, { timeoutMs: null });
        return true;
      } catch {
        return false;
      }
    }));
    return results.every(Boolean);
  }

  attachGroupEditor(container: HTMLElement, uri: string): { dispose(): void } | null {
    if (this.disposed || !this.api) return null;
    const model = this.models.get(uri) ?? this.ephemeralModels.get(uri) ?? null;
    if (!model) return null;
    const readOnly = this.readOnly.get(uri) ?? this.ephemeralReadOnly.get(uri) ?? false;
    const groupEditor = this.api.editor.create(container, {
      theme: 'eyecode-dark',
      automaticLayout: true,
      minimap: { enabled: false },
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 13,
      fontLigatures: false,
      scrollBeyondLastLine: false,
      smoothScrolling: false,
      guides: { indentation: true, highlightActiveIndentation: false, bracketPairs: true, bracketPairsHorizontal: false },
      inlayHints: { enabled: 'on' },
      quickSuggestions: false,
      wordBasedSuggestions: false,
      suggestOnTriggerCharacters: false,
      readOnly,
      model
    });
    return { dispose: () => groupEditor.dispose() };
  }

  mountEphemeralModel(uri: string, content: string, language: string, readOnly: boolean, activate = true): void {
    if (!this.editor || !this.api) {
      this.pendingEphemeralModels.set(uri, { content, language, readOnly });
      if (activate) this.pendingEphemeralActiveUri = uri;
      return;
    }
    this.installEphemeralModel(uri, content, language, readOnly, activate);
  }

  registerLessonFile(uri: string, content: string, language: string, readOnly: boolean): void {
    this.mountEphemeralModel(uri, content, language, readOnly, false);
  }

  updateLessonFile(uri: string, content: string): void {
    this.setEphemeralModelValue(uri, content);
  }

  activateLessonFile(uri: string): boolean {
    if (!this.ephemeralModels.has(uri) && !this.pendingEphemeralModels.has(uri)) return false;
    if (!this.editor) {
      this.pendingEphemeralActiveUri = uri;
      return true;
    }
    this.activateEphemeralModel(uri);
    return this.activeModelUri() === uri;
  }

  disposeLessonWorkspace(uris: Iterable<string>): void {
    for (const uri of uris) this.disposeEphemeralModel(uri);
  }

  private installEphemeralModel(uri: string, content: string, language: string, readOnly: boolean, activate: boolean): void {
    if (!this.editor || !this.api) return;
    this.hideCompletion();
    this.hideLearning();
    const model = this.ephemeralModels.get(uri) ?? this.api.editor.createModel(content, language, this.api.Uri.parse(uri));
    this.ephemeralModels.set(uri, model);
    this.ephemeralReadOnly.set(uri, readOnly);
    this.attachModelContentListener(uri, model);
    if (!activate) return;
    const current = this.editor.getModel();
    const currentUri = this.documentUri(current);
    if (current && currentUri && !this.ephemeralModels.has(currentUri)) this.viewStates.set(currentUri, this.editor.saveViewState());
    this.editor.setModel(model);
    this.editor.updateOptions({ readOnly });
    const viewState = this.viewStates.get(uri);
    if (viewState) this.editor.restoreViewState(viewState);
    this.publishDiagnosticsForActiveModel();
  }

  setEphemeralModelValue(uri: string, content: string): void {
    const pending = this.pendingEphemeralModels.get(uri);
    if (pending) {
      pending.content = content;
      return;
    }
    const model = this.ephemeralModels.get(uri);
    if (!model || model.getValue() === content) return;
    this.suppressContentChange = true;
    try { model.setValue(content); } finally { this.suppressContentChange = false; }
  }

  setEphemeralReadOnly(uri: string, readOnly: boolean): void {
    const pending = this.pendingEphemeralModels.get(uri);
    if (pending) {
      pending.readOnly = readOnly;
      return;
    }
    const model = this.ephemeralModels.get(uri);
    this.ephemeralReadOnly.set(uri, readOnly);
    if (model && this.editor?.getModel() === model) {
      this.editor.updateOptions({ readOnly });
    }
  }

  setLessonPracticeIntelligence(uri: string, enabled: boolean): void {
    if (enabled) {
      this.lessonPracticeUris.add(uri);
      const model = this.ephemeralModels.get(uri);
      if (model) this.scheduleDiagnostics(uri, model);
    } else {
      this.lessonPracticeUris.delete(uri);
      this.invalidateDiagnostics(uri, this.ephemeralModels.get(uri) ?? null);
    }
  }

  activateEphemeralModel(uri: string): void {
    const model = this.ephemeralModels.get(uri);
    if (!model || !this.editor) return;
    this.hideCompletion();
    this.hideLearning();
    const current = this.editor.getModel();
    const currentUri = this.documentUri(current);
    if (current && currentUri && currentUri !== uri) this.viewStates.set(currentUri, this.editor.saveViewState());
    this.editor.setModel(model);
    this.editor.updateOptions({ readOnly: this.ephemeralReadOnly.get(uri) ?? true });
    const viewState = this.viewStates.get(uri);
    if (viewState) this.editor.restoreViewState(viewState);
    this.publishDiagnosticsForActiveModel();
  }

  focus(): void { this.editor?.focus(); }

  ephemeralModelValue(uri: string): string | null {
    return this.ephemeralModels.get(uri)?.getValue() ?? this.pendingEphemeralModels.get(uri)?.content ?? null;
  }

  async playPresentationProgram(uri: string, program: PresentationProgram): Promise<boolean> {
    this.cancelLessonTyping();
    const model = this.ephemeralModels.get(uri);
    if (!model || this.activeModelUri() !== uri || model.getValue() !== program.sourceCode) return false;
    if (program.operations.length === 0) return model.getValue() === program.targetCode;
    for (let index = 0; index < program.operations.length; index++) {
      const operation = program.operations[index];
      if (operation.type === 'MATERIALIZE') {
        this.setEphemeralModelValue(uri, program.targetCode);
        continue;
      }
      const start = model.getPositionAt(operation.startOffset);
      const end = model.getPositionAt(operation.endOffset);
      let replacementText = operation.text;
      let editStart = start;
      if (operation.prefix || operation.suffix) {
        const firstCharacter = replacementText.charAt(0);
        if (!firstCharacter) return false;
        if (!this.applyLessonModelEdit(uri, model, {
          range: { startLineNumber: start.lineNumber, startColumn: start.column, endLineNumber: end.lineNumber, endColumn: end.column },
          text: `${operation.prefix}${firstCharacter}${operation.suffix}`,
          forceMoveMarkers: true
        })) return false;
        replacementText = replacementText.slice(firstCharacter.length);
        editStart = model.getPositionAt(operation.startOffset + operation.prefix.length + firstCharacter.length);
      }
      const finished = await this.animateEphemeralEdit(uri, {
        startLineNumber: editStart.lineNumber,
        startColumn: editStart.column,
        endLineNumber: operation.prefix || operation.suffix ? editStart.lineNumber : end.lineNumber,
        endColumn: operation.prefix || operation.suffix ? editStart.column : end.column
      }, replacementText, program.targetCode, LESSON_TYPING_CADENCE_MS, index === program.operations.length - 1);
      if (!finished) return false;
    }
    return model.getValue() === program.targetCode;
  }

  animateEphemeralEdit(uri: string, range: LessonEditorRange, replacementText: string, finalCode: string,
                       cadenceMillis: number, validateFinalCode = true): Promise<boolean> {
    this.cancelLessonTyping();
    const model = this.ephemeralModels.get(uri);
    if (!uri.startsWith('lesson://') || !model || this.activeModelUri() !== uri || !this.editor || cadenceMillis < 1) {
      return Promise.resolve(false);
    }
    const startOffset = model.getOffsetAt({ lineNumber: range.startLineNumber, column: range.startColumn });
    let remainingDeletion = model.getOffsetAt({ lineNumber: range.endLineNumber, column: range.endColumn }) - startOffset;
    return new Promise(resolve => {
      const startedAt = performance.now();
      let progress = 0;
      let written = 0;
      const establishIndentation = (): boolean => {
        let end = written;
        while (replacementText.charAt(end) === ' ' || replacementText.charAt(end) === '\t') end++;
        if (end === written) return true;
        const position = model.getPositionAt(startOffset + written);
        if (!this.applyLessonModelEdit(uri, model, {
          range: { startLineNumber: position.lineNumber, startColumn: position.column, endLineNumber: position.lineNumber, endColumn: position.column },
          text: replacementText.slice(written, end), forceMoveMarkers: true
        })) return false;
        written = end;
        return true;
      };
      const write = (now: number) => {
        const active = this.lessonTyping;
        if (active?.uri !== uri || this.activeModelUri() !== uri || this.ephemeralModels.get(uri) !== model
            || this.editor?.getModel() !== model || model.uri.toString() !== uri) {
          this.lessonTyping = null;
          resolve(false);
          return;
        }
        const target = Math.floor((now - startedAt) / cadenceMillis) + 1;
        const next = Math.min(progress + 1, target);
        if (remainingDeletion > 0 && next > progress) {
          const end = model.getPositionAt(startOffset + remainingDeletion);
          const start = model.getPositionAt(startOffset + remainingDeletion - 1);
          if (!this.applyLessonModelEdit(uri, model, { range: { startLineNumber: start.lineNumber, startColumn: start.column, endLineNumber: end.lineNumber, endColumn: end.column }, text: '', forceMoveMarkers: true })) {
            this.lessonTyping = null;
            resolve(false);
            return;
          }
          remainingDeletion--;
          progress = next;
        } else {
         if (next > progress && written < replacementText.length) {
           const position = model.getPositionAt(startOffset + written);
           const character = replacementText.charAt(written);

           if (!this.applyLessonModelEdit(uri, model, {
             range: {
               startLineNumber: position.lineNumber,
               startColumn: position.column,
               endLineNumber: position.lineNumber,
               endColumn: position.column
             },
             text: character,
             forceMoveMarkers: true
           })) {
             this.lessonTyping = null;
             resolve(false);
             return;
           }

           written++;
           progress = next;

           if (character === '\n' && !establishIndentation()) {
             this.lessonTyping = null;
             resolve(false);
             return;
           }
         }
        }
        if (remainingDeletion > 0 || written < replacementText.length) {
          active.frame = requestAnimationFrame(write);
          return;
        }
        if (validateFinalCode && model.getValue() !== finalCode) {
          console.warn('[lesson-presentation] animation diverged from canonical state', { uri, range, replacementText, finalCode, actual: model.getValue() });
          this.lessonTyping = null;
          resolve(false);
          return;
        }
        this.lessonTyping = null;
        resolve(true);
      };
      this.lessonTyping = { uri, frame: 0, finalCode, resolve };
      write(performance.now());
    });
  }

  cancelLessonTyping(): void {
    const active = this.lessonTyping;
    if (!active) return;
    cancelAnimationFrame(active.frame);
    this.lessonTyping = null;
    if (this.ephemeralModels.has(active.uri)) this.setEphemeralModelValue(active.uri, active.finalCode);
    active.resolve(false);
  }

  setEphemeralDecorations(uri: string, ranges: LessonEditorRange[]): void {
    const model = this.ephemeralModels.get(uri);
    if (!model?.deltaDecorations) return;
    const previous = this.ephemeralDecorations.get(uri) ?? [];
    const next = model.deltaDecorations(previous, ranges.map(range => ({ range, options: { isWholeLine: true, className: 'lesson-highlight' } })));
    this.ephemeralDecorations.set(uri, next);
  }

  clearEphemeralDecorations(uri: string): void {
    const model = this.ephemeralModels.get(uri);
    if (!model?.deltaDecorations) return;
    const previous = this.ephemeralDecorations.get(uri) ?? [];
    this.ephemeralDecorations.set(uri, model.deltaDecorations(previous, []));
  }

  revealEphemeralRange(uri: string, range: LessonEditorRange): void {
    if (this.activeModelUri() !== uri) return;
    this.editor?.revealRangeInCenterIfOutsideViewport(range);
  }

  disposeEphemeralModel(uri: string): void {
    if (this.lessonTyping?.uri === uri) this.cancelLessonTyping();
    this.pendingEphemeralModels.delete(uri);
    if (this.pendingEphemeralActiveUri === uri) this.pendingEphemeralActiveUri = null;
    const model = this.ephemeralModels.get(uri);
    if (!model) return;
    this.detachModelContentListener(uri);
    this.clearEphemeralDecorations(uri);
    if (this.editor?.getModel() === model) this.editor.setModel(null);
    model.dispose();
    this.ephemeralModels.delete(uri);
    this.ephemeralReadOnly.delete(uri);
    this.lessonPracticeUris.delete(uri);
    this.ephemeralDecorations.delete(uri);
    this.publishDiagnosticsForActiveModel();
  }

  setLearningHovered(hovered: boolean): void {
    this.learningHovered = hovered;
    if (hovered) this.cancelLearningHide();
    else this.scheduleLearningHide();
  }

  navigateLearning(identifier: string): void {
    const state = this.learningState;
    const editor = this.editor;
    const model = editor?.getModel();
    const position = editor?.getPosition();
    if (!state || !editor || !model || !position || !identifier) return;
    this.hoverKey = null;
    this.requestLearning(identifier, {
      uri: state.uri,
      model,
      editor,
      position,
      caretOffset: model.getOffsetAt(position),
      key: `navigation:${identifier}:${state.uri}:${model.getAlternativeVersionId()}`,
      anchor: state.anchor
    });
  }

  openLearningAction(action: 'openDocumentation' | 'openJdkSource'): void {
    const identifier = this.learningState?.card.identifier;
    if (!identifier) return;
    void bridge.request('learning', action, { identifier })
      .catch(error => this.onError?.(error instanceof Error ? error.message : String(error)));
  }

  hideLearning(): void {
    this.cancelLearningHide();
    this.cancelLearningOpen();
    this.pendingLearning.clear();
    this.pendingJavadoc.clear();
    this.latestLearningRequestId = null;
    this.hoverKey = null;
    this.settleCurrentLearningOutcome(false);
    if (this.learningState === null) return;
    const uri = this.learningState.uri;
    this.learningState = null;
    this.onLearningState?.(null);
    if (uri) bridge.emit('learning', 'close', { uri });
  }

  selectCompletion(index: number): void {
    if (!this.completionIsNavigable() || !this.completionState
        || index < 0 || index >= this.completionState.items.length) return;
    this.publishCompletion({ ...this.completionState, selectedIndex: index });
  }

  acceptSelectedCompletion(): void {
    this.acceptCompletion();
  }

  async mount(container: HTMLElement): Promise<void> {
    if (this.disposed) return;
    if (this.editor) return;
    this.api = await loadMonaco();
    if (this.disposed) return;
    const palette = getComputedStyle(container.ownerDocument.documentElement);
    const color = (name: string) => palette.getPropertyValue(`--monaco-${name}`).trim();
    const indentGuide = color('indent-guide');
    const activeIndentGuide = color('indent-guide-active');
    const bracketGuideColors: Record<string, string> = {};
    for (let level = 1; level <= 6; level++) {
      bracketGuideColors[`editorBracketPairGuide.background${level}`] = indentGuide;
      bracketGuideColors[`editorBracketPairGuide.activeBackground${level}`] = activeIndentGuide;
    }
    this.api.editor.defineTheme('eyecode-dark', {
      base: 'vs-dark',
      inherit: true,
      colors: {
        'editor.background': color('background'),
        'editor.foreground': color('foreground'),
        'editorGutter.background': color('gutter-background'),
        'editorGutter.border': color('gutter-border'),
        'editorLineNumber.foreground': color('line-number'),
        'editorLineNumber.activeForeground': color('line-number-active'),
        'editor.lineHighlightBackground': color('line-highlight'),
        'editorIndentGuide.background1': indentGuide,
        'editorIndentGuide.activeBackground1': activeIndentGuide,
        ...bracketGuideColors,
        'editorCursor.foreground': color('cursor'),
        'editor.selectionBackground': color('selection'),
        'editorInlayHint.background': color('inlay-hint-background'),
        'editorInlayHint.foreground': color('inlay-hint-foreground'),
        'editorInlayHint.typeForeground': color('inlay-hint-type-foreground'),
        'scrollbarSlider.background': color('scrollbar-slider'),
        'scrollbarSlider.hoverBackground': color('scrollbar-slider-hover')
      },
      rules: [
        { token: 'comment', foreground: color('syntax-comment').slice(1) },
        { token: 'keyword', foreground: color('syntax-keyword').slice(1) },
        { token: 'string', foreground: color('syntax-string').slice(1) },
        { token: 'number', foreground: color('syntax-number').slice(1) }
      ]
    });
    this.editor = this.api.editor.create(container, {
      theme: 'eyecode-dark',
      automaticLayout: true,
      minimap: { enabled: false },
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 13,
      fontLigatures: false,
      scrollBeyondLastLine: false,
      smoothScrolling: false,
      guides: { indentation: true, highlightActiveIndentation: false, bracketPairs: true, bracketPairsHorizontal: false },
      inlayHints: { enabled: 'on' },
      quickSuggestions: false,
      wordBasedSuggestions: false,
      suggestOnTriggerCharacters: false,
      readOnly: false,
      model: null
    });
    this.completionMessageUnsubscribe = bridge.subscribe(message => {
      this.receiveCompletionMessage(message);
      this.receiveLearningMessage(message);
        this.receiveDiagnosticsMessage(message);
      });
    this.jdtMessageUnsubscribe = bridge.subscribe(message => this.receiveJdtDiagnosticsMessage(message));
    this.keyListener = this.editor.onKeyDown(event => this.handleCompletionKey(event));
    this.cursorListener = this.editor.onDidChangeCursorPosition(event => this.handleCursorChange(event));
    this.mouseMoveListener = this.editor.onMouseMove(event => this.handleLearningMouseMove(event));
    this.mouseLeaveListener = this.editor.onMouseLeave(() => {
      this.editorHovered = false;
      this.hoverKey = null;
      this.cancelLearningOpen();
      this.scheduleLearningHide();
    });
    this.scrollListener = this.editor.onDidScrollChange(() => {
      this.refreshCompletionGeometry();
      this.notifyViewportListeners();
    });
    this.signatureMouseListener = this.editor.onMouseMove(event => this.evaluateSignatureHover(event));
    this.signatureModelListener = this.editor.onDidChangeModel(() => this.hideSignatureHelp());
    this.signatureScrollListener = this.editor.onDidScrollChange(() => this.hideSignatureHelp());
    this.signatureKeyListener = this.editor.onKeyDown(event => {
      if (event.keyCode === this.api?.KeyCode.Escape) this.hideSignatureHelp();
    });
    if (!this.inlayHintsProvider) {
      const provider = this.api.languages.registerInlayHintsProvider('java', {
        provideInlayHints: (model, range) => this.provideInlayHints(model, range)
      });
      this.inlayHintsProvider = provider ?? { dispose: () => {} };
    }
    if (!this.definitionProvider) {
      const provider = this.api.languages.registerDefinitionProvider?.('java', {
        provideDefinition: (model, position) => this.provideDefinition(model, position)
      });
      this.definitionProvider = provider ?? { dispose: () => {} };
    }
    if (!this.referencesProvider) {
      const provider = this.api.languages.registerReferenceProvider?.('java', {
        provideReferences: (model, position, context) => this.provideReferences(model, position, context)
      });
      this.referencesProvider = provider ?? { dispose: () => {} };
    }
    if (!this.quickFixProvider) {
      const provider = this.api.languages.registerCodeActionProvider('java', {
        provideCodeActions: (model, range, context) => this.provideQuickFixActions(model, range, context)
      });
      this.quickFixProvider = provider ?? { dispose: () => {} };
    }
    if (!this.renameProvider) {
      const provider = this.api.languages.registerRenameProvider('java', {
        resolveRenameLocation: (model, position) => this.resolveRenameLocation(model, position),
        provideRenameEdits: (model, position, newName) => this.provideRenameEdits(model, position, newName)
      });
      this.renameProvider = provider ?? { dispose: () => {} };
    }
    this.editor.addCommand(this.api.KeyMod.CtrlCmd | this.api.KeyCode.KeyS, () => this.saveActive());
    this.editor.addCommand(this.api.KeyMod.CtrlCmd | this.api.KeyCode.Space, () => this.requestCompletion(true, null));
    this.pending.forEach(document => this.open(document));
    this.pending.clear();
    const pendingEphemeral = [...this.pendingEphemeralModels.entries()];
    const activeEphemeralUri = this.pendingEphemeralActiveUri;
    this.pendingEphemeralModels.clear();
    this.pendingEphemeralActiveUri = null;
    pendingEphemeral.forEach(([uri, pending]) => this.installEphemeralModel(uri, pending.content, pending.language,
      pending.readOnly, uri === activeEphemeralUri));
  }

  private notifyViewportListeners(): void {
    this.viewportListeners.forEach(listener => listener());
  }

  open(document: DocumentSnapshot): boolean {
    if (!this.editor || !this.api) {
      this.pending.set(document.uri, document);
      return true;
    }
    if (!this.confirmSnapshot(document)) return false;
    const model = this.models.get(document.uri) ?? this.api.editor.createModel(
      document.content, document.language || 'java', this.api.Uri.parse(document.uri));
    this.models.set(document.uri, model);
    this.attachModelContentListener(document.uri, model);
    if (document.revealLine && document.revealColumn) {
      this.pendingReveals.set(document.uri, { line: document.revealLine, column: document.revealColumn });
    }
    this.updateModel(model, document.content);
    this.scheduleDiagnostics(document.uri, model);
    if (!this.editor.getModel()) this.activate(document.uri);
    return true;
  }

  apply(document: DocumentSnapshot, applyContent = false): boolean {
    const current = this.models.get(document.uri);
    if (!current) {
      return this.open(document);
    }
    if (!this.confirmSnapshot(document)) return false;
    if (document.revealLine && document.revealColumn) {
      this.pendingReveals.set(document.uri, { line: document.revealLine, column: document.revealColumn });
    }
    if (applyContent && this.updateModel(current, document.content)) {
      this.scheduleDiagnostics(document.uri, current);
    }
    return true;
  }

  activate(uri: string): void {
    if (!this.editor) return;
    const next = this.models.get(uri);
    if (!next) return;
    this.cancelLessonTyping();
    this.hideCompletion();
    this.hideLearning();
    const current = this.editor.getModel();
    const currentUri = this.documentUri(current);
    if (current && currentUri !== uri && currentUri) {
      this.viewStates.set(currentUri, this.editor.saveViewState());
    }
    this.editor.setModel(next);
    const readOnly = this.readOnly.get(uri) ?? false;
    this.editor.updateOptions({ readOnly });
    const viewState = this.viewStates.get(uri);
    if (viewState) this.editor.restoreViewState(viewState);
    const reveal = this.pendingReveals.get(uri);
    if (reveal) {
      const position = { lineNumber: reveal.line, column: reveal.column };
      this.editor.setPosition(position);
      this.editor.revealPositionInCenterIfOutsideViewport(position);
      this.pendingReveals.delete(uri);
    }
    this.publishDiagnosticsForActiveModel();
  }

  revealDiagnostic(uri: string, diagnostic: WebDiagnostic): void {
    const editor = this.editor;
    const model = this.models.get(uri) ?? this.ephemeralModels.get(uri);
    if (!editor || !model) return;
    if (editor.getModel() !== model) {
      if (this.ephemeralModels.has(uri)) this.activateEphemeralModel(uri);
      else this.activate(uri);
    }
    const position = { lineNumber: diagnostic.startLine, column: diagnostic.startColumn };
    editor.setPosition(position);
    editor.revealPositionInCenterIfOutsideViewport(position);
    editor.focus();
    this.publishDiagnosticsForActiveModel(position);
  }
  close(uri: string): void {
    if (this.completionState?.uri === uri) this.hideCompletion();
    if (this.learningState?.uri === uri) this.hideLearning();
    this.pending.delete(uri);
    const model = this.models.get(uri);
    this.invalidateDiagnostics(uri, model ?? null);
    if (!model) return;
    this.detachModelContentListener(uri);
    if (this.editor?.getModel() === model) {
      this.editor.setModel(null);
    }
    model.dispose();
    this.models.delete(uri);
    this.viewStates.delete(uri);
    this.confirmedVersions.delete(uri);
    this.readOnly.delete(uri);
    this.changeQueues.delete(uri);
    this.publishDiagnosticsForActiveModel();
  }

  resetWorkspace(): void {
    this.cancelLessonTyping();
    this.hideCompletion();
    this.hideLearning();
    this.clearDiagnostics();
    this.modelContentListeners.forEach(listener => listener.dispose());
    this.modelContentListeners.clear();
    this.editor?.setModel(null);
    this.models.forEach(model => model.dispose());
    this.models.clear();
    this.ephemeralModels.forEach(model => model.dispose());
    this.ephemeralModels.clear();
    this.ephemeralReadOnly.clear();
    this.pendingEphemeralModels.clear();
    this.pendingEphemeralActiveUri = null;
    this.ephemeralDecorations.clear();
    this.pending.clear();
    this.viewStates.clear();
    this.pendingReveals.clear();
    this.confirmedVersions.clear();
    this.readOnly.clear();
    this.changeQueues.clear();
    this.pendingCompletions.clear();
    this.latestCompletionRequestId = null;
  }

  reidentify(previousUri: string, document: DocumentSnapshot): void {
    if (this.completionState?.uri === previousUri) this.hideCompletion();
    if (this.learningState?.uri === previousUri) this.hideLearning();
    const model = this.models.get(previousUri);
    this.invalidateDiagnostics(previousUri, model ?? null);
    this.detachModelContentListener(previousUri);
    const active = this.editor?.getModel() === model;
    const viewState = active ? this.editor?.saveViewState() : this.viewStates.get(previousUri);
    if (active) this.editor?.setModel(null);
    model?.dispose();
    this.models.delete(previousUri);
    this.viewStates.delete(previousUri);
    const reveal = this.pendingReveals.get(previousUri);
    this.pendingReveals.delete(previousUri);
    this.confirmedVersions.delete(previousUri);
    this.readOnly.delete(previousUri);
    this.changeQueues.delete(previousUri);
    if (viewState) this.viewStates.set(document.uri, viewState);
    if (reveal) this.pendingReveals.set(document.uri, reveal);
    this.open(document);
  }

  dispose(): void {
    if (this.disposed) return;
    this.cancelLessonTyping();
    this.cancelLearningHide();
    this.cancelLearningOpen();
    this.disposed = true;
    this.modelContentListeners.forEach(listener => listener.dispose());
    this.modelContentListeners.clear();
    this.keyListener?.dispose();
    this.keyListener = null;
    this.cursorListener?.dispose();
    this.cursorListener = null;
    this.mouseMoveListener?.dispose();
    this.mouseMoveListener = null;
    this.mouseLeaveListener?.dispose();
    this.mouseLeaveListener = null;
    this.scrollListener?.dispose();
    this.scrollListener = null;
    this.signatureMouseListener?.dispose();
    this.signatureMouseListener = null;
    this.signatureModelListener?.dispose();
    this.signatureModelListener = null;
    this.signatureScrollListener?.dispose();
    this.signatureScrollListener = null;
    this.signatureKeyListener?.dispose();
    this.signatureKeyListener = null;
    this.inlayHintsProvider?.dispose();
    this.inlayHintsProvider = null;
    this.definitionProvider?.dispose();
    this.definitionProvider = null;
    this.referencesProvider?.dispose();
    this.referencesProvider = null;
    this.quickFixProvider?.dispose();
    this.quickFixProvider = null;
    this.renameProvider?.dispose();
    this.renameProvider = null;
    this.viewportListeners.clear();
    this.completionMessageUnsubscribe?.();
    this.completionMessageUnsubscribe = null;
    this.jdtMessageUnsubscribe?.();
    this.jdtMessageUnsubscribe = null;
    this.editor?.dispose();
    this.editor = null;
    this.models.forEach(model => model.dispose());
    this.models.clear();
    this.ephemeralModels.forEach(model => model.dispose());
    this.ephemeralModels.clear();
    this.ephemeralReadOnly.clear();
    this.ephemeralDecorations.clear();
    this.pending.clear();
    this.viewStates.clear();
    this.pendingReveals.clear();
    this.confirmedVersions.clear();
    this.readOnly.clear();
    this.changeQueues.clear();
    this.clearDiagnostics();
    this.hideCompletion();
    this.hideLearning();
  }

  private updateModel(model: MonacoModel, content: string): boolean {
    if (model.getValue() === content) return false;
    this.suppressContentChange = true;
    try {
      model.setValue(content);
      return true;
    } finally {
      this.suppressContentChange = false;
    }
  }

  private attachModelContentListener(uri: string, model: MonacoModel): void {
    if (this.modelContentListeners.has(uri)) return;
    if (!model.onDidChangeContent) return;
    const listener = model.onDidChangeContent(event => {
      this.forwardContentChange(uri, model);
      if (!this.suppressContentChange && !this.suppressCompletionTrigger) this.handleModelContentChange(uri, model, event);
    });
    this.modelContentListeners.set(uri, listener);
  }

  private detachModelContentListener(uri: string): void {
    this.modelContentListeners.get(uri)?.dispose();
    this.modelContentListeners.delete(uri);
  }

  private forwardContentChange(uri: string, model: MonacoModel): void {
    if (this.suppressContentChange) return;
    if (this.ephemeralModels.get(uri) === model) {
      if (this.lessonPracticeUris.has(uri)) this.onLessonEdit?.();
      return;
    }
    const content = model.getValue();
    const language = model.getLanguageId?.() ?? 'plaintext';
    const previous = this.changeQueues.get(uri) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(async () => {
      const response = await bridge.request<{ document: DocumentSnapshot }>('document', 'change', {
        uri, content, version: this.confirmedVersions.get(uri) ?? 0
      });
      if (response.document) {
        if (this.apply(response.document)) {
          this.onDocumentChange?.(response.document);
        }
      }
    });
    this.changeQueues.set(uri, next);
    void next.catch(error => this.onDocumentChange?.({
      uri,
      displayName: uri.split('/').pop() || uri,
      language,
      content,
      version: this.confirmedVersions.get(uri) ?? 0,
      dirty: true,
      readOnly: false,
      kind: 'file'
    }));
  }

  private handleModelContentChange(uri: string, model: MonacoModel, event: MonacoContentChangeEvent): void {
    this.scheduleDiagnostics(uri, model);
    this.hideLearning();
    const changes = event.changes ?? [];
    if (this.editor?.getModel() !== model) {
      this.hideCompletion();
      return;
    }
    if (!changes.some(change => {
      const text = change.text ?? '';
      return text.includes('.') || /[\p{L}\p{N}_]/u.test(text);
    })) {
      this.hideCompletion();
      return;
    }
    const trigger = changes.some(change => (change.text ?? '').includes('.')) ? '.' : null;
    this.requestCompletion(false, trigger, this.resultingCaretPosition(model, changes));
  }

  private resultingCaretPosition(
    model: MonacoModel,
    changes: NonNullable<MonacoContentChangeEvent['changes']>
  ): { lineNumber: number; column: number } | null {
    if (changes.length !== 1) return null;
    const change = changes[0];
    if (typeof change.rangeOffset !== 'number' || typeof change.text !== 'string') return null;
    try {
      return model.getPositionAt(change.rangeOffset + change.text.length);
    } catch {
      return null;
    }
  }

  private scheduleDiagnostics(uri: string, model: MonacoModel): void {
    this.api?.editor.setModelMarkers(model, 'eyecode.diagnostics', []);
    this.diagnosticsByUri.delete(uri);
    this.publishDiagnosticsForActiveModel();
    const timer = this.diagnosticsTimers.get(uri);
    if (timer !== undefined) window.clearTimeout(timer);
    const scheduled = window.setTimeout(() => {
      this.diagnosticsTimers.delete(uri);
      if (this.disposed || this.modelForUri(uri) !== model) return;
      if (this.isProjectModel(model) && (model.getLanguageId?.() ?? '') === 'java') {
        void bridge.request('diagnostics', 'sync', {
          uri, content: model.getValue(), version: model.getAlternativeVersionId()
        }, { timeoutMs: 3000 }).catch(() => {});
        return;
      }
      const requestId = bridge.reserveRequestId();
      const modelVersion = model.getAlternativeVersionId();
      this.pendingDiagnostics.set(requestId, { uri, model, modelVersion });
      this.latestDiagnosticsRequestIds.set(uri, requestId);
      void bridge.request('diagnostics', 'request', {
        uri, modelVersion, language: model.getLanguageId?.() ?? 'plaintext', content: model.getValue()
      }, { requestId })
        .catch(error => {
          if (this.latestDiagnosticsRequestIds.get(uri) === requestId) {
            this.pendingDiagnostics.delete(requestId);
            this.latestDiagnosticsRequestIds.delete(uri);
            this.onError?.(error instanceof Error ? error.message : String(error));
          }
        });
    }, 300);
    this.diagnosticsTimers.set(uri, scheduled);
  }

  private receiveDiagnosticsMessage(message: WebShellEnvelope): void {
    if (message.channel !== 'diagnostics') return;
    if (message.name === 'failure') {
      const payload = message.payload as { uri?: string; requestId?: string; message?: string };
      if (payload.uri && payload.requestId && this.latestDiagnosticsRequestIds.get(payload.uri) === payload.requestId) {
        this.pendingDiagnostics.delete(payload.requestId);
        this.onError?.(payload.message || 'Java diagnostics failed');
      }
      return;
    }
    if (message.kind !== 'event' || message.name !== 'publish') {
      if (message.kind === 'event' && message.name === 'lessonRun') {
        this.receiveLessonRunDiagnostics(message.payload);
      }
      return;
    }
    const response = message.payload as DiagnosticsPublish;
    const pending = this.pendingDiagnostics.get(response.requestId);
    this.pendingDiagnostics.delete(response.requestId);
    if (!pending || this.latestDiagnosticsRequestIds.get(response.uri) !== response.requestId
        || pending.uri !== response.uri || pending.modelVersion !== response.modelVersion
        || this.modelForUri(response.uri) !== pending.model
        || pending.model.getAlternativeVersionId() !== response.modelVersion) return;
    const api = this.api;
    if (!api) return;
    api.editor.setModelMarkers(pending.model, 'eyecode.diagnostics', response.diagnostics.map(diagnostic => ({
      severity: this.markerSeverity(diagnostic), code: diagnostic.code, message: diagnostic.message,
      startLineNumber: diagnostic.startLine, startColumn: diagnostic.startColumn,
      endLineNumber: diagnostic.endLine, endColumn: diagnostic.endColumn
    })));
    this.diagnosticsByUri.set(response.uri, {
      ...response,
      diagnostics: response.diagnostics.map(diagnostic => ({ ...diagnostic, sourceExcerpt: this.sourceExcerpt(pending.model, diagnostic) }))
    });
    this.publishDiagnosticsForActiveModel();
  }

  private sourceExcerpt(model: MonacoModel, diagnostic: WebDiagnostic) {
    const lines = model.getValue().split(/\r?\n/);
    const first = Math.max(1, diagnostic.startLine - 1);
    const last = Math.min(lines.length, diagnostic.endLine + 1);
    return {
      lines: lines.slice(first - 1, last).map((text, index) => ({ lineNumber: first + index, text })),
      pointerLine: diagnostic.startLine,
      pointerColumn: Math.max(1, diagnostic.startColumn)
    };
  }

  private markerSeverity(diagnostic: WebDiagnostic): number {
    const severity = this.api?.MarkerSeverity;
    if (!severity) return 1;
    return diagnostic.severity === 'ERROR' ? severity.Error : diagnostic.severity === 'WARNING' ? severity.Warning
      : diagnostic.severity === 'INFO' ? severity.Info : severity.Hint;
  }

  private publishDiagnosticsForActiveModel(position = this.editor?.getPosition() ?? null): void {
    const model = this.editor?.getModel() ?? null;
    const uri = this.documentUri(model);
    const result = uri ? (this.jdtPublishesByUri.get(uri) ?? this.diagnosticsByUri.get(uri)) : undefined;
    const active = result && result.diagnostics.length && model
      ? { ...result, selected: this.selectDiagnostic(result.diagnostics, position) }
      : null;
    this.onDiagnosticsState?.({
      activeUri: uri, active,
      results: [...this.diagnosticsByUri.values(), ...this.jdtPublishesByUri.values()]
    });
  }

  private selectDiagnostic(diagnostics: WebDiagnostic[], position: { lineNumber: number; column: number } | null): WebDiagnostic {
    const ordered = [...diagnostics].sort((first, second) => this.diagnosticRank(first) - this.diagnosticRank(second)
      || first.startLine - second.startLine || first.startColumn - second.startColumn);
    if (position) {
      const nearby = ordered.find(diagnostic => diagnostic.startLine === position.lineNumber
        && position.column >= diagnostic.startColumn - 1 && position.column <= diagnostic.endColumn + 1);
      if (nearby) return nearby;
    }
    return ordered[0];
  }

  private diagnosticRank(diagnostic: WebDiagnostic): number {
    return diagnostic.severity === 'ERROR' ? 0 : diagnostic.severity === 'WARNING' ? 1 : diagnostic.severity === 'INFO' ? 2 : 3;
  }

  clearDiagnostics(): void {
    this.diagnosticsTimers.forEach(timer => window.clearTimeout(timer));
    this.diagnosticsTimers.clear();
    this.models.forEach(model => {
      this.api?.editor.setModelMarkers(model, 'eyecode.diagnostics', []);
      this.api?.editor.setModelMarkers(model, 'eyecode.jdt', []);
    });
    this.pendingDiagnostics.clear();
    this.latestDiagnosticsRequestIds.clear();
    this.diagnosticsByUri.clear();
    this.jdtPublishesByUri.clear();
    this.onDiagnosticsState?.(null);
  }

  private invalidateDiagnostics(uri: string, model: MonacoModel | null): void {
    const timer = this.diagnosticsTimers.get(uri);
    if (timer !== undefined) window.clearTimeout(timer);
    this.diagnosticsTimers.delete(uri);
    const latest = this.latestDiagnosticsRequestIds.get(uri);
    if (latest) this.pendingDiagnostics.delete(latest);
    this.latestDiagnosticsRequestIds.delete(uri);
    this.diagnosticsByUri.delete(uri);
    this.jdtPublishesByUri.delete(uri);
    if (model) {
      this.api?.editor.setModelMarkers(model, 'eyecode.diagnostics', []);
      this.api?.editor.setModelMarkers(model, 'eyecode.jdt', []);
    }
    this.publishDiagnosticsForActiveModel();
  }

  private modelForUri(uri: string): MonacoModel | undefined {
    return this.models.get(uri) ?? this.ephemeralModels.get(uri);
  }

  /**
   * Lesson-run diagnostics come from the real compilation of the lesson or
   * from the traced runtime exception. They REPLACE the per-uri parse
   * diagnostics: the full compiler saw everything the parse analyzer saw, so
   * keeping both would duplicate problems. The next edit clears them through
   * the regular scheduleDiagnostics flow.
   */
  private receiveLessonRunDiagnostics(payload: unknown): void {
    const groups = parseLessonRunDiagnostics(payload);
    if (!groups.length) return;
    const api = this.api;
    if (!api) return;
    for (const group of groups) {
      const model = this.modelForUri(group.uri);
      if (!model) continue;
      const diagnostics = group.diagnostics
        .map(diagnostic => ({ ...diagnostic, sourceExcerpt: this.sourceExcerpt(model, diagnostic) }));
      this.diagnosticsByUri.set(group.uri, {
        uri: group.uri, requestId: 'lessonRun', modelVersion: model.getAlternativeVersionId(), diagnostics
      });
      api.editor.setModelMarkers(model, 'eyecode.diagnostics', diagnostics.map(diagnostic => ({
        severity: this.markerSeverity(diagnostic), code: diagnostic.code, message: diagnostic.message,
        startLineNumber: diagnostic.startLine, startColumn: diagnostic.startColumn,
        endLineNumber: diagnostic.endLine, endColumn: diagnostic.endColumn
      })));
    }
    this.publishDiagnosticsForActiveModel();
  }

  private receiveJdtDiagnosticsMessage(message: WebShellEnvelope): void {
    if (message.channel !== 'diagnostics' || message.name !== 'jdtPublish' || message.kind !== 'event') return;
    const event = parseJdtPublish(message.payload);
    if (!event) return;
    const model = this.modelForUri(event.uri);
    const api = this.api;
    if (!model || !api) return;
    const diagnostics = jdtWebDiagnostics(event.diagnostics)
      .map(diagnostic => ({ ...diagnostic, sourceExcerpt: this.sourceExcerpt(model, diagnostic) }));
    this.jdtPublishesByUri.set(event.uri, {
      uri: event.uri, requestId: 'jdt', modelVersion: model.getAlternativeVersionId(), diagnostics
    });
    api.editor.setModelMarkers(model, 'eyecode.jdt', event.diagnostics.map(diagnostic => ({
      severity: this.markerSeverity({
        severity: diagnostic.severity, code: diagnostic.code, message: diagnostic.message,
        startLine: diagnostic.range.startLine, startColumn: diagnostic.range.startColumn,
        endLine: diagnostic.range.endLine, endColumn: diagnostic.range.endColumn
      }),
      code: diagnostic.code, source: diagnostic.source, message: diagnostic.message,
      startLineNumber: diagnostic.range.startLine, startColumn: diagnostic.range.startColumn,
      endLineNumber: diagnostic.range.endLine, endColumn: diagnostic.range.endColumn
    })));
    this.publishDiagnosticsForActiveModel();
  }

  private provideQuickFixActions(model: MonacoModel, range: MonacoRange,
                                 context?: MonacoCodeActionContext): Promise<MonacoCodeActionList | null> {
    if (this.disposed || !this.isProjectModel(model)) return Promise.resolve(null);
    const uri = this.documentUri(model);
    if (!uri) return Promise.resolve(null);
    console.log('[QuickFix] Marcadores enviados para CodeAction:', context?.markers ?? []);
    const markers = overlappingMarkers(range, context?.markers ?? []);
    if (markers.length === 0) return Promise.resolve(null);
    const span = quickFixRequestSpan(range, markers);
    const version = model.getAlternativeVersionId();
    const requestId = bridge.reserveRequestId();
    return new Promise(resolve => {
      let settled = false;
      let timeout = 0;
      let unsubscribe = () => {};
      const finish = (value: MonacoCodeActionList | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        unsubscribe();
        resolve(value);
      };
      const finishIfCurrent = (fixes: JdtQuickFix[]) => {
        if (this.disposed || model.getAlternativeVersionId() !== version) {
          console.warn('[QuickFix] Resposta descartada: versão do modelo mudou durante o request');
          finish(null);
          return;
        }
        console.log('[QuickFix] Fixes recebidos do backend:', fixes);
        const actions = toMonacoCodeActions(fixes, model.uri, markers);
        finish(actions.length > 0 ? { actions, dispose: () => {} } : null);
      };
      timeout = window.setTimeout(() => {
        console.warn('[QuickFix] Timeout aguardando resposta do backend', { uri, span });
        finish(null);
      }, 10000);
      unsubscribe = bridge.subscribe(message => {
        if (message.kind !== 'response' || message.channel !== 'diagnostics' || message.name !== 'quickFix'
            || message.requestId !== requestId) return;
        if (message.error) {
          console.error('[QuickFix] Erro retornado pelo backend:', message.error);
          finish(null);
          return;
        }
        if (message.payload !== null && typeof message.payload === 'object' && 'fixes' in message.payload) {
          finishIfCurrent(parseQuickFixes(message.payload));
        }
      });
      void bridge.request<unknown>('diagnostics', 'quickFix', { uri, range: span }, { requestId, timeoutMs: 9000 })
        .then(value => {
          if (value !== null && typeof value === 'object' && 'fixes' in value) finishIfCurrent(parseQuickFixes(value));
        })
        .catch(error => {
          console.error('[QuickFix] Falha na bridge:', error);
          finish(null);
        });
    });
  }

  private isProjectModel(model: MonacoModel): boolean {
    const uri = this.documentUri(model);
    return uri !== null && uri.startsWith('file:') && this.models.get(uri) === model;
  }

  private requestLanguageFeature<T>(channel: 'hover' | 'signatureHelp' | 'inlayHints', payload: Record<string, unknown>): Promise<T | null> {
    const requestId = bridge.reserveRequestId();
    return new Promise(resolve => {
      let settled = false;
      let timeout = 0;
      let unsubscribe = () => {};
      const finish = (value: T | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        unsubscribe();
        resolve(value);
      };
      const finishIfResult = (value: unknown) => {
        if (value !== null && typeof value === 'object' && 'feature' in value) finish(value as T);
      };
      timeout = window.setTimeout(() => finish(null), 7000);
      unsubscribe = bridge.subscribe(message => {
        if (message.kind !== 'response' || message.channel !== channel || message.name !== 'request'
            || message.requestId !== requestId) return;
        if (message.error) {
          finish(null);
          return;
        }
        finishIfResult(message.payload);
      });
      void bridge.request<unknown>(channel, 'request', payload, { requestId, timeoutMs: 6000 })
        .then(value => finishIfResult(value))
        .catch(() => finish(null));
    });
  }

  private requestCompletion(explicit: boolean, triggerCharacter: string | null, positionOverride?: { lineNumber: number; column: number } | null): void {
    const editor = this.editor;
    const model = editor?.getModel();
    const position = positionOverride ?? editor?.getPosition();
    const uri = this.documentUri(model ?? null);
    const lessonPractice = uri ? this.lessonPracticeUris.has(uri) : false;
    if (!editor || !model || !position || !uri || uri.startsWith('jdk://') || (uri.startsWith('lesson://') && !lessonPractice)) return;
    const word = model.getWordUntilPosition(position);
    const requestId = bridge.reserveRequestId();
    const modelVersion = model.getAlternativeVersionId();
    const caretOffset = model.getOffsetAt(position);
    this.pendingCompletions.set(requestId, { uri, modelVersion, editor, model, position, caretOffset });
    this.latestCompletionRequestId = requestId;
    const payload = {
      uri,
      version: modelVersion,
      line: position.lineNumber,
      column: position.column,
      triggerKind: triggerCharacter ? 'triggerCharacter' : 'invoked',
      ...(triggerCharacter ? { triggerCharacter } : {}),
      explicit,
      offset: caretOffset,
      replaceStart: model.getOffsetAt({ lineNumber: position.lineNumber, column: word.startColumn }),
      replaceEnd: model.getOffsetAt({ lineNumber: position.lineNumber, column: word.endColumn }),
      lessonPractice,
      language: model.getLanguageId?.() ?? 'plaintext',
      content: model.getValue()
    };
    void bridge.request<{ accepted: boolean }>('completion', 'request', payload, { requestId })
      .catch(error => {
        if (this.pendingCompletions.delete(requestId)) {
          if (this.latestCompletionRequestId === requestId) this.latestCompletionRequestId = null;
          this.onError?.(error instanceof Error ? error.message : String(error));
        }
      });
  }

  private receiveCompletionMessage(message: WebShellEnvelope): void {
    if (message.kind !== 'response' || message.channel !== 'completion' || message.name !== 'request') return;
    const response = message.payload as unknown as CompletionResponse;
    if (message.error) {
      this.pendingCompletions.delete(message.requestId);
      if (this.latestCompletionRequestId === message.requestId) this.latestCompletionRequestId = null;
      this.onError?.(message.error.message);
      return;
    }
    if (!response || response.requestId !== message.requestId) {
      return;
    }
    this.receiveCompletion(response, this.pendingCompletions.get(response.requestId) ?? null);
  }

  private receiveCompletion(response: CompletionResponse, pending: PendingCompletion | null): void {
    this.pendingCompletions.delete(response.requestId);
    if (!pending || this.latestCompletionRequestId !== response.requestId
        || pending.uri !== response.uri || pending.modelVersion !== response.version
        || pending.editor.getModel() !== pending.model
        || this.documentUri(pending.model) !== pending.uri
        || pending.model.getAlternativeVersionId() !== pending.modelVersion
        || pending.model.getOffsetAt(pending.editor.getPosition() ?? pending.position) !== pending.caretOffset) {
      if (this.latestCompletionRequestId === response.requestId) this.latestCompletionRequestId = null;
      return;
    }
    this.pendingCompletions.clear();
    this.latestCompletionRequestId = null;
    const items = response.items ?? [];
    if (!items.length) {
      this.hideCompletion();
      return;
    }
    const anchor = this.currentCompletionAnchor(pending.editor, pending.model, pending.position);
    if (!anchor || !this.completionCaretVisible(anchor)) {
      this.hideCompletion();
      return;
    }
    const previous = this.completionState;
    const previousItem = previous?.items[previous.selectedIndex];
    const previousIdentity = previousItem ? completionIdentity(previousItem) : null;
    const preservedIndex = previousIdentity
      ? items.findIndex(item => completionIdentity(item) === previousIdentity)
      : -1;
    const selectedIndex = preservedIndex >= 0
      ? preservedIndex
      : Math.min(previous?.selectedIndex ?? 0, items.length - 1);
    this.cancelCompletionNavigation();
    this.publishCompletion({
      requestId: response.requestId,
      uri: response.uri,
      version: response.version,
      items,
      selectedIndex,
      ...anchor
    });
  }

  private beginLearningOutcome(key: string): void {
    this.learningOutcome = { key, found: null };
  }

  private settleLearningOutcome(key: string, found: boolean): void {
    const outcome = this.learningOutcome;
    if (!outcome || outcome.key !== key || outcome.found !== null) return;
    outcome.found = found;
  }

  private settleCurrentLearningOutcome(found: boolean): void {
    const outcome = this.learningOutcome;
    if (!outcome || outcome.found !== null) return;
    outcome.found = found;
  }

  private handleLearningMouseMove(event: MonacoMouseEvent): void {
    const editor = this.editor;
    const model = editor?.getModel();
    const position = event.target?.position ?? null;
    if (!editor || !model || !position) {
      this.editorHovered = false;
      this.hoverKey = null;
      this.cancelLearningOpen();
      this.scheduleLearningHide();
      return;
    }
    const word = model.getWordAtPosition(position);
    if (!word || position.column < word.startColumn || position.column >= word.endColumn) {
      this.editorHovered = false;
      this.hoverKey = null;
      this.cancelLearningOpen();
      this.scheduleLearningHide();
      return;
    }
    this.editorHovered = true;
    this.cancelLearningHide();
    const startColumn = word.startColumn;
    const endColumn = word.endColumn;
    const start = model.getOffsetAt({ lineNumber: position.lineNumber, column: startColumn });
    const end = model.getOffsetAt({ lineNumber: position.lineNumber, column: endColumn });
    const uri = this.documentUri(model);
    const lessonPractice = uri ? this.lessonPracticeUris.has(uri) : false;
    if (!uri || (uri.startsWith('lesson://') && !lessonPractice)) {
      this.cancelLearningOpen();
      return;
    }
    const key = `${uri}:${model.getAlternativeVersionId()}:${position.lineNumber}:${startColumn}:${endColumn}`;
    if (key === this.hoverKey) return;
    this.hoverKey = key;
    this.beginLearningOutcome(key);
    this.scheduleLearningOpen('', { uri, model, editor, position,
      caretOffset: start, key, startOffset: start, endOffset: end });
  }

  private scheduleLearningOpen(identifier: string, target: LearningRequestTarget): void {
    this.cancelLearningOpen(false);
    this.learningOpenTimer = window.setTimeout(() => {
      this.learningOpenTimer = null;
      if (target.key !== this.hoverKey || target.editor.getModel() !== target.model
          || this.documentUri(target.model) !== target.uri) return;
      this.requestLearning(identifier, target);
    }, LEARNING_CARD_OPEN_DELAY_MS);
  }

  private requestLearning(identifier: string, target: LearningRequestTarget): void {
    const requestId = bridge.reserveRequestId();
    const version = target.model.getAlternativeVersionId();
    this.pendingLearning.clear();
    this.latestLearningRequestId = requestId;
    this.pendingLearning.set(requestId, { ...target, modelVersion: version });
    this.beginLearningOutcome(target.key);
    if (!identifier) this.beginJavadocRequest(target, version);
    const payload = {
      uri: target.uri,
      version,
      offset: target.caretOffset,
      line: target.position.lineNumber,
      column: target.position.column,
      ...(target.startOffset === undefined ? {} : { startOffset: target.startOffset }),
      ...(target.endOffset === undefined ? {} : { endOffset: target.endOffset }),
      ...(identifier ? { identifier } : {}),
      lessonPractice: this.lessonPracticeUris.has(target.uri),
      content: target.model.getValue()
    };
    void bridge.request<{ accepted: boolean }>('learning', 'request', payload, { requestId })
      .catch(error => {
        if (!this.pendingLearning.delete(requestId)) return;
        if (this.latestLearningRequestId === requestId) this.latestLearningRequestId = null;
        this.settleLearningOutcome(target.key, false);
        this.onError?.(error instanceof Error ? error.message : String(error));
      });
  }

  private receiveLearningMessage(message: WebShellEnvelope): void {
    if (message.kind !== 'response' || message.channel !== 'learning' || message.name !== 'request') return;
    const pending = this.pendingLearning.get(message.requestId) ?? null;
    this.pendingLearning.delete(message.requestId);
    if (message.error) {
      if (pending) this.settleLearningOutcome(pending.key, false);
      if (this.latestLearningRequestId === message.requestId) this.latestLearningRequestId = null;
      this.onError?.(message.error.message);
      return;
    }
    const response = message.payload as unknown as LearningResponse;
    if (!pending || !response || response.requestId !== message.requestId
        || this.latestLearningRequestId !== message.requestId
        || response.uri !== pending.uri || response.version !== pending.modelVersion
        || pending.editor.getModel() !== pending.model
        || this.documentUri(pending.model) !== pending.uri
        || pending.model.getAlternativeVersionId() !== pending.modelVersion
        || (!pending.key.startsWith('navigation:') && pending.key !== this.hoverKey)) {
      this.settleLearningOutcome(pending?.key ?? '', false);
      if (this.latestLearningRequestId === message.requestId) this.latestLearningRequestId = null;
      return;
    }
    this.latestLearningRequestId = null;
    if (!response.found) {
      this.settleLearningOutcome(pending.key, false);
      this.consumeJavadoc(pending);
      if (!this.learningHovered) this.learningState = null;
      this.onLearningState?.(this.learningState);
      return;
    }
    const anchor = pending.anchor ?? this.currentCompletionAnchor(pending.editor, pending.model, pending.position)?.anchor;
    if (!anchor) {
      this.settleLearningOutcome(pending.key, false);
      return;
    }
    this.settleLearningOutcome(pending.key, true);
    this.learningState = {
      requestId: response.requestId,
      uri: response.uri,
      version: response.version,
      card: response.card,
      anchor
    };
    this.onLearningState?.(this.learningState);
  }

  private beginJavadocRequest(target: LearningRequestTarget, version: number): void {
    const key = target.key;
    const promise = this.requestLanguageFeature<HoverResponse>('hover', {
      uri: target.uri,
      version,
      offset: target.caretOffset,
      language: target.model.getLanguageId?.() ?? 'java'
    }).then(response => {
      if (!response?.contents?.length) return null;
      const html = response.contents
        .map(content => renderHoverContent(content.kind, content.value ?? ''))
        .filter(value => value.length > 0)
        .join('\n');
      if (!html) return null;
      const text = target.model.getValue();
      const start = boundedFeatureOffset(response.rangeStart, target.caretOffset, text.length);
      const end = boundedFeatureOffset(response.rangeEnd, start, text.length);
      const symbol = text.slice(start, end) || 'Javadoc';
      const card: LearningCardPayload = {
        identifier: '',
        title: symbol,
        subtitle: 'Javadoc',
        sizeClass: 'quick',
        iconKind: 'Javadoc',
        iconUrl: '',
        breadcrumb: [],
        renderedBodyHtml: html,
        commonMethods: [],
        relatedItems: [],
        sourceAvailable: false,
        docsAvailable: false
      };
      return card;
    }).catch(() => null);
    this.pendingJavadoc.set(key, promise);
  }

  private consumeJavadoc(pending: PendingLearning): void {
    const key = pending.key;
    const promise = this.pendingJavadoc.get(key);
    if (!promise) return;
    this.pendingJavadoc.delete(key);
    void promise.then(card => {
      if (!card || this.disposed || key !== this.hoverKey) return;
      if (pending.editor.getModel() !== pending.model
          || pending.model.getAlternativeVersionId() !== pending.modelVersion
          || this.documentUri(pending.model) !== pending.uri) return;
      const anchor = pending.anchor
        ?? this.currentCompletionAnchor(pending.editor, pending.model, pending.position)?.anchor;
      if (!anchor) return;
      this.learningState = {
        requestId: key,
        uri: pending.uri,
        version: pending.modelVersion,
        card,
        anchor
      };
      this.onLearningState?.(this.learningState);
    });
  }

  private evaluateSignatureHover(event: MonacoMouseEvent): void {
    const editor = this.editor;
    const model = editor?.getModel();
    const position = event.target?.position ?? null;
    if (!editor || !model || !position) {
      this.hideSignatureHelp();
      return;
    }
    if (!this.isProjectModel(model)) {
      this.hideSignatureHelp();
      return;
    }
    if (this.completionState !== null) {
      this.hideSignatureHelp();
      return;
    }
    const uri = this.documentUri(model);
    if (!uri) {
      this.hideSignatureHelp();
      return;
    }
    const offset = model.getOffsetAt(position);
    const call = signatureHoverRegionAt(model.getValue(), offset);
    if (!call) {
      this.hideSignatureHelp();
      return;
    }
    const anchorPosition = model.getPositionAt(call.openOffset);
    const version = model.getAlternativeVersionId();
    const key = `${uri}:${version}:${call.openOffset}:${call.activeParameter}`;
    if (key === this.signatureCallKey) return;
    this.signatureCallKey = key;
    const requestId = bridge.reserveRequestId();
    this.latestSignatureRequestId = requestId;
    void this.requestLanguageFeature<SignatureResponse>('signatureHelp', {
      uri,
      version,
      offset,
      language: model.getLanguageId?.() ?? 'java',
      triggerCharacter: ''
    }).then(response => {
      if (this.disposed || key !== this.signatureCallKey || this.latestSignatureRequestId !== requestId) return;
      if (!response?.signatures?.length) {
        if (this.signatureState !== null) {
          this.signatureState = null;
          this.onSignatureState?.(null);
        }
        return;
      }
      const anchor = this.currentCompletionAnchor(editor, model, anchorPosition);
      if (!anchor) return;
      const signatures = response.signatures.map(signature => ({
        label: signature.label ?? '',
        documentation: signature.documentation || undefined,
        parameters: (signature.parameters ?? []).map(parameter => ({
          label: parameter.labelStart != null && parameter.labelEnd != null
            ? [parameter.labelStart, parameter.labelEnd] as [number, number]
            : parameter.label ?? '',
          documentation: parameter.documentation || undefined
        }))
      }));
      const activeSignature = response.activeSignature != null && response.activeSignature >= 0
        && response.activeSignature < signatures.length ? response.activeSignature : 0;
      const activeParameter = response.activeParameter != null && response.activeParameter >= 0
        ? response.activeParameter : call.activeParameter;
      this.signatureState = {
        requestId,
        uri,
        version,
        signatures,
        activeSignature,
        activeParameter,
        argValues: call.argValues,
        anchor: anchor.anchor
      };
      this.onSignatureState?.(this.signatureState);
    });
  }

  private async provideInlayHints(model: MonacoModel, range: MonacoRange): Promise<MonacoInlayHintList | null> {
    if (this.disposed) return null;
    if (!this.isProjectModel(model)) {
      return null;
    }
    const uri = this.documentUri(model);
    if (!uri) {
      return null;
    }
    const version = model.getAlternativeVersionId();
    const endLine = Math.min(range.endLineNumber, model.getLineCount());
    const fromOffset = model.getOffsetAt({ lineNumber: range.startLineNumber, column: 1 });
    const toOffset = model.getOffsetAt({ lineNumber: endLine, column: model.getLineMaxColumn(endLine) });
    const response = await this.requestLanguageFeature<InlayHintsResponse>('inlayHints', {
      uri,
      version,
      fromOffset,
      toOffset,
      mode: INLAY_HINT_MODE,
      language: model.getLanguageId?.() ?? 'java'
    });
    if (this.disposed || model.getAlternativeVersionId() !== version) return null;
    if (!response?.hints?.length) return null;
    const hints = response.hints
      .filter(hint => typeof hint.offset === 'number' && typeof hint.label === 'string' && hint.label.length > 0)
      .map(hint => ({
        position: model.getPositionAt(hint.offset),
        label: hint.label,
        paddingLeft: true
      }));
    if (!hints.length) return null;
    return { hints, dispose: () => {} };
  }

  private provideDefinition(model: MonacoModel,
                            position: { lineNumber: number; column: number }): Promise<MonacoLocation[] | null> {
    return this.provideNavigation(model, position, 'definition', undefined);
  }

  private provideReferences(model: MonacoModel, position: { lineNumber: number; column: number },
                            context: { includeDeclaration: boolean }): Promise<MonacoLocation[] | null> {
    return this.provideNavigation(model, position, 'references', context?.includeDeclaration !== false);
  }

  private async provideNavigation(model: MonacoModel, position: { lineNumber: number; column: number },
                                 operation: 'definition' | 'references',
                                 includeDeclaration: boolean | undefined): Promise<MonacoLocation[] | null> {
    if (this.disposed) return null;
    const uri = this.documentUri(model);
    if (!uri || !uri.startsWith('file:')) return null;
    const modelVersion = model.getAlternativeVersionId();
    const payload: Record<string, unknown> = {
      uri,
      line: position.lineNumber,
      column: position.column
    };
    if (includeDeclaration !== undefined) payload.includeDeclaration = includeDeclaration;
    const response = await this.requestNavigation(operation, payload);
    if (this.disposed || this.documentUri(model) !== uri
        || model.getAlternativeVersionId() !== modelVersion) return null;
    return monacoLocations(response, value => this.api?.Uri?.parse(value) ?? null);
  }

  private requestNavigation(operation: 'definition' | 'references',
                           payload: Record<string, unknown>): Promise<NavigationResponsePayload | null> {
    return bridge.request<NavigationResponsePayload | null>('navigation', operation, payload, { timeoutMs: 6000 })
      .catch(() => null);
  }

  private async resolveRenameLocation(model: MonacoModel, position: { lineNumber: number; column: number }):
    Promise<MonacoRenameLocation> {
    if (this.disposed || !this.isProjectModel(model)) {
      return { rejectReason: 'Renomeação indisponível (documento fora do projeto).' };
    }
    const uri = this.documentUri(model);
    if (!uri) {
      return { rejectReason: 'Renomeação indisponível (documento sem URI).' };
    }
    const response = await bridge.request<PrepareRenamePayload>('refactor', 'prepareRename', {
      uri,
      version: model.getAlternativeVersionId(),
      line: position.lineNumber,
      column: position.column,
      language: model.getLanguageId?.() ?? 'java'
    }, { timeoutMs: 8000 }).catch(() => null);
    if (this.disposed || !response) {
      return { rejectReason: 'Renomeação indisponível (símbolo inválido ou servidor JDT falhou).' };
    }
    const location = toMonacoRenameLocation(response);
    if (!location) {
      return { rejectReason: 'Renomeação indisponível neste símbolo.' };
    }
    return {
      range: {
        startLineNumber: location.range.startLineNumber,
        startColumn: location.range.startColumn,
        endLineNumber: location.range.endLineNumber,
        endColumn: location.range.endColumn
      },
      text: location.placeholder
    };
  }

  private async provideRenameEdits(model: MonacoModel, position: { lineNumber: number; column: number }, newName: string):
    Promise<MonacoWorkspaceEdit | null> {
    if (this.disposed || !this.isProjectModel(model)) return null;
    const uri = this.documentUri(model);
    if (!uri) return null;
    if (!isValidJavaIdentifier(newName)) {
      this.onError?.('Novo nome invalido: deve ser um identificador Java valido');
      return { edits: [] };
    }
    const response = await bridge.request<RenameResponsePayload>('refactor', 'rename', {
      uri,
      version: model.getAlternativeVersionId(),
      line: position.lineNumber,
      column: position.column,
      newName,
      language: model.getLanguageId?.() ?? 'java'
    }, { timeoutMs: 30000 }).catch(error => {
      this.onError?.(error instanceof Error ? error.message : String(error));
      return null;
    });
    if (!response) return { edits: [] };
    const failure = renameFailureMessage(response);
    if (failure) {
      this.onError?.(failure);
      return { edits: [] };
    }
    if (!response.success) return { edits: [] };
    this.saveActive();
    return { edits: [] };
  }

  hideSignatureHelp(): void {
    this.signatureCallKey = null;
    this.latestSignatureRequestId = null;
    if (this.signatureState === null) return;
    this.signatureState = null;
    this.onSignatureState?.(null);
  }

  private scheduleLearningHide(): void {
    this.cancelLearningHide();
    if (this.editorHovered || this.learningHovered) return;
    this.learningHideTimer = window.setTimeout(() => {
      this.learningHideTimer = null;
      if (!this.editorHovered && !this.learningHovered) this.hideLearning();
    }, LEARNING_CARD_CLOSE_DELAY_MS);
  }

  private cancelLearningOpen(settleOutcome = true): void {
    if (this.learningOpenTimer !== null) {
      window.clearTimeout(this.learningOpenTimer);
      this.learningOpenTimer = null;
    }
    this.pendingLearning.clear();
    this.pendingJavadoc.clear();
    this.latestLearningRequestId = null;
    if (settleOutcome) this.settleCurrentLearningOutcome(false);
  }

  private cancelLearningHide(): void {
    if (this.learningHideTimer === null) return;
    window.clearTimeout(this.learningHideTimer);
    this.learningHideTimer = null;
  }

  private handleCursorChange(event: MonacoCursorPositionEvent): void {
    const requestId = this.latestCompletionRequestId;
    const pending = requestId ? this.pendingCompletions.get(requestId) : null;
    const editor = this.editor;
    const model = editor?.getModel() ?? null;
    const position = event.position ?? editor?.getPosition() ?? null;
    const current = editor?.getPosition() ?? null;
    if (position && current && model
        && model.getOffsetAt(position) !== model.getOffsetAt(current)) {
      return;
    }
    if (position) {
      this.onCaretPosition?.({ line: position.lineNumber, column: position.column });
      this.publishDiagnosticsForActiveModel(position);
    }
    if (pending && model === pending.model && this.documentUri(model) === pending.uri && position
        && model.getOffsetAt(position) === pending.caretOffset) {
      return;
    }
    this.hideCompletion();
  }

  private currentCompletionAnchor(
    editor = this.editor,
    model = editor?.getModel() ?? null,
    position = editor?.getPosition() ?? null
  ): CompletionGeometry | null {
    if (!editor || !model || !position) return null;
    const domNode = editor.getDomNode();
    const caret = editor.getScrolledVisiblePosition(position);
    if (!domNode || !caret) return null;
    const editorBounds = domNode.getBoundingClientRect();
    const caretTop = editorBounds.top + caret.top;
    return {
      anchor: { left: editorBounds.left + caret.left, top: caretTop + caret.height },
      editorBounds,
      caretTop
    };
  }

  private completionCaretVisible({ anchor, caretTop, editorBounds }: CompletionGeometry): boolean {
    return anchor.top > editorBounds.top && caretTop < editorBounds.bottom;
  }

  private refreshCompletionGeometry(): void {
    const current = this.completionState;
    if (!current) return;
    const geometry = this.currentCompletionAnchor();
    if (!geometry || !this.completionCaretVisible(geometry)) {
      this.hideCompletion(false);
      return;
    }
    const previous = current.editorBounds;
    const next = geometry.editorBounds;
    if (current.anchor.left === geometry.anchor.left && current.anchor.top === geometry.anchor.top
        && current.caretTop === geometry.caretTop && previous.left === next.left && previous.top === next.top
        && previous.right === next.right && previous.bottom === next.bottom) return;
    this.publishCompletion({ ...current, ...geometry });
  }

  private handleCompletionKey(event: MonacoKeyEvent): void {
    if (!this.completionIsNavigable()) return;
    const api = this.api;
    if (!api || !this.completionState) return;
    const key = event.keyCode;
    const isNavigation = key === api.KeyCode.DownArrow || key === api.KeyCode.UpArrow;
    const isAccept = key === api.KeyCode.Enter || key === api.KeyCode.Tab;
    const isCancel = key === api.KeyCode.Escape;
    if (!isNavigation && !isAccept && !isCancel) return;
    event.browserEvent?.preventDefault();
    event.browserEvent?.stopPropagation();
    event.preventDefault?.();
    event.stopPropagation?.();
    if (isNavigation) {
      const direction = key === api.KeyCode.DownArrow ? 1 : -1;
      this.queueCompletionNavigation(direction);
    } else if (isAccept && this.completionIsCurrent()) {
      this.acceptCompletion();
    } else {
      this.hideCompletion();
    }
  }

  private acceptCompletion(): void {
    const state = this.completionState;
    const editor = this.editor;
    const model = editor?.getModel();
    const item = state?.items[state.selectedIndex];
    if (!state || !editor || !model || !item || !this.completionIsCurrent()) return;
    const start = model.getPositionAt(item.replaceStart);
    const end = model.getPositionAt(item.replaceEnd);
    const range: MonacoRange = {
      startLineNumber: start.lineNumber,
      startColumn: start.column,
      endLineNumber: end.lineNumber,
      endColumn: end.column
    };
    this.hideCompletion();
    void this.applyCompletion(item, model, editor, range);
  }

  private monacoRange(source: MonacoRange | null | undefined): MonacoRange {
    const RangeCtor = this.api?.Range;
    const safe = source ?? { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 };
    return RangeCtor ? new RangeCtor(safe.startLineNumber, safe.startColumn, safe.endLineNumber, safe.endColumn) : safe;
  }

  private async applyCompletion(item: { label: string; resolveId?: string; documentation: string; insertText: string; snippet: boolean },
                                model: MonacoModel, editor: MonacoEditor, range: MonacoRange): Promise<void> {
    if (item.snippet) {
      this.applySnippetCompletion(item, model, editor, range);
      return;
    }
    console.log('[AutoImport] Item selecionado:', item);
    const resolvePromise = this.resolvePrefetch.awaitEdits(item);
    let additionalEdits = await Promise.race([
      resolvePromise,
      new Promise<null>(resolve => { window.setTimeout(() => resolve(null), 1500); })
    ]);
    if (additionalEdits === null) {
      additionalEdits = [];
      void resolvePromise.then(lateEdits => {
        if (this.disposed || !lateEdits.length || editor.getModel() !== model) return;
        const operations = lateEdits.map(edit => ({ range: this.monacoRange(edit.range), text: edit.text, forceMoveMarkers: true }));
        console.log('[AutoImport] Aplicação tardia de additionalTextEdits:', operations);
        this.suppressCompletionTrigger = true;
        try {
          editor.executeEdits('eyecode.completion.resolve', operations);
        } catch (error) {
          console.error('[AutoImport] executeEdits tardio falhou:', error, operations);
        } finally {
          this.suppressCompletionTrigger = false;
        }
      });
    }
    if (this.disposed || editor.getModel() !== model) return;
    const operations = [
      { range: this.monacoRange(range), text: item.insertText, forceMoveMarkers: true },
      ...additionalEdits.map(edit => ({ range: this.monacoRange(edit.range), text: edit.text, forceMoveMarkers: true }))
    ];
    console.log('[AutoImport] Edições prontas para o Monaco:', operations);
    this.suppressCompletionTrigger = true;
    try {
      editor.executeEdits('eyecode.completion', operations);
    } catch (error) {
      console.error('[AutoImport] executeEdits falhou:', error, operations);
    } finally {
      this.suppressCompletionTrigger = false;
    }
    editor.focus();
  }

  private applySnippetCompletion(item: { label: string; resolveId?: string; documentation: string; insertText: string },
                                 model: MonacoModel, editor: MonacoEditor, range: MonacoRange): void {
    this.suppressCompletionTrigger = true;
    try {
      const snippetController = editor.getContribution('snippetController2') as MonacoSnippetController | null;
      if (snippetController) {
        editor.setSelection(range);
        snippetController.insert(item.insertText);
      } else {
        console.warn('Monaco SnippetController2 is unavailable; inserting a placeholder-free snippet.');
        editor.executeEdits('eyecode.completion.snippet-fallback', [{
          range,
          text: snippetFallbackText(item.insertText),
          forceMoveMarkers: true
        }]);
      }
    } finally {
      this.suppressCompletionTrigger = false;
    }
    this.resolveCompletionEdits(item, model, editor);
    editor.focus();
  }

  private requestCompletionResolve(item: { label: string; resolveId?: string; documentation?: string }): Promise<ResolveEdits> {
    const editor = this.editor;
    const model = editor?.getModel();
    const uri = model ? this.documentUri(model) : null;
    if (!uri || !canResolveCandidate(item)) return Promise.resolve([]);
    const requestId = bridge.reserveRequestId();
    return new Promise(resolve => {
      let settled = false;
      let timeout = 0;
      let unsubscribe = () => {};
      const finish = (value: ResolveEdits) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        unsubscribe();
        resolve(value);
      };
      const finishIfResult = (payload: unknown) => {
        if (!payload || typeof payload !== 'object' || !('edits' in payload)) return;
        const result = payload as CompletionResolveResult;
        const documentation = truncateDocumentation(mergeDocumentation(item.documentation ?? '', result.documentation ?? ''));
        if (documentation && documentation !== item.documentation) item.documentation = documentation;
        const edits = toMonacoEdits(result.edits ?? []).map(edit => ({ ...edit, forceMoveMarkers: true }));
        console.log('[AutoImport] Resolved Item:', {
          resolveId: item.resolveId, label: item.label,
          additionalTextEdits: edits.length, payload: result
        });
        finish(edits);
      };
      timeout = window.setTimeout(() => finish([]), 6000);
      unsubscribe = bridge.subscribe(message => {
        if (message.kind !== 'response' || message.channel !== 'completion' || message.name !== 'resolve'
            || message.requestId !== requestId) return;
        if (message.error) {
          console.error('[AutoImport] Erro retornado pelo backend:', message.error);
          finish([]);
          return;
        }
        finishIfResult(message.payload);
      });
      void bridge.request<CompletionResolveResult>('completion', 'resolve', {
        resolveId: item.resolveId,
        label: item.label,
        uri
      }, { requestId, timeoutMs: 6000 })
        .then(value => finishIfResult(value))
        .catch(error => {
          console.error('[AutoImport] Falha na bridge:', error);
          finish([]);
        });
    });
  }

  private resolveCompletionEdits(item: { label: string; resolveId?: string; documentation: string },
                                 model: MonacoModel, editor: MonacoEditor): void {
    if (!canResolveCandidate(item)) return;
    const uri = this.documentUri(model);
    if (!uri || editor.getModel() !== model) return;
    void bridge.request<CompletionResolveResult>('completion', 'resolve', {
      resolveId: item.resolveId,
      label: item.label,
      uri
    }).then(result => {
      if (!result || editor.getModel() !== model) return;
      const edits = toMonacoEdits(result.edits ?? []);
      if (edits.length) {
        this.suppressCompletionTrigger = true;
        try {
          editor.executeEdits('eyecode.completion.resolve', edits.map(edit => ({
            range: edit.range,
            text: edit.text,
            forceMoveMarkers: true
          })));
        } finally {
          this.suppressCompletionTrigger = false;
        }
      }
      const documentation = truncateDocumentation(mergeDocumentation(item.documentation ?? '', result.documentation ?? ''));
      if (documentation && documentation !== item.documentation) item.documentation = documentation;
    }).catch(() => {
    });
  }

  private completionIsCurrent(): boolean {
    const state = this.completionState;
    const model = this.editor?.getModel();
    return !!state && state.items.length > 0 && state.selectedIndex >= 0
      && state.selectedIndex < state.items.length && !!model
      && this.documentUri(model) === state.uri
      && model.getAlternativeVersionId() === state.version;
  }

  private completionIsNavigable(): boolean {
    const state = this.completionState;
    const model = this.editor?.getModel();
    return !!state && state.items.length > 0 && state.selectedIndex >= 0
      && state.selectedIndex < state.items.length && !!model
      && this.documentUri(model) === state.uri;
  }

  private queueCompletionNavigation(delta: number): void {
    const state = this.completionState;
    if (!state || !this.completionIsNavigable()) return;
    if (this.completionNavigationSession !== state.requestId) {
      this.cancelCompletionNavigation();
      this.completionNavigationSession = state.requestId;
    }
    this.completionNavigationDelta += delta;
    if (this.completionNavigationFrame !== null) return;
    this.completionNavigationFrame = window.requestAnimationFrame(() => {
      const session = this.completionNavigationSession;
      const pendingDelta = this.completionNavigationDelta;
      this.completionNavigationFrame = null;
      this.completionNavigationDelta = 0;
      this.completionNavigationSession = null;
      const current = this.completionState;
      if (!session || !current || current.requestId !== session || !this.completionIsNavigable()) return;
      const count = current.items.length;
      const selectedIndex = ((current.selectedIndex + pendingDelta) % count + count) % count;
      this.publishCompletion({ ...current, selectedIndex });
    });
  }

  private cancelCompletionNavigation(): void {
    if (this.completionNavigationFrame !== null) {
      window.cancelAnimationFrame(this.completionNavigationFrame);
      this.completionNavigationFrame = null;
    }
    this.completionNavigationDelta = 0;
    this.completionNavigationSession = null;
  }

  private publishCompletion(state: CompletionPopupState): void {
    if (state.requestId !== this.completionResolvePrefetchRequest) {
      this.completionResolvePrefetchRequest = state.requestId;
      this.resolvePrefetch.clear();
    }
    this.completionState = state;
    this.onCompletionState?.(state);
    const selected = state.items[state.selectedIndex];
    if (selected) this.resolvePrefetch.prefetch(selected);
  }

  hideCompletion(invalidatePending = true): void {
    this.cancelCompletionNavigation();
    if (invalidatePending) {
      this.pendingCompletions.clear();
      this.latestCompletionRequestId = null;
    }
    if (this.completionState === null) return;
    this.completionState = null;
    this.onCompletionState?.(null);
  }

  private saveActive(): void {
    const model = this.editor?.getModel();
    if (!model) return;
    const uri = this.documentUri(model);
    if (!uri || uri.startsWith('lesson://')) return;
    const options = uri.startsWith('eyecode://workspace/') ? { timeoutMs: null } : undefined;
    void bridge.request('document', 'save', { uri }, options)
      .catch(error => this.onError?.(error instanceof Error ? error.message : String(error)));
  }

  private confirmSnapshot(document: DocumentSnapshot): boolean {
    const confirmed = this.confirmedVersions.get(document.uri);
    if (confirmed !== undefined && document.version < confirmed) return false;
    this.confirmedVersions.set(document.uri, document.version);
    this.readOnly.set(document.uri, document.readOnly);
    return true;
  }

  private documentUri(model: MonacoModel | null): string | null {
    if (!model) return null;
    for (const [uri, candidate] of this.models) {
      if (candidate === model) return uri;
    }
    for (const [uri, candidate] of this.ephemeralModels) {
      if (candidate === model) return uri;
    }
    return null;
  }

  private applyLessonModelEdit(uri: string, model: MonacoModel,
                               edit: { range: Record<string, number>; text: string; forceMoveMarkers?: boolean }): boolean {
    if (this.editor?.getModel() !== model || model.uri.toString() !== uri) return false;
    this.suppressContentChange = true;
    try {
      model.applyEdits([edit]);
      return true;
    } finally {
      this.suppressContentChange = false;
    }
  }
}

function completionIdentity(item: { label: string; kind: string }): string {
  return `${item.label}\u0000${item.kind}`;
}

function boundedFeatureOffset(value: number | undefined, fallback: number, length: number): number {
  const offset = Number.isInteger(value) ? value! : fallback;
  return Math.max(0, Math.min(offset, length));
}

function snippetFallbackText(snippet: string): string {
  return snippet
    .replace(/\$\{\d+:([^}]*)}/g, '$1')
    .replace(/\$\{\d+}/g, '')
    .replace(/\$\d+/g, '');
}

function monacoBase(): string {
  return window.location.protocol === 'file:' ? '../monaco/editor' : '/monaco/editor';
}

function loadMonaco(): Promise<MonacoApi> {
  if (window.monaco) return Promise.resolve(window.monaco);
  const loaderUrl = `${monacoBase()}/vs/loader.js`;
  return new Promise((resolve, reject) => {
    const finish = () => {
      const amdRequire = window.require;
      if (!amdRequire) {
        reject(new Error('Monaco AMD loader is unavailable'));
        return;
      }
      amdRequire.config({ paths: { vs: `${monacoBase()}/vs` } });
      amdRequire(['vs/editor/editor.main'], () => {
        if (window.monaco) resolve(window.monaco);
        else reject(new Error('Monaco did not initialize'));
      });
    };
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${loaderUrl}"]`);
    if (existing) {
      if (window.monaco) finish();
      else window.setTimeout(finish, 0);
      return;
    }
    const script = document.createElement('script');
    script.src = loaderUrl;
    script.onload = finish;
    script.onerror = () => reject(new Error(`Unable to load Monaco from ${loaderUrl}`));
    document.head.appendChild(script);
  });
}
