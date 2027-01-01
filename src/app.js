(() => {
  'use strict';

  const I18n = globalThis.YorungeI18n;
  const Model = globalThis.YorungeModel;
  const Storage = globalThis.YorungeStorage;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const DAYS_SHORT = {
    tr: ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'],
    en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  };

  let lang = I18n.loadLanguage(window.localStorage);

  function t(key, params = {}) {
    return I18n.t(lang, key, params);
  }

  function fmtDur(minutes, compact = false) {
    return I18n.formatDuration(minutes, compact, lang);
  }

  function localeCode() {
    return lang === 'en' ? 'en-US' : 'tr-TR';
  }

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'className') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'style' && typeof value === 'object') {
        for (const [sKey, sVal] of Object.entries(value)) {
          if (sKey.startsWith('--')) node.style.setProperty(sKey, sVal);
          else node.style[sKey] = sVal;
        }
      } else if (key.startsWith('on') && typeof value === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (key in node && key !== 'list' && key !== 'type' && key !== 'role') {
        node[key] = value;
      } else {
        node.setAttribute(key, value === true ? '' : String(value));
      }
    }
    const list = Array.isArray(children) ? children : [children];
    for (const child of list) {
      if (child === null || child === undefined || child === false) continue;
      node.append(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return node;
  }

  function clear(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function parseUtcDate(dateStr) {
    return new Date(`${dateStr}T12:00:00Z`);
  }

  function formatDateLong(dateStr) {
    if (!Model.validDate(dateStr)) return '';
    return new Intl.DateTimeFormat(localeCode(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(parseUtcDate(dateStr));
  }

  function formatDateShort(dateStr) {
    if (!Model.validDate(dateStr)) return '';
    return new Intl.DateTimeFormat(localeCode(), {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC'
    }).format(parseUtcDate(dateStr));
  }

  function formatMonthYear(dateStr) {
    return new Intl.DateTimeFormat(localeCode(), {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(parseUtcDate(dateStr));
  }

  function formatWeekLabel(weekStartDate) {
    const weekEnd = Model.addDays(weekStartDate, 6);
    const sameMonth = weekStartDate.slice(0, 7) === weekEnd.slice(0, 7);
    if (sameMonth) {
      const startDay = Number(weekStartDate.slice(8, 10));
      const endDay = Number(weekEnd.slice(8, 10));
      return `${startDay}–${endDay} ${formatMonthYear(weekStartDate)}`;
    }
    return `${formatDateShort(weekStartDate)} – ${formatDateShort(weekEnd)} ${weekEnd.slice(0, 4)}`;
  }

  function formatDaysLeft(days) {
    if (days === null || days === undefined) return t('daysLeftNone');
    if (days === 0) return t('daysLeftToday');
    if (days === 1) return t('daysLeftTomorrow');
    if (days > 1) return t('daysLeftFuture', { days });
    return t('daysLeftPast', { days: Math.abs(days) });
  }

  function formatScore(value) {
    if (value === null || value === undefined || Number.isNaN(value)) return '—';
    return Number(value).toLocaleString(localeCode(), { maximumFractionDigits: 1 });
  }

  function priorityLabel(level) {
    if (level === 3) return t('priorityHigh');
    if (level === 1) return t('priorityLow');
    return t('priorityMedium');
  }

  function blockTypeLabel(type) {
    if (type === 'practice') return t('blockTypePractice');
    if (type === 'topics') return t('blockTypeTopics');
    return t('blockTypeReview');
  }

  function goalCategoryLabel(cat) {
    if (cat === 'academic') return t('goalCatAcademic');
    if (cat === 'homework') return t('goalCatHomework');
    if (cat === 'project') return t('goalCatProject');
    return t('goalCatPersonal');
  }

  function localizedDefaultText(value, trDefault, key) {
    if (!value || value === trDefault || value === I18n.MESSAGES.en[key] || value === I18n.MESSAGES.tr[key]) {
      return t(key);
    }
    return value;
  }

  function initials(name) {
    const words = String(name || 'YO')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!words.length) return 'YO';
    return words
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toLocaleUpperCase(localeCode());
  }

  // Application state & session context
  const today = Model.todayLocal();
  const loadResult = Storage.loadState(window.localStorage);
  let state = loadResult.state;
  let storageAvailable = loadResult.available;

  let selectedDate = today;
  let weekStart = Model.startOfWeek(today);
  let habitWeekStart = Model.startOfWeek(today);
  let toastTimer = null;
  let timerInterval = null;
  let stopwatchInterval = null;
  let lastUndoSnapshot = null;
  let installPromptEvent = null;

  // Dialog editing cursors
  let editingBlockId = null;
  let editingLogId = null;
  let editingCourseId = null;
  let selectedCourseColor = Model.DEFAULT_COURSE_COLOR;
  let editingTopicContext = null;
  let editingGoalId = null;
  let editingBookId = null;
  let editingReadingLogId = null;
  let editingHabitId = null;
  let activeGradeCourseId = null;

  // Optional On-Device AI state
  let aiSession = null;
  let aiBusy = false;
  let aiChecked = false;
  let aiSupported = false;

  function cloneState(s) {
    return JSON.parse(JSON.stringify(s));
  }

  function ensureStopwatchState() {
    if (!state.stopwatch || typeof state.stopwatch !== 'object') {
      state.stopwatch = { status: 'idle', elapsedMs: 0, startedAt: null, laps: [] };
    }
    return state.stopwatch;
  }

  function setSaveStatus(text, isWarning = false) {
    const badge = $('#save-status');
    if (!badge) return;
    badge.textContent = text;
    badge.classList.toggle('warning', isWarning);
  }

  function persist(message = '', allowUndo = false, prevSnapshot = null) {
    const ok = storageAvailable ? Storage.saveState(window.localStorage, state) : false;
    if (ok) {
      setSaveStatus(t('saveStatusOk'));
    } else {
      setSaveStatus(t('saveStatusWarn'), true);
    }
    if (allowUndo && prevSnapshot) {
      lastUndoSnapshot = prevSnapshot;
    } else if (message) {
      lastUndoSnapshot = null;
    }
    if (message) {
      showToast(message, allowUndo && Boolean(prevSnapshot));
    }
  }

  function showToast(message, withUndo = false) {
    const toast = $('#toast');
    if (!toast) return;
    clear(toast);
    toast.append(el('span', { text: message }));
    if (withUndo && lastUndoSnapshot) {
      toast.append(
        el('button', {
          type: 'button',
          className: 'toast-undo',
          text: t('undoBtn'),
          onClick: () => {
            if (!lastUndoSnapshot) return;
            state = lastUndoSnapshot;
            lastUndoSnapshot = null;
            Storage.saveState(window.localStorage, state);
            renderAll();
            showToast(t('toastUndoDone'));
          }
        })
      );
    }
    toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('visible');
    }, withUndo ? 6000 : 3600);
  }

  function setLanguage(nextLang) {
    const normalized = I18n.normalizeLang(nextLang);
    if (normalized === lang) return;
    lang = normalized;
    I18n.saveLanguage(window.localStorage, lang);
    aiChecked = false;
    aiSession = null;
    applyStaticTranslations();
    renderAll();
    if (!$('#ai-panel').hidden) {
      initOnDeviceAI();
    }
    showToast(t('toastLangChanged'));
  }

  function applyStaticTranslations() {
    document.documentElement.lang = lang;
    document.title = t('pageTitle');
    $$('[data-i18n]').forEach((node) => {
      const key = node.getAttribute('data-i18n');
      if (key) node.textContent = t(key);
    });
    $$('[data-i18n-placeholder]').forEach((node) => {
      const key = node.getAttribute('data-i18n-placeholder');
      if (key) node.setAttribute('placeholder', t(key));
    });
    $$('[data-i18n-aria]').forEach((node) => {
      const key = node.getAttribute('data-i18n-aria');
      if (key) node.setAttribute('aria-label', t(key));
    });
    if (typeof globalThis.__yorungeApplyTheme === 'function') {
      globalThis.__yorungeApplyTheme();
    }
    $('#lang-btn-tr').classList.toggle('active-filter', lang === 'tr');
    $('#lang-btn-en').classList.toggle('active-filter', lang === 'en');
    setSaveStatus(storageAvailable ? t('saveStatusOk') : t('saveStatusClosed'), !storageAvailable);
  }

  function activeCourses() {
    return (state.courses || []).filter((c) => !c.archived);
  }

  function archivedCourses() {
    return (state.courses || []).filter((c) => c.archived);
  }

  function findCourse(id) {
    return (state.courses || []).find((c) => c.id === id) || null;
  }

  function populateCourseSelect(selectEl, selectedId = '', includeGeneral = true, includeArchivedSelected = true) {
    if (!selectEl) return;
    clear(selectEl);
    if (includeGeneral) {
      selectEl.append(el('option', { value: '', text: t('selectGeneralCourse') }));
    }
    for (const course of activeCourses()) {
      selectEl.append(
        el('option', {
          value: course.id,
          text: course.short ? `${course.short} — ${course.name}` : course.name
        })
      );
    }
    if (includeArchivedSelected && selectedId) {
      const archivedMatch = archivedCourses().find((c) => c.id === selectedId);
      if (archivedMatch) {
        selectEl.append(
          el('option', {
            value: archivedMatch.id,
            text: t('distArchivedLabel', { name: archivedMatch.name })
          })
        );
      }
    }
    selectEl.value = selectedId || '';
  }

  function populateTopicSelect(selectEl, courseId, selectedTopicId = '') {
    if (!selectEl) return;
    clear(selectEl);
    selectEl.append(el('option', { value: '', text: t('selectNoTopic') }));
    const course = findCourse(courseId);
    if (course && Array.isArray(course.topics)) {
      for (const topic of course.topics) {
        selectEl.append(
          el('option', {
            value: topic.id,
            text: topic.done ? `✓ ${topic.title}` : topic.title
          })
        );
      }
    }
    selectEl.value = selectedTopicId || '';
  }

  // ==================== RENDERERS ====================

  function renderProfileAndHeader() {
    const name = localizedDefaultText(state.profile.name, 'Çalışma Alanım', 'defaultProfileName');
    const period = localizedDefaultText(state.profile.period, 'Kişisel Öğrenme Planı', 'defaultProfilePeriod');
    const subtitle = localizedDefaultText(
      state.profile.subtitle,
      'Kendi derslerini, konularını ve çalışma ritmini oluştur.',
      'defaultProfileSubtitle'
    );

    $('#profile-avatar').textContent = initials(name);
    $('#sidebar-name').textContent = name;
    $('#sidebar-period').textContent = period;
    $('#breadcrumb-name').textContent = name;
    $('#breadcrumb-period').textContent = period;
    $('#today-label').textContent = t('todayPrefix', { date: formatDateLong(today).toLocaleUpperCase(localeCode()) });
    $('#intro-subtitle').textContent = subtitle;
  }

  function renderOnboarding() {
    const card = $('#onboarding-card');
    const reopenTop = $('#reopen-guide-top');
    const dismissed = Boolean(state.ui?.onboardingDismissed);
    card.hidden = dismissed;
    reopenTop.hidden = !dismissed;

    const status = Model.getOnboardingStatus(state);
    const stepLabels = {
      course: t('onboardingStepCourse'),
      topic: t('onboardingStepTopic'),
      plan: t('onboardingStepPlan'),
      extra: t('onboardingStepExtra')
    };
    const stepsContainer = $('#onboarding-steps');
    clear(stepsContainer);
    status.steps.forEach((step, idx) => {
      stepsContainer.append(
        el('div', { className: `onboarding-step${step.done ? ' done' : ''}` }, [
          el('span', { className: 'step-badge', text: step.done ? '✓' : String(idx + 1) }),
          el('span', { text: stepLabels[step.id] || step.label })
        ])
      );
    });
  }

  function renderFocusBanner() {
    const rec = Model.recommendFocus(state, today);
    const titleEl = $('#focus-title');
    const descEl = $('#focus-description');
    const btnEl = $('#focus-action');
    const countDaysEl = $('#countdown-days');
    const countLabelEl = $('#countdown-label');

    const { upcoming } = Model.getMilestonesSplit(state, today);
    if (upcoming.length > 0) {
      const next = upcoming[0];
      countDaysEl.textContent = next.daysLeft === 0 ? '0' : String(next.daysLeft);
      countLabelEl.textContent =
        next.daysLeft === 0
          ? t('countdownToday', { title: next.title })
          : t('countdownNext', { title: next.title, date: formatDateShort(next.date) });
    } else {
      countDaysEl.textContent = '—';
      countLabelEl.textContent = t('countdownNone');
    }

    if (!activeCourses().length) {
      titleEl.textContent = t('focusEmptyTitle');
      descEl.textContent = t('focusEmptyDesc');
      btnEl.textContent = t('focusEmptyBtn');
      btnEl.onclick = () => openCourseDialog();
      return;
    }

    if (!rec) {
      titleEl.textContent = t('focusAllDoneTitle');
      descEl.textContent = t('focusAllDoneDesc');
      btnEl.textContent = t('focusAllDoneBtn');
      btnEl.onclick = () => openBlockDialog({ date: selectedDate });
      return;
    }

    const { course, progress, daysLeft } = rec;
    const nextTopic = (course.topics || []).find((tp) => !tp.done);
    titleEl.textContent = nextTopic
      ? `${course.name}: ${nextTopic.title}`
      : t('focusCourseTitle', { course: course.name });

    const parts = [];
    if (daysLeft !== null && daysLeft >= 0) {
      parts.push(
        t('focusDeadlineHint', {
          label: course.examLabel || t('targetDateDefault'),
          days: formatDaysLeft(daysLeft).toLocaleLowerCase(localeCode())
        })
      );
    }
    if (progress.topicTotal > 0) {
      parts.push(t('focusTopicsWaiting', { remaining: progress.topicRemaining, percent: progress.percent }));
    } else {
      parts.push(t('focusNoTopicsHint'));
    }
    descEl.textContent = parts.join(' ');
    btnEl.textContent = t('focusPlanBtn');
    btnEl.onclick = () =>
      openBlockDialog({
        date: selectedDate,
        courseId: course.id,
        topicId: nextTopic ? nextTopic.id : '',
        title: nextTopic ? nextTopic.title : t('timerCourseSessionTitle', { course: course.name })
      });
  }

  function renderTimerAndStopwatch() {
    const mode = state.ui?.timerMode === 'stopwatch' ? 'stopwatch' : 'session';
    const isStopwatch = mode === 'stopwatch';

    $('#mode-session-btn').classList.toggle('active', !isStopwatch);
    $('#mode-session-btn').setAttribute('aria-selected', String(!isStopwatch));
    $('#mode-stopwatch-btn').classList.toggle('active', isStopwatch);
    $('#mode-stopwatch-btn').setAttribute('aria-selected', String(isStopwatch));

    $('#session-timer-view').hidden = isStopwatch;
    $('#stopwatch-view').hidden = !isStopwatch;

    renderSessionTimer();
    renderStopwatch();

    const sw = ensureStopwatchState();
    const session = state.activeSession;
    const panel = $('#timer-panel');
    const isRunning = isStopwatch ? sw.status === 'running' : session?.status === 'running';
    const isPaused = isStopwatch ? sw.status === 'paused' : session?.status === 'paused';
    panel.classList.toggle('running', Boolean(isRunning));
    panel.classList.toggle('paused', Boolean(isPaused));
  }

  function renderSessionTimer() {
    const courseSelect = $('#timer-course');
    const topicSelect = $('#timer-topic');
    const titleInput = $('#timer-title');
    const statusPill = $('#timer-status-pill');
    const breakInfo = $('#timer-break-info');
    const clockEl = $('#timer-clock');
    const startBtn = $('#timer-start');
    const pauseBtn = $('#timer-pause');
    const resumeBtn = $('#timer-resume');
    const finishBtn = $('#timer-finish');
    const cancelBtn = $('#timer-cancel');

    const session = state.activeSession;
    const isActive = Boolean(session);

    const currentCourseVal = isActive ? session.courseId || '' : courseSelect.value;
    const currentTopicVal = isActive ? session.topicId || '' : topicSelect.value;
    populateCourseSelect(courseSelect, currentCourseVal, true, true);
    populateTopicSelect(topicSelect, courseSelect.value, currentTopicVal);

    courseSelect.disabled = isActive;
    topicSelect.disabled = isActive;
    if (isActive && document.activeElement !== titleInput) {
      titleInput.value = session.title || '';
    }

    startBtn.hidden = isActive;
    pauseBtn.hidden = !isActive || session.status !== 'running';
    resumeBtn.hidden = !isActive || session.status !== 'paused';
    finishBtn.hidden = !isActive;
    cancelBtn.hidden = !isActive;

    statusPill.className = 'status-pill';
    if (!isActive) {
      statusPill.textContent = t('timerStatusReady');
      breakInfo.textContent = t('timerBreakMins', { duration: fmtDur(0, true) });
      clockEl.textContent = '00:00:00';
      stopTimerTicker();
      return;
    }

    if (session.status === 'running') {
      statusPill.classList.add('running');
      statusPill.textContent = t('timerStatusRunning');
    } else {
      statusPill.classList.add('paused');
      statusPill.textContent = t('timerStatusPaused');
    }
    updateTimerClock();
    startTimerTicker();
  }

  function updateTimerClock() {
    const session = state.activeSession;
    if (!session) return;
    const timing = Model.computeSessionTiming(session, Date.now());
    $('#timer-clock').textContent = Model.formatClockSeconds(Math.floor(timing.netMs / 1000));
    const breakSecs = Math.floor(timing.breakMs / 1000);
    $('#timer-break-info').textContent =
      breakSecs >= 60
        ? t('timerBreakMins', { duration: fmtDur(timing.breakMinutes, true) })
        : t('timerBreakSecs', { seconds: breakSecs });
  }

  function startTimerTicker() {
    if (timerInterval) return;
    timerInterval = setInterval(updateTimerClock, 1000);
  }

  function stopTimerTicker() {
    if (!timerInterval) return;
    clearInterval(timerInterval);
    timerInterval = null;
  }

  function renderStopwatch() {
    const sw = ensureStopwatchState();
    const statusPill = $('#stopwatch-status-pill');
    const lapCountEl = $('#stopwatch-lap-count');
    const startBtn = $('#stopwatch-start');
    const pauseBtn = $('#stopwatch-pause');
    const resumeBtn = $('#stopwatch-resume');
    const lapBtn = $('#stopwatch-lap');
    const resetBtn = $('#stopwatch-reset');
    const saveLogBtn = $('#stopwatch-save-log');

    const elapsedMs = Model.computeStopwatchMs(sw, Date.now());
    const hasTime = elapsedMs > 0 || sw.status !== 'idle';

    startBtn.hidden = sw.status !== 'idle';
    pauseBtn.hidden = sw.status !== 'running';
    resumeBtn.hidden = sw.status !== 'paused';
    lapBtn.hidden = sw.status !== 'running';
    resetBtn.hidden = !hasTime && sw.laps.length === 0;
    saveLogBtn.hidden = sw.status === 'idle' && elapsedMs === 0;

    statusPill.className = 'status-pill';
    if (sw.status === 'running') {
      statusPill.classList.add('running');
      statusPill.textContent = t('stopwatchStatusRunning');
      startStopwatchTicker();
    } else if (sw.status === 'paused') {
      statusPill.classList.add('paused');
      statusPill.textContent = t('stopwatchStatusPaused');
      stopStopwatchTicker();
    } else {
      statusPill.textContent = t('stopwatchStatusReady');
      stopStopwatchTicker();
    }

    lapCountEl.textContent = t('stopwatchLapsCount', { count: sw.laps.length });
    updateStopwatchClock();

    const noLapsEl = $('#stopwatch-no-laps');
    const scrollEl = $('#stopwatch-laps-scroll');
    const tbody = $('#stopwatch-laps-body');
    clear(tbody);

    if (!sw.laps.length) {
      noLapsEl.hidden = false;
      scrollEl.hidden = true;
    } else {
      noLapsEl.hidden = true;
      scrollEl.hidden = false;
      for (const lap of [...sw.laps].reverse()) {
        tbody.append(
          el('tr', {}, [
            el('td', { text: `#${lap.number}` }),
            el('td', { text: `+${Model.formatStopwatchMs(lap.splitMs)}` }),
            el('td', { text: Model.formatStopwatchMs(lap.totalMs) })
          ])
        );
      }
    }
  }

  function updateStopwatchClock() {
    const sw = ensureStopwatchState();
    const ms = Model.computeStopwatchMs(sw, Date.now());
    $('#stopwatch-clock').textContent = Model.formatStopwatchMs(ms);
  }

  function startStopwatchTicker() {
    if (stopwatchInterval) return;
    stopwatchInterval = setInterval(updateStopwatchClock, 100);
  }

  function stopStopwatchTicker() {
    if (!stopwatchInterval) return;
    clearInterval(stopwatchInterval);
    stopwatchInterval = null;
  }

  function renderStats() {
    const todayStats = Model.getDailyStats(state, today);
    const currentWeekStart = Model.startOfWeek(today);
    const currentWeekEnd = Model.addDays(currentWeekStart, 6);
    const historyRows = Model.getStudyHistory(state, today);
    const weekTotals = Model.getPeriodTotals(historyRows, currentWeekStart, currentWeekEnd);
    const overall = Model.getOverallProgress(state);
    const weeklyTarget = Model.getWeeklyTargetMinutes(state);

    $('#stat-today-time').textContent = fmtDur(todayStats.doneMinutes, true);
    const todayParts = [];
    if (todayStats.doneSessions > 0) todayParts.push(t('statSessions', { count: todayStats.doneSessions }));
    if (todayStats.plannedMinutes > 0) {
      todayParts.push(t('statPlannedLeft', { duration: fmtDur(todayStats.plannedMinutes, true) }));
    }
    if (state.profile.dailyGoalMinutes > 0) {
      const pct = Math.min(100, Math.round((todayStats.doneMinutes / state.profile.dailyGoalMinutes) * 100));
      todayParts.push(t('statDailyGoalPct', { percent: pct }));
    }
    $('#stat-today-detail').textContent = todayParts.length ? todayParts.join(' · ') : t('statTodayEmpty');

    $('#stat-week-time').textContent = fmtDur(weekTotals.doneMinutes, true);
    if (weeklyTarget > 0) {
      const goalPct = Math.min(999, Math.round((weekTotals.doneMinutes / weeklyTarget) * 100));
      $('#stat-week-goal').textContent = t('statWeekGoalPct', { percent: goalPct, target: fmtDur(weeklyTarget, true) });
    } else {
      $('#stat-week-goal').textContent =
        weekTotals.sessions > 0 ? t('statWeekSessions', { count: weekTotals.sessions }) : t('statWeekGoalNone');
    }

    $('#stat-progress').textContent = lang === 'en' ? `${overall.percent}%` : `%${overall.percent}`;
    $('#stat-units').textContent = t('statUnits', { done: overall.done, total: overall.total });

    const active = activeCourses();
    const archivedCount = archivedCourses().length;
    $('#stat-courses-count').textContent = String(active.length);
    $('#stat-remaining-detail').textContent =
      archivedCount > 0
        ? t('statRemainingArchived', { count: overall.remaining, archived: archivedCount })
        : t('statRemaining', { count: overall.remaining });
  }

  function renderSchedule() {
    $('#week-label').textContent = formatWeekLabel(weekStart);

    const dayNames = DAYS_SHORT[lang] || DAYS_SHORT.tr;
    const weekGrid = $('#week-grid');
    clear(weekGrid);
    for (let i = 0; i < 7; i += 1) {
      const dateStr = Model.addDays(weekStart, i);
      const dayBlocks = (state.blocks || []).filter((b) => b.date === dateStr);
      const dayLogs = (state.studyLogs || []).filter((l) => l.date === dateStr);
      const dotColors = [];
      for (const b of dayBlocks) {
        const c = findCourse(b.courseId);
        dotColors.push(c?.color || Model.DEFAULT_COURSE_COLOR);
      }
      for (const l of dayLogs) {
        const c = findCourse(l.courseId);
        dotColors.push(c?.color || Model.DEFAULT_COURSE_COLOR);
      }

      const dots = el(
        'span',
        { className: 'day-dots' },
        dotColors.slice(0, 4).map((hex) => el('i', { style: { '--course': hex } }))
      );

      const classes = ['day-button'];
      if (dateStr === selectedDate) classes.push('selected');
      if (dateStr === today) classes.push('today');

      weekGrid.append(
        el(
          'button',
          {
            type: 'button',
            className: classes.join(' '),
            'aria-pressed': String(dateStr === selectedDate),
            onClick: () => {
              selectedDate = dateStr;
              renderSchedule();
            }
          },
          [
            el('span', { text: dayNames[i] }),
            el('strong', { text: String(Number(dateStr.slice(8, 10))) }),
            dots
          ]
        )
      );
    }

    const dayStats = Model.getDailyStats(state, selectedDate);
    $('#day-title').textContent = formatDateLong(selectedDate);
    $('#day-total').textContent = t('daySummary', {
      planned: fmtDur(dayStats.plannedTotalMinutes, true),
      done: fmtDur(dayStats.doneMinutes, true)
    });

    const listEl = $('#block-list');
    clear(listEl);

    const blocks = (state.blocks || [])
      .filter((b) => b.date === selectedDate)
      .sort((a, b) => a.time.localeCompare(b.time));
    const logs = (state.studyLogs || []).filter((l) => l.date === selectedDate);

    if (!blocks.length && !logs.length) {
      listEl.append(
        el('div', { className: 'empty-blocks' }, [
          el('strong', { text: t('emptyBlocksTitle') }),
          el('span', { text: t('emptyBlocksDesc') })
        ])
      );
    } else {
      for (const block of blocks) {
        const course = findCourse(block.courseId);
        const color = course?.color || Model.DEFAULT_COURSE_COLOR;
        const status = Model.normalizeBlockStatus(block);
        const topic = course?.topics?.find((tp) => tp.id === block.topicId);

        const rowClasses = ['block-row'];
        if (status === 'done') rowClasses.push('done');
        if (status === 'missed') rowClasses.push('missed');

        const metaChildren = [
          el('strong', { text: course ? course.short || course.name : t('blockGeneral') }),
          el('span', { text: `· ${blockTypeLabel(block.type)}` }),
          el('span', { text: `· ${t('blockPlanPrefix', { duration: fmtDur(block.duration, true) })}` })
        ];

        if (status === 'done') {
          const actual = Model.blockEffectiveMinutes(block);
          metaChildren.push(
            el('span', {
              className: 'status-pill running',
              text:
                actual !== block.duration
                  ? t('blockStatusDoneActual', { actual: fmtDur(actual, true) })
                  : t('blockStatusDone')
            })
          );
        } else if (status === 'missed') {
          metaChildren.push(el('span', { className: 'status-pill missed', text: t('blockStatusMissed') }));
        } else {
          metaChildren.push(el('span', { className: 'status-pill', text: t('blockStatusPlanned') }));
        }

        if (topic) {
          metaChildren.push(el('span', { text: `· ${t('blockTopicPrefix', { title: topic.title })}` }));
        }
        if (block.note) {
          metaChildren.push(el('span', { text: `· ${block.note}` }));
        }

        const checkbox = el('input', {
          type: 'checkbox',
          className: 'check',
          checked: status === 'done',
          'aria-label': t('markDoneAria', { title: block.title }),
          onChange: () => {
            const snap = cloneState(state);
            const target = state.blocks.find((b) => b.id === block.id);
            if (!target) return;
            const nextDone = Model.normalizeBlockStatus(target) !== 'done';
            target.done = nextDone;
            target.status = nextDone ? 'done' : 'planned';
            persist(nextDone ? t('toastBlockDone') : t('toastBlockPlanned'), true, snap);
            renderAll();
          }
        });

        listEl.append(
          el('div', { className: rowClasses.join(' '), style: { '--course': color } }, [
            checkbox,
            el('span', { className: 'block-time', text: block.time }),
            el('div', { className: 'block-info' }, [
              el('div', { className: 'block-title', text: block.title }),
              el('div', { className: 'block-meta' }, metaChildren)
            ]),
            el('button', {
              type: 'button',
              className: 'edit-block',
              'aria-label': t('editAria', { title: block.title }),
              text: '✎',
              onClick: () => openBlockDialog(block)
            })
          ])
        );
      }

      for (const log of logs) {
        const course = findCourse(log.courseId);
        const color = course?.color || Model.DEFAULT_COURSE_COLOR;
        const metaParts = [
          el('strong', { text: course ? course.short || course.name : t('blockGeneral') }),
          el('span', { text: `· ${log.kind === 'class' ? t('blockLogClass') : t('blockLogStudy')}` }),
          el('span', { text: `· ${t('blockNetPrefix', { duration: fmtDur(log.minutes, true) })}` })
        ];
        if (log.breakMinutes > 0) {
          metaParts.push(el('span', { text: `· ${t('blockBreakPrefix', { duration: fmtDur(log.breakMinutes, true) })}` }));
        }
        const timeRange =
          log.startTime && log.endTime ? `${log.startTime}–${log.endTime}` : log.startTime || t('blockLogTimeFallback');

        listEl.append(
          el('div', { className: 'block-row study-log-row', style: { '--course': color } }, [
            el('span', { className: 'block-time', text: timeRange }),
            el('div', { className: 'block-info' }, [
              el('div', { className: 'block-title', text: log.title }),
              el('div', { className: 'block-meta' }, metaParts)
            ]),
            el('button', {
              type: 'button',
              className: 'edit-block',
              'aria-label': t('editAria', { title: log.title }),
              text: '✎',
              onClick: () => openLogDialog(log)
            })
          ])
        );
      }
    }

    // Daily quick todos
    const todoListEl = $('#day-todo-list');
    clear(todoListEl);
    const todos = state.dailyTodos[selectedDate] || [];
    for (const todo of todos) {
      const checkId = `todo-${todo.id}`;
      todoListEl.append(
        el('div', { className: 'topic-row' }, [
          el('input', {
            type: 'checkbox',
            id: checkId,
            className: 'check',
            checked: todo.done,
            onChange: () => {
              todo.done = !todo.done;
              persist();
              renderSchedule();
            }
          }),
          el('div', { className: 'topic-body' }, [el('label', { htmlFor: checkId, text: todo.title })]),
          el('button', {
            type: 'button',
            className: 'topic-edit',
            'aria-label': t('deleteAria', { title: todo.title }),
            text: '×',
            onClick: () => {
              state.dailyTodos[selectedDate] = (state.dailyTodos[selectedDate] || []).filter((td) => td.id !== todo.id);
              if (!state.dailyTodos[selectedDate].length) delete state.dailyTodos[selectedDate];
              persist(t('toastTodoDeleted'));
              renderSchedule();
            }
          })
        ])
      );
    }
  }

  function renderPriorityDesk() {
    const list = $('#priority-list');
    clear(list);
    const courses = activeCourses();

    if (!courses.length) {
      list.append(el('div', { className: 'empty-blocks' }, [el('span', { text: t('priorityEmpty') })]));
      $('#desk-note-title').textContent = t('deskNoteDefaultTitle');
      $('#desk-note-body').textContent = t('deskNoteDefaultBody');
    } else {
      const sorted = [...courses].sort(
        (a, b) => (b.priority || 2) - (a.priority || 2) || a.name.localeCompare(b.name, localeCode())
      );
      for (const course of sorted) {
        const select = el(
          'select',
          {
            'aria-label': t('prioritySelectAria', { course: course.name }),
            onChange: (event) => {
              course.priority = Number(event.target.value);
              persist(t('toastPriorityUpdated', { course: course.name }));
              renderAll();
            }
          },
          [
            el('option', { value: '3', text: t('priorityHigh'), selected: course.priority === 3 }),
            el('option', { value: '2', text: t('priorityMedium'), selected: course.priority === 2 }),
            el('option', { value: '1', text: t('priorityLow'), selected: course.priority === 1 })
          ]
        );
        list.append(
          el('div', { className: 'priority-row', style: { '--course': course.color || Model.DEFAULT_COURSE_COLOR } }, [
            el('span', { className: 'course-dot' }),
            el('span', { className: 'priority-name', text: course.name }),
            select
          ])
        );
      }

      const { upcoming } = Model.getMilestonesSplit(state, today);
      if (upcoming.length > 0) {
        $('#desk-note-title').textContent = t('deskNoteNearestTitle', { days: formatDaysLeft(upcoming[0].daysLeft) });
        $('#desk-note-body').textContent = t('deskNoteNearestBody', {
          title: upcoming[0].title,
          date: formatDateShort(upcoming[0].date)
        });
      } else {
        $('#desk-note-title').textContent = t('deskNoteBalanceTitle');
        $('#desk-note-body').textContent = t('deskNoteBalanceBody', { count: courses.length });
      }
    }

    const weekEnd = Model.addDays(weekStart, 6);
    const weekBlocks = (state.blocks || []).filter((b) => b.date >= weekStart && b.date <= weekEnd);
    const byCourse = new Map();
    let totalPlanned = 0;
    for (const block of weekBlocks) {
      const key = block.courseId || '__general__';
      byCourse.set(key, (byCourse.get(key) || 0) + (Number(block.duration) || 0));
      totalPlanned += Number(block.duration) || 0;
    }

    $('#mix-total').textContent = t('focusMixTotal', { duration: fmtDur(totalPlanned, true) });
    const mixBar = $('#mix-bar');
    const mixLegend = $('#mix-legend');
    clear(mixBar);
    clear(mixLegend);

    if (totalPlanned === 0) {
      mixLegend.append(el('span', { text: t('focusMixEmpty') }));
      return;
    }

    for (const [key, mins] of [...byCourse.entries()].sort((a, b) => b[1] - a[1])) {
      const course = key === '__general__' ? null : findCourse(key);
      const color = course?.color || Model.DEFAULT_COURSE_COLOR;
      const pct = Math.max(4, Math.round((mins / totalPlanned) * 100));
      mixBar.append(el('span', { style: { width: `${pct}%`, '--course': color } }));
      mixLegend.append(
        el('span', {}, [
          el('i', { style: { '--course': color } }),
          `${course ? course.short || course.name : t('blockGeneral')} (${fmtDur(mins, true)})`
        ])
      );
    }
  }

  function renderCourses() {
    const sortMode = state.ui?.courseSort || 'priority';
    const showArchived = Boolean(state.ui?.showArchivedCourses);

    $('#sort-courses-priority').classList.toggle('active-filter', sortMode === 'priority');
    $('#sort-courses-name').classList.toggle('active-filter', sortMode === 'name');

    const archived = archivedCourses();
    const toggleBtn = $('#toggle-archived-courses');
    toggleBtn.textContent = showArchived
      ? t('showActive', { count: activeCourses().length })
      : t('showArchived', { count: archived.length });
    toggleBtn.classList.toggle('active-filter', showArchived);

    const grid = $('#course-cards');
    clear(grid);

    const list = (showArchived ? archived : activeCourses()).slice();
    if (sortMode === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name, localeCode()));
    } else {
      list.sort((a, b) => (b.priority || 2) - (a.priority || 2) || a.name.localeCompare(b.name, localeCode()));
    }

    if (!list.length) {
      grid.append(
        el('div', { className: 'empty-blocks', style: { gridColumn: '1 / -1' } }, [
          el('strong', { text: showArchived ? t('emptyArchivedTitle') : t('emptyCoursesTitle') }),
          el('p', {
            style: { margin: '6px 0 12px' },
            text: showArchived ? t('emptyArchivedDesc') : t('emptyCoursesDesc')
          }),
          !showArchived
            ? el('button', {
                type: 'button',
                className: 'button primary',
                text: t('onboardingAddCourse'),
                onClick: () => openCourseDialog()
              })
            : null
        ])
      );
      return;
    }

    for (const course of list) {
      const progress = Model.courseProgress(course);
      const color = course.color || Model.DEFAULT_COURSE_COLOR;

      const metaParts = [];
      if (course.period) metaParts.push(course.period);
      metaParts.push(t('metaPriority', { level: priorityLabel(course.priority) }));
      if (course.weeklyTargetMinutes > 0) {
        metaParts.push(t('metaWeeklyTarget', { duration: fmtDur(course.weeklyTargetMinutes, true) }));
      }
      if (course.ects > 0) metaParts.push(t('metaEcts', { ects: course.ects }));
      if (course.examDate) {
        const dLeft = Model.dayDifference(today, course.examDate);
        metaParts.push(
          `${course.examLabel || t('targetDateDefault')}: ${formatDateShort(course.examDate)} (${formatDaysLeft(dLeft)})`
        );
      }

      const headerActions = [
        el('button', {
          type: 'button',
          className: 'small-button',
          text: t('editBtn'),
          onClick: () => openCourseDialog(course)
        })
      ];

      if (course.archived) {
        headerActions.unshift(
          el('button', {
            type: 'button',
            className: 'small-button',
            text: t('unarchiveBtn'),
            onClick: () => {
              course.archived = false;
              persist(t('toastCourseUnarchived', { course: course.name }));
              renderAll();
            }
          })
        );
      }

      const pctText = lang === 'en' ? `${progress.percent}%` : `%${progress.percent}`;
      const cardChildren = [
        el('div', { className: 'workload-card-header' }, [
          el('div', {}, [
            el('span', {
              className: 'course-tag',
              text: course.archived
                ? `${course.short || t('tagDefaultArea')} · ${t('tagArchivedSuffix')}`
                : course.short || course.name.slice(0, 6).toLocaleUpperCase(localeCode())
            }),
            el('h3', { text: course.name }),
            el('p', { text: metaParts.join(' · ') })
          ]),
          el('div', { className: 'heading-actions' }, headerActions)
        ])
      ];

      if (course.strategy) {
        cardChildren.push(el('div', { className: 'strategy', text: course.strategy }));
      }

      cardChildren.push(
        el('div', { className: 'workload-summary' }, [
          el('span', { text: t('topicsDoneSummary', { done: progress.topicDone, total: progress.topicTotal }) }),
          el('strong', { text: pctText })
        ]),
        el('div', { className: 'progress-track' }, [el('span', { style: { width: `${progress.percent}%` } })])
      );

      cardChildren.push(
        el('div', { className: 'topics-title' }, [
          el('span', { text: t('topicsSectionTitle') }),
          !course.archived
            ? el('button', {
                type: 'button',
                className: 'text-button',
                text: t('addTopicBtn'),
                onClick: () => openTopicDialog(course.id)
              })
            : null
        ])
      );

      const topics = course.topics || [];
      if (!topics.length) {
        cardChildren.push(
          el('p', {
            className: 'section-caption',
            style: { marginBottom: '8px' },
            text: t('emptyTopicsDesc')
          })
        );
      } else {
        topics.forEach((topic, idx) => {
          const checkId = `topic-${topic.id}`;
          const subBadges = [];
          if (!topic.done && topic.progress > 0) {
            subBadges.push(
              el('span', { className: 'partial-pill', text: lang === 'en' ? `${topic.progress}%` : `%${topic.progress}` })
            );
          }
          if (topic.targetMinutes > 0) {
            subBadges.push(el('span', { className: 'due-pill', text: fmtDur(topic.targetMinutes, true) }));
          }
          if (topic.targetDate) {
            subBadges.push(el('span', { className: 'due-pill', text: formatDateShort(topic.targetDate) }));
          }
          if (topic.note) {
            subBadges.push(el('span', { text: topic.note }));
          }

          cardChildren.push(
            el('div', { className: 'topic-row' }, [
              el('input', {
                type: 'checkbox',
                id: checkId,
                className: 'check',
                checked: topic.done,
                onChange: () => {
                  topic.done = !topic.done;
                  topic.progress = topic.done ? 100 : 0;
                  persist();
                  renderAll();
                }
              }),
              el('div', { className: 'topic-body' }, [
                el('label', { htmlFor: checkId, text: topic.title }),
                subBadges.length ? el('div', { className: 'topic-sub' }, subBadges) : null
              ]),
              el('div', { className: 'topic-controls' }, [
                el('button', {
                  type: 'button',
                  className: 'topic-edit',
                  disabled: idx === 0,
                  'aria-label': t('moveUpAria', { title: topic.title }),
                  text: '↑',
                  onClick: () => moveTopic(course.id, idx, -1)
                }),
                el('button', {
                  type: 'button',
                  className: 'topic-edit',
                  disabled: idx === topics.length - 1,
                  'aria-label': t('moveDownAria', { title: topic.title }),
                  text: '↓',
                  onClick: () => moveTopic(course.id, idx, 1)
                }),
                el('button', {
                  type: 'button',
                  className: 'topic-edit',
                  'aria-label': t('editAria', { title: topic.title }),
                  text: '✎',
                  onClick: () => openTopicDialog(course.id, topic)
                })
              ])
            ])
          );
        });
      }

      if (progress.hasExercises) {
        const counterInput = el('input', {
          type: 'number',
          min: '0',
          max: String(progress.exerciseTarget),
          value: String(progress.exerciseCompleted),
          'aria-label': t('exerciseInputAria', { course: course.name }),
          onChange: (event) => {
            const val = Math.max(0, Math.min(progress.exerciseTarget, Math.round(Number(event.target.value) || 0)));
            course.exerciseCompleted = val;
            persist();
            renderAll();
          }
        });

        cardChildren.push(
          el('div', { className: 'exercise-panel' }, [
            el('div', { className: 'exercise-heading' }, [
              el('strong', { text: t('exerciseTitle') }),
              el('span', { text: `${progress.exerciseCompleted} / ${progress.exerciseTarget}` })
            ]),
            el('div', { className: 'counter' }, [
              el('button', {
                type: 'button',
                'aria-label': t('decreaseAria'),
                text: '−',
                onClick: () => {
                  course.exerciseCompleted = Math.max(0, (course.exerciseCompleted || 0) - 1);
                  persist();
                  renderAll();
                }
              }),
              counterInput,
              el('button', {
                type: 'button',
                'aria-label': t('increaseAria'),
                text: '+',
                onClick: () => {
                  course.exerciseCompleted = Math.min(progress.exerciseTarget, (course.exerciseCompleted || 0) + 1);
                  persist();
                  renderAll();
                }
              }),
              el('span', { className: 'exercise-left', text: t('exerciseLeft', { count: progress.exerciseRemaining }) })
            ])
          ])
        );
      }

      grid.append(
        el(
          'article',
          {
            className: `workload-card${course.archived ? ' archived' : ''}`,
            style: { '--course': color }
          },
          cardChildren
        )
      );
    }
  }

  function moveTopic(courseId, index, direction) {
    const course = findCourse(courseId);
    if (!course || !Array.isArray(course.topics)) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= course.topics.length) return;
    const [item] = course.topics.splice(index, 1);
    course.topics.splice(targetIdx, 0, item);
    persist(t('toastTopicReordered'));
    renderCourses();
    renderSessionTimer();
  }

  function renderStudyHistoryAndReports() {
    const historyRows = Model.getStudyHistory(state, today);
    const currentWeekStart = Model.startOfWeek(today);
    const currentWeekEnd = Model.addDays(currentWeekStart, 6);
    const monthPrefix = today.slice(0, 7);
    const monthStart = `${monthPrefix}-01`;
    const monthEnd = `${monthPrefix}-31`;

    const weekTotals = Model.getPeriodTotals(historyRows, currentWeekStart, currentWeekEnd);
    const monthTotals = Model.getPeriodTotals(historyRows, monthStart, monthEnd);
    const allTotals = Model.getPeriodTotals(historyRows, null, null);

    $('#history-total').textContent = t('historyTotalNet', { duration: fmtDur(allTotals.doneMinutes, true) });
    $('#study-week-total').textContent = fmtDur(weekTotals.doneMinutes, true);
    $('#study-week-detail').textContent = `${t('statSessions', { count: weekTotals.sessions })} · ${formatWeekLabel(currentWeekStart)}`;

    $('#study-month-total').textContent = fmtDur(monthTotals.doneMinutes, true);
    $('#study-month-detail').textContent = `${t('statSessions', { count: monthTotals.sessions })} · ${formatMonthYear(today)}`;

    $('#study-plan-vs-actual').textContent = `${fmtDur(weekTotals.plannedTotalMinutes, true)} / ${fmtDur(weekTotals.doneMinutes, true)}`;
    if (weekTotals.plannedTotalMinutes > 0) {
      const ratio = Math.round((weekTotals.doneMinutes / weekTotals.plannedTotalMinutes) * 100);
      $('#study-plan-vs-actual-detail').textContent = t('periodPlanRatio', { percent: ratio });
    } else {
      $('#study-plan-vs-actual-detail').textContent = t('periodPlanNone');
    }

    $('#study-all-total').textContent = fmtDur(allTotals.doneMinutes, true);
    $('#study-all-detail').textContent =
      allTotals.classMinutes > 0
        ? t('periodAllWithClass', { sessions: allTotals.sessions, classDuration: fmtDur(allTotals.classMinutes, true) })
        : t('periodAllSessions', { sessions: allTotals.sessions });

    // Last 4 weeks chart
    const fourWeeks = Model.getLastFourWeeks(state, today);
    const maxWeekMins = Math.max(60, ...fourWeeks.map((w) => w.doneMinutes));
    const chartEl = $('#four-week-chart');
    clear(chartEl);
    for (const wk of fourWeeks) {
      const heightPct = wk.doneMinutes > 0 ? Math.max(6, Math.round((wk.doneMinutes / maxWeekMins) * 100)) : 2;
      const rangeLabel = `${formatDateShort(wk.startDate)}–${formatDateShort(wk.endDate)}`;
      chartEl.append(
        el('div', { className: 'week-bar-col' }, [
          el('span', { className: 'week-bar-val', text: fmtDur(wk.doneMinutes, true) }),
          el('div', { className: 'week-bar-track', title: `${rangeLabel}: ${fmtDur(wk.doneMinutes)}` }, [
            el('div', {
              className: 'week-bar-fill',
              style: { height: `${heightPct}%`, opacity: wk.doneMinutes > 0 ? '1' : '0.25' }
            })
          ]),
          el('span', {
            className: 'week-bar-label',
            text: wk.isCurrent ? t('fourWeekCurrent', { range: rangeLabel }) : rangeLabel
          })
        ])
      );
    }

    // Course time distribution
    const dist = Model.getCourseTimeDistribution(state);
    const distEl = $('#course-dist-list');
    clear(distEl);
    if (!dist.length) {
      distEl.append(el('p', { className: 'section-caption', text: t('courseDistEmpty') }));
    } else {
      for (const row of dist) {
        const courseObj = row.courseId === '__general__' ? null : findCourse(row.courseId);
        const displayName = courseObj
          ? courseObj.archived
            ? t('distArchivedLabel', { name: courseObj.name })
            : courseObj.name
          : t('distGeneralLabel');
        const pctStr = lang === 'en' ? `${row.percent}%` : `%${row.percent}`;

        distEl.append(
          el('div', { style: { '--course': row.color } }, [
            el('div', { className: 'dist-row-head' }, [
              el('strong', { text: displayName }),
              el('span', { text: `${fmtDur(row.minutes, true)} (${pctStr})` })
            ]),
            el('div', { className: 'progress-track' }, [el('span', { style: { width: `${row.percent}%` } })])
          ])
        );
      }
    }

    // Daily history table
    const tbody = $('#history-rows');
    clear(tbody);
    if (!historyRows.length) {
      tbody.append(el('tr', {}, [el('td', { colSpan: 3, className: 'history-empty', text: t('historyEmpty') })]));
      return;
    }

    for (const row of historyRows) {
      const detailParts = [t('blockPlanPrefix', { duration: fmtDur(row.plannedTotalMinutes, true) })];
      if (row.doneSessions > 0) detailParts.push(t('statSessions', { count: row.doneSessions }));
      if (row.classMinutes > 0) detailParts.push(`+${fmtDur(row.classMinutes, true)} ${t('blockLogClass')}`);

      tbody.append(
        el('tr', { className: row.date === today ? 'history-today' : '' }, [
          el('th', { scope: 'row' }, [
            el('button', {
              type: 'button',
              className: 'history-day',
              text:
                row.date === today
                  ? t('historyTodaySuffix', { date: formatDateLong(row.date) })
                  : formatDateLong(row.date),
              onClick: () => {
                selectedDate = row.date;
                weekStart = Model.startOfWeek(row.date);
                renderSchedule();
                $('#schedule').scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            })
          ]),
          el('td', {}, [el('span', { className: 'history-duration', text: fmtDur(row.doneMinutes, true) })]),
          el('td', {}, [el('span', { className: 'history-detail', text: detailParts.join(' · ') })])
        ])
      );
    }
  }

  function renderReadingAndHabits() {
    const bookListEl = $('#book-list');
    clear(bookListEl);
    const books = state.readingBooks || [];

    if (!books.length) {
      bookListEl.append(
        el('div', { className: 'empty-blocks', style: { gridColumn: '1 / -1' } }, [
          el('strong', { text: t('emptyBooksTitle') }),
          el('span', { text: t('emptyBooksDesc') })
        ])
      );
    } else {
      for (const book of books) {
        const prog = Model.getBookProgress(book, state.readingLogs || []);
        const subText = [
          book.author || null,
          book.dailyTargetPages > 0 ? t('bookDailyTarget', { pages: book.dailyTargetPages }) : null
        ]
          .filter(Boolean)
          .join(' · ');

        const statsLabel =
          prog.totalPages > 0
            ? t('bookPagesProgress', { read: prog.pagesRead, total: prog.totalPages, percent: prog.percent })
            : t('bookPagesRead', { read: prog.pagesRead });

        bookListEl.append(
          el('article', { className: 'book-card', style: { '--course': Model.DEFAULT_COURSE_COLOR } }, [
            el('div', { className: 'book-card-head' }, [
              el('div', {}, [
                el('h3', { text: book.title }),
                subText ? el('p', { className: 'section-caption', text: subText }) : null
              ]),
              el('button', {
                type: 'button',
                className: 'small-button',
                text: t('editBtn'),
                onClick: () => openBookDialog(book)
              })
            ]),
            el('div', { className: 'workload-summary', style: { margin: '2px 0' } }, [
              el('span', { text: statsLabel }),
              el('strong', { text: fmtDur(prog.minutesRead, true) })
            ]),
            prog.totalPages > 0
              ? el('div', { className: 'progress-track' }, [el('span', { style: { width: `${prog.percent}%` } })])
              : null,
            el('div', { className: 'book-card-actions' }, [
              el('button', {
                type: 'button',
                className: 'small-button',
                text: t('addReadingLogBtn'),
                onClick: () => openReadingLogDialog({ bookId: book.id })
              })
            ])
          ])
        );
      }
    }

    const rLogListEl = $('#reading-log-list');
    clear(rLogListEl);
    const recentLogs = [...(state.readingLogs || [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);

    if (!recentLogs.length) {
      rLogListEl.append(el('p', { className: 'section-caption', text: t('emptyReadingLogs') }));
    } else {
      for (const rlog of recentLogs) {
        const book = books.find((b) => b.id === rlog.bookId);
        const parts = [
          formatDateShort(rlog.date),
          book ? book.title : t('deletedBookLabel'),
          rlog.pages > 0 ? t('pagesUnit', { pages: rlog.pages }) : null,
          rlog.minutes > 0 ? fmtDur(rlog.minutes, true) : null,
          rlog.note || null
        ].filter(Boolean);

        rLogListEl.append(
          el('div', { className: 'dialog-list-row' }, [
            el('span', { text: parts.join(' · ') }),
            el('button', {
              type: 'button',
              className: 'small-button',
              text: t('editBtn'),
              onClick: () => openReadingLogDialog(rlog)
            })
          ])
        );
      }
    }

    $('#habit-week-label').textContent = t('habitsWeekTitle', { range: formatWeekLabel(habitWeekStart) });
    const habitListEl = $('#habit-list');
    clear(habitListEl);
    const habits = state.habits || [];

    if (!habits.length) {
      habitListEl.append(el('p', { className: 'section-caption', text: t('emptyHabits') }));
      return;
    }

    const dayNames = DAYS_SHORT[lang] || DAYS_SHORT.tr;
    for (const habit of habits) {
      const displayHabitName =
        habit.id === 'habit-reading' && habit.name === 'Günlük okuma' ? t('defaultHabitReading') : habit.name;
      const streak = Model.habitStreak(habit.days, today);
      const daySet = new Set(habit.days || []);
      const dayNodes = [];

      for (let i = 0; i < 7; i += 1) {
        const dateStr = Model.addDays(habitWeekStart, i);
        const isFuture = dateStr > today;
        const checked = daySet.has(dateStr);

        dayNodes.push(
          el('label', { className: 'habit-day' }, [
            el('span', { text: dayNames[i] }),
            el('strong', { text: String(Number(dateStr.slice(8, 10))) }),
            el('input', {
              type: 'checkbox',
              className: 'check',
              checked,
              disabled: isFuture,
              'aria-label': `${displayHabitName} — ${formatDateLong(dateStr)}`,
              onChange: () => {
                if (isFuture) return;
                if (daySet.has(dateStr)) {
                  habit.days = habit.days.filter((d) => d !== dateStr);
                } else {
                  habit.days = [...new Set([...habit.days, dateStr])].sort();
                }
                persist();
                renderReadingAndHabits();
              }
            })
          ])
        );
      }

      habitListEl.append(
        el('article', { className: 'habit-card' }, [
          el('div', { className: 'habit-card-header' }, [
            el('div', { className: 'habit-card-title' }, [
              el('strong', { text: displayHabitName }),
              el('span', {
                className: 'habit-streak',
                text: streak > 0 ? t('habitStreakDays', { count: streak }) : t('habitStreakNone')
              })
            ]),
            el('button', {
              type: 'button',
              className: 'small-button',
              text: t('editBtn'),
              onClick: () => openHabitDialog(habit)
            })
          ]),
          el('div', { className: 'habit-days' }, dayNodes)
        ])
      );
    }
  }

  function renderGoalsAndMilestones() {
    const { upcoming, past } = Model.getMilestonesSplit(state, today);

    const upcomingEl = $('#upcoming-milestones');
    clear(upcomingEl);
    if (!upcoming.length) {
      upcomingEl.append(
        el('div', { className: 'empty-blocks', style: { gridColumn: '1 / -1' } }, [
          el('strong', { text: t('emptyUpcomingTitle') }),
          el('span', { text: t('emptyUpcomingDesc') })
        ])
      );
    } else {
      for (const item of upcoming) {
        upcomingEl.append(buildMilestoneCard(item));
      }
    }

    const pastBox = $('#past-milestones-box');
    const pastEl = $('#past-milestones');
    clear(pastEl);
    pastBox.hidden = past.length === 0;
    $('#past-milestones-summary').textContent = t('pastMilestonesSummary', { count: past.length });
    for (const item of past) {
      pastEl.append(buildMilestoneCard(item));
    }

    const goalGrid = $('#goal-cards');
    clear(goalGrid);
    const goals = state.goals || [];
    if (!goals.length) {
      goalGrid.append(
        el('div', { className: 'empty-blocks', style: { gridColumn: '1 / -1' } }, [
          el('strong', { text: t('emptyGoalsTitle') }),
          el('span', { text: t('emptyGoalsDesc') })
        ])
      );
      return;
    }

    const sortedGoals = [...goals].sort((a, b) => (b.priority || 2) - (a.priority || 2));
    for (const goal of sortedGoals) {
      const linkedCourse = findCourse(goal.courseId);
      const color = linkedCourse?.color || Model.DEFAULT_COURSE_COLOR;
      const prog = Model.goalProgress(goal);
      const catLabel = goalCategoryLabel(goal.category);
      const meta = [
        catLabel,
        t('metaPriority', { level: priorityLabel(goal.priority) }),
        linkedCourse ? linkedCourse.name : null,
        goal.date ? `${formatDateShort(goal.date)} (${formatDaysLeft(Model.dayDifference(today, goal.date))})` : null
      ]
        .filter(Boolean)
        .join(' · ');

      const stepNodes = (goal.steps || []).map((step) => {
        const sid = `gstep-${step.id}`;
        return el('div', { className: 'topic-row' }, [
          el('input', {
            type: 'checkbox',
            id: sid,
            className: 'check',
            checked: step.done,
            onChange: () => {
              step.done = !step.done;
              persist();
              renderAll();
            }
          }),
          el('div', { className: 'topic-body' }, [el('label', { htmlFor: sid, text: step.title })])
        ]);
      });

      const pctText = lang === 'en' ? `${prog.percent}%` : `%${prog.percent}`;
      goalGrid.append(
        el('article', { className: 'workload-card', style: { '--course': color } }, [
          el('div', { className: 'workload-card-header' }, [
            el('div', {}, [
              el('span', { className: 'course-tag', text: catLabel }),
              el('h3', { text: goal.title }),
              el('p', { text: meta })
            ]),
            el('button', {
              type: 'button',
              className: 'small-button',
              text: t('editBtn'),
              onClick: () => openGoalDialog(goal)
            })
          ]),
          goal.note ? el('div', { className: 'strategy', text: goal.note }) : null,
          prog.total > 0
            ? el('div', { className: 'workload-summary' }, [
                el('span', { text: t('goalStepsSummary', { done: prog.done, total: prog.total }) }),
                el('strong', { text: pctText })
              ])
            : null,
          prog.total > 0
            ? el('div', { className: 'progress-track' }, [el('span', { style: { width: `${prog.percent}%` } })])
            : null,
          ...stepNodes
        ])
      );
    }
  }

  function buildMilestoneCard(item) {
    const tagText =
      item.kind === 'goal'
        ? goalCategoryLabel((state.goals || []).find((g) => g.id === item.goalId)?.category)
        : item.tag;
    const pctText = lang === 'en' ? `${item.percent}%` : `%${item.percent}`;
    return el('article', { className: 'exam-card', style: { '--course': item.color } }, [
      el('div', { className: 'exam-top' }, [
        el('span', { className: 'course-tag', text: tagText }),
        el('span', { className: 'exam-days', text: formatDaysLeft(item.daysLeft) })
      ]),
      el('h3', { text: item.title }),
      el('div', {
        className: 'exam-date',
        text: item.time ? `${formatDateLong(item.date)} · ${item.time}` : formatDateLong(item.date)
      }),
      el('div', { className: 'exam-bottom' }, [
        el('div', { className: 'progress-track' }, [el('span', { style: { width: `${item.percent}%` } })]),
        el('span', { text: pctText })
      ])
    ]);
  }

  function renderGrades() {
    const summaryEl = $('#semester-grades');
    const gridEl = $('#grade-courses');
    clear(summaryEl);
    clear(gridEl);

    const courses = activeCourses();
    if (!courses.length) {
      summaryEl.append(el('p', { className: 'section-caption', text: t('gradesNeedCourse') }));
      return;
    }

    const gpa = Model.calculateSemesterGpa(courses);
    if (gpa.avg100 !== null) {
      summaryEl.append(
        el('strong', { text: t('gradesSummaryLine', { avg100: formatScore(gpa.avg100), gpa: gpa.gpa.toFixed(2) }) }),
        el('p', { className: 'section-caption', text: t('gradesSummaryNote', { courses: gpa.gradedCourses, ects: gpa.ects }) })
      );
    } else {
      summaryEl.append(
        el('strong', { text: t('gradesNoneYet') }),
        el('p', { className: 'section-caption', text: t('gradesNoneNote') })
      );
    }

    for (const course of courses) {
      const res = Model.calculateCourseGrade(course);
      const color = course.color || Model.DEFAULT_COURSE_COLOR;

      const cardChildren = [
        el('div', { className: 'grade-course-header' }, [
          el('h3', { text: course.name }),
          el('button', {
            type: 'button',
            className: 'small-button',
            text: t('manageGradesBtn'),
            onClick: () => openGradeDialog(course.id)
          })
        ])
      ];

      if ((course.gradeComponents || []).length > 0 && !res.weightValid) {
        cardChildren.push(
          el('div', {
            className: 'grade-warning',
            role: 'alert',
            text: t('gradeWeightWarning', { total: formatScore(res.totalDefinedWeight) })
          })
        );
      }

      const badges = [];
      if (res.current !== null) {
        badges.push(el('span', { className: 'grade-badge', text: t('gradeAvgBadge', { avg: formatScore(res.current) }) }));
        badges.push(
          el('span', { className: 'grade-badge', text: t('gradeRefBadge', { letter: res.letter, points: res.points.toFixed(1) }) })
        );
        badges.push(
          el('span', { className: 'grade-badge', text: t('gradeWeightedBadge', { weight: formatScore(res.gradedWeight) }) })
        );
      } else {
        badges.push(el('span', { className: 'grade-badge', text: t('gradeNoScoreBadge') }));
      }
      if (course.ects > 0) {
        badges.push(el('span', { className: 'grade-badge', text: t('metaEcts', { ects: course.ects }) }));
      }
      cardChildren.push(el('div', { className: 'grade-badges' }, badges));

      if ((course.gradeComponents || []).length > 0) {
        const details = el('details', { className: 'grade-weights' }, [
          el('summary', { text: t('gradeComponentsSummary', { count: course.gradeComponents.length }) }),
          el(
            'ul',
            {},
            course.gradeComponents.map((c) =>
              el('li', { text: lang === 'en' ? `${c.label}: ${formatScore(c.weight)}%` : `${c.label}: %${formatScore(c.weight)}` })
            )
          )
        ]);
        cardChildren.push(details);
      }

      gridEl.append(el('article', { className: 'grade-course', style: { '--course': color } }, cardChildren));
    }
  }

  function renderAll() {
    renderProfileAndHeader();
    renderOnboarding();
    renderFocusBanner();
    renderTimerAndStopwatch();
    renderStats();
    renderSchedule();
    renderPriorityDesk();
    renderCourses();
    renderStudyHistoryAndReports();
    renderReadingAndHabits();
    renderGoalsAndMilestones();
    renderGrades();
  }

  // ==================== DIALOGS & FORMS ====================

  function openBlockDialog(block = null) {
    const dialog = $('#block-dialog');
    const isEdit = Boolean(block && block.id);
    editingBlockId = isEdit ? block.id : null;
    $('#block-dialog-title').textContent = isEdit ? t('dlgBlockEditTitle') : t('dlgBlockAddTitle');
    $('#block-error').textContent = '';

    const courseId = block?.courseId || '';
    populateCourseSelect($('#block-course'), courseId, true, true);
    populateTopicSelect($('#block-topic'), courseId, block?.topicId || '');

    $('#block-title').value = block?.title || '';
    $('#block-date').value = block?.date || selectedDate;
    $('#block-time').value = block?.time || '10:00';
    $('#block-duration').value = String(block?.duration || 50);
    $('#block-type').value = block?.type || 'practice';
    $('#block-status').value = block ? Model.normalizeBlockStatus(block) : 'planned';
    $('#block-actual-duration').value =
      block && block.actualDuration !== null && block.actualDuration !== undefined ? String(block.actualDuration) : '';
    $('#block-note').value = block?.note || '';
    $('#delete-block').hidden = !isEdit;
    dialog.showModal();
  }

  function openLogDialog(log = null) {
    const dialog = $('#log-dialog');
    const isEdit = Boolean(log && log.id);
    editingLogId = isEdit ? log.id : null;
    $('#log-dialog-title').textContent = isEdit ? t('dlgLogEditTitle') : t('dlgLogAddTitle');
    $('#log-error').textContent = '';

    populateCourseSelect($('#log-course'), log?.courseId || '', true, true);
    $('#log-date').value = log?.date || selectedDate;
    $('#log-minutes').value = String(log?.minutes || 45);
    $('#log-break').value = String(log?.breakMinutes || 0);
    $('#log-start-time').value = log?.startTime || '';
    $('#log-end-time').value = log?.endTime || '';
    $('#log-kind').value = log?.kind || 'study';
    $('#log-title').value = log?.title || '';
    $('#delete-log').hidden = !isEdit;
    dialog.showModal();
  }

  function renderColorSwatches() {
    const wrap = $('#course-swatches');
    clear(wrap);
    for (const swatch of Model.COURSE_PALETTE) {
      wrap.append(
        el('button', {
          type: 'button',
          className: 'swatch',
          style: { background: swatch.hex },
          'aria-label': swatch.name,
          'aria-pressed': String(swatch.hex.toLowerCase() === selectedCourseColor.toLowerCase()),
          onClick: () => {
            selectedCourseColor = swatch.hex;
            renderColorSwatches();
          }
        })
      );
    }
  }

  function openCourseDialog(course = null) {
    const dialog = $('#course-dialog');
    const isEdit = Boolean(course && course.id);
    editingCourseId = isEdit ? course.id : null;
    $('#course-dialog-title').textContent = isEdit ? t('dlgCourseEditTitle') : t('dlgCourseAddTitle');
    $('#course-error').textContent = '';

    $('#course-name').value = course?.name || '';
    $('#course-short').value = course?.short || '';
    $('#course-period').value = course?.period || '';
    $('#course-weekly-target').value = String(course?.weeklyTargetMinutes || 0);
    $('#course-priority').value = String(course?.priority || 2);
    $('#course-ects').value = String(course?.ects || 0);
    selectedCourseColor = course?.color || Model.COURSE_PALETTE[state.courses.length % Model.COURSE_PALETTE.length].hex;
    renderColorSwatches();

    $('#course-exam-label').value = course?.examLabel || '';
    $('#course-exam-date').value = course?.examDate || '';
    $('#course-exam-time').value = course?.examTime || '';
    $('#course-exercise-target').value = String(course?.exerciseTarget || 0);
    $('#course-strategy').value = course?.strategy || '';

    const archiveBtn = $('#archive-course-btn');
    archiveBtn.hidden = !isEdit;
    if (isEdit) {
      archiveBtn.textContent = course.archived ? t('unarchiveBtn') : t('archiveBtn');
    }
    $('#delete-course').hidden = !isEdit;
    dialog.showModal();
  }

  function openTopicDialog(courseId, topic = null) {
    const dialog = $('#topic-dialog');
    const isEdit = Boolean(topic && topic.id);
    editingTopicContext = { courseId, topicId: isEdit ? topic.id : null };
    $('#topic-dialog-title').textContent = isEdit ? t('dlgTopicEditTitle') : t('dlgTopicAddTitle');

    $('#topic-title').value = topic?.title || '';
    $('#topic-note').value = topic?.note || '';
    $('#topic-progress').value = String(topic?.progress ?? 0);
    $('#topic-target-minutes').value = String(topic?.targetMinutes ?? 0);
    $('#topic-target-date').value = topic?.targetDate || '';
    $('#delete-topic').hidden = !isEdit;
    dialog.showModal();
  }

  function openGoalDialog(goal = null) {
    const dialog = $('#goal-dialog');
    const isEdit = Boolean(goal && goal.id);
    editingGoalId = isEdit ? goal.id : null;
    $('#goal-dialog-title').textContent = isEdit ? t('dlgGoalEditTitle') : t('dlgGoalAddTitle');
    $('#goal-error').textContent = '';

    $('#goal-title').value = goal?.title || '';
    $('#goal-category').value = goal?.category || 'academic';
    $('#goal-priority').value = String(goal?.priority || 2);
    populateCourseSelect($('#goal-course'), goal?.courseId || '', true, true);
    $('#goal-date').value = goal?.date || '';
    $('#goal-note').value = goal?.note || '';
    $('#goal-steps').value = goal ? (goal.steps || []).map((s) => s.title).join('\n') : '';
    $('#delete-goal').hidden = !isEdit;
    dialog.showModal();
  }

  function openBookDialog(book = null) {
    const dialog = $('#book-dialog');
    const isEdit = Boolean(book && book.id);
    editingBookId = isEdit ? book.id : null;
    $('#book-dialog-title').textContent = isEdit ? t('dlgBookEditTitle') : t('dlgBookAddTitle');
    $('#book-error').textContent = '';

    $('#book-title').value = book?.title || '';
    $('#book-author').value = book?.author || '';
    $('#book-total-pages').value = String(book?.totalPages || 0);
    $('#book-daily-target').value = String(book?.dailyTargetPages || 0);
    $('#delete-book').hidden = !isEdit;
    dialog.showModal();
  }

  function openReadingLogDialog(rlog = null) {
    if (!(state.readingBooks || []).length) {
      showToast(t('toastBookFirst'));
      openBookDialog();
      return;
    }
    const dialog = $('#reading-log-dialog');
    const isEdit = Boolean(rlog && rlog.id);
    editingReadingLogId = isEdit ? rlog.id : null;
    $('#reading-log-dialog-title').textContent = isEdit ? t('dlgRlogEditTitle') : t('dlgRlogAddTitle');
    $('#rlog-error').textContent = '';

    const bookSelect = $('#rlog-book');
    clear(bookSelect);
    for (const book of state.readingBooks) {
      bookSelect.append(el('option', { value: book.id, text: book.title }));
    }
    bookSelect.value = rlog?.bookId || state.readingBooks[0].id;
    $('#rlog-date').value = rlog?.date || today;
    $('#rlog-pages').value = String(rlog?.pages ?? 20);
    $('#rlog-minutes').value = String(rlog?.minutes ?? 25);
    $('#rlog-note').value = rlog?.note || '';
    $('#delete-rlog').hidden = !isEdit;
    dialog.showModal();
  }

  function openHabitDialog(habit = null) {
    const dialog = $('#habit-dialog');
    const isEdit = Boolean(habit && habit.id);
    editingHabitId = isEdit ? habit.id : null;
    $('#habit-dialog-title').textContent = isEdit ? t('dlgHabitEditTitle') : t('dlgHabitAddTitle');
    const defaultName =
      habit && habit.id === 'habit-reading' && habit.name === 'Günlük okuma' ? t('defaultHabitReading') : habit?.name || '';
    $('#habit-name').value = defaultName;
    $('#delete-habit').hidden = !isEdit;
    dialog.showModal();
  }

  function openGradeDialog(courseId) {
    activeGradeCourseId = courseId;
    renderGradeDialogContents();
    $('#grade-dialog').showModal();
  }

  function renderGradeDialogContents() {
    const course = findCourse(activeGradeCourseId);
    if (!course) return;
    $('#grade-dialog-title').textContent = t('dlgGradeTitle', { course: course.name });
    $('#grade-error').textContent = '';

    const compList = $('#grade-comp-list');
    clear(compList);
    const comps = course.gradeComponents || [];
    const totalWeight = comps.reduce((s, c) => s + (Number(c.weight) || 0), 0);

    if (!comps.length) {
      compList.append(el('p', { className: 'section-caption', text: t('dlgGradeCompEmpty') }));
    } else {
      for (const comp of comps) {
        const weightLabel = lang === 'en' ? `${formatScore(comp.weight)}%` : `%${formatScore(comp.weight)}`;
        compList.append(
          el('div', { className: 'dialog-list-row' }, [
            el('span', { text: `${comp.label} — ${weightLabel}` }),
            el('button', {
              type: 'button',
              className: 'danger-button',
              text: t('deleteBtn'),
              onClick: () => {
                course.gradeComponents = course.gradeComponents.filter((c) => c.id !== comp.id);
                course.grades = (course.grades || []).map((g) =>
                  g.componentId === comp.id ? { ...g, componentId: '' } : g
                );
                persist();
                renderGradeDialogContents();
                renderGrades();
              }
            })
          ])
        );
      }
      if (Math.abs(totalWeight - 100) > 0.01) {
        compList.append(
          el('div', { className: 'grade-warning', text: t('dlgGradeWeightWarn', { total: formatScore(totalWeight) }) })
        );
      }
    }

    const compSelect = $('#ge-component');
    clear(compSelect);
    compSelect.append(el('option', { value: '', text: t('selectGeneralComp') }));
    for (const comp of comps) {
      const weightLabel = lang === 'en' ? `${formatScore(comp.weight)}%` : `%${formatScore(comp.weight)}`;
      compSelect.append(el('option', { value: comp.id, text: `${comp.label} (${weightLabel})` }));
    }

    const entryList = $('#grade-entry-list');
    clear(entryList);
    const grades = course.grades || [];
    if (!grades.length) {
      entryList.append(el('p', { className: 'section-caption', text: t('dlgGradeEntryEmpty') }));
    } else {
      for (const g of grades) {
        const comp = comps.find((c) => c.id === g.componentId);
        entryList.append(
          el('div', { className: 'dialog-list-row' }, [
            el('span', {
              text: `${g.label}${comp ? ` (${comp.label})` : ''} — ${formatScore(g.score)} / ${formatScore(g.maxScore)}`
            }),
            el('button', {
              type: 'button',
              className: 'danger-button',
              text: t('deleteBtn'),
              onClick: () => {
                course.grades = course.grades.filter((item) => item.id !== g.id);
                persist();
                renderGradeDialogContents();
                renderGrades();
              }
            })
          ])
        );
      }
    }
  }

  function openSettingsDialog() {
    $('#settings-name').value = localizedDefaultText(state.profile.name, 'Çalışma Alanım', 'defaultProfileName');
    $('#settings-period').value = localizedDefaultText(state.profile.period, 'Kişisel Öğrenme Planı', 'defaultProfilePeriod');
    $('#settings-subtitle').value = localizedDefaultText(
      state.profile.subtitle,
      'Kendi derslerini, konularını ve çalışma ritmini oluştur.',
      'defaultProfileSubtitle'
    );
    $('#settings-daily-goal').value = String(state.profile.dailyGoalMinutes || 0);
    $('#settings-dialog').showModal();
  }

  // ==================== OPTIONAL ON-DEVICE AI ====================

  async function initOnDeviceAI() {
    if (aiChecked) return;
    aiChecked = true;
    const statusEl = $('#ai-status');
    const inputEl = $('#ai-input');
    const sendBtn = $('#ai-send');

    const lm = globalThis.LanguageModel;
    if (!lm || typeof lm.availability !== 'function') {
      aiSupported = false;
      statusEl.textContent = t('aiUnsupported');
      inputEl.disabled = true;
      sendBtn.disabled = true;
      return;
    }

    try {
      const availability = await lm.availability();
      if (availability === 'unavailable') {
        aiSupported = false;
        statusEl.textContent = t('aiUnavailable');
        inputEl.disabled = true;
        sendBtn.disabled = true;
        return;
      }
      aiSupported = true;
      statusEl.textContent = availability === 'available' ? t('aiReady') : t('aiDownloadable');
      inputEl.disabled = false;
      sendBtn.disabled = false;
    } catch {
      aiSupported = false;
      statusEl.textContent = t('aiCheckFailed');
      inputEl.disabled = true;
      sendBtn.disabled = true;
    }
  }

  function appendAiMessage(role, text) {
    const log = $('#ai-messages');
    log.append(
      el('div', {}, [
        el('strong', { text: role === 'user' ? t('aiRoleUser') : t('aiRoleAssistant') }),
        el('p', { text })
      ])
    );
    log.scrollTop = log.scrollHeight;
  }

  async function handleAiSubmit(event) {
    event.preventDefault();
    if (!aiSupported || aiBusy) return;
    const inputEl = $('#ai-input');
    const sendBtn = $('#ai-send');
    const statusEl = $('#ai-status');
    const prompt = inputEl.value.trim();
    if (!prompt) return;

    inputEl.value = '';
    appendAiMessage('user', prompt);
    aiBusy = true;
    inputEl.disabled = true;
    sendBtn.disabled = true;
    statusEl.textContent = t('aiThinking');

    try {
      if (!aiSession) {
        aiSession = await globalThis.LanguageModel.create({
          systemPrompt: t('aiSystemPrompt')
        });
      }
      const reply = await aiSession.prompt(prompt);
      appendAiMessage('assistant', String(reply || t('aiNoReply')));
      statusEl.textContent = t('aiReadyShort');
    } catch {
      appendAiMessage('assistant', t('aiErrorReply'));
      statusEl.textContent = t('aiErrorStatus');
    } finally {
      aiBusy = false;
      inputEl.disabled = false;
      sendBtn.disabled = false;
    }
  }

  // ==================== EVENT BINDING ====================

  function bindEvents() {
    $$('.close-dialog').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dialog = btn.closest('dialog');
        if (dialog) dialog.close();
      });
    });

    $$('.nav-item').forEach((link) => {
      link.addEventListener('click', () => {
        $$('.nav-item').forEach((l) => l.classList.remove('active'));
        link.classList.add('active');
      });
    });

    // Language switchers
    $('#lang-toggle').addEventListener('click', () => setLanguage(lang === 'tr' ? 'en' : 'tr'));
    $('#lang-btn-tr').addEventListener('click', () => setLanguage('tr'));
    $('#lang-btn-en').addEventListener('click', () => setLanguage('en'));

    // Timer / Stopwatch mode switchers
    $('#mode-session-btn').addEventListener('click', () => {
      state.ui.timerMode = 'session';
      persist();
      renderTimerAndStopwatch();
    });
    $('#mode-stopwatch-btn').addEventListener('click', () => {
      state.ui.timerMode = 'stopwatch';
      persist();
      renderTimerAndStopwatch();
    });

    // Onboarding guide buttons
    $('#dismiss-guide-btn').addEventListener('click', () => {
      state.ui.onboardingDismissed = true;
      persist(t('toastGuideDismissed'));
      renderOnboarding();
    });
    const reopenGuide = () => {
      state.ui.onboardingDismissed = false;
      persist();
      renderOnboarding();
      $('#onboarding-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    $('#reopen-guide-top').addEventListener('click', reopenGuide);
    $('#reopen-guide-settings').addEventListener('click', reopenGuide);
    $('#onboarding-add-course').addEventListener('click', () => openCourseDialog());
    $('#onboarding-add-block').addEventListener('click', () => openBlockDialog({ date: selectedDate }));
    $('#onboarding-start-timer').addEventListener('click', () => {
      $('#timer-panel').scrollIntoView({ behavior: 'smooth', block: 'center' });
      const btn = state.ui?.timerMode === 'stopwatch' ? $('#stopwatch-start') : $('#timer-start');
      if (btn && !btn.hidden) btn.focus();
    });

    // Top & section action buttons
    $('#add-course-top').addEventListener('click', () => openCourseDialog());
    $('#add-course-priority').addEventListener('click', () => openCourseDialog());
    $('#add-course-section').addEventListener('click', () => openCourseDialog());
    $('#add-block-top').addEventListener('click', () => openBlockDialog({ date: selectedDate }));
    $('#add-block-inline').addEventListener('click', () => openBlockDialog({ date: selectedDate }));
    $('#add-log-inline').addEventListener('click', () => openLogDialog({ date: selectedDate }));
    $('#add-log-history').addEventListener('click', () => openLogDialog({ date: today }));
    $('#add-book-btn').addEventListener('click', () => openBookDialog());
    $('#add-reading-log-btn').addEventListener('click', () => openReadingLogDialog());
    $('#add-habit-btn').addEventListener('click', () => openHabitDialog());
    $('#add-goal-btn').addEventListener('click', () => openGoalDialog());
    $('#open-settings-sidebar').addEventListener('click', openSettingsDialog);
    $('#open-settings-panel').addEventListener('click', openSettingsDialog);

    // Course sorting & archive toggle
    $('#sort-courses-priority').addEventListener('click', () => {
      state.ui.courseSort = 'priority';
      persist();
      renderCourses();
    });
    $('#sort-courses-name').addEventListener('click', () => {
      state.ui.courseSort = 'name';
      persist();
      renderCourses();
    });
    $('#toggle-archived-courses').addEventListener('click', () => {
      state.ui.showArchivedCourses = !state.ui.showArchivedCourses;
      persist();
      renderCourses();
    });

    // Week navigation
    $('#previous-week').addEventListener('click', () => {
      weekStart = Model.addDays(weekStart, -7);
      selectedDate = weekStart;
      renderSchedule();
      renderPriorityDesk();
    });
    $('#next-week').addEventListener('click', () => {
      weekStart = Model.addDays(weekStart, 7);
      selectedDate = weekStart;
      renderSchedule();
      renderPriorityDesk();
    });
    $('#today-button').addEventListener('click', () => {
      selectedDate = today;
      weekStart = Model.startOfWeek(today);
      renderSchedule();
      renderPriorityDesk();
    });

    // Habit week navigation
    $('#habit-previous-week').addEventListener('click', () => {
      habitWeekStart = Model.addDays(habitWeekStart, -7);
      renderReadingAndHabits();
    });
    $('#habit-next-week').addEventListener('click', () => {
      habitWeekStart = Model.addDays(habitWeekStart, 7);
      renderReadingAndHabits();
    });
    $('#habit-today').addEventListener('click', () => {
      habitWeekStart = Model.startOfWeek(today);
      renderReadingAndHabits();
    });

    // Live Focus Session Timer events
    $('#timer-course').addEventListener('change', (e) => {
      populateTopicSelect($('#timer-topic'), e.target.value, '');
    });
    $('#timer-title').addEventListener('input', (e) => {
      if (state.activeSession) {
        state.activeSession.title = e.target.value.slice(0, 120);
        persist();
      }
    });
    $('#timer-start').addEventListener('click', () => {
      if (state.activeSession) return;
      const courseId = $('#timer-course').value || '';
      const topicId = $('#timer-topic').value || '';
      const course = findCourse(courseId);
      const topic = course?.topics?.find((tp) => tp.id === topicId);
      const defaultTitle = topic
        ? `${course.name} — ${topic.title}`
        : course
          ? t('timerCourseSessionTitle', { course: course.name })
          : t('timerDefaultTitle');
      state.activeSession = {
        id: Model.uid('sess'),
        courseId,
        topicId,
        title: $('#timer-title').value.trim() || defaultTitle,
        note: '',
        startedAt: Date.now(),
        pausedAt: null,
        totalBreakMs: 0,
        status: 'running'
      };
      persist(t('toastTimerStarted'));
      renderTimerAndStopwatch();
    });
    $('#timer-pause').addEventListener('click', () => {
      if (!state.activeSession || state.activeSession.status !== 'running') return;
      state.activeSession.status = 'paused';
      state.activeSession.pausedAt = Date.now();
      persist(t('toastTimerPaused'));
      renderTimerAndStopwatch();
    });
    $('#timer-resume').addEventListener('click', () => {
      if (!state.activeSession || state.activeSession.status !== 'paused') return;
      if (typeof state.activeSession.pausedAt === 'number') {
        state.activeSession.totalBreakMs += Math.max(0, Date.now() - state.activeSession.pausedAt);
      }
      state.activeSession.pausedAt = null;
      state.activeSession.status = 'running';
      persist(t('toastTimerResumed'));
      renderTimerAndStopwatch();
    });
    $('#timer-finish').addEventListener('click', () => {
      if (!state.activeSession) return;
      const snap = cloneState(state);
      const logEntry = Model.finalizeSessionToLog(state.activeSession, Date.now(), state.studyLogs);
      state.activeSession = null;
      $('#timer-title').value = '';
      if (logEntry) {
        state.studyLogs.push(logEntry);
        const breakInfo =
          logEntry.breakMinutes > 0 ? t('toastTimerSavedBreak', { duration: fmtDur(logEntry.breakMinutes, true) }) : '';
        persist(t('toastTimerSaved', { duration: fmtDur(logEntry.minutes, true), breakInfo }), true, snap);
      } else {
        persist(t('toastTimerClosed'));
      }
      renderAll();
    });
    $('#timer-cancel').addEventListener('click', () => {
      if (!state.activeSession) return;
      const timing = Model.computeSessionTiming(state.activeSession, Date.now());
      if (timing.netMs > 60000 && !window.confirm(t('timerCancelConfirm'))) {
        return;
      }
      state.activeSession = null;
      $('#timer-title').value = '';
      persist(t('toastTimerCancelled'));
      renderTimerAndStopwatch();
    });

    // Stopwatch events
    $('#stopwatch-start').addEventListener('click', () => {
      const sw = ensureStopwatchState();
      if (sw.status !== 'idle') return;
      sw.status = 'running';
      sw.startedAt = Date.now();
      persist(t('toastStopwatchStarted'));
      renderTimerAndStopwatch();
    });
    $('#stopwatch-pause').addEventListener('click', () => {
      const sw = ensureStopwatchState();
      if (sw.status !== 'running') return;
      sw.elapsedMs = Model.computeStopwatchMs(sw, Date.now());
      sw.startedAt = null;
      sw.status = 'paused';
      persist(t('toastStopwatchPaused'));
      renderTimerAndStopwatch();
    });
    $('#stopwatch-resume').addEventListener('click', () => {
      const sw = ensureStopwatchState();
      if (sw.status !== 'paused') return;
      sw.startedAt = Date.now();
      sw.status = 'running';
      persist(t('toastStopwatchResumed'));
      renderTimerAndStopwatch();
    });
    $('#stopwatch-lap').addEventListener('click', () => {
      const sw = ensureStopwatchState();
      if (sw.status !== 'running') return;
      if (sw.laps.length >= 200) return;
      const lap = Model.recordStopwatchLap(sw, Date.now());
      sw.laps.push(lap);
      persist(t('toastStopwatchLap', { num: lap.number, split: Model.formatStopwatchMs(lap.splitMs) }));
      renderStopwatch();
    });
    $('#stopwatch-reset').addEventListener('click', () => {
      const snap = cloneState(state);
      state.stopwatch = { status: 'idle', elapsedMs: 0, startedAt: null, laps: [] };
      persist(t('toastStopwatchReset'), true, snap);
      renderTimerAndStopwatch();
    });
    $('#stopwatch-save-log').addEventListener('click', () => {
      const sw = ensureStopwatchState();
      const nowMs = Date.now();
      const totalMs = Model.computeStopwatchMs(sw, nowMs);
      if (sw.status === 'running') {
        sw.elapsedMs = totalMs;
        sw.startedAt = null;
        sw.status = 'paused';
        persist();
        renderTimerAndStopwatch();
      }
      const minutes = Math.max(1, Math.min(1440, Math.round(totalMs / 60000)));
      openLogDialog({
        date: today,
        minutes,
        breakMinutes: 0,
        title: t('stopwatchLogDefaultTitle'),
        kind: 'study'
      });
    });

    // Block form dynamic topic dropdown + submit/delete
    $('#block-course').addEventListener('change', (e) => {
      populateTopicSelect($('#block-topic'), e.target.value, '');
    });
    $('#block-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const status = $('#block-status').value;
      const actualRaw = $('#block-actual-duration').value.trim();
      const actualDuration = actualRaw === '' ? null : Number(actualRaw);
      const candidate = {
        id: editingBlockId || Model.uid('blk'),
        courseId: $('#block-course').value || '',
        topicId: $('#block-topic').value || '',
        title: $('#block-title').value.trim(),
        date: $('#block-date').value,
        time: $('#block-time').value,
        duration: Number($('#block-duration').value),
        type: $('#block-type').value,
        status,
        done: status === 'done',
        actualDuration,
        note: $('#block-note').value.trim()
      };
      const error = Model.validateBlock(candidate, state.blocks, lang);
      if (error) {
        $('#block-error').textContent = error;
        return;
      }
      if (editingBlockId) {
        const idx = state.blocks.findIndex((b) => b.id === editingBlockId);
        if (idx >= 0) state.blocks[idx] = candidate;
      } else {
        state.blocks.push(candidate);
      }
      selectedDate = candidate.date;
      weekStart = Model.startOfWeek(candidate.date);
      $('#block-dialog').close();
      persist(editingBlockId ? t('toastBlockUpdated') : t('toastBlockAdded'));
      renderAll();
    });
    $('#delete-block').addEventListener('click', () => {
      if (!editingBlockId) return;
      const snap = cloneState(state);
      state.blocks = state.blocks.filter((b) => b.id !== editingBlockId);
      $('#block-dialog').close();
      persist(t('toastBlockDeleted'), true, snap);
      renderAll();
    });

    // Manual study log submit/delete
    $('#log-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const minutes = Math.round(Number($('#log-minutes').value));
      const breakMinutes = Math.max(0, Math.round(Number($('#log-break').value) || 0));
      const date = $('#log-date').value;
      const title = $('#log-title').value.trim();
      if (!Model.validDate(date) || !title || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
        $('#log-error').textContent = t('dlgLogError');
        return;
      }
      const entry = {
        id: editingLogId || Model.uid('log'),
        date,
        courseId: $('#log-course').value || '',
        topicId: '',
        title,
        minutes,
        breakMinutes,
        startTime: $('#log-start-time').value || '',
        endTime: $('#log-end-time').value || '',
        kind: $('#log-kind').value === 'class' ? 'class' : 'study',
        note: ''
      };
      if (editingLogId) {
        const idx = state.studyLogs.findIndex((l) => l.id === editingLogId);
        if (idx >= 0) state.studyLogs[idx] = { ...state.studyLogs[idx], ...entry };
      } else {
        state.studyLogs.push(entry);
      }
      selectedDate = date;
      weekStart = Model.startOfWeek(date);
      $('#log-dialog').close();
      persist(editingLogId ? t('toastLogUpdated') : t('toastLogAdded'));
      renderAll();
    });
    $('#delete-log').addEventListener('click', () => {
      if (!editingLogId) return;
      const snap = cloneState(state);
      state.studyLogs = state.studyLogs.filter((l) => l.id !== editingLogId);
      $('#log-dialog').close();
      persist(t('toastLogDeleted'), true, snap);
      renderAll();
    });

    // Daily quick todo form
    $('#day-todo-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('#day-todo-input');
      const title = input.value.trim();
      if (!title) return;
      if (!state.dailyTodos[selectedDate]) state.dailyTodos[selectedDate] = [];
      state.dailyTodos[selectedDate].push({ id: Model.uid('todo'), title: title.slice(0, 140), done: false });
      input.value = '';
      persist(t('toastTodoAdded'));
      renderSchedule();
    });

    // Course form submit / archive / delete
    $('#course-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#course-name').value.trim();
      if (!name) {
        $('#course-error').textContent = t('dlgCourseNameError');
        return;
      }
      const examDate = $('#course-exam-date').value || '';
      const examTime = $('#course-exam-time').value || '';
      const exerciseTarget = Math.max(0, Math.min(5000, Math.round(Number($('#course-exercise-target').value) || 0)));
      const weeklyTargetMinutes = Math.max(0, Math.min(10080, Math.round(Number($('#course-weekly-target').value) || 0)));
      const ects = Math.max(0, Math.min(60, Number($('#course-ects').value) || 0));
      const short = $('#course-short').value.trim() || name.slice(0, 6).toLocaleUpperCase(localeCode());

      if (editingCourseId) {
        const course = findCourse(editingCourseId);
        if (course) {
          course.name = name;
          course.short = short;
          course.period = $('#course-period').value.trim();
          course.weeklyTargetMinutes = weeklyTargetMinutes;
          course.priority = Number($('#course-priority').value) || 2;
          course.ects = ects;
          course.color = selectedCourseColor;
          course.examLabel = $('#course-exam-label').value.trim();
          course.examDate = examDate;
          course.examTime = examTime;
          course.exerciseTarget = exerciseTarget;
          course.exerciseCompleted = Math.min(course.exerciseCompleted || 0, exerciseTarget);
          course.strategy = $('#course-strategy').value.trim();
        }
      } else {
        state.courses.push({
          id: Model.uid('crs'),
          name,
          short,
          period: $('#course-period').value.trim(),
          weeklyTargetMinutes,
          priority: Number($('#course-priority').value) || 2,
          ects,
          color: selectedCourseColor,
          archived: false,
          examLabel: $('#course-exam-label').value.trim(),
          examDate,
          examTime,
          exerciseTarget,
          exerciseCompleted: 0,
          strategy: $('#course-strategy').value.trim(),
          topics: [],
          gradeComponents: [],
          grades: []
        });
      }
      $('#course-dialog').close();
      persist(editingCourseId ? t('toastCourseUpdated') : t('toastCourseAdded'));
      renderAll();
    });

    $('#archive-course-btn').addEventListener('click', () => {
      if (!editingCourseId) return;
      const course = findCourse(editingCourseId);
      if (!course) return;
      course.archived = !course.archived;
      $('#course-dialog').close();
      persist(
        course.archived
          ? t('toastCourseArchived', { course: course.name })
          : t('toastCourseUnarchived', { course: course.name })
      );
      renderAll();
    });

    $('#delete-course').addEventListener('click', () => {
      if (!editingCourseId) return;
      const course = findCourse(editingCourseId);
      if (!course) return;
      if (!window.confirm(t('dlgCourseDeleteConfirm', { name: course.name }))) return;

      const snap = cloneState(state);
      state.courses = state.courses.filter((c) => c.id !== editingCourseId);
      state.blocks = state.blocks.filter((b) => b.courseId !== editingCourseId);
      state.studyLogs = state.studyLogs.map((l) => (l.courseId === editingCourseId ? { ...l, courseId: '', topicId: '' } : l));
      state.goals = state.goals.map((g) => (g.courseId === editingCourseId ? { ...g, courseId: '' } : g));
      if (state.activeSession?.courseId === editingCourseId) {
        state.activeSession.courseId = '';
        state.activeSession.topicId = '';
      }
      $('#course-dialog').close();
      persist(t('toastCourseDeleted', { course: course.name }), true, snap);
      renderAll();
    });

    // Topic form submit/delete
    $('#topic-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!editingTopicContext) return;
      const course = findCourse(editingTopicContext.courseId);
      if (!course) return;
      const title = $('#topic-title').value.trim();
      if (!title) return;
      const progress = Math.max(0, Math.min(100, Math.round(Number($('#topic-progress').value) || 0)));
      const targetMinutes = Math.max(0, Math.min(10000, Math.round(Number($('#topic-target-minutes').value) || 0)));
      const payload = {
        id: editingTopicContext.topicId || Model.uid('top'),
        title,
        note: $('#topic-note').value.trim(),
        progress,
        done: progress >= 100,
        targetMinutes,
        targetDate: $('#topic-target-date').value || ''
      };
      if (editingTopicContext.topicId) {
        const idx = course.topics.findIndex((tp) => tp.id === editingTopicContext.topicId);
        if (idx >= 0) course.topics[idx] = payload;
      } else {
        course.topics.push(payload);
      }
      $('#topic-dialog').close();
      persist(editingTopicContext.topicId ? t('toastTopicUpdated') : t('toastTopicAdded'));
      renderAll();
    });

    $('#delete-topic').addEventListener('click', () => {
      if (!editingTopicContext?.topicId) return;
      const course = findCourse(editingTopicContext.courseId);
      if (!course) return;
      const snap = cloneState(state);
      course.topics = course.topics.filter((tp) => tp.id !== editingTopicContext.topicId);
      $('#topic-dialog').close();
      persist(t('toastTopicDeleted'), true, snap);
      renderAll();
    });

    // Goal form submit/delete
    $('#goal-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = $('#goal-title').value.trim();
      if (!title) {
        $('#goal-error').textContent = t('dlgGoalError');
        return;
      }
      const existing = editingGoalId ? state.goals.find((g) => g.id === editingGoalId) : null;
      const lines = $('#goal-steps')
        .value.split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const prevSteps = existing?.steps || [];
      const steps = lines.map((line, i) => ({
        id: prevSteps[i]?.id || Model.uid('step'),
        title: line.slice(0, 140),
        done: prevSteps[i]?.title === line ? prevSteps[i].done : false
      }));

      const payload = {
        id: editingGoalId || Model.uid('goal'),
        title,
        category: $('#goal-category').value,
        priority: Number($('#goal-priority').value) || 2,
        courseId: $('#goal-course').value || '',
        date: $('#goal-date').value || '',
        note: $('#goal-note').value.trim(),
        steps
      };
      if (editingGoalId) {
        const idx = state.goals.findIndex((g) => g.id === editingGoalId);
        if (idx >= 0) state.goals[idx] = payload;
      } else {
        state.goals.push(payload);
      }
      $('#goal-dialog').close();
      persist(editingGoalId ? t('toastGoalUpdated') : t('toastGoalAdded'));
      renderAll();
    });
    $('#delete-goal').addEventListener('click', () => {
      if (!editingGoalId) return;
      const snap = cloneState(state);
      state.goals = state.goals.filter((g) => g.id !== editingGoalId);
      $('#goal-dialog').close();
      persist(t('toastGoalDeleted'), true, snap);
      renderAll();
    });

    // Book form submit/delete
    $('#book-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = $('#book-title').value.trim();
      if (!title) {
        $('#book-error').textContent = t('dlgBookError');
        return;
      }
      const payload = {
        id: editingBookId || Model.uid('book'),
        title,
        author: $('#book-author').value.trim(),
        totalPages: Math.max(0, Math.min(20000, Math.round(Number($('#book-total-pages').value) || 0))),
        dailyTargetPages: Math.max(0, Math.min(1000, Math.round(Number($('#book-daily-target').value) || 0)))
      };
      if (editingBookId) {
        const idx = state.readingBooks.findIndex((b) => b.id === editingBookId);
        if (idx >= 0) state.readingBooks[idx] = payload;
      } else {
        state.readingBooks.push(payload);
      }
      $('#book-dialog').close();
      persist(editingBookId ? t('toastBookUpdated') : t('toastBookAdded'));
      renderAll();
    });
    $('#delete-book').addEventListener('click', () => {
      if (!editingBookId) return;
      const snap = cloneState(state);
      state.readingBooks = state.readingBooks.filter((b) => b.id !== editingBookId);
      state.readingLogs = state.readingLogs.filter((l) => l.bookId !== editingBookId);
      $('#book-dialog').close();
      persist(t('toastBookDeleted'), true, snap);
      renderAll();
    });

    // Reading log form submit/delete
    $('#reading-log-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const bookId = $('#rlog-book').value;
      const date = $('#rlog-date').value;
      const pages = Math.max(0, Math.round(Number($('#rlog-pages').value) || 0));
      const minutes = Math.max(0, Math.round(Number($('#rlog-minutes').value) || 0));
      if (!bookId || !Model.validDate(date) || (pages === 0 && minutes === 0)) {
        $('#rlog-error').textContent = t('dlgRlogError');
        return;
      }
      const payload = {
        id: editingReadingLogId || Model.uid('rlog'),
        bookId,
        date,
        pages,
        minutes,
        note: $('#rlog-note').value.trim()
      };
      if (editingReadingLogId) {
        const idx = state.readingLogs.findIndex((l) => l.id === editingReadingLogId);
        if (idx >= 0) state.readingLogs[idx] = payload;
      } else {
        state.readingLogs.push(payload);
      }
      $('#reading-log-dialog').close();
      persist(editingReadingLogId ? t('toastRlogUpdated') : t('toastRlogAdded'));
      renderAll();
    });
    $('#delete-rlog').addEventListener('click', () => {
      if (!editingReadingLogId) return;
      const snap = cloneState(state);
      state.readingLogs = state.readingLogs.filter((l) => l.id !== editingReadingLogId);
      $('#reading-log-dialog').close();
      persist(t('toastRlogDeleted'), true, snap);
      renderAll();
    });

    // Habit form submit/delete
    $('#habit-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#habit-name').value.trim();
      if (!name) return;
      if (editingHabitId) {
        const h = state.habits.find((item) => item.id === editingHabitId);
        if (h) h.name = name;
      } else {
        state.habits.push({ id: Model.uid('hab'), name, days: [] });
      }
      $('#habit-dialog').close();
      persist(editingHabitId ? t('toastHabitUpdated') : t('toastHabitAdded'));
      renderReadingAndHabits();
    });
    $('#delete-habit').addEventListener('click', () => {
      if (!editingHabitId) return;
      const snap = cloneState(state);
      state.habits = state.habits.filter((h) => h.id !== editingHabitId);
      $('#habit-dialog').close();
      persist(t('toastHabitDeleted'), true, snap);
      renderReadingAndHabits();
    });

    // Grade component & entry forms
    $('#grade-comp-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const course = findCourse(activeGradeCourseId);
      if (!course) return;
      const label = $('#gc-label').value.trim();
      const weight = Number($('#gc-weight').value);
      if (!label || !Number.isFinite(weight) || weight <= 0 || weight > 100) {
        $('#grade-error').textContent = t('dlgGradeCompError');
        return;
      }
      course.gradeComponents.push({ id: Model.uid('gc'), label, weight });
      $('#gc-label').value = '';
      $('#gc-weight').value = '';
      persist(t('toastGradeCompAdded'));
      renderGradeDialogContents();
      renderGrades();
    });
    $('#grade-entry-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const course = findCourse(activeGradeCourseId);
      if (!course) return;
      const label = $('#ge-label').value.trim();
      const score = Number($('#ge-score').value);
      const maxScore = Number($('#ge-max').value);
      if (!label || !Number.isFinite(score) || score < 0 || !Number.isFinite(maxScore) || maxScore <= 0) {
        $('#grade-error').textContent = t('dlgGradeEntryError');
        return;
      }
      course.grades.push({
        id: Model.uid('grd'),
        componentId: $('#ge-component').value || '',
        label,
        score,
        maxScore,
        date: today
      });
      $('#ge-label').value = '';
      $('#ge-score').value = '';
      persist(t('toastGradeAdded'));
      renderGradeDialogContents();
      renderGrades();
    });

    // Settings form
    $('#settings-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.profile.name = $('#settings-name').value.trim() || t('defaultProfileName');
      state.profile.period = $('#settings-period').value.trim() || t('defaultProfilePeriod');
      state.profile.subtitle = $('#settings-subtitle').value.trim() || t('defaultProfileSubtitle');
      state.profile.dailyGoalMinutes = Math.max(
        0,
        Math.min(1440, Math.round(Number($('#settings-daily-goal').value) || 0))
      );
      $('#settings-dialog').close();
      persist(t('toastSettingsSaved'));
      renderAll();
    });

    // JSON Export
    $('#export-data').addEventListener('click', () => {
      const payload = JSON.stringify(state, null, 2);
      const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `yorunge-backup-${today}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(t('toastExported'));
    });

    // JSON Import
    $('#import-data').addEventListener('click', () => {
      $('#import-file').value = '';
      $('#import-file').click();
    });
    $('#import-file').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const migrated = Storage.migrateState(parsed);
        if (!migrated || !Storage.validateState(migrated)) {
          showToast(t('toastImportInvalid'));
          return;
        }
        const snap = cloneState(state);
        state = migrated;
        persist(t('toastImportOk'), true, snap);
        renderAll();
      } catch {
        showToast(t('toastImportErr'));
      }
    });

    // Delete all data with confirmation
    $('#delete-all-data').addEventListener('click', () => {
      if (!window.confirm(t('confirmDeleteAll'))) return;
      const snap = cloneState(state);
      state = Storage.createEmptyState();
      persist(t('toastAllDeleted'), true, snap);
      renderAll();
    });

    // Optional AI dock
    $('#ai-toggle').addEventListener('click', () => {
      const panel = $('#ai-panel');
      const willOpen = panel.hidden;
      panel.hidden = !willOpen;
      $('#ai-toggle').setAttribute('aria-expanded', String(willOpen));
      if (willOpen) {
        initOnDeviceAI();
      }
    });
    $('#ai-close').addEventListener('click', () => {
      $('#ai-panel').hidden = true;
      $('#ai-toggle').setAttribute('aria-expanded', 'false');
    });
    $('#ai-form').addEventListener('submit', handleAiSubmit);

    // PWA Install
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      installPromptEvent = e;
    });
    $('#install-app').addEventListener('click', async () => {
      if (installPromptEvent) {
        installPromptEvent.prompt();
        await installPromptEvent.userChoice;
        installPromptEvent = null;
      } else {
        $('#install-dialog').showModal();
      }
    });
  }

  // ==================== BOOT ====================

  bindEvents();
  applyStaticTranslations();
  renderAll();

  if (loadResult.recovered) {
    showToast(t('toastRecovered'));
  } else if (!storageAvailable) {
    setSaveStatus(t('saveStatusClosed'), true);
  }
})();
