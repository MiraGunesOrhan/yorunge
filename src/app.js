(() => {
  'use strict';

  const Model = globalThis.YorungeModel;
  const Storage = globalThis.YorungeStorage;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const TR_DAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  const DATE_FORMAT_LONG = new Intl.DateTimeFormat('tr-TR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  });
  const DATE_FORMAT_SHORT = new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  });
  const DATE_FORMAT_MONTH_YEAR = new Intl.DateTimeFormat('tr-TR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  });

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
    return Model.validDate(dateStr) ? DATE_FORMAT_LONG.format(parseUtcDate(dateStr)) : '';
  }

  function formatDateShort(dateStr) {
    return Model.validDate(dateStr) ? DATE_FORMAT_SHORT.format(parseUtcDate(dateStr)) : '';
  }

  function formatWeekLabel(weekStart) {
    const weekEnd = Model.addDays(weekStart, 6);
    const sameMonth = weekStart.slice(0, 7) === weekEnd.slice(0, 7);
    if (sameMonth) {
      const startDay = Number(weekStart.slice(8, 10));
      const endDay = Number(weekEnd.slice(8, 10));
      return `${startDay}–${endDay} ${DATE_FORMAT_MONTH_YEAR.format(parseUtcDate(weekStart))}`;
    }
    return `${formatDateShort(weekStart)} – ${formatDateShort(weekEnd)} ${weekEnd.slice(0, 4)}`;
  }

  function formatDaysLeft(days) {
    if (days === null || days === undefined) return 'Tarih yok';
    if (days === 0) return 'Bugün';
    if (days === 1) return 'Yarın';
    if (days > 1) return `${days} gün kaldı`;
    return `${Math.abs(days)} gün önce`;
  }

  function formatScore(value) {
    if (value === null || value === undefined || Number.isNaN(value)) return '—';
    return Number(value).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
  }

  function initials(name) {
    const words = String(name || 'ÇA')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!words.length) return 'ÇA';
    return words
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toLocaleUpperCase('tr-TR');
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

  function setSaveStatus(text, isWarning = false) {
    const badge = $('#save-status');
    if (!badge) return;
    badge.textContent = text;
    badge.classList.toggle('warning', isWarning);
  }

  function persist(message = '', allowUndo = false, prevSnapshot = null) {
    const ok = storageAvailable ? Storage.saveState(window.localStorage, state) : false;
    if (ok) {
      setSaveStatus('● Bu tarayıcıya kaydedildi');
    } else {
      setSaveStatus('⚠ Yerel depolama kapalı / dolu — JSON yedeği al', true);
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
          text: 'Geri al',
          onClick: () => {
            if (!lastUndoSnapshot) return;
            state = lastUndoSnapshot;
            lastUndoSnapshot = null;
            Storage.saveState(window.localStorage, state);
            renderAll();
            showToast('Son işlem geri alındı.');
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
      selectEl.append(el('option', { value: '', text: 'Genel / Ders dışı' }));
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
            text: `${archivedMatch.name} (Arşiv)`
          })
        );
      }
    }
    selectEl.value = selectedId || '';
  }

  function populateTopicSelect(selectEl, courseId, selectedTopicId = '') {
    if (!selectEl) return;
    clear(selectEl);
    selectEl.append(el('option', { value: '', text: 'Konu seçilmedi (isteğe bağlı)' }));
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
    const name = state.profile.name || 'Çalışma Alanım';
    const period = state.profile.period || 'Kişisel Öğrenme Planı';
    const subtitle = state.profile.subtitle || 'Kendi derslerini, konularını ve çalışma ritmini oluştur.';

    $('#profile-avatar').textContent = initials(name);
    $('#sidebar-name').textContent = name;
    $('#sidebar-period').textContent = period;
    $('#breadcrumb-name').textContent = name;
    $('#breadcrumb-period').textContent = period;
    $('#today-label').textContent = `BUGÜN · ${formatDateLong(today).toLocaleUpperCase('tr-TR')}`;
    $('#intro-subtitle').textContent = subtitle;
  }

  function renderOnboarding() {
    const card = $('#onboarding-card');
    const reopenTop = $('#reopen-guide-top');
    const dismissed = Boolean(state.ui?.onboardingDismissed);
    card.hidden = dismissed;
    reopenTop.hidden = !dismissed;

    const status = Model.getOnboardingStatus(state);
    const stepsContainer = $('#onboarding-steps');
    clear(stepsContainer);
    status.steps.forEach((step, idx) => {
      stepsContainer.append(
        el('div', { className: `onboarding-step${step.done ? ' done' : ''}` }, [
          el('span', { className: 'step-badge', text: step.done ? '✓' : String(idx + 1) }),
          el('span', { text: step.label })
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
          ? `Bugün: ${next.title}`
          : `${next.title} (${formatDateShort(next.date)})`;
    } else {
      countDaysEl.textContent = '—';
      countLabelEl.textContent = 'Yaklaşan tarih eklenmedi';
    }

    if (!activeCourses().length) {
      titleEl.textContent = 'İlk dersini veya öğrenme alanını ekle.';
      descEl.textContent =
        'Ders veya öğrenme alanı eklediğinde, öncelik ve yaklaşan tarihlere göre sıradaki en iyi odak önerisi burada görünür.';
      btnEl.textContent = 'İlk öğrenme alanını ekle ↗';
      btnEl.onclick = () => openCourseDialog();
      return;
    }

    if (!rec) {
      titleEl.textContent = 'Aktif konuların tamamlandı. Harika gidiyorsun!';
      descEl.textContent = 'Yeni konular ekleyebilir, tekrar bloğu planlayabilir veya bir okuma oturumu kaydedebilirsin.';
      btnEl.textContent = 'Çalışma bloğu planla ↗';
      btnEl.onclick = () => openBlockDialog({ date: selectedDate });
      return;
    }

    const { course, progress, daysLeft } = rec;
    const nextTopic = (course.topics || []).find((t) => !t.done);
    titleEl.textContent = nextTopic ? `${course.name}: ${nextTopic.title}` : `${course.name} üzerine odaklan`;

    const parts = [];
    if (daysLeft !== null && daysLeft >= 0) {
      parts.push(`${course.examLabel || 'Hedef tarih'} için ${formatDaysLeft(daysLeft).toLowerCase()}.`);
    }
    if (progress.topicTotal > 0) {
      parts.push(`${progress.topicRemaining} konu bekliyor (%${progress.percent} tamamlandı).`);
    } else {
      parts.push('Bu alan için ilk konunu ekleyip çalışma bloğu planlayabilirsin.');
    }
    descEl.textContent = parts.join(' ');
    btnEl.textContent = 'Bu alan için blok planla ↗';
    btnEl.onclick = () =>
      openBlockDialog({
        date: selectedDate,
        courseId: course.id,
        topicId: nextTopic ? nextTopic.id : '',
        title: nextTopic ? nextTopic.title : `${course.name} çalışma oturumu`
      });
  }

  function renderTimer() {
    const panel = $('#timer-panel');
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

    panel.classList.toggle('running', isActive && session.status === 'running');
    panel.classList.toggle('paused', isActive && session.status === 'paused');

    startBtn.hidden = isActive;
    pauseBtn.hidden = !isActive || session.status !== 'running';
    resumeBtn.hidden = !isActive || session.status !== 'paused';
    finishBtn.hidden = !isActive;
    cancelBtn.hidden = !isActive;

    statusPill.className = 'status-pill';
    if (!isActive) {
      statusPill.textContent = '● Hazır';
      breakInfo.textContent = 'Mola: 0 dk';
      clockEl.textContent = '00:00:00';
      stopTimerTicker();
      return;
    }

    if (session.status === 'running') {
      statusPill.classList.add('running');
      statusPill.textContent = '● Çalışılıyor';
    } else {
      statusPill.classList.add('paused');
      statusPill.textContent = '⏸ Molada';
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
        ? `Mola: ${Model.formatDuration(timing.breakMinutes, true)}`
        : `Mola: ${breakSecs} sn`;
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

  function renderStats() {
    const todayStats = Model.getDailyStats(state, today);
    const currentWeekStart = Model.startOfWeek(today);
    const currentWeekEnd = Model.addDays(currentWeekStart, 6);
    const historyRows = Model.getStudyHistory(state, today);
    const weekTotals = Model.getPeriodTotals(historyRows, currentWeekStart, currentWeekEnd);
    const overall = Model.getOverallProgress(state);
    const weeklyTarget = Model.getWeeklyTargetMinutes(state);

    $('#stat-today-time').textContent = Model.formatDuration(todayStats.doneMinutes, true);
    const todayParts = [];
    if (todayStats.doneSessions > 0) todayParts.push(`${todayStats.doneSessions} oturum`);
    if (todayStats.plannedMinutes > 0) {
      todayParts.push(`${Model.formatDuration(todayStats.plannedMinutes, true)} planlı kaldı`);
    }
    if (state.profile.dailyGoalMinutes > 0) {
      const pct = Math.min(100, Math.round((todayStats.doneMinutes / state.profile.dailyGoalMinutes) * 100));
      todayParts.push(`Günlük hedef %${pct}`);
    }
    $('#stat-today-detail').textContent = todayParts.length ? todayParts.join(' · ') : 'Henüz kayıt yok';

    $('#stat-week-time').textContent = Model.formatDuration(weekTotals.doneMinutes, true);
    if (weeklyTarget > 0) {
      const goalPct = Math.min(999, Math.round((weekTotals.doneMinutes / weeklyTarget) * 100));
      $('#stat-week-goal').textContent = `Haftalık hedef %${goalPct} (${Model.formatDuration(weeklyTarget, true)})`;
    } else {
      $('#stat-week-goal').textContent =
        weekTotals.sessions > 0 ? `${weekTotals.sessions} net oturum` : 'Haftalık hedef belirlenmedi';
    }

    $('#stat-progress').textContent = `%${overall.percent}`;
    $('#stat-units').textContent = `${overall.done} / ${overall.total} konu ve adım`;

    const active = activeCourses();
    const archivedCount = archivedCourses().length;
    $('#stat-courses-count').textContent = String(active.length);
    $('#stat-remaining-detail').textContent =
      archivedCount > 0
        ? `${overall.remaining} bekleyen adım · ${archivedCount} arşiv`
        : `${overall.remaining} bekleyen adım`;
  }

  function renderSchedule() {
    $('#week-label').textContent = formatWeekLabel(weekStart);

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
            el('span', { text: TR_DAYS_SHORT[i] }),
            el('strong', { text: String(Number(dateStr.slice(8, 10))) }),
            dots
          ]
        )
      );
    }

    const dayStats = Model.getDailyStats(state, selectedDate);
    $('#day-title').textContent = formatDateLong(selectedDate);
    $('#day-total').textContent = `Planlanan: ${Model.formatDuration(dayStats.plannedTotalMinutes, true)} · Gerçekleşen net: ${Model.formatDuration(dayStats.doneMinutes, true)}`;

    const listEl = $('#block-list');
    clear(listEl);

    const blocks = (state.blocks || [])
      .filter((b) => b.date === selectedDate)
      .sort((a, b) => a.time.localeCompare(b.time));
    const logs = (state.studyLogs || []).filter((l) => l.date === selectedDate);

    if (!blocks.length && !logs.length) {
      listEl.append(
        el('div', { className: 'empty-blocks' }, [
          el('strong', { text: 'Bu gün için henüz çalışma bloğu veya kayıt yok.' }),
          el('span', { text: 'Yukarıdan çalışma bloğu planlayabilir veya canlı zamanlayıcıyla oturum başlatabilirsin.' })
        ])
      );
    } else {
      for (const block of blocks) {
        const course = findCourse(block.courseId);
        const color = course?.color || Model.DEFAULT_COURSE_COLOR;
        const status = Model.normalizeBlockStatus(block);
        const topic = course?.topics?.find((t) => t.id === block.topicId);

        const rowClasses = ['block-row'];
        if (status === 'done') rowClasses.push('done');
        if (status === 'missed') rowClasses.push('missed');

        const metaChildren = [
          el('strong', { text: course ? course.short || course.name : 'Genel' }),
          el('span', { text: `· ${Model.BLOCK_TYPES[block.type] || 'Çalışma'}` }),
          el('span', { text: `· Plan: ${Model.formatDuration(block.duration, true)}` })
        ];

        if (status === 'done') {
          const actual = Model.blockEffectiveMinutes(block);
          metaChildren.push(
            el('span', {
              className: 'status-pill running',
              text: actual !== block.duration ? `Tamamlandı (${Model.formatDuration(actual, true)})` : 'Tamamlandı'
            })
          );
        } else if (status === 'missed') {
          metaChildren.push(el('span', { className: 'status-pill missed', text: 'Tamamlanmadı' }));
        } else {
          metaChildren.push(el('span', { className: 'status-pill', text: 'Planlandı' }));
        }

        if (topic) {
          metaChildren.push(el('span', { text: `· Konu: ${topic.title}` }));
        }
        if (block.note) {
          metaChildren.push(el('span', { text: `· ${block.note}` }));
        }

        const checkbox = el('input', {
          type: 'checkbox',
          className: 'check',
          checked: status === 'done',
          'aria-label': `${block.title} bloğunu tamamlandı olarak işaretle`,
          onChange: () => {
            const snap = cloneState(state);
            const target = state.blocks.find((b) => b.id === block.id);
            if (!target) return;
            const nextDone = Model.normalizeBlockStatus(target) !== 'done';
            target.done = nextDone;
            target.status = nextDone ? 'done' : 'planned';
            persist(nextDone ? 'Blok tamamlandı olarak işaretlendi.' : 'Blok tekrar planlandı durumuna alındı.', true, snap);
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
              'aria-label': `${block.title} bloğunu düzenle`,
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
          el('strong', { text: course ? course.short || course.name : 'Genel' }),
          el('span', { text: log.kind === 'class' ? '· Ders / Eğitim' : '· Net oturum kaydı' }),
          el('span', { text: `· Net: ${Model.formatDuration(log.minutes, true)}` })
        ];
        if (log.breakMinutes > 0) {
          metaParts.push(el('span', { text: `· Mola: ${Model.formatDuration(log.breakMinutes, true)}` }));
        }
        const timeRange = log.startTime && log.endTime ? `${log.startTime}–${log.endTime}` : log.startTime || 'Kayıt';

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
              'aria-label': `${log.title} kaydını düzenle`,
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
            'aria-label': `${todo.title} görevini sil`,
            text: '×',
            onClick: () => {
              state.dailyTodos[selectedDate] = (state.dailyTodos[selectedDate] || []).filter((t) => t.id !== todo.id);
              if (!state.dailyTodos[selectedDate].length) delete state.dailyTodos[selectedDate];
              persist('Günlük görev silindi.');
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
      list.append(
        el('div', { className: 'empty-blocks' }, [
          el('span', { text: 'Henüz aktif ders veya öğrenme alanı yok. Eklediğin alanları buradan önceliklendirebilirsin.' })
        ])
      );
      $('#desk-note-title').textContent = 'Öncelik ve denge';
      $('#desk-note-body').textContent = 'Ders veya öğrenme alanı eklediğinde en yakın tarih ve odak dengesi burada görünür.';
    } else {
      const sorted = [...courses].sort((a, b) => (b.priority || 2) - (a.priority || 2) || a.name.localeCompare(b.name, 'tr'));
      for (const course of sorted) {
        const select = el(
          'select',
          {
            'aria-label': `${course.name} önceliği`,
            onChange: (event) => {
              course.priority = Number(event.target.value);
              persist(`${course.name} önceliği güncellendi.`);
              renderAll();
            }
          },
          [
            el('option', { value: '3', text: 'Yüksek', selected: course.priority === 3 }),
            el('option', { value: '2', text: 'Orta', selected: course.priority === 2 }),
            el('option', { value: '1', text: 'Düşük', selected: course.priority === 1 })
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
        $('#desk-note-title').textContent = `En yakın tarih: ${formatDaysLeft(upcoming[0].daysLeft)}`;
        $('#desk-note-body').textContent = `${upcoming[0].title} (${formatDateShort(upcoming[0].date)}). Yüksek öncelikli alanlara bu hafta öncelik verebilirsin.`;
      } else {
        $('#desk-note-title').textContent = 'Ritim dengesi';
        $('#desk-note-body').textContent = `${courses.length} aktif öğrenme alanın var. Haftalık çalışma bloklarıyla düzenli ilerleyebilirsin.`;
      }
    }

    // Planned blocks distribution for the selected week
    const weekEnd = Model.addDays(weekStart, 6);
    const weekBlocks = (state.blocks || []).filter((b) => b.date >= weekStart && b.date <= weekEnd);
    const byCourse = new Map();
    let totalPlanned = 0;
    for (const block of weekBlocks) {
      const key = block.courseId || '__general__';
      byCourse.set(key, (byCourse.get(key) || 0) + (Number(block.duration) || 0));
      totalPlanned += Number(block.duration) || 0;
    }

    $('#mix-total').textContent = `${Model.formatDuration(totalPlanned, true)} (seçili hafta)`;
    const mixBar = $('#mix-bar');
    const mixLegend = $('#mix-legend');
    clear(mixBar);
    clear(mixLegend);

    if (totalPlanned === 0) {
      mixLegend.append(el('span', { text: 'Seçili hafta için planlanmış blok yok.' }));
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
          `${course ? course.short || course.name : 'Genel'} (${Model.formatDuration(mins, true)})`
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
      ? `Aktif alanları göster (${activeCourses().length})`
      : `Arşivlenenler (${archived.length})`;
    toggleBtn.classList.toggle('active-filter', showArchived);

    const grid = $('#course-cards');
    clear(grid);

    const list = (showArchived ? archived : activeCourses()).slice();
    if (sortMode === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    } else {
      list.sort((a, b) => (b.priority || 2) - (a.priority || 2) || a.name.localeCompare(b.name, 'tr'));
    }

    if (!list.length) {
      grid.append(
        el('div', { className: 'empty-blocks', style: { gridColumn: '1 / -1' } }, [
          el('strong', {
            text: showArchived
              ? 'Arşivlenmiş ders veya öğrenme alanı yok.'
              : 'Henüz ders veya öğrenme alanı eklemedin.'
          }),
          el('p', {
            style: { margin: '6px 0 12px' },
            text: showArchived
              ? 'Tamamladığın veya ara verdiğin dersleri arşivlediğinde geçmiş çalışma raporların korunur.'
              : 'İngilizce, Yazılım, ALES, üniversite dersi veya kitap okuma gibi istediğin herhangi bir öğrenme alanı oluşturabilirsin.'
          }),
          !showArchived
            ? el('button', {
                type: 'button',
                className: 'button primary',
                text: '＋ İlk dersini / öğrenme alanını ekle',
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
      metaParts.push(`Öncelik: ${Model.PRIORITY_LABELS[course.priority] || 'Orta'}`);
      if (course.weeklyTargetMinutes > 0) {
        metaParts.push(`Haftalık hedef: ${Model.formatDuration(course.weeklyTargetMinutes, true)}`);
      }
      if (course.ects > 0) metaParts.push(`${course.ects} AKTS`);
      if (course.examDate) {
        const dLeft = Model.dayDifference(today, course.examDate);
        metaParts.push(`${course.examLabel || 'Tarih'}: ${formatDateShort(course.examDate)} (${formatDaysLeft(dLeft)})`);
      }

      const headerActions = [
        el('button', {
          type: 'button',
          className: 'small-button',
          text: 'Düzenle',
          onClick: () => openCourseDialog(course)
        })
      ];

      if (course.archived) {
        headerActions.unshift(
          el('button', {
            type: 'button',
            className: 'small-button',
            text: 'Arşivden çıkar',
            onClick: () => {
              course.archived = false;
              persist(`${course.name} tekrar aktif alanlara alındı.`);
              renderAll();
            }
          })
        );
      }

      const cardChildren = [
        el('div', { className: 'workload-card-header' }, [
          el('div', {}, [
            el('span', {
              className: 'course-tag',
              text: course.archived
                ? `${course.short || 'ALAN'} · ARŞİV`
                : course.short || course.name.slice(0, 6).toLocaleUpperCase('tr-TR')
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
          el('span', { text: `${progress.topicDone} / ${progress.topicTotal} konu tamamlandı` }),
          el('strong', { text: `%${progress.percent}` })
        ]),
        el('div', { className: 'progress-track' }, [
          el('span', { style: { width: `${progress.percent}%` } })
        ])
      );

      // Topics header + list
      const topicsHeader = el('div', { className: 'topics-title' }, [
        el('span', { text: 'KONULAR VE ALT BAŞLIKLAR' }),
        !course.archived
          ? el('button', {
              type: 'button',
              className: 'text-button',
              text: '＋ Konu ekle',
              onClick: () => openTopicDialog(course.id)
            })
          : null
      ]);
      cardChildren.push(topicsHeader);

      const topics = course.topics || [];
      if (!topics.length) {
        cardChildren.push(
          el('p', {
            className: 'section-caption',
            style: { marginBottom: '8px' },
            text: 'Henüz konu eklenmedi. Konuları ekleyip yukarı/aşağı sıralayabilirsin.'
          })
        );
      } else {
        topics.forEach((topic, idx) => {
          const checkId = `topic-${topic.id}`;
          const subBadges = [];
          if (!topic.done && topic.progress > 0) {
            subBadges.push(el('span', { className: 'partial-pill', text: `%${topic.progress}` }));
          }
          if (topic.targetMinutes > 0) {
            subBadges.push(el('span', { className: 'due-pill', text: Model.formatDuration(topic.targetMinutes, true) }));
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
                  'aria-label': `${topic.title} konusunu yukarı taşı`,
                  text: '↑',
                  onClick: () => moveTopic(course.id, idx, -1)
                }),
                el('button', {
                  type: 'button',
                  className: 'topic-edit',
                  disabled: idx === topics.length - 1,
                  'aria-label': `${topic.title} konusunu aşağı taşı`,
                  text: '↓',
                  onClick: () => moveTopic(course.id, idx, 1)
                }),
                el('button', {
                  type: 'button',
                  className: 'topic-edit',
                  'aria-label': `${topic.title} konusunu düzenle`,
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
          'aria-label': `${course.name} çözülen soru sayısı`,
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
              el('strong', { text: 'Soru / Alıştırma Takibi' }),
              el('span', { text: `${progress.exerciseCompleted} / ${progress.exerciseTarget}` })
            ]),
            el('div', { className: 'counter' }, [
              el('button', {
                type: 'button',
                'aria-label': 'Azalt',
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
                'aria-label': 'Artır',
                text: '+',
                onClick: () => {
                  course.exerciseCompleted = Math.min(progress.exerciseTarget, (course.exerciseCompleted || 0) + 1);
                  persist();
                  renderAll();
                }
              }),
              el('span', { className: 'exercise-left', text: `${progress.exerciseRemaining} kaldı` })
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
    persist('Konu sırası güncellendi.');
    renderCourses();
    renderTimer();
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

    $('#history-total').textContent = `${Model.formatDuration(allTotals.doneMinutes, true)} net`;
    $('#study-week-total').textContent = Model.formatDuration(weekTotals.doneMinutes, true);
    $('#study-week-detail').textContent = `${weekTotals.sessions} oturum · ${formatWeekLabel(currentWeekStart)}`;

    $('#study-month-total').textContent = Model.formatDuration(monthTotals.doneMinutes, true);
    $('#study-month-detail').textContent = `${monthTotals.sessions} oturum · ${DATE_FORMAT_MONTH_YEAR.format(parseUtcDate(today))}`;

    $('#study-plan-vs-actual').textContent = `${Model.formatDuration(weekTotals.plannedTotalMinutes, true)} / ${Model.formatDuration(weekTotals.doneMinutes, true)}`;
    if (weekTotals.plannedTotalMinutes > 0) {
      const ratio = Math.round((weekTotals.doneMinutes / weekTotals.plannedTotalMinutes) * 100);
      $('#study-plan-vs-actual-detail').textContent = `Planlanan blokların %${ratio} kadar net süre gerçekleşti`;
    } else {
      $('#study-plan-vs-actual-detail').textContent = 'Bu hafta için planlanmış blok yok';
    }

    $('#study-all-total').textContent = Model.formatDuration(allTotals.doneMinutes, true);
    $('#study-all-detail').textContent =
      allTotals.classMinutes > 0
        ? `${allTotals.sessions} oturum · +${Model.formatDuration(allTotals.classMinutes, true)} ders/eğitim`
        : `${allTotals.sessions} toplam çalışma oturumu`;

    // Last 4 weeks chart (honest zeros if empty)
    const fourWeeks = Model.getLastFourWeeks(state, today);
    const maxWeekMins = Math.max(60, ...fourWeeks.map((w) => w.doneMinutes));
    const chartEl = $('#four-week-chart');
    clear(chartEl);
    for (const wk of fourWeeks) {
      const heightPct = wk.doneMinutes > 0 ? Math.max(6, Math.round((wk.doneMinutes / maxWeekMins) * 100)) : 2;
      const rangeLabel = `${formatDateShort(wk.startDate)}–${formatDateShort(wk.endDate)}`;
      chartEl.append(
        el('div', { className: 'week-bar-col' }, [
          el('span', { className: 'week-bar-val', text: Model.formatDuration(wk.doneMinutes, true) }),
          el('div', { className: 'week-bar-track', title: `${rangeLabel}: ${Model.formatDuration(wk.doneMinutes)}` }, [
            el('div', {
              className: 'week-bar-fill',
              style: {
                height: `${heightPct}%`,
                opacity: wk.doneMinutes > 0 ? '1' : '0.25'
              }
            })
          ]),
          el('span', { className: 'week-bar-label', text: wk.isCurrent ? `Bu hafta\n(${rangeLabel})` : rangeLabel })
        ])
      );
    }

    // Course time distribution (preserves archived courses)
    const dist = Model.getCourseTimeDistribution(state);
    const distEl = $('#course-dist-list');
    clear(distEl);
    if (!dist.length) {
      distEl.append(
        el('p', {
          className: 'section-caption',
          text: 'Henüz tamamlanmış çalışma kaydı yok. Zamanlayıcıyı bitirdiğinde veya bir bloğu tamamladığında dağılım burada oluşur.'
        })
      );
    } else {
      for (const row of dist) {
        distEl.append(
          el('div', { style: { '--course': row.color } }, [
            el('div', { className: 'dist-row-head' }, [
              el('strong', { text: row.name }),
              el('span', { text: `${Model.formatDuration(row.minutes, true)} (%${row.percent})` })
            ]),
            el('div', { className: 'progress-track' }, [
              el('span', { style: { width: `${row.percent}%` } })
            ])
          ])
        );
      }
    }

    // Daily history table
    const tbody = $('#history-rows');
    clear(tbody);
    if (!historyRows.length) {
      tbody.append(
        el('tr', {}, [
          el('td', {
            colSpan: 3,
            className: 'history-empty',
            text: 'Henüz çalışma kaydı yok. Zamanlayıcı ile oturum kaydedebilir veya manuel süre ekleyebilirsin.'
          })
        ])
      );
      return;
    }

    for (const row of historyRows) {
      const detailParts = [];
      detailParts.push(`Planlanan: ${Model.formatDuration(row.plannedTotalMinutes, true)}`);
      if (row.doneSessions > 0) detailParts.push(`${row.doneSessions} oturum`);
      if (row.classMinutes > 0) detailParts.push(`+${Model.formatDuration(row.classMinutes, true)} ders/eğitim`);

      tbody.append(
        el('tr', { className: row.date === today ? 'history-today' : '' }, [
          el('th', { scope: 'row' }, [
            el('button', {
              type: 'button',
              className: 'history-day',
              text: row.date === today ? `${formatDateLong(row.date)} (Bugün)` : formatDateLong(row.date),
              onClick: () => {
                selectedDate = row.date;
                weekStart = Model.startOfWeek(row.date);
                renderSchedule();
                $('#schedule').scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            })
          ]),
          el('td', {}, [
            el('span', { className: 'history-duration', text: Model.formatDuration(row.doneMinutes, true) })
          ]),
          el('td', {}, [
            el('span', { className: 'history-detail', text: detailParts.join(' · ') })
          ])
        ])
      );
    }
  }

  function renderReadingAndHabits() {
    // Books list
    const bookListEl = $('#book-list');
    clear(bookListEl);
    const books = state.readingBooks || [];

    if (!books.length) {
      bookListEl.append(
        el('div', { className: 'empty-blocks', style: { gridColumn: '1 / -1' } }, [
          el('strong', { text: 'Henüz kitap veya okuma listesi eklemedin.' }),
          el('span', { text: 'Okuduğun kitapları ekleyip günlük sayfa ve dakika kayıtlarıyla okuma alışkanlığını izleyebilirsin.' })
        ])
      );
    } else {
      for (const book of books) {
        const prog = Model.getBookProgress(book, state.readingLogs || []);
        const subText = [
          book.author || null,
          book.dailyTargetPages > 0 ? `Günlük hedef: ${book.dailyTargetPages} sayfa` : null
        ]
          .filter(Boolean)
          .join(' · ');

        const statsLabel =
          prog.totalPages > 0
            ? `${prog.pagesRead} / ${prog.totalPages} sayfa (%${prog.percent})`
            : `${prog.pagesRead} sayfa okundu`;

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
                text: 'Düzenle',
                onClick: () => openBookDialog(book)
              })
            ]),
            el('div', { className: 'workload-summary', style: { margin: '2px 0' } }, [
              el('span', { text: statsLabel }),
              el('strong', { text: Model.formatDuration(prog.minutesRead, true) })
            ]),
            prog.totalPages > 0
              ? el('div', { className: 'progress-track' }, [el('span', { style: { width: `${prog.percent}%` } })])
              : null,
            el('div', { className: 'book-card-actions' }, [
              el('button', {
                type: 'button',
                className: 'small-button',
                text: '＋ Okuma kaydet',
                onClick: () => openReadingLogDialog({ bookId: book.id })
              })
            ])
          ])
        );
      }
    }

    // Recent reading logs
    const rLogListEl = $('#reading-log-list');
    clear(rLogListEl);
    const recentLogs = [...(state.readingLogs || [])]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 12);

    if (!recentLogs.length) {
      rLogListEl.append(el('p', { className: 'section-caption', text: 'Henüz okuma oturumu kaydedilmedi.' }));
    } else {
      for (const rlog of recentLogs) {
        const book = books.find((b) => b.id === rlog.bookId);
        const parts = [
          formatDateShort(rlog.date),
          book ? book.title : 'Silinmiş kitap',
          rlog.pages > 0 ? `${rlog.pages} sayfa` : null,
          rlog.minutes > 0 ? Model.formatDuration(rlog.minutes, true) : null,
          rlog.note || null
        ].filter(Boolean);

        rLogListEl.append(
          el('div', { className: 'dialog-list-row' }, [
            el('span', { text: parts.join(' · ') }),
            el('button', {
              type: 'button',
              className: 'small-button',
              text: 'Düzenle',
              onClick: () => openReadingLogDialog(rlog)
            })
          ])
        );
      }
    }

    // Weekly habits tracker
    $('#habit-week-label').textContent = `Alışkanlıklar · ${formatWeekLabel(habitWeekStart)}`;
    const habitListEl = $('#habit-list');
    clear(habitListEl);
    const habits = state.habits || [];

    if (!habits.length) {
      habitListEl.append(
        el('p', { className: 'section-caption', text: 'Henüz günlük alışkanlık tanımlanmadı. Yukarıdan yeni alışkanlık ekleyebilirsin.' })
      );
      return;
    }

    for (const habit of habits) {
      const streak = Model.habitStreak(habit.days, today);
      const daySet = new Set(habit.days || []);
      const dayNodes = [];

      for (let i = 0; i < 7; i += 1) {
        const dateStr = Model.addDays(habitWeekStart, i);
        const isFuture = dateStr > today;
        const checked = daySet.has(dateStr);

        dayNodes.push(
          el('label', { className: 'habit-day' }, [
            el('span', { text: TR_DAYS_SHORT[i] }),
            el('strong', { text: String(Number(dateStr.slice(8, 10))) }),
            el('input', {
              type: 'checkbox',
              className: 'check',
              checked,
              disabled: isFuture,
              'aria-label': `${habit.name} — ${formatDateLong(dateStr)}`,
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
              el('strong', { text: habit.name }),
              el('span', {
                className: 'habit-streak',
                text: streak > 0 ? `${streak} günlük seri` : 'Seri başlamadı'
              })
            ]),
            el('button', {
              type: 'button',
              className: 'small-button',
              text: 'Düzenle',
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
          el('strong', { text: 'Yaklaşan sınav, ödev veya teslim tarihi yok.' }),
          el('span', { text: 'Tarihli bir hedef veya derse bağlı sınav eklediğinde geri sayım burada otomatik görünür.' })
        ])
      );
    } else {
      for (const item of upcoming) {
        upcomingEl.append(buildMilestoneCard(item));
      }
    }

    // Past dates separated cleanly into collapsible details (never shown under "Yaklaşan")
    const pastBox = $('#past-milestones-box');
    const pastEl = $('#past-milestones');
    clear(pastEl);
    pastBox.hidden = past.length === 0;
    $('#past-milestones-summary').textContent = `Geçmiş tarihler (${past.length})`;
    for (const item of past) {
      pastEl.append(buildMilestoneCard(item));
    }

    // Goal cards with checklist steps
    const goalGrid = $('#goal-cards');
    clear(goalGrid);
    const goals = state.goals || [];
    if (!goals.length) {
      goalGrid.append(
        el('div', { className: 'empty-blocks', style: { gridColumn: '1 / -1' } }, [
          el('strong', { text: 'Henüz adımlı hedef veya sınav kartı eklemedin.' }),
          el('span', { text: 'Sınav, ödev, proje veya kişisel hedeflerini alt adımlarla takip edebilirsin.' })
        ])
      );
      return;
    }

    const sortedGoals = [...goals].sort((a, b) => (b.priority || 2) - (a.priority || 2));
    for (const goal of sortedGoals) {
      const linkedCourse = findCourse(goal.courseId);
      const color = linkedCourse?.color || Model.DEFAULT_COURSE_COLOR;
      const prog = Model.goalProgress(goal);
      const meta = [
        Model.GOAL_CATEGORIES[goal.category] || 'Hedef',
        `Öncelik: ${Model.PRIORITY_LABELS[goal.priority] || 'Orta'}`,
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

      goalGrid.append(
        el('article', { className: 'workload-card', style: { '--course': color } }, [
          el('div', { className: 'workload-card-header' }, [
            el('div', {}, [
              el('span', { className: 'course-tag', text: Model.GOAL_CATEGORIES[goal.category] || 'HEDEF' }),
              el('h3', { text: goal.title }),
              el('p', { text: meta })
            ]),
            el('button', {
              type: 'button',
              className: 'small-button',
              text: 'Düzenle',
              onClick: () => openGoalDialog(goal)
            })
          ]),
          goal.note ? el('div', { className: 'strategy', text: goal.note }) : null,
          prog.total > 0
            ? el('div', { className: 'workload-summary' }, [
                el('span', { text: `${prog.done} / ${prog.total} adım tamamlandı` }),
                el('strong', { text: `%${prog.percent}` })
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
    return el('article', { className: 'exam-card', style: { '--course': item.color } }, [
      el('div', { className: 'exam-top' }, [
        el('span', { className: 'course-tag', text: item.tag }),
        el('span', { className: 'exam-days', text: formatDaysLeft(item.daysLeft) })
      ]),
      el('h3', { text: item.title }),
      el('div', {
        className: 'exam-date',
        text: item.time ? `${formatDateLong(item.date)} · ${item.time}` : formatDateLong(item.date)
      }),
      el('div', { className: 'exam-bottom' }, [
        el('div', { className: 'progress-track' }, [el('span', { style: { width: `${item.percent}%` } })]),
        el('span', { text: `%${item.percent}` })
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
      summaryEl.append(
        el('p', {
          className: 'section-caption',
          text: 'Not takibi yapabilmek için önce en az bir ders / öğrenme alanı eklemelisin.'
        })
      );
      return;
    }

    const gpa = Model.calculateSemesterGpa(courses);
    if (gpa.avg100 !== null) {
      summaryEl.append(
        el('strong', {
          text: `Ağırlıklı 100’lük Ortalama: ${formatScore(gpa.avg100)} · Standart 4,00 Ölçeği: ${gpa.gpa.toFixed(2)}`
        }),
        el('p', {
          className: 'section-caption',
          text: `${gpa.gradedCourses} ders, toplam ${gpa.ects} AKTS/kredi üzerinden hesaplandı. Referans harf ölçeği: AA 90+, BA 85+, BB 80+, CB 75+, CC 70+, DC 65+, DD 60+, FD 50+.`
        })
      );
    } else {
      summaryEl.append(
        el('strong', { text: 'Henüz not girilmedi' }),
        el('p', {
          className: 'section-caption',
          text: 'Aşağıdaki derslerden birine değerlendirme kalemi ve not eklediğinde 100’lük ağırlıklı ortalama (ve AKTS/kredi girilmişse standart 4,00 ölçeği) hesaplanır.'
        })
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
            text: 'Not & ağırlık yönet',
            onClick: () => openGradeDialog(course.id)
          })
        ])
      ];

      // Explicit warning BEFORE calculation when weights != 100%
      if ((course.gradeComponents || []).length > 0 && !res.weightValid) {
        cardChildren.push(
          el('div', {
            className: 'grade-warning',
            role: 'alert',
            text: `Uyarı: Tanımlı ağırlık toplamı %${formatScore(res.totalDefinedWeight)}. Tam hesaplama için ağırlık toplamı %100 olmalıdır.`
          })
        );
      }

      const badges = [];
      if (res.current !== null) {
        badges.push(el('span', { className: 'grade-badge', text: `Ortalama: ${formatScore(res.current)} / 100` }));
        badges.push(el('span', { className: 'grade-badge', text: `Referans: ${res.letter} (${res.points.toFixed(1)})` }));
        badges.push(el('span', { className: 'grade-badge', text: `Notlanan ağırlık: %${formatScore(res.gradedWeight)}` }));
      } else {
        badges.push(el('span', { className: 'grade-badge', text: 'Not girilmedi' }));
      }
      if (course.ects > 0) {
        badges.push(el('span', { className: 'grade-badge', text: `${course.ects} AKTS` }));
      }
      cardChildren.push(el('div', { className: 'grade-badges' }, badges));

      if ((course.gradeComponents || []).length > 0) {
        const details = el('details', { className: 'grade-weights' }, [
          el('summary', { text: `Değerlendirme kalemleri (${course.gradeComponents.length})` }),
          el(
            'ul',
            {},
            course.gradeComponents.map((c) => el('li', { text: `${c.label}: %${formatScore(c.weight)}` }))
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
    renderTimer();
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
    $('#block-dialog-title').textContent = isEdit ? 'Çalışma bloğunu düzenle' : 'Çalışma bloğu ekle';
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
    $('#log-dialog-title').textContent = isEdit ? 'Çalışma kaydını düzenle' : 'Manuel çalışma kaydı ekle';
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
    $('#course-dialog-title').textContent = isEdit ? 'Ders / öğrenme alanını düzenle' : 'Yeni ders / öğrenme alanı ekle';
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
      archiveBtn.textContent = course.archived ? 'Arşivden çıkar' : 'Arşivle';
    }
    $('#delete-course').hidden = !isEdit;
    dialog.showModal();
  }

  function openTopicDialog(courseId, topic = null) {
    const dialog = $('#topic-dialog');
    const isEdit = Boolean(topic && topic.id);
    editingTopicContext = { courseId, topicId: isEdit ? topic.id : null };
    $('#topic-dialog-title').textContent = isEdit ? 'Konuyu düzenle' : 'Yeni konu ekle';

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
    $('#goal-dialog-title').textContent = isEdit ? 'Sınav / hedefi düzenle' : 'Yeni sınav veya hedef ekle';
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
    $('#book-dialog-title').textContent = isEdit ? 'Kitabı düzenle' : 'Yeni kitap / okuma ekle';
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
      showToast('Önce en az bir kitap eklemelisin.');
      openBookDialog();
      return;
    }
    const dialog = $('#reading-log-dialog');
    const isEdit = Boolean(rlog && rlog.id);
    editingReadingLogId = isEdit ? rlog.id : null;
    $('#reading-log-dialog-title').textContent = isEdit ? 'Okuma kaydını düzenle' : 'Okuma kaydı ekle';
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
    $('#habit-dialog-title').textContent = isEdit ? 'Alışkanlığı düzenle' : 'Yeni alışkanlık ekle';
    $('#habit-name').value = habit?.name || '';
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
    $('#grade-dialog-title').textContent = `${course.name} — Notlar ve Ağırlıklar`;
    $('#grade-error').textContent = '';

    const compList = $('#grade-comp-list');
    clear(compList);
    const comps = course.gradeComponents || [];
    const totalWeight = comps.reduce((s, c) => s + (Number(c.weight) || 0), 0);

    if (!comps.length) {
      compList.append(el('p', { className: 'section-caption', text: 'Henüz değerlendirme kalemi eklenmedi.' }));
    } else {
      for (const comp of comps) {
        compList.append(
          el('div', { className: 'dialog-list-row' }, [
            el('span', { text: `${comp.label} — %${formatScore(comp.weight)}` }),
            el('button', {
              type: 'button',
              className: 'danger-button',
              text: 'Sil',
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
          el('div', {
            className: 'grade-warning',
            text: `Toplam ağırlık şu an %${formatScore(totalWeight)}. Tam hesaplama için toplamın %100 olması gerekir.`
          })
        );
      }
    }

    const compSelect = $('#ge-component');
    clear(compSelect);
    compSelect.append(el('option', { value: '', text: 'Genel / Kalemsiz' }));
    for (const comp of comps) {
      compSelect.append(el('option', { value: comp.id, text: `${comp.label} (%${formatScore(comp.weight)})` }));
    }

    const entryList = $('#grade-entry-list');
    clear(entryList);
    const grades = course.grades || [];
    if (!grades.length) {
      entryList.append(el('p', { className: 'section-caption', text: 'Henüz not girilmedi.' }));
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
              text: 'Sil',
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
    $('#settings-name').value = state.profile.name || '';
    $('#settings-period').value = state.profile.period || '';
    $('#settings-subtitle').value = state.profile.subtitle || '';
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
      statusEl.textContent =
        'Bu tarayıcı veya cihazda yerleşik cihaz içi yapay zeka (Prompt API) desteklenmiyor. Yörünge’nin tüm özellikleri yapay zeka olmadan tam olarak çalışır.';
      inputEl.disabled = true;
      sendBtn.disabled = true;
      return;
    }

    try {
      const availability = await lm.availability();
      if (availability === 'unavailable') {
        aiSupported = false;
        statusEl.textContent =
          'Cihaz içi yapay zeka modeli bu cihazda kullanılamıyor. Yörünge’nin tüm temel özellikleri bu özellik olmadan sorunsuz çalışır.';
        inputEl.disabled = true;
        sendBtn.disabled = true;
        return;
      }
      aiSupported = true;
      statusEl.textContent =
        availability === 'available'
          ? 'Cihaz içi AI hazır. Mesajların dış sunuculara gönderilmez.'
          : 'Cihaz içi AI modeli ilk mesajda tarayıcı tarafından hazırlanacaktır.';
      inputEl.disabled = false;
      sendBtn.disabled = false;
    } catch {
      aiSupported = false;
      statusEl.textContent =
        'Cihaz içi AI durumu kontrol edilemedi. Yörünge’nin tüm özellikleri yapay zeka olmadan çalışmaya devam eder.';
      inputEl.disabled = true;
      sendBtn.disabled = true;
    }
  }

  function appendAiMessage(role, text) {
    const log = $('#ai-messages');
    log.append(
      el('div', {}, [
        el('strong', { text: role === 'user' ? 'Sen' : 'Yörünge AI (Cihaz İçi)' }),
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
    statusEl.textContent = 'Cihaz içi model yanıt hazırlıyor…';

    try {
      if (!aiSession) {
        aiSession = await globalThis.LanguageModel.create({
          systemPrompt:
            'Sen Yörünge çalışma planlayıcısının kısa, net ve Türkçe konuşan çalışma asistanısın. Gerçekçi planlama ve odak önerileri ver.'
        });
      }
      const reply = await aiSession.prompt(prompt);
      appendAiMessage('assistant', String(reply || 'Yanıt oluşturulamadı.'));
      statusEl.textContent = 'Cihaz içi AI hazır.';
    } catch {
      appendAiMessage(
        'assistant',
        'Cihaz içi model şu anda yanıt veremedi. Tarayıcının yerleşik AI desteğini kontrol edebilir veya Yörünge’yi doğrudan kullanmaya devam edebilirsin.'
      );
      statusEl.textContent = 'Cihaz içi AI yanıt veremedi.';
    } finally {
      aiBusy = false;
      inputEl.disabled = false;
      sendBtn.disabled = false;
    }
  }

  // ==================== EVENT BINDING ====================

  function bindEvents() {
    // Dialog close buttons
    $$('.close-dialog').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dialog = btn.closest('dialog');
        if (dialog) dialog.close();
      });
    });

    // Sidebar active navigation state
    $$('.nav-item').forEach((link) => {
      link.addEventListener('click', () => {
        $$('.nav-item').forEach((l) => l.classList.remove('active'));
        link.classList.add('active');
      });
    });

    // Onboarding guide buttons
    $('#dismiss-guide-btn').addEventListener('click', () => {
      state.ui.onboardingDismissed = true;
      persist('İlk kullanım rehberi kapatıldı. Üst çubuktan tekrar açabilirsin.');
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
      $('#timer-start').focus();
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

    // Live Timer events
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
      const topic = course?.topics?.find((t) => t.id === topicId);
      const defaultTitle = topic
        ? `${course.name} — ${topic.title}`
        : course
          ? `${course.name} odak oturumu`
          : 'Odak çalışma oturumu';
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
      persist('Çalışma oturumu başlatıldı.');
      renderTimer();
    });
    $('#timer-pause').addEventListener('click', () => {
      if (!state.activeSession || state.activeSession.status !== 'running') return;
      state.activeSession.status = 'paused';
      state.activeSession.pausedAt = Date.now();
      persist('Mola başlatıldı (mola süresi net çalışmadan düşülür).');
      renderTimer();
    });
    $('#timer-resume').addEventListener('click', () => {
      if (!state.activeSession || state.activeSession.status !== 'paused') return;
      if (typeof state.activeSession.pausedAt === 'number') {
        state.activeSession.totalBreakMs += Math.max(0, Date.now() - state.activeSession.pausedAt);
      }
      state.activeSession.pausedAt = null;
      state.activeSession.status = 'running';
      persist('Çalışma oturumuna devam ediliyor.');
      renderTimer();
    });
    $('#timer-finish').addEventListener('click', () => {
      if (!state.activeSession) return;
      const snap = cloneState(state);
      const logEntry = Model.finalizeSessionToLog(state.activeSession, Date.now(), state.studyLogs);
      state.activeSession = null;
      $('#timer-title').value = '';
      if (logEntry) {
        state.studyLogs.push(logEntry);
        const breakMsg = logEntry.breakMinutes > 0 ? ` (Mola: ${Model.formatDuration(logEntry.breakMinutes, true)})` : '';
        persist(`Oturum kaydedildi: ${Model.formatDuration(logEntry.minutes, true)} net${breakMsg}.`, true, snap);
      } else {
        persist('Oturum kapatıldı.');
      }
      renderAll();
    });
    $('#timer-cancel').addEventListener('click', () => {
      if (!state.activeSession) return;
      const timing = Model.computeSessionTiming(state.activeSession, Date.now());
      if (timing.netMs > 60000 && !window.confirm('Devam eden oturumu kaydetmeden iptal etmek istediğine emin misin?')) {
        return;
      }
      state.activeSession = null;
      $('#timer-title').value = '';
      persist('Oturum iptal edildi.');
      renderTimer();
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
      const error = Model.validateBlock(candidate, state.blocks);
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
      persist(editingBlockId ? 'Çalışma bloğu güncellendi.' : 'Çalışma bloğu eklendi.');
      renderAll();
    });
    $('#delete-block').addEventListener('click', () => {
      if (!editingBlockId) return;
      const snap = cloneState(state);
      state.blocks = state.blocks.filter((b) => b.id !== editingBlockId);
      $('#block-dialog').close();
      persist('Çalışma bloğu silindi.', true, snap);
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
        $('#log-error').textContent = 'Geçerli tarih, açıklama ve 1–1440 dk arasında net süre gir.';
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
      persist(editingLogId ? 'Çalışma kaydı güncellendi.' : 'Çalışma kaydı eklendi.');
      renderAll();
    });
    $('#delete-log').addEventListener('click', () => {
      if (!editingLogId) return;
      const snap = cloneState(state);
      state.studyLogs = state.studyLogs.filter((l) => l.id !== editingLogId);
      $('#log-dialog').close();
      persist('Çalışma kaydı silindi.', true, snap);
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
      persist('Günlük görev eklendi.');
      renderSchedule();
    });

    // Course form submit / archive / delete
    $('#course-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#course-name').value.trim();
      if (!name) {
        $('#course-error').textContent = 'Ders veya öğrenme alanı adı boş bırakılamaz.';
        return;
      }
      const examDate = $('#course-exam-date').value || '';
      const examTime = $('#course-exam-time').value || '';
      const exerciseTarget = Math.max(0, Math.min(5000, Math.round(Number($('#course-exercise-target').value) || 0)));
      const weeklyTargetMinutes = Math.max(0, Math.min(10080, Math.round(Number($('#course-weekly-target').value) || 0)));
      const ects = Math.max(0, Math.min(60, Number($('#course-ects').value) || 0));
      const short = $('#course-short').value.trim() || name.slice(0, 6).toLocaleUpperCase('tr-TR');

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
      persist(editingCourseId ? 'Öğrenme alanı güncellendi.' : 'Yeni öğrenme alanı eklendi.');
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
          ? `${course.name} arşivlendi. Geçmiş çalışma raporların korundu.`
          : `${course.name} tekrar aktif alanlara alındı.`
      );
      renderAll();
    });

    $('#delete-course').addEventListener('click', () => {
      if (!editingCourseId) return;
      const course = findCourse(editingCourseId);
      if (!course) return;
      const confirmed = window.confirm(
        `“${course.name}” alanını kalıcı olarak silmek istediğine emin misin?\n\n` +
          'Bu işlem derse ait tüm konuları, notları ve bağlı çalışma bloklarını etkiler. Geçmiş raporlarını korumak istiyorsan silmek yerine “Arşivle” seçeneğini kullanabilirsin.'
      );
      if (!confirmed) return;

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
      persist(`${course.name} kalıcı olarak silindi.`, true, snap);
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
        const idx = course.topics.findIndex((t) => t.id === editingTopicContext.topicId);
        if (idx >= 0) course.topics[idx] = payload;
      } else {
        course.topics.push(payload);
      }
      $('#topic-dialog').close();
      persist(editingTopicContext.topicId ? 'Konu güncellendi.' : 'Konu eklendi.');
      renderAll();
    });

    $('#delete-topic').addEventListener('click', () => {
      if (!editingTopicContext?.topicId) return;
      const course = findCourse(editingTopicContext.courseId);
      if (!course) return;
      const snap = cloneState(state);
      course.topics = course.topics.filter((t) => t.id !== editingTopicContext.topicId);
      $('#topic-dialog').close();
      persist('Konu silindi.', true, snap);
      renderAll();
    });

    // Goal form submit/delete
    $('#goal-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = $('#goal-title').value.trim();
      if (!title) {
        $('#goal-error').textContent = 'Başlık boş bırakılamaz.';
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
      persist(editingGoalId ? 'Hedef / sınav güncellendi.' : 'Yeni hedef / sınav eklendi.');
      renderAll();
    });
    $('#delete-goal').addEventListener('click', () => {
      if (!editingGoalId) return;
      const snap = cloneState(state);
      state.goals = state.goals.filter((g) => g.id !== editingGoalId);
      $('#goal-dialog').close();
      persist('Hedef silindi.', true, snap);
      renderAll();
    });

    // Book form submit/delete
    $('#book-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = $('#book-title').value.trim();
      if (!title) {
        $('#book-error').textContent = 'Kitap veya okuma adı gir.';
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
      persist(editingBookId ? 'Kitap güncellendi.' : 'Kitap eklendi.');
      renderAll();
    });
    $('#delete-book').addEventListener('click', () => {
      if (!editingBookId) return;
      const snap = cloneState(state);
      state.readingBooks = state.readingBooks.filter((b) => b.id !== editingBookId);
      state.readingLogs = state.readingLogs.filter((l) => l.bookId !== editingBookId);
      $('#book-dialog').close();
      persist('Kitap ve ilişkili okuma kayıtları silindi.', true, snap);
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
        $('#rlog-error').textContent = 'Geçerli kitap, tarih ve en az sayfa veya süre bilgisi gir.';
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
      persist(editingReadingLogId ? 'Okuma kaydı güncellendi.' : 'Okuma kaydı eklendi.');
      renderAll();
    });
    $('#delete-rlog').addEventListener('click', () => {
      if (!editingReadingLogId) return;
      const snap = cloneState(state);
      state.readingLogs = state.readingLogs.filter((l) => l.id !== editingReadingLogId);
      $('#reading-log-dialog').close();
      persist('Okuma kaydı silindi.', true, snap);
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
      persist(editingHabitId ? 'Alışkanlık güncellendi.' : 'Alışkanlık eklendi.');
      renderReadingAndHabits();
    });
    $('#delete-habit').addEventListener('click', () => {
      if (!editingHabitId) return;
      const snap = cloneState(state);
      state.habits = state.habits.filter((h) => h.id !== editingHabitId);
      $('#habit-dialog').close();
      persist('Alışkanlık silindi.', true, snap);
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
        $('#grade-error').textContent = 'Geçerli bir kalem adı ve 0–100 arasında ağırlık gir.';
        return;
      }
      course.gradeComponents.push({ id: Model.uid('gc'), label, weight });
      $('#gc-label').value = '';
      $('#gc-weight').value = '';
      persist('Değerlendirme kalemi eklendi.');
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
        $('#grade-error').textContent = 'Geçerli bir not başlığı ve puan değerleri gir.';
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
      persist('Not kaydedildi.');
      renderGradeDialogContents();
      renderGrades();
    });

    // Settings form
    $('#settings-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.profile.name = $('#settings-name').value.trim() || 'Çalışma Alanım';
      state.profile.period = $('#settings-period').value.trim() || 'Kişisel Öğrenme Planı';
      state.profile.subtitle =
        $('#settings-subtitle').value.trim() || 'Kendi derslerini, konularını ve çalışma ritmini oluştur.';
      state.profile.dailyGoalMinutes = Math.max(
        0,
        Math.min(1440, Math.round(Number($('#settings-daily-goal').value) || 0))
      );
      $('#settings-dialog').close();
      persist('Çalışma alanı ayarları kaydedildi.');
      renderAll();
    });

    // JSON Export
    $('#export-data').addEventListener('click', () => {
      const payload = JSON.stringify(state, null, 2);
      const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `yorunge-yedek-${today}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('JSON yedeği indirildi. Bu dosya kişisel çalışma verilerini içerir; güvenle sakla.');
    });

    // JSON Import (strict validation, preserves existing data on error)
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
          showToast('Yedek dosyası geçersiz veya bozuk. Mevcut verilerin korundu.');
          return;
        }
        const snap = cloneState(state);
        state = migrated;
        persist('JSON yedeği başarıyla içe aktarıldı.', true, snap);
        renderAll();
      } catch {
        showToast('JSON dosyası okunamadı. Mevcut verilerin korundu.');
      }
    });

    // Delete all data with confirmation
    $('#delete-all-data').addEventListener('click', () => {
      const ok = window.confirm(
        'Tüm derslerini, konularını, çalışma kayıtlarını, kitaplarını, hedeflerini ve notlarını bu tarayıcıdan silmek istediğine emin misin?\n\nBu işlemden önce JSON yedeği alman önerilir.'
      );
      if (!ok) return;
      const snap = cloneState(state);
      state = Storage.createEmptyState();
      persist('Tüm yerel veriler temizlendi.', true, snap);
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
  renderAll();

  if (loadResult.recovered) {
    showToast('Önceki yerel veri okunamadı; temiz çalışma alanı açıldı.');
  } else if (!storageAvailable) {
    setSaveStatus('⚠ Yerel depolama kapalı — değişiklikler yenilemede silinebilir', true);
  }
})();
