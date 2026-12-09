import { useId, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, LocateFixed, Play, RotateCcw } from 'lucide-react';
import { parseInline } from '../learning/Markdown';
import { canFinishLesson } from './learnExplorerModel';
import type { LessonEditorRange, LessonSession } from './protocol';

type PresentationProps = {
  session: LessonSession;
  ready: boolean;
  busy: boolean;
  onFocus(range: LessonEditorRange, fileId?: string): void;
  onReplay(): void;
  onPrevious(): void;
  onNext(): void;
  onFinish(): void;
};

export function LessonPresentationGuide({ session, ready, busy, onFocus, onReplay, onPrevious, onNext, onFinish }: PresentationProps) {
  const [expanded, setExpanded] = useState(true);
  const bodyId = useId();
  const total = session.totalPresentations ?? 1;
  const presentation = session.currentPresentation + 1;
  const focusCommand = session.commands.find(command => command.range);
  const range = session.annotation?.range ?? focusCommand?.range;
  const focusFileId = session.annotation ? undefined : focusCommand?.fileId;
  const focusFile = session.workspace?.files.find(file => file.id === focusFileId);
  const title = session.annotation?.title ?? session.title;
  const summary = session.annotation?.message ?? session.message;
  const replayable = session.presentationProgram?.operations.some(operation => operation.type !== 'MATERIALIZE');
  const finish = canFinishLesson(session);
  const practiceNext = presentation === total && !!session.practice;
  const disabled = busy || !ready;

  return <aside className="lesson-presentation-guide" aria-label="Guia visual da aula">
    <button type="button" className="lesson-guide-toggle" aria-expanded={expanded} aria-controls={bodyId}
      onClick={() => setExpanded(value => !value)}>
      <Play size={14} aria-hidden="true" />
      <span>Guia visual</span>
      <small>Etapa {session.currentStep + 1} de {session.totalSteps}</small>
      <ChevronDown size={14} aria-hidden="true" />
    </button>
    <div id={bodyId} className="lesson-guide-body" hidden={!expanded}>
      <div className="lesson-guide-note">
        <div className="lesson-guide-note-title">
          <h2>{parseInline(title)}</h2>
          {total > 1 && <span>Exemplo {presentation} de {total}</span>}
          {!ready && !busy && <span role="status">Digitando o exemplo…</span>}
        </div>
        {session.presentationGuide?.length
          ? <ol>{session.presentationGuide.map((instruction, index) => <li key={index}>{parseInline(instruction)}</li>)}</ol>
          : summary && <p>{parseInline(summary)}</p>}
      </div>
      <div className="lesson-guide-actions">
        {range && <button type="button" className="quiet-action" disabled={disabled}
          title={focusFile ? 'Ver trecho em ' + focusFile.name : undefined} onClick={() => onFocus(range, focusFileId)}>
          <LocateFixed size={14} aria-hidden="true" />Ver trecho
        </button>}
        {replayable && <button type="button" className="quiet-action" disabled={disabled} onClick={onReplay}>
          <RotateCcw size={14} aria-hidden="true" />Rever digitação
        </button>}
        <div className="lesson-guide-navigation">
          <button type="button" className="quiet-action" aria-label="Exemplo anterior" title="Anterior"
            disabled={busy || !session.canPrevious} onClick={onPrevious}><ChevronLeft size={15} aria-hidden="true" /></button>
          <button type="button" className="primary-action" disabled={disabled || (!finish && !session.canNext)}
            onClick={finish ? onFinish : onNext}>
            {finish ? 'Concluir aula' : practiceNext ? 'Praticar' : 'Próximo'}<ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  </aside>;
}

export function LessonPracticeGuide({ steps, completedSteps }: { steps: string[]; completedSteps: number }) {
  return <section className="lesson-practice-guide" aria-label="Prática guiada">
    <header>
      <h2>Prática guiada</h2>
      <span role="status">{completedSteps} de {steps.length} passos</span>
    </header>
    <ol aria-label="Passos da prática">
      {steps.map((step, index) => {
        const complete = index < completedSteps;
        const current = index === completedSteps;
        return <li key={step} data-status={complete ? 'complete' : current ? 'current' : 'pending'}
          aria-current={current ? 'step' : undefined}>
          <span className="lesson-practice-guide-marker" aria-hidden="true">{complete ? <Check size={14} /> : index + 1}</span>
          <span>{complete && <span className="visually-hidden">Concluído. </span>}{parseInline(step)}</span>
        </li>;
      })}
    </ol>
  </section>;
}
