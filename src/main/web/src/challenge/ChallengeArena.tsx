import { useEffect, useMemo, useState } from 'react';
import type React from 'react';
import { bridge } from '../bridge/EyeCodeBridge';
import { Workspace, type WorkspaceChallengeContext } from '../workspace/Workspace';
import type { ChallengeWorkspaceData } from './types';

type Props = {
  challengeId: string;
  onBack(): void;
  onWelcome(): void;
};

export function ChallengeArena({ challengeId, onBack, onWelcome }: Props): React.ReactElement {
  const [environment, setEnvironment] = useState<ChallengeWorkspaceData | null>(null);
  const [error, setError] = useState('');
  const [left, setLeft] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setEnvironment(null);
    setError('');
    setLeft(false);
    bridge.request<ChallengeWorkspaceData>('challenges', 'ensure', { id: challengeId }, { timeoutMs: 30000 })
      .then(result => {
        if (!result?.path || result.challenge?.id !== challengeId) throw new Error('O Java não retornou os dados do desafio.');
        if (!cancelled) setEnvironment(result);
      })
      .catch(reason => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Não foi possível preparar o ambiente do desafio.');
      });
    return () => {
      cancelled = true;
    };
  }, [challengeId, attempt]);

  const context = useMemo<WorkspaceChallengeContext | null>(
    () => (environment ? {
      ...environment,
      id: challengeId,
      onExit: onBack,
      onWelcome,
      onLeave: () => setLeft(true)
    } : null),
    [challengeId, environment, onBack, onWelcome]);

  if (error) return <main className="challenge-arena-gate">
    <p role="alert">{error}</p>
    <button type="button" className="quiet-action" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</button>
    <button type="button" className="quiet-action" onClick={onBack}>Voltar aos desafios</button>
  </main>;
  if (left) return <Workspace key={challengeId} challenge={null} onOpenChallenges={onBack} onReturnToWelcome={onWelcome} />;
  if (!context) return <main className="challenge-arena-gate" aria-busy="true">
    <span className="challenge-spinner" aria-hidden="true" />
    <p>Preparando o ambiente do desafio...</p>
  </main>;
  return <Workspace key={challengeId} challenge={context} onOpenChallenges={onBack} />;
}
