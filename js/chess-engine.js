// js/chess-engine.js — Pure international chess logic. No DOM, no I/O.
// ES module: `import * as Chess from './js/chess-engine.js'` in Node or the
// browser. Also attaches `window.ChessEngine` when run in a browser.
//
// Board: 8x8 array, board[row][col], row 0 = rank 8 (Black's back rank),
// row 7 = rank 1 (White's back rank). A piece is { t, c } where t is one of
// 'P' 'N' 'B' 'R' 'Q' 'K' and c is 'w' or 'b'.
//
// A move is { fr, fc, tr, tc, piece, captured, promotion, castle, ep, double }
// with rows/cols 0-based. legalMoves() returns moves for the side to move.

const FILES = 'abcdefgh';
export const WHITE = 'w';
export const BLACK = 'b';

const PIECE_VALUES = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

// Piece-square tables, written from White's point of view, row 0 = rank 8.
// Black pieces read the table mirrored (row 7 - r). Values are centipawns.
const PST = {
  P: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [50, 50, 50, 50, 50, 50, 50, 50],
    [10, 10, 20, 30, 30, 20, 10, 10],
    [5, 5, 10, 25, 25, 10, 5, 5],
    [0, 0, 0, 20, 20, 0, 0, 0],
    [5, -5, -10, 0, 0, -10, -5, 5],
    [5, 10, 10, -20, -20, 10, 10, 5],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  N: [
    [-50, -40, -30, -30, -30, -30, -40, -50],
    [-40, -20, 0, 0, 0, 0, -20, -40],
    [-30, 0, 10, 15, 15, 10, 0, -30],
    [-30, 5, 15, 20, 20, 15, 5, -30],
    [-30, 0, 15, 20, 20, 15, 0, -30],
    [-30, 5, 10, 15, 15, 10, 5, -30],
    [-40, -20, 0, 5, 5, 0, -20, -40],
    [-50, -40, -30, -30, -30, -30, -40, -50],
  ],
  B: [
    [-20, -10, -10, -10, -10, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 5, 10, 10, 5, 0, -10],
    [-10, 5, 5, 10, 10, 5, 5, -10],
    [-10, 0, 10, 10, 10, 10, 0, -10],
    [-10, 10, 10, 10, 10, 10, 10, -10],
    [-10, 5, 0, 0, 0, 0, 5, -10],
    [-20, -10, -10, -10, -10, -10, -10, -20],
  ],
  R: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [5, 10, 10, 10, 10, 10, 10, 5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [0, 0, 0, 5, 5, 0, 0, 0],
  ],
  Q: [
    [-20, -10, -10, -5, -5, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 5, 5, 5, 5, 0, -10],
    [-5, 0, 5, 5, 5, 5, 0, -5],
    [0, 0, 5, 5, 5, 5, 0, -5],
    [-10, 5, 5, 5, 5, 5, 0, -10],
    [-10, 0, 5, 0, 0, 0, 0, -10],
    [-20, -10, -10, -5, -5, -10, -10, -20],
  ],
  K: [
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-20, -30, -30, -40, -40, -30, -30, -20],
    [-10, -20, -20, -20, -20, -20, -20, -10],
    [20, 20, 0, 0, 0, 0, 20, 20],
    [20, 30, 10, 0, 0, 10, 30, 20],
  ],
};

const KNIGHT_STEPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_STEPS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

function emptyBoard() {
  return Array.from({ length: 8 }, () => Array(8).fill(null));
}

function startingBoard() {
  const b = emptyBoard();
  const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
  for (let c = 0; c < 8; c++) {
    b[0][c] = { t: back[c], c: BLACK };
    b[1][c] = { t: 'P', c: BLACK };
    b[6][c] = { t: 'P', c: WHITE };
    b[7][c] = { t: back[c], c: WHITE };
  }
  return b;
}

// --- Game state (single game per module, as the UI needs only one) ---
let state;

export function newGame() {
  state = {
    board: startingBoard(),
    turn: WHITE,
    // Castling rights: K/Q = White kingside/queenside, k/q = Black.
    castling: { K: true, Q: true, k: true, q: true },
    // En passant target square { r, c } just after a double pawn push, else null.
    enPassant: null,
    halfmove: 0,
    fullmove: 1,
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

export function squareName(r, c) {
  return FILES[c] + (8 - r);
}

function onBoard(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function opponent(color) {
  return color === WHITE ? BLACK : WHITE;
}

function findKing(color) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (p && p.t === 'K' && p.c === color) return { r, c };
    }
  }
  return null;
}

// Is square (r, c) attacked by any piece of colour `by`?
export function isAttacked(r, c, by) {
  const b = state.board;
  // Pawns: a white pawn attacks from one row below (r+1), a black pawn from r-1.
  const pawnRow = by === WHITE ? r + 1 : r - 1;
  for (const dc of [-1, 1]) {
    const pc = c + dc;
    if (onBoard(pawnRow, pc)) {
      const p = b[pawnRow][pc];
      if (p && p.t === 'P' && p.c === by) return true;
    }
  }
  for (const [dr, dc] of KNIGHT_STEPS) {
    const rr = r + dr, cc = c + dc;
    if (onBoard(rr, cc)) {
      const p = b[rr][cc];
      if (p && p.t === 'N' && p.c === by) return true;
    }
  }
  for (const [dr, dc] of KING_STEPS) {
    const rr = r + dr, cc = c + dc;
    if (onBoard(rr, cc)) {
      const p = b[rr][cc];
      if (p && p.t === 'K' && p.c === by) return true;
    }
  }
  // Sliding pieces.
  for (const [dr, dc] of [...ROOK_DIRS, ...BISHOP_DIRS]) {
    let rr = r + dr, cc = c + dc;
    while (onBoard(rr, cc)) {
      const p = b[rr][cc];
      if (p) {
        if (p.c === by) {
          const diagonal = dr !== 0 && dc !== 0;
          if ((!diagonal && (p.t === 'R' || p.t === 'Q')) || (diagonal && (p.t === 'B' || p.t === 'Q'))) return true;
        }
        break;
      }
      rr += dr;
      cc += dc;
    }
  }
  return false;
}

export function inCheck(color) {
  const k = findKing(color);
  return k ? isAttacked(k.r, k.c, opponent(color)) : false;
}

function pushMove(moves, fr, fc, tr, tc, extra = {}) {
  const piece = state.board[fr][fc];
  const target = state.board[tr][tc];
  moves.push({
    fr, fc, tr, tc,
    piece: piece.t,
    color: piece.c,
    captured: target ? target.t : null,
    promotion: null,
    castle: null,
    ep: false,
    double: false,
    ...extra,
  });
}

// Pseudo-legal moves for one piece (no king-safety filter yet).
function pseudoMovesFor(r, c) {
  const b = state.board;
  const piece = b[r][c];
  if (!piece) return [];
  const moves = [];
  const color = piece.c;
  const dir = color === WHITE ? -1 : 1;
  const startRow = color === WHITE ? 6 : 1;
  const promoRow = color === WHITE ? 0 : 7;

  if (piece.t === 'P') {
    // One step forward.
    const r1 = r + dir;
    if (onBoard(r1, c) && !b[r1][c]) {
      if (r1 === promoRow) pushMove(moves, r, c, r1, c, { promotion: 'Q' });
      else {
        pushMove(moves, r, c, r1, c);
        // Two steps from the starting rank.
        const r2 = r + 2 * dir;
        if (r === startRow && !b[r2][c]) pushMove(moves, r, c, r2, c, { double: true });
      }
    }
    // Captures, including en passant.
    for (const dc of [-1, 1]) {
      const cc = c + dc;
      if (!onBoard(r1, cc)) continue;
      const target = b[r1][cc];
      if (target && target.c !== color) {
        if (r1 === promoRow) pushMove(moves, r, c, r1, cc, { promotion: 'Q' });
        else pushMove(moves, r, c, r1, cc);
      }
      // En passant: the target square is empty, but it is the recorded
      // en passant square and an enemy pawn sits beside us on our rank.
      if (state.enPassant && state.enPassant.r === r1 && state.enPassant.c === cc && !target) {
        const victim = b[r][cc];
        if (victim && victim.t === 'P' && victim.c !== color) {
          pushMove(moves, r, c, r1, cc, { ep: true, captured: 'P' });
        }
      }
    }
  } else if (piece.t === 'N' || piece.t === 'K') {
    const steps = piece.t === 'N' ? KNIGHT_STEPS : KING_STEPS;
    for (const [dr, dc] of steps) {
      const rr = r + dr, cc = c + dc;
      if (!onBoard(rr, cc)) continue;
      const target = b[rr][cc];
      if (!target || target.c !== color) pushMove(moves, r, c, rr, cc);
    }
    // Castling (king only, from its home square, rights intact).
    if (piece.t === 'K') {
      const homeRow = color === WHITE ? 7 : 0;
      const rightsK = color === WHITE ? 'K' : 'k';
      const rightsQ = color === WHITE ? 'Q' : 'q';
      if (r === homeRow && c === 4 && !inCheck(color)) {
        // Kingside: squares f,g empty; rook on h; king may not pass through
        // or land on an attacked square.
        if (state.castling[rightsK] && !b[homeRow][5] && !b[homeRow][6]
          && b[homeRow][7] && b[homeRow][7].t === 'R' && b[homeRow][7].c === color
          && !isAttacked(homeRow, 5, opponent(color)) && !isAttacked(homeRow, 6, opponent(color))) {
          pushMove(moves, r, c, homeRow, 6, { castle: 'K' });
        }
        // Queenside: squares b,c,d empty; rook on a.
        if (state.castling[rightsQ] && !b[homeRow][3] && !b[homeRow][2] && !b[homeRow][1]
          && b[homeRow][0] && b[homeRow][0].t === 'R' && b[homeRow][0].c === color
          && !isAttacked(homeRow, 3, opponent(color)) && !isAttacked(homeRow, 2, opponent(color))) {
          pushMove(moves, r, c, homeRow, 2, { castle: 'Q' });
        }
      }
    }
  } else {
    const dirs = piece.t === 'R' ? ROOK_DIRS : piece.t === 'B' ? BISHOP_DIRS : [...ROOK_DIRS, ...BISHOP_DIRS];
    for (const [dr, dc] of dirs) {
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
  }
  return moves;
}

// Fully legal moves for `color` (defaults to the side to move).
export function legalMoves(color = state.turn) {
  const moves = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p || p.c !== color) continue;
      for (const m of pseudoMovesFor(r, c)) {
        makeMove(m);
        // A move is legal only if our own king is safe afterwards. This also
        // covers the en passant pin case, where the captured pawn's removal
        // opens a line.
        if (!inCheck(color)) moves.push(m);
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
  const snapshot = {
    move,
    captured,
    castling: { ...state.castling },
    enPassant: state.enPassant,
    halfmove: state.halfmove,
    fullmove: state.fullmove,
    epCaptured: null,
  };

  // En passant capture removes the pawn beside us, not the target square.
  if (move.ep) {
    snapshot.epCaptured = b[move.fr][move.tc];
    b[move.fr][move.tc] = null;
  }
  b[move.tr][move.tc] = piece;
  b[move.fr][move.fc] = null;
  if (move.promotion) b[move.tr][move.tc] = { t: move.promotion, c: piece.c };
  // Castling moves the rook as well.
  if (move.castle === 'K') {
    b[move.fr][7] = null;
    b[move.fr][5] = { t: 'R', c: piece.c };
  } else if (move.castle === 'Q') {
    b[move.fr][0] = null;
    b[move.fr][3] = { t: 'R', c: piece.c };
  }

  // Update castling rights: king move clears both; rook move/capture clears its side.
  if (piece.t === 'K') {
    if (piece.c === WHITE) { state.castling.K = false; state.castling.Q = false; }
    else { state.castling.k = false; state.castling.q = false; }
  }
  if (piece.t === 'R') {
    if (move.fr === 7 && move.fc === 0) state.castling.Q = false;
    if (move.fr === 7 && move.fc === 7) state.castling.K = false;
    if (move.fr === 0 && move.fc === 0) state.castling.q = false;
    if (move.fr === 0 && move.fc === 7) state.castling.k = false;
  }
  if (captured && captured.t === 'R') {
    if (move.tr === 7 && move.tc === 0) state.castling.Q = false;
    if (move.tr === 7 && move.tc === 7) state.castling.K = false;
    if (move.tr === 0 && move.tc === 0) state.castling.q = false;
    if (move.tr === 0 && move.tc === 7) state.castling.k = false;
  }

  // A double pawn push sets the en passant target; anything else clears it.
  state.enPassant = move.double ? { r: (move.fr + move.tr) / 2, c: move.fc } : null;
  state.halfmove = (piece.t === 'P' || captured || move.ep) ? 0 : state.halfmove + 1;
  if (state.turn === BLACK) state.fullmove += 1;
  state.turn = opponent(state.turn);
  state.history.push(snapshot);
  return snapshot;
}

export function undo() {
  const snap = state.history.pop();
  if (!snap) return false;
  const { move } = snap;
  const b = state.board;
  state.turn = opponent(state.turn);
  state.castling = snap.castling;
  state.enPassant = snap.enPassant;
  state.halfmove = snap.halfmove;
  state.fullmove = snap.fullmove;

  b[move.fr][move.fc] = { t: move.piece, c: move.color };
  b[move.tr][move.tc] = snap.captured;
  if (move.ep) {
    b[move.tr][move.tc] = null;
    b[move.fr][move.tc] = snap.epCaptured;
  }
  if (move.castle === 'K') {
    b[move.fr][5] = null;
    b[move.fr][7] = { t: 'R', c: move.color };
  } else if (move.castle === 'Q') {
    b[move.fr][3] = null;
    b[move.fr][0] = { t: 'R', c: move.color };
  }
  return true;
}

// Find a legal move by from/to square names, e.g. findMove('e2', 'e4').
export function findMove(from, to, promotion = null) {
  const fr = 8 - Number(from[1]);
  const fc = FILES.indexOf(from[0]);
  const tr = 8 - Number(to[1]);
  const tc = FILES.indexOf(to[0]);
  return legalMoves().find((m) => m.fr === fr && m.fc === fc && m.tr === tr && m.tc === tc
    && (promotion === null || m.promotion === promotion)) || null;
}

export function status() {
  const moves = legalMoves(state.turn);
  const check = inCheck(state.turn);
  const checkmate = check && moves.length === 0;
  const stalemate = !check && moves.length === 0;
  return {
    turn: state.turn,
    inCheck: check,
    checkmate,
    stalemate,
    winner: checkmate ? opponent(state.turn) : null,
    legalMoveCount: moves.length,
  };
}

// Simple algebraic notation for the move list, e.g. "Nf3", "exd6", "O-O", "e8=Q".
// '+' and '#' are added when the move gives check or checkmate.
export function moveToString(move) {
  let s;
  if (move.castle === 'K') s = 'O-O';
  else if (move.castle === 'Q') s = 'O-O-O';
  else if (move.piece === 'P') {
    s = move.captured ? FILES[move.fc] + 'x' + squareName(move.tr, move.tc) : squareName(move.tr, move.tc);
    if (move.promotion) s += '=' + move.promotion;
  } else {
    s = move.piece + (move.captured ? 'x' : '') + squareName(move.tr, move.tc);
    if (move.promotion) s += '=' + move.promotion;
  }
  makeMove(move);
  const st = status();
  undo();
  if (st.checkmate) s += '#';
  else if (st.inCheck) s += '+';
  return s;
}

// Count leaf nodes at a given depth (standard perft). Start position:
// perft(1) = 20, perft(2) = 400, perft(3) = 8902.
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

// --- AI: negamax with alpha-beta pruning, material + piece-square tables ---

function evaluate() {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      const table = PST[p.t];
      const pst = p.c === WHITE ? table[r][c] : table[7 - r][c];
      const value = PIECE_VALUES[p.t] + pst;
      score += p.c === WHITE ? value : -value;
    }
  }
  // Return from the side-to-move's point of view.
  return state.turn === WHITE ? score : -score;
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
  // No legal moves: checkmate (very bad) or stalemate (draw).
  if (best === -Infinity) return inCheck(state.turn) ? -100000 - depth : 0;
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
    // Play a random move one time in five, and otherwise pick at random
    // among moves within 60 centipawns of the best.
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
export function loadPosition(pieces, turnColor = WHITE, castling = {}, enPassant = null) {
  state = {
    board: emptyBoard(),
    turn: turnColor,
    castling: { K: false, Q: false, k: false, q: false, ...castling },
    enPassant,
    halfmove: 0,
    fullmove: 1,
    history: [],
  };
  for (const p of pieces) state.board[p.r][p.col] = { t: p.t, c: p.c };
  return state;
}

if (typeof window !== 'undefined') {
  window.ChessEngine = {
    newGame, getState, board, turn, squareName, legalMoves, makeMove, undo,
    findMove, status, moveToString, perft, chooseMove, loadPosition, inCheck, isAttacked,
    WHITE, BLACK,
  };
}
