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

function practiceStep(practice: LessonPractice, currentStep: number): LessonSession {
  return { ...initial, currentStep, phase: 'PRACTICE', canonicalCode: undefined, practice, canPrevious: true, canNext: false };
}

function editorFixture() {
  const models = new Map<string, string>();
  const readOnly = new Map<string, boolean>();
  const playPresentationProgram = vi.fn(async (uri: string, program: NonNullable<LessonSession['presentationProgram']>) => {
    if (models.get(uri) !== program.sourceCode) return false;
    models.set(uri, program.targetCode);
    return true;
  });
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
    setLessonPracticeIntelligence: () => {},
    playPresentationProgram,
    focus: () => {}
  } as unknown as MonacoWorkspaceService;
  const controller = new LessonEditorController(service);
  controller.openWorkspace(initial);
  controller.applySession(initial);
  return { controller, models, readOnly, playPresentationProgram };
}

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
