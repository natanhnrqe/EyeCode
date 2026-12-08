import { afterEach, expect, test, vi } from 'vitest';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { App } from './App';
import { LearnWorkspace, type LearnNavigationState } from './lessons/LearnWorkspace';
import type { LessonsCatalog } from './lessons/protocol';
import type { Workspace } from './workspace/Workspace';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const catalog: LessonsCatalog = { categories: [{
  id: 'java', title: 'Java', description: '', topics: [
    { id: 'java.fundamentals', title: 'Fundamentos', categoryId: 'java', description: '', roadmapSections: [],
      lessons: [{ id: 'java.fundamentals.variables', title: 'Variáveis', description: '', categoryId: 'java',
        topicId: 'java.fundamentals', difficulty: 'BEGINNER', kind: 'PRACTICE', estimatedMinutes: 10, concepts: [], executable: true }],
      challenges: [{ id: 'painel-da-oficina', title: 'Painel da oficina', summary: 'Monte o painel da turma.', estimatedMinutes: 25 }] },
    { id: 'java.strings', title: 'Strings', categoryId: 'java', description: '', roadmapSections: [], lessons: [] }
  ]
}] };

vi.mock('./workspace/Workspace', () => ({
  Workspace: ({ initialLearnTopic, completedLessonIds, onLessonCompleted, onOpenTopicChallenge }:
    NonNullable<Parameters<typeof Workspace>[0]>) => {
    const [navigation, setNavigation] = useState<LearnNavigationState>(initialLearnTopic ?? { screen: 'HOME' });
    return <LearnWorkspace catalog={catalog} navigation={navigation} completedLessonIds={completedLessonIds!}
      busy={false} error="" actionError="" onRetry={() => {}}
      onHome={() => setNavigation({ screen: 'HOME' })}
      onOpenRoadmap={categoryId => setNavigation({ screen: 'ROADMAP', categoryId })}
      onOpenTopic={(categoryId, topicId) => setNavigation({ screen: 'TOPIC', categoryId, topicId })}
      onOpenLesson={lesson => onLessonCompleted?.(lesson.id)} onOpenTopicChallenge={onOpenTopicChallenge} />;
  }
}));

vi.mock('./challenge/ChallengeArena', () => ({
  ChallengeArena: ({ challengeId, backLabel, onBack }: { challengeId: string; backLabel: string; onBack(): void }) =>
    <div data-challenge={challengeId}><button type="button" onClick={onBack}>{backLabel}</button></div>
}));

let root: Root | undefined;
let container: HTMLDivElement | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  sessionStorage.clear();
});

test('opens the optional challenge from its topic and returns with completed lessons', () => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<App />));

  act(() => container!.querySelector<HTMLButtonElement>('.learn-roadmap-card')!.click());
  act(() => container!.querySelector<HTMLButtonElement>('.learn-topic-card')!.click());
  const challenge = container.querySelector<HTMLButtonElement>('.learn-topic-challenges button')!;
  expect(challenge.textContent).toContain('Desafio opcional');
  expect(challenge.disabled).toBe(false);

  act(() => container!.querySelector<HTMLButtonElement>('[aria-label="Aulas de Fundamentos"] button')!.click());
  act(() => challenge.click());
  act(() => root!.unmount());
  root = createRoot(container);
  act(() => root!.render(<App />));
  const arena = container.querySelector('[data-challenge="painel-da-oficina"]')!;
  const goBack = arena.querySelector('button')!;
  expect(goBack.textContent).toBe('Voltar ao tópico');
  act(() => goBack.click());
  expect(container.querySelector('h1')?.textContent).toBe('Fundamentos');
  expect(container.querySelector('.learn-lesson-item.is-complete')?.textContent).toContain('Variáveis');

  act(() => container!.querySelector<HTMLButtonElement>('.learn-back')!.click());
  act(() => container!.querySelectorAll<HTMLButtonElement>('.learn-topic-card')[1].click());
  expect(container.querySelector('h1')?.textContent).toBe('Strings');
});
