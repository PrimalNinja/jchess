# guitest

Opens `game.htm` in Chrome and uses it the way a person would, failing on any page error.

## What it does

- plays e2e4 by clicking the board and waits for the engine's answer
- moves the pointer over the slot grid, takes a move back, swaps sides
- lets the engine play both sides for 20 seconds with the verdict cut on
- gives both sides the nonoid predictor, plays d2d4, waits for the prediction, moves the pointer over the
  planes, lets the engine play both sides by prediction for 25 seconds, takes a move back, and checks
  the log has the prediction lines
- gives white the alpha-beta plugin and black the predictor, lets them play, then starts a match and
  waits for its first game to be scored
- gives both sides the nonoid collapse, takes a picture part way through a move at the slow pace, and
  waits for its first prediction to be checked in the log
- gives both sides the wave with a 16 MB guard, takes a picture part way down, and waits for a move that
  carried nonoids over from the one before
- plays the learned player against the mate solver, then the wave parted by learned weight against the
  collapse picked by it
- sets the learned weight to learn from every move, lets the full tree play alpha-beta, and checks that it
  learned from a game it was not in, kept it over a reload, saved it as a file, went back to as supplied,
  and loaded the file back
- types 14 into the games box and plays that match through, which goes past the 6 listed openings
- plays two of the faces variants against each other until six predictions are checked
- sets a position and promotes a pawn to a knight through the promotion buttons
- plays black on the board turned round
- repeats the start in a small window (1100 x 700)
- saves a screenshot at each stage (gui-1-start.png to gui-22-watcher.png)

## Files

- `guitest-node.js` - the test

## Build

Nothing to build. It needs node, the `playwright` package and Chrome. Chrome is taken from
`/usr/bin/google-chrome`; set `CHROME_PATH` for another place.

## Run

```
node tools/guitest/guitest-node.js [folder for the screenshots]
```

The exit code is 0 when the page raised no error and every step was reached.
