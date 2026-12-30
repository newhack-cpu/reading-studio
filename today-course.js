'use strict';

// 3-Subject Adaptive Study Home & Left Timeline Rail for Reading Studio PWA v25.0.
// Powered by shared StudyHubModel (Asia/Shanghai UTC+8 clock decoupled from 04:00 FSRS day).
// Privacy-strict: NEVER bundles private schedules, itineraries, course names, tokens, or handwriting.
(function (root) {
  const SUBJECT_META = {
    math1: { label: '数学一', cls: 'subj-math1', icon: '∫' },
    cs408: { label: '408', cls: 'subj-cs408', icon: '⚙' },
    english1: { label: '英语一', cls: 'subj-english1', icon: '文' },
    vocab: { label: '背词', cls: 'subj-vocab', icon: '词' },
    finals_crawler: { label: '期末 A', cls: 'subj-finals_crawler', icon: '期' },
    finals_datamining: { label: '期末 B', cls: 'subj-finals_datamining', icon: '期' },
    life: { label: '作息与机动', cls: 'subj-life', icon: '休' },
  };

  const DAY_TYPE_BADGE = {
    teaching: { label: '正课推进', cls: 'dt-teaching' },
    test: { label: '累计检测日', cls: 'dt-test' },
    rest: { label: '春节休整日', cls: 'dt-rest' },
    finals: { label: '期末复习日', cls: 'dt-finals' },
    final_check: { label: '一轮总验收', cls: 'dt-final' },
    pre_launch: { label: '正式开工前夜', cls: 'dt-pre' },
  };

  const WEEKDAYS_SHORT = ['一', '二', '三', '四', '五', '六', '日'];

  let clockOverrideMs = null; // null => real Date.now()
  let selectedYmd = null;     // null => track real Beijing today live
  let hubSubView = 'today';   // today | tomorrow | week | due
  let subjectFilter = 'ALL';  // ALL | math1 | cs408 | english1 | finals
  let includeLife = true;
  let selectedTaskId = null;
  let activeClosedBookTaskId = null;
  const dismissedClosedBookTaskIds = new Set();
  let lastRenderedRealToday = '';
  let liveClockTimer = null;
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
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      clockOverrideMs = val;
    } else if (typeof val === 'string') {
      const s = val.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        clockOverrideMs = Date.parse(`${s}T09:00:00+08:00`);
      } else {
        const parsed = Date.parse(s);
        if (Number.isFinite(parsed)) {
          clockOverrideMs = parsed;
        }
      }
    }
    root.ReadingBridge?.applyClosedBookLockdown?.();
    return getNowMs();
  }

  function getClock(ms = getNowMs()) {
    if (root.StudyHubModel && typeof root.StudyHubModel.getBeijingClock === 'function') {
      return root.StudyHubModel.getBeijingClock(ms);
    }
    const d = new Date((Number.isFinite(ms) ? ms : Date.now()) + 8 * 3_600_000);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    const hour = d.getUTCHours();
    const minute = d.getUTCMinutes();
    const weekdayIndex = d.getUTCDay();
    const labels = ['日', '一', '二', '三', '四', '五', '六'];
    return {
      nowMs: ms,
      ymd: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      year, month, day, hour, minute,
      minutesOfDay: hour * 60 + minute,
      hm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      weekdayIndex,
      weekdayLabel: `周${labels[weekdayIndex]}`,
      fsrsDayOrdinal: Math.floor((ms + 4 * 3_600_000) / 86_400_000),
    };
  }

  function getShanghaiDate(ms = getNowMs()) {
    return getClock(ms);
  }

  function getSyncModel() {
    if (typeof SyncModel !== 'undefined') return SyncModel;
    return root.SyncModel || null;
  }

  function shiftYmd(ymd, delta) {
    if (root.StudyHubModel?.shiftYmd) return root.StudyHubModel.shiftYmd(ymd, delta);
    const sm = getSyncModel();
    if (sm?.shiftYmd) return sm.shiftYmd(ymd, delta);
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

  function getActiveCourseIndexInfo() {
    const sm = getSyncModel();
    const priv = root.ReadingBridge?.getPrivateCourseIndex?.() || null;
    if(root.WinterPrivateIndex&&root.Morning){
      const picked=root.Morning.prefer(priv?.index||null,sm);
      if(picked?.valid)return {index:picked,rawMeta:{visibility:'private',offlineCached:true,planVersion:picked.planVersion}};
    }
    if (priv && priv.index) {
      const validated = sm?.validateCourseIndex
        ? sm.validateCourseIndex(priv.index)
        : (Array.isArray(priv.index.days) ? { ...priv.index, valid: true } : priv.index);
      if (validated && validated.valid) {
        return { index: validated, rawMeta: priv.meta || { visibility: 'private', offlineCached: true } };
      }
    }
    const pubRaw = root.COURSE_INDEX_PUBLIC || null;
    if (pubRaw) {
      const validated = sm?.validateCourseIndex
        ? sm.validateCourseIndex(pubRaw)
        : (Array.isArray(pubRaw.days) ? { ...pubRaw, valid: true } : pubRaw);
      const syncMeta = root.ReadingBridge?.getPrivateIndexMeta?.() || null;
      return {
        index: validated,
        rawMeta: syncMeta || { visibility: 'public', offlineCached: false },
      };
    }
    return { index: { valid: false, error: 'missing_index' }, rawMeta: { visibility: 'unknown' } };
  }

  function getValidatedIndex() {
    return getActiveCourseIndexInfo().index;
  }

  function getTaskProgressMap() {
    return root.ReadingBridge?.state?.studyHub?.taskProgress || {};
  }

  function getTaskEventsList() {
    return root.ReadingBridge?.state?.studyHub?.taskEvents || [];
  }

  function getSelectedDate() {
    if (hubSubView === 'tomorrow') {
      return shiftYmd(getClock(getNowMs()).ymd, 1);
    }
    return selectedYmd || getClock(getNowMs()).ymd;
  }

  function setSelectedDate(ymd, opts = {}) {
    const realToday = getClock(getNowMs()).ymd;
    if (!ymd || ymd === realToday) {
      selectedYmd = null;
      if (!opts.keepSubView) hubSubView = 'today';
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
      selectedYmd = ymd;
      if (!opts.keepSubView) {
        hubSubView = ymd === shiftYmd(realToday, 1) ? 'tomorrow' : 'today';
      }
    }
    selectedTaskId = null;
  }

  function buildTimeline(targetYmd = null) {
    const { index, rawMeta } = getActiveCourseIndexInfo();
    const now = getNowMs();
    const reqYmd = (typeof targetYmd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(targetYmd))
      ? targetYmd
      : getSelectedDate();
    if (root.StudyHubModel && typeof root.StudyHubModel.buildDayTimeline === 'function') {
      return root.StudyHubModel.buildDayTimeline(index, reqYmd, { realNowMs: now, syncMeta: rawMeta });
    }
    return {
      status: 'invalid_index',
      requestedYmd: reqYmd,
      realTodayYmd: getClock(now).ymd,
      isToday: reqYmd === getClock(now).ymd,
      isPast: false,
      isFuture: false,
      prevDate: shiftYmd(reqYmd, -1),
      nextDate: shiftYmd(reqYmd, 1),
      weekDates: [],
      day: null,
      dayType: 'invalid',
      isRestDay: false,
      isFinalsDay: false,
      isFinalCheckDay: false,
      source: 'invalid',
      items: [],
      testSummary: { hasTest: false, totalMinutes: 0, subjects: [], bySubject: { math1: 0, cs408: 0, english1: 0 }, items: [] },
      finalsSummary: { count: 0, totalMinutes: 0, hasExamToday: false, examNames: [], items: [] },
      dayScheduleMeta: null,
      syncMeta: { planVersion: '未知', visibility: 'unknown', lastSyncedAt: 0, lastSyncedLabel: '未知', offlineCached: false, status: 'unknown', statusLabel: '未知', canRetry: true, isUnknown: true },
    };
  }

  function resolveDay(targetYmd = null) {
    return buildTimeline(targetYmd);
  }

  function getNowNext(timeline = null) {
    const tl = timeline || buildTimeline();
    const now = getNowMs();
    const progress = getTaskProgressMap();
    if (root.StudyHubModel?.computeNowNext) {
      return root.StudyHubModel.computeNowNext(tl, now, progress);
    }
    return {
      clock: getClock(now),
      currentItem: null,
      nextItem: tl.items?.[0] || null,
      nextAnyItem: tl.items?.[0] || null,
      restOrMealCalmMode: Boolean(tl.isRestDay),
      calmMessage: tl.isRestDay ? '休整日，安心休息。' : '',
      primaryCta: { action: 'view_next', label: '查看安排', targetTaskId: null, item: null },
      closedBookActive: false,
      activeClosedBookTask: null,
      remainingStudyCount: 0,
      completedStudyCount: 0,
      totalStudyCount: 0,
    };
  }

  function findTaskById(taskId, timeline = null) {
    if (!taskId) return null;
    const tl = timeline || buildTimeline();
    return (tl.items || []).find(it => it && it.taskId === taskId) || null;
  }

  function getSelectedTask(timeline = null) {
    const tl = timeline || buildTimeline();
    if (selectedTaskId) {
      const hit = findTaskById(selectedTaskId, tl);
      if (hit) return hit;
    }
    const nn = getNowNext(tl);
    return nn.currentItem || nn.nextItem || (tl.items || [])[0] || null;
  }

  function isClosedBookTaskCompleted(taskId) {
    if (!taskId) return false;
    const st = getTaskProgressMap()[taskId]?.status || 'planned';
    return st === 'submitted' || st === 'independent_pass';
  }

  function getScheduledClosedBookTask() {
    const realTodayYmd = getClock(getNowMs()).ymd;
    const realTl = buildTimeline(realTodayYmd);
    const nn = getNowNext(realTl);
    if (!nn || !nn.closedBookActive || !nn.activeClosedBookTask) return null;
    const task = nn.activeClosedBookTask;
    if (!task.taskId) return null;
    if (isClosedBookTaskCompleted(task.taskId)) return null;
    if (dismissedClosedBookTaskIds.has(task.taskId)) return null;
    return task;
  }

  function getActiveClosedBookTask() {
    if (activeClosedBookTaskId) {
      if (isClosedBookTaskCompleted(activeClosedBookTaskId)) {
        activeClosedBookTaskId = null;
      } else {
        const tl = buildTimeline();
        return findTaskById(activeClosedBookTaskId, tl) || { taskId: activeClosedBookTaskId, closedBook: true, title: '闭卷检测任务' };
      }
    }
    return getScheduledClosedBookTask();
  }

  function isClosedBookLocked() {
    return Boolean(getActiveClosedBookTask());
  }

  function enterClosedBookTask(taskId) {
    if (taskId) dismissedClosedBookTaskIds.delete(taskId);
    activeClosedBookTaskId = taskId || null;
    root.ReadingBridge?.applyClosedBookLockdown?.();
  }

  function exitClosedBookTask(taskId = null) {
    const cur = getActiveClosedBookTask();
    if (taskId) dismissedClosedBookTaskIds.add(taskId);
    if (cur && cur.taskId) dismissedClosedBookTaskIds.add(cur.taskId);
    if (activeClosedBookTaskId) dismissedClosedBookTaskIds.add(activeClosedBookTaskId);
    activeClosedBookTaskId = null;
    root.ReadingBridge?.applyClosedBookLockdown?.();
  }

  function getPassageStatus(passageId) {
    const st = root.ReadingBridge?.state;
    const attempts = (st?.reading?.attempts || []).filter(a => a && a.passageId === passageId);
    if (!attempts.length) return { attempted: false, count: 0, latest: null };
    const sorted = [...attempts].sort((a, b) => Number(b.submittedAt || 0) - Number(a.submittedAt || 0));
    return { attempted: true, count: sorted.length, latest: sorted[0] };
  }

  function getVocabDueInfo() {
    const st = root.ReadingBridge?.state;
    const now = getNowMs();
    const cards = Object.values(st?.vocab?.cards || {});
    const dueReviews = cards.filter(c => c && c.phase !== 'queued' && c.phase !== 'known' && Number(c.due || 0) <= now).length;
    const vq = Object.values(st?.vocab?.verifyQueue || {});
    const todayYmd = getClock(now).ymd;
    const verifyDue = vq.filter(v => v && (v.status === 'pending' || v.status === 'due') && (!v.dueDateYmd || v.dueDateYmd <= todayYmd)).length;
    return { dueReviews, verifyDue, newPlanned: 0 };
  }

  function isLifeItem(item) {
    const calmKinds = root.StudyHubModel?.CALM_KINDS || ['meal', 'rest', 'transit', 'prep', 'exam_prep'];
    return Boolean(item && (calmKinds.includes(item.kind) || item.subject === 'life'));
  }

  function statusMetaFor(status) {
    const map = root.StudyHubModel?.TASK_STATUS_META || {};
    return map[status] || { label: '计划', tone: 'neutral', terminal: false };
  }

  function formatTestSummaryLabel(testSummary) {
    if (!testSummary || !testSummary.hasTest) return '无闭卷检测';
    const parts = [];
    if (testSummary.bySubject?.math1 > 0) parts.push(`数学 ${testSummary.bySubject.math1}m`);
    if (testSummary.bySubject?.cs408 > 0) parts.push(`408 ${testSummary.bySubject.cs408}m`);
    if (testSummary.bySubject?.english1 > 0) parts.push(`英语 ${testSummary.bySubject.english1}m`);
    return parts.length ? `${parts.join(' + ')}（共 ${testSummary.totalMinutes}m）` : `检测 ${testSummary.totalMinutes} 分钟`;
  }

  function renderSyncStatusCard(syncMeta, compact = false) {
    const unsynced = Boolean(root.ReadingBridge?.hasUnsyncedChanges?.());
    const syncing = Boolean(root.ReadingBridge?.isSyncing?.());
    const configured = Boolean(root.ReadingBridge?.isSyncConfigured?.());
    const cardCls = unsynced ? 'is-dirty' : (syncMeta.isUnknown ? 'is-unknown' : '');
    const badgeCls = syncing ? '' : (unsynced ? 'dirty' : (syncMeta.isUnknown ? 'unknown' : ''));
    const badgeText = syncing
      ? '同步中…'
      : (unsynced ? '● 本机待同步' : (syncMeta.status === 'synced' ? '✓ 私有课表已同步' : (syncMeta.offlineCached ? '📦 离线缓存' : '未知')));

    if (compact) {
      return `<section class="rail-sync-card ${cardCls}" id="rail-sync-card" data-sync-status="${esc(syncMeta.status)}" data-unsynced="${unsynced ? '1' : '0'}">
        <div class="rail-sync-top">
          <span class="rail-sync-badge ${badgeCls}">${esc(badgeText)}</span>
          <span style="color:var(--muted);font-weight:700">${esc(syncMeta.planVersion || '未知')}</span>
        </div>
        <div class="rail-sync-meta">
          ${esc(syncMeta.statusLabel)} · 上次同步：<b>${esc(syncMeta.lastSyncedLabel || '未知')}</b>${syncMeta.offlineCached ? ' · 离线缓存就绪' : ''}
        </div>
        <div class="rail-sync-acts">
          <button type="button" class="${unsynced ? 'solid-sm' : 'ghost-sm'}" data-tc-sync-now="1" ${syncing ? 'disabled' : ''}>${unsynced ? '☁️ 立即同步' : '☁️ 手动同步'}</button>
          <button type="button" class="ghost-sm" data-tc-pull-index="1" ${syncing ? 'disabled' : ''}>🔄 ${syncMeta.status === 'error' ? '重试课表' : '更新课表'}</button>
          ${!configured ? '<button type="button" class="ghost-sm" data-view-jump="analytics">⚙️ 配同步</button>' : ''}
        </div>
      </section>`;
    }

    return `<section class="tc-hub-sync-bar ${unsynced ? 'is-dirty' : ''}" id="tc-hub-sync-bar" data-sync-status="${esc(syncMeta.status)}" data-unsynced="${unsynced ? '1' : '0'}">
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0">
        <span class="rail-sync-badge ${badgeCls}">${esc(badgeText)}</span>
        <span>版本：<b>${esc(syncMeta.planVersion || '未知')}</b></span>
        <span>上次同步：<b>${esc(syncMeta.lastSyncedLabel || '未知')}</b></span>
        <span style="color:var(--muted)">${esc(syncMeta.statusLabel)}${syncMeta.offlineCached ? ' · 已离线缓存' : ''}</span>
      </div>
      <div class="tc-btn-group">
        <button type="button" class="${unsynced ? 'solid-sm' : 'ghost-sm'}" data-tc-sync-now="1" ${syncing ? 'disabled' : ''}>${unsynced ? '☁️ 手动同步（推送改动）' : '☁️ 手动双向同步'}</button>
        <button type="button" class="ghost-sm" data-tc-pull-index="1" ${syncing ? 'disabled' : ''}>🔄 ${syncMeta.status === 'error' ? '重试同步课表' : '拉取私有课表'}</button>
        ${!configured ? '<button type="button" class="ghost-sm" data-view-jump="analytics">⚙️ 配置 GitHub PAT</button>' : ''}
      </div>
    </section>`;
  }

  function renderSourceHint(item) {
    if (!item) return '';
    const parts = [];
    if (item.inboxRef?.code) parts.push(`待做题册 ${item.inboxRef.code}`);
    else if (item.gradedRef?.code) parts.push(`AI 批改 ${item.gradedRef.code}`);
    else if (item.sourceCourseDate && item.sourceCourseDate !== item.execDate) parts.push(`原课包 ${item.sourceCourseDate}`);
    if (item.targetPages?.label) parts.push(item.targetPages.label);
    if (item.segmentTotal > 1) parts.push(`第 ${item.segmentIndex}/${item.segmentTotal} 段`);
    return parts.join(' · ');
  }

  // ---- LEFT COLLAPSIBLE TODAY TIMELINE RAIL ----
  function renderLeftRail() {
    const tl = buildTimeline();
    const nn = getNowNext(tl);
    const progress = getTaskProgressMap();
    const clock = nn.clock;

    const clockEl = document.getElementById('rail-bj-clock');
    if (clockEl) clockEl.textContent = clock.hm;
    const dateEl = document.getElementById('rail-bj-date');
    if (dateEl) dateEl.textContent = `${clock.month}/${clock.day} ${clock.weekdayLabel} · UTC+8`;

    const allItems = Array.isArray(tl.items) ? tl.items : [];
    const filtered = root.StudyHubModel?.filterItems
      ? root.StudyHubModel.filterItems(allItems, { subject: subjectFilter, includeLife }, progress)
      : allItems;

    const nowCardCls = nn.restOrMealCalmMode ? 'is-calm' : (nn.closedBookActive ? 'is-closed' : '');
    const nowKicker = nn.restOrMealCalmMode
      ? '🌿 休整 / 用餐 / 途中平静提示'
      : (nn.closedBookActive ? '🔒 当前闭卷检测时段' : (nn.currentItem ? '▶ 当前时段' : '⏭ 下一项安排'));
    const focusItem = nn.restOrMealCalmMode
      ? (nn.nextItem || nn.currentItem)
      : (nn.currentItem || nn.nextItem || allItems[0] || null);
    const nowTitle = nn.restOrMealCalmMode
      ? (nn.nextItem ? `下一项：${nn.nextItem.startTime} ${nn.nextItem.title}` : '当前无需急赶任务')
      : (focusItem ? `${focusItem.startTime ? `${focusItem.startTime}–${focusItem.endTime} ` : ''}${focusItem.title}` : '今日暂无待排任务');
    const nowSub = nn.restOrMealCalmMode
      ? nn.calmMessage
      : (focusItem ? (renderSourceHint(focusItem) || focusItem.stopCondition || `共 ${nn.totalStudyCount} 项学习任务，已完成 ${nn.completedStudyCount} 项`) : '');

    const nowHtml = `<section class="rail-now-card ${nowCardCls}" id="rail-now-card" data-calm-mode="${nn.restOrMealCalmMode ? '1' : '0'}">
      <div class="rail-now-kicker">
        <span>${esc(nowKicker)}</span>
        <span>${nn.completedStudyCount}/${nn.totalStudyCount} 通过</span>
      </div>
      <div class="rail-now-title">${esc(nowTitle)}</div>
      ${nowSub ? `<div class="rail-now-sub">${esc(nowSub)}</div>` : ''}
      <div class="rail-now-actions">
        ${nn.primaryCta?.item ? `<button type="button" class="solid-sm" data-tc-launch-task="${esc(nn.primaryCta.item.taskId)}">${root.Coach20?.taught?.(nn.primaryCta.item.taskId)?'先听老师讲':esc(nn.primaryCta.label)}</button>` : ''}
        ${!(nn.closedBookActive || isClosedBookLocked()) ? '<button type="button" class="ghost-sm" data-closed-book-hide="1" data-view-jump="fastvocab">⚡ 速刷词卡</button>' : `<button type="button" class="danger-sm" data-tc-exit-closed="${esc(getActiveClosedBookTask()?.taskId || '1')}">🔓 解除闭卷锁定</button>`}
      </div>
    </section>`;

    const modeTabsHtml = `<div class="rail-mode-tabs" role="tablist" aria-label="时间范围切换">
      <button type="button" class="rail-mode-btn ${hubSubView === 'today' && tl.isToday ? 'active' : ''}" data-tc-subview="today">今天</button>
      <button type="button" class="rail-mode-btn ${hubSubView === 'tomorrow' ? 'active' : ''}" data-tc-subview="tomorrow">明天</button>
      <button type="button" class="rail-mode-btn ${hubSubView === 'week' ? 'active' : ''}" data-tc-subview="week">本周</button>
      <button type="button" class="rail-mode-btn ${hubSubView === 'due' ? 'active' : ''}" data-tc-subview="due">到期</button>
    </div>`;

    const dateRowHtml = `<div class="rail-date-row">
      <button type="button" class="ghost-sm" data-tc-date="${esc(tl.prevDate || shiftYmd(tl.requestedYmd, -1))}" title="前一天">◀</button>
      <input type="date" id="rail-date-picker" value="${esc(tl.requestedYmd)}"  aria-label="侧栏切换日期">
      <button type="button" class="ghost-sm" data-tc-date="${esc(tl.nextDate || shiftYmd(tl.requestedYmd, 1))}" title="后一天">▶</button>
      ${!tl.isToday ? `<button type="button" class="solid-sm" data-tc-today="1">今</button>` : ''}
    </div>`;

    const subjRowHtml = `<div class="rail-subj-row">
      ${[
        ['ALL', '全科'],
        ['math1', '数学'],
        ['cs408', '408'],
        ['english1', '英语'],
        ['finals', '期末'],
      ].map(([k, lbl]) => `<button type="button" class="rail-subj-chip ${subjectFilter === k ? 'active' : ''}" data-tc-subj="${k}">${lbl}</button>`).join('')}
      <button type="button" class="rail-subj-chip ${includeLife ? 'active' : ''}" data-tc-toggle-life="1">${includeLife ? '含作息' : '仅学习'}</button>
    </div>`;

    const listHtml = filtered.length
      ? `<div class="rail-timeline" id="rail-timeline-list" data-item-count="${filtered.length}">
          ${filtered.map(it => {
            const st = progress[it.taskId]?.status || 'planned';
            const sm = statusMetaFor(st);
            const isNow = nn.currentItem && nn.currentItem.taskId === it.taskId;
            const isSel = selectedTaskId === it.taskId;
            const life = isLifeItem(it);
            const srcHint = renderSourceHint(it);
            return `<button type="button" class="rail-item ${life ? 'kind-life' : `subj-${esc(it.subject)}`} ${it.closedBook ? 'is-closed' : ''} ${isNow ? 'is-now' : ''} ${isSel ? 'selected' : ''}" data-tc-select-task="${esc(it.taskId)}">
              <div class="rail-item-top">
                <span class="rail-item-time">${esc(it.startTime && it.endTime ? `${it.startTime}–${it.endTime}` : `${it.durationMin || 0}m`)}</span>
                <span style="display:inline-flex;gap:4px;align-items:center">
                  ${it.closedBook ? '<span class="rail-status-pill" style="background:var(--red-soft);color:var(--red);border-color:transparent">🔒 闭卷</span>' : ''}
                  ${!life ? `<span class="rail-status-pill tone-${esc(sm.tone)}">${esc(sm.label)}</span>` : '<span class="rail-status-pill">作息</span>'}
                </span>
              </div>
              <div class="rail-item-title">${esc(it.title)}</div>
              <div class="rail-item-meta">
                <span>${esc(it.subjectLabel || SUBJECT_META[it.subject]?.label || '')}</span>
                ${it.durationMin ? `<span>· ${it.durationMin}m</span>` : ''}
                ${srcHint ? `<span>· ${esc(srcHint)}</span>` : ''}
              </div>
            </button>`;
          }).join('')}
        </div>`
      : '<div style="font-size:12px;color:var(--muted);padding:10px;text-align:center">当前筛选下该日无匹配项，可切回「全科」。</div>';

    return `${renderSyncStatusCard(tl.syncMeta, true)}${nowHtml}${modeTabsHtml}${dateRowHtml}${subjRowHtml}${listHtml}`;
  }

  function renderTimelineItemCard(item, idxNum, tl, nn, progress) {
    const subj = SUBJECT_META[item.subject] || { label: item.subjectLabel || '任务', cls: 'subj-other', icon: '•' };
    const life = isLifeItem(item);
    const isNow = nn.currentItem && nn.currentItem.taskId === item.taskId;
    const isSel = selectedTaskId === item.taskId;
    const curStatus = progress[item.taskId]?.status || 'planned';
    const sm = statusMetaFor(curStatus);
    const action = root.StudyHubModel?.resolveTaskAction
      ? root.StudyHubModel.resolveTaskAction(item, { platform: 'tablet' })
      : { routeType: 'none', uri: '', supportsDirectPageJump: false, buttonLabel: '查看', manualSteps: '', copyLocator: '', inkNotice: '', labId: null, passageId: null, stage: null, closedBookLockdown: Boolean(item.closedBook), platformHint: '' };
    const closedBook = Boolean(item.closedBook || action.closedBookLockdown);
    const srcHint = renderSourceHint(item);

    const actionBtns = [];
    if (!life) {
      if(item.kind==='vocab'&&item.title.includes('晨读')&&root.Morning){
        if(tl.isToday)actionBtns.push('<button type="button" class="solid-sm" data-mr="open">进入晨读</button>');
      }else if (action.routeType === 'vocab_app') {
        actionBtns.push(`<button type="button" class="solid-sm" data-tc-open-fastvocab="${esc(item.taskId)}">⚡ 全屏速刷词卡（本页）</button>`);
        if (action.uri) {
          actionBtns.push(`<button type="button" class="ghost-sm" data-tc-open-uri="${esc(action.uri)}" data-tc-uri-kind="vocab">📘 跳转词卡 App</button>`);
        }
      } else if (action.routeType === 'reading_studio' && action.passageId) {
        const ps = getPassageStatus(action.passageId);
        const effStage = (!ps.attempted && action.stage !== 'first_attempt') ? 'first_attempt' : (action.stage || 'first_attempt');
        const effMode = (closedBook || effStage === 'first_attempt') ? 'independent_test' : 'study';
        actionBtns.push(
          `<button type="button" class="solid-sm" data-tc-open-read="${esc(action.passageId)}" data-tc-read-stage="${esc(effStage)}" data-tc-read-mode="${esc(effMode)}" data-tc-date="${esc(tl.requestedYmd)}" data-tc-task-id="${esc(item.taskId)}" data-tc-closed="${closedBook ? '1' : '0'}">${esc(ps.attempted ? '📖 进入精读复盘' : action.buttonLabel)}</button>`
        );
      } else if (action.routeType.startsWith('studynote')) {
        actionBtns.push(
          `<button type="button" class="solid-sm" data-tc-open-uri="${esc(action.uri)}" data-tc-uri-kind="studynote" data-tc-task-id="${esc(item.taskId)}" data-tc-closed="${closedBook ? '1' : '0'}">✍️ ${esc(action.buttonLabel)}</button>`
        );
        if (action.copyLocator) {
          actionBtns.push(`<button type="button" class="ghost-sm" data-tc-copy-locator="${esc(action.copyLocator)}">📋 复制定位</button>`);
        }
        actionBtns.push(`<button type="button" class="ghost-sm" data-tc-open-sn-drawer="${esc(item.taskId)}">🧭 分屏与回跳指引</button>`);
      }

      if (action.labId && !closedBook) {
        const labMeta = root.CS408Lab?.LAB_BY_ID?.[action.labId] || root.CS408Lab?.getLabMeta?.(action.labId);
        actionBtns.push(
          `<button type="button" class="solid-sm tc-btn-lab" data-closed-book-hide="1" data-tc-open-lab="${esc(action.labId)}" data-tc-date="${esc(tl.requestedYmd)}">🧪 ${esc(labMeta ? labMeta.title : '交互机制实验')}</button>`
        );
      }

      if (item.subject === 'english1' && !closedBook) {
        actionBtns.push(`<button type="button" class="ghost-sm" data-closed-book-hide="1" data-tc-open-context="${esc(item.taskId)}">🧠 语境迁移练习</button>`);
      }

      if (closedBook) {
        const activeLockedTask = getActiveClosedBookTask();
        const isLockedHere = Boolean(activeLockedTask && activeLockedTask.taskId === item.taskId);
        actionBtns.push(
          isLockedHere
            ? `<button type="button" class="danger-sm" data-tc-exit-closed="${esc(item.taskId)}">🔓 结束闭卷锁定</button>`
            : `<button type="button" class="danger-sm" data-tc-enter-closed="${esc(item.taskId)}">🔒 开启闭卷防泄底模式</button>`
        );
      }
    }

    const showLocatorBox = !life && (action.routeType.startsWith('studynote') || item.inboxRef || item.gradedRef || item.targetPages);
    const locatorHtml = showLocatorBox
      ? `<div class="tc-locator-box">
          ${action.manualSteps ? `<div><strong>定位路径：</strong>${esc(action.manualSteps)}</div>` : ''}
          ${action.copyLocator ? `<div class="tc-locator-code">${esc(action.copyLocator)}</div>` : ''}
          ${action.inkNotice ? `<div style="color:var(--muted);font-size:12px">🛡️ ${esc(action.inkNotice)}</div>` : ''}
          ${action.platformHint ? `<div style="color:var(--muted);font-size:12px">💡 ${esc(action.platformHint)}</div>` : ''}
        </div>`
      : '';

    const hasHistoryForTask = getTaskEventsList().some(e => e && e.taskId === item.taskId);
    const statusControlsHtml = !life
      ? `<div class="tc-status-bar" aria-label="手动更新任务状态（预览模式只读）">
          <span style="font-size:11.5px;color:var(--muted);font-weight:700">显式进度：</span>
          ${['started', 'submitted', 'ai_pending', 'needs_correction', 'retest', 'independent_pass'].map(stKey => {
            const meta = statusMetaFor(stKey);
            return `<button type="button" class="tc-status-btn ${curStatus === stKey ? 'active' : ''}" data-tc-set-status="${esc(stKey)}" data-tc-task-id="${esc(item.taskId)}" ${!tl.isToday ? 'disabled title="预览其他日期不写入进度"' : ''}>${esc(meta.label)}</button>`;
          }).join('')}
          ${hasHistoryForTask && tl.isToday ? `<button type="button" class="tc-status-btn" data-tc-undo-task="${esc(item.taskId)}">↶ 撤销</button>` : ''}
        </div>`
      : '';

    return `<article class="tc-timeline-card ${life ? 'kind-life' : subj.cls} ${closedBook ? 'is-closed' : ''} ${isNow ? 'is-now' : ''} ${isSel ? 'is-selected' : ''}" id="tc-task-${esc(item.taskId)}" data-task-id="${esc(item.taskId)}" data-kind="${esc(item.kind)}" data-subject="${esc(item.subject)}" data-closed-book="${closedBook ? '1' : '0'}">
      <div class="tc-card-head">
        <div class="tc-card-badges">
          <span class="tc-order-num">${idxNum + 1}</span>
          ${item.startTime && item.endTime ? `<span class="tc-time-range">${esc(item.startTime)}–${esc(item.endTime)}</span>` : ''}
          <span class="tc-subj-pill ${subj.cls}">${subj.icon} ${esc(item.subjectLabel || subj.label)}</span>
          ${isNow ? '<span class="tc-phase-pill" style="background:var(--amber-soft);color:var(--amber);border-color:var(--amber)">进行中</span>' : ''}
          ${closedBook ? '<span class="tc-phase-pill" style="background:var(--red-soft);color:var(--red);border-color:var(--red)">🔒 闭卷</span>' : ''}
          ${item.isContinuation ? '<span class="tc-phase-pill">续接任务</span>' : ''}
          ${item.segmentTotal > 1 ? `<span class="tc-step-pill">段 ${item.segmentIndex}/${item.segmentTotal}</span>` : ''}
          ${!life ? `<span class="rail-status-pill tone-${esc(sm.tone)}">${esc(sm.label)}</span>` : ''}
        </div>
        <div class="tc-min-badge">${Number(item.durationMin || 0)} 分钟</div>
      </div>

      <h3 class="tc-card-title">${esc(item.title)}</h3>
      ${root.Coach20?.taught?.(item.taskId)?`<button type="button" class="solid-sm" data-class21="${esc(item.taskId)}">老师讲解 · 从示范开始</button><details><summary>已会 · 展开原任务</summary>`:''}

      <div class="tc-detail-grid">
        ${srcHint ? `<div class="tc-detail-row"><b>来源定位：</b><span>${esc(srcHint)}</span></div>` : ''}
        ${item.stopCondition ? `<div class="tc-detail-row"><b>停笔与执行规则：</b><span>${esc(item.stopCondition)}</span></div>` : ''}
        ${Array.isArray(item.prerequisites) && item.prerequisites.length ? `<div class="tc-detail-row"><b>前置条件：</b><span>${esc(item.prerequisites.join('；'))}</span></div>` : ''}
        ${item.notes && !closedBook ? `<div class="tc-detail-row"><b>说明：</b><span>${esc(item.notes)}</span></div>` : ''}
      </div>

      ${locatorHtml}

      ${actionBtns.length ? `<div class="tc-card-actions"><div class="tc-btn-group">${actionBtns.join('')}</div></div>` : ''}
      ${statusControlsHtml}${root.Coach20?.taught?.(item.taskId)?'</details>':''}
    </article>`;
  }

  function renderWeekPanel(tl) {
    const { index } = getActiveCourseIndexInfo();
    const progress = getTaskProgressMap();
    const week = root.StudyHubModel?.buildWeekSummary
      ? root.StudyHubModel.buildWeekSummary(index, tl.requestedYmd, getNowMs(), progress)
      : [];
    if (!week.length) return '<div class="ana-card">本周数据暂不可用。</div>';
    return `<section class="tc-week-grid" id="tc-week-panel">
      ${week.map(d => `<button type="button" class="tc-week-card ${d.isToday ? 'is-today' : ''}" data-tc-date="${esc(d.ymd)}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <strong>${esc(d.ymd)} · ${esc(d.weekdayLabel)}</strong>
          ${d.isToday ? '<span class="tc-wd-today-dot">今天</span>' : (d.dayIndex ? `<span class="tc-wd-tag">D${d.dayIndex}</span>` : '')}
        </div>
        <div style="font-size:13px;font-weight:700;color:var(--ink)">${esc(d.headline)}</div>
        <div style="font-size:12px;color:var(--muted)">正课 ${d.studyMinutes}m · 检测 ${d.testMinutes}m · 期末 ${d.finalsMinutes}m · 通过 ${d.doneCount}/${d.itemCount}</div>
      </button>`).join('')}
    </section>`;
  }

  function renderDuePanel() {
    const { index } = getActiveCourseIndexInfo();
    const progress = getTaskProgressMap();
    const vocabDue = getVocabDueInfo();
    const due = root.StudyHubModel?.buildDueItems
      ? root.StudyHubModel.buildDueItems(index, getNowMs(), progress, vocabDue)
      : { totalDue: 0, items: [], vocabDue };

    const vocabCard = `<article class="tc-timeline-card subj-vocab">
      <div class="tc-card-head">
        <div class="tc-card-badges">
          <span class="tc-subj-pill subj-vocab">词 词汇与隔日验证</span>
        </div>
        <div class="tc-min-badge">到期 ${due.vocabDue.dueReviews} · 隔日验证 ${due.vocabDue.verifyDue}</div>
      </div>
      <h3 class="tc-card-title">英语词汇到期复习与隔日无选项迁移验证</h3>
      <div class="tc-card-actions">
        <div class="tc-btn-group">
          <button type="button" class="solid-sm" data-view-jump="fastvocab">⚡ 进入全屏速刷词卡</button>
          <button type="button" class="ghost-sm" data-tc-open-context-default="1">🧠 打开语境迁移抽屉</button>
        </div>
      </div>
    </article>`;

    const taskCards = (due.items || []).map(entry => {
      const sm = statusMetaFor(entry.status);
      return `<article class="tc-timeline-card subj-${esc(entry.subject)}">
        <div class="tc-card-head">
          <div class="tc-card-badges">
            <span class="tc-time-range">${esc(entry.execDate)}</span>
            <span class="tc-subj-pill subj-${esc(entry.subject)}">${esc(SUBJECT_META[entry.subject]?.label || entry.subject)}</span>
            <span class="rail-status-pill tone-${esc(sm.tone)}">${esc(sm.label)}</span>
          </div>
          <button type="button" class="ghost-sm" data-tc-jump-due="${esc(entry.execDate)}|${esc(entry.taskId)}">定位该任务 →</button>
        </div>
        <h3 class="tc-card-title">${esc(entry.title)}</h3>
      </article>`;
    }).join('');

    return `<section class="tc-due-grid" id="tc-due-panel">
      ${vocabCard}
      ${taskCards || '<div class="ana-card" style="color:var(--muted);text-align:center">当前没有积压待订正、待复测或未闭环任务。</div>'}
    </section>`;
  }

  function renderWeekStrip(tl, idx) {
    const weekDates = Array.isArray(tl.weekDates) && tl.weekDates.length === 7 ? tl.weekDates : [];
    if (!weekDates.length) return '';
    return `<div class="tc-week-strip" role="navigation" aria-label="本周课表快速切换">
      ${weekDates.map((dStr, i) => {
        const dObj = idx.byDate?.[dStr] || (dStr === idx.preLaunchDate ? idx.preLaunchDay : null);
        const isSel = dStr === tl.requestedYmd;
        const isRealToday = dStr === tl.realTodayYmd;
        const dt = dObj?.dayType || '';
        let dot = '';
        if (dt === 'rest') dot = '<span class="tc-wd-tag rest">休</span>';
        else if (dt === 'test') dot = '<span class="tc-wd-tag test">测</span>';
        else if (dt === 'final_check') dot = '<span class="tc-wd-tag final">验</span>';
        else if (dt === 'finals') dot = '<span class="tc-wd-tag test">期</span>';
        else if (dObj && dObj.dayIndex) dot = `<span class="tc-wd-tag">D${dObj.dayIndex}</span>`;
        return `<button type="button" class="tc-week-pill ${isSel ? 'active' : ''} ${isRealToday ? 'is-today' : ''} ${dt === 'rest' ? 'is-rest' : ''}" data-tc-date="${esc(dStr)}" aria-pressed="${isSel}">
          <span class="tc-wd-name">周${WEEKDAYS_SHORT[i]}</span>
          <span class="tc-wd-num">${formatShortDate(dStr)}</span>
          ${isRealToday ? '<span class="tc-wd-today-dot">今天</span>' : dot}
        </button>`;
      }).join('')}
    </div>`;
  }

  function render() {
    const { index: idx } = getActiveCourseIndexInfo();
    if (!idx || !idx.valid) {
      return `<div class="scroll-view"><div class="ana-card">今日课程索引未加载（${esc(idx?.error || 'unknown')}）。请刷新页面或重新打开测试单文件版。</div></div>`;
    }
    const tl = buildTimeline();
    const nn = getNowNext(tl);
    const progress = getTaskProgressMap();
    lastRenderedRealToday = tl.realTodayYmd;
    const day = tl.day;
    const dayType = tl.dayType || tl.status;
    const effectiveBadgeType = (dayType === 'teaching' && (tl.hasTestDay || tl.testSummary?.hasTest)) ? 'test' : dayType;
    const baseBadge = DAY_TYPE_BADGE[effectiveBadgeType] || { label: tl.status === 'post_plan' ? '一轮后衔接' : '课表预览', cls: 'dt-pre' };
    const badge = { ...baseBadge, label: tl.dayTypeLabel || baseBadge.label };
    const sourceLabel = tl.sourceLabel || (
      tl.source === 'structured' ? '已同步结构化课表'
      : tl.source === 'legacy_windows' ? '时段编排课表'
      : tl.source === 'legacy_lessons' ? '标准课表'
      : '离线课表'
    );
    const dayRulesList = Array.isArray(tl.dayRules) && tl.dayRules.length
      ? tl.dayRules
      : (Array.isArray(tl.dayScheduleMeta?.rules) && tl.dayScheduleMeta.rules.length
        ? tl.dayScheduleMeta.rules
        : (Array.isArray(tl.scheduleRules) ? tl.scheduleRules : []));
    const closedLocked = Boolean(nn.closedBookActive || isClosedBookLocked());
    const activeCbTask = getActiveClosedBookTask();

    const previewBanner = !tl.isToday && hubSubView !== 'week' && hubSubView !== 'due'
      ? `<div class="tc-preview-banner" id="tc-preview-banner" role="status">
           <div>
             <strong>👀 课表预览模式</strong>：正在查看 <b>${esc(tl.requestedYmd)}</b>（${tl.isFuture ? '未来课表' : '历史课表'}）· 真实今天仍为 <b>${esc(tl.realTodayYmd)}</b>，预览不会写入任务进度或成绩。
           </div>
           <button type="button" class="solid-sm" data-tc-today="1">回到今天（${esc(tl.realTodayYmd)}）</button>
         </div>`
      : '';

    const dayIndexLabel = day && Number(day.dayIndex) > 0
      ? `第 ${day.dayIndex} / ${idx.days.length} 天`
      : (tl.status === 'pre_launch' ? '第 0 天 · 开工前夜' : (tl.status === 'post_plan' ? '一轮已完成 · 衔接期' : '计划外日期'));

    const allItems = Array.isArray(tl.items) ? tl.items : [];
    const filteredItems = root.StudyHubModel?.filterItems
      ? root.StudyHubModel.filterItems(allItems, { subject: subjectFilter, includeLife }, progress)
      : allItems;

    const nowHeroCls = nn.restOrMealCalmMode ? 'is-calm' : (nn.closedBookActive ? 'is-closed' : '');
    const focusItem = nn.restOrMealCalmMode ? (nn.nextItem || nn.currentItem) : (nn.currentItem || nn.nextItem || allItems[0] || null);
    const nowHeroHtml = `<section class="tc-now-hero ${nowHeroCls}" id="tc-now-hero" data-calm-mode="${nn.restOrMealCalmMode ? '1' : '0'}" data-closed-book="${nn.closedBookActive ? '1' : '0'}">
      <div class="tc-now-top">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px">
          <span class="tc-clock-pill" id="tc-live-clock">🕒 北京时间 ${esc(nn.clock.hm)} · ${esc(nn.clock.ymd)} ${esc(nn.clock.weekdayLabel)}</span>
          <span class="tc-type-badge ${badge.cls}">${esc(badge.label)}</span>
          <span class="tc-day-pill">${esc(dayIndexLabel)}</span>
        </div>
        <div style="font-size:12.5px;color:var(--muted);font-weight:700">
          今日通过 ${nn.completedStudyCount} / ${nn.totalStudyCount} 项学习任务 · ${esc(sourceLabel)}
        </div>
      </div>

      ${nn.restOrMealCalmMode
        ? `<div style="display:grid;gap:6px">
             <h2 style="font-size:19px;color:var(--ink)">🌿 ${esc(nn.currentItem?.title || '休整时段')} · 安心休息</h2>
             <p style="font-size:14px;color:var(--text);line-height:1.6">${esc(nn.calmMessage)}</p>
           </div>`
        : `<div style="display:grid;gap:6px">
             <h2 style="font-size:19px;color:var(--ink)">${focusItem ? `${esc(focusItem.startTime ? `${focusItem.startTime}–${focusItem.endTime} · ` : '')}${esc(focusItem.title)}` : esc(formatZhDate(tl.requestedYmd))}</h2>
             ${focusItem && renderSourceHint(focusItem) ? `<p style="font-size:13.5px;color:var(--text)"><strong>来源定位：</strong>${esc(renderSourceHint(focusItem))}</p>` : ''}
             ${focusItem?.stopCondition ? `<p style="font-size:13px;color:var(--muted)"><strong>停笔线：</strong>${esc(focusItem.stopCondition)}</p>` : ''}
           </div>`}

      <div class="tc-btn-group">
        ${nn.primaryCta?.item ? `<button type="button" class="solid-sm" id="tc-primary-cta" data-tc-launch-task="${esc(nn.primaryCta.item.taskId)}">${root.Coach20?.taught?.(nn.primaryCta.item.taskId)?'先听老师讲':esc(nn.primaryCta.label)}</button>` : ''}
        ${!closedLocked ? '<button type="button" class="ghost-sm" data-closed-book-hide="1" data-view-jump="fastvocab">⚡ 全屏速刷词卡</button>' : ''}
        ${!closedLocked ? '<button type="button" class="ghost-sm" data-closed-book-hide="1" data-view-jump="library">📖 考研阅读题库</button>' : ''}
        ${!closedLocked ? '<button type="button" class="ghost-sm" data-closed-book-hide="1" data-view-jump="lab">🧪 408 / 高数机制实验</button>' : ''}
        ${closedLocked ? `<button type="button" class="danger-sm" id="tc-hero-exit-closed" data-tc-exit-closed="${esc(activeCbTask?.taskId || '1')}">🔓 提前交卷 / 解除闭卷锁定</button>` : ''}
      </div>
    </section>
    ${dayRulesList.length ? `<details class="tc-rules-card" id="tc-day-rules-card">
      <summary><span>📌 今日执行规则与顺延提示（${dayRulesList.length} 条）</span><span style="font-size:11.5px;color:var(--muted)">点击折叠/展开</span></summary>
      ${day?.specialNote && !tl.isRestDay && !dayRulesList.includes(day.specialNote) ? `<p class="tc-special-inline">${esc(day.specialNote)}</p>` : ''}<ul class="tc-rules-list">${dayRulesList.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
    </details>` : ''}`;

    let mainBodyHtml = '';
    if (hubSubView === 'week') {
      mainBodyHtml = renderWeekPanel(tl);
    } else if (hubSubView === 'due') {
      mainBodyHtml = renderDuePanel();
    } else if (tl.status === 'before_plan') {
      mainBodyHtml = `<section class="tc-special-card tc-pre-card">
        <div class="tc-special-icon" aria-hidden="true">📅</div>
        <h2>尚未进入 82 天一轮主线周期</h2>
        <p class="tc-special-lead">主线周期自 <strong>${esc(idx.startDate)}</strong> 至 <strong>${esc(idx.endDate)}</strong>，可随时切换日期预览。</p>
        <div class="tc-special-actions"><button type="button" class="solid-sm" data-tc-date="${esc(idx.startDate)}">跳至第 1 天 →</button></div>
      </section>`;
    } else if (tl.status === 'post_plan') {
      const info = idx.postPlanInfo || { title: '一轮总验收后衔接', summary: '保留全部历史作答与 FSRS 进度，转入查漏补缺与下阶段复习。' };
      mainBodyHtml = `<section class="tc-special-card tc-post-card">
        <div class="tc-special-icon" aria-hidden="true">🎓</div>
        <h2>${esc(info.title)}</h2>
        <p class="tc-special-lead">${esc(info.summary)}</p>
        <div class="tc-special-actions">
          <button type="button" class="solid-sm" data-tc-date="${esc(idx.endDate)}">回看第 82 天</button>
          <button type="button" class="ghost-sm" data-view-jump="mistakes">进入错题本</button>
        </div>
      </section>`;
    } else {
      const subjCounts = {
        ALL: allItems.length,
        math1: allItems.filter(x => x.subject === 'math1').length,
        cs408: allItems.filter(x => x.subject === 'cs408').length,
        english1: allItems.filter(x => x.subject === 'english1' || x.subject === 'vocab').length,
        finals: allItems.filter(x => x.subject === 'finals_crawler' || x.subject === 'finals_datamining' || x.kind === 'finals_review' || x.kind === 'exam').length,
      };
      const filterBar = `<div class="tc-filter-bar">
        <div class="chip-group" role="tablist" aria-label="按科目筛选今日时间轴">
          ${[
            ['ALL', `全部 (${subjCounts.ALL})`],
            ['math1', `数学一 (${subjCounts.math1})`],
            ['cs408', `408 (${subjCounts.cs408})`],
            ['english1', `英语/词卡 (${subjCounts.english1})`],
            ['finals', `期末 (${subjCounts.finals})`],
          ].map(([k, lbl]) => `<button type="button" class="filter-chip ${subjectFilter === k ? 'active' : ''}" data-tc-subj="${k}">${lbl}</button>`).join('')}
        </div>
        <button type="button" class="ghost-sm ${includeLife ? 'active' : ''}" data-tc-toggle-life="1">${includeLife ? '✓ 显示用餐与休整时段' : '仅看学习与检测'}</button>
      </div>`;

      const listHtml = filteredItems.length
        ? `<div class="tc-lesson-list" id="tc-timeline-list" data-item-count="${filteredItems.length}">${filteredItems.map((it, i) => renderTimelineItemCard(it, i, tl, nn, progress)).join('')}</div>`
        : `<div class="ana-card tc-empty-subj">当前筛选下该日无匹配项（共 ${allItems.length} 项时间轴安排，可切回「全部」查看）。</div>`;

      mainBodyHtml = `${filterBar}${listHtml}`;
    }

    return `<div class="scroll-view tc-wrap" id="today-course-root" data-requested-date="${esc(tl.requestedYmd)}" data-real-today="${esc(tl.realTodayYmd)}" data-day-status="${esc(tl.status)}" data-day-type="${esc(dayType)}" data-subview="${esc(hubSubView)}">
      ${renderSyncStatusCard(tl.syncMeta, false)}
      ${previewBanner}
      ${!closedLocked&&tl.isToday?(root.Morning?.banner(tl.day)||''):''}
      ${nowHeroHtml}

      <section class="tc-hero">
        <div class="tc-hero-top">
          <div class="tc-hero-title-group">
            <h2 class="tc-date-heading">${esc(formatZhDate(tl.requestedYmd))}</h2>
            ${day?.coreGoal ? `<p class="tc-core-goal">${esc(day.coreGoal)}</p>` : ''}
            ${day?.specialNote && !tl.isRestDay && !dayRulesList.length ? `<p class="tc-special-inline">📌 ${esc(day.specialNote)}</p>` : ''}
          </div>
          <div class="tc-nav-box">
            <div class="tc-nav-row">
              <button type="button" class="ghost-sm ${hubSubView === 'today' && tl.isToday ? 'active' : ''}" id="tc-btn-today" data-tc-subview="today">今天</button>
              <button type="button" class="ghost-sm ${hubSubView === 'tomorrow' ? 'active' : ''}" id="tc-btn-tomorrow" data-tc-subview="tomorrow">明天</button>
              <button type="button" class="ghost-sm ${hubSubView === 'week' ? 'active' : ''}" id="tc-btn-week" data-tc-subview="week">本周</button>
              <button type="button" class="ghost-sm ${hubSubView === 'due' ? 'active' : ''}" id="tc-btn-due" data-tc-subview="due">到期</button>
            </div>
            <div class="tc-nav-row">
              <button type="button" class="ghost-sm" id="tc-btn-prev" data-tc-date="${esc(tl.prevDate || shiftYmd(tl.requestedYmd, -1))}">◀ 前一天</button>
              <label class="tc-picker-row">
                <input type="date" id="today-date-picker" value="${esc(tl.requestedYmd)}"  aria-label="选择课表日期">
              </label>
              <button type="button" class="ghost-sm" id="tc-btn-next" data-tc-date="${esc(tl.nextDate || shiftYmd(tl.requestedYmd, 1))}">后一天 ▶</button>
            </div>
          </div>
        </div>

        <div class="tc-stats-bar">
          <div class="tc-stat"><span>完整时间轴</span><b>${allItems.length} 项（不截断）</b></div>
          <div class="tc-stat"><span>闭卷检测</span><b>${esc(formatTestSummaryLabel(tl.testSummary))}</b></div>
          <div class="tc-stat"><span>期末复习</span><b>${tl.finalsSummary.hasExamToday ? `考试日（${esc(tl.finalsSummary.examNames.join(' / '))}）` : (tl.finalsSummary.count ? `${tl.finalsSummary.count} 项 · ${tl.finalsSummary.totalMinutes} 分钟` : '0 分钟')}</b></div>
          <div class="tc-stat"><span>时区基准</span><b>北京时间 UTC+8</b></div>
        </div>

        ${renderWeekStrip(tl, idx)}
      </section>

      ${mainBodyHtml}
    </div>`;
  }

  function applyManualTaskStatus(taskId, nextStatus) {
    const tl = buildTimeline();
    if (!tl.isToday) {
      root.ReadingBridge?.toast?.('👀 课表预览模式只读，切回「今天」后再标记进度');
      return;
    }
    const item = findTaskById(taskId, tl);
    if (!item || !root.StudyHubModel) return;
    const st = root.ReadingBridge?.state;
    if (!st) return;
    st.studyHub ||= { taskProgress: {}, taskEvents: [], drafts: {} };
    const prevStatus = st.studyHub.taskProgress[taskId]?.status || 'planned';
    if (prevStatus === nextStatus) return;
    const created = root.StudyHubModel.createTaskEvent({
      taskId,
      execDate: item.execDate || tl.requestedYmd,
      prevStatus,
      nextStatus,
      actionSource: 'user_manual',
      device: root.ReadingBridge?.deviceId?.() || 'tablet-pwa',
      nowMs: getNowMs(),
    });
    if (!created.ok) {
      root.ReadingBridge?.toast?.(`无法更新状态：${created.error}`);
      return;
    }
    const res = root.StudyHubModel.applyTaskEvent(
      st.studyHub.taskProgress,
      st.studyHub.taskEvents,
      created.event,
      { isPreview: !tl.isToday, realTodayYmd: tl.realTodayYmd }
    );
    if (res.applied) {
      st.studyHub.taskProgress = res.taskProgress;
      st.studyHub.taskEvents = res.taskEvents;
      if (nextStatus === 'submitted' || nextStatus === 'independent_pass') {
        if (activeClosedBookTaskId === taskId) exitClosedBookTask();
      }
      root.ReadingBridge?.saveState?.();
      root.ReadingBridge?.markDirty?.('task-status');
      root.ReadingBridge?.toast?.(`已标记「${item.title}」→ ${statusMetaFor(nextStatus).label}（本机待同步）`);
      root.ReadingBridge?.rerenderKeepScroll?.();
    }
  }

  function undoTaskStatus(taskId) {
    const tl = buildTimeline();
    if (!tl.isToday || !root.StudyHubModel) return;
    const st = root.ReadingBridge?.state;
    if (!st?.studyHub) return;
    const res = root.StudyHubModel.revertLastTaskEvent(
      st.studyHub.taskProgress,
      st.studyHub.taskEvents,
      taskId,
      { isPreview: !tl.isToday, realTodayYmd: tl.realTodayYmd, device: root.ReadingBridge?.deviceId?.() || 'tablet-pwa', nowMs: getNowMs() }
    );
    if (res.applied) {
      st.studyHub.taskProgress = res.taskProgress;
      st.studyHub.taskEvents = res.taskEvents;
      root.ReadingBridge?.saveState?.();
      root.ReadingBridge?.markDirty?.('task-status-undo');
      root.ReadingBridge?.toast?.('已撤销上次任务状态变更');
      root.ReadingBridge?.rerenderKeepScroll?.();
    }
  }

  function launchTask(taskId) {
    const tl = buildTimeline();
    const item = findTaskById(taskId, tl);
    if (!item) return;
    if(item.kind==='vocab'&&item.title.includes('晨读')&&root.Morning){if(tl.isToday)root.Morning.open();else root.ReadingBridge?.toast?.('预览日请回到今天');return}
    selectedTaskId = item.taskId;
    const action = root.StudyHubModel?.resolveTaskAction
      ? root.StudyHubModel.resolveTaskAction(item, { platform: 'tablet' })
      : { routeType: 'none', closedBookLockdown: Boolean(item.closedBook) };

    if (item.closedBook || action.closedBookLockdown) {
      enterClosedBookTask(item.taskId);
    }

    if (action.routeType === 'vocab_app') {
      root.ReadingBridge?.openFastVocab?.({ taskId: item.taskId });
      return;
    }
    if (action.routeType === 'reading_studio' && action.passageId) {
      const ps = getPassageStatus(action.passageId);
      const effStage = (!ps.attempted && action.stage !== 'first_attempt') ? 'first_attempt' : (action.stage || 'first_attempt');
      const effMode = (item.closedBook || effStage === 'first_attempt') ? 'independent_test' : 'study';
      root.ReadingBridge?.openReadingDeepLink?.({
        passageId: action.passageId,
        stage: effStage,
        mode: effMode,
        date: tl.requestedYmd,
        closedBook: Boolean(item.closedBook),
      });
      return;
    }
    if (action.routeType.startsWith('studynote')) {
      root.ReadingBridge?.openStudyNoteDrawer?.(item);
      return;
    }
    root.ReadingBridge?.setView?.('today');
    requestAnimationFrame(() => {
      document.getElementById(`tc-task-${item.taskId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function handleClick(e) {
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return false;

    const syncNowBtn = target.closest('[data-tc-sync-now]');
    if (syncNowBtn) {
      root.ReadingBridge?.syncWithGitHub?.(false);
      return true;
    }

    const pullIdxBtn = target.closest('[data-tc-pull-index]');
    if (pullIdxBtn) {
      root.ReadingBridge?.pullPrivateCourseIndex?.({ silent: false });
      return true;
    }

    const subViewBtn = target.closest('[data-tc-subview]');
    if (subViewBtn) {
      const sv = subViewBtn.dataset.tcSubview;
      hubSubView = sv;
      if (sv === 'today') selectedYmd = null;
      else if (sv === 'tomorrow') selectedYmd = shiftYmd(getClock(getNowMs()).ymd, 1);
      root.ReadingBridge?.setView?.('today');
      return true;
    }

    const todayBtn = target.closest('[data-tc-today]');
    if (todayBtn) {
      setSelectedDate(null);
      root.ReadingBridge?.rerender?.();
      return true;
    }

    const jumpDueBtn = target.closest('[data-tc-jump-due]');
    if (jumpDueBtn) {
      const [ymd, tid] = String(jumpDueBtn.dataset.tcJumpDue || '').split('|');
      hubSubView = 'today';
      setSelectedDate(ymd, { keepSubView: true });
      selectedTaskId = tid || null;
      root.ReadingBridge?.setView?.('today');
      requestAnimationFrame(() => {
        if (tid) document.getElementById(`tc-task-${tid}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      return true;
    }

    const dateBtn = target.closest('[data-tc-date]');
    if (dateBtn && !dateBtn.hasAttribute('data-tc-open-read') && !dateBtn.hasAttribute('data-tc-open-lab')) {
      const ymd = dateBtn.dataset.tcDate;
      if (ymd) {
        hubSubView = 'today';
        setSelectedDate(ymd, { keepSubView: true });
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

    const lifeBtn = target.closest('[data-tc-toggle-life]');
    if (lifeBtn) {
      includeLife = !includeLife;
      root.ReadingBridge?.rerenderKeepScroll?.();
      return true;
    }

    const selTaskBtn = target.closest('[data-tc-select-task]');
    if (selTaskBtn) {
      const tid = selTaskBtn.dataset.tcSelectTask;
      selectedTaskId = tid;
      const item = findTaskById(tid);
      if (item && (item.subject === 'math1' || item.subject === 'cs408' || item.inboxRef || item.gradedRef)) {
        root.ReadingBridge?.setSelectedStudyNoteTask?.(item);
      }
      root.ReadingBridge?.setView?.('today');
      requestAnimationFrame(() => {
        document.getElementById(`tc-task-${tid}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      return true;
    }

    const launchBtn = target.closest('[data-tc-launch-task]');
    if (launchBtn) {
      launchTask(launchBtn.dataset.tcLaunchTask);
      return true;
    }

    const fastVocabBtn = target.closest('[data-tc-open-fastvocab]');
    if (fastVocabBtn) {
      root.ReadingBridge?.openFastVocab?.({ taskId: fastVocabBtn.dataset.tcOpenFastvocab });
      return true;
    }

    const snDrawerBtn = target.closest('[data-tc-open-sn-drawer]');
    if (snDrawerBtn) {
      const item = findTaskById(snDrawerBtn.dataset.tcOpenSnDrawer);
      if (item) root.ReadingBridge?.openStudyNoteDrawer?.(item);
      return true;
    }

    const copyLocBtn = target.closest('[data-tc-copy-locator]');
    if (copyLocBtn) {
      const txt = copyLocBtn.dataset.tcCopyLocator || '';
      if (txt && root.ReadingBridge?.copyText) {
        root.ReadingBridge.copyText(txt).then(() => {
          root.ReadingBridge.toast('📋 已复制精准定位（可直接对照翻页）');
        }).catch(() => root.ReadingBridge.toast('复制失败，请长按定位框手动复制'));
      }
      return true;
    }

    const ctxBtn = target.closest('[data-tc-open-context]');
    if (ctxBtn) {
      const item = findTaskById(ctxBtn.dataset.tcOpenContext);
      if (item && item.closedBook) {
        root.ReadingBridge?.toast?.('🔒 闭卷检测期间禁用语境提示练习');
        return true;
      }
      root.ReadingBridge?.openContextPractice?.({ taskId: ctxBtn.dataset.tcOpenContext });
      return true;
    }

    const ctxDefBtn = target.closest('[data-tc-open-context-default]');
    if (ctxDefBtn) {
      root.ReadingBridge?.openContextPractice?.({});
      return true;
    }

    const enterClosedBtn = target.closest('[data-tc-enter-closed]');
    if (enterClosedBtn) {
      enterClosedBookTask(enterClosedBtn.dataset.tcEnterClosed);
      root.ReadingBridge?.toast?.('🔒 已进入闭卷锁定模式：已自动隐藏提示、查词、辨析抽屉与实验入口');
      root.ReadingBridge?.rerenderKeepScroll?.();
      return true;
    }

    const exitClosedBtn = target.closest('[data-tc-exit-closed]');
    if (exitClosedBtn) {
      const tid = exitClosedBtn.dataset.tcExitClosed;
      exitClosedBookTask(tid && tid !== '1' ? tid : null);
      root.ReadingBridge?.toast?.('🔓 已解除闭卷锁定');
      root.ReadingBridge?.rerenderKeepScroll?.();
      return true;
    }

    const statusBtn = target.closest('[data-tc-set-status]');
    if (statusBtn) {
      applyManualTaskStatus(statusBtn.dataset.tcTaskId, statusBtn.dataset.tcSetStatus);
      return true;
    }

    const undoBtn = target.closest('[data-tc-undo-task]');
    if (undoBtn) {
      undoTaskStatus(undoBtn.dataset.tcUndoTask);
      return true;
    }

    const readBtn = target.closest('[data-tc-open-read]');
    if (readBtn) {
      const passageId = readBtn.dataset.tcOpenRead;
      const stage = readBtn.dataset.tcReadStage || 'first_attempt';
      const mode = readBtn.dataset.tcReadMode || 'independent_test';
      const date = readBtn.dataset.tcDate || getSelectedDate();
      if (readBtn.dataset.tcClosed === '1' && readBtn.dataset.tcTaskId) {
        enterClosedBookTask(readBtn.dataset.tcTaskId);
      }
      root.ReadingBridge?.openReadingDeepLink?.({ passageId, stage, mode, date });
      return true;
    }

    const labBtn = target.closest('[data-tc-open-lab]');
    if (labBtn) {
      if (isClosedBookLocked()) {
        root.ReadingBridge?.toast?.('🔒 闭卷锁定期间暂不打开交互机制实验');
        return true;
      }
      const labId = labBtn.dataset.tcOpenLab;
      const date = labBtn.dataset.tcDate || getSelectedDate();
      root.ReadingBridge?.openLab?.(labId, date);
      return true;
    }

    const uriBtn = target.closest('[data-tc-open-uri]');
    if (uriBtn) {
      const uri = uriBtn.dataset.tcOpenUri;
      const kind = uriBtn.dataset.tcUriKind || '';
      if (uriBtn.dataset.tcClosed === '1' && uriBtn.dataset.tcTaskId) {
        enterClosedBookTask(uriBtn.dataset.tcTaskId);
      }
      const fallback = kind === 'studynote'
        ? '如未自动打开 StudyNote，可点「分屏与回跳指引」查看手动翻页路径与复制定位'
        : '如未自动打开词卡 App，可点「全屏速刷词卡」直接在本页练习';
      root.ReadingBridge?.openExternalAppUri?.(uri, fallback);
      return true;
    }

    const hintBtn = target.closest('[data-tc-hint-lid]');
    if (hintBtn) {
      if (isClosedBookLocked()) return true;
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

    return false;
  }

  function handleChange(e) {
    const target = e.target;
    if (target && (target.id === 'today-date-picker' || target.id === 'rail-date-picker') && target.value) {
      hubSubView = 'today';
      setSelectedDate(target.value, { keepSubView: true });
      root.ReadingBridge?.rerender?.();
      return true;
    }
    return false;
  }

  function checkMidnightRollover() {
    const nowYmd = getClock(getNowMs()).ymd;
    if (lastRenderedRealToday && nowYmd !== lastRenderedRealToday) {
      if (selectedYmd === lastRenderedRealToday) selectedYmd = null;
      lastRenderedRealToday = nowYmd;
      return true;
    }
    return false;
  }

  function startLiveClock() {
    if (liveClockTimer) clearInterval(liveClockTimer);
    liveClockTimer = setInterval(() => {
      const c = getClock(getNowMs());
      const railClock = document.getElementById('rail-bj-clock');
      if (railClock) railClock.textContent = c.hm;
      const railDate = document.getElementById('rail-bj-date');
      if (railDate) railDate.textContent = `${c.month}/${c.day} ${c.weekdayLabel} · UTC+8`;
      const tcClock = document.getElementById('tc-live-clock');
      if (tcClock) tcClock.textContent = `🕒 北京时间 ${c.hm} · ${c.ymd} ${c.weekdayLabel}`;
      if (checkMidnightRollover()) {
        root.ReadingBridge?.refreshLeftRail?.();
      }
      root.ReadingBridge?.applyClosedBookLockdown?.();
    }, 30000);
  }

  root.TodayCourseView = {
    checkMidnightRollover,
    render,
    renderLeftRail,
    handleClick,
    handleChange,
    buildTimeline,
    resolveDay,
    getNowNext,
    getSelectedTask,
    findTaskById,
    setSelectedDate,
    getSelectedDate,
    setClockNowForTest,
    getNowMs,
    getShanghaiDate,
    getClock,
    getValidatedIndex,
    isClosedBookLocked,
    getActiveClosedBookTask,
    enterClosedBookTask,
    exitClosedBookTask,
    startLiveClock,
  };
})(typeof window !== 'undefined' ? window : globalThis);
