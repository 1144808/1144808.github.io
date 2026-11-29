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

/* ---------- 3D AI：搜尋 4 層 + 連線評分（很強，但先手玩家理論上有必勝路線） ---------- */
const W3 = [0, 1, 10, 150];
const LT = Array.from({ length: 64 }, () => []);
LINES3.forEach((L, k) => L.forEach(i => LT[i].push(k)));
const wins3 = (b, i, who) => LT[i].some(k => LINES3[k].every(j => j === i || b[j] === who));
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
const ordered = (b, em, me, n) => em.map(i => [lineScore(b, i, me) + lineScore(b, i, 3 - me) * 0.9 + Math.random(), i]).sort((x, y) => y[0] - x[0]).slice(0, n).map(x => x[1]);
function negamax(b, d, me, alpha, beta) {
  const em = empties(b); if (!em.length) return 0;
  if (em.some(i => wins3(b, i, me))) return 1e5 + d;
  if (d === 0) return evalB(b, me);
  const opp = 3 - me, th = em.filter(i => wins3(b, i, opp));
  if (th.length > 1) return -1e5 - d;
  const mv = th.length ? th : ordered(b, em, me, 8);
  let best = -Infinity;
  for (const i of mv) {
    b[i] = me; const v = -negamax(b, d - 1, opp, -beta, -alpha); b[i] = 0;
    if (v > best) best = v; if (best > alpha) alpha = best; if (alpha >= beta) break;
  }
  return best;
}
function cpuMove3(b) {
  const em = empties(b);
  const w = em.find(i => wins3(b, i, CPU)); if (w !== undefined) return { i: w, p: 1 };
  const th = em.filter(i => wins3(b, i, HUMAN));
  const cand = th.length ? [th[0]] : ordered(b, em, CPU, 10);
  let best = cand[0], bv = -Infinity;
  for (const i of cand) { b[i] = CPU; const v = -negamax(b, 3, HUMAN, -Infinity, Infinity); b[i] = 0; if (v > bv) { bv = v; best = i; } }
  return { i: best, p: 1 / (1 + Math.exp(-bv / 150)) };   // 3D 的「勝率」是評估分數換算的估計值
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
    }
    area = cubeEl;
  }
}
// 滑過某格時，標出與它共用兩個座標的格子（同一條橫、直、縱線）
const hint = i => cells.forEach((c, j) => c.classList.toggle('rel', i >= 0 &&
  (((i >> 4) === (j >> 4)) + (((i >> 2) & 3) === ((j >> 2) & 3)) + ((i & 3) === (j & 3))) >= 2));

function place(i, who) {
  board[i] = who; cells[i].classList.add('filled'); cells[i].innerHTML = who === HUMAN ? X : O;
  cells[i].setAttribute('aria-label', `第 ${i + 1} 格：${who === HUMAN ? 'X' : 'O'}`); play('place');
}
function newRound() {
  board = Array(9).fill(0); busy = over = false;
  cells.forEach(c => { c.className = 'cell'; c.innerHTML = ''; c.setAttribute('aria-label', c.dataset.l); });
  area.className = mode === '2d' ? 'board' : 'cube'; winEl.innerHTML = '';
  $('againBtn').hidden = true;
  say(KAO.high[0]); setStatus('你的回合^^');
}
function humanPlay(i) {
  if (busy || over || board[i]) return;
  place(i, HUMAN);
  if (check()) return;
  busy = true; area.classList.add('locked'); setStatus('思考中<span class="dots">…</span>', true);
  setTimeout(() => {   // 小延遲讓「思考」被看見
    const m = mode === '2d' ? cpuMove(board) : cpuMove3(board); place(m.i, CPU); setStatus('你的回合^^');
    if (check()) return;
    say(kaoByRate(m.p)); busy = false; area.classList.remove('locked');
  }, 900);
}
function check() {
  const w = winner(board);
  if (!w && empties(board).length) return false;
  over = busy = true; area.classList.add('locked');
  if (w) {
    const line = LINES.find(L => L.every(i => board[i] === w));
    line.forEach(i => cells[i].classList.add('win')); area.classList.add('done');
    const p = k => 50 + 100 * k, [a, , c] = line;
    winEl.innerHTML = `<line pathLength="1" x1="${p(a % 3)}" y1="${p(Math.floor(a / 3))}" x2="${p(c % 3)}" y2="${p(Math.floor(c / 3))}"/>`;
  }
  if (w === CPU)        { score.c++; score.s = 0; play('lose'); say(pick(KAO.cpuWin));   setStatus('PC-000 獲勝'); }
  else if (w === HUMAN) { score.p++; score.s++;   play('win');  say(pick(KAO.humanWin)); setStatus('你贏了！'); }
  else                  { score.d++; score.s = 0; play('draw'); say(pick(KAO.draw));     setStatus('平手'); area.classList.add('shake', 'dim'); }
  save(SK(), score); render(); $('againBtn').hidden = false; $('againBtn').focus();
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
$('rot').addEventListener('input', e => cubeEl.style.setProperty('--rz', e.target.value + 'deg'));
$('tilt').addEventListener('input', e => cubeEl.style.setProperty('--rx', e.target.value + 'deg'));
setMode(mode);
applyVol(); render();
})();
