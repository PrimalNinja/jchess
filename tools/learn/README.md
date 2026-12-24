# learn

Makes the counts the learned plugin (`js/plugins/jchesslearned.js`) weighs moves by.

## What it does

Alpha-beta (4 plies, captures played out) plays itself. Each game starts with 6 moves picked at random,
seeded so a run can be repeated, to make the games differ. From then on, at every position, each legal
move's pattern is counted as seen, and the pattern of the move alpha-beta played as chosen. A game stops at
its end or at 90 plies.

The result is written to `js/plugins/jchesslearneddata.js` as rows of [pattern, chosen, seen], most seen
first. A pattern is piece|capture nonoid cell|check|zone|leaves the first two ranks; the plugin's
`JChessWeigher.key()` makes it, so the tool and the plugin cannot disagree about it.

## Files

- `learn.js` - the tool, a plain script: `jchessLearn(fnPrint, intGames, intSeed)` returns the rows
- `learn-node.js` - runs it under node and writes the data file

## Build

Nothing to build.

## Run

```
node tools/learn/learn-node.js [games] [seed]
```

Defaults: 60 games, seed 1, which takes about 4 minutes and gave the file supplied (4,641 positions, 448
patterns). It replaces `js/plugins/jchesslearneddata.js`.
