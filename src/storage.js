(() => {
  'use strict';

  const Model =
    typeof module !== 'undefined' && module.exports
      ? require('./model.js')
      : globalThis.YorungeModel;

  const STORAGE_KEY = 'yorunge-state-v2';

  function createEmptyState() {
    return {
      version: 2,
      profile: {
        name: 'Çalışma Alanım',
        period: 'Aktif Çalışma Planı',
        subtitle: 'Büyük hedefler, küçük ve düzenli adımlar.'
      },
      isSample: false,
      courses: [],
      blocks: [],
      studyLogs: [],
      dailyTodos: {},
      goals: [],
      habits: [
        {
          id: 'habit-reading',
          name: 'Kitap okuma',
          days: []
        }
      ]
    };
  }

  function createSampleState(today = Model.todayLocal()) {
    const tomorrow = Model.addDays(today, 1);
    const in5Days = Model.addDays(today, 5);
    const in11Days = Model.addDays(today, 11);
    const in16Days = Model.addDays(today, 16);
    const yesterday = Model.addDays(today, -1);

    return {
      version: 2,
      profile: {
        name: 'Çalışma Alanım',
        period: 'Aktif Dönem Planı',
        subtitle: 'Büyük hedefler, küçük ve düzenli adımlar.'
      },
      isSample: true,
      courses: [
        {
          id: 'sample-math',
          name: 'Örnek Ders 1 · Olasılık',
          short: 'DERS 1',
          color: '#7c6ab8',
          priority: 3,
          ects: 6,
          examLabel: 'Ara Sınav',
          examDate: in5Days,
          examTime: '10:00',
          strategy: 'Önce konu özetini gözden geçir, ardından çözümsüz sorularla pratik yap.',
          exerciseTarget: 30,
          exerciseCompleted: 12,
          topics: [
            { id: 'st-1', title: 'Temel kavramlar ve konu özeti', done: true, progress: 100, targetDate: yesterday },
            { id: 'st-2', title: 'Karma alıştırma seti', done: false, progress: 40, targetDate: tomorrow },
            { id: 'st-3', title: 'Zamanlı deneme ve hata kontrolü', done: false, progress: 0, targetDate: in5Days }
          ],
          gradeComponents: [
            { id: 'sgc-1', label: 'Ara Sınav', weight: 35 },
            { id: 'sgc-2', label: 'Ödev / Quiz', weight: 25 },
            { id: 'sgc-3', label: 'Final', weight: 40 }
          ],
          grades: [
            { id: 'sg-1', componentId: 'sgc-2', label: 'Quiz 1', score: 88, maxScore: 100, date: yesterday }
          ]
        },
        {
          id: 'sample-prog',
          name: 'Örnek Ders 2 · Programlama',
          short: 'DERS 2',
          color: '#4f7fa3',
          priority: 2,
          ects: 5,
          examLabel: 'Lab Uygulaması',
          examDate: in11Days,
          examTime: '14:00',
          strategy: 'Her yeni konudan sonra örnek kodu sıfırdan kendin yazıp çalıştır.',
          exerciseTarget: 0,
          exerciseCompleted: 0,
          topics: [
            { id: 'st-4', title: 'Ders notları ve temel örnekler', done: true, progress: 100, targetDate: '' },
            { id: 'st-5', title: 'Uygulama soruları ve hata ayıklama', done: false, progress: 0, targetDate: in11Days }
          ],
          gradeComponents: [
            { id: 'sgc-4', label: 'Lab', weight: 30 },
            { id: 'sgc-5', label: 'Ara Sınav', weight: 30 },
            { id: 'sgc-6', label: 'Final', weight: 40 }
          ],
          grades: []
        },
        {
          id: 'sample-model',
          name: 'Örnek Ders 3 · Modelleme',
          short: 'DERS 3',
          color: '#3d8576',
          priority: 2,
          ects: 5,
          examLabel: 'Proje Sunumu',
          examDate: in16Days,
          examTime: '',
          strategy: 'Karar değişkenlerini, amaç fonksiyonunu ve kısıtları kendi cümlelerinle kur.',
          exerciseTarget: 0,
          exerciseCompleted: 0,
          topics: [
            { id: 'st-6', title: 'Problem tanımı ve veri toplama', done: false, progress: 50, targetDate: in11Days },
            { id: 'st-7', title: 'Sunum taslağı ve prova', done: false, progress: 0, targetDate: in16Days }
          ],
          gradeComponents: [
            { id: 'sgc-7', label: 'Proje', weight: 40 },
            { id: 'sgc-8', label: 'Final', weight: 60 }
          ],
          grades: []
        }
      ],
      blocks: [
        {
          id: 'sb-1',
          date: yesterday,
          time: '15:00',
          courseId: 'sample-math',
          title: 'Konu özeti ve ilk alıştırmalar',
          duration: 60,
          type: 'topics',
          done: true,
          actualDuration: 60,
          note: ''
        },
        {
          id: 'sb-2',
          date: today,
          time: '10:30',
          courseId: 'sample-math',
          title: 'Karma soru çözümü · bağımsız deneme',
          duration: 50,
          type: 'practice',
          done: false,
          actualDuration: null,
          note: 'Takıldığın soruları işaretleyip son 10 dakikada tekrar dene.'
        },
        {
          id: 'sb-3',
          date: today,
          time: '14:00',
          courseId: 'sample-prog',
          title: 'Lab hazırlığı · kod yazma pratiği',
          duration: 45,
          type: 'practice',
          done: false,
          actualDuration: null,
          note: ''
        },
        {
          id: 'sb-4',
          date: tomorrow,
          time: '11:00',
          courseId: 'sample-model',
          title: 'Proje kapsamı ve örnek model kurulumu',
          duration: 60,
          type: 'review',
          done: false,
          actualDuration: null,
          note: ''
        }
      ],
      studyLogs: [],
      dailyTodos: {
        [today]: [
          { id: 'todo-1', title: 'Örnek planı incele, kendi derslerinle güncelle', done: false }
        ]
      },
      goals: [
        {
          id: 'sg-goal-1',
          title: 'Dönem Projesi Teslimi',
          category: 'project',
          courseId: 'sample-model',
          date: in16Days,
          note: 'Bu bir örnek hedeftir; düzenleyebilir veya silebilirsin.',
          steps: [
            { id: 'sgs-1', title: 'Kapsamı ve kaynakları netleştir', done: true },
            { id: 'sgs-2', title: 'Taslak raporu hazırla', done: false },
            { id: 'sgs-3', title: 'Son kontrol ve sunum provası', done: false }
          ]
        }
      ],
      habits: [
        {
          id: 'habit-reading',
          name: 'Kitap okuma',
          days: [yesterday]
        }
      ]
    };
  }

  function validateState(state) {
    if (!state || typeof state !== 'object' || state.version !== 2) return false;
    if (!state.profile || typeof state.profile !== 'object') return false;
    if (typeof state.profile.name !== 'string' || state.profile.name.length > 80) return false;
    if (typeof state.profile.period !== 'string' || state.profile.period.length > 80) return false;
    if (state.profile.subtitle !== undefined && (typeof state.profile.subtitle !== 'string' || state.profile.subtitle.length > 160)) {
      return false;
    }

    if (!Array.isArray(state.courses) || state.courses.length > 50) return false;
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
      if (Model.validateBlock(b)) return false;
    }

    if (!Array.isArray(state.studyLogs) || state.studyLogs.length > 3000) return false;
    const logIds = new Set();
    for (const l of state.studyLogs) {
      if (!l || typeof l.id !== 'string' || !l.id || logIds.has(l.id)) return false;
      logIds.add(l.id);
      if (!Model.validDate(l.date)) return false;
      if (l.courseId !== undefined && typeof l.courseId !== 'string') return false;
      if (typeof l.title !== 'string' || !l.title.trim() || l.title.length > 160) return false;
      if (!Number.isInteger(l.minutes) || l.minutes < 1 || l.minutes > 1440) return false;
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

  function loadState(storage, today = Model.todayLocal()) {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) {
        return { state: createSampleState(today), available: true, recovered: false, fresh: true };
      }
      const parsed = JSON.parse(raw);
      if (validateState(parsed)) {
        return { state: parsed, available: true, recovered: false, fresh: false };
      }
      return { state: createSampleState(today), available: true, recovered: true, fresh: false };
    } catch {
      return { state: createSampleState(today), available: false, recovered: false, fresh: false };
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
    createSampleState,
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
