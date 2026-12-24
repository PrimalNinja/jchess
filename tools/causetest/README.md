# causetest

The test for the nonoid predictor (`js/jchesscause.js`) and for what was added to the cuboid library
(`js/poc4.js`). 20 checks; it prints one line per check and a total.

## What it checks

- the library's extensions: PLANE on each axis, SWAP of two axes, CNOT, CXOR, CSUB, CAND, COR, CCON,
  MTRN, MAND, MOR, MXOR, MNOT, MCON, and the stack words dup, over, swap, drop, apply
- the predictor at the start position: 9 candidates, each creating 9 replies, each creating 9 follow-ups,
  729 real cells, each x plane a nonoid of 81
- carried on in slices it gives the same cuboid, move and node count as run to the end; the position is
  left as it was; predictions go on the stack and forget() drops them
- mate in 1 and scholar's mate are chosen; an attacked pawn is not left to be lost; a position with no
  move gives no choice
- the cause strengths and the order face are produced
- games against the tree search at 3 plies, each reader, both colours, from 6 openings (reported, not
  judged: the check is that every game ended or was stopped at 160 plies)

## Files

- `causetest.js` - the test, a plain script: `causeTest(fnPrint, intGames)` returns true when every check passed
- `causetest-node.js` - runs it under node

## Build

Nothing to build.

## Run

```
node tools/causetest/causetest-node.js [games]
```

Games defaults to 12 for each reader, which takes about 5 minutes; 0 leaves the games out and takes under
a second. The exit code is 0 when every check passed.
