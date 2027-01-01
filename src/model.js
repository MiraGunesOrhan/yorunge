(() => {
  'use strict';

  const COURSE_PALETTE = [
    { name: 'Mor', hex: '#7c6ab8' },
    { name: 'Kehribar', hex: '#b87d3b' },
    { name: 'Zümrüt', hex: '#3d8576' },
    { name: 'Mavi', hex: '#4f7fa3' },
    { name: 'Gül', hex: '#b35c73' },
    { name: 'Toprak', hex: '#8f6b56' },
    { name: 'Zeytin', hex: '#638047' },
    { name: 'İndigo', hex: '#5568a8' }
  ];

  const DEFAULT_COURSE_COLOR = '#3d8576';

  const GRADE_SCALE = [
    [90, 'AA', 4.0],
    [85, 'BA', 3.5],
    [80, 'BB', 3.0],
    [75, 'CB', 2.5],
    [70, 'CC', 2.0],
    [65, 'DC', 1.5],
    [60, 'DD', 1.0],
    [50, 'FD', 0.5],
    [0, 'FF', 0.0]
  ];

  const BLOCK_TYPES = {
    practice: 'Soru pratiği',
    topics: 'Konu / slayt',
    review: 'Tekrar ve kontrol'
  };

  const GOAL_CATEGORIES = {
    academic: 'Sınav',
    homework: 'Ödev',
    project: 'Proje',
    personal: 'Kişisel / Topluluk'
  };

  const PRIORITY_LABELS = {
    3: 'Yüksek',
    2: 'Orta',
    1: 'Düşük'
  };

  function uid(prefix = 'id') {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      return `${prefix}-${globalThis.crypto.randomUUID()}`;
    }
    return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
  }

  function todayLocal(now = new Date()) {
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const timestamp = Date.parse(`${value}T12:00:00Z`);
    if (Number.isNaN(timestamp)) return false;
    return new Date(timestamp).toISOString().slice(0, 10) === value;
  }

  function validTime(value) {
    return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  }

  function validColor(value) {
    return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
  }

  function timeToMinutes(time) {
    if (!validTime(time)) return null;
    return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  }

  function addDays(dateStr, delta) {
    const d = new Date(`${dateStr}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + delta);
    return d.toISOString().slice(0, 10);
  }

  function dayDifference(fromDate, toDate) {
    if (!validDate(fromDate) || !validDate(toDate)) return null;
    return Math.round(
      (Date.parse(`${toDate}T12:00:00Z`) - Date.parse(`${fromDate}T12:00:00Z`)) / 86400000
    );
  }

  function startOfWeek(dateStr) {
    const day = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
    const mondayOffset = (day + 6) % 7;
    return addDays(dateStr, -mondayOffset);
  }

  function formatDuration(minutes, compact = false) {
    const safe = Math.max(0, Math.round(Number(minutes) || 0));
    const h = Math.floor(safe / 60);
    const m = safe % 60;
    if (compact) {
      if (h && m) return `${h} sa ${m} dk`;
      if (h) return `${h} sa`;
      return `${m} dk`;
    }
    if (h && m) return `${h} saat ${m} dk`;
    if (h) return `${h} saat`;
    return `${m} dk`;
  }

  function validateBlock(block, existingBlocks = []) {
    if (!block || typeof block !== 'object') return 'Geçersiz çalışma bloğu.';
    if (typeof block.title !== 'string' || !block.title.trim() || block.title.trim().length > 120) {
      return 'Blok için kısa ve açıklayıcı bir başlık gir (en fazla 120 karakter).';
    }
    if (!validDate(block.date)) return 'Geçerli bir tarih seç.';
    if (!validTime(block.time)) return 'Geçerli bir başlangıç saati seç.';
    const duration = Number(block.duration);
    if (!Number.isInteger(duration) || duration < 10 || duration > 360 || duration % 5 !== 0) {
      return 'Süre 10 ile 360 dakika arasında, 5 dakikalık adımlarla olmalı.';
    }
    if (!Object.hasOwn(BLOCK_TYPES, block.type)) return 'Geçerli bir odak türü seç.';
    if (block.actualDuration !== null && block.actualDuration !== undefined) {
      const actual = Number(block.actualDuration);
      if (!Number.isInteger(actual) || actual < 0 || actual > 1440) {
        return 'Gerçekleşen süre 0 ile 1440 dakika arasında bir tam sayı olmalı.';
      }
    }
    if (block.note !== undefined && (typeof block.note !== 'string' || block.note.length > 500)) {
      return 'Not en fazla 500 karakter olabilir.';
    }
    const start = timeToMinutes(block.time);
    if (start + duration > 1440) return 'Çalışma bloğu aynı gün içinde bitmeli.';
    const overlaps = existingBlocks.some((other) => {
      if (!other || other.id === block.id || other.date !== block.date) return false;
      const otherStart = timeToMinutes(other.time);
      if (otherStart === null) return false;
      return start < otherStart + other.duration && start + duration > otherStart;
    });
    if (overlaps) return 'Bu saat aralığında başka bir çalışma bloğu var. Farklı bir saat seç.';
    return '';
  }

  function courseProgress(course) {
    const topics = Array.isArray(course?.topics) ? course.topics : [];
    const topicDone = topics.filter((t) => t.done).length;
    const topicPartial = topics
      .filter((t) => !t.done)
      .reduce((sum, t) => sum + Math.max(0, Math.min(100, Number(t.progress) || 0)) / 100, 0);

    const hasExercises = Number.isInteger(course?.exerciseTarget) && course.exerciseTarget > 0;
    const exTotal = hasExercises ? course.exerciseTarget : 0;
    const exDone = hasExercises ? Math.min(exTotal, Math.max(0, Number(course.exerciseCompleted) || 0)) : 0;

    // If topics exist, weight topics cleanly; if only exercises exist, use exercises; if both, combine.
    const totalUnits = topics.length + (hasExercises ? 1 : 0);
    const doneUnits = topicDone + topicPartial + (hasExercises ? exDone / exTotal : 0);
    const percent = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : 0;

    return {
      topicTotal: topics.length,
      topicDone,
      topicRemaining: topics.length - topicDone,
      hasExercises,
      exerciseTarget: exTotal,
      exerciseCompleted: exDone,
      exerciseRemaining: exTotal - exDone,
      percent: Math.max(0, Math.min(100, percent))
    };
  }

  function goalProgress(goal) {
    const steps = Array.isArray(goal?.steps) ? goal.steps : [];
    const done = steps.filter((s) => s.done).length;
    return {
      total: steps.length,
      done,
      remaining: steps.length - done,
      percent: steps.length > 0 ? Math.round((done / steps.length) * 100) : 0
    };
  }

  function getOverallProgress(state) {
    let total = 0;
    let done = 0;
    let partial = 0;

    for (const course of state.courses || []) {
      for (const topic of course.topics || []) {
        total += 1;
        if (topic.done) done += 1;
        else partial += Math.max(0, Math.min(100, Number(topic.progress) || 0)) / 100;
      }
    }
    for (const goal of state.goals || []) {
      for (const step of goal.steps || []) {
        total += 1;
        if (step.done) done += 1;
      }
    }

    return {
      total,
      done,
      remaining: total - done,
      percent: total > 0 ? Math.round(((done + partial) / total) * 100) : 0
    };
  }

  function blockEffectiveMinutes(block) {
    if (!block || !block.done) return 0;
    if (block.actualDuration !== null && block.actualDuration !== undefined) {
      return Math.max(0, Number(block.actualDuration) || 0);
    }
    return Math.max(0, Number(block.duration) || 0);
  }

  function getDailyStats(state, date) {
    const blocks = (state.blocks || []).filter((b) => b.date === date);
    const logs = (state.studyLogs || []).filter((l) => l.date === date);
    const completedBlocks = blocks.filter((b) => b.done);
    const studyLogs = logs.filter((l) => l.kind !== 'class');
    const classLogs = logs.filter((l) => l.kind === 'class');

    const blockMinutes = completedBlocks.reduce((sum, b) => sum + blockEffectiveMinutes(b), 0);
    const logMinutes = studyLogs.reduce((sum, l) => sum + (Number(l.minutes) || 0), 0);
    const classMinutes = classLogs.reduce((sum, l) => sum + (Number(l.minutes) || 0), 0);
    const plannedMinutes = blocks.filter((b) => !b.done).reduce((sum, b) => sum + (Number(b.duration) || 0), 0);

    return {
      date,
      doneSessions: completedBlocks.length + studyLogs.length,
      totalSessions: blocks.length + studyLogs.length,
      doneMinutes: blockMinutes + logMinutes,
      classMinutes,
      classSessions: classLogs.length,
      academicMinutes: blockMinutes + logMinutes + classMinutes,
      plannedMinutes
    };
  }

  function getStudyHistory(state, today) {
    const dateSet = new Set();
    for (const block of state.blocks || []) {
      if (validDate(block.date) && (block.done || block.date <= today)) {
        dateSet.add(block.date);
      }
    }
    for (const log of state.studyLogs || []) {
      if (validDate(log.date)) dateSet.add(log.date);
    }
    if (validDate(today)) {
      const todayStats = getDailyStats(state, today);
      if (todayStats.doneMinutes > 0 || todayStats.classMinutes > 0 || todayStats.plannedMinutes > 0) {
        dateSet.add(today);
      }
    }
    return [...dateSet]
      .sort((a, b) => b.localeCompare(a))
      .map((date) => getDailyStats(state, date));
  }

  function getPeriodTotals(historyRows, startDate, endDate) {
    let doneMinutes = 0;
    let classMinutes = 0;
    let sessions = 0;
    for (const row of historyRows) {
      if (startDate && row.date < startDate) continue;
      if (endDate && row.date > endDate) continue;
      doneMinutes += row.doneMinutes;
      classMinutes += row.classMinutes;
      sessions += row.doneSessions;
    }
    return {
      doneMinutes,
      classMinutes,
      academicMinutes: doneMinutes + classMinutes,
      sessions
    };
  }

  function getUpcomingMilestones(state, today) {
    const items = [];
    for (const course of state.courses || []) {
      if (!validDate(course.examDate)) continue;
      const progress = courseProgress(course);
      items.push({
        id: `course-exam-${course.id}`,
        kind: 'course',
        courseId: course.id,
        tag: course.short || course.name.slice(0, 6).toUpperCase(),
        color: course.color || DEFAULT_COURSE_COLOR,
        title: course.examLabel ? `${course.name} — ${course.examLabel}` : course.name,
        date: course.examDate,
        time: course.examTime || '',
        daysLeft: dayDifference(today, course.examDate),
        percent: progress.percent
      });
    }
    for (const goal of state.goals || []) {
      if (!validDate(goal.date)) continue;
      const linkedCourse = (state.courses || []).find((c) => c.id === goal.courseId);
      const progress = goalProgress(goal);
      items.push({
        id: `goal-milestone-${goal.id}`,
        kind: 'goal',
        goalId: goal.id,
        courseId: goal.courseId || '',
        tag: GOAL_CATEGORIES[goal.category] || 'Hedef',
        color: linkedCourse?.color || DEFAULT_COURSE_COLOR,
        title: goal.title,
        date: goal.date,
        time: '',
        daysLeft: dayDifference(today, goal.date),
        percent: progress.percent
      });
    }
    return items.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'tr'));
  }

  function recommendFocus(state, today) {
    const courses = state.courses || [];
    if (!courses.length) return null;

    const candidates = courses.map((course) => {
      const progress = courseProgress(course);
      const daysLeft = validDate(course.examDate) ? dayDifference(today, course.examDate) : null;
      const studiedToday =
        (state.blocks || [])
          .filter((b) => b.done && b.date === today && b.courseId === course.id)
          .reduce((sum, b) => sum + blockEffectiveMinutes(b), 0) +
        (state.studyLogs || [])
          .filter((l) => l.kind !== 'class' && l.date === today && l.courseId === course.id)
          .reduce((sum, l) => sum + (Number(l.minutes) || 0), 0);

      const hasWork = progress.topicRemaining > 0 || progress.exerciseRemaining > 0 || progress.topicTotal === 0;
      const urgency =
        daysLeft !== null && daysLeft >= 0 && daysLeft <= 14 ? (15 - daysLeft) * 1.2 : 0;
      const score =
        (hasWork ? 10 : -20) +
        (course.priority || 2) * 5 +
        urgency -
        Math.floor(studiedToday / 60) * 2;

      return { course, progress, daysLeft, score, hasWork };
    });

    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    if (!best || (!best.hasWork && best.daysLeft === null)) return null;
    return best;
  }

  function letterForScore(score) {
    const clamped = Math.max(0, Math.min(100, Number(score) || 0));
    const match = GRADE_SCALE.find(([minimum]) => clamped + 1e-9 >= minimum) || GRADE_SCALE[GRADE_SCALE.length - 1];
    return { letter: match[1], points: match[2] };
  }

  function calculateCourseGrade(course) {
    const components = Array.isArray(course?.gradeComponents) ? course.gradeComponents : [];
    const grades = Array.isArray(course?.grades) ? course.grades : [];
    const totalDefinedWeight = components.reduce((sum, c) => sum + (Number(c.weight) || 0), 0);

    let earned = 0;
    let gradedWeight = 0;

    if (components.length > 0) {
      for (const component of components) {
        const weight = Number(component.weight) || 0;
        if (weight <= 0) continue;
        const matching = grades.filter((g) => g.componentId === component.id);
        if (!matching.length) continue;
        const avgRatio =
          matching.reduce((sum, g) => {
            const max = Number(g.maxScore) > 0 ? Number(g.maxScore) : 100;
            return sum + (Number(g.score) || 0) / max;
          }, 0) / matching.length;
        earned += avgRatio * weight;
        gradedWeight += weight;
      }
    } else if (grades.length > 0) {
      const avgRatio =
        grades.reduce((sum, g) => {
          const max = Number(g.maxScore) > 0 ? Number(g.maxScore) : 100;
          return sum + (Number(g.score) || 0) / max;
        }, 0) / grades.length;
      earned = avgRatio * 100;
      gradedWeight = 100;
    }

    const current = gradedWeight > 0 ? (earned * 100) / gradedWeight : null;
    const scale = current !== null ? letterForScore(current) : null;

    return {
      totalDefinedWeight,
      gradedWeight,
      earned,
      current,
      letter: scale ? scale.letter : null,
      points: scale ? scale.points : null
    };
  }

  function calculateSemesterGpa(courses) {
    let weightedPoints = 0;
    let totalEcts = 0;
    let gradedCourses = 0;
    const list = Array.isArray(courses) ? courses : [];

    for (const course of list) {
      const result = calculateCourseGrade(course);
      const ects = Number(course.ects) > 0 ? Number(course.ects) : 0;
      if (result.points === null || ects <= 0) continue;
      weightedPoints += result.points * ects;
      totalEcts += ects;
      gradedCourses += 1;
    }

    return {
      gpa: totalEcts > 0 ? weightedPoints / totalEcts : null,
      gradedCourses,
      totalCourses: list.length,
      ects: totalEcts
    };
  }

  function habitStreak(days, today) {
    if (!Array.isArray(days) || !days.length || !validDate(today)) return 0;
    const daySet = new Set(days.filter(validDate));
    let cursor = daySet.has(today) ? today : addDays(today, -1);
    let streak = 0;
    while (daySet.has(cursor)) {
      streak += 1;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  const YorungeModel = {
    COURSE_PALETTE,
    DEFAULT_COURSE_COLOR,
    GRADE_SCALE,
    BLOCK_TYPES,
    GOAL_CATEGORIES,
    PRIORITY_LABELS,
    uid,
    todayLocal,
    validDate,
    validTime,
    validColor,
    timeToMinutes,
    addDays,
    dayDifference,
    startOfWeek,
    formatDuration,
    validateBlock,
    courseProgress,
    goalProgress,
    getOverallProgress,
    blockEffectiveMinutes,
    getDailyStats,
    getStudyHistory,
    getPeriodTotals,
    getUpcomingMilestones,
    recommendFocus,
    letterForScore,
    calculateCourseGrade,
    calculateSemesterGpa,
    habitStreak
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = YorungeModel;
  } else {
    globalThis.YorungeModel = YorungeModel;
  }
})();
