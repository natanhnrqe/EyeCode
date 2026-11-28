import { useEffect, useMemo, useState } from 'react';
import type React from 'react';
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  Boxes,
  Braces,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  FileCode,
  Files,
  FlaskConical,
  FolderCode,
  GraduationCap,
  Layers,
  ListFilter,
  Plus,
  Repeat2,
  Search,
  TextCursorInput,
  Thermometer,
  Trophy,
  Workflow
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { bridge } from '../bridge/EyeCodeBridge';
import { AppBackdrop } from '../workspace/AppBackdrop';
import { EyeCodeIcon } from '../workspace/EyeCodeIcon';
import { TopToolbar } from '../workspace/TopToolbar';
import type { RunState, WorkspaceSnapshot } from '../workspace/protocol';
import { CHALLENGE_DIFFICULTY_LABEL } from './catalog';
import type {
  ChallengeCatalog,
  ChallengeCatalogItem,
  ChallengeDifficulty,
  ChallengeTrack,
  ChallengeTrackId
} from './catalog';

type Props = {
  onBack(): void;
  onOpenChallenge(challengeId: string): void;
};

type DifficultyFilter = 'all' | ChallengeDifficulty;
type StatusFilter = 'all' | 'open' | 'solved';

const EMPTY_RUN_STATE: RunState = {
  running: false,
  phase: 'IDLE',
  finished: false,
  exitCode: null,
  stopped: false,
  rerunAvailable: false,
  configurations: [],
  selectedConfigurationId: ''
};

const TOPIC_ICONS: Record<string, LucideIcon> = {
  'types-variables': Thermometer,
  'conditionals-loops': Repeat2,
  methods: Braces,
  'strings-validation': TextCursorInput,
  'search-sorting': ListFilter,
  'arrays-collections': ListFilter,
  'strings-maps': TextCursorInput,
  'two-pointers-window': ListFilter,
  'recursion-dp': Repeat2,
  graphs: Workflow,
  'classes-objects': Boxes,
  'interfaces-inheritance': Layers,
  'composition-design': Boxes,
  generics: Layers,
  'streams-lambdas': Workflow,
  optional: FileCode,
  'concurrency-jvm': Workflow,
  reflection: FileCode,
  junit: FlaskConical,
  mocks: FlaskConical,
  'edge-cases': FlaskConical,
  refactoring: FileCode,
  'http-rest': FolderCode,
  'json-validation': FileCode,
  'service-integration': Workflow,
  'dependency-injection': Boxes,
  'controllers-services': Layers,
  'configuration-validation': FileCode,
  'error-handling': FlaskConical,
  'sql-jdbc': FolderCode,
  'jpa-hibernate': Boxes,
  relationships: Layers,
  'transactions-migrations': Workflow,
  'design-patterns': Layers,
  security: FileCode,
  'logging-observability': Workflow,
  'cache-production': Boxes
};

const DIFFICULTY_OPTIONS: ReadonlyArray<{
  value: DifficultyFilter;
  label: string;
}> = [
  { value: 'all', label: 'Dificuldade: todas' },
  { value: 'easy', label: 'Dificuldade: fácil' },
  { value: 'medium', label: 'Dificuldade: médio' },
  { value: 'hard', label: 'Dificuldade: difícil' }
];

const STATUS_OPTIONS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'Status: todos' },
  { value: 'open', label: 'Status: pendentes' },
  { value: 'solved', label: 'Status: concluídos' }
];

export function ChallengeLobby(props: Props): React.ReactElement {
  const [catalog, setCatalog] = useState<ChallengeCatalog>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError('');
    void bridge.request<ChallengeCatalog>('challenges', 'catalog', {})
      .then(result => {
        if (result.tracks.length === 0) throw new Error('Nenhuma trilha foi encontrada.');
        if (!cancelled) setCatalog(result);
      })
      .catch(reason => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Não foi possível carregar os desafios.');
      });
    return () => { cancelled = true; };
  }, [attempt]);

  if (catalog) return <ChallengeLobbyContent {...props} catalog={catalog} />;
  return <main className="challenge-arena-gate" aria-busy={!error}>
    {!error && <span className="challenge-spinner" aria-hidden="true" />}
    <p role={error ? 'alert' : undefined}>{error || 'Carregando os desafios...'}</p>
    {error && <button type="button" className="quiet-action" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</button>}
    <button type="button" className="quiet-action" onClick={props.onBack}>Voltar</button>
  </main>;
}

function ChallengeLobbyContent({
  onBack,
  onOpenChallenge,
  catalog
}: Props & { catalog: ChallengeCatalog }): React.ReactElement {
  const [activeTrackId, setActiveTrackId] =
    useState<ChallengeTrackId>('java-fundamentals');
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>({
    recentProjects: []
  });
  const [runState, setRunState] = useState<RunState>(EMPTY_RUN_STATE);
  const tracks = catalog.tracks;
  const challenges = useMemo<ChallengeCatalogItem[]>(() => {
    const started = new Set(catalog.started);
    const completed = new Set(catalog.completed);
    return catalog.challenges.map(challenge => ({
      ...challenge, started: started.has(challenge.id), solved: completed.has(challenge.id)
    }));
  }, [catalog]);

  useEffect(() => {
    let cancelled = false;
    void bridge
      .request<WorkspaceSnapshot>('workspace', 'snapshot', {})
      .then(snapshot => {
        if (!cancelled) setWorkspace(snapshot);
      })
      .catch(() => undefined);
    void bridge
      .request<RunState>('run', 'state', {})
      .then(state => {
        if (!cancelled) setRunState(state);
      })
      .catch(() => undefined);
    const unsubscribe = bridge.subscribe(event => {
      if (event.channel === 'run' && event.name === 'state') {
        setRunState(event.payload as RunState);
      }
      if (event.channel === 'workspace' && event.name === 'changed') {
        setWorkspace(event.payload as WorkspaceSnapshot);
      }
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const countsByTrack = useMemo(() => {
    const counts = new Map<ChallengeTrackId, { total: number; solved: number }>();
    tracks.forEach(track =>
      counts.set(track.id, { total: 0, solved: 0 })
    );
    challenges.forEach(challenge => {
      const entry = counts.get(challenge.trackId);
      if (!entry) return;
      entry.total += 1;
      if (challenge.solved) entry.solved += 1;
    });
    return counts;
  }, [challenges, tracks]);

  const solvedTotal = challenges.filter(
    challenge => challenge.solved
  ).length;

  const activeTrackIndex = tracks.findIndex(
    track => track.id === activeTrackId
  );
  const activeTrack =
    tracks[activeTrackIndex] ?? tracks[0];
  const activeCounts = countsByTrack.get(activeTrack.id) ?? {
    total: 0,
    solved: 0
  };

  const trackChallenges = challenges.filter(
    challenge => challenge.trackId === activeTrack.id
  );

  const nextChallenge = trackChallenges.find(challenge => !challenge.solved);

  const normalizedQuery = query.trim().toLowerCase();
  const visibleChallenges = trackChallenges.filter(challenge => {
    if (difficulty !== 'all' && challenge.difficulty !== difficulty) {
      return false;
    }
    if (status === 'solved' && !challenge.solved) return false;
    if (status === 'open' && challenge.solved) return false;
    if (!normalizedQuery) return true;
    const topic = activeTrack.topics.find(
      item => item.id === challenge.topicId
    );
    return [
      challenge.title,
      challenge.summary,
      topic?.title ?? '',
      ...challenge.tags
    ]
      .join(' ')
      .toLowerCase()
      .includes(normalizedQuery);
  });

  const filtersActive =
    normalizedQuery !== '' || difficulty !== 'all' || status !== 'all';

  const openRecentProject = (path: string) => {
    void bridge
      .request(
        'workspace',
        'openProject',
        { path },
        { timeoutMs: null }
      )
      .then(() => onBack(), () => undefined);
  };

  const removeRecentProject = (path: string) => {
    void bridge
      .request<WorkspaceSnapshot>('workspace', 'removeRecent', { path })
      .then(snapshot => setWorkspace(snapshot), () => undefined);
  };

  const run = (name: 'run' | 'rerun' | 'stop') => {
    void bridge.request('run', name, {}).catch(() => undefined);
  };

  const selectConfiguration = (id: string) => {
    void bridge
      .request('run', 'selectConfiguration', { id })
      .catch(() => undefined);
  };

  const windowAction = (
    action: 'windowMinimize' | 'windowToggleMaximize' | 'windowClose'
  ) => {
    void bridge.request('native', action, {}).catch(() => undefined);
  };

  const openNext = () => {
    const target = nextChallenge ?? trackChallenges[0];
    if (target) onOpenChallenge(target.id);
  };

  return (
    <main className="app-shell challenge-lobby">
      <AppBackdrop />
      <TopToolbar
        projectName={workspace.project?.name}
        projectPath={workspace.project?.path}
        recentProjects={workspace.recentProjects}
        runState={runState}
        runAvailable={runState.configurations.length > 0}
        onNewProject={onBack}
        onOpenProject={onBack}
        onNewFile={onBack}
        onOpenRecentProject={openRecentProject}
        onRemoveRecentProject={removeRecentProject}
        onWelcome={onBack}
        onRun={() => run('run')}
        onRerun={() => run('rerun')}
        onStop={() => run('stop')}
        onSelectConfiguration={selectConfiguration}
        onOpenSearch={onBack}
        onOpenSettings={onBack}
        onWindowAction={windowAction}
      />

      <div className="shell-workspace challenge-lobby-workspace">
        <nav className="activity-bar challenge-rail" aria-label="Navegação">
          <button
            type="button"
            className="challenge-lobby-back"
            onClick={onBack}
            aria-label="Projeto"
          >
            <Files size={19} aria-hidden />
            <span className="activity-label">Projeto</span>
          </button>
          <button type="button" onClick={onBack} aria-label="Busca">
            <Search size={19} aria-hidden />
            <span className="activity-label">Busca</span>
          </button>
          <button type="button" onClick={onBack} aria-label="Docs">
            <BookOpen size={19} aria-hidden />
            <span className="activity-label">Docs</span>
          </button>
          <span className="challenge-rail-separator" aria-hidden="true" />
          <button type="button" onClick={onBack} aria-label="Aulas">
            <GraduationCap size={19} aria-hidden />
            <span className="activity-label">Aulas</span>
          </button>
          <button
            type="button"
            className="is-active"
            aria-label="Desafios"
            aria-current="page"
          >
            <Trophy size={19} aria-hidden />
            <span className="activity-label">Desafios</span>
          </button>
          <span className="challenge-rail-spacer" aria-hidden="true" />
          <button
            type="button"
            className="challenge-rail-action"
            onClick={onBack}
            aria-label="Buscar desafio"
            title="Buscar desafio"
          >
            <Search size={16} aria-hidden />
          </button>
        </nav>

        <section className="challenge-catalog" aria-labelledby="challenge-lobby-title">
          <header className="challenge-catalog-heading">
            <div className="challenge-catalog-heading-main">
              <div className="challenge-catalog-intro">
                <div className="challenge-catalog-title">
                  <h1 id="challenge-lobby-title">Desafios e trilhas</h1>
                  <span className="challenge-catalog-badge">
                    {challenges.length} desafios
                  </span>
                </div>
                <p>
                  Aprenda por trilhas, pratique conceitos e resolva problemas
                  reais em Java.
                </p>
              </div>
              <button
                type="button"
                className="challenge-catalog-create"
                onClick={onBack}
              >
                <Plus size={15} aria-hidden />
                Criar Projeto
              </button>
            </div>
          </header>

          <aside className="challenge-track-sidebar">
            <div className="challenge-track-sidebar-head">
              <h2>Trilhas de aprendizado</h2>
              <span>{tracks.length}</span>
            </div>
            <span
              className="challenge-track-sidebar-separator"
              aria-hidden="true"
            />

            <nav
              className="challenge-track-nav"
              aria-label="Trilhas de desafios"
            >
              {tracks.map(track => {
                const counts = countsByTrack.get(track.id) ?? {
                  total: 0,
                  solved: 0
                };
                const isActive = activeTrack.id === track.id;
                return (
                  <button
                    key={track.id}
                    type="button"
                    className={`challenge-track-nav-item${
                      isActive ? ' is-active' : ''
                    }`}
                    aria-pressed={isActive}
                    onClick={() => setActiveTrackId(track.id)}
                  >
                    <span className="challenge-track-icon" aria-hidden="true">
                      <EyeCodeIcon name={track.icon} />
                    </span>
                    <span className="challenge-track-nav-copy">
                      <span className="challenge-track-nav-title">
                        {track.title}
                      </span>
                      <span className="challenge-track-nav-subtitle">
                        {counts.total > 0
                          ? `${counts.total} desafio${
                              counts.total === 1 ? '' : 's'
                            }`
                          : 'Em breve'}
                      </span>
                    </span>
                    <span className="challenge-track-nav-progress">
                      {counts.total > 0
                        ? `${counts.solved}/${counts.total}`
                        : '—'}
                    </span>
                  </button>
                );
              })}
            </nav>

            <span
              className="challenge-track-sidebar-separator is-progress"
              aria-hidden="true"
            />

            <div className="challenge-track-overall">
              <div className="challenge-track-overall-head">
                <strong>Seu progresso</strong>
                <span>
                  {solvedTotal} / {challenges.length}
                </span>
              </div>
              <div
                className="challenge-progress-bar"
                role="progressbar"
                aria-label="Progresso no catálogo de desafios"
                aria-valuemin={0}
                aria-valuemax={challenges.length}
                aria-valuenow={solvedTotal}
              >
                <span
                  style={{
                    width: `${
                      (solvedTotal / challenges.length) * 100
                    }%`
                  }}
                />
              </div>
              <p>Um desafio de cada vez.</p>
            </div>
          </aside>

          <div className="challenge-catalog-body">
            <section
              className="challenge-catalog-main"
              aria-label={`Trilha ${activeTrack.title}`}
            >
              <div className="challenge-catalog-toolbar">
                <label className="challenge-search">
                  <Search size={14} aria-hidden />
                  <input
                    type="search"
                    value={query}
                    onChange={event => setQuery(event.target.value)}
                    placeholder={`Buscar entre ${challenges.length} desafios...`}
                    aria-label="Buscar desafios"
                  />
                </label>

                <label className="challenge-filter">
                  <span className="challenge-filter-value" aria-hidden="true">
                    {
                      DIFFICULTY_OPTIONS.find(
                        option => option.value === difficulty
                      )?.label
                    }
                  </span>
                  <select
                    value={difficulty}
                    onChange={event =>
                      setDifficulty(event.target.value as DifficultyFilter)
                    }
                    aria-label="Filtrar por dificuldade"
                  >
                    {DIFFICULTY_OPTIONS.map(option => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={12} aria-hidden />
                </label>

                <label className="challenge-filter">
                  <span className="challenge-filter-value" aria-hidden="true">
                    {
                      STATUS_OPTIONS.find(option => option.value === status)
                        ?.label
                    }
                  </span>
                  <select
                    value={status}
                    onChange={event =>
                      setStatus(event.target.value as StatusFilter)
                    }
                    aria-label="Filtrar por status"
                  >
                    {STATUS_OPTIONS.map(option => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={12} aria-hidden />
                </label>
              </div>

              <header className="challenge-track-heading">
                <div className="challenge-track-heading-copy">
                  <h2>{activeTrack.title}</h2>
                  <p>{activeTrack.description}</p>
                </div>
                <div className="challenge-track-completion">
                  <span>
                    {activeCounts.solved} de {activeCounts.total} concluídos
                  </span>
                  <div
                    className="challenge-progress-bar"
                    role="progressbar"
                    aria-label={`Progresso na trilha ${activeTrack.title}`}
                    aria-valuemin={0}
                    aria-valuemax={activeCounts.total}
                    aria-valuenow={activeCounts.solved}
                  >
                    <span
                      style={{
                        width: `${
                          activeCounts.total > 0
                            ? (activeCounts.solved / activeCounts.total) * 100
                            : 0
                        }%`
                      }}
                    />
                  </div>
                </div>
              </header>

              <div className="challenge-catalog-grid">
                {visibleChallenges.map(challenge => (
                  <ChallengeCard
                    key={challenge.id}
                    challenge={challenge}
                    track={activeTrack}
                    next={challenge.id === nextChallenge?.id}
                    onOpen={() => onOpenChallenge(challenge.id)}
                  />
                ))}

                {visibleChallenges.length === 0 &&
                  (filtersActive && trackChallenges.length > 0 ? (
                    <div className="challenge-catalog-empty">
                      <Search size={20} aria-hidden />
                      <h3>Nenhum desafio encontrado</h3>
                      <p>Ajuste a busca ou os filtros para ver outros desafios.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setQuery('');
                          setDifficulty('all');
                          setStatus('all');
                        }}
                      >
                        Limpar filtros
                      </button>
                    </div>
                  ) : (
                    <div className="challenge-catalog-empty">
                      <Trophy size={20} aria-hidden />
                      <h3>Esta trilha está sendo preparada</h3>
                      <p>
                        Os desafios desta área ainda não estão disponíveis. Estes
                        são os tópicos que organizarão a trilha.
                      </p>
                      <ul className="challenge-roadmap">
                        {activeTrack.topics.map(topic => (
                          <li key={topic.id}>
                            <span className="challenge-roadmap-dot" aria-hidden="true" />
                            <div>
                              <strong>{topic.title}</strong>
                              <p>{topic.description}</p>
                            </div>
                            <span className="challenge-roadmap-status">Em breve</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
              </div>

              {trackChallenges.length > 0 && (
                <button
                  type="button"
                  className="challenge-catalog-next"
                  onClick={openNext}
                >
                  <span className="challenge-catalog-next-label">
                    <Braces size={14} aria-hidden />
                    {nextChallenge
                      ? `Próximo na trilha: ${nextChallenge.title}`
                      : `Trilha concluída: ${activeTrack.title}`}
                  </span>
                  <span className="challenge-catalog-next-action">
                    Ver os {trackChallenges.length} desafios
                    <ChevronRight size={12} aria-hidden />
                  </span>
                </button>
              )}
            </section>
          </div>
        </section>
      </div>

      <footer className="status-bar challenge-status">
        <nav className="challenge-status-breadcrumb" aria-label="Trilha de navegação">
          <EyeCodeIcon name="learn" />
          <span>Aprender</span>
          <ChevronRight size={11} aria-hidden />
          <strong>Desafios</strong>
        </nav>
        <span className="challenge-status-info">
          {Math.max(activeCounts.total - activeCounts.solved, 0)} de{' '}
          {activeCounts.total} nesta trilha · {challenges.length} desafios
          no catálogo
        </span>
        <span className="challenge-status-hint">
          Explore mais trilhas abaixo
          <ArrowDown size={12} aria-hidden />
        </span>
      </footer>
    </main>
  );
}

function ChallengeCard({
  challenge,
  track,
  next,
  onOpen
}: {
  challenge: ChallengeCatalogItem;
  track: ChallengeTrack;
  next: boolean;
  onOpen(): void;
}): React.ReactElement {
  const topic = track.topics.find(item => item.id === challenge.topicId);
  const Icon = TOPIC_ICONS[challenge.topicId] ?? FileCode;
  const state = challenge.solved ? 'solved' : challenge.started ? 'continue' : 'start';
  const stateLabel =
    state === 'solved' ? 'Concluído' : state === 'continue' ? 'Continuar' : 'Começar';

  return (
    <button
      type="button"
      className={`challenge-card difficulty-${challenge.difficulty}${
        state === 'continue' ? ' is-next' : ''
      }`}
      onClick={onOpen}
      aria-label={`Abrir desafio: ${challenge.title}`}
    >
      <span className="challenge-card-summary">
        <span className="challenge-card-icon" aria-hidden="true">
          <Icon size={19} />
        </span>
        <span className="challenge-card-copy">
          <span className="challenge-card-title">{challenge.title}</span>
          <span className="challenge-card-description">{challenge.summary}</span>
        </span>
      </span>

      <span className="challenge-card-meta">
        <span className="challenge-card-meta-row">
          <span className="challenge-card-topic">{topic?.title ?? ''}</span>
          <span className={`challenge-card-difficulty difficulty-${challenge.difficulty}`}>
            {CHALLENGE_DIFFICULTY_LABEL[challenge.difficulty]}
          </span>
        </span>
        <span className="challenge-card-meta-row">
          <span className="challenge-card-duration">
            <Clock3 size={11} aria-hidden />
            {challenge.estimatedMinutes} min
          </span>
          <span className={`challenge-card-state is-${state}`}>
            {stateLabel}
            {state === 'solved' ? (
              <Check size={12} aria-hidden />
            ) : (
              <ArrowRight size={12} aria-hidden />
            )}
          </span>
        </span>
      </span>
    </button>
  );
}
