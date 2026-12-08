import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleHelp, Code2, Lightbulb, ListChecks } from 'lucide-react';
import type { LessonContentBlock, LessonDocumentationReference, LessonSession, PracticeVerificationResult } from './protocol';
import { LessonBlock, LessonBlocks, LessonPracticeInstruction } from './LessonPanel';
import { LessonPracticeGuide } from './LessonGuides';
import { Markdown, MarkdownLink, parseInline } from '../learning/Markdown';
import { DockPane } from '../workspace/DockPane';
import { panelIdFor, tabIdFor, useAriaTabs } from '../workspace/ariaTabs';
import { canFinishLesson } from './learnExplorerModel';

type LearningPanelTab = 'exercise' | 'concepts' | 'faq' | 'examples';
type Props = {
  session: LessonSession;
  lessonTitle?: string;
  busy?: boolean;
  verification: PracticeVerificationResult | null;
  completedGuideSteps?: number;
  verifying: boolean;
  onVerify(): void;
  onPrevious(): void;
  onNext(): void;
  onFinish(): void;
  hasDiagnostics: boolean;
  onShowProblems(): void;
  documentationReferences?: LessonDocumentationReference[];
  onOpenDocumentation?(id: string): void;
  category?: string;
  topic?: string;
};

const tabs = [
  { id: 'exercise', label: 'Exercício', icon: ListChecks },
  { id: 'concepts', label: 'Conceitos', icon: BookOpen },
  { id: 'faq', label: 'Dúvidas', icon: CircleHelp },
  { id: 'examples', label: 'Exemplos', icon: Code2 }
] as const;

const LEARNING_PANEL_LIST_ID = 'learning-panel';

export function LearningPanel({
  session, lessonTitle, busy = false, verification, completedGuideSteps = 0, verifying, onVerify, onPrevious, onNext, onFinish,
  hasDiagnostics, onShowProblems, documentationReferences, onOpenDocumentation, category, topic
}: Props) {
  const [activeTab, setActiveTab] = useState<LearningPanelTab>('exercise');
  const exercisePanelRef = useRef<HTMLDivElement>(null);
  const phaseClass = session.phase === 'PRESENTATION' ? ' is-presentation' : session.phase === 'PRACTICE' ? ' is-practice-active' : ' is-completed';
  const theory = session.kind === 'THEORY';
  const lessonClass = theory ? ' is-theory' : ` is-practice${phaseClass}${session.practiceCompleted ? ' is-practice-completed' : ''}`;
  const title = lessonTitle ?? session.title;
  const context = [category, topic].filter(Boolean).join(' · ');
  const practice = session.phase === 'PRACTICE' ? session.practice : undefined;
  const phase = theory ? 'Teoria' : session.phase === 'PRESENTATION' ? 'Apresentação' : session.practiceCompleted ? 'Prática verificada' : 'Prática';
  const awaitingVerification = !!practice && !session.practiceCompleted;
  const canFinish = canFinishLesson(session);
  const controlsDisabled = busy || verifying;
  const step = session.currentStep + 1;
  const stepKey = `${session.sessionId}:${session.currentStep}:${session.currentPresentation}:${practice?.id ?? ''}`;
  const hints = session.contentBlocks.filter(isLessonHint);
  const TitleIcon = theory ? BookOpen : Code2;

  useLayoutEffect(() => {
    if (exercisePanelRef.current) exercisePanelRef.current.scrollTop = 0;
  }, [stepKey]);

  const ariaTabs = useAriaTabs<LearningPanelTab>({
    listId: LEARNING_PANEL_LIST_ID,
    label: 'Recursos da aula',
    tabIds: tabs.map(tab => tab.id),
    activeId: activeTab,
    onSelect: setActiveTab
  });

  function verify() {
    setActiveTab('exercise');
    onVerify();
  }

  return <DockPane paneId="lesson" className={`learning-panel${lessonClass}`} label="Painel de aprendizagem"
    headerClassName="learning-panel-tabs" header={<>
      <div className="learning-panel-heading">
        <span className="learning-panel-mark"><TitleIcon size={18} aria-hidden="true" /></span>
        <div className="learning-panel-title">
          {context && <span className="exercise-category" title={context}>{context}</span>}
          <h1 title={title}>{title}</h1>
        </div>
        <span className={`learning-panel-phase${session.practiceCompleted ? ' is-complete' : ''}`}>
          {session.practiceCompleted && <Check size={12} aria-hidden="true" />}{phase}
        </span>
      </div>
      <div {...ariaTabs.tabListProps}>
        {tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" {...ariaTabs.tabProps(id)}
          className={activeTab === id ? 'is-active' : ''} onClick={() => setActiveTab(id)}>
          <Icon size={14} aria-hidden="true" /><span>{id === 'exercise' && theory ? 'Aula' : label}</span>
        </button>)}
      </div>
    </>} bodyClassName="learning-panel-content" footerClassName="learning-panel-actions" footer={<>
      <div className="learning-panel-progress">
        <span>Etapa {step} de {session.totalSteps}</span>
        <progress value={step} max={session.totalSteps} aria-label="Posição na aula" />
      </div>
      <div className="learning-panel-navigation">
        <button type="button" onClick={onPrevious} disabled={controlsDisabled || !session.canPrevious} aria-label="Anterior" title="Anterior">
          <ChevronLeft size={15} aria-hidden="true" /><span>Anterior</span>
        </button>
        {awaitingVerification ? <button type="button" className="primary-action" onClick={verify} disabled={controlsDisabled}>
          {verifying ? 'Verificando…' : practice.checksOutput ? 'Conferir saída' : 'Verificar resposta'}
        </button> : <button type="button" className="primary-action" onClick={canFinish ? onFinish : onNext}
          disabled={controlsDisabled || (!canFinish && !session.canNext)}>
          {canFinish ? 'Concluir aula' : 'Próximo'}
          <ChevronRight size={15} aria-hidden="true" />
        </button>}
      </div>
    </>}>
    <div ref={exercisePanelRef} role="tabpanel" id={panelIdFor(LEARNING_PANEL_LIST_ID, 'exercise')}
      aria-labelledby={tabIdFor(LEARNING_PANEL_LIST_ID, 'exercise')} hidden={activeTab !== 'exercise'}>
      <ExerciseTab key={stepKey} session={session} hints={hints} verification={verification}
        completedGuideSteps={completedGuideSteps} showTitle={session.title !== title}
        onShowQuestions={() => setActiveTab('faq')} />
    </div>
    {activeTab === 'concepts' && <div key={`concepts:${stepKey}`} role="tabpanel" id={panelIdFor(LEARNING_PANEL_LIST_ID, 'concepts')}
      aria-labelledby={tabIdFor(LEARNING_PANEL_LIST_ID, 'concepts')}>
      <ConceptsTab blocks={session.contentBlocks} documentationReferences={documentationReferences} onOpenDocumentation={onOpenDocumentation} />
    </div>}
    {activeTab === 'faq' && <div key={`faq:${stepKey}`} role="tabpanel" id={panelIdFor(LEARNING_PANEL_LIST_ID, 'faq')}
      aria-labelledby={tabIdFor(LEARNING_PANEL_LIST_ID, 'faq')}>
      <QuestionsTab practice={practice} hints={hints} hasDiagnostics={hasDiagnostics} onShowProblems={onShowProblems}
        onShowConcepts={() => setActiveTab('concepts')} />
    </div>}
    {activeTab === 'examples' && <div key={`examples:${stepKey}`} role="tabpanel" id={panelIdFor(LEARNING_PANEL_LIST_ID, 'examples')}
      aria-labelledby={tabIdFor(LEARNING_PANEL_LIST_ID, 'examples')}><ExamplesTab blocks={session.contentBlocks} /></div>}
  </DockPane>;
}

function isLessonHint(block: LessonContentBlock): boolean {
  return block.type === 'CALLOUT' && block.title?.trim().toLocaleLowerCase() === 'dica';
}

function ExerciseTab({ session, hints, verification, completedGuideSteps, showTitle, onShowQuestions }: Pick<Props, 'session' | 'verification'> & {
  hints: LessonContentBlock[];
  completedGuideSteps: number;
  showTitle: boolean;
  onShowQuestions(): void;
}) {
  const practice = session.phase === 'PRACTICE' ? session.practice : undefined;
  const [revealedHints, setRevealedHints] = useState(0);
  const completed = session.practiceCompleted;
  return <article className="learning-tab exercise-tab">
    {(showTitle || session.message) && <header className="exercise-header">
      {showTitle && <h2>{parseInline(session.title)}</h2>}
      {session.message && <Markdown markdown={session.message} className="learning-tab-lead" />}
    </header>}
    {practice ? <>
      <section className="exercise-task">
        <h2><ListChecks size={16} aria-hidden="true" />Sua tarefa</h2>
        <LessonPracticeInstruction practice={practice} />
      </section>
      {!!practice.guideSteps?.length && <LessonPracticeGuide steps={practice.guideSteps}
        completedSteps={completed ? practice.guideSteps.length : completedGuideSteps} />}
      {(verification || completed) && <Feedback verification={verification} />}
      {!completed && <div className="exercise-help-actions">
        {revealedHints < hints.length && <button type="button" onClick={() => setRevealedHints(count => count + 1)}>
          <Lightbulb size={14} aria-hidden="true" />{revealedHints === 0 ? 'Pedir uma dica' : 'Próxima dica'}
        </button>}
        <button type="button" onClick={onShowQuestions}><CircleHelp size={14} aria-hidden="true" />Estou travado</button>
      </div>}
      {revealedHints > 0 && <section className="exercise-hints" aria-label="Dicas reveladas">
        <LessonBlocks blocks={hints.slice(0, revealedHints)} theory={false} />
      </section>}
    </> : <LessonBlocks blocks={session.contentBlocks} theory={session.kind === 'THEORY'} />}
  </article>;
}

function Feedback({ verification }: { verification: PracticeVerificationResult | null }) {
  const success = !verification || verification.status === 'SUCCESS';
  const Icon = success ? Check : CircleAlert;
  return <section className={`exercise-feedback${success ? ' is-success' : ''}`} role="status">
    <Icon size={17} aria-hidden="true" />
    <div>
      <strong>{success ? 'Etapa verificada' : 'Revise sua resposta'}</strong>
      {verification && <p>{verification.status === 'WRONG_OUTPUT' ? verification.message : parseInline(verification.message)}</p>}
    </div>
  </section>;
}

function ConceptsTab({ blocks, documentationReferences = [], onOpenDocumentation }:
  Pick<Props, 'documentationReferences' | 'onOpenDocumentation'> & { blocks: LessonContentBlock[] }) {
  const concepts = blocks.filter(block => block.type !== 'CODE' && !isLessonHint(block));
  const articles = onOpenDocumentation ? documentationReferences.filter(reference => reference.id !== undefined) : [];
  const sources = documentationReferences.filter(reference => reference.url !== undefined);
  if (!concepts.length && !articles.length && !sources.length) {
    return <EmptyTab title="Conceitos" message="Esta etapa ainda não tem conceitos separados." />;
  }
  return <article className="learning-tab concepts-tab">
    {concepts.length > 0 && <>
      <h2 className="lesson-resource-title">Conceitos da etapa</h2>
      <LessonBlocks blocks={concepts} theory={false} />
    </>}
    {articles.length > 0 && <section className="lesson-documentation">
      <h3>Documentação do EyeCode</h3>
      <ul>{articles.map(({ id, title }) => <li key={id}>
        <button type="button" onClick={() => onOpenDocumentation?.(id)}>
          <BookOpen size={14} aria-hidden="true" />{title}
        </button>
      </li>)}</ul>
    </section>}
    {sources.length > 0 && <section className="lesson-documentation">
      <h3>Referências externas</h3>
      <ul>{sources.map(({ url, title }) => <li key={url}>
        <MarkdownLink href={url}>{title}<ArrowUpRight size={14} aria-hidden="true" /></MarkdownLink>
      </li>)}</ul>
    </section>}
  </article>;
}

function QuestionsTab({ practice, hints, hasDiagnostics, onShowProblems, onShowConcepts }: Pick<Props, 'hasDiagnostics' | 'onShowProblems'> & {
  practice: LessonSession['practice'];
  hints: LessonContentBlock[];
  onShowConcepts(): void;
}) {
  if (!practice && !hints.length) return <EmptyTab title="Dúvidas" message="Esta etapa ainda não tem orientações adicionais." />;
  return <article className="learning-tab lesson-questions">
    <h2 className="lesson-resource-title">{practice ? 'Dúvidas da atividade' : 'Dicas da etapa'}</h2>
    {practice && <>
      <details>
        <summary>O que devo fazer?<ChevronDown size={14} aria-hidden="true" /></summary>
        <LessonPracticeInstruction practice={practice} />
      </details>
      <details>
        <summary>Por onde começo?<ChevronDown size={14} aria-hidden="true" /></summary>
        {hints.length ? <LessonBlocks blocks={hints} theory={false} /> : <>
          <p>Confira os conceitos desta etapa para começar pelo trecho mais simples da tarefa.</p>
          <button type="button" className="quiet-action" onClick={onShowConcepts}>Ver conceitos</button>
        </>}
      </details>
      <details>
        <summary>Meu código não funciona<ChevronDown size={14} aria-hidden="true" /></summary>
        <p>{hasDiagnostics ? 'Selecione um diagnóstico para localizar o problema no código.' : 'Execute seu código e compare a saída com o enunciado da tarefa.'}</p>
        {hasDiagnostics && <button type="button" className="quiet-action" onClick={onShowProblems}>Ver problemas</button>}
      </details>
    </>}
    {!practice && <LessonBlocks blocks={hints} theory={false} />}
  </article>;
}

function ExamplesTab({ blocks }: { blocks: LessonContentBlock[] }) {
  const examples = blocks.filter(block => block.type === 'CODE');
  return examples.length ? <article className="learning-tab examples-tab">
    <h2 className="lesson-resource-title">Exemplos da etapa</h2>
    <LessonBlocks blocks={examples} theory={false} />
  </article> : <EmptyTab title="Exemplos" message="Esta etapa ainda não tem exemplos de código separados." />;
}

function EmptyTab({ title, message }: { title: string; message: string }) {
  return <section className="learning-empty-state"><h2>{title}</h2><p>{message}</p></section>;
}
