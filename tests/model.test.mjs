import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Model = require('../src/model.js');
const Storage = require('../src/storage.js');

test('clean empty state starts with zero personal/sample data and passes strict validation', () => {
  const empty = Storage.createEmptyState();
  assert.equal(empty.schemaVersion, 2);
  assert.equal(empty.courses.length, 0);
  assert.equal(empty.blocks.length, 0);
  assert.equal(empty.studyLogs.length, 0);
  assert.equal(empty.goals.length, 0);
  assert.equal(empty.readingBooks.length, 0);
  assert.equal(empty.readingLogs.length, 0);
  assert.equal(empty.activeSession, null);
  assert.equal(Storage.validateState(empty), true);

  // Malformed backups are rejected
  assert.equal(Storage.validateState({ schemaVersion: 1 }), false);
  assert.equal(Storage.validateState(null), false);
  assert.equal(Storage.migrateState({ version: 1 }), null);
});

test('date helpers work across arbitrary years and months', () => {
  assert.equal(Model.validDate('2025-02-28'), true);
  assert.equal(Model.validDate('2025-02-29'), false);
  assert.equal(Model.validDate('2028-02-29'), true);
  assert.equal(Model.addDays('2027-01-31', 1), '2027-02-01');
  assert.equal(Model.dayDifference('2027-01-01', '2027-01-11'), 10);
  assert.equal(Model.startOfWeek('2027-01-01'), '2026-12-28');
  assert.equal(Model.startOfWeek('2027-01-04'), '2027-01-04');
});

test('live session timing excludes break time and prevents duplicate save', () => {
  const start = Date.parse('2027-01-05T10:00:00Z');
  const session = {
    id: 'sess-1',
    courseId: 'c1',
    topicId: 't1',
    title: 'İngilizce çalışma',
    note: '',
    startedAt: start,
    pausedAt: null,
    totalBreakMs: 10 * 60 * 1000, // 10 min break
    status: 'running'
  };

  // 40 min elapsed - 10 min break = 30 min net
  const end = start + 40 * 60 * 1000;
  const timing = Model.computeSessionTiming(session, end);
  assert.equal(timing.netMinutes, 30);
  assert.equal(timing.breakMinutes, 10);

  // While currently paused, ongoing pause is also excluded from net time
  const pausedSession = { ...session, status: 'paused', pausedAt: start + 35 * 60 * 1000 };
  const pausedTiming = Model.computeSessionTiming(pausedSession, end);
  assert.equal(pausedTiming.netMinutes, 25);
  assert.equal(pausedTiming.breakMinutes, 15);

  const firstSave = Model.finalizeSessionToLog(session, end, []);
  assert.ok(firstSave);
  assert.equal(firstSave.minutes, 30);
  assert.equal(firstSave.breakMinutes, 10);
  assert.equal(firstSave.sessionId, 'sess-1');

  // Duplicate save attempt with same sessionId is prevented
  const duplicateSave = Model.finalizeSessionToLog(session, end, [firstSave]);
  assert.equal(duplicateSave, null);
});

test('validateBlock checks overlaps, midnight boundary, and valid statuses', () => {
  const existing = [
    {
      id: 'b1',
      date: '2026-05-10',
      time: '10:00',
      courseId: '',
      title: 'Sabah bloğu',
      duration: 60,
      type: 'practice',
      status: 'planned',
      done: false
    }
  ];

  assert.equal(
    Model.validateBlock(
      {
        id: 'b2',
        date: '2026-05-10',
        time: '11:00',
        courseId: '',
        title: 'Bitişik blok',
        duration: 45,
        type: 'review',
        status: 'done',
        actualDuration: 40
      },
      existing
    ),
    ''
  );

  assert.notEqual(
    Model.validateBlock(
      {
        id: 'b3',
        date: '2026-05-10',
        time: '10:30',
        courseId: '',
        title: 'Çakışan blok',
        duration: 45,
        type: 'topics'
      },
      existing
    ),
    ''
  );

  assert.notEqual(
    Model.validateBlock({
      id: 'b4',
      date: '2027-03-15',
      time: '23:30',
      courseId: '',
      title: 'Gece yarısını aşan',
      duration: 45,
      type: 'review'
    }),
    ''
  );
});

test('last 4 weeks breakdown and course distribution preserve archived courses and report honest zeros', () => {
  const state = Storage.createEmptyState();
  state.courses.push(
    {
      id: 'c-active',
      name: 'İngilizce',
      short: 'ENG',
      period: '',
      weeklyTargetMinutes: 180,
      color: '#2e7d6b',
      priority: 3,
      ects: 0,
      archived: false,
      examLabel: '',
      examDate: '',
      examTime: '',
      strategy: '',
      exerciseTarget: 0,
      exerciseCompleted: 0,
      topics: [],
      gradeComponents: [],
      grades: []
    },
    {
      id: 'c-archived',
      name: 'Eski Kurs',
      short: 'ESK',
      period: '2026 Güz',
      weeklyTargetMinutes: 0,
      color: '#7c6ab8',
      priority: 2,
      ects: 0,
      archived: true,
      examLabel: '',
      examDate: '',
      examTime: '',
      strategy: '',
      exerciseTarget: 0,
      exerciseCompleted: 0,
      topics: [],
      gradeComponents: [],
      grades: []
    }
  );

  state.studyLogs.push(
    {
      id: 'l1',
      date: '2027-01-12',
      courseId: 'c-active',
      topicId: '',
      title: 'Kelime çalışması',
      minutes: 60,
      breakMinutes: 5,
      startTime: '10:00',
      endTime: '11:05',
      kind: 'study',
      note: ''
    },
    {
      id: 'l2',
      date: '2026-12-30',
      courseId: 'c-archived',
      topicId: '',
      title: 'Arşivlenmiş ders kaydı',
      minutes: 40,
      breakMinutes: 0,
      startTime: '',
      endTime: '',
      kind: 'study',
      note: ''
    }
  );

  assert.equal(Storage.validateState(state), true);

  const weeks = Model.getLastFourWeeks(state, '2027-01-14');
  assert.equal(weeks.length, 4);
  assert.equal(weeks[3].isCurrent, true);
  assert.equal(weeks[3].doneMinutes, 60); // week of Jan 11-17
  assert.equal(weeks[2].doneMinutes, 0); // week of Jan 4-10 (honest zero)
  assert.equal(weeks[1].doneMinutes, 40); // week of Dec 28-Jan 3
  assert.equal(weeks[0].doneMinutes, 0);

  const dist = Model.getCourseTimeDistribution(state);
  assert.equal(dist.length, 2);
  assert.equal(dist[0].courseId, 'c-active');
  assert.equal(dist[0].percent, 60);
  assert.equal(dist[1].courseId, 'c-archived');
  assert.equal(dist[1].archived, true);
  assert.equal(dist[1].percent, 40);
});

test('getMilestonesSplit never places past dates in upcoming', () => {
  const state = Storage.createEmptyState();
  state.goals.push(
    { id: 'g-past', title: 'Geçmiş sınav', category: 'academic', priority: 2, courseId: '', date: '2027-01-01', note: '', steps: [] },
    { id: 'g-today', title: 'Bugünkü teslim', category: 'homework', priority: 3, courseId: '', date: '2027-01-10', note: '', steps: [] },
    { id: 'g-future', title: 'Gelecek proje', category: 'project', priority: 2, courseId: '', date: '2027-01-25', note: '', steps: [] }
  );

  const { upcoming, past } = Model.getMilestonesSplit(state, '2027-01-10');
  assert.equal(upcoming.length, 2);
  assert.equal(upcoming[0].title, 'Bugünkü teslim');
  assert.equal(upcoming[0].daysLeft, 0);
  assert.equal(upcoming[1].title, 'Gelecek proje');
  assert.equal(upcoming[1].daysLeft, 15);
  assert.equal(past.length, 1);
  assert.equal(past[0].title, 'Geçmiş sınav');
  assert.equal(past[0].daysLeft, -9);
});

test('grade calculation flags invalid weight sums (!= 100%) and calculates weighted averages', () => {
  const incompleteWeights = {
    ects: 5,
    gradeComponents: [
      { id: 'mid', label: 'Vize', weight: 30 },
      { id: 'quiz', label: 'Quiz', weight: 20 }
    ],
    grades: [{ id: 'g1', componentId: 'mid', label: 'Vize 1', score: 90, maxScore: 100 }]
  };
  const warnRes = Model.calculateCourseGrade(incompleteWeights);
  assert.equal(warnRes.weightValid, false);
  assert.equal(warnRes.totalDefinedWeight, 50);

  const validCourse = {
    ects: 6,
    gradeComponents: [
      { id: 'mid', label: 'Vize', weight: 40 },
      { id: 'final', label: 'Final', weight: 60 }
    ],
    grades: [
      { id: 'g1', componentId: 'mid', label: 'Vize', score: 80, maxScore: 100 },
      { id: 'g2', componentId: 'final', label: 'Final', score: 90, maxScore: 100 }
    ]
  };
  const okRes = Model.calculateCourseGrade(validCourse);
  assert.equal(okRes.weightValid, true);
  assert.ok(Math.abs(okRes.current - 86) < 1e-9);
  assert.equal(okRes.letter, 'BA');

  const gpa = Model.calculateSemesterGpa([validCourse]);
  assert.ok(Math.abs(gpa.avg100 - 86) < 1e-9);
  assert.ok(Math.abs(gpa.gpa - 3.5) < 1e-9);
});

test('reading book progress and onboarding status work accurately', () => {
  const state = Storage.createEmptyState();
  const initialOnboarding = Model.getOnboardingStatus(state);
  assert.equal(initialOnboarding.doneCount, 0);

  const book = { id: 'b1', title: 'Deneme Kitabı', author: 'Yazar', totalPages: 200, dailyTargetPages: 20 };
  const logs = [
    { id: 'r1', bookId: 'b1', date: '2027-01-01', pages: 30, minutes: 35, note: '' },
    { id: 'r2', bookId: 'b1', date: '2027-01-02', pages: 50, minutes: 55, note: '' }
  ];
  const prog = Model.getBookProgress(book, logs);
  assert.equal(prog.pagesRead, 80);
  assert.equal(prog.minutesRead, 90);
  assert.equal(prog.percent, 40);

  state.readingBooks.push(book);
  state.readingLogs.push(...logs);
  assert.equal(Storage.validateState(state), true);
  assert.equal(Model.getOnboardingStatus(state).doneCount, 1);
});

test('stopwatch calculations, lap splits, formatting, and validation work cleanly', () => {
  const sw = {
    status: 'running',
    elapsedMs: 12500, // 12.5s accumulated
    startedAt: 100000,
    laps: []
  };
  // 5 seconds later => 17.5s total
  assert.equal(Model.computeStopwatchMs(sw, 105000), 17500);
  assert.equal(Model.formatStopwatchMs(17500), '00:00:17.5');
  assert.equal(Model.formatStopwatchMs(3661900), '01:01:01.9');

  const lap1 = Model.recordStopwatchLap(sw, 105000);
  assert.equal(lap1.number, 1);
  assert.equal(lap1.totalMs, 17500);
  assert.equal(lap1.splitMs, 17500);
  sw.laps.push(lap1);

  const lap2 = Model.recordStopwatchLap(sw, 112000);
  assert.equal(lap2.number, 2);
  assert.equal(lap2.totalMs, 24500);
  assert.equal(lap2.splitMs, 7000);
  sw.laps.push(lap2);

  const state = Storage.createEmptyState();
  state.stopwatch = sw;
  assert.equal(Storage.validateState(state), true);

  // Localized block validation works in both TR and EN
  const errTr = Model.validateBlock({ title: '' }, [], 'tr');
  const errEn = Model.validateBlock({ title: '' }, [], 'en');
  assert.notEqual(errTr, '');
  assert.notEqual(errEn, '');
  assert.notEqual(errTr, errEn);
});

test('habitStreak counts consecutive days ending today or yesterday', () => {
  assert.equal(Model.habitStreak(['2027-01-01', '2026-12-31', '2026-12-30'], '2027-01-01'), 3);
  assert.equal(Model.habitStreak(['2026-12-31', '2026-12-30'], '2027-01-01'), 2);
  assert.equal(Model.habitStreak(['2026-12-28'], '2027-01-01'), 0);
});
