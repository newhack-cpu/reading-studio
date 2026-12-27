'use strict';

// Shared 3-Subject Study Hub Timeline, Clock, Deep-Link & Task Progress Model.
// Single source of truth: app/assets/study-hub-model.js === tablet-reading/lib/study-hub-model.js (1:1 SHA-256).
// Zero private course titles, schedules, tokens, or sealed exam content are bundled here; all schedule data is read at runtime.
const StudyHubModel = (() => {
  const DAY_MS = 86_400_000;
  const BEIJING_UTC_OFFSET_MS = 8 * 3_600_000;
  const FSRS_BOUNDARY_MS = 4 * 3_600_000; // Beijing 04:00 (20:00 UTC prev day)
  const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];
  const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  const HM_RE = /^(\d{1,2}):(\d{2})$/;
  const WINDOW_RANGE_RE = /^(\d{1,2}:\d{2})\s*[–—\-~至]\s*(\d{1,2}:\d{2})(?:\s*(.*))?$/;
  const DEFAULT_READING_BASE = 'https://newhack-cpu.github.io/reading-studio/';
  const DEFAULT_INK_NOTICE = '如旧作答包已有笔迹，优先续写旧包，切勿覆盖。';
  const SLEEP_GUARD_MIN = 22 * 60 + 30;
  const SOURCE_LABELS = Object.freeze({
    structured: '已同步结构化课表',
    legacy_windows: '已同步时段课表',
    legacy_lessons: '标准课表（按时段排程）',
    rest: '休整日安排',
    pre_launch: '开工前夜',
    before_plan: '计划前日期',
    post_plan: '一轮总验收后',
    invalid: '课表未就绪',
  });

  function getSourceLabel(source) {
    return SOURCE_LABELS[String(source || '')] || '同步课表';
  }

  const TASK_STATUSES = Object.freeze([
    'planned',
    'started',
    'submitted',
    'ai_pending',
    'needs_correction',
    'retest',
    'independent_pass',
  ]);
  const TASK_STATUS_SET = new Set(TASK_STATUSES);

  const TASK_STATUS_META = Object.freeze({
    planned: Object.freeze({ label: '计划', tone: 'neutral', terminal: false }),
    started: Object.freeze({ label: '已开始', tone: 'active', terminal: false }),
    submitted: Object.freeze({ label: '已提交', tone: 'info', terminal: false }),
    ai_pending: Object.freeze({ label: 'AI待批', tone: 'info', terminal: false }),
    needs_correction: Object.freeze({ label: '待订正', tone: 'warn', terminal: false }),
    retest: Object.freeze({ label: '待复测', tone: 'warn', terminal: false }),
    independent_pass: Object.freeze({ label: '独立通过', tone: 'ok', terminal: true }),
  });

  const CALM_KINDS = Object.freeze(['meal', 'rest', 'transit', 'prep', 'exam_prep']);
  const STUDY_KINDS = Object.freeze(['vocab', 'study', 'test', 'review', 'finals_review']);
  const CALM_KIND_SET = new Set(CALM_KINDS);
  const STUDY_KIND_SET = new Set(STUDY_KINDS);
  const ALL_KINDS = new Set([
    'vocab', 'meal', 'rest', 'prep', 'transit', 'exam_prep', 'exam',
    'study', 'test', 'review', 'finals_review', 'buffer',
  ]);
  const AUTO_FORBIDDEN_SOURCES = new Set(['open_page', 'timer_expired', 'self_rate']);
  const EXPLICIT_COMPLETION_STATUSES = new Set(['submitted', 'independent_pass']);

  const SUBJECT_META = Object.freeze({
    math1: Object.freeze({ id: 'math1', label: '数学一', short: '数学', tone: 'math1' }),
    cs408: Object.freeze({ id: 'cs408', label: '408', short: '408', tone: 'cs408' }),
    english1: Object.freeze({ id: 'english1', label: '英语一', short: '英语', tone: 'english1' }),
    vocab: Object.freeze({ id: 'vocab', label: '背词', short: '早词', tone: 'vocab' }),
    finals_crawler: Object.freeze({ id: 'finals_crawler', label: '期末复习 A', short: '期末A', tone: 'finals' }),
    finals_datamining: Object.freeze({ id: 'finals_datamining', label: '期末复习 B', short: '期末B', tone: 'finals' }),
    life: Object.freeze({ id: 'life', label: '作息与机动', short: '作息', tone: 'life' }),
  });

  function stripMarkdownLinks(val) {
    if (typeof val !== 'string') return '';
    return val.replace(/\[([^\]]+)\]\((?:<[^>]*>|[^)]*)\)/g, '$1');
  }

  function cleanText(val, maxLen = 280) {
    if (typeof val !== 'string') return '';
    return stripMarkdownLinks(val).trim().slice(0, maxLen);
  }

  function pad2(n) {
    return String(Math.trunc(Number(n) || 0)).padStart(2, '0');
  }

  // Strict Asia/Shanghai (UTC+8, zero DST) clock decoupled from FSRS 04:00 day boundary.
  function getBeijingClock(nowMs = Date.now()) {
    const ms = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    const d = new Date(ms + BEIJING_UTC_OFFSET_MS);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    const hour = d.getUTCHours();
    const minute = d.getUTCMinutes();
    const weekdayIndex = d.getUTCDay();
    const ymd = `${year}-${pad2(month)}-${pad2(day)}`;
    const hm = `${pad2(hour)}:${pad2(minute)}`;
    const fsrsDayOrdinal = Math.floor((ms + FSRS_BOUNDARY_MS) / DAY_MS);
    return {
      nowMs: ms,
      ymd,
      year,
      month,
      day,
      hour,
      minute,
      minutesOfDay: hour * 60 + minute,
      hm,
      weekdayIndex,
      weekdayLabel: `周${WEEKDAYS_ZH[weekdayIndex]}`,
      fsrsDayOrdinal,
    };
  }

  function shiftYmd(ymd, deltaDays) {
    const m = typeof ymd === 'string' && YMD_RE.exec(ymd.trim());
    if (!m) return '';
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Math.trunc(Number(deltaDays) || 0)));
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  }

  function weekDatesForYmd(ymd) {
    const m = typeof ymd === 'string' && YMD_RE.exec(ymd.trim());
    if (!m) return [];
    const dow = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const out = [];
    for (let i = 0; i < 7; i++) out.push(shiftYmd(ymd, mondayOffset + i));
    return out;
  }

  function parseHmToMinutes(hm) {
    if (typeof hm !== 'string') return null;
    const m = HM_RE.exec(hm.trim());
    if (!m) return null;
    const h = Number(m[1]);
    const mi = Number(m[2]);
    if (h < 0 || h > 24 || mi < 0 || mi > 59) return null;
    return h * 60 + mi;
  }

  function minutesToHm(mins) {
    const clamped = Math.max(0, Math.min(24 * 60, Math.trunc(Number(mins) || 0)));
    return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
  }

  function formatMdShort(ymd) {
    const m = YMD_RE.exec(String(ymd || ''));
    if (!m) return String(ymd || '');
    return `${Number(m[2])}月${Number(m[3])}日`;
  }

  function stripDatePrefix(title) {
    return cleanText(String(title || '').replace(/^【[^】]{1,24}做】\s*/, ''), 200);
  }

  function validateIndex(raw) {
    let rawObj = raw;
    if (typeof raw === 'string') {
      try { rawObj = JSON.parse(raw); } catch (e) { return { valid: false, error: 'invalid_json' }; }
    }
    const extraMeta = rawObj && typeof rawObj === 'object'
      ? {
          scheduleMeta: rawObj.scheduleMeta && typeof rawObj.scheduleMeta === 'object' ? rawObj.scheduleMeta : null,
          campusRules: Array.isArray(rawObj.campusRules) ? rawObj.campusRules : null,
        }
      : { scheduleMeta: null, campusRules: null };
    if (typeof SyncModel !== 'undefined' && typeof SyncModel.validateCourseIndex === 'function') {
      const res = raw && raw.valid && raw.byDate ? raw : SyncModel.validateCourseIndex(rawObj);
      if (res && res.valid) {
        if (!res.scheduleMeta && extraMeta.scheduleMeta) res.scheduleMeta = extraMeta.scheduleMeta;
        if (!res.campusRules && extraMeta.campusRules) res.campusRules = extraMeta.campusRules;
      }
      return res;
    }
    if (raw && raw.valid && raw.byDate && Array.isArray(raw.days)) return raw;
    const obj = rawObj;
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { valid: false, error: 'not_object' };
    if (Number(obj.schemaVersion) !== 2) return { valid: false, error: 'unsupported_schema_version' };
    if (!Array.isArray(obj.days) || !obj.days.length) return { valid: false, error: 'missing_days' };
    const byDate = {};
    const days = [];
    for (const d of obj.days) {
      if (!d || typeof d !== 'object' || typeof d.date !== 'string' || !YMD_RE.test(d.date)) continue;
      if (d.date === '__proto__' || d.date === 'constructor' || d.date === 'prototype') continue;
      if (!byDate[d.date]) { byDate[d.date] = d; days.push(d); }
    }
    if (!days.length) return { valid: false, error: 'no_valid_days' };
    days.sort((a, b) => a.date.localeCompare(b.date));
    const startDate = YMD_RE.test(obj.startDate || '') ? obj.startDate : days[0].date;
    const endDate = YMD_RE.test(obj.endDate || '') ? obj.endDate : days[days.length - 1].date;
    const preLaunchDate = YMD_RE.test(obj.preLaunchDate || '') ? obj.preLaunchDate : shiftYmd(startDate, -1);
    const postPlanAnchor = YMD_RE.test(obj.postPlanAnchor || '') ? obj.postPlanAnchor : shiftYmd(endDate, 1);
    return {
      valid: true,
      schemaVersion: 2,
      planVersion: cleanText(obj.planVersion || '0315-r2-v1', 40),
      visibility: obj.visibility === 'private' ? 'private' : 'public',
      timezone: 'Asia/Shanghai',
      generatedAt: cleanText(obj.generatedAt || '', 40),
      startDate,
      endDate,
      preLaunchDate,
      postPlanAnchor,
      preLaunchDay: obj.preLaunchDay && typeof obj.preLaunchDay === 'object' ? obj.preLaunchDay : null,
      postPlanInfo: obj.postPlanInfo && typeof obj.postPlanInfo === 'object' ? obj.postPlanInfo : null,
      scheduleMeta: extraMeta.scheduleMeta,
      campusRules: extraMeta.campusRules,
      days,
      byDate,
    };
  }

  function buildStudyNoteUri(params = {}) {
    if (typeof SyncModel !== 'undefined' && typeof SyncModel.buildStudyNoteDeepLink === 'function') {
      return SyncModel.buildStudyNoteDeepLink(params);
    }
    const pairs = [];
    if (params.date && YMD_RE.test(params.date)) pairs.push(`date=${encodeURIComponent(params.date)}`);
    if (params.lessonId) pairs.push(`lessonId=${encodeURIComponent(String(params.lessonId).slice(0, 80))}`);
    const pageNum = Number(params.page);
    if (Number.isInteger(pageNum) && pageNum >= 1 && pageNum <= 500) pairs.push(`page=${pageNum}`);
    return `studynote://today${pairs.length ? `?${pairs.join('&')}` : ''}`;
  }

  function buildVocabUri(params = {}) {
    if (typeof SyncModel !== 'undefined' && typeof SyncModel.buildVocabDeepLink === 'function') {
      return SyncModel.buildVocabDeepLink(params);
    }
    const route = ['today', 'quiz', 'study'].includes(params.route) ? params.route : 'today';
    const pairs = [];
    for (const k of ['date', 'mode', 'lessonId', 'unit', 'book', 'word']) {
      if (params[k]) pairs.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(params[k]))}`);
    }
    return `cet6cards://${route}${pairs.length ? `?${pairs.join('&')}` : ''}`;
  }

  function buildReadingUri(baseUrl, params = {}) {
    if (typeof SyncModel !== 'undefined' && typeof SyncModel.buildReadingStudioUrl === 'function') {
      return SyncModel.buildReadingStudioUrl(baseUrl, params);
    }
    const cleanBase = typeof baseUrl === 'string' && baseUrl.trim() ? baseUrl.split('#')[0].split('?')[0] : DEFAULT_READING_BASE;
    if (params.route === 'read' || params.passage) {
      const pairs = [];
      for (const k of ['passage', 'stage', 'mode', 'date']) {
        if (params[k]) pairs.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(params[k]))}`);
      }
      return `${cleanBase}#read${pairs.length ? `?${pairs.join('&')}` : ''}`;
    }
    if (params.route === 'lab' || params.topic) {
      const pairs = [];
      if (params.topic) pairs.push(`topic=${encodeURIComponent(params.topic)}`);
      if (params.date) pairs.push(`date=${encodeURIComponent(params.date)}`);
      return `${cleanBase}#lab${pairs.length ? `?${pairs.join('&')}` : ''}`;
    }
    return `${cleanBase}#today${params.date ? `?date=${encodeURIComponent(params.date)}` : ''}`;
  }

  function parsePageSpec(rawSpec) {
    const s = String(rawSpec || '').trim();
    if (!s) return null;
    const pages = [];
    const seen = new Set();
    const parts = s.split(/[,，、]+/).map(x => x.trim()).filter(Boolean);
    for (const part of parts) {
      const rng = /^(\d{1,3})\s*[–—\-~]\s*(\d{1,3})$/.exec(part);
      if (rng) {
        const a = Number(rng[1]);
        const b = Number(rng[2]);
        if (a >= 1 && b >= a && b <= 500 && (b - a) <= 80) {
          for (let p = a; p <= b; p++) {
            if (!seen.has(p)) { seen.add(p); pages.push(p); }
          }
        }
      } else if (/^\d{1,3}$/.test(part)) {
        const p = Number(part);
        if (p >= 1 && p <= 500 && !seen.has(p)) { seen.add(p); pages.push(p); }
      }
    }
    if (!pages.length) return null;
    pages.sort((a, b) => a - b);
    const startPage = pages[0];
    const endPage = pages[pages.length - 1];
    const isContiguous = pages.length === (endPage - startPage + 1);
    const shortPages = pages.length === 1
      ? `P${startPage}`
      : (isContiguous ? `P${startPage}–${endPage}` : `P${pages.join('、')}`);
    return { startPage, endPage, pages, shortPages };
  }

  function formatPagesText(targetPages) {
    if (!targetPages) return '';
    if (targetPages.label) return String(targetPages.label);
    const pages = Array.isArray(targetPages.pages) ? targetPages.pages : [];
    const sp = Number(targetPages.startPage || pages[0] || 0);
    const ep = Number(targetPages.endPage || pages[pages.length - 1] || sp);
    if (!sp) return '';
    if (pages.length > 1 && pages.length !== (ep - sp + 1)) return `P${pages.join('、')}`;
    return ep > sp ? `P${sp}–${ep}` : `P${sp}`;
  }

  function resolveNearbyDate(execYmd, dayNum, monthNum = null, byDate = null) {
    const dNum = Number(dayNum);
    const mNum = monthNum != null ? Number(monthNum) : null;
    if (!Number.isInteger(dNum) || dNum < 1 || dNum > 31) return execYmd;
    const candidates = [];
    for (let offset = 0; offset >= -14; offset--) {
      const ymd = shiftYmd(execYmd, offset);
      const m = YMD_RE.exec(ymd);
      if (!m) continue;
      if (Number(m[3]) === dNum && (mNum == null || Number(m[2]) === mNum)) {
        candidates.push({ ymd, dist: Math.abs(offset), inPlan: Boolean(byDate && byDate[ymd]) });
      }
    }
    for (let offset = 1; offset <= 7; offset++) {
      const ymd = shiftYmd(execYmd, offset);
      const m = YMD_RE.exec(ymd);
      if (!m) continue;
      if (Number(m[3]) === dNum && (mNum == null || Number(m[2]) === mNum)) {
        candidates.push({ ymd, dist: Math.abs(offset) + 0.5, inPlan: Boolean(byDate && byDate[ymd]) });
      }
    }
    if (!candidates.length) return execYmd;
    candidates.sort((a, b) => Number(b.inPlan) - Number(a.inPlan) || a.dist - b.dist);
    return candidates[0].ymd;
  }

  function isBlindLesson(lesson) {
    if (!lesson) return false;
    return lesson.step === '检测' || lesson.phaseTag === '累计检测' || lesson.phaseTag === '总验收';
  }

  function normalizeTargetPages(tp) {
    if (!tp || typeof tp !== 'object') return null;
    const rawPages = Array.isArray(tp.pages) ? tp.pages.map(Number).filter(p => Number.isInteger(p) && p >= 1 && p <= 500) : [];
    const sp = Number(tp.startPage || rawPages[0] || 0);
    const ep = Number(tp.endPage || rawPages[rawPages.length - 1] || sp);
    if (!sp && !rawPages.length && !tp.label) return null;
    const pages = rawPages.length ? [...new Set(rawPages)].sort((a, b) => a - b) : (sp ? [sp] : []);
    return {
      startPage: sp || pages[0] || null,
      endPage: ep || pages[pages.length - 1] || sp || null,
      pages,
      label: cleanText(tp.label || '', 80) || (sp ? (ep > sp ? `P${sp}–${ep}` : `P${sp}`) : ''),
      ...(tp.bookRef ? { bookRef: cleanText(tp.bookRef, 80) } : {}),
    };
  }

  function buildDefaultFallbackRoute(item) {
    const closedBook = Boolean(item.closedBook);
    const pageShort = formatPagesText(item.targetPages);
    const pageNum = item.targetPages?.startPage || null;

    if (CALM_KIND_SET.has(item.kind) || item.kind === 'buffer' || item.kind === 'exam') {
      return {
        type: 'none',
        uri: '',
        supportsDirectPageJump: false,
        manualSteps: item.kind === 'exam' ? '按学校考场时间参加闭卷期末考试。' : '',
        copyLocator: item.examName || item.title || '',
        inkNotice: '',
        labId: null,
        passageId: null,
        stage: null,
      };
    }

    if (item.kind === 'vocab' || item.subject === 'vocab') {
      const uri = buildVocabUri({ route: 'today', date: item.execDate, mode: 'morning' });
      return {
        type: 'vocab_app',
        uri,
        supportsDirectPageJump: false,
        manualSteps: '打开词卡 App → 今日背词（到期词优先，按时间预算执行）',
        copyLocator: `词卡｜${item.execDate}｜${item.title || '早词'}`,
        inkNotice: '',
        labId: null,
        passageId: null,
        stage: null,
      };
    }

    if (item.inboxRef && item.inboxRef.code) {
      const code = String(item.inboxRef.code);
      const fname = item.inboxRef.filename || code;
      const uri = buildStudyNoteUri({});
      return {
        type: 'studynote_inbox',
        uri,
        supportsDirectPageJump: false,
        manualSteps: `打开 StudyNote → 全部书架 → 待做题册（inbox）→ 打开 ${fname}${pageShort ? ` → 翻到 ${pageShort}` : ''}`,
        copyLocator: `StudyNote｜待做题册 ${code}${pageShort ? `｜${pageShort}` : ''}｜${item.title || ''}`,
        inkNotice: DEFAULT_INK_NOTICE,
        labId: null,
        passageId: null,
        stage: null,
      };
    }

    if (item.gradedRef && item.gradedRef.code) {
      const code = String(item.gradedRef.code);
      const fname = item.gradedRef.filename || code;
      const uri = buildStudyNoteUri({});
      return {
        type: 'studynote_graded',
        uri,
        supportsDirectPageJump: false,
        manualSteps: `打开 StudyNote → 全部书架 → AI 批改（graded）→ 打开 ${fname}${pageShort ? ` → 翻到 ${pageShort}` : ''}`,
        copyLocator: `StudyNote｜AI 批改 ${code}${pageShort ? `｜${pageShort}` : ''}｜${item.title || ''}`,
        inkNotice: DEFAULT_INK_NOTICE,
        labId: null,
        passageId: null,
        stage: null,
      };
    }

    if (item.fallbackRoute?.type === 'reading_studio' || item.fallbackRoute?.passageId) {
      const pid = item.fallbackRoute?.passageId || null;
      const stg = item.fallbackRoute?.stage || 'first_attempt';
      const uri = pid
        ? buildReadingUri(DEFAULT_READING_BASE, {
            route: 'read',
            passage: pid,
            stage: stg,
            mode: (closedBook || stg === 'first_attempt') ? 'independent_test' : 'study',
            date: item.execDate,
          })
        : buildReadingUri(DEFAULT_READING_BASE, { route: 'today', date: item.execDate });
      return {
        type: 'reading_studio',
        uri,
        supportsDirectPageJump: false,
        manualSteps: `打开大屏精读台 → 进入阅读篇目${pid ? `（${pid}）` : ''} → ${closedBook || stg === 'first_attempt' ? '闭卷首答' : '精读复盘'}`,
        copyLocator: `精读台｜${item.execDate}｜${item.title || pid || '英语阅读'}`,
        inkNotice: '',
        labId: null,
        passageId: pid,
        stage: stg,
      };
    }

    const srcDate = YMD_RE.test(item.sourceCourseDate || '') ? item.sourceCourseDate : item.execDate;
    const uri = buildStudyNoteUri({
      date: srcDate,
      lessonId: item.sourceLessonId || '',
      page: pageNum,
    });
    const pagePart = pageShort || '对应任务页';
    return {
      type: 'studynote_course',
      uri,
      supportsDirectPageJump: false,
      manualSteps: `打开 StudyNote → 选日期 ${srcDate} → 打开当日导学作答 PDF → 翻到 ${pagePart}`,
      copyLocator: `StudyNote｜${srcDate} 原课包｜${pagePart}｜${item.title || ''}`,
      inkNotice: DEFAULT_INK_NOTICE,
      labId: closedBook ? null : (item.fallbackRoute?.labId || null),
      passageId: item.fallbackRoute?.passageId || null,
      stage: item.fallbackRoute?.stage || null,
    };
  }

  function normalizeExecutionItem(raw, execDate, fallbackIdx = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const startTime = cleanText(raw.startTime || '', 10);
    const endTime = cleanText(raw.endTime || '', 10);
    const sm = parseHmToMinutes(startTime);
    const em = parseHmToMinutes(endTime);
    const durationMin = Number.isFinite(Number(raw.durationMin)) && Number(raw.durationMin) >= 0
      ? Math.trunc(Number(raw.durationMin))
      : (sm != null && em != null && em >= sm ? em - sm : 0);
    const kind = ALL_KINDS.has(raw.kind) ? raw.kind : 'study';
    const subject = SUBJECT_META[raw.subject] ? raw.subject : (CALM_KIND_SET.has(kind) ? 'life' : (kind === 'vocab' ? 'vocab' : 'math1'));
    const subjectLabel = cleanText(raw.subjectLabel || '', 40) || SUBJECT_META[subject]?.label || subject;
    const closedBook = Boolean(raw.closedBook || kind === 'test' || kind === 'exam');
    const targetPages = normalizeTargetPages(raw.targetPages);
    const inboxRef = raw.inboxRef && typeof raw.inboxRef === 'object' && raw.inboxRef.code
      ? {
          code: cleanText(String(raw.inboxRef.code), 24),
          filename: cleanText(raw.inboxRef.filename || '', 180),
          repoPath: cleanText(raw.inboxRef.repoPath || '', 240),
        }
      : null;
    const gradedRef = raw.gradedRef && typeof raw.gradedRef === 'object' && raw.gradedRef.code
      ? {
          code: cleanText(String(raw.gradedRef.code), 24),
          filename: cleanText(raw.gradedRef.filename || '', 180),
          repoPath: cleanText(raw.gradedRef.repoPath || '', 240),
        }
      : null;

    const base = {
      taskId: cleanText(raw.taskId || '', 120) || `${execDate}:${(startTime || '0000').replace(':', '')}:${subject}:${fallbackIdx + 1}`,
      execDate: YMD_RE.test(raw.execDate || '') ? raw.execDate : execDate,
      startTime,
      endTime,
      kind,
      subject,
      subjectLabel,
      title: cleanText(raw.title || '', 180) || subjectLabel,
      sourceCourseDate: YMD_RE.test(raw.sourceCourseDate || '') ? raw.sourceCourseDate : (inboxRef || gradedRef || CALM_KIND_SET.has(kind) || kind === 'exam' ? null : execDate),
      sourceLessonId: cleanText(raw.sourceLessonId || '', 120) || null,
      resourceId: cleanText(raw.resourceId || '', 120) || null,
      targetPages,
      durationMin,
      stopCondition: cleanText(raw.stopCondition || '', 300),
      prerequisites: Array.isArray(raw.prerequisites) ? raw.prerequisites.map(x => cleanText(String(x || ''), 120)).filter(Boolean) : [],
      closedBook,
      isContinuation: Boolean(raw.isContinuation),
      segmentIndex: Math.max(1, Math.trunc(Number(raw.segmentIndex) || 1)),
      segmentTotal: Math.max(1, Math.trunc(Number(raw.segmentTotal) || 1)),
      inboxRef,
      gradedRef,
      examName: raw.examName ? cleanText(raw.examName, 140) : null,
      notes: cleanText(raw.notes || '', 300),
      fallbackRoute: raw.fallbackRoute && typeof raw.fallbackRoute === 'object' ? raw.fallbackRoute : null,
    };

    const defRoute = buildDefaultFallbackRoute(base);
    const fr = raw.fallbackRoute && typeof raw.fallbackRoute === 'object' ? raw.fallbackRoute : {};
    const routeType = ['studynote_course', 'studynote_inbox', 'studynote_graded', 'vocab_app', 'reading_studio', 'none'].includes(fr.type)
      ? fr.type
      : defRoute.type;
    base.fallbackRoute = {
      type: routeType,
      uri: cleanText(fr.uri || defRoute.uri || '', 400),
      // StudyNote v2.2.0 never supports direct page jump
      supportsDirectPageJump: routeType.startsWith('studynote') ? false : Boolean(fr.supportsDirectPageJump),
      manualSteps: cleanText(fr.manualSteps || defRoute.manualSteps || '', 280),
      copyLocator: cleanText(fr.copyLocator || defRoute.copyLocator || '', 240),
      inkNotice: cleanText(fr.inkNotice || (routeType.startsWith('studynote') ? (defRoute.inkNotice || DEFAULT_INK_NOTICE) : ''), 180),
      labId: closedBook ? null : (cleanText(fr.labId || '', 80) || null),
      passageId: cleanText(fr.passageId || '', 80) || null,
      stage: cleanText(fr.stage || '', 40) || null,
    };
    return base;
  }

  function sortChronological(items) {
    return [...items].sort((a, b) => {
      const sa = parseHmToMinutes(a.startTime);
      const sb = parseHmToMinutes(b.startTime);
      if (sa != null && sb != null && sa !== sb) return sa - sb;
      if (sa != null && sb == null) return -1;
      if (sa == null && sb != null) return 1;
      const ea = parseHmToMinutes(a.endTime);
      const eb = parseHmToMinutes(b.endTime);
      if (ea != null && eb != null && ea !== eb) return ea - eb;
      return String(a.taskId).localeCompare(String(b.taskId));
    });
  }

  function findMatchingLessonsByPages(sourceDay, pageSpec, subject) {
    if (!sourceDay) return [];
    const pm = Array.isArray(sourceDay.pageMap) ? sourceDay.pageMap : [];
    const lessons = Array.isArray(sourceDay.lessons) ? sourceDay.lessons : [];
    const lessonById = new Map(lessons.map(l => [l.lessonId, l]));
    if (pageSpec && pageSpec.pages && pageSpec.pages.length && pm.length) {
      const pageSet = new Set(pageSpec.pages);
      const hitIds = [];
      for (const entry of pm) {
        if (!entry || !pageSet.has(Number(entry.packetPage))) continue;
        if (subject && entry.subject && entry.subject !== subject) continue;
        if (entry.lessonId && !hitIds.includes(entry.lessonId)) hitIds.push(entry.lessonId);
      }
      if (hitIds.length) {
        return hitIds.map(id => lessonById.get(id)).filter(Boolean);
      }
    }
    return [];
  }

  function matchCampusReviewNote(day, startTime, endTime) {
    const reviews = Array.isArray(day?.campusPlan?.review) ? day.campusPlan.review : [];
    if (!reviews.length || !startTime) return '';
    const prefix = `${startTime}–${endTime}`;
    const altPrefix = `${startTime}-${endTime}`;
    for (const line of reviews) {
      const s = String(line || '').trim();
      if (s.startsWith(prefix) || s.startsWith(altPrefix) || s.startsWith(startTime)) {
        return s.replace(/^\d{1,2}:\d{2}\s*[–—\-~]\s*\d{1,2}:\d{2}\s*/, '').trim();
      }
    }
    return '';
  }

  function hasTimestampedWindowDescriptions(windows) {
    if (!Array.isArray(windows) || !windows.length) return false;
    let descCount = 0;
    for (const w of windows) {
      const m = WINDOW_RANGE_RE.exec(String(w || '').trim());
      if (!m) continue;
      const desc = cleanText(m[3] || '', 180);
      if (desc && !/^[（(](?:可选|数学|408|英语|可选[·・/、]?(?:数学|408|英语))[）)]$/.test(desc)) descCount++;
    }
    return descCount >= 2;
  }

  // Tier 2 synthesis: parse legacy v1.5 timestamped windows[] into a full untruncated daily timeline.
  // NEVER guesses pages from Chinese titles; ONLY reads explicit page tokens or source pageMap!
  function synthesizeFromLegacyWindows(validated, day) {
    const execDate = day.date;
    const rawWindows = Array.isArray(day.windows) ? day.windows : [];
    const items = [];

    for (let i = 0; i < rawWindows.length; i++) {
      const raw = String(rawWindows[i] || '').trim();
      const m = WINDOW_RANGE_RE.exec(raw);
      if (!m) continue;
      const startTime = minutesToHm(parseHmToMinutes(m[1]));
      const endTime = minutesToHm(parseHmToMinutes(m[2]));
      const startMin = parseHmToMinutes(startTime);
      const endMin = parseHmToMinutes(endTime);
      const durationMin = Math.max(0, (endMin || 0) - (startMin || 0));
      const desc = cleanText(m[3] || '', 200);
      if (!desc) continue;

      const isClosedBookToken = /闭卷|期末考试|考试/.test(desc);
      let kind = 'study';
      let subject = 'math1';
      let subjectLabel = '';
      let title = desc;
      let sourceCourseDate = null;
      let sourceLessonId = null;
      let resourceId = null;
      let targetPages = null;
      let stopCondition = '';
      let inboxRef = null;
      let gradedRef = null;
      let examName = null;
      let labId = null;
      let passageId = null;
      let stage = null;
      let routeType = 'none';
      let routeUri = '';

      // 1. Calm / Life / Exam-prep / Exam windows
      if (/^早词/.test(desc)) {
        kind = 'vocab';
        subject = 'vocab';
        subjectLabel = SUBJECT_META.vocab.label;
        title = desc;
        routeType = 'vocab_app';
        routeUri = buildVocabUri({ route: 'today', date: execDate, mode: 'morning' });
      } else if (/^(?:早餐|午餐|晚餐|早饭|午饭|晚饭|用餐)/.test(desc)) {
        kind = 'meal';
        subject = 'life';
        subjectLabel = SUBJECT_META.life.label;
        title = desc;
      } else if (/^(?:全休|休息|午休|留白)/.test(desc)) {
        kind = 'rest';
        subject = 'life';
        subjectLabel = SUBJECT_META.life.label;
        title = desc;
      } else if (/^(?:返校|通勤|路上|车程|往返)/.test(desc)) {
        kind = 'transit';
        subject = 'life';
        subjectLabel = SUBJECT_META.life.label;
        title = desc;
      } else if (/^(?:收拾|行李|整理|准备)/.test(desc)) {
        kind = 'prep';
        subject = 'life';
        subjectLabel = SUBJECT_META.life.label;
        title = desc;
      } else if (/^考前/.test(desc)) {
        kind = 'exam_prep';
        subject = 'life';
        subjectLabel = SUBJECT_META.life.label;
        title = desc;
      } else if (/期末考试|考试/.test(desc)) {
        kind = 'exam';
        examName = desc;
        const isFirstFinals = !/B|二|2/i.test(desc);
        subject = isFirstFinals ? 'finals_crawler' : 'finals_datamining';
        subjectLabel = desc.replace(/期末考试$/, '').trim() || '期末考试';
        title = desc;
      } else {
        // 2. Check explicit inbox code (e.g. 99aP1–2, 99bP2、6) or graded code (e.g. 11aP8)
        const inboxMatch = /\b([89]\d[ab])\s*(?:P\s*([\d–—\-~,，、]+))?/i.exec(desc);
        const gradedMatch = !inboxMatch && /\b(1\d[a-z])\s*(?:P\s*([\d–—\-~,，、]+))?/i.exec(desc);
        const datePageMatch = /(?:(\d{1,2})月)?(\d{1,2})日\s*P\s*([\d–—\-~,，、]+)/i.exec(desc);

        if (inboxMatch) {
          const code = inboxMatch[1].toLowerCase();
          const spec = parsePageSpec(inboxMatch[2] || '');
          kind = 'finals_review';
          subject = code.endsWith('a') ? 'finals_crawler' : 'finals_datamining';
          const prefixName = desc.slice(0, inboxMatch.index).trim();
          subjectLabel = prefixName || SUBJECT_META[subject].label;
          inboxRef = { code, filename: '', repoPath: '' };
          if (spec) {
            targetPages = {
              startPage: spec.startPage,
              endPage: spec.endPage,
              pages: spec.pages,
              label: `${code} ${spec.shortPages}`,
            };
          }
          title = prefixName ? `${prefixName}期末复习（${code}${spec ? ` ${spec.shortPages}` : ''}）` : desc;
          stopCondition = matchCampusReviewNote(day, startTime, endTime);
          routeType = 'studynote_inbox';
          routeUri = buildStudyNoteUri({});
        } else if (gradedMatch || /复练|短检/.test(desc)) {
          kind = 'review';
          subject = /408/.test(desc) ? 'cs408' : (/英语/.test(desc) ? 'english1' : 'math1');
          subjectLabel = SUBJECT_META[subject].label;
          if (gradedMatch) {
            const code = gradedMatch[1].toLowerCase();
            const spec = parsePageSpec(gradedMatch[2] || '');
            gradedRef = { code, filename: '', repoPath: '' };
            if (spec) {
              targetPages = {
                startPage: spec.startPage,
                endPage: spec.endPage,
                pages: spec.pages,
                label: `${code} ${spec.shortPages}`,
              };
            }
            title = `红笔讲评复练（${code}${spec ? ` ${spec.shortPages}` : ''}）`;
            routeType = 'studynote_graded';
            routeUri = buildStudyNoteUri({});
          } else {
            title = desc;
            sourceCourseDate = execDate;
            routeType = 'studynote_course';
            routeUri = buildStudyNoteUri({ date: execDate });
          }
        } else {
          // 3. Regular 3-subject study / closed-book test
          if (/^数学|数学/.test(desc)) subject = 'math1';
          else if (/^408|408/.test(desc)) subject = 'cs408';
          else if (/^英语|英语/.test(desc)) subject = 'english1';
          subjectLabel = SUBJECT_META[subject].label;
          kind = isClosedBookToken ? 'test' : 'study';

          if (datePageMatch) {
            const monthNum = datePageMatch[1] ? Number(datePageMatch[1]) : null;
            const dayNum = Number(datePageMatch[2]);
            const spec = parsePageSpec(datePageMatch[3]);
            sourceCourseDate = resolveNearbyDate(execDate, dayNum, monthNum, validated.byDate);
            const srcDay = validated.byDate[sourceCourseDate] || null;
            if (spec) {
              targetPages = {
                startPage: spec.startPage,
                endPage: spec.endPage,
                pages: spec.pages,
                label: `${formatMdShort(sourceCourseDate)} ${spec.shortPages}`,
              };
            }
            if (srcDay) {
              resourceId = srcDay.studentPackage?.resourceId || null;
              const matchedLessons = findMatchingLessonsByPages(srcDay, spec, subject);
              if (matchedLessons.length) {
                const first = matchedLessons[0];
                sourceLessonId = first.lessonId || null;
                const cleanTitles = matchedLessons.map(l => stripDatePrefix(l.title)).filter(Boolean);
                title = cleanTitles.length === 1 ? cleanTitles[0] : cleanTitles.join(' ＋ ');
                stopCondition = matchedLessons.map(l => cleanText(l.stopCondition || '', 160)).filter(Boolean).join('；');
                if (!isClosedBookToken && first.interactiveRoute?.labId) labId = first.interactiveRoute.labId;
                if (first.readingRoute?.passageId) {
                  passageId = first.readingRoute.passageId;
                  stage = first.readingRoute.stage || 'first_attempt';
                }
              }
            }
            if (!title || title === desc) {
              title = `${subjectLabel} ${formatMdShort(sourceCourseDate)}${spec ? ` ${spec.shortPages}` : ''}${isClosedBookToken ? '（闭卷检测）' : ''}`;
            }
          } else {
            sourceCourseDate = execDate;
            resourceId = day.studentPackage?.resourceId || null;
          }

          if (passageId) {
            routeType = 'reading_studio';
            routeUri = buildReadingUri(DEFAULT_READING_BASE, {
              route: 'read',
              passage: passageId,
              stage: stage || 'first_attempt',
              mode: isClosedBookToken || stage === 'first_attempt' ? 'independent_test' : 'study',
              date: execDate,
            });
          } else {
            routeType = 'studynote_course';
            routeUri = buildStudyNoteUri({
              date: sourceCourseDate || execDate,
              lessonId: sourceLessonId || '',
              page: targetPages?.startPage || null,
            });
          }
        }
      }

      const taskId = `${execDate}:${startTime.replace(':', '')}:${subject}:${sourceLessonId || inboxRef?.code || gradedRef?.code || kind}`;
      const normalized = normalizeExecutionItem({
        taskId,
        execDate,
        startTime,
        endTime,
        kind,
        subject,
        subjectLabel,
        title,
        sourceCourseDate,
        sourceLessonId,
        resourceId,
        targetPages,
        durationMin,
        stopCondition,
        prerequisites: [],
        fallbackRoute: {
          type: routeType,
          uri: routeUri,
          supportsDirectPageJump: false,
          labId: isClosedBookToken ? null : labId,
          passageId,
          stage,
        },
        closedBook: isClosedBookToken,
        isContinuation: Boolean(sourceCourseDate && sourceCourseDate !== execDate),
        segmentIndex: 1,
        segmentTotal: 1,
        inboxRef,
        gradedRef,
        examName,
        notes: '',
      }, execDate, i);
      if (normalized) items.push(normalized);
    }

    // Assign segmentIndex / segmentTotal for split same-day tasks sharing the same (sourceCourseDate, sourceLessonId)
    const segGroups = new Map();
    for (const it of items) {
      if (!it.sourceCourseDate || !it.sourceLessonId) continue;
      const gk = `${it.sourceCourseDate}|${it.sourceLessonId}`;
      let list = segGroups.get(gk);
      if (!list) { list = []; segGroups.set(gk, list); }
      list.push(it);
    }
    for (const list of segGroups.values()) {
      if (list.length <= 1) continue;
      for (let idx = 0; idx < list.length; idx++) {
        list[idx].segmentIndex = idx + 1;
        list[idx].segmentTotal = list.length;
        if (idx > 0) list[idx].isContinuation = true;
      }
    }

    // Ensure taskId uniqueness if multiple windows hit same slot/lesson
    const seenIds = new Set();
    for (let i = 0; i < items.length; i++) {
      let id = items[i].taskId;
      if (seenIds.has(id)) id = `${id}:s${i + 1}`;
      seenIds.add(id);
      items[i].taskId = id;
    }

    return sortChronological(items);
  }

  // Tier 3 synthesis: legacy public / winter schedule where executionItems is absent and windows has no task descriptions.
  // Splits lessons longer than a single window cleanly across consecutive windows with ZERO 4-item truncation,
  // ZERO overflows past 22:30 sleep guard, ZERO backwards timestamps, and ZERO 2-7m slivers!
  function parseSlotSubjectHint(desc) {
    const d = String(desc || '').trim();
    if (!d) return null;
    if (/数学/.test(d)) return 'math1';
    if (/408/.test(d)) return 'cs408';
    if (/英语/.test(d)) return 'english1';
    return null;
  }

  function packLessonSegmentsIntoWindows(lessons, slots) {
    const MIN_CHUNK = 20;
    const cleanSlots = slots
      .map(sl => ({
        start: Math.max(0, Math.min(SLEEP_GUARD_MIN - 5, Math.trunc(sl.start))),
        end: Math.max(0, Math.min(SLEEP_GUARD_MIN, Math.trunc(sl.end))),
        subjectHint: sl.subjectHint || null,
      }))
      .filter(sl => sl.end > sl.start)
      .sort((a, b) => a.start - b.start);

    if (!cleanSlots.length) {
      cleanSlots.push(
        { start: 8 * 60, end: 12 * 60, subjectHint: null },
        { start: 14 * 60, end: 18 * 60, subjectHint: null },
        { start: 19 * 60 + 30, end: 22 * 60 + 15, subjectHint: null }
      );
    }

    const totalSlotCapacity = cleanSlots.reduce((sum, s) => sum + (s.end - s.start), 0);
    const totalLessonMinutes = lessons.reduce((sum, l) => sum + Math.max(5, Math.trunc(Number(l?.netMinutes) || 30)), 0);
    const hasSubjectHints = cleanSlots.some(s => Boolean(s.subjectHint));

    const results = new Map(); // lessonIndex -> [{ start, end }]

    if (hasSubjectHints) {
      // Place lessons into matching subject-labeled windows first,
      // then spill any remainder into spare slots or post-window pre-22:30 space without overlaps!
      const cursors = cleanSlots.map(s => s.start);
      const spillQueue = [];
      for (let i = 0; i < lessons.length; i++) {
        const l = lessons[i];
        const dur = Math.max(5, Math.trunc(Number(l?.netMinutes) || 30));
        const subj = SUBJECT_META[l?.subject] ? l.subject : 'math1';
        let rem = dur;
        const segs = [];
        for (let si = 0; si < cleanSlots.length && rem > 0; si++) {
          if (cleanSlots[si].subjectHint !== subj) continue;
          const avail = cleanSlots[si].end - cursors[si];
          if (avail <= 0) continue;
          const take = Math.min(rem, avail);
          segs.push({ start: cursors[si], end: cursors[si] + take });
          cursors[si] += take;
          rem -= take;
        }
        results.set(i, segs);
        if (rem > 0) spillQueue.push({ lessonIndex: i, rem });
      }
      // Allocate any spilled remainder into remaining slot capacity or trailing <= 22:30 buffer
      let tailCursor = cleanSlots[cleanSlots.length - 1].end;
      for (const sp of spillQueue) {
        let rem = sp.rem;
        const segs = results.get(sp.lessonIndex) || [];
        for (let si = 0; si < cleanSlots.length && rem > 0; si++) {
          const avail = cleanSlots[si].end - cursors[si];
          if (avail < Math.min(rem, MIN_CHUNK)) continue;
          const take = Math.min(rem, avail);
          segs.push({ start: cursors[si], end: cursors[si] + take });
          cursors[si] += take;
          rem -= take;
        }
        if (rem > 0) {
          const gap = tailCursor + 1 + rem <= SLEEP_GUARD_MIN ? 1 : 0;
          const start = Math.min(SLEEP_GUARD_MIN - 5, tailCursor + gap);
          const end = Math.min(SLEEP_GUARD_MIN, start + rem);
          if (end > start) {
            segs.push({ start, end });
            tailCursor = end;
          }
        }
        segs.sort((a, b) => a.start - b.start);
        results.set(sp.lessonIndex, segs);
      }
      return results;
    }

    // Standard sequential multi-slot packing (all winter & public days).
    // Windows already include inter-window breaks (15m-90m), so pack consecutively inside each window
    // and jump/rebalance at boundaries to eliminate 2-14m slivers!
    let slotIdx = 0;
    let cursorMin = cleanSlots[0].start;
    let remLessonsTotal = totalLessonMinutes;

    for (let i = 0; i < lessons.length; i++) {
      const l = lessons[i];
      const dur = Math.max(5, Math.trunc(Number(l?.netMinutes) || 30));
      let rem = dur;
      const segs = [];

      while (rem > 0) {
        if (slotIdx < cleanSlots.length) {
          const curSlot = cleanSlots[slotIdx];
          if (cursorMin < curSlot.start) cursorMin = curSlot.start;
          const avail = curSlot.end - cursorMin;
          if (avail <= 0) {
            slotIdx++;
            if (slotIdx < cleanSlots.length) cursorMin = cleanSlots[slotIdx].start;
            continue;
          }

          let take;
          if (rem <= avail) {
            take = rem;
          } else {
            const remainingFutureCap = cleanSlots.slice(slotIdx + 1).reduce((s, sl) => s + (sl.end - sl.start), 0);
            const nextSlotLen = slotIdx + 1 < cleanSlots.length ? (cleanSlots[slotIdx + 1].end - cleanSlots[slotIdx + 1].start) : 0;
            const leftover = rem - avail;
            // If splitting would create a tiny head/tail sliver (< MIN_CHUNK) and the whole remainder fits cleanly ahead, move to next slot!
            if (slotIdx + 1 < cleanSlots.length && (avail < MIN_CHUNK || leftover < MIN_CHUNK) && remainingFutureCap >= remLessonsTotal && (rem <= nextSlotLen || avail < MIN_CHUNK)) {
              slotIdx++;
              cursorMin = cleanSlots[slotIdx].start;
              continue;
            }
            // Otherwise if splitting is required and leftover < MIN_CHUNK, rebalance so both chunks are >= MIN_CHUNK (or >= 15m)
            if (leftover < MIN_CHUNK && slotIdx + 1 < cleanSlots.length) {
              const targetMin = rem >= MIN_CHUNK * 2 ? MIN_CHUNK : Math.floor(rem / 2);
              const balanced = rem - targetMin;
              if (balanced >= targetMin && balanced <= avail && remainingFutureCap >= (remLessonsTotal - balanced)) {
                take = balanced;
              } else {
                take = avail;
              }
            } else {
              take = avail;
            }
          }

          segs.push({ start: cursorMin, end: cursorMin + take });
          cursorMin += take;
          rem -= take;
          remLessonsTotal -= take;

          if (rem > 0 || cursorMin >= curSlot.end) {
            if (cursorMin >= curSlot.end || rem > 0) {
              slotIdx++;
              if (slotIdx < cleanSlots.length) cursorMin = cleanSlots[slotIdx].start;
            }
          }
        } else {
          // Strict sleep-guard overflow protection: never exceed 22:30, never produce backwards timestamps!
          const lastEnd = cleanSlots[cleanSlots.length - 1].end;
          const start = Math.max(cursorMin, lastEnd);
          const cap = SLEEP_GUARD_MIN - start;
          if (cap >= 5) {
            const take = Math.min(rem, cap);
            segs.push({ start, end: start + take });
            cursorMin = start + take;
            rem -= take;
            remLessonsTotal -= take;
            if (rem > 0) rem = 0; // clamped cleanly at 22:30 sleep guard
          } else {
            // Already at 22:30 guard: place non-backwards final block inside [22:15, 22:30]
            const s = Math.max(0, SLEEP_GUARD_MIN - Math.min(15, rem));
            segs.push({ start: s, end: SLEEP_GUARD_MIN });
            rem = 0;
          }
        }
      }

      results.set(i, segs);
    }

    return results;
  }

  function synthesizeFromLegacyLessons(validated, day) {
    const execDate = day.date;
    const items = [];
    const morningMin = day.dayType === 'rest' ? 0 : Number(day.morningVocabMinutes ?? 30);

    if (morningMin > 0) {
      items.push(normalizeExecutionItem({
        taskId: `${execDate}:0700:vocab:morning`,
        execDate,
        startTime: '07:00',
        endTime: minutesToHm(7 * 60 + morningMin),
        kind: 'vocab',
        subject: 'vocab',
        subjectLabel: SUBJECT_META.vocab.label,
        title: `早词（上限 ${morningMin} 分钟，到期词优先）`,
        sourceCourseDate: execDate,
        durationMin: morningMin,
        stopCondition: '到时即停，优先清理到期词与少量隔日验证词。',
        fallbackRoute: {
          type: 'vocab_app',
          uri: buildVocabUri({ route: 'today', date: execDate, mode: 'morning' }),
          supportsDirectPageJump: false,
        },
        closedBook: false,
      }, execDate, 0));
    }

    // Parse time-slot hints from windows[] if present, else default winter slots (all <= 22:15)
    const rawSlots = [];
    for (const w of (Array.isArray(day.windows) ? day.windows : [])) {
      const m = WINDOW_RANGE_RE.exec(String(w || '').trim());
      if (m) {
        const s = parseHmToMinutes(m[1]);
        const e = parseHmToMinutes(m[2]);
        if (s != null && e != null && e > s) {
          rawSlots.push({ start: s, end: Math.min(SLEEP_GUARD_MIN, e), subjectHint: parseSlotSubjectHint(m[3] || '') });
        }
      }
    }
    const slots = rawSlots.length
      ? rawSlots
      : [
          { start: 8 * 60, end: 12 * 60, subjectHint: null },
          { start: 14 * 60, end: 18 * 60, subjectHint: null },
          { start: 19 * 60 + 30, end: 22 * 60 + 15, subjectHint: null },
        ];

    const pm = Array.isArray(day.pageMap) ? day.pageMap : [];
    const lessons = (Array.isArray(day.lessons) ? day.lessons : []).filter(l => l && typeof l === 'object');
    const packed = packLessonSegmentsIntoWindows(lessons, slots);
    const seenIds = new Set(items.map(it => it.taskId));

    for (let i = 0; i < lessons.length; i++) {
      const l = lessons[i];
      const segs = packed.get(i) || [];
      if (!segs.length) continue;

      const isTest = isBlindLesson(l);
      const isFirstAttemptReading = Boolean(l.readingRoute && (l.readingRoute.stage === 'first_attempt' || l.readingRoute.examMode === 'independent_test'));
      const isClosedBookDrill = /(?:闭卷首答|闭卷检测|合书完成|合书核对|闭卷独答|闭卷作答|限时闭卷)/.test(`${l.title || ''} ${l.stopCondition || ''}`);
      const isClosedBook = Boolean(isTest || isFirstAttemptReading || isClosedBookDrill);
      const srcDate = YMD_RE.test(l.sourcePackageDate || '') ? l.sourcePackageDate : execDate;
      const srcDay = validated.byDate[srcDate] || day;
      const resourceId = srcDay?.studentPackage?.resourceId || null;

      // Extract targetPages ONLY from explicit lesson.targetPages or source pageMap matching lessonId (NEVER guess from titles!)
      let targetPages = normalizeTargetPages(l.targetPages);
      if (!targetPages) {
        const srcPm = Array.isArray(srcDay?.pageMap) ? srcDay.pageMap : pm;
        const pages = srcPm
          .filter(entry => entry && entry.lessonId === l.lessonId && Number.isInteger(Number(entry.packetPage)))
          .map(entry => Number(entry.packetPage))
          .sort((a, b) => a - b);
        if (pages.length) {
          const uniq = [...new Set(pages)];
          const sp = uniq[0];
          const ep = uniq[uniq.length - 1];
          targetPages = {
            startPage: sp,
            endPage: ep,
            pages: uniq,
            label: `${formatMdShort(srcDate)} ${ep > sp ? `P${sp}–${ep}` : `P${sp}`}`,
          };
        }
      }

      const rr = l.readingRoute || null;
      const ir = l.interactiveRoute || null;
      let routeType = 'studynote_course';
      let routeUri = buildStudyNoteUri({ date: srcDate, lessonId: l.lessonId || '', page: targetPages?.startPage || null });
      let labId = isClosedBook ? null : (ir?.labId || (Array.isArray(l.explainerAnchors) ? l.explainerAnchors[0] : null) || null);
      let passageId = rr?.passageId || null;
      let stage = rr?.stage || null;

      if (passageId) {
        routeType = 'reading_studio';
        routeUri = buildReadingUri(DEFAULT_READING_BASE, {
          route: 'read',
          passage: passageId,
          stage: stage || 'first_attempt',
          mode: (isClosedBook || stage === 'first_attempt') ? 'independent_test' : (rr.examMode || 'study'),
          date: execDate,
        });
      } else if (ir?.target === 'vocab' || (l.subject === 'english1' && l.vocabGuide && !targetPages)) {
        routeType = 'vocab_app';
        routeUri = ir?.uri || buildVocabUri({
          route: 'today',
          date: execDate,
          mode: l.vocabGuide?.recommendedMode || 'main',
          lessonId: l.lessonId || '',
          book: l.vocabGuide?.focusBook || 'core',
        });
      }

      const baseTitle = stripDatePrefix(l.title || '学习任务');
      const segTotal = segs.length;

      for (let sIdx = 0; sIdx < segTotal; sIdx++) {
        const seg = segs[sIdx];
        const startTime = minutesToHm(seg.start);
        const endTime = minutesToHm(seg.end);
        const segDur = Math.max(1, seg.end - seg.start);
        let taskId = `${execDate}:${startTime.replace(':', '')}:${l.subject || 'study'}:${l.lessonId || (i + 1)}${segTotal > 1 ? `:seg${sIdx + 1}` : ''}`;
        if (seenIds.has(taskId)) taskId = `${taskId}:${i + 1}`;
        seenIds.add(taskId);

        const normalized = normalizeExecutionItem({
          taskId,
          execDate,
          startTime,
          endTime,
          kind: isTest ? 'test' : 'study',
          subject: SUBJECT_META[l.subject] ? l.subject : 'math1',
          subjectLabel: l.subjectLabel || SUBJECT_META[l.subject]?.label || '',
          title: segTotal > 1 ? `${baseTitle}（第 ${sIdx + 1}/${segTotal} 段）` : baseTitle,
          sourceCourseDate: srcDate,
          sourceLessonId: l.lessonId || null,
          resourceId,
          targetPages,
          durationMin: segDur,
          stopCondition: cleanText(l.stopCondition || '', 260),
          prerequisites: l.prerequisite ? [cleanText(l.prerequisite, 120)] : [],
          fallbackRoute: {
            type: routeType,
            uri: routeUri,
            supportsDirectPageJump: false,
            labId,
            passageId,
            stage,
          },
          closedBook: isClosedBook,
          isContinuation: sIdx > 0 || srcDate !== execDate,
          segmentIndex: sIdx + 1,
          segmentTotal: segTotal,
          notes: cleanText(l.coreProblem || '', 220),
        }, execDate, items.length + 1);
        if (normalized) items.push(normalized);
      }
    }

    return sortChronological(items);
  }

  function computeTestSummary(items) {
    const testItems = (items || []).filter(it => it && it.kind === 'test');
    const bySubject = { math1: 0, cs408: 0, english1: 0 };
    let totalMinutes = 0;
    for (const it of testItems) {
      const dur = Math.max(0, Number(it.durationMin || 0));
      totalMinutes += dur;
      if (Object.prototype.hasOwnProperty.call(bySubject, it.subject)) {
        bySubject[it.subject] += dur;
      }
    }
    const subjects = Object.keys(bySubject).filter(k => bySubject[k] > 0);
    return {
      hasTest: testItems.length > 0,
      totalMinutes,
      subjects,
      bySubject,
      items: testItems,
    };
  }

  function computeFinalsSummary(items) {
    const finalsItems = (items || []).filter(it => it && it.kind === 'finals_review' && it.subjectLabel !== '答辩');
    const examItems = (items || []).filter(it => it && it.kind === 'exam');
    const totalMinutes = finalsItems.reduce((sum, it) => sum + Math.max(0, Number(it.durationMin || 0)), 0);
    return {
      count: finalsItems.length,
      totalMinutes,
      hasExamToday: examItems.length > 0,
      examNames: examItems.map(it => it.examName || it.title).filter(Boolean),
      items: finalsItems,
    };
  }

  function formatLastSyncedLabel(ts) {
    const ms = Number(ts || 0);
    if (!Number.isFinite(ms) || ms <= 0) return '未知';
    const c = getBeijingClock(ms);
    return `${c.month}/${c.day} ${c.hm}`;
  }

  function getIndexSyncMeta(rawMeta = null, validatedIndex = null) {
    const m = rawMeta && typeof rawMeta === 'object' ? rawMeta : {};
    const idx = validatedIndex && validatedIndex.valid ? validatedIndex : null;
    const visibility = m.visibility || idx?.visibility || 'unknown';
    const planVersion = cleanText(m.planVersion || idx?.planVersion || '', 48) || '未知';
    const lastSyncedAt = Math.max(0, Number(m.lastSyncedAt || 0));
    const offlineCached = Boolean(m.offlineCached || (visibility === 'private' && idx));
    const isPrivateSynced = visibility === 'private' && lastSyncedAt > 0;
    const isOfflinePrivate = visibility === 'private' && lastSyncedAt === 0 && offlineCached;

    let status = 'unknown';
    let statusLabel = '未知（尚未同步私有课表）';
    if (m.syncing) {
      status = 'syncing';
      statusLabel = '正在同步私有课表…';
    } else if (m.error) {
      status = 'error';
      statusLabel = `同步失败（${cleanText(m.error, 80)}）`;
    } else if (isPrivateSynced) {
      status = 'synced';
      statusLabel = `私有课表已同步（${planVersion} · ${formatLastSyncedLabel(lastSyncedAt)}）`;
    } else if (isOfflinePrivate) {
      status = 'offline_cache';
      statusLabel = `离线私有缓存（${planVersion}）`;
    } else if (visibility === 'public' && idx) {
      status = 'unknown';
      statusLabel = '未知（当前为内置公共脱敏课表，尚未同步私有课表）';
    }

    return {
      planVersion,
      visibility,
      lastSyncedAt,
      lastSyncedLabel: formatLastSyncedLabel(lastSyncedAt),
      offlineCached,
      status,
      statusLabel,
      canRetry: m.canRetry !== false,
      isUnknown: status === 'unknown',
    };
  }

  function buildDayTimeline(courseIndex, targetYmdOrNow, opts = {}) {
    const realNowMs = Number.isFinite(Number(opts.realNowMs)) ? Number(opts.realNowMs) : Date.now();
    const realClock = getBeijingClock(realNowMs);
    const realTodayYmd = realClock.ymd;
    let requestedYmd = realTodayYmd;
    if (typeof targetYmdOrNow === 'string' && YMD_RE.test(targetYmdOrNow.trim())) {
      requestedYmd = targetYmdOrNow.trim();
    } else if (typeof targetYmdOrNow === 'number' && Number.isFinite(targetYmdOrNow)) {
      requestedYmd = getBeijingClock(targetYmdOrNow).ymd;
    }

    const isToday = requestedYmd === realTodayYmd;
    const isFuture = requestedYmd > realTodayYmd;
    const isPast = requestedYmd < realTodayYmd;
    const weekDates = weekDatesForYmd(requestedYmd);
    const validated = validateIndex(courseIndex);
    const syncMeta = getIndexSyncMeta(opts.syncMeta, validated.valid ? validated : null);

    if (!validated.valid) {
      return {
        status: 'invalid_index',
        requestedYmd,
        realTodayYmd,
        isToday,
        isPast,
        isFuture,
        prevDate: shiftYmd(requestedYmd, -1),
        nextDate: shiftYmd(requestedYmd, 1),
        weekDates,
        day: null,
        dayType: 'invalid',
        dayTypeLabel: '课表未就绪',
        hasTestDay: false,
        isRestDay: false,
        isFinalsDay: false,
        isFinalCheckDay: false,
        source: 'invalid',
        sourceLabel: getSourceLabel('invalid'),
        items: [],
        testSummary: computeTestSummary([]),
        finalsSummary: computeFinalsSummary([]),
        dayScheduleMeta: null,
        dayRules: [],
        scheduleRules: [],
        syncMeta,
      };
    }

    const found = validated.byDate[requestedYmd] || null;
    if (!found) {
      if (requestedYmd === validated.preLaunchDate) {
        const preDay = validated.preLaunchDay || { date: requestedYmd, dayType: 'pre_launch', morningVocabMinutes: 30, lessons: [] };
        const items = Number(preDay.morningVocabMinutes ?? 30) > 0
          ? [normalizeExecutionItem({
              taskId: `${requestedYmd}:0700:vocab:prelaunch`,
              execDate: requestedYmd,
              startTime: '07:00',
              endTime: '07:30',
              kind: 'vocab',
              subject: 'vocab',
              title: '开工前夜早词（30 分钟）',
              durationMin: Number(preDay.morningVocabMinutes ?? 30),
            }, requestedYmd, 0)]
          : [];
        return {
          status: 'pre_launch',
          requestedYmd,
          realTodayYmd,
          isToday,
          isPast,
          isFuture,
          prevDate: null,
          nextDate: validated.startDate,
          weekDates,
          day: preDay,
          dayType: 'pre_launch',
          dayTypeLabel: '开工前夜',
          hasTestDay: false,
          isRestDay: false,
          isFinalsDay: false,
          isFinalCheckDay: false,
          source: 'pre_launch',
          sourceLabel: getSourceLabel('pre_launch'),
          items,
          testSummary: computeTestSummary(items),
          finalsSummary: computeFinalsSummary(items),
          dayScheduleMeta: null,
          dayRules: [],
          scheduleRules: [],
          syncMeta,
        };
      }
      const isBefore = requestedYmd < validated.startDate;
      const outSource = isBefore ? 'before_plan' : 'post_plan';
      return {
        status: outSource,
        requestedYmd,
        realTodayYmd,
        isToday,
        isPast,
        isFuture,
        prevDate: isBefore ? null : validated.endDate,
        nextDate: isBefore ? (validated.preLaunchDate || validated.startDate) : null,
        weekDates,
        day: null,
        dayType: outSource,
        dayTypeLabel: getSourceLabel(outSource),
        hasTestDay: false,
        isRestDay: false,
        isFinalsDay: false,
        isFinalCheckDay: false,
        source: outSource,
        sourceLabel: getSourceLabel(outSource),
        items: [],
        testSummary: computeTestSummary([]),
        finalsSummary: computeFinalsSummary([]),
        dayScheduleMeta: null,
        dayRules: [],
        scheduleRules: [],
        syncMeta,
      };
    }

    const dayType = found.dayType || 'teaching';
    const isRestDay = dayType === 'rest';
    const isFinalsDay = dayType === 'finals';
    const isFinalCheckDay = dayType === 'final_check';

    let source = 'legacy_lessons';
    let items = [];

    if (Array.isArray(found.executionItems) && found.executionItems.length > 0) {
      source = 'structured';
      items = sortChronological(
        found.executionItems
          .map((raw, idx) => normalizeExecutionItem(raw, requestedYmd, idx))
          .filter(Boolean)
      );
    } else if (isRestDay) {
      source = 'rest';
      items = [normalizeExecutionItem({
        taskId: `${requestedYmd}:0000:life:rest`,
        execDate: requestedYmd,
        startTime: '00:00',
        endTime: '23:59',
        kind: 'rest',
        subject: 'life',
        subjectLabel: SUBJECT_META.life.label,
        title: '春节休整日 · 安心休息',
        durationMin: 0,
        stopCondition: cleanText(found.specialNote || '全天休整，无新课、无早词、无缺勤提醒。', 240),
        closedBook: false,
      }, requestedYmd, 0)];
    } else if (hasTimestampedWindowDescriptions(found.windows)) {
      source = 'legacy_windows';
      items = synthesizeFromLegacyWindows(validated, found);
    } else {
      source = 'legacy_lessons';
      items = synthesizeFromLegacyLessons(validated, found);
    }

    const testSummary = computeTestSummary(items);
    const finalsSummary = computeFinalsSummary(items);
    const hasTestDay = Boolean(dayType === 'test' || testSummary.hasTest);
    const dayTypeLabel = isRestDay
      ? '休整日'
      : isFinalCheckDay
        ? '总验收日'
        : finalsSummary.hasExamToday
          ? '期末考试日'
          : hasTestDay
            ? '累计检测日'
            : isFinalsDay
              ? '期末复习日'
              : '正课推进';

    // Collect clean deduplicated dayRules from dayScheduleMeta + hoisted scheduleMeta/campusRules + scheduleOverride
    const dayRules = [];
    const pushRule = r => {
      const s = cleanText(String(r || ''), 240);
      if (s && !dayRules.includes(s)) dayRules.push(s);
    };
    const rawMeta = found.dayScheduleMeta && typeof found.dayScheduleMeta === 'object' ? found.dayScheduleMeta : null;
    if (Array.isArray(rawMeta?.rules)) rawMeta.rules.forEach(pushRule);
    if (typeof rawMeta?.lateArrivalFallback === 'string') pushRule(rawMeta.lateArrivalFallback);
    const isCampusDay = Boolean(
      rawMeta?.useCampusRules
      || rawMeta?.campusRulesRef
      || rawMeta?.rulesRef === 'campusRules'
      || found.campusPlan
      || found.dayType === 'finals'
    );
    if (rawMeta?.rulesRef && validated.scheduleMeta && Array.isArray(validated.scheduleMeta[rawMeta.rulesRef])) {
      validated.scheduleMeta[rawMeta.rulesRef].forEach(pushRule);
    } else if (isCampusDay) {
      const hoisted = validated.scheduleMeta?.campusRules || validated.campusRules || validated.scheduleMeta?.rules;
      if (Array.isArray(hoisted)) hoisted.forEach(pushRule);
    }
    if (!dayRules.length && found.scheduleOverride && typeof found.scheduleOverride === 'object') {
      if (found.scheduleOverride.restWindow) pushRule(`休整窗：${found.scheduleOverride.restWindow}`);
      if (found.scheduleOverride.lateArrivalRule) pushRule(found.scheduleOverride.lateArrivalRule);
    }

    const dayScheduleMeta = {
      ...(rawMeta || {}),
      sourceDoc: cleanText(rawMeta?.sourceDoc || found.campusPlan?.inboxPath || found.scheduleOverride?.referenceDoc || '', 180),
      rules: dayRules,
      finalsMinutes: rawMeta?.finalsMinutes ?? finalsSummary.totalMinutes,
      examEvents: Array.isArray(rawMeta?.examEvents) ? rawMeta.examEvents : finalsSummary.examNames,
    };

    return {
      status: 'in_plan',
      requestedYmd,
      realTodayYmd,
      isToday,
      isPast,
      isFuture,
      prevDate: found.previousDate || shiftYmd(requestedYmd, -1),
      nextDate: found.nextDate || shiftYmd(requestedYmd, 1),
      weekDates,
      day: found,
      dayType,
      dayTypeLabel,
      hasTestDay,
      isRestDay,
      isFinalsDay,
      isFinalCheckDay,
      source,
      sourceLabel: getSourceLabel(source),
      items,
      testSummary,
      finalsSummary,
      dayScheduleMeta,
      dayRules,
      scheduleRules: dayRules,
      syncMeta,
    };
  }

  function isTaskTerminal(taskProgressMap, taskId) {
    const rec = taskProgressMap && taskId ? taskProgressMap[taskId] : null;
    return Boolean(rec && TASK_STATUS_META[rec.status]?.terminal);
  }

  function computeNowNext(timeline, nowMs = Date.now(), taskProgressMap = {}) {
    const clock = getBeijingClock(nowMs);
    const items = Array.isArray(timeline?.items) ? timeline.items : [];
    const progress = taskProgressMap && typeof taskProgressMap === 'object' ? taskProgressMap : {};
    const studyItems = items.filter(it => it && (STUDY_KIND_SET.has(it.kind) || it.kind === 'exam'));
    const completedStudyCount = studyItems.filter(it => isTaskTerminal(progress, it.taskId)).length;
    const totalStudyCount = studyItems.length;
    const remainingStudyCount = Math.max(0, totalStudyCount - completedStudyCount);

    let currentItem = null;
    let nextAnyItem = null;
    let nextItem = null;

    if (timeline?.isToday) {
      const m = clock.minutesOfDay;
      for (const it of items) {
        const s = parseHmToMinutes(it.startTime);
        const e = parseHmToMinutes(it.endTime);
        if (s != null && e != null && m >= s && m < e) {
          currentItem = it;
          break;
        }
      }
      for (const it of items) {
        const s = parseHmToMinutes(it.startTime);
        if (s != null && s > m) {
          if (!nextAnyItem) nextAnyItem = it;
          if (!nextItem && (STUDY_KIND_SET.has(it.kind) || it.kind === 'exam') && !isTaskTerminal(progress, it.taskId)) {
            nextItem = it;
          }
        }
      }
    } else {
      nextAnyItem = items[0] || null;
      nextItem = studyItems.find(it => !isTaskTerminal(progress, it.taskId)) || studyItems[0] || null;
    }

    const restOrMealCalmMode = Boolean(
      timeline?.isRestDay
      || (currentItem && CALM_KIND_SET.has(currentItem.kind))
    );

    let calmMessage = '';
    if (restOrMealCalmMode) {
      if (timeline?.isRestDay) {
        calmMessage = '今天是休整日，安心休息即可，不催学、不记缺勤。';
      } else {
        const label = currentItem.kind === 'meal'
          ? '用餐'
          : currentItem.kind === 'transit'
            ? '途中'
            : currentItem.kind === 'prep'
              ? '整理准备'
              : currentItem.kind === 'exam_prep'
                ? '考前休整'
                : '休息';
        calmMessage = nextItem
          ? `当前为「${currentItem.title}」时段，安心${label}。下一项：${nextItem.startTime} ${nextItem.title}。`
          : `当前为「${currentItem.title}」时段，安心${label}，今日后续无新增学习任务。`;
      }
    }

    const closedBookActive = Boolean(currentItem && currentItem.closedBook === true);
    const activeClosedBookTask = closedBookActive ? currentItem : null;

    // Determine primary CTA without nagging during calm windows
    let primaryCta;
    if (restOrMealCalmMode) {
      primaryCta = {
        action: 'rest_calm',
        label: nextItem ? '查看下一项' : '安心休整',
        targetTaskId: nextItem ? nextItem.taskId : (currentItem ? currentItem.taskId : null),
        item: nextItem || currentItem || null,
      };
    } else if (currentItem && (STUDY_KIND_SET.has(currentItem.kind) || currentItem.kind === 'exam')) {
      const st = progress[currentItem.taskId]?.status || 'planned';
      primaryCta = st === 'started'
        ? { action: 'continue_last', label: '继续上次', targetTaskId: currentItem.taskId, item: currentItem }
        : { action: 'start_task', label: '开始任务', targetTaskId: currentItem.taskId, item: currentItem };
    } else {
      const startedItem = timeline?.isToday
        ? studyItems.find(it => progress[it.taskId]?.status === 'started')
        : null;
      if (startedItem) {
        primaryCta = { action: 'continue_last', label: '继续上次', targetTaskId: startedItem.taskId, item: startedItem };
      } else if (nextItem) {
        primaryCta = { action: 'view_next', label: '查看下一项', targetTaskId: nextItem.taskId, item: nextItem };
      } else {
        primaryCta = { action: 'view_next', label: '今日安排已查看', targetTaskId: null, item: null };
      }
    }

    return {
      clock,
      currentItem,
      nextItem,
      nextAnyItem,
      restOrMealCalmMode,
      calmMessage,
      primaryCta,
      closedBookActive,
      activeClosedBookTask,
      remainingStudyCount,
      completedStudyCount,
      totalStudyCount,
    };
  }

  function filterItems(items, filters = {}, taskProgressMap = {}) {
    const list = Array.isArray(items) ? items : [];
    const f = filters && typeof filters === 'object' ? filters : {};
    const subject = f.subject || 'ALL';
    const includeLife = f.includeLife !== false;
    const status = f.status || 'ALL';
    const onlyStudy = Boolean(f.onlyStudy);
    const progress = taskProgressMap && typeof taskProgressMap === 'object' ? taskProgressMap : {};

    return list.filter(it => {
      if (!it) return false;
      const isCalm = CALM_KIND_SET.has(it.kind) || it.subject === 'life';
      if (onlyStudy && !STUDY_KIND_SET.has(it.kind) && it.kind !== 'exam') return false;
      if (!includeLife && isCalm) return false;
      if (subject !== 'ALL') {
        if (subject === 'finals') {
          if (it.subject !== 'finals_crawler' && it.subject !== 'finals_datamining' && it.kind !== 'finals_review' && it.kind !== 'exam') return false;
        } else if (subject === 'english1') {
          if (it.subject !== 'english1' && it.subject !== 'vocab') return false;
        } else if (it.subject !== subject) {
          return false;
        }
      }
      if (status !== 'ALL') {
        const curStatus = progress[it.taskId]?.status || 'planned';
        if (curStatus !== status) return false;
      }
      return true;
    });
  }

  function buildWeekSummary(courseIndex, anchorYmd, realNowMs = Date.now(), taskProgressMap = {}) {
    const realTodayYmd = getBeijingClock(realNowMs).ymd;
    const targetAnchor = YMD_RE.test(anchorYmd || '') ? anchorYmd : realTodayYmd;
    const weekDates = weekDatesForYmd(targetAnchor);
    const progress = taskProgressMap && typeof taskProgressMap === 'object' ? taskProgressMap : {};

    return weekDates.map(ymd => {
      const tl = buildDayTimeline(courseIndex, ymd, { realNowMs });
      const dt = new Date(Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10))));
      const weekdayLabel = `周${WEEKDAYS_ZH[dt.getUTCDay()]}`;
      const studyItems = tl.items.filter(it => STUDY_KIND_SET.has(it.kind) || it.kind === 'exam');
      const studyMinutes = studyItems
        .filter(it => it.kind === 'study' || it.kind === 'review')
        .reduce((s, it) => s + Math.max(0, Number(it.durationMin || 0)), 0);
      const doneCount = studyItems.filter(it => isTaskTerminal(progress, it.taskId)).length;
      const headline = tl.isRestDay
        ? '休整日'
        : tl.finalsSummary.hasExamToday
          ? tl.finalsSummary.examNames[0]
          : tl.testSummary.hasTest
            ? `检测 ${tl.testSummary.totalMinutes} 分钟`
            : (studyItems[0]?.title || tl.day?.coreGoal || '常规安排');
      return {
        ymd,
        weekdayLabel,
        dayIndex: Number(tl.day?.dayIndex || 0),
        dayType: tl.dayType,
        isToday: ymd === realTodayYmd,
        isRestDay: tl.isRestDay,
        studyMinutes,
        testMinutes: tl.testSummary.totalMinutes,
        finalsMinutes: tl.finalsSummary.totalMinutes,
        hasExam: tl.finalsSummary.hasExamToday,
        itemCount: studyItems.length,
        doneCount,
        headline: cleanText(headline, 60),
      };
    });
  }

  function buildDueItems(courseIndex, realNowMs = Date.now(), taskProgressMap = {}, vocabDueInfo = null) {
    const realTodayYmd = getBeijingClock(realNowMs).ymd;
    const progress = taskProgressMap && typeof taskProgressMap === 'object' ? taskProgressMap : {};
    const validated = validateIndex(courseIndex);
    const dueList = [];
    const seenTaskIds = new Set();

    const priorityRank = st => {
      if (st === 'needs_correction') return 1;
      if (st === 'retest') return 2;
      if (st === 'started') return 3;
      if (st === 'submitted' || st === 'ai_pending') return 4;
      return 5;
    };

    // 0. Identify cross-day continuation overrides active on <= realTodayYmd
    // so today's current arrangement cleanly overrides the original plan without duplicate due cards.
    const supersededLessonKeys = new Map(); // `${sourceCourseDate}|${sourceLessonId}` -> latest execDate <= realTodayYmd
    if (validated.valid && validated.byDate[realTodayYmd]) {
      const todayTlForDedup = buildDayTimeline(validated, realTodayYmd, { realNowMs });
      for (const it of todayTlForDedup.items) {
        if (it && it.isContinuation && it.sourceCourseDate && it.sourceLessonId && it.sourceCourseDate < realTodayYmd) {
          supersededLessonKeys.set(`${it.sourceCourseDate}|${it.sourceLessonId}`, realTodayYmd);
        }
      }
    }

    // 1. Scan explicit task progress on <= realTodayYmd (NEVER future previewed dates!)
    for (const [taskId, rec] of Object.entries(progress)) {
      if (!rec || typeof rec !== 'object') continue;
      const status = rec.status || 'planned';
      if (TASK_STATUS_META[status]?.terminal) continue;
      if (!['needs_correction', 'retest', 'started', 'submitted', 'ai_pending'].includes(status)) continue;
      const execDate = YMD_RE.test(rec.execDate || '') ? rec.execDate : '';
      if (execDate && execDate > realTodayYmd) continue;
      let matchedItem = null;
      if (validated.valid && execDate && validated.byDate[execDate]) {
        const tl = buildDayTimeline(validated, execDate, { realNowMs });
        matchedItem = tl.items.find(it => it.taskId === taskId) || null;
      }
      // If an earlier planned/started task was explicitly moved to a continuation today, let today's item override it.
      if (matchedItem && execDate && execDate < realTodayYmd && status === 'started') {
        const lessonKey = `${matchedItem.sourceCourseDate || execDate}|${matchedItem.sourceLessonId || ''}`;
        if (matchedItem.sourceLessonId && supersededLessonKeys.has(lessonKey)) continue;
      }
      seenTaskIds.add(taskId);
      dueList.push({
        type: 'task',
        taskId,
        execDate: execDate || realTodayYmd,
        subject: matchedItem?.subject || rec.subject || 'math1',
        title: matchedItem?.title || rec.title || taskId,
        status,
        priority: priorityRank(status),
        item: matchedItem,
      });
    }

    // 2. Include today's pending study/test items that are not yet terminal
    if (validated.valid && validated.byDate[realTodayYmd]) {
      const todayTl = buildDayTimeline(validated, realTodayYmd, { realNowMs });
      for (const it of todayTl.items) {
        if (!STUDY_KIND_SET.has(it.kind) && it.kind !== 'exam') continue;
        if (seenTaskIds.has(it.taskId) || isTaskTerminal(progress, it.taskId)) continue;
        const st = progress[it.taskId]?.status || 'planned';
        dueList.push({
          type: 'today_task',
          taskId: it.taskId,
          execDate: realTodayYmd,
          subject: it.subject,
          title: it.title,
          status: st,
          priority: it.kind === 'test' || it.kind === 'exam' ? 2 : 5,
          item: it,
        });
      }
    }

    dueList.sort((a, b) => a.priority - b.priority || a.execDate.localeCompare(b.execDate) || a.taskId.localeCompare(b.taskId));
    const vDue = vocabDueInfo && typeof vocabDueInfo === 'object'
      ? {
          dueReviews: Math.max(0, Number(vocabDueInfo.dueReviews || 0)),
          verifyDue: Math.max(0, Number(vocabDueInfo.verifyDue || 0)),
          newPlanned: Math.max(0, Number(vocabDueInfo.newPlanned || 0)),
        }
      : { dueReviews: 0, verifyDue: 0, newPlanned: 0 };

    return {
      totalDue: dueList.length + (vDue.dueReviews > 0 || vDue.verifyDue > 0 ? 1 : 0),
      items: dueList,
      vocabDue: vDue,
    };
  }

  function resolveTaskAction(item, opts = {}) {
    if (!item || typeof item !== 'object') {
      return {
        routeType: 'none',
        uri: '',
        supportsDirectPageJump: false,
        buttonLabel: '查看安排',
        manualSteps: '',
        copyLocator: '',
        inkNotice: '',
        labId: null,
        passageId: null,
        stage: null,
        closedBookLockdown: false,
        platformHint: '',
      };
    }
    const platform = opts.platform === 'tablet' ? 'tablet' : 'phone';
    const readingBaseUrl = opts.readingBaseUrl || DEFAULT_READING_BASE;
    const closedBookLockdown = Boolean(item.closedBook || item.kind === 'test' || item.kind === 'exam');
    const defRoute = buildDefaultFallbackRoute(item);
    const fr = item.fallbackRoute && typeof item.fallbackRoute === 'object'
      ? item.fallbackRoute
      : defRoute;
    const routeType = fr.type || defRoute.type || 'none';
    const labId = closedBookLockdown ? null : (fr.labId || defRoute.labId || null);
    const passageId = fr.passageId || defRoute.passageId || null;
    const stage = fr.stage || defRoute.stage || null;

    let uri = fr.uri || defRoute.uri || '';
    let buttonLabel = '查看详情';
    let platformHint = '';

    if (routeType === 'vocab_app') {
      uri = uri || buildVocabUri({ route: 'today', date: item.execDate, mode: 'morning' });
      buttonLabel = item.title?.includes('晨读') ? '进入晨读' : platform === 'phone' ? '开始背词' : '打开背词模式';
      platformHint = platform === 'tablet' ? '可在精读台直接开启全屏快刷背词，或跳转词卡 App。' : '将在本机词卡中按时间预算开始背词。';
    } else if (routeType === 'reading_studio') {
      uri = passageId
        ? buildReadingUri(readingBaseUrl, {
            route: 'read',
            passage: passageId,
            stage: stage || 'first_attempt',
            mode: (closedBookLockdown || stage === 'first_attempt') ? 'independent_test' : 'study',
            date: item.execDate,
          })
        : (uri || buildReadingUri(readingBaseUrl, { route: 'today', date: item.execDate }));
      buttonLabel = closedBookLockdown ? '进入闭卷阅读首答' : '打开大屏精读台';
      platformHint = closedBookLockdown ? '闭卷模式已启用：自动隐藏译文、解析、提示与侧栏查词。' : '';
    } else if (routeType === 'studynote_inbox') {
      uri = uri || buildStudyNoteUri({});
      buttonLabel = '打开 StudyNote（待做题册）';
      platformHint = platform === 'tablet'
        ? 'StudyNote 暂不支持网页内嵌或直跳页码；可点此拉起 App 或与精读台分屏使用，按指引打开待做题册对应页码。'
        : 'StudyNote v2.2.0 暂不支持直跳 inbox 页码，已提供一键复制定位与手动步骤。';
    } else if (routeType === 'studynote_graded') {
      uri = uri || buildStudyNoteUri({});
      buttonLabel = '打开 StudyNote（AI 批改）';
      platformHint = 'StudyNote v2.2.0 暂不支持直跳批改页码，请按指引从「全部书架 → AI 批改」打开对应页码。';
    } else if (routeType === 'studynote_course') {
      const srcDate = item.sourceCourseDate || item.execDate;
      uri = uri || buildStudyNoteUri({ date: srcDate, lessonId: item.sourceLessonId || '', page: item.targetPages?.startPage || null });
      buttonLabel = closedBookLockdown ? '打开 StudyNote 闭卷作答' : '在 StudyNote 打开原课包';
      platformHint = platform === 'tablet'
        ? `将切换 StudyNote 到 ${srcDate} 今日页（暂不直跳页码）；可配合复制定位快速翻页或分屏对照。`
        : `将切换 StudyNote 到 ${srcDate}（暂不直跳页码），请按定位翻到目标页码。`;
    } else if (item.kind === 'exam') {
      buttonLabel = '闭卷考试时段';
      platformHint = '期末考试期间请关闭提示与辅助侧栏。';
    } else if (CALM_KIND_SET.has(item.kind)) {
      buttonLabel = '安心休整';
      platformHint = '';
    }

    return {
      routeType,
      uri,
      supportsDirectPageJump: routeType.startsWith('studynote') ? false : Boolean(fr.supportsDirectPageJump),
      buttonLabel,
      manualSteps: cleanText(fr.manualSteps || defRoute.manualSteps || '', 280),
      copyLocator: cleanText(fr.copyLocator || defRoute.copyLocator || '', 240),
      inkNotice: cleanText(fr.inkNotice || (routeType.startsWith('studynote') ? (defRoute.inkNotice || DEFAULT_INK_NOTICE) : ''), 180),
      labId,
      passageId,
      stage,
      closedBookLockdown,
      platformHint,
    };
  }

  function createTaskEvent(params = {}) {
    const p = params && typeof params === 'object' ? params : {};
    const taskId = cleanText(p.taskId || '', 120);
    const execDate = YMD_RE.test(p.execDate || '') ? p.execDate : '';
    const nextStatus = String(p.nextStatus || '');
    const prevStatus = TASK_STATUS_SET.has(p.prevStatus) ? p.prevStatus : 'planned';
    const actionSource = cleanText(p.actionSource || 'user_manual', 40) || 'user_manual';
    const nowMs = Number.isFinite(Number(p.nowMs)) ? Number(p.nowMs) : Date.now();

    if (!taskId) return { ok: false, error: 'missing_task_id' };
    if (!TASK_STATUS_SET.has(nextStatus)) return { ok: false, error: 'invalid_task_status' };

    // Opening a page, timer expiry, or self-rating NEVER marks a task submitted or completed!
    if (AUTO_FORBIDDEN_SOURCES.has(actionSource) && EXPLICIT_COMPLETION_STATUSES.has(nextStatus)) {
      return { ok: false, error: 'explicit_user_action_required' };
    }
    if (AUTO_FORBIDDEN_SOURCES.has(actionSource) && actionSource !== 'user_manual') {
      return { ok: false, error: 'explicit_user_action_required' };
    }

    const seqToken = p.seq != null
      ? String(p.seq)
      : Math.random().toString(36).slice(2, 8);
    const eventId = cleanText(p.eventId || '', 160)
      || `te:${execDate || 'nodate'}:${taskId}:${nextStatus}:${nowMs}:${seqToken}`;

    return {
      ok: true,
      event: {
        eventId,
        taskId,
        execDate,
        prevStatus,
        nextStatus,
        actionSource,
        device: cleanText(p.device || '', 48),
        at: nowMs,
        note: cleanText(p.note || '', 240),
        ...(p.revertedEventId ? { revertedEventId: cleanText(String(p.revertedEventId), 160) } : {}),
      },
    };
  }

  function applyTaskEvent(taskProgressMap, taskEvents, event, opts = {}) {
    const progress = taskProgressMap && typeof taskProgressMap === 'object' ? { ...taskProgressMap } : {};
    const events = Array.isArray(taskEvents) ? [...taskEvents] : [];
    const options = opts && typeof opts === 'object' ? opts : {};

    if (options.isPreview === true) {
      return { applied: false, reason: 'preview_read_only', taskProgress: progress, taskEvents: events };
    }
    if (!event || typeof event !== 'object' || !event.eventId || !event.taskId || !TASK_STATUS_SET.has(event.nextStatus)) {
      return { applied: false, reason: 'invalid_event', taskProgress: progress, taskEvents: events };
    }
    if (AUTO_FORBIDDEN_SOURCES.has(event.actionSource)) {
      return { applied: false, reason: 'explicit_user_action_required', taskProgress: progress, taskEvents: events };
    }
    if (options.realTodayYmd && YMD_RE.test(options.realTodayYmd) && event.execDate && event.execDate > options.realTodayYmd && !options.allowFuture) {
      return { applied: false, reason: 'preview_read_only', taskProgress: progress, taskEvents: events };
    }
    if (events.some(e => e && e.eventId === event.eventId)) {
      return { applied: false, reason: 'duplicate_event_id', taskProgress: progress, taskEvents: events };
    }

    events.push({ ...event });
    events.sort((a, b) => Number(a.at || 0) - Number(b.at || 0) || String(a.eventId).localeCompare(String(b.eventId)));

    // Recompute task progress deterministically from latest chronological event for this taskId
    const prevRec = progress[event.taskId] || null;
    const taskSpecific = events.filter(e => e && e.taskId === event.taskId);
    const latest = taskSpecific[taskSpecific.length - 1] || event;
    const prevUpdatedAt = Number(prevRec?.updatedAt || 0);
    if (!prevRec || Number(latest.at || 0) >= prevUpdatedAt) {
      progress[event.taskId] = {
        taskId: event.taskId,
        execDate: latest.execDate || prevRec?.execDate || '',
        status: latest.nextStatus,
        updatedAt: Math.max(Number(latest.at || 0), prevUpdatedAt),
        lastEventId: latest.eventId,
        device: latest.device || prevRec?.device || '',
        note: latest.note || '',
      };
    }

    return { applied: true, taskProgress: progress, taskEvents: events };
  }

  function revertLastTaskEvent(taskProgressMap, taskEvents, taskId, opts = {}) {
    const events = Array.isArray(taskEvents) ? taskEvents : [];
    const options = opts && typeof opts === 'object' ? opts : {};
    if (options.isPreview === true) {
      return { applied: false, reason: 'preview_read_only', taskProgress: { ...(taskProgressMap || {}) }, taskEvents: [...events] };
    }
    const matching = events
      .filter(e => e && e.taskId === taskId)
      .sort((a, b) => Number(a.at || 0) - Number(b.at || 0) || String(a.eventId).localeCompare(String(b.eventId)));
    const last = matching[matching.length - 1];
    if (!last) {
      return { applied: false, reason: 'nothing_to_revert', taskProgress: { ...(taskProgressMap || {}) }, taskEvents: [...events] };
    }
    const nowMs = Math.max(Number(options.nowMs || Date.now()), Number(last.at || 0) + 1);
    const created = createTaskEvent({
      taskId,
      execDate: last.execDate || '',
      prevStatus: last.nextStatus,
      nextStatus: last.prevStatus || 'planned',
      actionSource: 'user_undo',
      device: options.device || last.device || '',
      note: options.note || '撤销上次状态变更',
      revertedEventId: last.eventId,
      nowMs,
      eventId: options.eventId || `te:undo:${last.eventId}:${nowMs}`,
    });
    if (!created.ok) {
      return { applied: false, reason: created.error, taskProgress: { ...(taskProgressMap || {}) }, taskEvents: [...events] };
    }
    return applyTaskEvent(taskProgressMap, events, created.event, options);
  }

  // Clamp this session only. Always use the actual day, never the preview date.
  function vocabWindow(timeline, now, preference) {
    const clock = getBeijingClock(now);
    const requested = [5,10,20,30].includes(+preference) ? +preference : 20;
    const start = clock.minutesOfDay;
    const slot = (timeline?.items || []).find(x => x.execDate === clock.ymd &&
      (x.kind === 'vocab' || x.subject === 'vocab') &&
      parseHmToMinutes(x.startTime) <= start && start < parseHmToMinutes(x.endTime));
    if (!slot) return { minutes: requested, seconds: requested * 60 };
    const seconds = Math.min(requested * 60, (parseHmToMinutes(slot.endTime) - start) * 60 - new Date(now).getUTCSeconds());
    return { minutes: Math.ceil(seconds / 60), seconds };
  }

  return {
    vocabWindow,
    TASK_STATUSES,
    TASK_STATUS_META,
    CALM_KINDS,
    STUDY_KINDS,
    SUBJECT_META,
    SOURCE_LABELS,
    getSourceLabel,
    getBeijingClock,
    shiftYmd,
    weekDatesForYmd,
    parseHmToMinutes,
    minutesToHm,
    buildDayTimeline,
    computeNowNext,
    filterItems,
    buildWeekSummary,
    buildDueItems,
    resolveTaskAction,
    createTaskEvent,
    applyTaskEvent,
    revertLastTaskEvent,
    getIndexSyncMeta,
  };
})();

if (typeof window !== 'undefined') window.StudyHubModel = StudyHubModel;
if (typeof globalThis !== 'undefined') globalThis.StudyHubModel = StudyHubModel;
if (typeof module !== 'undefined') module.exports = StudyHubModel;
