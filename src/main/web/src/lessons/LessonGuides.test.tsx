import { afterEach, expect, test, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { LessonPracticeGuide, LessonPresentationGuide } from './LessonGuides';
import type { LessonSession } from './protocol';

const presentation: LessonSession = {
  sessionId: 's1', lessonId: 'tipos', kind: 'PRACTICE', currentStep: 1, currentPresentation: 0, totalPresentations: 2,
  presentationId: 'int', presentationGuide: ['Leia o tipo `int`.', 'Observe o valor inicial.'],
  totalSteps: 3, navigationDirection: 'FORWARD', phase: 'PRESENTATION', state: 'ACTIVE',
  title: 'Inteiros', message: 'Tipos inteiros.', contentBlocks: [], commands: [], practiceCompleted: false,
  canPrevious: true, canNext: true, presentationProgram: {
    sourceCode: '', targetCode: 'int age = 20;', operations: [
      { type: 'TYPE_TEXT', startOffset: 0, endOffset: 0, text: 'int age = 20;', prefix: '', suffix: '' }
    ]
  }
};

const roots: Array<() => void> = [];
afterEach(() => roots.splice(0).forEach(cleanup => cleanup()));

test('shows checks only for the completed prefix and exposes the next actual step', () => {
  const element = document.createElement('div');
  element.innerHTML = renderToStaticMarkup(<LessonPracticeGuide
    steps={['Declare `int pontos`.', 'Some dez.', 'Acrescente um.']} completedSteps={1} />);
  expect([...element.querySelectorAll('li')].map(row => row.getAttribute('data-status')))
    .toEqual(['complete', 'current', 'pending']);
  expect(element.querySelector('li[aria-current=step]')?.textContent).toContain('Some dez.');
  expect(element.querySelector('li[data-status=complete] code')?.textContent).toBe('int pontos');
  expect(element.querySelector('input, button')).toBeNull();
});

test('visual guide renders the authored instructions and can replay, advance and collapse', () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const element = document.createElement('div');
  document.body.append(element);
  const root = createRoot(element);
  roots.push(() => { act(() => root.unmount()); element.remove(); });
  const replay = vi.fn();
  const next = vi.fn();
  const focus = vi.fn();
  const range = { startLineNumber: 2, startColumn: 1, endLineNumber: 2, endColumn: 8 };
  const session: LessonSession = { ...presentation, commands: [{ type: 'REVEAL_RANGE', fileId: 'helper', range }] };
  act(() => root.render(<LessonPresentationGuide session={session} ready busy={false}
    onFocus={focus} onReplay={replay} onPrevious={() => {}} onNext={next} onFinish={() => {}} />));
  expect(element.textContent).toContain('Exemplo 1 de 2');
  expect(element.querySelector('ol code')?.textContent).toBe('int');
  const buttons = [...element.querySelectorAll('button')];
  act(() => buttons.find(button => button.textContent === 'Ver trecho')!.click());
  act(() => buttons.find(button => button.textContent === 'Rever digitação')!.click());
  act(() => buttons.find(button => button.textContent === 'Próximo')!.click());
  expect(focus).toHaveBeenCalledWith(range, 'helper');
  expect(replay).toHaveBeenCalledOnce();
  expect(next).toHaveBeenCalledOnce();
  act(() => element.querySelector<HTMLButtonElement>('.lesson-guide-toggle')!.click());
  expect(element.querySelector('.lesson-guide-body')?.hasAttribute('hidden')).toBe(true);
});
