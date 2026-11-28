import { useEffect, useMemo, useRef, useState } from 'react';
import { bridge } from '../bridge/EyeCodeBridge';
import type { ChallengeController, ChallengeRun, ChallengeTab, ChallengeWorkspaceData, TestResult } from './types';

type Operation = ChallengeController['operation'];

export function useChallenge(
  workspace: ChallengeWorkspaceData | null | undefined,
  saveDocuments: () => Promise<boolean>
): ChallengeController | null {
  const [activeTab, selectTab] = useState<ChallengeTab>('statement');
  const [operation, setOperationState] = useState<Operation>(null);
  const [run, setRun] = useState<ChallengeRun | null>(null);
  const [error, setError] = useState('');
  const pending = useRef<Operation>(null);
  const request = useRef<Promise<ChallengeRun> | null>(null);

  useEffect(() => () => {
    if (request.current && workspace) {
      void bridge.request('challenges', 'stop', { id: workspace.challenge.id }).catch(() => undefined);
    }
  }, [workspace?.challenge.id]);

  const tests = useMemo(() => {
    if (!workspace) return [];
    const resultsById = new Map(run?.tests.map(test => [test.id, test]));
    const tests: TestResult[] = workspace.tests.map(test => {
      const result = resultsById.get(test.id);
      resultsById.delete(test.id);
      return { ...test, status: result?.status ?? 'pending', errorMessage: result?.errorMessage, stackTrace: result?.stackTrace };
    });
    tests.push(...resultsById.values());
    return tests;
  }, [workspace?.tests, run]);

  if (!workspace) return null;

  const { challenge } = workspace;
  const setOperation = (value: Operation) => {
    pending.current = value;
    setOperationState(value);
  };

  async function submitChallenge() {
    if (pending.current || tests.length === 0) return;
    setOperation('saving');
    setRun(null);
    setError('');
    try {
      if (!await saveDocuments()) throw new Error('Salve os arquivos do desafio antes de executar os testes.');
      setOperation('running');
      request.current = bridge.request<ChallengeRun>('challenges', 'run', { id: challenge.id }, { timeoutMs: 190000 });
      setRun(await request.current);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível executar os testes.');
    } finally {
      request.current = null;
      setOperation(null);
    }
  }

  async function stopChallenge() {
    const running = request.current;
    if (!running) return;
    if (pending.current === 'stopping') {
      await running.catch(() => undefined);
      return;
    }
    setOperation('stopping');
    try {
      await bridge.request('challenges', 'stop', { id: challenge.id });
      await running.catch(() => undefined);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível interromper os testes.');
      if (request.current === running) setOperation('running');
    }
  }

  async function restoreStarter() {
    if (pending.current || !window.confirm('Restaurar o código inicial? As alterações da solução e dos testes serão substituídas.')) return;
    setOperation('restoring');
    setError('');
    try {
      if (!await saveDocuments()) throw new Error('Não foi possível salvar os arquivos antes da restauração.');
      await bridge.request('challenges', 'reset', { id: challenge.id }, { timeoutMs: 30000 });
      window.location.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível restaurar o código inicial.');
      setOperation(null);
    }
  }

  const summary = {
    total: tests.length,
    passed: tests.filter(test => test.status === 'success').length,
    failed: tests.filter(test => test.status === 'failure').length,
    skipped: tests.filter(test => test.status === 'skipped').length
  };

  return {
    challenge, tests, activeTab, operation, run, error, summary,
    selectTab, submitChallenge, stopChallenge, restoreStarter
  };
}
