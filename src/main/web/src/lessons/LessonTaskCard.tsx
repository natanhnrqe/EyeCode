import { useEffect, useState } from 'react';
import { parseInline } from '../learning/Markdown';
import { LessonPracticeInstruction } from './LessonPanel';
import type { LessonSession, PracticeVerificationResult } from './protocol';

type Props = { session: LessonSession; verification: PracticeVerificationResult | null; verifying: boolean; onVerify(): void };

export function LessonTaskCard({ session, verification, verifying, onVerify }: Props) {
  const [open, setOpen] = useState(true);
  const practice = session.practice;

  useEffect(() => setOpen(true), [session.sessionId, session.currentStep, practice?.id]);

  if (session.phase !== 'PRACTICE' || !practice) return null;
  if (!open) return <button type="button" className="lesson-task-reopen" onClick={() => setOpen(true)}>Tarefa</button>;

  return <aside className="lesson-task-card" aria-label="Sua tarefa">
    <header><span>Sua tarefa</span><button type="button" className="lesson-task-close" onClick={() => setOpen(false)} aria-label="Ocultar tarefa">×</button></header>
    <LessonPracticeInstruction practice={practice} className="lesson-task-instruction" />
    {verification && <section className="lesson-task-feedback"><strong>{verification.status === 'SUCCESS' ? 'Correto' : 'Revise sua resposta'}</strong><p>{verification.status === 'WRONG_OUTPUT' ? verification.message : parseInline(verification.message)}</p></section>}
    <footer><button type="button" className="primary-action" onClick={onVerify} disabled={verifying}>{verifying ? 'Verificando...' : 'Verificar'}</button></footer>
  </aside>;
}
