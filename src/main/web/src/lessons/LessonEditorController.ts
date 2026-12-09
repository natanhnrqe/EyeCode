import type { DocumentSnapshot } from '../document/protocol';
import { MonacoWorkspaceService } from '../monaco/MonacoWorkspaceService';
import type { LessonEditorCommand, LessonEditorRange, LessonFile, LessonPractice, LessonSession, PresentationProgram } from './protocol';

type LessonDocument = { file: LessonFile; uri: string };

export class LessonEditorController {
  private activeUri: string | null = null;
  private previousUri: string | null = null;
  private readonly documentsByUri = new Map<string, LessonDocument>();
  private readonly drafts = new Map<string, Map<string, string>>();
  private entryUri: string | null = null;
  private commandGeneration = 0;
  private practiceId: string | null = null;
  private presentation: { step: number; index: number; canonicalCode: string } | null = null;
  private presentationReadyHandler: ((ready: boolean) => void) | null = null;

  constructor(private readonly service: MonacoWorkspaceService) {}

  lessonUri(): string | null { return this.activeUri; }

  lessonUriFor(fileId: string): string | null {
    return [...this.documentsByUri.values()].find(document => document.file.id === fileId)?.uri ?? null;
  }

  lessonFiles(): LessonFile[] { return [...this.documentsByUri.values()].map(document => document.file); }

  activeFileId(): string | null { return this.activeUri ? this.documentsByUri.get(this.activeUri)?.file.id ?? null : null; }

  documents(): DocumentSnapshot[] {
    return [...this.documentsByUri.values()].map(({ file, uri }) => ({
      uri,
      displayName: file.name,
      language: file.language,
      content: this.service.ephemeralModelValue(uri) ?? file.starterCode,
      version: 0,
      dirty: false,
      readOnly: !this.practiceId || file.readOnly,
      kind: 'lesson'
    }));
  }

  practiceSource(): string | null { return this.entryUri ? this.service.ephemeralModelValue(this.entryUri) : null; }

  executionFiles(): { name: string; source: string; uri: string }[] {
    return [...this.documentsByUri.values()].map(({ file, uri }) => ({
      name: file.name,
      source: this.service.ephemeralModelValue(uri) ?? file.starterCode,
      uri
    }));
  }

  setPresentationReadyHandler(handler: ((ready: boolean) => void) | null): void { this.presentationReadyHandler = handler; }

  cancelAnimation(): void {
    this.commandGeneration++;
    this.service.cancelLessonTyping();
    this.presentationReadyHandler?.(false);
  }

  openWorkspace(session: LessonSession): DocumentSnapshot[] {
    this.exit();
    const workspace = session.workspace;
    if (!workspace) return [];

    this.previousUri = this.service.activeModelUri();
    this.loadFiles(session, workspace.files, workspace.entryFileId);
    return this.documents();
  }

  applySession(session: LessonSession): void {
    if (session.phase === 'PRACTICE' && session.practice) {
      this.enterPractice(session, session.practice);
      return;
    }
    if (this.practiceId && session.workspace) {
      this.rememberDraft();
      this.practiceId = null;
      this.loadFiles(session, session.workspace.files, session.workspace.entryFileId);
    }
    if (this.entryUri && this.activeUri !== this.entryUri) this.activateLessonFile(this.entryUri);
    this.applyPresentation(session);
  }

  private loadFiles(session: LessonSession, files: LessonFile[], entryFileId: string, draft?: ReadonlyMap<string, string>): void {
    const next = new Map(files.map(file => [this.lessonUriForSession(session, file), file]));
    const removed = [...this.documentsByUri.values()].filter(({ uri, file }) => next.get(uri)?.language !== file.language);
    this.service.disposeLessonWorkspace(removed.map(document => document.uri));
    for (const document of removed) this.documentsByUri.delete(document.uri);
    for (const [uri, file] of next) {
      const content = draft?.get(file.id) ?? file.starterCode;
      if (this.documentsByUri.has(uri)) {
        this.service.setLessonPracticeIntelligence(uri, false);
        this.service.setEphemeralReadOnly(uri, true);
        this.service.updateLessonFile(uri, content);
      } else {
        this.service.registerLessonFile(uri, content, file.language, true);
      }
      this.documentsByUri.set(uri, { uri, file });
    }
    this.entryUri = this.lessonUriFor(entryFileId);
    this.activeUri = this.entryUri;
    if (this.activeUri) this.service.activateLessonFile(this.activeUri);
  }

  private rememberDraft(): void {
    if (!this.practiceId) return;
    this.drafts.set(this.practiceId, new Map([...this.documentsByUri.values()].map(({ file, uri }) =>
      [file.id, this.service.ephemeralModelValue(uri) ?? file.starterCode])));
  }

  private applyPresentation(session: LessonSession): void {
    const canonicalCode = session.canonicalCode;
    const program = session.presentationProgram;
    const previous = this.presentation;
    const currentCode = this.service.ephemeralModelValue(this.activeUri ?? '');
    const sequential = canonicalCode !== undefined && program !== undefined && currentCode === program.sourceCode
      && previous !== null && session.navigationDirection !== 'NONE';
    this.presentation = canonicalCode === undefined ? null : {
      step: session.currentStep, index: session.currentPresentation, canonicalCode
    };
    if (!sequential || !canonicalCode) {
      if (canonicalCode) this.materializeCanonical(canonicalCode, session.commands);
      else this.apply(session.commands);
      return;
    }
    this.play(program, session.commands);
  }

  replayPresentation(session: LessonSession): void {
    const program = session.presentationProgram;
    const uri = this.entryUri;
    if (session.phase !== 'PRESENTATION' || !uri || !program || program.targetCode !== session.canonicalCode
        || !program.operations.some(operation => operation.type !== 'MATERIALIZE')) return;
    if (!this.activateLessonFile(uri)) return;
    this.play(program, session.commands, true);
  }

  focusExample(range: LessonEditorRange, fileId?: string): void {
    const uri = fileId ? this.lessonUriFor(fileId) : this.entryUri;
    if (!uri || !this.activateLessonFile(uri)) return;
    this.service.setEphemeralDecorations(uri, [range]);
    this.service.revealEphemeralRange(uri, range);
    this.service.focus();
  }

  private materializeCanonical(canonicalCode: string, commands: LessonEditorCommand[]): void {
    if (!this.activeUri) return;
    this.cancelAnimation();
    this.documentsByUri.forEach(document => {
      this.service.setLessonPracticeIntelligence(document.uri, false);
      this.service.setEphemeralReadOnly(document.uri, true);
    });
    this.service.setEphemeralModelValue(this.activeUri, canonicalCode);
    this.applyFocusCommands(this.activeUri, commands);
    this.presentationReadyHandler?.(true);
  }

  private play(program: PresentationProgram, commands: LessonEditorCommand[], replay = false): void {
    if (!this.activeUri) return;
    this.cancelAnimation();
    const uri = this.activeUri;
    if (replay) this.service.setEphemeralModelValue(uri, program.sourceCode);
    this.documentsByUri.forEach(document => {
      this.service.setLessonPracticeIntelligence(document.uri, false);
      this.service.setEphemeralReadOnly(document.uri, true);
    });
    const generation = this.commandGeneration;
    void this.service.playPresentationProgram(uri, program).then(finished => {
      if (generation !== this.commandGeneration) return;
      if (!finished) this.service.setEphemeralModelValue(uri, program.targetCode);
      this.applyFocusCommands(uri, commands, this.activeUri === uri);
      this.presentationReadyHandler?.(true);
    });
  }

  private applyFocusCommands(uri: string, commands: LessonEditorCommand[], reveal = true): void {
    this.documentsByUri.forEach(document => this.service.clearEphemeralDecorations(document.uri));
    for (const command of commands) {
      const target = command.fileId ? this.lessonUriFor(command.fileId) : uri;
      if (!target) continue;
      if (command.type === 'HIGHLIGHT_RANGE' && command.range) this.service.setEphemeralDecorations(target, [command.range]);
      if (reveal && command.type === 'REVEAL_RANGE' && command.range && this.activateLessonFile(target)) {
        this.service.revealEphemeralRange(target, command.range);
      }
      if (command.type === 'CLEAR_HIGHLIGHTS') this.service.clearEphemeralDecorations(target);
    }
  }

  apply(commands: LessonEditorCommand[], canonicalCode?: string): void {
    if (!this.activeUri) return;
    this.cancelAnimation();
    const uri = this.activeUri;
    this.documentsByUri.forEach(document => {
      this.service.setLessonPracticeIntelligence(document.uri, false);
      this.service.setEphemeralReadOnly(document.uri, true);
    });
    this.applyFocusCommands(uri, commands);
    if (canonicalCode && this.service.ephemeralModelValue(uri) !== canonicalCode) {
      this.service.setEphemeralModelValue(uri, canonicalCode);
    }
    this.presentationReadyHandler?.(true);
  }

  private enterPractice(session: LessonSession, practice: LessonPractice): void {
    this.cancelAnimation();
    this.rememberDraft();
    const draft = this.drafts.get(practice.id)
      ?? (practice.continueFromPracticeId ? this.drafts.get(practice.continueFromPracticeId) : undefined);
    this.practiceId = practice.id;
    this.presentation = null;
    this.loadFiles(session, practice.files, practice.entryFileId, draft);
    this.documentsByUri.forEach(document => this.service.clearEphemeralDecorations(document.uri));

    this.documentsByUri.forEach(document => {
      this.service.setEphemeralReadOnly(
        document.uri,
        document.file.readOnly
      );

      this.service.setLessonPracticeIntelligence(
        document.uri,
        true
      );

      if (!document.file.readOnly && document.file.editableRange) {
        this.service.setEphemeralDecorations(document.uri, [document.file.editableRange]);
      }
    });

    this.service.focus();
  }

  activateLessonFile(uri: string): boolean {
    if (!this.documentsByUri.has(uri)) return false;
    this.activeUri = uri;
    return this.service.activateLessonFile(uri);
  }

  activateFile(fileId: string): string | null {
    const uri = this.lessonUriFor(fileId);
    return uri && this.activateLessonFile(uri) ? uri : null;
  }

  exit(): void {
    this.cancelAnimation();
    if (!this.documentsByUri.size) return;
    const previousUri = this.previousUri;
    const uris = [...this.documentsByUri.keys()];
    this.activeUri = null;
    this.entryUri = null;
    this.previousUri = null;
    this.practiceId = null;
    this.presentation = null;
    this.drafts.clear();
    this.documentsByUri.clear();
    this.service.disposeLessonWorkspace(uris);
    if (previousUri) this.service.activate(previousUri);
  }

  private lessonUriForSession(session: LessonSession, file: LessonFile): string {
    return `lesson://${encodeURIComponent(session.lessonId)}/${encodeURIComponent(session.sessionId)}/${encodeURIComponent(file.id)}`;
  }

}
