'use strict';

// Shared cross-device sync & exam-track analytics model used by both Android Vocab APK and Tablet Reading Studio.
// Single source of truth: app/assets/sync-model.js === tablet-reading/lib/sync-model.js (enforced 1:1 SHA-256).
const SyncModel = (() => {
  const DAY_MS = 86_400_000;
  const BEIJING_DAY_BOUNDARY_MS = 4 * 3_600_000; // Beijing 04:00 (20:00 UTC previous day), matches ReviewRules.day
  const HEURISTIC_WINDOW_MS = 120_000;

  const EXAM_TRACKS = {
    cet4: { id: 'cet4', label: '四级 CET-4', defaultDate: '2026-12-12', defaultBook: 'cet4', focus: '基础词汇覆盖、直接定位速度与常规句意理解' },
    cet6: { id: 'cet6', label: '六级 CET-6', defaultDate: '2026-12-12', defaultBook: 'cet6', focus: '高频学术词、同义替换识别、长段扫读定位与听力反应' },
    kaoyan1: { id: 'kaoyan1', label: '考研英语一', defaultDate: '2027-12-18', defaultBook: 'core', focus: '熟词僻义、超长难句主干与指代、推断题过度推理及态度陷阱' },
    kaoyan2: { id: 'kaoyan2', label: '考研英语二', defaultDate: '2027-12-18', defaultBook: 'core', focus: '核心词汇稳固、细节定位准确率与图表/应用文表达' },
  };

  const ERROR_TAGS = [
    '生词卡壳',
    '熟词僻义',
    '长难句结构',
    '定位偏差',
    '过度推理',
    '选项偷换概念',
    '粗心漏看',
  ];

  const QUESTION_TYPES = ['细节题', '推断题', '主旨题', '态度题', '词义题', '例证题'];

  const LISTENING_ERROR_TAGS = [
    '生词卡壳',
    '连读吞音没听出',
    '同义替换没反应',
    '预读太慢漏听',
    '被原词陷阱带偏',
  ];

  const CAPABILITIES = Object.freeze({
    recognition: '选择识别',
    recall: '主动回忆',
    context: '语境判断',
  });

  const VALID_CAPS = new Set(['recognition', 'recall', 'context', 'enqueue', 'skip', 'early_recheck']);
  const LEGACY_ENQUEUE_RE = /^(?:imp|sprint|kaoyan|mark|note|ear):/;
  const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];
  const ALLOWED_LAB_IDS = new Set([
    'm08_integral_meaning',
    'm06_mvt_secant',
    'ds05_cll',
    'ds05_stack_queue',
    'ds06_circular_queue',
    'ds09_kmp',
    'ds10_tree_heap',
    'co10_cache_tlb',
    'co20_pipeline',
    'os04_sched_pv_banker',
    'cn06_gbn_tcp_cwnd',
  ]);
  const ALLOWED_RELATION_TYPES = new Set([
    'synonym_nuance',
    'polysemy',
    'collocation',
    'example',
    'reading_context',
    'user_note',
    'list',
  ]);
  const ALLOWED_EARLY_HORIZONS = new Set(['later_today', 'tomorrow']);
  const ALLOWED_EARLY_SOURCES = new Set(['pre_rating_star', 'post_rating_star', 'manual', 'reading_context']);
  const RATING_SCHEMA_VERSION = 2;
  const V430_RATING_SCHEMA_CUTOFF_MS = Date.parse('2026-12-25T00:00:00+08:00');
  const ZERO_SAMPLE_TEXT = '暂无样本';
  const VALID_TASK_STATUSES = new Set([
    'planned', 'started', 'submitted', 'ai_pending', 'needs_correction', 'retest', 'independent_pass',
  ]);
  const VALID_VERIFY_STATUSES = new Set(['pending', 'due', 'completed', 'skipped', 'untested']);
  const VALID_SENSE_OUTCOMES = new Set(['firstTryHit', 'firstTryMiss', 'hinted', 'skipped', 'untested', 'pending_review']);
  const SENSE_OUTCOME_LABELS = Object.freeze({
    firstTryHit: '首答想对',
    firstTryMiss: '首答失误',
    hinted: '提示后想起',
    skipped: '已跳过',
    untested: '未测',
    pending_review: '待核',
  });
  const VALID_DRILL_TYPES = new Set(['sentence_sense', 'context_locator', 'collocation_cloze']);
  const DEVICE_LOCAL_PREF_KEYS = Object.freeze([
    'fontSize', 'railWidth', 'panelCollapsed', 'toolPositions', 'devicePrefs',
    'sidebarWidth', 'splitRatio', 'studyHubDevicePrefs', 'localUiPrefs', 'uiPrefs',
  ]);
  const DEVICE_LOCAL_PREF_SET = new Set(DEVICE_LOCAL_PREF_KEYS);
  const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  const SAFE_TOKEN_RE = /^[A-Za-z0-9_.-]{1,80}$/;
  const MAX_SENSES_PER_WORD = 12;
  const MAX_RECORDS_PER_SENSE = 120;
  const MAX_TASK_EVENTS = 4000;
  const MAX_DRAFT_CONFLICTS = 12;
  const MAX_MICRO_DRILL_EVENTS = 1000;
  const MAX_UNDONE_EVENT_IDS = 500;

  function cleanText(val, maxLen = 240) {
    if (typeof val !== 'string') return '';
    return val.trim().slice(0, maxLen);
  }

  // Strict Asia/Shanghai (UTC+8, zero DST) calendar date helper, decoupled from FSRS 04:00 scheduling.
  function shanghaiDate(now = Date.now()) {
    const ms = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const d = new Date(ms + 8 * 3_600_000);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    const weekdayIndex = d.getUTCDay();
    const hour = d.getUTCHours();
    const minute = d.getUTCMinutes();
    const ymd = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return { ymd, year, month, day, weekdayIndex, weekdayLabel: `周${WEEKDAYS_ZH[weekdayIndex]}`, hour, minute };
  }

  function shanghaiDateStr(now = Date.now()) {
    return shanghaiDate(now).ymd;
  }

  function shiftYmd(ymd, deltaDays) {
    const m = typeof ymd === 'string' && YMD_RE.exec(ymd.trim());
    if (!m) return '';
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Math.trunc(Number(deltaDays) || 0)));
    const y = dt.getUTCFullYear();
    const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const da = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${mo}-${da}`;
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

  function validateCourseIndex(raw) {
    let obj = raw;
    if (typeof raw === 'string') {
      try { obj = JSON.parse(raw); } catch (e) { return { valid: false, error: 'invalid_json' }; }
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      return { valid: false, error: 'not_object' };
    }
    if (Number(obj.schemaVersion) !== 2) {
      return { valid: false, error: 'unsupported_schema_version' };
    }
    if (!Array.isArray(obj.days) || !obj.days.length) {
      return { valid: false, error: 'missing_days' };
    }
    const byDate = {};
    const days = [];
    for (const d of obj.days) {
      if (!d || typeof d !== 'object' || typeof d.date !== 'string' || !YMD_RE.test(d.date)) continue;
      if (d.date === '__proto__' || d.date === 'constructor' || d.date === 'prototype') continue;
      if (!byDate[d.date]) {
        byDate[d.date] = d;
        days.push(d);
      }
    }
    if (!days.length) return { valid: false, error: 'no_valid_days' };
    days.sort((a, b) => a.date.localeCompare(b.date));
    const startDate = typeof obj.startDate === 'string' && YMD_RE.test(obj.startDate) ? obj.startDate : days[0].date;
    const endDate = typeof obj.endDate === 'string' && YMD_RE.test(obj.endDate) ? obj.endDate : days[days.length - 1].date;
    const preLaunchDate = typeof obj.preLaunchDate === 'string' && YMD_RE.test(obj.preLaunchDate)
      ? obj.preLaunchDate
      : (obj.preLaunchDay && typeof obj.preLaunchDay.date === 'string' && YMD_RE.test(obj.preLaunchDay.date)
        ? obj.preLaunchDay.date
        : shiftYmd(startDate, -1));
    const postPlanAnchor = typeof obj.postPlanAnchor === 'string' && YMD_RE.test(obj.postPlanAnchor)
      ? obj.postPlanAnchor
      : shiftYmd(endDate, 1);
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
      ...(obj.scheduleMeta && typeof obj.scheduleMeta === 'object' ? { scheduleMeta: obj.scheduleMeta } : {}),
      ...(Array.isArray(obj.campusRules) ? { campusRules: obj.campusRules } : {}),
      days,
      byDate,
    };
  }

  function resolveCourseDay(index, targetYmdOrNow, realNow = Date.now()) {
    const validated = index && index.valid && index.byDate ? index : validateCourseIndex(index);
    const realTodayYmd = shanghaiDateStr(realNow);
    let requestedYmd = realTodayYmd;
    if (typeof targetYmdOrNow === 'string' && YMD_RE.test(targetYmdOrNow.trim())) {
      requestedYmd = targetYmdOrNow.trim();
    } else if (typeof targetYmdOrNow === 'number' && Number.isFinite(targetYmdOrNow)) {
      requestedYmd = shanghaiDateStr(targetYmdOrNow);
    }
    const isToday = requestedYmd === realTodayYmd;
    const isFuture = requestedYmd > realTodayYmd;
    const isPast = requestedYmd < realTodayYmd;
    const weekDates = weekDatesForYmd(requestedYmd);

    if (!validated.valid) {
      return {
        status: 'invalid_index',
        requestedYmd,
        realTodayYmd,
        isToday,
        isFuture,
        isPast,
        day: null,
        prevDate: shiftYmd(requestedYmd, -1),
        nextDate: shiftYmd(requestedYmd, 1),
        weekDates,
        isRestDay: false,
        isFinalsDay: false,
        isTestDay: false,
        isFinalCheckDay: false,
        morningVocabMinutes: 30,
      };
    }

    const found = validated.byDate[requestedYmd] || null;
    if (found) {
      const dt = found.dayType || 'teaching';
      return {
        status: 'in_plan',
        requestedYmd,
        realTodayYmd,
        isToday,
        isFuture,
        isPast,
        day: found,
        prevDate: found.previousDate || shiftYmd(requestedYmd, -1),
        nextDate: found.nextDate || shiftYmd(requestedYmd, 1),
        weekDates,
        isRestDay: dt === 'rest',
        isFinalsDay: dt === 'finals',
        isTestDay: dt === 'test',
        isFinalCheckDay: dt === 'final_check',
        morningVocabMinutes: dt === 'rest' ? 0 : Number(found.morningVocabMinutes ?? 30),
        planVersion: validated.planVersion,
        visibility: validated.visibility,
      };
    }

    if (requestedYmd === validated.preLaunchDate) {
      const preDay = validated.preLaunchDay || {
        date: requestedYmd,
        weekday: shanghaiDate(Date.parse(`${requestedYmd}T04:00:00Z`)).weekdayLabel,
        dayIndex: 0,
        dayType: 'pre_launch',
        phaseLabel: '正式开工前夜',
        coreGoal: '核对学习节奏与工具状态，准备按 82 天主线正式开工。',
        windows: [],
        totalNetMinutes: 0,
        morningVocabMinutes: 30,
        nextDate: validated.startDate,
        lessons: [],
      };
      return {
        status: 'pre_launch',
        requestedYmd,
        realTodayYmd,
        isToday,
        isFuture,
        isPast,
        day: preDay,
        prevDate: null,
        nextDate: validated.startDate,
        weekDates,
        isRestDay: false,
        isFinalsDay: false,
        isTestDay: false,
        isFinalCheckDay: false,
        morningVocabMinutes: Number(preDay.morningVocabMinutes ?? 30),
        planVersion: validated.planVersion,
        visibility: validated.visibility,
      };
    }

    if (requestedYmd < validated.startDate) {
      return {
        status: 'before_plan',
        requestedYmd,
        realTodayYmd,
        isToday,
        isFuture,
        isPast,
        day: null,
        prevDate: null,
        nextDate: validated.preLaunchDate || validated.startDate,
        firstDate: validated.startDate,
        weekDates,
        isRestDay: false,
        isFinalsDay: false,
        isTestDay: false,
        isFinalCheckDay: false,
        morningVocabMinutes: 30,
        planVersion: validated.planVersion,
        visibility: validated.visibility,
      };
    }

    return {
      status: 'post_plan',
      requestedYmd,
      realTodayYmd,
      isToday,
      isFuture,
      isPast,
      day: null,
      prevDate: validated.endDate,
      nextDate: null,
      postPlanAnchor: validated.postPlanAnchor,
      postPlanInfo: validated.postPlanInfo || {
        anchorDate: validated.postPlanAnchor,
        title: '一轮总验收后衔接',
        summary: '保留全部历史学习记录与 FSRS 进度，转入查漏补缺与下阶段复习。',
      },
      weekDates,
      isRestDay: false,
      isFinalsDay: false,
      isTestDay: false,
      isFinalCheckDay: false,
      morningVocabMinutes: 30,
      planVersion: validated.planVersion,
      visibility: validated.visibility,
    };
  }

  function safeParam(val, pattern = SAFE_TOKEN_RE) {
    if (typeof val !== 'string') return '';
    const v = val.trim();
    if (!v || v.includes('..') || v.includes('\\') || v.includes('@')) return '';
    return pattern.test(v) ? v : '';
  }

  function buildQuery(pairs) {
    const out = [];
    for (const [k, v] of pairs) {
      if (v != null && String(v) !== '') out.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
    }
    return out.join('&');
  }

  function buildReadingStudioUrl(baseUrl, params = {}) {
    const rawBase = typeof baseUrl === 'string' && baseUrl.trim() ? baseUrl.trim() : 'https://newhack-cpu.github.io/reading-studio/';
    const allowedBase = rawBase.startsWith('https://newhack-cpu.github.io/reading-studio/') || rawBase.startsWith('file://');
    const cleanBase = (allowedBase && !rawBase.includes('..') && !rawBase.includes('@')) ? rawBase.split('#')[0].split('?')[0] : 'https://newhack-cpu.github.io/reading-studio/';
    const p = params && typeof params === 'object' ? params : {};
    const date = safeParam(p.date, YMD_RE);
    const topic = ALLOWED_LAB_IDS.has(p.topic || p.labId) ? (p.topic || p.labId) : '';
    const passage = safeParam(p.passage || p.passageId, /^[a-z0-9-]{3,40}$/);
    const stage = ['first_attempt', 'intensive', 'review'].includes(p.stage) ? p.stage : '';
    const mode = ['independent_test', 'study'].includes(p.mode) ? p.mode : '';

    if (p.route === 'lab' || topic) {
      const q = buildQuery([['topic', topic], ['date', date]]);
      return `${cleanBase}#lab${q ? `?${q}` : ''}`;
    }
    if (p.route === 'read' || passage) {
      const q = buildQuery([['passage', passage], ['stage', stage], ['mode', mode], ['date', date]]);
      return `${cleanBase}#read${q ? `?${q}` : ''}`;
    }
    const q = buildQuery([['date', date]]);
    return `${cleanBase}#today${q ? `?${q}` : ''}`;
  }

  function buildVocabDeepLink(params = {}) {
    const p = params && typeof params === 'object' ? params : {};
    const route = ['today', 'quiz', 'study'].includes(p.route) ? p.route : 'today';
    const date = safeParam(p.date, YMD_RE);
    const mode = ['morning', 'main', 'test', 'short_answer', 'spelling', 'context', 'review', 'synonym', 'collocation', 'polysemy'].includes(p.mode) ? p.mode : '';
    const lessonId = safeParam(p.lessonId);
    const unit = safeParam(p.unit);
    const book = ['core', 'newSyllabus', 'kaoyan', 'personal', 'cet6', 'phrases'].includes(p.book) ? p.book : '';
    const word = safeParam(p.word, /^[A-Za-z][A-Za-z0-9' -]{0,59}$/);
    const q = buildQuery([
      ['date', date],
      ['mode', mode],
      ['lessonId', lessonId],
      ['unit', unit],
      ['book', book],
      ['word', word],
    ]);
    return `cet6cards://${route}${q ? `?${q}` : ''}`;
  }

  function buildStudyNoteDeepLink(params = {}) {
    const p = params && typeof params === 'object' ? params : {};
    const date = safeParam(p.date, YMD_RE);
    const lessonId = safeParam(p.lessonId);
    const pageNum = Number(p.page);
    const page = Number.isInteger(pageNum) && pageNum >= 1 && pageNum <= 500 ? String(pageNum) : '';
    const q = buildQuery([['date', date], ['lessonId', lessonId], ['page', page]]);
    return `studynote://today${q ? `?${q}` : ''}`;
  }

  function parseDeepLinkParams(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim() || rawUrl.length > 2048) {
      return { valid: false };
    }
    const raw = rawUrl.trim();
    if (raw.includes('..') || raw.includes('\\') || raw.includes('@') || /(?:ghp_|github_pat_)/i.test(raw)) {
      return { valid: false };
    }
    let scheme = '';
    let route = 'today';
    let queryStr = '';

    const schemeMatch = /^([a-z][a-z0-9+.-]*):\/\//i.exec(raw);
    if (schemeMatch) {
      scheme = schemeMatch[1].toLowerCase();
      if (!['cet6cards', 'studynote', 'https', 'http', 'file'].includes(scheme)) return { valid: false };
      if (scheme === 'cet6cards' || scheme === 'studynote') {
        const rest = raw.slice(schemeMatch[0].length);
        const [hostAndPath, qs = ''] = rest.split('?');
        route = (hostAndPath.split('/')[0] || 'today').toLowerCase();
        queryStr = qs.split('#')[0];
      } else {
        if (scheme === 'https' || scheme === 'http') {
          const rest = raw.slice(schemeMatch[0].length);
          const host = (rest.split(/[/?#]/)[0] || '').toLowerCase();
          const isLocal = host === 'localhost' || host.startsWith('localhost:') || host === '127.0.0.1' || host.startsWith('127.0.0.1:');
          const isOfficial = scheme === 'https' && host === 'newhack-cpu.github.io';
          if (!isOfficial && !isLocal) return { valid: false };
        }
        const hashIdx = raw.indexOf('#');
        if (hashIdx >= 0) {
          const hashPart = raw.slice(hashIdx + 1);
          const [hRoute, hQs = ''] = hashPart.split('?');
          route = (hRoute || 'today').replace(/^\/+/, '').toLowerCase();
          queryStr = hQs;
        } else {
          const qIdx = raw.indexOf('?');
          queryStr = qIdx >= 0 ? raw.slice(qIdx + 1) : '';
        }
      }
    } else if (raw.startsWith('#')) {
      const [hRoute, hQs = ''] = raw.slice(1).split('?');
      route = (hRoute || 'today').replace(/^\/+/, '').toLowerCase();
      queryStr = hQs;
    } else if (raw.startsWith('?')) {
      queryStr = raw.slice(1);
    } else {
      return { valid: false };
    }

    const FORBIDDEN_KEY_RE = /^(?:token|pat|password|passwd|secret|apikey|api_key|auth|authorization|cookie|bearer|key)$/i;
    const kv = {};
    if (queryStr) {
      for (const pair of queryStr.split('&')) {
        if (!pair) continue;
        const eq = pair.indexOf('=');
        let k = '';
        let v = '';
        try {
          k = decodeURIComponent(eq >= 0 ? pair.slice(0, eq) : pair).trim();
          v = eq >= 0 ? decodeURIComponent(pair.slice(eq + 1)).trim() : '';
        } catch (err) {
          return { valid: false };
        }
        if (FORBIDDEN_KEY_RE.test(k) || v.includes('..') || v.includes('\\') || v.includes('@')) {
          return { valid: false };
        }
        if (['date', 'mode', 'lessonId', 'unit', 'passage', 'stage', 'topic', 'labId', 'book', 'word', 'page'].includes(k)) {
          kv[k] = v;
        }
      }
    }

    const date = safeParam(kv.date || '', YMD_RE);
    const mode = ['morning', 'main', 'test', 'short_answer', 'spelling', 'context', 'review', 'synonym', 'collocation', 'polysemy', 'independent_test', 'study'].includes(kv.mode) ? kv.mode : '';
    const lessonId = safeParam(kv.lessonId || '');
    const unit = safeParam(kv.unit || '');
    const passage = safeParam(kv.passage || '', /^[a-z0-9-]{3,40}$/);
    const stage = ['first_attempt', 'intensive', 'review'].includes(kv.stage) ? kv.stage : '';
    const topic = ALLOWED_LAB_IDS.has(kv.topic || kv.labId) ? (kv.topic || kv.labId) : '';
    const book = ['core', 'newSyllabus', 'kaoyan', 'personal', 'cet6', 'phrases'].includes(kv.book) ? kv.book : '';
    const word = safeParam(kv.word || '', /^[A-Za-z][A-Za-z0-9' -]{0,59}$/);
    const pageNum = Number(kv.page);
    const page = Number.isInteger(pageNum) && pageNum >= 1 && pageNum <= 500 ? pageNum : null;

    if (!['today', 'quiz', 'study', 'read', 'lab'].includes(route)) route = passage ? 'read' : (topic ? 'lab' : 'today');
    return { valid: true, scheme, route, date, mode, lessonId, unit, passage, stage, topic, book, word, page };
  }

  function makeSenseKey(entry) {
    if (!entry || typeof entry !== 'object') return '';
    const rel = ALLOWED_RELATION_TYPES.has(entry.relationType) ? entry.relationType : 'user_note';
    const src = normWord(entry.sourceWord || entry.contextLocation || '');
    const pos = normWord(entry.pos || '').replace(/\.$/, '');
    const sense = cleanText(entry.targetSense || entry.gloss || '', 48).toLowerCase().replace(/\s+/g, ' ');
    return `${rel}|${src}|${pos}|${sense}`;
  }

  function normalizeCollectedSense(raw, fallbackDevice = '') {
    if (!raw || typeof raw !== 'object') return null;
    const targetSense = cleanText(raw.targetSense || '', 240);
    if (!targetSense) return null;
    const relationType = ALLOWED_RELATION_TYPES.has(raw.relationType) ? raw.relationType : 'user_note';
    const pos = cleanText(raw.pos || '', 24);
    const sourceWord = cleanText(raw.sourceWord || '', 80);
    const contextLocation = cleanText(raw.contextLocation || '', 160);
    const phraseOrExample = cleanText(raw.phraseOrExample || '', 240);
    const zhExample = cleanText(raw.zhExample || '', 240);
    const sourceVersion = cleanText(raw.sourceVersion || '', 40);
    const senseKey = cleanText(raw.senseKey || '', 160) || makeSenseKey({ relationType, sourceWord, contextLocation, pos, targetSense });
    const collectedAt = Math.max(0, Number(raw.collectedAt || raw.updatedAt || 0));
    const updatedAt = Math.max(collectedAt, Number(raw.updatedAt || raw.collectedAt || 0));
    const device = cleanText(raw.device || fallbackDevice || '', 40);
    return {
      senseKey,
      pos,
      targetSense,
      phraseOrExample,
      zhExample,
      sourceWord,
      contextLocation,
      relationType,
      sourceVersion,
      collectedAt,
      updatedAt,
      device,
      archived: Boolean(raw.archived),
    };
  }

  function extractShorthandSenses(item) {
    if (!item || typeof item !== 'object') return [];
    const list = Array.isArray(item.collectedSenses) ? [...item.collectedSenses] : [];
    if (typeof item.targetSense === 'string' && item.targetSense.trim()) {
      list.push({
        pos: item.pos || '',
        targetSense: item.targetSense,
        phraseOrExample: item.phraseOrExample || item.sentence || item.phrase || '',
        zhExample: item.zhExample || item.zh || '',
        sourceWord: item.sourceWord || item.sourcePassageId || '',
        contextLocation: item.contextLocation || item.sourceTitle || '',
        relationType: item.relationType || (item.sourceTitle || item.sentence ? 'reading_context' : 'user_note'),
        sourceVersion: item.sourceVersion || '',
        collectedAt: item.collectedAt || item.updatedAt || 0,
        updatedAt: item.updatedAt || item.collectedAt || 0,
        device: item.device || '',
        archived: false,
      });
    }
    return list;
  }

  function mergeCollectedSenses(listA, listB) {
    const map = new Map();
    for (const raw of [...(Array.isArray(listA) ? listA : []), ...(Array.isArray(listB) ? listB : [])]) {
      const s = normalizeCollectedSense(raw);
      if (!s) continue;
      const prev = map.get(s.senseKey);
      if (!prev) {
        map.set(s.senseKey, s);
      } else {
        const pt = Number(prev.updatedAt || 0);
        const st = Number(s.updatedAt || 0);
        const sWins = st !== pt ? st > pt : stableCanonical(s) > stableCanonical(prev);
        const newer = sWins ? s : prev;
        const older = sWins ? prev : s;
        const times = [prev.collectedAt, s.collectedAt].filter(t => t > 0);
        map.set(s.senseKey, {
          ...older,
          ...newer,
          collectedAt: times.length ? Math.min(...times) : 0,
          updatedAt: Math.max(pt, st),
          archived: st === pt ? Boolean(prev.archived && s.archived) : Boolean(newer.archived),
        });
      }
    }
    const merged = [...map.values()].sort((x, y) => (y.updatedAt || 0) - (x.updatedAt || 0) || x.senseKey.localeCompare(y.senseKey));
    return merged.slice(0, MAX_SENSES_PER_WORD);
  }

  function normalizeEarlyReviewPref(raw, fallbackWordId = '') {
    if (!raw || typeof raw !== 'object') return null;
    const wordId = cleanText(String(raw.wordId || fallbackWordId || ''), 120);
    if (!wordId) return null;
    const horizon = ALLOWED_EARLY_HORIZONS.has(raw.horizon) ? raw.horizon : 'later_today';
    const source = ALLOWED_EARLY_SOURCES.has(raw.source) ? raw.source : 'manual';
    const targetAt = Math.max(0, Number(raw.targetAt || 0));
    const targetDate = typeof raw.targetDate === 'string' && YMD_RE.test(raw.targetDate)
      ? raw.targetDate
      : (targetAt ? shanghaiDateStr(targetAt) : '');
    const updatedAt = Math.max(0, Number(raw.updatedAt || targetAt || 0));
    return {
      wordId,
      word: cleanText(raw.word || '', 120),
      horizon,
      targetAt,
      targetDate,
      source,
      reason: cleanText(raw.reason || '想早点再练', 60) || '想早点再练',
      active: Boolean(raw.active),
      completedAt: Math.max(0, Number(raw.completedAt || 0)),
      updatedAt,
      device: cleanText(raw.device || '', 40),
    };
  }

  function mergeEarlyReviewPrefs(mapA, mapB) {
    const a = mapA && typeof mapA === 'object' && !Array.isArray(mapA) ? mapA : {};
    const b = mapB && typeof mapB === 'object' && !Array.isArray(mapB) ? mapB : {};
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => k && k !== '__proto__' && k !== 'constructor' && k !== 'prototype').sort();
    const out = {};
    for (const key of keys) {
      const pa = normalizeEarlyReviewPref(a[key], key);
      const pb = normalizeEarlyReviewPref(b[key], key);
      if (!pa && !pb) continue;
      if (!pa) { out[key] = pb; continue; }
      if (!pb) { out[key] = pa; continue; }
      const pickB = pb.updatedAt !== pa.updatedAt ? pb.updatedAt > pa.updatedAt : stableCanonical(pb) > stableCanonical(pa);
      const newer = pickB ? pb : pa;
      const older = pickB ? pa : pb;
      out[key] = {
        ...older,
        ...newer,
        completedAt: Math.max(pa.completedAt || 0, pb.completedAt || 0),
        updatedAt: Math.max(pa.updatedAt || 0, pb.updatedAt || 0),
      };
    }
    return out;
  }

  function resolveRatingSchemaVersion(event) {
    if (!event || typeof event !== 'object') return 1;
    if (event.ratingSchemaVersion != null && Number.isFinite(Number(event.ratingSchemaVersion))) {
      return Number(event.ratingSchemaVersion) >= 2 ? 2 : 1;
    }
    const t = Number(event.t || 0);
    const mode = String(event.mode || '');
    if (event.cap === 'recall' && (mode === 'card_flip' || mode === 'card_flip_recall' || mode === 'card_listen_recall') && t >= V430_RATING_SCHEMA_CUTOFF_MS) {
      return 2;
    }
    return 1;
  }

  function normalizeSenseRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const eventId = cleanText(String(raw.eventId || ''), 160);
    if (!eventId) return null;
    const outcome = VALID_SENSE_OUTCOMES.has(raw.outcome) ? raw.outcome : 'untested';
    const sawAnswerFirst = Boolean(raw.sawAnswerFirst);
    const independentFirstAttempt = raw.independentFirstAttempt === true
      ? !sawAnswerFirst
      : (!sawAnswerFirst && (outcome === 'firstTryHit' || outcome === 'firstTryMiss'));
    const confirmedAt = Math.max(0, Number(raw.confirmedAt || 0));
    return {
      eventId,
      stage: cleanText(String(raw.stage || 'day1'), 40) || 'day1',
      outcome,
      sawAnswerFirst,
      independentFirstAttempt,
      isolatedHit: Boolean(raw.isolatedHit),
      responseText: cleanText(String(raw.responseText || ''), 240),
      cueText: cleanText(String(raw.cueText || ''), 240),
      sentenceId: cleanText(String(raw.sentenceId || ''), 80),
      device: cleanText(String(raw.device || ''), 48),
      at: Math.max(0, Number(raw.at || 0)),
      ...(raw.confirmedByUser ? { confirmedByUser: true } : {}),
      ...(confirmedAt > 0 ? { confirmedAt } : {}),
    };
  }

  function pickSenseRecord(a, b) {
    if (!a) return b;
    if (!b) return a;
    // Resolved verdict always beats unconfirmed 'pending_review'
    const ra = a.outcome === 'pending_review' ? 0 : 1;
    const rb = b.outcome === 'pending_review' ? 0 : 1;
    if (ra !== rb) return rb > ra ? b : a;
    const ca = Number(a.confirmedAt || 0);
    const cb = Number(b.confirmedAt || 0);
    if (ca !== cb) return cb > ca ? b : a;
    const ta = Number(a.at || 0);
    const tb = Number(b.at || 0);
    if (ta !== tb) return tb > ta ? b : a;
    return stableCanonical(b) > stableCanonical(a) ? b : a;
  }

  function deriveContextPriorityFromRecords(records, isolatedHit) {
    let val = null;
    let at = 0;
    for (const r of (Array.isArray(records) ? records : [])) {
      if (!r || typeof r !== 'object') continue;
      const effAt = Math.max(Number(r.confirmedAt || 0), Number(r.at || 0));
      if (!r.sawAnswerFirst && r.outcome === 'firstTryHit' && r.stage === 'day7') {
        val = false;
        at = Math.max(at, effAt);
      } else if (isolatedHit && !r.sawAnswerFirst && r.outcome === 'firstTryMiss' && (r.stage === 'day1' || r.stage === 'day7' || r.stage === 'context' || r.stage === 'transfer')) {
        val = true;
        at = Math.max(at, effAt);
      }
    }
    return { hasSignal: val !== null, value: Boolean(val), at };
  }

  function normalizeSenseEvidenceEntry(raw, fallbackSenseId = '') {
    if (!raw || typeof raw !== 'object') return null;
    const senseId = cleanText(String(raw.senseId || fallbackSenseId || ''), 140);
    if (!senseId || senseId === '__proto__' || senseId === 'constructor' || senseId === 'prototype') return null;
    const recMap = new Map();
    for (const r of (Array.isArray(raw.records) ? raw.records : [])) {
      const nr = normalizeSenseRecord(r);
      if (!nr) continue;
      const prev = recMap.get(nr.eventId);
      recMap.set(nr.eventId, prev ? pickSenseRecord(prev, nr) : nr);
    }
    const records = [...recMap.values()]
      .sort((x, y) => (x.at || 0) - (y.at || 0) || x.eventId.localeCompare(y.eventId))
      .slice(-MAX_RECORDS_PER_SENSE);
    const lastRec = records.length ? records[records.length - 1] : null;
    const maxRecAt = lastRec ? Math.max(Number(lastRec.at || 0), Number(lastRec.confirmedAt || 0)) : 0;
    const updatedAt = Math.max(Number(raw.updatedAt || 0), maxRecAt);
    const isolatedHit = Boolean(raw.isolatedHit || records.some(r => r.isolatedHit));
    const derivedCp = deriveContextPriorityFromRecords(records, isolatedHit);
    const rawCpAt = Math.max(0, Number(raw.contextPriorityUpdatedAt || 0));
    let contextPriority;
    let contextPriorityUpdatedAt;
    if (derivedCp.hasSignal && derivedCp.at >= rawCpAt) {
      contextPriority = derivedCp.value;
      contextPriorityUpdatedAt = derivedCp.at;
    } else if (rawCpAt > 0) {
      contextPriority = Boolean(raw.contextPriority);
      contextPriorityUpdatedAt = rawCpAt;
    } else {
      contextPriority = Boolean(raw.contextPriority);
      contextPriorityUpdatedAt = contextPriority ? updatedAt : 0;
    }
    let indepCount = 0;
    let indepHits = 0;
    for (const r of records) {
      if (r.independentFirstAttempt) {
        indepCount++;
        if (r.outcome === 'firstTryHit') indepHits++;
      }
    }
    if (!records.length) {
      indepCount = Math.max(0, Math.trunc(Number(raw.independentFirstAttemptCount || 0)));
      indepHits = Math.max(0, Math.trunc(Number(raw.independentFirstAttemptHits || 0)));
    }
    const lastOutcome = VALID_SENSE_OUTCOMES.has(raw.lastOutcome) ? raw.lastOutcome : (lastRec ? lastRec.outcome : 'untested');
    const lastOutcomeLabel = cleanText(String(raw.lastOutcomeLabel || SENSE_OUTCOME_LABELS[lastOutcome] || ''), 48);
    return {
      senseId,
      wordId: cleanText(String(raw.wordId || ''), 120),
      word: cleanText(String(raw.word || ''), 120),
      pos: cleanText(String(raw.pos || ''), 24),
      meaningZh: cleanText(String(raw.meaningZh || ''), 240),
      isolatedHit,
      contextPriority,
      contextPriorityUpdatedAt,
      priorityTag: contextPriority ? 'context_priority' : '',
      diagnosticTag: cleanText(String(raw.diagnosticTag || ''), 64),
      diagnosticLabel: cleanText(String(raw.diagnosticLabel || ''), 64),
      independentFirstAttemptCount: indepCount,
      independentFirstAttemptHits: indepHits,
      lastOutcome,
      lastOutcomeLabel,
      lastStage: cleanText(String(raw.lastStage || (lastRec ? lastRec.stage : '')), 40),
      updatedAt,
      records,
    };
  }

  function mergeSenseEvidence(mapA, mapB) {
    const a = mapA && typeof mapA === 'object' && !Array.isArray(mapA) ? mapA : {};
    const b = mapB && typeof mapB === 'object' && !Array.isArray(mapB) ? mapB : {};
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])]
      .filter(k => k && k !== '__proto__' && k !== 'constructor' && k !== 'prototype')
      .sort();
    const out = {};
    for (const senseId of keys) {
      const ea = normalizeSenseEvidenceEntry(a[senseId], senseId);
      const eb = normalizeSenseEvidenceEntry(b[senseId], senseId);
      if (!ea && !eb) continue;
      if (!ea) { out[senseId] = eb; continue; }
      if (!eb) { out[senseId] = ea; continue; }
      // Strict eventId dedup: pulling twice NEVER double-counts first attempts; distinct re-practice eventIds are preserved.
      const recMap = new Map();
      for (const r of [...ea.records, ...eb.records]) {
        const prev = recMap.get(r.eventId);
        recMap.set(r.eventId, prev ? pickSenseRecord(prev, r) : r);
      }
      const records = [...recMap.values()]
        .sort((x, y) => (x.at || 0) - (y.at || 0) || x.eventId.localeCompare(y.eventId))
        .slice(-MAX_RECORDS_PER_SENSE);
      const pickB = eb.updatedAt !== ea.updatedAt ? eb.updatedAt > ea.updatedAt : stableCanonical(eb) > stableCanonical(ea);
      const newer = pickB ? eb : ea;
      const older = pickB ? ea : eb;
      const lastRec = records.length ? records[records.length - 1] : null;
      const isolatedHit = Boolean(ea.isolatedHit || eb.isolatedHit || records.some(r => r.isolatedHit));

      // Non-sticky LWW contextPriority: Day-7 clearance stays cleared after sync!
      const derivedCp = deriveContextPriorityFromRecords(records, isolatedHit);
      const cpCandidates = [];
      if (ea.contextPriorityUpdatedAt > 0) cpCandidates.push({ val: Boolean(ea.contextPriority), at: ea.contextPriorityUpdatedAt, rank: 1 });
      if (eb.contextPriorityUpdatedAt > 0) cpCandidates.push({ val: Boolean(eb.contextPriority), at: eb.contextPriorityUpdatedAt, rank: 1 });
      if (derivedCp.hasSignal) cpCandidates.push({ val: derivedCp.value, at: derivedCp.at, rank: 2 });
      let contextPriority;
      let contextPriorityUpdatedAt;
      if (cpCandidates.length) {
        cpCandidates.sort((x, y) => (y.at - x.at) || (y.rank - x.rank) || (Number(x.val) - Number(y.val)));
        contextPriority = cpCandidates[0].val;
        contextPriorityUpdatedAt = cpCandidates[0].at;
      } else {
        contextPriority = Boolean(newer.contextPriority);
        contextPriorityUpdatedAt = contextPriority ? Math.max(ea.updatedAt || 0, eb.updatedAt || 0) : 0;
      }

      let indepCount = 0;
      let indepHits = 0;
      for (const r of records) {
        if (r.independentFirstAttempt) {
          indepCount++;
          if (r.outcome === 'firstTryHit') indepHits++;
        }
      }
      if (!records.length) {
        indepCount = Math.max(ea.independentFirstAttemptCount || 0, eb.independentFirstAttemptCount || 0);
        indepHits = Math.max(ea.independentFirstAttemptHits || 0, eb.independentFirstAttemptHits || 0);
      }

      let diagnosticTag = newer.diagnosticTag || older.diagnosticTag || '';
      let diagnosticLabel = newer.diagnosticLabel || older.diagnosticLabel || '';
      if (lastRec && lastRec.stage === 'day1' && lastRec.outcome === 'firstTryMiss' && records.some(r => r.sawAnswerFirst)) {
        diagnosticTag = 'next_day_first_try_miss';
        diagnosticLabel = '隔日首答失误';
      } else if (lastRec && !lastRec.sawAnswerFirst && lastRec.outcome === 'firstTryHit') {
        diagnosticTag = 'independent_transfer_hit';
        diagnosticLabel = '独立迁移通过';
      }
      const lastOutcome = lastRec ? lastRec.outcome : (newer.lastOutcome || older.lastOutcome);
      const lastOutcomeLabel = SENSE_OUTCOME_LABELS[lastOutcome] || newer.lastOutcomeLabel || older.lastOutcomeLabel || '';
      out[senseId] = {
        senseId,
        wordId: newer.wordId || older.wordId,
        word: newer.word || older.word,
        pos: newer.pos || older.pos,
        meaningZh: newer.meaningZh || older.meaningZh,
        isolatedHit,
        contextPriority,
        contextPriorityUpdatedAt,
        priorityTag: contextPriority ? 'context_priority' : '',
        diagnosticTag,
        diagnosticLabel,
        independentFirstAttemptCount: indepCount,
        independentFirstAttemptHits: indepHits,
        lastOutcome,
        lastOutcomeLabel,
        lastStage: lastRec ? lastRec.stage : (newer.lastStage || older.lastStage),
        updatedAt: Math.max(ea.updatedAt || 0, eb.updatedAt || 0, lastRec ? Math.max(lastRec.at || 0, lastRec.confirmedAt || 0) : 0),
        records,
      };
    }
    return out;
  }

  function normalizeVerifyQueueItem(raw, fallbackKey = '') {
    if (!raw || typeof raw !== 'object') return null;
    const queueKey = cleanText(String(raw.queueKey || fallbackKey || ''), 160);
    if (!queueKey || queueKey === '__proto__' || queueKey === 'constructor' || queueKey === 'prototype') return null;
    const status = VALID_VERIFY_STATUSES.has(raw.status) ? raw.status : 'pending';
    const createdAt = Math.max(0, Number(raw.createdAt || raw.updatedAt || 0));
    const updatedAt = Math.max(createdAt, Number(raw.updatedAt || raw.createdAt || 0));
    const expiresAt = Math.max(0, Number(raw.expiresAt || 0));
    const priority = Number.isFinite(Number(raw.priority)) ? Number(raw.priority) : null;
    const outcomeLabel = cleanText(String(raw.outcomeLabel || ''), 48);
    return {
      queueKey,
      wordId: cleanText(String(raw.wordId || ''), 120),
      word: cleanText(String(raw.word || ''), 120),
      senseId: cleanText(String(raw.senseId || ''), 140),
      stage: cleanText(String(raw.stage || 'day1'), 40) || 'day1',
      dueDateYmd: typeof raw.dueDateYmd === 'string' && YMD_RE.test(raw.dueDateYmd) ? raw.dueDateYmd : '',
      status,
      reason: cleanText(String(raw.reason || ''), 80),
      createdAt,
      updatedAt,
      completedEventId: raw.completedEventId ? cleanText(String(raw.completedEventId), 160) : null,
      ...(expiresAt > 0 ? { expiresAt } : {}),
      ...(priority !== null ? { priority } : {}),
      ...(outcomeLabel ? { outcomeLabel } : {}),
      ...(typeof raw.skippable === 'boolean' ? { skippable: raw.skippable } : {}),
    };
  }

  function mergeVerifyQueue(mapA, mapB) {
    const a = mapA && typeof mapA === 'object' && !Array.isArray(mapA) ? mapA : {};
    const b = mapB && typeof mapB === 'object' && !Array.isArray(mapB) ? mapB : {};
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])]
      .filter(k => k && k !== '__proto__' && k !== 'constructor' && k !== 'prototype')
      .sort();
    const out = {};
    const statusRank = st => (st === 'completed' ? 4 : st === 'skipped' ? 3 : st === 'untested' ? 2 : st === 'due' ? 1 : 0);
    for (const qk of keys) {
      const qa = normalizeVerifyQueueItem(a[qk], qk);
      const qb = normalizeVerifyQueueItem(b[qk], qk);
      if (!qa && !qb) continue;
      if (!qa) { out[qk] = qb; continue; }
      if (!qb) { out[qk] = qa; continue; }
      const ra = statusRank(qa.status);
      const rb = statusRank(qb.status);
      let pickB;
      if (ra !== rb && (qa.status === 'completed' || qb.status === 'completed')) pickB = rb > ra;
      else if (qb.updatedAt !== qa.updatedAt) pickB = qb.updatedAt > qa.updatedAt;
      else if (ra !== rb) pickB = rb > ra;
      else pickB = stableCanonical(qb) > stableCanonical(qa);
      const newer = pickB ? qb : qa;
      const older = pickB ? qa : qb;
      const createdTimes = [qa.createdAt, qb.createdAt].filter(t => t > 0);
      const expiresAt = Math.max(Number(qa.expiresAt || 0), Number(qb.expiresAt || 0));
      out[qk] = {
        ...older,
        ...newer,
        createdAt: createdTimes.length ? Math.min(...createdTimes) : 0,
        updatedAt: Math.max(qa.updatedAt || 0, qb.updatedAt || 0),
        completedEventId: newer.completedEventId || older.completedEventId || null,
        ...(expiresAt > 0 ? { expiresAt } : {}),
      };
    }
    return out;
  }

  function normalizeMicroDrillEvent(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const eventId = cleanText(String(raw.eventId || ''), 160);
    if (!eventId) return null;
    const drillType = VALID_DRILL_TYPES.has(raw.drillType) ? raw.drillType : 'sentence_sense';
    const outcome = VALID_SENSE_OUTCOMES.has(raw.outcome) ? raw.outcome : 'untested';
    return {
      eventId,
      drillType,
      wordId: cleanText(String(raw.wordId || ''), 120),
      word: cleanText(String(raw.word || ''), 120),
      senseId: cleanText(String(raw.senseId || ''), 140),
      outcome,
      responseText: cleanText(String(raw.responseText || ''), 200),
      at: Math.max(0, Number(raw.at || 0)),
      ...(Number.isInteger(raw.itemIndex) ? { itemIndex: raw.itemIndex } : {}),
      ...(typeof raw.matched === 'boolean' ? { matched: raw.matched } : {}),
    };
  }

  function mergeMicroDrillEvents(listA, listB) {
    const map = new Map();
    for (const raw of [...(Array.isArray(listA) ? listA : []), ...(Array.isArray(listB) ? listB : [])]) {
      const ev = normalizeMicroDrillEvent(raw);
      if (!ev) continue;
      const prev = map.get(ev.eventId);
      if (!prev) map.set(ev.eventId, ev);
      else {
        const ra = prev.outcome === 'pending_review' ? 0 : 1;
        const rb = ev.outcome === 'pending_review' ? 0 : 1;
        const evWins = ra !== rb ? rb > ra : (ev.at !== prev.at ? ev.at > prev.at : stableCanonical(ev) > stableCanonical(prev));
        map.set(ev.eventId, evWins ? ev : prev);
      }
    }
    return [...map.values()]
      .sort((x, y) => (x.at || 0) - (y.at || 0) || x.eventId.localeCompare(y.eventId))
      .slice(-MAX_MICRO_DRILL_EVENTS);
  }

  function mergeUndoneEventIds(va, vb, rawEvents = []) {
    const idSet = new Set();
    const metaMap = new Map();

    const ingestEntry = (eid, metaObj) => {
      const id = cleanText(String(eid || ''), 160);
      if (!id || id === '__proto__' || id === 'constructor' || id === 'prototype') return;
      idSet.add(id);
      if (metaObj && typeof metaObj === 'object') {
        const norm = {
          eventId: id,
          wordId: cleanText(String(metaObj.wordId || metaObj.w || ''), 120),
          eventAt: Math.max(0, Number(metaObj.eventAt || metaObj.t || 0)),
          undoneAt: Math.max(0, Number(metaObj.undoneAt || 0)),
        };
        const prev = metaMap.get(id);
        if (!prev) metaMap.set(id, norm);
        else {
          metaMap.set(id, {
            eventId: id,
            wordId: norm.wordId || prev.wordId,
            eventAt: Math.max(norm.eventAt, prev.eventAt),
            undoneAt: Math.max(norm.undoneAt, prev.undoneAt),
          });
        }
      }
    };

    const ingestContainer = v => {
      if (!v || typeof v !== 'object') return;
      const rawIds = v.undoneEventIds;
      if (Array.isArray(rawIds)) {
        for (const item of rawIds) {
          if (typeof item === 'string') ingestEntry(item, null);
          else if (item && typeof item === 'object' && item.eventId) ingestEntry(item.eventId, item);
        }
      } else if (rawIds && typeof rawIds === 'object') {
        for (const [k, val] of Object.entries(rawIds)) {
          ingestEntry(k, typeof val === 'object' ? val : { undoneAt: Number(val) || 0 });
        }
      }
      const rawMeta = v.undoMeta;
      if (rawMeta && typeof rawMeta === 'object' && !Array.isArray(rawMeta)) {
        for (const [k, val] of Object.entries(rawMeta)) {
          ingestEntry(k, val);
        }
      }
    };

    ingestContainer(va);
    ingestContainer(vb);

    // Enrich tombstones with (wordId, eventAt) from any matching event present in rawEvents
    // so stale remote cards carrying the undone event's timestamp never overwrite restored local cards!
    for (const ev of (Array.isArray(rawEvents) ? rawEvents : [])) {
      if (!ev || !ev.id) continue;
      const eid = String(ev.id);
      if (idSet.has(eid)) {
        ingestEntry(eid, { wordId: ev.w, eventAt: ev.t });
      }
    }

    const sortedIds = [...idSet].sort().slice(-MAX_UNDONE_EVENT_IDS);
    const keepSet = new Set(sortedIds);
    const undoMeta = {};
    for (const eid of sortedIds) {
      const m = metaMap.get(eid);
      if (m && (m.wordId || m.eventAt > 0 || m.undoneAt > 0)) undoMeta[eid] = m;
    }
    return { undoneEventIds: sortedIds, undoneSet: keepSet, undoMeta };
  }

  function normalizeTaskEvent(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const eventId = cleanText(String(raw.eventId || ''), 160);
    const taskId = cleanText(String(raw.taskId || ''), 140);
    if (!eventId || !taskId) return null;
    const nextStatus = VALID_TASK_STATUSES.has(raw.nextStatus) ? raw.nextStatus : 'planned';
    const prevStatus = VALID_TASK_STATUSES.has(raw.prevStatus) ? raw.prevStatus : 'planned';
    const out = {
      eventId,
      taskId,
      execDate: typeof raw.execDate === 'string' && YMD_RE.test(raw.execDate) ? raw.execDate : '',
      prevStatus,
      nextStatus,
      actionSource: cleanText(String(raw.actionSource || 'user_manual'), 40) || 'user_manual',
      device: cleanText(String(raw.device || ''), 48),
      at: Math.max(0, Number(raw.at || 0)),
      note: cleanText(String(raw.note || ''), 240),
    };
    if (raw.revertedEventId) out.revertedEventId = cleanText(String(raw.revertedEventId), 160);
    return out;
  }

  function mergeTaskEvents(listA, listB) {
    const map = new Map();
    for (const raw of [...(Array.isArray(listA) ? listA : []), ...(Array.isArray(listB) ? listB : [])]) {
      const ev = normalizeTaskEvent(raw);
      if (!ev) continue;
      const prev = map.get(ev.eventId);
      if (!prev || stableCanonical(ev) > stableCanonical(prev)) map.set(ev.eventId, ev);
    }
    return [...map.values()]
      .sort((x, y) => (x.at || 0) - (y.at || 0) || x.eventId.localeCompare(y.eventId))
      .slice(-MAX_TASK_EVENTS);
  }

  function normalizeTaskProgressItem(raw, fallbackTaskId = '') {
    if (!raw || typeof raw !== 'object') return null;
    const taskId = cleanText(String(raw.taskId || fallbackTaskId || ''), 140);
    if (!taskId || taskId === '__proto__' || taskId === 'constructor' || taskId === 'prototype') return null;
    const status = VALID_TASK_STATUSES.has(raw.status) ? raw.status : 'planned';
    return {
      taskId,
      execDate: typeof raw.execDate === 'string' && YMD_RE.test(raw.execDate) ? raw.execDate : '',
      status,
      updatedAt: Math.max(0, Number(raw.updatedAt || 0)),
      lastEventId: cleanText(String(raw.lastEventId || ''), 160),
      device: cleanText(String(raw.device || ''), 48),
      note: cleanText(String(raw.note || ''), 240),
    };
  }

  function mergeTaskProgress(mapA, mapB, mergedTaskEvents = []) {
    const a = mapA && typeof mapA === 'object' && !Array.isArray(mapA) ? mapA : {};
    const b = mapB && typeof mapB === 'object' && !Array.isArray(mapB) ? mapB : {};
    const latestEventByTask = new Map();
    for (const ev of (Array.isArray(mergedTaskEvents) ? mergedTaskEvents : [])) {
      if (!ev || !ev.taskId) continue;
      const prev = latestEventByTask.get(ev.taskId);
      if (!prev || (ev.at || 0) > (prev.at || 0) || ((ev.at || 0) === (prev.at || 0) && ev.eventId > prev.eventId)) {
        latestEventByTask.set(ev.taskId, ev);
      }
    }
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b), ...latestEventByTask.keys()])]
      .filter(k => k && k !== '__proto__' && k !== 'constructor' && k !== 'prototype')
      .sort();
    const out = {};
    for (const taskId of keys) {
      const pa = normalizeTaskProgressItem(a[taskId], taskId);
      const pb = normalizeTaskProgressItem(b[taskId], taskId);
      const ev = latestEventByTask.get(taskId) || null;
      const candidates = [pa, pb].filter(Boolean);
      if (ev) {
        candidates.push({
          taskId,
          execDate: ev.execDate || pa?.execDate || pb?.execDate || '',
          status: ev.nextStatus,
          updatedAt: ev.at,
          lastEventId: ev.eventId,
          device: ev.device,
          note: ev.note,
        });
      }
      if (!candidates.length) continue;
      candidates.sort((x, y) => {
        if (y.updatedAt !== x.updatedAt) return y.updatedAt - x.updatedAt;
        if (Boolean(y.lastEventId) !== Boolean(x.lastEventId)) return Number(Boolean(y.lastEventId)) - Number(Boolean(x.lastEventId));
        return stableCanonical(y).localeCompare(stableCanonical(x));
      });
      const winner = candidates[0];
      out[taskId] = {
        ...winner,
        execDate: winner.execDate || pa?.execDate || pb?.execDate || '',
      };
    }
    return out;
  }

  function normalizeDraft(raw, fallbackKey = '') {
    if (!raw || typeof raw !== 'object') return null;
    const draftKey = cleanText(String(raw.draftKey || fallbackKey || ''), 160);
    if (!draftKey || draftKey === '__proto__' || draftKey === 'constructor' || draftKey === 'prototype') return null;
    const rawConflicts = Array.isArray(raw.conflicts) ? raw.conflicts : [];
    const conflicts = rawConflicts
      .filter(c => c && typeof c === 'object' && typeof c.text === 'string' && c.text.trim())
      .map(c => ({
        device: cleanText(String(c.device || ''), 48),
        text: String(c.text).trim().slice(0, 4000),
        updatedAt: Math.max(0, Number(c.updatedAt || 0)),
      }));
    const scrollAnchor = raw.scrollAnchor && typeof raw.scrollAnchor === 'object'
      ? {
          paraNo: Number.isFinite(Number(raw.scrollAnchor.paraNo)) ? Number(raw.scrollAnchor.paraNo) : 0,
          offsetRatio: Number.isFinite(Number(raw.scrollAnchor.offsetRatio)) ? Math.round(Number(raw.scrollAnchor.offsetRatio) * 1000) / 1000 : 0,
        }
      : null;
    return {
      draftKey,
      taskId: cleanText(String(raw.taskId || ''), 140),
      passageId: cleanText(String(raw.passageId || ''), 80),
      wordId: cleanText(String(raw.wordId || ''), 120),
      senseId: cleanText(String(raw.senseId || ''), 140),
      questionId: cleanText(String(raw.questionId || ''), 60),
      scrollAnchor,
      text: typeof raw.text === 'string' ? raw.text.trim().slice(0, 4000) : '',
      device: cleanText(String(raw.device || ''), 48),
      updatedAt: Math.max(0, Number(raw.updatedAt || 0)),
      submittedEventId: raw.submittedEventId ? cleanText(String(raw.submittedEventId), 160) : null,
      conflicts,
    };
  }

  // Strictly commutative, associative & idempotent conflict-preserving offline draft merge.
  // Divergent non-empty offline edits preserve the newer text as primary AND keep the other text in conflicts[],
  // never wiping submittedEventId or either side's text.
  function mergeDrafts(mapA, mapB) {
    const a = mapA && typeof mapA === 'object' && !Array.isArray(mapA) ? mapA : {};
    const b = mapB && typeof mapB === 'object' && !Array.isArray(mapB) ? mapB : {};
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])]
      .filter(k => k && k !== '__proto__' && k !== 'constructor' && k !== 'prototype')
      .sort();
    const out = {};
    for (const draftKey of keys) {
      const da = normalizeDraft(a[draftKey], draftKey);
      const db = normalizeDraft(b[draftKey], draftKey);
      if (!da && !db) continue;
      if (!da) { out[draftKey] = db; continue; }
      if (!db) { out[draftKey] = da; continue; }

      const pickB = db.updatedAt !== da.updatedAt ? db.updatedAt > da.updatedAt : stableCanonical(db) > stableCanonical(da);
      const newer = pickB ? db : da;
      const older = pickB ? da : db;

      // Gather all non-empty text versions from both primaries and conflicts[]
      const versionsByText = new Map();
      const pushVersion = v => {
        if (!v || !v.text) return;
        const prev = versionsByText.get(v.text);
        if (!prev || v.updatedAt > prev.updatedAt || (v.updatedAt === prev.updatedAt && stableCanonical(v) > stableCanonical(prev))) {
          versionsByText.set(v.text, { device: v.device || '', text: v.text, updatedAt: Math.max(0, Number(v.updatedAt || 0)) });
        }
      };
      if (da.text) pushVersion({ device: da.device, text: da.text, updatedAt: da.updatedAt });
      if (db.text) pushVersion({ device: db.device, text: db.text, updatedAt: db.updatedAt });
      for (const c of da.conflicts) pushVersion(c);
      for (const c of db.conflicts) pushVersion(c);

      const allVersions = [...versionsByText.values()].sort(
        (x, y) => (y.updatedAt || 0) - (x.updatedAt || 0) || x.text.localeCompare(y.text) || x.device.localeCompare(y.device)
      );
      const primaryVer = allVersions[0] || { device: newer.device, text: newer.text, updatedAt: newer.updatedAt };
      const conflicts = allVersions.slice(1).slice(0, MAX_DRAFT_CONFLICTS);

      out[draftKey] = {
        draftKey,
        taskId: newer.taskId || older.taskId,
        passageId: newer.passageId || older.passageId,
        wordId: newer.wordId || older.wordId,
        senseId: newer.senseId || older.senseId,
        questionId: newer.questionId || older.questionId,
        scrollAnchor: newer.scrollAnchor || older.scrollAnchor || null,
        text: primaryVer.text,
        device: primaryVer.device || newer.device || older.device,
        updatedAt: Math.max(da.updatedAt || 0, db.updatedAt || 0, primaryVer.updatedAt || 0),
        submittedEventId: newer.submittedEventId || older.submittedEventId || null,
        conflicts,
      };
    }
    return out;
  }

  function stripDeviceLocalPrefs(value) {
    if (value === null || value === undefined || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(stripDeviceLocalPrefs);
    const out = {};
    for (const key of Object.keys(value)) {
      if (DEVICE_LOCAL_PREF_SET.has(key)) continue;
      out[key] = stripDeviceLocalPrefs(value[key]);
    }
    return out;
  }

  // Export syncable cross-device state, strictly excluding device-local UI preferences
  // (font size, rail width, panel collapse state, tool positions).
  function exportState(rawState, opts = {}) {
    const cleaned = stripDeviceLocalPrefs(rawState && typeof rawState === 'object' ? rawState : {});
    const merged = mergeBundles(cleaned, {});
    if (opts && typeof opts === 'object' && opts.updatedAt && Number.isFinite(Number(opts.updatedAt))) {
      merged.updatedAt = Number(opts.updatedAt);
    }
    return merged;
  }

  function stableCanonical(value) {
    if (value === null || value === undefined) return 'null';
    if (typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return `[${value.map(stableCanonical).join(',')}]`;
    const keys = Object.keys(value).filter(k => value[k] !== undefined).sort();
    return `{${keys.map(k => `${JSON.stringify(k)}:${stableCanonical(value[k])}`).join(',')}}`;
  }

  function beijingDay(ms) {
    return Math.floor((Number(ms || 0) + BEIJING_DAY_BOUNDARY_MS) / DAY_MS);
  }

  function normWord(word) {
    return String(word || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function daysUntil(dateStr, now = Date.now()) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    const [y, m, d] = dateStr.split('-').map(Number);
    const target = Date.UTC(y, m - 1, d, 0, 0, 0) - 8 * 3_600_000;
    const todayStart = Math.floor((now + 8 * 3_600_000) / DAY_MS) * DAY_MS - 8 * 3_600_000;
    return Math.round((target - todayStart) / DAY_MS);
  }

  // Read-only event classification into the 3 learning capabilities without mutating legacy events.
  // Rules:
  // - Explicit v4.2.0 `ev.cap` is honored directly.
  // - Pure card-flip self-ratings, `queued`, `enqueue`, `skip`, and `pending_ai` NEVER inflate objective `gradable` accuracy.
  // - Ambiguous legacy events (old `quiz` without `cap` and without `q`) stay `cap: 'unknown'` without rewriting history.
  function classifyVocabEvent(event) {
    if (!event || typeof event !== 'object') {
      return { cap: 'unknown', mode: 'unknown', hasOptions: false, sawAnswerFirst: false, grader: 'none', gradable: false, pending: false, correct: null, isLegacy: true };
    }
    if (event.earlyRecheck || event.mode === 'early_recheck' || event.cap === 'early_recheck') {
      return { cap: 'early_recheck', mode: 'early_recheck', hasOptions: false, sawAnswerFirst: false, grader: 'self', gradable: false, pending: false, correct: null, isLegacy: false };
    }
    if (typeof event.cap === 'string' && VALID_CAPS.has(event.cap)) {
      const cap = event.cap;
      const mode = typeof event.mode === 'string' ? event.mode : '';
      const hasOptions = typeof event.hasOptions === 'boolean' ? event.hasOptions : (cap === 'recognition');
      const sawAnswerFirst = Boolean(event.sawAnswerFirst);
      const grader = typeof event.grader === 'string'
        ? event.grader
        : (cap === 'enqueue' ? 'none' : event.self ? 'self' : (event.k === 'quiz' ? 'system' : 'self'));
      const pending = grader === 'pending_ai';
      const isNonGradableKind = cap === 'enqueue' || cap === 'skip' || pending || event.k === 'new' || event.k === 'review' || event.k === 'relearn';
      const gradable = isNonGradableKind
        ? false
        : (typeof event.gradable === 'boolean' ? event.gradable : (grader === 'system' || grader === 'ai'));
      const correct = gradable ? Boolean(!event.u && Number(event.g) >= 3) : null;
      return { cap, mode, hasOptions, sawAnswerFirst, grader, gradable, pending, correct, isLegacy: false };
    }
    // Legacy events (no explicit `cap`): read-only classification, never mutating stored records.
    if (event.k === 'skip') {
      return { cap: 'skip', mode: 'legacy_skip', hasOptions: false, sawAnswerFirst: false, grader: 'self', gradable: false, pending: false, correct: null, isLegacy: true };
    }
    if (event.k === 'new' || event.k === 'review' || event.k === 'relearn') {
      return { cap: 'recall', mode: 'legacy_card_flip', hasOptions: false, sawAnswerFirst: false, grader: 'self', gradable: false, pending: false, correct: null, isLegacy: true };
    }
    if (event.k === 'quiz') {
      if (typeof event.id === 'string' && LEGACY_ENQUEUE_RE.test(event.id)) {
        return { cap: 'enqueue', mode: 'legacy_enqueue', hasOptions: false, sawAnswerFirst: false, grader: 'none', gradable: false, pending: false, correct: null, isLegacy: true };
      }
      if (event.q != null) {
        return { cap: 'context', mode: 'legacy_day1_context', hasOptions: true, sawAnswerFirst: false, grader: 'system', gradable: true, pending: false, correct: Boolean(!event.u && Number(event.g) >= 3), isLegacy: true };
      }
      if (event.self) {
        return { cap: 'unknown', mode: 'legacy_self_quiz', hasOptions: false, sawAnswerFirst: false, grader: 'self', gradable: false, pending: false, correct: null, isLegacy: true };
      }
      return { cap: 'unknown', mode: 'legacy_quiz', hasOptions: true, sawAnswerFirst: false, grader: 'system', gradable: true, pending: false, correct: Boolean(!event.u && Number(event.g) >= 3), isLegacy: true };
    }
    return { cap: 'unknown', mode: 'unknown', hasOptions: false, sawAnswerFirst: false, grader: 'none', gradable: false, pending: false, correct: null, isLegacy: true };
  }

  function eventDelta(event) {
    if (!event || typeof event !== 'object') return {};
    const cls = classifyVocabEvent(event);
    if (cls.cap === 'early_recheck') return {};
    const out = {};
    if (event.k === 'new') out.newWords = 1;
    else if (event.k === 'skip') out.skipped = 1;
    else if (event.k === 'relearn') out.relearns = 1;
    else if (event.k === 'review') {
      out.reviews = 1;
      if (Number(event.g) >= 3) out.recallHits = 1;
    } else if (event.k === 'quiz') {
      if (cls.cap === 'enqueue') return {};
      if (cls.pending) {
        out.calP = 1;
        out.pendP = 1;
        return out;
      }
      if (event.self) {
        out.selfChecks = 1;
      } else if (event.u) {
        out.quizzes = 1;
        out.unknowns = 1;
      } else {
        out.quizzes = 1;
        if (Number(event.g) >= 3) out.quizHits = 1;
      }
    } else {
      return {};
    }
    if (cls.cap === 'recognition') {
      out.recP = 1;
      if (cls.gradable) { out.recG = 1; if (cls.correct) out.recH = 1; }
    } else if (cls.cap === 'recall') {
      out.calP = 1;
      if (cls.gradable) { out.calG = 1; if (cls.correct) out.calH = 1; }
    } else if (cls.cap === 'context') {
      out.ctxP = 1;
      if (cls.gradable) { out.ctxG = 1; if (cls.correct) out.ctxH = 1; }
    }
    return out;
  }

  // True study timestamp excludes maintenance-only `updatedAt` (e.g. `spreadOverdue` or `enqueuePriority`),
  // preventing maintenance operations from overwriting genuine FSRS review progress on another device.
  function cardStudyStamp(card) {
    if (!card || typeof card !== 'object') return 0;
    return Math.max(
      Number(card.history?.lastStudy || 0),
      Number(card.history?.lastReview || 0),
      Number(card.fsrs?.lastReview || 0)
    );
  }

  function pickCard(a, b) {
    if (!a) return b;
    if (!b) return a;
    const sa = cardStudyStamp(a);
    const sb = cardStudyStamp(b);
    if (sa !== sb) return sb > sa ? b : a;
    const ra = Number(a.reps || 0);
    const rb = Number(b.reps || 0);
    if (ra !== rb) return rb > ra ? b : a;
    if (Boolean(b.fsrs) !== Boolean(a.fsrs)) return b.fsrs ? b : a;
    const qa = a.phase === 'queued' ? 0 : 1;
    const qb = b.phase === 'queued' ? 0 : 1;
    if (qa !== qb) return qb > qa ? b : a;
    const ua = Number(a.updatedAt || 0);
    const ub = Number(b.updatedAt || 0);
    if (ua !== ub) return ub > ua ? b : a;
    const da = Number(a.due || 0);
    const db = Number(b.due || 0);
    if (da !== db) return db > da ? b : a;
    return stableCanonical(b) > stableCanonical(a) ? b : a;
  }

  function pickEvent(a, b) {
    if (!a) return b;
    if (!b) return a;
    // Prefer AI-graded over pending_ai for the same event id/ek.
    const ga = a.grader === 'ai' ? 2 : (a.grader === 'pending_ai' ? 0 : 1);
    const gb = b.grader === 'ai' ? 2 : (b.grader === 'pending_ai' ? 0 : 1);
    if (ga !== gb) return gb > ga ? b : a;
    // Prefer explicit v4.2.0 metadata over legacy copy of the same event.
    const ca = typeof a.cap === 'string' ? 1 : 0;
    const cb = typeof b.cap === 'string' ? 1 : 0;
    if (ca !== cb) return cb > ca ? b : a;
    const ka = Object.keys(a).length;
    const kb = Object.keys(b).length;
    if (ka !== kb) return kb > ka ? b : a;
    const ta = Number(a.t || 0);
    const tb = Number(b.t || 0);
    if (ta !== tb) return tb > ta ? b : a;
    return stableCanonical(b) > stableCanonical(a) ? b : a;
  }

  function eventDevice(ev) {
    if (!ev || typeof ev !== 'object') return '';
    return String(ev.dev || ev.device || '').trim();
  }

  function detectVocabSuspectedDuplicates(events) {
    const groups = new Map();
    for (const ev of (events || [])) {
      if (!ev || !ev.id) continue;
      const cls = classifyVocabEvent(ev);
      if (cls.cap === 'enqueue' || cls.cap === 'skip') continue;
      const dev = eventDevice(ev);
      if (!dev) continue;
      const gk = `${ev.w}\0${ev.k}\0${ev.day ?? ''}\0${ev.g ?? ''}`;
      let list = groups.get(gk);
      if (!list) { list = []; groups.set(gk, list); }
      list.push(ev);
    }
    const found = [];
    const seenPairs = new Set();
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      list.sort((x, y) => Number(x.t || 0) - Number(y.t || 0) || String(x.id).localeCompare(String(y.id)));
      const claimedSecondary = new Set();
      for (let i = 0; i < list.length; i++) {
        const x = list[i];
        if (claimedSecondary.has(x.id)) continue;
        const devX = eventDevice(x);
        for (let j = i + 1; j < list.length; j++) {
          const y = list[j];
          if (claimedSecondary.has(y.id)) continue;
          const devY = eventDevice(y);
          if (devX === devY) continue;
          if (x.ek && y.ek && x.ek === y.ek) continue;
          const samePrevRev = x.prevRev != null && y.prevRev != null && Number(x.prevRev) === Number(y.prevRev);
          const deltaMs = Math.abs(Number(y.t || 0) - Number(x.t || 0));
          if (!samePrevRev && deltaMs > HEURISTIC_WINDOW_MS) continue;
          const pairId = `sus:vocab:${x.id}:${y.id}`;
          if (seenPairs.has(pairId)) continue;
          seenPairs.add(pairId);
          claimedSecondary.add(y.id);
          found.push({
            id: pairId,
            domain: 'vocab',
            reason: samePrevRev ? 'cross_device_same_card_prev_review' : 'cross_device_same_word_within_120s',
            primaryId: String(x.id),
            secondaryId: String(y.id),
            devices: [devX, devY],
            wordId: String(x.w),
            day: x.day,
            deltaMs,
            status: 'pending_verify',
          });
        }
      }
    }
    found.sort((a, b) => a.id.localeCompare(b.id));
    return found;
  }

  function readingAnswerVector(att) {
    if (!att || !Array.isArray(att.items) || !att.items.length) return '';
    return [...att.items]
      .sort((a, b) => Number(a.no || 0) - Number(b.no || 0))
      .map(i => `${i.no}:${i.chosen ?? ''}`)
      .join('|');
  }

  function listeningAnswerVector(att) {
    if (!att) return '';
    if (Array.isArray(att.items) && att.items.length) {
      return [...att.items]
        .sort((a, b) => Number(a.no || 0) - Number(b.no || 0))
        .map(i => `${i.no}:${i.chosen ?? ''}`)
        .join('|');
    }
    return `score:${att.score ?? ''}/${att.total ?? ''}`;
  }

  function isExplicitDifferentAttempt(a, b) {
    if (!a || !b) return false;
    const noA = Number(a.attemptNo || 0);
    const noB = Number(b.attemptNo || 0);
    if (noA > 0 && noB > 0 && noA !== noB) return true;
    const idA = String(a.attemptId || a.id || '');
    const idB = String(b.attemptId || b.id || '');
    if (a.firstAttemptId && idB && String(a.firstAttemptId) === idB && idA !== idB) return true;
    if (b.firstAttemptId && idA && String(b.firstAttemptId) === idA && idA !== idB) return true;
    if (a.firstAttemptId && b.firstAttemptId && String(a.firstAttemptId) === String(b.firstAttemptId) && idA !== idB) return true;
    return false;
  }

  function detectReadingSuspectedDuplicates(attempts) {
    const groups = new Map();
    for (const att of (attempts || [])) {
      if (!att || !att.id || !att.passageId) continue;
      let list = groups.get(att.passageId);
      if (!list) { list = []; groups.set(att.passageId, list); }
      list.push(att);
    }
    const found = [];
    const seenPairs = new Set();
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      list.sort((x, y) => Number(x.submittedAt || 0) - Number(y.submittedAt || 0) || String(x.id).localeCompare(String(y.id)));
      const claimedSecondary = new Set();
      for (let i = 0; i < list.length; i++) {
        const x = list[i];
        if (claimedSecondary.has(x.id)) continue;
        const vecX = readingAnswerVector(x);
        if (!vecX) continue;
        for (let j = i + 1; j < list.length; j++) {
          const y = list[j];
          if (claimedSecondary.has(y.id)) continue;
          if (isExplicitDifferentAttempt(x, y)) continue;
          const deltaMs = Math.abs(Number(y.submittedAt || 0) - Number(x.submittedAt || 0));
          if (deltaMs > HEURISTIC_WINDOW_MS) continue;
          if (readingAnswerVector(y) !== vecX) continue;
          const pairId = `sus:reading:${x.id}:${y.id}`;
          if (seenPairs.has(pairId)) continue;
          seenPairs.add(pairId);
          claimedSecondary.add(y.id);
          found.push({
            id: pairId,
            domain: 'reading',
            reason: 'same_passage_same_answers_within_120s',
            primaryId: String(x.id),
            secondaryId: String(y.id),
            devices: [String(x.device || ''), String(y.device || '')],
            passageId: String(x.passageId),
            deltaMs,
            status: 'pending_verify',
          });
        }
      }
    }
    found.sort((a, b) => a.id.localeCompare(b.id));
    return found;
  }

  function detectListeningSuspectedDuplicates(attempts) {
    const groups = new Map();
    for (const att of (attempts || [])) {
      if (!att || !att.id) continue;
      const key = att.sectionId || att.setId;
      if (!key) continue;
      let list = groups.get(key);
      if (!list) { list = []; groups.set(key, list); }
      list.push(att);
    }
    const found = [];
    const seenPairs = new Set();
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      list.sort((x, y) => Number(x.submittedAt || 0) - Number(y.submittedAt || 0) || String(x.id).localeCompare(String(y.id)));
      const claimedSecondary = new Set();
      for (let i = 0; i < list.length; i++) {
        const x = list[i];
        if (claimedSecondary.has(x.id)) continue;
        const vecX = listeningAnswerVector(x);
        if (!vecX) continue;
        for (let j = i + 1; j < list.length; j++) {
          const y = list[j];
          if (claimedSecondary.has(y.id)) continue;
          if (isExplicitDifferentAttempt(x, y)) continue;
          const deltaMs = Math.abs(Number(y.submittedAt || 0) - Number(x.submittedAt || 0));
          if (deltaMs > HEURISTIC_WINDOW_MS) continue;
          if (listeningAnswerVector(y) !== vecX) continue;
          const pairId = `sus:listening:${x.id}:${y.id}`;
          if (seenPairs.has(pairId)) continue;
          seenPairs.add(pairId);
          claimedSecondary.add(y.id);
          found.push({
            id: pairId,
            domain: 'listening',
            reason: 'same_section_same_answers_within_120s',
            primaryId: String(x.id),
            secondaryId: String(y.id),
            devices: [String(x.device || ''), String(y.device || '')],
            sectionId: String(x.sectionId || x.setId || ''),
            deltaMs,
            status: 'pending_verify',
          });
        }
      }
    }
    found.sort((a, b) => a.id.localeCompare(b.id));
    return found;
  }

  function mergeListByKey(listA, listB, keyFn, sortFn) {
    const map = new Map();
    for (const item of [...(Array.isArray(listA) ? listA : []), ...(Array.isArray(listB) ? listB : [])]) {
      if (!item || typeof item !== 'object') continue;
      const k = keyFn(item);
      const prev = map.get(k);
      if (!prev || stableCanonical(item) > stableCanonical(prev)) map.set(k, item);
    }
    const out = [...map.values()];
    if (sortFn) out.sort(sortFn);
    return out;
  }

  function mergeReadingItems(itemsBase, itemsOther) {
    const byNo = new Map();
    const baseArr = Array.isArray(itemsBase) ? itemsBase : [];
    const otherArr = Array.isArray(itemsOther) ? itemsOther : [];
    for (const it of baseArr) {
      if (it && it.no != null) byNo.set(String(it.no), { base: it, other: null });
    }
    for (const it of otherArr) {
      if (!it || it.no == null) continue;
      const k = String(it.no);
      const slot = byNo.get(k);
      if (slot) slot.other = it;
      else byNo.set(k, { base: it, other: null });
    }
    const out = [];
    for (const { base, other } of byNo.values()) {
      if (!other) {
        out.push({ ...base });
        continue;
      }
      const errorTags = [...new Set([...(base.errorTags || []), ...(other.errorTags || [])])].sort();
      const choiceHistory = mergeListByKey(
        base.choiceHistory,
        other.choiceHistory,
        h => `${h.seq ?? ''}|${h.at || 0}|${h.from ?? ''}|${h.to ?? ''}`,
        (x, y) => Number(x.seq ?? Infinity) - Number(y.seq ?? Infinity) || Number(x.at || 0) - Number(y.at || 0) || stableCanonical(x).localeCompare(stableCanonical(y))
      );
      const userEvidence = mergeListByKey(
        base.userEvidence,
        other.userEvidence,
        u => `${u.paraNo ?? ''}|${u.sid || ''}|${u.startOffset ?? ''}|${u.endOffset ?? ''}|${u.phase || ''}|${u.quote || ''}`,
        (x, y) => Number(x.at || 0) - Number(y.at || 0) || Number(x.paraNo || 0) - Number(y.paraNo || 0) || String(x.sid || '').localeCompare(String(y.sid || '')) || stableCanonical(x).localeCompare(stableCanonical(y))
      );
      const firstChosen = base.firstChosen !== undefined ? base.firstChosen : other.firstChosen;
      const changeCount = Math.max(
        Number(base.changeCount || 0),
        Number(other.changeCount || 0),
        choiceHistory.length ? Math.max(0, choiceHistory.length - (firstChosen !== undefined && choiceHistory[0]?.from == null ? 1 : 0)) : 0
      );
      const merged = {
        ...other,
        ...base,
        errorTags,
        note: (typeof base.note === 'string' && base.note.trim()) ? base.note : (other.note || ''),
      };
      if (firstChosen !== undefined) merged.firstChosen = firstChosen;
      if (choiceHistory.length || base.choiceHistory || other.choiceHistory) merged.choiceHistory = choiceHistory;
      if (base.changeCount !== undefined || other.changeCount !== undefined || choiceHistory.length) merged.changeCount = changeCount;
      if (userEvidence.length || base.userEvidence || other.userEvidence) merged.userEvidence = userEvidence;
      out.push(merged);
    }
    out.sort((a, b) => Number(a.no || 0) - Number(b.no || 0));
    return out;
  }

  function pickAttemptBase(a, b) {
    const ta = Math.max(Number(a.updatedAt || 0), Number(a.submittedAt || 0));
    const tb = Math.max(Number(b.updatedAt || 0), Number(b.submittedAt || 0));
    if (ta !== tb) return tb > ta ? [b, a] : [a, b];
    const ka = Object.keys(a).length;
    const kb = Object.keys(b).length;
    if (ka !== kb) return kb > ka ? [b, a] : [a, b];
    return stableCanonical(b) > stableCanonical(a) ? [b, a] : [a, b];
  }

  function mergeReadingAttempt(a, b) {
    if (!a) return b;
    if (!b) return a;
    const [base, other] = pickAttemptBase(a, b);
    const submittedTimes = [Number(a.submittedAt || 0), Number(b.submittedAt || 0)].filter(t => t > 0);
    const firstChoiceTimes = [Number(a.firstChoiceAt || 0), Number(b.firstChoiceAt || 0)].filter(t => t > 0);
    const preSubmitEvents = mergeListByKey(
      base.preSubmitEvents,
      other.preSubmitEvents,
      e => `${e.type || ''}|${e.at || 0}|${e.target || ''}|${e.seq ?? ''}`,
      (x, y) => Number(x.seq ?? Infinity) - Number(y.seq ?? Infinity) || Number(x.at || 0) - Number(y.at || 0) || stableCanonical(x).localeCompare(stableCanonical(y))
    );
    const postSubmitEvents = mergeListByKey(
      base.postSubmitEvents,
      other.postSubmitEvents,
      e => `${e.type || ''}|${e.at || 0}|${e.target || ''}|${e.seq ?? ''}`,
      (x, y) => Number(x.at || 0) - Number(y.at || 0) || Number(x.seq ?? Infinity) - Number(y.seq ?? Infinity) || stableCanonical(x).localeCompare(stableCanonical(y))
    );
    const merged = {
      ...other,
      ...base,
      submittedAt: submittedTimes.length ? Math.min(...submittedTimes) : (base.submittedAt || 0),
      updatedAt: Math.max(Number(a.updatedAt || a.submittedAt || 0), Number(b.updatedAt || b.submittedAt || 0)),
      durationSec: Number(base.durationSec ?? other.durationSec ?? 0),
      items: mergeReadingItems(base.items, other.items),
    };
    if (firstChoiceTimes.length) merged.firstChoiceAt = Math.min(...firstChoiceTimes);
    if (preSubmitEvents.length || base.preSubmitEvents || other.preSubmitEvents) merged.preSubmitEvents = preSubmitEvents;
    if (postSubmitEvents.length || base.postSubmitEvents || other.postSubmitEvents) merged.postSubmitEvents = postSubmitEvents;
    return merged;
  }

  function mergeListeningAttempt(a, b) {
    if (!a) return b;
    if (!b) return a;
    const [base, other] = pickAttemptBase(a, b);
    const submittedTimes = [Number(a.submittedAt || 0), Number(b.submittedAt || 0)].filter(t => t > 0);
    const merged = {
      ...other,
      ...base,
      submittedAt: submittedTimes.length ? Math.min(...submittedTimes) : (base.submittedAt || 0),
      updatedAt: Math.max(Number(a.updatedAt || a.submittedAt || 0), Number(b.updatedAt || b.submittedAt || 0)),
      durationSec: Number(base.durationSec ?? other.durationSec ?? 0),
    };
    if (Array.isArray(base.items) || Array.isArray(other.items)) {
      merged.items = mergeReadingItems(base.items, other.items);
    }
    return merged;
  }

  // Provable same-source dedup for attempts using union-find over stable identifiers ONLY:
  // `submissionKey`, `attemptId`, `id`. Two attempts sharing NO stable identifier are NEVER merged here.
  function dedupAttemptsProvable(rawList, mergeFn) {
    const items = (rawList || []).filter(att => att && att.id);
    if (!items.length) return [];
    const n = items.length;
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const union = (i, j) => {
      const ri = find(i);
      const rj = find(j);
      if (ri !== rj) parent[rj] = ri;
    };
    const seen = new Map();
    for (let i = 0; i < n; i++) {
      const att = items[i];
      const keys = [];
      if (att.id) keys.push(`id:${att.id}`);
      if (att.attemptId) keys.push(`aid:${att.attemptId}`);
      if (att.submissionKey) keys.push(`sk:${att.submissionKey}`);
      for (const k of keys) {
        if (seen.has(k)) union(seen.get(k), i);
        else seen.set(k, i);
      }
    }
    const buckets = new Map();
    for (let i = 0; i < n; i++) {
      const root = find(i);
      let list = buckets.get(root);
      if (!list) { list = []; buckets.set(root, list); }
      list.push(items[i]);
    }
    const merged = [];
    for (const group of buckets.values()) {
      group.sort((x, y) => stableCanonical(x).localeCompare(stableCanonical(y)));
      let acc = group[0];
      for (let i = 1; i < group.length; i++) acc = mergeFn(acc, group[i]);
      merged.push(acc);
    }
    merged.sort((x, y) => Number(y.submittedAt || 0) - Number(x.submittedAt || 0) || String(x.id).localeCompare(String(y.id)));
    return merged;
  }

  // Provable same-source dedup for vocab events using union-find over stable identifiers ONLY (`id`, explicit `ek`).
  function dedupVocabEventsProvable(rawList) {
    const items = (rawList || []).filter(ev => ev && ev.id);
    if (!items.length) return [];
    const n = items.length;
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const union = (i, j) => {
      const ri = find(i);
      const rj = find(j);
      if (ri !== rj) parent[rj] = ri;
    };
    const seen = new Map();
    for (let i = 0; i < n; i++) {
      const ev = items[i];
      const keys = [`id:${ev.id}`];
      if (typeof ev.ek === 'string' && ev.ek.trim()) keys.push(`ek:${ev.ek.trim()}`);
      for (const k of keys) {
        if (seen.has(k)) union(seen.get(k), i);
        else seen.set(k, i);
      }
    }
    const buckets = new Map();
    for (let i = 0; i < n; i++) {
      const root = find(i);
      let list = buckets.get(root);
      if (!list) { list = []; buckets.set(root, list); }
      list.push(items[i]);
    }
    const merged = [];
    for (const group of buckets.values()) {
      group.sort((x, y) => stableCanonical(x).localeCompare(stableCanonical(y)));
      let acc = group[0];
      for (let i = 1; i < group.length; i++) acc = pickEvent(acc, group[i]);
      merged.push(acc);
    }
    merged.sort((x, y) => Number(x.t || 0) - Number(y.t || 0) || String(x.id).localeCompare(String(y.id)));
    return merged;
  }

  function mergeSuspectedLists(detected, existingA, existingB) {
    const map = new Map();
    const put = item => {
      if (!item || !item.id) return;
      const prev = map.get(item.id);
      if (!prev) {
        map.set(item.id, { ...item });
        return;
      }
      const prevRes = prev.status && prev.status !== 'pending_verify';
      const itemRes = item.status && item.status !== 'pending_verify';
      const prevAt = Number(prev.resolvedAt || 0);
      const itemAt = Number(item.resolvedAt || 0);
      if (itemRes && !prevRes) {
        map.set(item.id, { ...prev, ...item });
      } else if (prevRes && !itemRes) {
        map.set(item.id, { ...item, ...prev });
      } else if (itemAt !== prevAt) {
        map.set(item.id, itemAt > prevAt ? { ...prev, ...item } : { ...item, ...prev });
      } else {
        map.set(item.id, stableCanonical(item) > stableCanonical(prev) ? { ...prev, ...item } : { ...item, ...prev });
      }
    };
    for (const item of (detected || [])) put(item);
    for (const item of [...(Array.isArray(existingA) ? existingA : []), ...(Array.isArray(existingB) ? existingB : [])]) {
      if (item && item.id && (map.has(item.id) || (item.status && item.status !== 'pending_verify'))) put(item);
    }
    return [...map.values()].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }

  function buildExcludedSecondarySet(suspectedList, domain) {
    const set = new Set();
    for (const item of (suspectedList || [])) {
      if (!item || item.domain !== domain) continue;
      if (item.status === 'confirmed_distinct') continue;
      if (item.secondaryId) set.add(String(item.secondaryId));
    }
    return set;
  }

  /**
   * Explicit, commutative study-time calculation across devices & Beijing days (04:00 boundary).
   * - Excludes `enqueue` markers and unresolved suspected-duplicate secondary events.
   * - Splits sessions per (beijingDay, device) whenever gap > sessionGapMs (default 60_000 ms),
   *   preventing cross-session breaks from being credited phantom cap time (the 15.4 vs 15.9 min gap).
   * - Merges overlapping intervals across devices on the same day so concurrent devices never double-count.
   */
  function computeStudyMinutes(events = [], options = {}) {
    const sessionGapMs = Math.max(1000, Number(options.sessionGapMs ?? 60_000));
    const stepCapMs = Math.max(1000, Number(options.stepCapMs ?? 60_000));
    const firstEventCreditMs = Math.max(0, Number(options.firstEventCreditMs ?? 6_000));
    const tailEventCreditMs = Math.max(0, Number(options.tailEventCreditMs ?? 0));
    const splitOnGap = options.splitOnGap !== false;
    const groupByDevice = options.groupByDevice !== false;

    const list = Array.isArray(events) ? events : [];
    const autoSuspected = options.suspectedDuplicates
      ? options.suspectedDuplicates
      : (options.autoDetectSuspected !== false ? detectVocabSuspectedDuplicates(list) : []);
    const excludeSet = buildExcludedSecondarySet(autoSuspected, 'vocab');
    if (options.excludeIds) {
      for (const id of options.excludeIds) excludeSet.add(String(id));
    }

    const byDayDevice = new Map();
    let excludedCount = 0;
    for (const ev of list) {
      if (!ev || !Number.isFinite(Number(ev.t)) || Number(ev.t) <= 0) continue;
      const cls = classifyVocabEvent(ev);
      if (cls.cap === 'enqueue' || cls.cap === 'early_recheck') { excludedCount++; continue; }
      if (ev.id && excludeSet.has(String(ev.id))) { excludedCount++; continue; }
      const d = ev.day != null ? Number(ev.day) : beijingDay(ev.t);
      if (options.day != null && d !== Number(options.day)) continue;
      if (options.startDay != null && d < Number(options.startDay)) continue;
      if (options.endDay != null && d >= Number(options.endDay)) continue;
      const dev = groupByDevice ? (eventDevice(ev) || 'default') : 'all';
      let devMap = byDayDevice.get(d);
      if (!devMap) { devMap = new Map(); byDayDevice.set(d, devMap); }
      let tsList = devMap.get(dev);
      if (!tsList) { tsList = []; devMap.set(dev, tsList); }
      tsList.push(Number(ev.t));
    }

    let grandTotalMs = 0;
    let totalSessions = 0;
    const daysOut = {};

    for (const dayOrd of [...byDayDevice.keys()].sort((a, b) => a - b)) {
      const devMap = byDayDevice.get(dayOrd);
      const dayStartMs = dayOrd * DAY_MS - BEIJING_DAY_BOUNDARY_MS;
      const dayEndMs = dayStartMs + DAY_MS;
      const intervals = [];
      const sessionsMeta = [];

      for (const dev of [...devMap.keys()].sort()) {
        const times = devMap.get(dev).sort((a, b) => a - b);
        if (!times.length) continue;
        // Split into contiguous sessions when splitOnGap is enabled
        const sessions = [[times[0]]];
        for (let i = 1; i < times.length; i++) {
          const gap = times[i] - times[i - 1];
          if (splitOnGap && gap > sessionGapMs) sessions.push([times[i]]);
          else sessions[sessions.length - 1].push(times[i]);
        }
        for (const sess of sessions) {
          let activeMs = firstEventCreditMs + tailEventCreditMs;
          for (let i = 1; i < sess.length; i++) {
            const gap = Math.max(0, sess[i] - sess[i - 1]);
            activeMs += Math.min(gap, stepCapMs);
          }
          const spanStart = Math.max(dayStartMs, sess[0] - firstEventCreditMs);
          const spanEnd = Math.min(dayEndMs, spanStart + activeMs);
          if (spanEnd > spanStart) {
            intervals.push([spanStart, spanEnd]);
          }
          sessionsMeta.push({
            device: dev,
            startAt: sess[0],
            endAt: sess[sess.length - 1],
            eventCount: sess.length,
            activeMs,
            exactMinutes: Math.round((activeMs / 60_000) * 10) / 10,
          });
          totalSessions++;
        }
      }

      // Union overlapping intervals across devices within the same day
      intervals.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const mergedIntervals = [];
      for (const iv of intervals) {
        if (!mergedIntervals.length || iv[0] > mergedIntervals[mergedIntervals.length - 1][1]) {
          mergedIntervals.push([iv[0], iv[1]]);
        } else {
          mergedIntervals[mergedIntervals.length - 1][1] = Math.max(mergedIntervals[mergedIntervals.length - 1][1], iv[1]);
        }
      }
      const dayMs = mergedIntervals.reduce((sum, iv) => sum + (iv[1] - iv[0]), 0);
      grandTotalMs += dayMs;
      daysOut[String(dayOrd)] = {
        totalMs: dayMs,
        exactMinutes: Math.round((dayMs / 60_000) * 10) / 10,
        roundedMinutes: dayMs > 0 ? Math.max(1, Math.round(dayMs / 60_000)) : 0,
        sessions: sessionsMeta,
      };
    }

    return {
      totalMs: grandTotalMs,
      exactMinutes: Math.round((grandTotalMs / 60_000) * 10) / 10,
      roundedMinutes: grandTotalMs > 0 ? Math.max(1, Math.round(grandTotalMs / 60_000)) : 0,
      sessionCount: totalSessions,
      days: daysOut,
      excludedCount,
      rules: {
        sessionGapMs,
        stepCapMs,
        firstEventCreditMs,
        tailEventCreditMs,
        splitOnGap,
        groupByDevice,
        dayBoundaryHourBeijing: 4,
      },
    };
  }

  function makeCapBucket(label) {
    return { label, practiceCount: 0, gradableCount: 0, correctCount: 0, pendingCount: 0, rate: null, display: '暂无可判数据' };
  }

  function finalizeCapBucket(bucket) {
    if (bucket.gradableCount > 0) {
      bucket.rate = Math.round((bucket.correctCount / bucket.gradableCount) * 1000) / 1000;
      bucket.display = `${Math.round((bucket.correctCount / bucket.gradableCount) * 100)}% (${bucket.correctCount}/${bucket.gradableCount})`;
    } else {
      bucket.rate = null;
      bucket.display = '暂无可判数据';
    }
    return bucket;
  }

  function vocabCapabilitySummary(events = [], options = {}) {
    const list = Array.isArray(events) ? events : [];
    const autoSuspected = options.suspectedDuplicates
      ? options.suspectedDuplicates
      : (options.autoDetectSuspected !== false ? detectVocabSuspectedDuplicates(list) : []);
    const excludeSet = buildExcludedSecondarySet(autoSuspected, 'vocab');
    if (options.excludeIds) {
      for (const id of options.excludeIds) excludeSet.add(String(id));
    }

    const recognition = makeCapBucket(CAPABILITIES.recognition);
    const recall = makeCapBucket(CAPABILITIES.recall);
    const context = makeCapBucket(CAPABILITIES.context);
    const unknown = makeCapBucket('历史未分类');
    const byMode = {};
    const pendingItems = [];
    let enqueueCount = 0;
    let skipCount = 0;
    let suspectedDuplicateCount = 0;
    let earlyRecheckCount = 0;
    let totalEvents = 0;
    const selfRating = {
      total: 0,
      g1: 0,
      g2: 0,
      g3: 0,
      g4: 0,
      listenAudioUnrecognized: 0,
      listenMeaningUnrecalled: 0,
      conservativeG2Ratio: null,
      note: '',
    };
    let reviewCount = 0;
    let relearnCount = 0;
    const reviewGradeDist = [0, 0, 0, 0];
    let smoothNum = 0;
    let v2ReviewDen = 0;
    let selfRecallInclHardNum = 0;
    let hardG2Num = 0;
    let legacyG2Count = 0;
    const flipWords = new Set();
    const flipsByDayWord = new Map();

    for (const ev of list) {
      if (!ev || typeof ev !== 'object') continue;
      const d = ev.day != null ? Number(ev.day) : (ev.t ? beijingDay(ev.t) : null);
      if (options.day != null && d !== Number(options.day)) continue;
      if (options.startDay != null && (d == null || d < Number(options.startDay))) continue;
      if (options.endDay != null && (d == null || d >= Number(options.endDay))) continue;
      totalEvents++;
      if (ev.id && excludeSet.has(String(ev.id))) {
        suspectedDuplicateCount++;
        continue;
      }
      const cls = classifyVocabEvent(ev);
      if (cls.cap === 'enqueue') { enqueueCount++; continue; }
      if (cls.cap === 'skip') { skipCount++; continue; }
      if (cls.cap === 'early_recheck') { earlyRecheckCount++; continue; }

      if (ev.k === 'new' || ev.k === 'review' || ev.k === 'relearn') {
        const g = Number(ev.g);
        if (ev.w != null) flipWords.add(String(ev.w));
        if (g >= 1 && g <= 4) {
          selfRating.total++;
          selfRating[`g${g}`]++;
        }
        if (ev.listenIssue === 'audio_unrecognized') selfRating.listenAudioUnrecognized++;
        else if (ev.listenIssue === 'meaning_unrecalled') selfRating.listenMeaningUnrecalled++;

        const schemaV = resolveRatingSchemaVersion(ev);
        if (ev.k === 'review') {
          reviewCount++;
          if (g >= 1 && g <= 4) reviewGradeDist[g - 1]++;
          if (g >= 3) smoothNum++;
          if (schemaV >= 2) {
            v2ReviewDen++;
            if (g >= 2) selfRecallInclHardNum++;
            if (g === 2) hardG2Num++;
          } else if (g === 2) {
            legacyG2Count++;
          }
        } else if (ev.k === 'relearn') {
          relearnCount++;
        }
        if (ev.w != null && d != null) {
          const dk = `${d}|${ev.w}`;
          let seq = flipsByDayWord.get(dk);
          if (!seq) { seq = []; flipsByDayWord.set(dk, seq); }
          seq.push({ t: Number(ev.t || 0), g, id: String(ev.id || '') });
        }
      }

      const modeKey = cls.mode || cls.cap;
      byMode[modeKey] = (byMode[modeKey] || 0) + 1;

      const bucket = cls.cap === 'recognition' ? recognition
        : cls.cap === 'recall' ? recall
        : cls.cap === 'context' ? context
        : unknown;

      bucket.practiceCount++;
      if (cls.pending) {
        bucket.pendingCount++;
        pendingItems.push({
          id: ev.id,
          w: ev.w,
          t: ev.t || 0,
          day: d,
          mode: cls.mode,
          response: typeof ev.response === 'string' ? ev.response : '',
        });
      } else if (cls.gradable) {
        bucket.gradableCount++;
        if (cls.correct) bucket.correctCount++;
      }
    }

    finalizeCapBucket(recognition);
    finalizeCapBucket(recall);
    finalizeCapBucket(context);
    finalizeCapBucket(unknown);

    const confirmedPracticeCount = recognition.practiceCount + recall.practiceCount + context.practiceCount + unknown.practiceCount;
    const confirmedGradableCount = recognition.gradableCount + recall.gradableCount + context.gradableCount + unknown.gradableCount;
    const confirmedCorrectCount = recognition.correctCount + recall.correctCount + context.correctCount + unknown.correctCount;
    const pendingCount = recognition.pendingCount + recall.pendingCount + context.pendingCount + unknown.pendingCount;

    if (selfRating.total > 0) {
      selfRating.conservativeG2Ratio = Math.round((selfRating.g2 / selfRating.total) * 1000) / 1000;
      if (selfRating.total >= 5 && selfRating.conservativeG2Ratio >= 0.6 && (selfRating.g3 + selfRating.g4) === 0) {
        selfRating.note = '近期翻卡自评多选 2 档（偏保守），该项仅反映主观自评，不替代可判分短测。';
      }
    }
    const prefsObj = options.earlyReviewPrefs && typeof options.earlyReviewPrefs === 'object' ? options.earlyReviewPrefs : {};
    let earlyActiveCount = 0;
    let earlyCompletedCount = 0;
    for (const pref of Object.values(prefsObj)) {
      if (!pref || typeof pref !== 'object') continue;
      if (pref.active) earlyActiveCount++;
      if (Number(pref.completedAt || 0) > 0) earlyCompletedCount++;
    }

    const promoted1To2 = [];
    for (const [dk, seq] of flipsByDayWord.entries()) {
      seq.sort((x, y) => x.t - y.t || x.id.localeCompare(y.id));
      let sawG1 = false;
      let hitG2 = false;
      for (const s of seq) {
        if (s.g === 1) sawG1 = true;
        else if (sawG1 && s.g === 2) { hitG2 = true; break; }
      }
      if (hitG2) {
        const wid = dk.slice(dk.indexOf('|') + 1);
        if (!promoted1To2.includes(wid)) promoted1To2.push(wid);
      }
    }
    promoted1To2.sort();
    const makePctObj = (label, num, den) => {
      if (!den || den <= 0) return { label, numerator: 0, denominator: 0, rate: null, pct: null, display: ZERO_SAMPLE_TEXT };
      const r = Math.round((num / den) * 1000) / 1000;
      const pct = Math.round((num / den) * 1000) / 10;
      return { label, numerator: num, denominator: den, rate: r, pct, display: `${pct.toFixed(1)}% (${num}/${den})` };
    };

    return {
      recognition,
      recall,
      context,
      unknown,
      selfRating,
      fourGradeMetrics: {
        flipTotal: selfRating.total,
        uniqueWords: flipWords.size,
        reviewCount,
        relearnCount,
        reviewGradeDist,
        smoothRecallGte3: makePctObj('顺利想起率（g>=3）', smoothNum, reviewCount),
        selfRatedRecallInclHard: makePctObj('自评想起率（含费力 g>=2）', selfRecallInclHardNum, v2ReviewDen),
        hardShareG2: makePctObj('费力想起占比（g==2）', hardG2Num, v2ReviewDen),
        sameDayPromoted1To2: {
          count: promoted1To2.length,
          wordIds: promoted1To2,
          isNextDayMastered: false,
        },
        legacyG2Count,
        zeroSampleText: ZERO_SAMPLE_TEXT,
      },
      earlyReview: {
        activeCount: earlyActiveCount,
        completedCount: earlyCompletedCount,
        recheckEvents: earlyRecheckCount,
      },
      excluded: { enqueueCount, skipCount, suspectedDuplicateCount, earlyRecheckCount },
      byMode,
      pendingItems,
      totals: {
        totalEvents,
        confirmedPracticeCount,
        confirmedGradableCount,
        confirmedCorrectCount,
        pendingCount,
      },
    };
  }

  function mergeBundles(local, remote) {
    const a = local && typeof local === 'object' ? local : {};
    const b = remote && typeof remote === 'object' ? remote : {};
    const examLiveBrief = pickExamLiveBrief(a.examLiveBrief, b.examLiveBrief);

    // 1. Profile (latest updatedAt wins; deterministic tie-break on equal timestamp)
    const pa = a.profile || {};
    const pb = b.profile || {};
    const ta = Number(pa.updatedAt || 0);
    const tb = Number(pb.updatedAt || 0);
    const pickB = tb !== ta ? tb > ta : stableCanonical(pb) > stableCanonical(pa);
    const profileRaw = pickB ? { ...pa, ...pb } : { ...pb, ...pa };
    if (!EXAM_TRACKS[profileRaw.examTrack]) profileRaw.examTrack = 'cet6';
    if (!profileRaw.examDate) profileRaw.examDate = EXAM_TRACKS[profileRaw.examTrack].defaultDate;
    const profile = {};
    for (const k of Object.keys(profileRaw).sort()) profile[k] = profileRaw[k];

    // 2. Devices timestamps (monotonic per device, sorted keys)
    const devices = {};
    for (const dev of [...new Set([...Object.keys(b.devices || {}), ...Object.keys(a.devices || {})])].sort()) {
      devices[dev] = Math.max(Number(b.devices?.[dev] || 0), Number(a.devices?.[dev] || 0));
    }

    // 3. Vocab undo tombstones, cards & events
    // Undo tombstones (`undoneEventIds`) prevent autoSyncTimer from resurrecting an undone rating or its FSRS card 6s later!
    const va = a.vocab || {};
    const vb = b.vocab || {};
    const rawCombinedEvents = [...(vb.events || []), ...(va.events || [])];
    const { undoneEventIds, undoneSet, undoMeta } = mergeUndoneEventIds(va, vb, rawCombinedEvents);
    const hasUndoneIds = undoneEventIds.length > 0;
    const hasUndoMeta = Object.keys(undoMeta).length > 0;

    // Index tombstoned (wordId -> Set of undone event timestamps) so stale undone cards lose to restored cards!
    const undoneCardStampsByWord = new Map();
    for (const m of Object.values(undoMeta)) {
      if (!m || !m.wordId || !m.eventAt) continue;
      let s = undoneCardStampsByWord.get(m.wordId);
      if (!s) { s = new Set(); undoneCardStampsByWord.set(m.wordId, s); }
      s.add(m.eventAt);
    }

    const cards = {};
    for (const id of [...new Set([...Object.keys(vb.cards || {}), ...Object.keys(va.cards || {})])].sort()) {
      const ca = va.cards?.[id];
      const cb = vb.cards?.[id];
      const undoneStamps = undoneCardStampsByWord.get(id);
      const aIsUndone = Boolean(ca && undoneStamps && undoneStamps.has(cardStudyStamp(ca)));
      const bIsUndone = Boolean(cb && undoneStamps && undoneStamps.has(cardStudyStamp(cb)));
      const effA = aIsUndone ? null : ca;
      const effB = bIsUndone ? null : cb;
      if (!effA && !effB) continue; // brand-new card whose only rating was undone -> stays cleanly removed!
      cards[id] = pickCard(effA, effB);
    }

    // 3a. Vocab events: auto-dedup ONLY provable same-source duplicates (`id` or explicit `ek`),
    // and permanently drop any event tombstoned in `undoneEventIds`.
    const dedupedRawEvents = dedupVocabEventsProvable(rawCombinedEvents);
    const undoneEventsDropped = [];
    const allEvents = [];
    for (const ev of dedupedRawEvents) {
      if (ev && ev.id && undoneSet.has(String(ev.id))) undoneEventsDropped.push(ev);
      else allEvents.push(ev);
    }
    const vocabSuspected = detectVocabSuspectedDuplicates(allEvents);

    // 4. Reading attempts & highlights (provable dedup only; heuristic overlaps preserved raw)
    const ra = a.reading || {};
    const rb = b.reading || {};
    const attempts = dedupAttemptsProvable([...(rb.attempts || []), ...(ra.attempts || [])], mergeReadingAttempt);
    const readingSuspected = detectReadingSuspectedDuplicates(attempts);

    const highlights = {};
    for (const pid of [...new Set([...Object.keys(rb.highlights || {}), ...Object.keys(ra.highlights || {})])].sort()) {
      highlights[pid] = [...new Set([...(rb.highlights?.[pid] || []), ...(ra.highlights?.[pid] || [])])].sort((x, y) => Number(x) - Number(y) || String(x).localeCompare(String(y)));
    }

    const paraNotes = {};
    for (const pid of [...new Set([...Object.keys(rb.paraNotes || {}), ...Object.keys(ra.paraNotes || {})])].sort()) {
      const na = ra.paraNotes?.[pid] || {};
      const nb = rb.paraNotes?.[pid] || {};
      const mergedNotes = {};
      for (const pno of [...new Set([...Object.keys(na), ...Object.keys(nb)])].sort()) {
        const vaNote = na[pno];
        const vbNote = nb[pno];
        if (vaNote === undefined) mergedNotes[pno] = vbNote;
        else if (vbNote === undefined) mergedNotes[pno] = vaNote;
        else mergedNotes[pno] = stableCanonical(vbNote) > stableCanonical(vaNote) ? vbNote : vaNote;
      }
      paraNotes[pid] = mergedNotes;
    }

    const masteredMistakes = {};
    for (const key of [...new Set([...Object.keys(rb.masteredMistakes || {}), ...Object.keys(ra.masteredMistakes || {})])].sort()) {
      const mA = ra.masteredMistakes?.[key];
      const mB = rb.masteredMistakes?.[key];
      if (mA === undefined) masteredMistakes[key] = mB;
      else if (mB === undefined) masteredMistakes[key] = mA;
      else masteredMistakes[key] = stableCanonical(mB) > stableCanonical(mA) ? mB : mA;
    }

    // 5. Listening attempts (provable dedup only; heuristic overlaps preserved raw)
    const la = a.listening || {};
    const lb = b.listening || {};
    const listeningAttempts = dedupAttemptsProvable([...(lb.attempts || []), ...(la.attempts || [])], mergeListeningAttempt);
    const listeningSuspected = detectListeningSuspectedDuplicates(listeningAttempts);

    // 6. Merge suspectedDuplicates (preserving any prior manual verification resolutions)
    const suspectedDuplicates = mergeSuspectedLists(
      [...vocabSuspected, ...readingSuspected, ...listeningSuspected],
      a.suspectedDuplicates,
      b.suspectedDuplicates
    );

    // 7. Recompute daily vocab counts from confirmed deduplicated events (never double-counting suspected duplicates
    // and never resurrecting undone event counts), while preserving pruned historical day rows past the 8000-event window.
    const excludedVocabIds = buildExcludedSecondarySet(suspectedDuplicates, 'vocab');
    const rawDaysFromAll = {};
    const confirmedDaysFromEvents = {};
    for (const ev of undoneEventsDropped) {
      if (ev.day == null) continue;
      const d = String(ev.day);
      const inc = eventDelta(ev);
      const rawRow = rawDaysFromAll[d] || (rawDaysFromAll[d] = {});
      for (const [metric, count] of Object.entries(inc)) {
        if (count > 0) rawRow[metric] = (rawRow[metric] || 0) + count;
      }
    }
    for (const ev of allEvents) {
      if (ev.day == null) continue;
      const d = String(ev.day);
      const inc = eventDelta(ev);
      const rawRow = rawDaysFromAll[d] || (rawDaysFromAll[d] = {});
      for (const [metric, count] of Object.entries(inc)) {
        if (count > 0) rawRow[metric] = (rawRow[metric] || 0) + count;
      }
      if (excludedVocabIds.has(String(ev.id))) continue;
      const confRow = confirmedDaysFromEvents[d] || (confirmedDaysFromEvents[d] = {});
      for (const [metric, count] of Object.entries(inc)) {
        if (count > 0) confRow[metric] = (confRow[metric] || 0) + count;
      }
    }
    const events = allEvents.slice(-8000);

    const days = {};
    const allDayKeys = [...new Set([...Object.keys(vb.days || {}), ...Object.keys(va.days || {}), ...Object.keys(confirmedDaysFromEvents)])].sort();
    for (const d of allDayKeys) {
      const rowA = va.days?.[d] || {};
      const rowB = vb.days?.[d] || {};
      const rowRaw = rawDaysFromAll[d] || {};
      const rowConf = confirmedDaysFromEvents[d] || {};
      const mergedDay = {};
      for (const metric of [...new Set([...Object.keys(rowA), ...Object.keys(rowB), ...Object.keys(rowConf)])].sort()) {
        const legacyMax = Math.max(Number(rowA[metric] || 0), Number(rowB[metric] || 0));
        const rawSum = Number(rowRaw[metric] || 0);
        const confSum = Number(rowConf[metric] || 0);
        const prunedExcess = Math.max(0, legacyMax - rawSum);
        const val = confSum + prunedExcess;
        if (val > 0) mergedDay[metric] = val;
      }
      if (Object.keys(mergedDay).length) days[d] = mergedDay;
    }

    // 8. Personal word list (commutative tie-break + non-destructive multi-sense union)
    const personalMap = new Map();
    for (const item of [...(vb.personal || []), ...(va.personal || [])]) {
      if (!item || !item.word) continue;
      const key = normWord(item.word);
      const prev = personalMap.get(key);
      if (!prev) {
        const senses = mergeCollectedSenses(extractShorthandSenses(item), []);
        personalMap.set(key, senses.length ? { ...item, collectedSenses: senses } : { ...item });
      } else {
        const pt = Number(prev.updatedAt || 0);
        const it = Number(item.updatedAt || 0);
        const itemWins = it !== pt ? it > pt : stableCanonical(item) > stableCanonical(prev);
        const newer = itemWins ? item : prev;
        const older = itemWins ? prev : item;
        const senses = mergeCollectedSenses(extractShorthandSenses(prev), extractShorthandSenses(item));
        const mergedPersonal = {
          ...older,
          ...newer,
          updatedAt: Math.max(pt, it),
          ...(senses.length ? { collectedSenses: senses } : {}),
        };
        if (!mergedPersonal.gloss && older.gloss) mergedPersonal.gloss = older.gloss;
        personalMap.set(key, mergedPersonal);
      }
    }
    const personal = [...personalMap.values()].sort((x, y) => normWord(x.word).localeCompare(normWord(y.word)));

    // 9. Collected queue (commutative tie-break + non-destructive multi-sense union)
    const queueMap = new Map();
    for (const item of [...(vb.collectedQueue || []), ...(va.collectedQueue || [])]) {
      if (!item || !item.word) continue;
      const key = normWord(item.word);
      const prev = queueMap.get(key);
      if (!prev) {
        const senses = mergeCollectedSenses(extractShorthandSenses(item), []);
        queueMap.set(key, senses.length ? { ...item, collectedSenses: senses } : { ...item });
      } else {
        const prevTs = Math.max(prev.updatedAt || 0, prev.collectedAt || 0);
        const itemTs = Math.max(item.updatedAt || 0, item.collectedAt || 0);
        const itemWins = itemTs !== prevTs ? itemTs > prevTs : stableCanonical(item) > stableCanonical(prev);
        const newer = itemWins ? item : prev;
        const older = itemWins ? prev : item;
        const senses = mergeCollectedSenses(extractShorthandSenses(prev), extractShorthandSenses(item));
        queueMap.set(key, {
          ...older,
          ...newer,
          collectedAt: Math.max(prev.collectedAt || 0, item.collectedAt || 0),
          updatedAt: Math.max(prevTs, itemTs),
          consumedOnPhone: itemTs === prevTs
            ? Boolean(prev.consumedOnPhone || item.consumedOnPhone)
            : Boolean(newer.consumedOnPhone),
          writingTag: itemTs === prevTs
            ? Boolean(prev.writingTag || item.writingTag)
            : Boolean(newer.writingTag),
          deleted: itemTs === prevTs
            ? Boolean(prev.deleted && item.deleted)
            : Boolean(newer.deleted),
          ...(senses.length ? { collectedSenses: senses } : {}),
        });
      }
    }
    const collectedQueue = [...queueMap.values()].sort((x, y) => (y.collectedAt || 0) - (x.collectedAt || 0) || normWord(x.word).localeCompare(normWord(y.word)));

    // 10. Daily writing accumulation log (monotonic)
    const wa = va.writingAccum && typeof va.writingAccum === 'object' ? va.writingAccum : null;
    const wb = vb.writingAccum && typeof vb.writingAccum === 'object' ? vb.writingAccum : null;
    let writingAccum = null;
    if (wa || wb) {
      const masteredSet = new Set([
        ...(Array.isArray(wb?.masteredIds) ? wb.masteredIds : []),
        ...(Array.isArray(wa?.masteredIds) ? wa.masteredIds : []),
      ].map(x => String(x || '').trim()).filter(Boolean));
      const byDay = {};
      for (const dk of [...new Set([...Object.keys(wb?.byDay || {}), ...Object.keys(wa?.byDay || {})])].sort()) {
        const cnt = Math.max(Number(wb?.byDay?.[dk] || 0), Number(wa?.byDay?.[dk] || 0));
        if (cnt > 0) byDay[dk] = Math.trunc(cnt);
      }
      writingAccum = {
        masteredIds: [...masteredSet].sort(),
        byDay,
        updatedAt: Math.max(Number(wb?.updatedAt || 0), Number(wa?.updatedAt || 0)),
      };
    }

    // 11. Independent early-review preferences ("想早点再练" — never modifies FSRS cards)
    const earlyReviewPrefs = mergeEarlyReviewPrefs(va.earlyReviewPrefs, vb.earlyReviewPrefs);
    const hasEarlyPrefs = Object.keys(earlyReviewPrefs).length > 0;

    // 12. Sense-level verification evidence, queue & micro-drill events (v4.4.0+ optional, omitted if empty for v4.3.0 compatibility)
    const senseEvidence = mergeSenseEvidence(va.senseEvidence, vb.senseEvidence);
    const hasSenseEvidence = Object.keys(senseEvidence).length > 0;
    const verifyQueue = mergeVerifyQueue(va.verifyQueue, vb.verifyQueue);
    const hasVerifyQueue = Object.keys(verifyQueue).length > 0;
    const microDrillEvents = mergeMicroDrillEvents(va.microDrillEvents, vb.microDrillEvents);
    const hasMicroDrillEvents = microDrillEvents.length > 0;

    // 13. 3-Subject Study Hub task progress, explicit task events & conflict-preserving offline drafts (v4.4.0+ optional)
    const ha = a.studyHub && typeof a.studyHub === 'object' ? a.studyHub : {};
    const hb = b.studyHub && typeof b.studyHub === 'object' ? b.studyHub : {};
    const taskEvents = mergeTaskEvents(ha.taskEvents, hb.taskEvents);
    const taskProgress = mergeTaskProgress(ha.taskProgress, hb.taskProgress, taskEvents);
    const drafts = mergeDrafts(ha.drafts, hb.drafts);
    const hasStudyHub = Object.keys(taskProgress).length > 0 || taskEvents.length > 0 || Object.keys(drafts).length > 0;

    const mergedUpdatedAt = Math.max(Number(a.updatedAt || 0), Number(b.updatedAt || 0)) || Date.now();

    return {
      syncVersion: 1,
      updatedAt: mergedUpdatedAt,
      devices,
      profile,
      vocab: {
        cards,
        events,
        days,
        personal,
        collectedQueue,
        ...(writingAccum ? { writingAccum } : {}),
        ...(hasEarlyPrefs ? { earlyReviewPrefs } : {}),
        ...(hasSenseEvidence ? { senseEvidence } : {}),
        ...(hasVerifyQueue ? { verifyQueue } : {}),
        ...(hasMicroDrillEvents ? { microDrillEvents } : {}),
        ...(hasUndoneIds ? { undoneEventIds } : {}),
        ...(hasUndoMeta ? { undoMeta } : {}),
      },
      reading: { attempts, highlights, paraNotes, masteredMistakes, coach20: {...(rb.coach20||{}),...(ra.coach20||{})} },
      listening: { attempts: listeningAttempts },
      suspectedDuplicates,
      ...(hasStudyHub ? { studyHub: { taskProgress, taskEvents, drafts } } : {}),
      ...(examLiveBrief ? { examLiveBrief } : {}),
    };
  }

  // Optional top-level "exam weak-point brief" written by StudyNote / AI grading.
  // Shape: { paperTitle, examTrack, updatedAt, summary, weakWords: [{ word, meaning, note }], hardSentences: [], debateTopic }.
  function normalizeExamLiveBrief(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const weakWords = (Array.isArray(raw.weakWords) ? raw.weakWords : [])
      .map(w => (typeof w === 'string' ? { word: w } : w))
      .filter(w => w && typeof w === 'object' && text(w.word, 60))
      .slice(0, 40)
      .map(w => ({ word: text(w.word, 60), meaning: text(w.meaning, 80), note: text(w.note, 160) }));
    const hardSentences = (Array.isArray(raw.hardSentences) ? raw.hardSentences : [])
      .map(s => (typeof s === 'string' ? s : (s && typeof s === 'object' ? (s.en || s.text || '') : '')))
      .map(s => text(s, 400))
      .filter(Boolean)
      .slice(0, 10);
    const brief = {
      paperTitle: text(raw.paperTitle, 120),
      examTrack: text(raw.examTrack, 20),
      updatedAt: Math.max(0, Number(raw.updatedAt) || 0),
      summary: text(raw.summary, 1200),
      weakWords,
      hardSentences,
      debateTopic: text(raw.debateTopic, 300),
    };
    if (!brief.paperTitle && !brief.summary && !weakWords.length && !hardSentences.length && !brief.debateTopic) return null;
    return brief;
  }

  function pickExamLiveBrief(a, b) {
    const na = normalizeExamLiveBrief(a);
    const nb = normalizeExamLiveBrief(b);
    if (!na) return nb;
    if (!nb) return na;
    if (nb.updatedAt !== na.updatedAt) return nb.updatedAt > na.updatedAt ? nb : na;
    return stableCanonical(nb) > stableCanonical(na) ? nb : na;
  }

  function readingSummary(attempts = [], vocabCards = {}, collectedQueue = [], options = {}) {
    const rawList = Array.isArray(attempts) ? attempts : [];
    const suspected = options.suspectedDuplicates
      ? options.suspectedDuplicates
      : detectReadingSuspectedDuplicates(rawList);
    const excludeSet = buildExcludedSecondarySet(suspected, 'reading');
    const list = rawList.filter(att => att && (!att.id || !excludeSet.has(String(att.id))));
    const suspectedDuplicateCount = rawList.length - list.length;

    const byDifficulty = {};
    const byType = {};
    const byErrorTag = {};
    let totalQ = 0;
    let totalCorrect = 0;
    let totalSec = 0;
    let hesitantTotal = 0;
    let hesitantWrong = 0;
    let firstSubmitCount = 0;
    let totalChanges = 0;
    let changedToCorrect = 0;
    let changedToWrong = 0;
    let preSubmitEventCount = 0;
    let postSubmitEventCount = 0;
    let userEvidenceCount = 0;
    const recentMistakes = [];

    for (const att of list) {
      if (att.isFirstSubmit === true || Number(att.attemptNo) === 1) firstSubmitCount++;
      if (Array.isArray(att.preSubmitEvents)) preSubmitEventCount += att.preSubmitEvents.length;
      if (Array.isArray(att.postSubmitEvents)) postSubmitEventCount += att.postSubmitEvents.length;

      const diff = att.difficulty || 'L2';
      byDifficulty[diff] ||= { passages: 0, correct: 0, total: 0, sec: 0 };
      byDifficulty[diff].passages++;
      byDifficulty[diff].sec += att.durationSec || 0;
      totalSec += att.durationSec || 0;

      for (const item of (att.items || [])) {
        totalQ++;
        byDifficulty[diff].total++;
        const qtype = item.type || '细节题';
        byType[qtype] ||= { correct: 0, total: 0 };
        byType[qtype].total++;
        if (item.correct) {
          totalCorrect++;
          byDifficulty[diff].correct++;
          byType[qtype].correct++;
        }
        if (item.mark === 'hesitant') {
          hesitantTotal++;
          if (!item.correct) hesitantWrong++;
        }
        if (Number(item.changeCount || 0) > 0) {
          totalChanges += Number(item.changeCount || 0);
        }
        if (item.firstChosen != null && item.chosen != null && item.firstChosen !== item.chosen) {
          if (item.correct) changedToCorrect++;
          else changedToWrong++;
        }
        if (Array.isArray(item.userEvidence) && item.userEvidence.length) {
          userEvidenceCount++;
        }
        for (const tag of (item.errorTags || [])) {
          byErrorTag[tag] = (byErrorTag[tag] || 0) + 1;
        }
        if (!item.correct && recentMistakes.length < 15) {
          recentMistakes.push({
            passageId: att.passageId,
            title: att.title || att.passageId,
            difficulty: diff,
            no: item.no,
            type: qtype,
            errorTags: item.errorTags || [],
            note: item.note || '',
          });
        }
      }
    }

    // Cross-reference reading collected words with phone vocab cards
    const activeCollected = (collectedQueue || []).filter(x => x && !x.deleted);
    let collectedTotal = activeCollected.length;
    let collectedAlreadyLearned = 0;
    let collectedUnseen = 0;
    let collectedLapsed = 0;
    for (const item of activeCollected) {
      const wid = item.id || `w:${normWord(item.word)}`;
      const card = vocabCards[wid];
      if (!card || card.phase === 'queued') collectedUnseen++;
      else if (card.lapses > 0 || card.grade === 1) collectedLapsed++;
      else collectedAlreadyLearned++;
    }

    return {
      passagesDone: list.length,
      confirmedTotal: list.length,
      rawAttemptsCount: rawList.length,
      suspectedDuplicateCount,
      firstSubmitCount,
      totalQuestions: totalQ,
      totalCorrect,
      accuracy: totalQ ? Math.round((totalCorrect / totalQ) * 1000) / 1000 : null,
      avgMinutesPerPassage: list.length ? Math.round((totalSec / list.length / 60) * 10) / 10 : null,
      hesitantTotal,
      hesitantWrong,
      totalChanges,
      changedToCorrect,
      changedToWrong,
      preSubmitEventCount,
      postSubmitEventCount,
      userEvidenceCount,
      byDifficulty,
      byType,
      byErrorTag,
      recentMistakes,
      vocabBridge: {
        collectedTotal,
        collectedUnseen,
        collectedLapsed,
        collectedAlreadyLearned,
      },
    };
  }

  function listeningSummary(attempts = [], options = {}) {
    const rawList = Array.isArray(attempts) ? attempts : [];
    const suspected = options.suspectedDuplicates
      ? options.suspectedDuplicates
      : detectListeningSuspectedDuplicates(rawList);
    const excludeSet = buildExcludedSecondarySet(suspected, 'listening');
    const list = rawList.filter(att => att && (!att.id || !excludeSet.has(String(att.id))));
    const suspectedDuplicateCount = rawList.length - list.length;

    const bySection = {};
    const byErrorTag = {};
    const bySet = {};
    const uniqueSectionIds = new Set();
    let totalQ = 0;
    let totalCorrect = 0;
    let totalCetPoints = 0;
    let maxCetPoints = 0;
    let totalSec = 0;
    let hesitantTotal = 0;
    let hesitantWrong = 0;
    const recentMistakes = [];

    for (const att of list) {
      if (!att) continue;
      const secName = att.section || 'Section A';
      const setId = att.setId || 'unknown';
      const secId = att.sectionId || att.id;
      if (secId) uniqueSectionIds.add(secId);
      bySection[secName] ||= { attempts: 0, correct: 0, total: 0 };
      bySection[secName].attempts++;
      bySet[setId] ||= { sections: new Set(), correct: 0, total: 0, cetPoints: 0, maxCetPoints: 0 };
      if (secId) bySet[setId].sections.add(secId);
      totalSec += Number(att.durationSec || 0);
      totalCetPoints += Number(att.cetPoints || 0);
      maxCetPoints += Number(att.maxCetPoints || 0);
      bySet[setId].cetPoints += Number(att.cetPoints || 0);
      bySet[setId].maxCetPoints += Number(att.maxCetPoints || 0);

      const items = Array.isArray(att.items) ? att.items : [];
      if (items.length) {
        for (const item of items) {
          totalQ++;
          bySection[secName].total++;
          bySet[setId].total++;
          if (item.correct) {
            totalCorrect++;
            bySection[secName].correct++;
            bySet[setId].correct++;
          }
          if (item.mark === 'hesitant') {
            hesitantTotal++;
            if (!item.correct) hesitantWrong++;
          }
          for (const tag of (item.errorTags || [])) {
            byErrorTag[tag] = (byErrorTag[tag] || 0) + 1;
          }
          if (!item.correct && recentMistakes.length < 15) {
            recentMistakes.push({
              attemptId: att.id,
              setId,
              sectionId: secId,
              title: att.title || secId,
              section: secName,
              no: item.no,
              chosen: item.chosen || '',
              answer: item.answer || '',
              errorTags: item.errorTags || [],
              note: item.note || '',
            });
          }
        }
      } else {
        const t = Number(att.total || 0);
        const s = Number(att.score || 0);
        totalQ += t;
        totalCorrect += s;
        bySection[secName].total += t;
        bySection[secName].correct += s;
        bySet[setId].total += t;
        bySet[setId].correct += s;
      }
    }

    const setsSummary = {};
    let setsTouched = 0;
    for (const [sid, info] of Object.entries(bySet)) {
      if (sid === 'unknown') continue;
      setsTouched++;
      setsSummary[sid] = {
        sectionsDone: info.sections.size,
        correct: info.correct,
        total: info.total,
        cetPoints: Math.round(info.cetPoints * 10) / 10,
        maxCetPoints: Math.round(info.maxCetPoints * 10) / 10,
      };
    }

    return {
      attemptsCount: list.length,
      confirmedTotal: list.length,
      rawAttemptsCount: rawList.length,
      suspectedDuplicateCount,
      uniqueSections: uniqueSectionIds.size,
      setsTouched,
      totalQuestions: totalQ,
      totalCorrect,
      accuracy: totalQ ? Math.round((totalCorrect / totalQ) * 1000) / 1000 : null,
      avgMinutesPerSection: list.length ? Math.round((totalSec / list.length / 60) * 10) / 10 : null,
      totalCetPoints: Math.round(totalCetPoints * 10) / 10,
      maxCetPoints: Math.round(maxCetPoints * 10) / 10,
      hesitantTotal,
      hesitantWrong,
      bySection,
      byErrorTag,
      setsSummary,
      recentMistakes,
    };
  }

  return {
    EXAM_TRACKS,
    ERROR_TAGS,
    LISTENING_ERROR_TAGS,
    QUESTION_TYPES,
    CAPABILITIES,
    RATING_SCHEMA_VERSION,
    V430_RATING_SCHEMA_CUTOFF_MS,
    ZERO_SAMPLE_TEXT,
    DEVICE_LOCAL_PREF_KEYS,
    ALLOWED_LAB_IDS: [...ALLOWED_LAB_IDS],
    ALLOWED_RELATION_TYPES: [...ALLOWED_RELATION_TYPES],
    normWord,
    daysUntil,
    beijingDay,
    shanghaiDate,
    shanghaiDateStr,
    shiftYmd,
    validateCourseIndex,
    resolveCourseDay,
    buildReadingStudioUrl,
    buildVocabDeepLink,
    buildStudyNoteDeepLink,
    parseDeepLinkParams,
    makeSenseKey,
    normalizeCollectedSense,
    mergeCollectedSenses,
    normalizeEarlyReviewPref,
    mergeEarlyReviewPrefs,
    resolveRatingSchemaVersion,
    mergeSenseEvidence,
    mergeVerifyQueue,
    mergeMicroDrillEvents,
    mergeUndoneEventIds,
    mergeTaskEvents,
    mergeTaskProgress,
    mergeDrafts,
    exportState,
    classifyVocabEvent,
    eventDelta,
    cardStudyStamp,
    pickCard,
    computeStudyMinutes,
    vocabCapabilitySummary,
    detectVocabSuspectedDuplicates,
    detectReadingSuspectedDuplicates,
    detectListeningSuspectedDuplicates,
    mergeBundles,
    mergeStates: mergeBundles,
    normalizeExamLiveBrief,
    readingSummary,
    listeningSummary,
  };
})();

if (typeof window !== 'undefined') window.SyncModel = SyncModel;
if (typeof globalThis !== 'undefined') globalThis.SyncModel = SyncModel;
if (typeof module !== 'undefined') module.exports = SyncModel;
