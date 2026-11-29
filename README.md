[![make.fun bounty](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/kahao84/rubiks-cube-solver-01-run-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/kahao84/rubiks-cube-solver-01-run-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

# Rubik's Cube solver

A Kociemba two-phase solver written from scratch in `main.ts` (Node, standard
library only). Runtime BFS builds the pruning tables once: corner orientation,
edge orientation and E-slice positions for phase 1, and corner/edge/slice
permutations plus joint coordinate tables for phase 2. Phase 1 IDA* collects
candidates at the minimal depth and depth + 1; each phase-2 IDA*, restricted to
U, D and the half turns of R, L, F, B, runs under a per-candidate node cap with
a transposition table, and the shortest verified total is kept. Every solution
is replayed on the cubie model before it is written to
`$MAKEFUN_OUTPUT_DIR/<id>/solution.txt`.

Run locally:

```sh
TEST=1 node main.ts            # model self-test
TEST_SOLVE=1 node main.ts      # grade the practice set
mkdir -p out && MAKEFUN_INPUT_DIR=/input MAKEFUN_OUTPUT_DIR=out node main.ts
```
