# jchesstest

The regression test for `jchess.js`. 36 checks; it prints one line per check and a total.

## What it checks

- perft: the exact number of positions n moves from six known positions (the start to depth 5; castling,
  pins, en passant and promotions to depth 4 or 5)
- a position read back with `fen()` is the position set; make then unmake restores it
- the search gives the same move and score in any scoring order and with the tree split at any level
- `scoreAt(address)` folded by hand gives the search result
- `plan`, `guard` and the memory limit of `search`
- mate in 1, mate in 2, stalemate, being mated
- promotion and en passant as status writes
- a table change (bishops that also jump like knights) keeps the move counts exact
- the verdict cut against the full search, with node counts and times

## Files

- `jchesstest.js` - the test, a plain script: `jchessTest(fnPrint)` returns true when every check passed
- `jchesstest.htm` - runs it in a browser
- `jchesstest-node.js` - runs it under node

## Build

Nothing to build.

## Run

In a browser: open `jchesstest.htm` (it loads `../../js/jchess.js`). The page shows the lines when the run
ends, after about 6 seconds.

Under node, from anywhere:

```
node tools/jchesstest/jchesstest-node.js
```

The exit code is 0 when every check passed.
