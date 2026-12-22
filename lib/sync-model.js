'use strict';

// Shared cross-device sync & exam-track analytics model used by both OPPO Android APK and Huawei Tablet Web.
const SyncModel = (() => {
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

  function eventDelta(event) {
    if (!event || typeof event !== 'object') return {};
    if (event.k === 'new') return { newWords: 1 };
    if (event.k === 'skip') return { skipped: 1 };
    if (event.k === 'relearn') return { relearns: 1 };
    if (event.k === 'review') return { reviews: 1, recallHits: Number(event.g >= 3) };
    if (event.k === 'quiz' && event.self) return { selfChecks: 1 };
    if (event.k === 'quiz') return event.u ? { quizzes: 1, unknowns: 1 } : { quizzes: 1, quizHits: Number(event.g >= 3) };
    return {};
  }

  function normWord(word) {
    return String(word || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function daysUntil(dateStr, now = Date.now()) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    const [y, m, d] = dateStr.split('-').map(Number);
    const target = Date.UTC(y, m - 1, d, 0, 0, 0) - 8 * 3_600_000;
    const todayStart = Math.floor((now + 8 * 3_600_000) / 86_400_000) * 86_400_000 - 8 * 3_600_000;
    return Math.round((target - todayStart) / 86_400_000);
  }

  function cardStamp(card) {
    if (!card || typeof card !== 'object') return 0;
    return Math.max(
      Number(card.history?.lastStudy || 0),
      Number(card.history?.lastReview || 0),
      Number(card.fsrs?.lastReview || 0),
      Number(card.updatedAt || 0)
    );
  }

  function pickCard(a, b) {
    if (!a) return b;
    if (!b) return a;
    const ta = cardStamp(a);
    const tb = cardStamp(b);
    if (ta !== tb) return tb > ta ? b : a;
    if ((b.reps || 0) !== (a.reps || 0)) return (b.reps || 0) > (a.reps || 0) ? b : a;
    if (Boolean(b.fsrs) !== Boolean(a.fsrs)) return b.fsrs ? b : a;
    return (b.due || 0) >= (a.due || 0) ? b : a;
  }

  function mergeBundles(local, remote) {
    const a = local && typeof local === 'object' ? local : {};
    const b = remote && typeof remote === 'object' ? remote : {};
    const examLiveBrief = pickExamLiveBrief(a.examLiveBrief, b.examLiveBrief);

    // 1. Profile (latest updatedAt wins)
    const pa = a.profile || {};
    const pb = b.profile || {};
    const profile = (pb.updatedAt || 0) > (pa.updatedAt || 0) ? { ...pa, ...pb } : { ...pb, ...pa };
    if (!EXAM_TRACKS[profile.examTrack]) profile.examTrack = 'cet6';
    if (!profile.examDate) profile.examDate = EXAM_TRACKS[profile.examTrack].defaultDate;

    // 2. Devices timestamps (monotonic per device)
    const devices = {};
    for (const dev of new Set([...Object.keys(b.devices || {}), ...Object.keys(a.devices || {})])) {
      devices[dev] = Math.max(Number(b.devices?.[dev] || 0), Number(a.devices?.[dev] || 0));
    }

    // 3. Vocab cards, events, days, personal, collectedQueue
    const va = a.vocab || {};
    const vb = b.vocab || {};
    const cards = { ...(vb.cards || {}) };
    for (const [id, card] of Object.entries(va.cards || {})) {
      cards[id] = pickCard(cards[id], card);
    }

    const eventMap = new Map();
    for (const ev of [...(vb.events || []), ...(va.events || [])]) {
      if (ev && ev.id && !eventMap.has(ev.id)) eventMap.set(ev.id, ev);
    }
    const allEvents = [...eventMap.values()].sort((x, y) => (x.t || 0) - (y.t || 0) || String(x.id).localeCompare(String(y.id)));

    // Recompute merged daily counts from deduplicated events, while preserving legacy day rows whose events were pruned.
    const daysFromEvents = {};
    for (const ev of allEvents) {
      if (ev.day == null) continue;
      const d = String(ev.day);
      const inc = eventDelta(ev);
      const row = daysFromEvents[d] || (daysFromEvents[d] = {});
      for (const [metric, count] of Object.entries(inc)) {
        if (count > 0) row[metric] = (row[metric] || 0) + count;
      }
    }
    const events = allEvents.slice(-8000);

    const days = {};
    const allDayKeys = new Set([...Object.keys(vb.days || {}), ...Object.keys(va.days || {}), ...Object.keys(daysFromEvents)]);
    for (const d of allDayKeys) {
      const rowA = va.days?.[d] || {};
      const rowB = vb.days?.[d] || {};
      const rowE = daysFromEvents[d] || {};
      const mergedDay = {};
      for (const metric of new Set([...Object.keys(rowA), ...Object.keys(rowB), ...Object.keys(rowE)])) {
        const legacyMax = Math.max(Number(rowA[metric] || 0), Number(rowB[metric] || 0));
        const val = Math.max(Number(rowE[metric] || 0), legacyMax);
        if (val > 0) mergedDay[metric] = val;
      }
      if (Object.keys(mergedDay).length) days[d] = mergedDay;
    }

    const personalMap = new Map();
    for (const item of [...(vb.personal || []), ...(va.personal || [])]) {
      if (!item || !item.word) continue;
      const key = normWord(item.word);
      const prev = personalMap.get(key);
      if (!prev || (item.updatedAt || 0) >= (prev.updatedAt || 0)) personalMap.set(key, item);
    }
    const personal = [...personalMap.values()];

    const queueMap = new Map();
    for (const item of [...(vb.collectedQueue || []), ...(va.collectedQueue || [])]) {
      if (!item || !item.word) continue;
      const key = normWord(item.word);
      const prev = queueMap.get(key);
      if (!prev) queueMap.set(key, { ...item });
      else {
        const prevTs = Math.max(prev.updatedAt || 0, prev.collectedAt || 0);
        const itemTs = Math.max(item.updatedAt || 0, item.collectedAt || 0);
        const newer = itemTs >= prevTs ? item : prev;
        const older = itemTs >= prevTs ? prev : item;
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
        });
      }
    }
    const collectedQueue = [...queueMap.values()].sort((x, y) => (y.collectedAt || 0) - (x.collectedAt || 0) || normWord(x.word).localeCompare(normWord(y.word)));

    // 3b. Daily writing short-sentence & collocation accumulation log (v4.1.0, optional & backward compatible)
    const wa = va.writingAccum && typeof va.writingAccum === 'object' ? va.writingAccum : null;
    const wb = vb.writingAccum && typeof vb.writingAccum === 'object' ? vb.writingAccum : null;
    let writingAccum = null;
    if (wa || wb) {
      const masteredSet = new Set([
        ...(Array.isArray(wb?.masteredIds) ? wb.masteredIds : []),
        ...(Array.isArray(wa?.masteredIds) ? wa.masteredIds : []),
      ].map(x => String(x || '').trim()).filter(Boolean));
      const byDay = {};
      for (const dk of new Set([...Object.keys(wb?.byDay || {}), ...Object.keys(wa?.byDay || {})])) {
        const cnt = Math.max(Number(wb?.byDay?.[dk] || 0), Number(wa?.byDay?.[dk] || 0));
        if (cnt > 0) byDay[dk] = Math.trunc(cnt);
      }
      writingAccum = {
        masteredIds: [...masteredSet].sort(),
        byDay,
        updatedAt: Math.max(Number(wb?.updatedAt || 0), Number(wa?.updatedAt || 0)),
      };
    }

    // 4. Reading attempts & highlights
    const ra = a.reading || {};
    const rb = b.reading || {};
    const attemptMap = new Map();
    for (const att of [...(rb.attempts || []), ...(ra.attempts || [])]) {
      if (!att || !att.id) continue;
      const prev = attemptMap.get(att.id);
      if (!prev || (att.updatedAt || att.submittedAt || 0) >= (prev.updatedAt || prev.submittedAt || 0)) {
        attemptMap.set(att.id, att);
      }
    }
    const attempts = [...attemptMap.values()].sort((x, y) => (y.submittedAt || 0) - (x.submittedAt || 0) || String(x.id).localeCompare(String(y.id)));

    const highlights = {};
    for (const pid of new Set([...Object.keys(rb.highlights || {}), ...Object.keys(ra.highlights || {})])) {
      highlights[pid] = [...new Set([...(rb.highlights?.[pid] || []), ...(ra.highlights?.[pid] || [])])];
    }

    const paraNotes = {};
    for (const pid of new Set([...Object.keys(rb.paraNotes || {}), ...Object.keys(ra.paraNotes || {})])) {
      paraNotes[pid] = { ...(rb.paraNotes?.[pid] || {}), ...(ra.paraNotes?.[pid] || {}) };
    }

    const masteredMistakes = { ...(rb.masteredMistakes || {}), ...(ra.masteredMistakes || {}) };

    // 5. Listening attempts (deduped by id, latest updatedAt wins, deterministic tie-break)
    const la = a.listening || {};
    const lb = b.listening || {};
    const listenMap = new Map();
    for (const att of [...(lb.attempts || []), ...(la.attempts || [])]) {
      if (!att || !att.id) continue;
      const prev = listenMap.get(att.id);
      if (!prev || (att.updatedAt || att.submittedAt || 0) >= (prev.updatedAt || prev.submittedAt || 0)) {
        listenMap.set(att.id, att);
      }
    }
    const listeningAttempts = [...listenMap.values()].sort((x, y) => (y.submittedAt || 0) - (x.submittedAt || 0) || String(x.id).localeCompare(String(y.id)));

    return {
      syncVersion: 1,
      updatedAt: Date.now(),
      devices,
      profile,
      vocab: { cards, events, days, personal, collectedQueue, ...(writingAccum ? { writingAccum } : {}) },
      reading: { attempts, highlights, paraNotes, masteredMistakes },
      listening: { attempts: listeningAttempts },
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
    return nb.updatedAt > na.updatedAt ? nb : na;
  }

  function readingSummary(attempts = [], vocabCards = {}, collectedQueue = []) {
    const list = Array.isArray(attempts) ? attempts : [];
    const byDifficulty = {};
    const byType = {};
    const byErrorTag = {};
    let totalQ = 0;
    let totalCorrect = 0;
    let totalSec = 0;
    let hesitantTotal = 0;
    let hesitantWrong = 0;
    const recentMistakes = [];

    for (const att of list) {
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

    // Cross-reference reading collected words with phone vocab SM-2 cards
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
      totalQuestions: totalQ,
      totalCorrect,
      accuracy: totalQ ? Math.round((totalCorrect / totalQ) * 1000) / 1000 : null,
      avgMinutesPerPassage: list.length ? Math.round((totalSec / list.length / 60) * 10) / 10 : null,
      hesitantTotal,
      hesitantWrong,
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

  function listeningSummary(attempts = []) {
    const list = Array.isArray(attempts) ? attempts : [];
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

  return { EXAM_TRACKS, ERROR_TAGS, LISTENING_ERROR_TAGS, QUESTION_TYPES, normWord, daysUntil, eventDelta, mergeBundles, normalizeExamLiveBrief, readingSummary, listeningSummary };
})();

if (typeof module !== 'undefined') module.exports = SyncModel;
