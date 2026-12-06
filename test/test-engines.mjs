// test/test-engines.mjs — Node tests for the chess and xiangqi engines.
// Run: node test/test-engines.mjs
// Prints PASS/FAIL per assertion and exits non-zero on any failure.
import * as Chess from '../js/chess-engine.js';
import * as Xiangqi from '../js/xiangqi-engine.js';

let failures = 0;
let passes = 0;

function check(name, actual, expected) {
  const ok = actual === expected;
  if (ok) {
    passes += 1;
    console.log(`PASS  ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL  ${name}: expected ${expected}, got ${actual}`);
  }
}

function checkTrue(name, value) {
  check(name, value, true);
}

// Helper: play a sequence of algebraic from/to moves in the chess engine.
function playChess(moves) {
  for (const [from, to] of moves) {
    const m = Chess.findMove(from, to);
    if (!m) throw new Error(`no legal chess move ${from}-${to}`);
    Chess.makeMove(m);
  }
}

// ---------------- International chess ----------------

Chess.newGame();
check('chess: starting position has 20 legal moves', Chess.legalMoves().length, 20);
check('chess: perft(2) = 400', Chess.perft(2), 400);
check('chess: perft(3) = 8902', Chess.perft(3), 8902);

Chess.newGame();
playChess([['e2', 'e4']]);
check('chess: after 1.e4 Black still has 20 legal moves', Chess.legalMoves().length, 20);

// En passant: 1.e4 a6 2.e5 d5 — White pawn on e5 may capture d6 en passant.
Chess.newGame();
playChess([['e2', 'e4'], ['a7', 'a6'], ['e4', 'e5'], ['d7', 'd5']]);
const epMove = Chess.findMove('e5', 'd6');
checkTrue('chess: en passant capture e5xd6 is generated', epMove !== null && epMove.ep === true);
if (epMove) {
  Chess.makeMove(epMove);
  check('chess: en passant removes the pawn on d5', Chess.board()[3][3], null);
  Chess.undo();
}

// Castling: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 — White may castle kingside.
Chess.newGame();
playChess([
  ['e2', 'e4'], ['e7', 'e5'],
  ['g1', 'f3'], ['b8', 'c6'],
  ['f1', 'c4'], ['f8', 'c5'],
]);
const castle = Chess.findMove('e1', 'g1');
checkTrue('chess: kingside castling O-O is generated', castle !== null && castle.castle === 'K');
if (castle) {
  Chess.makeMove(castle);
  const b = Chess.board();
  check('chess: castled king lands on g1', b[7][6] && b[7][6].t, 'K');
  check('chess: castled rook lands on f1', b[7][5] && b[7][5].t, 'R');
  Chess.undo();
}

// Checkmate: fool's mate — 1.f3 e5 2.g4 Qh4#.
Chess.newGame();
playChess([['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]);
const mate = Chess.status();
checkTrue('chess: fool\'s mate is checkmate', mate.checkmate === true);
check('chess: fool\'s mate winner is Black', mate.winner, 'b');

// ---------------- Xiangqi ----------------

Xiangqi.newGame();
const redMoves = Xiangqi.legalMoves();
console.log(`      (Red has ${redMoves.length} legal moves from the start)`);
checkTrue('xiangqi: Red has legal moves from the start', redMoves.length > 0);
checkTrue(
  'xiangqi: a cannon move is among Red\'s opening moves',
  redMoves.some((m) => m.piece === 'C'),
);
checkTrue(
  'xiangqi: a soldier move is among Red\'s opening moves',
  redMoves.some((m) => m.piece === 'S'),
);
check('xiangqi: perft(1) matches the opening move count', Xiangqi.perft(1), redMoves.length);

// Horse leg: a Red horse at (5,4) with a piece on its upward leg point
// (4,4) cannot move up to (3,3) or (3,5), but can still move sideways.
Xiangqi.loadPosition([
  { t: 'G', c: 'r', r: 9, col: 4 },
  { t: 'G', c: 'b', r: 0, col: 4 },
  { t: 'H', c: 'r', r: 5, col: 4 },
  { t: 'S', c: 'r', r: 4, col: 4 }, // blocks the upward horse leg
], 'r');
const horseMoves = Xiangqi.legalMoves().filter((m) => m.piece === 'H');
checkTrue(
  'xiangqi: horse with a blocked leg cannot jump up-left',
  !horseMoves.some((m) => m.tr === 3 && m.tc === 3),
);
checkTrue(
  'xiangqi: horse with a blocked leg cannot jump up-right',
  !horseMoves.some((m) => m.tr === 3 && m.tc === 5),
);
checkTrue(
  'xiangqi: horse with a blocked leg can still move sideways',
  horseMoves.some((m) => m.tr === 4 && m.tc === 2) || horseMoves.some((m) => m.tr === 6 && m.tc === 2),
);

// Elephant and the river: a Red elephant on (5,2) may move to (7,0) and
// (7,4) on its own side, but never to (3,0) or (3,4) across the river.
Xiangqi.loadPosition([
  { t: 'G', c: 'r', r: 9, col: 4 },
  { t: 'G', c: 'b', r: 0, col: 3 }, // different file, so the generals do not face
  { t: 'E', c: 'r', r: 5, col: 2 },
], 'r');
const elephantMoves = Xiangqi.legalMoves().filter((m) => m.piece === 'E');
checkTrue(
  'xiangqi: elephant cannot cross the river to (3,0)',
  !elephantMoves.some((m) => m.tr === 3 && m.tc === 0),
);
checkTrue(
  'xiangqi: elephant cannot cross the river to (3,4)',
  !elephantMoves.some((m) => m.tr === 3 && m.tc === 4),
);
checkTrue(
  'xiangqi: elephant can move within its own side to (7,0)',
  elephantMoves.some((m) => m.tr === 7 && m.tc === 0),
);

// Flying general: a Red chariot on file 5 (col 4) between the two generals
// may slide along the file, but may not step off it and open the file.
Xiangqi.loadPosition([
  { t: 'G', c: 'r', r: 9, col: 4 },
  { t: 'G', c: 'b', r: 0, col: 4 },
  { t: 'R', c: 'r', r: 5, col: 4 },
], 'r');
const chariotMoves = Xiangqi.legalMoves().filter((m) => m.piece === 'R');
checkTrue(
  'xiangqi: flying general — chariot may not step off the file to (5,5)',
  !chariotMoves.some((m) => m.tr === 5 && m.tc === 5),
);
checkTrue(
  'xiangqi: flying general — chariot may slide along the file to (4,4)',
  chariotMoves.some((m) => m.tr === 4 && m.tc === 4),
);

// Cannon capture: a Red cannon jumps exactly one screen to capture.
Xiangqi.loadPosition([
  { t: 'G', c: 'r', r: 9, col: 4 },
  { t: 'G', c: 'b', r: 0, col: 3 }, // different file, so the generals do not face
  { t: 'C', c: 'r', r: 7, col: 1 },
  { t: 'S', c: 'b', r: 5, col: 1 }, // the screen
  { t: 'S', c: 'b', r: 3, col: 1 }, // the target behind the screen
], 'r');
const cannonMoves = Xiangqi.legalMoves().filter((m) => m.piece === 'C');
checkTrue(
  'xiangqi: cannon captures over one screen to (3,1)',
  cannonMoves.some((m) => m.tr === 3 && m.tc === 1 && m.captured === 'S'),
);
checkTrue(
  'xiangqi: cannon cannot capture without a screen',
  !cannonMoves.some((m) => m.tr === 5 && m.tc === 1 && m.captured),
);

// Stalemate is a loss in Xiangqi: Red general alone in its palace, Black
// chariots covering every palace escape point, Red to move, not in check.
// (7,3) covers (9,3), (7,5) covers (9,5), (8,8) covers (8,4) along rank 8.
Xiangqi.loadPosition([
  { t: 'G', c: 'r', r: 9, col: 4 },
  { t: 'G', c: 'b', r: 0, col: 0 },
  { t: 'R', c: 'b', r: 7, col: 3 },
  { t: 'R', c: 'b', r: 7, col: 5 },
  { t: 'R', c: 'b', r: 8, col: 8 },
], 'r');
const stale = Xiangqi.status();
checkTrue('xiangqi: stalemate position has no legal moves', stale.legalMoveCount === 0);
checkTrue('xiangqi: stalemate counts as a loss (not checkmate)', stale.stalemate === true);
check('xiangqi: stalemate winner is Black', stale.winner, 'b');

console.log(`\n${passes} passed, ${failures} failed.`);
if (failures > 0) process.exit(1);
