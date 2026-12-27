'use strict';

const ReviewRules = (() => {
  const DAY = 86_400_000;
  const RETRY = 600_000;
  const BOUNDARY = 4 * 3_600_000;
  const OVERDUE_CIRCUIT_BREAKER = 80;
  const KAOYAN_FRESH_FLOOR = 15;
  const defaults = {
    newLimit: 20,
    reviewLimit: 200,
    reviewSoftCap: 60,
    makeupLimit: 25,
    weekStart: 1,
    autoSpeak: 'us',
    reviewBookScope: 'all',
  };
  const RATING_SCHEMA_VERSION = 2;
  const V430_RATING_SCHEMA_CUTOFF_MS = Date.parse('2026-12-25T00:00:00+08:00');
  const ZERO_SAMPLE_TEXT = '暂无样本';
  const LEGACY_GRADES_V1 = Object.freeze({ 1: '忘了', 2: '模糊', 3: '想起', 4: '简单' });
  const GRADES_V2 = Object.freeze({
    1: Object.freeze({ label: '忘了／没想对', short: '忘了', desc: '没想起目标义、想错了，或看到答案才认出来' }),
    2: Object.freeze({ label: '揭晓前费力想对', short: '费力想起', desc: '揭晓前想对目标义，但想了很久、明显吃力' }),
    3: Object.freeze({ label: '正常想对', short: '想起来了', desc: '揭晓前独立想对，正常用力。担心会忘点「想早点再练」' }),
    4: Object.freeze({ label: '轻松想对', short: '很轻松', desc: '迅速、明确、不靠提示想对' }),
  });
  const grades = { 1: '忘了／没想对', 2: '费力想起', 3: '想起来了', 4: '很轻松' };
  const metrics = ['newWords', 'reviews', 'relearns', 'recallHits', 'quizzes', 'quizHits', 'selfChecks', 'skipped', 'unknowns', 'recP', 'recG', 'recH', 'calP', 'calG', 'calH', 'ctxP', 'ctxG', 'ctxH', 'pendP'];

  // Official FSRS-4.5 / FSRS-5 default 19 weights with R = 0.87 target retention (optimal for long-horizon Kaoyan prep).
  const FSRS_W = [
    0.40255, 1.18385, 3.173, 15.69105,
    7.1949, 0.5345, 1.4604, 0.0046,
    1.54575, 0.1192, 1.01925, 1.9395,
    0.11, 0.29605, 2.2698, 0.2315,
    2.9898, 0.51655, 0.6621,
  ];
  const FSRS_TARGET_RETENTION = 0.87;
  const FSRS_DECAY = -0.5;
  const FSRS_FACTOR = Math.pow(0.9, 1 / FSRS_DECAY) - 1; // 19/81

  // Beijing 04:00 is 20:00 UTC on the preceding calendar date.
  const day = ms => Math.floor((ms + BOUNDARY) / DAY);
  const dayStart = ordinal => ordinal * DAY - BOUNDARY;
  const date = ordinal => new Date(ordinal * DAY).toISOString().slice(0, 10);
  const dateParts = ordinal => new Date(ordinal * DAY);
  const month = (year, monthIndex) => Date.UTC(year, monthIndex, 1) / DAY;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const round2 = v => Math.round(v * 100) / 100;

  function hash(value) {
    let result = 2166136261;
    for (const ch of String(value)) result = Math.imul(result ^ ch.charCodeAt(0), 16777619);
    return result >>> 0;
  }

  function fsrsInitDifficulty(grade) {
    return clamp(FSRS_W[4] - Math.exp(FSRS_W[5] * (grade - 1)) + 1, 1, 10);
  }

  function fsrsInitStability(grade) {
    return Math.max(0.1, FSRS_W[clamp(grade, 1, 4) - 1]);
  }

  function fsrsRetrievability(elapsedDays, stability) {
    const s = Math.max(0.1, Number(stability) || 0.1);
    const t = Math.max(0, Number(elapsedDays) || 0);
    return Math.pow(1 + FSRS_FACTOR * (t / s), FSRS_DECAY);
  }

  function fsrsInterval(stability, targetR = FSRS_TARGET_RETENTION) {
    const s = Math.max(0.1, Number(stability) || 0.1);
    const r = clamp(Number(targetR) || FSRS_TARGET_RETENTION, 0.7, 0.98);
    return (s / FSRS_FACTOR) * (Math.pow(r, 1 / FSRS_DECAY) - 1);
  }

  function fsrsNextDifficulty(d, grade) {
    const deltaD = -FSRS_W[6] * (grade - 3);
    const linear = d + deltaD * ((10 - d) / 9);
    const meanReverted = FSRS_W[7] * fsrsInitDifficulty(4) + (1 - FSRS_W[7]) * linear;
    return clamp(meanReverted, 1, 10);
  }

  function fsrsShortTermStability(s, grade) {
    return clamp(s * Math.exp(FSRS_W[17] * (grade - 3 + FSRS_W[18])), 0.1, 36500);
  }

  function fsrsRecallStability(d, s, r, grade) {
    const hardPenalty = grade === 2 ? FSRS_W[15] : 1;
    const easyBonus = grade === 4 ? FSRS_W[16] : 1;
    const inc = Math.exp(FSRS_W[8])
      * (11 - d)
      * Math.pow(Math.max(0.1, s), -FSRS_W[9])
      * (Math.exp(FSRS_W[10] * (1 - r)) - 1)
      * hardPenalty
      * easyBonus;
    return clamp(s * (1 + inc), 0.1, 36500);
  }

  function fsrsForgetStability(d, s, r) {
    const post = FSRS_W[11]
      * Math.pow(d, -FSRS_W[12])
      * (Math.pow(Math.max(0.1, s) + 1, FSRS_W[13]) - 1)
      * Math.exp(FSRS_W[14] * (1 - r));
    return clamp(Math.min(s, post), 0.1, 36500);
  }

  // Lazy-migrate any legacy SM-2 card into a clean FSRS { s, d, state, lastReview } state.
  // Explicitly heals SM-2 Ease Hell (ef=1.3 pinned cards) by mapping D <= 9.2 so recall immediately recovers.
  function ensureFsrs(card, now = Date.now()) {
    if (!card || card.phase === 'queued') {
      return { s: 0, d: round2(fsrsInitDifficulty(3)), state: 'new', lastReview: 0 };
    }
    const existing = card.fsrs;
    if (existing && typeof existing === 'object' && Number.isFinite(existing.s) && existing.s > 0 && Number.isFinite(existing.d)) {
      return {
        s: clamp(Number(existing.s), 0.1, 36500),
        d: clamp(Number(existing.d), 1, 10),
        state: ['new', 'learning', 'review', 'relearning'].includes(existing.state)
          ? existing.state
          : (card.phase === 'retry' ? 'relearning' : 'review'),
        lastReview: Number(existing.lastReview || card.history?.lastReview || card.history?.lastStudy || 0),
      };
    }
    const ivl = Math.max(0, Number(card.ivl || 0));
    const ef = clamp(Number(card.ef || 2.5), 1.3, 3.5);
    const lapses = Math.max(0, Number(card.lapses || 0));
    const inferredState = card.phase === 'retry' ? 'relearning' : (ivl > 0 || (card.reps || 0) > 0 ? 'review' : 'learning');
    // Convert legacy interval to equivalent FSRS stability at R=0.87 (avoiding 1-day Ease Hell collapse).
    const s = inferredState === 'relearning'
      ? Math.max(0.5, Math.min(2.0, ivl > 0 ? ivl * 0.5 : 0.6))
      : Math.max(1.0, ivl > 0 ? ivl / 1.15 : 1.0);
    const d = clamp(7.2 - ((ef - 1.3) / 1.7) * 4.2 + Math.min(1.6, lapses * 0.3), 1.5, 9.2);
    const lastReview = Number(
      card.history?.lastReview
      || card.history?.lastStudy
      || (card.due && ivl > 0 ? card.due - ivl * DAY : now - Math.max(1, ivl) * DAY)
    );
    return { s: round2(s), d: round2(d), state: inferredState, lastReview };
  }

  function retrievability(card, now = Date.now()) {
    if (!card || card.phase === 'queued' || (card.phase === 'known' && card.due > now)) return null;
    if (card.phase === 'retry') return 0.3;
    const f = ensureFsrs(card, now);
    const ivl = Math.max(1, card.ivl || 1);
    const last = f.lastReview || card.history?.lastStudy || (card.due - ivl * DAY);
    const elapsedDays = Math.max(0, (now - last) / DAY);
    return fsrsRetrievability(elapsedDays, Math.max(0.5, f.s));
  }

  function efFromDifficulty(d) {
    return round2(clamp(3.0 - (clamp(d, 1, 10) - 1) * (1.7 / 9), 1.3, 3.0));
  }

  function migrate(ratings, allowed, now) {
    const cards = {};
    for (const [id, rating] of Object.entries(ratings)) {
      if (!allowed.has(id) || !['known', 'review'].includes(rating)) continue;
      const known = rating === 'known';
      const ivl = known ? 7 : 0;
      cards[id] = {
        due: known ? dayStart(day(now) + 1 + hash(id) % 7) : now,
        ivl, ef: 2.5, reps: known ? 1 : 0, lapses: 0,
        phase: 'review', grade: null, legacy: true,
        fsrs: { s: known ? 6.0 : 0.8, d: known ? 4.5 : 5.5, state: known ? 'review' : 'learning', lastReview: known ? now - 3 * DAY : 0 },
      };
    }
    return cards;
  }

  function schedule(card, grade, now, id) {
    if (!grades[grade]) throw new Error('无效的评分');
    const fresh = !card || card.phase === 'queued';
    const retry = card?.phase === 'retry';
    const prevFsrs = ensureFsrs(card, now);
    const prevIvl = Math.max(0, Number(card?.ivl || 0));
    const lastTime = prevFsrs.lastReview || card?.history?.lastStudy || card?.history?.lastReview || (card?.due && prevIvl ? card.due - prevIvl * DAY : now);
    const elapsedDays = fresh ? 0 : Math.max(0, (now - lastTime) / DAY);
    const prevR = fresh ? 1 : fsrsRetrievability(elapsedDays, Math.max(0.1, prevFsrs.s));

    const next = {
      due: now,
      ivl: 0,
      ef: card?.ef || 2.5,
      reps: card?.reps || 0,
      lapses: card?.lapses || 0,
      phase: 'review',
      grade,
    };

    if (grade === 1) {
      const nextD = fresh ? fsrsInitDifficulty(1) : fsrsNextDifficulty(prevFsrs.d, 1);
      const nextS = fresh
        ? fsrsInitStability(1)
        : (retry || elapsedDays < 1 ? fsrsShortTermStability(prevFsrs.s, 1) : fsrsForgetStability(prevFsrs.d, prevFsrs.s, prevR));
      next.due = now + RETRY;
      next.phase = 'retry';
      next.reps = 0;
      if (!fresh && !retry) next.lapses++;
      next.ef = efFromDifficulty(nextD);
      next.fsrs = { s: round2(nextS), d: round2(nextD), state: fresh ? 'learning' : 'relearning', lastReview: now };
      return next;
    }

    // Compute FSRS candidate (s, d, interval) for grades 2 (Hard), 3 (Good), 4 (Easy) simultaneously
    // so the three recall buttons are guaranteed strictly monotonic (again < hard < good < easy).
    const calcFor = g => {
      let d;
      let s;
      if (fresh) {
        d = fsrsInitDifficulty(g);
        s = fsrsInitStability(g);
      } else if (retry) {
        d = fsrsNextDifficulty(prevFsrs.d, g);
        s = Math.max(fsrsInitStability(g) * 0.65, fsrsShortTermStability(Math.max(0.5, prevFsrs.s), g));
      } else if (elapsedDays < 1) {
        d = fsrsNextDifficulty(prevFsrs.d, g);
        s = fsrsShortTermStability(Math.max(0.5, prevFsrs.s), g);
      } else {
        d = fsrsNextDifficulty(prevFsrs.d, g);
        s = fsrsRecallStability(prevFsrs.d, Math.max(0.5, prevFsrs.s), prevR, g);
      }
      const rawIvl = Math.max(1, Math.round(fsrsInterval(s, FSRS_TARGET_RETENTION)));
      return { d, s, rawIvl };
    };

    const c2 = calcFor(2);
    const c3 = calcFor(3);
    const c4 = calcFor(4);

    let hard = c2.rawIvl;
    let good = c3.rawIvl;
    let easy = c4.rawIvl;

    if (fresh) {
      hard = Math.max(1, Math.min(2, hard));
      good = Math.max(hard + 1, Math.min(6, good));
      easy = Math.max(good + 1, Math.min(21, easy));
    } else if (retry) {
      hard = Math.max(1, Math.min(2, hard));
      good = Math.max(hard + 1, Math.min(4, good));
      easy = Math.max(good + 1, Math.min(7, easy));
    } else {
      // Explicitly break the old SM-2 g=2 1d/2d fixed-point deadlock (Math.round(1*1.2)=1):
      // any previously recalled review card rated Hard must advance >= max(2, prevIvl + 1 when prevIvl <= 2).
      const hardFloor = prevIvl <= 2 ? Math.max(2, prevIvl + 1) : Math.max(2, Math.round(prevIvl * 1.1));
      hard = Math.max(hardFloor, hard);
      // When overdue recall succeeds, ensure Good & Easy clearly reflect FSRS overdue stability boost.
      good = Math.max(hard + 1, good);
      easy = Math.max(good + 1, easy);
    }

    const ordered = [hard, good, easy].map((interval, index) => {
      if (fresh || retry || interval < 20) return interval;
      const jitter = 0.96 + (hash(`${id}:${day(now)}:${index + 2}`) % 81) / 1000;
      return Math.round(interval * jitter);
    });
    ordered[0] = clamp(ordered[0], 1, 363);
    ordered[1] = clamp(Math.max(ordered[0] + 1, ordered[1]), 2, 364);
    ordered[2] = clamp(Math.max(ordered[1] + 1, ordered[2]), 3, 365);

    const chosen = [c2, c3, c4][grade - 2];
    next.ivl = ordered[grade - 2];
    // Keep FSRS stability consistent with any floor/monotonicity clamp so subsequent recalls stay smooth.
    const minSForIvl = next.ivl / ((Math.pow(FSRS_TARGET_RETENTION, 1 / FSRS_DECAY) - 1) / FSRS_FACTOR);
    const finalS = round2(Math.max(chosen.s, minSForIvl * 0.95));
    const finalD = round2(chosen.d);
    next.reps = (card?.reps || 0) + 1;
    next.ef = efFromDifficulty(finalD);
    next.due = dayStart(day(now) + next.ivl);
    next.fsrs = { s: finalS, d: finalD, state: 'review', lastReview: now };
    return next;
  }

  const eventKind = card => !card || card.phase === 'queued' ? 'new' : card.phase === 'retry' ? 'relearn' : 'review';

  function skipKnown(card, now, id) {
    const kind = eventKind(card);
    if (kind !== 'new' && kind !== 'review') return null;
    const interval = Math.max(90, card?.ivl || 0);
    const extraDays = hash(`${id}:${day(now)}:known`) % (Math.floor(interval * 0.05) + 1);
    const prevF = ensureFsrs(card, now);
    return {
      due: dayStart(day(now) + interval + extraDays),
      ivl: interval,
      ef: Math.max(3.0, card?.ef || 3.0),
      reps: Math.max(1, card?.reps || 0),
      lapses: card?.lapses || 0,
      phase: 'known',
      grade: card?.grade ?? null,
      fsrs: { s: round2(Math.max(prevF.s || 0, interval * 0.85)), d: round2(Math.min(prevF.d || 3.0, 3.0)), state: 'review', lastReview: now },
      ...(card?.history ? { history: card.history } : {}),
    };
  }

  function practiceMiss(card, now) {
    if (!card) return { due: now, ivl: 0, ef: 2.5, reps: 0, lapses: 0, phase: 'queued', grade: null };
    if (card.phase === 'retry') return card;
    return { ...card, due: Math.min(card.due, now) };
  }

  function queue(cards, available, newIds, events, settings, now, reviewScope = null, archivedIds = null, extraReviewCap = 0, options = null) {
    const reviewCount = new Set(events.filter(event => event.k === 'review').map(event => event.w)).size;
    const newCount = events.filter(event => event.k === 'new').length;
    const makeupDone = events.filter(event => event.k === 'new' && (event.m || settings.newLimit === 0)).length;
    const freshDone = events.filter(event => event.k === 'new' && !event.m).length;
    const hardLimit = Math.max(0, Math.trunc(Number(settings.reviewLimit ?? defaults.reviewLimit)));
    const baseSoftCap = settings.reviewSoftCap != null && Number.isFinite(Number(settings.reviewSoftCap))
      ? Math.max(10, Math.trunc(Number(settings.reviewSoftCap)))
      : defaults.reviewSoftCap;
    const boost = Math.max(0, Math.trunc(Number(extraReviewCap) || 0));
    const effectiveReviewLimit = Math.min(hardLimit, baseSoftCap + boost);
    const capacity = Math.max(0, effectiveReviewLimit - reviewCount);
    const useScope = settings.reviewBookScope === 'current' && reviewScope && typeof reviewScope.has === 'function';
    const hasArchived = archivedIds && typeof archivedIds.has === 'function';
    const retry = [];
    const waiting = [];
    const reviews = [];
    let scopeSkippedDue = 0;
    for (const [id, card] of Object.entries(cards)) {
      if (!available.has(id)) continue;
      if (hasArchived && archivedIds.has(id)) continue;
      const item = { id, due: card.due };
      if (card.phase === 'retry') (card.due <= now ? retry : waiting).push(item);
      else if (card.due <= now) {
        if (card.phase !== 'queued' && useScope && !reviewScope.has(id)) {
          scopeSkippedDue++;
          continue;
        }
        reviews.push(item);
      }
    }
    const byDue = (a, b) => a.due - b.due || a.id.localeCompare(b.id);
    retry.sort(byDue);
    waiting.sort(byDue);
    reviews.sort(byDue);
    const due = reviews.filter(item => cards[item.id].phase !== 'queued');
    const selected = due.slice(0, capacity);
    const makeup = reviews.filter(item => cards[item.id].phase === 'queued');
    // Automatic new-card circuit breaker: if overdue due cards > 80, pause fresh new cards unless a Kaoyan floor is granted.
    const overdueCount = due.length;
    const circuitBreakerActive = overdueCount > OVERDUE_CIRCUIT_BREAKER;
    const freshFloor = Math.max(0, Math.trunc(Number(options?.freshFloor) || 0));
    const kaoyanFloorActive = circuitBreakerActive && freshFloor > 0 && settings.newLimit > 0;
    // Decouple makeup queue (tablet-synced / imported / Kaoyan 120 polysemy) from newLimit so newLimit=0 never starves them.
    const hasExplicitMakeup = settings.makeupLimit != null && Number.isFinite(Number(settings.makeupLimit));
    const makeupCap = hasExplicitMakeup
      ? Math.max(0, Math.trunc(Number(settings.makeupLimit)))
      : Math.max(defaults.makeupLimit, Number(settings.newLimit) || 0);
    const effectiveMakeupCap = kaoyanFloorActive && options?.makeupCapOnBreaker != null
      ? Math.min(makeupCap, Math.max(0, Math.trunc(Number(options.makeupCapOnBreaker))))
      : makeupCap;
    const makeupAllowance = Math.max(0, effectiveMakeupCap - makeupDone);
    const queued = makeup.slice(0, makeupAllowance);
    const freshAllowance = circuitBreakerActive
      ? (kaoyanFloorActive ? Math.max(0, Math.min(settings.newLimit, freshFloor) - freshDone) : 0)
      : Math.max(0, settings.newLimit - freshDone);
    const fresh = newIds.filter(id => !cards[id] && !(hasArchived && archivedIds.has(id))).slice(0, freshAllowance);
    return {
      retry, waiting, selected, queued, fresh, reviewCount, newCount,
      overdueCount,
      effectiveReviewLimit,
      softCapReached: due.length > selected.length && effectiveReviewLimit < hardLimit,
      circuitBreakerActive,
      kaoyanFloorActive,
      reviewBacklog: due.length - selected.length,
      makeupBacklog: makeup.length - queued.length,
      scopeSkippedDue,
    };
  }

  const VALID_CAPS = new Set(['recognition', 'recall', 'context', 'enqueue', 'skip', 'early_recheck']);
  const LEGACY_ENQUEUE_RE = /^(?:imp|sprint|kaoyan|mark|note|ear):/;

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

  function formatMetricPct(num, den) {
    if (!den || den <= 0) return { numerator: 0, denominator: 0, rate: null, pct: null, display: ZERO_SAMPLE_TEXT };
    const r = Math.round((num / den) * 1000) / 1000;
    const pct = Math.round((num / den) * 1000) / 10;
    return { numerator: num, denominator: den, rate: r, pct, display: `${pct.toFixed(1)}% (${num}/${den})` };
  }

  function analyzeFourGrades(events = [], opts = {}) {
    const list = Array.isArray(events) ? events : [];
    const options = opts && typeof opts === 'object' ? opts : {};
    let flipTotal = 0;
    let reviewCount = 0;
    let relearnCount = 0;
    let newCount = 0;
    const reviewGradeDist = [0, 0, 0, 0];
    const uniqueWords = new Set();
    let smoothNum = 0;
    let v2ReviewDen = 0;
    let selfRecallInclHardNum = 0;
    let hardG2Num = 0;
    let legacyReviewCount = 0;
    let legacyG2Count = 0;
    const flipsByDayWord = new Map();

    for (const ev of list) {
      if (!ev || typeof ev !== 'object') continue;
      if (ev.earlyRecheck || ev.mode === 'early_recheck' || ev.cap === 'early_recheck') continue;
      if (ev.cap === 'enqueue' || ev.cap === 'skip') continue;
      const d = ev.day != null ? Number(ev.day) : (ev.t ? day(Number(ev.t)) : null);
      if (options.day != null && d !== Number(options.day)) continue;
      if (options.startDay != null && (d == null || d < Number(options.startDay))) continue;
      if (options.endDay != null && (d == null || d >= Number(options.endDay))) continue;
      if (ev.k !== 'new' && ev.k !== 'review' && ev.k !== 'relearn') continue;

      flipTotal++;
      if (ev.w != null) uniqueWords.add(String(ev.w));
      const g = Math.trunc(Number(ev.g || 0));
      const schemaV = resolveRatingSchemaVersion(ev);

      if (ev.k === 'review') {
        reviewCount++;
        if (g >= 1 && g <= 4) reviewGradeDist[g - 1]++;
        if (g >= 3) smoothNum++;
        if (schemaV >= 2) {
          v2ReviewDen++;
          if (g >= 2) selfRecallInclHardNum++;
          if (g === 2) hardG2Num++;
        } else {
          legacyReviewCount++;
          if (g === 2) legacyG2Count++;
        }
      } else if (ev.k === 'relearn') {
        relearnCount++;
      } else if (ev.k === 'new') {
        newCount++;
      }

      if (ev.w != null && d != null) {
        const key = `${d}|${ev.w}`;
        let seq = flipsByDayWord.get(key);
        if (!seq) { seq = []; flipsByDayWord.set(key, seq); }
        seq.push({ t: Number(ev.t || 0), g, k: ev.k, id: String(ev.id || '') });
      }
    }

    const promotedWordIds = [];
    for (const [key, seq] of flipsByDayWord.entries()) {
      seq.sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));
      let sawG1 = false;
      let promoted = false;
      for (const item of seq) {
        if (item.g === 1) sawG1 = true;
        else if (sawG1 && item.g === 2) { promoted = true; break; }
      }
      if (promoted) {
        const wid = key.slice(key.indexOf('|') + 1);
        if (!promotedWordIds.includes(wid)) promotedWordIds.push(wid);
      }
    }
    promotedWordIds.sort();

    return {
      windowLabel: typeof options.windowLabel === 'string' ? options.windowLabel : '',
      ratingSchemaVersion: RATING_SCHEMA_VERSION,
      flipTotal,
      uniqueWords: uniqueWords.size,
      newCount,
      reviewCount,
      relearnCount,
      reviewGradeDist,
      smoothRecallGte3: {
        label: '顺利想起率（g>=3）',
        ...formatMetricPct(smoothNum, reviewCount),
      },
      selfRatedRecallInclHard: {
        label: '自评想起率（含费力 g>=2）',
        ...formatMetricPct(selfRecallInclHardNum, v2ReviewDen),
      },
      hardShareG2: {
        label: '费力想起占比（g==2）',
        ...formatMetricPct(hardG2Num, v2ReviewDen),
      },
      sameDayPromoted1To2: {
        label: '同日 1→2 提升（不计为隔日记住）',
        count: promotedWordIds.length,
        wordIds: promotedWordIds,
        isNextDayMastered: false,
      },
      legacy: {
        reviewCount: legacyReviewCount,
        legacyG2Count,
        note: legacyG2Count > 0 ? '旧版评分 schema 中 g=2 原义为「模糊」，不追溯改写为想对。' : '',
      },
      zeroSampleText: ZERO_SAMPLE_TEXT,
    };
  }

  function classifyEvent(event) {
    if (!event || typeof event !== 'object') return { cap: 'unknown', gradable: false, pending: false, correct: null };
    if (event.earlyRecheck || event.mode === 'early_recheck' || event.cap === 'early_recheck') {
      return { cap: 'early_recheck', gradable: false, pending: false, correct: null };
    }
    if (typeof event.cap === 'string' && VALID_CAPS.has(event.cap)) {
      const cap = event.cap;
      const grader = typeof event.grader === 'string'
        ? event.grader
        : (cap === 'enqueue' ? 'none' : event.self ? 'self' : (event.k === 'quiz' ? 'system' : 'self'));
      const pending = grader === 'pending_ai';
      const nonGradable = cap === 'enqueue' || cap === 'skip' || cap === 'early_recheck' || pending || event.k === 'new' || event.k === 'review' || event.k === 'relearn';
      const gradable = nonGradable ? false : (typeof event.gradable === 'boolean' ? event.gradable : (grader === 'system' || grader === 'ai'));
      const correct = gradable ? Boolean(!event.u && Number(event.g) >= 3) : null;
      return { cap, gradable, pending, correct };
    }
    if (event.k === 'skip') return { cap: 'skip', gradable: false, pending: false, correct: null };
    if (event.k === 'new' || event.k === 'review' || event.k === 'relearn') return { cap: 'recall', gradable: false, pending: false, correct: null };
    if (event.k === 'quiz') {
      if (typeof event.id === 'string' && LEGACY_ENQUEUE_RE.test(event.id)) return { cap: 'enqueue', gradable: false, pending: false, correct: null };
      if (event.q != null) return { cap: 'context', gradable: true, pending: false, correct: Boolean(!event.u && Number(event.g) >= 3) };
      if (event.self) return { cap: 'unknown', gradable: false, pending: false, correct: null };
      return { cap: 'unknown', gradable: true, pending: false, correct: Boolean(!event.u && Number(event.g) >= 3) };
    }
    return { cap: 'unknown', gradable: false, pending: false, correct: null };
  }

  function delta(event) {
    if (!event || typeof event !== 'object') return {};
    const cls = classifyEvent(event);
    if (cls.cap === 'early_recheck') return {};
    const out = {};
    if (event.k === 'new') out.newWords = 1;
    else if (event.k === 'skip') out.skipped = 1;
    else if (event.k === 'relearn') out.relearns = 1;
    else if (event.k === 'review') { out.reviews = 1; if (Number(event.g) >= 3) out.recallHits = 1; }
    else if (event.k === 'quiz') {
      if (cls.cap === 'enqueue') return {};
      if (cls.pending) { out.calP = 1; out.pendP = 1; return out; }
      if (event.self) out.selfChecks = 1;
      else if (event.u) { out.quizzes = 1; out.unknowns = 1; }
      else { out.quizzes = 1; if (Number(event.g) >= 3) out.quizHits = 1; }
    } else return {};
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

  function firstOfWeek(ordinal, weekStart = 1) {
    return ordinal - (dateParts(ordinal).getUTCDay() - weekStart % 7 + 7) % 7;
  }

  function periodRange(type, now, weekStart = 1) {
    const today = day(now);
    const calendar = dateParts(today);
    const y = calendar.getUTCFullYear();
    const m = calendar.getUTCMonth();
    if (type === 'week') {
      const boundary = firstOfWeek(today, weekStart);
      return { type, start: boundary - 7, end: boundary, prevStart: boundary - 14, prevEnd: boundary - 7 };
    }
    if (type === 'month') return { type, start: month(y, m - 1), end: month(y, m), prevStart: month(y, m - 2), prevEnd: month(y, m - 1) };
    const prev = month(y, m - 1);
    const start = month(y, m);
    return { type: 'monthToDate', start, end: today + 1, prevStart: prev, prevEnd: Math.min(start, prev + today - start + 1) };
  }

  const rate = (hits, total) => total ? hits / total : null;
  const studied = row => row && ['newWords', 'reviews', 'relearns', 'quizzes', 'selfChecks', 'skipped', 'pendP'].some(key => row[key] > 0);
  function sumDays(days, start, end) {
    const total = { studyDays: 0, ...Object.fromEntries(metrics.map(key => [key, 0])) };
    for (let ordinal = start; ordinal < end; ordinal++) {
      const row = days[ordinal];
      if (!row) continue;
      if (studied(row)) total.studyDays++;
      for (const key of metrics) total[key] += row[key] || 0;
    }
    return total;
  }

  function streak(days, now) {
    let ordinal = day(now);
    if (!studied(days[ordinal])) ordinal--;
    let count = 0;
    while (studied(days[ordinal--])) count++;
    return count;
  }

  function report(days, events, range) {
    const totals = sumDays(days, range.start, range.end);
    const previous = sumDays(days, range.prevStart, range.prevEnd);
    const difficult = new Map();
    const confusions = new Map();
    for (const e of events) {
      if (e.cap === 'enqueue' || e.grader === 'pending_ai' || e.earlyRecheck || e.cap === 'early_recheck' || e.mode === 'early_recheck') continue;
      if (e.g <= 2 && !e.self) {
        const item = difficult.get(e.w) || { id: e.w, mistakes: 0, lapses: 0, last: 0 };
        item.mistakes++;
        if (e.k === 'review' && e.g === 1) item.lapses++;
        item.last = Math.max(item.last, e.t);
        difficult.set(e.w, item);
      }
      if (e.k === 'quiz' && e.g === 1 && !e.self && !e.u && e.c && e.c !== e.w) {
        const key = JSON.stringify([e.w, e.c]);
        const pair = confusions.get(key) || { target: e.w, chosen: e.c, times: 0 };
        pair.times++;
        confusions.set(key, pair);
      }
    }
    const daily = Array.from({ length: range.end - range.start }, (_, i) => {
      const ordinal = range.start + i;
      const row = days[ordinal] || {};
      return { date: date(ordinal), reviews: row.reviews || 0, newWords: row.newWords || 0,
        relearns: row.relearns || 0, quizzes: row.quizzes || 0, skipped: row.skipped || 0, unknowns: row.unknowns || 0 };
    });
    const fourGradeSummary = analyzeFourGrades(events, {
      startDay: range.start,
      endDay: range.end,
      windowLabel: `${date(range.start)} ~ ${date(range.end - 1)}`,
    });
    const smoothRecallRate = rate(totals.recallHits, totals.reviews);
    return { period: { type: range.type, start: date(range.start), end: date(range.end - 1) }, totals, daily,
      accuracy: {
        recallRate: smoothRecallRate,
        smoothRecallRate,
        smoothRecallLabel: '顺利想起率（g>=3）',
        selfRatedRecallInclHardRate: fourGradeSummary.selfRatedRecallInclHard.rate,
        hardShareG2Rate: fourGradeSummary.hardShareG2.rate,
        zeroSampleText: ZERO_SAMPLE_TEXT,
        quizRate: rate(totals.quizHits, totals.quizzes),
        prevRecallRate: rate(previous.recallHits, previous.reviews),
      },
      fourGradeSummary,
      hardestWords: [...difficult.values()].sort((a, b) => b.lapses - a.lapses || b.mistakes - a.mistakes || b.last - a.last).slice(0, 20),
      confusions: [...confusions.values()].sort((a, b) => b.times - a.times).slice(0, 10),
      missedQuiz: events.filter(event => event.k === 'quiz' && event.g === 1 && !event.self && event.cap !== 'enqueue' && event.grader !== 'pending_ai' && !event.earlyRecheck && event.cap !== 'early_recheck' && event.mode !== 'early_recheck').sort((a, b) => b.t - a.t).slice(0, 8)
        .map(event => ({ id: event.w, question: event.q, time: event.day })) };
  }

  // Convenience wrapper around untouched FSRS schedule() for cross-device callers (e.g., Tablet fastvocab).
  // Produces canonical next card with updated history, canonical v2 event record, and daily metric delta.
  function score(card, grade, now = Date.now(), id = '', opts = {}) {
    const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const g = Math.trunc(Number(grade));
    const wordId = String(id || '');
    const options = opts && typeof opts === 'object' ? opts : {};
    const kind = eventKind(card);
    const next = schedule(card, g, ts, wordId);
    const prevRev = Number(card?.fsrs?.lastReview || card?.history?.lastReview || 0);
    const dev = String(options.device || options.dev || '').trim();
    const eid = String(options.eventId || options.id || `fv:${wordId}:${ts}:${Math.random().toString(36).slice(2, 7)}`).trim();
    const dayOrdinal = day(ts);
    const event = {
      id: eid,
      t: ts,
      day: dayOrdinal,
      w: wordId,
      k: kind,
      g,
      ...(options.book ? { b: String(options.book) } : {}),
      ratingSchemaVersion: RATING_SCHEMA_VERSION,
      cap: 'recall',
      mode: String(options.mode || 'card_flip_recall'),
      hasOptions: false,
      sawAnswerFirst: false,
      grader: 'self',
      gradable: false,
      ...(dev ? { dev, ek: `rev:${dev}:${eid}` } : {}),
      ...(prevRev ? { prevRev } : {}),
      ...(card?.phase === 'queued' ? { m: 1 } : {}),
    };
    const prevHist = card && card.history && typeof card.history === 'object' ? card.history : null;
    const recent = Array.isArray(prevHist?.recent) ? prevHist.recent.slice(-7) : [];
    recent.push({ t: ts, k: kind, g });
    next.history = {
      firstSeen: Number(prevHist?.firstSeen || ts),
      lastStudy: ts,
      lastReview: (kind === 'review' || kind === 'relearn') ? ts : Number(prevHist?.lastReview || ts),
      reviews: Number(prevHist?.reviews || 0) + (kind === 'review' ? 1 : 0),
      lapses: Number(prevHist?.lapses || 0) + (kind === 'review' && g === 1 ? 1 : 0),
      recent,
    };
    const dayDelta = delta(event);
    return { card: next, nextCard: next, event, kind, dayDelta, dayOrdinal };
  }

  return {
    DAY, grades, GRADES_V2, LEGACY_GRADES_V1, RATING_SCHEMA_VERSION, V430_RATING_SCHEMA_CUTOFF_MS, ZERO_SAMPLE_TEXT,
    defaults, metrics, OVERDUE_CIRCUIT_BREAKER, KAOYAN_FRESH_FLOOR, FSRS_W, FSRS_TARGET_RETENTION,
    day, dayStart, date, firstOfWeek, migrate, ensureFsrs, retrievability, fsrsRetrievability, fsrsInterval,
    schedule, score, eventKind, skipKnown, practiceMiss, queue, resolveRatingSchemaVersion, analyzeFourGrades,
    classifyEvent, delta, periodRange, sumDays, streak, report,
  };
})();

if (typeof window !== 'undefined') window.ReviewRules = ReviewRules;
if (typeof globalThis !== 'undefined') globalThis.ReviewRules = ReviewRules;
if (typeof module !== 'undefined') module.exports = ReviewRules;
