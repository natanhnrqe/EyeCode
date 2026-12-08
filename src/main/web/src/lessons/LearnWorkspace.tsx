import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCheck, ChevronRight, Clock3, Code2, Folder, FolderOpen, Layers, ListTree, LockKeyhole, Search, Trophy } from 'lucide-react';
import { EyeCodeIcon } from '../workspace/EyeCodeIcon';
import type { LearningCategory, LearningTopic, LessonDescriptor, LessonFile, LessonsCatalog } from './protocol';
import { availableLessons, buildLearnExplorer, filterLearnExplorer, findLessonLocation, learnExplorerTotals, learnLessonPath, nextAvailableLesson, withoutCompletedLessons, type LearnExplorerCategory, type LearnExplorerLesson, type LearnExplorerTopic } from './learnExplorerModel';

export type LearnNavigationState =
  | { screen: 'HOME' }
  | { screen: 'ROADMAP'; categoryId: string }
  | { screen: 'TOPIC'; categoryId: string; topicId: string }
  | { screen: 'LESSON' };

export type LearnTopicNavigation = Extract<LearnNavigationState, { screen: 'TOPIC' }>;

type LearnWorkspaceProps = {
  navigation: LearnNavigationState;
  catalog: LessonsCatalog | null;
  error: string;
  actionError: string;
  busy: boolean;
  completedLessonIds: ReadonlySet<string>;
  onRetry(): void;
  onHome(): void;
  onOpenRoadmap(categoryId: string): void;
  onOpenTopic(categoryId: string, topicId: string): void;
  onOpenLesson(lesson: LessonDescriptor, path: string[]): void;
  onOpenTopicChallenge?(challengeId: string, topic: LearnTopicNavigation): void;
};

export function LearnWorkspace({ navigation, catalog, error, actionError, busy, completedLessonIds, onRetry, onHome, onOpenRoadmap, onOpenTopic, onOpenLesson, onOpenTopicChallenge }: LearnWorkspaceProps) {
  if (error) return <main className="learn-navigation-page"><div className="shell-page-content learn-navigation-feedback">
    <p className="learn-navigation-error" role="alert">{error}</p><button type="button" className="quiet-action" onClick={onRetry}>Tentar novamente</button>
  </div></main>;
  if (!catalog) return <main className="learn-navigation-page"><div className="shell-page-content"><p className="learn-navigation-loading" role="status">Carregando aulas…</p></div></main>;
  if (navigation.screen === 'LESSON') return null;
  const categoryId = navigation.screen === 'HOME' ? null : navigation.categoryId;
  const topicId = navigation.screen === 'TOPIC' ? navigation.topicId : null;
  const category = categoryId ? catalog.categories.find(item => item.id === categoryId) : undefined;
  const topic = category && topicId ? category.topics.find(item => item.id === topicId) : undefined;
  return <main className={`learn-navigation-page ${learnPageClass(navigation)}`}>
    {navigation.screen === 'HOME' && <LearnHome catalog={catalog} onOpenRoadmap={onOpenRoadmap} />}
    {navigation.screen === 'ROADMAP' && (category
      ? <Roadmap category={category} onHome={onHome} onOpenTopic={onOpenTopic} />
      : <MissingPage onHome={onHome} />)}
    {navigation.screen === 'TOPIC' && (category
      ? topic
        ? <TopicPage category={category} topic={topic} completedLessonIds={completedLessonIds} actionError={actionError}
          busy={busy} onBack={() => onOpenRoadmap(category.id)} onOpenLesson={onOpenLesson}
          onOpenChallenge={onOpenTopicChallenge && (id => onOpenTopicChallenge(id, navigation))} />
        : <Roadmap category={category} onHome={onHome} onOpenTopic={onOpenTopic} />
      : <MissingPage onHome={onHome} />)}
  </main>;
}

export type LearnExplorerProps = {
  catalog: LessonsCatalog | null;
  activeTrackId?: string | null;
  selectedLessonId?: string | null;
  completedLessonIds?: ReadonlySet<string>;
  busy?: boolean;
  files?: LessonFile[];
  activeFileId?: string | null;
  onOpenFile?(fileId: string): void;
  onOpenLesson(lesson: LessonDescriptor, path: string[]): void;
};

export function LearnExplorer({ catalog, activeTrackId = null, selectedLessonId = null, completedLessonIds, busy = false, files = [], activeFileId = null, onOpenFile, onOpenLesson }: LearnExplorerProps) {
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(() => new Set());
  const [expandedTopics, setExpandedTopics] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState('');
  const [hideCompleted, setHideCompleted] = useState(false);

  useEffect(() => {
    if (!activeTrackId) return;
    setExpandedCategories(current => current.has(activeTrackId) ? current : new Set(current).add(activeTrackId));
  }, [activeTrackId]);

  const location = useMemo(() => catalog && selectedLessonId ? findLessonLocation(catalog, selectedLessonId) : null, [catalog, selectedLessonId]);
  useEffect(() => {
    if (!location) return;
    setExpandedCategories(current => current.has(location.categoryId) ? current : new Set(current).add(location.categoryId));
    setExpandedTopics(current => current.has(location.topicId) ? current : new Set(current).add(location.topicId));
  }, [location]);

  const model = useMemo(() => catalog ? buildLearnExplorer(catalog, { selectedLessonId, completedLessonIds }) : [], [catalog, selectedLessonId, completedLessonIds]);
  const filtered = useMemo(() => filterLearnExplorer(model, query), [model, query]);
  const visible = useMemo(() => hideCompleted ? withoutCompletedLessons(filtered) : filtered, [filtered, hideCompleted]);
  const totals = useMemo(() => learnExplorerTotals(model), [model]);
  const scope = useMemo(() => activeTrackId ? model.filter(entry => entry.category.id === activeTrackId) : model, [model, activeTrackId]);
  const scopeTotals = useMemo(() => learnExplorerTotals(scope), [scope]);
  const next = nextAvailableLesson(scope, selectedLessonId);
  const searching = query.trim().length > 0;
  const expandedIds = new Set([...expandedCategories, ...expandedTopics]);
  const trackIds = model.flatMap(entry => [entry.category.id, ...entry.topics.map(topic => topic.topic.id)]);
  const allExpanded = trackIds.length > 0 && trackIds.every(id => expandedIds.has(id));
  const progressPercent = scopeTotals.total ? Math.round((scopeTotals.completed / scopeTotals.total) * 100) : 0;
  const hasVisibleLessons = visible.some(entry => entry.topics.some(topic => topic.lessons.length > 0));
  const activeCategory = model.find(entry => entry.category.id === (location?.categoryId ?? activeTrackId));
  const activeTopic = activeCategory?.topics.find(entry => entry.topic.id === location?.topicId);
  const trail = [activeCategory?.category.title, activeTopic?.topic.title].filter(Boolean).join(' · ');

  function toggle(setter: (update: (current: Set<string>) => Set<string>) => void, id: string) {
    setter(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (allExpanded) {
      setExpandedCategories(new Set());
      setExpandedTopics(new Set());
      return;
    }
    setExpandedCategories(new Set(model.map(entry => entry.category.id)));
    setExpandedTopics(new Set(model.flatMap(entry => entry.topics.map(topic => topic.topic.id))));
  }

  return <section className="project-explorer learn-explorer" data-pane-id="explorer" aria-label="Navegação das aulas">
    <header className="learn-explorer-heading" data-dock-handle>
      <EyeCodeIcon name="learn" className="learn-explorer-mark" />
      <div className="learn-explorer-title">
        <h2>Aulas</h2>
        {trail && <p title={trail}>{trail}</p>}
      </div>
      <button type="button" className="learn-explorer-control" onClick={toggleAll} disabled={!model.length || searching}
        title={allExpanded ? 'Recolher trilhas' : 'Expandir trilhas'} aria-label={allExpanded ? 'Recolher trilhas' : 'Expandir trilhas'}>
        <ListTree size={16} aria-hidden="true" />
      </button>
    </header>
    <div className="learn-explorer-tools">
      <label className="learn-explorer-search">
        <Search size={15} aria-hidden="true" />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar aula ou conceito" aria-label="Buscar aula ou conceito" />
      </label>
      <button type="button" className={`learn-explorer-control learn-explorer-filter${hideCompleted ? ' is-active' : ''}`} onClick={() => setHideCompleted(value => !value)}
        aria-pressed={hideCompleted} title="Ocultar aulas concluídas" aria-label="Ocultar aulas concluídas"><CheckCheck size={16} aria-hidden="true" /></button>
    </div>
    {files.length > 0 && <section className="learn-explorer-lesson-files" aria-label="Arquivos da aula">
      <div className="learn-explorer-section-label"><span><FolderOpen size={13} aria-hidden="true" /> Arquivos da aula</span></div>
      {files.map(file => <button key={file.id} type="button" className={`learn-explorer-lesson-file${activeFileId === file.id ? ' is-active' : ''}`}
        title={file.readOnly ? `${file.name} (somente leitura)` : file.name} disabled={busy} aria-current={activeFileId === file.id ? 'true' : undefined}
        onClick={() => onOpenFile?.(file.id)}>
        <EyeCodeIcon name="java" className="tree-icon" /><span>{file.name}</span>
        {file.readOnly && <LockKeyhole size={12} aria-hidden="true" />}
      </button>)}
    </section>}
    <div className="learn-explorer-scroll">
      <div className="learn-explorer-section-label"><span>Trilhas</span><span>{totals.total} aulas</span></div>
      {!catalog && <p className="learn-navigation-loading">Carregando aulas...</p>}
      {catalog && !hasVisibleLessons && <div className="learn-explorer-empty" role="status">
        <p>{searching || hideCompleted ? 'Nenhuma aula corresponde aos filtros.' : 'Nenhuma aula disponível.'}</p>
        {(searching || hideCompleted) && <button type="button" className="quiet-action" onClick={() => { setQuery(''); setHideCompleted(false); }}>Limpar filtros</button>}
      </div>}
      {hasVisibleLessons && <div className="learn-explorer-tree" role="tree" aria-label="Trilhas de aprendizado">
        {visible.map(entry => <CategoryNode key={entry.category.id} entry={entry}
          expanded={searching || expandedCategories.has(entry.category.id)} onToggle={() => toggle(setExpandedCategories, entry.category.id)}
          expandedTopics={expandedTopics} searching={searching} onToggleTopic={id => toggle(setExpandedTopics, id)}
          selectedLessonId={selectedLessonId} busy={busy}
          activeCategoryId={activeCategory?.category.id ?? null} onOpenLesson={onOpenLesson} />)}
      </div>}
    </div>
    {scopeTotals.total > 0 && <footer className="learn-explorer-footer">
      <div className="learn-explorer-progress">
        <div className="learn-explorer-progress-top"><strong>Progresso na trilha</strong><span>{progressPercent}% concluído</span></div>
        <div className="learn-explorer-progress-track" role="progressbar" aria-label="Progresso na trilha"
          aria-valuemin={0} aria-valuemax={scopeTotals.total} aria-valuenow={scopeTotals.completed}>
          <span style={{ width: `${progressPercent}%` }} />
        </div>
        <div className="learn-explorer-progress-caption">{scopeTotals.completed} de {scopeTotals.total} aulas</div>
      </div>
      {next && <button type="button" className="learn-explorer-next" disabled={busy} onClick={() => onOpenLesson(next.lesson, next.path)}>
        <span><small>Próxima aula</small><strong title={next.lesson.title}>{next.lesson.title}</strong></span>
        <ArrowRight size={15} aria-hidden="true" />
      </button>}
    </footer>}
  </section>;
}

type CategoryNodeProps = {
  entry: LearnExplorerCategory;
  expanded: boolean;
  onToggle(): void;
  expandedTopics: Set<string>;
  searching: boolean;
  onToggleTopic(topicId: string): void;
  selectedLessonId: string | null;
  busy: boolean;
  activeCategoryId: string | null;
  onOpenLesson(lesson: LessonDescriptor, path: string[]): void;
};

function CategoryNode({ entry, expanded, onToggle, expandedTopics, searching, onToggleTopic, selectedLessonId, busy, activeCategoryId, onOpenLesson }: CategoryNodeProps) {
  const active = entry.category.id === activeCategoryId;
  const complete = entry.total > 0 && entry.completed === entry.total;
  return <section className={`learn-module learn-explorer-category${active ? ' is-active' : ''}${expanded ? ' is-open' : ''}`} role="treeitem" aria-expanded={expanded} aria-level={1}>
    <button type="button" className="learn-module-toggle" onClick={onToggle} aria-expanded={expanded}
      title={entry.category.title} disabled={searching}>
      <ChevronRight size={13} className="learn-module-chevron" aria-hidden="true" />
      <span className="learn-module-icon" aria-hidden="true"><Layers size={15} /></span>
      <strong className="learn-module-name">{entry.category.title}</strong>
      {entry.total > 0 && <span className={`learn-module-status${complete ? ' is-complete' : ''}`}>{entry.completed}/{entry.total}</span>}
    </button>
    {expanded && <div className="learn-module-body" role="group">
      {entry.topics.map(topicEntry => <TopicNode key={topicEntry.topic.id} entry={topicEntry}
        expanded={searching || expandedTopics.has(topicEntry.topic.id)} onToggle={() => onToggleTopic(topicEntry.topic.id)}
        searching={searching} selectedLessonId={selectedLessonId} busy={busy} onOpenLesson={onOpenLesson} />)}
    </div>}
  </section>;
}

type TopicNodeProps = {
  entry: LearnExplorerTopic;
  expanded: boolean;
  searching: boolean;
  onToggle(): void;
  selectedLessonId: string | null;
  busy: boolean;
  onOpenLesson(lesson: LessonDescriptor, path: string[]): void;
};

function TopicNode({ entry, expanded, searching, onToggle, selectedLessonId, busy, onOpenLesson }: TopicNodeProps) {
  return <div className={`learn-topic-group learn-explorer-topic${expanded ? ' is-open' : ''}`} role="treeitem" aria-expanded={expanded} aria-level={2}>
    <button type="button" className="learn-topic-toggle" onClick={onToggle} aria-expanded={expanded} title={entry.topic.title} disabled={searching}>
      <ChevronRight size={12} className="learn-topic-chevron" aria-hidden="true" />
      <Folder size={14} className="learn-topic-icon" aria-hidden="true" />
      <span className="learn-topic-title">{entry.topic.title}</span>
      {entry.total > 0 && <span className="learn-explorer-count">{entry.completed}/{entry.total}</span>}
    </button>
    {expanded && <div className="learn-explorer-lessons" role="group">
      {entry.lessons.map(lessonEntry => <LessonNode key={lessonEntry.lesson.id} entry={lessonEntry}
        selected={selectedLessonId === lessonEntry.lesson.id} busy={busy} onOpenLesson={onOpenLesson} />)}
      {!entry.lessons.length && <p className="learn-explorer-topic-empty">Nenhuma aula para exibir.</p>}
    </div>}
  </div>;
}

type LessonNodeProps = {
  entry: LearnExplorerLesson;
  selected: boolean;
  busy: boolean;
  onOpenLesson(lesson: LessonDescriptor, path: string[]): void;
};

function LessonNode({ entry, selected, busy, onOpenLesson }: LessonNodeProps) {
  const { lesson, path, status } = entry;
  const soon = status === 'soon';
  const done = status === 'completed';
  const kind = lesson.kind === 'PRACTICE' ? 'Prática' : 'Teoria';
  const meta = soon ? 'Em breve' : done ? 'Concluída' : selected ? 'Atual' : kind;
  const Icon = done ? Check : soon ? LockKeyhole : lesson.kind === 'PRACTICE' ? Code2 : BookOpen;
  const className = `learn-explorer-lesson${selected ? ' is-active' : ''}${done ? ' is-done' : ''}${soon ? ' is-soon' : ''}`;
  return <button type="button" role="treeitem" aria-level={3} aria-selected={selected} className={className}
      ref={selected ? revealLessonRow : undefined} disabled={!lesson.executable || busy} title={lesson.title} onClick={() => onOpenLesson(lesson, path)}>
      <Icon size={15} className="learn-explorer-lesson-icon" aria-hidden="true" />
      <span className="learn-explorer-lesson-title">{lesson.title}</span>
      <span className="learn-explorer-lesson-meta">{meta}</span>
    </button>;
}

function LearnHome({ catalog, onOpenRoadmap }: { catalog: LessonsCatalog; onOpenRoadmap(categoryId: string): void }) {
  return <div className="shell-page-content">
    <header className="learn-page-heading"><h1>Aulas</h1><p>Escolha uma trilha para começar.</p></header>
    <section className="learn-roadmap-cards" aria-label="Trilhas disponíveis">
      {catalog.categories.map(category => <button key={category.id} type="button" className="learn-roadmap-card" onClick={() => onOpenRoadmap(category.id)}>
        <span className="learn-roadmap-card-icon"><Layers size={19} aria-hidden="true" /></span>
        <strong>{category.title}</strong><span>{category.description}</span>
        <span className="learn-roadmap-card-meta"><small>{category.topics.length} tópicos · {availableLessons(category)} aulas disponíveis</small><ArrowRight size={16} aria-hidden="true" /></span>
      </button>)}
    </section>
  </div>;
}

function Roadmap({ category, onHome, onOpenTopic }: { category: LearningCategory; onHome(): void; onOpenTopic(categoryId: string, topicId: string): void }) {
  return <div className="shell-page-content">
    <button type="button" className="learn-back" onClick={onHome}><ArrowLeft size={15} aria-hidden="true" /> Aulas</button>
    <header className="learn-page-heading"><h1>{category.title}</h1><p>{category.description}</p></header>
    <section className="learn-topic-trail" aria-label={`Tópicos de ${category.title}`}>
      {category.topics.map(topic => <button key={topic.id} type="button" className="learn-topic-card" onClick={() => onOpenTopic(category.id, topic.id)}>
        <span className="learn-topic-marker"><Folder size={17} aria-hidden="true" /></span>
        <span className="learn-lesson-copy"><strong>{topic.title}</strong><small>{topic.description}</small><em>{topic.lessons.length} aulas · {availableLessons(topic)} disponíveis</em></span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>)}
    </section>
  </div>;
}

function TopicPage({ category, topic, completedLessonIds, actionError, busy, onBack, onOpenLesson, onOpenChallenge }:
  Pick<LearnWorkspaceProps, 'completedLessonIds' | 'actionError' | 'busy' | 'onOpenLesson'> & {
    category: LearningCategory; topic: LearningTopic; onBack(): void; onOpenChallenge?(id: string): void;
  }) {
  return <div className="shell-page-content">
    <button type="button" className="learn-back" onClick={onBack} disabled={busy}><ArrowLeft size={15} aria-hidden="true" /> {category.title}</button>
    <header className="learn-page-heading"><h1>{topic.title}</h1><p>{topic.description}</p></header>
    {busy && <p className="learn-navigation-status" role="status">Abrindo aula…</p>}
    {actionError && <p className="learn-navigation-status is-error" role="alert">{actionError}</p>}
    <section className="learn-lesson-list" aria-label={`Aulas de ${topic.title}`} aria-busy={busy}>
      {roadmapLessons(topic).map(lesson => <LessonItem key={lesson.id} lesson={lesson} completed={completedLessonIds.has(lesson.id)}
        busy={busy} onOpen={() => onOpenLesson(lesson, learnLessonPath(category, topic, lesson))} />)}
    </section>
    {onOpenChallenge && !!topic.challenges?.length && <section className="learn-lesson-list learn-topic-challenges" aria-label="Desafios opcionais">
      {topic.challenges.map(challenge => <button key={challenge.id} type="button" className="learn-lesson-item"
        disabled={busy} onClick={() => onOpenChallenge(challenge.id)}>
        <span className="learn-topic-marker"><Trophy size={17} aria-hidden="true" /></span>
        <span className="learn-lesson-copy"><strong>{challenge.title}</strong><small>{challenge.summary}</small></span>
        <span className="learn-lesson-meta">
          <span className="learn-lesson-kind">Desafio opcional</span>
          {challenge.estimatedMinutes > 0 && <small><Clock3 size={13} aria-hidden="true" /> {challenge.estimatedMinutes} min</small>}
        </span>
      </button>)}
    </section>}
  </div>;
}

function MissingPage({ onHome }: { onHome(): void }) {
  return <div className="shell-page-content"><button type="button" className="learn-back" onClick={onHome}>Voltar para Aulas</button></div>;
}

function learnPageClass(navigation: LearnNavigationState): string {
  if (navigation.screen === 'HOME') return 'learn-home-page';
  if (navigation.screen === 'ROADMAP') return 'learn-roadmap-page';
  return 'learn-topic-page';
}

export function topicsForTrack(catalog: LessonsCatalog, activeTrackId: string | null): LearningTopic[] {
  return catalog.categories.find(category => category.id === activeTrackId)?.topics ?? [];
}

function LessonItem({ lesson, completed, busy, onOpen }: { lesson: LessonDescriptor; completed: boolean; busy: boolean; onOpen(): void }) {
  const label = completed ? 'Concluída' : !lesson.executable ? 'Em breve' : lesson.kind === 'THEORY' ? 'Teoria' : 'Prática';
  const Icon = completed ? Check : !lesson.executable ? LockKeyhole : lesson.kind === 'THEORY' ? BookOpen : Code2;
  return <button type="button" className={`learn-lesson-item${lesson.executable ? '' : ' is-unavailable'}${completed ? ' is-complete' : ''}`}
    onClick={onOpen} disabled={!lesson.executable || busy}>
    <span className="learn-topic-marker"><Icon size={17} aria-hidden="true" /></span>
    <span className="learn-lesson-copy"><strong>{lesson.title}</strong><small>{lesson.description}</small></span>
    <span className="learn-lesson-meta">
      <span className="learn-lesson-kind">{label}</span>
      {lesson.executable && lesson.estimatedMinutes > 0 && <small><Clock3 size={13} aria-hidden="true" /> {lesson.estimatedMinutes} min</small>}
    </span>
  </button>;
}

function revealLessonRow(row: HTMLButtonElement | null): void {
  const treeViewport = row?.closest('.learn-explorer-scroll');
  if (!row || !treeViewport) return;
  const viewport = treeViewport.getBoundingClientRect();
  const bounds = row.getBoundingClientRect();
  treeViewport.scrollTop += bounds.top < viewport.top ? bounds.top - viewport.top : Math.max(0, bounds.bottom - viewport.bottom);
}

function roadmapLessons(topic: LearningTopic): LessonDescriptor[] {
  const lessonsByTitle = new Map(topic.lessons.map(lesson => [lesson.title, lesson]));
  const roadmapLessons = topic.roadmapSections.flatMap(section => section.items).map(item => lessonsByTitle.get(item.title)
    ?? { id: `${topic.id}.${item.id}`, title: item.title, description: item.description, categoryId: topic.categoryId,
      topicId: topic.id, difficulty: 'BEGINNER' as const, estimatedMinutes: 0, kind: 'THEORY' as const,
      concepts: [], executable: false });
  const listed = new Set(roadmapLessons.map(lesson => lesson.id));
  return [...roadmapLessons, ...topic.lessons.filter(lesson => !listed.has(lesson.id))];
}
