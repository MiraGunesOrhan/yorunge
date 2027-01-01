(() => {
  'use strict';

  const Model =
    typeof module !== 'undefined' && module.exports
      ? require('./model.js')
      : globalThis.YorungeModel;

  const STORAGE_KEY = 'yorunge-workspace-v2';

  function createEmptyState() {
    return {
      schemaVersion: Model.SCHEMA_VERSION,
      profile: {
        name: 'Çalışma Alanım',
        period: 'Kişisel Öğrenme Planı',
        subtitle: 'Kendi derslerini, konularını ve çalışma ritmini oluştur.',
        dailyGoalMinutes: 0
      },
      ui: {
        onboardingDismissed: false,
        courseSort: 'priority',
        showArchivedCourses: false,
        timerMode: 'session'
      },
      activeSession: null,
      stopwatch: {
        status: 'idle',
        elapsedMs: 0,
        startedAt: null,
        laps: []
      },
      courses: [],
      blocks: [],
      studyLogs: [],
      dailyTodos: {},
      goals: [],
      readingBooks: [],
      readingLogs: [],
      habits: [
        {
          id: 'habit-reading',
          name: 'Günlük okuma',
          days: []
        }
      ]
    };
  }

  function migrateState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const version = raw.schemaVersion ?? raw.version;
    if (version !== 2) return null;

    const base = createEmptyState();
    const migrated = {
      ...base,
      ...raw,
      schemaVersion: Model.SCHEMA_VERSION,
      profile: {
        ...base.profile,
        ...(raw.profile && typeof raw.profile === 'object' ? raw.profile : {}),
        dailyGoalMinutes: Number.isInteger(raw.profile?.dailyGoalMinutes) ? raw.profile.dailyGoalMinutes : 0
      },
      ui: {
        ...base.ui,
        ...(raw.ui && typeof raw.ui === 'object' ? raw.ui : {})
      },
      activeSession: raw.activeSession ?? null,
      stopwatch:
        raw.stopwatch && typeof raw.stopwatch === 'object'
          ? {
              status: ['idle', 'running', 'paused'].includes(raw.stopwatch.status) ? raw.stopwatch.status : 'idle',
              elapsedMs: Number.isFinite(raw.stopwatch.elapsedMs) && raw.stopwatch.elapsedMs >= 0 ? raw.stopwatch.elapsedMs : 0,
              startedAt: typeof raw.stopwatch.startedAt === 'number' && Number.isFinite(raw.stopwatch.startedAt) ? raw.stopwatch.startedAt : null,
              laps: Array.isArray(raw.stopwatch.laps) ? raw.stopwatch.laps : []
            }
          : base.stopwatch,
      courses: Array.isArray(raw.courses)
        ? raw.courses.map((c) => ({
            ...c,
            period: typeof c.period === 'string' ? c.period : '',
            weeklyTargetMinutes: Number.isInteger(c.weeklyTargetMinutes) ? c.weeklyTargetMinutes : 0,
            archived: Boolean(c.archived),
            topics: Array.isArray(c.topics)
              ? c.topics.map((t) => ({
                  ...t,
                  note: typeof t.note === 'string' ? t.note : '',
                  targetMinutes: Number.isInteger(t.targetMinutes) ? t.targetMinutes : 0,
                  targetDate: typeof t.targetDate === 'string' ? t.targetDate : ''
                }))
              : [],
            gradeComponents: Array.isArray(c.gradeComponents) ? c.gradeComponents : [],
            grades: Array.isArray(c.grades) ? c.grades : []
          }))
        : [],
      blocks: Array.isArray(raw.blocks)
        ? raw.blocks.map((b) => ({
            ...b,
            topicId: typeof b.topicId === 'string' ? b.topicId : '',
            status: Model.normalizeBlockStatus(b),
            done: Model.normalizeBlockStatus(b) === 'done'
          }))
        : [],
      studyLogs: Array.isArray(raw.studyLogs)
        ? raw.studyLogs.map((l) => ({
            ...l,
            topicId: typeof l.topicId === 'string' ? l.topicId : '',
            breakMinutes: Number.isInteger(l.breakMinutes) ? l.breakMinutes : 0,
            startTime: typeof l.startTime === 'string' ? l.startTime : '',
            endTime: typeof l.endTime === 'string' ? l.endTime : ''
          }))
        : [],
      dailyTodos: raw.dailyTodos && typeof raw.dailyTodos === 'object' && !Array.isArray(raw.dailyTodos) ? raw.dailyTodos : {},
      goals: Array.isArray(raw.goals)
        ? raw.goals.map((g) => ({
            ...g,
            priority: [1, 2, 3].includes(g.priority) ? g.priority : 2
          }))
        : [],
      readingBooks: Array.isArray(raw.readingBooks) ? raw.readingBooks : [],
      readingLogs: Array.isArray(raw.readingLogs) ? raw.readingLogs : [],
      habits: Array.isArray(raw.habits) ? raw.habits : base.habits
    };
    delete migrated.version;
    delete migrated.isSample;
    return migrated;
  }

  function validateState(state) {
    if (!state || typeof state !== 'object' || state.schemaVersion !== Model.SCHEMA_VERSION) return false;
    if (!state.profile || typeof state.profile !== 'object') return false;
    if (typeof state.profile.name !== 'string' || state.profile.name.length > 80) return false;
    if (typeof state.profile.period !== 'string' || state.profile.period.length > 80) return false;
    if (state.profile.subtitle !== undefined && (typeof state.profile.subtitle !== 'string' || state.profile.subtitle.length > 180)) {
      return false;
    }
    if (!Number.isInteger(state.profile.dailyGoalMinutes) || state.profile.dailyGoalMinutes < 0 || state.profile.dailyGoalMinutes > 1440) {
      return false;
    }

    if (state.activeSession !== null && state.activeSession !== undefined) {
      const s = state.activeSession;
      if (
        !s ||
        typeof s !== 'object' ||
        typeof s.id !== 'string' ||
        !s.id ||
        typeof s.startedAt !== 'number' ||
        !Number.isFinite(s.startedAt) ||
        !['running', 'paused'].includes(s.status) ||
        typeof s.totalBreakMs !== 'number' ||
        s.totalBreakMs < 0
      ) {
        return false;
      }
    }

    if (state.stopwatch !== null && state.stopwatch !== undefined) {
      const sw = state.stopwatch;
      if (
        !sw ||
        typeof sw !== 'object' ||
        !['idle', 'running', 'paused'].includes(sw.status) ||
        typeof sw.elapsedMs !== 'number' ||
        !Number.isFinite(sw.elapsedMs) ||
        sw.elapsedMs < 0 ||
        !Array.isArray(sw.laps) ||
        sw.laps.length > 200
      ) {
        return false;
      }
      for (const lap of sw.laps) {
        if (
          !lap ||
          typeof lap.id !== 'string' ||
          !lap.id ||
          !Number.isInteger(lap.number) ||
          lap.number < 1 ||
          typeof lap.totalMs !== 'number' ||
          lap.totalMs < 0 ||
          typeof lap.splitMs !== 'number' ||
          lap.splitMs < 0
        ) {
          return false;
        }
      }
    }

    if (!Array.isArray(state.courses) || state.courses.length > 60) return false;
    const courseIds = new Set();
    for (const c of state.courses) {
      if (!c || typeof c !== 'object') return false;
      if (typeof c.id !== 'string' || !c.id || courseIds.has(c.id)) return false;
      courseIds.add(c.id);
      if (typeof c.name !== 'string' || !c.name.trim() || c.name.length > 100) return false;
      if (typeof c.short !== 'string' || c.short.length > 24) return false;
      if (!Model.validColor(c.color)) return false;
      if (![1, 2, 3].includes(c.priority)) return false;
      if (typeof c.ects !== 'number' || !Number.isFinite(c.ects) || c.ects < 0 || c.ects > 60) return false;
      if (c.period !== undefined && (typeof c.period !== 'string' || c.period.length > 60)) return false;
      if (!Number.isInteger(c.weeklyTargetMinutes) || c.weeklyTargetMinutes < 0 || c.weeklyTargetMinutes > 10080) {
        return false;
      }
      if (typeof c.archived !== 'boolean') return false;
      if (c.examLabel !== undefined && (typeof c.examLabel !== 'string' || c.examLabel.length > 80)) return false;
      if (c.examDate && !Model.validDate(c.examDate)) return false;
      if (c.examTime && !Model.validTime(c.examTime)) return false;
      if (c.strategy !== undefined && (typeof c.strategy !== 'string' || c.strategy.length > 600)) return false;
      if (!Number.isInteger(c.exerciseTarget) || c.exerciseTarget < 0 || c.exerciseTarget > 5000) return false;
      if (!Number.isInteger(c.exerciseCompleted) || c.exerciseCompleted < 0 || c.exerciseCompleted > Math.max(c.exerciseTarget, 0)) {
        return false;
      }

      if (!Array.isArray(c.topics) || c.topics.length > 200) return false;
      const topicIds = new Set();
      for (const t of c.topics) {
        if (!t || typeof t.id !== 'string' || !t.id || topicIds.has(t.id)) return false;
        topicIds.add(t.id);
        if (typeof t.title !== 'string' || !t.title.trim() || t.title.length > 140) return false;
        if (typeof t.done !== 'boolean') return false;
        if (!Number.isInteger(t.progress) || t.progress < 0 || t.progress > 100) return false;
        if (t.note !== undefined && (typeof t.note !== 'string' || t.note.length > 400)) return false;
        if (!Number.isInteger(t.targetMinutes) || t.targetMinutes < 0 || t.targetMinutes > 10000) return false;
        if (t.targetDate && !Model.validDate(t.targetDate)) return false;
      }

      if (!Array.isArray(c.gradeComponents) || c.gradeComponents.length > 30) return false;
      const compIds = new Set();
      for (const gc of c.gradeComponents) {
        if (!gc || typeof gc.id !== 'string' || !gc.id || compIds.has(gc.id)) return false;
        compIds.add(gc.id);
        if (typeof gc.label !== 'string' || !gc.label.trim() || gc.label.length > 80) return false;
        if (typeof gc.weight !== 'number' || !Number.isFinite(gc.weight) || gc.weight < 0 || gc.weight > 100) return false;
      }

      if (!Array.isArray(c.grades) || c.grades.length > 100) return false;
      const gradeIds = new Set();
      for (const g of c.grades) {
        if (!g || typeof g.id !== 'string' || !g.id || gradeIds.has(g.id)) return false;
        gradeIds.add(g.id);
        if (typeof g.label !== 'string' || !g.label.trim() || g.label.length > 80) return false;
        if (g.componentId && typeof g.componentId !== 'string') return false;
        if (typeof g.score !== 'number' || !Number.isFinite(g.score) || g.score < 0 || g.score > 1000) return false;
        if (typeof g.maxScore !== 'number' || !Number.isFinite(g.maxScore) || g.maxScore <= 0 || g.maxScore > 1000) return false;
        if (g.date && !Model.validDate(g.date)) return false;
      }
    }

    if (!Array.isArray(state.blocks) || state.blocks.length > 3000) return false;
    const blockIds = new Set();
    for (const b of state.blocks) {
      if (!b || typeof b.id !== 'string' || !b.id || blockIds.has(b.id)) return false;
      blockIds.add(b.id);
      if (typeof b.done !== 'boolean') return false;
      if (b.courseId !== undefined && typeof b.courseId !== 'string') return false;
      if (b.topicId !== undefined && typeof b.topicId !== 'string') return false;
      if (Model.validateBlock(b)) return false;
    }

    if (!Array.isArray(state.studyLogs) || state.studyLogs.length > 5000) return false;
    const logIds = new Set();
    for (const l of state.studyLogs) {
      if (!l || typeof l.id !== 'string' || !l.id || logIds.has(l.id)) return false;
      logIds.add(l.id);
      if (!Model.validDate(l.date)) return false;
      if (l.courseId !== undefined && typeof l.courseId !== 'string') return false;
      if (l.topicId !== undefined && typeof l.topicId !== 'string') return false;
      if (typeof l.title !== 'string' || !l.title.trim() || l.title.length > 160) return false;
      if (!Number.isInteger(l.minutes) || l.minutes < 1 || l.minutes > 1440) return false;
      if (!Number.isInteger(l.breakMinutes) || l.breakMinutes < 0 || l.breakMinutes > 1440) return false;
      if (l.startTime && !Model.validTime(l.startTime)) return false;
      if (l.endTime && !Model.validTime(l.endTime)) return false;
      if (!['study', 'class'].includes(l.kind)) return false;
      if (l.note !== undefined && (typeof l.note !== 'string' || l.note.length > 400)) return false;
    }

    if (!state.dailyTodos || typeof state.dailyTodos !== 'object' || Array.isArray(state.dailyTodos)) return false;
    for (const [date, items] of Object.entries(state.dailyTodos)) {
      if (!Model.validDate(date) || !Array.isArray(items) || items.length > 50) return false;
      const todoIds = new Set();
      for (const item of items) {
        if (!item || typeof item.id !== 'string' || !item.id || todoIds.has(item.id)) return false;
        todoIds.add(item.id);
        if (typeof item.title !== 'string' || !item.title.trim() || item.title.length > 140) return false;
        if (typeof item.done !== 'boolean') return false;
      }
    }

    if (!Array.isArray(state.goals) || state.goals.length > 100) return false;
    const goalIds = new Set();
    for (const goal of state.goals) {
      if (!goal || typeof goal.id !== 'string' || !goal.id || goalIds.has(goal.id)) return false;
      goalIds.add(goal.id);
      if (typeof goal.title !== 'string' || !goal.title.trim() || goal.title.length > 120) return false;
      if (!Object.hasOwn(Model.GOAL_CATEGORIES, goal.category)) return false;
      if (![1, 2, 3].includes(goal.priority)) return false;
      if (goal.courseId !== undefined && typeof goal.courseId !== 'string') return false;
      if (goal.date && !Model.validDate(goal.date)) return false;
      if (goal.note !== undefined && (typeof goal.note !== 'string' || goal.note.length > 300)) return false;
      if (!Array.isArray(goal.steps) || goal.steps.length > 50) return false;
      const stepIds = new Set();
      for (const step of goal.steps) {
        if (!step || typeof step.id !== 'string' || !step.id || stepIds.has(step.id)) return false;
        stepIds.add(step.id);
        if (typeof step.title !== 'string' || !step.title.trim() || step.title.length > 140) return false;
        if (typeof step.done !== 'boolean') return false;
      }
    }

    if (!Array.isArray(state.readingBooks) || state.readingBooks.length > 200) return false;
    const bookIds = new Set();
    for (const book of state.readingBooks) {
      if (!book || typeof book.id !== 'string' || !book.id || bookIds.has(book.id)) return false;
      bookIds.add(book.id);
      if (typeof book.title !== 'string' || !book.title.trim() || book.title.length > 140) return false;
      if (book.author !== undefined && (typeof book.author !== 'string' || book.author.length > 100)) return false;
      if (!Number.isInteger(book.totalPages) || book.totalPages < 0 || book.totalPages > 20000) return false;
      if (!Number.isInteger(book.dailyTargetPages) || book.dailyTargetPages < 0 || book.dailyTargetPages > 1000) return false;
    }

    if (!Array.isArray(state.readingLogs) || state.readingLogs.length > 3000) return false;
    const rLogIds = new Set();
    for (const rl of state.readingLogs) {
      if (!rl || typeof rl.id !== 'string' || !rl.id || rLogIds.has(rl.id)) return false;
      rLogIds.add(rl.id);
      if (typeof rl.bookId !== 'string' || !rl.bookId) return false;
      if (!Model.validDate(rl.date)) return false;
      if (!Number.isInteger(rl.pages) || rl.pages < 0 || rl.pages > 5000) return false;
      if (!Number.isInteger(rl.minutes) || rl.minutes < 0 || rl.minutes > 1440) return false;
      if (rl.pages === 0 && rl.minutes === 0) return false;
      if (rl.note !== undefined && (typeof rl.note !== 'string' || rl.note.length > 300)) return false;
    }

    if (!Array.isArray(state.habits) || state.habits.length > 30) return false;
    const habitIds = new Set();
    for (const h of state.habits) {
      if (!h || typeof h.id !== 'string' || !h.id || habitIds.has(h.id)) return false;
      habitIds.add(h.id);
      if (typeof h.name !== 'string' || !h.name.trim() || h.name.length > 80) return false;
      if (!Array.isArray(h.days) || h.days.length > 3660) return false;
      if (h.days.some((d) => !Model.validDate(d))) return false;
      if (new Set(h.days).size !== h.days.length) return false;
    }

    return true;
  }

  function loadState(storage) {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) {
        return { state: createEmptyState(), available: true, recovered: false, fresh: true };
      }
      const parsed = JSON.parse(raw);
      const migrated = migrateState(parsed);
      if (migrated && validateState(migrated)) {
        return { state: migrated, available: true, recovered: false, fresh: false };
      }
      return { state: createEmptyState(), available: true, recovered: true, fresh: false };
    } catch {
      return { state: createEmptyState(), available: false, recovered: false, fresh: false };
    }
  }

  function saveState(storage, state) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  const YorungeStorage = {
    STORAGE_KEY,
    createEmptyState,
    migrateState,
    validateState,
    loadState,
    saveState
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = YorungeStorage;
  } else {
    globalThis.YorungeStorage = YorungeStorage;
  }
})();
