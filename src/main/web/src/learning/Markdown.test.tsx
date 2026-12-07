import { expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChallengeStatement } from '../challenge/ChallengeStatement';
import { LessonPracticeInstruction } from '../lessons/LessonPanel';
import type { LessonPractice } from '../lessons/protocol';
import { Markdown } from './Markdown';

function practice(markdown?: string): LessonPractice {
  return {
    id: 'markdown', entryFileId: 'main', files: [],
    instruction: [{ type: 'CODE', text: 'int total' }],
    instructionMarkdown: markdown
  };
}

function rendered(html: string): HTMLElement {
  const element = document.createElement('div');
  element.innerHTML = html;
  return element;
}

test('Aulas and Desafios use identical formatting for the same instruction', () => {
  const instruction = [
    'Use **``int total``** e _execute_ o programa.',
    '',
    '1. Abra o [guia](https://dev.java/learn/).',
    '2. Confira `String`.',
    '',
    '```java',
    'int total = 2;',
    '```'
  ].join('\n');
  const lesson = rendered(renderToStaticMarkup(<LessonPracticeInstruction practice={practice(instruction)} />));
  const challenge = rendered(renderToStaticMarkup(<ChallengeStatement onOpenDocumentation={() => {}}
    challenge={{ id: 'markdown', title: 'Markdown', descriptionMarkdown: '', statement: { instructions: instruction } }} />));

  const content = lesson.querySelector('.statement-markdown')!;
  expect(challenge.querySelector('.statement-markdown')?.innerHTML).toBe(content.innerHTML);
  expect(content.querySelector('strong code .learning-token-keyword')?.textContent).toBe('int');
  expect(content.querySelector('em')?.textContent).toBe('execute');
  expect(content.querySelector('ol')?.children).toHaveLength(2);
  expect(content.querySelector('a')?.getAttribute('href')).toBe('https://dev.java/learn/');
  expect(content.querySelector('pre .learning-token-number')?.textContent).toBe('2');
  expect(content.textContent).not.toContain('`');
});

test('formats legacy inline Java and treats Markdown input as text', () => {
  const legacy = rendered(renderToStaticMarkup(<LessonPracticeInstruction practice={practice()} />));
  expect(legacy.querySelector('code.inline-code .learning-token-keyword')?.textContent).toBe('int');

  const content = rendered(renderToStaticMarkup(<Markdown markdown={'\\*literal\\* `List<String>` [inseguro](javascript:example) <script>alert</script>'} />));
  expect(content.querySelector('script, a')).toBeNull();
  expect(content.textContent).toContain('*literal*');
  expect(content.querySelector('code')?.textContent).toBe('List<String>');
});
