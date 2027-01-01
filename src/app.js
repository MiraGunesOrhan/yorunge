(() => {
  'use strict';

  const Model = globalThis.YorungeModel;
  const Storage = globalThis.YorungeStorage;

  const $ = (selector) => document.querySelector(selector);
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const makeButton = (text, className, onClick, ariaLabel) => {
    const btn = el('button', className, text);
    btn.type = 'button';
    btn.addEventListener('click', onClick);
    if (ariaLabel) btn.setAttribute('aria-label', ariaLabel);
    return btn;
  };
  const setCourseColor = (node, color) => {
    node.style.setProperty('--course', Model.validColor(color) ? color : Model.DEFAULT_COURSE_COLOR);
    return node;
  };
  const progressBar = (percent) => {
    const track = el('div', 'progress-track');
    const fill = el('span');
    fill.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    track.append(fill);
    return track;
  };

  const fmtDate = (dateStr, options) =>
    new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', ...options }).format(new Date(`${dateStr}T12:00:00Z`));
  const fmtNumber = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
  const fmtGpa = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const today = Model.todayLocal();
  const loaded = Storage.loadState(window.localStorage, today);
  let state = loaded.state;
  let storageAvailable = loaded.available;

  let selectedDate = today;
  let weekStart = Model.startOfWeek(today);
  let habitWeekStart = Model.startOfWeek(today);

  let editingBlockId = null;
  let editingLogId = null;
  let editingCourseId = null;
  let selectedCourseColor = Model.DEFAULT_COURSE_COLOR;
  let editingTopicId = null;
  let topicCourseId = null;
  let editingGoalId = null;
  let editingGradeCourseId = null;
  let editingHabitId = null;
  let toastTimer = null;

  function findCourse(courseId) {
    return state.courses.find((c) => c.id === courseId) || null;
  }

  function courseInitials(name) {
    const words = String(name || 'ÇA').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return 'ÇA';
    if (words.length === 1) return words[0].slice(0, 2).toLocaleUpperCase('tr-TR');
    return (words[0][0] + words[1][0]).toLocaleUpperCase('tr-TR');
  }

  function showToast(message, undoFn) {
    const root = $('#toast');
    root.replaceChildren(document.createTextNode(message));
    if (undoFn) {
      root.append(
        makeButton('Geri al', 'toast-undo', () => {
          undoFn();
          persist();
          render();
          showToast('İşlem geri alındı.');
        })
      );
    }
    root.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => root.classList.remove('visible'), undoFn ? 9000 : 3500);
  }

  function persist() {
    storageAvailable = Storage.saveState(window.localStorage, state);
    renderSaveStatus();
  }

  function commit(message, undoFn) {
    persist();
    render();
    if (message) showToast(message, undoFn);
  }

  function renderSaveStatus() {
    $('#save-status').textContent = storageAvailable
      ? '● Tarayıcıya kaydedildi'
      : '● Kaydedilemedi — yedeğini dışa aktar';
  }

  function renderHeaderAndProfile() {
    const name = state.profile.name || 'Çalışma Alanım';
    const period = state.profile.period || 'Aktif Çalışma Planı';
    const subtitle = state.profile.subtitle || 'Büyük hedefler, küçük ve düzenli adımlar.';

    $('#profile-avatar').textContent = courseInitials(name);
    $('#sidebar-name').textContent = name;
    $('#sidebar-period').textContent = period;
    $('#breadcrumb-name').textContent = name;
    $('#breadcrumb-period').textContent = period;
    $('#intro-subtitle').textContent = subtitle;
    $('#today-label').textContent = `${fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toLocaleUpperCase('tr-TR')} · ${period.toLocaleUpperCase('tr-TR')}`;
    $('#sample-banner').hidden = !state.isSample;
  }

  function renderDashboard() {
    const todayStats = Model.getDailyStats(state, today);
    const overall = Model.getOverallProgress(state);
    const milestones = Model.getUpcomingMilestones(state, today);
    const nextUpcoming = milestones.find((m) => m.daysLeft !== null && m.daysLeft >= 0) || null;
    const focus = Model.recommendFocus(state, today);

    // Stats cards
    $('#stat-today-time').textContent = Model.formatDuration(todayStats.doneMinutes);
    const todayParts = [`${todayStats.doneSessions} tamamlanan oturum`];
    if (todayStats.classMinutes > 0) {
      todayParts.push(`+${Model.formatDuration(todayStats.classMinutes, true)} ders`);
    }
    if (todayStats.plannedMinutes > 0) {
      todayParts.push(`${Model.formatDuration(todayStats.plannedMinutes, true)} planlı`);
    }
    $('#stat-today-detail').textContent = todayParts.join(' · ');

    $('#stat-progress').textContent = `%${overall.percent}`;
    $('#stat-units').textContent = `${overall.done} / ${overall.total} adım tamamlandı`;

    $('#stat-remaining').textContent = String(overall.remaining);
    $('#stat-remaining-detail').textContent =
      state.courses.length || state.goals.length
        ? `${state.courses.length} ders · ${state.goals.length} hedef`
        : 'Henüz ders veya hedef eklenmedi';

    // Countdown
    if (nextUpcoming) {
      $('#countdown-days').textContent = String(nextUpcoming.daysLeft);
      $('#countdown-label').textContent =
        nextUpcoming.daysLeft === 0
          ? `${nextUpcoming.title} bugün`
          : `${nextUpcoming.title} için kalan gün`;
    } else if (milestones.length) {
      $('#countdown-days').textContent = '0';
      $('#countdown-label').textContent = 'Tarihli hedefler tamamlandı';
    } else {
      $('#countdown-days').textContent = '—';
      $('#countdown-label').textContent = 'Yaklaşan tarih eklenmedi';
    }

    // Focus banner
    const focusBtn = $('#focus-action');
    if (focus) {
      const { course, progress, daysLeft } = focus;
      const nextTopic = course.topics.find((t) => !t.done);
      $('#focus-title').textContent = nextTopic
        ? `${course.name}: ${nextTopic.title}`
        : `${course.name} için odak bloğu ayır.`;

      const hints = [];
      if (daysLeft !== null && daysLeft >= 0) {
        hints.push(
          daysLeft === 0
            ? `${course.examLabel || 'Sınav'} bugün.`
            : `${course.examLabel || 'Yaklaşan tarih'} için ${daysLeft} gün kaldı.`
        );
      }
      if (course.strategy) {
        hints.push(course.strategy);
      } else if (progress.topicRemaining > 0) {
        hints.push(`Bu derste tamamlanmayı bekleyen ${progress.topicRemaining} çalışma adımı var.`);
      } else {
        hints.push('Kısa bir tekrar veya soru pratiği bloğuyla tempoyu koruyabilirsin.');
      }
      $('#focus-description').textContent = hints.join(' ');
      focusBtn.textContent = `${course.short || course.name} bloğu planla ↗`;
      focusBtn.onclick = () => openBlockDialog(null, course.id);
    } else if (state.courses.length) {
      $('#focus-title').textContent = 'Harika ilerleme, tüm adımlar tamamlandı.';
      $('#focus-description').textContent =
        'Hafif bir tekrar bloğu planlayabilir veya yeni çalışma adımları ekleyebilirsin.';
      focusBtn.textContent = 'Çalışma bloğu planla ↗';
      focusBtn.onclick = () => openBlockDialog(null, state.courses[0]?.id || '');
    } else {
      $('#focus-title').textContent = 'Planına ilk dersini ekleyerek başla.';
      $('#focus-description').textContent =
        'Derslerini, yaklaşan sınav veya teslim tarihlerini ve çalışma adımlarını eklediğinde öncelikli odak önerisi burada görünür.';
      focusBtn.textContent = 'İlk dersi ekle ↗';
      focusBtn.onclick = () => openCourseDialog(null);
    }

    // Today guidance
    const todayBlocks = state.blocks
      .filter((b) => b.date === today)
      .sort((a, b) => a.time.localeCompare(b.time));
    const nextPendingBlock = todayBlocks.find((b) => !b.done);
    if (nextPendingBlock) {
      const course = findCourse(nextPendingBlock.courseId);
      $('#guidance-title').textContent = `Sıradaki blok: ${nextPendingBlock.time} · ${nextPendingBlock.title}`;
      $('#guidance-detail').textContent =
        `${course ? `${course.name} · ` : ''}${Model.formatDuration(nextPendingBlock.duration)} planlandı. ` +
        `Bugün şu ana kadar ${Model.formatDuration(todayStats.doneMinutes)} tamamlandı.`;
    } else if (todayStats.doneMinutes > 0) {
      $('#guidance-title').textContent = 'Bugünün planlı blokları tamamlandı';
      $('#guidance-detail').textContent =
        `Bugün toplam ${Model.formatDuration(todayStats.doneMinutes)} bireysel çalışma kaydettin. İstersen ek bir tekrar bloğu veya manuel süre ekleyebilirsin.`;
    } else {
      $('#guidance-title').textContent = 'Bugün için henüz çalışma bloğu yok';
      $('#guidance-detail').textContent =
        'Haftalık plandan bugüne yeni bir odak bloğu ekleyebilir veya plansız yaptığın çalışmayı manuel süre olarak kaydedebilirsin.';
    }
  }

  function renderMilestones() {
    const root = $('#exam-cards');
    root.replaceChildren();
    const milestones = Model.getUpcomingMilestones(state, today);

    if (!milestones.length) {
      const empty = el('div', 'empty-blocks');
      empty.style.gridColumn = '1 / -1';
      empty.append(
        el('strong', '', 'Henüz tarihli sınav veya teslim yok.'),
        el('div', '', 'Bir derse sınav tarihi veya yeni bir hedef eklediğinde geri sayım kartları burada görünür.')
      );
      root.append(empty);
      $('#milestones-caption').textContent = 'TARİH EKLENMEDİ';
      return;
    }

    $('#milestones-caption').textContent = `${milestones.length} TARİHLİ HEDEF`;
    for (const item of milestones) {
      const card = setCourseColor(el('article', 'exam-card'), item.color);
      const top = el('div', 'exam-top');
      const daysText =
        item.daysLeft < 0
          ? 'TAMAMLANDI / GEÇTİ'
          : item.daysLeft === 0
            ? 'BUGÜN'
            : `${item.daysLeft} GÜN KALDI`;
      top.append(el('span', 'course-tag', item.tag), el('span', 'exam-days', daysText));

      const dateText =
        fmtDate(item.date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) +
        (item.time ? ` · ${item.time}` : '');
      const bottom = el('div', 'exam-bottom');
      bottom.append(progressBar(item.percent), el('span', '', `%${item.percent}`));

      const openBtn = makeButton('Takvimde aç ↗', 'text-button', () => jumpToSchedule(item.date));
      openBtn.style.marginTop = '8px';
      openBtn.style.alignSelf = 'flex-start';

      card.append(top, el('h3', '', item.title), el('div', 'exam-date', dateText), bottom, openBtn);
      root.append(card);
    }
  }

  function jumpToSchedule(dateStr) {
    selectedDate = dateStr;
    weekStart = Model.startOfWeek(dateStr);
    renderWeek();
    $('#schedule').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderWeek() {
    const end = Model.addDays(weekStart, 6);
    $('#week-label').textContent = `${fmtDate(weekStart, { day: 'numeric', month: 'short' })} – ${fmtDate(end, { day: 'numeric', month: 'short', year: 'numeric' })}`;

    const grid = $('#week-grid');
    grid.replaceChildren();

    const milestoneDates = new Set(Model.getUpcomingMilestones(state, today).map((m) => m.date));

    for (let i = 0; i < 7; i += 1) {
      const date = Model.addDays(weekStart, i);
      const dayBtn = makeButton(
        '',
        'day-button',
        () => {
          selectedDate = date;
          renderWeek();
        },
        fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      );
      if (date === selectedDate) dayBtn.classList.add('selected');
      if (date === today) dayBtn.classList.add('today');
      dayBtn.setAttribute('aria-pressed', String(date === selectedDate));

      dayBtn.append(
        el('span', '', fmtDate(date, { weekday: 'short' })),
        el('strong', '', String(Number(date.slice(8))))
      );

      const dots = el('span', 'day-dots');
      const dayCourses = [...new Set(state.blocks.filter((b) => b.date === date).map((b) => b.courseId))].slice(0, 4);
      for (const cid of dayCourses) {
        const course = findCourse(cid);
        dots.append(setCourseColor(el('i'), course?.color || Model.DEFAULT_COURSE_COLOR));
      }
      if (milestoneDates.has(date)) {
        const marker = el('i');
        marker.style.background = '#d49a4a';
        dots.append(marker);
        dayBtn.title = 'Bu günde sınav veya hedef teslimi var.';
      }
      dayBtn.append(dots);
      grid.append(dayBtn);
    }

    const daily = Model.getDailyStats(state, selectedDate);
    $('#day-title').textContent =
      (selectedDate === today ? 'Bugün · ' : '') +
      fmtDate(selectedDate, { weekday: 'long', day: 'numeric', month: 'long' });

    const totalBits = [`${daily.doneSessions} / ${daily.totalSessions} tamamlandı`, `${Model.formatDuration(daily.doneMinutes, true)} bireysel`];
    if (daily.classMinutes > 0) totalBits.push(`${Model.formatDuration(daily.classMinutes, true)} ders`);
    $('#day-total').textContent = totalBits.join(' · ');

    const list = $('#block-list');
    list.replaceChildren();

    // Show milestones on selected day
    const dayMilestones = Model.getUpcomingMilestones(state, today).filter((m) => m.date === selectedDate);
    for (const m of dayMilestones) {
      const note = el('div', 'form-note');
      note.append(el('strong', '', `★ ${m.title}${m.time ? ` · ${m.time}` : ''}`));
      list.append(note);
    }

    // Show manual study logs for selected day
    const logs = state.studyLogs.filter((l) => l.date === selectedDate);
    for (const log of logs) {
      const course = findCourse(log.courseId);
      const row = setCourseColor(el('div', 'block-row study-log-row'), course?.color || Model.DEFAULT_COURSE_COLOR);
      const info = el('div', 'block-info');
      const meta = el('div', 'block-meta');
      meta.append(
        el('strong', '', course ? course.short || course.name : 'Genel'),
        el('span', '', `${Model.formatDuration(log.minutes)} · ${log.kind === 'class' ? 'Ders katılımı' : 'Manuel çalışma kaydı'}`)
      );
      info.append(el('div', 'block-title', log.title), meta);
      row.append(
        el('span', 'block-time', log.kind === 'class' ? 'Ders' : 'Kayıt'),
        info,
        makeButton('✎', 'edit-block', () => openLogDialog(log.id), `Kaydı düzenle: ${log.title}`)
      );
      list.append(row);
    }

    // Show planned blocks for selected day
    const blocks = state.blocks
      .filter((b) => b.date === selectedDate)
      .sort((a, b) => a.time.localeCompare(b.time));

    for (const block of blocks) {
      const course = findCourse(block.courseId);
      const row = setCourseColor(
        el('div', `block-row${block.done ? ' done' : ''}`),
        course?.color || Model.DEFAULT_COURSE_COLOR
      );
      const check = el('input', 'check');
      check.type = 'checkbox';
      check.checked = block.done;
      check.setAttribute('aria-label', `Bloğu tamamla: ${block.title}`);
      check.onchange = () => {
        block.done = check.checked;
        commit(block.done ? 'Çalışma bloğu tamamlandı.' : 'Blok tekrar planlandı olarak işaretlendi.');
      };

      const info = el('div', 'block-info');
      const meta = el('div', 'block-meta');
      const mins = block.done && block.actualDuration != null ? block.actualDuration : block.duration;
      meta.append(
        el('strong', '', course ? course.short || course.name : 'Genel'),
        el('span', '', `${Model.formatDuration(mins)} · ${Model.BLOCK_TYPES[block.type] || 'Çalışma'}`)
      );
      info.append(el('div', 'block-title', block.title), meta);
      if (block.note) {
        info.append(el('div', 'block-meta', block.note));
      }

      row.append(
        check,
        el('span', 'block-time', block.time),
        info,
        makeButton('✎', 'edit-block', () => openBlockDialog(block.id), `Bloğu düzenle: ${block.title}`)
      );
      list.append(row);
    }

    if (!blocks.length && !logs.length) {
      const empty = el('div', 'empty-blocks');
      empty.append(
        el('strong', '', 'Bu gün için henüz blok planlanmadı.'),
        el('div', '', 'Yeni bir odak bloğu ekleyebilir veya dinlenme günü olarak bırakabilirsin.'),
        makeButton('＋ Blok planla', 'text-button', () => openBlockDialog(null, '', selectedDate))
      );
      list.append(empty);
    }

    renderDayTodos();
  }

  function renderDayTodos() {
    const list = $('#day-todo-list');
    list.replaceChildren();
    const todos = state.dailyTodos[selectedDate] || [];
    if (!todos.length) {
      list.append(el('p', 'form-note', 'Bu gün için ekstra görev eklenmedi.'));
      return;
    }
    for (const item of todos) {
      const row = el('div', 'topic-row');
      const check = el('input', 'check');
      check.type = 'checkbox';
      check.id = `todo-${selectedDate}-${item.id}`;
      check.checked = item.done;
      check.onchange = () => {
        item.done = check.checked;
        persist();
      };
      const label = el('label', '', item.title);
      label.htmlFor = check.id;
      const removeBtn = makeButton(
        '×',
        'topic-edit',
        () => {
          const prev = [...todos];
          state.dailyTodos[selectedDate] = todos.filter((t) => t.id !== item.id);
          if (!state.dailyTodos[selectedDate].length) delete state.dailyTodos[selectedDate];
          commit('Günlük görev silindi.', () => {
            state.dailyTodos[selectedDate] = prev;
          });
        },
        `Görevi sil: ${item.title}`
      );
      row.append(check, label, removeBtn);
      list.append(row);
    }
  }

  function renderPriorities() {
    const list = $('#priority-list');
    list.replaceChildren();

    if (!state.courses.length) {
      list.append(el('p', 'form-note', 'Öncelik sıralamak için önce bir ders ekle.'));
    } else {
      const sorted = [...state.courses].sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name, 'tr'));
      for (const course of sorted) {
        const row = setCourseColor(el('div', 'priority-row'), course.color);
        const select = el('select');
        select.setAttribute('aria-label', `${course.name} önceliği`);
        for (const [value, label] of [
          [3, 'Yüksek'],
          [2, 'Orta'],
          [1, 'Düşük']
        ]) {
          const opt = el('option', '', label);
          opt.value = String(value);
          select.append(opt);
        }
        select.value = String(course.priority);
        select.onchange = () => {
          course.priority = Number(select.value);
          commit('Ders önceliği güncellendi.');
        };
        row.append(el('span', 'course-dot'), el('span', 'priority-name', course.name), select);
        list.append(row);
      }
    }

    // Desk note: show nearest upcoming exam/goal if any
    const nextUpcoming = Model.getUpcomingMilestones(state, today).find((m) => m.daysLeft >= 0);
    if (nextUpcoming) {
      $('#desk-note-title').textContent = `En yakın tarih: ${nextUpcoming.title}`;
      $('#desk-note-body').textContent =
        `${fmtDate(nextUpcoming.date, { day: 'numeric', month: 'long', weekday: 'long' })}` +
        (nextUpcoming.daysLeft === 0 ? ' (bugün).' : ` (${nextUpcoming.daysLeft} gün kaldı).`) +
        ` İlerleme: %${nextUpcoming.percent}.`;
    } else {
      $('#desk-note-title').textContent = 'Odak dengesi';
      $('#desk-note-body').textContent =
        'Derslere sınav veya teslim tarihi ekledikçe en yakın tarih burada hatırlatılır.';
    }

    // Focus mix bar
    const totalsByKey = new Map();
    let totalMinutes = 0;
    for (const block of state.blocks) {
      const key = block.courseId && findCourse(block.courseId) ? block.courseId : '__general__';
      totalsByKey.set(key, (totalsByKey.get(key) || 0) + block.duration);
      totalMinutes += block.duration;
    }

    $('#mix-total').textContent = Model.formatDuration(totalMinutes, true);
    const bar = $('#mix-bar');
    const legend = $('#mix-legend');
    bar.replaceChildren();
    legend.replaceChildren();

    for (const [key, minutes] of totalsByKey.entries()) {
      const course = key === '__general__' ? null : findCourse(key);
      const color = course ? course.color : Model.DEFAULT_COURSE_COLOR;
      const shortName = course ? course.short || course.name : 'Genel';

      const segment = setCourseColor(el('span'), color);
      segment.style.width = `${totalMinutes ? (minutes / totalMinutes) * 100 : 0}%`;
      segment.title = `${shortName}: ${Model.formatDuration(minutes, true)}`;
      bar.append(segment);

      const item = setCourseColor(el('span'), color);
      item.append(el('i'), document.createTextNode(`${shortName} ${Model.formatDuration(minutes, true)}`));
      legend.append(item);
    }
  }

  function renderHabits() {
    const dates = Array.from({ length: 7 }, (_, i) => Model.addDays(habitWeekStart, i));
    $('#habit-week-label').textContent = `${fmtDate(dates[0], { day: 'numeric', month: 'long' })} – ${fmtDate(dates[6], { day: 'numeric', month: 'long', year: 'numeric' })}`;
    $('#habit-next-week').disabled = habitWeekStart >= Model.startOfWeek(today);

    const root = $('#habit-list');
    root.replaceChildren();

    if (!state.habits.length) {
      const empty = el('div', 'empty-blocks');
      empty.append(
        el('strong', '', 'Henüz takip edilen alışkanlık yok.'),
        el('div', '', 'Günlük sürdürmek istediğin bir alışkanlık ekleyerek serini takip et.'),
        makeButton('＋ Alışkanlık ekle', 'text-button', () => openHabitDialog(null))
      );
      root.append(empty);
      return;
    }

    for (const habit of state.habits) {
      const daySet = new Set(habit.days);
      const weekCount = dates.filter((d) => daySet.has(d)).length;
      const streak = Model.habitStreak(habit.days, today);

      const card = el('article', 'habit-card');
      const header = el('div', 'habit-card-header');
      const titleGroup = el('div', 'habit-card-title');
      titleGroup.append(
        el('strong', '', habit.name),
        el('span', 'habit-streak', `${weekCount} / 7 gün`),
        el('span', 'habit-streak', streak > 0 ? `${streak} günlük seri` : 'Seri başlat')
      );
      header.append(
        titleGroup,
        makeButton('Düzenle', 'small-button', () => openHabitDialog(habit.id), `Alışkanlığı düzenle: ${habit.name}`)
      );

      const grid = el('div', 'habit-days');
      for (const date of dates) {
        const label = el('label', 'habit-day');
        const input = el('input', 'check');
        input.type = 'checkbox';
        input.checked = daySet.has(date);
        input.disabled = date > today;
        input.setAttribute(
          'aria-label',
          `${fmtDate(date, { day: 'numeric', month: 'long' })} · ${habit.name}`
        );
        input.onchange = () => {
          if (input.checked) daySet.add(date);
          else daySet.delete(date);
          habit.days = [...daySet].sort();
          persist();
          renderHabits();
        };
        label.append(
          el('span', '', fmtDate(date, { weekday: 'short' })),
          el('strong', '', String(Number(date.slice(8)))),
          input
        );
        grid.append(label);
      }

      card.append(header, grid);
      root.append(card);
    }
  }

  function renderHistory() {
    const rows = Model.getStudyHistory(state, today);
    const weekStartDate = Model.startOfWeek(today);
    const monthStartDate = `${today.slice(0, 7)}-01`;

    const weekTotals = Model.getPeriodTotals(rows, weekStartDate, today);
    const monthTotals = Model.getPeriodTotals(rows, monthStartDate, today);
    const allTotals = Model.getPeriodTotals(rows, null, null);

    $('#study-week-total').textContent = Model.formatDuration(weekTotals.academicMinutes);
    $('#study-week-detail').textContent =
      `${fmtDate(weekStartDate, { day: 'numeric', month: 'short' })} – ${fmtDate(today, { day: 'numeric', month: 'short' })}` +
      (weekTotals.classMinutes
        ? ` · ${Model.formatDuration(weekTotals.doneMinutes, true)} bireysel + ${Model.formatDuration(weekTotals.classMinutes, true)} ders`
        : ` · ${weekTotals.sessions} oturum`);

    $('#study-month-total').textContent = Model.formatDuration(monthTotals.academicMinutes);
    $('#study-month-detail').textContent =
      `${fmtDate(today, { month: 'long', year: 'numeric' })}` +
      (monthTotals.classMinutes
        ? ` · ${Model.formatDuration(monthTotals.doneMinutes, true)} bireysel + ${Model.formatDuration(monthTotals.classMinutes, true)} ders`
        : ` · ${monthTotals.sessions} oturum`);

    $('#study-all-total').textContent = Model.formatDuration(allTotals.academicMinutes);
    $('#study-all-detail').textContent =
      `${rows.length} aktif gün · ${allTotals.sessions} tamamlanan oturum`;

    $('#history-total').textContent =
      `${Model.formatDuration(allTotals.doneMinutes)} bireysel` +
      (allTotals.classMinutes ? ` · ${Model.formatDuration(allTotals.classMinutes, true)} ders` : '');

    const tbody = $('#history-rows');
    tbody.replaceChildren();

    if (!rows.length) {
      const tr = el('tr');
      const td = el('td', 'history-empty', 'Tamamladığın çalışma blokları ve manuel kayıtlar burada gün gün listelenir.');
      td.colSpan = 3;
      tr.append(td);
      tbody.append(tr);
      return;
    }

    for (const row of rows) {
      const tr = el('tr', row.date === today ? 'history-today' : '');
      const dateTh = el('th');
      dateTh.scope = 'row';
      const dateLabel = fmtDate(row.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      dateTh.append(
        makeButton(
          (row.date === today ? 'Bugün · ' : '') + dateLabel,
          'history-day',
          () => jumpToSchedule(row.date),
          `${dateLabel} planını aç`
        )
      );

      const timeTd = el('td');
      timeTd.append(el('strong', 'history-duration', Model.formatDuration(row.academicMinutes)));
      if (row.classMinutes > 0) {
        timeTd.append(
          el(
            'span',
            'history-detail',
            `${Model.formatDuration(row.doneMinutes, true)} bireysel + ${Model.formatDuration(row.classMinutes, true)} ders`
          )
        );
      }

      const detailTd = el('td');
      detailTd.append(el('span', '', `${row.doneSessions} tamamlanan oturum`));
      detailTd.append(
        el(
          'span',
          'history-detail',
          row.plannedMinutes > 0
            ? `${Model.formatDuration(row.plannedMinutes, true)} daha planlandı`
            : 'Bekleyen blok yok'
        )
      );

      tr.append(dateTh, timeTd, detailTd);
      tbody.append(tr);
    }
  }

  function renderCourses() {
    const root = $('#course-cards');
    root.replaceChildren();

    if (!state.courses.length) {
      const empty = el('div', 'empty-blocks');
      empty.style.gridColumn = '1 / -1';
      empty.append(
        el('strong', '', 'Henüz ders eklemedin.'),
        el('div', '', 'Derslerini ekleyerek konu adımlarını, sınav tarihlerini ve not ağırlıklarını takip edebilirsin.'),
        makeButton('＋ İlk dersi ekle', 'text-button', () => openCourseDialog(null))
      );
      root.append(empty);
      return;
    }

    for (const course of state.courses) {
      const progress = Model.courseProgress(course);
      const card = setCourseColor(el('article', 'workload-card'), course.color);
      card.id = `course-${course.id}`;

      const header = el('div', 'workload-card-header');
      const headLeft = el('div');
      headLeft.append(
        el('span', 'course-tag', course.short || 'DERS'),
        el('h3', '', course.name)
      );
      const subBits = [Model.PRIORITY_LABELS[course.priority] + ' öncelik'];
      if (course.ects > 0) subBits.push(`${fmtNumber.format(course.ects)} AKTS`);
      if (course.examDate) {
        subBits.push(
          `${course.examLabel || 'Tarih'}: ${fmtDate(course.examDate, { day: 'numeric', month: 'short' })}` +
          (course.examTime ? ` ${course.examTime}` : '')
        );
      }
      headLeft.append(el('p', '', subBits.join(' · ')));
      header.append(
        headLeft,
        makeButton('Düzenle', 'small-button', () => openCourseDialog(course.id), `${course.name} ayarlarını düzenle`)
      );
      card.append(header);

      if (course.strategy) {
        card.append(el('p', 'strategy', course.strategy));
      }

      const summary = el('div', 'workload-summary');
      summary.append(
        el('span', '', `${progress.topicRemaining} çalışma adımı kaldı`),
        el('strong', '', `%${progress.percent} tamamlandı`)
      );
      card.append(summary, progressBar(progress.percent));

      const topicsHeader = el('div', 'topics-title');
      topicsHeader.append(
        el('strong', '', `ÇALIŞMA ADIMLARI · ${progress.topicDone}/${progress.topicTotal}`),
        makeButton('＋ Adım ekle', 'text-button', () => openTopicDialog(course.id, null))
      );
      card.append(topicsHeader);

      if (!course.topics.length) {
        card.append(el('p', 'form-note', 'Bu ders için henüz konu veya çalışma adımı eklenmedi.'));
      } else {
        for (const topic of course.topics) {
          const row = el('div', 'topic-row');
          const check = el('input', 'check');
          check.type = 'checkbox';
          check.id = `topic-${course.id}-${topic.id}`;
          check.checked = topic.done;
          check.onchange = () => {
            topic.done = check.checked;
            topic.progress = topic.done ? 100 : 0;
            commit(topic.done ? 'Çalışma adımı tamamlandı.' : 'Çalışma adımı tekrar açıldı.');
          };
          const label = el('label', '', topic.title);
          label.htmlFor = check.id;
          row.append(check, label);

          if (!topic.done && topic.progress > 0) {
            row.append(el('span', 'partial-pill', `%${topic.progress}`));
          }
          if (!topic.done && topic.targetDate) {
            row.append(el('span', 'due-pill', fmtDate(topic.targetDate, { day: 'numeric', month: 'short' })));
          }
          row.append(
            makeButton('✎', 'topic-edit', () => openTopicDialog(course.id, topic.id), `Adımı düzenle: ${topic.title}`)
          );
          card.append(row);
        }
      }

      if (progress.hasExercises) {
        const panel = el('div', 'exercise-panel');
        const heading = el('div', 'exercise-heading');
        heading.append(
          el('strong', '', 'Soru / alıştırma hedefi'),
          el('span', '', `${progress.exerciseCompleted} / ${progress.exerciseTarget}`)
        );

        const counter = el('div', 'counter');
        const minusBtn = makeButton(
          '−',
          '',
          () => {
            course.exerciseCompleted = Math.max(0, course.exerciseCompleted - 1);
            commit();
          },
          `${course.name} tamamlanan soru sayısını azalt`
        );
        minusBtn.disabled = course.exerciseCompleted <= 0;

        const numInput = el('input');
        numInput.type = 'number';
        numInput.min = '0';
        numInput.max = String(course.exerciseTarget);
        numInput.step = '1';
        numInput.value = String(course.exerciseCompleted);
        numInput.setAttribute('aria-label', `${course.name} tamamlanan soru sayısı`);
        numInput.onchange = () => {
          const parsed = Number(numInput.value);
          if (!Number.isInteger(parsed) || parsed < 0 || parsed > course.exerciseTarget) {
            numInput.value = String(course.exerciseCompleted);
            showToast(`0 ile ${course.exerciseTarget} arasında tam sayı gir.`);
            return;
          }
          course.exerciseCompleted = parsed;
          commit('Alıştırma sayısı güncellendi.');
        };

        const plusBtn = makeButton(
          '＋',
          '',
          () => {
            course.exerciseCompleted = Math.min(course.exerciseTarget, course.exerciseCompleted + 1);
            commit();
          },
          `${course.name} tamamlanan soru sayısını artır`
        );
        plusBtn.disabled = course.exerciseCompleted >= course.exerciseTarget;

        counter.append(
          minusBtn,
          numInput,
          plusBtn,
          el('span', 'exercise-left', `${progress.exerciseRemaining} kaldı`)
        );
        panel.append(heading, counter);
        card.append(panel);
      }

      root.append(card);
    }
  }

  function renderGoals() {
    const root = $('#goal-cards');
    root.replaceChildren();

    if (!state.goals.length) {
      const empty = el('div', 'empty-blocks');
      empty.style.gridColumn = '1 / -1';
      empty.append(
        el('strong', '', 'Yaklaşan proje veya özel hedef eklenmedi.'),
        el('div', '', 'Ödevler, proje sunumları veya topluluk işleri için alt adımlı hedef kartları oluşturabilirsin.'),
        makeButton('＋ Hedef ekle', 'text-button', () => openGoalDialog(null))
      );
      root.append(empty);
      return;
    }

    for (const goal of state.goals) {
      const course = findCourse(goal.courseId);
      const progress = Model.goalProgress(goal);
      const card = setCourseColor(el('article', 'workload-card'), course?.color || Model.DEFAULT_COURSE_COLOR);

      const header = el('div', 'workload-card-header');
      const headLeft = el('div');
      headLeft.append(
        el('span', 'course-tag', Model.GOAL_CATEGORIES[goal.category] || 'HEDEF'),
        el('h3', '', goal.title)
      );
      const metaParts = [];
      if (course) metaParts.push(course.name);
      if (goal.date) metaParts.push(fmtDate(goal.date, { day: 'numeric', month: 'long', year: 'numeric' }));
      if (goal.note) metaParts.push(goal.note);
      headLeft.append(el('p', '', metaParts.join(' · ') || 'Tarih belirlenmedi'));

      const actions = el('div', 'heading-actions');
      if (goal.date) {
        actions.append(makeButton('Takvim', 'small-button', () => jumpToSchedule(goal.date)));
      }
      actions.append(makeButton('Düzenle', 'small-button', () => openGoalDialog(goal.id)));
      header.append(headLeft, actions);
      card.append(header);

      const summary = el('div', 'workload-summary');
      summary.append(
        el('span', '', `${progress.done} / ${progress.total} adım tamamlandı`),
        el('strong', '', `%${progress.percent}`)
      );
      card.append(summary, progressBar(progress.percent));

      for (const step of goal.steps) {
        const row = el('div', 'topic-row');
        const check = el('input', 'check');
        check.type = 'checkbox';
        check.id = `goal-step-${goal.id}-${step.id}`;
        check.checked = step.done;
        check.onchange = () => {
          step.done = check.checked;
          commit();
        };
        const label = el('label', '', step.title);
        label.htmlFor = check.id;
        row.append(check, label);
        card.append(row);
      }

      root.append(card);
    }
  }

  function renderGrades() {
    const summary = $('#semester-grades');
    const grid = $('#grade-courses');
    grid.replaceChildren();

    const semester = Model.calculateSemesterGpa(state.courses);
    summary.replaceChildren(
      el(
        'strong',
        '',
        semester.gpa === null
          ? 'Geçici dönem ortalaması: Not bekleniyor'
          : `Geçici dönem ortalaması: ${fmtGpa.format(semester.gpa)} / 4,00`
      ),
      el(
        'p',
        'section-caption',
        `${semester.gradedCourses} / ${semester.totalCourses} ders hesaplandı · ${fmtNumber.format(semester.ects)} AKTS · Standart 4,00 harf notu ölçeği (AA 90+, BA 85+, BB 80+, CB 75+, CC 70+)`
      )
    );

    if (!state.courses.length) {
      grid.append(el('p', 'form-note', 'Notlarını takip etmek için önce ders ekle.'));
      return;
    }

    for (const course of state.courses) {
      const card = setCourseColor(el('article', 'grade-course'), course.color);
      const result = Model.calculateCourseGrade(course);

      const header = el('div', 'grade-course-header');
      header.append(
        el('h3', '', `${course.name}${course.ects > 0 ? ` · ${fmtNumber.format(course.ects)} AKTS` : ''}`),
        makeButton('Notları yönet', 'small-button', () => openGradeDialog(course.id))
      );
      card.append(header);

      const badges = el('div', 'grade-badges');
      if (course.grades.length) {
        for (const grade of course.grades) {
          badges.append(
            el(
              'span',
              'grade-badge',
              `${grade.label}: ${fmtNumber.format(grade.score)} / ${fmtNumber.format(grade.maxScore)}`
            )
          );
        }
      } else {
        badges.append(el('span', 'section-caption', 'Henüz not girilmedi'));
      }
      card.append(badges);

      if (course.gradeComponents.length) {
        const details = el('details', 'grade-weights');
        details.append(
          el('summary', '', `Değerlendirme ağırlıkları (Toplam %${fmtNumber.format(result.totalDefinedWeight)})`)
        );
        const ul = el('ul');
        for (const comp of course.gradeComponents) {
          ul.append(el('li', '', `${comp.label}: %${fmtNumber.format(comp.weight)}`));
        }
        details.append(ul);
        card.append(details);

        if (Math.abs(result.totalDefinedWeight - 100) > 0.01) {
          card.append(
            el(
              'div',
              'grade-warning',
              `Bileşen ağırlıkları toplamı %${fmtNumber.format(result.totalDefinedWeight)} (tam ortalama için %100 olmalı).`
            )
          );
        }
      }

      if (result.current !== null) {
        card.append(
          el(
            'p',
            'section-caption',
            `Geçici ortalama: ${fmtNumber.format(result.current)} / 100 · ${result.letter} (${fmtGpa.format(result.points)} / 4) · Hesaplanan ağırlık: %${fmtNumber.format(result.gradedWeight)}`
          )
        );
      }

      grid.append(card);
    }
  }

  function render() {
    renderSaveStatus();
    renderHeaderAndProfile();
    renderDashboard();
    renderMilestones();
    renderWeek();
    renderPriorities();
    renderHabits();
    renderHistory();
    renderCourses();
    renderGoals();
    renderGrades();
  }

  // Helper to populate course <select> elements
  function fillCourseSelect(selectEl, selectedValue = '') {
    selectEl.replaceChildren();
    const generalOpt = el('option', '', 'Genel çalışma (ders seçmeden)');
    generalOpt.value = '';
    selectEl.append(generalOpt);
    for (const course of state.courses) {
      const opt = el('option', '', course.name);
      opt.value = course.id;
      selectEl.append(opt);
    }
    selectEl.value = state.courses.some((c) => c.id === selectedValue) ? selectedValue : '';
  }

  // --- Dialogs ---

  function openBlockDialog(blockId = null, defaultCourseId = '', defaultDate = null) {
    editingBlockId = blockId;
    const existing = blockId ? state.blocks.find((b) => b.id === blockId) : null;
    fillCourseSelect($('#block-course'), existing ? existing.courseId : defaultCourseId);
    $('#block-dialog-title').textContent = existing ? 'Çalışma bloğunu düzenle' : 'Çalışma bloğu ekle';
    $('#block-title').value = existing?.title || '';
    $('#block-date').value = existing?.date || defaultDate || selectedDate;
    $('#block-time').value = existing?.time || '10:00';
    $('#block-duration').value = String(existing?.duration || 50);
    $('#block-type').value = existing?.type || 'practice';
    $('#block-note').value = existing?.note || '';
    $('#block-error').textContent = '';
    $('#delete-block').hidden = !existing;
    $('#block-dialog').showModal();
  }

  function openLogDialog(logId = null) {
    editingLogId = logId;
    const existing = logId ? state.studyLogs.find((l) => l.id === logId) : null;
    fillCourseSelect($('#log-course'), existing ? existing.courseId : '');
    $('#log-dialog-title').textContent = existing ? 'Çalışma kaydını düzenle' : 'Manuel çalışma süresi ekle';
    $('#log-date').value = existing?.date || selectedDate;
    $('#log-minutes').value = String(existing?.minutes || 45);
    $('#log-kind').value = existing?.kind || 'study';
    $('#log-title').value = existing?.title || '';
    $('#log-error').textContent = '';
    $('#delete-log').hidden = !existing;
    $('#log-dialog').showModal();
  }

  function renderColorSwatches() {
    const root = $('#course-swatches');
    root.replaceChildren();
    for (const swatch of Model.COURSE_PALETTE) {
      const btn = makeButton(
        '',
        'swatch',
        () => {
          selectedCourseColor = swatch.hex;
          renderColorSwatches();
        },
        `Renk: ${swatch.name}`
      );
      btn.style.background = swatch.hex;
      btn.setAttribute('aria-pressed', String(selectedCourseColor.toLowerCase() === swatch.hex.toLowerCase()));
      root.append(btn);
    }
  }

  function openCourseDialog(courseId = null) {
    editingCourseId = courseId;
    const existing = courseId ? findCourse(courseId) : null;
    $('#course-dialog-title').textContent = existing ? `${existing.name} · Düzenle` : 'Yeni ders ekle';
    $('#course-name').value = existing?.name || '';
    $('#course-short').value = existing?.short || '';
    $('#course-priority').value = String(existing?.priority || 2);
    $('#course-ects').value = String(existing?.ects ?? 5);
    selectedCourseColor =
      existing?.color || Model.COURSE_PALETTE[state.courses.length % Model.COURSE_PALETTE.length].hex;
    renderColorSwatches();
    $('#course-exam-label').value = existing?.examLabel || '';
    $('#course-exam-date').value = existing?.examDate || '';
    $('#course-exam-time').value = existing?.examTime || '';
    $('#course-exercise-target').value = String(existing?.exerciseTarget || 0);
    $('#course-strategy').value = existing?.strategy || '';
    $('#course-error').textContent = '';
    $('#delete-course').hidden = !existing;
    $('#course-dialog').showModal();
  }

  function openTopicDialog(courseId, topicId = null) {
    topicCourseId = courseId;
    editingTopicId = topicId;
    const course = findCourse(courseId);
    const existing = course && topicId ? course.topics.find((t) => t.id === topicId) : null;
    $('#topic-dialog-title').textContent = existing ? 'Çalışma adımını düzenle' : 'Yeni çalışma adımı ekle';
    $('#topic-title').value = existing?.title || '';
    $('#topic-progress').value = String(existing ? (existing.done ? 100 : existing.progress) : 0);
    $('#topic-target-date').value = existing?.targetDate || '';
    $('#delete-topic').hidden = !existing;
    $('#topic-dialog').showModal();
  }

  function openGoalDialog(goalId = null) {
    editingGoalId = goalId;
    const existing = goalId ? state.goals.find((g) => g.id === goalId) : null;
    fillCourseSelect($('#goal-course'), existing?.courseId || '');
    $('#goal-dialog-title').textContent = existing ? 'Hedefi düzenle' : 'Yeni hedef ekle';
    $('#goal-title').value = existing?.title || '';
    $('#goal-category').value = existing?.category || 'academic';
    $('#goal-date').value = existing?.date || '';
    $('#goal-note').value = existing?.note || '';
    $('#goal-steps').value = existing ? existing.steps.map((s) => s.title).join('\n') : '';
    $('#goal-error').textContent = '';
    $('#delete-goal').hidden = !existing;
    $('#goal-dialog').showModal();
  }

  function renderGradeDialogBody() {
    const course = findCourse(editingGradeCourseId);
    if (!course) return;
    $('#grade-dialog-title').textContent = `${course.name} · Notlar ve ağırlıklar`;

    const compList = $('#grade-comp-list');
    compList.replaceChildren();
    if (!course.gradeComponents.length) {
      compList.append(el('p', 'form-note', 'Henüz ağırlık bileşeni eklenmedi (ör. Vize %40, Final %60).'));
    } else {
      for (const comp of course.gradeComponents) {
        const row = el('div', 'dialog-list-row');
        row.append(
          el('span', '', `${comp.label} — %${fmtNumber.format(comp.weight)}`),
          makeButton('Sil', 'danger-button', () => {
            course.gradeComponents = course.gradeComponents.filter((c) => c.id !== comp.id);
            for (const g of course.grades) {
              if (g.componentId === comp.id) g.componentId = '';
            }
            persist();
            render();
            renderGradeDialogBody();
          })
        );
        compList.append(row);
      }
    }

    const compSelect = $('#ge-component');
    compSelect.replaceChildren();
    const noneOpt = el('option', '', 'Bileşensiz (genel)');
    noneOpt.value = '';
    compSelect.append(noneOpt);
    for (const comp of course.gradeComponents) {
      const opt = el('option', '', `${comp.label} (%${fmtNumber.format(comp.weight)})`);
      opt.value = comp.id;
      compSelect.append(opt);
    }

    const entryList = $('#grade-entry-list');
    entryList.replaceChildren();
    if (!course.grades.length) {
      entryList.append(el('p', 'form-note', 'Henüz not kaydı yok.'));
    } else {
      for (const grade of course.grades) {
        const comp = course.gradeComponents.find((c) => c.id === grade.componentId);
        const row = el('div', 'dialog-list-row');
        row.append(
          el(
            'span',
            '',
            `${grade.label}${comp ? ` (${comp.label})` : ''}: ${fmtNumber.format(grade.score)} / ${fmtNumber.format(grade.maxScore)}`
          ),
          makeButton('Sil', 'danger-button', () => {
            course.grades = course.grades.filter((g) => g.id !== grade.id);
            persist();
            render();
            renderGradeDialogBody();
          })
        );
        entryList.append(row);
      }
    }
  }

  function openGradeDialog(courseId) {
    editingGradeCourseId = courseId;
    $('#grade-error').textContent = '';
    $('#gc-label').value = '';
    $('#gc-weight').value = '';
    $('#ge-label').value = '';
    $('#ge-score').value = '';
    $('#ge-max').value = '100';
    renderGradeDialogBody();
    $('#grade-dialog').showModal();
  }

  function openHabitDialog(habitId = null) {
    editingHabitId = habitId;
    const existing = habitId ? state.habits.find((h) => h.id === habitId) : null;
    $('#habit-dialog-title').textContent = existing ? 'Alışkanlığı düzenle' : 'Yeni alışkanlık ekle';
    $('#habit-name').value = existing?.name || '';
    $('#delete-habit').hidden = !existing;
    $('#habit-dialog').showModal();
  }

  function openSettingsDialog() {
    $('#settings-name').value = state.profile.name || '';
    $('#settings-period').value = state.profile.period || '';
    $('#settings-subtitle').value = state.profile.subtitle || '';
    $('#settings-dialog').showModal();
  }

  // --- Form Submissions ---

  $('#block-form').onsubmit = (e) => {
    e.preventDefault();
    const existing = editingBlockId ? state.blocks.find((b) => b.id === editingBlockId) : null;
    const candidate = {
      id: existing ? existing.id : Model.uid('blk'),
      courseId: $('#block-course').value,
      title: $('#block-title').value.trim(),
      date: $('#block-date').value,
      time: $('#block-time').value,
      duration: Number($('#block-duration').value),
      type: $('#block-type').value,
      done: existing ? existing.done : false,
      actualDuration: existing ? existing.actualDuration : null,
      note: $('#block-note').value.trim()
    };

    const error = Model.validateBlock(candidate, state.blocks);
    if (error) {
      $('#block-error').textContent = error;
      return;
    }

    if (existing) {
      state.blocks = state.blocks.map((b) => (b.id === existing.id ? candidate : b));
    } else {
      state.blocks.push(candidate);
    }
    selectedDate = candidate.date;
    weekStart = Model.startOfWeek(candidate.date);
    $('#block-dialog').close();
    commit(existing ? 'Çalışma bloğu güncellendi.' : 'Çalışma bloğu takvime eklendi.');
  };

  $('#delete-block').onclick = () => {
    const removed = state.blocks.find((b) => b.id === editingBlockId);
    if (!removed) return;
    state.blocks = state.blocks.filter((b) => b.id !== editingBlockId);
    $('#block-dialog').close();
    commit('Çalışma bloğu silindi.', () => state.blocks.push(removed));
  };

  $('#log-form').onsubmit = (e) => {
    e.preventDefault();
    const minutes = Number($('#log-minutes').value);
    const title = $('#log-title').value.trim();
    const date = $('#log-date').value;
    if (!Model.validDate(date)) {
      $('#log-error').textContent = 'Geçerli bir tarih seç.';
      return;
    }
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      $('#log-error').textContent = 'Süre 1 ile 1440 dakika arasında tam sayı olmalı.';
      return;
    }
    if (!title) {
      $('#log-error').textContent = 'Kısa bir açıklama gir.';
      return;
    }

    const existing = editingLogId ? state.studyLogs.find((l) => l.id === editingLogId) : null;
    const entry = {
      id: existing ? existing.id : Model.uid('log'),
      date,
      courseId: $('#log-course').value,
      title,
      minutes,
      kind: $('#log-kind').value === 'class' ? 'class' : 'study',
      note: ''
    };
    if (existing) {
      state.studyLogs = state.studyLogs.map((l) => (l.id === existing.id ? entry : l));
    } else {
      state.studyLogs.push(entry);
    }
    selectedDate = entry.date;
    weekStart = Model.startOfWeek(entry.date);
    $('#log-dialog').close();
    commit(existing ? 'Çalışma kaydı güncellendi.' : 'Çalışma süresi eklendi.');
  };

  $('#delete-log').onclick = () => {
    const removed = state.studyLogs.find((l) => l.id === editingLogId);
    if (!removed) return;
    state.studyLogs = state.studyLogs.filter((l) => l.id !== editingLogId);
    $('#log-dialog').close();
    commit('Çalışma kaydı silindi.', () => state.studyLogs.push(removed));
  };

  $('#day-todo-form').onsubmit = (e) => {
    e.preventDefault();
    const input = $('#day-todo-input');
    const title = input.value.trim();
    if (!title) return;
    state.dailyTodos[selectedDate] = state.dailyTodos[selectedDate] || [];
    state.dailyTodos[selectedDate].push({ id: Model.uid('td'), title, done: false });
    input.value = '';
    persist();
    renderDayTodos();
  };

  $('#course-form').onsubmit = (e) => {
    e.preventDefault();
    const name = $('#course-name').value.trim();
    if (!name) {
      $('#course-error').textContent = 'Ders adı boş bırakılamaz.';
      return;
    }
    const ects = Number($('#course-ects').value);
    if (!Number.isFinite(ects) || ects < 0 || ects > 60) {
      $('#course-error').textContent = 'AKTS 0 ile 60 arasında olmalı.';
      return;
    }
    const exerciseTarget = Number($('#course-exercise-target').value);
    if (!Number.isInteger(exerciseTarget) || exerciseTarget < 0 || exerciseTarget > 5000) {
      $('#course-error').textContent = 'Alıştırma hedefi 0 ile 5000 arasında tam sayı olmalı.';
      return;
    }
    const examDate = $('#course-exam-date').value;
    const examTime = $('#course-exam-time').value;
    if (examDate && !Model.validDate(examDate)) {
      $('#course-error').textContent = 'Geçerli bir sınav tarihi gir.';
      return;
    }
    if (examTime && !Model.validTime(examTime)) {
      $('#course-error').textContent = 'Geçerli bir saat gir.';
      return;
    }

    const short = ($('#course-short').value.trim() || name.slice(0, 6)).toLocaleUpperCase('tr-TR');
    const existing = editingCourseId ? findCourse(editingCourseId) : null;

    if (existing) {
      existing.name = name;
      existing.short = short;
      existing.color = selectedCourseColor;
      existing.priority = Number($('#course-priority').value);
      existing.ects = ects;
      existing.examLabel = $('#course-exam-label').value.trim();
      existing.examDate = examDate;
      existing.examTime = examTime;
      existing.exerciseTarget = exerciseTarget;
      existing.exerciseCompleted = Math.min(existing.exerciseCompleted, exerciseTarget);
      existing.strategy = $('#course-strategy').value.trim();
    } else {
      state.courses.push({
        id: Model.uid('crs'),
        name,
        short,
        color: selectedCourseColor,
        priority: Number($('#course-priority').value),
        ects,
        examLabel: $('#course-exam-label').value.trim(),
        examDate,
        examTime,
        strategy: $('#course-strategy').value.trim(),
        exerciseTarget,
        exerciseCompleted: 0,
        topics: [],
        gradeComponents: [],
        grades: []
      });
    }

    state.isSample = false;
    $('#course-dialog').close();
    commit(existing ? 'Ders güncellendi.' : 'Yeni ders eklendi.');
  };

  $('#delete-course').onclick = () => {
    const idx = state.courses.findIndex((c) => c.id === editingCourseId);
    if (idx < 0) return;
    const removed = state.courses[idx];
    const snapshot = JSON.parse(JSON.stringify(state));
    state.courses.splice(idx, 1);
    for (const block of state.blocks) {
      if (block.courseId === removed.id) block.courseId = '';
    }
    for (const log of state.studyLogs) {
      if (log.courseId === removed.id) log.courseId = '';
    }
    for (const goal of state.goals) {
      if (goal.courseId === removed.id) goal.courseId = '';
    }
    $('#course-dialog').close();
    commit(`"${removed.name}" dersi silindi.`, () => {
      state = snapshot;
    });
  };

  $('#topic-form').onsubmit = (e) => {
    e.preventDefault();
    const course = findCourse(topicCourseId);
    if (!course) return;
    const title = $('#topic-title').value.trim();
    if (!title) return;
    const progress = Math.max(0, Math.min(100, Math.round(Number($('#topic-progress').value) || 0)));
    const targetDate = $('#topic-target-date').value;
    const done = progress === 100;

    if (editingTopicId) {
      const topic = course.topics.find((t) => t.id === editingTopicId);
      if (topic) {
        topic.title = title;
        topic.progress = progress;
        topic.done = done;
        topic.targetDate = Model.validDate(targetDate) ? targetDate : '';
      }
    } else {
      course.topics.push({
        id: Model.uid('top'),
        title,
        done,
        progress,
        targetDate: Model.validDate(targetDate) ? targetDate : ''
      });
    }
    $('#topic-dialog').close();
    commit(editingTopicId ? 'Çalışma adımı güncellendi.' : 'Çalışma adımı eklendi.');
  };

  $('#delete-topic').onclick = () => {
    const course = findCourse(topicCourseId);
    if (!course) return;
    const idx = course.topics.findIndex((t) => t.id === editingTopicId);
    if (idx < 0) return;
    const removed = course.topics[idx];
    course.topics.splice(idx, 1);
    $('#topic-dialog').close();
    commit('Çalışma adımı silindi.', () => course.topics.splice(idx, 0, removed));
  };

  $('#goal-form').onsubmit = (e) => {
    e.preventDefault();
    const title = $('#goal-title').value.trim();
    if (!title) {
      $('#goal-error').textContent = 'Hedef başlığı gir.';
      return;
    }
    const existing = editingGoalId ? state.goals.find((g) => g.id === editingGoalId) : null;
    const rawLines = $('#goal-steps')
      .value.split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 50);

    const existingStepsByTitle = new Map((existing?.steps || []).map((s) => [s.title, s]));
    const steps = rawLines.map((line) => {
      const prev = existingStepsByTitle.get(line);
      return prev ? { ...prev } : { id: Model.uid('gs'), title: line, done: false };
    });

    const goal = {
      id: existing ? existing.id : Model.uid('goal'),
      title,
      category: $('#goal-category').value,
      courseId: $('#goal-course').value,
      date: Model.validDate($('#goal-date').value) ? $('#goal-date').value : '',
      note: $('#goal-note').value.trim(),
      steps
    };

    if (existing) {
      state.goals = state.goals.map((g) => (g.id === existing.id ? goal : g));
    } else {
      state.goals.push(goal);
    }
    state.isSample = false;
    $('#goal-dialog').close();
    commit(existing ? 'Hedef güncellendi.' : 'Yeni hedef eklendi.');
  };

  $('#delete-goal').onclick = () => {
    const idx = state.goals.findIndex((g) => g.id === editingGoalId);
    if (idx < 0) return;
    const removed = state.goals[idx];
    state.goals.splice(idx, 1);
    $('#goal-dialog').close();
    commit('Hedef silindi.', () => state.goals.splice(idx, 0, removed));
  };

  $('#grade-comp-form').onsubmit = (e) => {
    e.preventDefault();
    const course = findCourse(editingGradeCourseId);
    if (!course) return;
    const label = $('#gc-label').value.trim();
    const weight = Number($('#gc-weight').value);
    if (!label || !Number.isFinite(weight) || weight <= 0 || weight > 100) {
      $('#grade-error').textContent = 'Geçerli bir bileşen adı ve 1–100 arasında ağırlık gir.';
      return;
    }
    course.gradeComponents.push({ id: Model.uid('gc'), label, weight });
    $('#gc-label').value = '';
    $('#gc-weight').value = '';
    $('#grade-error').textContent = '';
    persist();
    render();
    renderGradeDialogBody();
  };

  $('#grade-entry-form').onsubmit = (e) => {
    e.preventDefault();
    const course = findCourse(editingGradeCourseId);
    if (!course) return;
    const label = $('#ge-label').value.trim();
    const score = Number($('#ge-score').value);
    const maxScore = Number($('#ge-max').value);
    if (!label) {
      $('#grade-error').textContent = 'Not başlığı gir.';
      return;
    }
    if (!Number.isFinite(score) || score < 0 || !Number.isFinite(maxScore) || maxScore <= 0 || score > maxScore) {
      $('#grade-error').textContent = 'Alınan puan 0 ile tam puan arasında olmalı.';
      return;
    }
    course.grades.push({
      id: Model.uid('grd'),
      componentId: $('#ge-component').value,
      label,
      score,
      maxScore,
      date: today
    });
    $('#ge-label').value = '';
    $('#ge-score').value = '';
    $('#grade-error').textContent = '';
    persist();
    render();
    renderGradeDialogBody();
  };

  $('#habit-form').onsubmit = (e) => {
    e.preventDefault();
    const name = $('#habit-name').value.trim();
    if (!name) return;
    if (editingHabitId) {
      const habit = state.habits.find((h) => h.id === editingHabitId);
      if (habit) habit.name = name;
    } else {
      state.habits.push({ id: Model.uid('hab'), name, days: [] });
    }
    $('#habit-dialog').close();
    commit(editingHabitId ? 'Alışkanlık güncellendi.' : 'Yeni alışkanlık eklendi.');
  };

  $('#delete-habit').onclick = () => {
    const idx = state.habits.findIndex((h) => h.id === editingHabitId);
    if (idx < 0) return;
    const removed = state.habits[idx];
    state.habits.splice(idx, 1);
    $('#habit-dialog').close();
    commit('Alışkanlık silindi.', () => state.habits.splice(idx, 0, removed));
  };

  $('#settings-form').onsubmit = (e) => {
    e.preventDefault();
    state.profile.name = $('#settings-name').value.trim() || 'Çalışma Alanım';
    state.profile.period = $('#settings-period').value.trim() || 'Aktif Çalışma Planı';
    state.profile.subtitle = $('#settings-subtitle').value.trim() || 'Büyük hedefler, küçük ve düzenli adımlar.';
    $('#settings-dialog').close();
    commit('Çalışma alanı ayarları kaydedildi.');
  };

  // --- Wire UI Actions ---

  $('#add-block-top').onclick = () => openBlockDialog();
  $('#add-block-inline').onclick = () => openBlockDialog();
  $('#add-log-inline').onclick = () => openLogDialog();
  $('#add-log-history').onclick = () => openLogDialog();
  $('#add-course-top').onclick = () => openCourseDialog();
  $('#add-course-priority').onclick = () => openCourseDialog();
  $('#add-course-workload').onclick = () => openCourseDialog();
  $('#add-goal-btn').onclick = () => openGoalDialog();
  $('#add-habit-btn').onclick = () => openHabitDialog();
  $('#open-settings-top').onclick = () => openSettingsDialog();
  $('#open-settings-sidebar').onclick = () => openSettingsDialog();

  $('#clear-sample-btn').onclick = () => {
    const snapshot = JSON.parse(JSON.stringify(state));
    state = Storage.createEmptyState();
    commit('Örnek veriler temizlendi. Kendi planına başlayabilirsin.', () => {
      state = snapshot;
    });
  };
  $('#dismiss-sample-btn').onclick = () => {
    state.isSample = false;
    commit('Örnek plan çalışma alanına kaydedildi.');
  };

  $('#load-sample-footer').onclick = () => {
    if (!window.confirm('Mevcut planın yerine örnek bir başlangıç planı yüklensin mi?')) return;
    const snapshot = JSON.parse(JSON.stringify(state));
    state = Storage.createSampleState(today);
    commit('Örnek plan yüklendi.', () => {
      state = snapshot;
    });
  };

  $('#reset-all-footer').onclick = () => {
    if (!window.confirm('Tüm dersler, bloklar, alışkanlıklar ve notlar sıfırlansın mı? Devam etmeden önce yedeğini dışa aktarabilirsin.')) {
      return;
    }
    const snapshot = JSON.parse(JSON.stringify(state));
    state = Storage.createEmptyState();
    commit('Tüm veriler sıfırlandı.', () => {
      state = snapshot;
    });
  };

  $('#previous-week').onclick = () => {
    weekStart = Model.addDays(weekStart, -7);
    selectedDate = weekStart;
    renderWeek();
  };
  $('#next-week').onclick = () => {
    weekStart = Model.addDays(weekStart, 7);
    selectedDate = weekStart;
    renderWeek();
  };
  $('#today-button').onclick = () => {
    selectedDate = today;
    weekStart = Model.startOfWeek(today);
    renderWeek();
  };

  $('#habit-previous-week').onclick = () => {
    habitWeekStart = Model.addDays(habitWeekStart, -7);
    renderHabits();
  };
  $('#habit-next-week').onclick = () => {
    habitWeekStart = Model.addDays(habitWeekStart, 7);
    renderHabits();
  };
  $('#habit-today').onclick = () => {
    habitWeekStart = Model.startOfWeek(today);
    renderHabits();
  };

  // Export & Import JSON backup
  $('#export-data').onclick = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = el('a');
    link.href = url;
    link.download = `yorunge-yedek-${today}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Yedek dosyası indirildi.');
  };

  $('#import-data').onclick = () => $('#import-file').click();
  $('#import-file').onchange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('Dosya çok büyük');
      const parsed = JSON.parse(await file.text());
      if (!Storage.validateState(parsed)) throw new Error('Geçersiz biçim');
      if (!window.confirm('Mevcut planın bu yedekle değiştirilsin mi?')) return;
      const snapshot = JSON.parse(JSON.stringify(state));
      state = parsed;
      commit('Yedek başarıyla içe aktarıldı.', () => {
        state = snapshot;
      });
    } catch {
      showToast('Bu dosya geçerli bir Yörünge yedeği değil. Mevcut verilerin korundu.');
    } finally {
      $('#import-file').value = '';
    }
  };

  // PWA Install Prompt
  let deferredInstallPrompt = null;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
  });
  window.addEventListener('appinstalled', () => {
    $('#install-app').hidden = true;
  });
  if (window.matchMedia('(display-mode: standalone)').matches) {
    $('#install-app').hidden = true;
  }
  $('#install-app').onclick = async () => {
    if (!deferredInstallPrompt) {
      $('#install-dialog').showModal();
      return;
    }
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    try {
      await promptEvent.prompt();
    } catch {
      $('#install-dialog').showModal();
    }
  };

  // Dialog closing helpers
  document.querySelectorAll('.close-dialog').forEach((btn) => {
    btn.addEventListener('click', () => btn.closest('dialog')?.close());
  });
  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        const rect = dialog.getBoundingClientRect();
        const outside =
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom;
        if (outside) dialog.close();
      }
    });
  });

  // Active nav highlighting
  const sectionIds = ['dashboard', 'schedule', 'habits', 'study-history', 'workload', 'grades'];
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            document.querySelectorAll('[data-nav]').forEach((a) => {
              a.classList.toggle('active', a.dataset.nav === entry.target.id);
            });
          }
        }
      },
      { rootMargin: '-12% 0px -65% 0px', threshold: 0 }
    );
    sectionIds.forEach((id) => {
      const node = $(`#${id}`);
      if (node) observer.observe(node);
    });
  }

  // Initial render
  render();
  if (!storageAvailable) {
    showToast('Tarayıcı depolaması kullanılamıyor. Değişikliklerini korumak için yedeğini dışa aktar.');
  } else if (loaded.recovered) {
    showToast('Önceki kayıt okunamadı; başlangıç planı yüklendi.');
  }
})();
