// js/xiangqi-ui.js — Chinese chess (Xiangqi) board UI.
// ES module; imports the pure engine. Loaded with type="module" from xiangqi.html.
//
// Board geometry: points sit on a 9 x 10 grid. The SVG uses a 100-unit
// spacing with a 60-unit margin, viewBox "-60 -60 920 1020". Piece positions
// in CSS use the same mapping: left% = (60 + col*100) / 920 * 100,
// top% = (60 + row*100) / 1020 * 100.
import * as Engine from './xiangqi-engine.js';

const CHARS = {
  r: { G: '帥', A: '仕', E: '相', H: '傌', R: '俥', C: '炮', S: '兵' },
  b: { G: '將', A: '士', E: '象', H: '馬', R: '車', C: '砲', S: '卒' },
};
const NAMES = { G: 'General', A: 'Advisor', E: 'Elephant', H: 'Horse', R: 'Chariot', C: 'Cannon', S: 'Soldier' };

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.prototype.slice.call(document.querySelectorAll(s));

const ui = {
  mode: 'ai',            // 'ai' | 'pvp' | 'demo'
  humanColor: 'r',       // 'r' | 'b' | 'random'
  difficulty: 'medium',
  aps: 2,                // demo speed: actions per second
  povRed: true,          // point of view: true = Red at the bottom
  selected: null,        // { r, c } or null
  legalCache: [],
  moves: [],             // { text, captured, move } in play order
  lastMove: null,
  gameOver: false,
  resignedBy: null,
  aiTimer: null,
  demoTimer: null,
};

function xPct(col) { return ((60 + col * 100) / 920) * 100; }
function yPct(row) { return ((60 + row * 100) / 1020) * 100; }

function displayToBoard(dr, dc) {
  return { r: ui.povRed ? dr : 9 - dr, c: ui.povRed ? dc : 8 - dc };
}
function boardToDisplay(r, c) {
  return { dr: ui.povRed ? r : 9 - r, dc: ui.povRed ? c : 8 - c };
}

// Draw the board lines, palace diagonals, river text and position points.
function buildBoardLines() {
  const svg = $('#board-lines');
  const NS = 'http://www.w3.org/2000/svg';
  const line = (x1, y1, x2, y2) => {
    const el = document.createElementNS(NS, 'line');
    el.setAttribute('x1', x1); el.setAttribute('y1', y1);
    el.setAttribute('x2', x2); el.setAttribute('y2', y2);
    el.setAttribute('stroke', 'var(--xq-line)');
    el.setAttribute('stroke-width', '2');
    svg.appendChild(el);
  };
  // Outer border.
  const rect = document.createElementNS(NS, 'rect');
  rect.setAttribute('x', 0); rect.setAttribute('y', 0);
  rect.setAttribute('width', 800); rect.setAttribute('height', 900);
  rect.setAttribute('fill', 'none');
  rect.setAttribute('stroke', 'var(--xq-line)');
  rect.setAttribute('stroke-width', '3');
  svg.appendChild(rect);
  // Horizontal lines (all the way across).
  for (let r = 0; r < 10; r++) line(0, r * 100, 800, r * 100);
  // Vertical lines: the two edges run the full height; the rest stop at
  // the river (rows 4 and 5).
  line(0, 0, 0, 900);
  line(800, 0, 800, 900);
  for (let c = 1; c < 8; c++) {
    line(c * 100, 0, c * 100, 400);
    line(c * 100, 500, c * 100, 900);
  }
  // Palace diagonals (the X in each palace).
  line(300, 0, 500, 200); line(500, 0, 300, 200);
  line(300, 700, 500, 900); line(500, 700, 300, 900);
  // River text: 楚河 (Chu River) on the left, 漢界 (Han border) on the right.
  const text = (x, y, content) => {
    const el = document.createElementNS(NS, 'text');
    el.setAttribute('x', x); el.setAttribute('y', y);
    el.setAttribute('text-anchor', 'middle');
    el.setAttribute('dominant-baseline', 'middle');
    el.setAttribute('font-size', '52');
    el.setAttribute('font-family', 'Georgia, serif');
    el.setAttribute('fill', 'var(--xq-line)');
    el.textContent = content;
    svg.appendChild(el);
  };
  text(200, 455, '楚河');
  text(600, 455, '漢界');
  // Position points (small dots where cannons and soldiers start).
  const points = [];
  for (const c of [0, 2, 4, 6, 8]) { points.push([3, c], [6, c]); }
  for (const c of [1, 7]) { points.push([2, c], [7, c]); }
  for (const [r, c] of points) {
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('cx', c * 100); dot.setAttribute('cy', r * 100);
    dot.setAttribute('r', 5);
    dot.setAttribute('fill', 'var(--xq-line)');
    svg.appendChild(dot);
  }
}

function render() {
  const b = Engine.board();
  const st = Engine.status();
  const board = $('#board');

  // Remove old pieces, targets and last-move rings (keep the SVG lines).
  $$('#board .xq-piece, #board .xq-target, #board .xq-last').forEach((el) => el.remove());

  // Last-move rings.
  if (ui.lastMove) {
    for (const [r, c] of [[ui.lastMove.fr, ui.lastMove.fc], [ui.lastMove.tr, ui.lastMove.tc]]) {
      const { dr, dc } = boardToDisplay(r, c);
      const ring = document.createElement('div');
      ring.className = 'xq-last';
      ring.style.left = xPct(dc) + '%';
      ring.style.top = yPct(dr) + '%';
      board.appendChild(ring);
    }
  }
  // Legal-move dots for the selected piece.
  if (ui.selected) {
    for (const m of ui.legalCache) {
      if (m.fr === ui.selected.r && m.fc === ui.selected.c) {
        const { dr, dc } = boardToDisplay(m.tr, m.tc);
        const dot = document.createElement('div');
        dot.className = 'xq-target' + (m.captured ? ' capture' : '');
        dot.style.left = xPct(dc) + '%';
        dot.style.top = yPct(dr) + '%';
        board.appendChild(dot);
      }
    }
  }
  // Pieces.
  const generalInCheck = st.inCheck ? findGeneralSquare(st.turn) : null;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const piece = b[r][c];
      if (!piece) continue;
      const { dr, dc } = boardToDisplay(r, c);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'xq-piece ' + (piece.c === 'r' ? 'red' : 'black');
      el.textContent = CHARS[piece.c][piece.t];
      el.style.left = xPct(dc) + '%';
      el.style.top = yPct(dr) + '%';
      el.dataset.r = r;
      el.dataset.c = c;
      el.setAttribute('aria-label', `${NAMES[piece.t]} (${piece.c === 'r' ? 'Red' : 'Black'}) at ${Engine.pointName(r, c)}`);
      if (ui.selected && ui.selected.r === r && ui.selected.c === c) el.classList.add('selected');
      if (generalInCheck && generalInCheck.r === r && generalInCheck.c === c) el.classList.add('in-check');
      el.addEventListener('click', (e) => { e.stopPropagation(); onPoint(r, c); });
      board.appendChild(el);
    }
  }
  renderPanel(st);
}

function findGeneralSquare(color) {
  const b = Engine.board();
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = b[r][c];
      if (p && p.t === 'G' && p.c === color) return { r, c };
    }
  }
  return null;
}

function renderPanel(st) {
  const statusEl = $('#status');
  let text;
  if (ui.resignedBy) {
    const winner = ui.resignedBy === 'r' ? 'Black' : 'Red';
    text = `Resigned — ${winner} wins.`;
    statusEl.classList.add('game-over');
  } else if (st.checkmate) {
    text = `Checkmate — ${st.winner === 'r' ? 'Red' : 'Black'} wins.`;
    statusEl.classList.add('game-over');
  } else if (st.stalemate) {
    // In Xiangqi a player with no legal move loses.
    text = `Stalemate — ${st.winner === 'r' ? 'Red' : 'Black'} wins. No legal moves.`;
    statusEl.classList.add('game-over');
  } else {
    statusEl.classList.remove('game-over');
    const side = st.turn === 'r' ? 'Red' : 'Black';
    text = st.inCheck ? `${side} to move — in check` : `${side} to move`;
    if (ui.mode === 'ai') text += ui.humanColor === st.turn || resolvedHumanColor() === st.turn ? ' (you)' : ' (computer)';
  }
  statusEl.textContent = text;

  const list = $('#moves');
  list.innerHTML = '';
  ui.moves.forEach((m) => {
    const li = document.createElement('li');
    li.textContent = m.text;
    list.appendChild(li);
  });

  // Captured pieces. Move i (0-based) is made by Red when i is even.
  const byRed = [];
  const byBlack = [];
  ui.moves.forEach((m, i) => {
    if (!m.captured) return;
    (i % 2 === 0 ? byRed : byBlack).push(m.captured);
  });
  $('#captured-red').textContent = byRed.map((t) => CHARS.b[t]).join(' ') || '—';
  $('#captured-black').textContent = byBlack.map((t) => CHARS.r[t]).join(' ') || '—';

  $('#undo').disabled = ui.gameOver || ui.mode === 'demo' || ui.moves.length === 0;
  $('#resign').disabled = ui.gameOver;
}

function onPoint(r, c) {
  if (ui.gameOver) return;
  if (ui.mode === 'demo') return;
  if (ui.mode === 'ai' && Engine.turn() !== resolvedHumanColor()) return;

  const piece = Engine.board()[r][c];
  if (ui.selected) {
    const move = ui.legalCache.find((m) => m.fr === ui.selected.r && m.fc === ui.selected.c
      && m.tr === r && m.tc === c);
    if (move) {
      playMove(move);
      return;
    }
  }
  if (piece && piece.c === Engine.turn()) {
    ui.selected = { r, c };
  } else {
    ui.selected = null;
  }
  render();
}

function playMove(move) {
  const text = Engine.moveToString(move);
  Engine.makeMove(move);
  ui.moves.push({ text, captured: move.captured, move });
  ui.lastMove = move;
  ui.selected = null;
  ui.legalCache = Engine.legalMoves();
  updateGameOver();
  render();
  maybeTriggerAI();
}

function updateGameOver() {
  const st = Engine.status();
  ui.gameOver = st.checkmate || st.stalemate || !!ui.resignedBy;
}

function resolvedHumanColor() {
  return ui.humanColor === 'random' ? ui._randomColor : ui.humanColor;
}

function maybeTriggerAI() {
  clearTimeout(ui.aiTimer);
  clearTimeout(ui.demoTimer);
  if (ui.gameOver) return;
  if (ui.mode === 'ai') {
    if (Engine.turn() !== resolvedHumanColor()) {
      ui.aiTimer = setTimeout(() => {
        const move = Engine.chooseMove(ui.difficulty);
        if (move) playMove(move);
      }, 400);
    }
  } else if (ui.mode === 'demo') {
    ui.demoTimer = setTimeout(() => {
      const move = Engine.chooseMove(ui.difficulty);
      if (move) playMove(move);
    }, 1000 / ui.aps);
  }
}

function newGame() {
  clearTimeout(ui.aiTimer);
  clearTimeout(ui.demoTimer);
  Engine.newGame();
  ui._randomColor = Math.random() < 0.5 ? 'r' : 'b';
  ui.selected = null;
  ui.moves = [];
  ui.lastMove = null;
  ui.gameOver = false;
  ui.resignedBy = null;
  ui.legalCache = Engine.legalMoves();
  if (ui.mode === 'ai') ui.povRed = resolvedHumanColor() === 'r';
  render();
  maybeTriggerAI();
}

function undoMove() {
  if (ui.mode === 'demo' || ui.gameOver) return;
  clearTimeout(ui.aiTimer);
  clearTimeout(ui.demoTimer);
  const undos = ui.mode === 'ai' ? 2 : 1;
  for (let i = 0; i < undos; i++) {
    if (!Engine.undo()) break;
    ui.moves.pop();
  }
  if (ui.mode === 'ai' && Engine.turn() !== resolvedHumanColor() && ui.moves.length > 0) {
    Engine.undo();
    ui.moves.pop();
  }
  ui.lastMove = ui.moves.length ? ui.moves[ui.moves.length - 1].move : null;
  ui.selected = null;
  ui.legalCache = Engine.legalMoves();
  ui.gameOver = false;
  ui.resignedBy = null;
  render();
}

function resign() {
  if (ui.gameOver) return;
  clearTimeout(ui.aiTimer);
  clearTimeout(ui.demoTimer);
  ui.resignedBy = Engine.turn();
  ui.gameOver = true;
  ui.selected = null;
  render();
}

function bindControls() {
  $('#mode').addEventListener('change', (e) => {
    ui.mode = e.target.value;
    $('#aps-group').style.opacity = ui.mode === 'demo' ? '1' : '0.45';
    $$('#aps-group button').forEach((b) => { b.disabled = ui.mode !== 'demo'; });
    newGame();
  });
  $$('#side-group button').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('#side-group button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      btn.setAttribute('aria-pressed', 'true');
      ui.humanColor = btn.dataset.side;
      newGame();
    });
  });
  $('#difficulty').addEventListener('change', (e) => { ui.difficulty = e.target.value; });
  $$('#aps-group button').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('#aps-group button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      btn.setAttribute('aria-pressed', 'true');
      ui.aps = Number(btn.dataset.aps);
      if (ui.mode === 'demo' && !ui.gameOver) maybeTriggerAI();
    });
  });
  $('#flip').addEventListener('click', () => {
    ui.povRed = !ui.povRed;
    render();
  });
  $('#new-game').addEventListener('click', newGame);
  $('#undo').addEventListener('click', undoMove);
  $('#resign').addEventListener('click', resign);

  // Clicking empty board space: find the nearest point and treat it as a tap.
  $('#board').addEventListener('click', (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 920 - 60;
    const y = ((e.clientY - rect.top) / rect.height) * 1020 - 60;
    const dc = Math.round(x / 100);
    const dr = Math.round(y / 100);
    if (dr < 0 || dr > 9 || dc < 0 || dc > 8) return;
    if (Math.abs(x - dc * 100) > 45 || Math.abs(y - dr * 100) > 45) return;
    const { r, c } = displayToBoard(dr, dc);
    onPoint(r, c);
  });
}

// Deep links: xiangqi.html?mode=demo, ?mode=pvp, ?side=b, ?difficulty=hard,
// ?aps=4. Lets the landing page link straight into a demo or a setup.
function applyDeepLink() {
  const params = new URLSearchParams(window.location.search);
  let changed = false;
  const mode = params.get('mode');
  if (mode === 'ai' || mode === 'pvp' || mode === 'demo') {
    ui.mode = mode;
    $('#mode').value = mode;
    $('#aps-group').style.opacity = mode === 'demo' ? '1' : '0.45';
    $$('#aps-group button').forEach((b) => { b.disabled = mode !== 'demo'; });
    changed = true;
  }
  const difficulty = params.get('difficulty');
  if (difficulty === 'easy' || difficulty === 'medium' || difficulty === 'hard') {
    ui.difficulty = difficulty;
    $('#difficulty').value = difficulty;
    changed = true;
  }
  const side = params.get('side');
  if (side === 'r' || side === 'b' || side === 'random') {
    ui.humanColor = side;
    $$('#side-group button').forEach((b) => {
      b.setAttribute('aria-pressed', b.dataset.side === side ? 'true' : 'false');
    });
    changed = true;
  }
  const aps = Number(params.get('aps'));
  if (aps === 1 || aps === 2 || aps === 4 || aps === 20) {
    ui.aps = aps;
    $$('#aps-group button').forEach((b) => {
      b.setAttribute('aria-pressed', Number(b.dataset.aps) === aps ? 'true' : 'false');
    });
    changed = true;
  }
  if (changed) newGame();
}

// Boot.
buildBoardLines();
ui.legalCache = Engine.legalMoves();
bindControls();
$$('#aps-group button').forEach((b) => { b.disabled = true; });
applyDeepLink();
render();
