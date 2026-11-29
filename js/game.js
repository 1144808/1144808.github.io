(() => {
'use strict';
const $ = id => document.getElementById(id);
const LINES2 = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
// 4×4×4：格子編號 = 層*16 + 列*4 + 行；共 76 條四連線（含面與空間對角線）
const LINES3 = (() => {
  const seen = new Set(), out = [];
  for (let z = 0; z < 4; z++) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++)
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy && !dz) continue;
      if ([x + 3 * dx, y + 3 * dy, z + 3 * dz].some(v => v < 0 || v > 3)) continue;
      const L = [0, 1, 2, 3].map(k => (z + k * dz) * 16 + (y + k * dy) * 4 + x + k * dx);
      const key = [...L].sort((a, b) => a - b).join();
      if (!seen.has(key)) { seen.add(key); out.push(L); }
    }
  return out;
})();
let LINES = LINES2, mode = '2d';
const HUMAN = 1, CPU = 2;

/* ---------- 顏文字（可自行增減） ---------- */
const KAO = {
  high: ['(￣▽￣)', '( •̀ ω •́ )✧'],
  mid:  ['(・_・?)', '(-_-)'],
  low:  ['(;´Д`)', '(ㆆ _ ㆆ)'],
  cpuWin:    ['(*^▽^*)', '(๑•̀ㅂ•́)و✧', '(｀・ω・´)b'],
  humanWin:  ['(╥﹏╥)', '(T_T)', '(°ロ°)!'],
  draw:      ['(－‸ー)', '(￣ー￣)', '(・へ・)']
};
const pick = a => a[Math.floor(Math.random() * a.length)];
// 勝率門檻（已用實際演算校準：中心開局約 83%、角落開局約 93%、被逼和則趨近 0%）
const kaoByRate = p => { const [h, m] = mode === '2d' ? [0.9, 0.8] : [0.62, 0.4]; return pick(p >= h ? KAO.high : p >= m ? KAO.mid : KAO.low); };

/* ---------- AI ---------- */
const winner = b => { for (const L of LINES) { const f = b[L[0]]; if (f && L.every(i => b[i] === f)) return f; } return 0; };
const empties = b => b.reduce((r, v, i) => (v ? r : (r.push(i), r)), []);

// minimax：雙方皆最佳下法，CPU 勝 +1、和 0、敗 -1
function mm(b, t) {
  const w = winner(b); if (w) return w === CPU ? 1 : -1;
  const e = empties(b); if (!e.length) return 0;
  const vals = e.map(i => { b[i] = t; const v = mm(b, 3 - t); b[i] = 0; return v; });
  return t === CPU ? Math.max(...vals) : Math.min(...vals);
}
// 假設玩家隨機下子時，CPU 最終獲勝比例
const memo = new Map();
function winProb(b, t) {
  const k = b.join('') + t; if (memo.has(k)) return memo.get(k);
  const w = winner(b); let r;
  if (w) r = w === CPU ? 1 : 0;
  else {
    const e = empties(b);
    if (!e.length) r = 0;
    else {
      const v = e.map(i => { b[i] = t; const p = winProb(b, 3 - t); b[i] = 0; return p; });
      r = t === HUMAN ? v.reduce((x, y) => x + y) / v.length : Math.max(...v);
    }
  }
  memo.set(k, r); return r;
}
// 先保證不輸（minimax 最優），再從中挑「玩家隨機」下獲勝機率最高者
function cpuMove(b) {
  const cand = empties(b).map(i => {
    b[i] = CPU; const v = mm(b, HUMAN), p = winProb(b, HUMAN); b[i] = 0; return { i, v, p };
  });
  const best = Math.max(...cand.map(c => c.v));
  const safe = cand.filter(c => c.v === best).sort((x, y) => y.p - x.p);
  return safe[0];
}

/* ---------- 3D AI：限時迭代加深搜尋 + 雙重威脅偵測 + 強制應手延伸 ---------- */
const W3 = [0, 1, 10, 150];
const LT = Array.from({ length: 64 }, () => []);
LINES3.forEach((L, k) => L.forEach(i => LT[i].push(k)));
const wins3 = (b, i, who) => LT[i].some(k => LINES3[k].every(j => j === i || b[j] === who));
// 在 i 落子後，是否同時形成兩個「不同」的必殺點（對手只能擋一個）
function forkAt(b, i, me) {
  const t = new Set();
  for (const k of LT[i]) {
    let m = 0, o = 0, n = 0, e = -1;
    for (const j of LINES3[k]) { if (j === i) continue; if (b[j] === me) m++; else if (b[j]) o++; else { n++; e = j; } }
    if (!o && m === 2 && n === 1) t.add(e);
  }
  return t.size >= 2;
}
function lineScore(b, i, me) {
  let s = 0;
  for (const k of LT[i]) { let m = 0, o = 0; for (const j of LINES3[k]) b[j] === me ? m++ : b[j] && o++; s += (o ? 0 : W3[m] + 1) + (m ? 0 : W3[o] * 0.8); }
  return s;
}
function evalB(b, me) {
  let s = 0;
  for (const L of LINES3) { let m = 0, o = 0; for (const j of L) b[j] === me ? m++ : b[j] && o++; if (!o) s += W3[m]; else if (!m) s -= W3[o]; }
  return s;
}
const ordered = (b, em, me, n, noise = 0) => em.map(i => [lineScore(b, i, me) + lineScore(b, i, 3 - me) * 0.9 +
  (forkAt(b, i, me) ? 1e4 : 0) + (forkAt(b, i, 3 - me) ? 5e3 : 0) + Math.random() * noise, i])
  .sort((x, y) => y[0] - x[0]).slice(0, n).map(x => x[1]);
let deadline = 0;
function negamax(b, d, me, alpha, beta) {
  if (Date.now() > deadline) throw 0;
  const em = empties(b); if (!em.length) return 0;
  if (em.some(i => wins3(b, i, me))) return 1e5 + d;
  const opp = 3 - me, th = em.filter(i => wins3(b, i, opp));
  if (th.length > 1) return -1e5 - d;
  if (!th.length && em.some(i => forkAt(b, i, me))) return 9e4 + d;   // 有雙重威脅且對手無殺招：必勝
  if (d <= 0 && !th.length) return evalB(b, me);
  const mv = th.length ? th : ordered(b, em, me, d >= 4 ? 12 : d >= 2 ? 9 : 7);
  let best = -Infinity;
  for (const i of mv) {
    b[i] = me; let v;
    try { v = -negamax(b, th.length ? d : d - 1, opp, -beta, -alpha); } finally { b[i] = 0; }
    if (v > best) best = v; if (best > alpha) alpha = best; if (alpha >= beta) break;
  }
  return best;
}
function cpuMove3(b, me = CPU, ms = 1300) {
  const opp = 3 - me, em = empties(b);
  const w = em.find(i => wins3(b, i, me)); if (w !== undefined) return { i: w, p: 1 };
  const th = em.filter(i => wins3(b, i, opp));
  if (!th.length) { const f = em.find(i => forkAt(b, i, me)); if (f !== undefined) return { i: f, p: 0.97 }; }
  let order = th.length ? [th[0]] : ordered(b, em, me, 14, 3), best = order[0], bv = 0;
  deadline = Date.now() + ms;
  for (let d = 2; d <= 8; d++) {
    try {
      const scored = [];
      for (const i of order) {
        b[i] = me; let v;
        try { v = -negamax(b, d - 1, opp, -Infinity, Infinity); } finally { b[i] = 0; }
        scored.push([v, i]);
      }
      scored.sort((x, y) => y[0] - x[0]); best = scored[0][1]; bv = scored[0][0]; order = scored.map(x => x[1]);
      if (Math.abs(bv) > 8e4) break;
    } catch (e) { break; }
  }
  return { i: best, p: 1 / (1 + Math.exp(-Math.max(-1500, Math.min(1500, bv)) / 150)) };
}

/* ---------- 儲存 ---------- */
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k)) }; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
mode = load('ttt-mode', { m: '2d' }).m === '3d' ? '3d' : '2d';
const SK = () => mode === '2d' ? 'ttt-score' : 'ttt-score-3d';
const Z = { p: 0, c: 0, d: 0, s: 0 };
let score = load(SK(), Z);
let vol = load('ttt-vol', { m: 35, s: 70, mute: false });

/* ---------- 音效 ---------- */
const dir = 'assets/sounds/';
const snd = Object.fromEntries(['open','place','win','lose','draw'].map(n => [n, new Audio(dir + n + '.mp3')]));
const bgm = new Audio(dir + 'bgm.mp3'); bgm.loop = true;
function applyVol() {
  bgm.volume = vol.mute ? 0 : vol.m / 100;
  Object.values(snd).forEach(a => a.volume = vol.mute ? 0 : vol.s / 100);
  $('volM').value = vol.m; $('volS').value = vol.s;
  $('muteBtn').setAttribute('aria-pressed', vol.mute); $('muteBtn').textContent = vol.mute ? '取消靜音' : '靜音';
  save('ttt-vol', vol);
}
const play = n => { const a = snd[n]; a.currentTime = 0; a.play().catch(() => {}); };

/* ---------- 映像管 ---------- */
const face = $('face'), status = $('status'), screen = $('screen');
let typer;
function say(text) {
  clearInterval(typer); const ch = [...text]; let i = 0; face.textContent = '';
  typer = setInterval(() => { face.textContent = ch.slice(0, ++i).join(''); if (i >= ch.length) clearInterval(typer); }, 90);
}
const setStatus = (html, thinking = false) => { status.innerHTML = html; screen.classList.toggle('thinking', thinking); };
$('ring').innerHTML = Array.from({ length: 8 }, (_, i) => `<span style="--i:${i}"></span>`).join('');

/* ---------- 棋盤 ---------- */
const boardEl = $('board'), winEl = $('winline');
const X = '<svg class="mark x" viewBox="0 0 100 100"><line x1="24" y1="24" x2="76" y2="76"/><line x1="76" y1="24" x2="24" y2="76"/></svg>';
const O = '<svg class="mark o" viewBox="0 0 100 100"><circle cx="50" cy="50" r="27"/></svg>';
const cubeEl = $('cube');
let cells = [], area = boardEl, board, busy, over;
let spread = false, focus = -1, winLine = null;
function buildBoard() {
  boardEl.querySelectorAll('.cell').forEach(c => c.remove()); cubeEl.innerHTML = ''; cells = [];
  const mk = (i, label) => {
    const c = document.createElement('button'); c.className = 'cell'; c.dataset.l = label; c.setAttribute('aria-label', label);
    c.addEventListener('click', () => humanPlay(i)); return c;
  };
  if (mode === '2d') {
    for (let i = 0; i < 9; i++) { const c = mk(i, `第 ${i + 1} 格`); boardEl.insertBefore(c, winEl); cells.push(c); }
    area = boardEl;
  } else {
    for (let z = 0; z < 4; z++) {
      const L = document.createElement('div'); L.className = 'layer'; L.style.setProperty('--z', z); cubeEl.appendChild(L);
      for (let k = 0; k < 16; k++) {
        const i = z * 16 + k, c = mk(i, `第 ${z + 1} 層 第 ${(k >> 2) + 1} 列 第 ${(k & 3) + 1} 行`);
        c.addEventListener('mouseenter', () => hint(i)); c.addEventListener('mouseleave', () => hint(-1));
        L.appendChild(c); cells.push(c);
      }
      const f = document.createElement('button'); f.className = 'fl'; f.textContent = `第 ${z + 1} 層`; f.setAttribute('aria-pressed', false);
      f.addEventListener('click', () => { focus = focus === z ? -1 : z; layout3(); }); L.appendChild(f);
    }
    area = cubeEl; layout3();
  }
}
const cubeBox = $('cubeWrap');
const gapK = () => spread ? 12 : focus >= 0 ? 10 : 7.5;
function layout3() {
  cubeEl.style.setProperty('--k', gapK()); cubeBox.classList.toggle('wide', spread || focus >= 0);
  cubeEl.toggleAttribute('data-focus', focus >= 0);
  cubeEl.querySelectorAll('.layer').forEach((L, z) => L.classList.toggle('focus', z === focus));
  cubeEl.querySelectorAll('.fl').forEach((f, z) => f.setAttribute('aria-pressed', z === focus));
  $('spreadBtn').setAttribute('aria-pressed', spread);
  if (winLine) drawWin3();
}
// 在立方體的 3D 空間裡畫出獲勝的四連線
function drawWin3() {
  const S = cubeEl.offsetWidth; if (!S) return;
  const c = S / 4, kz = gapK() * S / 28;
  const P = i => [((i & 3) + .5) * c, (((i >> 2) & 3) + .5) * c, ((i >> 4) - 1.5) * kz];
  const a = P(winLine[0]), e = P(winLine[3]), dx = e[0] - a[0], dy = e[1] - a[1], dz = e[2] - a[2], len = Math.hypot(dx, dy, dz);
  let w = cubeEl.querySelector('.wl');
  if (!w) { w = document.createElement('div'); w.className = 'wl'; w.innerHTML = '<i></i><i></i>'; cubeEl.appendChild(w); }
  w.style.width = len + 'px';
  w.style.transform = `translate3d(${a[0]}px,${a[1]}px,${a[2]}px) rotateZ(${Math.atan2(dy, dx)}rad) rotateY(${-Math.asin(dz / len)}rad)`;
}
// 滑過某格時，標出與它共用兩個座標的格子（同一條橫、直、縱線）
const hint = i => cells.forEach((c, j) => c.classList.toggle('rel', i >= 0 &&
  (((i >> 4) === (j >> 4)) + (((i >> 2) & 3) === ((j >> 2) & 3)) + ((i & 3) === (j & 3))) >= 2));

function place(i, who, replay) {
  if (!replay) { hist.push({ i, who }); redoSt = []; }
  board[i] = who; cells[i].classList.add('filled'); cells[i].innerHTML = who === HUMAN ? X : O;
  cells[i].setAttribute('aria-label', `第 ${i + 1} 格：${who === HUMAN ? 'X' : 'O'}`); play('place');
}
let gen = 0, cpuFirst = load('ttt-first3', { v: false }).v === true;   // 預設：玩家先手
let hist = [], redoSt = [], snap = null;   // 走棋紀錄 / 可重做的步 / 本局結算前的計分快照
function upd() {
  const idle = !busy || over;
  $('undoBtn').disabled = !(idle && hist.some(h => h.who === HUMAN));
  $('redoBtn').disabled = !(idle && redoSt.length);
}
function unplace(i) { board[i] = 0; cells[i].className = 'cell'; cells[i].innerHTML = ''; cells[i].setAttribute('aria-label', cells[i].dataset.l); }
function undo() {   // 退回到「玩家上一次下棋之前」（連同電腦的回應一起收回）
  if ($('undoBtn').disabled) return;
  gen++; let m;
  do { m = hist.pop(); redoSt.unshift(m); unplace(m.i); } while (m.who !== HUMAN);
  if (over) {
    over = false; score = snap; save(SK(), score); render();   // 已結算的勝負一併還原
    cells.forEach(c => c.classList.remove('win')); area.classList.remove('done', 'shake', 'dim');
    winEl.innerHTML = ''; winLine = null; cubeEl.querySelectorAll('.wl').forEach(e => e.remove()); $('againBtn').hidden = true;
  }
  busy = false; area.classList.remove('locked'); say(KAO.high[0]); setStatus('你的回合^^'); upd();
}
function redo() {
  if ($('redoBtn').disabled) return;
  gen++; let m = redoSt.shift(); place(m.i, m.who, true); hist.push(m);
  if (check()) return;
  if (redoSt.length && redoSt[0].who === CPU) { m = redoSt.shift(); place(m.i, CPU, true); hist.push(m); if (check()) return; }
  busy = false; area.classList.remove('locked'); setStatus('你的回合^^'); upd();
}
function cpuTurn() {
  busy = true; area.classList.add('locked'); setStatus('思考中<span class="dots">…</span>', true); upd();
  const g = gen;
  setTimeout(() => {   // 小延遲讓「思考」被看見；若期間已換局或換模式就作廢
    if (g !== gen) return;
    const m = mode === '2d' ? cpuMove(board) : cpuMove3(board); place(m.i, CPU); setStatus('你的回合^^');
    if (check()) return;
    say(kaoByRate(m.p)); busy = false; area.classList.remove('locked'); upd();
  }, 900);
}
function newRound() {
  gen++; hist = []; redoSt = []; board = Array(mode === '2d' ? 9 : 64).fill(0); busy = over = false;
  cells.forEach(c => { c.className = 'cell'; c.innerHTML = ''; c.setAttribute('aria-label', c.dataset.l); });
  area.className = mode === '2d' ? 'board' : 'cube'; winEl.innerHTML = ''; winLine = null; cubeEl.querySelectorAll('.wl').forEach(e => e.remove());
  $('againBtn').hidden = true;
  say(KAO.high[0]); setStatus('你的回合^^');
  upd();
  if (mode === '3d' && cpuFirst) cpuTurn();
}
function humanPlay(i) {
  if (busy || over || board[i]) return;
  place(i, HUMAN);
  if (check()) return;
  cpuTurn();
}
function check() {
  const w = winner(board);
  if (!w && empties(board).length) return false;
  over = busy = true; snap = { ...score }; area.classList.add('locked');
  if (w) {
    const line = LINES.find(L => L.every(i => board[i] === w));
    line.forEach(i => cells[i].classList.add('win')); area.classList.add('done'); if (mode === '3d') { winLine = line; drawWin3(); }
    const p = k => 50 + 100 * k, [a, , c] = line;
    winEl.innerHTML = `<line pathLength="1" x1="${p(a % 3)}" y1="${p(Math.floor(a / 3))}" x2="${p(c % 3)}" y2="${p(Math.floor(c / 3))}"/>`;
  }
  if (w === CPU)        { score.c++; score.s = 0; play('lose'); say(pick(KAO.cpuWin));   setStatus('PC-000 獲勝'); }
  else if (w === HUMAN) { score.p++; score.s++;   play('win');  say(pick(KAO.humanWin)); setStatus('你贏了！'); }
  else                  { score.d++; score.s = 0; play('draw'); say(pick(KAO.draw));     setStatus('平手'); area.classList.add('shake', 'dim'); }
  save(SK(), score); render(); $('againBtn').hidden = false; $('againBtn').focus(); upd();
  return true;
}
function render() {
  $('sP').textContent = score.p; $('sC').textContent = score.c; $('sD').textContent = score.d;
  $('sS').textContent = score.s; $('sT').textContent = score.p + score.c + score.d;
}

/* ---------- 事件 ---------- */
$('startBtn').addEventListener('click', () => {
  $('title').hidden = true; $('game').hidden = false;
  play('open'); bgm.play().catch(() => {});   // 使用者點擊 → 解鎖所有音效
  newRound();
});
$('againBtn').addEventListener('click', newRound);
$('volM').addEventListener('input', e => { vol.m = +e.target.value; applyVol(); });
$('volS').addEventListener('input', e => { vol.s = +e.target.value; applyVol(); });
$('muteBtn').addEventListener('click', () => { vol.mute = !vol.mute; applyVol(); });
$('clearBtn').addEventListener('click', () => $('dlg').showModal());
$('dlg').addEventListener('close', () => {
  if ($('dlg').returnValue === 'ok') { score = { p: 0, c: 0, d: 0, s: 0 }; save(SK(), score); render(); }
});
function setMode(m) {
  mode = m; save('ttt-mode', { m }); LINES = m === '2d' ? LINES2 : LINES3; score = load(SK(), Z);
  document.querySelectorAll('.modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
  $('boardWrap').hidden = m !== '2d'; $('cubeWrap').hidden = m === '2d';
  buildBoard(); render(); if (!$('game').hidden) newRound();
}
document.querySelectorAll('.modes button').forEach(b => b.addEventListener('click', () => b.dataset.mode !== mode && setMode(b.dataset.mode)));
let view = { rx: 58, rz: -30 };
const setView = () => { cubeEl.style.setProperty('--rx', view.rx + 'deg'); cubeEl.style.setProperty('--rz', view.rz + 'deg'); };
const stage = $('game'), SKIP = '.modes,.actions,.score,.radio,.rots,.chip,.btn,input,dialog';   // 整個遊戲畫面（含左右空白處）都能拖曳
let drag = null, moved = false;
stage.addEventListener('pointerdown', e => { if (mode === '3d' && e.button === 0 && !e.target.closest(SKIP)) drag = { x: e.clientX, y: e.clientY, rx: view.rx, rz: view.rz, id: e.pointerId, on: false }; });
stage.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on) { if (Math.hypot(dx, dy) < 6) return; drag.on = true; stage.setPointerCapture(drag.id); document.body.classList.add('grabbing'); }
  view.rz = drag.rz - dx * 0.5; view.rx = Math.max(20, Math.min(88, drag.rx - dy * 0.4)); setView();
});
const endDrag = () => { if (drag && drag.on) { moved = true; setTimeout(() => moved = false, 60); } drag = null; document.body.classList.remove('grabbing'); };
stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
stage.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);   // 拖曳後不當成點擊下棋
$('resetBtn').addEventListener('click', () => { focus = -1; layout3(); view = { rx: 58, rz: -30 }; cubeEl.classList.add('smooth'); setView(); setTimeout(() => cubeEl.classList.remove('smooth'), 500); });
$('spreadBtn').addEventListener('click', () => { spread = !spread; layout3(); });
const updFirst = () => $('firstBtn').textContent = '先手：' + (cpuFirst ? '電腦' : '玩家');
$('firstBtn').addEventListener('click', () => { cpuFirst = !cpuFirst; save('ttt-first3', { v: cpuFirst }); updFirst(); if (!$('game').hidden) newRound(); });
updFirst();
$('undoBtn').addEventListener('click', undo); $('redoBtn').addEventListener('click', redo);
$('restartBtn').addEventListener('click', () => newRound());
addEventListener('resize', () => winLine && drawWin3());
setView();
setMode(mode);
applyVol(); render();
})();
