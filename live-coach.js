'use strict';

// Offline Gemini Live Voice Coach Prompt Engine for Reading Studio PWA (Desktop / Tablet / Mobile).
// Pure-function module: zero external dependencies, works 100% offline & in file:// standalone HTML.
const ReadingLiveCoach = (() => {
  const GEMINI_WEB_URL = 'https://gemini.google.com/app';

  const SOURCES = [
    {
      id: 'synced_today_collected',
      label: '今日词 + 阅读生词',
      shortLabel: '跨端同步今日词 + 阅读新收生词',
      desc: '优先抽取跨端同步的今日错词/复习词，以及平板阅读与听力新收生词',
    },
    {
      id: 'collected_only',
      label: '仅阅读生词',
      shortLabel: '仅平板阅读/听力收集生词',
      desc: '聚焦你在大屏精读与听力中亲手划选/收藏的生词与短语',
    },
    {
      id: 'weak_high_risk',
      label: '高频错词 / 高危词',
      shortLabel: '跨端高频错词与易忘高危词',
      desc: '按手机端遗忘次数与低熟练度降序抽取最易失分的高危词',
    },
    {
      id: 'exam_brief',
      label: '📄 真题批改弱点包',
      shortLabel: '真题批改弱点包（StudyNote / AI 批改）',
      desc: '自动带入云端同步的真题失分摘要、弱点熟词僻义、卡壳长难句与核心争议话题',
    },
  ];

  // Visual-first text coaching modes (default — built for visual-dominant readers).
  const MODES = [
    {
      id: 'visual_sentence',
      icon: '📝',
      label: '📝 语境造句与精批',
      duration: '10 分钟',
      desc: '图文文字互动：AI 出考研观点/微场景，你打字造句用词，逐句批搭配、语法与高分改写',
    },
    {
      id: 'visual_polysemy',
      icon: '🔍',
      label: '🔍 熟词僻义图文辨析',
      duration: '10 分钟',
      desc: '贴出外刊/考研真题风格英文原句，看句判断真实考义与作者态度，逐词拆解近义陷阱',
    },
    {
      id: 'visual_translate',
      icon: '✍️',
      label: '✍️ 考研翻译改写实战',
      duration: '10 分钟',
      desc: '中译英与长难句改写实战，强制融入本轮目标词，按考研英语一踩分点逐项点评',
    },
  ];

  // Optional secondary spoken/audio modes (tucked away, never pushed as default).
  const SPOKEN_MODES = [
    {
      id: 'dialogue',
      icon: '🗣️',
      label: '🗣️ 用词通关语音对话',
      duration: '10 分钟',
      desc: '可选纯语音：围绕高频话题开口用词（仅作辅助）',
    },
    {
      id: 'polysemy_qa',
      icon: '🎧',
      label: '🎧 熟词僻义盲听快答',
      duration: '10 分钟',
      desc: '可选纯语音：盲听英文短句答语境考义与感情色彩',
    },
    {
      id: 'bedtime_story',
      icon: '🌙',
      label: '🌙 睡前微故事磨耳朵',
      duration: '5 分钟',
      desc: '可选纯语音：用这批词串成 2 分钟轻松慢速英文微故事',
    },
  ];
  const ALL_MODES = MODES.concat(SPOKEN_MODES);

  const COUNTS = [8, 10, 15];

  const TRACKS = {
    kaoyan1: {
      id: 'kaoyan1',
      label: '考研英一',
      examName: '考研英语一',
      topicHint: 'Economist / Guardian 外刊议题、科技伦理、政策博弈、商业治理与文化批评',
    },
    cet6: {
      id: 'cet6',
      label: '六级参考',
      examName: '大学英语六级（CET-6）',
      topicHint: '校园科研、人工智能与效率、环保与可持续发展、职场与社会热点',
    },
  };

  function normWord(word) {
    return String(word || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function cleanText(s, maxLen = 68) {
    const t = String(s || '').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    return t.length > maxLen ? `${t.slice(0, maxLen - 1)}…` : t;
  }

  function beijingDayInfo(now = Date.now()) {
    const offset = 8 * 3_600_000;
    const d = new Date(now + offset);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    const epochDay = Math.floor((now + offset) / 86_400_000);
    const studyEpochDay = Math.floor((now + offset - 4 * 3_600_000) / 86_400_000);
    const startMs = epochDay * 86_400_000 - offset;
    return { dayStr: `${y}-${m}-${day}`, epochDay, studyEpochDay, startMs };
  }

  function defaultTrackFor(examTrack) {
    return examTrack === 'cet6' ? 'cet6' : 'kaoyan1';
  }

  function normalizeExamBrief(raw) {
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

  function buildDeckLookups(deckWords = []) {
    const byKey = new Map();
    const byId = new Map();
    for (const w of (Array.isArray(deckWords) ? deckWords : [])) {
      if (!w || !w.word) continue;
      const k = normWord(w.word);
      if (k && !byKey.has(k)) byKey.set(k, w);
      if (w.id != null) {
        byId.set(String(w.id), w);
        byId.set(`w:${k}`, w);
      }
    }
    return { byKey, byId };
  }

  function summarizeDeckGloss(deckWord) {
    if (!deckWord) return '';
    const gList = Array.isArray(deckWord.glosses) && deckWord.glosses.length
      ? deckWord.glosses
      : (Array.isArray(deckWord.cetGlosses) && deckWord.cetGlosses.length
        ? deckWord.cetGlosses
        : (Array.isArray(deckWord.cet4Glosses) ? deckWord.cet4Glosses : []));
    const cleaned = gList
      .map(x => String(x || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (!cleaned.length) return '';
    const picked = cleaned.slice(0, 2).join('；');
    return cleanText(picked, 44);
  }

  function resolveCardWordText(cardId, card, deckLookups, personalById, queueById) {
    if (card && card.word) return String(card.word).trim();
    const sid = String(cardId || '').trim();
    if (!sid) return '';
    if (deckLookups.byId.has(sid)) return deckLookups.byId.get(sid).word;
    if (personalById.has(sid)) return personalById.get(sid).word;
    if (queueById.has(sid)) return queueById.get(sid).word;
    if (sid.startsWith('w:')) return sid.slice(2).trim();
    return '';
  }

  function makeEntry(rawWord, opts, deckLookups, personalByKey, queueByKey) {
    const word = String(rawWord || '').replace(/\s+/g, ' ').trim();
    if (!word || !/[A-Za-z]/.test(word)) return null;
    const key = normWord(word);
    if (!key) return null;
    const dWord = deckLookups.byKey.get(key) || null;
    const pItem = personalByKey.get(key) || null;
    const qItem = queueByKey.get(key) || null;

    const customGloss = cleanText(opts.gloss || qItem?.gloss || pItem?.gloss || '', 54);
    const deckGloss = summarizeDeckGloss(dWord);
    const anchor = customGloss || deckGloss || '结合语境记忆核心考义';
    const senseCount = Array.isArray(dWord?.glosses) ? dWord.glosses.length : 0;

    return {
      key,
      word,
      anchor,
      note: cleanText(opts.note || '', 54),
      tag: opts.tag || '',
      isFallback: Boolean(opts.isFallback),
      writingTag: Boolean(opts.writingTag || qItem?.writingTag),
      lapses: Number(opts.lapses || 0),
      senseCount,
    };
  }

  function seededShuffle(arr, seed) {
    const out = arr.slice();
    let s = (Number(seed) || 1) >>> 0;
    if (s === 0) s = 1;
    for (let i = out.length - 1; i > 0; i--) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const j = s % (i + 1);
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function collectFallbackPassageVocab(passages, currentPassageId, deckLookups, personalByKey, queueByKey) {
    const list = Array.isArray(passages) ? passages : [];
    const ordered = [];
    const cur = currentPassageId ? list.find(p => p && p.id === currentPassageId) : null;
    if (cur) ordered.push(cur);
    for (const p of list) {
      if (p && p !== cur) ordered.push(p);
    }

    const out = [];
    const seen = new Set();
    let primaryPassageTitle = cur?.title || ordered[0]?.title || '';
    for (const p of ordered) {
      const kvs = Array.isArray(p?.studyPack?.keyVocab) ? p.studyPack.keyVocab : [];
      for (const kv of kvs) {
        if (!kv || !kv.word) continue;
        const entry = makeEntry(
          kv.word,
          {
            gloss: kv.gloss || '',
            note: kv.note || '',
            tag: cur && p === cur ? '当前文章核心词' : '真题核心词兜底',
            isFallback: true,
          },
          deckLookups,
          personalByKey,
          queueByKey
        );
        if (entry && !seen.has(entry.key)) {
          seen.add(entry.key);
          out.push(entry);
        }
      }
      if (out.length >= 60) break;
    }

    // Ultimate safety net if readingBank itself were ever unavailable
    if (out.length < 15) {
      const defaults = [
        ['posture', 'n. 立场，姿态；作秀（区别于 opinion / stance）'],
        ['compromise', 'v. 妥协；危及，损害（熟词僻义）'],
        ['address', 'v. 着手处理，解决（问题/顾虑）'],
        ['harbor', 'v. 心怀，暗藏（怀疑/怨恨）'],
        ['undermine', 'v. 逐渐削弱，暗中破坏（信任/根基）'],
        ['mitigate', 'v. 减轻，缓和（风险/负面影响）'],
        ['novel', 'adj. 新颖的，新奇的（熟词僻义）'],
        ['reserve', 'n. 保留态度，克制；v. 保留'],
        ['yield', 'v. 产生（收益/结果）；屈服，让步'],
        ['critical', 'adj. 至关重要的；批评的，挑剔的'],
        ['appropriate', 'v. 挪用，拨款（熟词僻义）；adj. 恰当的'],
        ['conduct', 'v. 实施，开展；n. 行为举止'],
        ['account', 'v. 解释，占比例（account for）；n. 描述'],
        ['appreciate', 'v. 充分意识到，理解；欣赏；增值'],
        ['exploit', 'v. 充分开发利用；剥削'],
      ];
      for (const [w, g] of defaults) {
        const entry = makeEntry(w, { gloss: g, tag: '高频核心词兜底', isFallback: true }, deckLookups, personalByKey, queueByKey);
        if (entry && !seen.has(entry.key)) {
          seen.add(entry.key);
          out.push(entry);
        }
      }
    }
    return { entries: out, passageTitle: primaryPassageTitle };
  }

  function pickWords(options = {}) {
    const state = options.state || {};
    const vocab = state.vocab || {};
    const passages = Array.isArray(options.passages) ? options.passages : [];
    const currentPassageId = options.currentPassageId || null;
    const deckWords = Array.isArray(options.deckWords) ? options.deckWords : [];
    const sourceId = SOURCES.some(s => s.id === options.sourceId) ? options.sourceId : 'synced_today_collected';
    const count = COUNTS.includes(Number(options.count)) ? Number(options.count) : 10;
    const seed = Number(options.seed || 0);
    const now = Number(options.now || Date.now());
    const excludeSet = new Set(
      (Array.isArray(options.excludeKeys) ? options.excludeKeys : Array.from(options.excludeKeys || []))
        .map(normWord)
        .filter(Boolean)
    );

    const deckLookups = buildDeckLookups(deckWords);
    const personalList = Array.isArray(vocab.personal) ? vocab.personal : [];
    const personalByKey = new Map();
    const personalById = new Map();
    for (const p of personalList) {
      if (!p || !p.word || p.archived) continue;
      const k = normWord(p.word);
      if (k) personalByKey.set(k, p);
      if (p.id != null) personalById.set(String(p.id), p);
    }

    const activeCollected = (Array.isArray(vocab.collectedQueue) ? vocab.collectedQueue : [])
      .filter(x => x && !x.deleted && x.word)
      .slice()
      .sort((a, b) => (Number(b.collectedAt || b.updatedAt || 0) - Number(a.collectedAt || a.updatedAt || 0)));

    const queueByKey = new Map();
    const queueById = new Map();
    for (const q of activeCollected) {
      const k = normWord(q.word);
      if (k && !queueByKey.has(k)) queueByKey.set(k, q);
      if (q.id != null) queueById.set(String(q.id), q);
      if (k) queueById.set(`w:${k}`, q);
    }

    const { dayStr, epochDay, studyEpochDay, startMs } = beijingDayInfo(now);
    const cardsObj = (vocab.cards && typeof vocab.cards === 'object') ? vocab.cards : {};
    const eventsArr = Array.isArray(vocab.events) ? vocab.events : [];

    // 1) Today's synced events (prioritize wrong/hard events first, then other today events)
    // Mobile sync schema: { id: "<eventUUID>", day: 20807 (epochDay), w: "w:posture" | "10", t: <ms>, g: 1..4 }
    const todayWrongWords = [];
    const todayOtherWords = [];
    const recentErrorWords = [];
    for (let i = eventsArr.length - 1; i >= 0; i--) {
      const ev = eventsArr[i];
      if (!ev || typeof ev !== 'object') continue;
      const rawW = String(ev.w ?? ev.wid ?? ev.cardId ?? '').trim();
      const rawWordField = typeof ev.word === 'string' ? ev.word.trim() : '';
      const directWord = (rawWordField && !rawWordField.startsWith('w:') && !/^\d+$/.test(rawWordField)) ? rawWordField : '';
      const wId = rawW || (directWord ? `w:${normWord(directWord)}` : '');
      const card = (wId && cardsObj[wId])
        || (wId && !wId.startsWith('w:') && cardsObj[`w:${normWord(wId)}`])
        || (directWord && cardsObj[`w:${normWord(directWord)}`])
        || null;
      const wText = directWord || resolveCardWordText(wId, card, deckLookups, personalById, queueById);
      if (!wText) continue;
      const evDayNum = Number(ev.day);
      const isToday = (ev.day != null && (String(ev.day) === dayStr || evDayNum === epochDay || evDayNum === studyEpochDay))
        || (Number(ev.t || 0) >= startMs);
      const isWrongOrHard = Boolean(ev.u) || (ev.g != null && Number(ev.g) <= 2) || ev.k === 'relearn';
      if (isToday) {
        if (isWrongOrHard) todayWrongWords.push({ word: wText, lapses: card?.lapses || 1, tag: '今日错词/难词' });
        else todayOtherWords.push({ word: wText, lapses: card?.lapses || 0, tag: '跨端今日词' });
      } else if (isWrongOrHard && recentErrorWords.length < 40) {
        recentErrorWords.push({ word: wText, lapses: card?.lapses || 1, tag: '近期错词' });
      }
    }

    // 2) Cards studied today + weak/high-risk cards
    const todayCards = [];
    const weakCards = [];
    for (const [cid, card] of Object.entries(cardsObj)) {
      if (!card || typeof card !== 'object') continue;
      const wText = resolveCardWordText(cid, card, deckLookups, personalById, queueById);
      if (!wText) continue;
      const lastTs = Math.max(Number(card.history?.lastStudy || 0), Number(card.history?.lastReview || 0), Number(card.updatedAt || 0));
      const lapses = Number(card.lapses || 0);
      const grade = card.grade != null ? Number(card.grade) : null;
      const ivl = Number(card.ivl || 0);
      const reps = Number(card.reps || 0);
      if (lastTs >= startMs) {
        todayCards.push({ word: wText, lapses, grade, lastTs, tag: '跨端今日词' });
      }
      if (lapses > 0 || grade === 1 || grade === 2 || (reps > 0 && ivl <= 2 && card.phase !== 'known')) {
        weakCards.push({ word: wText, lapses, grade: grade == null ? 3 : grade, due: Number(card.due || 0), tag: lapses > 0 ? `忘过 ${lapses} 次` : '高危易忘词' });
      }
    }
    todayCards.sort((a, b) => (b.lapses - a.lapses) || (b.lastTs - a.lastTs));
    weakCards.sort((a, b) => (b.lapses - a.lapses) || (a.grade - b.grade) || (a.due - b.due));

    // 3) Reading collected entries & optional examLiveBrief
    const examBrief = normalizeExamBrief(options.examLiveBrief || state.examLiveBrief);
    const briefWeakEntries = (examBrief?.weakWords || []).map(w => ({
      word: w.word,
      gloss: [w.meaning, w.note].filter(Boolean).join('；'),
      note: w.note || '',
      tag: '真题弱点词',
    }));
    const collectedEntries = activeCollected.map(item => ({
      word: item.word,
      gloss: item.gloss || '',
      writingTag: Boolean(item.writingTag),
      lapses: Number((cardsObj[item.id || `w:${normWord(item.word)}`])?.lapses || 0),
      tag: item.writingTag ? '★ 阅读写作词' : '阅读收集生词',
    }));

    // Build primary pool according to selected sourceId
    const primaryRaw = [];
    const secondaryRaw = [];
    if (sourceId === 'synced_today_collected') {
      primaryRaw.push(...todayWrongWords, ...collectedEntries, ...todayOtherWords, ...todayCards);
      secondaryRaw.push(...weakCards, ...recentErrorWords);
    } else if (sourceId === 'collected_only') {
      primaryRaw.push(...collectedEntries);
    } else if (sourceId === 'exam_brief') {
      primaryRaw.push(...briefWeakEntries);
      secondaryRaw.push(...weakCards, ...collectedEntries);
    } else {
      // weak_high_risk
      const lapsedCollected = collectedEntries.filter(x => x.lapses > 0);
      primaryRaw.push(...weakCards, ...todayWrongWords, ...recentErrorWords, ...lapsedCollected);
      secondaryRaw.push(...collectedEntries);
    }

    const dedupeAppend = (target, list, seenSet, isFallbackFlag) => {
      for (const raw of list) {
        const entry = makeEntry(
          raw.word,
          {
            gloss: raw.gloss || '',
            note: raw.note || '',
            tag: raw.tag || '',
            writingTag: raw.writingTag,
            lapses: raw.lapses,
            isFallback: Boolean(isFallbackFlag),
          },
          deckLookups,
          personalByKey,
          queueByKey
        );
        if (entry && !seenSet.has(entry.key)) {
          seenSet.add(entry.key);
          target.push(entry);
        }
      }
    };

    const seenAll = new Set();
    const primaryCandidates = [];
    dedupeAppend(primaryCandidates, primaryRaw, seenAll, false);

    const secondaryCandidates = [];
    dedupeAppend(secondaryCandidates, secondaryRaw, seenAll, false);

    const fb = collectFallbackPassageVocab(passages, currentPassageId, deckLookups, personalByKey, queueByKey);
    const fallbackCandidates = [];
    for (const entry of fb.entries) {
      if (!seenAll.has(entry.key)) {
        seenAll.add(entry.key);
        fallbackCandidates.push(entry);
      }
    }

    const activePrimary = primaryCandidates.filter(x => !excludeSet.has(x.key));
    const activeSecondary = secondaryCandidates.filter(x => !excludeSet.has(x.key));
    const activeFallback = fallbackCandidates.filter(x => !excludeSet.has(x.key));

    const pickBatch = (pool, needed, localSeed) => {
      if (!needed || !pool.length) return [];
      if (localSeed > 0 && pool.length > 1) {
        const windowSize = Math.min(pool.length, Math.max(needed * 3, 24));
        const headShuffled = seededShuffle(pool.slice(0, windowSize), localSeed);
        const combined = headShuffled.concat(pool.slice(windowSize));
        return combined.slice(0, needed);
      }
      return pool.slice(0, needed);
    };

    const chosen = [];
    const chosenPrimary = pickBatch(activePrimary, count, seed);
    chosen.push(...chosenPrimary);

    if (chosen.length < count && activeSecondary.length) {
      chosen.push(...pickBatch(activeSecondary, count - chosen.length, seed > 0 ? seed + 17 : 0));
    }

    let fallbackAdded = 0;
    if (chosen.length < count && activeFallback.length) {
      const fbPicked = pickBatch(activeFallback, count - chosen.length, seed > 0 ? seed + 31 : 0);
      fallbackAdded = fbPicked.length;
      chosen.push(...fbPicked);
    }

    // If user excluded almost everything, relax exclusions from fallback so pool is NEVER empty
    if (chosen.length === 0 && fallbackCandidates.length) {
      const emergency = fallbackCandidates.slice(0, count);
      fallbackAdded = emergency.length;
      chosen.push(...emergency);
    }

    let fallbackNote = '';
    if (sourceId === 'exam_brief' && !examBrief) {
      fallbackNote = '尚未同步真题批改弱点包（在 StudyNote 或平板交卷给 AI 批改并同步后自动出现），当前已为你兜底高危词与真题核心词。';
    } else if (fallbackAdded > 0) {
      const titleHint = fb.passageTitle ? `《${cleanText(fb.passageTitle, 20)}》等真题核心词` : '内置真题核心词';
      if (chosen.length === fallbackAdded) {
        fallbackNote = `当前词源暂无记录，已自动用${titleHint}兜底 ${fallbackAdded} 词（去划词或同步后会自动切回你的真实生词）。`;
      } else {
        fallbackNote = `已抽取 ${chosen.length - fallbackAdded} 个真实学习词，并用${titleHint}补齐其余 ${fallbackAdded} 词。`;
      }
    }

    return {
      words: chosen,
      primaryCount: chosen.length - fallbackAdded,
      fallbackCount: fallbackAdded,
      fallbackUsed: fallbackAdded > 0 || (sourceId === 'exam_brief' && !examBrief),
      fallbackNote,
      examBrief,
      totalCandidates: activePrimary.length + activeSecondary.length + activeFallback.length,
      passageTitle: fb.passageTitle,
    };
  }

  function buildPrompt(options = {}) {
    const words = Array.isArray(options.words) ? options.words : [];
    const mode = ALL_MODES.find(m => m.id === options.modeId) || MODES[0];
    const track = TRACKS[options.trackId] || TRACKS.kaoyan1;
    const sourceObj = SOURCES.find(s => s.id === options.sourceId) || SOURCES[0];
    const examBrief = options.sourceId === 'exam_brief' ? normalizeExamBrief(options.examBrief) : null;
    const isSpoken = SPOKEN_MODES.some(m => m.id === mode.id);

    const listLines = words.map((item, idx) => {
      const anchor = item.anchor ? ` — ${item.anchor}` : '';
      return `${idx + 1}. ${item.word}${anchor}`;
    }).join('\n');

    const briefBlock = [];
    if (examBrief) {
      briefBlock.push(isSpoken
        ? '【本次真题批改弱点包（请围绕以下真实失分点展开语音复盘）】'
        : '【本次真题批改弱点包（请围绕以下真实失分点展开图文精批）】');
      if (examBrief.paperTitle) briefBlock.push(`- 试卷：${examBrief.paperTitle}`);
      if (examBrief.summary) briefBlock.push(`- 失分摘要：${examBrief.summary}`);
      if (examBrief.debateTopic) briefBlock.push(`- 核心讨论话题：${examBrief.debateTopic}`);
      if (examBrief.hardSentences.length) {
        briefBlock.push('- 卡壳长难句：');
        examBrief.hardSentences.slice(0, 3).forEach((s, i) => briefBlock.push(`  ${i + 1}) ${s}`));
      }
      briefBlock.push('');
    }

    const header = [
      isSpoken
        ? `请你现在担任我的 ${track.examName} 语音陪练教练（接下来我会用语音模式与你对话）。`
        : `请你现在担任我的 ${track.examName} 图文实战教练（我是视觉阅读型考生，请全程用清晰文字排版互动，不要要求纯语音盲听）。`,
      `本次训练模式：${mode.label}（建议 ${mode.duration}）｜词源：${sourceObj.shortLabel}｜共 ${words.length} 词`,
      '',
      ...briefBlock,
      isSpoken
        ? '【本轮目标词清单（附中文考义锚点，供你精准纠偏，朗读提问时不要提前剧透中文）】'
        : '【本轮目标词清单（附中文考义锚点，供你出题与精准纠偏，出题时先别直接把答案泄出来）】',
      listLines || '（请先等待我补充词表）',
      '',
    ];

    let rules = [];
    if (mode.id === 'visual_sentence') {
      rules = [
        '【图文实战规则｜语境造句与精批】',
        `1. 每次只推进 1–2 个目标词：围绕 ${track.topicHint} 给我 1 个具体中文微观点/写作场景，让我打字造 1 句地道英文句子并用上指定目标词。`,
        '2. 我提交后，按「① 是否精准命中词义/搭配 → ② 语法与中式表达纠偏 → ③ 1 句考研英语一高分升级改写」三行精批，每轮控制在 120 字内，不写冗长讲义。',
        '3. 通过的词自动划掉并标注进度（如“已完成 2/' + words.length + ' 词”）；用混的词立刻让我换场景重造 1 句直到稳过。',
        '4. 全部通关后，输出 1 张「本轮必背搭配 + 高频纠偏」极简复盘表。',
        '',
        '收到后请直接抛出第 1 题（微场景 + 指定的 1 个目标词），我立刻打字作答！',
      ];
    } else if (mode.id === 'visual_polysemy') {
      rules = [
        '【图文实战规则｜熟词僻义图文辨析】',
        `1. 每次只考 1 个词：围绕 ${track.topicHint} 写出 1 句外刊/考研英语一难度的英文原句（加粗目标词），不给中文提示，让我打字写出该词在句中的准确考义与作者态度（正/负/中性）。`,
        '2. 我回答后，用 3 行以内点评：给出精准译法，点破与常见义或近义词（如 posture vs opinion / compromise 妥协 vs 危及）的考场陷阱，再立刻出下一题。',
        '3. 每完成 3 词报一次进度；答错的词在本轮末尾再换一句新语境复测 1 次。',
        '',
        '收到后请直接贴出第 1 句外刊例句（加粗目标词），我立刻作答！',
      ];
    } else if (mode.id === 'visual_translate') {
      rules = [
        '【图文实战规则｜考研翻译改写实战】',
        `1. 每次用 1–2 个目标词出一道微实战题（中译英短句，或给 1 句平庸英文让我用指定目标词做考研高分改写），话题贴近 ${track.topicHint}。`,
        '2. 我作答后，按考研英语一踩分点逐项批改：标出主干结构、固定搭配与逻辑衔接加分点，给 1 句可直接背诵的满分参考句。',
        '3. 全程文字清晰分点、节奏紧凑，每完成 3 词报进度；全部结束后汇总本轮最值得背诵的 3 句升级模板。',
        '',
        '收到后请直接给出第 1 道微翻译/改写题！',
      ];
    } else if (mode.id === 'polysemy_qa') {
      rules = [
        '【语音陪练规则｜熟词僻义快问快答】',
        `1. 每次只考 1 个词：围绕 ${track.topicHint} 现造 1 句简短地道的外刊/真题风格英文例句并清晰朗读，不要提前说中文，让我纯靠耳朵说出该词在这句话里的真实考义与感情色彩。`,
        '2. 我回答后，只用 1–2 句中英结合点评：答对立刻肯定并进入下一词；答偏或只答出常见义而漏掉熟词僻义/近义辨析（例如 posture vs opinion/stance），用 1 句人话点破差异并让我复述原句，再进下一词。',
        '3. 每次语音回复严格控制在 2–3 句以内，禁止输出长段讲义或项目符号列表；每完成 3 词顺口报一次进度（如“已完成 3/' + words.length + ' 词”）。',
        '4. 全部考完后，用 30 秒口头总结我最容易认混的 2 个词，直接收尾。',
        '',
        '收到后请先用一句简短英文打招呼并确认准备就绪，等我说“开始”后立刻抛出第 1 题！',
      ];
    } else if (mode.id === 'bedtime_story') {
      rules = [
        '【语音陪练规则｜睡前微故事磨耳朵】',
        `1. 请用上面全部 ${words.length} 个目标词，自然编一段约 2 分钟、轻松有趣的英文微故事（语境贴近生活或轻量 ${track.examName} 话题，不要枯燥说教）。`,
        '2. 请用舒缓、清晰的慢速英文朗读故事，读到每个目标词时稍微重读并略停半拍，帮助我凭耳朵在语境里自然记住意思，不要中途打断讲语法。',
        '3. 故事读完后，温和地问我是否需要 3 个极简口头回顾小问题；如果我说“直接睡”或“跳过”，立刻用一句温暖的晚安英文结束，零压力。',
        '',
        '收到后请先简短回复“微故事已准备好”，等我说“开始”就用温柔慢速直接开讲！',
      ];
    } else {
      rules = [
        '【语音陪练规则｜用词通关对话】',
        `1. 围绕 ${track.topicHint} 与我展开自然英文语音对话。每次回复严格 ≤ 2 句英文、语速清晰自然，禁止长篇大论或列提纲。`,
        '2. 每轮明确引导我在回答中自然用上清单里的 1 个目标词（可顺带给一个小语境问题帮我开口）；我用对后简短夸一句并自动消词（顺口提示进度如“已通关 2/' + words.length + '”），自然过渡到下一个词。',
        '3. 如果我用错搭配、时态或把近义词认混（如 posture vs opinion），立刻用 1 句中英双语精准纠偏，让我复述一遍正确表达后再继续。',
        '4. 如果我卡壳直接说了中文，立刻给我一句包含当前目标词的地道短英文，让我跟读一遍即可过关。',
        '5. 全部通关后，用 2 句话口头总结我今天用得最顺手的词和需要再巩固的词。',
        '',
        '收到后请先用一句简短英文打招呼，等我说“开始”就立刻抛出第 1 个话题并点出第 1 个目标词！',
      ];
    }

    return header.concat(rules).join('\n');
  }

  return {
    GEMINI_WEB_URL,
    SOURCES,
    MODES,
    SPOKEN_MODES,
    ALL_MODES,
    COUNTS,
    TRACKS,
    normWord,
    defaultTrackFor,
    pickWords,
    buildPrompt,
  };
})();

if (typeof window !== 'undefined') window.ReadingLiveCoach = ReadingLiveCoach;
if (typeof module !== 'undefined') module.exports = ReadingLiveCoach;
