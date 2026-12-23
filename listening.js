'use strict';

// CET-6 Listening Practice & Intensive-Listening Studio (PC / Tablet / Phone)
window.ListeningStudio = (() => {
  const LISTEN_TAGS = ['生词卡壳', '连读吞音没听出', '同义替换没反应', '预读太慢漏听', '被原词陷阱带偏'];
  const SPEEDS = [0.75, 0.85, 1.0, 1.15, 1.25];
  const LISTEN_DRAFT_KEY = 'tablet-reading-listen-draft-v1';
  const LOCAL_BM_KEY = 'tablet-reading-local-bm-v1';
  const ONLINE_PWA_URL = 'https://newhack-cpu.github.io/reading-studio/';

  let subMode = 'sets'; // sets | warmups | local | practice
  let activeSetId = null;
  let activeSecIndex = 0;
  let examMode = true; // hide transcript before submit
  let forceShowTranscript = false;
  let showZhTranscript = true;
  let showPrinted2023 = false;
  let showPostGuide = true;
  let draft = null; // { secId, answers: {qno: 'A'}, marks: {qno: 'hesitant'}, struck: {'qno:A': true}, startedAt, submittedId }

  // Shared HTML5 audio element & playback controls
  const audio = new Audio();
  audio.preload = 'metadata';
  let currentSrc = '';
  let rate = 1.0;
  let loopA = null;
  let loopB = null;
  let loopSeg = null; // { t0, t1, idx }
  let activeSegIdx = -1;
  let audioStatus = 'idle'; // idle | loading | ready | playing | error
  let audioErrorMsg = '';
  let lastAudioStatusSig = '';
  let isSeeking = false;
  let pendingSeekTime = null;
  let savedCurrentTime = 0;
  let lastDraftSaveAt = 0;
  let listenTimerHandle = null;

  // Warmup state
  let activeWarmupId = null;
  let warmupSpeed = 'clear'; // clear | normal
  let showWarmupScript = false;

  // Local MP3 dock state
  let localFile = null; // { name, url, bookmarks: [{t, note}] }

  function B() { return window.ReadingBridge; }
  function bank() { return window.listeningBank || { sets: [], warmups: [] }; }
  function listenState() {
    const s = B().state;
    s.listening = Object.assign({ attempts: [] }, s.listening || {});
    return s.listening;
  }

  function loadLocalBookmarksMap() {
    try { return JSON.parse(localStorage.getItem(LOCAL_BM_KEY) || '{}') || {}; }
    catch { return {}; }
  }

  function saveLocalBookmarks() {
    if (!localFile?.name) return;
    try {
      const map = loadLocalBookmarksMap();
      map[localFile.name] = localFile.bookmarks || [];
      localStorage.setItem(LOCAL_BM_KEY, JSON.stringify(map));
    } catch {}
  }

  function saveDraftNow() {
    try {
      if (subMode === 'practice' && activeSetId && draft && !draft.submittedId) {
        const curT = Number.isFinite(audio.currentTime) && audio.currentTime > 0
          ? audio.currentTime
          : (pendingSeekTime != null ? pendingSeekTime : savedCurrentTime);
        savedCurrentTime = curT;
        localStorage.setItem(LISTEN_DRAFT_KEY, JSON.stringify({
          activeSetId,
          activeSecIndex,
          draft,
          currentTime: Math.round(curT * 100) / 100,
          rate,
          loopA,
          loopB,
          examMode,
          savedAt: Date.now(),
        }));
      }
    } catch {}
  }

  function clearSavedDraft() {
    savedCurrentTime = 0;
    pendingSeekTime = null;
    try { localStorage.removeItem(LISTEN_DRAFT_KEY); } catch {}
  }

  function hasUnsubmittedDraft() {
    return Boolean(subMode === 'practice' && activeSetId && draft && !draft.submittedId);
  }

  function makeListenSessionId() {
    return `ls_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function restoreDraftIfAny() {
    try {
      const raw = JSON.parse(localStorage.getItem(LISTEN_DRAFT_KEY) || 'null');
      if (!raw || !raw.activeSetId || !raw.draft || raw.draft.submittedId) return false;
      const setObj = bank().sets.find(s => s.id === raw.activeSetId);
      if (!setObj) return false;
      const secIdx = Math.max(0, Math.min(Number(raw.activeSecIndex || 0), setObj.sections.length - 1));
      const sec = setObj.sections[secIdx];
      if (!sec || raw.draft.secId !== sec.id) return false;
      activeSetId = setObj.id;
      activeSecIndex = secIdx;
      subMode = 'practice';
      draft = {
        secId: sec.id,
        sessionId: raw.draft.sessionId || makeListenSessionId(),
        answers: raw.draft.answers || {},
        marks: raw.draft.marks || {},
        struck: raw.draft.struck || {},
        startedAt: raw.draft.startedAt || Date.now(),
        submittedId: null,
      };
      applyPlaybackRate(SPEEDS.includes(Number(raw.rate)) ? Number(raw.rate) : 1.0);
      loopA = typeof raw.loopA === 'number' ? raw.loopA : null;
      loopB = typeof raw.loopB === 'number' ? raw.loopB : null;
      if (typeof raw.examMode === 'boolean') examMode = raw.examMode;
      savedCurrentTime = Number(raw.currentTime || 0);
      pendingSeekTime = savedCurrentTime > 0 ? savedCurrentTime : null;
      setAudioSrc(sec.audio, false, true);
      if (pendingSeekTime != null && audio.readyState >= 1) {
        try { audio.currentTime = pendingSeekTime; pendingSeekTime = null; } catch {}
      }
      return true;
    } catch {
      return false;
    }
  }

  function updateMediaSession() {
    if (!('mediaSession' in navigator)) return;
    try {
      let title = '六级听力精听台';
      let album = 'Reading & CET-6 Listening Studio';
      if (subMode === 'practice') {
        const { setObj, sec } = currentSetAndSec();
        if (sec) title = `${setObj?.year || ''} ${sec.title}`.trim();
        if (setObj) album = setObj.title;
      } else if (subMode === 'warmups') {
        const w = bank().warmups.find(x => x.id === activeWarmupId);
        if (w) title = `磨耳朵 0${w.no} · ${w.title}`;
      } else if (subMode === 'local' && localFile) {
        title = localFile.name;
        album = '本地 MP3 精听夹';
      }
      if (typeof MediaMetadata === 'function') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title,
          artist: '六级听力精听台 · Reading Studio',
          album,
        });
      }
      navigator.mediaSession.playbackState = audio.paused ? 'paused' : 'playing';
      navigator.mediaSession.setActionHandler('play', () => { audio.play().catch(() => {}); });
      navigator.mediaSession.setActionHandler('pause', () => { audio.pause(); });
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const offset = details?.seekOffset || 5;
        const nextT = seekTo((audio.currentTime || savedCurrentTime || 0) - offset);
        if (clearConflictingLoopsForSeek(nextT)) syncPlayerControlsDom();
        else syncPlayerDom();
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const offset = details?.seekOffset || 5;
        const nextT = seekTo((audio.currentTime || savedCurrentTime || 0) + offset);
        if (clearConflictingLoopsForSeek(nextT)) syncPlayerControlsDom();
        else syncPlayerDom();
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details && Number.isFinite(details.seekTime)) {
          const nextT = seekTo(details.seekTime);
          if (clearConflictingLoopsForSeek(nextT)) syncPlayerControlsDom();
          else syncPlayerDom();
        }
      });
    } catch {}
  }

  function startListenTimer() {
    clearInterval(listenTimerHandle);
    listenTimerHandle = setInterval(() => {
      const el = document.getElementById('lt-timer');
      if (!el) return;
      if (subMode !== 'practice' || !draft || draft.submittedId) return;
      const sec = Math.max(0, Math.floor((Date.now() - draft.startedAt) / 1000));
      el.textContent = `⏱ ${fmtTime(sec)}`;
    }, 1000);
  }

  function fmtTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function tokenizeEn(text) {
    const esc = B().esc;
    const col = B().collectedSet();
    return String(text || '').split(/([A-Za-z]+(?:['’-][A-Za-z]+)*)/).map((part, i) => {
      if (i % 2 === 1) {
        const norm = SyncModel.normWord(part);
        const cls = col.has(norm) ? 'tok collected' : 'tok';
        return `<span class="${cls}" data-ltok="${esc(part)}">${esc(part)}</span>`;
      }
      return esc(part);
    }).join('');
  }

  function applyPlaybackRate(nextRate) {
    rate = SPEEDS.includes(Number(nextRate)) ? Number(nextRate) : 1.0;
    try {
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;
    } catch {}
  }

  function currentAbHtml(hint = '') {
    const abStatus = loopSeg ? `单句循环 ${fmtTime(loopSeg.t0)}–${fmtTime(loopSeg.t1)}`
      : (loopA != null && loopB != null) ? `A–B循环 ${fmtTime(loopA)}–${fmtTime(loopB)}`
      : loopA != null ? `已设 A=${fmtTime(loopA)}，点 B 开始循环` : '';
    return `
      <button type="button" class="ghost-sm ${loopA != null ? 'active' : ''}" data-lt-act="set-a">设 A 点</button>
      <button type="button" class="ghost-sm ${loopB != null ? 'active' : ''}" data-lt-act="set-b">设 B 点</button>
      ${abStatus ? `<button type="button" class="ghost-sm warn" data-lt-act="clear-ab">✕ ${abStatus}</button>` : `<span class="lt-ab-hint">${B().esc(hint)}</span>`}`;
  }

  function syncPlayerControlsDom() {
    document.querySelectorAll('.lt-sp-btn[data-lt-rate]').forEach(b => {
      b.classList.toggle('active', Number(b.dataset.ltRate) === rate);
    });
    const abEl = document.getElementById('lt-ab');
    if (abEl) {
      abEl.innerHTML = currentAbHtml(abEl.dataset.hint || '');
    }
    document.querySelectorAll('.lt-seg[data-seg-idx]').forEach(row => {
      const idx = Number(row.dataset.segIdx);
      const isLoop = Boolean(loopSeg && loopSeg.idx === idx);
      row.classList.toggle('looping', isLoop);
      const lb = row.querySelector('.lt-seg-loop');
      if (lb) lb.classList.toggle('on', isLoop);
    });
    syncPlayerDom();
  }

  function seekTo(rawSec) {
    const target = Number(rawSec);
    if (!Number.isFinite(target)) return 0;
    const clamped = Number.isFinite(audio.duration) && audio.duration > 0
      ? Math.max(0, Math.min(audio.duration, target))
      : Math.max(0, target);
    savedCurrentTime = clamped;
    if (audio.readyState >= 1 && Number.isFinite(audio.duration) && audio.duration > 0) {
      pendingSeekTime = null;
      try { audio.currentTime = clamped; } catch { pendingSeekTime = clamped; }
    } else {
      pendingSeekTime = clamped;
      try { audio.currentTime = clamped; } catch {}
    }
    return clamped;
  }

  function clearConflictingLoopsForSeek(targetSec) {
    let cleared = false;
    if (loopSeg && (targetSec < loopSeg.t0 - 0.2 || targetSec >= loopSeg.t1)) {
      loopSeg = null;
      cleared = true;
    }
    if (loopA != null && loopB != null && loopB > loopA && (targetSec < loopA - 0.2 || targetSec >= loopB)) {
      loopA = null;
      loopB = null;
      cleared = true;
    }
    return cleared;
  }

  function setAudioSrc(src, autoPlay = false, preserveSavedTime = false) {
    if (!src) return;
    if (currentSrc !== src) {
      audio.pause();
      audioStatus = 'idle';
      audioErrorMsg = '';
      lastAudioStatusSig = '';
      audio.src = src;
      applyPlaybackRate(rate);
      currentSrc = src;
      loopA = null;
      loopB = null;
      loopSeg = null;
      activeSegIdx = -1;
      if (!preserveSavedTime) {
        savedCurrentTime = 0;
        pendingSeekTime = null;
      }
    }
    updateMediaSession();
    if (autoPlay) {
      if (audio.readyState < 2) { audioStatus = 'loading'; syncPlayerDom(); }
      audio.play().catch(() => B().toast('请点击播放按钮开始听音'));
    }
  }

  function retryAudio() {
    if (!currentSrc) return;
    const resumeTime = Number.isFinite(audio.currentTime) && audio.currentTime > 0
      ? audio.currentTime
      : (pendingSeekTime != null ? pendingSeekTime : savedCurrentTime);
    audio.pause();
    audioStatus = 'loading';
    audioErrorMsg = '';
    lastAudioStatusSig = '';
    pendingSeekTime = resumeTime > 0 ? resumeTime : null;
    const isHttp = /^https?:$/i.test(location.protocol) && !currentSrc.startsWith('blob:');
    const sep = currentSrc.includes('?') ? '&' : '?';
    audio.src = isHttp ? `${currentSrc}${sep}retry=${Date.now()}` : currentSrc;
    applyPlaybackRate(rate);
    audio.load();
    syncPlayerDom();
    audio.play().catch(() => {});
  }

  function stopPlayback() {
    saveDraftNow();
    audio.pause();
    loopSeg = null;
  }

  function latestAttempt(secId) {
    return (listenState().attempts || []).find(a => a.sectionId === secId) || null;
  }

  function setProgressStats(setObj) {
    let doneQ = 0, correctQ = 0, doneSec = 0;
    for (const sec of setObj.sections) {
      const att = latestAttempt(sec.id);
      if (att) {
        doneSec++;
        doneQ += att.total || sec.questions.length;
        correctQ += att.score || 0;
      }
    }
    return { doneSec, totalSec: setObj.sections.length, doneQ, correctQ };
  }

  function openSection(setId, secIdx = 0) {
    const setObj = bank().sets.find(s => s.id === setId);
    if (!setObj) return;
    const nextIdx = Math.max(0, Math.min(secIdx, setObj.sections.length - 1));
    if (subMode === 'practice' && activeSetId === setId && activeSecIndex === nextIdx && draft && draft.secId === setObj.sections[nextIdx].id) {
      return;
    }
    activeSetId = setId;
    activeSecIndex = nextIdx;
    subMode = 'practice';
    const sec = setObj.sections[activeSecIndex];
    const existing = latestAttempt(sec.id);
    if (!existing && draft && draft.secId === sec.id && !draft.submittedId) {
      if (!draft.sessionId) draft.sessionId = makeListenSessionId();
      // Keep existing in-progress draft when re-entering the same unsubmitted section
    } else {
      draft = {
        secId: sec.id,
        sessionId: existing?.sessionId || makeListenSessionId(),
        answers: {},
        marks: {},
        struck: {},
        startedAt: Date.now(),
        submittedId: existing ? existing.id : null,
      };
      if (currentSrc !== sec.audio) {
        savedCurrentTime = 0;
        pendingSeekTime = null;
      }
    }
    forceShowTranscript = false;
    loopA = null;
    loopB = null;
    loopSeg = null;
    setAudioSrc(sec.audio, false, currentSrc === sec.audio);
    if (!draft.submittedId) saveDraftNow();
    else clearSavedDraft();
    B().rerender();
  }

  function currentSetAndSec() {
    const setObj = bank().sets.find(s => s.id === activeSetId);
    if (!setObj) return { setObj: null, sec: null };
    return { setObj, sec: setObj.sections[activeSecIndex] || setObj.sections[0] };
  }

  function activeAttempt() {
    if (!draft?.submittedId) return null;
    return (listenState().attempts || []).find(a => a.id === draft.submittedId) || null;
  }

  function submitSection() {
    const { setObj, sec } = currentSetAndSec();
    if (!sec || !draft || draft.submittedId) return;
    const unanswered = sec.questions.filter(q => !draft.answers[q.no]).length;
    if (unanswered > 0 && !confirm(`还有 ${unanswered} 题没选，确定现在交卷批改并解锁听稿吗？`)) return;
    let score = 0;
    const weight = sec.section === 'Section C' ? 14.2 : 7.1;
    const items = sec.questions.map(q => {
      const chosen = draft.answers[q.no] || '';
      const correct = chosen === q.answer;
      if (correct) score++;
      return {
        no: q.no,
        chosen,
        answer: q.answer,
        correct,
        mark: draft.marks[q.no] || '',
        errorTags: [],
        note: '',
      };
    });
    const now = Date.now();
    const sessionId = draft.sessionId || makeListenSessionId();
    draft.sessionId = sessionId;
    const attId = `lat_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const prior = (listenState().attempts || []).filter(a => a && a.sectionId === sec.id);
    const attemptNo = prior.length ? Math.max(prior.length, ...prior.map(a => Number(a.attemptNo || 0))) + 1 : 1;
    let firstAttemptId = attId;
    if (prior.length) {
      const oldest = prior.reduce((best, cur) => {
        if (cur.isFirstSubmit) return cur;
        if (best.isFirstSubmit) return best;
        return (cur.submittedAt || 0) < (best.submittedAt || 0) ? cur : best;
      }, prior[0]);
      firstAttemptId = oldest.firstAttemptId || oldest.attemptId || oldest.id || attId;
    }
    const att = {
      id: attId,
      attemptId: attId,
      sessionId,
      submissionKey: `listen:${sec.id}:${sessionId}`,
      attemptNo,
      isFirstSubmit: prior.length === 0,
      firstAttemptId,
      device: B().deviceId ? B().deviceId() : 'tablet-huawei',
      setId: setObj.id,
      sectionId: sec.id,
      title: `${setObj.year} ${sec.title}`,
      section: sec.section,
      score,
      total: sec.questions.length,
      cetPoints: Math.round(score * weight * 10) / 10,
      maxCetPoints: Math.round(sec.questions.length * weight * 10) / 10,
      durationSec: Math.max(1, Math.round((now - draft.startedAt) / 1000)),
      submittedAt: now,
      updatedAt: now,
      items,
    };
    listenState().attempts.unshift(att);
    draft.submittedId = att.id;
    showPostGuide = true;
    clearSavedDraft();
    B().saveState();
    B().markDirty?.('listening-submit');
    B().toast(`交卷完成：${score} / ${sec.questions.length}（约 ${att.cetPoints} / ${att.maxCetPoints} 分，已为你生成本段复盘引导与知识点）`);
    B().rerender();
  }

  function redoSection() {
    const { sec } = currentSetAndSec();
    if (!sec) return;
    draft = { secId: sec.id, sessionId: makeListenSessionId(), answers: {}, marks: {}, struck: {}, startedAt: Date.now(), submittedId: null };
    forceShowTranscript = false;
    loopA = null;
    loopB = null;
    loopSeg = null;
    savedCurrentTime = 0;
    pendingSeekTime = null;
    audio.currentTime = 0;
    saveDraftNow();
    B().rerender();
  }

  // ---- Audio Event Sync (live progress bar, A-B loop, weak-network status, MediaSession, Whisper active sentence tracking) ----
  function syncPlayerDom() {
    const playBtn = document.getElementById('lt-play');
    if (playBtn) playBtn.textContent = audioStatus === 'loading' ? '⏳ 缓冲中' : (audio.paused ? '▶ 播放' : '⏸ 暂停');
    const curEl = document.getElementById('lt-cur');
    const durEl = document.getElementById('lt-dur');
    const seekEl = document.getElementById('lt-seek');
    const dispTime = Number.isFinite(audio.currentTime) && audio.currentTime > 0
      ? audio.currentTime
      : (pendingSeekTime != null ? pendingSeekTime : savedCurrentTime);
    if (curEl && !isSeeking) curEl.textContent = fmtTime(dispTime);
    if (durEl && Number.isFinite(audio.duration)) durEl.textContent = fmtTime(audio.duration);
    if (seekEl) {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        seekEl.max = String(audio.duration);
      }
      if (!isSeeking) {
        seekEl.value = String(dispTime || 0);
      }
    }
    const bmCur = document.getElementById('lt-bm-cur');
    if (bmCur && !isSeeking) bmCur.textContent = fmtTime(dispTime);
    const statusEl = document.getElementById('lt-audio-status');
    if (statusEl) {
      const sig = `${audioStatus}|${audioErrorMsg}`;
      if (sig !== lastAudioStatusSig || statusEl.dataset.sig !== sig) {
        lastAudioStatusSig = sig;
        statusEl.dataset.sig = sig;
        if (audioStatus === 'loading') {
          statusEl.hidden = false;
          statusEl.className = 'lt-audio-status loading';
          statusEl.innerHTML = '<span>⏳ 音频缓冲中… 弱网下请稍候</span><button type="button" class="ghost-sm" id="lt-retry" data-lt-act="retry-audio">↻ 重新加载音频</button>';
        } else if (audioStatus === 'error') {
          statusEl.hidden = false;
          statusEl.className = 'lt-audio-status error';
          const msg = audioErrorMsg || '音频加载失败或网络中断，请点击重试';
          statusEl.innerHTML = `<span>⚠️ ${B().esc(msg)}</span><button type="button" class="ghost-sm" id="lt-retry" data-lt-act="retry-audio">↻ 重新加载音频</button>`;
        } else {
          statusEl.hidden = true;
        }
      }
    }
  }

  audio.addEventListener('timeupdate', () => {
    const t = audio.currentTime;
    if (t > 0) savedCurrentTime = t;
    if (loopSeg && t >= loopSeg.t1) {
      audio.currentTime = loopSeg.t0;
      return;
    }
    if (loopA != null && loopB != null && loopB > loopA && t >= loopB) {
      audio.currentTime = loopA;
      return;
    }
    syncPlayerDom();
    if (hasUnsubmittedDraft() && Date.now() - lastDraftSaveAt >= 2000) {
      lastDraftSaveAt = Date.now();
      saveDraftNow();
    }

    // Live-highlight current timed Whisper segment
    if (subMode === 'practice') {
      const { sec } = currentSetAndSec();
      if (sec?.segments?.length) {
        const idx = sec.segments.findIndex(s => t >= s.t0 - 0.15 && t <= s.t1 + 0.15);
        if (idx !== activeSegIdx) {
          activeSegIdx = idx;
          document.querySelectorAll('.lt-seg.active').forEach(el => el.classList.remove('active'));
          if (idx >= 0) {
            const row = document.querySelector(`.lt-seg[data-seg-idx="${idx}"]`);
            if (row) row.classList.add('active');
          }
        }
      }
    }
  });
  audio.addEventListener('waiting', () => {
    audioStatus = 'loading';
    syncPlayerDom();
  });
  audio.addEventListener('stalled', () => {
    if (!audio.paused || audio.readyState < 3) {
      audioStatus = 'loading';
      syncPlayerDom();
    }
  });
  audio.addEventListener('canplay', () => {
    if (pendingSeekTime != null && Number.isFinite(audio.duration) && audio.duration > 0) {
      const target = Math.min(pendingSeekTime, Math.max(0, audio.duration - 0.5));
      pendingSeekTime = null;
      try { audio.currentTime = target; } catch {}
    }
    audioStatus = audio.paused ? 'ready' : 'playing';
    audioErrorMsg = '';
    syncPlayerDom();
  });
  audio.addEventListener('seeked', () => {
    if (Number.isFinite(audio.currentTime) && audio.currentTime > 0) {
      savedCurrentTime = audio.currentTime;
    }
    syncPlayerDom();
  });
  audio.addEventListener('playing', () => {
    audioStatus = 'playing';
    audioErrorMsg = '';
    applyPlaybackRate(rate);
    updateMediaSession();
    syncPlayerDom();
  });
  audio.addEventListener('play', () => {
    applyPlaybackRate(rate);
    updateMediaSession();
    syncPlayerDom();
  });
  audio.addEventListener('pause', () => {
    if (audioStatus !== 'error') audioStatus = 'ready';
    updateMediaSession();
    saveDraftNow();
    syncPlayerDom();
  });
  audio.addEventListener('loadedmetadata', () => {
    applyPlaybackRate(rate);
    if (pendingSeekTime != null && Number.isFinite(audio.duration) && audio.duration > 0) {
      const target = Math.min(pendingSeekTime, Math.max(0, audio.duration - 0.5));
      pendingSeekTime = null;
      try { audio.currentTime = target; } catch {}
    }
    syncPlayerDom();
  });
  audio.addEventListener('error', () => {
    audioStatus = 'error';
    audioErrorMsg = location.protocol === 'file:'
      ? '离网单文件不含内置 45MB 真题 MP3，请访问在线版或使用「本地 MP3 精听夹」'
      : '音频加载失败或弱网中断，请点击右侧重试';
    syncPlayerDom();
  });
  audio.addEventListener('ended', () => {
    if (loopSeg) { audio.currentTime = loopSeg.t0; audio.play().catch(() => {}); return; }
    if (loopA != null && loopB != null) { audio.currentTime = loopA; audio.play().catch(() => {}); return; }
    audioStatus = 'ready';
    updateMediaSession();
    syncPlayerDom();
  });

  // ---- RENDERERS ----
  function renderOfflineBanner() {
    if (location.protocol !== 'file:') return '';
    return `
      <div class="lt-offline-banner" id="lt-offline-banner">
        <div><b>📦 当前为离网单文件模式（file://）</b>：本文件不含内置 45MB 真题 MP3，且本地存储与线上 PWA 互相隔离。听 5 套真题原声请访问在线版 <code>${ONLINE_PWA_URL}</code>；离网可直接切「本地 MP3 精听夹」载入本机音频；数据可通过 GitHub 同步或 JSON 备份互通。</div>
        <div class="lt-offline-actions">
          <button type="button" class="solid-sm" data-lt-mode="local">📂 打开本地 MP3 精听夹</button>
          <button type="button" class="ghost-sm" data-lt-act="copy-online-url">📋 复制在线版网址</button>
        </div>
      </div>`;
  }

  function renderTopSwitcher() {
    const setsCount = bank().sets.length;
    const totalQ = bank().sets.reduce((n, s) => n + s.totalQuestions, 0);
    const wCount = bank().warmups.length;
    return `
      ${renderOfflineBanner()}
      <div class="lt-top-bar">
        <div class="mode-switch">
          <button type="button" class="mode-btn ${subMode === 'sets' ? 'active' : ''}" data-lt-mode="sets">🎧 六级真题精听（${setsCount}套·${totalQ}题）</button>
          <button type="button" class="mode-btn ${subMode === 'warmups' ? 'active' : ''}" data-lt-mode="warmups">🌱 磨耳朵入门热身（${wCount}场景）</button>
          <button type="button" class="mode-btn ${subMode === 'local' ? 'active' : ''}" data-lt-mode="local">📂 本地 MP3 精听夹</button>
        </div>
        <div class="lt-head-actions">
          <button type="button" class="ghost-sm" data-lt-act="open-essay">✍️ 六级作文骨架</button>
          <span class="lt-tip-pill">交卷自动解锁听稿 · 点词查义一键同步回手机词卡</span>
        </div>
      </div>`;
  }

  function renderSetsHome() {
    const esc = B().esc;
    const cards = bank().sets.map(setObj => {
      const st = setProgressStats(setObj);
      const isSliced = setObj.audioMode === 'sliced';
      const secBtns = setObj.sections.map((sec, idx) => {
        const att = latestAttempt(sec.id);
        const badge = att ? `<span class="lt-sec-score">${att.score}/${att.total}</span>` : '';
        return `<button type="button" class="lt-sec-pill ${att ? 'done' : ''}" data-lt-open-set="${esc(setObj.id)}" data-lt-open-idx="${idx}">
          <span><b>${esc(sec.section)}</b> · ${esc(sec.title)}</span>${badge}
        </button>`;
      }).join('');
      return `
        <article class="lt-set-card">
          <div class="lt-set-head">
            <div>
              <div class="card-tags">
                <span class="tier-tag L2">${esc(setObj.year)}</span>
                <span class="badge-ok">${isSliced ? '✂️ 7段切片 · 逐句点播跟读' : '🎧 原卷完整录音 · 双语精析'}</span>
                ${st.doneSec ? `<span class="badge-ok">已练 ${st.doneSec}/7 段 · ${st.correctQ}/${st.doneQ}</span>` : '<span class="badge-todo">未首听</span>'}
              </div>
              <h3>${esc(setObj.title)}</h3>
            </div>
            <button type="button" class="solid-sm" data-lt-open-set="${esc(setObj.id)}" data-lt-open-idx="0">${st.doneSec ? '继续精听' : '从第 1 段开听 ▶'}</button>
          </div>
          <div class="lt-sec-grid">${secBtns}</div>
        </article>`;
    }).join('');
    return `${renderTopSwitcher()}<section class="lt-sets-wrap">${cards}</section>`;
  }

  function renderWarmups() {
    const esc = B().esc;
    const list = bank().warmups;
    const cur = list.find(w => w.id === activeWarmupId) || list[0];
    if (cur && !activeWarmupId) activeWarmupId = cur.id;
    const curAudio = cur ? (warmupSpeed === 'clear' ? cur.audioClear : cur.audioNormal) : '';
    if (curAudio && currentSrc !== curAudio) setAudioSrc(curAudio, false);

    return `${renderTopSwitcher()}
      <section class="lt-warmup-layout">
        <aside class="lt-warmup-list">
          ${list.map(w => `
            <button type="button" class="lt-warmup-item ${w.id === cur?.id ? 'active' : ''}" data-lt-warmup="${esc(w.id)}">
              <b>0${w.no} · ${esc(w.title)}</b>
              <small>${esc(w.summary.slice(0, 34))}…</small>
            </button>`).join('')}
        </aside>
        <div class="lt-warmup-stage">
          ${cur ? `
            <div class="lt-warmup-head">
              <div>
                <span class="tier-tag L1">入门磨耳朵 · 场景 0${cur.no}</span>
                <h2 style="margin:6px 0 4px">${esc(cur.title)}</h2>
                <p class="note-muted">${esc(cur.summary)}</p>
              </div>
              <div class="mode-switch">
                <button type="button" class="mode-btn ${warmupSpeed === 'clear' ? 'active' : ''}" data-lt-wspeed="clear">🐢 清晰慢速版</button>
                <button type="button" class="mode-btn ${warmupSpeed === 'normal' ? 'active' : ''}" data-lt-wspeed="normal">▶ 常速版</button>
              </div>
            </div>
            ${renderPlayerBar('磨耳朵热身 · 可变速与 A-B 复读')}
            <div class="lt-phrase-box">
              <b>常用表达：</b>${cur.phrases.map(p => `<span class="lt-phrase-chip">${esc(p)}</span>`).join('')}
            </div>
            <div style="margin-top:12px">
              <button type="button" class="ghost-sm" data-lt-act="toggle-wscript">${showWarmupScript ? '隐藏英文原文（盲听）' : '展开英文原文（点词查义/收词）'}</button>
            </div>
            ${showWarmupScript ? `<div class="lt-transcript lt-warmup-script" style="margin-top:12px"><p class="lt-en-p">${tokenizeEn(cur.script)}</p></div>` : '<p class="empty-box" style="margin-top:12px">建议先看上面中文大意直接盲听 1–2 遍，听不清再展开英文原文点词查义。</p>'}
          ` : ''}
        </div>
      </section>`;
  }

  function renderLocalDock() {
    const esc = B().esc;
    return `${renderTopSwitcher()}
      <section class="lt-local-wrap">
        <div class="lt-local-head">
          <div>
            <h2>本地 MP3 / M4A 自由精听夹</h2>
            <p class="note-muted">选择手机、平板或电脑里的任意听力/播客/复试音频（纯本地加载，不上传服务器），支持 0.75x–1.25x 变速、A–B 句段死磕循环与一键打听不清书签。</p>
          </div>
          <button type="button" class="solid-sm" data-lt-act="pick-local">📂 选择本地音频文件</button>
        </div>
        ${localFile ? `
          <div class="lt-local-card">
            <p class="lt-local-name">当前音频：<b>${esc(localFile.name)}</b></p>
            ${renderPlayerBar('本地音频自由精听')}
            <div class="lt-bm-bar">
              <button type="button" class="ghost-sm" data-lt-act="add-bm">★ 标记当前位置（<span id="lt-bm-cur">${fmtTime(audio.currentTime)}</span> 没听清）</button>
              <span class="note-muted">点书签立刻跳回前 2 秒重听</span>
            </div>
            ${localFile.bookmarks.length ? `<div class="lt-bm-list">${localFile.bookmarks.map((bm, i) => `
              <div class="lt-bm-row">
                <button type="button" class="lt-bm-jump" data-lt-jump="${Math.max(0, bm.t - 2).toFixed(2)}">▶ ${fmtTime(bm.t)}</button>
                <span class="lt-bm-note">${esc(bm.note || '听不清/连读卡点')}</span>
                <button type="button" class="mini-hide" data-lt-del-bm="${i}">✕</button>
              </div>`).join('')}</div>` : '<p class="note-muted" style="margin-top:8px">播放时遇到听不清的连读或生词，点「标记当前位置」记下来反复磨。</p>'}
          </div>
        ` : '<div class="empty-box">还没有选音频文件。点击右上角「选择本地音频文件」即可开始精听复读。</div>'}
      </section>`;
  }

  function renderPlayerBar(hint = '') {
    const speedBtns = SPEEDS.map(sp => `<button type="button" class="lt-sp-btn ${rate === sp ? 'active' : ''}" data-lt-rate="${sp}">${sp}x</button>`).join('');
    const dispTime = Number.isFinite(audio.currentTime) && audio.currentTime > 0
      ? audio.currentTime
      : (pendingSeekTime != null ? pendingSeekTime : savedCurrentTime);
    const statusHidden = audioStatus !== 'loading' && audioStatus !== 'error';
    const statusCls = audioStatus === 'error' ? 'error' : 'loading';
    const statusSig = `${audioStatus}|${audioErrorMsg}`;
    lastAudioStatusSig = statusSig;
    const statusInner = audioStatus === 'error'
      ? `<span>⚠️ ${B().esc(audioErrorMsg || '音频加载失败或弱网中断，请点击右侧重试')}</span><button type="button" class="ghost-sm" id="lt-retry" data-lt-act="retry-audio">↻ 重新加载音频</button>`
      : '<span>⏳ 音频缓冲中… 弱网下请稍候</span><button type="button" class="ghost-sm" id="lt-retry" data-lt-act="retry-audio">↻ 重新加载音频</button>';
    return `
      <div class="lt-player">
        <div class="lt-player-row1">
          <button type="button" class="solid-sm lt-play-btn" id="lt-play" data-lt-act="play">${audioStatus === 'loading' ? '⏳ 缓冲中' : (audio.paused ? '▶ 播放' : '⏸ 暂停')}</button>
          <button type="button" class="ghost-sm" data-lt-seek-delta="-5">-5s</button>
          <button type="button" class="ghost-sm" data-lt-seek-delta="5">+5s</button>
          <div class="lt-seek-wrap">
            <span id="lt-cur" class="lt-time">${fmtTime(dispTime)}</span>
            <input type="range" id="lt-seek" class="lt-seek" min="0" max="${Number.isFinite(audio.duration) ? audio.duration : Math.max(100, dispTime + 10)}" step="0.1" value="${dispTime || 0}">
            <span id="lt-dur" class="lt-time">${Number.isFinite(audio.duration) ? fmtTime(audio.duration) : '--:--'}</span>
          </div>
        </div>
        <div class="lt-player-row2">
          <div class="lt-speeds"><span>语速：</span>${speedBtns}</div>
          <div class="lt-ab" id="lt-ab" data-hint="${B().esc(hint)}">${currentAbHtml(hint)}</div>
        </div>
        <div id="lt-audio-status" class="lt-audio-status ${statusCls}" data-sig="${B().esc(statusSig)}" ${statusHidden ? 'hidden' : ''}>${statusInner}</div>
      </div>`;
  }

  function renderPostGuide(setObj, sec, att) {
    const esc = B().esc;
    const g = sec.guide || {};
    const collected = B().collectedSet();
    const wrongQs = (att.items || []).filter(x => !x.correct).map(x => `Q${x.no}`);
    const hesQs = (att.items || []).filter(x => x.correct && x.mark === 'hesitant').map(x => `Q${x.no}`);
    const pct = att.total ? Math.round((att.score / att.total) * 100) : 0;
    const needFollowCount = wrongQs.length + hesQs.length;
    const taggedCount = (att.items || []).filter(x => (!x.correct || x.mark === 'hesitant') && (x.errorTags || []).length).length;

    let diagTitle = '';
    let diagMsg = '';
    if (pct === 100 && !hesQs.length) {
      diagTitle = '🎉 本段全对稳过！';
      diagMsg = '别急着关——花 3 分钟扫一遍下方高频听觉词与连读点，待会路上用手机 1.0x 脱稿磨 1 遍彻底固化！';
    } else if (pct === 100) {
      diagTitle = `✓ 全对，但有 ${hesQs.length} 题拿不准（${hesQs.join('、')}）`;
      diagMsg = '拿不准做对最容易在考场失手！重点核对下面这几题的同义替换，把卡住的那句开 0.85x 跟读 2 遍。';
    } else if (pct >= 60) {
      diagTitle = `📌 大意已抓住 · 重点修补 ${wrongQs.join('、')}${hesQs.length ? `（另拿不准 ${hesQs.join('、')}）` : ''}`;
      diagMsg = '不要整篇硬听！先看错题解析标出是「原词陷阱」还是「连读没听出」，再对错句开 0.85x 单句循环跟读 3 遍。';
    } else {
      diagTitle = `🛠️ 失分偏多（错 ${wrongQs.join('、')}）· 立刻切降速精听`;
      diagMsg = '完全正常！说明这段的语速或连读超出了耳朵当前舒适区。按下方 4 步先切 0.85x 啃透出题句和连读，再回 1.0x 盲听就会瞬间变清晰！';
    }

    const firstJumpT0 = (g.signalClues || []).find(c => c.t0 != null)?.t0 ?? (g.linkingTraps || []).find(c => c.t0 != null)?.t0 ?? 0;

    const signalHtml = (g.signalClues || []).map(c => `
      <div class="coach-kp-item">
        <span class="coach-tag">${esc(c.label)}</span>
        <span class="coach-kp-txt" lang="en">${esc(c.snippet)}</span>
        ${c.t0 != null ? `<button type="button" class="lt-seg-time" data-lt-jump="${c.t0}" title="跳播此句">▶ ${fmtTime(c.t0)}</button>` : ''}
      </div>`).join('');

    const linkHtml = (g.linkingTraps || []).map(l => `
      <div class="coach-kp-item">
        <b class="coach-expr" lang="en">${esc(l.expr)}</b>
        <span class="coach-kp-txt">${esc(l.tip)}</span>
        ${l.t0 != null ? `<button type="button" class="lt-seg-time" data-lt-jump="${l.t0}" title="听原音连读">▶ ${fmtTime(l.t0)}</button>` : ''}
      </div>`).join('');

    const vocabHtml = (g.keyVocab || []).map(v => {
      const added = collected.has(SyncModel.normWord(v.word));
      return `<div class="coach-vocab-chip">
        <div class="cv-main">
          <button type="button" class="cv-word-btn" data-ltok="${esc(v.word)}"><b lang="en">${esc(v.word)}</b>${v.ipa ? ` <small>/${esc(v.ipa)}/</small>` : ''}</button>
          <span class="cv-gloss">${esc(v.gloss)}</span>
        </div>
        <button type="button" class="${added ? 'ok-sm' : 'ghost-sm'}" data-lt-add-word="${esc(v.word)}" data-lt-add-gloss="${esc(v.gloss)}">${added ? '✓ 已收' : '+ 收词'}</button>
      </div>`;
    }).join('');

    const nextIdx = activeSecIndex + 1;
    const hasNext = nextIdx < setObj.sections.length;

    return `
      <section class="coach-card">
        <div class="coach-head">
          <div>
            <span class="coach-badge">🧭 交卷复盘引导 & 本段知识点</span>
            <h3 class="coach-title">${diagTitle}</h3>
          </div>
          <button type="button" class="ghost-sm" data-lt-act="toggle-guide">${showPostGuide ? '收起引导' : '展开引导与知识点'}</button>
        </div>
        ${showPostGuide ? `
          <p class="coach-diag">${diagMsg}</p>

          <div class="coach-steps">
            <div class="coach-step ${needFollowCount === 0 || taggedCount >= needFollowCount ? 'done' : ''}">
              <span class="cs-num">1</span>
              <div class="cs-body">
                <b>复盘错题 & 标错因</b>
                <span>${needFollowCount ? `下方先核对 ${[...wrongQs, ...hesQs].join('、')} 的解析，并点一下错因标签（已标 ${taggedCount}/${needFollowCount}）` : '本段无错题/犹豫题，快速核对下方题干确认听懂即可'}</span>
              </div>
            </div>
            <div class="coach-step">
              <span class="cs-num">2</span>
              <div class="cs-body">
                <b>0.85x 慢速单句跟读（戒掉脑内翻中文）</b>
                <span>左侧点错句旁的 <code>🔁</code> 开口跟读 3 遍，嘴顺了耳朵就能秒认连读</span>
              </div>
              <button type="button" class="ghost-sm" data-lt-act="coach-slow" data-lt-slow-t="${firstJumpT0}">🐢 切 0.85x 开跟读</button>
            </div>
            <div class="coach-step">
              <span class="cs-num">3</span>
              <div class="cs-body">
                <b>收 3–5 个拦路听觉词回手机背</b>
                <span>直接点下方「+ 收词」或点击左侧听稿里的英文词（当前队列共 ${collected.size} 词）</span>
              </div>
            </div>
            <div class="coach-step">
              <span class="cs-num">4</span>
              <div class="cs-body">
                <b>1.0x 脱稿盲听 1 遍 + 同步回手机</b>
                <span>不看屏幕重听验证直接懂画面；点同步把生词送回 OPPO 词卡</span>
              </div>
              <div class="coach-act-row">
                <button type="button" class="ghost-sm" data-lt-act="coach-blind">▶ 1.0x 脱稿复听</button>
                <button type="button" class="ghost-sm" data-lt-act="coach-sync">☁️ 同步手机</button>
                ${hasNext ? `<button type="button" class="solid-sm" data-lt-open-set="${esc(setObj.id)}" data-lt-open-idx="${nextIdx}">下一段 →</button>` : ''}
              </div>
            </div>
          </div>

          <div class="coach-kp-wrap">
            ${g.examPoints ? `<div class="coach-kp-sec"><h4>🎯 本段题型考法</h4><p class="coach-exam-pt">${esc(g.examPoints)}</p></div>` : ''}
            ${signalHtml ? `<div class="coach-kp-sec"><h4>📡 本段高频信号句与替换线索（点时间直听）</h4><div class="coach-kp-list">${signalHtml}</div></div>` : ''}
            ${linkHtml ? `<div class="coach-kp-sec"><h4>🗣️ 连读 / 弱读 / 口语地道表达坑</h4><div class="coach-kp-list">${linkHtml}</div></div>` : ''}
            ${vocabHtml ? `<div class="coach-kp-sec"><h4>📌 本段必会听觉核心词（点词看详解 · 一键收词回手机）</h4><div class="coach-vocab-grid">${vocabHtml}</div></div>` : ''}
          </div>
        ` : ''}
      </section>`;
  }

  function renderPractice() {
    const esc = B().esc;
    const { setObj, sec } = currentSetAndSec();
    if (!setObj || !sec) { subMode = 'sets'; return renderSetsHome(); }
    const att = activeAttempt();
    const submitted = Boolean(att);
    const unlocked = submitted || !examMode || forceShowTranscript;

    const secNav = setObj.sections.map((s, idx) => {
      const done = Boolean(latestAttempt(s.id));
      return `<button type="button" class="lt-tab-pill ${idx === activeSecIndex ? 'active' : ''} ${done ? 'done' : ''}" data-lt-open-set="${esc(setObj.id)}" data-lt-open-idx="${idx}">
        ${s.section.replace('Section ', '')}${idx + 1} (${s.qRange[0]}–${s.qRange[1]})
      </button>`;
    }).join('');

    // Left Pane: Transcript or Exam Cheat Sheet
    let leftBody = '';
    if (!unlocked) {
      leftBody = `
        <div class="lt-exam-shield">
          <div class="lt-shield-badge">🔒 考场首听模式 · 听稿已锁定</div>
          <h3>用「4 字主题坐标 + 双题盯防」，绝不丢题号！</h3>
          <ul class="lt-shield-tips">
            <li><b>1. 先把每题压成 1 个主题坐标</b>：别试图背 16 行英文！竖向看每题 4 个选项共同聊什么（如 ①现状 → ②保密 → ③坏后果 → ④打算），用右侧 <code>✕</code> 随时划掉排除项。</li>
            <li><b>2. 双题盯防防迷路</b>：只盯「当前题 + 下一题主题词」；遇到听不懂的长难句当成铺垫放过，只要没撞到下一题主题词就稳住别慌，一撞到立刻切下一题。</li>
            <li><b>3. 交卷后 4 步去翻译精听</b>：选错/糊掉的 3–5 句，开 <code>0.85x</code> + 点 <code>🔁</code> 单句循环大声跟读 3 遍，再切回 <code>1.0x</code> 闭眼盲听。</li>
          </ul>
          <div style="margin-top:14px">
            <button type="button" class="ghost-sm" data-lt-act="force-transcript">提前展开听稿（直接精听跟读）</button>
          </div>
        </div>`;
    } else if (sec.bilingual?.length) {
      leftBody = `
        <div class="lt-tr-tools">
          <span class="badge-ok">逐段双语听稿 · 点单词查义 / 拖选短语收词</span>
          <button type="button" class="ghost-sm" data-lt-act="toggle-zh">${showZhTranscript ? '隐藏中文对照' : '显示中文对照'}</button>
        </div>
        <div class="lt-transcript">
          ${sec.bilingual.map((p, i) => `
            <div class="lt-bi-para">
              <p class="lt-en-p"><span class="p-num">${i + 1}</span>${tokenizeEn(p.en)}</p>
              ${showZhTranscript && p.zh ? `<p class="lt-zh-p">${esc(p.zh)}</p>` : ''}
            </div>`).join('')}
        </div>`;
    } else {
      const hasPrinted = Boolean(sec.printedTranscript);
      leftBody = `
        <div class="lt-tr-tools">
          <span class="badge-ok">点 [时间] 跳播该句 · 点 🔁 单句循环跟读 · 点词查义收词</span>
          ${hasPrinted ? `<button type="button" class="ghost-sm" data-lt-act="toggle-printed">${showPrinted2023 ? '切回逐句点播版' : '查看外研社官方印刷稿'}</button>` : ''}
        </div>
        <div class="lt-transcript">
          ${hasPrinted && showPrinted2023
            ? sec.printedTranscript.split('\n').map(ln => `<p class="lt-en-p">${tokenizeEn(ln)}</p>`).join('')
            : (sec.segments || []).map((seg, i) => {
                const isLoop = loopSeg && loopSeg.idx === i;
                return `<div class="lt-seg ${i === activeSegIdx ? 'active' : ''} ${isLoop ? 'looping' : ''}" data-seg-idx="${i}">
                  <button type="button" class="lt-seg-time" data-lt-jump="${seg.t0}" title="从此处播放">${fmtTime(seg.t0)}</button>
                  <button type="button" class="lt-seg-loop ${isLoop ? 'on' : ''}" data-lt-loop-seg="${i}" title="单句循环跟读">🔁</button>
                  <p class="lt-seg-text">${tokenizeEn(seg.text)}</p>
                </div>`;
              }).join('')}
        </div>`;
    }

    // Right Pane: Questions & Diagnosis
    const qCards = sec.questions.map(q => {
      const item = att?.items?.find(x => x.no === q.no);
      const chosen = submitted ? (item?.chosen || '') : (draft.answers[q.no] || '');
      const isHesitant = submitted ? (item?.mark === 'hesitant') : (draft.marks[q.no] === 'hesitant');
      const optsHtml = q.options.map(o => {
        const struck = !submitted && draft.struck[`${q.no}:${o.label}`];
        let cls = 'q-opt lt-opt';
        if (submitted) {
          if (o.label === q.answer) cls += ' is-correct';
          else if (o.label === chosen) cls += ' is-wrong';
        } else {
          if (o.label === chosen) cls += ' selected';
          if (struck) cls += ' struck';
        }
        return `<div class="lt-opt-row">
          <button type="button" class="${cls}" data-lt-q="${q.no}" data-lt-opt="${o.label}" ${submitted ? 'disabled' : ''}>
            <span class="opt-key">${o.label}</span>
            <span class="lt-opt-txt" lang="en">${esc(o.text)}${submitted && o.zh ? `<small class="lt-opt-zh">${esc(o.zh)}</small>` : ''}</span>
          </button>
          ${submitted ? '' : `<button type="button" class="lt-strike-btn ${struck ? 'on' : ''}" data-lt-strike="${q.no}:${o.label}" title="排除此项">✕</button>`}
        </div>`;
      }).join('');

      let postHtml = '';
      if (submitted) {
        const tagChips = LISTEN_TAGS.map(tg => {
          const on = (item?.errorTags || []).includes(tg);
          return `<button type="button" class="err-chip ${on ? 'active' : ''}" data-lt-tag-q="${q.no}" data-lt-tag="${esc(tg)}">${esc(tg)}</button>`;
        }).join('');
        postHtml = `
          <div class="lt-q-review ${item?.correct ? 'ok' : 'bad'}">
            <p class="lt-q-prompt"><b>【录音题干】</b><span lang="en">${esc(q.prompt)}</span></p>
            <p class="lt-q-ans"><b>标准答案：${q.answer}</b>${item?.correct ? ' · 答对了' : ` · 你选了 ${chosen || '未作答'}`}</p>
            ${q.evidence ? `<p class="lt-q-ev"><b>【原文定位】</b>${esc(q.evidence)}</p>` : ''}
            ${q.explanation ? `<p class="lt-q-expl">${esc(q.explanation).replace(/\n/g, '<br>')}</p>` : ''}
            ${!item?.correct || isHesitant ? `<div class="lt-tag-row"><span>错因复盘：</span>${tagChips}</div>` : ''}
          </div>`;
      }

      return `
        <article class="q-card lt-q-card">
          <div class="q-head">
            <span class="q-no">Q${q.no} <small class="note-muted">${sec.section === 'Section C' ? '14.2分' : '7.1分'}</small></span>
            ${submitted
              ? `<span class="${item?.correct ? 'badge-ok' : 'badge-warn'}">${item?.correct ? '✓ 正确' : '✕ 错题'}</span>`
              : `<button type="button" class="hes-btn ${isHesitant ? 'active' : ''}" data-lt-hes="${q.no}">${isHesitant ? '★ 拿不准' : '标为拿不准'}</button>`}
          </div>
          <div class="q-opts">${optsHtml}</div>
          ${postHtml}
        </article>`;
    }).join('');

    const timerText = submitted
      ? `用时 ${fmtTime(att.durationSec || 0)}`
      : `⏱ ${fmtTime(Math.max(0, Math.floor((Date.now() - (draft?.startedAt || Date.now())) / 1000)))}`;

    return `
      ${renderOfflineBanner()}
      <div class="lt-practice-head">
        <div class="lt-ph-left">
          <button type="button" class="ghost-sm" data-lt-act="back-sets">← 返回听力列表</button>
          <div>
            <h2 class="lt-ph-title">${esc(setObj.year)} · ${esc(sec.title)}</h2>
            <p class="note-muted">${sec.fullTrack ? '本套为完整连续录音，拖进度条或边听边切上方段落页签即可' : '本段为独立切片录音，支持逐句点击跳播与单句循环跟读'}</p>
          </div>
        </div>
        <div class="lt-ph-right">
          <span class="timer-box" id="lt-timer">${timerText}</span>
          <button type="button" class="ghost-sm ${examMode ? 'active' : ''}" data-lt-act="toggle-exam">${examMode ? '🔒 考场首听中' : '🔓 自由精听中'}</button>
          ${submitted ? `<button type="button" class="ghost-sm" data-lt-act="redo">再听一遍重做</button>` : `<button type="button" class="solid-sm" data-lt-act="submit">交卷批改（解锁听稿）</button>`}
        </div>
      </div>
      <div class="lt-sec-tabs">${secNav}</div>
      ${renderPlayerBar(sec.fullTrack ? '完整套卷录音' : '本段独立切片 · 可设 A-B 循环')}
      <div class="lt-studio-grid">
        <section class="lt-left-pane">${leftBody}</section>
        <section class="lt-right-pane">
          ${submitted ? `<div class="lt-score-banner"><b>本段得分：${att.score} / ${att.total}</b><span>换算约 ${att.cetPoints} / ${att.maxCetPoints} 分 · 用时 ${Math.max(1, Math.round(att.durationSec / 60))} 分钟</span>${activeSecIndex + 1 < setObj.sections.length ? `<button type="button" class="solid-sm" data-lt-open-set="${esc(setObj.id)}" data-lt-open-idx="${activeSecIndex + 1}">下一段 →</button>` : ''}</div>${renderPostGuide(setObj, sec, att)}` : ''}
          ${qCards}
          ${!submitted ? `<div class="lt-submit-foot"><button type="button" class="solid-sm wide-btn" data-lt-act="submit">交卷批改并解锁听稿与解析</button></div>` : ''}
        </section>
      </div>`;
  }

  function render() {
    let body = '';
    if (subMode === 'practice') {
      body = renderPractice();
      startListenTimer();
    } else {
      clearInterval(listenTimerHandle);
      if (subMode === 'warmups') body = renderWarmups();
      else if (subMode === 'local') body = renderLocalDock();
      else body = renderSetsHome();
    }
    return `<div class="scroll-view lt-scroll">${body}</div>`;
  }

  function handleClick(e) {
    // Click on tokenized English word inside transcript -> reuse Reading Studio offline dictionary popover!
    const tok = e.target.closest('[data-ltok]');
    if (tok) {
      const selTxt = (window.getSelection()?.toString() || '').trim();
      if (/\s/.test(selTxt) && selTxt.length >= 4) return;
      const para = tok.closest('.lt-seg-text, .lt-en-p')?.textContent || '';
      B().openWordPop(tok.dataset.ltok, para.slice(0, 240));
      return true;
    }

    const btn = e.target.closest('button');
    if (!btn) return false;

    if (btn.dataset.ltMode) {
      stopPlayback();
      subMode = btn.dataset.ltMode;
      B().rerender();
      return true;
    }
    if (btn.dataset.ltOpenSet) {
      openSection(btn.dataset.ltOpenSet, Number(btn.dataset.ltOpenIdx || 0));
      return true;
    }
    if (btn.dataset.ltWarmup) {
      activeWarmupId = btn.dataset.ltWarmup;
      showWarmupScript = false;
      const w = bank().warmups.find(x => x.id === activeWarmupId);
      if (w) setAudioSrc(warmupSpeed === 'clear' ? w.audioClear : w.audioNormal, false);
      B().rerender();
      return true;
    }
    if (btn.dataset.ltWspeed) {
      warmupSpeed = btn.dataset.ltWspeed;
      const w = bank().warmups.find(x => x.id === activeWarmupId);
      if (w) setAudioSrc(warmupSpeed === 'clear' ? w.audioClear : w.audioNormal, true);
      B().rerenderKeepScroll();
      return true;
    }
    if (btn.dataset.ltRate) {
      applyPlaybackRate(Number(btn.dataset.ltRate));
      saveDraftNow();
      syncPlayerControlsDom();
      return true;
    }
    if (btn.dataset.ltSeekDelta) {
      const baseT = Number.isFinite(audio.currentTime) && audio.currentTime > 0
        ? audio.currentTime
        : (pendingSeekTime != null ? pendingSeekTime : savedCurrentTime);
      const nextT = seekTo(baseT + Number(btn.dataset.ltSeekDelta));
      const loopCleared = clearConflictingLoopsForSeek(nextT);
      saveDraftNow();
      if (loopCleared) syncPlayerControlsDom();
      else syncPlayerDom();
      return true;
    }
    if (btn.dataset.ltJump !== undefined) {
      loopSeg = null;
      const targetT = seekTo(Number(btn.dataset.ltJump));
      clearConflictingLoopsForSeek(targetT);
      audio.play().catch(() => {});
      syncPlayerControlsDom();
      return true;
    }
    if (btn.dataset.ltLoopSeg !== undefined) {
      const idx = Number(btn.dataset.ltLoopSeg);
      const { sec } = currentSetAndSec();
      const seg = sec?.segments?.[idx];
      if (!seg) return true;
      if (loopSeg && loopSeg.idx === idx) {
        loopSeg = null;
        B().toast('已取消单句循环');
      } else {
        loopA = null;
        loopB = null;
        loopSeg = { idx, t0: Math.max(0, seg.t0 - 0.1), t1: seg.t1 + 0.15 };
        seekTo(loopSeg.t0);
        audio.play().catch(() => {});
        B().toast('已开启该句单句循环跟读');
      }
      syncPlayerControlsDom();
      return true;
    }
    if (btn.dataset.ltQ && btn.dataset.ltOpt) {
      if (!draft || draft.submittedId) return true;
      const qNo = Number(btn.dataset.ltQ);
      const opt = btn.dataset.ltOpt;
      draft.answers[qNo] = opt;
      saveDraftNow();
      const optsWrap = btn.closest('.q-opts');
      if (optsWrap) {
        optsWrap.querySelectorAll('.lt-opt[data-lt-q]').forEach(b => {
          b.classList.toggle('selected', b.dataset.ltOpt === opt);
        });
      } else {
        B().rerenderKeepScroll();
      }
      return true;
    }
    if (btn.dataset.ltStrike) {
      if (!draft || draft.submittedId) return true;
      const key = btn.dataset.ltStrike;
      const on = !draft.struck[key];
      draft.struck[key] = on;
      saveDraftNow();
      btn.classList.toggle('on', on);
      const optBtn = btn.closest('.lt-opt-row')?.querySelector('.lt-opt');
      if (optBtn) optBtn.classList.toggle('struck', on);
      return true;
    }
    if (btn.dataset.ltHes) {
      if (!draft || draft.submittedId) return true;
      const qn = Number(btn.dataset.ltHes);
      const isHes = draft.marks[qn] !== 'hesitant';
      draft.marks[qn] = isHes ? 'hesitant' : '';
      saveDraftNow();
      btn.classList.toggle('active', isHes);
      btn.textContent = isHes ? '★ 拿不准' : '标为拿不准';
      return true;
    }
    if (btn.dataset.ltTagQ && btn.dataset.ltTag) {
      const att = activeAttempt();
      const item = att?.items?.find(x => x.no === Number(btn.dataset.ltTagQ));
      if (item) {
        item.errorTags ||= [];
        const i = item.errorTags.indexOf(btn.dataset.ltTag);
        if (i >= 0) item.errorTags.splice(i, 1);
        else item.errorTags.push(btn.dataset.ltTag);
        att.updatedAt = Date.now();
        B().saveState();
        B().markDirty?.('listening-tag');
        B().rerenderKeepScroll();
      }
      return true;
    }
    if (btn.dataset.ltAddWord) {
      const w = btn.dataset.ltAddWord;
      B().addWordRecord(w, btn.dataset.ltAddGloss || '六级听力核心词', '', false);
      B().toast(`已将「${w}」加入生词队列，同步后回流手机词卡`);
      btn.className = 'ok-sm';
      btn.textContent = '✓ 已收';
      const norm = SyncModel.normWord(w);
      document.querySelectorAll('.tok[data-ltok]').forEach(el => {
        if (SyncModel.normWord(el.dataset.ltok) === norm) el.classList.add('collected');
      });
      return true;
    }
    if (btn.dataset.ltDelBm !== undefined && localFile) {
      localFile.bookmarks.splice(Number(btn.dataset.ltDelBm), 1);
      saveLocalBookmarks();
      B().rerenderKeepScroll();
      return true;
    }

    const act = btn.dataset.ltAct;
    if (!act) return false;
    if (act === 'back-sets') { stopPlayback(); clearSavedDraft(); subMode = 'sets'; B().rerender(); return true; }
    if (act === 'retry-audio') { retryAudio(); return true; }
    if (act === 'copy-online-url') {
      (B().copyText ? B().copyText(ONLINE_PWA_URL) : navigator.clipboard?.writeText(ONLINE_PWA_URL))
        ?.then(() => B().toast(`已复制在线版网址：${ONLINE_PWA_URL}`))
        .catch(() => B().toast(`请访问：${ONLINE_PWA_URL}`));
      return true;
    }
    if (act === 'toggle-guide') { showPostGuide = !showPostGuide; B().rerenderKeepScroll(); return true; }
    if (act === 'coach-slow') {
      applyPlaybackRate(0.85);
      loopSeg = null;
      const t = Number(btn.dataset.ltSlowT || 0);
      const targetT = seekTo(Number.isFinite(t) ? t : 0);
      clearConflictingLoopsForSeek(targetT);
      audio.play().catch(() => {});
      B().toast('已切 0.85x 慢速并跳至关键信号句：跟着大声读 3 遍，再点左侧 🔁 死磕错句');
      syncPlayerControlsDom();
      return true;
    }
    if (act === 'coach-blind') {
      applyPlaybackRate(1.0);
      loopSeg = null;
      loopA = null;
      loopB = null;
      seekTo(0);
      audio.play().catch(() => {});
      B().toast('已切 1.0x 原速从头播放：眼睛离开听稿闭眼复听，检验直接听懂画面！');
      syncPlayerControlsDom();
      return true;
    }
    if (act === 'coach-sync') { B().syncWithGitHub(false); return true; }
    if (act === 'open-essay') { B().openEssayModal?.('sk1'); return true; }
    if (act === 'play') {
      if (audio.paused) {
        if (audio.readyState < 2) { audioStatus = 'loading'; syncPlayerDom(); }
        audio.play().catch(() => {
          audioStatus = 'error';
          audioErrorMsg = location.protocol === 'file:'
            ? '离网单文件不含内置 45MB 真题 MP3，请访问在线版或使用「本地 MP3 精听夹」'
            : '音频加载中或弱网中断，请点击「重新加载音频」重试';
          syncPlayerDom();
          B().toast(audioErrorMsg);
        });
      } else {
        audio.pause();
      }
      syncPlayerDom();
      return true;
    }
    if (act === 'set-a') {
      loopSeg = null;
      loopA = audio.currentTime;
      if (loopB != null && loopB <= loopA) loopB = null;
      saveDraftNow();
      B().toast(`已设 A 点：${fmtTime(loopA)}`);
      syncPlayerControlsDom();
      return true;
    }
    if (act === 'set-b') {
      loopSeg = null;
      if (loopA == null) { B().toast('请先点「设 A 点」'); return true; }
      if (audio.currentTime <= loopA + 0.5) { B().toast('B 点需晚于 A 点'); return true; }
      loopB = audio.currentTime;
      audio.currentTime = loopA;
      saveDraftNow();
      audio.play().catch(() => {});
      B().toast(`A–B 循环已开启：${fmtTime(loopA)}–${fmtTime(loopB)}`);
      syncPlayerControlsDom();
      return true;
    }
    if (act === 'clear-ab') { loopA = null; loopB = null; loopSeg = null; saveDraftNow(); syncPlayerControlsDom(); return true; }
    if (act === 'toggle-exam') { examMode = !examMode; saveDraftNow(); B().rerenderKeepScroll(); return true; }
    if (act === 'force-transcript') { forceShowTranscript = true; B().rerenderKeepScroll(); return true; }
    if (act === 'toggle-zh') { showZhTranscript = !showZhTranscript; B().rerenderKeepScroll(); return true; }
    if (act === 'toggle-printed') { showPrinted2023 = !showPrinted2023; B().rerenderKeepScroll(); return true; }
    if (act === 'toggle-wscript') { showWarmupScript = !showWarmupScript; B().rerenderKeepScroll(); return true; }
    if (act === 'submit') { submitSection(); return true; }
    if (act === 'redo') { redoSection(); return true; }
    if (act === 'pick-local') { document.getElementById('local-audio-input')?.click(); return true; }
    if (act === 'add-bm' && localFile) {
      localFile.bookmarks.push({ t: audio.currentTime, note: `听不清 / 连读卡点 #${localFile.bookmarks.length + 1}` });
      saveLocalBookmarks();
      B().toast(`已标记 ${fmtTime(audio.currentTime)}`);
      B().rerenderKeepScroll();
      return true;
    }
    return false;
  }

  function commitSeekValue(rawVal) {
    const target = Number(rawVal);
    if (!Number.isFinite(target)) return;
    const clamped = Number.isFinite(audio.duration) && audio.duration > 0
      ? Math.max(0, Math.min(audio.duration, target))
      : Math.max(0, target);
    const loopCleared = clearConflictingLoopsForSeek(clamped);
    if (Math.abs((audio.currentTime || 0) - clamped) > 0.25 || audio.readyState < 1) {
      seekTo(clamped);
    } else {
      savedCurrentTime = clamped;
      pendingSeekTime = null;
    }
    saveDraftNow();
    if (loopCleared) syncPlayerControlsDom();
    else syncPlayerDom();
  }

  function handleInput(e) {
    if (e.target.id === 'lt-seek') {
      isSeeking = true;
      const target = Number(e.target.value);
      const curEl = document.getElementById('lt-cur');
      if (curEl && Number.isFinite(target)) curEl.textContent = fmtTime(target);
      const bmCur = document.getElementById('lt-bm-cur');
      if (bmCur && Number.isFinite(target)) bmCur.textContent = fmtTime(target);
      return true;
    }
    return false;
  }

  let seekListenersBound = false;
  function bindSeekDragListeners() {
    if (seekListenersBound) return;
    seekListenersBound = true;
    const startSeek = e => {
      if (e.target && e.target.id === 'lt-seek') isSeeking = true;
    };
    const endSeek = () => {
      if (!isSeeking) return;
      isSeeking = false;
      const seekEl = document.getElementById('lt-seek');
      if (seekEl) commitSeekValue(seekEl.value);
    };
    document.addEventListener('pointerdown', startSeek, true);
    document.addEventListener('touchstart', startSeek, { capture: true, passive: true });
    document.addEventListener('mousedown', startSeek, true);
    document.addEventListener('pointerup', endSeek, true);
    document.addEventListener('pointercancel', endSeek, true);
    document.addEventListener('touchend', endSeek, true);
    document.addEventListener('mouseup', endSeek, true);
    document.addEventListener('change', e => {
      if (e.target && e.target.id === 'lt-seek') {
        isSeeking = false;
        commitSeekValue(e.target.value);
      }
    }, true);
  }

  function bindLocalInput() {
    bindSeekDragListeners();
    const inp = document.getElementById('local-audio-input');
    if (!inp) return;
    inp.addEventListener('change', e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      if (localFile?.url) URL.revokeObjectURL(localFile.url);
      const savedMap = loadLocalBookmarksMap();
      const restoredBms = Array.isArray(savedMap[f.name]) ? savedMap[f.name] : [];
      localFile = { name: f.name, url: URL.createObjectURL(f), bookmarks: restoredBms };
      setAudioSrc(localFile.url, false);
      subMode = 'local';
      B().toast(restoredBms.length ? `已载入本地音频并恢复 ${restoredBms.length} 个书签：${f.name}` : `已载入本地音频：${f.name}`);
      B().rerender();
    });
  }

  return {
    render, handleClick, handleInput, stopPlayback, bindLocalInput, openSection,
    restoreDraftIfAny, hasUnsubmittedDraft, saveDraftNow, clearSavedDraft,
    LISTEN_TAGS, _audio: audio,
  };
})();
