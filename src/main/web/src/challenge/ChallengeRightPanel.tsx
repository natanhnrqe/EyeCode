import { ChevronDown, ChevronRight, Circle, CircleCheck, CircleMinus, CircleX, LoaderCircle, Play } from 'lucide-react';
import { parseInline } from '../learning/Markdown';
import { panelIdFor, tabIdFor, useAriaTabs } from '../workspace/ariaTabs';
import { ChallengeStatement } from './ChallengeStatement';
import type { ChallengeController, ChallengeTab, TestResult } from './types';

type Props = {
  controller: ChallengeController;
  onCollapse(): void;
  onRun(): void;
  runBlocked: boolean;
  onOpenDocumentation(id: string): void;
};

const TAB_LIST_ID = 'challenge-panel-tabs';
const TAB_IDS: ChallengeTab[] = ['statement', 'tests'];

export function ChallengeRightPanel({ controller, onCollapse, onRun, runBlocked, onOpenDocumentation }: Props) {
  const { challenge, activeTab, error, operation, run, selectTab, summary, tests } = controller;
  const steps = tests.filter(test => test.instruction);
  const validationError = error || run?.errorMessage;
  const runDisabled = runBlocked || !!operation || !tests.length;
  const tabs = useAriaTabs<ChallengeTab>({
    listId: TAB_LIST_ID,
    label: 'Seções do desafio',
    tabIds: TAB_IDS,
    activeId: activeTab,
    onSelect: selectTab
  });

  return <aside className="challenge-panel" aria-label="Painel do desafio" data-pane-id="lesson">
    <header className="challenge-tabs" data-dock-handle>
      <nav {...tabs.tabListProps}>
        <button type="button" {...tabs.tabProps('statement')}
          className={`challenge-tab${activeTab === 'statement' ? ' is-active' : ''}`} onClick={() => selectTab('statement')}>
          Enunciado
        </button>
        <button type="button" {...tabs.tabProps('tests')}
          className={`challenge-tab${activeTab === 'tests' ? ' is-active' : ''}`} onClick={() => selectTab('tests')}>
          Testes <span className="challenge-badge">{summary.total}</span>
        </button>
      </nav>
      <button type="button" className="challenge-collapse-button" onClick={onCollapse}
        aria-label="Recolher painel do desafio" title="Recolher painel do desafio">
        <ChevronRight size={14} aria-hidden />
      </button>
    </header>

    <div className="challenge-statement challenge-panel-scroll" role="tabpanel"
      id={panelIdFor(TAB_LIST_ID, 'statement')} aria-labelledby={tabIdFor(TAB_LIST_ID, 'statement')}
      hidden={activeTab !== 'statement'}>
      <h2 className="challenge-statement-meta">{challenge.title}</h2>
      <ChallengeStatement challenge={challenge} onOpenDocumentation={onOpenDocumentation}
        testCases={steps.length > 0 ? <section className="challenge-statement-section challenge-guided-steps" aria-label="Passos do desafio">
          <h3>Passos do desafio</h3>
          <div className="challenge-tests-toolbar">
            <button type="button" className="challenge-run-button" disabled={runDisabled} onClick={onRun}>
              <Play size={13} aria-hidden /> Conferir passos
            </button>
            <p className="challenge-summary" role="status">
              {steps.filter(step => step.status === 'success').length} de {steps.length} aprovados
            </p>
          </div>
          {validationError && <p className="challenge-test-error" role="alert">{validationError}</p>}
          <ol className="challenge-test-list">
            {steps.map((step, index) => <ChallengeTestRow key={step.id} test={step} stepNumber={index + 1} />)}
          </ol>
        </section> : tests.length > 0 && <details className="challenge-case-preview" open>
          <summary>
            <span>Casos de teste</span>
            <span className="challenge-case-count">{summary.passed} / {summary.total}</span>
            <ChevronDown size={12} aria-hidden />
          </summary>
          <ul>{tests.map(test => <li key={test.id} title={test.name}>
            <ChallengeTestStatus status={test.status} />
            <span>{test.input && test.expectedOutput ? `${test.input} → ${test.expectedOutput}` : test.name}</span>
          </li>)}</ul>
        </details>} />
    </div>

    <div className="challenge-tests challenge-panel-scroll" role="tabpanel"
      id={panelIdFor(TAB_LIST_ID, 'tests')} aria-labelledby={tabIdFor(TAB_LIST_ID, 'tests')}
      hidden={activeTab !== 'tests'}>
      <div className="challenge-tests-toolbar">
        <button type="button" className="challenge-run-button" disabled={runDisabled}
          onClick={onRun}>
          <Play size={13} aria-hidden />
          Executar testes
        </button>
        <p className="challenge-summary">{summary.passed} de {summary.total} aprovados</p>
      </div>
      {tests.length === 0 && <p className="challenge-summary">A suíte JUnit deste desafio ainda está em preparação.</p>}
      {validationError && <p className="challenge-test-error" role="alert">{validationError}</p>}
      <ul className="challenge-test-list">
        {tests.map(test => <ChallengeTestRow key={test.id} test={test} />)}
      </ul>
    </div>
  </aside>;
}

function ChallengeTestRow({ test, stepNumber }: { test: TestResult; stepNumber?: number }) {
  return <li className="challenge-test-row">
    <ChallengeTestStatus status={test.status} />
    <div className="challenge-test-copy">
      <span className="challenge-test-name">{stepNumber && stepNumber + '. '}{test.name}</span>
      {stepNumber && test.instruction && <p>{parseInline(test.instruction)}</p>}
      {test.input && test.expectedOutput && <code>{test.input} → {test.expectedOutput}</code>}
      {test.status === 'failure' && (test.errorMessage || test.stackTrace) && <details className="challenge-stacktrace">
        <summary>{test.errorMessage || 'Detalhes da falha'}</summary>
        {test.stackTrace && <pre>{test.stackTrace}</pre>}
      </details>}
    </div>
  </li>;
}

function ChallengeTestStatus({ status }: { status: TestResult['status'] }) {
  const { icon: Icon, label } = testStatuses[status];
  return <span className={`challenge-test-status is-${status}`} role="img" aria-label={label} title={label}>
    <Icon size={13} aria-hidden />
  </span>;
}

const testStatuses = {
  pending: { icon: Circle, label: 'Pendente' },
  running: { icon: LoaderCircle, label: 'Executando' },
  success: { icon: CircleCheck, label: 'Aprovado' },
  failure: { icon: CircleX, label: 'Falhou' },
  skipped: { icon: CircleMinus, label: 'Ignorado' }
};
