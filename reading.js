'use strict';

(() => {
  const STORAGE_KEY = 'tablet-reading-state-v1';
  const GH_KEY = 'tablet-reading-github-v1';
  const AI_KEY = 'tablet-reading-ai-v1';
  const THEME_KEY = 'tablet-reading-theme-v1';
  const DRAFT_KEY = 'tablet-reading-drafts-v1';
  const PHONE_MODE_KEY = 'tablet-reading-phone-listen-v1';
  const MAX_409_RETRIES = 3;
  const DEFAULT_GH_REPO = 'newhack-cpu/study-sync';
  const APK_PAGES_BASE = 'https://newhack-cpu.github.io/reading-studio/';
  const DEFAULT_APK_META = {
    versionCode: 29,
    versionName: '4.1.1',
    notes: 'v4.1.1：2023–2027 考研英一新纲热词补齐，无损新增 190 词 + 独立新纲热词书 151 词 + EPUB 5500 100% 覆盖 + 72 组近义辨析 / 155 条固定搭配，历史 FSRS 零丢失',
    downloadUrl: `${APK_PAGES_BASE}downloads/Exam-English-Cards-latest.apk`,
    fallbackUrl: APK_PAGES_BASE,
    sha256: 'ef293e468e9a6dab6b32ed7330c5fdb3c7b415cd20d14be86b306abd82a3fbf9',
    sizeBytes: 6563950,
  };
  const apkMeta = Object.assign({}, DEFAULT_APK_META);

  const DEFAULT_STUDYNOTE_META = {
    versionCode: 5,
    versionName: '2.0.1',
    packageName: 'com.darks.study.studynote',
    notes: '红队实测修复：云端同步差集自动清理退役六级幽灵卡并净化英语一分区 + AI助教跨学科严格隔离 + 并发落盘原子锁与今日净学时精准校准 + 书架全本/笔迹页灵活导出',
    downloadUrl: `${APK_PAGES_BASE}downloads/StudyNote-latest.apk`,
    fallbackUrl: APK_PAGES_BASE,
    sha256: '4cd18cb70d759e7b191b147f8274c43c750f1a1e1fefa9e218a463f1a7d412ae',
    sizeBytes: 131684,
  };
  const studyNoteMeta = Object.assign({}, DEFAULT_STUDYNOTE_META);

  function isFileProtocol() {
    return location.protocol === 'file:';
  }

  function getApkDownloadHref() {
    if (isFileProtocol()) {
      return apkMeta.downloadUrl || DEFAULT_APK_META.downloadUrl;
    }
    return './downloads/Exam-English-Cards-latest.apk';
  }

  function getApkDownloadFilename() {
    const ver = String(apkMeta.versionName || DEFAULT_APK_META.versionName).replace(/^v/i, '');
    return `Exam-English-Cards-v${ver}.apk`;
  }

  function getStudyNoteDownloadHref() {
    if (isFileProtocol()) {
      return studyNoteMeta.downloadUrl || DEFAULT_STUDYNOTE_META.downloadUrl;
    }
    return './downloads/StudyNote-latest.apk';
  }

  function getStudyNoteDownloadFilename() {
    const ver = String(studyNoteMeta.versionName || DEFAULT_STUDYNOTE_META.versionName).replace(/^v/i, '');
    return `StudyNote-v${ver}.apk`;
  }

  function formatApkSize(bytes) {
    const n = Number(bytes || 0);
    if (!Number.isFinite(n) || n <= 0) return '';
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function updateApkDownloadUI() {
    const ver = String(apkMeta.versionName || DEFAULT_APK_META.versionName).replace(/^v/i, '');
    const href = getApkDownloadHref();
    const filename = getApkDownloadFilename();
    const notes = String(apkMeta.notes || DEFAULT_APK_META.notes).trim();
    const sizeTxt = formatApkSize(apkMeta.sizeBytes);
    const verBadge = sizeTxt ? `v${ver} · ${sizeTxt}` : `v${ver}`;
    const btnLabel = `📲 下载最新词卡 APK（v${ver} · 手机/平板直装）`;

    const phoneBtn = document.getElementById('btn-phone-apk-dl');
    if (phoneBtn) {
      phoneBtn.setAttribute('href', href);
      phoneBtn.setAttribute('download', filename);
      phoneBtn.textContent = btnLabel;
    }
    const phoneVer = document.getElementById('phone-apk-ver');
    if (phoneVer) phoneVer.textContent = verBadge;
    const phoneNotes = document.getElementById('phone-apk-notes');
    if (phoneNotes) phoneNotes.textContent = notes;

    const anaBtn = document.getElementById('btn-ana-apk-dl');
    if (anaBtn) {
      anaBtn.setAttribute('href', href);
      anaBtn.setAttribute('download', filename);
      anaBtn.textContent = btnLabel;
    }
    const anaBadge = document.getElementById('ana-apk-badge');
    if (anaBadge) anaBadge.textContent = verBadge;
    const anaNotes = document.getElementById('ana-apk-notes');
    if (anaNotes) anaNotes.textContent = notes;
    const anaHint = document.getElementById('ana-apk-hint');
    if (anaHint) {
      anaHint.textContent = isFileProtocol()
        ? '当前为离线单文件模式，点击将跳转在线直下通道；覆盖安装保留原有背词记录。'
        : '覆盖安装保留原有背词记录 · 兼容 Android 手机与华为鸿蒙平板 · App 内亦支持一键检查更新。';
    }

    const snVer = String(studyNoteMeta.versionName || DEFAULT_STUDYNOTE_META.versionName).replace(/^v/i, '');
    const snHref = getStudyNoteDownloadHref();
    const snFile = getStudyNoteDownloadFilename();
    const snNotes = String(studyNoteMeta.notes || DEFAULT_STUDYNOTE_META.notes).trim();
    const snSize = formatApkSize(studyNoteMeta.sizeBytes);
    const snBadge = snSize ? `v${snVer} · ${snSize}` : `v${snVer}`;
    const snBtnLabel = `✍️ 下载 StudyNote v${snVer}（全科考研手写本 · 5科分区 + 5套矢量模板 + 末尾加页）`;

    const phoneSnBtn = document.getElementById('btn-phone-studynote-dl');
    if (phoneSnBtn) {
      phoneSnBtn.setAttribute('href', snHref);
      phoneSnBtn.setAttribute('download', snFile);
      phoneSnBtn.textContent = snBtnLabel;
    }
    const phoneSnVer = document.getElementById('phone-studynote-ver');
    if (phoneSnVer) phoneSnVer.textContent = snBadge;
    const phoneSnNotes = document.getElementById('phone-studynote-notes');
    if (phoneSnNotes) phoneSnNotes.textContent = snNotes;

    const anaSnBtn = document.getElementById('btn-ana-studynote-dl');
    if (anaSnBtn) {
      anaSnBtn.setAttribute('href', snHref);
      anaSnBtn.setAttribute('download', snFile);
      anaSnBtn.textContent = snBtnLabel;
    }
    const anaSnBadge = document.getElementById('ana-studynote-badge');
    if (anaSnBadge) anaSnBadge.textContent = snBadge;
    const anaSnNotes = document.getElementById('ana-studynote-notes');
    if (anaSnNotes) anaSnNotes.textContent = snNotes;
    const anaSnHint = document.getElementById('ana-studynote-hint');
    if (anaSnHint) {
      anaSnHint.textContent = isFileProtocol()
        ? '当前为离线单文件模式，点击将跳转在线直下通道；独立包名与词卡 App 零冲突共存。'
        : '独立包名（com.darks.study.studynote）与词卡 App 共存零冲突 · 内置 OTA 一键更新。';
    }
  }

  async function fetchApkVersionMeta() {
    if (!/^https?:$/i.test(location.protocol)) return;
    const pull = async (url, target) => {
      try {
        const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (data && typeof data === 'object') {
          if (data.versionName) target.versionName = String(data.versionName).replace(/^v/i, '');
          if (Number.isFinite(Number(data.versionCode))) target.versionCode = Number(data.versionCode);
          const remoteNotes = (typeof data.notes === 'string' && data.notes.trim())
            ? data.notes.trim()
            : ((typeof data.releaseNotes === 'string' && data.releaseNotes.trim()) ? data.releaseNotes.trim() : '');
          if (remoteNotes) target.notes = remoteNotes;
          if (typeof data.downloadUrl === 'string' && /^https:\/\//i.test(data.downloadUrl)) target.downloadUrl = data.downloadUrl;
          if (typeof data.fallbackUrl === 'string' && /^https:\/\//i.test(data.fallbackUrl)) target.fallbackUrl = data.fallbackUrl;
          if (typeof data.sha256 === 'string') target.sha256 = data.sha256.trim();
          if (Number.isFinite(Number(data.sizeBytes))) target.sizeBytes = Number(data.sizeBytes);
          updateApkDownloadUI();
        }
      } catch {
        // Graceful fallback to static metadata
      }
    };
    await Promise.all([
      pull('./apk-version.json', apkMeta),
      pull('./studynote-version.json', studyNoteMeta),
    ]);
  }

  const TIER_META = {
    L1: { name: 'L1 四级真题/基础', desc: '基础定位与常规词义' },
    L2: { name: 'L2 六级真题', desc: '高频学术词与同义替换' },
    L3: { name: 'L3 考研英一', desc: '长难句、熟词僻义与逻辑推断' },
    L4: { name: 'L4 外刊拔高', desc: 'Economist/Nature 同源压轴' },
  };
  const LETTERS = ['A', 'B', 'C', 'D'];

  // 1. Register offline PWA Service Worker when served over http/https (skipped safely in file:// standalone HTML)
  let swWaitingWorker = null;
  let swRefreshing = false;
  function showSwUpdateBar(worker) {
    swWaitingWorker = worker || swWaitingWorker;
    const bar = document.getElementById('sw-update-bar');
    if (bar) bar.hidden = false;
  }
  if ('serviceWorker' in navigator && /^https?:$/i.test(location.protocol)) {
    let hadSwController = Boolean(navigator.serviceWorker.controller);
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').then(reg => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          showSwUpdateBar(reg.waiting);
        }
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              showSwUpdateBar(nw);
            }
          });
        });
      }).catch(() => {});
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (swRefreshing) location.reload();
        else if (hadSwController) showSwUpdateBar(null);
        hadSwController = true;
      });
    });
  }

  // 2. Phone Screen Guard (Reading stays large-screen only; Listening Studio unlocks on phones)
  function isPhoneDevice() {
    const shortest = Math.min(window.screen?.width || 1024, window.screen?.height || 768);
    const mobileUA = /Android.*Mobile|iPhone|iPod|HarmonyOS.*Phone|Mobile/i.test(navigator.userAgent || '');
    return shortest < 600 || (mobileUA && window.innerWidth < 680);
  }
  const isPhone = isPhoneDevice();

  // 3. Load Offline Dictionary (7,417 words from shared deck.js)
  const deckWords = window.studyDeck?.words || [];
  const wordByKey = new Map();
  for (const w of deckWords) {
    const k = SyncModel.normWord(w.word);
    if (!wordByKey.has(k)) wordByKey.set(k, w);
  }

  // 4. Persistent State
  function loadJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || '') || fallback; }
    catch { return fallback; }
  }

  const rawState = loadJson(STORAGE_KEY, {});
  const state = {
    profile: Object.assign({ examTrack: 'kaoyan1', examDate: '2027-12-18', updatedAt: 0 }, rawState.profile || {}),
    vocab: Object.assign({ cards: {}, days: {}, events: [], personal: [], collectedQueue: [], earlyReviewPrefs: {} }, rawState.vocab || {}),
    reading: Object.assign({ attempts: [], highlights: {}, paraNotes: {}, masteredMistakes: {} }, rawState.reading || {}),
    listening: Object.assign({ attempts: [] }, rawState.listening || {}),
    suspectedDuplicates: Array.isArray(rawState.suspectedDuplicates) ? rawState.suspectedDuplicates : [],
    examLiveBrief: SyncModel.normalizeExamLiveBrief ? SyncModel.normalizeExamLiveBrief(rawState.examLiveBrief) : (rawState.examLiveBrief || null),
    customPassages: Array.isArray(rawState.customPassages) ? rawState.customPassages : [],
    lastAiReport: rawState.lastAiReport || '',
    lastAiAt: rawState.lastAiAt || 0,
  };

  const ghConfig = Object.assign({ repo: DEFAULT_GH_REPO, path: 'sync/study-state.json', token: '', lastSyncAt: 0, dirtyAt: 0 }, loadJson(GH_KEY, {}));
  if (!String(ghConfig.repo || '').trim()) ghConfig.repo = DEFAULT_GH_REPO;
  const aiConfig = Object.assign({ key: '', model: 'deepseek-flash' }, loadJson(AI_KEY, {}));
  const LISTEN_TAGS = SyncModel.LISTENING_ERROR_TAGS || ['生词卡壳', '连读吞音没听出', '同义替换没反应', '预读太慢漏听', '被原词陷阱带偏'];
  const AUTO_SYNC_DEBOUNCE_MS = 5500;

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch { toast('本地保存空间不足，请先导出备份'); }
  }
  function saveGh() { localStorage.setItem(GH_KEY, JSON.stringify(ghConfig)); }
  function saveAi() { localStorage.setItem(AI_KEY, JSON.stringify(aiConfig)); }

  // Theme
  const savedTheme = localStorage.getItem(THEME_KEY);
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) document.documentElement.dataset.theme = 'dark';

  function preferredTierForTrack(trackId) {
    if (trackId === 'kaoyan1' || trackId === 'kaoyan2') return 'L3';
    if (trackId === 'cet4') return 'L1';
    return 'L2';
  }

  function tierOrderForTrack(trackId) {
    if (trackId === 'kaoyan1' || trackId === 'kaoyan2') return { L3: 0, L4: 1, L2: 2, L1: 3 };
    if (trackId === 'cet4') return { L1: 0, L2: 1, L3: 2, L4: 3 };
    return { L2: 0, L3: 1, L1: 2, L4: 3 };
  }

  // UI Runtime State
  let view = 'library'; // library | studio | mistakes | vocab | analytics
  let libMode = 'passages'; // passages | sets
  let filterTier = (state.profile.examTrack === 'kaoyan1' || state.profile.examTrack === 'kaoyan2') ? 'L3' : 'ALL';
  let filterStatus = 'ALL';
  let libSearch = '';
  let mistakeSource = 'ALL'; // ALL | READING | LISTENING
  let mistakeFilter = 'ACTIVE'; // ACTIVE | WRONG | HESITANT | UNTAGGED | MASTERED | ALL
  let mistakeTier = 'ALL';
  let mistakeType = 'ALL';
  let mistakeTag = 'ALL';
  let mistakeListenSection = 'ALL';
  let mistakeListenTag = 'ALL';
  let vocabFilter = 'ALL'; // ALL | PENDING | SYNCED | WRITING
  let vocabSearch = '';
  let analyticsScope = 'ALL'; // ALL | LATEST
  let currentPassageId = null;
  let activeDraft = null; // single-passage draft
  let activeSet = null;   // { id, title, difficulty, passageIds, activeIndex, startedAt, timeLimitMin, drafts: {pid: {answers, marks}}, submittedIds: {pid: attemptId}, submitted: bool, totalSec: number }
  let highlightMode = false;
  let showTranslations = false;
  let showStudyPack = false;
  let showIntensiveMode = false;
  let intensiveView = 'all'; // all | fold | key | blind
  const intensiveOpenParas = {}; // { [passageId]: Set<number> }
  const intensiveRevealedSents = {}; // { [passageId]: Set<string> }
  let activeEvidenceSid = null;
  let showReadingGuide = true;
  let evidenceTargetQ = null; // question number currently picking evidence for (optional, pre- or post-submit)
  let submittingGuard = false;
  let fontSize = 18;
  let timerHandle = null;
  let syncing = false;
  let autoSyncTimer = null;
  let pendingAutoPush = false;
  let authWarnShown = false;
  let syncAuthErrorMsg = '';
  let syncLastErrorMsg = '';
  let aiBusy = false;
  let activePopWord = null;
  let editingVocabKey = null;
  let pendingSelection = null; // { phrase, sentence }
  let grammarTab = 'tense';
  let essayTab = 'sk1';
  let essayTimerSec = 1800;
  let essayTimerRunning = false;
  let essayTimerHandle = null;
  let lcSource = 'synced_today_collected';
  let lcMode = 'visual_sentence';
  let lcCount = 10;
  let lcTrack = window.ReadingLiveCoach ? window.ReadingLiveCoach.defaultTrackFor(state.profile.examTrack) : 'kaoyan1';
  let lcSeed = 0;
  let lcExcluded = [];
  let lcLastResult = null;
  let lcLastPrompt = '';
  let lcPreviewOpen = false;
  const sopProgress = {}; // { [passageId]: { located, studied, collected, synced } }

  const mainEl = document.getElementById('main');
  const toastEl = document.getElementById('toast');
  const wordPop = document.getElementById('word-pop');
  const selBar = document.getElementById('sel-bar');
  const vocabModal = document.getElementById('vocab-modal');
  const grammarModal = document.getElementById('grammar-modal');
  const essayModal = document.getElementById('essay-modal');
  const liveCoachModal = document.getElementById('live-coach-modal');
  const tourInvite = document.getElementById('tour-invite');
  const tourRoot = document.getElementById('tour-root');
  let toastTimer = null;

  function markSop(key) {
    if (!currentPassageId) return;
    sopProgress[currentPassageId] ||= {};
    sopProgress[currentPassageId][key] = true;
  }

  function hideSelBar() {
    if (selBar) selBar.hidden = true;
    const prevEl = document.getElementById('sel-preview');
    if (prevEl) prevEl.textContent = '';
    pendingSelection = null;
  }

  function closeAndClearWordPop() {
    if (wordPop) wordPop.hidden = true;
    activePopWord = null;
    const wEl = document.getElementById('pop-word');
    const iEl = document.getElementById('pop-ipa');
    const lEl = document.getElementById('pop-lemma');
    const bEl = document.getElementById('pop-body');
    if (wEl) wEl.textContent = '';
    if (iEl) iEl.textContent = '';
    if (lEl) { lEl.textContent = ''; lEl.hidden = true; }
    if (bEl) bEl.innerHTML = '';
  }

  function resetReviewUiState() {
    showTranslations = false;
    showStudyPack = false;
    showIntensiveMode = false;
    intensiveView = 'all';
    activeEvidenceSid = null;
    evidenceTargetQ = null;
    closeAndClearWordPop();
    hideSelBar();
  }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function allPassages() {
    const builtIn = window.readingBank?.passages || [];
    const custom = Array.isArray(state.customPassages) ? state.customPassages : [];
    const map = new Map();
    for (const p of [...builtIn, ...custom]) map.set(p.id, p);
    return [...map.values()];
  }

  function passageById(id) {
    return allPassages().find(p => p.id === id);
  }

  function intensiveFor(passageId) {
    return window.kaoyanIntensive2012_2015?.passages?.[passageId] || null;
  }

  function intensiveQuestionFor(passageId, qNo) {
    const pack = intensiveFor(passageId);
    if (!pack || !Array.isArray(pack.questions)) return null;
    return pack.questions.find(q => Number(q.no) === Number(qNo) || Number(q.examNo) === Number(qNo)) || null;
  }

  function attemptsFor(passageId) {
    return (state.reading.attempts || []).filter(a => a.passageId === passageId);
  }

  function activeQueue() {
    return (state.vocab.collectedQueue || []).filter(x => x && !x.deleted);
  }

  function collectedSet() {
    return new Set(activeQueue().map(x => SyncModel.normWord(x.word)));
  }

  // ---- v23 Session, Versioning, Evidence & Anti-Spoiler Core ----
  const OFFLINE_HONEST_NOTE = '离线说明：本精读台及离线单文件版内置完整前端题库以支持纯离线使用；「📝 独立检测」防护的是正常作答流程中的意外泄底（译文/精读/解析/题型/查词/历史记录），并非针对浏览器 F12 源码审查的防作弊加密。';

  function currentDeviceId() {
    return isPhone ? 'phone-web' : 'tablet-huawei';
  }

  function makeSessionId(prefix = 'rs') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function fnv1aHex(str) {
    let h = 0x811c9dc5;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }

  const passageVersionCache = new Map();
  function computePassageVersion(p) {
    if (!p || !p.id) return 'v1:00000000';
    if (p.version) return String(p.version);
    if (passageVersionCache.has(p.id)) return passageVersionCache.get(p.id);
    const body = [
      p.id,
      ...(Array.isArray(p.paragraphs) ? p.paragraphs : []),
      ...(Array.isArray(p.questions) ? p.questions.map(q => `${q.no}:${q.stem || ''}`) : []),
    ].join('\n');
    const ver = `v1:${fnv1aHex(body)}`;
    passageVersionCache.set(p.id, ver);
    return ver;
  }

  function createFreshDraft(passageId, examMode = 'independent_test') {
    const p = passageById(passageId);
    return {
      passageId,
      passageVersion: computePassageVersion(p),
      sessionId: makeSessionId('rs'),
      examMode: examMode === 'study' ? 'study' : 'independent_test',
      startedAt: Date.now(),
      firstChoiceAt: null,
      eventSeq: 0,
      lastEventAt: 0,
      answers: {},
      firstAnswers: {},
      choiceHistory: {},
      marks: {},
      userEvidence: {},
      preSubmitEvents: [],
      hintsShown: {},
      submittedAttemptId: null,
    };
  }

  function normalizeDraftShape(raw, pid, fallbackExamMode = 'independent_test') {
    const base = createFreshDraft(pid, raw?.examMode || fallbackExamMode);
    if (!raw || typeof raw !== 'object') return base;
    const answers = raw.answers && typeof raw.answers === 'object' ? { ...raw.answers } : {};
    const firstAnswers = raw.firstAnswers && typeof raw.firstAnswers === 'object' ? { ...raw.firstAnswers } : {};
    const choiceHistory = {};
    if (raw.choiceHistory && typeof raw.choiceHistory === 'object') {
      for (const [k, v] of Object.entries(raw.choiceHistory)) {
        if (Array.isArray(v)) choiceHistory[k] = v.map(x => ({ ...x }));
      }
    }
    const userEvidence = {};
    if (raw.userEvidence && typeof raw.userEvidence === 'object') {
      for (const [k, v] of Object.entries(raw.userEvidence)) {
        if (Array.isArray(v)) userEvidence[k] = v.map(x => ({ ...x }));
      }
    }
    const preSubmitEvents = Array.isArray(raw.preSubmitEvents) ? raw.preSubmitEvents.map(x => ({ ...x })) : [];
    const maxSeqFromEvents = preSubmitEvents.reduce((m, e) => Math.max(m, Number(e?.seq || 0)), 0);
    let maxSeqFromHist = 0;
    for (const arr of Object.values(choiceHistory)) {
      for (const item of arr) maxSeqFromHist = Math.max(maxSeqFromHist, Number(item?.seq || 0));
    }
    const eventSeq = Math.max(Number(raw.eventSeq || 0), maxSeqFromEvents, maxSeqFromHist);
    return {
      passageId: pid,
      passageVersion: raw.passageVersion || base.passageVersion,
      sessionId: raw.sessionId || base.sessionId,
      examMode: raw.examMode === 'study' ? 'study' : (fallbackExamMode === 'study' ? 'study' : 'independent_test'),
      startedAt: Number(raw.startedAt || base.startedAt),
      firstChoiceAt: raw.firstChoiceAt ? Number(raw.firstChoiceAt) : null,
      eventSeq,
      lastEventAt: Number(raw.lastEventAt || 0),
      answers,
      firstAnswers,
      choiceHistory,
      marks: raw.marks && typeof raw.marks === 'object' ? { ...raw.marks } : {},
      userEvidence,
      preSubmitEvents,
      hintsShown: raw.hintsShown && typeof raw.hintsShown === 'object' ? { ...raw.hintsShown } : {},
      submittedAttemptId: raw.submittedAttemptId || null,
    };
  }

  function activeLockedPassageIds() {
    const locked = new Set();
    if (activeSet && !activeSet.submitted && Array.isArray(activeSet.passageIds)) {
      for (const pid of activeSet.passageIds) locked.add(pid);
    }
    if (activeDraft && !activeDraft.submittedAttemptId && activeDraft.passageId) {
      locked.add(activeDraft.passageId);
    }
    return locked;
  }

  function isPassageLocked(pid) {
    return Boolean(pid && activeLockedPassageIds().has(pid));
  }

  function currentExamMode() {
    if (activeSet) return activeSet.examMode === 'study' ? 'study' : 'independent_test';
    return activeDraft?.examMode === 'study' ? 'study' : 'independent_test';
  }

  function isIndependentPreSubmit() {
    return Boolean(!currentAttempt() && currentExamMode() === 'independent_test');
  }

  function nextDraftEventMeta(draft) {
    draft.eventSeq = Number(draft.eventSeq || 0) + 1;
    const at = Math.max(Date.now(), Number(draft.lastEventAt || 0));
    draft.lastEventAt = at;
    return { at, seq: draft.eventSeq };
  }

  function recordPreSubmitEvent(draft, type, target = '', extra = null) {
    if (!draft || currentAttempt()) return null;
    const { at, seq } = nextDraftEventMeta(draft);
    const ev = {
      type: String(type || 'event'),
      target: String(target || ''),
      ...(extra && typeof extra === 'object' ? extra : {}),
      phase: 'before_submit',
      at,
      seq,
    };
    draft.preSubmitEvents ||= [];
    if (draft.preSubmitEvents.length < 500) draft.preSubmitEvents.push(ev);
    saveReadingDraft();
    return ev;
  }

  function recordPostSubmitEvent(attempt, type, target = '', extra = null) {
    if (!attempt) return null;
    attempt.postSubmitEvents ||= [];
    const lastEv = attempt.postSubmitEvents[attempt.postSubmitEvents.length - 1];
    const baseSeq = Math.max(
      Number(attempt.eventSeq || 0),
      Number(lastEv?.seq || 0),
      ...(Array.isArray(attempt.preSubmitEvents) ? attempt.preSubmitEvents.map(e => Number(e?.seq || 0)) : [0])
    );
    const seq = baseSeq + 1;
    attempt.eventSeq = seq;
    const floorAt = Math.max(Number(attempt.submittedAt || 0), Number(lastEv?.at || 0));
    const at = Math.max(Date.now(), floorAt);
    const ev = {
      type: String(type || 'event'),
      target: String(target || ''),
      ...(extra && typeof extra === 'object' ? extra : {}),
      phase: 'after_submit',
      at,
      seq,
    };
    if (attempt.postSubmitEvents.length < 500) attempt.postSubmitEvents.push(ev);
    attempt.updatedAt = at;
    saveState();
    markDirty('reading-post-event');
    return ev;
  }

  // ---- Vocabulary Question Target Word Detector (Anti-Spoiler Category 1) ----
  const STOP_EN = new Set([
    'the', 'and', 'for', 'that', 'this', 'with', 'from', 'into', 'onto', 'over', 'under', 'about',
    'more', 'most', 'some', 'such', 'than', 'then', 'they', 'them', 'their', 'there', 'these', 'those',
    'have', 'has', 'had', 'been', 'being', 'were', 'was', 'are', 'not', 'but', 'can', 'will', 'would',
    'could', 'should', 'may', 'might', 'must', 'what', 'which', 'who', 'whom', 'when', 'where', 'why',
    'how', 'one', 'two', 'all', 'any', 'both', 'each', 'few', 'many', 'much', 'own', 'same', 'very',
    'just', 'only', 'also', 'out', 'off', 'up', 'down', 'back', 'people', 'word', 'phrase', 'term',
    'expression', 'sentence', 'paragraph', 'line', 'para', 'author', 'mean', 'means', 'meaning',
    'probably', 'closest', 'refers', 'refer', 'most', 'likely',
  ]);

  function stemVariants(rawToken) {
    const clean = SyncModel.normWord(rawToken).replace(/^[^a-z]+|[^a-z]+$/g, '');
    const out = new Set();
    if (!clean) return out;
    out.add(clean);
    if (clean.length >= 4) {
      if (clean.endsWith('ing') && clean.length > 5) {
        out.add(clean.slice(0, -3));
        out.add(clean.slice(0, -3) + 'e');
      }
      if (clean.endsWith('ied') && clean.length > 4) out.add(clean.slice(0, -3) + 'y');
      if (clean.endsWith('ed') && clean.length > 4) {
        out.add(clean.slice(0, -2));
        out.add(clean.slice(0, -1));
      }
      if (clean.endsWith('es') && clean.length > 4) out.add(clean.slice(0, -2));
      if (clean.endsWith('s') && clean.length > 3) out.add(clean.slice(0, -1));
    }
    if (typeof WordLookup !== 'undefined' && typeof wordByKey !== 'undefined') {
      try {
        const hits = WordLookup.forms(clean, wordByKey, splitGloss);
        for (const h of hits) {
          if (h?.word) out.add(SyncModel.normWord(h.word));
        }
      } catch {}
    }
    return out;
  }

  const vocabTargetCache = new Map();
  function getVocabTargetInfo(p) {
    if (!p || !p.id) return { phrases: new Set(), tokens: new Set() };
    if (vocabTargetCache.has(p.id)) return vocabTargetCache.get(p.id);
    const phrases = new Set();
    const tokens = new Set();
    for (const q of (p.questions || [])) {
      const stem = String(q.stem || '');
      const isVocabQ = q.type === '词义题' || /closest in meaning|most probably mean|probably mean|mean by|refer(?:s)? to/i.test(stem);
      if (!isVocabQ) continue;
      const quotedRe = /["“”'‘’]([^"“”'‘’]{2,80})["“”'‘’]/g;
      let m;
      let foundQuoted = false;
      while ((m = quotedRe.exec(stem)) !== null) {
        foundQuoted = true;
        const phrase = SyncModel.normWord(m[1]).replace(/^[^a-z]+|[^a-z]+$/g, '');
        if (phrase) phrases.add(phrase);
        const parts = phrase.split(/[^a-z-]+/).filter(Boolean);
        for (const tok of parts) {
          if (tok.length >= 3 && !STOP_EN.has(tok)) {
            for (const v of stemVariants(tok)) tokens.add(v);
            if (tok.includes('-')) {
              for (const sub of tok.split('-')) {
                if (sub.length >= 3 && !STOP_EN.has(sub)) {
                  for (const v of stemVariants(sub)) tokens.add(v);
                }
              }
            }
          }
        }
      }
      if (!foundQuoted) {
        const byMatch = /mean by\s+([A-Za-z][A-Za-z\s'-]{2,40}?)(?:\s*\(|\?|$)/i.exec(stem);
        if (byMatch) {
          const phrase = SyncModel.normWord(byMatch[1]);
          if (phrase) phrases.add(phrase);
          for (const tok of phrase.split(/[^a-z-]+/)) {
            if (tok.length >= 3 && !STOP_EN.has(tok)) {
              for (const v of stemVariants(tok)) tokens.add(v);
            }
          }
        }
      }
    }
    const info = { phrases, tokens };
    vocabTargetCache.set(p.id, info);
    return info;
  }

  function isVocabTargetWord(p, rawWord) {
    if (!p || !rawWord) return false;
    const info = getVocabTargetInfo(p);
    if (!info.phrases.size && !info.tokens.size) return false;
    const clean = SyncModel.normWord(rawWord).replace(/^[^a-z]+|[^a-z]+$/g, '');
    if (!clean) return false;
    if (info.phrases.has(clean)) return true;
    for (const ph of info.phrases) {
      if (ph.length >= 4 && (clean.includes(ph) || ph.includes(clean)) && clean.length >= 4) return true;
    }
    for (const tok of clean.split(/[^a-z-]+/).filter(Boolean)) {
      if (tok.length < 3 || STOP_EN.has(tok)) continue;
      for (const v of stemVariants(tok)) {
        if (info.tokens.has(v)) return true;
      }
    }
    return false;
  }

  function isWordShieldedByLockedPassages(word, itemPassageId = '') {
    const locked = activeLockedPassageIds();
    if (!locked.size) return false;
    if (itemPassageId && locked.has(itemPassageId)) return true;
    for (const pid of locked) {
      const p = passageById(pid);
      if (p && isVocabTargetWord(p, word)) return true;
    }
    return false;
  }

  function isLookupBlockedNow(rawWord = '') {
    if (view !== 'studio' || currentAttempt()) return { blocked: false, reason: '' };
    if (currentExamMode() === 'independent_test') {
      return { blocked: true, reason: 'independent_test' };
    }
    const p = passageById(currentPassageId);
    if (p && rawWord && isVocabTargetWord(p, rawWord)) {
      return { blocked: true, reason: 'vocab_question_target' };
    }
    return { blocked: false, reason: '' };
  }

  // ---- Sentence Splitting (Aligned 1:1 with kaoyan-intensive sids when available) ----
  const ABBREV_END_RE = /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|Mt|No|Nos|Fig|Figs|Vol|Ch|Sec|Para|Gov|Sen|Rep|Gen|Col|Lt|Inc|Ltd|Corp|Co|Dept|Est|Jan|Feb|Mar|Apr|Aug|Sept|Sep|Oct|Nov|Dec|U\.S|U\.K|E\.U|e\.g|i\.e|vs|etc|al|cf)\.\s*$/i;
  const sentenceCache = new Map();

  function splitParagraphSentences(p, paraIdx) {
    const paraNo = paraIdx + 1;
    const rawText = String(p?.paragraphs?.[paraIdx] || '');
    const cacheKey = `${p?.id || 'x'}:${paraIdx}:${rawText.length}`;
    if (sentenceCache.has(cacheKey)) return sentenceCache.get(cacheKey);

    const intPara = intensiveFor(p?.id)?.paragraphs?.[paraIdx];
    if (intPara && Array.isArray(intPara.sentences) && intPara.sentences.length) {
      const out = [];
      let cursor = 0;
      for (let i = 0; i < intPara.sentences.length; i++) {
        const s = intPara.sentences[i];
        const sText = String(s.en || '');
        let start = rawText.indexOf(sText, cursor);
        if (start < 0) start = cursor;
        const end = start + sText.length;
        cursor = end;
        out.push({
          paraNo,
          sid: s.sid || `P${paraNo}S${i + 1}`,
          text: sText,
          startOffset: start,
          endOffset: end,
        });
      }
      sentenceCache.set(cacheKey, out);
      return out;
    }

    // General abbreviation-aware English sentence splitter
    const out = [];
    const n = rawText.length;
    let start = 0;
    while (start < n && /\s/.test(rawText[start])) start++;
    let i = start;
    while (i < n) {
      const ch = rawText[i];
      if (ch === '.' || ch === '!' || ch === '?') {
        // Consume repeated punctuation and closing quotes/brackets
        let j = i + 1;
        while (j < n && /[.!?]/.test(rawText[j])) j++;
        while (j < n && /["”'’)\]]/.test(rawText[j])) j++;
        // Check decimal number (e.g. 3.5)
        const isDecimal = ch === '.' && i > 0 && /\d/.test(rawText[i - 1]) && i + 1 < n && /\d/.test(rawText[i + 1]);
        const piece = rawText.slice(start, j);
        const isAbbrev = ch === '.' && ABBREV_END_RE.test(piece);
        // Must be end of text OR followed by whitespace + sentence start (capital/quote/digit)
        let k = j;
        while (k < n && /\s/.test(rawText[k])) k++;
        const atEnd = k >= n;
        const nextStartsSentence = !atEnd && k > j && /[A-Z0-9"“'‘(\[]/.test(rawText[k]);
        if (!isDecimal && !isAbbrev && (atEnd || nextStartsSentence)) {
          const sentText = rawText.slice(start, j);
          if (sentText.trim()) {
            out.push({
              paraNo,
              sid: `P${paraNo}S${out.length + 1}`,
              text: sentText,
              startOffset: start,
              endOffset: j,
            });
          }
          start = k;
          i = k;
          continue;
        }
      }
      i++;
    }
    if (start < n) {
      const tail = rawText.slice(start).trimEnd();
      if (tail.trim()) {
        out.push({
          paraNo,
          sid: `P${paraNo}S${out.length + 1}`,
          text: tail,
          startOffset: start,
          endOffset: start + tail.length,
        });
      }
    }
    if (!out.length && rawText.trim()) {
      out.push({ paraNo, sid: `P${paraNo}S1`, text: rawText, startOffset: 0, endOffset: rawText.length });
    }
    sentenceCache.set(cacheKey, out);
    return out;
  }

  function normEvidenceStr(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function contentKeywords(s) {
    return new Set(
      normEvidenceStr(s)
        .split(' ')
        .filter(w => w.length >= 4 && !STOP_EN.has(w))
    );
  }

  function evaluateUserEvidence(p, q, iq, userEvidenceList) {
    const list = Array.isArray(userEvidenceList) ? userEvidenceList.filter(Boolean) : [];
    const officialPara = Number(iq?.evidencePara || q?.evidencePara || 0);
    const officialSids = new Set();
    if (iq?.evidenceSent) officialSids.add(String(iq.evidenceSent));
    const intPack = intensiveFor(p?.id);
    if (intPack && Array.isArray(intPack.paragraphs)) {
      for (const pr of intPack.paragraphs) {
        for (const s of (pr.sentences || [])) {
          for (const qr of (s.qRefs || [])) {
            if (Number(qr.qNo) === Number(q.no) || (q.examNo && Number(qr.examNo) === Number(q.examNo))) {
              if (s.sid) officialSids.add(String(s.sid));
            }
          }
        }
      }
    }
    const officialQuote = String(iq?.evidenceQuote || q?.evidenceQuote || '');
    const offNorm = normEvidenceStr(officialQuote);
    const offKeys = contentKeywords(officialQuote);

    if (!list.length) {
      return { status: 'none', reason: '', officialPara, officialSids: [...officialSids] };
    }

    let bestRank = 0; // 3=matched, 2=partial, 1=mismatch
    let bestReason = '标记位置与官方定位段不一致';
    for (const ev of list) {
      const sid = String(ev.sid || '');
      const evPara = Number(ev.paraNo || 0);
      const evNorm = normEvidenceStr(ev.quote || '');
      const evKeys = contentKeywords(ev.quote || '');

      // 1. Exact sentence SID intersection (including equivalent qRefs sentences)
      if (sid && officialSids.has(sid)) {
        bestRank = 3;
        bestReason = `命中官方证据句 ${sid}`;
        break;
      }
      // 2. Quote substring / containment overlap
      if (evNorm.length >= 16 && offNorm.length >= 16 && (offNorm.includes(evNorm) || evNorm.includes(offNorm))) {
        bestRank = 3;
        bestReason = '命中核心证据句';
        break;
      }
      // 3. Core content keyword overlap (equivalent evidence, non-rigid)
      let overlap = 0;
      for (const k of evKeys) if (offKeys.has(k)) overlap++;
      const minKeyCnt = Math.min(evKeys.size, offKeys.size);
      if (overlap >= 3 || (minKeyCnt >= 2 && overlap / minKeyCnt >= 0.4)) {
        bestRank = 3;
        bestReason = '核心关键词与官方证据等价匹配';
        break;
      }
      // 4. Same paragraph match (full match for non-intensive if partial overlap, else partial)
      if (officialPara > 0 && evPara === officialPara) {
        if (officialSids.size === 0 && (overlap >= 2 || offKeys.size <= 3)) {
          bestRank = 3;
          bestReason = `定位第 [${officialPara}] 段且与核心词吻合`;
          break;
        }
        if (bestRank < 2) {
          bestRank = 2;
          bestReason = `定位第 [${officialPara}] 段方向一致`;
        }
      } else if (bestRank < 1) {
        bestRank = 1;
        bestReason = `标记位于第 [${evPara || '?'}] 段，官方定位在第 [${officialPara || '?'}] 段`;
      }
    }

    const status = bestRank === 3 ? 'matched' : bestRank === 2 ? 'partial' : 'mismatch';
    return { status, reason: bestReason, officialPara, officialSids: [...officialSids] };
  }

  function getEvidenceListForQuestion(qNo) {
    const att = currentAttempt();
    if (att) {
      const item = (att.items || []).find(x => Number(x.no) === Number(qNo));
      return Array.isArray(item?.userEvidence) ? item.userEvidence : [];
    }
    const draft = activeDraftForCurrent();
    return Array.isArray(draft?.userEvidence?.[qNo]) ? draft.userEvidence[qNo] : [];
  }

  function bindEvidenceForQuestion(qNo, rawEv, toggleIfExact = true) {
    const p = passageById(currentPassageId);
    if (!p) return null;
    const q = p.questions.find(x => Number(x.no) === Number(qNo));
    if (!q) return null;
    const att = currentAttempt();
    const entry = {
      passageVersion: computePassageVersion(p),
      paraNo: Number(rawEv.paraNo || 0),
      sid: String(rawEv.sid || ''),
      quote: String(rawEv.quote || '').replace(/\s+/g, ' ').trim().slice(0, 320),
      startOffset: Math.max(0, Number(rawEv.startOffset || 0)),
      endOffset: Math.max(0, Number(rawEv.endOffset || 0)),
      phase: att ? 'after_submit' : 'before_submit',
      at: Date.now(),
    };
    if (!entry.quote) return null;

    if (att) {
      const item = (att.items || []).find(x => Number(x.no) === Number(q.no));
      if (!item) return null;
      item.userEvidence = Array.isArray(item.userEvidence) ? item.userEvidence : [];
      const dupIdx = item.userEvidence.findIndex(x =>
        x.sid === entry.sid && x.startOffset === entry.startOffset && x.endOffset === entry.endOffset && x.quote === entry.quote
      );
      if (dupIdx >= 0 && toggleIfExact) {
        item.userEvidence.splice(dupIdx, 1);
        item.evidenceMatch = evaluateUserEvidence(p, q, intensiveQuestionFor(p.id, q.no), item.userEvidence);
        att.updatedAt = Date.now();
        saveState();
        markDirty('reading-evidence-post');
        return { action: 'removed', entry };
      }
      if (dupIdx < 0) {
        item.userEvidence.push(entry);
        item.evidenceMatch = evaluateUserEvidence(p, q, intensiveQuestionFor(p.id, q.no), item.userEvidence);
        recordPostSubmitEvent(att, 'evidence_bind_post', `Q${q.no}:${entry.sid || 'P' + entry.paraNo}`, { paraNo: entry.paraNo, sid: entry.sid });
        return { action: 'added', entry };
      }
      return { action: 'exists', entry };
    }

    const draft = activeDraftForCurrent();
    if (!draft) return null;
    draft.userEvidence ||= {};
    const list = (draft.userEvidence[q.no] ||= []);
    const dupIdx = list.findIndex(x =>
      x.sid === entry.sid && x.startOffset === entry.startOffset && x.endOffset === entry.endOffset && x.quote === entry.quote
    );
    if (dupIdx >= 0 && toggleIfExact) {
      list.splice(dupIdx, 1);
      saveReadingDraft();
      return { action: 'removed', entry };
    }
    if (dupIdx < 0) {
      list.push(entry);
      saveReadingDraft();
      return { action: 'added', entry };
    }
    return { action: 'exists', entry };
  }

  function removeEvidenceForQuestion(qNo, idx) {
    const p = passageById(currentPassageId);
    if (!p) return;
    const q = p.questions.find(x => Number(x.no) === Number(qNo));
    if (!q) return;
    const att = currentAttempt();
    if (att) {
      const item = (att.items || []).find(x => Number(x.no) === Number(q.no));
      if (item && Array.isArray(item.userEvidence) && idx >= 0 && idx < item.userEvidence.length) {
        item.userEvidence.splice(idx, 1);
        item.evidenceMatch = evaluateUserEvidence(p, q, intensiveQuestionFor(p.id, q.no), item.userEvidence);
        att.updatedAt = Date.now();
        saveState();
        markDirty('reading-evidence-remove');
      }
      return;
    }
    const draft = activeDraftForCurrent();
    const list = draft?.userEvidence?.[q.no];
    if (Array.isArray(list) && idx >= 0 && idx < list.length) {
      list.splice(idx, 1);
      saveReadingDraft();
    }
  }

  // ---- Derive Structured Exam Sets (2+ passages sharing an examSet) ----
  function buildExamSets() {
    const groups = new Map();
    for (const p of allPassages()) {
      const setName = p.examSet || (p.origin === 'official' ? `${p.year} ${p.exam}真题` : '');
      if (!setName) continue;
      if (!groups.has(setName)) {
        groups.set(setName, {
          id: `set:${setName}`,
          title: setName,
          difficulty: p.difficulty,
          exam: p.exam,
          year: p.year,
          passages: [],
        });
      }
      groups.get(setName).passages.push(p);
    }
    const sets = [...groups.values()]
      .filter(s => s.passages.length >= 2)
      .map(s => ({
        ...s,
        passageIds: s.passages.map(p => p.id),
        totalQ: s.passages.reduce((n, p) => n + p.questions.length, 0),
        timeLimitMin: s.passages.reduce((n, p) => n + (p.timeLimitMin || 15), 0),
      }));
    const tierOrder = tierOrderForTrack(state.profile.examTrack);
    sets.sort((a, b) => (tierOrder[a.difficulty] ?? 9) - (tierOrder[b.difficulty] ?? 9) || String(b.year).localeCompare(String(a.year)));
    return sets;
  }

  // ---- Reading Unsubmitted Draft Persistence ----
  function saveReadingDraft() {
    try {
      const hasSetDraft = Boolean(activeSet && !activeSet.submitted);
      const hasSingleDraft = Boolean(activeDraft && !activeDraft.submittedAttemptId);
      if (!hasSetDraft && !hasSingleDraft) {
        localStorage.removeItem(DRAFT_KEY);
        return;
      }
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        currentPassageId,
        activeDraft: hasSingleDraft ? activeDraft : null,
        activeSet: hasSetDraft ? activeSet : null,
        inStudio: view === 'studio',
        savedAt: Date.now(),
      }));
    } catch {}
  }

  function clearReadingDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch {}
  }

  function restoreReadingDraft() {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (!saved) return false;
      if (saved.activeSet && !saved.activeSet.submitted && Array.isArray(saved.activeSet.passageIds)) {
        const validIds = saved.activeSet.passageIds.filter(id => passageById(id));
        if (validIds.length) {
          const setExamMode = saved.activeSet.examMode === 'study' ? 'study' : 'independent_test';
          const drafts = {};
          for (const pid of validIds) {
            drafts[pid] = normalizeDraftShape(saved.activeSet.drafts?.[pid], pid, setExamMode);
            drafts[pid].submittedAttemptId = null;
          }
          activeSet = {
            ...saved.activeSet,
            sessionId: saved.activeSet.sessionId || makeSessionId('set'),
            examMode: setExamMode,
            passageIds: validIds,
            activeIndex: Math.max(0, Math.min(Number(saved.activeSet.activeIndex || 0), validIds.length - 1)),
            drafts,
            submittedIds: {},
            submitted: false,
          };
          activeDraft = null;
          currentPassageId = validIds[activeSet.activeIndex];
          resetReviewUiState();
          return Boolean(saved.inStudio);
        }
      }
      if (saved.activeDraft && !saved.activeDraft.submittedAttemptId && passageById(saved.activeDraft.passageId)) {
        activeDraft = normalizeDraftShape(saved.activeDraft, saved.activeDraft.passageId, saved.activeDraft.examMode || 'independent_test');
        activeDraft.submittedAttemptId = null;
        activeSet = null;
        currentPassageId = activeDraft.passageId;
        resetReviewUiState();
        return Boolean(saved.inStudio);
      }
    } catch {}
    return false;
  }

  function flushOnLeave() {
    saveReadingDraft();
    window.ListeningStudio?.saveDraftNow?.();
    if (isSyncConfigured() && hasUnsyncedChanges() && !syncing && navigator.onLine !== false) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = null;
      syncWithGitHub({ silent: true, auto: true, reason: 'page-leave' });
    }
  }

  // ---- Derive Mistakes & Hesitant Questions Notebook (Reading + CET-6 Listening) ----
  function allListeningSets() {
    return Array.isArray(window.listeningBank?.sets) ? window.listeningBank.sets : [];
  }

  function findListeningSection(sectionId, setId = '') {
    const sets = allListeningSets();
    for (const setObj of sets) {
      if (setId && setObj.id !== setId) continue;
      const secIdx = (setObj.sections || []).findIndex(s => s.id === sectionId);
      if (secIdx >= 0) return { setObj, sec: setObj.sections[secIdx], secIdx };
    }
    for (const setObj of sets) {
      const secIdx = (setObj.sections || []).findIndex(s => s.id === sectionId);
      if (secIdx >= 0) return { setObj, sec: setObj.sections[secIdx], secIdx };
    }
    return { setObj: null, sec: null, secIdx: -1 };
  }

  function computeListeningSummary(attempts = state.listening.attempts) {
    const list = Array.isArray(attempts) ? attempts : [];
    const base = SyncModel.listeningSummary(list, { suspectedDuplicates: state.suspectedDuplicates });
    const sets = allListeningSets();
    const totalBankSections = sets.reduce((n, s) => n + (s.sections?.length || 0), 0);
    const totalSets = sets.length;
    const doneSectionIds = new Set(list.filter(a => a && a.sectionId).map(a => a.sectionId));
    let setsCompleted = 0;
    for (const setObj of sets) {
      const secs = setObj.sections || [];
      if (secs.length && secs.every(s => doneSectionIds.has(s.id))) setsCompleted++;
    }
    const bySection = {
      'Section A': base.bySection['Section A'] || { attempts: 0, correct: 0, total: 0 },
      'Section B': base.bySection['Section B'] || { attempts: 0, correct: 0, total: 0 },
      'Section C': base.bySection['Section C'] || { attempts: 0, correct: 0, total: 0 },
      ...base.bySection,
    };
    const topMistakeTags = Object.entries(base.byErrorTag || {})
      .sort((a, b) => b[1] - a[1])
      .map(([tag, count]) => ({ tag, count }));

    return {
      ...base,
      uniqueSectionsDone: base.uniqueSections,
      totalBankSections,
      setsCompleted,
      totalSets,
      bySection,
      topMistakeTags,
    };
  }

  function collectMistakeEntries() {
    // Keep latest attempt per passage so re-doing a passage reflects latest status
    const latestByPassage = new Map();
    for (const att of (state.reading.attempts || [])) {
      if (!latestByPassage.has(att.passageId)) latestByPassage.set(att.passageId, att);
    }
    const list = [];
    for (const att of latestByPassage.values()) {
      const p = passageById(att.passageId);
      if (!p) continue;
      for (const item of (att.items || [])) {
        if (item.correct && item.mark !== 'hesitant') continue;
        const q = p.questions.find(x => x.no === item.no);
        if (!q) continue;
        const key = `${p.id}:${q.no}`;
        const mastered = Boolean(state.reading.masteredMistakes?.[key]);
        list.push({
          source: 'reading',
          key,
          attempt: att,
          passage: p,
          question: q,
          item,
          mastered,
          isWrong: !item.correct,
          isHesitant: item.mark === 'hesitant',
          ts: att.submittedAt || 0,
        });
      }
    }
    list.sort((a, b) => Number(a.mastered) - Number(b.mastered) || b.ts - a.ts);
    return list;
  }

  function collectListeningMistakeEntries() {
    const latestBySection = new Map();
    for (const att of (state.listening.attempts || [])) {
      if (!att || !att.sectionId) continue;
      if (!latestBySection.has(att.sectionId)) latestBySection.set(att.sectionId, att);
    }
    const list = [];
    for (const att of latestBySection.values()) {
      const { setObj, sec, secIdx } = findListeningSection(att.sectionId, att.setId);
      for (const item of (att.items || [])) {
        if (item.correct && item.mark !== 'hesitant') continue;
        const q = sec?.questions?.find(x => x.no === item.no) || null;
        const key = `listen:${att.sectionId}:${item.no}`;
        const mastered = Boolean(state.reading.masteredMistakes?.[key]);
        list.push({
          source: 'listening',
          key,
          attempt: att,
          setObj,
          sec,
          secIdx,
          question: q,
          item,
          mastered,
          isWrong: !item.correct,
          isHesitant: item.mark === 'hesitant',
          ts: att.submittedAt || 0,
        });
      }
    }
    list.sort((a, b) => Number(a.mastered) - Number(b.mastered) || b.ts - a.ts);
    return list;
  }

  function hasUnsyncedChanges() {
    return Boolean(ghConfig.dirtyAt && ghConfig.dirtyAt > (ghConfig.lastSyncAt || 0));
  }

  function isSyncConfigured() {
    return Boolean(normalizeRepo(ghConfig.repo) && (ghConfig.token || '').trim());
  }

  function markDirty(reason = '') {
    ghConfig.dirtyAt = Date.now();
    saveGh();
    updateBadges();
    scheduleAutoPush(reason);
  }

  function scheduleAutoPush(reason = '') {
    clearTimeout(autoSyncTimer);
    if (!isSyncConfigured() || !hasUnsyncedChanges()) return;
    autoSyncTimer = setTimeout(() => {
      autoSyncTimer = null;
      if (!isSyncConfigured() || !hasUnsyncedChanges()) return;
      if (navigator.onLine === false) return;
      if (syncing) {
        pendingAutoPush = true;
        return;
      }
      syncWithGitHub({ silent: true, auto: true, reason });
    }, AUTO_SYNC_DEBOUNCE_MS);
  }

  function runStartupSilentPull() {
    if (!isSyncConfigured() || navigator.onLine === false) return;
    setTimeout(() => {
      if (!syncing && isSyncConfigured() && navigator.onLine !== false) {
        syncWithGitHub({ silent: true, pullOnly: !hasUnsyncedChanges(), auto: true });
      }
    }, 800);
  }

  function updateBadges() {
    const syncBtn = document.getElementById('btn-quick-sync');
    const dot = document.getElementById('sync-dot');
    const lbl = document.getElementById('sync-label');
    const unsyncedDot = document.getElementById('sync-unsynced-dot');
    const unsynced = hasUnsyncedChanges();
    const configured = isSyncConfigured();

    if (syncing) {
      dot.className = 'dot busy';
      lbl.textContent = '同步中…';
    } else if (unsynced) {
      dot.className = 'dot dirty';
      lbl.textContent = configured ? '待同步' : '有改动 · 同步';
    } else if (configured) {
      dot.className = 'dot ok';
      lbl.textContent = ghConfig.lastSyncAt ? '已同步' : 'GitHub 同步';
    } else {
      dot.className = 'dot';
      lbl.textContent = 'GitHub 同步';
    }
    if (unsyncedDot) unsyncedDot.hidden = !unsynced || syncing;
    if (syncBtn) {
      syncBtn.classList.toggle('has-unsynced', unsynced && !syncing);
      syncBtn.title = unsynced
        ? (configured ? '有未推送的本地改动（将在几秒内自动同步，点此可立即同步）' : '有未同步的本地学习记录（点此配置 GitHub 私有库同步）')
        : '与 GitHub 私有库双向同步';
    }
    const vBadge = document.getElementById('vocab-badge');
    if (vBadge) vBadge.textContent = String(activeQueue().length);
    const mBadge = document.getElementById('mistake-badge');
    if (mBadge) {
      const lockedIds = activeLockedPassageIds();
      const activeReading = collectMistakeEntries().filter(x => !x.mastered && !lockedIds.has(x.passage.id)).length;
      const activeListening = collectListeningMistakeEntries().filter(x => !x.mastered).length;
      mBadge.textContent = String(activeReading + activeListening);
    }
    const track = SyncModel.EXAM_TRACKS[state.profile.examTrack] || SyncModel.EXAM_TRACKS.kaoyan1;
    const dl = SyncModel.daysUntil(state.profile.examDate);
    const dlLabel = dl == null ? '' : (dl > 0 ? ` · 距考 ${dl} 天` : (dl === 0 ? ' · 今日开考' : ` · 已过考期 (${state.profile.examDate || '历史'})`));
    const offlineHint = location.protocol === 'file:' ? '离网单文件模式' : '在线 / PWA 缓存';
    document.getElementById('top-sub').textContent = `${track.label}${dlLabel} · 题库 ${allPassages().length} 篇 · ${offlineHint}`;
  }

  // ---- UTF-8 safe Base64 for GitHub Contents API ----
  function toBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    return btoa(bin);
  }

  function fromBase64Utf8(b64) {
    const bin = atob(b64.replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }

  function normalizeRepo(raw) {
    return String(raw || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
  }

  function syncTimeoutMs() {
    const custom = Number(window.__READING_SYNC_TIMEOUT_MS__);
    return Number.isFinite(custom) && custom >= 100 ? custom : 12000;
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = syncTimeoutMs()) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer = null;
    if (controller) {
      timer = setTimeout(() => controller.abort(), timeoutMs);
    }
    try {
      return await fetch(url, controller ? { ...options, signal: controller.signal } : options);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function syncWithGitHub(optsOrRetry = false) {
    const opts = typeof optsOrRetry === 'object' && optsOrRetry !== null
      ? optsOrRetry
      : { attemptCount: optsOrRetry ? 1 : 0, silent: false, pullOnly: false, auto: false };
    const { silent = false, pullOnly = false, auto = false } = opts;
    const attemptCount = Number(opts.attemptCount ?? (opts.retry ? 1 : 0));

    if (syncing) {
      if (auto) pendingAutoPush = true;
      return;
    }
    const repo = normalizeRepo(ghConfig.repo) || DEFAULT_GH_REPO;
    if (!String(ghConfig.repo || '').trim()) ghConfig.repo = repo;
    const path = (ghConfig.path || 'sync/study-state.json').trim().replace(/^\/+|\/+$/g, '');
    const token = (ghConfig.token || '').trim();
    if (!token) {
      if (!silent) {
        setView('analytics');
        toast('请先在下方填写 Fine-grained PAT（私有仓库已默认预填 newhack-cpu/study-sync）');
      }
      return;
    }
    if (navigator.onLine === false) {
      if (!silent) {
        syncLastErrorMsg = '当前处于离线状态，本地学习记录已安全保存，联网后可继续同步';
        toast(syncLastErrorMsg);
        renderKeepScroll();
      }
      return;
    }

    const dirtySnapshot = ghConfig.dirtyAt || 0;
    syncing = true;
    updateBadges();
    let shouldRetryAfter = false;
    let pulledFresh = false;
    let handled409Retry = false;
    try {
      const url = `https://api.github.com/repos/${repo}/contents/${path}`;
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      };
      const getRes = await fetchWithTimeout(url, { headers, cache: 'no-store' });
      let remote = {};
      let sha = '';
      if (getRes.status === 200) {
        let meta;
        try {
          meta = await getRes.json();
        } catch {
          throw new Error('云端同步元数据损坏（JSON 解析失败），已中止写入以保护数据');
        }
        if (!meta || typeof meta !== 'object' || Array.isArray(meta) || typeof meta.sha !== 'string' || !meta.sha.trim()) {
          throw new Error('云端同步响应格式异常（缺少合法 sha），已中止写入以保护数据');
        }
        sha = meta.sha.trim();
        let rawB64 = typeof meta.content === 'string' ? meta.content.replace(/\s+/g, '') : '';
        // GitHub Contents API omits `content` when file exceeds 1 MB — fall back to Git Blobs API
        if (!rawB64 && sha) {
          const blobRes = await fetchWithTimeout(`https://api.github.com/repos/${repo}/git/blobs/${sha}`, { headers, cache: 'no-store' });
          if (blobRes.status === 401 || blobRes.status === 403 || blobRes.status === 429) {
            const e = new Error(blobRes.status === 401 ? 'GitHub Token 已失效（HTTP 401），请更新 PAT' : `GitHub 权限不足或触发限流（HTTP ${blobRes.status}），请检查同步配置`);
            e.httpStatus = blobRes.status;
            throw e;
          }
          if (!blobRes.ok) {
            const e = new Error(`拉取大文件 Blob 失败（HTTP ${blobRes.status}）`);
            e.httpStatus = blobRes.status;
            throw e;
          }
          let blobData;
          try {
            blobData = await blobRes.json();
          } catch {
            throw new Error('云端大文件 Blob 响应损坏，已中止写入以保护数据');
          }
          rawB64 = typeof blobData?.content === 'string' ? blobData.content.replace(/\s+/g, '') : '';
        }
        if (!rawB64) {
          throw new Error('云端同步文件返回空内容，已中止写入以防覆盖远端记录');
        }
        let parsedRemote;
        try {
          parsedRemote = JSON.parse(fromBase64Utf8(rawB64));
        } catch {
          throw new Error('云端同步 JSON 内容损坏（Base64/JSON 解析失败），已中止同步以保护数据');
        }
        if (!parsedRemote || typeof parsedRemote !== 'object' || Array.isArray(parsedRemote)) {
          throw new Error('云端同步根对象格式非法，已中止同步以保护数据');
        }
        remote = parsedRemote;
        pulledFresh = true;
      } else if (getRes.status !== 404) {
        const e = new Error(
          getRes.status === 401 ? 'GitHub Token 已失效（HTTP 401），请到「学情与同步」更新 PAT'
          : getRes.status === 403 ? 'GitHub 权限不足或触发限流（HTTP 403），请检查 Token 的 Contents 读写权限'
          : getRes.status === 429 ? 'GitHub API 触发限流（HTTP 429），请稍后重试'
          : `拉取失败（HTTP ${getRes.status}），请检查仓库名和 Token 权限`
        );
        e.httpStatus = getRes.status;
        throw e;
      }

      const localBundle = {
        syncVersion: 1,
        updatedAt: Date.now(),
        devices: { [currentDeviceId()]: Date.now() },
        profile: state.profile,
        vocab: state.vocab,
        reading: state.reading,
        listening: state.listening,
        suspectedDuplicates: Array.isArray(state.suspectedDuplicates) ? state.suspectedDuplicates : [],
        ...(state.examLiveBrief ? { examLiveBrief: state.examLiveBrief } : {}),
      };
      const merged = SyncModel.mergeBundles(localBundle, remote);
      state.profile = merged.profile;
      state.vocab = Object.assign({ cards: {}, days: {}, events: [], personal: [], collectedQueue: [], earlyReviewPrefs: {} }, merged.vocab || {});
      state.reading = Object.assign({ attempts: [], highlights: {}, paraNotes: {}, masteredMistakes: {} }, merged.reading);
      state.listening = Object.assign({ attempts: [] }, merged.listening);
      state.suspectedDuplicates = Array.isArray(merged.suspectedDuplicates) ? merged.suspectedDuplicates : [];
      state.examLiveBrief = merged.examLiveBrief || null;
      saveState();

      if (pullOnly && !hasUnsyncedChanges()) {
        ghConfig.repo = repo;
        ghConfig.path = path;
        if (pulledFresh) ghConfig.lastSyncAt = Math.max(ghConfig.lastSyncAt || 0, Date.now());
        syncAuthErrorMsg = '';
        syncLastErrorMsg = '';
        authWarnShown = false;
        saveGh();
      } else {
        const putBody = {
          message: auto ? 'auto-sync from reading & listening studio' : 'sync from Huawei tablet reading studio',
          content: toBase64Utf8(JSON.stringify(merged)),
        };
        if (sha) putBody.sha = sha;
        const putRes = await fetchWithTimeout(url, {
          method: 'PUT',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify(putBody),
        });
        if (putRes.status === 409 && attemptCount < MAX_409_RETRIES) {
          handled409Retry = true;
          syncing = false;
          await new Promise(r => setTimeout(r, 350 * (attemptCount + 1)));
          return syncWithGitHub({ ...opts, attemptCount: attemptCount + 1 });
        }
        if (!putRes.ok) {
          const e = new Error(
            putRes.status === 401 ? 'GitHub Token 已失效（HTTP 401），请到「学情与同步」更新 PAT'
            : putRes.status === 403 ? 'GitHub 权限不足或触发限流（HTTP 403），请确认 Token 具备 Contents 读写权限'
            : putRes.status === 409 ? '云端同步并发冲突（HTTP 409 重试已达上限），本地记录已安全保留，请稍后重试'
            : putRes.status === 429 ? 'GitHub API 触发限流（HTTP 429），请稍后重试'
            : `上传失败（HTTP ${putRes.status}），本地记录已安全保留，请稍后重试`
          );
          e.httpStatus = putRes.status;
          throw e;
        }
        ghConfig.repo = repo;
        ghConfig.path = path;
        ghConfig.lastSyncAt = Math.max(Date.now(), dirtySnapshot);
        if ((ghConfig.dirtyAt || 0) <= dirtySnapshot) ghConfig.dirtyAt = 0;
        else shouldRetryAfter = true;
        syncAuthErrorMsg = '';
        syncLastErrorMsg = '';
        authWarnShown = false;
        saveGh();
        const cardCount = Object.keys(state.vocab.cards || {}).length;
        if (!silent) {
          toast(`GitHub 双向同步成功 · 词卡 ${cardCount} 条 · 阅读 ${state.reading.attempts.length} 篇 · 听力 ${state.listening.attempts.length} 段`);
        }
      }
    } catch (err) {
      const code = err?.httpStatus;
      const isTimeout = err?.name === 'AbortError';
      const isAuthOrLimit = code === 401 || code === 403 || code === 429;
      const msg = isTimeout
        ? 'GitHub 同步请求超时，本地记录已安全保留，请稍后重试'
        : (err?.message || 'GitHub 同步失败，本地记录已安全保留，请检查网络');
      syncLastErrorMsg = msg;
      if (isAuthOrLimit) {
        syncAuthErrorMsg = msg;
        if (!silent || !authWarnShown) {
          authWarnShown = true;
          toast(syncAuthErrorMsg);
        }
      } else if (!silent) {
        toast(msg);
      }
    } finally {
      if (!handled409Retry) {
        syncing = false;
        updateBadges();
        const ae = document.activeElement;
        const isEditingField = Boolean(
          ae && mainEl.contains(ae) &&
          /^(INPUT|TEXTAREA|SELECT)$/i.test(ae.tagName) &&
          ae.type !== 'range' && ae.type !== 'checkbox' && ae.type !== 'radio'
        );
        if (!silent) {
          renderKeepScroll();
        } else if (view === 'studio' || view === 'listening') {
          if (pulledFresh) refreshCollectedTokensInDom();
        } else if (pulledFresh && !isEditingField) {
          renderKeepScroll();
        }
        if (pendingAutoPush || shouldRetryAfter) {
          pendingAutoPush = false;
          if (hasUnsyncedChanges()) scheduleAutoPush('followup');
        }
      }
    }
  }

  // ---- Word Lookup & Speech ----
  function splitGloss(g) {
    const m = /^([a-zA-Z./&\s]{1,14}\.)\s*(.*)$/.exec(String(g || '').trim());
    return m ? { pos: m[1], text: m[2] } : { pos: '', text: String(g || '') };
  }

  function lookupToken(rawWord) {
    const clean = rawWord.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
    if (!clean || clean.length < 2) return null;
    const key = SyncModel.normWord(clean);
    if (wordByKey.has(key)) return { entry: wordByKey.get(key), lemmaNote: '' };
    if (typeof WordLookup !== 'undefined') {
      const formHits = WordLookup.forms(key, wordByKey, splitGloss);
      if (formHits.length) {
        const hit = formHits[0];
        return { entry: hit, lemmaNote: `词形还原：${clean} → ${hit.word}` };
      }
      const nearHits = WordLookup.suggestions(key, wordByKey);
      if (nearHits.length) {
        const hit = nearHits[0];
        return { entry: hit, lemmaNote: `相近词条：${clean} ≈ ${hit.word}` };
      }
    }
    return { entry: { id: `w:${key}`, word: clean, ipa: ['', ''], customOnly: true }, lemmaNote: '未在内置词库命中，仍可直接加入生词队列' };
  }

  let wordAudioEl = null;
  let wordAudioTimer = 0;
  let synthSilentTimer = 0;
  let speakReqSeq = 0;

  function trimSpeechText(raw, maxLen = 220) {
    const clean = String(raw || '').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length <= maxLen) return clean;
    const slice = clean.slice(0, maxLen);
    const minCut = Math.floor(maxLen * 0.55);
    let cut = -1;
    for (const ch of ['.', '!', '?', '。', '！', '？', ';', '；']) {
      const idx = slice.lastIndexOf(ch);
      if (idx >= minCut && idx + 1 > cut) cut = idx + 1;
    }
    if (cut < 0) {
      const sp = slice.lastIndexOf(' ');
      if (sp >= minCut) cut = sp;
    }
    return (cut > 0 ? slice.slice(0, cut) : slice).trim();
  }

  function buildSpeechUrls(text, lang = 'en-US') {
    const clean = trimSpeechText(text, 220);
    const normLang = String(lang || 'en-US').trim();
    const isChinese = /[\u4e00-\u9fff]/.test(clean) || /^zh/i.test(normLang);
    const isUk = !isChinese && /(^|[-_])(gb|uk)$/i.test(normLang);
    const targetLang = isChinese ? 'zh-CN' : (isUk ? 'en-GB' : 'en-US');
    if (!clean) return { clean: '', isChinese, isUk, targetLang, urls: [] };

    const wordCount = clean.split(/\s+/).filter(Boolean).length;
    const enc = encodeURIComponent(clean);
    const urls = [];
    if (!isChinese && wordCount <= 4 && clean.length <= 48) {
      urls.push(`https://dict.youdao.com/dictvoice?audio=${enc}&type=${isUk ? 1 : 2}`);
      urls.push(`https://fanyi.baidu.com/gettts?lan=${isUk ? 'uk' : 'en'}&text=${enc}&spd=3&source=web`);
    } else {
      const lan = isChinese ? 'zh' : (isUk ? 'uk' : 'en');
      const spd = isChinese ? 4 : 3;
      urls.push(`https://fanyi.baidu.com/gettts?lan=${lan}&text=${enc}&spd=${spd}&source=web`);
    }
    return { clean, isChinese, isUk, targetLang, urls };
  }

  function clearWordAudioHandlers() {
    if (!wordAudioEl) return;
    wordAudioEl.onplaying = null;
    wordAudioEl.onerror = null;
    wordAudioEl.onended = null;
  }

  function stopWordSpeech() {
    speakReqSeq += 1;
    clearTimeout(wordAudioTimer);
    wordAudioTimer = 0;
    clearTimeout(synthSilentTimer);
    synthSilentTimer = 0;
    if (wordAudioEl) {
      clearWordAudioHandlers();
      try { wordAudioEl.pause(); } catch {}
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  }

  function pickBestSynthesisVoice(targetLang) {
    let voices = [];
    try { voices = window.speechSynthesis.getVoices() || []; } catch { voices = []; }
    if (!voices.length) return null;
    const want = String(targetLang || 'en-US').toLowerCase().replace('_', '-');
    const base = want.split('-')[0];
    let best = null;
    let bestScore = 0;
    for (const v of voices) {
      const vLang = String(v?.lang || '').toLowerCase().replace('_', '-');
      let score = 0;
      if (vLang === want || vLang.startsWith(want + '-')) score += 100;
      else if (vLang === base || vLang.startsWith(base + '-')) score += 45;
      else continue;
      if (/natural|neural|google|microsoft|huawei|siri|enhanced|premium|xiaoxiao|yunxi/i.test(String(v?.name || ''))) score += 15;
      if (v.localService) score += 5;
      if (score > bestScore) { bestScore = score; best = v; }
    }
    return best;
  }

  function speakWithSynthesis(clean, targetLang, reqId, wasOffline) {
    if (reqId !== speakReqSeq) return;
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      toast(wasOffline ? '当前离线且浏览器不支持离线朗读，联网后将自动播放真人发音' : '在线真人发音暂时不可用，且浏览器不支持离线语音合成');
      return;
    }
    try {
      try { window.speechSynthesis.cancel(); } catch {}
      try { if (typeof window.speechSynthesis.resume === 'function') window.speechSynthesis.resume(); } catch {}
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = targetLang;
      u.rate = targetLang.startsWith('zh') ? 1.0 : 0.94;
      const picked = pickBestSynthesisVoice(targetLang);
      if (picked) {
        try { u.voice = picked; } catch {}
      }
      let started = false;
      let finished = false;
      clearTimeout(synthSilentTimer);
      synthSilentTimer = setTimeout(() => {
        if (!started && !finished && reqId === speakReqSeq) {
          toast('未能触发设备本地朗读，请确认音量开启或联网使用真人发音');
        }
      }, 2600);
      u.onstart = () => {
        started = true;
        clearTimeout(synthSilentTimer);
        synthSilentTimer = 0;
      };
      u.onend = () => {
        finished = true;
        clearTimeout(synthSilentTimer);
        synthSilentTimer = 0;
      };
      u.onerror = ev => {
        finished = true;
        clearTimeout(synthSilentTimer);
        synthSilentTimer = 0;
        const code = String(ev?.error || '');
        if (reqId === speakReqSeq && code !== 'canceled' && code !== 'interrupted') {
          toast('设备离线语音暂不可用，请联网使用真人发音');
        }
      };
      window.speechSynthesis.speak(u);
    } catch {
      if (reqId === speakReqSeq) toast('语音播放暂不可用，请稍后重试');
    }
  }

  function speakWord(text, lang = 'en-US') {
    const plan = buildSpeechUrls(text, lang);
    if (!plan.clean) return;
    stopWordSpeech();
    const reqId = speakReqSeq;

    if (navigator.onLine === false || !plan.urls.length) {
      speakWithSynthesis(plan.clean, plan.targetLang, reqId, true);
      return;
    }

    if (!wordAudioEl) {
      wordAudioEl = new Audio();
      wordAudioEl.preload = 'auto';
    }

    const tryUrl = idx => {
      if (reqId !== speakReqSeq) return;
      if (idx >= plan.urls.length) {
        speakWithSynthesis(plan.clean, plan.targetLang, reqId, false);
        return;
      }
      let settled = false;
      const failToNext = () => {
        if (settled || reqId !== speakReqSeq) return;
        settled = true;
        clearTimeout(wordAudioTimer);
        wordAudioTimer = 0;
        clearWordAudioHandlers();
        try { wordAudioEl.pause(); } catch {}
        tryUrl(idx + 1);
      };
      const markStarted = () => {
        if (settled || reqId !== speakReqSeq) return;
        settled = true;
        clearTimeout(wordAudioTimer);
        wordAudioTimer = 0;
      };

      clearWordAudioHandlers();
      wordAudioEl.onplaying = markStarted;
      wordAudioEl.onerror = failToNext;
      wordAudioEl.onended = () => {
        clearTimeout(wordAudioTimer);
        wordAudioTimer = 0;
      };
      clearTimeout(wordAudioTimer);
      wordAudioTimer = setTimeout(failToNext, 3500);
      wordAudioEl.src = plan.urls[idx];
      try {
        const playPromise = wordAudioEl.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (!wordAudioEl.paused && wordAudioEl.readyState >= 2) markStarted();
            })
            .catch(err => {
              if (reqId === speakReqSeq && err?.name !== 'AbortError') failToNext();
            });
        }
      } catch {
        failToNext();
      }
    };

    tryUrl(0);
  }

  function openWordPop(rawWord, sentence) {
    const guard = isLookupBlockedNow(rawWord);
    if (guard.blocked) {
      closeAndClearWordPop();
      toast(guard.reason === 'vocab_question_target'
        ? '🔒 本词为词义题考查目标词，交卷前不展示释义，请结合上下文推断'
        : '🔒 当前为「独立检测」模式：交卷前禁用查词，如需边查边学可切至「📖 学习模式」');
      return;
    }
    const res = lookupToken(rawWord);
    if (!res) return;
    const { entry, lemmaNote } = res;
    if (view === 'studio') {
      const att = currentAttempt();
      if (att) recordPostSubmitEvent(att, 'word_lookup', entry.word, { raw: String(rawWord || '').slice(0, 60) });
      else recordPreSubmitEvent(activeDraftForCurrent(), 'word_lookup', entry.word, { raw: String(rawWord || '').slice(0, 60) });
    }
    activePopWord = { entry, sentence };
    document.getElementById('pop-word').textContent = entry.word;
    const ipaParts = [];
    if (entry.ipa?.[0]) ipaParts.push(`英 /${entry.ipa[0]}/`);
    if (entry.ipa?.[1]) ipaParts.push(`美 /${entry.ipa[1]}/`);
    document.getElementById('pop-ipa').textContent = ipaParts.join('   ') || '点右侧按钮试听发音';
    const lemmaEl = document.getElementById('pop-lemma');
    lemmaEl.hidden = !lemmaNote;
    lemmaEl.textContent = lemmaNote;

    const body = [];
    const glosses = [
      ...(entry.cetGlosses || []).slice(0, 3).map(g => ({ src: '六级', g })),
      ...(entry.glosses || []).slice(0, 4).map(g => ({ src: '考研', g })),
      ...(entry.cet4Glosses || []).slice(0, 3).map(g => ({ src: '四级', g })),
    ];
    if (glosses.length) {
      const seen = new Set();
      for (const row of glosses) {
        if (seen.has(row.g)) continue;
        seen.add(row.g);
        body.push(`<div class="pop-gloss"><span class="origin-badge">${row.src}</span> ${esc(row.g)}</div>`);
        if (seen.size >= 4) break;
      }
    } else if (entry.examples?.length) {
      for (const ex of entry.examples.slice(0, 3)) body.push(`<div class="pop-gloss">${esc(ex.meaning)}</div>`);
    } else {
      body.push('<div class="pop-gloss">词库暂无释义，加入队列后可在「生词队列」页补充释义。</div>');
    }

    const exList = (entry.examples || []).filter(e => e.en).slice(0, 1).concat((entry.aiExamples || []).slice(0, 1));
    for (const ex of exList.slice(0, 1)) {
      body.push(`<div class="pop-ex">${esc(ex.en)}<small>${esc(ex.zh || '')}</small></div>`);
    }

    const card = state.vocab.cards?.[String(entry.id)];
    if (card) {
      const statusTxt = card.phase === 'known' ? '手机端曾标为熟词跳过'
        : card.lapses > 0 ? `手机端已学（忘过 ${card.lapses} 次）`
        : card.phase === 'queued' ? '已在手机待补学队列' : `手机端复习中（间隔 ${card.ivl || 1} 天）`;
      body.push(`<div style="font-size:12px;color:var(--green)">手机背词状态：${statusTxt}</div>`);
    }
    document.getElementById('pop-body').innerHTML = body.join('');

    const isCollected = collectedSet().has(SyncModel.normWord(entry.word));
    document.getElementById('pop-collect').textContent = isCollected ? '✓ 已在队列（再点移出）' : '+ 加入生词队列';
    wordPop.hidden = false;
  }

  function mergeRecordCollectedSenses(prevSenses, newSenseObj) {
    const existing = Array.isArray(prevSenses) ? prevSenses : [];
    if (!newSenseObj || !String(newSenseObj.targetSense || '').trim()) return existing;
    if (SyncModel.mergeCollectedSenses) {
      return SyncModel.mergeCollectedSenses(existing, [newSenseObj]);
    }
    const clean = {
      senseKey: `${newSenseObj.relationType || 'reading_context'}|${SyncModel.normWord(newSenseObj.sourceWord || '')}|${SyncModel.normWord(newSenseObj.pos || '')}|${String(newSenseObj.targetSense || '').trim().toLowerCase().slice(0, 48)}`,
      pos: String(newSenseObj.pos || '').trim().slice(0, 24),
      targetSense: String(newSenseObj.targetSense || '').trim().slice(0, 240),
      phraseOrExample: String(newSenseObj.phraseOrExample || '').trim().slice(0, 240),
      zhExample: String(newSenseObj.zhExample || '').trim().slice(0, 240),
      sourceWord: String(newSenseObj.sourceWord || '').trim().slice(0, 80),
      contextLocation: String(newSenseObj.contextLocation || '').trim().slice(0, 160),
      relationType: newSenseObj.relationType || 'reading_context',
      sourceVersion: newSenseObj.sourceVersion || 'reading-studio-v24',
      collectedAt: Number(newSenseObj.collectedAt || Date.now()),
      updatedAt: Number(newSenseObj.updatedAt || Date.now()),
      device: String(newSenseObj.device || currentDeviceId()).slice(0, 40),
      archived: false,
    };
    const byKey = new Map(existing.filter(Boolean).map(x => [x.senseKey || `${x.relationType}|${x.targetSense}`, x]));
    byKey.set(clean.senseKey, clean);
    return [...byKey.values()].slice(0, 12);
  }

  function addWordRecord(word, gloss, sentence = '', writingTag = false, senseCtx = null) {
    const key = SyncModel.normWord(word);
    const matched = wordByKey.get(key);
    const queue = state.vocab.collectedQueue ||= [];
    const idx = queue.findIndex(x => SyncModel.normWord(x.word) === key);
    const prevRec = idx >= 0 ? queue[idx] : null;
    const now = Date.now();
    const resolvedGloss = gloss || matched?.glosses?.[0] || matched?.cetGlosses?.[0] || matched?.cet4Glosses?.[0] || '阅读生词';
    const srcPassage = currentPassageId ? passageById(currentPassageId) : null;
    const senseEntry = {
      pos: senseCtx?.pos || matched?.pos || '',
      targetSense: senseCtx?.targetSense || resolvedGloss,
      phraseOrExample: senseCtx?.phraseOrExample || sentence || '',
      zhExample: senseCtx?.zhExample || '',
      sourceWord: senseCtx?.sourceWord || currentPassageId || '',
      contextLocation: senseCtx?.contextLocation || (srcPassage ? srcPassage.title : (view === 'listening' ? '六级听力精听台' : '阅读精读台')),
      relationType: senseCtx?.relationType || (currentPassageId || view === 'listening' ? 'reading_context' : 'user_note'),
      sourceVersion: 'reading-studio-v24',
      collectedAt: now,
      updatedAt: now,
      device: currentDeviceId(),
      archived: false,
    };
    const mergedSenses = mergeRecordCollectedSenses(prevRec?.collectedSenses, senseEntry);
    const record = {
      word: matched ? matched.word : word,
      id: matched ? String(matched.id) : `w:${key}`,
      gloss: resolvedGloss,
      passageId: currentPassageId || (prevRec && !prevRec.deleted ? prevRec.passageId : '') || '',
      sentence: (sentence || '').slice(0, 220),
      writingTag: Boolean(writingTag || (!prevRec?.deleted && prevRec?.writingTag)),
      collectedSenses: mergedSenses,
      collectedAt: (prevRec && !prevRec.deleted && prevRec.collectedAt) ? prevRec.collectedAt : now,
      updatedAt: now,
      consumedOnPhone: false,
      deleted: false,
    };
    if (idx >= 0) queue[idx] = { ...prevRec, ...record };
    else queue.unshift(record);
    saveState();
    markDirty('collect-word');
    return record;
  }

  function collectWord(writingTag = false) {
    if (!activePopWord) return;
    const { entry, sentence } = activePopWord;
    const firstGloss = entry.glosses?.[0] || entry.cetGlosses?.[0] || entry.cet4Glosses?.[0] || entry.examples?.[0]?.meaning || '阅读生词';
    const key = SyncModel.normWord(entry.word);
    const queue = state.vocab.collectedQueue ||= [];
    const idx = queue.findIndex(x => SyncModel.normWord(x.word) === key);
    const now = Date.now();

    if (!writingTag && idx >= 0 && !queue[idx].deleted) {
      queue[idx].deleted = true;
      queue[idx].consumedOnPhone = true;
      queue[idx].updatedAt = now;
      saveState();
      markDirty('remove-word');
      toast(`已将「${entry.word}」移出生词队列`);
      document.getElementById('pop-collect').textContent = '+ 加入生词队列';
      if (view === 'studio') {
        document.querySelectorAll('.tok[data-tok]').forEach(el => {
          if (SyncModel.normWord(el.dataset.tok) === key) el.classList.remove('collected');
        });
        const cntBtn = document.querySelector('[data-view-jump="vocab"]');
        if (cntBtn) cntBtn.textContent = `管理生词 (${activeQueue().length})`;
      } else if (view === 'listening') {
        document.querySelectorAll('.tok[data-ltok]').forEach(el => {
          if (SyncModel.normWord(el.dataset.ltok) === key) el.classList.remove('collected');
        });
      }
      return;
    }

    const srcPassage = currentPassageId ? passageById(currentPassageId) : null;
    addWordRecord(entry.word, firstGloss, sentence, writingTag, {
      pos: entry.pos || '',
      targetSense: firstGloss,
      phraseOrExample: sentence || '',
      sourceWord: currentPassageId || '',
      contextLocation: srcPassage ? srcPassage.title : (view === 'listening' ? '六级听力精听台' : '阅读精读台'),
      relationType: 'reading_context',
    });
    toast(writingTag ? `已将「${entry.word}」标为写作语料并加入生词队列` : `已加入「${entry.word}」到生词队列`);
    document.getElementById('pop-collect').textContent = '✓ 已在队列（再点移出）';
    if (view === 'studio') {
      document.querySelectorAll('.tok[data-tok]').forEach(el => {
        if (SyncModel.normWord(el.dataset.tok) === key) el.classList.add('collected');
      });
      const cntBtn = document.querySelector('[data-view-jump="vocab"]');
      if (cntBtn) cntBtn.textContent = `管理生词 (${activeQueue().length})`;
    } else if (view === 'listening') {
      document.querySelectorAll('.tok[data-ltok]').forEach(el => {
        if (SyncModel.normWord(el.dataset.ltok) === key) el.classList.add('collected');
      });
    }
  }

  // ---- Vocab Queue Modal (Add / Edit / Pre-filled Selected Phrase) ----
  function openVocabModal(editKey = null, prefill = null) {
    if (view === 'studio' && isIndependentPreSubmit()) {
      toast('🔒 当前为「独立检测」模式：交卷前禁用查词与收词弹窗，交卷后自动解锁');
      return;
    }
    const existing = editKey ? activeQueue().find(x => SyncModel.normWord(x.word) === editKey) : null;
    if (existing && isWordShieldedByLockedPassages(existing.word, existing.passageId)) {
      toast('🔒 该词条关联正在检测作答的篇目，交卷后恢复编辑与查看');
      return;
    }
    if (prefill?.word && view === 'studio' && !currentAttempt() && isWordShieldedByLockedPassages(prefill.word, currentPassageId || '')) {
      toast('🔒 本词涉及词义题目标词，交卷前不打开词典收词弹窗');
      return;
    }
    editingVocabKey = editKey;
    document.getElementById('vm-title').textContent = existing
      ? `编辑生词：${existing.word}`
      : (prefill ? '收藏划选短语 / 记笔记' : '手动添加生词 / 写作短句');
    const wInput = document.getElementById('vm-word');
    wInput.value = existing ? existing.word : (prefill?.word || '');
    wInput.readOnly = Boolean(existing);
    document.getElementById('vm-gloss').value = existing ? (existing.gloss || '') : (prefill?.gloss || '');
    document.getElementById('vm-sentence').value = existing ? (existing.sentence || '') : (prefill?.sentence || '');
    document.getElementById('vm-writing').checked = Boolean(existing ? existing.writingTag : prefill?.writingTag);
    vocabModal.showModal();
    if (prefill) requestAnimationFrame(() => document.getElementById('vm-gloss').focus({ preventScroll: true }));
  }

  function saveVocabModal() {
    const word = document.getElementById('vm-word').value.trim();
    const gloss = document.getElementById('vm-gloss').value.trim();
    const sentence = document.getElementById('vm-sentence').value.trim();
    const writingTag = document.getElementById('vm-writing').checked;
    if (!word) { toast('请填写英文单词或短句'); return; }
    const key = SyncModel.normWord(word);
    const queue = state.vocab.collectedQueue ||= [];
    const matched = wordByKey.get(key);
    const idx = queue.findIndex(x => SyncModel.normWord(x.word) === (editingVocabKey || key));
    const now = Date.now();
    const wasActive = idx >= 0 && !queue[idx].deleted;
    const prevRec = idx >= 0 ? queue[idx] : null;
    const resolvedGloss = gloss || matched?.glosses?.[0] || matched?.cetGlosses?.[0] || matched?.cet4Glosses?.[0] || '短语 / 自定义笔记';
    const srcPassage = currentPassageId ? passageById(currentPassageId) : null;
    const mergedSenses = mergeRecordCollectedSenses(prevRec?.collectedSenses, {
      pos: matched?.pos || '',
      targetSense: resolvedGloss,
      phraseOrExample: sentence || '',
      sourceWord: currentPassageId || (wasActive ? (prevRec?.passageId || '') : ''),
      contextLocation: srcPassage ? srcPassage.title : (wasActive && prevRec?.passageId ? prevRec.passageId : '手动添加'),
      relationType: currentPassageId ? 'reading_context' : 'user_note',
      sourceVersion: 'reading-studio-v24',
      collectedAt: now,
      updatedAt: now,
      device: currentDeviceId(),
      archived: false,
    });
    const entry = {
      word,
      id: matched ? String(matched.id) : `w:${key}`,
      gloss: resolvedGloss,
      passageId: wasActive ? (queue[idx].passageId || '') : (currentPassageId || '手动添加'),
      sentence,
      writingTag,
      collectedSenses: mergedSenses,
      collectedAt: wasActive ? (queue[idx].collectedAt || now) : now,
      updatedAt: now,
      consumedOnPhone: wasActive ? Boolean(queue[idx].consumedOnPhone) : false,
      deleted: false,
    };
    if (idx >= 0) queue[idx] = { ...prevRec, ...entry };
    else queue.unshift(entry);
    markSop('collected');
    saveState();
    markDirty('vocab-modal-save');
    vocabModal.close();
    toast(wasActive ? `已更新「${word}」` : `已添加「${word}」到生词队列`);
    if (view === 'listening') {
      updateBadges();
      refreshCollectedTokensInDom();
    } else {
      renderKeepScroll();
    }
  }

  // ---- Passage & Exam Set Workflow ----
  function tokenizeParagraph(text, collected) {
    return text.replace(/([A-Za-z]{2,}(?:[-'’][A-Za-z]+)*)/g, match => {
      const cls = collected.has(SyncModel.normWord(match)) ? 'tok collected' : 'tok';
      return `<span class="${cls}" data-tok="${esc(match)}">${esc(match)}</span>`;
    });
  }

  function startPassage(id, locatePara = null) {
    const p = passageById(id);
    if (!p) return;
    // Category 4 / 2 guard: if an unsubmitted exam set contains this passage, jump back into that set rather than leaking prior attempt!
    if (activeSet && !activeSet.submitted && activeSet.passageIds.includes(id)) {
      activeSet.activeIndex = activeSet.passageIds.indexOf(id);
      currentPassageId = id;
      resetReviewUiState();
      setView('studio');
      saveReadingDraft();
      return;
    }
    // Category 2 guard: if THIS passage already has an active unsubmitted draft (e.g. mid re-attempt), NEVER overwrite it with historical attempt!
    if (activeDraft && activeDraft.passageId === id && !activeDraft.submittedAttemptId) {
      activeSet = null;
      currentPassageId = id;
      resetReviewUiState();
      setView('studio');
      saveReadingDraft();
      return;
    }

    activeSet = null; // Leave exam set mode when opening standalone passage
    currentPassageId = id;
    resetReviewUiState();
    const prev = attemptsFor(id)[0];
    if (prev) {
      activeDraft = {
        ...createFreshDraft(id, prev.examMode || 'independent_test'),
        sessionId: prev.sessionId || makeSessionId('rs'),
        answers: Object.fromEntries((prev.items || []).map(x => [x.no, x.chosen])),
        marks: Object.fromEntries((prev.items || []).map(x => [x.no, x.mark || ''])),
        submittedAttemptId: prev.id,
      };
    } else {
      activeDraft = createFreshDraft(id, 'independent_test');
    }
    setView('studio');
    saveReadingDraft();
    // Category 2/3 guard: ONLY allow locatePara highlight when already submitted!
    if (locatePara && currentAttempt()) {
      requestAnimationFrame(() => highlightEvidencePara(locatePara));
    }
  }

  let currentLabId = 'm08_integral_meaning';

  function openLab(labId = 'm08_integral_meaning', dateStr = '') {
    if (tourInvite && !tourInvite.hidden) dismissInvite();
    const resolved = window.CS408Lab?.resolveLab?.(labId);
    const allowed = Array.isArray(SyncModel.ALLOWED_LAB_IDS) ? SyncModel.ALLOWED_LAB_IDS : [];
    const targetId = resolved?.lab?.id || labId;
    const isRegistered = Boolean(targetId && window.CS408Lab?.LAB_BY_ID?.[targetId]);
    const validId = (isRegistered && (!allowed.length || allowed.includes(labId) || allowed.includes(targetId) || /^[a-z0-9_]{2,48}$/.test(targetId)))
      ? targetId
      : 'm08_integral_meaning';
    currentLabId = validId;
    if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      window.TodayCourseView?.setSelectedDate?.(dateStr);
    }
    window.CS408Lab?.selectLab?.(validId, resolved?.presetKey || undefined);
    setView('lab');
  }

  function openReadingDeepLink({ passageId = '', stage = 'first_attempt', mode = 'independent_test', date = '' } = {}) {
    if (tourInvite && !tourInvite.hidden) dismissInvite();
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      window.TodayCourseView?.setSelectedDate?.(date);
    }
    const p = passageById(passageId);
    if (!p) {
      toast('未找到对应阅读篇目，已打开阅读题库');
      setView('library');
      return false;
    }
    const prev = attemptsFor(p.id)[0] || null;
    const requestedPostStage = stage === 'intensive' || stage === 'review';
    const requestedStudy = mode === 'study';

    // HARD ANTI-SPOILER GUARD: Never allow intensive/review/study bypass before independent first attempt is submitted!
    if (!prev) {
      startPassage(p.id);
      if (activeDraft && activeDraft.passageId === p.id && !activeDraft.submittedAttemptId) {
        activeDraft.examMode = 'independent_test';
      }
      showIntensiveMode = false;
      showTranslations = false;
      showStudyPack = false;
      saveReadingDraft();
      render();
      if (requestedPostStage || requestedStudy) {
        toast('🔒 该篇尚未提交独立首答，已按防泄底规则强制进入独立限时首答模式');
      }
      return true;
    }

    // Already submitted: preserve historical firstAttempt untouched!
    startPassage(p.id);
    if (stage === 'intensive' && intensiveFor(p.id)) {
      showIntensiveMode = true;
      render();
    } else if (stage === 'first_attempt') {
      toast('✓ 该篇已有独立首答记录（历史首答受保护）；如需重做请点「再做一次」');
    }
    return true;
  }

  function openExternalAppUri(uri, fallbackToast) {
    if (typeof uri !== 'string' || !uri.trim() || uri.length > 512) return false;
    const clean = uri.trim();
    if (!/^(cet6cards|studynote):\/\//i.test(clean)) return false;
    if (/(\.\.|\\|@|github_pat_|ghp_|token=|secret=|password=)/i.test(clean)) return false;
    launchAppDeepLink(clean, fallbackToast || '如未自动打开 App，请确认平板已安装对应客户端或在「学情与同步」下载最新 APK');
    return true;
  }

  function applyRouteFromUrl(rawOverride = null) {
    const raw = typeof rawOverride === 'string'
      ? rawOverride.trim()
      : (window.location.hash || window.location.search || '').trim();
    if (!raw) return false;
    // Normalize shorthand query keys (?lab= / #today?lab= / #today?passage=) before SyncModel.parseDeepLinkParams
    const normalizedRaw = raw.replace(/([?&])lab=/gi, '$1topic=');
    const parsed = SyncModel.parseDeepLinkParams
      ? SyncModel.parseDeepLinkParams(normalizedRaw)
      : { valid: false };
    if (!parsed || !parsed.valid) return false;

    const explicitHash = normalizedRaw.startsWith('#') || normalizedRaw.includes('#');
    const hasActionParam = Boolean(parsed.passage || parsed.topic || parsed.date);
    if (!explicitHash && !hasActionParam) return false;

    // Ensure main app shell is visible when routed via deep link
    const lockEl = document.getElementById('phone-lock');
    const appEl = document.getElementById('app');
    if (lockEl) lockEl.hidden = true;
    if (appEl) appEl.hidden = false;

    if (parsed.passage || parsed.route === 'read') {
      if (parsed.passage) {
        return openReadingDeepLink({
          passageId: parsed.passage,
          stage: parsed.stage || 'first_attempt',
          mode: parsed.mode || 'independent_test',
          date: parsed.date || '',
        });
      }
      setView('library');
      return true;
    }
    if (parsed.topic || parsed.route === 'lab') {
      let topicId = parsed.topic || '';
      if (!topicId) {
        const tm = normalizedRaw.match(/[?&]topic=([a-z0-9_]{2,48})/i);
        if (tm && window.CS408Lab?.resolveLab?.(tm[1])) topicId = tm[1];
      }
      openLab(topicId || 'm08_integral_meaning', parsed.date || '');
      return true;
    }
    if (parsed.route === 'today' || parsed.date) {
      window.TodayCourseView?.setSelectedDate?.(parsed.date || null);
      setView('today');
      return true;
    }
    return false;
  }

  function startExamSet(setTitle, passageIds, difficulty) {
    const validIds = passageIds.filter(id => passageById(id));
    if (!validIds.length) { toast('该套卷暂无可用篇目'); return; }
    const timeLimitMin = validIds.reduce((n, id) => n + (passageById(id)?.timeLimitMin || 15), 0);
    const setSessionId = makeSessionId('set');
    const setId = `mock:${setSessionId}`;
    const drafts = {};
    for (const id of validIds) drafts[id] = createFreshDraft(id, 'independent_test');
    activeDraft = null;
    activeSet = {
      id: setId,
      sessionId: setSessionId,
      title: setTitle,
      difficulty,
      passageIds: validIds,
      activeIndex: 0,
      startedAt: Date.now(),
      timeLimitMin,
      examMode: 'independent_test',
      drafts,
      submittedIds: {},
      submitted: false,
      totalSec: 0,
    };
    currentPassageId = validIds[0];
    resetReviewUiState();
    setView('studio');
    saveReadingDraft();
    toast(`已进入套卷「独立检测」模考：${setTitle}（共 ${validIds.length} 篇，整套交卷后统一解锁解析）`);
  }

  function startRandomMock(tier, count, title) {
    const pool = allPassages().filter(p => p.difficulty === tier);
    const todo = pool.filter(p => !attemptsFor(p.id).length);
    const done = pool.filter(p => attemptsFor(p.id).length);
    const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);
    const picked = [...shuffle(todo), ...shuffle(done)].slice(0, count);
    if (picked.length < 2) { toast('当前难度题数不足以组套'); return; }
    startExamSet(title, picked.map(p => p.id), tier);
  }

  function restartPassage(id) {
    if (activeSet) {
      startExamSet(activeSet.title, activeSet.passageIds, activeSet.difficulty);
      return;
    }
    currentPassageId = id;
    activeDraft = createFreshDraft(id, 'independent_test');
    resetReviewUiState();
    saveReadingDraft();
    render();
    toast('已开启新一轮「独立检测」计时作答（首交记录已完整保留）');
  }

  function activeDraftForCurrent() {
    if (activeSet) {
      const pid = activeSet.passageIds[activeSet.activeIndex];
      if (!activeSet.drafts[pid]) activeSet.drafts[pid] = createFreshDraft(pid, activeSet.examMode || 'independent_test');
      return activeSet.drafts[pid];
    }
    return activeDraft;
  }

  function currentAttempt() {
    if (activeSet) {
      if (!activeSet.submitted) return null;
      const pid = activeSet.passageIds[activeSet.activeIndex];
      const attId = activeSet.submittedIds[pid];
      return state.reading.attempts.find(a => a.id === attId) || null;
    }
    if (!activeDraft?.submittedAttemptId) return null;
    return state.reading.attempts.find(a => a.id === activeDraft.submittedAttemptId) || null;
  }

  function gradePassage(p, rawDraft, durationSec, extra = {}) {
    const draft = normalizeDraftShape(rawDraft, p.id, rawDraft?.examMode || 'independent_test');
    let lastPreAt = 0;
    for (const ev of (draft.preSubmitEvents || [])) {
      if (Number(ev?.at || 0) > lastPreAt) lastPreAt = Number(ev.at);
    }
    let firstChoiceAt = draft.firstChoiceAt ? Number(draft.firstChoiceAt) : null;
    for (const arr of Object.values(draft.choiceHistory || {})) {
      for (const ch of (Array.isArray(arr) ? arr : [])) {
        const t = Number(ch?.at || 0);
        if (t > lastPreAt) lastPreAt = t;
        if (t > 0 && (firstChoiceAt == null || t < firstChoiceAt)) firstChoiceAt = t;
      }
    }
    // Guarantee strict session boundary: preSubmitEvents.at < submittedAt <= postSubmitEvents.at
    const now = Math.max(Date.now(), lastPreAt ? lastPreAt + 1 : 0);
    const sessionId = draft.sessionId || makeSessionId('rs');
    const submissionKey = extra.examSetId
      ? `read:${extra.examSetId}:${p.id}`
      : `read:${p.id}:${sessionId}`;
    const attId = `read:${p.id}:${now.toString(36)}:${Math.random().toString(36).slice(2, 5)}`;

    // Preserve first submit record forever; every redo increments attemptNo even if answers match
    const prior = attemptsFor(p.id);
    const isFirstSubmit = prior.length === 0;
    const attemptNo = prior.length
      ? Math.max(prior.length, ...prior.map(a => Number(a.attemptNo || 0))) + 1
      : 1;
    let firstAttemptId = attId;
    if (prior.length) {
      const oldest = prior.reduce((best, cur) => {
        if (cur.isFirstSubmit && !best.isFirstSubmit) return cur;
        if (best.isFirstSubmit && !cur.isFirstSubmit) return best;
        const anA = Number(best.attemptNo || 0);
        const anB = Number(cur.attemptNo || 0);
        if (anB === 1 && anA !== 1) return cur;
        if (anA === 1 && anB !== 1) return best;
        return Number(cur.submittedAt || 0) < Number(best.submittedAt || 0) ? cur : best;
      }, prior[0]);
      firstAttemptId = oldest.firstAttemptId || oldest.attemptId || oldest.id || attId;
    }

    const items = p.questions.map(q => {
      const chosenRaw = draft.answers[q.no];
      const chosen = chosenRaw === undefined ? -1 : Number(chosenRaw);
      const correct = chosen === q.answer;
      const hist = Array.isArray(draft.choiceHistory?.[q.no])
        ? draft.choiceHistory[q.no].map(h => ({
            from: h.from === undefined ? null : h.from,
            to: Number(h.to),
            at: Number(h.at || now),
            seq: Number(h.seq || 0),
          }))
        : (chosen >= 0 ? [{ from: null, to: chosen, at: firstChoiceAt || now, seq: 1 }] : []);
      const firstChosen = draft.firstAnswers?.[q.no] !== undefined
        ? Number(draft.firstAnswers[q.no])
        : (hist.length ? Number(hist[0].to) : chosen);
      const changeCount = Math.max(0, hist.length - 1);
      const userEvidence = Array.isArray(draft.userEvidence?.[q.no])
        ? draft.userEvidence[q.no].map(ev => ({
            passageVersion: ev.passageVersion || draft.passageVersion || computePassageVersion(p),
            paraNo: Number(ev.paraNo || 0),
            sid: String(ev.sid || ''),
            quote: String(ev.quote || ''),
            startOffset: Math.max(0, Number(ev.startOffset || 0)),
            endOffset: Math.max(0, Number(ev.endOffset || 0)),
            phase: ev.phase || 'before_submit',
            at: Number(ev.at || now),
          }))
        : [];
      const iq = intensiveQuestionFor(p.id, q.no);
      const evidenceMatch = evaluateUserEvidence(p, q, iq, userEvidence);
      return {
        no: q.no,
        type: q.type,
        firstChosen,
        chosen,
        answer: q.answer,
        correct,
        choiceHistory: hist,
        changeCount,
        userEvidence,
        evidenceMatch,
        mark: draft.marks[q.no] || '',
        errorTags: [],
        note: '',
      };
    });
    const score = items.filter(x => x.correct).length;
    return {
      id: attId,
      attemptId: attId,
      firstAttemptId,
      attemptNo,
      isFirstSubmit,
      sessionId,
      submissionKey,
      passageId: p.id,
      passageVersion: draft.passageVersion || computePassageVersion(p),
      examMode: draft.examMode === 'study' ? 'study' : 'independent_test',
      device: currentDeviceId(),
      title: p.title,
      difficulty: p.difficulty,
      exam: p.exam,
      firstChoiceAt,
      submittedAt: now,
      updatedAt: now,
      durationSec,
      score,
      total: items.length,
      eventSeq: Number(draft.eventSeq || 0),
      preSubmitEvents: (draft.preSubmitEvents || []).map(ev => ({ ...ev })),
      postSubmitEvents: [],
      items,
      ...extra,
    };
  }

  function submitCurrentPassage() {
    if (submittingGuard) return;
    if (activeSet) return submitActiveSet();
    const p = passageById(currentPassageId);
    if (!p || !activeDraft || activeDraft.submittedAttemptId) return;
    const unanswered = p.questions.filter(q => activeDraft.answers[q.no] === undefined);
    if (unanswered.length && !confirm(`还有 ${unanswered.length} 题未作答，确定现在交卷吗？`)) return;
    submittingGuard = true;
    try {
      const durationSec = Math.max(1, Math.round((Date.now() - activeDraft.startedAt) / 1000));
      const attempt = gradePassage(p, activeDraft, durationSec);
      state.reading.attempts.unshift(attempt);
      activeDraft.submittedAttemptId = attempt.id;
      showReadingGuide = true;
      evidenceTargetQ = null;
      clearReadingDraft();
      saveState();
      markDirty('reading-submit');
      closeAndClearWordPop();
      hideSelBar();
      const hasInt = Boolean(intensiveFor(p.id));
      toast(hasInt
        ? `已交卷（第 ${attempt.attemptNo} 次）：${attempt.score} / ${attempt.total}（✨ 已自动解锁「📖 逐句精读模式」）`
        : `已交卷（第 ${attempt.attemptNo} 次）：${attempt.score} / ${attempt.total}（已生成本篇复盘引导与知识点卡）`);
      render();
    } finally {
      submittingGuard = false;
    }
  }

  function submitActiveSet() {
    if (submittingGuard || !activeSet || activeSet.submitted) return;
    let unanswered = 0;
    for (const pid of activeSet.passageIds) {
      const p = passageById(pid);
      const d = activeSet.drafts[pid];
      for (const q of p.questions) if (d.answers[q.no] === undefined) unanswered++;
    }
    if (unanswered && !confirm(`整套试卷还有 ${unanswered} 题未作答，确定整套交卷吗？`)) return;
    submittingGuard = true;
    try {
      const totalSec = Math.max(1, Math.round((Date.now() - activeSet.startedAt) / 1000));
      const perSec = Math.max(1, Math.round(totalSec / activeSet.passageIds.length));
      let totalScore = 0;
      let totalQ = 0;
      for (const pid of activeSet.passageIds) {
        const p = passageById(pid);
        const d = activeSet.drafts[pid];
        if (d) d.examMode = activeSet.examMode || 'independent_test';
        const att = gradePassage(p, d, perSec, {
          examSetId: activeSet.id,
          examSetSessionId: activeSet.sessionId,
          examSetTitle: activeSet.title,
        });
        state.reading.attempts.unshift(att);
        activeSet.submittedIds[pid] = att.id;
        totalScore += att.score;
        totalQ += att.total;
      }
      activeSet.submitted = true;
      activeSet.totalSec = totalSec;
      evidenceTargetQ = null;
      clearReadingDraft();
      saveState();
      markDirty('reading-set-submit');
      closeAndClearWordPop();
      hideSelBar();
      toast(`套卷交卷完成：${totalScore} / ${totalQ}（用时 ${Math.max(1, Math.round(totalSec / 60))} 分钟，逐段译文与精读卡已统一解锁）`);
      render();
    } finally {
      submittingGuard = false;
    }
  }

  function highlightEvidencePara(paraNo) {
    if (!currentAttempt()) return;
    document.querySelectorAll('.para.evidence-hit').forEach(el => el.classList.remove('evidence-hit'));
    const target = document.getElementById(`para-${paraNo}`);
    if (target) {
      target.classList.add('evidence-hit');
      target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
  }

  function updateSingleTimerEl(el, sec) {
    el.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    if (sec >= 1080) el.className = 'timer-box over';
    else if (sec >= 900) el.className = 'timer-box warn';
    else el.className = 'timer-box';
  }

  function startTimerTick() {
    clearInterval(timerHandle);
    const tick = () => {
      const el = document.getElementById('live-timer');
      if (!el) return;
      if (activeSet) {
        if (activeSet.submitted) return;
        const elapsed = Math.max(0, Math.floor((Date.now() - activeSet.startedAt) / 1000));
        const limitSec = activeSet.timeLimitMin * 60;
        const remain = limitSec - elapsed;
        if (remain >= 0) {
          el.textContent = `剩 ${String(Math.floor(remain / 60)).padStart(2, '0')}:${String(remain % 60).padStart(2, '0')}`;
          el.className = remain <= 300 ? 'timer-box warn' : 'timer-box';
        } else {
          const ov = -remain;
          el.textContent = `超时 +${String(Math.floor(ov / 60)).padStart(2, '0')}:${String(ov % 60).padStart(2, '0')}`;
          el.className = 'timer-box over';
        }
        return;
      }
      if (!activeDraft || activeDraft.submittedAttemptId) return;
      const sec = Math.max(0, Math.floor((Date.now() - activeDraft.startedAt) / 1000));
      updateSingleTimerEl(el, sec);
    };
    tick();
    timerHandle = setInterval(tick, 1000);
  }

  function captureScrollState() {
    return {
      sv: mainEl.querySelector('.scroll-view')?.scrollTop || 0,
      lt: mainEl.querySelector('.lt-transcript')?.scrollTop || 0,
      art: mainEl.querySelector('.article-scroll')?.scrollTop || 0,
      qs: mainEl.querySelector('.questions-scroll')?.scrollTop || 0,
      winX: window.scrollX || 0,
      winY: window.scrollY || 0,
    };
  }

  function restoreScrollState(snap) {
    if (!snap) return;
    const apply = () => {
      const sv = mainEl.querySelector('.scroll-view');
      if (sv) sv.scrollTop = snap.sv;
      const lt = mainEl.querySelector('.lt-transcript');
      if (lt) lt.scrollTop = snap.lt;
      const art = mainEl.querySelector('.article-scroll');
      if (art) art.scrollTop = snap.art;
      const qs = mainEl.querySelector('.questions-scroll');
      if (qs) qs.scrollTop = snap.qs;
      if (snap.winX || snap.winY) window.scrollTo(snap.winX, snap.winY);
    };
    apply();
    requestAnimationFrame(apply);
  }

  function renderKeepScroll() {
    const snap = captureScrollState();
    render();
    restoreScrollState(snap);
  }

  function renderKeepStudioScroll() {
    renderKeepScroll();
  }

  function refreshCollectedTokensInDom() {
    const col = collectedSet();
    if (view === 'studio') {
      mainEl.querySelectorAll('.tok[data-tok]').forEach(el => {
        el.classList.toggle('collected', col.has(SyncModel.normWord(el.dataset.tok)));
      });
      const cntBtn = mainEl.querySelector('[data-view-jump="vocab"]');
      if (cntBtn) cntBtn.textContent = `管理生词 (${activeQueue().length})`;
    } else if (view === 'listening') {
      mainEl.querySelectorAll('.tok[data-ltok]').forEach(el => {
        el.classList.toggle('collected', col.has(SyncModel.normWord(el.dataset.ltok)));
      });
      mainEl.querySelectorAll('[data-lt-add-word]').forEach(btn => {
        const added = col.has(SyncModel.normWord(btn.dataset.ltAddWord));
        btn.className = added ? 'ok-sm' : 'ghost-sm';
        btn.textContent = added ? '✓ 已收' : '+ 收词';
      });
    }
  }

  // ---- VIEW 1: LIBRARY (Single Passages + Exam Set Mock Mode) ----
  function renderLibraryCards() {
    const passages = allPassages();
    const qLow = libSearch.trim().toLowerCase();
    const filtered = passages.filter(p => {
      if (filterTier !== 'ALL' && p.difficulty !== filterTier) return false;
      const atts = attemptsFor(p.id);
      if (filterStatus === 'TODO' && atts.length) return false;
      if (filterStatus === 'DONE' && !atts.length) return false;
      if (filterStatus === 'WRONG' && (!atts.length || atts[0].score === atts[0].total)) return false;
      if (qLow) {
        const hay = `${p.title} ${p.subtitle || ''} ${p.sourceLabel || ''} ${p.year || ''} ${p.exam || ''}`.toLowerCase();
        if (!hay.includes(qLow)) return false;
      }
      return true;
    });

    if (!filtered.length) return '<div class="ana-card" style="grid-column:1/-1;text-align:center;color:var(--muted)">当前筛选条件下没有文章，可切换筛选词或清空搜索。</div>';

    if (filterTier === 'ALL') {
      const order = tierOrderForTrack(state.profile.examTrack);
      filtered.sort((a, b) => (order[a.difficulty] ?? 9) - (order[b.difficulty] ?? 9));
    }

    return filtered.map(p => {
      const locked = isPassageLocked(p.id);
      const latest = locked ? null : attemptsFor(p.id)[0];
      const scoreHtml = locked
        ? '<span class="score-pill warn">⏳ 作答中（未交卷）</span>'
        : (latest
          ? `<span class="score-pill ${latest.score < latest.total * 0.6 ? 'warn' : ''}">上次 ${latest.score}/${latest.total} · ${Math.max(1, Math.round(latest.durationSec / 60))}m</span>`
          : '<span>未做</span>');
      return `<button type="button" class="passage-card" data-open-passage="${esc(p.id)}">
        <div class="p-card-top">
          <span class="tier tier-${p.difficulty}">${TIER_META[p.difficulty]?.name || p.difficulty}</span>
          <span class="origin-badge ${p.origin === 'official' ? 'official' : ''}">${p.origin === 'official' ? '官方真题' : '分级精编'}</span>
          <span class="origin-badge">${esc(p.year)}</span>
          ${intensiveFor(p.id) ? '<span class="origin-badge official">📖 含逐句精读</span>' : (p.translations?.length ? '<span class="origin-badge">含译文+精读卡</span>' : '')}
        </div>
        <div class="p-card-title">${esc(p.title)}</div>
        <div class="p-card-sub">${esc(p.sourceLabel || '')}${p.subtitle ? ` · ${esc(p.subtitle)}` : ''}</div>
        <div class="p-card-meta">
          <span>约 ${p.wordCount || 360} 词 · ${p.questions.length} 题 · 建议 ${p.timeLimitMin}m</span>
          ${scoreHtml}
        </div>
      </button>`;
    }).join('');
  }

  function renderExamSetsGrid() {
    const sets = buildExamSets().filter(s => filterTier === 'ALL' || s.difficulty === filterTier);
    const mockCards = {
      L2: `<button type="button" class="passage-card set-card" data-random-mock="L2:2:六级随机 2 篇模考">
          <div class="p-card-top"><span class="tier tier-L2">六级 CET-6</span><span class="origin-badge official">考前必练</span></div>
          <div class="p-card-title">随机组卷 · 六级 Section C（2 篇 10 题）</div>
          <div class="p-card-sub">严格按真实六级仔细阅读双篇节奏，倒计时 30 分钟一次交卷</div>
          <div class="p-card-meta"><span>限时 30 分钟</span><span class="score-pill">立即开考 →</span></div>
        </button>`,
      L3: `<button type="button" class="passage-card set-card" data-random-mock="L3:4:考研英语一随机 4 篇模考">
          <div class="p-card-top"><span class="tier tier-L3">考研英语一</span><span class="origin-badge official">Part A 全真</span></div>
          <div class="p-card-title">随机组卷 · 考研英一 Text 1–4（4 篇 20 题）</div>
          <div class="p-card-sub">完整 4 篇连刷（折算 40 分），限时 72 分钟训练耐力与配速</div>
          <div class="p-card-meta"><span>限时 72 分钟</span><span class="score-pill">立即开考 →</span></div>
        </button>`,
      L1: `<button type="button" class="passage-card set-card" data-random-mock="L1:2:四级随机 2 篇热身">
          <div class="p-card-top"><span class="tier tier-L1">四级 CET-4</span><span class="origin-badge">提速热身</span></div>
          <div class="p-card-title">随机组卷 · 四级阅读双篇（2 篇 10 题）</div>
          <div class="p-card-sub">适合碎片时间快速找手感，限时 24 分钟</div>
          <div class="p-card-meta"><span>限时 24 分钟</span><span class="score-pill">立即开考 →</span></div>
        </button>`,
    };
    const mockOrder = (state.profile.examTrack === 'kaoyan1' || state.profile.examTrack === 'kaoyan2')
      ? ['L3', 'L2', 'L1']
      : state.profile.examTrack === 'cet4' ? ['L1', 'L2', 'L3'] : ['L2', 'L3', 'L1'];
    const randomHtml = `<div class="section-label">🎲 随机抽题模考（优先抽取未做篇目）</div>
      <div class="passage-grid">
        ${mockOrder.map(k => mockCards[k]).join('')}
      </div>`;

    const setCards = sets.map(s => {
      const doneCnt = s.passageIds.filter(id => attemptsFor(id).length).length;
      const latestSum = doneCnt === s.passageIds.length
        ? s.passageIds.reduce((acc, id) => acc + (attemptsFor(id)[0]?.score || 0), 0)
        : null;
      return `<button type="button" class="passage-card" data-open-set="${esc(s.title)}">
        <div class="p-card-top">
          <span class="tier tier-${s.difficulty}">${TIER_META[s.difficulty]?.name || s.difficulty}</span>
          <span class="origin-badge official">完整原卷</span>
          <span class="origin-badge">${s.passageIds.length} 篇 · ${s.totalQ} 题</span>
        </div>
        <div class="p-card-title">${esc(s.title)}</div>
        <div class="p-card-sub">${s.passages.map((p, i) => `P${i + 1}: ${esc(p.title)}`).join(' ｜ ')}</div>
        <div class="p-card-meta">
          <span>统一倒计时 ${s.timeLimitMin} 分钟</span>
          <span class="score-pill">${latestSum != null ? `上次合计 ${latestSum}/${s.totalQ}` : `已做 ${doneCnt}/${s.passageIds.length} 篇`}</span>
        </div>
      </button>`;
    }).join('');

    return `${randomHtml}
      <div class="section-label">📚 历年完整真题套卷（共 ${sets.length} 套 · 2024–2027 考研真题严格锁存留作冲刺）</div>
      <div class="passage-grid">${setCards}</div>`;
  }

  function renderLibrary() {
    const passages = allPassages();
    const sets = buildExamSets();
    const tierCounts = { ALL: passages.length, L1: 0, L2: 0, L3: 0, L4: 0 };
    for (const p of passages) if (tierCounts[p.difficulty] !== undefined) tierCounts[p.difficulty]++;
    const doneCount = new Set(state.reading.attempts.map(a => a.passageId)).size;
    const track = SyncModel.EXAM_TRACKS[state.profile.examTrack] || SyncModel.EXAM_TRACKS.kaoyan1;

    return `<div class="scroll-view">
      <section class="lib-hero">
        <div>
          <h2>分级阅读真题库（${passages.length} 篇 · ${passages.reduce((s, p) => s + p.questions.length, 0)} 题 · ${sets.length} 套完整原卷）</h2>
          <p>当前档位：<strong>${esc(track.label)}</strong> · 已精读 ${doneCount} / ${passages.length} 篇 · 交卷解锁逐段译文与长难句/同义替换精读卡</p>
        </div>
        <div class="btn-row" style="margin:0;align-items:center">
          <div class="mode-seg" data-tour="mode">
            <button type="button" class="${libMode === 'passages' ? 'on' : ''}" data-lib-mode="passages">单篇精读 (${passages.length})</button>
            <button type="button" class="${libMode === 'sets' ? 'on' : ''}" data-lib-mode="sets">套卷模考 (${sets.length}套)</button>
          </div>
          <button type="button" class="ghost-sm" id="btn-import-pack">+ 导入 JSON 题包</button>
          ${currentPassageId ? `<button type="button" class="solid-sm" data-view-jump="studio">继续精读</button>` : ''}
        </div>
      </section>

      <div class="lib-controls">
        <div class="chip-group">
          ${['ALL', 'L1', 'L2', 'L3', 'L4'].map(t => `<button type="button" class="filter-chip ${filterTier === t ? 'active' : ''}" data-filter-tier="${t}">${t === 'ALL' ? '全部难度' : TIER_META[t].name} (${tierCounts[t]})</button>`).join('')}
        </div>
        ${libMode === 'passages' ? `<div class="chip-group">
          ${[['ALL', '全部'], ['TODO', '未做'], ['DONE', '已做'], ['WRONG', '含错题']].map(([k, lbl]) => `<button type="button" class="filter-chip ${filterStatus === k ? 'active' : ''}" data-filter-status="${k}">${lbl}</button>`).join('')}
          <input type="search" id="lib-search" class="search-input" value="${esc(libSearch)}" placeholder="搜年份、主题或关键词…">
        </div>` : ''}
      </div>

      ${libMode === 'sets' ? renderExamSetsGrid() : `<div id="lib-grid" class="passage-grid">${renderLibraryCards()}</div>`}
      <div class="offline-honest-note">${esc(OFFLINE_HONEST_NOTE)}</div>
    </div>`;
  }

  // ---- VIEW 2: SPLIT READING STUDIO (Single + Exam Set + Translations + StudyPack + Para Notes) ----
  function renderStudyPackHtml(p, collected) {
    if (!currentAttempt()) return '';
    const sp = p.studyPack;
    if (!sp) return '<div class="study-pack-box"><p style="font-size:13px;color:var(--muted)">本篇暂无扩展精读卡。</p></div>';

    const lsHtml = (sp.longSentences || []).map((s, idx) => `
      <div class="sp-ls-item">
        <div class="sp-ls-en"><strong>长难句 ${idx + 1}：</strong>${esc(s.en)}</div>
        <div class="sp-ls-struct"><strong>主干拆解：</strong>${esc(s.structure)}</div>
        <div class="sp-ls-zh"><strong>精准译文：</strong>${esc(s.zh)}</div>
        <div class="sp-ls-pt">考点：${esc(s.point)}</div>
      </div>`).join('');

    const paraHtml = (sp.paraphrases || []).map(row => `
      <div class="sp-para-row">
        <code>${esc(row.original)}</code>
        <span class="arrow">→</span>
        <code>${esc(row.option)}</code>
        ${row.note ? `<div class="sp-para-note">${esc(row.note)}</div>` : ''}
      </div>`).join('');

    const vocabHtml = (sp.keyVocab || []).map(v => {
      const k = SyncModel.normWord(v.word);
      const added = collected.has(k);
      return `<div class="sp-vocab-card">
        <div class="sp-vocab-head">
          <b lang="en">${esc(v.word)}</b>
          <button type="button" class="${added ? 'ok-sm' : 'ghost-sm'}" data-sp-add-word="${esc(v.word)}" data-sp-add-gloss="${esc(v.gloss)}">${added ? '✓ 已收词' : '+ 收词'}</button>
        </div>
        <div class="sp-vocab-gloss">${esc(v.gloss)}</div>
        ${v.note ? `<div class="sp-vocab-note">${esc(v.note)}</div>` : ''}
      </div>`;
    }).join('');

    return `<section class="study-pack-box">
      ${lsHtml ? `<div class="sp-sec"><h4>🔍 核心长难句拆解</h4>${lsHtml}</div>` : ''}
      ${paraHtml ? `<div class="sp-sec"><h4>🔁 真题高频同义替换表</h4><div class="sp-para-grid">${paraHtml}</div></div>` : ''}
      ${vocabHtml ? `<div class="sp-sec"><h4>📌 核心词 / 熟词僻义（可一键入队列同步手机）</h4><div class="sp-vocab-grid">${vocabHtml}</div></div>` : ''}
    </section>`;
  }

  function escapeRegex(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function renderIntensiveSentenceEn(sent, collected) {
    const text = String(sent.en || '');
    const vocabList = Array.isArray(sent.vocab) ? sent.vocab : [];
    if (!vocabList.length) return tokenizeParagraph(text, collected);

    // Find non-overlapping matches for vocab items (longest phrase first)
    const sorted = [...vocabList]
      .filter(v => v && v.word && String(v.word).trim().length >= 2)
      .sort((a, b) => String(b.word).length - String(a.word).length);

    const spans = [];
    const overlaps = (s, e) => spans.some(sp => s < sp.end && e > sp.start);

    for (const v of sorted) {
      const rawW = String(v.word).trim();
      const base = rawW.replace(/\s*\(.*?\)\s*/g, '').trim();
      if (!base) continue;
      const candidates = [base];
      if (!/\s/.test(base) && base.length >= 4) {
        const stem = base.endsWith('e') ? base.slice(0, -1) : base;
        candidates.push(`${escapeRegex(base)}(?:s|es|ed|ing|d)?`);
        if (stem.length >= 3) candidates.push(`${escapeRegex(stem)}(?:ing|ed|es|ies|ied|s)`);
      }
      let matched = null;
      for (let ci = 0; ci < candidates.length; ci++) {
        const pat = ci === 0 ? escapeRegex(candidates[ci]).replace(/\s+/g, '\\s+') : candidates[ci];
        try {
          const re = new RegExp(`(?<![A-Za-z])${pat}(?![A-Za-z])`, 'ig');
          let m;
          while ((m = re.exec(text)) !== null) {
            const st = m.index;
            const en = st + m[0].length;
            if (!overlaps(st, en)) {
              matched = { start: st, end: en, text: m[0], vocab: v };
              break;
            }
          }
        } catch {}
        if (matched) break;
      }
      if (matched) spans.push(matched);
    }

    if (!spans.length) return tokenizeParagraph(text, collected);
    spans.sort((a, b) => a.start - b.start);

    let out = '';
    let pos = 0;
    for (const sp of spans) {
      if (sp.start > pos) out += tokenizeParagraph(text.slice(pos, sp.start), collected);
      const v = sp.vocab;
      const added = collected.has(SyncModel.normWord(v.word));
      const tip = `${v.word}：${v.meaning}${v.note ? '｜' + v.note : ''}（点击一键加入词卡单词本）`;
      out += `<button type="button" class="int-hl-word ${added ? 'added' : ''}" data-int-add-word="${esc(v.word)}" data-int-add-meaning="${esc(v.meaning || '')}" data-int-add-note="${esc(v.note || '')}" data-int-add-sent="${esc(text)}" title="${esc(tip)}">${esc(sp.text)}<span class="int-hl-plus" aria-hidden="true">${added ? '✓' : '+'}</span></button>`;
      pos = sp.end;
    }
    if (pos < text.length) out += tokenizeParagraph(text.slice(pos), collected);
    return out;
  }

  function renderIntensiveModeHtml(p, intPack, collected, attempt) {
    if (!attempt || !intPack || !currentAttempt()) return '';
    const paras = Array.isArray(intPack.paragraphs) ? intPack.paragraphs : [];
    let totalSents = 0;
    let hardCount = 0;
    let qRefSentCount = 0;
    for (const para of paras) {
      for (const s of (para.sentences || [])) {
        totalSents++;
        if (s.isHard) hardCount++;
        if (Array.isArray(s.qRefs) && s.qRefs.length) qRefSentCount++;
      }
    }

    const openSet = intensiveOpenParas[p.id] || (intensiveOpenParas[p.id] = new Set([1]));
    const revealedSet = intensiveRevealedSents[p.id] || (intensiveRevealedSents[p.id] = new Set());
    let keyMatched = 0;

    const parasHtml = paras.map(para => {
      const sents = Array.isArray(para.sentences) ? para.sentences : [];
      const visibleSents = intensiveView === 'key'
        ? sents.filter(s => s.isHard || (Array.isArray(s.qRefs) && s.qRefs.length > 0))
        : sents;
      if (intensiveView === 'key') keyMatched += visibleSents.length;
      if (intensiveView === 'key' && !visibleSents.length) return '';

      const paraQRefs = [];
      for (const s of sents) {
        for (const qr of (s.qRefs || [])) {
          const lbl = `Q${qr.examNo || qr.qNo}`;
          if (!paraQRefs.includes(lbl)) paraQRefs.push(lbl);
        }
      }
      const isCollapsed = intensiveView === 'fold' && !openSet.has(para.paraNo);

      const sentsHtml = isCollapsed ? '' : `<div class="int-sent-list">${visibleSents.map(s => {
        const qRefs = Array.isArray(s.qRefs) ? s.qRefs : [];
        const vocab = Array.isArray(s.vocab) ? s.vocab : [];
        const isHit = activeEvidenceSid === s.sid;
        const isRevealed = intensiveView !== 'blind' || revealedSet.has(s.sid);

        const qBadges = qRefs.map(qr =>
          `<button type="button" class="int-badge qref" data-int-jump-q="${esc(qr.qNo)}" title="跳到右侧第 ${esc(qr.examNo || qr.qNo)} 题解析">🎯 Q${esc(qr.examNo || qr.qNo)} 题眼</button>`
        ).join('');

        const synTagsHtml = (Array.isArray(s.syntaxTags) ? s.syntaxTags : []).map(t =>
          `<span class="int-syn-tag">${esc(t)}</span>`
        ).join('');

        const zhHtml = intensiveView === 'blind'
          ? (isRevealed
              ? `<div class="int-zh-box"><span class="int-zh-lbl">译</span><span style="flex:1">${esc(s.zh)}</span><button type="button" class="int-zh-unmask-btn" data-int-reveal="${esc(s.sid)}">🙈 再遮盖</button></div>`
              : `<button type="button" class="int-zh-box masked" data-int-reveal="${esc(s.sid)}"><span class="int-zh-lbl">译</span><span class="int-zh-blur">${esc(s.zh)}</span><span class="int-zh-mask-tip">👁 点击核对中文译文</span></button>`)
          : `<div class="int-zh-box"><span class="int-zh-lbl">译</span><span>${esc(s.zh)}</span></div>`;

        const qRefBoxHtml = qRefs.map(qr =>
          `<div class="int-qref-box"><strong>🎯 真题 Q${esc(qr.examNo || qr.qNo)} 题眼：</strong>${esc(qr.hint)}</div>`
        ).join('');

        const vocabHtml = vocab.length ? `<div class="int-vocab-strip">${vocab.map(v => {
          const added = collected.has(SyncModel.normWord(v.word));
          return `<div class="int-vocab-chip">
            <div class="int-vocab-top">
              <span class="int-vocab-word" lang="en">${esc(v.word)}</span>
              <div class="int-vocab-acts">
                <button type="button" class="mini-btn" data-int-speak="${esc(v.word)}" title="朗读该词">🔊</button>
                <button type="button" class="${added ? 'ok-sm' : 'ghost-sm'}" data-int-add-word="${esc(v.word)}" data-int-add-meaning="${esc(v.meaning || '')}" data-int-add-note="${esc(v.note || '')}" data-int-add-sent="${esc(s.en)}">${added ? '✓ 已入词本' : '➕ 加入词卡单词本'}</button>
              </div>
            </div>
            <div class="int-vocab-meaning">${esc(v.meaning)}</div>
            ${v.note ? `<div class="int-vocab-note">${esc(v.note)}</div>` : ''}
          </div>`;
        }).join('')}</div>` : '';

        return `<article class="int-sent-card ${s.isHard ? 'is-hard' : ''} ${qRefs.length ? 'is-qref' : ''} ${isHit ? 'evidence-hit' : ''}" id="int-sent-${esc(s.sid)}" data-sid="${esc(s.sid)}">
          <div class="int-sent-top">
            <div class="int-sent-tags">
              <span class="int-sid">${esc(s.sid)}</span>
              ${s.isHard ? '<span class="int-badge hard">🔥 长难句</span>' : ''}
              ${qBadges}
            </div>
            <button type="button" class="mini-btn" data-int-speak="${esc(s.en)}" title="朗读整句英文">🔊 朗读原句</button>
            ${evidenceTargetQ != null ? `<button type="button" class="ev-pick-btn" data-int-bind-ev="${esc(s.sid)}" data-int-bind-para="${para.paraNo}">📌 标为 Q${evidenceTargetQ} 证据</button>` : ''}
          </div>
          <div class="int-sent-en" lang="en" style="--art-size:${fontSize}px">${renderIntensiveSentenceEn(s, collected)}</div>
          <div class="int-sent-syntax">${synTagsHtml}<span class="int-syn-text">${esc(s.syntax)}</span></div>
          ${zhHtml}
          ${qRefBoxHtml}
          ${vocabHtml}
        </article>`;
      }).join('')}</div>`;

      return `<section class="int-para-group ${isCollapsed ? 'collapsed' : ''}" id="para-${para.paraNo}" data-para="${para.paraNo}">
        <button type="button" class="int-para-head" data-int-toggle-para="${para.paraNo}">
          <span class="int-para-head-left">
            <span class="int-para-badge">第 [${para.paraNo}] 段</span>
            <span class="int-para-sum">${esc(para.summary || '')}</span>
          </span>
          <span class="int-para-meta">
            ${paraQRefs.map(lbl => `<span class="origin-badge official">${esc(lbl)}</span>`).join('')}
            <span>${visibleSents.length}/${sents.length} 句</span>
            ${intensiveView === 'fold' ? `<span>${isCollapsed ? '▸ 展开' : '▾ 收起'}</span>` : ''}
          </span>
        </button>
        ${sentsHtml}
      </section>`;
    }).join('');

    const subActions = intensiveView === 'fold'
      ? `<div class="int-sub-actions">
          <span>逐段折叠态：点任意段标题展开/收起</span>
          <button type="button" class="ghost-sm" data-int-fold-all="open">全部展开</button>
          <button type="button" class="ghost-sm" data-int-fold-all="close">全部折叠</button>
        </div>`
      : intensiveView === 'blind'
        ? `<div class="int-sub-actions">
            <span>口译盲练态：先看英文拆句型自己翻，再点遮罩核对译文（已核对 ${revealedSet.size}/${totalSents} 句）</span>
            <button type="button" class="ghost-sm" data-int-reveal-all="show">全部显示译文</button>
            <button type="button" class="ghost-sm" data-int-reveal-all="hide">全部重新遮盖</button>
          </div>`
        : intensiveView === 'key'
          ? `<div class="int-sub-actions"><span>已筛出 ${keyMatched} / ${totalSents} 句高频长难句与真题题眼句，快速攻克核心失分句。</span></div>`
          : `<div class="int-sub-actions"><span>点击句内琥珀色高亮词块或下方词卡可一键加入「生词队列」并经 GitHub 同步回手机词卡；点 🔊 朗读原句。</span></div>`;

    return `<section id="intensive-stage" class="int-stage" aria-label="逐句精读模式">
      <div class="int-toolbar">
        <div class="int-tb-head">
          <div class="int-tb-title">
            <span>📖 逐句精读模式（已解锁）</span>
            <span class="int-tb-stat">共 ${paras.length} 段 · ${totalSents} 句 · ${hardCount} 长难句 · ${qRefSentCount} 题眼句</span>
          </div>
          <button type="button" class="ghost-sm" id="btn-exit-intensive">返回纯原文视图</button>
        </div>
        <div class="int-view-tabs" role="tablist" aria-label="逐句精读视图切换">
          <button type="button" class="int-view-btn ${intensiveView === 'all' ? 'active' : ''}" data-int-view="all">📖 逐句展开全部</button>
          <button type="button" class="int-view-btn ${intensiveView === 'fold' ? 'active' : ''}" data-int-view="fold">📂 逐段折叠</button>
          <button type="button" class="int-view-btn ${intensiveView === 'key' ? 'active' : ''}" data-int-view="key">🎯 仅看长难句与题眼句</button>
          <button type="button" class="int-view-btn ${intensiveView === 'blind' ? 'active' : ''}" data-int-view="blind">🙈 遮盖中文练口译</button>
        </div>
        ${subActions}
      </div>
      ${parasHtml}
    </section>`;
  }

  function renderSetRibbon() {
    if (!activeSet) return '';
    let totalAns = 0;
    let totalQ = 0;
    const tabsHtml = activeSet.passageIds.map((pid, idx) => {
      const p = passageById(pid);
      const d = activeSet.drafts[pid];
      const cnt = Object.keys(d.answers).length;
      const tot = p.questions.length;
      totalAns += cnt;
      totalQ += tot;
      let statusTxt = `${cnt}/${tot}`;
      if (activeSet.submitted) {
        const att = state.reading.attempts.find(a => a.id === activeSet.submittedIds[pid]);
        statusTxt = att ? `${att.score}/${att.total}分` : statusTxt;
      }
      return `<button type="button" class="set-tab ${idx === activeSet.activeIndex ? 'on' : ''} ${cnt === tot ? 'done' : ''}" data-set-idx="${idx}">P${idx + 1} · ${statusTxt}</button>`;
    }).join('');

    let scorecardHtml = '';
    if (activeSet.submitted) {
      let sc = 0;
      const details = activeSet.passageIds.map((pid, i) => {
        const att = state.reading.attempts.find(a => a.id === activeSet.submittedIds[pid]);
        sc += att?.score || 0;
        return `P${i + 1}: ${att?.score || 0}/${att?.total || 5}`;
      }).join(' ｜ ');
      const pct = totalQ ? Math.round((sc / totalQ) * 100) : 0;
      const scaled = activeSet.difficulty === 'L3' ? `折算考研阅读 ${sc * 2} / ${totalQ * 2} 分`
        : activeSet.difficulty === 'L2' || activeSet.difficulty === 'L1' ? `折算仔细阅读 ${Math.round(sc * 14.2)} / ${Math.round(totalQ * 14.2)} 分`
        : '';
      scorecardHtml = `<div class="set-scorecard">
        <div><strong>套卷成绩：${sc} / ${totalQ}（正确率 ${pct}%）</strong>${scaled ? ` · ${scaled}` : ''} · 总用时 ${Math.max(1, Math.round(activeSet.totalSec / 60))} 分钟</div>
        <div style="color:var(--muted)">${details}</div>
      </div>`;
    }

    return `<div class="set-ribbon">
      <div class="set-ribbon-left">
        <span class="set-ribbon-title">📝 套卷模考：${esc(activeSet.title)}</span>
        <div class="set-tabs">${tabsHtml}</div>
      </div>
      <div class="pane-bar-group">
        ${!activeSet.submitted
          ? `<span style="font-size:12.5px;color:var(--muted)">已答 ${totalAns}/${totalQ}</span>
             <button type="button" class="solid-sm" id="btn-submit-set">整套交卷核对</button>`
          : `<button type="button" class="ghost-sm" id="btn-restart-set">重刷本套卷</button>
             <button type="button" class="ghost-sm" id="btn-exit-set">退出套卷模式</button>`}
      </div>
      ${scorecardHtml}
    </div>`;
  }

  function renderSopBar(p, attempt) {
    const prog = sopProgress[p.id] || {};
    const step1Done = Boolean(attempt);
    const step2Done = Boolean(prog.located || (attempt && attempt.items.some(x => (x.errorTags || []).length)));
    const step3Done = Boolean(prog.studied || showTranslations || showStudyPack || showIntensiveMode);
    const step4Done = Boolean(prog.collected || activeQueue().some(x => x.passageId === p.id));
    const step5Done = Boolean(prog.synced || (ghConfig.lastSyncAt && attempt && ghConfig.lastSyncAt >= attempt.submittedAt));

    const states = [
      { id: 1, label: '① 闭卷限时', done: step1Done },
      { id: 2, label: '② 定位错因', done: step2Done },
      { id: 3, label: '③ 译文/精读卡', done: step3Done },
      { id: 4, label: '④ 收词划短语', done: step4Done },
      { id: 5, label: '⑤ 同步手机', done: step5Done },
    ];
    let foundNow = false;
    const stepsHtml = states.map((s, idx) => {
      let cls = 'sop-step';
      if (s.done) cls += ' done';
      else if (!foundNow) { cls += ' now'; foundNow = true; }
      return `${idx > 0 ? '<span class="sop-sep">→</span>' : ''}<button type="button" class="${cls}" data-sop-step="${s.id}">${s.done ? '✓ ' : ''}${s.label}</button>`;
    }).join('');

    const mode = currentExamMode();
    const lockHtml = !attempt
      ? `<div class="exam-mode-switch" role="group" aria-label="作答模式切换">
           <button type="button" class="em-mode-btn ${mode === 'independent_test' ? 'active' : ''}" id="btn-mode-independent" data-exam-mode="independent_test" aria-pressed="${mode === 'independent_test'}">📝 独立检测</button>
           <button type="button" class="em-mode-btn study-btn ${mode === 'study' ? 'active' : ''}" id="btn-mode-study" data-exam-mode="study" aria-pressed="${mode === 'study'}">📖 学习模式</button>
         </div>`
      : `<span class="origin-badge official">✓ 查词、译文与精读已解锁（${attempt.examMode === 'study' ? '学习模式' : '独立检测'}）</span>`;

    return `<div class="sop-bar" data-tour="sop">
      <div class="sop-steps">${stepsHtml}</div>
      <div class="sop-tools">
        ${lockHtml}
        <button type="button" class="ghost-sm" id="btn-grammar-studio">📖 时态语态速查</button>
      </div>
    </div>`;
  }

  function renderReadingPostGuide(p, attempt, collected) {
    if (!attempt || !currentAttempt()) return '';
    const wrongItems = (attempt.items || []).filter(x => !x.correct);
    const hesItems = (attempt.items || []).filter(x => x.correct && x.mark === 'hesitant');
    const weakTypes = [...new Set([...wrongItems, ...hesItems].map(x => x.type).filter(Boolean))];
    const minUsed = Math.max(1, Math.round((attempt.durationSec || 0) / 60));
    const limit = p.timeLimitMin || 15;
    const paceNote = minUsed <= limit
      ? `用时 ${minUsed} 分钟（≤ 建议 ${limit} 分钟，配速稳健）`
      : `用时 ${minUsed} 分钟（超建议 ${limit} 分钟 ${minUsed - limit} 分钟，下篇注意先扫题干定位）`;
    const pct = attempt.total ? Math.round((attempt.score / attempt.total) * 100) : 0;

    let diagTitle = '';
    let diagMsg = '';
    if (pct === 100 && !hesItems.length) {
      diagTitle = `🎉 全对 ${attempt.score}/${attempt.total} · ${paceNote}`;
      diagMsg = '定位与理解都很稳！别跳过精读：花 5 分钟扫一遍下方核心长难句与高频同义替换，挑 2–3 个高级表达收进写作语料即可进入下一篇。';
    } else if (pct >= 80) {
      diagTitle = `✓ 稳健 ${attempt.score}/${attempt.total} · ${paceNote}`;
      diagMsg = `重点收口 ${[...wrongItems, ...hesItems].map(x => `Q${x.no}`).join('、')}${weakTypes.length ? `（薄弱题型：${weakTypes.join('、')}）` : ''}——先点下方按钮跳看原文证据段，看清干扰项是怎么偷换概念的。`;
    } else {
      diagTitle = `🛠️ 本篇暴露缺口（${attempt.score}/${attempt.total}）· ${paceNote}`;
      diagMsg = `错在 ${wrongItems.map(x => `Q${x.no}`).join('、')}${weakTypes.length ? `（集中于：${weakTypes.join('、')}）` : ''}。先别急着刷下一篇！按下面 4 步把这篇的长难句主干、同义替换和挡路生词彻底吃透，顶得上盲刷 5 篇！`;
    }

    const prog = sopProgress[p.id] || {};
    const step1Done = Boolean(prog.located || attempt.items.some(x => (x.errorTags || []).length));
    const step2Done = Boolean(prog.studied || showTranslations || showStudyPack || showIntensiveMode);
    const step3Done = Boolean(prog.collected || activeQueue().some(x => x.passageId === p.id));
    const step4Done = Boolean(prog.synced || (ghConfig.lastSyncAt && ghConfig.lastSyncAt >= attempt.submittedAt));

    const focusBtns = [...wrongItems, ...hesItems].map(it => {
      const q = p.questions.find(x => x.no === it.no);
      if (!q) return '';
      return `<button type="button" class="ghost-sm" data-locate-para="${q.evidencePara}">🎯 看 Q${q.no} 证据段 [${q.evidencePara}]（${esc(q.type)}）</button>`;
    }).join('');

    const sp = p.studyPack || {};
    const grammarPts = (sp.longSentences || []).map((s, idx) => `
      <div class="coach-kp-item">
        <span class="coach-tag">长难句 ${idx + 1}</span>
        <span class="coach-kp-txt"><b>${esc(s.point || '句法主干')}</b> · ${esc((s.structure || s.en || '').slice(0, 95))}</span>
      </div>`).join('');

    const paraPts = (sp.paraphrases || []).slice(0, 4).map(row => `
      <div class="coach-kp-item">
        <code lang="en">${esc(row.original)}</code>
        <span class="coach-arrow">→</span>
        <code lang="en">${esc(row.option)}</code>
      </div>`).join('');

    const vocabPts = (sp.keyVocab || []).slice(0, 6).map(v => {
      const added = collected.has(SyncModel.normWord(v.word));
      return `<div class="coach-vocab-chip">
        <div class="cv-main">
          <b lang="en">${esc(v.word)}</b>
          <span class="cv-gloss">${esc(v.gloss)}</span>
        </div>
        <button type="button" class="${added ? 'ok-sm' : 'ghost-sm'}" data-sp-add-word="${esc(v.word)}" data-sp-add-gloss="${esc(v.gloss)}">${added ? '✓ 已收' : '+ 收词'}</button>
      </div>`;
    }).join('');

    const intPack = intensiveFor(p.id);
    const intSentTotal = intPack ? (intPack.paragraphs || []).reduce((acc, pr) => acc + (pr.sentences?.length || 0), 0) : 0;
    const intUnlockBanner = intPack ? `
      <div class="int-unlock-banner">
        <div class="int-unlock-copy">
          <b>📖 逐句精读模式（已解锁 · 全文 ${intSentTotal} 句逐句翻译 + 句型拆解 + 题眼 + 一键加词本）</b>
          <span>支持「逐句展开 / 逐段折叠 / 仅看长难句与题眼 / 遮盖中文练口译」与 🔊 朗读原句</span>
        </div>
        <button type="button" class="solid-sm" id="btn-result-open-intensive">${showIntensiveMode ? '📖 定位逐句精读' : '📖 逐句精读模式（已解锁）'}</button>
      </div>` : '';

    return `
      <section class="coach-card reading-coach">
        <div class="coach-head">
          <div>
            <span class="coach-badge">🧭 交卷复盘引导 & 本篇必学知识点</span>
            <h3 class="coach-title">${diagTitle}</h3>
          </div>
          <button type="button" class="ghost-sm" id="btn-toggle-rguide">${showReadingGuide ? '收起引导' : '展开复盘引导'}</button>
        </div>
        ${intUnlockBanner}
        ${showReadingGuide ? `
          <p class="coach-diag">${diagMsg}</p>
          ${focusBtns ? `<div class="coach-act-row" style="margin-bottom:10px">${focusBtns}</div>` : ''}

          <div class="coach-steps">
            <div class="coach-step ${step1Done ? 'done' : ''}">
              <span class="cs-num">1</span>
              <div class="cs-body">
                <b>回看错题 / 犹豫题证据段，并打错因标签</b>
                <span>${wrongItems.length || hesItems.length ? `在下方给 ${[...wrongItems, ...hesItems].map(x => `Q${x.no}`).join('、')} 点选错因，自动同步到「错题本」与弱项统计` : '全对稳过，快速确认各题定位即可'}</span>
              </div>
            </div>
            <div class="coach-step ${step2Done ? 'done' : ''}">
              <span class="cs-num">2</span>
              <div class="cs-body">
                <b>吃透本篇长难句拆解与逐段译文</b>
                <span>左侧一键展开精读卡对照时态、主干与同义替换</span>
              </div>
              <button type="button" class="ghost-sm" id="btn-rguide-open-study">📖 展开精读卡 + 译文</button>
            </div>
            <div class="coach-step ${step3Done ? 'done' : ''}">
              <span class="cs-num">3</span>
              <div class="cs-body">
                <b>收 3–5 个拦路词 / 写作短语入队</b>
                <span>点下方「+ 收词」，或直接鼠标/手指拖选左侧原文短语</span>
              </div>
            </div>
            <div class="coach-step ${step4Done ? 'done' : ''}">
              <span class="cs-num">4</span>
              <div class="cs-body">
                <b>同步回 OPPO 手机词卡 & 进入下一篇</b>
                <span>把刚收的生词和错题推回手机，明早背词优先复现</span>
              </div>
              <div class="coach-act-row">
                <button type="button" class="ghost-sm" id="btn-rguide-sync">☁️ 立即 GitHub 同步</button>
                <button type="button" class="solid-sm" data-view-jump="library">回题库选下一篇 →</button>
              </div>
            </div>
          </div>

          <div class="coach-kp-wrap">
            ${grammarPts ? `<div class="coach-kp-sec"><h4>🔍 本篇核心语法 & 长难句考点</h4><div class="coach-kp-list">${grammarPts}</div></div>` : ''}
            ${paraPts ? `<div class="coach-kp-sec"><h4>🔁 本篇真题同义替换（原文 → 选项）</h4><div class="coach-kp-list">${paraPts}</div></div>` : ''}
            ${vocabPts ? `<div class="coach-kp-sec"><h4>📌 本篇核心词汇 / 熟词僻义（一键送回手机背）</h4><div class="coach-vocab-grid">${vocabPts}</div></div>` : ''}
          </div>
        ` : ''}
      </section>`;
  }

  function renderStudio() {
    if (activeSet) currentPassageId = activeSet.passageIds[activeSet.activeIndex];
    const p = passageById(currentPassageId) || allPassages()[0];
    if (!p) return '<div class="scroll-view"><p>题库为空。</p></div>';
    currentPassageId = p.id;
    if (!activeSet && (!activeDraft || activeDraft.passageId !== p.id)) {
      activeDraft = createFreshDraft(p.id, 'independent_test');
    }
    const draft = activeDraftForCurrent();
    const attempt = currentAttempt();
    // Category 3 & 4 hard render guard: NEVER retain post-submit unlock flags while unsubmitted!
    if (!attempt) {
      showTranslations = false;
      showStudyPack = false;
      showIntensiveMode = false;
      activeEvidenceSid = null;
    }
    const mode = currentExamMode();
    const independentPre = Boolean(!attempt && mode === 'independent_test');
    const isReattemptPre = Boolean(!attempt && attemptsFor(p.id).length > 0);
    const hidePriorAnnotations = Boolean(independentPre && isReattemptPre);
    const intPack = intensiveFor(p.id);
    const canShowIntensive = Boolean(attempt && intPack);
    const intensiveActive = Boolean(canShowIntensive && showIntensiveMode);
    const collected = collectedSet();
    const userHl = hidePriorAnnotations ? new Set() : new Set(state.reading.highlights?.[p.id] || []);
    const paraNotes = hidePriorAnnotations ? {} : (state.reading.paraNotes?.[p.id] || {});
    const trans = p.translations || [];

    // Build sentence-to-question evidence badge map from current draft or submitted attempt
    const evBySid = new Map();
    for (const q of p.questions) {
      const evList = getEvidenceListForQuestion(q.no);
      for (const ev of evList) {
        if (!ev.sid) continue;
        if (!evBySid.has(ev.sid)) evBySid.set(ev.sid, []);
        const arr = evBySid.get(ev.sid);
        if (!arr.includes(q.no)) arr.push(q.no);
      }
    }

    const evPickBannerHtml = evidenceTargetQ != null
      ? `<div class="ev-pick-banner" id="ev-pick-banner">
           <div><strong>📌 正在为 Q${evidenceTargetQ} 标记原文证据句</strong>：直接点击下方任意句子（可多选，再点取消），或拖选任意片段</div>
           <div class="ev-pick-qs">
             ${p.questions.map(q => `<button type="button" class="ev-pick-q-pill ${evidenceTargetQ === q.no ? 'active' : ''}" data-ev-pick-q="${q.no}">Q${q.no}</button>`).join('')}
             <button type="button" class="solid-sm" id="btn-ev-pick-done">完成标记</button>
           </div>
         </div>`
      : '';

    const parasHtml = intensiveActive
      ? renderIntensiveModeHtml(p, intPack, collected, attempt)
      : p.paragraphs.map((text, i) => {
          const num = i + 1;
          const note = paraNotes[num] || '';
          const transHtml = attempt && showTranslations && trans[i]
            ? `<div class="para-trans">${esc(trans[i])}</div>` : '';
          const noteHtml = highlightMode
            ? `<div class="para-note-box"><input type="text" class="para-note-input" data-pnote-para="${num}" value="${esc(note)}" placeholder="第 [${num}] 段段意批注（选填，自动保存）…"></div>`
            : (note ? `<div class="para-note-pill">段意批注：${esc(note)}</div>` : '');
          const sents = splitParagraphSentences(p, i);
          const sentsHtml = sents.map(s => {
            const boundQs = evBySid.get(s.sid) || [];
            const isActiveTarget = evidenceTargetQ != null && boundQs.includes(evidenceTargetQ);
            const isSentHit = attempt && activeEvidenceSid === s.sid;
            const cls = [
              'sent',
              boundQs.length ? 'user-ev' : '',
              isActiveTarget ? 'user-ev-active' : '',
              isSentHit ? 'evidence-sent-hit' : '',
            ].filter(Boolean).join(' ');
            const badges = boundQs.length
              ? boundQs.map(qn => `<sup class="ev-q-badge">Q${qn}</sup>`).join('')
              : '';
            return `<span class="${cls}" data-para="${num}" data-sid="${esc(s.sid)}" data-start="${s.startOffset}" data-end="${s.endOffset}">${tokenizeParagraph(s.text, collected)}${badges}</span>`;
          }).join(' ');
          return `<div class="para-block">
            <p class="para ${userHl.has(num) ? 'user-hl' : ''}" id="para-${num}" data-para="${num}" style="--art-size:${fontSize}px">
              <span class="para-num">[${num}]</span>${sentsHtml}
            </p>
            ${transHtml}
            ${noteHtml}
          </div>`;
        }).join('');

    const qsHtml = p.questions.map(q => {
      const itemRec = attempt ? attempt.items.find(x => x.no === q.no) : null;
      const iq = attempt ? intensiveQuestionFor(p.id, q.no) : null;
      const chosen = attempt ? itemRec?.chosen : draft.answers[q.no];
      const mark = attempt ? itemRec?.mark : (draft.marks[q.no] || '');
      const evList = getEvidenceListForQuestion(q.no);
      const optsHtml = q.options.map((opt, idx) => {
        let cls = 'q-opt';
        if (attempt) {
          if (idx === q.answer) cls += ' correct';
          else if (idx === chosen && chosen !== q.answer) cls += ' wrong';
        } else if (chosen === idx) cls += ' selected';
        return `<button type="button" class="${cls}" data-choose-q="${q.no}" data-choose-opt="${idx}" ${attempt ? 'disabled' : ''}>
          <span class="letter">${LETTERS[idx]}</span><span>${esc(opt)}</span>
        </button>`;
      }).join('');

      const evChipsHtml = evList.length
        ? `<div class="q-ev-chips">${evList.map((ev, idx) => `
            <span class="q-ev-chip" data-ev-sid="${esc(ev.sid || '')}">
              <span class="ev-sid">${esc(ev.sid || `P${ev.paraNo}`)}</span>
              <span class="ev-txt">“${esc(ev.quote.slice(0, 56))}${ev.quote.length > 56 ? '…' : ''}”</span>
              ${attempt ? `<span class="ev-phase">${ev.phase === 'after_submit' ? '复盘补标' : '作答标'}</span>` : ''}
              <button type="button" class="q-ev-del" data-ev-del-q="${q.no}" data-ev-del-idx="${idx}" aria-label="移除该证据">✕</button>
            </span>`).join('')}</div>`
        : '';

      // Study-mode ONLY optional step-by-step hints (NEVER rendered in independent_test or after submit)
      const hintLevel = (!attempt && mode === 'study') ? Number(draft.hintsShown?.[q.no] || 0) : 0;
      let studyHintHtml = '';
      if (!attempt && mode === 'study' && hintLevel > 0) {
        const s1 = `提示 1/2：本题属于「${q.type}」，建议先聚焦原文第 [${q.evidencePara}] 段。`;
        const s2 = hintLevel >= 2 ? `提示 2/2：对照原文主干与选项同义替换，警惕偷换概念或过度推理干扰项。` : '';
        studyHintHtml = `<div class="q-hint-box"><div>💡 ${esc(s1)}</div>${s2 ? `<div>💡 ${esc(s2)}</div>` : ''}</div>`;
      }

      let reviewHtml = '';
      if (attempt && itemRec) {
        const errTagsHtml = SyncModel.ERROR_TAGS.map(tag => {
          const on = (itemRec.errorTags || []).includes(tag);
          return `<button type="button" class="err-tag ${on ? 'on' : ''}" data-err-q="${q.no}" data-err-tag="${esc(tag)}">${esc(tag)}</button>`;
        }).join('');
        const evPara = iq?.evidencePara || q.evidencePara;
        const evQuote = iq?.evidenceQuote || q.evidenceQuote;
        const expText = iq?.explanation || q.explanation;
        const trapText = iq?.trapNote || q.trapNote;
        const trapsHtml = Array.isArray(iq?.traps) && iq.traps.length
          ? `<div class="q-traps-list">${iq.traps.map(tr =>
              `<div class="q-trap-row"><span class="q-trap-type">${esc(tr.letter)} 项 · ${esc(tr.type)}</span><span>${esc(tr.reason)}</span></div>`
            ).join('')}</div>`
          : (trapText ? `<p class="q-trap">干扰项拆解：${esc(trapText)}</p>` : '');

        // Evaluate student evidence gently alongside official evidence
        const evEval = itemRec.evidenceMatch || evaluateUserEvidence(p, q, iq, evList);
        let evFeedbackHtml = '';
        if (evList.length) {
          const studentLocs = evList.map(e => e.sid || `P${e.paraNo}`).join('、');
          if (itemRec.correct && evEval.status === 'mismatch') {
            evFeedbackHtml = `<div class="q-ev-feedback warn">💡 <strong>选项对但证据有偏差（温和提醒）</strong>：你标记的证据为 ${esc(studentLocs)}，官方定位在第 [${evPara}] 段${iq?.evidenceSent ? `（${esc(iq.evidenceSent)}）` : ''}——建议回看下方官方证据句，确认解题逻辑而非靠直觉蒙对。</div>`;
          } else if (itemRec.correct && evEval.status === 'partial') {
            evFeedbackHtml = `<div class="q-ev-feedback">💡 <strong>选项正确 · 证据段方向一致</strong>：你标记了 ${esc(studentLocs)}，可对比官方关键句进一步精准锁定题眼。</div>`;
          } else if (evEval.status === 'matched') {
            evFeedbackHtml = `<div class="q-ev-feedback ok">✓ <strong>证据定位一致</strong>（${esc(evEval.reason)}）：已同时保留你的标记（${esc(studentLocs)}）与官方定位。</div>`;
          } else if (!itemRec.correct && evEval.status === 'partial') {
            evFeedbackHtml = `<div class="q-ev-feedback">🔎 证据段方向一致（${esc(studentLocs)}），重点核对官方关键句与同义替换。</div>`;
          } else {
            evFeedbackHtml = `<div class="q-ev-feedback warn">🔎 你标记的证据（${esc(studentLocs)}）与官方定位（第 [${evPara}] 段）存在偏差，先对照定位再看干扰项。</div>`;
          }
        }

        const traceParts = [];
        if (Number(itemRec.changeCount || 0) > 0 && itemRec.firstChosen >= 0 && itemRec.firstChosen < LETTERS.length) {
          traceParts.push(`首选 ${LETTERS[itemRec.firstChosen]} → 改选 ${itemRec.changeCount} 次 → 终选 ${chosen >= 0 ? LETTERS[chosen] : '未选'}`);
        }
        const traceHtml = traceParts.length ? `<div class="q-trace-meta">📝 ${esc(traceParts.join(' · '))}</div>` : '';

        reviewHtml = `<div class="q-review">
          <div class="q-verdict ${itemRec.correct ? 'ok' : 'bad'}">
            <span>${itemRec.correct ? '✓ 答对了' : `✕ 选了 ${chosen >= 0 ? LETTERS[chosen] : '未选'}，正解为 ${LETTERS[q.answer]}`}</span>
            <div class="pane-bar-group">
              ${iq?.evidenceSent ? `<button type="button" class="ghost-sm" data-locate-sent="${esc(iq.evidenceSent)}">🎯 精读定位 ${esc(iq.evidenceSent)}</button>` : ''}
              <button type="button" class="ghost-sm" data-locate-para="${evPara}">定位原文第 [${evPara}] 段</button>
            </div>
          </div>
          ${traceHtml}
          ${evFeedbackHtml}
          <p class="q-quote"><strong>官方证据：</strong>“${esc(evQuote)}”</p>
          ${iq?.paraphrase ? `<div class="q-paraphrase"><strong>🔁 同义替换：</strong>${esc(iq.paraphrase)}</div>` : ''}
          <p class="q-exp">${esc(expText)}</p>
          ${trapsHtml}
          ${(!itemRec.correct || itemRec.mark === 'hesitant') ? `<div>
            <div style="font-size:12px;color:var(--muted);margin-bottom:5px">标记错因 / 犹豫原因（选填，自动进入「错题本」与分析报告）：</div>
            <div class="err-tags">${errTagsHtml}</div>
            <input type="text" class="q-note-input" style="margin-top:8px" data-note-q="${q.no}" value="${esc(itemRec.note || '')}" placeholder="选填：一句话记下这道题的坑点…">
          </div>` : ''}
        </div>`;
      }

      return `<article class="q-card" id="q-card-${q.no}">
        <div class="q-head">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="q-no">Q${q.no}</span>
            ${q.examNo && q.examNo !== q.no ? `<span class="q-exam-no">真题 Q${q.examNo}</span>` : ''}
            ${attempt ? `<span class="q-type">${esc(q.type)}</span>` : ''}
          </div>
          <div class="conf-group">
            <button type="button" class="ev-pick-btn ${evidenceTargetQ === q.no ? 'active' : ''}" data-ev-pick-q="${q.no}">${evidenceTargetQ === q.no ? '完成标证据' : (evList.length ? `📌 证据 (${evList.length})` : '📌 标证据')}</button>
            ${!attempt && mode === 'study' ? `<button type="button" class="q-hint-btn" data-hint-q="${q.no}">💡 ${hintLevel === 0 ? '提示' : hintLevel === 1 ? '再提示' : '已提示'}</button>` : ''}
            <button type="button" class="conf-btn sure ${mark === 'sure' ? 'on' : ''}" data-mark-q="${q.no}" data-mark-val="sure" ${attempt ? 'disabled' : ''}>稳</button>
            <button type="button" class="conf-btn hesitant ${mark === 'hesitant' ? 'on' : ''}" data-mark-q="${q.no}" data-mark-val="hesitant" ${attempt ? 'disabled' : ''}>犹</button>
          </div>
        </div>
        <div class="q-stem">${esc(q.stem)}</div>
        <div class="q-opts">${optsHtml}</div>
        ${evChipsHtml}
        ${studyHintHtml}
        ${reviewHtml}
      </article>`;
    }).join('');

    const answeredCnt = Object.keys(draft.answers).length;
    const elapsedText = activeSet
      ? (activeSet.submitted ? `套卷总用时 ${Math.floor(activeSet.totalSec / 60)}分${activeSet.totalSec % 60}秒` : `剩 ${activeSet.timeLimitMin}:00`)
      : (attempt ? `用时 ${Math.floor(attempt.durationSec / 60)}分${attempt.durationSec % 60}秒` : '00:00');
    const qCnt = activeQueue().length;

    const nextSetBtn = activeSet && activeSet.activeIndex < activeSet.passageIds.length - 1
      ? `<button type="button" class="solid-btn" data-set-idx="${activeSet.activeIndex + 1}">下一篇 P${activeSet.activeIndex + 2} →</button>`
      : null;

    const attemptBadgeTxt = attempt
      ? `已交卷 · ${attempt.score}/${attempt.total}${attempt.attemptNo ? `（第 ${attempt.attemptNo} 次${attempt.isFirstSubmit ? '·首交' : '·首交已保留'}）` : ''}`
      : `答题区（${answeredCnt}/${p.questions.length}）`;

    const metaHint = attempt
      ? '点单词查义 · 拖选短语可收词或补标证据 · 上方可开译文与精读卡'
      : (evidenceTargetQ != null
        ? `证据句标记中（Q${evidenceTargetQ}）：点击句子绑定或取消`
        : (highlightMode
          ? '点击段落标亮，下方可记一句中文段意'
          : (mode === 'independent_test'
            ? '独立检测模式：交卷前禁用查词与解析；可随时点「📌 标证据」或拖选绑定原文证据（完全可选）'
            : '学习模式：可点非考点词快查、看分步提示并自动记录学习轨迹')));

    return `<div class="studio-shell">
      ${renderSetRibbon()}
      ${renderSopBar(p, attempt)}
      <div class="studio-wrap">
        <section class="pane-left ${highlightMode ? 'hl-mode' : ''} ${evidenceTargetQ != null ? 'ev-pick-mode' : ''}" data-tour="article">
          <div class="pane-bar">
            <div class="pane-bar-group">
              <button type="button" class="ghost-sm" data-view-jump="library">← 题库</button>
              <span class="tier tier-${p.difficulty}">${TIER_META[p.difficulty]?.name || p.difficulty}</span>
              ${canShowIntensive ? `<button type="button" class="intensive-toggle-btn ${intensiveActive ? 'active' : ''}" id="btn-toggle-intensive">${intensiveActive ? '📖 逐句精读模式（已开启）' : '📖 逐句精读模式（已解锁）'}</button>` : ''}
              ${attempt && !intensiveActive ? `<button type="button" class="ghost-sm ${showTranslations ? 'active' : ''}" id="btn-toggle-trans">${showTranslations ? '隐藏译文' : '逐段译文'}</button>` : ''}
              ${attempt && p.studyPack ? `<button type="button" class="ghost-sm ${showStudyPack ? 'active' : ''}" id="btn-toggle-study">${showStudyPack ? '收起精读卡' : '精读卡（长难句/替换）'}</button>` : ''}
            </div>
            <div class="pane-bar-group">
              <button type="button" class="ghost-sm ${!highlightMode ? 'active' : ''}" id="mode-lookup">${independentPre ? '阅读/标证据' : '点词/划短语'}</button>
              <button type="button" class="ghost-sm ${highlightMode ? 'active' : ''}" id="mode-hl">标亮/段意</button>
              <button type="button" class="ghost-sm" id="font-dec">A-</button>
              <button type="button" class="ghost-sm" id="font-inc">A+</button>
              <button type="button" class="ghost-sm" data-view-jump="vocab">管理生词 (${qCnt})</button>
            </div>
          </div>
          <div class="article-scroll">
            ${evPickBannerHtml}
            <h2 class="article-title">${esc(p.title)}</h2>
            <div class="article-meta">
              <span>${esc(p.sourceLabel)}</span>
              <span>约 ${p.wordCount || 360} 词</span>
              <span>建议 ${p.timeLimitMin} 分钟</span>
              <span>${esc(metaHint)}</span>
            </div>
            ${attempt && showStudyPack ? renderStudyPackHtml(p, collected) : ''}
            ${parasHtml}
            <div class="offline-honest-note">${esc(OFFLINE_HONEST_NOTE)}</div>
          </div>
        </section>

        <section class="pane-right" data-tour="questions">
          <div class="pane-bar">
            <div class="pane-bar-group">
              <strong style="font-size:14.5px">${attemptBadgeTxt}</strong>
            </div>
            <div class="pane-bar-group">
              <span class="timer-box" id="live-timer">${elapsedText}</span>
              ${attempt && !activeSet ? `<button type="button" class="ghost-sm" data-restart-passage="${esc(p.id)}">再刷一遍</button>` : ''}
            </div>
          </div>
          <div class="questions-scroll">${renderReadingPostGuide(p, attempt, collected)}${qsHtml}</div>
          <div class="submit-bar">
            <span style="font-size:12.5px;color:var(--muted)">${attempt ? '点「定位原文」标亮证据段，错题自动收入「错题本」' : (activeSet ? '全部篇目答完后点「整套交卷核对」（证据句完全可选）' : `建议 ${p.timeLimitMin} 分钟 · 标证据与「稳/犹」均可选，直接可交卷`)}</span>
            ${attempt
              ? (nextSetBtn || `<button type="button" class="solid-btn" data-view-jump="mistakes">去错题本复盘</button>`)
              : (activeSet ? (nextSetBtn || `<button type="button" class="solid-btn" id="btn-submit-passage">整套交卷核对</button>`) : `<button type="button" class="solid-btn" id="btn-submit-passage">交卷核对</button>`)}
          </div>
        </section>
      </div>
    </div>`;
  }

  // ---- VIEW 3: MISTAKES NOTEBOOK (Reading + CET-6 Listening) ----
  function renderMistakes() {
    const readAll = collectMistakeEntries();
    const listenAll = collectListeningMistakeEntries();
    const lockedIds = activeLockedPassageIds();
    const visibleReadAll = readAll.filter(x => !lockedIds.has(x.passage.id));
    const readActive = visibleReadAll.filter(x => !x.mastered).length;
    const listenActive = listenAll.filter(x => !x.mastered).length;
    const combinedAll = [...visibleReadAll, ...listenAll].sort((a, b) => Number(a.mastered) - Number(b.mastered) || b.ts - a.ts);

    const pool = mistakeSource === 'READING' ? visibleReadAll
      : mistakeSource === 'LISTENING' ? listenAll
      : combinedAll;

    const activeCnt = pool.filter(x => !x.mastered).length;
    const wrongCnt = pool.filter(x => !x.mastered && x.isWrong).length;
    const hesCnt = pool.filter(x => !x.mastered && !x.isWrong && x.isHesitant).length;
    const untaggedCnt = pool.filter(x => !x.mastered && !(x.item.errorTags || []).length).length;
    const masteredCnt = pool.filter(x => x.mastered).length;

    const filtered = pool.filter(x => {
      if (mistakeFilter === 'ACTIVE' && x.mastered) return false;
      if (mistakeFilter === 'WRONG' && (x.mastered || !x.isWrong)) return false;
      if (mistakeFilter === 'HESITANT' && (x.mastered || !x.isHesitant)) return false;
      if (mistakeFilter === 'UNTAGGED' && (x.mastered || (x.item.errorTags || []).length)) return false;
      if (mistakeFilter === 'MASTERED' && !x.mastered) return false;

      if (mistakeSource === 'READING') {
        if (mistakeTier !== 'ALL' && x.passage.difficulty !== mistakeTier) return false;
        if (mistakeType !== 'ALL' && x.question.type !== mistakeType) return false;
        if (mistakeTag !== 'ALL' && !(x.item.errorTags || []).includes(mistakeTag)) return false;
      } else if (mistakeSource === 'LISTENING') {
        if (mistakeListenSection !== 'ALL' && (x.attempt.section || '') !== mistakeListenSection) return false;
        if (mistakeListenTag !== 'ALL' && !(x.item.errorTags || []).includes(mistakeListenTag)) return false;
      } else {
        if (mistakeTag !== 'ALL' && !(x.item.errorTags || []).includes(mistakeTag)) return false;
      }
      return true;
    });

    // Category 2 hard render shield: ALWAYS show neutral shield cards for any locked unsubmitted passages
    // that have historical records, completely excluded from filter counts/matching so filters can NEVER leak info!
    const lockedWithHistory = [...lockedIds].filter(pid => attemptsFor(pid).length > 0);
    const shieldCardsHtml = mistakeSource === 'LISTENING' ? '' : lockedWithHistory.map(pid => {
      const p = passageById(pid);
      if (!p) return '';
      return `<article class="mistake-card spoiler-shield" data-shielded-pid="${esc(p.id)}">
        <div class="spoiler-shield-row">
          <div>
            <strong>🔒 防泄底已自动遮蔽：《${esc(p.title)}》</strong>
            <p style="margin-top:4px;font-size:13px;color:var(--text)">该篇正在作答中（尚未交卷），历史错题、答案、题型、原文定位、解析与笔记已全面屏蔽；交卷后自动恢复可见。</p>
          </div>
          <button type="button" class="solid-sm" data-view-jump="studio">返回继续作答</button>
        </div>
      </article>`;
    }).join('');

    const cardsHtml = shieldCardsHtml + filtered.map(entry => {
      if (entry.source === 'listening') {
        const { attempt, setObj, sec, secIdx, question: q, item, mastered, key } = entry;
        const secLabel = attempt.section || sec?.section || '六级听力';
        const titleTxt = attempt.title || (setObj && sec ? `${setObj.year} ${sec.title}` : attempt.sectionId);
        const optsHtml = q?.options?.length ? q.options.map(o => {
          let cls = 'q-opt';
          if (o.label === (q.answer || item.answer)) cls += ' correct';
          else if (o.label === item.chosen && item.chosen !== (q.answer || item.answer)) cls += ' wrong';
          return `<div class="${cls}"><span class="letter">${esc(o.label)}</span><span>${esc(o.text)}${o.zh ? `<small class="lt-opt-zh">${esc(o.zh)}</small>` : ''}</span></div>`;
        }).join('') : '';
        const errTagsHtml = LISTEN_TAGS.map(tag => {
          const on = (item.errorTags || []).includes(tag);
          return `<button type="button" class="err-tag ${on ? 'on' : ''}" data-ml-err-att="${esc(attempt.id)}" data-ml-err-q="${item.no}" data-ml-err-tag="${esc(tag)}">${esc(tag)}</button>`;
        }).join('');

        return `<article class="mistake-card ${mastered ? 'mastered' : ''}">
          <div class="mistake-top">
            <div class="mistake-src">
              <span class="tier tier-L2">🎧 六级听力</span>
              <span class="q-type">${esc(secLabel)}</span>
              <span class="origin-badge ${entry.isWrong ? 'err' : 'star'}">${entry.isWrong ? `错选 ${item.chosen || '未选'} → 正解 ${item.answer}` : `标犹做对（${item.answer}）`}</span>
              <span>${esc(titleTxt)} · Q${item.no}</span>
            </div>
            <div class="pane-bar-group">
              ${setObj && secIdx >= 0 ? `<button type="button" class="ghost-sm" data-jump-listen-sec="${esc(setObj.id)}:${secIdx}">🎧 跳回该段精听复听</button>` : ''}
              <button type="button" class="${mastered ? 'ghost-sm' : 'ok-sm'}" data-toggle-mastered="${esc(key)}">${mastered ? '撤回待复盘' : '✓ 标为已吃透'}</button>
            </div>
          </div>
          ${q?.prompt ? `<div class="q-stem">${esc(q.prompt)}</div>` : ''}
          ${optsHtml ? `<div class="q-opts">${optsHtml}</div>` : ''}
          ${q?.evidence ? `<p class="q-quote">【原文定位】${esc(q.evidence)}</p>` : ''}
          ${q?.explanation ? `<p class="q-exp">${esc(q.explanation).replace(/\n/g, '<br>')}</p>` : ''}
          <div>
            <div class="err-tags">${errTagsHtml}</div>
            <input type="text" class="q-note-input" style="margin-top:8px" data-ml-note-att="${esc(attempt.id)}" data-ml-note-q="${item.no}" value="${esc(item.note || '')}" placeholder="写一句听力避坑笔记（连读词 / 同义替换 / 陷阱词）…">
          </div>
        </article>`;
      }

      const { passage: p, question: q, item, attempt, mastered, key } = entry;
      if (lockedIds.has(p.id)) return '';
      const optsHtml = q.options.map((opt, idx) => {
        let cls = 'q-opt';
        if (idx === q.answer) cls += ' correct';
        else if (idx === item.chosen && item.chosen !== q.answer) cls += ' wrong';
        return `<div class="${cls}"><span class="letter">${LETTERS[idx]}</span><span>${esc(opt)}</span></div>`;
      }).join('');
      const errTagsHtml = SyncModel.ERROR_TAGS.map(tag => {
        const on = (item.errorTags || []).includes(tag);
        return `<button type="button" class="err-tag ${on ? 'on' : ''}" data-m-err-att="${esc(attempt.id)}" data-m-err-q="${q.no}" data-m-err-tag="${esc(tag)}">${esc(tag)}</button>`;
      }).join('');

      return `<article class="mistake-card ${mastered ? 'mastered' : ''}">
        <div class="mistake-top">
          <div class="mistake-src">
            <span class="tier tier-${p.difficulty}">${TIER_META[p.difficulty]?.name || p.difficulty}</span>
            <span class="origin-badge ${entry.isWrong ? 'err' : 'star'}">${entry.isWrong ? `错选 ${item.chosen >= 0 ? LETTERS[item.chosen] : '未选'} → 正解 ${LETTERS[q.answer]}` : `标犹做对（${LETTERS[q.answer]}）`}</span>
            <span class="q-type">${esc(q.type)}</span>
            <span>${esc(p.title)} · Q${q.no}</span>
          </div>
          <div class="pane-bar-group">
            <button type="button" class="ghost-sm" data-jump-evidence="${esc(p.id)}:${q.evidencePara}">去原文第 [${q.evidencePara}] 段复看</button>
            <button type="button" class="${mastered ? 'ghost-sm' : 'ok-sm'}" data-toggle-mastered="${esc(key)}">${mastered ? '撤回待复盘' : '✓ 标为已吃透'}</button>
          </div>
        </div>
        <div class="q-stem">${esc(q.stem)}</div>
        <div class="q-opts">${optsHtml}</div>
        <p class="q-quote">“${esc(q.evidenceQuote)}”</p>
        <p class="q-exp">${esc(q.explanation)}</p>
        ${q.trapNote ? `<p class="q-trap">干扰项拆解：${esc(q.trapNote)}</p>` : ''}
        <div>
          <div class="err-tags">${errTagsHtml}</div>
          <input type="text" class="q-note-input" style="margin-top:8px" data-m-note-att="${esc(attempt.id)}" data-m-note-q="${q.no}" value="${esc(item.note || '')}" placeholder="写一句考前提醒自己的避坑要点…">
        </div>
      </article>`;
    }).join('');

    const combinedTags = [...new Set([...SyncModel.ERROR_TAGS, ...LISTEN_TAGS])];
    const subFiltersHtml = mistakeSource === 'LISTENING'
      ? `<select id="m-lsec" class="filter-select">
          <option value="ALL">全部听力题段</option>
          ${['Section A', 'Section B', 'Section C'].map(sec => `<option value="${sec}" ${mistakeListenSection === sec ? 'selected' : ''}>${sec}</option>`).join('')}
        </select>
        <select id="m-ltag" class="filter-select">
          <option value="ALL">全部听力错因</option>
          ${LISTEN_TAGS.map(tg => `<option value="${tg}" ${mistakeListenTag === tg ? 'selected' : ''}>${tg}</option>`).join('')}
        </select>`
      : mistakeSource === 'READING'
        ? `<select id="m-tier" class="filter-select">
            <option value="ALL">全部难度</option>
            ${['L1', 'L2', 'L3', 'L4'].map(t => `<option value="${t}" ${mistakeTier === t ? 'selected' : ''}>${TIER_META[t].name}</option>`).join('')}
          </select>
          <select id="m-type" class="filter-select">
            <option value="ALL">全部题型</option>
            ${SyncModel.QUESTION_TYPES.map(tp => `<option value="${tp}" ${mistakeType === tp ? 'selected' : ''}>${tp}</option>`).join('')}
          </select>
          <select id="m-tag" class="filter-select">
            <option value="ALL">全部阅读错因</option>
            ${SyncModel.ERROR_TAGS.map(tg => `<option value="${tg}" ${mistakeTag === tg ? 'selected' : ''}>${tg}</option>`).join('')}
          </select>`
        : `<select id="m-tag" class="filter-select">
            <option value="ALL">全部错因（阅读+听力）</option>
            ${combinedTags.map(tg => `<option value="${tg}" ${mistakeTag === tg ? 'selected' : ''}>${tg}</option>`).join('')}
          </select>`;

    return `<div class="scroll-view">
      <section class="lib-hero">
        <div>
          <h2>阅读 × 六级听力错题本与犹豫题复盘（待复盘 ${readActive + listenActive} 题）</h2>
          <p>阅读待复盘 <strong>${readActive}</strong> 题 · 听力待复盘 <strong>${listenActive}</strong> 题 · 当前视图含做错 <strong>${wrongCnt}</strong> 题 / 标犹蒙对 <strong>${hesCnt}</strong> 题 / 未标错因 <strong>${untaggedCnt}</strong> 题 / 已吃透 <strong>${masteredCnt}</strong> 题</p>
        </div>
        <div class="btn-row" style="margin:0;align-items:center">
          <div class="mode-seg">
            <button type="button" class="${mistakeSource === 'ALL' ? 'on' : ''}" data-m-source="ALL">全部 (${combinedAll.length})</button>
            <button type="button" class="${mistakeSource === 'READING' ? 'on' : ''}" data-m-source="READING">📖 阅读 (${visibleReadAll.length})</button>
            <button type="button" class="${mistakeSource === 'LISTENING' ? 'on' : ''}" data-m-source="LISTENING">🎧 六级听力 (${listenAll.length})</button>
          </div>
          <button type="button" class="solid-sm" id="btn-mistakes-live-coach">📝 考研图文实战陪练</button>
          <button type="button" class="ghost-sm" data-view-jump="analytics">查看错因统计报告</button>
        </div>
      </section>

      <div class="lib-controls">
        <div class="chip-group">
          ${[
            ['ACTIVE', `待复盘 (${activeCnt})`],
            ['WRONG', `仅错题 (${wrongCnt})`],
            ['HESITANT', `含犹豫 (${pool.filter(x => !x.mastered && x.isHesitant).length})`],
            ['UNTAGGED', `未标错因 (${untaggedCnt})`],
            ['MASTERED', `已吃透 (${masteredCnt})`],
            ['ALL', `全部 (${pool.length})`],
          ].map(([k, lbl]) => `<button type="button" class="filter-chip ${mistakeFilter === k ? 'active' : ''}" data-m-filter="${k}">${lbl}</button>`).join('')}
        </div>
        <div class="chip-group">${subFiltersHtml}</div>
      </div>

      <div class="mistake-list">
        ${cardsHtml || '<div class="ana-card" style="text-align:center;color:var(--muted)">当前筛选下没有错题记录。完成阅读或六级听力交卷后，所有做错的题和标「犹/拿不准」的题会自动汇总到这里。</div>'}
      </div>
    </div>`;
  }

  // ---- VIEW 4: VOCAB QUEUE MANAGER ----
  function renderVocabRows() {
    const queue = activeQueue();
    const qLow = vocabSearch.trim().toLowerCase();
    const filtered = queue.filter(item => {
      if (vocabFilter === 'PENDING' && item.consumedOnPhone) return false;
      if (vocabFilter === 'SYNCED' && !item.consumedOnPhone) return false;
      if (vocabFilter === 'WRITING' && !item.writingTag) return false;
      const shielded = isWordShieldedByLockedPassages(item.word, item.passageId);
      if (qLow) {
        // Category 2 guard: when shielded by an unsubmitted passage, NEVER allow search to match hidden gloss or sentence!
        const hay = shielded
          ? `${item.passageId || ''}`.toLowerCase()
          : `${item.word} ${item.gloss || ''} ${item.sentence || ''} ${item.passageId || ''}`.toLowerCase();
        if (!hay.includes(qLow)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      return '<div class="ana-card" style="text-align:center;color:var(--muted)">生词队列为空或没有匹配项。在「正在精读」里点文章中的任意英文词，或在精读卡里点「+ 收词」即可加入。</div>';
    }

    return filtered.map(item => {
      const k = SyncModel.normWord(item.word);
      const srcPassage = passageById(item.passageId);
      const srcName = srcPassage ? srcPassage.title : (item.passageId || '手动添加');
      if (isWordShieldedByLockedPassages(item.word, item.passageId)) {
        return `<article class="vocab-row spoiler-shield" data-shielded-vocab="1">
          <div class="vocab-word-col">
            <b>🔒 已屏蔽词条</b>
            <div class="v-tags"><span class="origin-badge star">作答防泄底</span></div>
          </div>
          <div class="vocab-mid-col">
            <div class="v-gloss">该词条关联当前未交卷篇目或词义题目标词，交卷后自动恢复显示释义与原句。</div>
            <div class="v-meta">来源：${esc(srcName)}</div>
          </div>
          <div class="vocab-act-col">
            <button type="button" class="solid-sm" data-view-jump="studio">返回继续作答</button>
          </div>
        </article>`;
      }
      const card = state.vocab.cards?.[item.id || `w:${k}`];
      const phoneState = card
        ? (card.phase === 'known' ? '手机熟词' : card.lapses > 0 ? `手机忘过 ${card.lapses} 次` : `手机间隔 ${card.ivl || 1} 天`)
        : (item.consumedOnPhone ? '已入手机队列' : '待同步至手机');
      return `<article class="vocab-row">
        <div class="vocab-word-col">
          <b lang="en">${esc(item.word)}</b>
          <div class="v-tags">
            <span class="origin-badge ${item.consumedOnPhone ? 'official' : ''}">${phoneState}</span>
            ${item.writingTag ? '<span class="origin-badge star">★ 写作语料</span>' : ''}
          </div>
        </div>
        <div class="vocab-mid-col">
          <div class="v-gloss">${esc(item.gloss || '（未填释义）')}</div>
          ${Array.isArray(item.collectedSenses) && item.collectedSenses.filter(s => s && !s.archived).length ? `<div class="v-senses">${item.collectedSenses.filter(s => s && !s.archived).slice(0, 4).map(s => `<span class="v-sense-chip" title="${esc(s.contextLocation || s.sourceWord || '')}">${s.pos ? `<em>${esc(s.pos)}</em> ` : ''}${esc(s.targetSense)}${s.contextLocation ? ` · ${esc(s.contextLocation)}` : ''}</span>`).join('')}</div>` : ''}
          ${item.sentence ? `<div class="v-sent">“${esc(item.sentence)}”</div>` : ''}
          <div class="v-meta">来源：${esc(srcName)} · ${item.collectedAt ? new Date(item.collectedAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}</div>
        </div>
        <div class="vocab-act-col">
          <button type="button" class="ghost-sm" data-v-speak="${esc(item.word)}">🔊 听音</button>
          <button type="button" class="ghost-sm ${item.writingTag ? 'active' : ''}" data-v-star="${esc(k)}">${item.writingTag ? '★ 已标写作' : '☆ 写作'}</button>
          <button type="button" class="ghost-sm" data-v-toggle-sync="${esc(k)}" title="重置后下次同步会重新推入手机待补学队列">${item.consumedOnPhone ? '重推手机' : '标已入队'}</button>
          <button type="button" class="ghost-sm" data-v-edit="${esc(k)}">编辑</button>
          <button type="button" class="danger-sm" data-v-del="${esc(k)}">删除</button>
        </div>
      </article>`;
    }).join('');
  }

  function renderVocabManager() {
    const queue = activeQueue();
    const pendingCnt = queue.filter(x => !x.consumedOnPhone).length;
    const syncedCnt = queue.filter(x => x.consumedOnPhone).length;
    const writingCnt = queue.filter(x => x.writingTag).length;

    return `<div class="scroll-view">
      <section class="lib-hero">
        <div>
          <h2>生词队列与写作语料管理（共 ${queue.length} 条）</h2>
          <p>待同步入手机 <strong>${pendingCnt}</strong> 条 · 手机已入队 <strong>${syncedCnt}</strong> 条 · ★ 写作语料 <strong>${writingCnt}</strong> 条。这里删改后点右上角「GitHub 同步」即可同步到 OPPO 手机。</p>
        </div>
        <div class="btn-row" style="margin:0">
          <button type="button" class="solid-sm" id="btn-vocab-live-coach">📝 考研图文实战陪练</button>
          <button type="button" class="ghost-sm" id="btn-vocab-add">+ 手动添加生词 / 短句</button>
          <button type="button" class="ghost-sm" id="btn-vocab-copy-csv">复制全部（可直贴手机导入）</button>
          ${syncedCnt ? '<button type="button" class="ghost-sm" id="btn-vocab-clear-synced">清理已入队项</button>' : ''}
        </div>
      </section>

      <div class="lib-controls">
        <div class="chip-group">
          ${[['ALL', `全部 (${queue.length})`], ['PENDING', `待同步手机 (${pendingCnt})`], ['SYNCED', `手机已入队 (${syncedCnt})`], ['WRITING', `★ 写作语料 (${writingCnt})`]].map(([k, lbl]) =>
            `<button type="button" class="filter-chip ${vocabFilter === k ? 'active' : ''}" data-v-filter="${k}">${lbl}</button>`).join('')}
        </div>
        <input type="search" id="vocab-search" class="search-input" value="${esc(vocabSearch)}" placeholder="搜索单词、释义或出处…">
      </div>

      <div id="vocab-list" class="vocab-list">${renderVocabRows()}</div>
    </div>`;
  }

  // ---- VIEW 5: ANALYTICS & SYNC ----
  function scopedReadingAttempts(scope = analyticsScope) {
    const list = Array.isArray(state.reading.attempts) ? state.reading.attempts : [];
    if (scope !== 'LATEST') return list;
    const seen = new Set();
    const out = [];
    for (const att of list) {
      if (!att || !att.passageId || seen.has(att.passageId)) continue;
      seen.add(att.passageId);
      out.push(att);
    }
    return out;
  }

  function scopedListeningAttempts(scope = analyticsScope) {
    const list = Array.isArray(state.listening.attempts) ? state.listening.attempts : [];
    if (scope !== 'LATEST') return list;
    const seen = new Set();
    const out = [];
    for (const att of list) {
      if (!att || !att.sectionId || seen.has(att.sectionId)) continue;
      seen.add(att.sectionId);
      out.push(att);
    }
    return out;
  }

  function renderAnalytics() {
    const sum = SyncModel.readingSummary(scopedReadingAttempts(), state.vocab.cards, state.vocab.collectedQueue, { suspectedDuplicates: state.suspectedDuplicates });
    const listenSum = computeListeningSummary(scopedListeningAttempts());
    const activeListenMistakes = collectListeningMistakeEntries().filter(x => !x.mastered).length;
    const track = SyncModel.EXAM_TRACKS[state.profile.examTrack] || SyncModel.EXAM_TRACKS.kaoyan1;
    const dl = SyncModel.daysUntil(state.profile.examDate);
    const phoneCards = Object.values(state.vocab.cards || {});
    const phoneLearned = phoneCards.filter(c => c.grade != null).length;
    const phoneDue = phoneCards.filter(c => c.phase !== 'queued' && c.due <= Date.now()).length;
    const unsynced = hasUnsyncedChanges();

    const tierBars = ['L1', 'L2', 'L3', 'L4'].map(t => {
      const row = sum.byDifficulty[t];
      const pct = row && row.total ? Math.round((row.correct / row.total) * 100) : 0;
      const meta = row ? `${pct}%（${row.correct}/${row.total} · ${row.passages}篇）` : '暂未作答';
      return `<div><div class="bar-item-head"><span>${TIER_META[t].name}</span><span>${meta}</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div></div>`;
    }).join('');

    const typeEntries = Object.entries(sum.byType).sort((a, b) => (a[1].correct / a[1].total) - (b[1].correct / b[1].total));
    const typeBars = typeEntries.length ? typeEntries.map(([tp, row]) => {
      const pct = Math.round((row.correct / row.total) * 100);
      return `<div><div class="bar-item-head"><span>${esc(tp)}</span><span>${pct}%（${row.correct}/${row.total}）</span></div>
        <div class="bar-track"><div class="bar-fill ${pct < 60 ? 'red' : ''}" style="width:${pct}%"></div></div></div>`;
    }).join('') : '<p style="font-size:13.5px;color:var(--muted)">做完第一篇阅读后，这里会自动统计六大题型的薄弱排序。</p>';

    const errEntries = Object.entries(sum.byErrorTag).sort((a, b) => b[1] - a[1]);
    const errTotal = errEntries.reduce((s, [, v]) => s + v, 0) || 1;
    const errBars = errEntries.length ? errEntries.map(([tag, cnt]) => {
      const pct = Math.round((cnt / errTotal) * 100);
      return `<div><div class="bar-item-head"><span>${esc(tag)}</span><span>${cnt} 次（${pct}%）</span></div>
        <div class="bar-track"><div class="bar-fill red" style="width:${pct}%"></div></div></div>`;
    }).join('') : '<p style="font-size:13.5px;color:var(--muted)">交卷后在阅读错题/犹豫题上点一下错因标签，这里会自动归因。</p>';

    const listenSecMeta = [
      ['Section A', 'Section A 长对话（7.1分/题）'],
      ['Section B', 'Section B 听力短文（7.1分/题）'],
      ['Section C', 'Section C 学术讲座（14.2分/题）'],
    ];
    const listenSecBars = listenSecMeta.map(([secKey, label]) => {
      const row = listenSum.bySection[secKey];
      const pct = row && row.total ? Math.round((row.correct / row.total) * 100) : 0;
      const meta = row && row.total ? `${pct}%（${row.correct}/${row.total} · ${row.attempts}段次）` : '暂未作答';
      return `<div><div class="bar-item-head"><span>${label}</span><span>${meta}</span></div>
        <div class="bar-track"><div class="bar-fill ${row && row.total && pct < 60 ? 'red' : ''}" style="width:${pct}%"></div></div></div>`;
    }).join('');

    const lErrTotal = listenSum.topMistakeTags.reduce((s, x) => s + x.count, 0) || 1;
    const listenErrBars = listenSum.topMistakeTags.length ? listenSum.topMistakeTags.map(({ tag, count }) => {
      const pct = Math.round((count / lErrTotal) * 100);
      return `<div><div class="bar-item-head"><span>${esc(tag)}</span><span>${count} 次（${pct}%）</span></div>
        <div class="bar-track"><div class="bar-fill red" style="width:${pct}%"></div></div></div>`;
    }).join('') : '<p style="font-size:13.5px;color:var(--muted)">听力交卷后在错题/拿不准题上点选 5 类听觉错因（如连读吞音、同义替换、原词陷阱），这里会自动排序。</p>';

    const anaDlText = dl == null ? '' : (dl > 0 ? `距 ${esc(track.label)} 约 ${dl} 天` : (dl === 0 ? `${esc(track.label)} 今日开考` : `${esc(track.label)} 已过考期（${esc(state.profile.examDate)}）`));
    const showKaoyanSwitch = state.profile.examTrack === 'cet6' || (dl != null && dl < 0);

    return `<div class="scroll-view">
      <div class="ana-grid">
        <section class="ana-card hero">
          <h3>备考档位与核心仪表盘 <small>${anaDlText}</small></h3>
          ${showKaoyanSwitch ? `<div class="lc-brief-banner" id="ana-kaoyan-switch-banner" style="margin-bottom:12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px"><span>🎯 六级已结束，建议切入 <strong>2028 考研英语一（2027-12-18）</strong>主线</span><button type="button" class="solid-sm" id="btn-ana-switch-kaoyan1">一键切考研英一</button></div>` : ''}
          <div class="form-grid" style="grid-template-columns:1fr 1fr;margin-bottom:14px">
            <div class="field-row">
              <label for="ana-track">分析目标档位（随时可切）</label>
              <select id="ana-track">${Object.values(SyncModel.EXAM_TRACKS).map(t => `<option value="${t.id}" ${t.id === state.profile.examTrack ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select>
            </div>
            <div class="field-row">
              <label for="ana-date">目标考试日期</label>
              <input type="date" id="ana-date" value="${esc(state.profile.examDate)}">
            </div>
          </div>
          <div class="ana-scope-row">
            <div class="mode-seg">
              <button type="button" class="${analyticsScope === 'ALL' ? 'on' : ''}" data-ana-scope="ALL">全部历次</button>
              <button type="button" class="${analyticsScope === 'LATEST' ? 'on' : ''}" data-ana-scope="LATEST">仅看最新一刷</button>
            </div>
            <span class="ana-scope-note">${analyticsScope === 'LATEST' ? '每篇/每段仅计最新成绩，二刷进步立即可见' : '累计全部历史作答记录'}</span>
          </div>
          <div class="kpi-row">
            <div class="kpi-box"><b>${sum.passagesDone}</b><span>${analyticsScope === 'LATEST' ? '已精读篇数' : '累计阅读篇次'}</span></div>
            <div class="kpi-box"><b>${sum.accuracy != null ? Math.round(sum.accuracy * 100) + '%' : '—'}</b><span>阅读正确率</span></div>
            <div class="kpi-box"><b>${listenSum.accuracy != null ? Math.round(listenSum.accuracy * 100) + '%' : '—'}</b><span>听力正确率</span></div>
            <div class="kpi-box"><b>${phoneLearned}</b><span>手机已背词</span></div>
          </div>
          <p style="font-size:13px;color:var(--muted);margin-top:12px">当前档位诊断重点：${esc(track.focus)}${phoneDue ? ` · 手机当前到期 ${phoneDue} 词` : ''}</p>
        </section>

        <section class="ana-card">
          <h3>GitHub 私有库跨端同步 <small>${ghConfig.lastSyncAt ? `上次：${new Date(ghConfig.lastSyncAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '尚未同步'}</small></h3>
          <div class="form-grid">
            <div class="field-row"><label for="gh-repo">私有仓库（用户名/仓库名）</label><input id="gh-repo" value="${esc(ghConfig.repo || DEFAULT_GH_REPO)}" placeholder="newhack-cpu/study-sync"></div>
            <div class="field-row"><label for="gh-path">同步文件路径</label><input id="gh-path" value="${esc(ghConfig.path)}" placeholder="sync/study-state.json"></div>
            <div class="field-row"><label for="gh-token">Fine-grained PAT（仅授单仓 Contents 读写）</label><input id="gh-token" type="password" value="${esc(ghConfig.token)}" placeholder="github_pat_..."></div>
          </div>
          <div class="btn-row">
            <button type="button" class="solid-sm" id="btn-gh-save-sync" ${syncing ? 'disabled' : ''}>${syncing ? '正在同步…' : '保存并双向同步'}</button>
            <button type="button" class="ghost-sm" id="btn-export-local">导出本地备份 JSON</button>
            <button type="button" class="ghost-sm" id="btn-import-local">导入合并 JSON</button>
          </div>
          ${syncAuthErrorMsg ? `<p class="sync-auth-alert" id="sync-auth-alert">⚠️ ${esc(syncAuthErrorMsg)}</p>` : ''}
          ${syncLastErrorMsg && syncLastErrorMsg !== syncAuthErrorMsg ? `<p class="sync-auth-alert" id="sync-error-alert">⚠️ ${esc(syncLastErrorMsg)}</p>` : ''}
          <p class="sync-auto-hint ${unsynced ? 'dirty' : ''}">
            ${unsynced ? '● 检测到本地未同步改动（配置好 Token 且联网时，交卷/收词后约 5.5 秒自动静默推送）。' : '✓ 已启用安全自动同步：打开页面自动静默拉取，交卷或收词后 5.5 秒防抖自动推送。'}
          </p>
          <div class="offline-honest-note" style="margin-top:10px">${esc(OFFLINE_HONEST_NOTE)}</div>
        </section>
      </div>

      ${(() => {
        const apkVer = String(apkMeta.versionName || DEFAULT_APK_META.versionName).replace(/^v/i, '');
        const apkSize = formatApkSize(apkMeta.sizeBytes);
        const apkBadge = apkSize ? `v${apkVer} · ${apkSize}` : `v${apkVer}`;
        const apkHref = getApkDownloadHref();
        const apkFile = getApkDownloadFilename();
        const apkNotes = String(apkMeta.notes || DEFAULT_APK_META.notes).trim();
        const apkHint = isFileProtocol()
          ? '当前为离线单文件模式，点击将跳转在线直下通道；覆盖安装保留原有背词记录。'
          : '覆盖安装保留原有背词记录 · 兼容 Android 手机与华为鸿蒙平板 · App 内亦支持一键检查更新。';

        const snVer = String(studyNoteMeta.versionName || DEFAULT_STUDYNOTE_META.versionName).replace(/^v/i, '');
        const snSize = formatApkSize(studyNoteMeta.sizeBytes);
        const snBadge = snSize ? `v${snVer} · ${snSize}` : `v${snVer}`;
        const snHref = getStudyNoteDownloadHref();
        const snFile = getStudyNoteDownloadFilename();
        const snNotes = String(studyNoteMeta.notes || DEFAULT_STUDYNOTE_META.notes).trim();
        const snHint = isFileProtocol()
          ? '当前为离线单文件模式，点击将跳转在线直下通道；独立包名与词卡 App 零冲突共存。'
          : '独立包名（com.darks.study.studynote）与词卡 App 共存零冲突 · 内置 OTA 一键更新。';

        return `<div class="ana-grid apk-dual-grid">
          <section class="ana-card hero apk-ana-card" id="ana-apk-card">
            <div class="apk-ana-info">
              <h3>📲 手机 / 平板词卡 APK 直装 <span class="apk-ver-pill" id="ana-apk-badge">${esc(apkBadge)}</span></h3>
              <p class="apk-ana-notes" id="ana-apk-notes">${esc(apkNotes)}</p>
              <p class="apk-ana-hint" id="ana-apk-hint">${esc(apkHint)}</p>
            </div>
            <div class="apk-ana-actions">
              <button type="button" class="ghost-sm" id="btn-ana-return-vocab">📘 直接返回背单词</button>
              <a class="apk-dl-btn primary" id="btn-ana-apk-dl" href="${esc(apkHref)}" download="${esc(apkFile)}" rel="noopener">📲 下载最新词卡 APK（v${esc(apkVer)} · 手机/平板直装）</a>
            </div>
          </section>

          <section class="ana-card hero apk-ana-card studynote-ana-card" id="ana-studynote-card">
            <div class="apk-ana-info">
              <h3>✍️ StudyNote 全科考研本 <span class="apk-ver-pill amber-pill" id="ana-studynote-badge">${esc(snBadge)}</span></h3>
              <p class="apk-ana-notes" id="ana-studynote-notes">${esc(snNotes)}</p>
              <p class="apk-ana-hint" id="ana-studynote-hint">${esc(snHint)}</p>
            </div>
            <div class="apk-ana-actions">
              <button type="button" class="ghost-sm" id="btn-ana-open-studynote">✍️ 打开 StudyNote</button>
              <a class="apk-dl-btn primary studynote-primary" id="btn-ana-studynote-dl" href="${esc(snHref)}" download="${esc(snFile)}" rel="noopener">✍️ 下载 StudyNote v${esc(snVer)}（全科考研手写本 · 5科分区 + 5套矢量模板 + 末尾加页）</a>
            </div>
          </section>
        </div>`;
      })()}

      <div class="ana-grid">
        <section class="ana-card hero">
          <h3>🎧 六级听力精听总览 <small>${listenSum.setsTouched}/${listenSum.totalSets} 套已练 · ${listenSum.setsCompleted} 套全完</small></h3>
          <div class="kpi-row">
            <div class="kpi-box"><b>${listenSum.uniqueSectionsDone}/${listenSum.totalBankSections || 35}</b><span>已练听力段</span></div>
            <div class="kpi-box"><b>${listenSum.totalQuestions}</b><span>累计听答题</span></div>
            <div class="kpi-box"><b>${listenSum.accuracy != null ? Math.round(listenSum.accuracy * 100) + '%' : '—'}</b><span>听力正确率</span></div>
            <div class="kpi-box"><b>${listenSum.attemptsCount}</b><span>提交段次</span></div>
          </div>
          <div class="btn-row" style="margin-top:12px">
            <button type="button" class="solid-sm" data-view-jump="listening">进入六级听力精听台</button>
            <button type="button" class="ghost-sm" data-jump-listen-mistakes="1">复盘听力错题 (${activeListenMistakes})</button>
          </div>
        </section>

        <section class="ana-card">
          <h3>🎧 听力分题段正确率 <small>Section C 每题双倍权重</small></h3>
          <div class="bar-list">${listenSecBars}</div>
        </section>

        <section class="ana-card">
          <h3>🎧 听力高频错因归因 <small>拿不准 ${listenSum.hesitantTotal} 题（错 ${listenSum.hesitantWrong}）</small></h3>
          <div class="bar-list">${listenErrBars}</div>
        </section>
      </div>

      <div class="ana-grid">
        <section class="ana-card">
          <h3>阅读分难度梯队掌握度 <small>L1 四级 → L4 拔高</small></h3>
          <div class="bar-list">${tierBars}</div>
        </section>
        <section class="ana-card">
          <h3>阅读题型薄弱排序 <small>从最弱到最强</small></h3>
          <div class="bar-list">${typeBars}</div>
        </section>
        <section class="ana-card">
          <h3>阅读高频错因归因 <small>犹而不决 ${sum.hesitantTotal} 题（错 ${sum.hesitantWrong}）</small></h3>
          <div class="bar-list">${errBars}</div>
        </section>
      </div>

      <div class="ana-grid">
        <section class="ana-card">
          <h3>平板 × 手机词汇联动 <small>共 ${sum.vocabBridge.collectedTotal} 条生词</small></h3>
          <p style="font-size:13.5px;color:var(--text)">
            阅读与听力中收藏的生词里：手机端未背过 <strong>${sum.vocabBridge.collectedUnseen}</strong> 个 · 背过但曾忘过 <strong>${sum.vocabBridge.collectedLapsed}</strong> 个 · 手机已学 <strong>${sum.vocabBridge.collectedAlreadyLearned}</strong> 个。
          </p>
          <div class="btn-row" style="margin-top:12px">
            <button type="button" class="solid-sm" id="btn-ana-live-coach">📝 考研图文实战陪练</button>
            <button type="button" class="ghost-sm" data-view-jump="vocab">去管理生词队列 (${sum.vocabBridge.collectedTotal})</button>
          </div>
        </section>

        <section class="ana-card">
          <h3>AI 私人备考分析官 <small>DeepSeek 直连或零费用复制数据包</small></h3>
          <div class="form-grid" style="grid-template-columns:1fr 140px">
            <div class="field-row"><label for="ai-key">DeepSeek API Key（选填，仅存本机浏览器）</label><input id="ai-key" type="password" value="${esc(aiConfig.key)}" placeholder="sk-..."></div>
            <div class="field-row"><label for="ai-model">模型</label><select id="ai-model"><option value="deepseek-flash" ${aiConfig.model === 'deepseek-flash' ? 'selected' : ''}>Flash（快省）</option><option value="deepseek-v4-pro" ${aiConfig.model === 'deepseek-v4-pro' ? 'selected' : ''}>Pro（深度）</option></select></div>
          </div>
          <div class="btn-row">
            <button type="button" class="solid-sm" id="btn-run-ai" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '正在诊断…' : '生成分档深度诊断'}</button>
            <button type="button" class="ghost-sm" id="btn-copy-pack" ${activeLockedPassageIds().size ? 'disabled title="当前有未交卷篇目，交卷后可复制诊断包"' : ''}>一键复制诊断包（含听力+阅读+词汇）</button>
          </div>
          ${state.lastAiReport ? (activeLockedPassageIds().size ? '<div class="ai-box spoiler-shield">🔒 当前有篇目正在检测作答中，为防泄底已暂时遮蔽历史 AI 诊断报告，交卷后自动恢复显示。</div>' : `<div class="ai-box">${esc(state.lastAiReport)}</div>`) : ''}
        </section>
      </div>
    </div>`;
  }

  function buildDiagnosticPayload() {
    const track = SyncModel.EXAM_TRACKS[state.profile.examTrack] || SyncModel.EXAM_TRACKS.kaoyan1;
    const sum = SyncModel.readingSummary(scopedReadingAttempts(), state.vocab.cards, state.vocab.collectedQueue, { suspectedDuplicates: state.suspectedDuplicates });
    const listenSum = computeListeningSummary(scopedListeningAttempts());
    const phoneCards = Object.values(state.vocab.cards || {});
    return {
      examProfile: { ...track, examDate: state.profile.examDate, daysLeft: SyncModel.daysUntil(state.profile.examDate) },
      analyticsScope,
      readingSummary: sum,
      listeningSummary: listenSum,
      vocabOverview: {
        syncedPhoneLearned: phoneCards.filter(c => c.grade != null).length,
        syncedPhoneMature: phoneCards.filter(c => c.grade != null && c.ivl >= 21).length,
        syncedPhoneDueNow: phoneCards.filter(c => c.phase !== 'queued' && c.due <= Date.now()).length,
        collectedFromReading: activeQueue().slice(0, 20).map(x => ({ word: x.word, gloss: x.gloss, writingTag: x.writingTag })),
      },
    };
  }

  async function runAiDiagnosis() {
    aiConfig.key = (document.getElementById('ai-key')?.value || '').trim();
    aiConfig.model = document.getElementById('ai-model')?.value || 'deepseek-flash';
    saveAi();
    if (!aiConfig.key) { toast('未填 DeepSeek Key，可直接点「一键复制诊断包」发给 AI 分析'); return; }
    aiBusy = true;
    renderKeepScroll();
    try {
      const payload = buildDiagnosticPayload();
      const res = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.key}` },
        body: JSON.stringify({
          model: aiConfig.model,
          thinking: { type: 'disabled' },
          max_tokens: 1200,
          messages: [
            {
              role: 'system',
              content: '你是资深四六级与考研英语导师。根据用户提交的 JSON（含目标考试档位、倒计时、阅读分难度/分题型正确率与错因、六级听力分题段正确率/高频听觉错因/近期听力错题，以及与手机端联动的词汇掌握情况），写一份犀利、具体、零套话的中文诊断报告，分四段：①当前节奏与倒计时评估；②阅读与听力最核心失分根因（区分词汇/听音反应 vs 句法/逻辑/原词陷阱）；③词汇与听读联动建议；④接下来 3 条可直接照做的定量行动。禁止“继续保持/加油/总的来说”等废话。',
            },
            { role: 'user', content: JSON.stringify(payload) },
          ],
        }),
      });
      if (!res.ok) throw new Error(`DeepSeek 请求失败（HTTP ${res.status}）`);
      const data = await res.json();
      state.lastAiReport = data.choices?.[0]?.message?.content?.trim() || '未返回有效内容';
      state.lastAiAt = Date.now();
      saveState();
      toast('深度学情诊断已生成');
    } catch (err) {
      toast(err.message || 'AI 诊断失败，可用「一键复制诊断包」替代');
    } finally {
      aiBusy = false;
      renderKeepScroll();
    }
  }

  function setView(next) {
    const prev = view;
    if (prev === 'listening' && next !== 'listening') window.ListeningStudio?.stopPlayback();
    if (next === 'mistakes' && document.body.classList.contains('phone-listen-mode')) {
      mistakeSource = 'LISTENING';
    }
    view = next;
    if (prev === 'studio' || next === 'studio') saveReadingDraft();
    closeAndClearWordPop();
    hideSelBar();
    document.querySelectorAll('.top-tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.view === next)));
    render();
  }

  function render() {
    updateBadges();
    if (view === 'today') mainEl.innerHTML = window.TodayCourseView ? window.TodayCourseView.render() : '<div class="scroll-view"><p class="empty-box">今日课程模块未加载</p></div>';
    else if (view === 'lab') {
      mainEl.innerHTML = '<div class="scroll-view"><div id="lab-mount"></div></div>';
      const mountEl = document.getElementById('lab-mount');
      if (mountEl && window.CS408Lab) window.CS408Lab.mount(mountEl, { labId: currentLabId });
      else if (mountEl) mountEl.innerHTML = '<p class="empty-box">机制实验模块未加载</p>';
    }
    else if (view === 'library') mainEl.innerHTML = renderLibrary();
    else if (view === 'studio') { mainEl.innerHTML = renderStudio(); startTimerTick(); }
    else if (view === 'listening') mainEl.innerHTML = window.ListeningStudio ? window.ListeningStudio.render() : '<div class="scroll-view"><p class="empty-box">听力模块未加载</p></div>';
    else if (view === 'mistakes') mainEl.innerHTML = renderMistakes();
    else if (view === 'vocab') mainEl.innerHTML = renderVocabManager();
    else mainEl.innerHTML = renderAnalytics();
  }

  // ---- Built-in Grammar Quick Reference (Tenses, Voices, Negation & Long Sentences) ----
  const GRAMMAR_CONTENT = {
    tense: [
      {
        title: '1. 虚拟语气 & 情态完成式（考场最爱把“假设”偷换成“事实”）',
        ex: 'People who might have had the chance to develop practical judgment no longer will.',
        bad: '❌ 错翻成事实：“人们已经有了培养判断力的机会……”',
        good: '✅ 正解（虚拟/过去可能）：“原本可能有幸培养实践判断力的人，今后将不再有机会。”',
        tip: '盯紧 would / could / might / should + have done、were to、had + 主语 倒装。选项若用 has proved / already happened 把虚拟变事实，90% 是干扰项！',
      },
      {
        title: '2. 被动语态 vs 过去分词作后置定语（done ≠ did！）',
        ex: 'The policies introduced to protect ordinary workers may place those jobs at risk.',
        bad: '❌ 错把 introduced 当谓语动词，后面看到 may place 就晕了。',
        good: '✅ 主干：The policies (主) + may place (谓) + those jobs at risk (宾补)；introduced to... 是被动修饰 policies 的后置定语。',
        tip: '口诀：一个简单句只能有一个谓语！遇到名词后紧跟 V-ed，先往后看还有没有真正的谓语动词（is/are/may/has/V-s）；有的话前面那个 V-ed 一定是“被……”的后置定语。',
      },
      {
        title: '3. 现在完成 / 完成进行时（have done / has been doing）暗示“至今仍在持续”',
        ex: 'America is stuck in a debate that has been going on for decades.',
        bad: '❌ 误以为争论已经结束了。',
        good: '✅ 正解：这场争论已经持续数十年且至今未决（对应选项中的 enduring / ongoing）。',
        tip: '六级和考研细节题经常用时间维度设坑：原文现在完成时 = 现状依然存在；选项如果说 used to / once / no longer 就直接排除。',
      },
      {
        title: '4. 过去完成时（had done）与时间先后倒推',
        ex: 'He becomes a far better person than he would have been had he remained in society.',
        bad: '❌ 看到 had he remained 不认识倒装，翻不出逻辑。',
        good: '✅ 还原为 if he had remained（对过去的虚拟条件）：“如果当初留在原社会，他本不会成为这么好的人。”',
        tip: 'had + done 在陈述句表“过去的过去”；如果 had / were / should 跑到主语前面，就是省略 if 的虚拟倒装！',
      },
    ],
    neg: [
      {
        title: '5. 隐性否定 & 双重否定（干扰项“正反颠倒”第一重灾区）',
        ex: 'While this research is relatively new, the principles involved are anything but.',
        bad: '❌ 看到 anything but 误以为“任何东西都……”。',
        good: '✅ anything but = 绝不、根本不是（“这些原则绝非新事物” → nothing new at all）。',
        tip: '高频隐性否定必背清单：anything but（绝不）、far from（远非）、fail to（未能）、little / few（几乎没有）、hardly / scarcely / barely（几乎不）、too...to（太……以至于不能）、short of（缺乏）、free from（免于）。',
      },
      {
        title: '6. 指代跨越（this / such / it 形式主语 / the former）',
        ex: 'This distinction misses the point that it is processing, not mere possession, that gives data value.',
        bad: '❌ 只看本句不往前找 This distinction 指什么，且看不出 it is ... that 强调句。',
        good: '✅ 先回溯上句找“区分控制者与处理者”，再拆开强调句骨架：真正赋予数据价值的是“处理与聚合”，而非单纯拥有。',
        tip: '考研英一极爱考“段首 This / Such + 名词”指代上段末句核心观点；遇到 It is + 被强调部分 + that...，把 It is 和 that 删掉句子依然完整，就是强调句！',
      },
    ],
    long: [
      {
        title: '第一步：圈出连词与标点，切分主句与从句',
        ex: 'Even if [a growing number of textbooks reflect consensus], unofficial materials [that convey slanted views] are being distributed to teachers.',
        bad: '❌ 从头到尾逐字硬顺，读到一半忘了主语是谁。',
        good: '✅ 先用括号把状语从句（Even if...）和定语从句（that...）括起来，句子瞬间缩短一半！',
        tip: '重点路标词：转折（but/yet/however/while）、让步（although/even if）、定语从句（which/that/who/where）、双逗号/双破折号插入语（先跳过不看！）。',
      },
      {
        title: '第二步：划掉介词短语，揪出唯一主句「主 + 谓（看时态语态）+ 宾」',
        ex: 'unofficial materials [that ...] → are being distributed (现在进行被动语态) → to teachers.',
        bad: '❌ 把 reflect 或 convey 当成了整句主干。',
        good: '✅ 唯一主干：非官方材料 + 正在被分发给 + 教师（现在进行时被动 = 正在发生的隐患！）。',
        tip: '真题正确答案 80% 就藏在唯一主句的主谓宾里，尤其是转折词（But/Yet/However）之后的那个主句！',
      },
      {
        title: '第三步：回填修饰语 + 对照精读卡检验',
        ex: '交卷后打开左栏「精读卡（长难句/替换）」，每篇都已帮你把最难的 2–3 句拆好主干、标出语法考点和同义替换！',
        bad: '❌ 看不懂直接扫一眼译文就过，下次换个词还是不会拆。',
        good: '✅ 自己先拆一遍主谓宾，再开「精读卡」对照，10 篇之后长难句速度肉眼可见起飞。',
        tip: '遇到极好的短语或句型（比如 stem from / at the expense of），直接鼠标/手指划选文章里的英文短语，点浮出来的「+ 收为短语」记下来送回手机背！',
      },
    ],
    order: [
      {
        title: 'Step 1｜OPPO 手机清词（每天 15–25 分钟，碎片时间）',
        ex: '先清当天到期复习（优先消化大屏昨天同步回来的生词/短语），再学当日新词。',
        bad: '❌ 手机里只背新词不清到期复习，或者在阅读里见词就全收把队列塞爆。',
        good: '✅ 12.12 六级考前主攻六级 + 四级补漏；考完六级无缝切到考研核心词。',
        tip: '生词只收三类：① 挡住解题的动词/形容词/态度副词；② 熟词僻义；③ 写作能复用的地道短语。',
      },
      {
        title: 'Step 2｜电脑 / 华为平板一刷闭卷限时（15–30 分钟）',
        ex: '平时单篇限时（六级 15m / 考研 18m），周末用「套卷模考」连刷整套原卷！',
        bad: '❌ 边做题边查单词、边偷看译文，导致上考场一遇生词就慌。',
        good: '✅ 建议开启顶部「🔒 考场锁查词」，强迫自己靠上下文逻辑硬读，顺手标「稳 / 犹」。',
        tip: '拿不准的题一定点一下「犹」，就算蒙对了也会自动进「错题本」提醒你复盘！',
      },
      {
        title: 'Step 3｜交卷后「四步精读」+ 同步回手机（15 分钟/篇）',
        ex: '定位证据段标错因 → 开「精读卡」与「逐段译文」核对时态/长难句 → 点词/划选短语收笔记 → 点右上角「GitHub 同步」。',
        bad: '❌ 交完卷只看对了几个就关页面，同一类干扰项坑掉三次。',
        good: '✅ 每周末花 15 分钟清空一次「错题本」（搞懂点「✓ 已吃透」），看「学情与同步」盯紧最弱题型。',
        tip: '电脑和华为平板共用同一个 GitHub 私有库，或者把离线单文件版发给平板/电脑本地打开，随时随地闭环学习。',
      },
    ],
  };

  function renderGrammarTab(tab) {
    grammarTab = tab;
    grammarModal.querySelectorAll('[data-gm-tab]').forEach(b => b.classList.toggle('active', b.dataset.gmTab === tab));
    const items = GRAMMAR_CONTENT[tab] || [];
    document.getElementById('gm-body').innerHTML = items.map(it => `
      <article class="gm-card">
        <h4>${esc(it.title)}</h4>
        <div class="gm-ex" lang="en">${esc(it.ex)}</div>
        <div class="gm-bad">${esc(it.bad)}</div>
        <div class="gm-good">${esc(it.good)}</div>
        <div class="gm-tip">💡 ${esc(it.tip)}</div>
      </article>`).join('');
  }

  function openGrammarModal(tab = 'tense') {
    if (view === 'studio' && !currentAttempt()) {
      recordPreSubmitEvent(activeDraftForCurrent(), 'grammar_open', tab);
    }
    renderGrammarTab(tab);
    grammarModal.showModal();
  }

  // ---- Built-in CET-6 6-Day Essay Skeleton & Sprint Quick Reference ----
  function copyTextReliable(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).catch(() => copyTextFallback(text));
    }
    return copyTextFallback(text);
  }

  function copyTextSync(text) {
    try {
      const host = document.querySelector('dialog[open]') || document.body;
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      host.appendChild(ta);
      ta.focus({ preventScroll: true });
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      host.removeChild(ta);
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  function copyTextFallback(text) {
    return new Promise((resolve, reject) => {
      if (copyTextSync(text)) resolve();
      else reject(new Error('copy failed'));
    });
  }

  const ESSAY_KIT = {
    skeletons: {
      sk1: {
        id: 'sk1',
        title: '骨架 1｜社会科技现象类',
        desc: '讨论一项技术、现象或做法的价值与风险（开头 2 句 + 正文 4 句 + 结尾 2 句）',
        rule: '填坑铁律：[group] 一律用复数（如 college students、young people），后面的 them / they 天然一致；题面给定首句时沿用原句。',
        sentences: [
          { part: '开头', no: '01', fn: '铺垫现象', text: 'In recent years, [practice] has become increasingly common in [setting].' },
          { part: '开头', no: '02', fn: '给出立场', text: 'Its value depends largely on how it is used.' },
          { part: '正文', no: '03', fn: '解释便利', text: 'It appeals to [group] because it allows them to [do something].' },
          { part: '正文', no: '04', fn: '写实场景', text: 'For instance, when [situation], [group] can [take an action] without [doing something].' },
          { part: '正文', no: '05', fn: '指出风险', text: 'However, relying too heavily on [practice] may [cause a problem].' },
          { part: '正文', no: '06', fn: '提出应对', text: 'To limit this risk, [group] can [take a practical step].' },
          { part: '结尾', no: '07', fn: '回扣目标', text: 'The goal is to [gain a benefit] while keeping [a risk] under control.' },
          { part: '结尾', no: '08', fn: '展望效果', text: 'If [group] adopt this approach, they will be better able to [achieve a lasting goal].' },
        ],
        sampleTitle: '极简套写示范（题：在线学习 Online Learning）',
        sampleParas: [
          'In recent years, online learning has become increasingly common in higher education. Its value depends largely on how it is used.',
          'It appeals to college students because it allows them to enhance their understanding at their own pace. For instance, when reviewing complex lectures, students can replay difficult explanations without missing key points. However, relying too heavily on online learning may make it harder to focus and undermine study efficiency. To limit this risk, students can turn off nonessential notifications and implement a fixed daily schedule.',
          'The goal is to maximize learning flexibility while keeping digital distraction under control. If students adopt this approach, they will be better able to achieve sustainable academic progress.',
        ],
      },
      sk2: {
        id: 'sk2',
        title: '骨架 2｜利弊对比选择类',
        desc: '比较一种选择的收益与代价，并给出取舍（开头 2 句 + 正文 4 句 + 结尾 2 句）',
        rule: '填坑铁律：正反两面各写一个具体影响；第 2 句设定的评价标准，第 7 句必须沿同一标准作取舍，逻辑立刻严密。',
        sentences: [
          { part: '开头', no: '01', fn: '提出选择', text: 'The question of whether to [do something] has become increasingly relevant to [group].' },
          { part: '开头', no: '02', fn: '给出标准', text: 'The answer depends on whether [the main benefit] outweighs [the main cost] in [context].' },
          { part: '正文', no: '03', fn: '说清收益', text: 'The main advantage is that [group] can [gain a benefit].' },
          { part: '正文', no: '04', fn: '补足理由', text: 'This matters especially when [condition], because [reason].' },
          { part: '正文', no: '05', fn: '转入代价', text: 'On the other hand, [choice] may [cause a problem], particularly when [condition].' },
          { part: '正文', no: '06', fn: '举例说明', text: 'For example, [a specific event] can lead to [a consequence].' },
          { part: '结尾', no: '07', fn: '明确取舍', text: 'On balance, I would favor [choice] for most [group], provided that [condition].' },
          { part: '结尾', no: '08', fn: '保留例外', text: 'In other cases, [alternative] may be a better option.' },
        ],
        sampleTitle: '极简套写示范（题：是否选修线上课程 Online Courses）',
        sampleParas: [
          'The question of whether to take online courses has become increasingly relevant to university students. The answer depends on whether greater flexibility outweighs fewer face-to-face discussions in modern university study.',
          'The main advantage is that students can allocate their study time more flexibly. This matters especially when exam schedules are tight, because learners can review difficult topics whenever needed. On the other hand, online courses may reduce classroom interaction, particularly when complex questions require immediate explanation. For example, a lack of direct feedback can lead to unresolved misunderstandings.',
          'On balance, I would favor online courses for most self-disciplined students, provided that instructors provide timely feedback to mitigate these drawbacks. In other cases, in-person classes may be a better option.',
        ],
      },
      sk3: {
        id: 'sk3',
        title: '骨架 3｜品质哲理成长类',
        desc: '解释一种品质的实际含义，用人物与行动论证（开头 2 句 + 正文 4 句 + 结尾 2 句）',
        rule: '填坑铁律：第 4–5 句讲清「谁遇到什么难处 → 采取什么动作 → 得到什么结果」；第 8 句必须落到一个马上能做的小动作。',
        sentences: [
          { part: '开头', no: '01', fn: '引入品质', text: 'In [setting], the ability to [do something] often depends on [quality].' },
          { part: '开头', no: '02', fn: '解释含义', text: 'In practice, [quality] means [doing something] when [a difficulty arises].' },
          { part: '正文', no: '03', fn: '说明价值', text: 'This matters because [reason].' },
          { part: '正文', no: '04', fn: '引入例子', text: 'Consider a [person] who [faces a challenge].' },
          { part: '正文', no: '05', fn: '补行动效果', text: 'By [taking a specific action], this person can [achieve a result].' },
          { part: '正文', no: '06', fn: '给出小习惯', text: 'We can develop the same habit by [taking a small, repeatable step].' },
          { part: '结尾', no: '07', fn: '写长期意义', text: 'Over time, [this habit] can help us [reach a longer-term goal].' },
          { part: '结尾', no: '08', fn: '落到下一步', text: 'The next time we [face a similar challenge], we can start by [taking the first step].' },
        ],
        sampleTitle: '极简套写示范（题：坚持与学习 Perseverance）',
        sampleParas: [
          'In academic life, the ability to master difficult subjects often depends on perseverance. In practice, perseverance means continuing to work steadily when progress feels slow.',
          'This matters because substantial improvement rarely happens overnight. Consider a college student who gets stuck on a math problem before a major exam. By revisiting earlier mistakes and breaking each step down patiently, this person can enhance problem-solving skills and demonstrate real mastery. We can foster the same habit by keeping a brief daily error log.',
          'Over time, this habit can help us build essential confidence and reach long-term academic goals. The next time we face a demanding challenge, we can start by completing one concrete step today.',
        ],
      },
    },
    words: [
      { word: 'facilitate', plain: 'make something easier', colloc: 'facilitate cooperation', tip: '后接名词或动名词' },
      { word: 'foster', plain: 'encourage the growth of', colloc: 'foster creativity', tip: '常指培养品质或发展关系' },
      { word: 'enhance', plain: 'improve', colloc: 'enhance learning outcomes', tip: '常接质量、效果或能力' },
      { word: 'address', plain: 'deal with', colloc: 'address a concern', tip: '着手处理问题或顾虑' },
      { word: 'mitigate', plain: 'reduce the severity of', colloc: 'mitigate the impact', tip: '适合风险、损害或负面影响' },
      { word: 'undermine', plain: 'gradually weaken', colloc: 'undermine public trust', tip: '常接信任、信心或权威' },
      { word: 'allocate', plain: 'set aside for a purpose', colloc: 'allocate funds to education', tip: 'allocate A to B' },
      { word: 'implement', plain: 'put into practice', colloc: 'implement a policy', tip: '落实政策、措施或计划' },
      { word: 'adopt', plain: 'begin to use', colloc: 'adopt a new approach', tip: '采纳办法或采用技术' },
      { word: 'sustainable', plain: 'able to last', colloc: 'sustainable growth', tip: '突出能够长期维持' },
      { word: 'widespread', plain: 'common in many places', colloc: 'widespread adoption', tip: '突出普及范围广' },
      { word: 'substantial', plain: 'large / considerable', colloc: 'a substantial increase', tip: '用于分量或幅度可观' },
      { word: 'essential', plain: 'necessary', colloc: 'be essential to success', tip: '必不可少，强于 important' },
      { word: 'demonstrate', plain: 'show', colloc: 'demonstrate the value of reading', tip: '用事实或例证显示' },
      { word: 'outweigh', plain: 'be more important than', colloc: 'the benefits outweigh the costs', tip: '直接接比较对象' },
    ],
    checklist: [
      {
        title: '1. 第 0–3 分钟｜审题选骨架（切忌上来就写）',
        items: [
          '看到「技术 / 现象 / 做法」→ 立刻选 骨架 1（社会科技）；',
          '看到「是否应该 / A 与 B 怎么选 / 利弊」→ 立刻选 骨架 2（利弊对比）；',
          '看到「名言 / 品质 / 成功关键 / 习惯」→ 立刻选 骨架 3（品质哲理）；',
          '若题目给定首句或具体提纲，必须沿用首句、覆盖题面全部要点。',
        ],
      },
      {
        title: '2. 第 3–6 分钟｜只写 4 个关键词草稿',
        items: [
          '骨架 1 写：做法 / 便利 / 风险 / 应对；',
          '骨架 2 写：收益 / 代价 / 取舍条件 / 备选；',
          '骨架 3 写：品质 / 难题 / 具体行动 / 小习惯；',
          '顺手圈出 3–4 个能自然嵌进去的 15 高分替换词（如 enhance / mitigate / adopt / outweigh / essential）。',
        ],
      },
      {
        title: '3. 第 6–26 分钟｜三段 8 句一气呵成（目标 150–180 词）',
        items: [
          '开头 2 句 + 正文 4 句 + 结尾 2 句，结构工整、字迹清楚不连笔；',
          '拿不准的长难词直接换回自己 100% 拼对的词，准确度永远高于炫技。',
        ],
      },
      {
        title: '4. 第 26–30 分钟｜4 分钟排雷自查',
        items: [
          '查主谓一致（[group] 用复数了吗？第三人称单数加 -s 了吗？）；',
          '查动词搭配（rely on、lead to、by doing、without doing）；',
          '查拼写与冠词（outweigh、essential、substantial、mitigate、sustainable）；',
          '查句尾标点与首字母大小写。',
        ],
      },
    ],
  };

  function highlightSkeletonSlots(text) {
    return esc(text).replace(/(\[[^\]]+\])/g, '<span class="em-slot">$1</span>');
  }

  function formatSkeletonCopyText(sk) {
    const p1 = sk.sentences.slice(0, 2).map(s => s.text).join(' ');
    const p2 = sk.sentences.slice(2, 6).map(s => s.text).join(' ');
    const p3 = sk.sentences.slice(6, 8).map(s => s.text).join(' ');
    return `${sk.title}\n\n${p1}\n\n${p2}\n\n${p3}`;
  }

  function renderEssayTab(tab) {
    essayTab = tab;
    if (!essayModal) return;
    essayModal.querySelectorAll('[data-em-tab]').forEach(b => b.classList.toggle('active', b.dataset.emTab === tab));
    const bodyEl = document.getElementById('em-body');
    if (!bodyEl) return;

    if (ESSAY_KIT.skeletons[tab]) {
      const sk = ESSAY_KIT.skeletons[tab];
      const sentHtml = sk.sentences.map(s => `
        <div class="em-sent-row">
          <div class="em-sent-meta">
            <span class="em-part-tag">${esc(s.part)}</span>
            <span class="em-num-tag">${esc(s.no)}</span>
            <span class="em-fn-tag">${esc(s.fn)}</span>
          </div>
          <div class="em-en-line" lang="en">${highlightSkeletonSlots(s.text)}</div>
        </div>`).join('');
      bodyEl.innerHTML = `
        <div class="em-banner">
          <div>
            <h4>${esc(sk.title)}</h4>
            <p>${esc(sk.desc)}</p>
          </div>
          <div class="em-actions">
            <button type="button" class="solid-sm" data-em-copy-sk="${esc(sk.id)}">📋 一键复制 8 句骨架</button>
          </div>
        </div>
        <div class="em-sent-list">${sentHtml}</div>
        <div class="em-rule">💡 ${esc(sk.rule)}</div>
        <div class="em-sample">
          <div class="em-sample-head">
            <h5>${esc(sk.sampleTitle)}</h5>
            <button type="button" class="ghost-sm" data-em-copy-sample="${esc(sk.id)}">📋 复制示范范文</button>
          </div>
          ${sk.sampleParas.map(p => `<p lang="en">${esc(p)}</p>`).join('')}
        </div>`;
      return;
    }

    if (tab === 'words') {
      const collected = collectedSet();
      const cardsHtml = ESSAY_KIT.words.map(w => {
        const added = collected.has(SyncModel.normWord(w.word));
        return `<article class="em-word-card">
          <div class="em-word-top">
            <b lang="en">${esc(w.word)}</b>
            <div class="em-actions">
              <button type="button" class="mini-btn" data-em-speak="${esc(w.word)}">🔊</button>
              <button type="button" class="${added ? 'ok-sm' : 'ghost-sm'}" data-em-add-word="${esc(w.word)}" data-em-add-gloss="${esc(`${w.plain}｜${w.tip}`)}" data-em-add-colloc="${esc(w.colloc)}">${added ? '✓ 已收' : '+ 写作词'}</button>
            </div>
          </div>
          <div class="em-word-plain">替代平庸表达：<span lang="en">${esc(w.plain)}</span></div>
          <div class="em-word-colloc" lang="en">必背搭配：${esc(w.colloc)}</div>
          <div class="em-word-tip">💡 ${esc(w.tip)}</div>
        </article>`;
      }).join('');
      bodyEl.innerHTML = `
        <div class="em-banner">
          <div>
            <h4>15 个写作高级替换词速背表</h4>
            <p>每篇考场作文顺手嵌入 3–4 个即可立刻拉高词汇档次，支持一键标为 ★ 写作语料同步回手机</p>
          </div>
          <div class="em-actions">
            <button type="button" class="solid-sm" data-em-copy-words="1">📋 复制全部 15 词</button>
          </div>
        </div>
        <div class="em-word-grid">${cardsHtml}</div>`;
      return;
    }

    bodyEl.innerHTML = `
      <div class="em-banner">
        <div>
          <h4>考场 30 分钟写作防跑题 4 步清单</h4>
          <p>审题 3m → 4 词草稿 3m → 三段 8 句 20m → 排雷自查 4m，稳保结构完整不跑题</p>
        </div>
        <div class="em-actions">
          <button type="button" class="solid-sm" data-em-copy-check="1">📋 复制 4 步清单</button>
        </div>
      </div>
      ${ESSAY_KIT.checklist.map(step => `
        <article class="em-check-card">
          <h4>${esc(step.title)}</h4>
          <ul class="em-check-list">${step.items.map(it => `<li>${esc(it)}</li>`).join('')}</ul>
        </article>`).join('')}`;
  }

  function essayStageForRemaining(remSec) {
    if (remSec <= 0) return { label: '⏰ 30 分钟时间到！停笔排雷检查', cls: 'over' };
    if (remSec > 1620) return { label: '① 0–3m 审题选骨架', cls: '' };
    if (remSec > 1440) return { label: '② 3–6m 4 关键词草稿', cls: '' };
    if (remSec > 240) return { label: '③ 6–26m 三段 8 句成文', cls: '' };
    return { label: '④ 26–30m 排雷自查', cls: 'warn' };
  }

  function syncEssayTimerUi() {
    const bar = document.getElementById('em-timer-bar');
    const clock = document.getElementById('em-timer-clock');
    const stageEl = document.getElementById('em-timer-stage');
    const toggleBtn = document.getElementById('em-timer-toggle');
    if (!bar || !clock || !stageEl || !toggleBtn) return;
    const m = Math.floor(essayTimerSec / 60);
    const s = essayTimerSec % 60;
    clock.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    const st = essayStageForRemaining(essayTimerSec);
    stageEl.textContent = st.label;
    bar.className = `em-timer-bar${st.cls ? ' ' + st.cls : ''}`;
    toggleBtn.textContent = essayTimerRunning ? '⏸ 暂停计时' : (essayTimerSec < 1800 && essayTimerSec > 0 ? '▶ 继续计时' : '▶ 开始 30m 计时');
  }

  function stopEssayTimer() {
    essayTimerRunning = false;
    clearInterval(essayTimerHandle);
    essayTimerHandle = null;
    syncEssayTimerUi();
  }

  function toggleEssayTimer() {
    if (essayTimerRunning) {
      stopEssayTimer();
      return;
    }
    if (essayTimerSec <= 0) essayTimerSec = 1800;
    essayTimerRunning = true;
    syncEssayTimerUi();
    clearInterval(essayTimerHandle);
    essayTimerHandle = setInterval(() => {
      if (essayTimerSec > 0) {
        essayTimerSec--;
        syncEssayTimerUi();
        if (essayTimerSec === 0) {
          stopEssayTimer();
          toast('⏰ 六级作文 30 分钟计时结束！');
        }
      }
    }, 1000);
  }

  function resetEssayTimer() {
    stopEssayTimer();
    essayTimerSec = 1800;
    syncEssayTimerUi();
  }

  function openEssayModal(tab = 'sk1') {
    if (!essayModal) return;
    renderEssayTab(tab);
    syncEssayTimerUi();
    if (!essayModal.open) essayModal.showModal();
  }

  // ---- Built-in Gemini Live Voice Coach Prompt Builder ----
  function renderLiveCoachModal() {
    const lc = window.ReadingLiveCoach;
    const bodyEl = document.getElementById('lc-body');
    if (!lc || !bodyEl) return;

    const lockedIds = activeLockedPassageIds();
    const safePassages = lockedIds.size ? allPassages().filter(p => !lockedIds.has(p.id)) : allPassages();
    const safeState = lockedIds.size
      ? {
          ...state,
          vocab: {
            ...state.vocab,
            collectedQueue: (state.vocab.collectedQueue || []).filter(item => !isWordShieldedByLockedPassages(item?.word, item?.passageId)),
          },
        }
      : state;
    const res = lc.pickWords({
      state: safeState,
      passages: safePassages,
      currentPassageId: lockedIds.has(currentPassageId) ? null : currentPassageId,
      deckWords,
      sourceId: lcSource,
      count: lcCount,
      excludeKeys: lcExcluded,
      seed: lcSeed,
    });
    const prompt = lc.buildPrompt({
      words: res.words,
      modeId: lcMode,
      trackId: lcTrack,
      sourceId: lcSource,
      examBrief: res.examBrief,
    });
    lcLastResult = res;
    lcLastPrompt = prompt;

    const activeSrc = lc.SOURCES.find(s => s.id === lcSource) || lc.SOURCES[0];
    const sourceChips = lc.SOURCES.map(s =>
      `<button type="button" class="filter-chip ${s.id === lcSource ? 'active' : ''}" data-lc-source="${esc(s.id)}">${esc(s.label)}</button>`
    ).join('');

    const modeCards = lc.MODES.map(m =>
      `<button type="button" class="lc-mode-card ${m.id === lcMode ? 'active' : ''}" data-lc-mode="${esc(m.id)}">
        <div class="lc-mode-top"><span>${esc(m.label)}</span><span class="lc-mode-dur">${esc(m.duration)}</span></div>
        <div class="lc-mode-desc">${esc(m.desc)}</div>
      </button>`
    ).join('');

    const spokenCards = (lc.SPOKEN_MODES || []).map(m =>
      `<button type="button" class="lc-mode-card ${m.id === lcMode ? 'active' : ''}" data-lc-mode="${esc(m.id)}">
        <div class="lc-mode-top"><span>${esc(m.label)}</span><span class="lc-mode-dur">${esc(m.duration)}</span></div>
        <div class="lc-mode-desc">${esc(m.desc)}</div>
      </button>`
    ).join('');
    const isSpokenSelected = (lc.SPOKEN_MODES || []).some(m => m.id === lcMode);

    const countChips = lc.COUNTS.map(n =>
      `<button type="button" class="ghost-sm ${n === lcCount ? 'active' : ''}" data-lc-count="${n}">${n} 词${n === 10 ? ' · 推荐' : ''}</button>`
    ).join('');

    const trackChips = Object.values(lc.TRACKS).map(t =>
      `<button type="button" class="ghost-sm ${t.id === lcTrack ? 'active' : ''}" data-lc-track="${esc(t.id)}">${esc(t.label)}</button>`
    ).join('');

    const wordPills = res.words.map(w =>
      `<button type="button" class="lc-word-pill ${w.isFallback ? 'fb' : ''}" data-lc-remove="${esc(w.key)}" title="${esc(`${w.word}：${w.anchor}（点击临时移除）`)}">
        <span class="lc-pill-w" lang="en">${esc(w.word)}</span>
        <span class="lc-pill-g">${esc(w.anchor)}</span>
        <span class="lc-pill-x" aria-hidden="true">×</span>
      </button>`
    ).join('');

    bodyEl.innerHTML = `
      <section class="lc-sec">
        <div class="lc-sec-head"><strong>① 选择陪练词源</strong><span>${esc(activeSrc.desc)}</span></div>
        <div class="lc-chip-row">${sourceChips}</div>
      </section>

      <section class="lc-sec">
        <div class="lc-sec-head"><strong>② 选择图文实战模式（视觉优先）</strong><span>文字清晰互动，不做无字幕纯听盲聊</span></div>
        <div class="lc-mode-grid">${modeCards}</div>
        ${spokenCards ? `<details class="lc-preview" style="margin-top:6px" ${isSpokenSelected ? 'open' : ''}><summary>🎙️ 可选：语音 / 磨耳模式（仅作辅助）</summary><div class="lc-mode-grid" style="margin-top:8px">${spokenCards}</div></details>` : ''}
      </section>

      <section class="lc-ctl-bar">
        <div class="lc-ctl-group">
          <span style="font-size:12px;font-weight:700;color:var(--muted)">词数：</span>
          ${countChips}
        </div>
        <div class="lc-ctl-group">
          <span style="font-size:12px;font-weight:700;color:var(--muted)">考纲：</span>
          ${trackChips}
          <button type="button" class="ghost-sm" data-lc-shuffle="1">🎲 换一批</button>
          ${lcExcluded.length ? `<button type="button" class="ghost-sm" data-lc-restore="1">↺ 还原剔除 (${lcExcluded.length})</button>` : ''}
        </div>
      </section>

      <section class="lc-sec">
        <div class="lc-sec-head">
          <strong>③ 本轮词表预览（已选 ${res.words.length} 词）</strong>
          <span>点击任意词条可临时移除并自动补齐</span>
        </div>
        ${lcSource === 'exam_brief' && res.examBrief ? `<div class="lc-brief-banner"><strong>📄 已载入真题弱点包：${esc(res.examBrief.paperTitle || '近期批改真题')}</strong>${res.examBrief.summary ? `<p>${esc(res.examBrief.summary)}</p>` : ''}${res.examBrief.debateTopic ? `<p class="lc-brief-topic">💬 核心话题：${esc(res.examBrief.debateTopic)}</p>` : ''}</div>` : ''}
        ${res.fallbackNote ? `<p class="lc-fb-note">💡 ${esc(res.fallbackNote)}</p>` : ''}
        <div class="lc-pills">${wordPills}</div>
      </section>

      <details class="lc-preview" id="lc-preview-box" ${lcPreviewOpen ? 'open' : ''}>
        <summary>📄 预览完整图文实战陪练口令（${prompt.length} 字）</summary>
        <pre class="lc-prompt-pre">${esc(prompt)}</pre>
      </details>`;

    const copyBtn = document.getElementById('btn-lc-copy');
    if (copyBtn) copyBtn.textContent = `📋 一键复制陪练口令（${res.words.length} 词）`;
  }

  function openLiveCoachModal(sourceOverride) {
    const lc = window.ReadingLiveCoach;
    if (!liveCoachModal || !lc) {
      toast('图文实战陪练模块未加载');
      return;
    }
    if (sourceOverride && lc.SOURCES.some(s => s.id === sourceOverride)) {
      lcSource = sourceOverride;
    }
    lcTrack = lc.defaultTrackFor(state.profile.examTrack);
    lcExcluded = [];
    lcSeed = 0;
    renderLiveCoachModal();
    if (!liveCoachModal.open) liveCoachModal.showModal();
  }

  // ---- Multi-Word Phrase & Evidence Selection Toolbar ----
  function computeSelectionOffsetsInPara(paraEl, range) {
    try {
      const preRange = document.createRange();
      preRange.selectNodeContents(paraEl);
      preRange.setEnd(range.startContainer, range.startOffset);
      const rawPrefix = preRange.toString().replace(/^\[\d+\]/, '');
      const selStr = range.toString().replace(/\[\d+\]/g, '');
      const startOffset = Math.max(0, rawPrefix.length);
      const endOffset = startOffset + selStr.length;
      return { startOffset, endOffset };
    } catch {
      return { startOffset: 0, endOffset: 0 };
    }
  }

  function handleArticleSelection() {
    const inStudio = view === 'studio' && !highlightMode;
    const inListening = view === 'listening';
    if (!inStudio && !inListening) { hideSelBar(); return; }
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) { hideSelBar(); return; }
    const anchorEl = sel.anchorNode?.nodeType === 1 ? sel.anchorNode : sel.anchorNode?.parentElement;
    const focusEl = sel.focusNode?.nodeType === 1 ? sel.focusNode : sel.focusNode?.parentElement;
    const selector = inListening ? '.lt-transcript' : '.para';
    const paraA = anchorEl?.closest?.(selector);
    const paraB = focusEl?.closest?.(selector);
    if (!paraA || !paraB) { hideSelBar(); return; }

    const raw = sel.toString().replace(/\[\d+\]/g, '').replace(/\s+/g, ' ').trim();
    if (raw.length < 2 || raw.length > 260 || !/[A-Za-z]{2,}/.test(raw)) { hideSelBar(); return; }
    // Single plain word click without space is handled by .tok unless evidenceTargetQ is active or dragged across >=2 words
    if (!/\s/.test(raw) && raw.length < 18 && !(inStudio && evidenceTargetQ != null)) { hideSelBar(); return; }

    const att = inStudio ? currentAttempt() : null;
    const p = inStudio ? passageById(currentPassageId) : null;
    const mode = inStudio ? currentExamMode() : 'study';
    const allowPhraseCollect = !inStudio || Boolean(att) || (mode === 'study' && !isVocabTargetWord(p, raw));

    let sentence = '';
    let paraNo = 0;
    let sid = '';
    let startOffset = 0;
    let endOffset = 0;
    const range = sel.getRangeAt(0);
    if (inListening) {
      sentence = (anchorEl?.closest?.('.lt-seg-text, .lt-en-p')?.textContent || paraA.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 260);
    } else {
      paraNo = Number(paraA.dataset.para || 0);
      const sentEl = anchorEl?.closest?.('.sent') || focusEl?.closest?.('.sent');
      sid = sentEl?.dataset?.sid || '';
      const offs = computeSelectionOffsetsInPara(paraA, range);
      startOffset = offs.startOffset;
      endOffset = offs.endOffset;
      sentence = (sentEl?.textContent || p?.paragraphs?.[paraNo - 1] || '').replace(/\s+/g, ' ').trim().slice(0, 260);
    }

    // Populate optional evidence selector when in reading studio
    const evGroup = document.getElementById('sel-ev-group');
    const evSel = document.getElementById('sel-ev-q');
    const addPhraseBtn = document.getElementById('sel-add-phrase');
    const addWritingBtn = document.getElementById('sel-add-writing');

    if (inStudio && p && evGroup && evSel) {
      const qs = p.questions || [];
      evSel.innerHTML = qs.map(q => `<option value="${q.no}">Q${q.no}</option>`).join('');
      const defQ = evidenceTargetQ != null ? evidenceTargetQ : qs[0]?.no;
      if (defQ != null) evSel.value = String(defQ);
      evGroup.hidden = false;
    } else if (evGroup) {
      evGroup.hidden = true;
    }
    if (addPhraseBtn) addPhraseBtn.hidden = !allowPhraseCollect;
    if (addWritingBtn) addWritingBtn.hidden = !allowPhraseCollect;

    pendingSelection = { phrase: raw, sentence, paraNo, sid, startOffset, endOffset };

    const rect = range.getBoundingClientRect();
    if (!rect.width && !rect.height) { hideSelBar(); return; }
    document.getElementById('sel-preview').textContent = raw;
    selBar.hidden = false;
    const bw = Math.min(480, selBar.offsetWidth || 340);
    const bh = selBar.offsetHeight || 42;
    const left = Math.max(12, Math.min(rect.left + rect.width / 2 - bw / 2, window.innerWidth - bw - 12));
    const rawTop = rect.top > 56 ? rect.top - bh - 8 : rect.bottom + 8;
    const top = Math.max(12, Math.min(rawTop, window.innerHeight - bh - 12));
    selBar.style.left = `${Math.round(left)}px`;
    selBar.style.top = `${Math.round(top)}px`;
  }

  // ---- Cite-Checkup Style Spotlight + Hand-Drawn Brush Loop Tour ----
  const TOUR_FLAG = 'reading-tour-v1';
  const TOUR_NUMERALS = ['壹', '贰', '叁', '肆', '伍', '陆'];
  const TOUR_STEPS = [
    {
      view: 'library',
      target: '[data-tour="nav"]',
      title: '完整闭环，都在顶部五个页签',
      body: '推荐顺序：先在手机背完当日词卡 → 回大屏「阅读题库」选篇 →「正在精读」闭卷一刷+精读复盘 →「错题本」攻克薄弱项 →「生词队列」管词同步回手机。电脑和平板大屏都能直接用。',
      prefer: ['bottom', 'top'],
    },
    {
      view: 'library',
      target: '[data-tour="mode"]',
      title: '单篇精读 & 48 套真题模考',
      body: '内置 131 篇（含 17 套六级覆盖至 2026.06、17 套四级、以及 2010–2023 十四年全套考研英一；2024–2027 考研真题严格锁存留作冲刺）。平时刷单篇，周末切「套卷模考」统一倒计时练配速！',
      prefer: ['bottom', 'top', 'left'],
    },
    {
      view: 'studio',
      target: '[data-tour="sop"]',
      title: '默认「独立检测」，零泄底也能随时标证据',
      body: '默认开启「📝 独立检测」防正常作答意外泄底（交卷前禁查词、禁题型标签、禁历史答案）；也可切「📖 学习模式」边查词边看分步提示。点「📌 标证据」或拖选原文句子可自然记录你的解题依据（完全可选）。',
      prefer: ['bottom', 'top'],
    },
    {
      view: 'studio',
      target: '[data-tour="article"]',
      title: '点单词快查，划选多词短语记笔记',
      body: '交卷精读时：点击任意英文词，左下角弹出 7,417 词离线词典（不遮右侧题目）；用鼠标或手指拖选任意英文短语（如 stem from / at the expense of），会自动浮出「+ 收为短语」直接带原句记笔记！',
      prefer: ['right', 'bottom', 'top'],
    },
    {
      view: 'studio',
      target: '[data-tour="grammar"]',
      title: '时态语态 & 长难句，一屏速查',
      body: '遇到虚拟语气、被动语态、过去分词后置定语、隐性否定或超长难句卡壳？随时点顶部「法 · 语法速查」直接看考场 6 大句法坑与 3 步断句口诀，交卷后也能一键展开每篇专属「精读卡」。',
      prefer: ['bottom', 'left', 'top'],
    },
    {
      view: 'studio',
      target: '[data-tour="sync"]',
      title: '一键同步回手机，开始第一轮练习吧',
      body: '点这里经 GitHub 私有库与 OPPO 手机双向互通，平板/电脑收的生词和短语会自动推入手机复习队列。以后随时点右上角「问 · 怎么用」都能重看这份引导。',
      prefer: ['bottom', 'left', 'top'],
      final: true,
    },
  ];

  let tourActive = false;
  let tourStep = 0;

  function loopPath(width, height, inset = 8) {
    const w = Math.max(width, 8);
    const h = Math.max(height, 8);
    const m = inset;
    const r = Math.min(16, h / 2, w / 2);
    const p = (x, y) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`;
    return [
      `M ${p(m + w * 0.55, m + 1)}`,
      `L ${p(m + w - r, m - 1)}`,
      `Q ${p(m + w + 1, m - 1)} ${p(m + w + 1, m + r)}`,
      `L ${p(m + w - 1, m + h - r)}`,
      `Q ${p(m + w - 1, m + h + 1)} ${p(m + w - r, m + h + 1)}`,
      `L ${p(m + r, m + h)}`,
      `Q ${p(m - 1, m + h)} ${p(m - 1, m + h - r)}`,
      `L ${p(m + 1, m + r)}`,
      `Q ${p(m + 1, m - 1)} ${p(m + r + 2, m)}`,
      `L ${p(m + w * 0.72, m - Math.min(4, m - 1))}`,
    ].join(' ');
  }

  function placeTourCard(target, cardW, cardH, prefer) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 16;
    const margin = 14;
    const clampX = x => Math.max(margin, Math.min(x, vw - cardW - margin));
    const clampY = y => Math.max(margin, Math.min(y, vh - cardH - margin));
    const bottom = target.top + target.height;
    const right = target.left + target.width;
    for (const side of prefer) {
      if (side === 'bottom' && bottom + gap + cardH + margin <= vh && bottom + gap >= margin) {
        return { left: clampX(target.left), top: bottom + gap };
      }
      if (side === 'top' && target.top - gap - cardH >= margin && target.top - gap <= vh) {
        return { left: clampX(target.left), top: target.top - gap - cardH };
      }
      if (side === 'right' && right + gap + cardW + margin <= vw) {
        return { left: right + gap, top: clampY(target.top + target.height / 2 - cardH / 2) };
      }
      if (side === 'left' && target.left - gap - cardW >= margin) {
        return { left: target.left - gap - cardW, top: clampY(target.top + target.height / 2 - cardH / 2) };
      }
    }
    return { left: clampX((vw - cardW) / 2), top: Math.max(margin, vh - cardH - margin) };
  }

  function positionTourStep() {
    if (!tourActive) return;
    const cfg = TOUR_STEPS[tourStep];
    const el = document.querySelector(cfg.target);
    const spot = document.getElementById('tour-spot');
    const svg = document.getElementById('tour-loop');
    const path = document.getElementById('tour-loop-path');
    const card = document.getElementById('tour-card');
    const cardW = Math.min(356, window.innerWidth - 28);
    card.style.width = `${cardW}px`;

    if (el && el.getClientRects().length > 0) {
      const r = el.getBoundingClientRect();
      // Cap very tall targets (like article pane) cleanly so brush loop frames the top visible working portion
      const h = Math.min(r.height, window.innerHeight * 0.56);
      const rect = { left: r.left, top: r.top, width: r.width, height: h };
      const spotPad = 6;
      const loopPad = 10;
      const inset = 8;
      spot.hidden = false;
      spot.style.left = `${rect.left - spotPad}px`;
      spot.style.top = `${rect.top - spotPad}px`;
      spot.style.width = `${rect.width + spotPad * 2}px`;
      spot.style.height = `${rect.height + spotPad * 2}px`;

      const lw = rect.width + loopPad * 2;
      const lh = rect.height + loopPad * 2;
      svg.hidden = false;
      svg.style.left = `${rect.left - loopPad - inset}px`;
      svg.style.top = `${rect.top - loopPad - inset}px`;
      svg.setAttribute('width', String(Math.round(lw + inset * 2)));
      svg.setAttribute('height', String(Math.round(lh + inset * 2)));
      // Restart hand-drawn brush animation cleanly on each step
      path.style.animation = 'none';
      path.setAttribute('d', loopPath(lw, lh, inset));
      void path.getBoundingClientRect();
      path.style.animation = '';

      const placed = placeTourCard({ left: rect.left - loopPad, top: rect.top - loopPad, width: lw, height: lh }, cardW, card.offsetHeight || 220, cfg.prefer);
      card.style.left = `${Math.round(placed.left)}px`;
      card.style.top = `${Math.round(placed.top)}px`;
    } else {
      spot.hidden = true;
      svg.hidden = true;
      card.style.left = `${Math.round((window.innerWidth - cardW) / 2)}px`;
      card.style.top = `${Math.round(Math.max(76, (window.innerHeight - 240) / 2))}px`;
    }
  }

  function renderTourStep() {
    const cfg = TOUR_STEPS[tourStep];
    if (cfg.view === 'studio' && !currentPassageId) currentPassageId = allPassages()[0]?.id || null;
    if (view !== cfg.view) setView(cfg.view);

    document.getElementById('tour-num').textContent = TOUR_NUMERALS[tourStep] || String(tourStep + 1);
    document.getElementById('tour-step-meta').textContent = `第 ${tourStep + 1} 步 · 共 ${TOUR_STEPS.length} 步`;
    document.getElementById('tour-title').textContent = cfg.title;
    document.getElementById('tour-body').textContent = cfg.body;
    document.getElementById('tour-dots').innerHTML = TOUR_STEPS.map((_, i) =>
      `<span class="tc-dot ${i === tourStep ? 'on' : i < tourStep ? 'past' : ''}"></span>`).join('');
    document.getElementById('btn-tour-prev').hidden = tourStep === 0;
    document.getElementById('btn-tour-next').textContent = cfg.final ? '开始第一篇精读' : '下一步';

    tourRoot.hidden = false;
    requestAnimationFrame(() => {
      positionTourStep();
      document.getElementById('btn-tour-next').focus({ preventScroll: true });
    });
  }

  function startTour() {
    tourInvite.hidden = true;
    wordPop.hidden = true;
    hideSelBar();
    tourActive = true;
    tourStep = 0;
    renderTourStep();
  }

  function finishTour(goFirstPassage = false) {
    tourActive = false;
    tourRoot.hidden = true;
    try { localStorage.setItem(TOUR_FLAG, 'done'); } catch {}
    if (goFirstPassage) {
      const firstTodo = allPassages().find(p => !attemptsFor(p.id).length) || allPassages()[0];
      if (firstTodo) startPassage(firstTodo.id);
    }
  }

  function dismissInvite() {
    tourInvite.hidden = true;
    try { localStorage.setItem(TOUR_FLAG, 'dismissed'); } catch {}
  }

  // ---- Global Event Listeners ----
  document.querySelectorAll('.top-tab').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.view === view) return;
    setView(b.dataset.view);
  }));
  document.getElementById('btn-quick-sync').addEventListener('click', () => { markSop('synced'); syncWithGitHub(false); });
  function launchAppDeepLink(schemeUrl, fallbackToast) {
    let leftPage = false;
    const onHide = () => { if (document.visibilityState === 'hidden') leftPage = true; };
    const onBlur = () => { leftPage = true; };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onBlur, { once: true });
    window.addEventListener('blur', onBlur, { once: true });

    try {
      const ua = navigator.userAgent || '';
      const isAndroidLike = /Android|HarmonyOS|OpenHarmony|Mobile|Tablet|Huawei/i.test(ua);
      if (isAndroidLike) {
        const a = document.createElement('a');
        a.href = schemeUrl;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => a.remove(), 120);
      } else {
        const ifr = document.createElement('iframe');
        ifr.style.display = 'none';
        ifr.src = schemeUrl;
        document.body.appendChild(ifr);
        setTimeout(() => ifr.remove(), 1500);
      }
    } catch {}

    setTimeout(() => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onBlur);
      window.removeEventListener('blur', onBlur);
      if (!leftPage && document.visibilityState === 'visible') {
        toast(fallbackToast);
      }
    }, 1200);
  }

  function returnToVocabApp() {
    launchAppDeepLink(
      'cet6cards://open',
      '如未自动跳回，请先将词卡 App 升级至 v3.10.2，或直接上滑切换回词卡 App'
    );
  }

  function openStudyNoteApp() {
    launchAppDeepLink(
      'studynote://open',
      '如未自动打开 StudyNote，请先安装/升级至 v1.0.1，或在「学情与同步」直接下载'
    );
  }

  document.getElementById('btn-return-vocab')?.addEventListener('click', returnToVocabApp);
  document.getElementById('btn-phone-return-vocab')?.addEventListener('click', returnToVocabApp);
  document.getElementById('btn-open-studynote-top')?.addEventListener('click', openStudyNoteApp);
  document.getElementById('btn-live-coach-top')?.addEventListener('click', () => openLiveCoachModal());
  document.getElementById('btn-phone-live-coach')?.addEventListener('click', () => openLiveCoachModal());
  document.getElementById('btn-essay-top')?.addEventListener('click', () => openEssayModal('sk1'));
  document.getElementById('btn-phone-essay')?.addEventListener('click', () => openEssayModal('sk1'));
  document.getElementById('btn-grammar-top').addEventListener('click', () => openGrammarModal('tense'));
  document.getElementById('btn-tour').addEventListener('click', startTour);
  document.getElementById('btn-invite-go').addEventListener('click', startTour);
  document.getElementById('btn-invite-skip').addEventListener('click', dismissInvite);
  document.getElementById('btn-tour-skip').addEventListener('click', () => finishTour(false));
  document.getElementById('btn-tour-prev').addEventListener('click', () => { if (tourStep > 0) { tourStep--; renderTourStep(); } });
  document.getElementById('btn-tour-next').addEventListener('click', () => {
    if (tourStep + 1 < TOUR_STEPS.length) { tourStep++; renderTourStep(); }
    else finishTour(true);
  });
  window.addEventListener('resize', () => { if (tourActive) positionTourStep(); hideSelBar(); });

  document.getElementById('btn-theme').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_KEY, next);
  });

  // Grammar modal listeners
  document.getElementById('gm-close').addEventListener('click', () => grammarModal.close());
  grammarModal.addEventListener('click', e => {
    if (e.target === grammarModal) { grammarModal.close(); return; }
    const tabBtn = e.target.closest('[data-gm-tab]');
    if (tabBtn) renderGrammarTab(tabBtn.dataset.gmTab);
  });

  document.getElementById('lc-close')?.addEventListener('click', () => liveCoachModal?.close());
  liveCoachModal?.addEventListener('toggle', e => {
    if (e.target && e.target.id === 'lc-preview-box') lcPreviewOpen = Boolean(e.target.open);
  }, true);
  liveCoachModal?.addEventListener('click', e => {
    if (e.target === liveCoachModal) { liveCoachModal.close(); return; }
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.lcSource) {
      lcSource = btn.dataset.lcSource;
      lcExcluded = [];
      lcSeed = 0;
      renderLiveCoachModal();
      return;
    }
    if (btn.dataset.lcMode) {
      lcMode = btn.dataset.lcMode;
      renderLiveCoachModal();
      return;
    }
    if (btn.dataset.lcCount) {
      lcCount = Number(btn.dataset.lcCount) || 10;
      renderLiveCoachModal();
      return;
    }
    if (btn.dataset.lcTrack) {
      lcTrack = btn.dataset.lcTrack;
      renderLiveCoachModal();
      return;
    }
    if (btn.dataset.lcShuffle) {
      lcSeed += 1;
      renderLiveCoachModal();
      toast('🎲 已换一批陪练词');
      return;
    }
    if (btn.dataset.lcRestore) {
      lcExcluded = [];
      renderLiveCoachModal();
      toast('已还原全部已剔除词条');
      return;
    }
    if (btn.dataset.lcRemove) {
      const k = btn.dataset.lcRemove;
      if (k && !lcExcluded.includes(k)) lcExcluded.push(k);
      renderLiveCoachModal();
      return;
    }
    if (btn.id === 'btn-lc-copy') {
      if (!lcLastPrompt) return;
      const n = lcLastResult?.words?.length || 0;
      copyTextReliable(lcLastPrompt).then(() => {
        const orig = btn.textContent;
        btn.textContent = `✓ 已复制 ${n} 词口令`;
        toast(`已复制 ${n} 词陪练口令！打开 Gemini 粘贴发送，再点右下角 Live 语音图标开聊`);
        setTimeout(() => { if (btn.isConnected) btn.textContent = orig; }, 1800);
      }).catch(() => toast('复制失败，请展开上方预览框手动复制'));
      return;
    }
    if (btn.id === 'btn-lc-open') {
      if (!lcLastPrompt) return;
      const n = lcLastResult?.words?.length || 0;
      const copiedSync = copyTextSync(lcLastPrompt);
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(lcLastPrompt).catch(() => {});
      }
      const url = window.ReadingLiveCoach?.GEMINI_WEB_URL || 'https://gemini.google.com/app';
      toast(copiedSync
        ? `已复制 ${n} 词口令并打开 Gemini 网页！粘贴发送后点右下角 Live 图标开聊`
        : `正在打开 Gemini 网页（若剪贴板受限可展开预览框复制）`);
      try { window.open(url, '_blank', 'noopener,noreferrer'); } catch {}
    }
  });

  // CET-6 Essay Quick-Reference modal listeners
  document.getElementById('em-close')?.addEventListener('click', () => essayModal.close());
  essayModal?.addEventListener('click', e => {
    if (e.target === essayModal) { essayModal.close(); return; }
    const tabBtn = e.target.closest('[data-em-tab]');
    if (tabBtn) { renderEssayTab(tabBtn.dataset.emTab); return; }
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.emCopySk) {
      const sk = ESSAY_KIT.skeletons[btn.dataset.emCopySk];
      if (!sk) return;
      const txt = formatSkeletonCopyText(sk);
      copyTextReliable(txt).then(() => {
        const orig = btn.textContent;
        btn.textContent = '✓ 已复制 8 句骨架';
        toast(`已复制「${sk.title}」8 句模板`);
        setTimeout(() => { if (btn.isConnected) btn.textContent = orig; }, 1600);
      }).catch(() => toast('复制失败，请检查剪贴板权限'));
      return;
    }
    if (btn.dataset.emCopySample) {
      const sk = ESSAY_KIT.skeletons[btn.dataset.emCopySample];
      if (!sk) return;
      const txt = `${sk.sampleTitle}\n\n${sk.sampleParas.join('\n\n')}`;
      copyTextReliable(txt).then(() => {
        const orig = btn.textContent;
        btn.textContent = '✓ 已复制范文';
        toast(`已复制「${sk.sampleTitle}」`);
        setTimeout(() => { if (btn.isConnected) btn.textContent = orig; }, 1600);
      }).catch(() => toast('复制失败，请检查剪贴板权限'));
      return;
    }
    if (btn.dataset.emCopyWords) {
      const lines = ['单词｜释义｜搭配', ...ESSAY_KIT.words.map(w => `${w.word}｜${w.plain}（${w.tip}）｜${w.colloc}`)];
      copyTextReliable(lines.join('\n')).then(() => {
        const orig = btn.textContent;
        btn.textContent = '✓ 已复制 15 词';
        toast('已复制 15 个写作高级替换词（可直接粘贴进手机导入）');
        setTimeout(() => { if (btn.isConnected) btn.textContent = orig; }, 1600);
      }).catch(() => toast('复制失败，请检查剪贴板权限'));
      return;
    }
    if (btn.dataset.emCopyCheck) {
      const txt = ESSAY_KIT.checklist.map(s => `${s.title}\n${s.items.map(i => `- ${i}`).join('\n')}`).join('\n\n');
      copyTextReliable(txt).then(() => {
        const orig = btn.textContent;
        btn.textContent = '✓ 已复制清单';
        toast('已复制 30 分钟写作防跑题 4 步清单');
        setTimeout(() => { if (btn.isConnected) btn.textContent = orig; }, 1600);
      }).catch(() => toast('复制失败，请检查剪贴板权限'));
      return;
    }
    if (btn.dataset.emSpeak) {
      speakWord(btn.dataset.emSpeak, 'en-US');
      return;
    }
    if (btn.dataset.emAddWord) {
      addWordRecord(btn.dataset.emAddWord, btn.dataset.emAddGloss || '六级写作高分替换词', btn.dataset.emAddColloc || '', true);
      toast(`已将「${btn.dataset.emAddWord}」标为 ★ 写作语料并加入生词队列`);
      renderEssayTab('words');
      return;
    }
  });

  // Phrase & Evidence selection floating toolbar listeners
  document.getElementById('sel-add-evidence')?.addEventListener('click', () => {
    if (!pendingSelection || view !== 'studio') return;
    const qNo = Number(document.getElementById('sel-ev-q')?.value || evidenceTargetQ || 0);
    if (!qNo) return;
    const selCopy = { ...pendingSelection };
    hideSelBar();
    window.getSelection()?.removeAllRanges();
    const res = bindEvidenceForQuestion(qNo, {
      paraNo: selCopy.paraNo,
      sid: selCopy.sid,
      quote: selCopy.phrase,
      startOffset: selCopy.startOffset,
      endOffset: selCopy.endOffset,
    }, false);
    if (res) {
      toast(`📌 已将所选片段标为 Q${qNo} 原文证据（${selCopy.sid || `第 ${selCopy.paraNo} 段`}）`);
      renderKeepStudioScroll();
    }
  });
  document.getElementById('sel-add-phrase').addEventListener('click', () => {
    if (!pendingSelection) return;
    if (view === 'studio' && isLookupBlockedNow(pendingSelection.phrase).blocked) {
      hideSelBar();
      toast('🔒 当前模式或词义题目标词交卷前禁止收词弹窗');
      return;
    }
    const { phrase, sentence } = pendingSelection;
    hideSelBar();
    window.getSelection()?.removeAllRanges();
    if (view === 'studio' && !currentAttempt()) {
      recordPreSubmitEvent(activeDraftForCurrent(), 'phrase_collect', phrase.slice(0, 60));
    }
    openVocabModal(null, { word: phrase, sentence, writingTag: false });
  });
  document.getElementById('sel-add-writing').addEventListener('click', () => {
    if (!pendingSelection) return;
    if (view === 'studio' && isLookupBlockedNow(pendingSelection.phrase).blocked) {
      hideSelBar();
      toast('🔒 当前模式或词义题目标词交卷前禁止收词弹窗');
      return;
    }
    const { phrase, sentence } = pendingSelection;
    hideSelBar();
    window.getSelection()?.removeAllRanges();
    if (view === 'studio' && !currentAttempt()) {
      recordPreSubmitEvent(activeDraftForCurrent(), 'phrase_collect', phrase.slice(0, 60));
    }
    openVocabModal(null, { word: phrase, sentence, writingTag: true });
  });
  document.getElementById('sel-close').addEventListener('click', () => {
    hideSelBar();
    window.getSelection()?.removeAllRanges();
  });

  // Dismiss popovers & keyboard nav for Tour
  document.getElementById('pop-close').addEventListener('click', () => { closeAndClearWordPop(); });
  document.addEventListener('keydown', e => {
    if (tourActive) {
      if (e.key === 'Escape') { e.preventDefault(); finishTour(false); }
      else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (tourStep + 1 < TOUR_STEPS.length) { tourStep++; renderTourStep(); } else finishTour(false);
      } else if (e.key === 'ArrowLeft' && tourStep > 0) {
        e.preventDefault();
        tourStep--; renderTourStep();
      }
      return;
    }
    if (e.key === 'Escape') {
      if (!wordPop.hidden) closeAndClearWordPop();
      if (!selBar.hidden) hideSelBar();
      if (evidenceTargetQ != null) { evidenceTargetQ = null; renderKeepStudioScroll(); }
    }
  });
  document.addEventListener('click', e => {
    if (!wordPop.hidden && !e.target.closest('#word-pop') && !e.target.closest('.tok')) closeAndClearWordPop();
    if (!selBar.hidden && !e.target.closest('#sel-bar') && !e.target.closest('.para, .lt-transcript')) hideSelBar();
  });

  document.getElementById('pop-speak-uk').addEventListener('click', () => activePopWord && speakWord(activePopWord.entry.word, 'en-GB'));
  document.getElementById('pop-speak-us').addEventListener('click', () => activePopWord && speakWord(activePopWord.entry.word, 'en-US'));
  document.getElementById('pop-collect').addEventListener('click', () => { markSop('collected'); collectWord(false); });
  document.getElementById('pop-writing').addEventListener('click', () => { markSop('collected'); collectWord(true); });

  // Essay 30-min countdown timer & SW update bar listeners
  document.getElementById('em-timer-toggle')?.addEventListener('click', toggleEssayTimer);
  document.getElementById('em-timer-reset')?.addEventListener('click', resetEssayTimer);
  document.getElementById('btn-sw-refresh')?.addEventListener('click', () => {
    swRefreshing = true;
    const bar = document.getElementById('sw-update-bar');
    if (bar) bar.hidden = true;
    if (swWaitingWorker) {
      swWaitingWorker.postMessage({ type: 'SKIP_WAITING' });
      setTimeout(() => location.reload(), 400);
    } else {
      location.reload();
    }
  });
  document.getElementById('btn-sw-dismiss')?.addEventListener('click', () => {
    const bar = document.getElementById('sw-update-bar');
    if (bar) bar.hidden = true;
  });

  // Vocab modal buttons & backdrop click
  document.getElementById('vm-close').addEventListener('click', () => vocabModal.close());
  document.getElementById('vm-cancel').addEventListener('click', () => vocabModal.close());
  document.getElementById('vm-save').addEventListener('click', saveVocabModal);
  vocabModal.addEventListener('click', e => { if (e.target === vocabModal) vocabModal.close(); });
  vocabModal.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); saveVocabModal(); }
  });

  mainEl.addEventListener('click', e => {
    if (view === 'today' && window.TodayCourseView?.handleClick(e)) return;
    if (view === 'listening' && window.ListeningStudio?.handleClick(e)) return;
    const btn = e.target.closest('button');
    if (btn) {
      // Library controls
      if (btn.dataset.libMode) { libMode = btn.dataset.libMode; render(); return; }
      if (btn.dataset.filterTier) { filterTier = btn.dataset.filterTier; render(); return; }
      if (btn.dataset.filterStatus) { filterStatus = btn.dataset.filterStatus; render(); return; }
      if (btn.dataset.openPassage) { if (!tourInvite.hidden) dismissInvite(); startPassage(btn.dataset.openPassage); return; }
      if (btn.dataset.openSet) {
        if (!tourInvite.hidden) dismissInvite();
        const setObj = buildExamSets().find(s => s.title === btn.dataset.openSet);
        if (setObj) startExamSet(setObj.title, setObj.passageIds, setObj.difficulty);
        return;
      }
      if (btn.dataset.randomMock) {
        const [tier, cnt, title] = btn.dataset.randomMock.split(':');
        startRandomMock(tier, Number(cnt), title);
        return;
      }
      if (btn.dataset.restartPassage) { restartPassage(btn.dataset.restartPassage); return; }
      if (btn.dataset.viewJump) { setView(btn.dataset.viewJump); return; }
      if (btn.id === 'btn-import-pack') { document.getElementById('pack-file-input').click(); return; }

      // Exam set ribbon controls (Category 4 guard: ALWAYS reset review UI flags on passage switch!)
      if (btn.dataset.setIdx !== undefined && activeSet) {
        activeSet.activeIndex = Number(btn.dataset.setIdx);
        resetReviewUiState();
        saveReadingDraft();
        render();
        return;
      }
      if (btn.id === 'btn-submit-set') { submitActiveSet(); return; }
      if (btn.id === 'btn-restart-set' && activeSet) { startExamSet(activeSet.title, activeSet.passageIds, activeSet.difficulty); return; }
      if (btn.id === 'btn-exit-set') { activeSet = null; resetReviewUiState(); clearReadingDraft(); setView('library'); return; }

      // Studio Mode Switcher: 📝 独立检测 (default) vs 📖 学习模式
      if (btn.dataset.examMode) {
        if (currentAttempt()) return;
        const nextMode = btn.dataset.examMode === 'study' ? 'study' : 'independent_test';
        const prevMode = currentExamMode();
        if (nextMode !== prevMode) {
          if (activeSet) {
            activeSet.examMode = nextMode;
            for (const pid of activeSet.passageIds) {
              if (activeSet.drafts[pid]) activeSet.drafts[pid].examMode = nextMode;
            }
          } else if (activeDraft) {
            activeDraft.examMode = nextMode;
          }
          recordPreSubmitEvent(activeDraftForCurrent(), 'mode_switch', nextMode, { from: prevMode, to: nextMode });
          if (nextMode === 'independent_test') {
            closeAndClearWordPop();
            hideSelBar();
          }
          saveReadingDraft();
          toast(nextMode === 'independent_test'
            ? '📝 已切至「独立检测」：交卷前严格零泄底（禁查词、禁提示、禁历史偷看）'
            : '📖 已切至「学习模式」：可查非考点词、看分步提示并记录学习轨迹');
          renderKeepStudioScroll();
        }
        return;
      }
      // Evidence Picker Controls (Optional per-question evidence sentence binding)
      if (btn.dataset.evPickQ) {
        const qn = Number(btn.dataset.evPickQ);
        evidenceTargetQ = evidenceTargetQ === qn ? null : qn;
        if (evidenceTargetQ != null) {
          highlightMode = false;
          closeAndClearWordPop();
          toast(`📌 请点击左侧原文句子标为 Q${qn} 证据（可多选，再点取消）`);
        }
        renderKeepStudioScroll();
        return;
      }
      if (btn.id === 'btn-ev-pick-done') {
        evidenceTargetQ = null;
        renderKeepStudioScroll();
        return;
      }
      if (btn.dataset.evDelQ !== undefined && btn.dataset.evDelIdx !== undefined) {
        removeEvidenceForQuestion(Number(btn.dataset.evDelQ), Number(btn.dataset.evDelIdx));
        renderKeepStudioScroll();
        return;
      }
      if (btn.dataset.intBindEv) {
        if (!currentAttempt() || evidenceTargetQ == null) return;
        const sid = btn.dataset.intBindEv;
        const pno = Number(btn.dataset.intBindPara || 0);
        const pack = intensiveFor(currentPassageId);
        const sentObj = pack?.paragraphs?.[pno - 1]?.sentences?.find(s => s.sid === sid);
        if (sentObj) {
          const res = bindEvidenceForQuestion(evidenceTargetQ, {
            paraNo: pno,
            sid,
            quote: sentObj.en,
            startOffset: 0,
            endOffset: String(sentObj.en || '').length,
          }, true);
          if (res) toast(res.action === 'removed' ? `已取消 Q${evidenceTargetQ} 证据 ${sid}` : `📌 已补充 Q${evidenceTargetQ} 证据 ${sid}`);
          renderKeepStudioScroll();
        }
        return;
      }
      // Study-mode ONLY step-by-step hint handler (strictly blocked in independent_test and after submit)
      if (btn.dataset.hintQ) {
        if (currentAttempt() || currentExamMode() !== 'study') {
          toast('🔒 仅「📖 学习模式」在交卷前可使用分步提示');
          return;
        }
        const draft = activeDraftForCurrent();
        if (!draft) return;
        const qn = Number(btn.dataset.hintQ);
        draft.hintsShown ||= {};
        const curLv = Number(draft.hintsShown[qn] || 0);
        const nextLv = Math.min(2, curLv + 1);
        if (nextLv !== curLv) {
          draft.hintsShown[qn] = nextLv;
          recordPreSubmitEvent(draft, 'hint_view', `Q${qn}`, { step: nextLv });
          saveReadingDraft();
          renderKeepStudioScroll();
        }
        return;
      }
      if (btn.id === 'btn-grammar-studio') { openGrammarModal('tense'); return; }
      if (btn.dataset.sopStep) {
        const s = Number(btn.dataset.sopStep);
        const att = currentAttempt();
        if (s === 1) { toast(att ? '✓ 已完成一刷交卷！' : '第一步：专心限时选出答案，完成后点右下角交卷（标证据与稳/犹均可选）'); return; }
        if (!att) { toast('请先完成第 ① 步交卷，再解锁后续精读步骤'); return; }
        if (s === 2) { markSop('located'); toast('点击右栏错题/犹豫题上的「定位原文」并勾选错因标签'); renderKeepStudioScroll(); return; }
        if (s === 3) {
          if (intensiveFor(currentPassageId)) {
            showIntensiveMode = true;
            markSop('studied');
            recordPostSubmitEvent(att, 'toggle_intensive', 'open');
            renderKeepStudioScroll();
            toast('已为你开启「📖 逐句精读模式」（逐句译文 + 句型拆解 + 题眼 + 一键加词本）');
          } else {
            showStudyPack = true; showTranslations = true; markSop('studied');
            recordPostSubmitEvent(att, 'toggle_study_pack', 'open');
            recordPostSubmitEvent(att, 'toggle_trans', 'open');
            renderKeepStudioScroll();
            toast('已为你同时展开「精读卡」与「逐段译文」');
          }
          return;
        }
        if (s === 4) { toast('点击原文生词或拖选多词短语，收入「生词队列」；也可在精读卡一键「+ 收词」'); return; }
        if (s === 5) { markSop('synced'); syncWithGitHub(false); return; }
      }
      // Category 3 hard handler guards: ALL review toggles require currentAttempt()!
      if (btn.id === 'btn-toggle-trans') {
        const att = currentAttempt();
        if (!att) { toast('🔒 交卷后才可开启逐段译文'); return; }
        showTranslations = !showTranslations;
        if (showTranslations) { markSop('studied'); recordPostSubmitEvent(att, 'toggle_trans', 'open'); }
        renderKeepStudioScroll();
        return;
      }
      if (btn.id === 'btn-toggle-study') {
        const att = currentAttempt();
        if (!att) { toast('🔒 交卷后才可展开精读卡'); return; }
        showStudyPack = !showStudyPack;
        if (showStudyPack) { markSop('studied'); recordPostSubmitEvent(att, 'toggle_study_pack', 'open'); }
        renderKeepStudioScroll();
        return;
      }
      if (btn.id === 'btn-toggle-intensive') {
        const att = currentAttempt();
        if (!att || !intensiveFor(currentPassageId)) { toast('🔒 交卷后才可开启逐句精读'); return; }
        showIntensiveMode = !showIntensiveMode;
        if (showIntensiveMode) { markSop('studied'); recordPostSubmitEvent(att, 'toggle_intensive', 'open'); }
        renderKeepStudioScroll();
        return;
      }
      if (btn.id === 'btn-exit-intensive') {
        showIntensiveMode = false;
        renderKeepStudioScroll();
        return;
      }
      if (btn.id === 'btn-result-open-intensive') {
        const att = currentAttempt();
        if (!att || !intensiveFor(currentPassageId)) return;
        showIntensiveMode = true;
        markSop('studied');
        recordPostSubmitEvent(att, 'toggle_intensive', 'open_from_result');
        render();
        requestAnimationFrame(() => {
          document.getElementById('intensive-stage')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        return;
      }
      if (btn.dataset.intView) {
        const att = currentAttempt();
        if (!att) return;
        intensiveView = btn.dataset.intView;
        recordPostSubmitEvent(att, 'int_view_change', intensiveView);
        renderKeepStudioScroll();
        return;
      }
      if (btn.dataset.intTogglePara) {
        if (!currentAttempt() || intensiveView !== 'fold') return;
        const pno = Number(btn.dataset.intTogglePara);
        const set = intensiveOpenParas[currentPassageId] || (intensiveOpenParas[currentPassageId] = new Set([1]));
        if (set.has(pno)) set.delete(pno);
        else set.add(pno);
        renderKeepStudioScroll();
        return;
      }
      if (btn.dataset.intFoldAll) {
        if (!currentAttempt()) return;
        const pack = intensiveFor(currentPassageId);
        if (!pack) return;
        const set = intensiveOpenParas[currentPassageId] || (intensiveOpenParas[currentPassageId] = new Set());
        set.clear();
        if (btn.dataset.intFoldAll === 'open') {
          for (const pr of (pack.paragraphs || [])) set.add(pr.paraNo);
        }
        renderKeepStudioScroll();
        return;
      }
      if (btn.dataset.intReveal) {
        const att = currentAttempt();
        if (!att) return;
        const sid = btn.dataset.intReveal;
        const set = intensiveRevealedSents[currentPassageId] || (intensiveRevealedSents[currentPassageId] = new Set());
        const revealing = !set.has(sid);
        if (revealing) {
          set.add(sid);
          recordPostSubmitEvent(att, 'int_reveal', sid);
        } else {
          set.delete(sid);
        }
        renderKeepStudioScroll();
        return;
      }
      if (btn.dataset.intRevealAll) {
        const att = currentAttempt();
        if (!att) return;
        const pack = intensiveFor(currentPassageId);
        if (!pack) return;
        const set = intensiveRevealedSents[currentPassageId] || (intensiveRevealedSents[currentPassageId] = new Set());
        set.clear();
        if (btn.dataset.intRevealAll === 'show') {
          for (const pr of (pack.paragraphs || [])) {
            for (const s of (pr.sentences || [])) set.add(s.sid);
          }
          recordPostSubmitEvent(att, 'int_reveal_all', 'show');
        }
        renderKeepStudioScroll();
        return;
      }
      if (btn.dataset.intSpeak) {
        if (!currentAttempt()) return;
        speakWord(btn.dataset.intSpeak, 'en-US');
        return;
      }
      if (btn.dataset.intAddWord) {
        if (!currentAttempt()) return;
        const word = btn.dataset.intAddWord;
        const meaning = btn.dataset.intAddMeaning || '';
        const note = btn.dataset.intAddNote || '';
        const sent = btn.dataset.intAddSent || '';
        const gloss = note ? `${meaning}｜${note}` : meaning;
        const already = collectedSet().has(SyncModel.normWord(word));
        const srcPassage = currentPassageId ? passageById(currentPassageId) : null;
        addWordRecord(word, gloss, sent, false, {
          targetSense: gloss,
          phraseOrExample: sent,
          sourceWord: currentPassageId || '',
          contextLocation: srcPassage ? `${srcPassage.title} · 逐句精读` : '逐句精读',
          relationType: 'reading_context',
        });
        markSop('collected');
        toast(already
          ? `✓ 「${word}」已在词卡单词本中（已更新精读语境）`
          : `✓ 已将「${word}」加入词卡单词本（将经 GitHub 同步至手机）`);
        renderKeepStudioScroll();
        return;
      }
      if (btn.dataset.intJumpQ) {
        if (!currentAttempt()) return;
        const qCard = document.getElementById(`q-card-${btn.dataset.intJumpQ}`);
        if (qCard) {
          document.querySelectorAll('.q-card.jump-hit').forEach(el => el.classList.remove('jump-hit'));
          qCard.classList.add('jump-hit');
          qCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => qCard.classList.remove('jump-hit'), 2400);
        }
        return;
      }
      if (btn.dataset.locateSent) {
        const att = currentAttempt();
        if (!att || !intensiveFor(currentPassageId)) return;
        const sid = btn.dataset.locateSent;
        const mPara = /^P(\d+)S/i.exec(sid);
        showIntensiveMode = true;
        if (intensiveView === 'fold' && mPara) {
          const set = intensiveOpenParas[currentPassageId] || (intensiveOpenParas[currentPassageId] = new Set([1]));
          set.add(Number(mPara[1]));
        } else if (intensiveView === 'key') {
          intensiveView = 'all';
        }
        activeEvidenceSid = sid;
        markSop('located');
        recordPostSubmitEvent(att, 'locate_sent', sid);
        render();
        requestAnimationFrame(() => {
          const el = document.getElementById(`int-sent-${sid}`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
        return;
      }
      if (btn.id === 'btn-toggle-rguide') {
        if (!currentAttempt()) return;
        showReadingGuide = !showReadingGuide;
        renderKeepStudioScroll();
        return;
      }
      if (btn.id === 'btn-rguide-open-study') {
        const att = currentAttempt();
        if (!att) return;
        if (intensiveFor(currentPassageId)) {
          showIntensiveMode = true; markSop('studied');
          recordPostSubmitEvent(att, 'toggle_intensive', 'open_from_guide');
          render();
          requestAnimationFrame(() => document.getElementById('intensive-stage')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
          toast('已在左侧开启「📖 逐句精读模式」');
        } else {
          showStudyPack = true; showTranslations = true; markSop('studied');
          recordPostSubmitEvent(att, 'toggle_study_pack', 'open_from_guide');
          recordPostSubmitEvent(att, 'toggle_trans', 'open_from_guide');
          renderKeepStudioScroll();
          toast('已在左侧为你展开本篇「精读卡（长难句/替换）」与「逐段译文」');
        }
        return;
      }
      if (btn.id === 'btn-rguide-sync') { markSop('synced'); syncWithGitHub(false); return; }
      if (btn.id === 'mode-lookup') { highlightMode = false; renderKeepStudioScroll(); return; }
      if (btn.id === 'mode-hl') { highlightMode = true; evidenceTargetQ = null; closeAndClearWordPop(); hideSelBar(); renderKeepStudioScroll(); return; }
      if (btn.id === 'font-dec') { fontSize = Math.max(14, fontSize - 2); renderKeepStudioScroll(); return; }
      if (btn.id === 'font-inc') { fontSize = Math.min(26, fontSize + 2); renderKeepStudioScroll(); return; }
      if (btn.id === 'btn-submit-passage') { submitCurrentPassage(); return; }
      if (btn.dataset.spAddWord) {
        if (!currentAttempt()) return;
        addWordRecord(btn.dataset.spAddWord, btn.dataset.spAddGloss || '', '', false);
        markSop('collected');
        toast(`已将「${btn.dataset.spAddWord}」加入生词队列`);
        renderKeepStudioScroll();
        return;
      }

      // Question answering (tracks firstChosen, choiceHistory with session-internal seq, changeCount)
      if (btn.dataset.chooseQ) {
        const draft = activeDraftForCurrent();
        if (!draft || currentAttempt()) return;
        const qNo = Number(btn.dataset.chooseQ);
        const optIdx = Number(btn.dataset.chooseOpt);
        const prevOpt = draft.answers[qNo];
        if (prevOpt === optIdx) return;
        const { at, seq } = nextDraftEventMeta(draft);
        if (draft.firstChoiceAt == null) draft.firstChoiceAt = at;
        draft.firstAnswers ||= {};
        if (draft.firstAnswers[qNo] === undefined) draft.firstAnswers[qNo] = optIdx;
        draft.choiceHistory ||= {};
        draft.choiceHistory[qNo] ||= [];
        draft.choiceHistory[qNo].push({
          from: prevOpt === undefined ? null : Number(prevOpt),
          to: optIdx,
          at,
          seq,
        });
        draft.answers[qNo] = optIdx;
        saveReadingDraft();
        renderKeepStudioScroll();
        return;
      }
      if (btn.dataset.markQ) {
        const draft = activeDraftForCurrent();
        if (!draft || currentAttempt()) return;
        const qn = Number(btn.dataset.markQ);
        draft.marks[qn] = draft.marks[qn] === btn.dataset.markVal ? '' : btn.dataset.markVal;
        saveReadingDraft();
        renderKeepStudioScroll();
        return;
      }
      if (btn.dataset.locatePara) {
        const att = currentAttempt();
        if (!att) { toast('🔒 交卷后才可定位原文证据段'); return; }
        markSop('located');
        recordPostSubmitEvent(att, 'locate_para', `P${btn.dataset.locatePara}`);
        highlightEvidencePara(btn.dataset.locatePara);
        return;
      }
      if (btn.dataset.errQ) {
        const att = currentAttempt();
        if (!att) return;
        const item = att.items.find(x => x.no === Number(btn.dataset.errQ));
        if (!item) return;
        const tag = btn.dataset.errTag;
        item.errorTags ||= [];
        const i = item.errorTags.indexOf(tag);
        if (i >= 0) item.errorTags.splice(i, 1);
        else item.errorTags.push(tag);
        att.updatedAt = Date.now();
        saveState();
        markDirty('reading-tag');
        renderKeepStudioScroll();
        return;
      }

      // Mistakes Notebook Actions (Reading + Listening) — guarded against locked unsubmitted passages
      if (btn.dataset.mSource) { mistakeSource = btn.dataset.mSource; render(); return; }
      if (btn.dataset.mFilter) { mistakeFilter = btn.dataset.mFilter; render(); return; }
      if (btn.dataset.jumpEvidence) {
        const [pid, pno] = btn.dataset.jumpEvidence.split(':');
        if (isPassageLocked(pid)) {
          toast('🔒 该篇正在检测作答中，交卷后才可定位历史证据段');
          return;
        }
        startPassage(pid, Number(pno));
        return;
      }
      if (btn.dataset.jumpListenSec) {
        const [setId, secIdxStr] = btn.dataset.jumpListenSec.split(':');
        setView('listening');
        window.ListeningStudio?.openSection(setId, Number(secIdxStr || 0));
        return;
      }
      if (btn.dataset.jumpListenMistakes) {
        mistakeSource = 'LISTENING';
        mistakeFilter = 'ACTIVE';
        setView('mistakes');
        return;
      }
      if (btn.dataset.toggleMastered) {
        const k = btn.dataset.toggleMastered;
        const pidFromKey = !k.startsWith('listen:') ? k.split(':')[0] : '';
        if (pidFromKey && isPassageLocked(pidFromKey)) return;
        state.reading.masteredMistakes ||= {};
        if (state.reading.masteredMistakes[k]) delete state.reading.masteredMistakes[k];
        else state.reading.masteredMistakes[k] = Date.now();
        saveState();
        markDirty('toggle-mastered');
        toast(state.reading.masteredMistakes[k] ? '已标为吃透，从待复盘移出' : '已撤回至待复盘错题');
        renderKeepScroll();
        return;
      }
      if (btn.dataset.mErrAtt) {
        const att = state.reading.attempts.find(a => a.id === btn.dataset.mErrAtt);
        if (att && isPassageLocked(att.passageId)) return;
        const item = att?.items.find(x => x.no === Number(btn.dataset.mErrQ));
        if (item) {
          const tag = btn.dataset.mErrTag;
          item.errorTags ||= [];
          const i = item.errorTags.indexOf(tag);
          if (i >= 0) item.errorTags.splice(i, 1);
          else item.errorTags.push(tag);
          att.updatedAt = Date.now();
          saveState();
          markDirty('mistake-reading-tag');
          renderKeepScroll();
        }
        return;
      }
      if (btn.dataset.mlErrAtt) {
        const att = (state.listening.attempts || []).find(a => a.id === btn.dataset.mlErrAtt);
        const item = att?.items?.find(x => x.no === Number(btn.dataset.mlErrQ));
        if (item) {
          const tag = btn.dataset.mlErrTag;
          item.errorTags ||= [];
          const i = item.errorTags.indexOf(tag);
          if (i >= 0) item.errorTags.splice(i, 1);
          else item.errorTags.push(tag);
          att.updatedAt = Date.now();
          saveState();
          markDirty('mistake-listening-tag');
          renderKeepScroll();
        }
        return;
      }

      // Vocab Queue Manager Actions
      if (btn.id === 'btn-vocab-live-coach' || btn.id === 'btn-ana-live-coach' || btn.id === 'btn-mistakes-live-coach') {
        openLiveCoachModal();
        return;
      }
      if (btn.dataset.vFilter) { vocabFilter = btn.dataset.vFilter; render(); return; }
      if (btn.id === 'btn-vocab-add') { openVocabModal(null); return; }
      if (btn.id === 'btn-vocab-copy-csv') {
        const lines = activeQueue()
          .filter(x => !isWordShieldedByLockedPassages(x.word, x.passageId))
          .map(x => `${x.word}\t${x.gloss || ''}${x.sentence ? `\t${x.sentence}` : ''}`);
        if (!lines.length) { toast('当前没有可复制的生词记录（作答中篇目关联词条已屏蔽）'); return; }
        navigator.clipboard?.writeText(lines.join('\n')).then(() => toast(`已复制 ${lines.length} 条，可直接粘贴进手机「导入词表」`)).catch(() => toast('复制失败，请检查剪贴板权限'));
        return;
      }
      if (btn.id === 'btn-vocab-clear-synced') {
        if (!confirm('确认清理所有「手机已入队」的词吗？（手机里已同步的记录不受影响）')) return;
        const now = Date.now();
        for (const item of (state.vocab.collectedQueue || [])) {
          if (!item.deleted && item.consumedOnPhone) { item.deleted = true; item.updatedAt = now; }
        }
        saveState();
        markDirty('vocab-clear-synced');
        toast('已清理已入队记录');
        renderKeepScroll();
        return;
      }
      if (btn.dataset.vSpeak) { speakWord(btn.dataset.vSpeak, 'en-US'); return; }
      if (btn.dataset.vStar) {
        const item = activeQueue().find(x => SyncModel.normWord(x.word) === btn.dataset.vStar);
        if (item) { item.writingTag = !item.writingTag; item.updatedAt = Date.now(); saveState(); markDirty('vocab-star'); renderKeepScroll(); }
        return;
      }
      if (btn.dataset.vToggleSync) {
        const item = activeQueue().find(x => SyncModel.normWord(x.word) === btn.dataset.vToggleSync);
        if (item) {
          item.consumedOnPhone = !item.consumedOnPhone;
          item.updatedAt = Date.now();
          saveState();
          markDirty('vocab-toggle-sync');
          toast(item.consumedOnPhone ? '已标为手机已入队' : '已重置为待同步，下次同步将再次推入手机补学队列');
          renderKeepScroll();
        }
        return;
      }
      if (btn.dataset.vEdit) { openVocabModal(btn.dataset.vEdit); return; }
      if (btn.dataset.vDel) {
        const item = activeQueue().find(x => SyncModel.normWord(x.word) === btn.dataset.vDel);
        if (item) { item.deleted = true; item.consumedOnPhone = true; item.updatedAt = Date.now(); }
        saveState();
        markDirty('vocab-del');
        toast('已从生词队列移除');
        renderKeepScroll();
        return;
      }

      // Analytics / Sync Actions
      if (btn.dataset.anaScope) {
        analyticsScope = btn.dataset.anaScope;
        renderKeepScroll();
        return;
      }
      if (btn.id === 'btn-ana-switch-kaoyan1') {
        state.profile.examTrack = 'kaoyan1';
        state.profile.examDate = '2027-12-18';
        state.profile.updatedAt = Date.now();
        filterTier = preferredTierForTrack('kaoyan1');
        saveState();
        markDirty('switch-kaoyan1');
        toast('已切入 2028 考研英语一主线（2027-12-18）');
        render();
        return;
      }
      if (btn.id === 'btn-ana-return-vocab') { returnToVocabApp(); return; }
      if (btn.id === 'btn-ana-open-studynote') { openStudyNoteApp(); return; }
      if (btn.id === 'btn-gh-save-sync') {
        ghConfig.repo = document.getElementById('gh-repo')?.value.trim() || DEFAULT_GH_REPO;
        ghConfig.path = document.getElementById('gh-path')?.value.trim() || 'sync/study-state.json';
        ghConfig.token = document.getElementById('gh-token')?.value.trim() || '';
        authWarnShown = false;
        syncAuthErrorMsg = '';
        syncLastErrorMsg = '';
        saveGh();
        syncWithGitHub(false);
        return;
      }
      if (btn.id === 'btn-run-ai') { runAiDiagnosis(); return; }
      if (btn.id === 'btn-copy-pack') {
        if (activeLockedPassageIds().size) {
          toast('🔒 当前有未交卷篇目，为防泄底请在交卷后再复制诊断包');
          return;
        }
        const payload = buildDiagnosticPayload();
        const txt = `【大屏阅读 × 六级听力 × 手机词汇联合诊断包｜${payload.examProfile.label}】\n` + JSON.stringify(payload, null, 2);
        copyTextReliable(txt).then(() => toast('已复制完整诊断包（含听力+阅读+词汇），可直接粘贴给 GPT/Claude/Antigravity')).catch(() => toast('浏览器阻止了剪贴板访问，请检查权限'));
        return;
      }
      if (btn.id === 'btn-export-local') {
        const exportObj = {
          syncVersion: 1,
          updatedAt: Date.now(),
          profile: state.profile,
          vocab: state.vocab,
          reading: state.reading,
          listening: state.listening,
          suspectedDuplicates: Array.isArray(state.suspectedDuplicates) ? state.suspectedDuplicates : [],
          ...(state.examLiveBrief ? { examLiveBrief: state.examLiveBrief } : {}),
          customPassages: state.customPassages || [],
          lastAiReport: state.lastAiReport || '',
          lastAiAt: state.lastAiAt || 0,
        };
        const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `study-sync-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast('已导出完整本地备份 JSON（含自定义题包与 AI 报告）');
        return;
      }
      if (btn.id === 'btn-import-local') { document.getElementById('backup-file-input').click(); return; }
      return;
    }

    // Paragraph highlight, sentence evidence picking, OR word tap lookup
    const paraEl = e.target.closest('.para');
    if (paraEl && view === 'studio') {
      const pNum = Number(paraEl.dataset.para);
      if (highlightMode) {
        const list = (state.reading.highlights[currentPassageId] ||= []);
        const idx = list.indexOf(pNum);
        if (idx >= 0) list.splice(idx, 1);
        else list.push(pNum);
        saveState();
        markDirty('reading-highlight');
        renderKeepStudioScroll();
        return;
      }
      // Optional natural per-question evidence sentence tap
      if (evidenceTargetQ != null) {
        const selTxt = (window.getSelection()?.toString() || '').trim();
        if (/\s/.test(selTxt) && selTxt.length >= 4) return;
        const sentEl = e.target.closest('.sent');
        if (sentEl) {
          const p = passageById(currentPassageId);
          const sents = splitParagraphSentences(p, pNum - 1);
          const sid = sentEl.dataset.sid || '';
          const sentObj = sents.find(s => s.sid === sid) || {
            paraNo: pNum,
            sid,
            text: (sentEl.textContent || '').replace(/Q\d+/g, '').trim(),
            startOffset: Number(sentEl.dataset.start || 0),
            endOffset: Number(sentEl.dataset.end || 0),
          };
          const res = bindEvidenceForQuestion(evidenceTargetQ, {
            paraNo: pNum,
            sid: sentObj.sid,
            quote: sentObj.text,
            startOffset: sentObj.startOffset,
            endOffset: sentObj.endOffset,
          }, true);
          if (res) {
            toast(res.action === 'removed'
              ? `已取消 Q${evidenceTargetQ} 证据句 ${sentObj.sid}`
              : `📌 已将 ${sentObj.sid} 标为 Q${evidenceTargetQ} 证据句（可继续多选）`);
            renderKeepStudioScroll();
          }
          return;
        }
      }
      const tokEl = e.target.closest('.tok');
      if (tokEl) {
        // Ignore single-word click if user just dragged to select a multi-word phrase
        const selTxt = (window.getSelection()?.toString() || '').trim();
        if (/\s/.test(selTxt) && selTxt.length >= 4) return;
        const p = passageById(currentPassageId);
        openWordPop(tokEl.dataset.tok, p?.paragraphs?.[pNum - 1] || '');
      }
    } else if (view === 'studio') {
      const intSentEl = e.target.closest('.int-sent-en');
      const tokEl = intSentEl ? e.target.closest('.tok') : null;
      if (tokEl) {
        openWordPop(tokEl.dataset.tok, intSentEl.textContent || '');
      }
    }
  });

  // Category 1 guard: prevent long-press context menu word lookup leakage inside passage during pre-submit independent_test
  mainEl.addEventListener('contextmenu', e => {
    if (view === 'studio' && !currentAttempt() && e.target.closest('.para')) {
      const tokEl = e.target.closest('.tok');
      const raw = tokEl?.dataset?.tok || (window.getSelection()?.toString() || '').trim();
      if (isLookupBlockedNow(raw).blocked) {
        e.preventDefault();
        closeAndClearWordPop();
      }
    }
  });

  mainEl.addEventListener('mouseup', () => setTimeout(handleArticleSelection, 10));
  mainEl.addEventListener('touchend', () => setTimeout(handleArticleSelection, 60));
  mainEl.addEventListener('scroll', () => { if (!selBar.hidden) hideSelBar(); }, true);

  mainEl.addEventListener('input', e => {
    if (view === 'listening' && window.ListeningStudio?.handleInput(e)) return;
    if (e.target.id === 'vocab-search') {
      vocabSearch = e.target.value;
      const listEl = document.getElementById('vocab-list');
      if (listEl) listEl.innerHTML = renderVocabRows();
    } else if (e.target.id === 'lib-search') {
      libSearch = e.target.value;
      const gridEl = document.getElementById('lib-grid');
      if (gridEl) gridEl.innerHTML = renderLibraryCards();
    } else if (e.target.dataset.pnotePara) {
      if (!currentAttempt() && currentExamMode() === 'independent_test' && attemptsFor(currentPassageId).length > 0) return;
      const pno = Number(e.target.dataset.pnotePara);
      state.reading.paraNotes ||= {};
      state.reading.paraNotes[currentPassageId] ||= {};
      const val = e.target.value.trim();
      if (val) state.reading.paraNotes[currentPassageId][pno] = val;
      else delete state.reading.paraNotes[currentPassageId][pno];
      saveState();
      markDirty('para-note');
    }
  });

  mainEl.addEventListener('change', e => {
    if (view === 'today' && window.TodayCourseView?.handleChange(e)) return;
    if (e.target.id === 'ana-track') {
      state.profile.examTrack = e.target.value;
      state.profile.examDate = SyncModel.EXAM_TRACKS[e.target.value]?.defaultDate || state.profile.examDate;
      state.profile.updatedAt = Date.now();
      filterTier = preferredTierForTrack(e.target.value);
      saveState();
      markDirty('profile-track');
      renderKeepScroll();
    } else if (e.target.id === 'ana-date') {
      state.profile.examDate = e.target.value;
      state.profile.updatedAt = Date.now();
      saveState();
      markDirty('profile-date');
      renderKeepScroll();
    } else if (e.target.id === 'm-tier') {
      mistakeTier = e.target.value; render();
    } else if (e.target.id === 'm-type') {
      mistakeType = e.target.value; render();
    } else if (e.target.id === 'm-tag') {
      mistakeTag = e.target.value; render();
    } else if (e.target.id === 'm-lsec') {
      mistakeListenSection = e.target.value; render();
    } else if (e.target.id === 'm-ltag') {
      mistakeListenTag = e.target.value; render();
    } else if (e.target.dataset.noteQ) {
      const att = currentAttempt();
      if (!att) return;
      const item = att.items.find(x => x.no === Number(e.target.dataset.noteQ));
      if (item) { item.note = e.target.value; att.updatedAt = Date.now(); saveState(); markDirty('reading-note'); }
    } else if (e.target.dataset.mNoteAtt) {
      const att = state.reading.attempts.find(a => a.id === e.target.dataset.mNoteAtt);
      if (att && isPassageLocked(att.passageId)) return;
      const item = att?.items.find(x => x.no === Number(e.target.dataset.mNoteQ));
      if (item) { item.note = e.target.value; att.updatedAt = Date.now(); saveState(); markDirty('mistake-reading-note'); }
    } else if (e.target.dataset.mlNoteAtt) {
      const att = (state.listening.attempts || []).find(a => a.id === e.target.dataset.mlNoteAtt);
      const item = att?.items?.find(x => x.no === Number(e.target.dataset.mlNoteQ));
      if (item) { item.note = e.target.value; att.updatedAt = Date.now(); saveState(); markDirty('mistake-listening-note'); }
    }
  });

  // Custom Reading Pack Import
  document.getElementById('pack-file-input').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const list = Array.isArray(parsed) ? parsed : (parsed.passages || []);
      const valid = list.filter(p => p && p.id && p.title && Array.isArray(p.paragraphs) && Array.isArray(p.questions));
      if (!valid.length) throw new Error('JSON 中未找到合法阅读篇目');
      const map = new Map((state.customPassages || []).map(p => [p.id, p]));
      for (const p of valid) map.set(p.id, p);
      state.customPassages = [...map.values()];
      saveState();
      toast(`成功导入 ${valid.length} 篇阅读题`);
      render();
    } catch (err) {
      toast('题包导入失败：' + (err.message || 'JSON 格式不正确'));
    }
  });

  // Local Backup Merge Import
  document.getElementById('backup-file-input').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const remote = JSON.parse(await file.text());
      const merged = SyncModel.mergeBundles({ profile: state.profile, vocab: state.vocab, reading: state.reading, listening: state.listening, suspectedDuplicates: state.suspectedDuplicates || [], ...(state.examLiveBrief ? { examLiveBrief: state.examLiveBrief } : {}) }, remote);
      state.profile = merged.profile;
      state.vocab = Object.assign({ cards: {}, days: {}, events: [], personal: [], collectedQueue: [], earlyReviewPrefs: {} }, merged.vocab || {});
      state.reading = Object.assign({ attempts: [], highlights: {}, paraNotes: {}, masteredMistakes: {} }, merged.reading);
      state.listening = Object.assign({ attempts: [] }, merged.listening);
      state.suspectedDuplicates = Array.isArray(merged.suspectedDuplicates) ? merged.suspectedDuplicates : [];
      state.examLiveBrief = merged.examLiveBrief || null;
      if (Array.isArray(remote.customPassages) && remote.customPassages.length) {
        const cpMap = new Map((state.customPassages || []).map(p => [p.id, p]));
        for (const p of remote.customPassages) {
          if (p && p.id && p.title && Array.isArray(p.paragraphs) && Array.isArray(p.questions)) cpMap.set(p.id, p);
        }
        state.customPassages = [...cpMap.values()];
      }
      if (remote.lastAiReport && Number(remote.lastAiAt || 0) >= Number(state.lastAiAt || 0)) {
        state.lastAiReport = remote.lastAiReport;
        state.lastAiAt = Number(remote.lastAiAt || 0);
      }
      saveState();
      markDirty('backup-import');
      toast('已合并导入本地备份 JSON（含自定义题包与 AI 报告）');
      render();
    } catch {
      toast('备份文件格式不正确');
    }
  });

  // Expose bridge for Listening Studio, Today Course & Interactive Lab modules
  window.ReadingBridge = {
    state, saveState, markDirty, toast, esc, openWordPop, openVocabModal, openEssayModal,
    addWordRecord, updateBadges, syncWithGitHub, collectedSet, buildDiagnosticPayload,
    speakWord, stopWordSpeech, buildSpeechUrls,
    openReadingDeepLink, openLab, openExternalAppUri, applyRouteFromUrl, setView,
    setClockNowForTest: val => window.TodayCourseView?.setClockNowForTest?.(val),
    getNowMs: () => window.TodayCourseView?.getNowMs?.() ?? Date.now(),
    resolveToday: ymd => window.TodayCourseView?.resolveDay?.(ymd),
    deviceId: currentDeviceId,
    copyText: copyTextReliable,
    rerender: () => render(),
    rerenderKeepScroll: () => renderKeepScroll(),
  };
  window.ListeningStudio?.bindLocalInput();
  window.addEventListener('hashchange', () => {
    if (window.location.hash) applyRouteFromUrl(window.location.hash);
  });

  window.addEventListener('online', () => {
    if (isSyncConfigured() && hasUnsyncedChanges() && !syncing) {
      scheduleAutoPush('online');
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushOnLeave();
    } else if (document.visibilityState === 'visible' && view === 'today') {
      if (window.TodayCourseView?.checkMidnightRollover?.()) render();
    }
  });
  window.addEventListener('pagehide', flushOnLeave);
  window.addEventListener('beforeunload', flushOnLeave);

  function enterPhoneListenMode(persist = true) {
    if (persist) {
      try { localStorage.setItem(PHONE_MODE_KEY, '1'); } catch {}
    }
    document.body.classList.remove('phone-listen-mode');
    document.getElementById('phone-lock').hidden = true;
    document.getElementById('app').hidden = false;
    document.querySelectorAll('.top-tab[data-view="library"], .top-tab[data-view="studio"]').forEach(b => {
      b.hidden = false;
    });
    const guideBtn = document.getElementById('btn-phone-guide');
    if (guideBtn) guideBtn.hidden = false;
    mistakeSource = 'LISTENING';
    window.ListeningStudio?.restoreDraftIfAny?.();
    setView('listening');
  }

  function enterPhoneReadingMode() {
    try { localStorage.removeItem(PHONE_MODE_KEY); } catch {}
    document.body.classList.remove('phone-listen-mode');
    document.getElementById('phone-lock').hidden = true;
    document.getElementById('app').hidden = false;
    document.querySelectorAll('.top-tab[data-view="library"], .top-tab[data-view="studio"]').forEach(b => {
      b.hidden = false;
    });
    const guideBtn = document.getElementById('btn-phone-guide');
    if (guideBtn) guideBtn.hidden = false;
    setView(currentPassageId ? 'studio' : 'library');
  }

  document.getElementById('btn-phone-today')?.addEventListener('click', () => {
    document.body.classList.remove('phone-listen-mode');
    document.getElementById('phone-lock').hidden = true;
    document.getElementById('app').hidden = false;
    const guideBtn = document.getElementById('btn-phone-guide');
    if (guideBtn) guideBtn.hidden = false;
    setView('today');
  });
  document.getElementById('btn-phone-reading')?.addEventListener('click', enterPhoneReadingMode);
  document.getElementById('btn-phone-listen')?.addEventListener('click', () => enterPhoneListenMode(true));

  document.getElementById('btn-phone-guide')?.addEventListener('click', () => {
    window.ListeningStudio?.stopPlayback?.();
    document.body.classList.remove('phone-listen-mode');
    document.getElementById('app').hidden = true;
    document.getElementById('phone-lock').hidden = false;
  });

  updateApkDownloadUI();
  fetchApkVersionMeta();

  // All screen sizes (Tablet 1280x800 + Phone 390x844) now unlock full Reading + Intensive Reading + Listening + Today Course directly
  document.getElementById('phone-lock').hidden = true;
  document.getElementById('app').hidden = false;
  if (isPhone || window.innerWidth <= 720) {
    const guideBtn = document.getElementById('btn-phone-guide');
    if (guideBtn) guideBtn.hidden = false;
  }
  const routedByUrl = applyRouteFromUrl();
  if (!routedByUrl) {
    const restoreStudio = restoreReadingDraft();
    const restoreListening = !restoreStudio && Boolean(window.ListeningStudio?.restoreDraftIfAny?.());
    if (restoreStudio) setView('studio');
    else if (restoreListening) setView('listening');
    else if (isPhone) {
      let rememberedListen = false;
      try { rememberedListen = localStorage.getItem(PHONE_MODE_KEY) === '1'; } catch {}
      if (rememberedListen) enterPhoneListenMode(false);
      else render();
    } else {
      render();
    }
  }
  runStartupSilentPull();

  if (!isPhone && !routedByUrl) {
    // Gentle first-visit onboarding invite (Cite-Checkup style; never obstruct deep-linked studio/lab sessions)
    try {
      if (!localStorage.getItem(TOUR_FLAG)) {
        setTimeout(() => {
          if (!tourActive && view !== 'studio' && !localStorage.getItem(TOUR_FLAG)) tourInvite.hidden = false;
        }, 600);
      }
    } catch {}
  }
})();
