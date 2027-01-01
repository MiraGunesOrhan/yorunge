(() => {
  'use strict';

  const SCHEMA_VERSION = 2;

  const COURSE_PALETTE = [
    { name: 'Zümrüt', hex: '#2e7d6b' },
    { name: 'Mor', hex: '#7c6ab8' },
    { name: 'Kehribar', hex: '#b87d3b' },
    { name: 'Mavi', hex: '#4f7fa3' },
    { name: 'Gül', hex: '#b35c73' },
    { name: 'Toprak', hex: '#8f6b56' },
    { name: 'Zeytin', hex: '#638047' },
    { name: 'İndigo', hex: '#5568a8' }
  ];

  const DEFAULT_COURSE_COLOR = '#2e7d6b';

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
    topics: 'Konu / kaynak',
    review: 'Tekrar ve kontrol'
  };

  const BLOCK_STATUSES = {
    planned: 'Planlandı',
    done: 'Tamamlandı',
    missed: 'Tamamlanmadı'
  };

  const GOAL_CATEGORIES = {
    academic: 'Sınav',
    homework: 'Ödev',
    project: 'Proje',
    personal: 'Kişisel / Genel'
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

  function timeLocal(now = new Date()) {
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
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

  function formatClockSeconds(totalSeconds) {
    const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = safe % 60;
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  }

  // Stopwatch helpers (100ms display precision + split laps)
  function computeStopwatchMs(stopwatch, nowMs = Date.now()) {
    if (!stopwatch || typeof stopwatch !== 'object') return 0;
    const base = Math.max(0, Number(stopwatch.elapsedMs) || 0);
    if (stopwatch.status === 'running' && typeof stopwatch.startedAt === 'number') {
      return base + Math.max(0, nowMs - stopwatch.startedAt);
    }
    return base;
  }

  function formatStopwatchMs(ms) {
    const safe = Math.max(0, Math.floor(Number(ms) || 0));
    const totalSeconds = Math.floor(safe / 1000);
    const tenths = Math.floor((safe % 1000) / 100);
    return `${formatClockSeconds(totalSeconds)}.${tenths}`;
  }

  function recordStopwatchLap(stopwatch, nowMs = Date.now()) {
    const totalMs = computeStopwatchMs(stopwatch, nowMs);
    const existingLaps = Array.isArray(stopwatch?.laps) ? stopwatch.laps : [];
    const prevTotal = existingLaps.length > 0 ? Number(existingLaps[existingLaps.length - 1].totalMs) || 0 : 0;
    const splitMs = Math.max(0, totalMs - prevTotal);
    return {
      id: uid('lap'),
      number: existingLaps.length + 1,
      totalMs,
      splitMs
    };
  }

  // Live session calculation: break time is excluded from net study duration.
  function computeSessionTiming(session, nowMs = Date.now()) {
    if (!session || typeof session.startedAt !== 'number') {
      return { netMs: 0, breakMs: 0, netMinutes: 0, breakMinutes: 0 };
    }
    const baseBreakMs = Math.max(0, Number(session.totalBreakMs) || 0);
    const ongoingBreakMs =
      session.status === 'paused' && typeof session.pausedAt === 'number'
        ? Math.max(0, nowMs - session.pausedAt)
        : 0;
    const totalBreakMs = baseBreakMs + ongoingBreakMs;
    const elapsedMs = Math.max(0, nowMs - session.startedAt);
    const netMs = Math.max(0, elapsedMs - totalBreakMs);
    return {
      netMs,
      breakMs: totalBreakMs,
      netMinutes: Math.round(netMs / 60000),
      breakMinutes: Math.round(totalBreakMs / 60000)
    };
  }

  function finalizeSessionToLog(session, nowMs = Date.now(), existingLogs = []) {
    if (!session || typeof session.id !== 'string') return null;
    if (existingLogs.some((l) => l.sessionId === session.id || l.id === session.id)) {
      return null; // Prevent duplicate save of the same session
    }
    const timing = computeSessionTiming(session, nowMs);
    const netMinutes = Math.max(1, timing.netMinutes);
    const startDateObj = new Date(session.startedAt);
    const endDateObj = new Date(nowMs);
    return {
      id: uid('log'),
      sessionId: session.id,
      date: todayLocal(endDateObj),
      courseId: session.courseId || '',
      topicId: session.topicId || '',
      title: (session.title || 'Odak çalışma oturumu').trim(),
      minutes: netMinutes,
      breakMinutes: timing.breakMinutes,
      startTime: timeLocal(startDateObj),
      endTime: timeLocal(endDateObj),
      kind: 'study',
      note: (session.note || '').trim()
    };
  }

  function normalizeBlockStatus(block) {
    if (block?.status && Object.hasOwn(BLOCK_STATUSES, block.status)) return block.status;
    return block?.done ? 'done' : 'planned';
  }

  function validateBlockCode(block, existingBlocks = []) {
    if (!block || typeof block !== 'object') return 'valInvalidBlock';
    if (typeof block.title !== 'string' || !block.title.trim() || block.title.trim().length > 120) {
      return 'valBlockTitle';
    }
    if (!validDate(block.date)) return 'valBlockDate';
    if (!validTime(block.time)) return 'valBlockTime';
    const duration = Number(block.duration);
    if (!Number.isInteger(duration) || duration < 10 || duration > 360 || duration % 5 !== 0) {
      return 'valBlockDuration';
    }
    if (!Object.hasOwn(BLOCK_TYPES, block.type)) return 'valBlockType';
    if (block.status !== undefined && !Object.hasOwn(BLOCK_STATUSES, block.status)) {
      return 'valBlockStatus';
    }
    if (block.actualDuration !== null && block.actualDuration !== undefined) {
      const actual = Number(block.actualDuration);
      if (!Number.isInteger(actual) || actual < 0 || actual > 1440) {
        return 'valBlockActual';
      }
    }
    if (block.note !== undefined && (typeof block.note !== 'string' || block.note.length > 500)) {
      return 'valBlockNote';
    }
    const start = timeToMinutes(block.time);
    if (start + duration > 1440) return 'valBlockMidnight';
    const overlaps = existingBlocks.some((other) => {
      if (!other || other.id === block.id || other.date !== block.date) return false;
      const otherStart = timeToMinutes(other.time);
      if (otherStart === null) return false;
      return start < otherStart + other.duration && start + duration > otherStart;
    });
    if (overlaps) return 'valBlockOverlap';
    return '';
  }

  function validateBlock(block, existingBlocks = [], lang = 'tr') {
    const code = validateBlockCode(block, existingBlocks);
    if (!code) return '';
    const i18n =
      typeof module !== 'undefined' && module.exports
        ? require('./i18n.js')
        : globalThis.YorungeI18n;
    if (i18n && typeof i18n.t === 'function') {
      return i18n.t(lang, code);
    }
    return code;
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

    for (const course of (state.courses || []).filter((c) => !c.archived)) {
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
    if (!block || normalizeBlockStatus(block) !== 'done') return 0;
    if (block.actualDuration !== null && block.actualDuration !== undefined) {
      return Math.max(0, Number(block.actualDuration) || 0);
    }
    return Math.max(0, Number(block.duration) || 0);
  }

  function getDailyStats(state, date) {
    const blocks = (state.blocks || []).filter((b) => b.date === date);
    const logs = (state.studyLogs || []).filter((l) => l.date === date);
    const completedBlocks = blocks.filter((b) => normalizeBlockStatus(b) === 'done');
    const studyLogs = logs.filter((l) => l.kind !== 'class');
    const classLogs = logs.filter((l) => l.kind === 'class');

    const blockMinutes = completedBlocks.reduce((sum, b) => sum + blockEffectiveMinutes(b), 0);
    const logMinutes = studyLogs.reduce((sum, l) => sum + (Number(l.minutes) || 0), 0);
    const classMinutes = classLogs.reduce((sum, l) => sum + (Number(l.minutes) || 0), 0);
    const plannedTotalMinutes = blocks.reduce((sum, b) => sum + (Number(b.duration) || 0), 0);
    const plannedRemainingMinutes = blocks
      .filter((b) => normalizeBlockStatus(b) === 'planned')
      .reduce((sum, b) => sum + (Number(b.duration) || 0), 0);

    return {
      date,
      doneSessions: completedBlocks.length + studyLogs.length,
      totalSessions: blocks.length + studyLogs.length,
      doneMinutes: blockMinutes + logMinutes,
      classMinutes,
      classSessions: classLogs.length,
      academicMinutes: blockMinutes + logMinutes + classMinutes,
      plannedTotalMinutes,
      plannedMinutes: plannedRemainingMinutes
    };
  }

  function getStudyHistory(state, today) {
    const dateSet = new Set();
    for (const block of state.blocks || []) {
      if (validDate(block.date) && (normalizeBlockStatus(block) === 'done' || block.date <= today)) {
        dateSet.add(block.date);
      }
    }
    for (const log of state.studyLogs || []) {
      if (validDate(log.date)) dateSet.add(log.date);
    }
    if (validDate(today)) {
      const todayStats = getDailyStats(state, today);
      if (todayStats.doneMinutes > 0 || todayStats.classMinutes > 0 || todayStats.plannedTotalMinutes > 0) {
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
    let plannedTotalMinutes = 0;
    let sessions = 0;
    for (const row of historyRows) {
      if (startDate && row.date < startDate) continue;
      if (endDate && row.date > endDate) continue;
      doneMinutes += row.doneMinutes;
      classMinutes += row.classMinutes;
      plannedTotalMinutes += row.plannedTotalMinutes || 0;
      sessions += row.doneSessions;
    }
    return {
      doneMinutes,
      classMinutes,
      academicMinutes: doneMinutes + classMinutes,
      plannedTotalMinutes,
      sessions
    };
  }

  // Last 4 weeks breakdown (oldest to newest, Monday-Sunday windows).
  function getLastFourWeeks(state, today) {
    const currentWeekStart = startOfWeek(today);
    const weeks = [];
    for (let offset = 3; offset >= 0; offset -= 1) {
      const wStart = addDays(currentWeekStart, -offset * 7);
      const wEnd = addDays(wStart, 6);
      let doneMinutes = 0;
      let plannedMinutes = 0;
      let sessions = 0;
      for (let d = 0; d < 7; d += 1) {
        const day = addDays(wStart, d);
        const daily = getDailyStats(state, day);
        doneMinutes += daily.doneMinutes;
        plannedMinutes += daily.plannedTotalMinutes;
        sessions += daily.doneSessions;
      }
      weeks.push({
        startDate: wStart,
        endDate: wEnd,
        doneMinutes,
        plannedMinutes,
        sessions,
        isCurrent: offset === 0
      });
    }
    return weeks;
  }

  // Course/area time distribution from actual completed study blocks + study logs (includes archived courses!).
  function getCourseTimeDistribution(state, startDate = null, endDate = null) {
    const byId = new Map();
    const courseLookup = new Map((state.courses || []).map((c) => [c.id, c]));

    const addMinutes = (courseId, minutes) => {
      if (minutes <= 0) return;
      const key = courseId && courseLookup.has(courseId) ? courseId : '__general__';
      byId.set(key, (byId.get(key) || 0) + minutes);
    };

    for (const block of state.blocks || []) {
      if (normalizeBlockStatus(block) !== 'done') continue;
      if (startDate && block.date < startDate) continue;
      if (endDate && block.date > endDate) continue;
      addMinutes(block.courseId, blockEffectiveMinutes(block));
    }
    for (const log of state.studyLogs || []) {
      if (log.kind === 'class') continue;
      if (startDate && log.date < startDate) continue;
      if (endDate && log.date > endDate) continue;
      addMinutes(log.courseId, Number(log.minutes) || 0);
    }

    let totalMinutes = 0;
    for (const mins of byId.values()) totalMinutes += mins;

    return [...byId.entries()]
      .map(([key, minutes]) => {
        const course = key === '__general__' ? null : courseLookup.get(key);
        return {
          courseId: key,
          name: course ? (course.archived ? `${course.name} (Arşiv)` : course.name) : 'Genel çalışma',
          short: course ? course.short || course.name.slice(0, 6) : 'Genel',
          color: course?.color || DEFAULT_COURSE_COLOR,
          archived: Boolean(course?.archived),
          minutes,
          percent: totalMinutes > 0 ? Math.round((minutes / totalMinutes) * 100) : 0
        };
      })
      .sort((a, b) => b.minutes - a.minutes);
  }

  function getWeeklyTargetMinutes(state) {
    const activeCourses = (state.courses || []).filter((c) => !c.archived);
    const courseSum = activeCourses.reduce((sum, c) => sum + (Number(c.weeklyTargetMinutes) || 0), 0);
    if (courseSum > 0) return courseSum;
    return Number(state.profile?.dailyGoalMinutes) > 0 ? Number(state.profile.dailyGoalMinutes) * 7 : 0;
  }

  function getMilestonesSplit(state, today) {
    const all = [];
    for (const course of (state.courses || []).filter((c) => !c.archived)) {
      if (!validDate(course.examDate)) continue;
      const progress = courseProgress(course);
      all.push({
        id: `course-exam-${course.id}`,
        kind: 'course',
        courseId: course.id,
        tag: course.short || course.name.slice(0, 6).toLocaleUpperCase('tr-TR'),
        color: course.color || DEFAULT_COURSE_COLOR,
        priority: course.priority || 2,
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
      all.push({
        id: `goal-milestone-${goal.id}`,
        kind: 'goal',
        goalId: goal.id,
        courseId: goal.courseId || '',
        tag: GOAL_CATEGORIES[goal.category] || 'Hedef',
        color: linkedCourse?.color || DEFAULT_COURSE_COLOR,
        priority: goal.priority || 2,
        title: goal.title,
        date: goal.date,
        time: '',
        daysLeft: dayDifference(today, goal.date),
        percent: progress.percent
      });
    }
    const upcoming = all
      .filter((item) => item.daysLeft !== null && item.daysLeft >= 0)
      .sort((a, b) => a.date.localeCompare(b.date) || b.priority - a.priority);
    const past = all
      .filter((item) => item.daysLeft !== null && item.daysLeft < 0)
      .sort((a, b) => b.date.localeCompare(a.date));
    return { upcoming, past };
  }

  function recommendFocus(state, today) {
    const activeCourses = (state.courses || []).filter((c) => !c.archived);
    if (!activeCourses.length) return null;

    const candidates = activeCourses.map((course) => {
      const progress = courseProgress(course);
      const daysLeft = validDate(course.examDate) ? dayDifference(today, course.examDate) : null;
      const studiedToday =
        (state.blocks || [])
          .filter((b) => normalizeBlockStatus(b) === 'done' && b.date === today && b.courseId === course.id)
          .reduce((sum, b) => sum + blockEffectiveMinutes(b), 0) +
        (state.studyLogs || [])
          .filter((l) => l.kind !== 'class' && l.date === today && l.courseId === course.id)
          .reduce((sum, l) => sum + (Number(l.minutes) || 0), 0);

      const hasWork = progress.topicRemaining > 0 || progress.exerciseRemaining > 0 || progress.topicTotal === 0;
      const urgency = daysLeft !== null && daysLeft >= 0 && daysLeft <= 14 ? (15 - daysLeft) * 1.2 : 0;
      const score =
        (hasWork ? 10 : -20) +
        (course.priority || 2) * 5 +
        urgency -
        Math.floor(studiedToday / 60) * 2;

      return { course, progress, daysLeft, score, hasWork };
    });

    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    if (!best || (!best.hasWork && (best.daysLeft === null || best.daysLeft < 0))) return null;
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
    const weightValid = components.length === 0 || Math.abs(totalDefinedWeight - 100) <= 0.01;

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
      weightValid,
      gradedWeight,
      earned,
      current,
      letter: scale ? scale.letter : null,
      points: scale ? scale.points : null
    };
  }

  function calculateSemesterGpa(courses) {
    let weightedPoints = 0;
    let weightedScore = 0;
    let totalEcts = 0;
    let gradedCourses = 0;
    const list = (Array.isArray(courses) ? courses : []).filter((c) => !c.archived);

    for (const course of list) {
      const result = calculateCourseGrade(course);
      const ects = Number(course.ects) > 0 ? Number(course.ects) : 0;
      if (result.current === null || ects <= 0) continue;
      weightedPoints += result.points * ects;
      weightedScore += result.current * ects;
      totalEcts += ects;
      gradedCourses += 1;
    }

    return {
      gpa: totalEcts > 0 ? weightedPoints / totalEcts : null,
      avg100: totalEcts > 0 ? weightedScore / totalEcts : null,
      gradedCourses,
      totalCourses: list.length,
      ects: totalEcts
    };
  }

  function getBookProgress(book, readingLogs = []) {
    const logs = readingLogs.filter((l) => l.bookId === book.id);
    const pagesRead = logs.reduce((sum, l) => sum + (Number(l.pages) || 0), 0);
    const minutesRead = logs.reduce((sum, l) => sum + (Number(l.minutes) || 0), 0);
    const totalPages = Number(book.totalPages) > 0 ? Number(book.totalPages) : 0;
    const percent = totalPages > 0 ? Math.min(100, Math.round((pagesRead / totalPages) * 100)) : 0;
    return {
      pagesRead,
      minutesRead,
      totalPages,
      percent,
      sessions: logs.length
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

  function getOnboardingStatus(state) {
    const hasCourse = (state.courses || []).length > 0;
    const hasTopic = (state.courses || []).some((c) => (c.topics || []).length > 0);
    const hasScheduleOrSession = (state.blocks || []).length > 0 || (state.studyLogs || []).length > 0;
    const hasGoalOrReading = (state.goals || []).length > 0 || (state.readingBooks || []).length > 0;
    const steps = [
      { id: 'course', label: 'İlk ders / öğrenme alanını oluştur', done: hasCourse },
      { id: 'topic', label: 'Alanına en az bir konu veya adım ekle', done: hasTopic },
      { id: 'plan', label: 'Bir çalışma bloğu planla veya zamanlayıcıyla oturum kaydet', done: hasScheduleOrSession },
      { id: 'extra', label: 'İstersen bir sınav/hedef veya kitap ekle', done: hasGoalOrReading }
    ];
    const doneCount = steps.filter((s) => s.done).length;
    return { steps, doneCount, total: steps.length, allDone: doneCount === steps.length };
  }

  const YorungeModel = {
    SCHEMA_VERSION,
    COURSE_PALETTE,
    DEFAULT_COURSE_COLOR,
    GRADE_SCALE,
    BLOCK_TYPES,
    BLOCK_STATUSES,
    GOAL_CATEGORIES,
    PRIORITY_LABELS,
    uid,
    todayLocal,
    timeLocal,
    validDate,
    validTime,
    validColor,
    timeToMinutes,
    addDays,
    dayDifference,
    startOfWeek,
    formatDuration,
    formatClockSeconds,
    computeStopwatchMs,
    formatStopwatchMs,
    recordStopwatchLap,
    computeSessionTiming,
    finalizeSessionToLog,
    normalizeBlockStatus,
    validateBlockCode,
    validateBlock,
    courseProgress,
    goalProgress,
    getOverallProgress,
    blockEffectiveMinutes,
    getDailyStats,
    getStudyHistory,
    getPeriodTotals,
    getLastFourWeeks,
    getCourseTimeDistribution,
    getWeeklyTargetMinutes,
    getMilestonesSplit,
    recommendFocus,
    letterForScore,
    calculateCourseGrade,
    calculateSemesterGpa,
    getBookProgress,
    habitStreak,
    getOnboardingStatus
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = YorungeModel;
  } else {
    globalThis.YorungeModel = YorungeModel;
  }
})();
