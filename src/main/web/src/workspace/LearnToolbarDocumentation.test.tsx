import { afterEach, expect, test, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { DocumentationPage } from '../documentation/protocol';
import type { LessonDescriptor, LessonSession, LessonsCatalog } from '../lessons/protocol';
import { Workspace } from './Workspace';

const bridge = vi.hoisted(() => ({
  request: vi.fn(),
  emit: vi.fn(),
  subscribe: vi.fn(() => () => {})
}));

vi.mock('../bridge/EyeCodeBridge', () => ({ bridge }));
vi.mock('./MonacoHost', () => ({ MonacoHost: () => null }));

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const conceptId = 'java/jdk/fundamentos/arrays';
const apiId = 'java/jdk/java.util/arrays';
const creation: LessonDescriptor = {
  id: 'java.arrays.creation', title: 'Criação de Arrays', description: '', categoryId: 'java', topicId: 'java.arrays',
  difficulty: 'BEGINNER', estimatedMinutes: 9, kind: 'PRACTICE', concepts: [], executable: true,
  documentationReferences: [{ id: conceptId, title: 'Arrays em Java' }]
};
const sorting: LessonDescriptor = {
  ...creation, id: 'java.arrays.sorting', title: 'Ordenação com Arrays.sort()',
  documentationReferences: [{ id: apiId, title: 'Arrays (java.util)' }]
};
const catalog: LessonsCatalog = { categories: [{ id: 'java', title: 'Java', description: '', topics: [{
  id: 'java.arrays', title: 'Arrays', categoryId: 'java', description: '', roadmapSections: [], lessons: [creation, sorting]
}] }] };
const mainFile = { id: 'main', name: 'Main.java', language: 'java', starterCode: 'class Main {}', readOnly: false };
const session: LessonSession = {
  sessionId: 'sorting-session', lessonId: sorting.id, kind: 'PRACTICE', state: 'ACTIVE', phase: 'PRACTICE',
  currentStep: 2, totalSteps: 3, currentPresentation: 0, presentationId: 'preparar-ranking', navigationDirection: 'NONE',
  practiceCompleted: false, title: 'Prepare as leituras para um ranking', message: '', contentBlocks: [], commands: [],
  canPrevious: true, canNext: false,
  workspace: { entryFileId: 'main', mainClass: 'Main', files: [mainFile] },
  practice: { id: 'preparar-ranking', entryFileId: 'main', files: [mainFile], instruction: [], checksOutput: true }
};

let root: Root | undefined;
let container: HTMLDivElement | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

test('opens the contextual article and returns to the topic or the same practice', async () => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  bridge.request.mockImplementation(async (channel: string, name: string, payload?: { id?: string }) => {
    if (channel === 'lessons' && name === 'catalog') return catalog;
    if (channel === 'lessons' && name === 'session/start') return session;
    if (channel === 'docs' && name === 'catalog') return { entries: [] };
    if (channel === 'docs' && name === 'read' && payload?.id) {
      return { id: payload.id, title: payload.id === apiId ? 'Arrays (java.util)' : 'Arrays em Java',
        breadcrumb: [], related: [], html: '<p>Consulte os métodos de arrays.</p>' } satisfies DocumentationPage;
    }
    throw new Error('Unexpected request ' + channel + '/' + name);
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(
    <Workspace initialLearnTopic={{ screen: 'TOPIC', categoryId: 'java', topicId: 'java.arrays' }} />
  ));

  const toolbarDocs = () => container!.querySelector<HTMLButtonElement>('.app-toolbar [aria-label="Documentação"]')!;
  await act(async () => toolbarDocs().click());
  expect(bridge.request).toHaveBeenCalledWith('docs', 'read', { id: conceptId });
  expect(container.querySelector('.docs-article-title')?.textContent).toBe('Arrays em Java');
  const back = () => container!.querySelector<HTMLButtonElement>('.docs-immersive-exit')!;
  expect(back().textContent?.trim()).toBe('Voltar às aulas');
  act(() => back().click());
  expect(container.querySelector('.docs-immersive')).toBeNull();
  expect(container.querySelector('.learn-page-heading h1')?.textContent).toBe('Arrays');

  const sortingButton = [...container.querySelectorAll<HTMLButtonElement>('.learn-lesson-item')]
    .find(button => button.textContent?.includes(sorting.title))!;
  await act(async () => sortingButton.click());
  expect(container.querySelector('.learning-panel-progress')?.textContent).toContain('Etapa 3 de 3');
  await act(async () => toolbarDocs().click());
  expect(bridge.request).toHaveBeenCalledWith('docs', 'read', { id: apiId });
  expect(container.querySelector('.docs-article-title')?.textContent).toBe('Arrays (java.util)');
  expect(back().textContent?.trim()).toBe('Voltar à aula');
  act(() => back().click());
  expect(container.querySelector('.docs-immersive')).toBeNull();
  expect(container.querySelector('.learning-panel-progress')?.textContent).toContain('Etapa 3 de 3');
  expect(bridge.request.mock.calls.filter(([channel, name]) => channel === 'lessons' && name === 'session/start')).toHaveLength(1);
  expect(bridge.request).not.toHaveBeenCalledWith('lessons', 'session/close', expect.anything());
});
