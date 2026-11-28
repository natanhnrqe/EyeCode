// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ChallengeLobby } from './ChallengeLobby';
import catalog from '../../../resources/challenges/catalog.json';

vi.mock('../bridge/EyeCodeBridge', () => ({ bridge: {
  request: vi.fn(async (channel, operation) => {
    if (channel === 'challenges' && operation === 'catalog') return { ...catalog, started: [], completed: ['conversor-temperatura'] };
    if (channel === 'workspace') return { recentProjects: [] };
    throw new Error('unexpected request');
  }),
  subscribe: () => () => undefined
} }));

const { tracks: CHALLENGE_TRACKS } = catalog;
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLElement | null = null;

afterEach(() => {
  if (root && container) {
    act(() => root!.unmount());
    container.remove();
  }
  root = null;
  container = null;
});

async function render(onBack = vi.fn(), onOpenChallenge = vi.fn()): Promise<HTMLElement> {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root!.render(createElement(ChallengeLobby, { onBack, onOpenChallenge })); });
  return container;
}

test('shows a matching icon for each learning track from Java', async () => {
  const view = await render();
  const icons = view.querySelectorAll('.challenge-track-icon img');
  expect(icons).toHaveLength(CHALLENGE_TRACKS.length);
  CHALLENGE_TRACKS.forEach((track, index) => {
    expect(icons[index].getAttribute('src')).toBe(`icons/${track.icon}.svg`);
  });
});

test('keeps the back action and opens the selected challenge', async () => {
  const onBack = vi.fn();
  const onOpenChallenge = vi.fn();
  const view = await render(onBack, onOpenChallenge);
  const back = view.querySelector<HTMLButtonElement>('.challenge-lobby-back');
  const challenge = view.querySelector<HTMLButtonElement>('.challenge-card');
  act(() => back?.click());
  act(() => challenge?.click());
  expect(onBack).toHaveBeenCalledOnce();
  expect(onOpenChallenge).toHaveBeenCalledOnce();
});

test('marks challenges completed by Java in the catalog', async () => {
  const view = await render();
  const card = [...view.querySelectorAll('.challenge-card')].find(item => item.textContent?.includes('Conversor de Temperatura'));
  expect(card?.textContent).toContain('Concluído');
});
