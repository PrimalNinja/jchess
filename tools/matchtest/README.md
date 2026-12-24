# matchtest

The test for the method list (`js/jchessmethods.js`), the alpha-beta plugin
(`js/plugins/jchessalphabeta.js`) and the nonoid collapse plugin (`js/plugins/jchesscollapse.js`), and matches between the methods without the page.

## What it checks

- the four methods are on the list; a plugin can be registered, found and replaced
- alpha-beta with the captures not played out comes to the full tree's value at 1 to 4 plies on 6
  positions, leaves the position as it was, and reports both node counts
- carried on in slices it gives the same move; scholar's mate is found and the search stops at the mate
- the collapse gives a legal move and leaves the position as it was; measures fewer cells than there are,
  with every other cell marked never needed; gives the same move a unit at a time; settles scholar's mate
  with no cell measured; finds a back rank mate; and over 40 plies of its own play checks 38 predictions
- the faces: read the collapse's way they choose as the collapse does over 30 plies, all 8 variants are on
  the list, and every variant finds a back rank mate
- the wave: finds both mates; from the start its steps are the sum of its ticks' widths and the position
  is left as it was; over 6 moves on one board the nonoids under the move played are carried over each
  time and the choice is the same as from a cold start
- the learned weight: every count trained into the JNeuralNetwork reads back from its weights as given; a
  never seen pattern is answered with one the network has; as an infinitesimal a higher trit outranks any
  weight; the three methods using it give legal moves
- the watcher: learning from the winner nothing is learned until the game ends and then only the winner's
  moves; learning from every move a move is learned as made; what was learned saves to text, reads back,
  and other text is refused
- the mate solver: a mate in 1 and a mate in 3 by checks are found; with none in reach the move is alpha-beta's
- each pair of methods plays a number of games from 6 openings, each opening twice with the colours
  changed over (reported with the nodes a move each spent, not judged: the check is that every game
  ended). Full tree at 3 plies, alpha-beta at 4 plies with captures played out, the predictor and the
  collapse as they come. A game is drawn by stalemate, the same position three times, or 200 plies.

## Files

- `matchtest.js` - the test, a plain script: `matchTest(fnPrint, intGames)` returns true when every check passed
- `matchtest-node.js` - runs it under node

## Build

Nothing to build.

## Run

```
node tools/matchtest/matchtest-node.js [games] [method] [milliseconds]
```

Games is for each pair and defaults to 12, which takes about 6 minutes; a method's name (tree, cause,
alphabeta, collapse) after it plays only the pairs with that method in them; 0 leaves the matches out and
takes a few seconds.

Method can also be two names joined by + for that pair alone (any two on the list, the variants included:
collapse+faces-pieces16-weight), or "" for all. After a pair, each method that checks its predictions has
its count printed.

Milliseconds gives every method that much work a move in place of its fixed depth; each goes on until the
time is used and the table also shows how far each got on average (reach). Timed results differ a little
from run to run. Two pairs can be run at once on a two core machine. The exit code is 0 when every check passed.
