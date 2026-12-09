# Chess Club Chairperson

Play **international chess** and **Chinese chess (Xiangqi)** in your browser —
against the computer, against a friend on the same board, or sit back and
watch two AIs play each other.

No account, no downloads, no tracking, no network calls at all. Everything
runs locally, offline, from a static folder. The landing page leads with the
two Play buttons, and the AI vs AI demo is one click away
(`chess.html?mode=demo`, `xiangqi.html?mode=demo`).

## Install on a phone and play offline

The site is an installable web app. Once it is on GitHub Pages:

- **Android (Chrome):** open the site, tap the menu, then **Install app**
  (or **Add to Home Screen**). It opens full-screen, like a normal app.
- **iPhone (Safari):** tap Share, then **Add to Home Screen**. iOS has no
  automatic install prompt, so this is the manual route.
- Once installed, it works with no connection at all: the first visit
  saves every file on the phone, and the games, the AI and your theme
  choice all run locally from then on. There is no server to reach, no
  account, and nothing is sent anywhere.
- Deep links work offline too: `chess.html?mode=demo`,
  `chess.html?mode=ai&difficulty=hard&side=b` and the other links in this
  README open the cached game page even with no connection.

## Run it

```bash
git clone https://github.com/suhaimizainalshah/chess-club-chairperson.git
cd chess-club-chairperson
python3 -m http.server
```

Then open <http://localhost:8000> in your browser.

> Opening `index.html` directly from disk also works in Firefox. Chrome
> blocks ES module loading from `file://`, so if you use Chrome, use the
> little server above (or any static host, including GitHub Pages).

To publish it: create the repo **chess-club-chairperson** on GitHub, push
this folder, then enable **Settings → Pages → Deploy from a branch → main**.
The site is plain static files, so Pages serves it as-is.

## Files

```
index.html            Landing page with the two game cards
chess.html            International chess page
xiangqi.html          Xiangqi page
styles.css            Shared design system (light and dark themes)
manifest.webmanifest  Installable web app details (name, colours, icons)
sw.js                 Service worker: caches the whole app for offline play (deep links included)
icons/icon-192.png    App icon, 192×192
icons/icon-512.png    App icon, 512×512 (maskable)
js/common.js          Theme toggle + small shared helpers + service worker registration
js/chess-engine.js    Pure chess logic (ES module, no DOM)
js/chess-ui.js        Chess board UI
js/xiangqi-engine.js  Pure Xiangqi logic (ES module, no DOM)
js/xiangqi-ui.js      Xiangqi board UI
test/test-engines.mjs Node tests for both engines
```

## How to play

Both games share the same controls:

- **Mode** — Against the computer, Two players, or AI vs AI demo.
- **Play as** — White/Red, Black, or Random (a coin toss at the start of
  each new game).
- **Difficulty** — Easy (depth 1, with random moves), Medium (depth 2),
  Hard (depth 3). The computer uses negamax with alpha-beta pruning and
  material plus piece-square evaluation.
- **Demo speed (APS)** — actions per second in AI vs AI demo mode: 1, 2, 4
  or 20. This is the speed selector from the old autoplay board, kept for
  exactly this mode.
- **Flip board** — point of view: White/Red at the bottom, or Black at the
  bottom. In a computer game the board flips automatically to your side.
- **New game, Undo, Resign** — undo takes back your last move (and the
  computer's reply); resign ends the game immediately.
- **Light / dark** — the theme button at the top right, remembered on your
  device in `localStorage`.

Click a piece to see its legal moves as dots (a ring means a capture), then
click a highlighted square or point. The last move is highlighted, a king or
general in check is highlighted in red, and the move list and captured
pieces sit in the side panel.

Deep links jump straight into a setup — handy for sharing a game or a demo:

- `chess.html?mode=demo` — watch two chess AIs play
- `xiangqi.html?mode=demo` — watch two Xiangqi AIs play
- `chess.html?mode=ai&difficulty=hard&side=b` — play Black against the Hard AI
- `?mode=pvp` and `?aps=1|2|4|20` work the same way on both pages

## International chess — rules implemented

- Full legal move generation: pawn double step, **en passant**, promotion
  (auto-queen — the game does not ask, it promotes to a queen), castling
  kingside and queenside (only with rights intact, and the king may not be
  in, pass through, or land in check), check, checkmate and stalemate
  (a draw).
- The move list uses short algebraic notation: `Nf3`, `exd6`, `O-O`,
  `e8=Q`, with `+` for check and `#` for checkmate.

Verified against the standard perft counts from the starting position:

```
perft(1) = 20      perft(2) = 400      perft(3) = 8902
```

## Xiangqi — rules implemented

- Board 9 files × 10 ranks, Red at the bottom, Black at the top, river
  between the two halves, palaces marked with diagonals.
- **General:** one step orthogonally, inside its palace only.
- **Advisor:** one step diagonally, inside its palace only.
- **Elephant:** two points diagonally, blocked by the midpoint
  ("elephant's eye"), and it may never cross the river.
- **Horse:** one step orthogonally then one diagonally; blocked by a piece
  on the orthogonal step ("horse leg").
- **Chariot:** slides like a rook.
- **Cannon:** slides like a chariot when not capturing; captures only by
  jumping exactly one piece (the screen).
- **Soldier:** one step forward; sideways as well once it has crossed the
  river; never backwards.
- **Flying general:** the two generals may never face each other on an open
  file — any move that leaves them facing is illegal.
- Check and checkmate as usual. **Stalemate is a loss** in Xiangqi: a player
  with no legal move loses the game.
- The move list uses plain coordinates, for example
  “Red Cannon (file 2, rank 7) to (file 2, rank 4)”, with files 1–9 left
  to right and ranks 1–10 from Red's side. Traditional notation such as
  炮二平五 is not used.

Pieces are round discs with the traditional characters: Red
帥仕相傌俥炮兵, Black 將士象馬車砲卒.

## Tests

```bash
node test/test-engines.mjs
```

This checks, among other things: 20 legal moves and perft(2)/perft(3)
from the chess starting position, en passant and castling in the standard
test lines, fool's mate, the Xiangqi opening move count (44), the horse
leg, the elephant and the river, the flying general, a cannon capture over
a screen, and stalemate counting as a loss in Xiangqi.

The engines are pure ES modules with no DOM access, so they can also be
imported in Node directly:

```js
import * as Chess from './js/chess-engine.js';
Chess.newGame();
console.log(Chess.perft(3)); // 8902
```

## Notes and limits

- Pawn promotion is always to a queen (auto-queen); underpromotion is not
  offered.
- The fifty-move rule, threefold repetition and draw by agreement are not
  implemented — a game ends on checkmate, stalemate, or resignation.
- The AI is a straightforward negamax search (depths 1–3). It plays a
  reasonable club game at Hard and makes visible mistakes at Easy, which
  is the point.
- Pieces are drawn with Unicode glyphs (chess) and traditional characters
  (Xiangqi). No images are bundled and nothing is fetched from the web.

## Licence

MIT — see [LICENSE](LICENSE). You are welcome to copy, adapt and share this
project, provided you keep the copyright and licence notices.
