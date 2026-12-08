import './styles/index.css';
import { useEffect, useState } from 'react';
import { ChallengeArena } from './challenge/ChallengeArena';
import { ChallengeLobby } from './challenge/ChallengeLobby';
import type { LearnTopicNavigation } from './lessons/LearnWorkspace';
import { Workspace } from './workspace/Workspace';

type AppRoute =
  | { name: 'workspace'; learnTopic?: LearnTopicNavigation }
  | { name: 'challenge-lobby' }
  | { name: 'challenge-arena'; challengeId: string; returnTopic?: LearnTopicNavigation };

const ROUTE_STORAGE_KEY = 'eyecode.challenge.route';
const LESSON_PROGRESS_KEY = 'eyecode.learn.completed';

function readStoredRoute(): AppRoute {
  try {
    const raw = sessionStorage.getItem(ROUTE_STORAGE_KEY);
    if (!raw) return { name: 'workspace' };
    const parsed = JSON.parse(raw) as AppRoute;
    if (parsed.name === 'challenge-lobby') return parsed;
    if (parsed.name === 'challenge-arena' && typeof parsed.challengeId === 'string') {
      const topic = parsed.returnTopic;
      const returnTopic = topic?.screen === 'TOPIC' && typeof topic.categoryId === 'string' && typeof topic.topicId === 'string'
        ? topic : undefined;
      return { name: 'challenge-arena', challengeId: parsed.challengeId, returnTopic };
    }
  } catch {
  }
  return { name: 'workspace' };
}

function readCompletedLessons(): ReadonlySet<string> {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(LESSON_PROGRESS_KEY) ?? '[]');
    if (Array.isArray(ids)) return new Set(ids.filter(id => typeof id === 'string'));
  } catch {
  }
  return new Set();
}

export function App() {
  const [route, setRoute] = useState<AppRoute>(readStoredRoute);
  const [completedLessonIds, setCompletedLessonIds] = useState(readCompletedLessons);
  const onLessonCompleted = (id: string) => setCompletedLessonIds(ids => ids.has(id) ? ids : new Set(ids).add(id));
  const openChallenges = () => setRoute({ name: 'challenge-lobby' });

  useEffect(() => {
    if (route.name === 'workspace') sessionStorage.removeItem(ROUTE_STORAGE_KEY);
    else sessionStorage.setItem(ROUTE_STORAGE_KEY, JSON.stringify(route));
  }, [route]);

  useEffect(() => {
    sessionStorage.setItem(LESSON_PROGRESS_KEY, JSON.stringify([...completedLessonIds]));
  }, [completedLessonIds]);

  if (route.name === 'challenge-lobby') {
    return <ChallengeLobby
      onBack={() => setRoute({ name: 'workspace' })}
      onOpenChallenge={challengeId => setRoute({ name: 'challenge-arena', challengeId })} />;
  }
  if (route.name === 'challenge-arena') {
    const returnTopic = route.returnTopic;
    return <ChallengeArena key={route.challengeId} challengeId={route.challengeId}
      completedLessonIds={completedLessonIds} onLessonCompleted={onLessonCompleted} onOpenChallenges={openChallenges}
      backLabel={returnTopic ? 'Voltar ao tópico' : undefined}
      onBack={returnTopic ? () => setRoute({ name: 'workspace', learnTopic: returnTopic }) : openChallenges}
      onWelcome={() => setRoute({ name: 'workspace' })} />;
  }
  return <Workspace initialLearnTopic={route.learnTopic}
    completedLessonIds={completedLessonIds} onLessonCompleted={onLessonCompleted} onOpenChallenges={openChallenges}
    onOpenTopicChallenge={(challengeId, returnTopic) => setRoute({ name: 'challenge-arena', challengeId, returnTopic })} />;
}
