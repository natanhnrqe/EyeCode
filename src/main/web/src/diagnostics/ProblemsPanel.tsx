import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, CircleAlert, CircleCheck } from 'lucide-react';
import { EyeCodeIcon } from '../workspace/EyeCodeIcon';
import { highlightLearningJavaSource } from '../learning/highlightJava';
import type { DiagnosticsViewState, WebDiagnostic } from './protocol';

type DocumentLabel = { uri: string; displayName: string };
export type Problem = WebDiagnostic & { uri: string; fileName: string; key: string };
type Props = {
  state: DiagnosticsViewState | null;
  documents: DocumentLabel[];
  onNavigate(uri: string, diagnostic: WebDiagnostic): void;
  learnMode?: boolean;
  selectedKey?: string | null;
  onSelectProblem?(problem: Problem): void;
  onUnderstand?(): void;
  onOpenRelated?(id: string): void;
};

const rank = (diagnostic: WebDiagnostic): number => diagnostic.severity === 'ERROR' ? 0
  : diagnostic.severity === 'WARNING' ? 1 : diagnostic.severity === 'INFO' ? 2 : 3;

export function toProblems(state: DiagnosticsViewState | null, documents: DocumentLabel[]): Problem[] {
  const names = new Map(documents.map(document => [document.uri, document.displayName]));
  return (state?.results ?? []).flatMap(result => result.diagnostics.map(diagnostic => {
    const key = `${result.uri}:${diagnostic.startLine}:${diagnostic.startColumn}:${diagnostic.endLine}:${diagnostic.endColumn}:${diagnostic.code}:${diagnostic.message}`;
    return { ...diagnostic, uri: result.uri, fileName: names.get(result.uri) ?? fileName(result.uri), key };
  })).sort((first, second) => rank(first) - rank(second) || first.fileName.localeCompare(second.fileName)
    || first.startLine - second.startLine || first.startColumn - second.startColumn);
}

export function ProblemsPanel({ state, documents, onNavigate, learnMode = false, selectedKey, onSelectProblem, onUnderstand, onOpenRelated }: Props) {
  const problems = toProblems(state, documents);
  if (!problems.length) return <div className="problems-empty">{learnMode
    ? <><CircleCheck size={19} aria-hidden="true" /><div><strong>Nenhum problema encontrado</strong><span>Os diagnósticos aparecem aqui enquanto você edita.</span></div></>
    : 'Nenhum problema detectado'}</div>;
  if (!learnMode) return <div className="problems-list" role="list">{problems.map(problem => <ProblemRow key={problem.key} problem={problem} onNavigate={onNavigate} />)}</div>;
  const selected = problems.find(problem => problem.key === selectedKey) ?? problems[0];
  const select = (problem: Problem) => { onSelectProblem?.(problem); onNavigate(problem.uri, problem); };
  return <LearnProblemsExperience problems={problems} selected={selected} onSelect={select} onUnderstand={onUnderstand} onOpenRelated={onOpenRelated} />;
}

function ProblemRow({ problem, onNavigate }: { problem: Problem; onNavigate(uri: string, diagnostic: WebDiagnostic): void }) {
  return <button type="button" className={`problem-entry severity-${problem.severity.toLowerCase()}`} onClick={() => onNavigate(problem.uri, problem)} role="listitem">
    <EyeCodeIcon name="problem" /><span className="problem-message">{problem.message}</span><span className="problem-file">{problem.fileName}</span><span className="problem-location">{problem.startLine}:{problem.startColumn}</span>
  </button>;
}

const severityLabel: Record<WebDiagnostic['severity'], string> = {
  ERROR: 'Erro', WARNING: 'Aviso', INFO: 'Informação', HINT: 'Dica'
};

function LearnProblemsExperience({ problems, selected, onSelect, onUnderstand, onOpenRelated }: {
  problems: Problem[];
  selected: Problem;
  onSelect(problem: Problem): void;
  onUnderstand?(): void;
  onOpenRelated?(id: string): void;
}) {
  const [exampleOpen, setExampleOpen] = useState(false);
  const detailRef = useRef<HTMLElement>(null);
  useEffect(() => {
    setExampleOpen(false);
    if (detailRef.current) detailRef.current.scrollTop = 0;
  }, [selected.key]);
  const education = selected.education;
  const title = education?.title || selected.message;
  const location = `${selected.fileName}:${selected.startLine}:${selected.startColumn}`;
  const patternHtml = useMemo(() => education?.pattern ? highlightLearningJavaSource(education.pattern) : '', [education?.pattern]);
  const correctedHtml = useMemo(() => education?.correctedPattern ? highlightLearningJavaSource(education.correctedPattern) : '', [education?.correctedPattern]);
  return <div className={`learn-problems-experience${problems.length === 1 ? ' is-single' : ''}`}>
    {problems.length > 1 && <nav className="learn-problem-selector" aria-label="Problemas encontrados">
      {problems.map(problem => {
        const current = problem.key === selected.key;
        const text = problem.education?.title || problem.message;
        return <button type="button" key={problem.key} className={current ? 'is-selected' : undefined}
          aria-current={current ? 'true' : undefined} title={text} onClick={() => onSelect(problem)}
          ref={current ? revealProblem : undefined}>
          <span className={`severity-dot severity-${problem.severity.toLowerCase()}`} aria-label={severityLabel[problem.severity]} />
          <span className="learn-problem-row-copy">
            <strong>{text}</strong>
            <small>{problem.fileName} · {problem.startLine}:{problem.startColumn}</small>
          </span>
        </button>;
      })}
    </nav>}
    <article ref={detailRef} className={`learn-problem-detail severity-${selected.severity.toLowerCase()}`} aria-labelledby="learn-problem-title">
      <header className="learn-problem-detail-meta">
        <span><CircleAlert size={14} aria-hidden="true" />{severityLabel[selected.severity]}</span>
        <button type="button" title="Ir para o código" aria-label={`Ir para ${location}`} onClick={() => onSelect(selected)}>
          {location}<ArrowUpRight size={14} aria-hidden="true" />
        </button>
      </header>
      <h2 id="learn-problem-title">{title}</h2>
      {education && <p>{education.explanation || education.summary}</p>}
      {(education && onUnderstand || education?.correctedPattern) && <div className="learn-problem-actions">
        {education && onUnderstand && <button type="button" onClick={onUnderstand}>Entender</button>}
        {education?.correctedPattern && <button type="button" aria-expanded={exampleOpen} onClick={() => setExampleOpen(open => !open)}>
          {exampleOpen ? 'Ocultar exemplo' : 'Ver exemplo parecido'}
        </button>}
      </div>}
      {(selected.sourceExcerpt || education?.pattern || exampleOpen && education?.correctedPattern) && <div className="learn-problem-comparison">
        {selected.sourceExcerpt && <figure>
          <figcaption>Trecho com o problema</figcaption>
          <SourceExcerpt excerpt={selected.sourceExcerpt} />
        </figure>}
        {education?.pattern && <figure>
          <figcaption>Padrão do diagnóstico</figcaption>
          <pre className="learn-problem-pattern"><code className="language-java" dangerouslySetInnerHTML={{ __html: patternHtml }} /></pre>
        </figure>}
        {exampleOpen && education?.correctedPattern && <figure className="learn-problem-correction">
          <figcaption>Exemplo corrigido</figcaption>
          <pre className="learn-problem-example"><code className="language-java" dangerouslySetInnerHTML={{ __html: correctedHtml }} /></pre>
        </figure>}
      </div>}
      {education?.tip && <aside className="learn-problem-tip"><strong>Dica</strong><span>{education.tip}</span></aside>}
      {!!education?.relatedContent.length && <section className="learn-problem-related">
        <h3>Conteúdo relacionado</h3>
        <ul>{education.relatedContent.map(item => <li key={item.id}>
          {onOpenRelated
            ? <button type="button" onClick={() => onOpenRelated(item.id)}><strong>{item.title}</strong><span>{item.description}</span><ArrowUpRight size={14} aria-hidden="true" /></button>
            : <><strong>{item.title}</strong><span>{item.description}</span></>}
        </li>)}</ul>
      </section>}
      {(education || selected.code) && <details className="learn-problem-technical">
        <summary>Detalhes técnicos</summary>
        <dl>
          {education && <div><dt>Mensagem</dt><dd>{selected.message}</dd></div>}
          {selected.code && <div><dt>Código</dt><dd>{selected.code}</dd></div>}
        </dl>
      </details>}
    </article>
  </div>;
}

function revealProblem(button: HTMLButtonElement | null): void {
  button?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

function SourceExcerpt({ excerpt }: { excerpt: NonNullable<WebDiagnostic['sourceExcerpt']> }) {
  const highlightedLines = useMemo(
    () => excerpt.lines.map(line => highlightLearningJavaSource(line.text)),
    [excerpt]);
  return <pre className="learn-problem-source" aria-label="Trecho do código com o problema">
    {excerpt.lines.map((line, index) => <span className={line.lineNumber === excerpt.pointerLine ? 'is-pointer-line' : ''} key={line.lineNumber}>
      <b>{String(line.lineNumber).padStart(3, ' ')}</b>{' '}<code className="language-java" dangerouslySetInnerHTML={{ __html: highlightedLines[index] }} />
      {line.lineNumber === excerpt.pointerLine && <i>{' '.repeat(Math.max(0, excerpt.pointerColumn + 3))}^</i>}
    </span>)}
  </pre>;
}

function fileName(uri: string): string {
  const path = decodeURIComponent(uri.split('/').pop() ?? uri);
  return path || uri;
}
