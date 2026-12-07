import { ArrowUpRight, BookOpen, Lightbulb } from 'lucide-react';
import type { ReactNode } from 'react';
import { CHALLENGE_DIFFICULTY_LABEL } from './catalog';
import { Markdown, parseInline } from '../learning/Markdown';
import { legacyStatementFor, validDocumentationReference } from './statement';
import type { Challenge } from './types';

type Props = {
  challenge: Challenge;
  testCases?: ReactNode;
  onOpenDocumentation(id: string): void;
};

export function ChallengeStatement({ challenge, testCases, onOpenDocumentation }: Props) {
  const legacy = legacyStatementFor(challenge);
  const content = challenge.statement;
  const metadata = challenge.metadata;
  const objective = (content?.objective ?? challenge.summary)?.trim();
  const instructions = (content?.instructions ?? legacy.instructions).trim();
  const rules = (content?.businessRules ?? legacy.businessRules).filter(item => item.trim());
  const examples = (content?.examples ?? legacy.examples).filter(example => example.input.trim() && example.output.trim());
  const constraints = (content?.constraints ?? legacy.constraints).filter(item => item.trim());
  const hints = (content?.hints ?? legacy.hints).filter(item => item.trim());
  const references = (metadata?.documentationReferences ?? []).flatMap(reference => validDocumentationReference(reference) ?? []);
  const difficulty = metadata?.difficulty;

  return <>
    {metadata && <div className="challenge-statement-badges" aria-label="Metadados do desafio">
      {difficulty && <span className={`challenge-difficulty is-${difficulty}`}>{CHALLENGE_DIFFICULTY_LABEL[difficulty]}</span>}
      {metadata.topic && <span className="challenge-topic">{metadata.topic}</span>}
      {metadata.estimatedMinutes && <span className="challenge-duration">{metadata.estimatedMinutes} min</span>}
    </div>}
    {(instructions || objective || content?.formula) && <section className="challenge-statement-section">
      <h3>O que implementar</h3>
      {instructions && <Markdown markdown={instructions} />}
      {objective && objective !== instructions && !content?.formula && <Markdown markdown={objective} />}
      {content?.formula && <pre className="challenge-formula"><code>{content.formula}</code></pre>}
    </section>}
    {rules.length > 0 && <section className="challenge-statement-section">
      <h3>Regras de negócio</h3>
      <ul>{rules.map((rule, index) => <li key={index}>{parseInline(rule)}</li>)}</ul>
    </section>}
    {examples.length > 0 && <section className="challenge-statement-section">
      <h3>{examples.length === 1 ? 'Exemplo' : 'Exemplos'}</h3>
      {examples.map((example, index) => <div className="challenge-example" key={index}>
        <div><span>Entrada</span><pre><code>{example.input}</code></pre></div>
        <div><span>Saída esperada</span><pre><code>{example.output}</code></pre></div>
      </div>)}
    </section>}
    {testCases}
    {hints.length > 0 && <aside className="challenge-hints" aria-label="Dicas">
      <Lightbulb size={14} aria-hidden />
      <div>
        <h3>{hints.length === 1 ? 'Dica' : 'Dicas'}</h3>
        {hints.length === 1 ? <p>{parseInline(hints[0])}</p>
          : <ul>{hints.map((hint, index) => <li key={index}>{parseInline(hint)}</li>)}</ul>}
      </div>
    </aside>}
    {references.length > 0 && <div className="challenge-documentation" aria-label="Documentação relacionada">
      {references.map(reference => <button key={reference.id} type="button" className="challenge-documentation-link"
        onClick={() => onOpenDocumentation(reference.id)} title={reference.relevance}>
        <BookOpen size={12} aria-hidden />
        <span>Documentação relacionada · {reference.title}</span>
        <ArrowUpRight size={12} aria-hidden />
      </button>)}
    </div>}
    {constraints.length > 0 && <details className="challenge-constraints">
      <summary>Restrições e casos-limite</summary>
      <ul>{constraints.map((item, index) => <li key={index}>{parseInline(item)}</li>)}</ul>
    </details>}
  </>;
}
