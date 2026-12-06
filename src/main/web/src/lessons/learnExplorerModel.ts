import type { LearningCategory, LearningTopic, LessonDescriptor, LessonSession, LessonsCatalog } from './protocol';

export type LearnLessonStatus = 'completed' | 'current' | 'available' | 'soon';

export type LearnExplorerLesson = {
  lesson: LessonDescriptor;
  path: string[];
  practice: boolean;
  status: LearnLessonStatus;
};

export type LearnExplorerTopic = {
  topic: LearningTopic;
  lessons: LearnExplorerLesson[];
  total: number;
  available: number;
  completed: number;
};

export type LearnExplorerCategory = {
  category: LearningCategory;
  topics: LearnExplorerTopic[];
  total: number;
  available: number;
  completed: number;
};

export type LearnExplorerModelOptions = {
  selectedLessonId?: string | null;
  completedLessonIds?: ReadonlySet<string>;
};

export function lessonStatus(
  lesson: LessonDescriptor,
  selectedLessonId: string | null = null,
  completedLessonIds?: ReadonlySet<string>
): LearnLessonStatus {
  if (completedLessonIds?.has(lesson.id)) return 'completed';
  if (selectedLessonId !== null && lesson.id === selectedLessonId) return 'current';
  return lesson.executable ? 'available' : 'soon';
}

export function isPracticeLesson(lesson: LessonDescriptor): boolean {
  return lesson.kind === 'PRACTICE' && lesson.practiceFiles !== undefined;
}

export function learnLessonPath(category: LearningCategory, topic: LearningTopic, lesson: LessonDescriptor): string[] {
  return [category.title, topic.title, lesson.title];
}

function summarizeLessons(lessons: LearnExplorerLesson[]): { total: number; available: number; completed: number } {
  return {
    total: lessons.length,
    available: lessons.filter(entry => entry.lesson.executable).length,
    completed: lessons.filter(entry => entry.status === 'completed').length
  };
}

function summarizeTopics(topics: LearnExplorerTopic[]): { total: number; available: number; completed: number } {
  return {
    total: topics.reduce((sum, topic) => sum + topic.total, 0),
    available: topics.reduce((sum, topic) => sum + topic.available, 0),
    completed: topics.reduce((sum, topic) => sum + topic.completed, 0)
  };
}

export function buildLearnExplorer(catalog: LessonsCatalog, options: LearnExplorerModelOptions = {}): LearnExplorerCategory[] {
  const selectedLessonId = options.selectedLessonId ?? null;
  const completedLessonIds = options.completedLessonIds;
  return catalog.categories.map(category => {
    const topics = category.topics.map(topic => {
      const lessons = topic.lessons.map(lesson => ({
        lesson,
        path: learnLessonPath(category, topic, lesson),
        practice: isPracticeLesson(lesson),
        status: lessonStatus(lesson, selectedLessonId, completedLessonIds)
      }));
      return { topic, lessons, ...summarizeLessons(lessons) };
    });
    return { category, topics, ...summarizeTopics(topics) };
  });
}

export function findLessonLocation(catalog: LessonsCatalog, lessonId: string): { categoryId: string; topicId: string } | null {
  for (const category of catalog.categories) {
    for (const topic of category.topics) {
      if (topic.lessons.some(lesson => lesson.id === lessonId)) {
        return { categoryId: category.id, topicId: topic.id };
      }
    }
  }
  return null;
}

export function availableLessons(value: LearningCategory | LearningTopic): number {
  const topics = 'topics' in value ? value.topics : [value];
  return topics.flatMap(topic => topic.lessons).filter(lesson => lesson.executable).length;
}

export type LearnExplorerTotals = { total: number; available: number; completed: number; topics: number };

export function learnExplorerTotals(model: LearnExplorerCategory[]): LearnExplorerTotals {
  return model.reduce<LearnExplorerTotals>((totals, category) => ({
    total: totals.total + category.total,
    available: totals.available + category.available,
    completed: totals.completed + category.completed,
    topics: totals.topics + category.topics.length
  }), { total: 0, available: 0, completed: 0, topics: 0 });
}

export function nextAvailableLesson(
  model: LearnExplorerCategory[],
  selectedLessonId: string | null = null,
): LearnExplorerLesson | null {
  const lessons = model.flatMap(category => category.topics.flatMap(topic => topic.lessons));
  const start = lessons.findIndex(entry => entry.lesson.id === selectedLessonId);
  const ordered = start >= 0 ? [...lessons.slice(start + 1), ...lessons.slice(0, start)] : lessons;
  return ordered.find(entry => entry.lesson.executable && entry.status !== 'completed') ?? null;
}

export function canFinishLesson(session: LessonSession): boolean {
  if (session.state !== 'ACTIVE' || session.currentStep + 1 !== session.totalSteps) return false;
  if (session.phase === 'PRACTICE') return session.practiceCompleted;
  return session.phase === 'COMPLETED' || !session.canNext;
}

function searchText(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');
}

export function filterLearnExplorer(model: LearnExplorerCategory[], query: string): LearnExplorerCategory[] {
  const needle = searchText(query.trim());
  if (!needle) return model;
  const categories: LearnExplorerCategory[] = [];
  for (const category of model) {
    const categoryMatches = searchText(category.category.title).includes(needle);
    const topics: LearnExplorerTopic[] = [];
    for (const topic of category.topics) {
      const topicMatches = categoryMatches || searchText(topic.topic.title).includes(needle);
      const lessons = topicMatches ? topic.lessons : topic.lessons.filter(entry =>
        searchText(entry.lesson.title).includes(needle)
        || searchText(entry.lesson.description).includes(needle)
        || entry.lesson.concepts.some(concept => searchText(concept).includes(needle)));
      if (!lessons.length) continue;
      topics.push({ topic: topic.topic, lessons, ...summarizeLessons(lessons) });
    }
    if (!topics.length) continue;
    categories.push({ category: category.category, topics, ...summarizeTopics(topics) });
  }
  return categories;
}

export function withoutCompletedLessons(model: LearnExplorerCategory[]): LearnExplorerCategory[] {
  return model.map(category => ({
    ...category,
    topics: category.topics.map(topic => ({
      ...topic,
      lessons: topic.lessons.filter(entry => entry.status !== 'completed')
    }))
  }));
}
