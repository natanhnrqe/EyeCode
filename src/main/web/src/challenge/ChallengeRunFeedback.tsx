import { CircleCheck, CircleMinus, CircleX, LoaderCircle } from 'lucide-react';
import type { ChallengeController } from './types';

export function ChallengeTestProgress({ controller }: { controller: ChallengeController }) {
  const { operation, run, summary } = controller;
  if (!operation && !run) return null;
  const label = operation === 'saving' ? 'Salvando arquivos'
    : operation === 'restoring' ? 'Restaurando código inicial'
    : operation === 'stopping' ? 'Interrompendo testes'
    : operation === 'running' ? 'Validando testes'
    : run?.stopped ? 'Validação interrompida' : `${summary.passed} de ${summary.total} aprovados`;

  return <span className="challenge-test-progress" role="status">
    {operation && <LoaderCircle size={13} className="challenge-progress-spinner" aria-hidden />}
    <span>{label}</span>
    {(operation === 'running' || operation === 'stopping')
      && <progress aria-label="Validação em andamento" />}
    {!operation && run && !run.stopped && summary.total > 0
      && <progress value={summary.passed} max={summary.total} aria-label="Testes aprovados" />}
  </span>;
}

type Props = {
  controller: ChallengeController;
  javaRelease: number;
  onOpenOutput?: () => void;
};

export function ChallengeRunDetails({ controller, javaRelease, onOpenOutput }: Props) {
  const { run, error, summary } = controller;
  if (!run && !error) return null;

  const success = run?.exitCode === 0 && !run.stopped && summary.total > 0 && summary.passed === summary.total;
  const Icon = run?.stopped ? CircleMinus : success ? CircleCheck : CircleX;
  return <aside className="challenge-run-details" aria-label="Resultado da validação">
    <div className={`challenge-run-title${success ? ' is-success' : run?.stopped ? '' : ' is-error'}`}>
      <Icon size={14} aria-hidden />
      <strong>{run?.stopped ? 'Execução interrompida' : success ? 'Execução concluída' : 'Validação do desafio'}</strong>
    </div>
    <p>{error || run?.message}</p>
    {run?.errorMessage && <p>{run.errorMessage}</p>}
    <div className="challenge-run-meta">
      <span>Java {javaRelease}</span>
      {run && <span>{(run.durationMillis / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} s</span>}
      {run?.exitCode != null && <span>Saída {run.exitCode}</span>}
    </div>
    {onOpenOutput && run?.output && <button type="button" className="challenge-output-link" onClick={onOpenOutput}>Ver saída no Run</button>}
  </aside>;
}
