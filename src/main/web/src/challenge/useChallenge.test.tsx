// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { act, createElement } from 'react';
import type React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { bridge } from '../bridge/EyeCodeBridge';
import { ChallengeRightPanel } from './ChallengeRightPanel';
import { useChallenge } from './useChallenge';
import type { ChallengeWorkspaceData } from './types';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLElement | null = null;

vi.mock('../bridge/EyeCodeBridge', () => ({ bridge: { request: vi.fn() } }));

afterEach(() => {
  if (root && container) {
    act(() => root!.unmount());
    container.remove();
  }
  root = null;
  container = null;
  vi.clearAllMocks();
});

const environment: ChallengeWorkspaceData = {
  path: '/challenges/ano-bissexto',
  mainFilePath: '/challenges/ano-bissexto/src/AnoBissexto.java',
  fresh: false,
  challenge: { id: 'ano-bissexto', title: 'Verificador de Ano Bissexto', descriptionMarkdown: '' },
  javaRelease: 21,
  tests: [{ id: 'leap#acceptsDivisibleByFour', name: 'Múltiplo de quatro' }]
};

function Consumer({ beforeRun }: { beforeRun: () => Promise<boolean> }): React.ReactElement {
  const challenge = useChallenge(environment, beforeRun)!;
  return <div>
    <span data-testid="title">{challenge.challenge.title}</span>
    <button type="button" onClick={() => void challenge.submitChallenge()}>Executar</button>
    <button type="button" onClick={() => void challenge.stopChallenge()}>Interromper</button>
    <output data-testid="tests">{challenge.tests.map(test => `${test.name}:${test.status}`).join(',')}</output>
    <output data-testid="operation">{challenge.operation}</output>
    <output data-testid="report">{challenge.run?.message}</output>
    <output data-testid="error">{challenge.error}</output>
  </div>;
}

function render(beforeRun: () => Promise<boolean>): HTMLElement {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(createElement(Consumer, { beforeRun })));
  return container;
}

test('selected foundation challenge runs its Maven tests after saving the workspace', async () => {
  const beforeRun = vi.fn(async () => true);
  vi.mocked(bridge.request).mockImplementation(async (channel, operation) => {
    if (channel === 'challenges' && operation === 'run') return {
      message: 'Testes executados.',
      tests: [{ id: 'leap#acceptsDivisibleByFour', name: 'acceptsDivisibleByFour', status: 'success' }]
    } as never;
    throw new Error('unexpected request');
  });
  const view = render(beforeRun);

  expect(view.querySelector('[data-testid="title"]')?.textContent).toBe('Verificador de Ano Bissexto');
  expect(view.querySelector('[data-testid="tests"]')?.textContent).toBe('Múltiplo de quatro:pending');
  await act(async () => { view.querySelector('button')?.click(); });

  expect(beforeRun).toHaveBeenCalledOnce();
  expect(bridge.request).toHaveBeenCalledWith('challenges', 'run', { id: 'ano-bissexto' }, { timeoutMs: 190000 });
  expect(view.querySelector('[data-testid="tests"]')?.textContent).toBe('Múltiplo de quatro:success');
});

test('does not run tests when saving the challenge workspace fails', async () => {
  const beforeRun = vi.fn(async () => false);
  vi.mocked(bridge.request).mockResolvedValue({ exists: true } as never);
  const view = render(beforeRun);

  await act(async () => { view.querySelector('button')?.click(); });

  expect(bridge.request).not.toHaveBeenCalledWith('challenges', 'run', expect.anything(), expect.anything());
  expect(view.querySelector('[data-testid="tests"]')?.textContent).toBe('Múltiplo de quatro:pending');
  expect(view.querySelector('[data-testid="error"]')?.textContent).toContain('Salve os arquivos');
});

test('cancels the running suite and displays the Java cancellation response', async () => {
  let finish: (value: unknown) => void = () => undefined;
  vi.mocked(bridge.request).mockImplementation((channel, operation) => {
    if (channel === 'challenges' && operation === 'run') return new Promise(resolve => { finish = resolve; });
    if (channel === 'challenges' && operation === 'stop') {
      finish({ tests: [], stopped: true, message: 'A execução dos testes foi interrompida.' });
      return Promise.resolve({ stopped: true } as never);
    }
    throw new Error('unexpected request');
  });
  const view = render(async () => true);
  await act(async () => { view.querySelectorAll('button')[0].click(); });
  expect(view.querySelector('[data-testid="operation"]')?.textContent).toBe('running');
  await act(async () => { view.querySelectorAll('button')[1].click(); });
  expect(bridge.request).toHaveBeenCalledWith('challenges', 'stop', { id: 'ano-bissexto' });
  expect(view.querySelector('[data-testid="operation"]')?.textContent).toBe('');
  expect(view.querySelector('[data-testid="report"]')?.textContent).toContain('interrompida');
});

test('guided steps show the individual results from the challenge runner', async () => {
  const guided: ChallengeWorkspaceData = {
    ...environment,
    challenge: { id: 'painel-da-oficina', title: 'Painel da oficina', descriptionMarkdown: '' },
    tests: [
      { id: 'OfficeTest#printsOpening', name: 'Abra o painel', instruction: 'Mostre o título no console.' },
      { id: 'OfficeTest#buildsBadge', name: 'Monte o crachá', instruction: 'Use a letra da turma e o nome.' }
    ]
  };
  const save = vi.fn(async () => true);
  vi.mocked(bridge.request).mockResolvedValue({
    tests: [{ ...guided.tests[0], status: 'success' }, { ...guided.tests[1], status: 'failure' }]
  } as never);
  function GuidedChallenge() {
    const controller = useChallenge(guided, save)!;
    return <ChallengeRightPanel controller={controller} runBlocked={false} onRun={() => void controller.submitChallenge()}
      onCollapse={() => {}} onOpenDocumentation={() => {}} />;
  }
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<GuidedChallenge />));

  const guide = container.querySelector('[aria-label="Passos do desafio"]')!;
  expect(guide.querySelectorAll('[aria-label="Pendente"]')).toHaveLength(2);
  expect(guide.textContent).toContain(guided.tests[1].instruction);
  await act(async () => { guide.querySelector('button')?.click(); });
  expect(save).toHaveBeenCalledOnce();
  expect(bridge.request).toHaveBeenCalledWith('challenges', 'run', { id: 'painel-da-oficina' }, { timeoutMs: 190000 });
  const rows = guide.querySelectorAll('li');
  expect(rows[0].querySelector('[aria-label="Aprovado"]')).not.toBeNull();
  expect(rows[1].querySelector('[aria-label="Falhou"]')).not.toBeNull();
  expect(guide.querySelector('[role="status"]')?.textContent).toContain('1 de 2');
});
