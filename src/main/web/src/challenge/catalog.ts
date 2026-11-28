
export type ChallengeDifficulty = 'easy' | 'medium' | 'hard';

export type ChallengeTrackId =
  | 'java-fundamentals'
  | 'algorithms-data-structures'
  | 'object-oriented-programming'
  | 'advanced-java'
  | 'testing-quality'
  | 'web-apis'
  | 'spring-boot'
  | 'data-persistence'
  | 'architecture-production';

export type ChallengeTopic = {
  id: string;
  title: string;
  description: string;
};

export type ChallengeTrack = {
  id: ChallengeTrackId;
  title: string;
  description: string;
  icon: string;
  topics: ChallengeTopic[];
};

export type ChallengeCatalogItem = {
  id: string;
  title: string;
  summary: string;
  tags: string[];
  difficulty: ChallengeDifficulty;
  estimatedMinutes: number;
  started: boolean;
  solved: boolean;
  trackId: ChallengeTrackId;
  topicId: string;
  documentationReferences: Array<{ id: string; title: string; relevance: string }>;
};

export const CHALLENGE_DIFFICULTY_LABEL: Record<ChallengeDifficulty, string> = {
  easy: 'Fácil',
  medium: 'Médio',
  hard: 'Difícil'
};

export type ChallengeCatalog = {
  tracks: ChallengeTrack[];
  challenges: Array<Omit<ChallengeCatalogItem, 'started' | 'solved'>>;
  started: string[];
  completed: string[];
};
