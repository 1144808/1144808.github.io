(() => {
'use strict';
const $ = id => document.getElementById(id);
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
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
const kaoByRate = p => pick(p >= 0.9 ? KAO.high : p >= 0.8 ? KAO.mid : KAO.low);

/* ---------- AI ---------- */
const winner = b => { for (const [a,c,d] of LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a]; return 0; };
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

/* ---------- 儲存 ---------- */
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k)) }; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
let score = load('ttt-score', { p: 0, c: 0, d: 0, s: 0 });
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
const cells = Array.from({ length: 9 }, (_, i) => {
  const c = document.createElement('button');
  c.className = 'cell'; c.setAttribute('aria-label', `第 ${i + 1} 格`);
  c.addEventListener('click', () => humanPlay(i));
  boardEl.insertBefore(c, winEl); return c;
});
let board, busy, over;

function place(i, who) {
  board[i] = who; cells[i].classList.add('filled'); cells[i].innerHTML = who === HUMAN ? X : O;
  cells[i].setAttribute('aria-label', `第 ${i + 1} 格：${who === HUMAN ? 'X' : 'O'}`); play('place');
}
function newRound() {
  board = Array(9).fill(0); busy = over = false;
  cells.forEach((c, i) => { c.className = 'cell'; c.innerHTML = ''; c.setAttribute('aria-label', `第 ${i + 1} 格`); });
  boardEl.className = 'board'; winEl.innerHTML = '';
  $('againBtn').hidden = true;
  say(KAO.high[0]); setStatus('你的回合^^');
}
function humanPlay(i) {
  if (busy || over || board[i]) return;
  place(i, HUMAN);
  if (check()) return;
  busy = true; boardEl.classList.add('locked'); setStatus('思考中<span class="dots">…</span>', true);
  setTimeout(() => {   // 小延遲讓「思考」被看見
    const m = cpuMove(board); place(m.i, CPU); setStatus('你的回合^^');
    if (check()) return;
    say(kaoByRate(m.p)); busy = false; boardEl.classList.remove('locked');
  }, 900);
}
function check() {
  const w = winner(board);
  if (!w && empties(board).length) return false;
  over = busy = true; boardEl.classList.add('locked');
  if (w) {
    const line = LINES.find(([a,b,c]) => board[a] === w && board[b] === w && board[c] === w);
    line.forEach(i => cells[i].classList.add('win'));
    const p = k => 50 + 100 * k, [a, , c] = line;
    winEl.innerHTML = `<line pathLength="1" x1="${p(a % 3)}" y1="${p(Math.floor(a / 3))}" x2="${p(c % 3)}" y2="${p(Math.floor(c / 3))}"/>`;
  }
  if (w === CPU)        { score.c++; score.s = 0; play('lose'); say(pick(KAO.cpuWin));   setStatus('PC-000 獲勝'); }
  else if (w === HUMAN) { score.p++; score.s++;   play('win');  say(pick(KAO.humanWin)); setStatus('你贏了！'); }
  else                  { score.d++; score.s = 0; play('draw'); say(pick(KAO.draw));     setStatus('平手'); boardEl.classList.add('shake', 'dim'); }
  save('ttt-score', score); render(); $('againBtn').hidden = false; $('againBtn').focus();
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
  if ($('dlg').returnValue === 'ok') { score = { p: 0, c: 0, d: 0, s: 0 }; save('ttt-score', score); render(); }
});
applyVol(); render();
})();
