import { describe, expect, it, vi } from 'vitest';
import type { MonacoWorkspaceService } from '../monaco/MonacoWorkspaceService';
import { LessonEditorController } from './LessonEditorController';
import type { LessonFile, LessonPractice, LessonSession } from './protocol';

const file: LessonFile = { id: 'main', name: 'Main.java', language: 'java', starterCode: 'incomplete', readOnly: false };
const repair: LessonPractice = { id: 'repair', instruction: [], files: [file], entryFileId: file.id };
const make: LessonPractice = { ...repair, id: 'make', continueFromPracticeId: repair.id, files: [{ ...file, starterCode: 'fallback' }] };
const initial: LessonSession = {
  sessionId: 's1', lessonId: 'first', kind: 'PRACTICE', currentStep: 0, currentPresentation: 0,
  presentationId: 'observe', canonicalCode: 'sample', navigationDirection: 'NONE', totalSteps: 3,
  state: 'ACTIVE', phase: 'PRESENTATION', practiceCompleted: false,
  workspace: { files: [file], entryFileId: file.id, mainClass: 'Main' },
  title: 'Observe', message: '', contentBlocks: [], canPrevious: false, canNext: true, commands: []
};
const label: LessonFile = { id: 'label', name: 'Label.java', language: 'java', starterCode: 'class Label {}', readOnly: true };
const kit: LessonFile = { id: 'kit', name: 'Kit.java', language: 'java', starterCode: 'class Kit extends Label {}', readOnly: true };
const range = { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 9 };
const multiFile: LessonSession = {
  ...initial,
  workspace: { files: [file, label, kit], entryFileId: file.id, mainClass: 'Main' },
  commands: [{ type: 'REVEAL_RANGE', fileId: label.id, range }]
};
const subclassExample: LessonSession = {
  ...multiFile, currentStep: 1, navigationDirection: 'FORWARD', canonicalCode: 'sample2',
  presentationProgram: {
    sourceCode: 'sample', targetCode: 'sample2', operations: [
      { type: 'TYPE_TEXT', startOffset: 6, endOffset: 6, prefix: '', text: '2', suffix: '' }
    ]
  },
  commands: [{ type: 'HIGHLIGHT_RANGE', fileId: kit.id, range }, { type: 'REVEAL_RANGE', fileId: kit.id, range }]
};

function practiceStep(practice: LessonPractice, currentStep: number): LessonSession {
  return { ...initial, currentStep, phase: 'PRACTICE', canonicalCode: undefined, practice, canPrevious: true, canNext: false };
}

function editorFixture(session = initial) {
  const models = new Map<string, string>();
  const readOnly = new Map<string, boolean>();
  const playPresentationProgram = vi.fn(async (uri: string, program: NonNullable<LessonSession['presentationProgram']>) => {
    if (models.get(uri) !== program.sourceCode) return false;
    models.set(uri, program.targetCode);
    return true;
  });
  const setEphemeralDecorations = vi.fn();
  const revealEphemeralRange = vi.fn();
  const service = {
    activeModelUri: () => null,
    registerLessonFile: (uri: string, content: string) => models.set(uri, content),
    updateLessonFile: (uri: string, content: string) => models.set(uri, content),
    setEphemeralModelValue: (uri: string, content: string) => models.set(uri, content),
    ephemeralModelValue: (uri: string) => models.get(uri) ?? null,
    setEphemeralReadOnly: (uri: string, value: boolean) => readOnly.set(uri, value),
    disposeLessonWorkspace: (uris: string[]) => uris.forEach(uri => models.delete(uri)),
    activateLessonFile: () => true,
    cancelLessonTyping: () => {},
    clearEphemeralDecorations: () => {},
    setEphemeralDecorations,
    revealEphemeralRange,
    setLessonPracticeIntelligence: () => {},
    playPresentationProgram,
    focus: () => {}
  } as unknown as MonacoWorkspaceService;
  const controller = new LessonEditorController(service);
  controller.openWorkspace(session);
  controller.applySession(session);
  return { controller, models, readOnly, playPresentationProgram, setEphemeralDecorations, revealEphemeralRange };
}

describe('lesson presentation files', () => {
  it('animates the entry file and then focuses the file named by the guide', async () => {
    const { controller, models, playPresentationProgram, setEphemeralDecorations, revealEphemeralRange } = editorFixture(multiFile);
    const entryUri = controller.lessonUriFor(file.id)!;
    const kitUri = controller.lessonUriFor(kit.id)!;
    expect(controller.activeFileId()).toBe(label.id);
    expect(revealEphemeralRange).toHaveBeenLastCalledWith(controller.lessonUriFor(label.id), range);

    controller.applySession(subclassExample);
    expect(playPresentationProgram).toHaveBeenCalledWith(entryUri, subclassExample.presentationProgram);
    await playPresentationProgram.mock.results[0].value;

    expect(models.get(entryUri)).toBe(subclassExample.canonicalCode);
    expect(models.get(kitUri)).toBe(kit.starterCode);
    expect(controller.activeFileId()).toBe(kit.id);
    expect(setEphemeralDecorations).toHaveBeenLastCalledWith(kitUri, [range]);
    expect(revealEphemeralRange).toHaveBeenLastCalledWith(kitUri, range);
  });

  it('finishes the entry source after switching tabs during the animation', async () => {
    const { controller, models, playPresentationProgram, revealEphemeralRange } = editorFixture(multiFile);
    const entryUri = controller.lessonUriFor(file.id)!;
    const ready = vi.fn();
    controller.setPresentationReadyHandler(ready);
    revealEphemeralRange.mockClear();
    playPresentationProgram.mockResolvedValueOnce(false);

    controller.applySession(subclassExample);
    controller.activateFile(label.id);
    await playPresentationProgram.mock.results[0].value;

    expect(models.get(entryUri)).toBe(subclassExample.canonicalCode);
    expect(controller.activeFileId()).toBe(label.id);
    expect(revealEphemeralRange).not.toHaveBeenCalled();
    expect(ready).toHaveBeenLastCalledWith(true);

    controller.focusExample(range, kit.id);
    expect(controller.activeFileId()).toBe(kit.id);
    expect(revealEphemeralRange).toHaveBeenLastCalledWith(controller.lessonUriFor(kit.id), range);
  });
});

describe('lesson drafts', () => {
  it('replays the authored transition from its source and leaves practice edits alone', async () => {
    const { controller, models, playPresentationProgram } = editorFixture();
    const uri = controller.lessonUri()!;
    const session: LessonSession = { ...initial, presentationProgram: {
      sourceCode: '', targetCode: 'sample', operations: [
        { type: 'TYPE_TEXT', startOffset: 0, endOffset: 0, prefix: '', text: 'sample', suffix: '' }
      ]
    } };
    controller.replayPresentation(session);
    expect(playPresentationProgram).toHaveBeenCalledWith(uri, session.presentationProgram);
    await expect(playPresentationProgram.mock.results[0].value).resolves.toBe(true);
    expect(models.get(uri)).toBe('sample');
    controller.applySession(practiceStep(repair, 1));
    models.set(uri, 'practice draft');
    controller.replayPresentation({ ...session, phase: 'PRACTICE' });
    expect(models.get(uri)).toBe('practice draft');
    expect(playPresentationProgram).toHaveBeenCalledOnce();
  });

  it('keeps a corrected file into the next activity and restores distinct drafts on revisit', () => {
    const { controller, models, readOnly } = editorFixture();
    const uri = controller.lessonUri()!;
    expect(controller.executionFiles()[0].source).toBe('sample');
    expect(readOnly.get(uri)).toBe(true);
    controller.applySession(practiceStep(repair, 1));
    expect(controller.practiceSource()).toBe('incomplete');
    expect(readOnly.get(uri)).toBe(false);
    models.set(uri, 'corrected');
    controller.applySession(practiceStep(make, 2));
    expect(controller.practiceSource()).toBe('corrected');
    models.set(uri, 'my version');
    controller.applySession(practiceStep(repair, 1));
    expect(controller.practiceSource()).toBe('corrected');
    controller.applySession(initial);
    expect(controller.executionFiles()[0].source).toBe('sample');
    controller.applySession(practiceStep(make, 2));
    expect(controller.practiceSource()).toBe('my version');
  });

  it('installs the authored starter and file set for an independent activity', () => {
    const { controller, models } = editorFixture();
    controller.applySession(practiceStep(repair, 1));
    const originalUri = controller.lessonUri()!;
    models.set(originalUri, 'draft from another activity');
    const secondary = { ...file, id: 'exercise', name: 'Exercise.java', starterCode: 'new starter' };
    const independent: LessonPractice = { ...repair, id: 'independent', files: [secondary], entryFileId: secondary.id };
    controller.applySession(practiceStep(independent, 2));
    expect(controller.executionFiles().map(({ name, source }) => [name, source])).toEqual([['Exercise.java', 'new starter']]);
    expect(models.has(originalUri)).toBe(false);
    controller.applySession(practiceStep(repair, 1));
    expect(controller.practiceSource()).toBe('draft from another activity');
  });
});
