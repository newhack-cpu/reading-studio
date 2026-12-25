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
  const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  const SAFE_TOKEN_RE = /^[A-Za-z0-9_.-]{1,80}$/;
  const MAX_SENSES_PER_WORD = 12;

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
        if (g >= 1 && g <= 4) {
          selfRating.total++;
          selfRating[`g${g}`]++;
        }
        if (ev.listenIssue === 'audio_unrecognized') selfRating.listenAudioUnrecognized++;
        else if (ev.listenIssue === 'meaning_unrecalled') selfRating.listenMeaningUnrecalled++;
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

    return {
      recognition,
      recall,
      context,
      unknown,
      selfRating,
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
    const profile = {};
    for (const k of Object.keys(profileRaw).sort()) profile[k] = profileRaw[k];
    if (!EXAM_TRACKS[profile.examTrack]) profile.examTrack = 'cet6';
    if (!profile.examDate) profile.examDate = EXAM_TRACKS[profile.examTrack].defaultDate;

    // 2. Devices timestamps (monotonic per device, sorted keys)
    const devices = {};
    for (const dev of [...new Set([...Object.keys(b.devices || {}), ...Object.keys(a.devices || {})])].sort()) {
      devices[dev] = Math.max(Number(b.devices?.[dev] || 0), Number(a.devices?.[dev] || 0));
    }

    // 3. Vocab cards (true studyStamp beats maintenance updatedAt; sorted keys)
    const va = a.vocab || {};
    const vb = b.vocab || {};
    const cards = {};
    for (const id of [...new Set([...Object.keys(vb.cards || {}), ...Object.keys(va.cards || {})])].sort()) {
      cards[id] = pickCard(va.cards?.[id], vb.cards?.[id]);
    }

    // 3a. Vocab events: auto-dedup ONLY provable same-source duplicates (`id` or explicit `ek`);
    // heuristic cross-device overlaps are preserved raw and listed in `suspectedDuplicates[]`.
    const allEvents = dedupVocabEventsProvable([...(vb.events || []), ...(va.events || [])]);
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

    // 7. Recompute daily vocab counts from confirmed deduplicated events (never double-counting suspected duplicates),
    // while preserving pruned historical day rows whose events aged past the 8000-event window.
    const excludedVocabIds = buildExcludedSecondarySet(suspectedDuplicates, 'vocab');
    const rawDaysFromAll = {};
    const confirmedDaysFromEvents = {};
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
      },
      reading: { attempts, highlights, paraNotes, masteredMistakes },
      listening: { attempts: listeningAttempts },
      suspectedDuplicates,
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
    normalizeExamLiveBrief,
    readingSummary,
    listeningSummary,
  };
})();

if (typeof module !== 'undefined') module.exports = SyncModel;
