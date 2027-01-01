import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Model = require('../src/model.js');
const Storage = require('../src/storage.js');

test('date helpers work across arbitrary years and months', () => {
  assert.equal(Model.validDate('2025-02-28'), true);
  assert.equal(Model.validDate('2025-02-29'), false);
  assert.equal(Model.validDate('2028-02-29'), true);
  assert.equal(Model.addDays('2027-01-31', 1), '2027-02-01');
  assert.equal(Model.dayDifference('2027-01-01', '2027-01-11'), 10);
  assert.equal(Model.startOfWeek('2027-01-01'), '2026-12-28'); // Friday -> Monday
  assert.equal(Model.startOfWeek('2027-01-04'), '2027-01-04'); // Monday
});

test('validateBlock allows any valid date and detects overlaps', () => {
  const existing = [
    {
      id: 'b1',
      date: '2024-05-10',
      time: '10:00',
      courseId: '',
      title: 'Sabah bloğu',
      duration: 60,
      type: 'practice',
      done: false
    }
  ];

  // Different year (not locked to Oct/Nov 2026)
  assert.equal(
    Model.validateBlock(
      {
        id: 'b2',
        date: '2024-05-10',
        time: '11:00',
        courseId: '',
        title: 'Bitişik blok',
        duration: 45,
        type: 'review'
      },
      existing
    ),
    ''
  );

  // Overlapping block
  assert.notEqual(
    Model.validateBlock(
      {
        id: 'b3',
        date: '2024-05-10',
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

  // Past midnight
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

test('courseProgress and getOverallProgress never produce NaN on empty data', () => {
  const empty = Storage.createEmptyState();
  const overall = Model.getOverallProgress(empty);
  assert.deepEqual(overall, { total: 0, done: 0, remaining: 0, percent: 0 });

  const emptyCourseProgress = Model.courseProgress({
    topics: [],
    exerciseTarget: 0,
    exerciseCompleted: 0
  });
  assert.equal(emptyCourseProgress.percent, 0);

  const mixed = Model.courseProgress({
    topics: [
      { id: 't1', title: 'A', done: true, progress: 100 },
      { id: 't2', title: 'B', done: false, progress: 50 }
    ],
    exerciseTarget: 20,
    exerciseCompleted: 10
  });
  // (1 + 0.5 + 0.5) / 3 = 66.67% -> 67
  assert.equal(mixed.percent, 67);
});

test('getStudyHistory only returns active days instead of generating empty rows across years', () => {
  const state = Storage.createEmptyState();
  state.blocks.push({
    id: 'b1',
    date: '2025-01-10',
    time: '09:00',
    courseId: '',
    title: 'Eski çalışma',
    duration: 60,
    type: 'practice',
    done: true,
    actualDuration: 60,
    note: ''
  });
  state.studyLogs.push({
    id: 'l1',
    date: '2027-01-01',
    courseId: '',
    title: 'Bugünkü kayıt',
    minutes: 45,
    kind: 'study',
    note: ''
  });

  const rows = Model.getStudyHistory(state, '2027-01-01');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].date, '2027-01-01');
  assert.equal(rows[0].doneMinutes, 45);
  assert.equal(rows[1].date, '2025-01-10');
  assert.equal(rows[1].doneMinutes, 60);
});

test('weighted grade calculation and GPA handle partial weights and multiple items cleanly', () => {
  const course = {
    ects: 6,
    gradeComponents: [
      { id: 'mid', label: 'Vize', weight: 30 },
      { id: 'quiz', label: 'Quiz', weight: 20 },
      { id: 'final', label: 'Final', weight: 50 }
    ],
    grades: [
      { id: 'g1', componentId: 'mid', label: 'Vize 1', score: 80, maxScore: 100 },
      { id: 'g2', componentId: 'quiz', label: 'Quiz 1', score: 100, maxScore: 100 },
      { id: 'g3', componentId: 'quiz', label: 'Quiz 2', score: 80, maxScore: 100 }
    ]
  };

  const res = Model.calculateCourseGrade(course);
  // mid: 0.8 * 30 = 24; quiz avg 0.9 * 20 = 18; total earned 42 over 50 weight => 84 / 100 (BB, 3.0)
  assert.equal(res.gradedWeight, 50);
  assert.ok(Math.abs(res.current - 84) < 1e-9);
  assert.equal(res.letter, 'BB');
  assert.equal(res.points, 3.0);

  const gpa = Model.calculateSemesterGpa([
    course,
    { ects: 4, gradeComponents: [], grades: [{ id: 'g4', componentId: '', label: 'Proje', score: 95, maxScore: 100 }] }
  ]);
  // (3.0 * 6 + 4.0 * 4) / 10 = 3.4
  assert.ok(Math.abs(gpa.gpa - 3.4) < 1e-9);
  assert.equal(gpa.ects, 10);
  assert.equal(gpa.gradedCourses, 2);
});

test('habitStreak counts consecutive days ending today or yesterday', () => {
  assert.equal(Model.habitStreak(['2027-01-01', '2026-12-31', '2026-12-30'], '2027-01-01'), 3);
  assert.equal(Model.habitStreak(['2026-12-31', '2026-12-30'], '2027-01-01'), 2);
  assert.equal(Model.habitStreak(['2026-12-28'], '2027-01-01'), 0);
});

test('sample state and empty state both pass strict validation and contain no personal data', () => {
  const sample = Storage.createSampleState('2027-01-01');
  const empty = Storage.createEmptyState();
  assert.equal(Storage.validateState(sample), true);
  assert.equal(Storage.validateState(empty), true);

  const serialized = JSON.stringify(sample).toLowerCase();
  assert.equal(serialized.includes('mira'), false);
  assert.equal(serialized.includes('güneş'), false);
  assert.equal(serialized.includes('chatgpt'), false);
  assert.equal(serialized.includes('agu.edu.tr'), false);

  // Reject malformed backups
  assert.equal(Storage.validateState({ version: 1 }), false);
  assert.equal(Storage.validateState(null), false);
});
