'use strict';

// Today's Course & 82-Day Schedule View for Reading Studio PWA v24.
// Strict Asia/Shanghai (UTC+8) calendar resolver, zero private paths/answers, 100% offline-capable.
(function (root) {
  const SUBJECT_META = {
    math1: { label: '数学一', cls: 'subj-math1', icon: '∫' },
    cs408: { label: '408', cls: 'subj-cs408', icon: '⚙' },
    english1: { label: '英语一', cls: 'subj-english1', icon: '文' },
  };

  const DAY_TYPE_BADGE = {
    teaching: { label: '正课推进', cls: 'dt-teaching' },
    test: { label: '累计检测日', cls: 'dt-test' },
    rest: { label: '春节休整日', cls: 'dt-rest' },
    finals: { label: '机动调整日', cls: 'dt-finals' },
    final_check: { label: '一轮总验收', cls: 'dt-final' },
    pre_launch: { label: '正式开工前夜', cls: 'dt-pre' },
  };

  const STAGE_LABEL = {
    first_attempt: '独立首答',
    intensive: '逐句精读',
    review: '错因复盘',
  };

  const WEEKDAYS_SHORT = ['一', '二', '三', '四', '五', '六', '日'];

  let cachedValidated = null;
  let clockOverrideMs = null; // null => real Date.now()
  let selectedYmd = null;     // null => track real Beijing today live
  let lastRenderedRealToday = '';
  let subjectFilter = 'ALL';
  const revealedHintLevel = {}; // lessonId -> max revealed level (0..4)

  function esc(s) {
    if (root.ReadingBridge && typeof root.ReadingBridge.esc === 'function') {
      return root.ReadingBridge.esc(s);
    }
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function getNowMs() {
    return Number.isFinite(clockOverrideMs) ? clockOverrideMs : Date.now();
  }

  function setClockNowForTest(val) {
    if (val === null || val === undefined || val === '') {
      clockOverrideMs = null;
      return getNowMs();
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
      clockOverrideMs = val;
      return clockOverrideMs;
    }
    if (typeof val === 'string') {
      const s = val.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        // Default to 09:00 Asia/Shanghai on that date
        clockOverrideMs = Date.parse(`${s}T09:00:00+08:00`);
        return clockOverrideMs;
      }
      const parsed = Date.parse(s);
      if (Number.isFinite(parsed)) {
        clockOverrideMs = parsed;
        return clockOverrideMs;
      }
    }
    return getNowMs();
  }

  function fallbackShanghaiDate(ms) {
    const d = new Date((Number.isFinite(ms) ? ms : Date.now()) + 8 * 3_600_000);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    const weekdayIndex = d.getUTCDay();
    const labels = ['日', '一', '二', '三', '四', '五', '六'];
    return {
      ymd: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      year,
      month,
      day,
      weekdayIndex,
      weekdayLabel: `周${labels[weekdayIndex]}`,
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
    };
  }

  function getShanghaiDate(ms = getNowMs()) {
    if (root.SyncModel && typeof root.SyncModel.shanghaiDate === 'function') {
      return root.SyncModel.shanghaiDate(ms);
    }
    return fallbackShanghaiDate(ms);
  }

  function shiftYmd(ymd, delta) {
    if (root.SyncModel && typeof root.SyncModel.shiftYmd === 'function') {
      return root.SyncModel.shiftYmd(ymd, delta);
    }
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').trim());
    if (!m) return '';
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Math.trunc(Number(delta) || 0)));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  }

  function formatZhDate(ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
    if (!m) return String(ymd || '');
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    const labels = ['日', '一', '二', '三', '四', '五', '六'];
    return `${Number(m[1])} 年 ${Number(m[2])} 月 ${Number(m[3])} 日 · 周${labels[dt.getUTCDay()]}`;
  }

  function formatShortDate(ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
    if (!m) return String(ymd || '');
    return `${Number(m[2])}/${Number(m[3])}`;
  }

  function getValidatedIndex() {
    if (cachedValidated && cachedValidated.valid) return cachedValidated;
    const raw = root.COURSE_INDEX_PUBLIC;
    if (!raw) return { valid: false, error: 'missing_public_index' };
    if (root.SyncModel && typeof root.SyncModel.validateCourseIndex === 'function') {
      cachedValidated = root.SyncModel.validateCourseIndex(raw);
      return cachedValidated;
    }
    // Pure fallback if SyncModel were ever absent
    const byDate = {};
    for (const d of (raw.days || [])) {
      if (d && d.date) byDate[d.date] = d;
    }
    cachedValidated = {
      valid: Boolean(raw.days && raw.days.length),
      schemaVersion: 2,
      planVersion: raw.planVersion || '0315-r2-v1',
      visibility: 'public',
      startDate: raw.startDate || '2026-12-24',
      endDate: raw.endDate || '2027-03-15',
      preLaunchDate: raw.preLaunchDate || '2026-12-23',
      postPlanAnchor: raw.postPlanAnchor || '2027-03-16',
      preLaunchDay: raw.preLaunchDay || null,
      postPlanInfo: raw.postPlanInfo || null,
      days: raw.days || [],
      byDate,
    };
    return cachedValidated;
  }

  function resolveDay(targetYmd = selectedYmd) {
    const idx = getValidatedIndex();
    const now = getNowMs();
    const realTodayYmd = getShanghaiDate(now).ymd;
    const reqYmd = (typeof targetYmd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(targetYmd))
      ? targetYmd
      : realTodayYmd;
    if (root.SyncModel && typeof root.SyncModel.resolveCourseDay === 'function') {
      return root.SyncModel.resolveCourseDay(idx, reqYmd, now);
    }
    const found = idx.byDate?.[reqYmd] || null;
    return {
      status: found ? 'in_plan' : (reqYmd === idx.preLaunchDate ? 'pre_launch' : (reqYmd < idx.startDate ? 'before_plan' : 'post_plan')),
      requestedYmd: reqYmd,
      realTodayYmd,
      isToday: reqYmd === realTodayYmd,
      isFuture: reqYmd > realTodayYmd,
      isPast: reqYmd < realTodayYmd,
      day: found || (reqYmd === idx.preLaunchDate ? idx.preLaunchDay : null),
      prevDate: shiftYmd(reqYmd, -1),
      nextDate: shiftYmd(reqYmd, 1),
      weekDates: [],
      isRestDay: found?.dayType === 'rest',
      isFinalsDay: found?.dayType === 'finals',
      isTestDay: found?.dayType === 'test',
      isFinalCheckDay: found?.dayType === 'final_check',
      morningVocabMinutes: found?.dayType === 'rest' ? 0 : 30,
      postPlanInfo: idx.postPlanInfo || null,
    };
  }

  function setSelectedDate(ymd) {
    const realToday = getShanghaiDate(getNowMs()).ymd;
    if (!ymd || ymd === realToday) {
      selectedYmd = null;
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
      selectedYmd = ymd;
    }
    subjectFilter = 'ALL';
  }

  function getSelectedDate() {
    return selectedYmd || getShanghaiDate(getNowMs()).ymd;
  }

  function getPassageStatus(passageId) {
    const st = root.ReadingBridge?.state;
    const attempts = (st?.reading?.attempts || []).filter(a => a && a.passageId === passageId);
    if (!attempts.length) {
      return { attempted: false, count: 0, latest: null };
    }
    const sorted = [...attempts].sort((a, b) => Number(b.submittedAt || 0) - Number(a.submittedAt || 0));
    return { attempted: true, count: sorted.length, latest: sorted[0] };
  }

  function isBlindTestLesson(lesson) {
    if (!lesson) return false;
    return lesson.step === '检测' || lesson.phaseTag === '累计检测' || lesson.phaseTag === '总验收';
  }

  function renderWeekStrip(resolved, idx) {
    const weekDates = Array.isArray(resolved.weekDates) && resolved.weekDates.length === 7
      ? resolved.weekDates
      : [];
    if (!weekDates.length) return '';
    return `<div class="tc-week-strip" role="navigation" aria-label="本周课表快速切换">
      ${weekDates.map((dStr, i) => {
        const dObj = idx.byDate?.[dStr] || (dStr === idx.preLaunchDate ? idx.preLaunchDay : null);
        const isSel = dStr === resolved.requestedYmd;
        const isRealToday = dStr === resolved.realTodayYmd;
        const dt = dObj?.dayType || (dStr > idx.endDate ? 'post' : (dStr < idx.preLaunchDate ? 'pre' : ''));
        let dot = '';
        if (dt === 'rest') dot = '<span class="tc-wd-tag rest">休</span>';
        else if (dt === 'test') dot = '<span class="tc-wd-tag test">测</span>';
        else if (dt === 'final_check') dot = '<span class="tc-wd-tag final">验</span>';
        else if (dt === 'pre_launch') dot = '<span class="tc-wd-tag pre">前</span>';
        else if (dObj && dObj.dayIndex) dot = `<span class="tc-wd-tag">D${dObj.dayIndex}</span>`;
        return `<button type="button" class="tc-week-pill ${isSel ? 'active' : ''} ${isRealToday ? 'is-today' : ''} ${dt === 'rest' ? 'is-rest' : ''}" data-tc-date="${esc(dStr)}" aria-pressed="${isSel}">
          <span class="tc-wd-name">周${WEEKDAYS_SHORT[i]}</span>
          <span class="tc-wd-num">${formatShortDate(dStr)}</span>
          ${isRealToday ? '<span class="tc-wd-today-dot">今天</span>' : dot}
        </button>`;
      }).join('')}
    </div>`;
  }

  function renderHintsSection(lesson) {
    if (isBlindTestLesson(lesson)) return '';
    const hints = Array.isArray(lesson.hints) ? lesson.hints.filter(h => h && h.text) : [];
    if (!hints.length) return '';
    const lid = lesson.lessonId || lesson.title;
    const maxLvl = revealedHintLevel[lid] || 0;
    return `<div class="tc-hints-box">
      <div class="tc-hints-head">
        <span>💡 渐进离线提示（默认折叠 · 先独立思考再逐层展开）</span>
        ${maxLvl > 0 ? `<button type="button" class="tc-hint-reset" data-tc-hint-reset="${esc(lid)}">全部收起</button>` : ''}
      </div>
      <div class="tc-hints-btns">
        ${hints.map((h, i) => {
          const lvl = Number(h.level || (i + 1));
          const opened = lvl <= maxLvl;
          return `<button type="button" class="tc-hint-btn ${opened ? 'opened' : ''}" data-tc-hint-lid="${esc(lid)}" data-tc-hint-lvl="${lvl}">
            ${opened ? '✓' : '+'} 提示 ${lvl}${h.label ? `：${esc(h.label)}` : ''}
          </button>`;
        }).join('')}
      </div>
      ${maxLvl > 0 ? `<div class="tc-hints-body">
        ${hints.filter((h, i) => Number(h.level || (i + 1)) <= maxLvl).map((h, i) => `
          <div class="tc-hint-item">
            <b>提示 ${Number(h.level || (i + 1))}${h.label ? ` · ${esc(h.label)}` : ''}：</b>
            <span>${esc(h.text)}</span>
          </div>
        `).join('')}
      </div>` : ''}
    </div>`;
  }

  function renderLessonCard(lesson, idxNum, resolved) {
    const subj = SUBJECT_META[lesson.subject] || { label: lesson.subjectLabel || '课程', cls: 'subj-other', icon: '•' };
    const rr = lesson.readingRoute || null;
    const ir = lesson.interactiveRoute || null;
    const isTest = isBlindTestLesson(lesson);
    const labIds = [];
    if (ir && ir.labId) labIds.push(ir.labId);
    for (const anc of (lesson.explainerAnchors || [])) {
      if (anc && !labIds.includes(anc)) labIds.push(anc);
    }

    let readingStatusHtml = '';
    let actionBtns = [];

    if (rr && rr.passageId) {
      const ps = getPassageStatus(rr.passageId);
      const reqStage = rr.stage || 'first_attempt';
      const effectiveStage = (!ps.attempted && reqStage !== 'first_attempt') ? 'first_attempt' : reqStage;
      const reqMode = effectiveStage === 'first_attempt' ? 'independent_test' : (rr.examMode || 'study');
      const btnLabel = (ir && ir.target === 'reading' && ir.label && ps.attempted)
        ? ir.label
        : (ps.attempted
          ? `📖 进入精读台（${STAGE_LABEL[effectiveStage] || '复盘'}）`
          : '📖 打开精读台 · 独立首答（防泄底）');
      readingStatusHtml = ps.attempted
        ? `<span class="tc-read-pill done">✓ 已交卷（最近 ${ps.latest.score}/${ps.latest.total}）</span>`
        : `<span class="tc-read-pill pending">🔒 未首答 · 将进入独立限时首答</span>`;
      actionBtns.push(
        `<button type="button" class="solid-sm" data-tc-open-read="${esc(rr.passageId)}" data-tc-read-stage="${esc(reqStage)}" data-tc-read-mode="${esc(reqMode)}" data-tc-date="${esc(resolved.requestedYmd)}">${esc(btnLabel)}</button>`
      );
    }

    for (const labId of labIds) {
      const labMeta = root.CS408Lab?.LAB_BY_ID?.[labId] || root.CS408Lab?.getLabMeta?.(labId);
      const label = (ir && ir.labId === labId && ir.label)
        ? ir.label
        : (labMeta ? `🧪 打开演示：${labMeta.title}` : `🧪 打开交互实验`);
      actionBtns.push(
        `<button type="button" class="solid-sm tc-btn-lab" data-tc-open-lab="${esc(labId)}" data-tc-date="${esc(resolved.requestedYmd)}">${esc(label)}</button>`
      );
    }

    if (ir && ir.target === 'vocab' && ir.uri) {
      actionBtns.push(
        `<button type="button" class="ghost-sm tc-btn-app" data-tc-open-uri="${esc(ir.uri)}" data-tc-uri-kind="vocab">${esc(ir.label || '📘 打开词卡开始今日词汇任务')}</button>`
      );
    } else if (lesson.vocabGuide && !rr) {
      const uri = root.SyncModel?.buildVocabDeepLink
        ? root.SyncModel.buildVocabDeepLink({
          date: resolved.requestedYmd,
          mode: lesson.vocabGuide.recommendedMode || 'main',
          lessonId: lesson.lessonId || '',
          book: lesson.vocabGuide.focusBook || 'core',
        })
        : `cet6cards://today?date=${encodeURIComponent(resolved.requestedYmd)}`;
      actionBtns.push(
        `<button type="button" class="ghost-sm tc-btn-app" data-tc-open-uri="${esc(uri)}" data-tc-uri-kind="vocab">📘 打开背单词 App 对应模式</button>`
      );
    }

    // StudyNote companion button for handwritten math / 408 / test lessons
    if (lesson.subject === 'math1' || lesson.subject === 'cs408' || isTest) {
      const packetDate = lesson.sourcePackageDate || resolved.requestedYmd;
      const snUri = root.SyncModel?.buildStudyNoteDeepLink
        ? root.SyncModel.buildStudyNoteDeepLink({ date: packetDate, lessonId: lesson.lessonId || '' })
        : `studynote://today?date=${encodeURIComponent(packetDate)}`;
      actionBtns.push(
        `<button type="button" class="ghost-sm tc-btn-sn" data-tc-open-uri="${esc(snUri)}" data-tc-uri-kind="studynote">✍️ 在 StudyNote 打开对应课包</button>`
      );
    }

    const vocabStopHtml = lesson.vocabGuide?.stopRule
      ? `<div class="tc-detail-row"><b>词汇停笔线：</b><span>${esc(lesson.vocabGuide.stopRule)}</span></div>`
      : '';

    const nextScheduleHtml = lesson.nextScheduledDate
      ? `<button type="button" class="tc-next-link" data-tc-date="${esc(lesson.nextScheduledDate)}">下一次续接：${esc(lesson.nextScheduledDate)} →</button>`
      : '';

    return `<article class="tc-lesson-card ${subj.cls} ${isTest ? 'is-test-card' : ''}" data-lesson-id="${esc(lesson.lessonId || '')}" data-subject="${esc(lesson.subject || '')}">
      <div class="tc-card-head">
        <div class="tc-card-badges">
          <span class="tc-order-num">${idxNum + 1}</span>
          <span class="tc-subj-pill ${subj.cls}">${subj.icon} ${esc(subj.label)}</span>
          ${lesson.phaseTag ? `<span class="tc-phase-pill">${esc(lesson.phaseTag)}</span>` : ''}
          ${lesson.step ? `<span class="tc-step-pill">${esc(lesson.step)}</span>` : ''}
          ${readingStatusHtml}
        </div>
        <div class="tc-min-badge">${Number(lesson.netMinutes || 0)} 分钟</div>
      </div>

      <h3 class="tc-card-title">${esc(lesson.title || '学习任务')}</h3>

      ${lesson.coreProblem ? `<p class="tc-core-q"><strong>核心问题：</strong>${esc(lesson.coreProblem)}</p>` : ''}

      <div class="tc-detail-grid">
        ${lesson.startAt ? `<div class="tc-detail-row"><b>从哪开始：</b><span>${esc(lesson.startAt)}</span></div>` : ''}
        ${lesson.stopCondition ? `<div class="tc-detail-row"><b>停笔条件：</b><span>${esc(lesson.stopCondition)}</span></div>` : ''}
        ${lesson.requiredOutput ? `<div class="tc-detail-row"><b>应交产物：</b><span>${esc(lesson.requiredOutput)}</span></div>` : ''}
        ${lesson.prerequisite ? `<div class="tc-detail-row"><b>范围约定：</b><span>${esc(lesson.prerequisite)}</span></div>` : ''}
        ${vocabStopHtml}
      </div>

      ${actionBtns.length || nextScheduleHtml ? `<div class="tc-card-actions">
        <div class="tc-btn-group">${actionBtns.join('')}</div>
        ${nextScheduleHtml}
      </div>` : ''}

      ${renderHintsSection(lesson)}
    </article>`;
  }

  function renderRestBody(resolved) {
    const day = resolved.day || {};
    return `<section class="tc-special-card tc-rest-card" data-day-type="rest">
      <div class="tc-special-icon" aria-hidden="true">🏮</div>
      <h2>春节休整日 · 安心休息</h2>
      <p class="tc-special-lead">${esc(day.specialNote || '春节全休，无新课、无早词、无缺勤提醒。好好休息就是最好的续航。')}</p>
      <div class="tc-rest-pills">
        <span>正课预算：0 分钟</span>
        <span>早词安排：0 分钟（免打卡）</span>
        <span>安心过年 · 轻松续航</span>
      </div>
      <div class="tc-special-actions">
        <button type="button" class="solid-sm" data-tc-date="2027-02-07">预览初二（2 月 7 日）上午半天课表 →</button>
        ${!resolved.isToday ? `<button type="button" class="ghost-sm" data-tc-today="1">回到今天（${esc(resolved.realTodayYmd)}）</button>` : ''}
      </div>
    </section>`;
  }

  function renderPreLaunchBody(resolved, idx) {
    const day = resolved.day || idx.preLaunchDay || {};
    return `<section class="tc-special-card tc-pre-card" data-day-type="pre_launch">
      <div class="tc-special-icon" aria-hidden="true">🧭</div>
      <h2>${esc(day.phaseLabel || '正式开工前夜')}</h2>
      <p class="tc-special-lead">${esc(day.coreGoal || '核对学习节奏与工具状态，准备按 82 天计划正式开工。')}</p>
      ${day.specialNote ? `<p class="tc-special-note">${esc(day.specialNote)}</p>` : ''}
      <div class="tc-special-actions">
        <button type="button" class="solid-sm" data-tc-date="${esc(idx.startDate || '2026-12-24')}">预览第 1 天（${esc(idx.startDate || '2026-12-24')}）课程 →</button>
        <button type="button" class="ghost-sm" data-view-jump="lab">先体验 408 / 高数机制实验</button>
        <button type="button" class="ghost-sm" data-view-jump="library">查看阅读题库</button>
      </div>
    </section>`;
  }

  function renderBeforePlanBody(resolved, idx) {
    return `<section class="tc-special-card tc-pre-card" data-day-type="before_plan">
      <div class="tc-special-icon" aria-hidden="true">📅</div>
      <h2>尚未进入 82 天一轮主线周期</h2>
      <p class="tc-special-lead">82 天一轮学习主线自 <strong>${esc(idx.startDate || '2026-12-24')}</strong> 起至 <strong>${esc(idx.endDate || '2027-03-15')}</strong> 止，可随时预览任意一天的课表。</p>
      <div class="tc-special-actions">
        <button type="button" class="solid-sm" data-tc-date="${esc(idx.startDate || '2026-12-24')}">跳至第 1 天（${esc(idx.startDate || '2026-12-24')}）→</button>
        <button type="button" class="ghost-sm" data-tc-date="${esc(idx.preLaunchDate || '2026-12-23')}">查看开工前夜（${esc(idx.preLaunchDate || '2026-12-23')}）</button>
      </div>
    </section>`;
  }

  function renderPostPlanBody(resolved, idx) {
    const info = resolved.postPlanInfo || idx.postPlanInfo || {
      title: '一轮总验收后衔接',
      summary: '82 天一轮已收官，保留全部历史作答与 FSRS 词卡进度，转入查漏补缺与下阶段复习。',
      nextStageHints: ['保留全部历史学习记录与 FSRS 进度。', '2024–2027 真题继续封存至 2027-10-01。'],
    };
    const hints = Array.isArray(info.nextStageHints) ? info.nextStageHints : [];
    return `<section class="tc-special-card tc-post-card" data-day-type="post_plan">
      <div class="tc-special-icon" aria-hidden="true">🎓</div>
      <h2>${esc(info.title)}</h2>
      <p class="tc-special-lead">${esc(info.summary)}</p>
      ${hints.length ? `<ul class="tc-post-list">${hints.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
      <div class="tc-special-actions">
        <button type="button" class="solid-sm" data-tc-date="${esc(idx.endDate || '2027-03-15')}">回看第 82 天总验收（${esc(idx.endDate || '2027-03-15')}）</button>
        <button type="button" class="ghost-sm" data-view-jump="mistakes">进入错题本查漏</button>
        <button type="button" class="ghost-sm" data-view-jump="vocab">管理生词队列</button>
      </div>
    </section>`;
  }

  function render() {
    const idx = getValidatedIndex();
    if (!idx.valid) {
      return `<div class="scroll-view"><div class="ana-card">今日课程索引未加载（${esc(idx.error || 'unknown')}）。请刷新页面或重新打开离线单文件版。</div></div>`;
    }
    const resolved = resolveDay(selectedYmd);
    lastRenderedRealToday = resolved.realTodayYmd;
    const day = resolved.day;
    const dayType = day?.dayType || resolved.status;
    const badge = DAY_TYPE_BADGE[dayType] || { label: resolved.status === 'post_plan' ? '一轮后衔接' : '课表预览', cls: 'dt-pre' };

    const previewBanner = !resolved.isToday
      ? `<div class="tc-preview-banner" id="tc-preview-banner" role="status">
           <div>
             <strong>👀 课表预览模式</strong>：正在查看 <b>${esc(resolved.requestedYmd)}</b>（${resolved.isFuture ? '未来课表' : '历史课表'}）· 真实今天仍为 <b>${esc(resolved.realTodayYmd)}</b>，预览不会改变真实今天，也不会自动写入学习记录。
           </div>
           <button type="button" class="solid-sm" data-tc-today="1">回到今天（${esc(resolved.realTodayYmd)}）</button>
         </div>`
      : '';

    const morningMin = Number(resolved.morningVocabMinutes ?? 0);
    const totalNetMin = Number(day?.totalNetMinutes ?? 0);
    const reserveMin = Number(day?.reserveMinutes ?? 0);
    const dayIndexLabel = day && Number(day.dayIndex) > 0
      ? `第 ${day.dayIndex} / ${idx.days.length} 天`
      : (resolved.status === 'pre_launch' ? '第 0 天 · 开工前夜' : (resolved.status === 'post_plan' ? '一轮已完成 · 衔接期' : '计划外日期'));

    const allLessons = Array.isArray(day?.lessons) ? day.lessons : [];
    const filteredLessons = subjectFilter === 'ALL'
      ? allLessons
      : allLessons.filter(l => l.subject === subjectFilter);

    const subjCounts = {
      ALL: allLessons.length,
      math1: allLessons.filter(l => l.subject === 'math1').length,
      cs408: allLessons.filter(l => l.subject === 'cs408').length,
      english1: allLessons.filter(l => l.subject === 'english1').length,
    };

    const morningVocabUri = root.SyncModel?.buildVocabDeepLink
      ? root.SyncModel.buildVocabDeepLink({ date: resolved.requestedYmd, mode: 'morning' })
      : `cet6cards://today?date=${encodeURIComponent(resolved.requestedYmd)}&mode=morning`;

    let bodyHtml = '';
    if (resolved.status === 'pre_launch') {
      bodyHtml = renderPreLaunchBody(resolved, idx);
    } else if (resolved.status === 'before_plan') {
      bodyHtml = renderBeforePlanBody(resolved, idx);
    } else if (resolved.status === 'post_plan') {
      bodyHtml = renderPostPlanBody(resolved, idx);
    } else if (resolved.isRestDay) {
      bodyHtml = renderRestBody(resolved);
    } else {
      const filterBar = allLessons.length > 0
        ? `<div class="tc-filter-bar">
             <div class="chip-group" role="tablist" aria-label="按科目筛选今日任务">
               ${[
                 ['ALL', `全部 (${subjCounts.ALL})`],
                 ['math1', `数学一 (${subjCounts.math1})`],
                 ['cs408', `408 (${subjCounts.cs408})`],
                 ['english1', `英语一 (${subjCounts.english1})`],
               ].map(([k, lbl]) => `<button type="button" class="filter-chip ${subjectFilter === k ? 'active' : ''}" data-tc-subj="${k}">${lbl}</button>`).join('')}
             </div>
             ${morningMin > 0 ? `<button type="button" class="ghost-sm tc-morning-btn" data-tc-open-uri="${esc(morningVocabUri)}" data-tc-uri-kind="vocab">☀ 早词 ${morningMin} 分钟另计 · 打开词卡</button>` : ''}
           </div>`
        : '';

      const lessonsHtml = filteredLessons.length
        ? `<div class="tc-lesson-list">${filteredLessons.map((l, i) => renderLessonCard(l, i, resolved)).join('')}</div>`
        : `<div class="ana-card tc-empty-subj">当前科目筛选下今天没有安排任务（今日共 ${allLessons.length} 项任务，可切回「全部」查看）。</div>`;

      const postJumpHtml = resolved.isFinalCheckDay
        ? `<div class="tc-final-foot">
             <span>🎉 完成第 82 天一轮总验收后，3 月 16 日起将无缝转入下半月查漏与 4 月衔接，全部历史数据与 FSRS 进度自动保留。</span>
             <button type="button" class="ghost-sm" data-tc-date="${esc(idx.postPlanAnchor || '2027-03-16')}">预览 3 月 16 日后衔接 →</button>
           </div>`
        : '';

      bodyHtml = `${filterBar}${lessonsHtml}${postJumpHtml}`;
    }

    return `<div class="scroll-view tc-wrap" id="today-course-root" data-requested-date="${esc(resolved.requestedYmd)}" data-real-today="${esc(resolved.realTodayYmd)}" data-day-status="${esc(resolved.status)}" data-day-type="${esc(dayType)}">
      ${previewBanner}

      <section class="tc-hero">
        <div class="tc-hero-top">
          <div class="tc-hero-title-group">
            <div class="tc-meta-row">
              <span class="tc-day-pill">${esc(dayIndexLabel)}</span>
              <span class="tc-type-badge ${badge.cls}">${esc(badge.label)}</span>
              ${day?.scheduleOverride?.active ? `<span class="tc-type-badge dt-finals">${esc(day.scheduleOverride.label || '临时时间调整')}</span>` : ''}
              ${day?.phaseLabel ? `<span class="tc-phase-text">${esc(day.phaseLabel)}</span>` : ''}
            </div>
            <h2 class="tc-date-heading">${esc(formatZhDate(resolved.requestedYmd))}</h2>
            ${day?.coreGoal ? `<p class="tc-core-goal">${esc(day.coreGoal)}</p>` : ''}
            ${Array.isArray(day?.windows) && day.windows.length && !resolved.isRestDay ? `<p class="tc-special-inline">🕒 建议时段：${esc(day.windows.join(' / '))}</p>` : ''}
            ${day?.specialNote && !resolved.isRestDay ? `<p class="tc-special-inline">📌 ${esc(day.specialNote)}</p>` : ''}
          </div>

          <div class="tc-nav-box">
            <div class="tc-nav-row">
              <button type="button" class="ghost-sm" id="tc-btn-prev" data-tc-date="${esc(resolved.prevDate || shiftYmd(resolved.requestedYmd, -1))}">◀ 前一天</button>
              <button type="button" class="${resolved.isToday ? 'solid-sm' : 'ghost-sm'}" id="tc-btn-today" data-tc-today="1">今天</button>
              <button type="button" class="ghost-sm" id="tc-btn-next" data-tc-date="${esc(resolved.nextDate || shiftYmd(resolved.requestedYmd, 1))}">后一天 ▶</button>
            </div>
            <label class="tc-picker-row">
              <span>切换日期</span>
              <input type="date" id="today-date-picker" value="${esc(resolved.requestedYmd)}" min="2026-12-20" max="2027-04-30" aria-label="选择课表日期">
            </label>
          </div>
        </div>

        <div class="tc-stats-bar">
          <div class="tc-stat"><span>正课预算</span><b>${totalNetMin} 分钟</b></div>
          <div class="tc-stat"><span>机动缓冲</span><b>${reserveMin} 分钟</b></div>
          <div class="tc-stat"><span>早词安排</span><b>${morningMin > 0 ? `${morningMin} 分钟（另计）` : '0 分钟（休整）'}</b></div>
          <div class="tc-stat"><span>任务数</span><b>${allLessons.length} 项</b></div>
          <div class="tc-stat"><span>时区基准</span><b>北京时间 UTC+8</b></div>
        </div>

        ${renderWeekStrip(resolved, idx)}
      </section>

      ${bodyHtml}
    </div>`;
  }

  function handleClick(e) {
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return false;

    const todayBtn = target.closest('[data-tc-today]');
    if (todayBtn) {
      setSelectedDate(null);
      root.ReadingBridge?.rerender?.();
      return true;
    }

    const dateBtn = target.closest('[data-tc-date]');
    if (dateBtn && !dateBtn.hasAttribute('data-tc-open-read') && !dateBtn.hasAttribute('data-tc-open-lab')) {
      const ymd = dateBtn.dataset.tcDate;
      if (ymd) {
        setSelectedDate(ymd);
        root.ReadingBridge?.rerender?.();
      }
      return true;
    }

    const subjBtn = target.closest('[data-tc-subj]');
    if (subjBtn) {
      subjectFilter = subjBtn.dataset.tcSubj || 'ALL';
      root.ReadingBridge?.rerenderKeepScroll?.();
      return true;
    }

    const hintBtn = target.closest('[data-tc-hint-lid]');
    if (hintBtn) {
      const lid = hintBtn.dataset.tcHintLid;
      const lvl = Number(hintBtn.dataset.tcHintLvl || 1);
      const cur = revealedHintLevel[lid] || 0;
      revealedHintLevel[lid] = (lvl === cur) ? Math.max(0, cur - 1) : Math.max(cur, lvl);
      root.ReadingBridge?.rerenderKeepScroll?.();
      return true;
    }

    const hintReset = target.closest('[data-tc-hint-reset]');
    if (hintReset) {
      delete revealedHintLevel[hintReset.dataset.tcHintReset];
      root.ReadingBridge?.rerenderKeepScroll?.();
      return true;
    }

    const readBtn = target.closest('[data-tc-open-read]');
    if (readBtn) {
      const passageId = readBtn.dataset.tcOpenRead;
      const stage = readBtn.dataset.tcReadStage || 'first_attempt';
      const mode = readBtn.dataset.tcReadMode || 'independent_test';
      const date = readBtn.dataset.tcDate || getSelectedDate();
      root.ReadingBridge?.openReadingDeepLink?.({ passageId, stage, mode, date });
      return true;
    }

    const labBtn = target.closest('[data-tc-open-lab]');
    if (labBtn) {
      const labId = labBtn.dataset.tcOpenLab;
      const date = labBtn.dataset.tcDate || getSelectedDate();
      root.ReadingBridge?.openLab?.(labId, date);
      return true;
    }

    const uriBtn = target.closest('[data-tc-open-uri]');
    if (uriBtn) {
      const uri = uriBtn.dataset.tcOpenUri;
      const kind = uriBtn.dataset.tcUriKind || '';
      const fallback = kind === 'studynote'
        ? '如未自动打开 StudyNote，请先在平板安装 StudyNote APK，或在「学情与同步」下载最新版'
        : '如未自动打开词卡 App，可先在「生词队列」查看词条，或在「学情与同步」安装最新词卡 APK';
      root.ReadingBridge?.openExternalAppUri?.(uri, fallback);
      return true;
    }

    return false;
  }

  function handleChange(e) {
    const target = e.target;
    if (target && target.id === 'today-date-picker' && target.value) {
      setSelectedDate(target.value);
      root.ReadingBridge?.rerender?.();
      return true;
    }
    return false;
  }

  function checkMidnightRollover() {
    const nowYmd = getShanghaiDate(getNowMs()).ymd;
    if (lastRenderedRealToday && nowYmd !== lastRenderedRealToday) {
      if (selectedYmd === lastRenderedRealToday) selectedYmd = null;
      lastRenderedRealToday = nowYmd;
      return true;
    }
    return false;
  }

  root.TodayCourseView = {
    checkMidnightRollover,
    render,
    handleClick,
    handleChange,
    resolveDay,
    setSelectedDate,
    getSelectedDate,
    setClockNowForTest,
    getNowMs,
    getShanghaiDate,
    getValidatedIndex,
  };
})(typeof window !== 'undefined' ? window : globalThis);
