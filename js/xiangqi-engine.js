// js/xiangqi-engine.js — Pure Chinese chess (Xiangqi) logic. No DOM, no I/O.
// ES module: `import * as Xiangqi from './js/xiangqi-engine.js'` in Node or
// the browser. Also attaches `window.XiangqiEngine` when run in a browser.
//
// Board: 10 rows x 9 files, board[row][col], row 0 = the top rank (Black's
// back rank), row 9 = the bottom rank (Red's back rank). Red sits at the
// bottom, Black at the top. A piece is { t, c } where t is one of
// 'G' (general) 'A' (advisor) 'E' (elephant) 'H' (horse) 'R' (chariot)
// 'C' (cannon) 'S' (soldier) and c is 'r' (Red) or 'b' (Black).
//
// The river lies between rows 4 and 5. The palaces are rows 0-2 and 7-9,
// cols 3-5. A move is { fr, fc, tr, tc, piece, captured } with 0-based
// rows/cols.

export const RED = 'r';
export const BLACK = 'b';

// Material values in centipawns. A chariot is the strongest ordinary piece,
// then cannon, then horse; advisors and elephants are defensive pieces.
const PIECE_VALUES = { G: 100000, R: 600, C: 300, H: 270, A: 120, E: 120, S: 60 };
const PIECE_NAMES = {
  G: 'General', A: 'Advisor', E: 'Elephant', H: 'Horse',
  R: 'Chariot', C: 'Cannon', S: 'Soldier',
};

function emptyBoard() {
  return Array.from({ length: 10 }, () => Array(9).fill(null));
}

function startingBoard() {
  const b = emptyBoard();
  const back = ['R', 'H', 'E', 'A', 'G', 'A', 'E', 'H', 'R'];
  for (let c = 0; c < 9; c++) {
    b[0][c] = { t: back[c], c: BLACK };
    b[9][c] = { t: back[c], c: RED };
  }
  b[2][1] = { t: 'C', c: BLACK };
  b[2][7] = { t: 'C', c: BLACK };
  b[7][1] = { t: 'C', c: RED };
  b[7][7] = { t: 'C', c: RED };
  for (const c of [0, 2, 4, 6, 8]) {
    b[3][c] = { t: 'S', c: BLACK };
    b[6][c] = { t: 'S', c: RED };
  }
  return b;
}

// --- Game state (single game per module, as the UI needs only one) ---
let state;

export function newGame() {
  state = {
    board: startingBoard(),
    turn: RED,
    history: [],
  };
  return state;
}

newGame();

export function getState() {
  return state;
}

export function board() {
  return state.board;
}

export function turn() {
  return state.turn;
}

// File 1-9 left to right, rank 1-10 bottom to top (Red's point of view).
export function pointName(r, c) {
  return `file ${c + 1}, rank ${10 - r}`;
}

function onBoard(r, c) {
  return r >= 0 && r < 10 && c >= 0 && c < 9;
}

function opponent(color) {
  return color === RED ? BLACK : RED;
}

// Palace rows for a colour: Black 0-2, Red 7-9; cols 3-5 for both.
function inPalace(r, c, color) {
  if (c < 3 || c > 5) return false;
  return color === BLACK ? r >= 0 && r <= 2 : r >= 7 && r <= 9;
}

function findGeneral(color) {
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = state.board[r][c];
      if (p && p.t === 'G' && p.c === color) return { r, c };
    }
  }
  return null;
}

// The two generals may never face each other on an open file. Returns true
// if they currently do (an illegal position, used to filter moves).
function generalsFacing() {
  const red = findGeneral(RED);
  const black = findGeneral(BLACK);
  if (!red || !black || red.c !== black.c) return false;
  for (let r = black.r + 1; r < red.r; r++) {
    if (state.board[r][red.c]) return false;
  }
  return true;
}

// Is square (r, c) attacked by any piece of colour `by`? Movement rules
// are applied exactly: horse legs, elephant eyes, cannon screens, and the
// facing general all count.
export function isAttacked(r, c, by) {
  const b = state.board;
  // General: one step orthogonal, plus facing along an open file.
  const g = findGeneral(by);
  if (g) {
    if (Math.abs(g.r - r) + Math.abs(g.c - c) === 1) return true;
    if (g.c === c) {
      let blocked = false;
      for (let rr = Math.min(g.r, r) + 1; rr < Math.max(g.r, r); rr++) {
        if (b[rr][c]) { blocked = true; break; }
      }
      if (!blocked) return true;
    }
  }
  for (let pr = 0; pr < 10; pr++) {
    for (let pc = 0; pc < 9; pc++) {
      const p = b[pr][pc];
      if (!p || p.c !== by || p.t === 'G') continue;
      if (pieceAttacks(pr, pc, r, c)) return true;
    }
  }
  return false;
}

// Does the piece at (pr, pc) attack (tr, tc), ignoring whose turn it is?
// Used by isAttacked and by the move generator's capture logic.
function pieceAttacks(pr, pc, tr, tc) {
  const b = state.board;
  const p = b[pr][pc];
  if (!p) return false;
  const dr = tr - pr, dc = tc - pc;
  const adr = Math.abs(dr), adc = Math.abs(dc);

  if (p.t === 'S') {
    const fwd = p.c === RED ? -1 : 1;
    if (dr === fwd && dc === 0) return true;
    const crossed = p.c === RED ? pr <= 4 : pr >= 5;
    if (crossed && dr === 0 && adc === 1) return true;
    return false;
  }
  if (p.t === 'A') return adr === 1 && adc === 1;
  if (p.t === 'E') {
    if (adr !== 2 || adc !== 2) return false;
    // The elephant's eye (midpoint) must be empty, and it may not cross
    // the river.
    if (b[pr + dr / 2][pc + dc / 2]) return false;
    if (p.c === RED && tr < 5) return false;
    if (p.c === BLACK && tr > 4) return false;
    return true;
  }
  if (p.t === 'H') {
    // One step orthogonal (the horse leg), then one step diagonally out.
    // The leg point must be empty.
    if (adr === 2 && adc === 1) {
      const legR = pr + Math.sign(dr), legC = pc;
      return !b[legR][legC];
    }
    if (adr === 1 && adc === 2) {
      const legR = pr, legC = pc + Math.sign(dc);
      return !b[legR][legC];
    }
    return false;
  }
  if (p.t === 'R') {
    if (dr !== 0 && dc !== 0) return false;
    const stepR = Math.sign(dr), stepC = Math.sign(dc);
    let rr = pr + stepR, cc = pc + stepC;
    while (rr !== tr || cc !== tc) {
      if (b[rr][cc]) return false;
      rr += stepR;
      cc += stepC;
    }
    return true;
  }
  if (p.t === 'C') {
    // A cannon captures only by jumping exactly one piece (the screen).
    if (dr !== 0 && dc !== 0) return false;
    const stepR = Math.sign(dr), stepC = Math.sign(dc);
    let screens = 0;
    let rr = pr + stepR, cc = pc + stepC;
    while (rr !== tr || cc !== tc) {
      if (b[rr][cc]) screens++;
      rr += stepR;
      cc += stepC;
    }
    return screens === 1;
  }
  return false;
}

export function inCheck(color) {
  const g = findGeneral(color);
  return g ? isAttacked(g.r, g.c, opponent(color)) : false;
}

function pushMove(moves, fr, fc, tr, tc) {
  const piece = state.board[fr][fc];
  const target = state.board[tr][tc];
  moves.push({
    fr, fc, tr, tc,
    piece: piece.t,
    color: piece.c,
    captured: target ? target.t : null,
  });
}

// Pseudo-legal moves for one piece (no king-safety / facing filter yet).
function pseudoMovesFor(r, c) {
  const b = state.board;
  const piece = b[r][c];
  if (!piece) return [];
  const moves = [];
  const color = piece.c;

  if (piece.t === 'G') {
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const rr = r + dr, cc = c + dc;
      if (!onBoard(rr, cc) || !inPalace(rr, cc, color)) continue;
      const target = b[rr][cc];
      if (!target || target.c !== color) pushMove(moves, r, c, rr, cc);
    }
  } else if (piece.t === 'A') {
    for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const rr = r + dr, cc = c + dc;
      if (!onBoard(rr, cc) || !inPalace(rr, cc, color)) continue;
      const target = b[rr][cc];
      if (!target || target.c !== color) pushMove(moves, r, c, rr, cc);
    }
  } else if (piece.t === 'E') {
    for (const [dr, dc] of [[-2, -2], [-2, 2], [2, -2], [2, 2]]) {
      const rr = r + dr, cc = c + dc;
      if (!onBoard(rr, cc)) continue;
      // Elephant eye (midpoint) blocked, or the landing point is across
      // the river.
      if (b[r + dr / 2][c + dc / 2]) continue;
      if (color === RED && rr < 5) continue;
      if (color === BLACK && rr > 4) continue;
      const target = b[rr][cc];
      if (!target || target.c !== color) pushMove(moves, r, c, rr, cc);
    }
  } else if (piece.t === 'H') {
    // Each horse move is an orthogonal step (the leg) followed by a
    // diagonal step away from the starting point.
    const legs = [
      { leg: [-1, 0], ends: [[-2, -1], [-2, 1]] },
      { leg: [1, 0], ends: [[2, -1], [2, 1]] },
      { leg: [0, -1], ends: [[-1, -2], [1, -2]] },
      { leg: [0, 1], ends: [[-1, 2], [1, 2]] },
    ];
    for (const { leg, ends } of legs) {
      const legR = r + leg[0], legC = c + leg[1];
      if (!onBoard(legR, legC) || b[legR][legC]) continue; // horse leg blocked
      for (const [dr, dc] of ends) {
        const rr = r + dr, cc = c + dc;
        if (!onBoard(rr, cc)) continue;
        const target = b[rr][cc];
        if (!target || target.c !== color) pushMove(moves, r, c, rr, cc);
      }
    }
  } else if (piece.t === 'R') {
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      let rr = r + dr, cc = c + dc;
      while (onBoard(rr, cc)) {
        const target = b[rr][cc];
        if (!target) pushMove(moves, r, c, rr, cc);
        else {
          if (target.c !== color) pushMove(moves, r, c, rr, cc);
          break;
        }
        rr += dr;
        cc += dc;
      }
    }
  } else if (piece.t === 'C') {
    // A cannon slides like a chariot until it meets a piece; to capture it
    // must jump exactly one screen and land on an enemy piece.
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      let rr = r + dr, cc = c + dc;
      let screen = false;
      while (onBoard(rr, cc)) {
        const target = b[rr][cc];
        if (!screen) {
          if (!target) pushMove(moves, r, c, rr, cc);
          else screen = true; // first piece met is the screen, not a target
        } else if (target) {
          if (target.c !== color) pushMove(moves, r, c, rr, cc);
          break; // only the first piece past the screen can be captured
        }
        rr += dr;
        cc += dc;
      }
    }
  } else if (piece.t === 'S') {
    const fwd = color === RED ? -1 : 1;
    const steps = [[fwd, 0]];
    const crossed = color === RED ? r <= 4 : r >= 5;
    if (crossed) steps.push([0, -1], [0, 1]);
    for (const [dr, dc] of steps) {
      const rr = r + dr, cc = c + dc;
      if (!onBoard(rr, cc)) continue;
      const target = b[rr][cc];
      if (!target || target.c !== color) pushMove(moves, r, c, rr, cc);
    }
  }
  return moves;
}

// Fully legal moves for `color` (defaults to the side to move). A move is
// illegal if it leaves the mover's general in check, or leaves the two
// generals facing each other on an open file (the flying general rule).
export function legalMoves(color = state.turn) {
  const moves = [];
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = state.board[r][c];
      if (!p || p.c !== color) continue;
      for (const m of pseudoMovesFor(r, c)) {
        makeMove(m);
        if (!inCheck(color) && !generalsFacing()) moves.push(m);
        undo();
      }
    }
  }
  return moves;
}

export function makeMove(move) {
  const b = state.board;
  const piece = b[move.fr][move.fc];
  const captured = b[move.tr][move.tc];
  state.history.push({ move, captured });
  b[move.tr][move.tc] = piece;
  b[move.fr][move.fc] = null;
  state.turn = opponent(state.turn);
  return move;
}

export function undo() {
  const snap = state.history.pop();
  if (!snap) return false;
  const { move } = snap;
  state.turn = opponent(state.turn);
  state.board[move.fr][move.fc] = { t: move.piece, c: move.color };
  state.board[move.tr][move.tc] = snap.captured;
  return true;
}

// Find a legal move by from/to coordinates, e.g. findMove(7, 1, 7, 4).
export function findMove(fr, fc, tr, tc) {
  return legalMoves().find((m) => m.fr === fr && m.fc === fc && m.tr === tr && m.tc === tc) || null;
}

export function status() {
  const moves = legalMoves(state.turn);
  const check = inCheck(state.turn);
  const checkmate = check && moves.length === 0;
  // In Xiangqi, stalemate is a LOSS for the player who cannot move.
  const stalemate = !check && moves.length === 0;
  return {
    turn: state.turn,
    inCheck: check,
    checkmate,
    stalemate,
    winner: checkmate || stalemate ? opponent(state.turn) : null,
    legalMoveCount: moves.length,
  };
}

// Plain-English move text for the move list, e.g.
// "Red Cannon (file 2, rank 7) to (file 2, rank 4)".
export function moveToString(move) {
  const colour = move.color === RED ? 'Red' : 'Black';
  let s = `${colour} ${PIECE_NAMES[move.piece]} (${pointName(move.fr, move.fc)}) to (${pointName(move.tr, move.tc)})`;
  if (move.captured) s += `, captures ${PIECE_NAMES[move.captured]}`;
  makeMove(move);
  const st = status();
  undo();
  if (st.checkmate) s += ' — checkmate';
  else if (st.inCheck) s += ' — check';
  return s;
}

// Count leaf nodes at a given depth (perft).
export function perft(depth) {
  if (depth === 0) return 1;
  let nodes = 0;
  for (const m of legalMoves()) {
    makeMove(m);
    nodes += perft(depth - 1);
    undo();
  }
  return nodes;
}

// --- AI: negamax with alpha-beta pruning ---

function evaluate() {
  let score = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      let value = PIECE_VALUES[p.t];
      // A soldier is worth more once it has crossed the river.
      if (p.t === 'S') {
        const crossed = p.c === RED ? r <= 4 : r >= 5;
        if (crossed) value += 60;
      }
      // Cannons and horses like the centre files.
      if ((p.t === 'C' || p.t === 'H') && c >= 3 && c <= 5) value += 10;
      score += p.c === RED ? value : -value;
    }
  }
  return state.turn === RED ? score : -score;
}

function negamax(depth, alpha, beta) {
  if (depth === 0) return evaluate();
  let best = -Infinity;
  for (const m of legalMoves()) {
    makeMove(m);
    const score = -negamax(depth - 1, -beta, -alpha);
    undo();
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  // No legal moves: checkmate or stalemate both lose in Xiangqi.
  if (best === -Infinity) return -100000 - depth;
  return best;
}

// Choose a move for the side to move. Difficulty: 'easy' (depth 1, random),
// 'medium' (depth 2), 'hard' (depth 3). Returns a move object or null.
export function chooseMove(difficulty = 'medium') {
  const moves = legalMoves();
  if (moves.length === 0) return null;
  const depth = difficulty === 'easy' ? 1 : difficulty === 'hard' ? 3 : 2;
  let bestScore = -Infinity;
  let bestMoves = [];
  for (const m of moves) {
    makeMove(m);
    const score = -negamax(depth - 1, -Infinity, Infinity);
    undo();
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [m];
    } else if (score === bestScore) {
      bestMoves.push(m);
    }
  }
  if (difficulty === 'easy') {
    if (Math.random() < 0.2) return moves[Math.floor(Math.random() * moves.length)];
    const nearBest = moves.filter((m) => {
      makeMove(m);
      const score = -negamax(0, -Infinity, Infinity);
      undo();
      return score >= bestScore - 60;
    });
    const pool = nearBest.length ? nearBest : bestMoves;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

// Load a position for testing: pieces is an array of { t, c, r, col }.
export function loadPosition(pieces, turnColor = RED) {
  state = { board: emptyBoard(), turn: turnColor, history: [] };
  for (const p of pieces) state.board[p.r][p.col] = { t: p.t, c: p.c };
  return state;
}

if (typeof window !== 'undefined') {
  window.XiangqiEngine = {
    newGame, getState, board, turn, pointName, legalMoves, makeMove, undo,
    findMove, status, moveToString, perft, chooseMove, loadPosition, inCheck, isAttacked,
    RED, BLACK,
  };
}
