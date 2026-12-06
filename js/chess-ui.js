// js/chess-ui.js — International chess board UI.
// ES module; imports the pure engine. Loaded with type="module" from chess.html.
import * as Engine from './chess-engine.js';

const GLYPHS = {
  w: { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' },
  b: { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' },
};
const NAMES = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight', P: 'Pawn' };

const $ = (s) => document.querySelector(s);

const ui = {
  mode: 'ai',            // 'ai' | 'pvp' | 'demo'
  humanColor: 'w',       // 'w' | 'b' | 'random'
  difficulty: 'medium',
  aps: 2,                // demo speed: actions per second
  povWhite: true,        // point of view: true = White at the bottom
  selected: null,        // { r, c } or null
  legalCache: [],        // legal moves for the side to move
  moves: [],             // { text, captured } in play order
  lastMove: null,
  gameOver: false,
  resignedBy: null,
  aiTimer: null,
  demoTimer: null,
};

function displayToBoard(dr, dc) {
  return { r: ui.povWhite ? dr : 7 - dr, c: ui.povWhite ? dc : 7 - dc };
}
function boardToDisplay(r, c) {
  return { dr: ui.povWhite ? r : 7 - r, dc: ui.povWhite ? c : 7 - c };
}

function buildBoard() {
  const board = $('#board');
  board.innerHTML = '';
  for (let dr = 0; dr < 8; dr++) {
    for (let dc = 0; dc < 8; dc++) {
      const { r, c } = displayToBoard(dr, dc);
      const sq = document.createElement('button');
      sq.type = 'button';
      sq.className = 'square' + ((r + c) % 2 === 1 ? ' dark' : '');
      sq.dataset.r = r;
      sq.dataset.c = c;
      sq.setAttribute('aria-label', Engine.squareName(r, c));
      sq.addEventListener('click', () => onSquare(r, c));
      board.appendChild(sq);
    }
  }
  // Coordinate labels.
  const ranks = $('#ranks');
  ranks.innerHTML = '';
  for (let dr = 0; dr < 8; dr++) {
    const { r } = displayToBoard(dr, 0);
    const span = document.createElement('span');
    span.textContent = 8 - r;
    ranks.appendChild(span);
  }
  const files = $('#files');
  files.innerHTML = '';
  for (let dc = 0; dc < 8; dc++) {
    const { c } = displayToBoard(0, dc);
    const span = document.createElement('span');
    span.textContent = 'abcdefgh'[c];
    files.appendChild(span);
  }
}

function render() {
  const b = Engine.board();
  const st = Engine.status();
  const squares = document.querySelectorAll('#board .square');
  const kingInCheck = st.inCheck ? findKingSquare(st.turn) : null;
  squares.forEach((sq) => {
    const r = Number(sq.dataset.r);
    const c = Number(sq.dataset.c);
    const piece = b[r][c];
    sq.classList.remove('last-move', 'selected', 'in-check');
    const dot = sq.querySelector('.dot');
    if (dot) dot.remove();
    if (ui.lastMove && ((ui.lastMove.fr === r && ui.lastMove.fc === c)
      || (ui.lastMove.tr === r && ui.lastMove.tc === c))) sq.classList.add('last-move');
    if (ui.selected && ui.selected.r === r && ui.selected.c === c) sq.classList.add('selected');
    if (kingInCheck && kingInCheck.r === r && kingInCheck.c === c) sq.classList.add('in-check');
    const glyph = sq.querySelector('.glyph');
    if (piece) {
      if (!glyph) {
        const span = document.createElement('span');
        span.className = 'glyph ' + (piece.c === 'w' ? 'white' : 'black');
        span.textContent = GLYPHS[piece.c][piece.t];
        sq.appendChild(span);
      } else {
        glyph.className = 'glyph ' + (piece.c === 'w' ? 'white' : 'black');
        glyph.textContent = GLYPHS[piece.c][piece.t];
      }
      sq.setAttribute('aria-label', `${NAMES[piece.t]} (${piece.c === 'w' ? 'White' : 'Black'}) on ${Engine.squareName(r, c)}`);
    } else if (glyph) {
      glyph.remove();
      sq.setAttribute('aria-label', Engine.squareName(r, c));
    }
  });
  // Legal-move dots for the selected piece.
  if (ui.selected) {
    for (const m of ui.legalCache) {
      if (m.fr === ui.selected.r && m.fc === ui.selected.c) {
        const sq = document.querySelector(`#board .square[data-r="${m.tr}"][data-c="${m.tc}"]`);
        if (sq) {
          const dot = document.createElement('span');
          dot.className = 'dot' + (m.captured || m.ep ? ' capture' : '');
          sq.appendChild(dot);
        }
      }
    }
  }
  renderPanel(st);
}

function findKingSquare(color) {
  const b = Engine.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (p && p.t === 'K' && p.c === color) return { r, c };
    }
  }
  return null;
}

function renderPanel(st) {
  const statusEl = $('#status');
  let text;
  if (ui.resignedBy) {
    const winner = ui.resignedBy === 'w' ? 'Black' : 'White';
    text = `Resigned — ${winner} wins.`;
    statusEl.classList.add('game-over');
  } else if (st.checkmate) {
    text = `Checkmate — ${st.winner === 'w' ? 'White' : 'Black'} wins.`;
    statusEl.classList.add('game-over');
  } else if (st.stalemate) {
    text = 'Stalemate — the game is a draw.';
    statusEl.classList.add('game-over');
  } else {
    statusEl.classList.remove('game-over');
    const side = st.turn === 'w' ? 'White' : 'Black';
    text = st.inCheck ? `${side} to move — in check` : `${side} to move`;
    if (ui.mode === 'ai') text += ui.humanColor === st.turn ? ' (you)' : ' (computer)';
  }
  statusEl.textContent = text;

  // Move list.
  const list = $('#moves');
  list.innerHTML = '';
  ui.moves.forEach((m) => {
    const li = document.createElement('li');
    li.textContent = m.text;
    list.appendChild(li);
  });

  // Captured pieces. Move i (0-based) is made by White when i is even,
  // so a capture on that move is a Black piece taken by White.
  const byWhite = [];
  const byBlack = [];
  ui.moves.forEach((m, i) => {
    if (!m.captured) return;
    (i % 2 === 0 ? byWhite : byBlack).push(m.captured);
  });
  $('#captured-white').textContent = byWhite.map((t) => GLYPHS.b[t]).join(' ') || '—';
  $('#captured-black').textContent = byBlack.map((t) => GLYPHS.w[t]).join(' ') || '—';

  // Buttons.
  $('#undo').disabled = ui.gameOver || ui.mode === 'demo' || ui.moves.length === 0;
  $('#resign').disabled = ui.gameOver;
}

function onSquare(r, c) {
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
  const captured = move.captured || (move.ep ? 'P' : null);
  Engine.makeMove(move);
  ui.moves.push({ text, captured, move });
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
  ui._randomColor = Math.random() < 0.5 ? 'w' : 'b';
  ui.selected = null;
  ui.moves = [];
  ui.lastMove = null;
  ui.gameOver = false;
  ui.resignedBy = null;
  ui.legalCache = Engine.legalMoves();
  if (ui.mode === 'ai' && resolvedHumanColor() === 'b') ui.povWhite = false;
  if (ui.mode === 'ai' && resolvedHumanColor() === 'w') ui.povWhite = true;
  buildBoard();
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
  // In AI mode, never leave it the computer's turn after an undo.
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
    ui.povWhite = !ui.povWhite;
    buildBoard();
    render();
  });
  $('#new-game').addEventListener('click', newGame);
  $('#undo').addEventListener('click', undoMove);
  $('#resign').addEventListener('click', resign);
}

function $$(s) {
  return Array.prototype.slice.call(document.querySelectorAll(s));
}

// Deep links: chess.html?mode=demo, ?mode=pvp, ?side=b, ?difficulty=hard,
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
  if (side === 'w' || side === 'b' || side === 'random') {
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
buildBoard();
ui.legalCache = Engine.legalMoves();
bindControls();
$$('#aps-group button').forEach((b) => { b.disabled = true; });
applyDeepLink();
render();
