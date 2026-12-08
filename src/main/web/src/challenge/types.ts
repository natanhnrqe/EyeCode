import type { ChallengeDifficulty } from './catalog';

export type TestStatus = 'pending' | 'running' | 'success' | 'failure' | 'skipped';

export type ChallengeTestCase = {
  id: string;
  name: string;
  input?: string;
  expectedOutput?: string;
  instruction?: string;
};

export type TestResult = ChallengeTestCase & {
  status: TestStatus;
  errorMessage?: string;
  stackTrace?: string;
};

export type Challenge = {
  id: string;
  title: string;
  summary?: string;
  descriptionMarkdown: string;
  statement?: ChallengeStatementContent;
  metadata?: ChallengeStatementMetadata;
};

export type ChallengeExample = { input: string; output: string; language?: string };

export type ChallengeDocumentationReference = {
  id: string;
  title: string;
  section?: string;
  relevance?: string;
};

export type ChallengeStatementContent = {
  objective?: string;
  instructions?: string;
  formula?: string;
  businessRules?: string[];
  examples?: ChallengeExample[];
  constraints?: string[];
  hints?: string[];
};

export type ChallengeStatementMetadata = {
  track?: string;
  topic?: string;
  difficulty?: ChallengeDifficulty;
  estimatedMinutes?: number;
  documentationReferences?: ChallengeDocumentationReference[];
};

export type ChallengeTab = 'statement' | 'tests';

export type ChallengeSummary = { passed: number; failed: number; skipped: number; total: number };

export type ChallengeWorkspaceData = {
  path: string;
  mainFilePath: string;
  fresh: boolean;
  challenge: Challenge;
  javaRelease: number;
  tests: ChallengeTestCase[];
};

export type ChallengeRun = {
  tests: TestResult[];
  message: string;
  errorMessage?: string;
  output: string;
  durationMillis: number;
  exitCode: number | null;
  stopped: boolean;
};

export type ChallengeController = {
  challenge: Challenge;
  tests: TestResult[];
  activeTab: ChallengeTab;
  operation: 'saving' | 'running' | 'stopping' | 'restoring' | null;
  run: ChallengeRun | null;
  error: string;
  summary: ChallengeSummary;
  selectTab(tab: ChallengeTab): void;
  submitChallenge(): Promise<void>;
  stopChallenge(): Promise<void>;
  restoreStarter(): Promise<void>;
};
