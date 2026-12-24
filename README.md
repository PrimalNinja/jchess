# JChess

A chess engine built on three ideas: every piece is every type of piece with a status, every move that
does not apply is a ghost, and the search tree is addressed in base 9. JavaScript (ES5), one plain script,
no module system, written so that it ports to C line for line (typed arrays, integers, no objects in the
hot path).
© 2026 Cyborg Unicorn Pty Ltd

The engine stands alone. On top of it sits a second way to analyse a position, the nonoid predictor,
built on the cuboid library (`js/poc4.js`, extended): a 9 x 9 x 9 cuboid of trits holding what happens
along 729 lines of play, read from its faces (see The nonoid predictor). A third method, alpha-beta, is
there as a plugin, and any two methods can play each other (see Methods and plugins). Nothing here uses
JMaths, Tri-Sword or a game library.

`game.htm` is the entry point: a small board to play on, with the rest of the screen showing what the
engine is doing while it does it (see The page).

## Use

Open `game.htm` in a browser. Or, from a script with `js/jchess.js` loaded:

```js
var objChess = new JChess();                       // the start position
objChess.make('e2e4').make('e7e5');
objChess.search({ intPlies: 4 });                  // { intScore, intMove, strMove, intNodes, intGhosts, ... }
objChess.perft(5);                                 // 4865609
objChess.fen('8/P6k/8/8/8/8/8/K7 w - - 0 1');      // set a position
objChess.fen();                                    // read it
```

## The pieces

There are 32 piece slots (0..15 white, 16..31 black). A slot holds a status and a square, and a piece
never leaves its slot. Everything that happens to a piece is a write to its status:

| Status | Meaning |
|---|---|
| 0 dead | captured; every move it has is a ghost |
| 1 pawn | |
| 2 pawnJumped | a pawn that has just made its double step; this is the en passant window, closed by the reply |
| 3 knight, 4 bishop, 6 rook, 7 queen, 9 king | |
| 5 rookUnmoved, 8 kingUnmoved | can still castle |

Promotion is a status write (pawn to queen, rook, bishop or knight). Castling rights and en passant are
statuses, so there is no side record of them.

What a status can do is three small tables, `slide` (per status, per direction: off, move only, capture
only, both), `range` and `jump`. A change to a table is a change to the game: the test gives bishops the
knight's jump with one assignment and the move counts are still exact.

## The moves

A move is 4 base-9 digits, `code = ((piece * 9) + direction) * 9 + extent`, 0..6560:

- piece: two digits, 0..80. 0..15 are the side's pieces; the rest are ghost slots.
- direction: 0 N, 1 NE, 2 E, 3 SE, 4 S, 5 SW, 6 W, 7 NW as the side to move sees the board; 8 is stay,
  always a ghost.
- extent: 0 is the knight jump that belongs to the direction; 1..7 the distance along the ray. For a pawn
  1 is one step (a queen on the last rank), 2 the double step, 3 / 4 / 5 one step promoting to rook /
  bishop / knight. For a king, 2 east or west is castling.

So a ply is 6561 slots and at most 218 of them are real. The generator walks the digits and drops a slot
as soon as the tables or the board make it a ghost (a dead piece, a direction that is off, a ray that is
blocked); the last ghosts are the moves that leave the king attacked. Black's directions are the same
table with the board turned round.

## The tree

An address is one code per ply. A node is its address and nothing else: its position is the root with the
address replayed, and its score depends on the address and the root only. `scoreAt(address, plies)` is
that function.

`search({ intPlies, numMegabytes, blnCut, blnShuffle })`:

1. The top of the tree is held level by level as addresses. Each level is counted before it is made, and
   the search stops holding levels when the next one would pass `numMegabytes` (the guard). The first
   level is always held.
2. Each node of the last held level is a subtree of its own: replayed from its address, searched to the
   remaining depth with no memory beyond the path, and folded to one value.
3. The values flow up: each parent takes the best of its children as seen from its own side (a child's
   score negated). A node with no moves is mate or stalemate and ends there.

Every child is looked at; a node never needs to know what its siblings found. That is what lets the
nodes be scored in any order: `blnShuffle` scores the last held level in a random order, and the test
checks the answer is the same in any order and with the tree split at any level.

`plan(plies)` sizes a search without running it; `guard(plies, megabytes)` is the plan stopped at a size.

## The capture nonoid

`verdict` is a 3 x 3 x 3 table of trits, the one place a nonoid is used so far:

- a: what is taken against what takes it: worth less, the same, worth more
- b: the square moved to: not attacked, attacked but supported as often, attacked more often than supported
- c: the move: quiet, capture, promotion

The cell is the verdict: +1 wins material, 0 even, -1 loses material. With `blnCut` a move whose verdict is
-1 is not looked into: its node keeps a static score less the piece that stands to be lost. The verdict
comes from the position alone, so the order still does not matter. It is a forward cut and it can change
the answer (it will not see a sound sacrifice); the test reports both searches side by side.

## The nonoid predictor

`js/jchesscause.js`, `JChessCause(objChess)`. Where the tree search folds one number up to the root, the
predictor keeps every outcome in a cuboid and reads it from its faces.

The cuboid is 9 x 9 x 9, made and read with the cuboid library:

- x: my move. The 9 best candidates here.
- y: their reply. Each candidate creates 9, best first.
- z: my follow-up. Each reply creates 9, best first.

So each x plane is one nonoid, 81 trits: one candidate, its replies down, the follow-ups across. A cell is
one line of three plies with 2 more plies of the tree search under it, and holds 0 loses, 1 even or 2 wins
for the side predicting, against where the game stands now (more than `intMargin`, 60 hundredths of a
pawn, either way). A line that does not exist is a ghost: it holds 1 and is absent from a second cuboid,
`arrPresent`, so the library's face sums read true without a special case. Moves are ranked by what stands
after the best immediate answer to them.

The reads, all on planes taken with `PLANE` and summed or compared with the library's instructions:

| Read | How | Says |
|---|---|---|
| worst case | per x plane: each row at its best cell, then the worst row | what the candidate comes to if they answer best. That row is the reply expected and its best cell my follow-up |
| outlook | per x plane: wins less losses over the real cells (`FSUM`) | what the candidate comes to over every reply in the plane |
| cause strength | per axis: how far apart its 9 planes read | which of the three choices the outcome hangs on. An axis whose planes all read the same causes nothing |
| order | a 9 x 9 face, row a column b = a now and b next; `MSUB` against its transpose (`MTRN`), masked by `MAND` | the pairs of my moves whose order changes the outcome |

The choice is the best worst case; ties go to the score under that worst case (reader `careful`) or to
the outlook first (reader `expect`). Every finished cuboid is pushed on a `CuboidStack`, so the
predictions made are kept and `forget(ply)` drops them when moves are taken back. The page checks each
reply played against the reply expected and keeps the count.

```js
var objCause = new JChessCause(objChess);
objCause.start({ strReader: 'careful' });
while (!objCause.step(10)) { }                 // in slices, or step() to the end
objCause.state().intMove;                      // the move chosen
```

Against the tree search at 3 plies (12 games, 6 openings, both colours, stopped at 160 plies): reader
careful won 4, lost 0, 8 unfinished; reader expect won 2, lost 1, 9 unfinished. The two are not given
equal work: the predictor looks 5 plies down 729 chosen lines (about 0.5 to 1 million nodes), the tree
search looks at every line for 3 plies. The result says the predictor plays soundly, not that it is the
better search for the same effort.

### The cuboid library

`js/poc4.js` is the Cuboid CPU proof of concept, taken as the library and extended. Its own code is
unchanged; every added line is marked `// <--- NEW`. Added:

- `PLANE` / `SETP`: any plane on any axis (the original read the 6 outer faces only), and `FILL`
- trit logic on faces: `MAND` (the lesser), `MOR` (the greater), `MXOR` (sum without carry), `MNOT` (0 and
  2 swapped), `MCON` (agreement, else 1), `MTRN` (transpose), `FMIN`, `FCNT`
- cuboid with cuboid: `CAND`, `COR`, `CXOR`, `CSUB`, `CCON`, `CNOT`, `CCNT`
- a 3D transform: `SWAP` of two axes
- stack words on `CuboidStack`: `top`, `dup`, `drop`, `swap`, `over`, and `apply(instruction)` to combine
  the top two entries

The library still runs its own test when it loads (`runCuboidCPUTest()` at its end), which writes a few
lines to the console. I left that as it was.

## Methods and plugins

A method is a way of choosing a move. `js/jchessmethods.js` keeps them in one list, so each side can be
given any method and any two can play each other. Four are on the list, then the 8 variants of the
nonoid faces, the nonoid wave, the three learned methods and the mate solver:

| Name | Title | What it is |
|---|---|---|
| `tree` | full tree | the engine's own search: every line to the depth given |
| `cause` | nonoid predictor | the 9 x 9 x 9 cuboid read from its faces |
| `alphabeta` | alpha-beta | the usual method, as a plugin: `js/plugins/jchessalphabeta.js` |
| `collapse` | nonoid collapse | the cuboid starts unknown and is measured a cell at a time, each settled value with its cause; a plugin: `js/plugins/jchesscollapse.js` |

The first two are built in (the page has its own pictures for them); they are also on the list through
two small adapters, so the match tool can run them without the page.

### Alpha-beta

Depth by depth (iterative deepening), the best move of each depth tried first at the next, captures
tried before quiet moves, a branch cut as soon as it cannot change the answer, and at the end of each
line the captures played out (quiescence, 8 plies at most) so a line is not judged in the middle of an
exchange. No hash table, no other pruning. With the captures not played out it comes to exactly the full
tree's value at the same depth, which is the test of it: 2,763 nodes against 206,603 at 4 plies from the
start, 8,833 against 4,185,552 in a middle game.

### The nonoid collapse

The predictor fills all 729 cells and then reads them. The collapse works the other way round: the
cuboid starts with every cell unknown, cells are measured one at a time, and each measurement settles
whatever it can. Only trits go up the cuboid, never a number.

- A cell is three moves made (mine, their reply, my answer), the captures played out, and the result
  against where I stand now: 0 loses, 1 even, 2 wins (margin 60).
- A row (my 9 answers to one reply) is the best of its cells. It is settled as soon as one answer wins,
  or does as well as the plane can still do. The answers after that are never measured.
- A plane (one of my moves) is the worst of its rows. It is settled as soon as a reply makes it lose,
  and dropped as soon as a reply holds it no better than a plane already settled. The replies after that
  are never measured.
- The cuboid is the best of its planes, the first of them when equal. It is settled as soon as one plane wins.
- A plane where they have no reply is settled without a cell: wins if it is mate, even if stalemate.

Every settled value keeps its cause. A plane's cause is the reply that holds it where it is; that row's
cause is my best answer to it. So the result is not a move and a number but a sentence: "b1c3 = even:
held there by the reply b8c6, my best answer to it g1f3". Every cell left unmeasured keeps the collapse
that made it unneeded (its row, its plane, or the cuboid).

The 9 at each level are the moves that leave the best position for the side making them (my own 9 with
the captures played out, the others as they stand); a move that mates goes first. From the start position
90 of 729 cells are measured.

Each choice is kept as a prediction and checked when the same side next moves: was their real reply one
of the 9 looked at, was it the one named as the cause, and does the position now stand where the plane
said (held), better, or worse. The count is on the page and in the log. Over 40 plies of its own play:
38 checked, the reply one of the 9 in 25, the one named in 17; held 31, better 1, worse 6.

On the page, at the slow pace, one cell is measured a slice, so the collapse can be watched.

Rounds: 9 creating 9 each. One round is the cuboid's three levels. With `intRounds: 2` every cell of the
cuboid is itself a whole cuboid seen from the other side, collapsed the same way and not kept (6 moves
deep); with 3, each cell of those is another (9 moves deep). Only trits pass between them. With a time
given it does round after round until the time is used and answers with the last round it finished.

### The nonoid faces: variants

`js/plugins/jchessfaces.js` is one idea in 8 variants, each on the list as its own method
(`faces-moves-weight`, `faces-pieces16-trit` and so on), so they can be tried against each other. Three
levels and trit cells as in the collapse, but every cell is measured, so each of my moves has a whole
face (their replies down, my answers across) to read. The variants differ in two things.

What goes on an axis:

| | |
|---|---|
| `moves` | the 9 best moves (what the collapse does) |
| `pieces9` | the best move of each piece, the best 9 pieces |
| `pieces16` | the best move of every piece that can move, up to 16 |

How a face is read:

| | |
|---|---|
| `trit` | the worst reply's best answer; equal faces go to the first (what the collapse does) |
| `weight` | the same, with equal faces parted by the face's weighted value: each index on an axis has a weight, the first heaviest and falling by one a step, and the value is the weighted mean trit, 0 to 2 |
| `place` | the same with place values for weights: each index is worth 3 times the next |
| `face` | the weighted value alone decides; no worst reply is looked for |

Every entry on an axis carries the id of its piece, the engine's slot (0 to 15 white, 16 to 31 black),
which is fixed for the game. A cause is therefore a piece as well as a move ("held there by b8c6 (#17
knight)"), and how often each piece has been the cause is counted over the game and shown on the page.
Predictions are checked as in the collapse.

`faces-moves-trit` chooses exactly as the collapse does (tested over 30 plies); it is the base the others
are measured from.

Results, 12 games a pair at fixed depth. "Reply seen" is how often the reply really played was one of
those on the axis, from the prediction checks in those games.

| Variant | Against the collapse | Against the full tree | Reply seen |
|---|---|---|---|
| moves, weight | 0 - 2, 10 drawn | 2 - 1, 9 drawn | 72% and 54% |
| moves, place | 0 - 1, 11 drawn | 1 - 0, 11 drawn | 68% and 59% |
| moves, face | 0 - 3, 9 drawn | 0 - 1, 11 drawn | 72% and 59% |
| pieces9, trit | 2 - 3, 7 drawn | 1 - 0, 11 drawn | 58% and 47% |
| pieces9, weight | 2 - 4, 6 drawn | 0 - 2, 10 drawn | 61% and 46% |
| pieces16, trit | 2 - 2, 8 drawn | 2 - 0, 10 drawn | 66% and 44% |
| pieces16, weight | 2 - 3, 7 drawn | 2 - 1, 9 drawn | 61% and 47% |

None is clearly better or worse than the collapse: most games are drawn and 12 games cannot part them.
Two things do show. Parting equal faces by weight did not win more games. And one move a piece sees the
real reply less often than the 9 best moves do, even with all 16 pieces, because the reply is often not
the move of that piece the quick valuation liked best. A piece axis has to carry every move of the
piece (piece, direction, extent), not one.

### The nonoid wave: the parallel design pretended

`js/plugins/jchesswave.js`, on the list as `wave`. The other nonoid methods choose 9 things to look at
and walk them one at a time. This one is the design as it would run on a parallel machine, pretended in
one thread.

- The memory is taken once, when the method is first started, and is full of unused nonoids from the
  start. The guard is its size: 16 MB is 204,600 nonoids.
- One loop, the kernel, runs tick after tick. In a tick every nonoid in use does its one step. A new one
  spawns its children into unused nonoids, or measures itself when the memory has no room for another
  whole level. A waiting one takes in what its children had by the end of the tick before, and settles
  when it can. No nonoid reads what another wrote in the same tick, so the order inside a tick does not
  matter: the ticks are a clock.
- Nothing is chosen for looking at. Every legal move is spawned, so the reply really played is always
  one that was looked at.
- A nonoid is one 9-way sprawl: 27 cells in 3 planes of 9, a cell a child. Plane 0 is the child's trit,
  plane 1 its state (none, waited for, taken in), plane 2 why a cell is empty or unused.
- A move code is four 9-way digits (piece / 9, piece % 9, direction, extent), so one move is four sprawls
  deep, and the next positions hang under the extent. A nonoid's trit is the best of its cells; a
  position is seen from the other side, so its trit is turned over on the way up. A nonoid settles as
  soon as one cell wins.
- So the data goes down as a wave of spawns until the memory is full, and comes back up as a wave of
  trits: 16 ticks from the start position, 3 moves deep.

The clock: the method counts steps (the work one thread does) and ticks (what a parallel machine takes),
and for a machine running every nonoid every tick in warps of 32, how many warp ticks had work in them
and how many ran idle. From the start position with 16 MB: 16 ticks, 42,988 steps, 20,545 nonoids
stepping at once at most; of 6,394 warps over 16 ticks, 2,720 warp ticks had work and 99,584 ran idle.

Reposition: when a move is asked for and the position is one the memory already holds one or two moves
below its root, the nonoids under it are carried to the front of the memory and become the new tree; the
rest are unused again and only what is new is spawned. Tested over 6 moves against a cold start: the
same choice each time. What it saves is small here: one move down keeps about 1 nonoid in 30, two moves
down about 1 in 1,000, because with every move spawned the deepest level is nearly all of the tree and
that level is always new. A move code names its piece by slot, so nothing is carried to a position that
was set afresh from text (the match tool does that after every move; the page does not).

Equal trits at the root are parted by the quick value of the move. The wave is not stopped by a time.

Results at 16 MB, 8 games a pair:

| Pair | Result | Nodes a move |
|---|---|---|
| full tree against nonoid wave | 0 - 6, 2 drawn | 24,949 against 735,494 |
| nonoid collapse against nonoid wave | 1 - 1, 6 drawn | 3,613 against 1,135,240 |
| alpha-beta against nonoid wave | 7 - 0, 1 drawn | 46,745 against 1,357,980 |

Its predictions, over those games: the reply was one looked at in 745 of 745; the position then stood
where the wave said or better in 731, worse in 14. The collapse in the same games: worse in 43 of 259.

### The learned weight: JNeuralNetwork

`js/jneuralnetwork.js` is JNeuralNetwork with its Infinitesimal, as supplied, with one change marked in
the file: its test run at the end only happens where `api` exists, so the file can be loaded here.
`js/plugins/jchesslearned.js` uses it to give every move a weight learned from games.

A move is described from the board, with no searching, by five properties: the piece, the capture nonoid
cell (0 to 26), whether it gives check, how far up the board it lands (4 zones), and whether it leaves the
first two ranks. Together they are its pattern, written `knight|0|0|1|1`.

`tools/learn` plays alpha-beta against itself and counts, for each pattern, how often a move of that
pattern was there to be played and how often it was the one played. The counts are in
`js/plugins/jchesslearneddata.js` (448 patterns from 4,641 positions, 129,273 moves). When first needed
they are trained into one JNeuralNetwork, a record a move, so every count is a weight of infinitesimal
nudges; that takes about 0.8 s once.

The weight of a move is chosen out of seen for its pattern, steadied toward the average for patterns seen
few times: (chosen + average x 20) / (seen + 20). A pattern never seen is given to the network's `query`,
which answers with the nearest pattern it has; that one's counts are used at half strength.

Three methods use it:

| Name | What it does |
|---|---|
| `learned` | plays the heaviest move; nothing is looked ahead |
| `collapse-learned` | the collapse with the 9 at each level picked by weight in place of by value |
| `wave-learned` | the wave with equal trits at the root parted by weight: each move's worth is an Infinitesimal, the trit its base and the weight its nudges, so the weight parts equal trits and can never outweigh one |

The collapse and the wave take the weigher as an optional second argument; without it they are as before.

Learning from the games played. The plugin also registers a watcher (see Watchers), which is told of
every move of every game on the page, whoever plays it: a person, any method, both sides of Engine plays
both, every game of a match, and the learned methods' own games. It need not be one of the players. Each
position watched is trained into the same JNeuralNetwork by its `train()`, a record for each legal move,
so the weights are nudged as they would have been had the game been among the training games, and the
learned methods use the weights as they then stand. Its controls are on the page:

- learns: off; from the winner (both sides in a draw), learned when the game ends; or from every move as
  it is made. From the winner is how it starts.
- Save: the counts as they now stand, as a `jchesslearneddata.js` to download. Put in `js/plugins/` it
  becomes what the project is supplied with.
- Load: such a file read back in, replacing what is there.
- As supplied: forgets what was learned here and goes back to the supplied file.
- the line after them: patterns, moves, and how many positions and games were learned here.

What is learned is also kept by the browser, so it is there when the page is next opened. Learning from
every move includes moves that lost, and a method learning from its own moves that way strengthens
whatever it already does; from the winner avoids both. A move taken back stays learned in the every-move
way.

Results at fixed depth (12 games a pair; pairs with the wave 8, wave against wave 4):

| Pair | Won by first | Drawn | Won by second |
|---|---|---|---|
| full tree, learned | 9 | 3 | 0 |
| collapse, learned | 7 | 2 | 3 |
| collapse, collapse-learned | 7 | 5 | 0 |
| full tree, collapse-learned | 7 | 5 | 0 |
| alpha-beta, collapse-learned | 11 | 1 | 0 |
| wave, wave-learned | 1 | 2 | 1 |
| alpha-beta, wave-learned | 8 | 0 | 0 |

The learned player looks no moves ahead and uses 21 nodes a move; it still took 3 games of 12 from the
collapse. Used inside the other methods it did not help: the collapse picked by weight plays worse than
the collapse picked by value, though the reply really played was among its 9 more often (63% against 54%
in the same games), and the wave parted by weight is level with the wave. The five properties are too
coarse: from the start position all four knight moves have the same pattern and so the same weight.

### The mate solver

`js/plugins/jchessmate.js`, on the list as `mate`. "Is there a forced mate in N" is to chess what a grid
is to the sudoku solver in JMaths: one definite answer, found by a depth-first search with backtracking,
and "there is none" ends as cleanly. For the side to move it looks for a mate in 1, then 2, trying every
move of both sides, then a mate in 3 and 4 where each of its own moves gives check (every reply is still
tried). A mate found is played with the line as its proof. With none in reach the move is handed to
alpha-beta, so it can play whole games.

Against alpha-beta at the same depth, 12 games: 4 won, 4 drawn, 4 lost. It changes nothing measurable at
this level: alpha-beta already sees the mates within its depth, and longer ones by checks seldom came up.

### Watchers

A watcher is told about every game on the page and may learn from it; it is not a player. A plugin
registers one with `jchessWatcherRegister()`, giving `strName`, `strTitle` and any of:

| Member | When |
|---|---|
| `start()` | a game begins, or the position was set afresh |
| `move(objChess, intCode, objInfo)` | a move is about to be made; the engine is at the position before it; `objInfo` is `{ intSide, strMethod }`, the method's name or `person` |
| `back(intMoves)` | that many moves were taken back |
| `end(strResult)` | the game ended: `white`, `black` or `draw` |
| `arrModes`, `mode(strName)` | ways it can be set, shown as a select; `mode()` gives the one set |
| `status()` | a line of text shown on the page |
| `save()` | `{ strName, strText }`, a file for the person to keep |
| `load(strText)` | such a file given back; true when taken |
| `reset()` | back to how it was supplied |

The page makes each watcher's controls from what it has.

### Writing a plugin

A plugin is one script, loaded after `jchessmethods.js`, that calls `jchessMethodRegister()`:

```js
function MyMethod(objChess_a)
{
	var m_intMove = -1;

	this.start = function(objOptions_a) { m_intMove = objChess_a.moves()[0]; return this; };
	this.step = function(numMilliseconds_a) { return true; };          // true when done
	this.result = function() { return { intMove: m_intMove, intScore: 0, intNodes: 1 }; };
}

jchessMethodRegister({
	strName: 'mine',                       // unique; the same name again replaces it
	strTitle: 'my method',                 // shown in the page's selects
	strNote: 'One line about it.',         // optional
	create: function(objChess_a) { return new MyMethod(objChess_a); }
});
```

- `start(objOptions)` gets the page's options: `intPlies`, `numMegabytes`, `blnCut`, `blnShuffle`,
  `strReader`, `intPly`. Take what applies. The match tool can also give `numTime`, milliseconds of work
  for the move: a method that takes it goes on until that time is used in place of stopping at a depth.
- `step(milliseconds)` carries on for about that long and returns true when done, so the page can draw
  between slices. It must leave the position as it found it.
- `result()` gives the move as a code, its value for the side moving, and the nodes looked at; `intReach`,
  how far it got, is optional and shown by the match tool when a time is given.
- Optional, for the page: `lines()` (new log lines since last asked), `html()` (its numbers, bottom
  left), `draw(objContext, intWidth, intHeight)` (its picture, top right).

A plugin uses the engine's public members. For a search of its own the fast ones are:

| Member | Does |
|---|---|
| `pseudo(arrOut)` | the moves of the side to move into an `Int16Array(256)`, king safety not looked at; returns the count |
| `push(code)` / `pop()` | make a move from `pseudo()` unchecked / take it back |
| `safe()` | after a `push()`: is the side that moved not left in check |
| `check()` | is the side to move in check |
| `value()` | the static value for the side to move |
| `gain(code)` | what a move would take, without making it (0 for a quiet move) |
| `moves()` `moveText(code)` `scoreAt(address, plies)` `movesAt(address)` | the checked list, text, and the tree search from an address |

### Matches

On the page: choose "white by" and "black by", then Engine plays both for one game, or Match for the
number of games in the games box (12 unless changed, 1 to 1000), each opening played twice with the
colours changed over. The first 6 openings are listed ones; past 12 games the openings are made from the
start by 4 moves picked by a seeded generator, so they are the same every time. The methods have no randomness,
so the openings are what make the games differ. A game is drawn by stalemate, by the same position three
times, or at 400 plies (the page's rules; the engine itself knows no draw but stalemate).

Without the page: `tools/matchtest`. Its result, 12 games a pair, full tree at 3 plies, alpha-beta at 4
with captures played out, the predictor as it comes:

| Pair | Result | Nodes a move |
|---|---|---|
| full tree against nonoid predictor | 0 - 4, 8 drawn | 27,044 against 739,229 |
| full tree against alpha-beta | 0 - 11, 1 drawn | 23,161 against 23,870 |
| nonoid predictor against alpha-beta | 0 - 10, 2 drawn | 701,866 against 32,228 |
| full tree against nonoid collapse | 1 - 2, 9 drawn | 25,742 against 2,425 |
| nonoid predictor against nonoid collapse | 2 - 0, 10 drawn | 687,620 against 3,311 |
| alpha-beta against nonoid collapse | 9 - 0, 3 drawn | 41,242 against 3,785 |

Alpha-beta beats both, and beats the predictor on a twentieth of the nodes. The predictor beats the full
tree but spends about 27 times the nodes doing it. The collapse is level with the full tree on a tenth
of the nodes, and loses 0 - 2 to the predictor on a two-hundredth of them. Games won is not what the two
nonoid methods are for; what they give that the others do not is the cause of each value.

The same again with every method given 50 ms of work a move in place of a fixed depth
(`node tools/matchtest/matchtest-node.js 12 "" 50`). Each goes on until the time is used: the full tree and
alpha-beta a ply deeper each time, the predictor a ply more under each cell, the collapse a round more.
Reach is how far each got on average. Being timed, these differ a little from run to run and machine to
machine.

| Pair | Fixed depth | 50 ms a move | Reach at 50 ms |
|---|---|---|---|
| full tree against nonoid predictor | 0 - 4, 8 drawn | 3 - 2, 7 drawn | 3.2 plies against 1.1 under each cell |
| full tree against alpha-beta | 0 - 11, 1 drawn | 0 - 11, 1 drawn | 3.2 plies against 4.2 |
| nonoid predictor against alpha-beta | 0 - 10, 2 drawn | 0 - 9, 3 drawn | 1.1 under each cell against 4.3 plies |
| full tree against nonoid collapse | 1 - 2, 9 drawn | 0 - 1, 11 drawn | 3.3 plies against 5.4 moves deep |
| nonoid predictor against nonoid collapse | 2 - 0, 10 drawn | 3 - 0, 9 drawn | 1.1 under each cell against 4.4 moves deep |
| alpha-beta against nonoid collapse | 9 - 0, 3 drawn | 8 - 0, 4 drawn | 4.0 plies against 4.5 moves deep |

The order is the same. One result changed: the predictor no longer beats the full tree, because in 50 ms
it only finishes the cuboid with 1 ply under each cell where at fixed depth it had 2. The collapse got
about half its moves to a second round (6 moves deep) and did no better for it.

## The search held open

`search()` runs to the end. The page needs to follow it, so the same search can be carried on in slices:

| Member | Does |
|---|---|
| `searchStart(options)` | a search object; nothing is run |
| `searchStep(search, milliseconds)` | carries it on for about that long (to the end when left out); true when done. One unit of work is one level grown, or one node of the last held level scored, or the flow up |
| `searchPeek(search, child)` | the search as it stands, without disturbing it: the root's moves with their values so far and how much of each subtree is scored, and the replies to one of them when two levels are held. A node not scored yet steps aside in the fold, like a ghost |
| `searchAddress(search)` | the address of the node scored most recently |
| `boardAt(address)` `lineText(address)` `movesAt(address)` | the board at an address, its moves as text, and the legal moves there |
| `judge(code)` | the capture nonoid read for a move: its cell and verdict |
| `check()` `piece(n)` `hits` | is the side to move in check; one piece slot; how often each nonoid cell was read by the last search with the cut on |

## The page

`game.htm` loads `js/jchess.js`, `js/poc4.js`, `js/jchesscause.js`, `js/jchessmethods.js`, the plugins
and `js/jchessgame.js`, and makes one `JChessGame('jchessgame')` on the
root element. The class builds its own markup inside the root, finds its elements by `ge` classes under
the root, and several instances can run on one page. The screen is four quarters:

- Top left: the board (click a piece, then a square), the controls, the node at work (the position at
  the address the search scored last, with the address as base-9 digits) and the capture nonoid as its
  three planes with the moves here counted into its cells (after a search with the cut on, the counts
  are the cells the search read).
- Top right, full tree: the move slots. The whole ply as 81 x 81 = 6561 slots, then the 16 blocks that can be real
  enlarged, for the side searching and for the replies to its best move so far (or the move under the
  pointer). Ghosts are dark; real slots go from grey (not scored) through red to green as their subtrees
  fill.
- Top right, nonoid predictor: the cuboid as its 9 x planes filling in (red loses, grey even, green wins,
  dark ghost), the plane chosen with the reply expected and the follow-up framed, the order face with the
  pairs whose order matters framed, and the cause strength of each axis as a bar. The pointer over a cell
  gives its line of play and score.
- Top right, a plugin: the plugin's own picture (alpha-beta draws the root's moves as bars, cut ones grey;
  the collapse draws the 9 planes with each cell unknown, measured or never needed, and the cause framed).
- Bottom left: the 32 piece slots with their statuses (a status write flashes), the levels of the search
  (slots against nodes held, bytes, the level the guard refused, progress), and the value of the game
  after each search.
- Bottom right: the log. Every move with its piece slot, direction, extent, code and digits, its status
  writes and its verdict; every search with its plan, each level as it is counted and made, the guard,
  the progress and the flow up.

In predictor mode the bottom left shows each plane's cells (real, wins, even, loses, worst case,
outlook), the predictions on the stack and how many replies were the one expected; the log has the
candidates, each plane as it fills, the cause strengths, the order pairs, the line chosen and the check
of each reply against the prediction.

Controls: New, Take back, Swap sides, Engine plays both, Match, games (how many a match is), white by and black by (the method each
side moves by), reader (careful or expect, for the predictor), plies (1 to 6), guard in megabytes, pace
(slow, watch, full speed: how much of each moment the search gets, so it can be watched), verdict cut,
shuffle order. `g_objJChessGame.fen('...')` in the console sets a position.

## Results (this machine, node 22)

- perft: six positions to depth 4 or 5, all exact; about 10 million positions a second.
- search, 4 plies, full width: about 4 million nodes in under a second.
- the verdict cut roughly halves the nodes at 4 plies; in the test positions it kept the same move, and
  the score moved in one of the three.
- self-play at 3 plies ran 112 plies to mate without a fault.

## Not done

- The full tree has no alpha-beta, by design: every child is looked at. Alpha-beta is its own method.
- The engine has no draw by repetition or 50 move rule (the page and the match tool call a draw on the
  third repetition), and no check for mate at the last ply of a search.
- The evaluation is material and a little for the centre, nothing more.
- The tree search itself still uses no nonoid beyond the capture table; the nonoids are in the predictor.
- The predictor's cuboid is three plies of 9. "9 creating 9 each" goes no deeper yet: a fourth level would
  be 9 cuboids, one under each candidate.
- No chaining instruction (a max/min matrix product) in the library yet.
- The trits are against the static value of the position now, so in the middle of an exchange many cells
  read as won or lost.
- plies, guard, verdict cut and shuffle apply to the full tree only.
- `scoreAt` and the shuffle show the nodes are independent; nothing here runs them in parallel.
- The page has no move list to click back through, no clocks, and no drag and drop.

## Files

- `game.htm` - the entry point
- `js/jchess.js` - JChess and `g_objJChessStatus`; stands alone
- `js/poc4.js` - the cuboid library (the Cuboid CPU proof of concept, extended)
- `js/jchesscause.js` - JChessCause, the nonoid predictor; needs `jchess.js` and `poc4.js`
- `js/jchessmethods.js` - the list of methods, `jchessMethodRegister()`, and the adapters for the two built in
- `js/plugins/jchessalphabeta.js` - the alpha-beta plugin
- `js/plugins/jchesscollapse.js` - the nonoid collapse plugin
- `js/plugins/jchessfaces.js` - the nonoid faces plugin: 8 variants
- `js/plugins/jchesswave.js` - the nonoid wave plugin: the parallel design pretended
- `js/jneuralnetwork.js` - JNeuralNetwork and Infinitesimal, as supplied, one marked change
- `js/plugins/jchesslearned.js` - the learned weight: the player, and the collapse and wave using it
- `js/plugins/jchesslearneddata.js` - the counts it learned, made by tools/learn
- `js/plugins/jchessmate.js` - the mate solver plugin
- `js/jchessgame.js` - JChessGame, the page; needs all of the above
- `css/jchessgame.css` - the page's styles, every selector under the root id and a `gs` class
- `tools/jchesstest/` - the engine's regression test (see its README)
- `tools/causetest/` - the predictor's and the library extensions' test (see its README)
- `tools/matchtest/` - the method list's and the alpha-beta plugin's test, and matches without the page (see its README)
- `tools/learn/` - makes the learned plugin's counts from alpha-beta's games (see its README)
- `tools/guitest/` - the page's browser test (see its README)
