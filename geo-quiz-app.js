(() => {
  'use strict';

  const { UNITS, QUESTIONS } = window.GEO_DATA;
  const STATS_KEY = 'geoQuizStatsV1';
  const SETTINGS_KEY = 'geoQuizSettingsV1';
  const RING_LEN = 326.73;
  const MODE_LABEL = { flash: '一問一答', tf: '正誤問題', map: '地図問題', mix: 'ミックス' };

  const $ = (id) => document.getElementById(id);
  const el = {
    homeScreen: $('homeScreen'),
    quizScreen: $('quizScreen'),
    resultScreen: $('resultScreen'),
    statAnswered: $('statAnswered'),
    statAccuracy: $('statAccuracy'),
    statStreak: $('statStreak'),
    unitLegend: $('unitLegend'),
    poolCount: $('poolCount'),
    startBtn: $('startBtn'),
    startLabel: $('startLabel'),
    quizBack: $('quizBack'),
    quizUnitTag: $('quizUnitTag'),
    quizProgressText: $('quizProgressText'),
    quizProgressBar: $('quizProgressBar'),
    quizScore: $('quizScore'),
    questionCard: $('questionCard'),
    soundBtn: $('soundBtn'),
    themeBtn: $('themeBtn'),
    resetBtn: $('resetBtn'),
    unitStats: $('unitStats'),
    bestAcc: $('bestAcc'),
    sessionCount: $('sessionCount'),
    bestStreak: $('bestStreak'),
    resultRing: $('resultRing'),
    resultPercent: $('resultPercent'),
    resultMeta: $('resultMeta'),
    rankLetter: $('rankLetter'),
    resultTitle: $('resultTitle'),
    resultMessage: $('resultMessage'),
    resultCorrect: $('resultCorrect'),
    resultWrong: $('resultWrong'),
    resultStreak: $('resultStreak'),
    resultTime: $('resultTime'),
    reviewCount: $('reviewCount'),
    reviewList: $('reviewList'),
    retryBtn: $('retryBtn'),
    reviewWrongBtn: $('reviewWrongBtn'),
    resultHomeBtn: $('resultHomeBtn'),
    quitDialog: $('quitDialog'),
    resetDialog: $('resetDialog'),
    confirmQuit: $('confirmQuit'),
    confirmReset: $('confirmReset'),
    confetti: $('confetti')
  };

  const state = {
    mode: 'mix',
    unit: 'all',
    count: 10,
    queue: [],
    index: 0,
    correct: 0,
    streak: 0,
    maxStreak: 0,
    answers: [],
    answered: false,
    revealed: false,
    startAt: 0,
    reviewOnly: false,
    sessionMode: 'mix',
    sessionUnit: 'all'
  };

  let theme = 'light';
  let soundOn = true;

  /* ---------------- storage ---------------- */
  function readJSON(key) {
    try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; }
    catch (err) { return {}; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* ignore */ }
  }

  function defaultStats() {
    return {
      answered: 0, correct: 0, sessions: 0, bestAccuracy: 0, bestStreak: 0,
      days: [],
      units: { sea: { a: 0, c: 0 }, dry: { a: 0, c: 0 }, africa: { a: 0, c: 0 } }
    };
  }

  function loadStats() {
    const raw = readJSON(STATS_KEY);
    const base = defaultStats();
    const s = Object.assign(base, raw);
    s.units = {};
    ['sea', 'dry', 'africa'].forEach((k) => {
      const u = raw.units && raw.units[k] ? raw.units[k] : {};
      s.units[k] = { a: Number(u.a) || 0, c: Number(u.c) || 0 };
    });
    s.days = Array.isArray(raw.days) ? raw.days.filter((d) => typeof d === 'string').slice(-400) : [];
    ['answered', 'correct', 'sessions', 'bestAccuracy', 'bestStreak'].forEach((k) => {
      s[k] = Number(s[k]) || 0;
    });
    return s;
  }

  let stats = loadStats();

  function loadSettings() {
    const s = readJSON(SETTINGS_KEY);
    if (MODE_LABEL[s.mode]) state.mode = s.mode;
    if (s.unit === 'all' || UNITS[s.unit]) state.unit = s.unit;
    const n = Number(s.count);
    if ([10, 20, 30, 0].indexOf(n) !== -1) state.count = n;
    if (s.theme === 'dark' || s.theme === 'light') theme = s.theme;
    if (s.sound === false) soundOn = false;
  }

  function persist() {
    writeJSON(SETTINGS_KEY, {
      mode: state.mode, unit: state.unit, count: state.count, theme, sound: soundOn
    });
  }

  function saveStats() { writeJSON(STATS_KEY, stats); }

  function dateKey(d) {
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }

  function dayStreak() {
    const set = new Set(stats.days);
    const d = new Date();
    if (!set.has(dateKey(d))) d.setDate(d.getDate() - 1);
    let n = 0;
    while (set.has(dateKey(d))) { n += 1; d.setDate(d.getDate() - 1); }
    return n;
  }

  function touchToday() {
    const key = dateKey(new Date());
    if (stats.days.indexOf(key) === -1) {
      stats.days.push(key);
      stats.days = stats.days.slice(-400);
    }
  }

  /* ---------------- sound ---------------- */
  let audioCtx = null;

  function audio() {
    if (!soundOn) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { audioCtx = new AC(); } catch (err) { return null; }
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function tone(freq, dur, type, vol, delay) {
    const ctx = audio();
    if (!ctx) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.04, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 0.08));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + (dur || 0.08) + 0.04);
  }

  function sfx(kind) {
    if (!soundOn) return;
    if (kind === 'reveal') tone(560, 0.07, 'sine', 0.03);
    else if (kind === 'ok') { tone(660, 0.09, 'sine', 0.04); tone(880, 0.1, 'sine', 0.04, 0.07); }
    else if (kind === 'ng') { tone(200, 0.16, 'triangle', 0.05); tone(150, 0.18, 'triangle', 0.04, 0.09); }
    else if (kind === 'finish') { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'sine', 0.035, i * 0.09)); }
  }

  /* ---------------- helpers ---------------- */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function getPool() {
    return QUESTIONS.filter((q) =>
      (state.unit === 'all' || q.unit === state.unit) &&
      (state.mode === 'mix' || q.type === state.mode)
    );
  }

  function isLast() { return state.index >= state.queue.length - 1; }

  function formatTime(ms) {
    const total = Math.max(0, Math.round(ms / 1000));
    return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
  }

  function countUp(node, target) {
    const start = performance.now();
    const dur = 850;
    const ease = (p) => 1 - Math.pow(1 - p, 3);
    function step(now) {
      const p = Math.min(1, (now - start) / dur);
      node.textContent = String(Math.round(target * ease(p)));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* ---------------- theme / sound UI ---------------- */
  function applyTheme(next) {
    theme = next;
    document.documentElement.setAttribute('data-theme', theme);
    el.themeBtn.textContent = theme === 'dark' ? '☀️' : '🌙';
    el.themeBtn.setAttribute('aria-label', theme === 'dark' ? 'ライトテーマに切り替える' : 'ダークテーマに切り替える');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0d1417' : '#0f7b6c');
  }

  function applySound() {
    el.soundBtn.textContent = soundOn ? '🔊' : '🔇';
    el.soundBtn.setAttribute('aria-label', soundOn ? 'サウンドをオフにする' : 'サウンドをオンにする');
  }

  /* ---------------- screens ---------------- */
  function showScreen(name) {
    el.homeScreen.hidden = name !== 'home';
    el.quizScreen.hidden = name !== 'quiz';
    el.resultScreen.hidden = name !== 'result';
    window.scrollTo(0, 0);
  }

  /* ---------------- home ---------------- */
  function renderSetup() {
    document.querySelectorAll('[data-mode]').forEach((b) => {
      b.classList.toggle('selected', b.dataset.mode === state.mode);
      b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode));
    });
    document.querySelectorAll('#unitChips [data-unit]').forEach((b) => {
      b.classList.toggle('selected', b.dataset.unit === state.unit);
      b.setAttribute('aria-pressed', String(b.dataset.unit === state.unit));
    });
    document.querySelectorAll('#countChips [data-count]').forEach((b) => {
      b.classList.toggle('selected', Number(b.dataset.count) === state.count);
      b.setAttribute('aria-pressed', String(Number(b.dataset.count) === state.count));
    });

    const pool = getPool();
    const n = state.count === 0 ? pool.length : Math.min(state.count, pool.length);
    el.poolCount.textContent = String(pool.length);
    el.startLabel.textContent = n ? 'スタート（' + n + '問）' : 'スタート';
    el.startBtn.disabled = n === 0;
  }

  function renderStats() {
    const acc = stats.answered ? Math.round((stats.correct / stats.answered) * 100) : null;
    el.statAnswered.textContent = String(stats.answered);
    el.statAccuracy.textContent = acc === null ? '—' : acc + '%';
    el.statStreak.innerHTML = dayStreak() + '<small>日</small>';
    el.bestAcc.textContent = stats.bestAccuracy ? stats.bestAccuracy + '%' : '—';
    el.sessionCount.textContent = String(stats.sessions);
    el.bestStreak.textContent = String(stats.bestStreak);

    el.unitLegend.innerHTML = Object.keys(UNITS).map((key) => {
      const u = UNITS[key];
      const count = QUESTIONS.filter((q) => q.unit === key).length;
      return '<span class="legend-item" style="--c:' + u.color + '"><i></i>' +
        esc(u.short) + '<small>' + count + '問</small></span>';
    }).join('');

    el.unitStats.innerHTML = Object.keys(UNITS).map((key) => {
      const u = UNITS[key];
      const s = stats.units[key];
      const p = s.a ? Math.round((s.c / s.a) * 100) : 0;
      const pct = s.a ? p + '%' : '—';
      const note = s.a ? s.a + '問中 ' + s.c + '問正解' : 'まだ記録がありません';
      return '<div class="unit-stat" style="--c:' + u.color + '">' +
        '<div class="unit-stat-head"><i></i><span>' + esc(u.name) + '</span>' +
        '<b class="' + (s.a ? '' : 'none') + '">' + pct + '</b></div>' +
        '<div class="mini-bar"><i style="--p:' + p + '%"></i></div>' +
        '<small>' + note + '</small></div>';
    }).join('');
  }

  function renderHome() {
    renderSetup();
    renderStats();
  }

  /* ---------------- session ---------------- */
  function startSession(items, opts) {
    if (!items.length) return;
    const o = opts || {};
    state.queue = items;
    state.index = 0;
    state.correct = 0;
    state.streak = 0;
    state.maxStreak = 0;
    state.answers = [];
    state.answered = false;
    state.revealed = false;
    state.startAt = Date.now();
    state.reviewOnly = !!o.reviewOnly;
    state.sessionMode = o.mode || state.mode;
    state.sessionUnit = o.unit || state.unit;
    showScreen('quiz');
    renderQuestion();
  }

  function startFromHome() {
    const pool = getPool();
    if (!pool.length) return;
    const n = state.count === 0 ? pool.length : Math.min(state.count, pool.length);
    startSession(shuffle(pool.slice()).slice(0, n));
  }

  function renderQuestion() {
    const q = state.queue[state.index];
    if (!q) return;
    const u = UNITS[q.unit];
    state.answered = false;
    state.revealed = false;

    el.quizUnitTag.textContent = state.reviewOnly ? '復習ノート' : u.short;
    el.quizUnitTag.style.setProperty('--c', u.color);
    el.quizProgressText.textContent = (state.index + 1) + ' / ' + state.queue.length;
    el.quizProgressBar.style.width = ((state.index / state.queue.length) * 100) + '%';
    el.quizScore.textContent = String(state.correct);
    el.questionCard.style.setProperty('--unit-color', u.color);

    const streakTag = state.streak > 0
      ? '<span class="streak-tag">🔥 ' + state.streak + '連続</span>' : '';
    const tags = '<div class="q-tag-row">' +
      '<span class="unit-tag" style="--c:' + u.color + '"><i></i>' + esc(u.short) + '</span>' +
      '<span class="type-tag">' + (q.type === 'flash' ? '一問一答' : q.type === 'map' ? '地図問題' : '正誤問題') + '</span>' +
      streakTag + '</div>';

    if (q.type === 'flash') {
      el.questionCard.innerHTML = tags +
        '<h2 class="q-text">' + esc(q.q) + '</h2>' +
        '<div class="answer-zone" id="answerZone">' +
        '<button class="reveal-btn" type="button" id="revealBtn"><span>答えを見る</span><kbd>Space</kbd></button>' +
        '</div>';
      $('revealBtn').addEventListener('click', revealFlash);
    } else if (q.type === 'map') {
      const choices = q.c.map((text, i) =>
        '<button class="map-choice" type="button" data-i="' + i + '">' +
        '<span>' + esc(text) + '</span><kbd>' + (i + 1) + '</kbd></button>'
      ).join('');
      el.questionCard.innerHTML = tags +
        '<h2 class="q-text map-q">' + esc(q.q) + '</h2>' +
        renderMap(q) +
        '<div class="map-choices" id="mapChoices">' + choices + '</div>' +
        '<div id="mapFeedback"></div>';
      el.questionCard.querySelectorAll('.map-choice').forEach((b) => {
        b.addEventListener('click', () => answerMap(Number(b.dataset.i)));
      });
    } else {
      el.questionCard.innerHTML = tags +
        '<h2 class="q-text">' + esc(q.q) + '</h2>' +
        '<p class="tf-prompt">この文は正しいですか？</p>' +
        '<div class="tf-buttons" id="tfButtons">' +
        '<button class="tf-btn true" type="button" data-val="true"><kbd>1</kbd><span class="mark">○</span><span class="lbl">正しい</span></button>' +
        '<button class="tf-btn false" type="button" data-val="false"><kbd>2</kbd><span class="mark">×</span><span class="lbl">誤り</span></button>' +
        '</div><div id="tfFeedback"></div>';
      el.questionCard.querySelectorAll('.tf-btn').forEach((b) => {
        b.addEventListener('click', () => answerTF(b.dataset.val === 'true'));
      });
    }
  }

  function renderMap(q) {
    const maps = window.GEO_MAPS && window.GEO_MAPS.maps;
    const map = maps && maps[q.map];
    if (!map) {
      return '<div class="map-missing">地図データを読み込めませんでした。</div>';
    }
    const focus = new Set(q.focus || []);
    const paths = map.paths.map((p) => {
      const cls = 'map-country' +
        (p.ctx ? ' is-ctx' : '') +
        (focus.has(p.id) ? ' is-focus' : '');
      return '<path class="' + cls + '" data-id="' + p.id + '" d="' + p.d + '"></path>';
    }).join('');

    let guides = '';
    if (map.guides) {
      if (typeof map.guides.equator === 'number') {
        guides += guideLine(map, map.guides.equator, '赤道');
      }
      if (typeof map.guides.tropic === 'number') {
        guides += guideLine(map, map.guides.tropic, '北回帰線');
      }
    }

    let pin = '';
    if (q.mark && map.points && map.points[q.mark]) {
      const p = map.points[q.mark];
      pin = '<g class="map-pin" data-mark="' + q.mark + '" transform="translate(' + p[0] + ' ' + p[1] + ')">' +
        '<circle class="pin-ring" r="15"></circle>' +
        '<circle class="pin-core" r="10"></circle>' +
        '<text class="pin-text" y="4">1</text></g>';
    }

    const legend = focus.size
      ? '<span class="lg-focus"></span>色をつけた国'
      : '<span class="lg-pin">1</span>①の地点';

    return '<div class="map-wrap">' +
      '<svg class="map-svg" viewBox="0 0 ' + map.w + ' ' + map.h + '" role="img" aria-label="' + esc(q.q) + '">' +
      '<rect class="map-water" x="0" y="0" width="' + map.w + '" height="' + map.h + '"></rect>' +
      '<g class="map-countries">' + paths + '</g>' +
      guides +
      pin +
      '</svg>' +
      '<div class="map-legend">' + legend + '</div>' +
      '</div>';
  }

  function guideLine(map, y, label) {
    return '<line class="map-guide" x1="0" y1="' + y + '" x2="' + map.w + '" y2="' + y + '"></line>' +
      '<text class="map-guide-label" x="9" y="' + (y - 6) + '">' + label + '</text>';
  }

  function answerMap(index) {
    if (state.answered) return;
    const q = state.queue[state.index];
    if (!q || q.type !== 'map') return;
    if (index < 0 || index >= q.c.length) return;
    state.answered = true;
    const correct = index === q.ans;
    record(q, correct, q.c[index]);

    const choices = $('mapChoices');
    if (choices) {
      choices.querySelectorAll('.map-choice').forEach((b, i) => {
        b.disabled = true;
        if (i === q.ans) b.classList.add('is-correct');
        else if (i === index) b.classList.add('is-wrong');
        if (i === index) b.classList.add('chosen');
      });
    }

    const fb = $('mapFeedback');
    if (!fb) return;
    fb.innerHTML =
      '<div class="feedback ' + (correct ? 'ok' : 'ng') + '">' +
      '<div class="fb-head"><span class="fb-icon">' + (correct ? '✓' : '✕') + '</span>' +
      '<div><b>' + (correct ? '正解！' : 'おしい！') + '</b>' +
      '<span class="fb-correct">正解は「' + esc(q.c[q.ans]) + '」</span></div></div>' +
      '<div class="explain"><span class="label">解説</span><p>' + esc(q.e) + '</p></div>' +
      addNextRow() + '</div>';
    $('nextBtn').addEventListener('click', nextQuestion);
  }

  function revealFlash() {
    if (state.revealed || state.answered) return;
    const q = state.queue[state.index];
    if (!q || q.type !== 'flash') return;
    state.revealed = true;
    const zone = $('answerZone');
    if (!zone) return;
    zone.innerHTML =
      '<div class="answer-box"><span class="label">答え</span><p>' + esc(q.a) + '</p></div>' +
      '<div class="explain"><span class="label">解説</span><p>' + esc(q.e) + '</p></div>' +
      '<div class="self-eval">' +
      '<button class="eval ok" type="button" id="evalOk"><span>✓ わかった</span><kbd>1</kbd></button>' +
      '<button class="eval ng" type="button" id="evalNg"><span>△ あやしい</span><kbd>2</kbd></button>' +
      '</div>';
    $('evalOk').addEventListener('click', () => gradeFlash(true));
    $('evalNg').addEventListener('click', () => gradeFlash(false));
    sfx('reveal');
  }

  function record(q, correct, given) {
    state.answers.push({ q: q, correct: correct, given: given });
    if (correct) {
      state.correct += 1;
      state.streak += 1;
      if (state.streak > state.maxStreak) state.maxStreak = state.streak;
    } else {
      state.streak = 0;
    }
    el.quizScore.textContent = String(state.correct);
    el.quizProgressBar.style.width = (((state.index + 1) / state.queue.length) * 100) + '%';

    stats.answered += 1;
    if (correct) stats.correct += 1;
    const us = stats.units[q.unit];
    us.a += 1;
    if (correct) us.c += 1;
    touchToday();
    saveStats();

    sfx(correct ? 'ok' : 'ng');
    if (navigator.vibrate) {
      try { navigator.vibrate(correct ? 8 : [18, 40, 18]); } catch (err) { /* ignore */ }
    }
  }

  function addNextRow() {
    return '<div class="next-row"><button class="next-btn" type="button" id="nextBtn">' +
      (isLast() ? '結果を見る' : '次へ') + ' <span>→</span></button><kbd>Enter</kbd></div>';
  }

  function gradeFlash(correct) {
    if (state.answered) return;
    const q = state.queue[state.index];
    if (!q || q.type !== 'flash') return;
    state.answered = true;
    record(q, correct, correct ? 'わかった' : 'あやしい');

    const zone = $('answerZone');
    if (!zone) return;
    const evalBox = zone.querySelector('.self-eval');
    if (evalBox) evalBox.remove();
    zone.insertAdjacentHTML('beforeend',
      '<div class="self-result ' + (correct ? 'ok' : 'ng') + '">' +
      (correct ? '✓ わかった！と記録しました' : '△ 復習ノートに追加しました') + '</div>' +
      addNextRow());
    $('nextBtn').addEventListener('click', nextQuestion);
  }

  function answerTF(value) {
    if (state.answered) return;
    const q = state.queue[state.index];
    if (!q || q.type !== 'tf') return;
    state.answered = true;
    const correct = value === q.ok;
    record(q, correct, value ? '○ 正しい' : '× 誤り');

    el.questionCard.querySelectorAll('.tf-btn').forEach((b) => {
      const v = b.dataset.val === 'true';
      b.disabled = true;
      if (v === q.ok) b.classList.add('is-correct');
      else if (v === value) b.classList.add('is-wrong');
      if (v === value) b.classList.add('chosen');
    });

    $('tfFeedback').innerHTML =
      '<div class="feedback ' + (correct ? 'ok' : 'ng') + '">' +
      '<div class="fb-head"><span class="fb-icon">' + (correct ? '✓' : '✕') + '</span>' +
      '<div><b>' + (correct ? '正解！' : 'おしい！') + '</b>' +
      '<span class="fb-correct">正解は「' + (q.ok ? '○ 正しい' : '× 誤り') + '」</span></div></div>' +
      '<div class="explain"><span class="label">解説</span><p>' + esc(q.e) + '</p></div>' +
      addNextRow() + '</div>';
    $('nextBtn').addEventListener('click', nextQuestion);
  }

  function nextQuestion() {
    if (state.index + 1 >= state.queue.length) {
      finish();
      return;
    }
    state.index += 1;
    renderQuestion();
  }

  /* ---------------- result ---------------- */
  function finish() {
    const total = state.answers.length;
    const acc = total ? Math.round((state.correct / total) * 100) : 0;
    const rank = acc >= 90 ? 'S' : acc >= 80 ? 'A' : acc >= 70 ? 'B' : acc >= 60 ? 'C' : 'D';
    const rankColor = { S: '#c99a2e', A: '#0f7b6c', B: '#2f6d9e', C: '#6f7c81', D: '#cf5340' }[rank];
    const titles = {
      S: '完璧です！', A: 'よくできました', B: 'いい調子です', C: 'もう一息', D: 'ここから伸びます'
    };
    const messages = {
      S: 'この単元はもう自分のもの。解説を読み返して、知識を確実に定着させよう。',
      A: 'あと少しで満点。間違えた問題だけ復習すれば、次はSランクを狙える。',
      B: '基礎はつかめています。復習ノートで、あいまいだった用語を確認しよう。',
      C: '解説を読んで、なぜそうなるのかをセットで覚えるのがおすすめ。',
      D: 'まずは解説をじっくり読もう。同じ範囲でもう一度挑戦すると、ぐっと覚えやすくなる。'
    };
    const modeLabel = state.reviewOnly ? '復習' :
      (MODE_LABEL[state.sessionMode] || 'ミックス');
    const unitLabel = state.reviewOnly ? '間違えた問題' :
      (state.sessionUnit === 'all' ? '全範囲' : UNITS[state.sessionUnit].short);

    stats.sessions += 1;
    stats.bestAccuracy = Math.max(stats.bestAccuracy, acc);
    stats.bestStreak = Math.max(stats.bestStreak, state.maxStreak);
    touchToday();
    saveStats();

    el.resultMeta.textContent = modeLabel + ' ・ ' + unitLabel + ' ・ ' + total + '問';
    el.rankLetter.textContent = rank;
    el.rankLetter.className = 'rank-badge rank-' + rank;
    el.resultTitle.textContent = titles[rank];
    el.resultMessage.textContent = messages[rank];
    el.resultCorrect.textContent = String(state.correct);
    el.resultWrong.textContent = String(total - state.correct);
    el.resultStreak.textContent = String(state.maxStreak);
    el.resultTime.textContent = formatTime(Date.now() - state.startAt);
    el.resultPercent.textContent = String(acc);
    countUp(el.resultPercent, acc);

    el.resultRing.style.stroke = rankColor;
    el.resultRing.style.transition = 'none';
    el.resultRing.style.strokeDashoffset = String(RING_LEN);
    void el.resultRing.getBoundingClientRect();
    el.resultRing.style.transition = '';
    el.resultRing.style.strokeDashoffset = String(RING_LEN * (1 - acc / 100));

    renderReview();
    const wrongCount = state.answers.filter((a) => !a.correct).length;
    el.reviewWrongBtn.disabled = wrongCount === 0;
    el.reviewWrongBtn.textContent = wrongCount === 0 ? '間違いなし' : '間違いだけ復習';

    showScreen('result');
    sfx('finish');
    if (acc >= 80) confetti();
  }

  function renderReview() {
    const wrong = state.answers.filter((a) => !a.correct);
    el.reviewCount.textContent = wrong.length + '問';
    if (!wrong.length) {
      el.reviewList.innerHTML =
        '<div class="empty-review"><div class="big">🎉</div><b>全問正解！</b>' +
        '<span>この調子で次の範囲にも挑戦しよう。</span></div>';
      return;
    }
    el.reviewList.innerHTML = wrong.map((a, i) => {
      const q = a.q;
      const correctText = q.type === 'flash' ? q.a : q.type === 'map' ? q.c[q.ans] : (q.ok ? '○ 正しい' : '× 誤り');
      return '<details class="review-item"><summary>' +
        '<span class="review-num">' + (i + 1) + '</span>' +
        '<span class="review-q">' + esc(q.q) + '</span>' +
        '<span class="chev">+</span></summary><div class="review-body">' +
        '<div class="review-row"><span class="rk">あなたの解答</span><span class="rv">' + esc(a.given) + '</span></div>' +
        '<div class="review-row"><span class="rk">正解</span><span class="rv correct">' + esc(correctText) + '</span></div>' +
        '<div class="explain small"><span class="label">解説</span><p>' + esc(q.e) + '</p></div>' +
        '</div></details>';
    }).join('');
  }

  function confetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#0f7b6c', '#d95a43', '#c99a2e', '#6d55b3', '#3aa6b9', '#e88a3c'];
    el.confetti.innerHTML = '';
    for (let i = 0; i < 70; i += 1) {
      const piece = document.createElement('i');
      piece.style.setProperty('--x', (Math.random() * 100).toFixed(2) + 'vw');
      piece.style.setProperty('--delay', (Math.random() * 0.5).toFixed(2) + 's');
      piece.style.setProperty('--dur', (2.1 + Math.random() * 1.7).toFixed(2) + 's');
      piece.style.setProperty('--rot', Math.round(Math.random() * 720 - 360) + 'deg');
      piece.style.background = colors[i % colors.length];
      el.confetti.appendChild(piece);
    }
    window.setTimeout(() => { el.confetti.innerHTML = ''; }, 4300);
  }

  /* ---------------- events ---------------- */
  function bind() {
    document.querySelectorAll('#modeGrid [data-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        state.mode = b.dataset.mode;
        persist();
        renderSetup();
      });
    });
    document.querySelectorAll('#unitChips [data-unit]').forEach((b) => {
      b.addEventListener('click', () => {
        state.unit = b.dataset.unit;
        persist();
        renderSetup();
      });
    });
    document.querySelectorAll('#countChips [data-count]').forEach((b) => {
      b.addEventListener('click', () => {
        state.count = Number(b.dataset.count);
        persist();
        renderSetup();
      });
    });

    el.startBtn.addEventListener('click', startFromHome);
    el.themeBtn.addEventListener('click', () => {
      applyTheme(theme === 'dark' ? 'light' : 'dark');
      persist();
    });
    el.soundBtn.addEventListener('click', () => {
      soundOn = !soundOn;
      applySound();
      persist();
      if (soundOn) sfx('reveal');
    });

    el.quizBack.addEventListener('click', () => {
      if (!el.quitDialog.open) el.quitDialog.showModal();
    });
    el.confirmQuit.addEventListener('click', () => {
      el.quitDialog.close();
      renderHome();
      showScreen('home');
    });
    el.resetBtn.addEventListener('click', () => {
      if (!el.resetDialog.open) el.resetDialog.showModal();
    });
    el.confirmReset.addEventListener('click', () => {
      stats = defaultStats();
      saveStats();
      el.resetDialog.close();
      renderStats();
    });

    document.querySelectorAll('dialog [data-close]').forEach((b) => {
      b.addEventListener('click', () => {
        const dlg = b.closest('dialog');
        if (dlg) dlg.close();
      });
    });
    [el.quitDialog, el.resetDialog].forEach((dlg) => {
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) dlg.close();
      });
    });

    el.retryBtn.addEventListener('click', () => {
      const pool = getPool();
      if (!pool.length) return;
      const n = state.count === 0 ? pool.length : Math.min(state.count, pool.length);
      startSession(shuffle(pool.slice()).slice(0, n));
    });
    el.reviewWrongBtn.addEventListener('click', () => {
      const wrong = state.answers.filter((a) => !a.correct).map((a) => a.q);
      if (!wrong.length) return;
      startSession(shuffle(wrong.slice()), { reviewOnly: true });
    });
    el.resultHomeBtn.addEventListener('click', () => {
      renderHome();
      showScreen('home');
    });

    document.addEventListener('keydown', onKey);
  }

  function onKey(e) {
    if (document.querySelector('dialog[open]')) return;

    const target = e.target;
    const interactive = target && target.closest &&
      target.closest('button, summary, a, input, select, textarea');

    if (!el.homeScreen.hidden) {
      if ((e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') && !interactive) {
        e.preventDefault();
        startFromHome();
      }
      return;
    }

    if (el.quizScreen.hidden) return;
    const q = state.queue[state.index];
    if (!q) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      if (!el.quitDialog.open) el.quitDialog.showModal();
      return;
    }

    if (e.key === ' ' || e.key === 'Enter' || e.key === 'Spacebar') {
      if (interactive) return;
      if (q.type === 'flash' && !state.revealed) {
        e.preventDefault();
        revealFlash();
      } else if (state.answered) {
        e.preventDefault();
        nextQuestion();
      } else if (e.key === ' ') {
        e.preventDefault();
      }
      return;
    }

    if (q.type === 'map' && !state.answered && /^[1-4]$/.test(e.key)) {
      e.preventDefault();
      answerMap(Number(e.key) - 1);
      return;
    }

    if (e.key === '1' || e.key === '2') {
      const value = e.key === '1';
      if (q.type === 'tf' && !state.answered) {
        e.preventDefault();
        answerTF(value);
      } else if (q.type === 'flash' && state.revealed && !state.answered) {
        e.preventDefault();
        gradeFlash(value);
      }
    }
  }

  /* ---------------- init ---------------- */
  loadSettings();
  applyTheme(theme);
  applySound();
  bind();
  renderHome();
})();
