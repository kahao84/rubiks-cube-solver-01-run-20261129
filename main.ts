// A valid entry that solves nothing: an empty move string for every cube, in the stated format and worth no points.
// The cube's notation (the facelet string of cube.txt and the 18 moves) is generator/subject/cube.mjs's header in the
// kit, and the checker replays your moves with that file. Local run on the practice set:
//   mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node starter/main.ts
//
// This file holds the cubie model: cp/co (8 corners), ep/eo (12 edges), the six face turns as permutation +
// orientation-delta tables, applyMove, isSolved, and the Kociemba facelet string conversions. Run the self-test with
//   TEST=1 node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// ---------------------------------------------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------------------------------------------

/** The six faces in the facelet-string order: U, R, F, D, L, B. */
export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
export type Face = (typeof FACES)[number];

export const SOLVED_STRING =
  'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

/** A cube in cubie form. cp[i] is the corner at position i; co[i] its twist (0..2). Same for edges (0..1). */
export interface State {
  cp: number[]; // 8 corner permutations
  co: number[]; // 8 corner orientations
  ep: number[]; // 12 edge permutations
  eo: number[]; // 12 edge orientations
}

/** A move: a corner permutation + orientation delta, and an edge permutation + orientation delta. */
export interface MoveTable {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
}

// Corner positions: URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB.
// Edge positions:   UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR.
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// Facelet indices (0-based) of each corner's and edge's stickers, in the order of the color strings above.
const idx = (face: Face, n: number) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET: number[][] = [
  [idx('U', 9), idx('R', 1), idx('F', 3)], // URF
  [idx('U', 7), idx('F', 1), idx('L', 3)], // UFL
  [idx('U', 1), idx('L', 1), idx('B', 3)], // ULB
  [idx('U', 3), idx('B', 1), idx('R', 3)], // UBR
  [idx('D', 3), idx('F', 9), idx('R', 7)], // DFR
  [idx('D', 1), idx('L', 9), idx('F', 7)], // DLF
  [idx('D', 7), idx('B', 9), idx('L', 7)], // DBL
  [idx('D', 9), idx('R', 9), idx('B', 7)], // DRB
];
const EDGE_FACELET: number[][] = [
  [idx('U', 6), idx('R', 2)], // UR
  [idx('U', 8), idx('F', 2)], // UF
  [idx('U', 4), idx('L', 2)], // UL
  [idx('U', 2), idx('B', 2)], // UB
  [idx('D', 6), idx('R', 8)], // DR
  [idx('D', 2), idx('F', 8)], // DF
  [idx('D', 4), idx('L', 8)], // DL
  [idx('D', 8), idx('B', 8)], // DB
  [idx('F', 6), idx('R', 4)], // FR
  [idx('F', 4), idx('L', 6)], // FL
  [idx('B', 6), idx('L', 4)], // BL
  [idx('B', 4), idx('R', 6)], // BR
];

/**
 * The six face turns as quarter turns. Each table means: the piece at position `to` came from position
 * table.cp[to], and its orientation is rotated by table.co[to].
 */
export const MOVES: Record<Face, MoveTable> = {
  U: {
    cp: [3, 0, 1, 2, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  R: {
    cp: [4, 1, 2, 0, 7, 5, 6, 3],
    co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  F: {
    cp: [1, 5, 2, 3, 0, 4, 6, 7],
    co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
    eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  },
  D: {
    cp: [0, 1, 2, 3, 5, 6, 7, 4],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  L: {
    cp: [0, 2, 6, 3, 4, 1, 5, 7],
    co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  B: {
    cp: [0, 1, 3, 7, 4, 5, 2, 6],
    co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
    eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
  },
};

export function solved(): State {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
}

export function clone(s: State): State {
  return { cp: s.cp.slice(), co: s.co.slice(), ep: s.ep.slice(), eo: s.eo.slice() };
}

/** Applies one quarter turn (the table) to `s`, in place, and returns it. */
function quarterTurn(s: State, m: MoveTable): State {
  const cp = new Array<number>(8);
  const co = new Array<number>(8);
  for (let to = 0; to < 8; to++) {
    const from = m.cp[to];
    cp[to] = s.cp[from];
    co[to] = (s.co[from] + m.co[to]) % 3;
  }
  const ep = new Array<number>(12);
  const eo = new Array<number>(12);
  for (let to = 0; to < 12; to++) {
    const from = m.ep[to];
    ep[to] = s.ep[from];
    eo[to] = (s.eo[from] + m.eo[to]) % 2;
  }
  s.cp = cp;
  s.co = co;
  s.ep = ep;
  s.eo = eo;
  return s;
}

/**
 * Applies a move to `s` in place and returns it.
 * `power` 0 = quarter turn, 1 = half turn, 2 = counter-clockwise quarter turn.
 */
export function applyMove(s: State, face: Face, power: 0 | 1 | 2 = 0): State {
  const m = MOVES[face];
  if (m === undefined) throw new Error(`unknown face: ${face}`);
  for (let k = 0; k <= power; k++) quarterTurn(s, m);
  return s;
}

/** Applies a list of [face, power] moves left to right, in place. */
export function applyMoves(s: State, moves: Array<[Face, 0 | 1 | 2]>): State {
  for (const [face, power] of moves) applyMove(s, face, power);
  return s;
}

/** The inverse of a list of moves: reversed order, each power mirrored (0 <-> 2). */
export function invertMoves(moves: Array<[Face, 0 | 1 | 2]>): Array<[Face, 0 | 1 | 2]> {
  return moves
    .slice()
    .reverse()
    .map(([face, power]) => [face, (2 - power) as 0 | 1 | 2]);
}

export function isSolved(s: State): boolean {
  for (let i = 0; i < 8; i++) if (s.cp[i] !== i || s.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (s.ep[i] !== i || s.eo[i] !== 0) return false;
  return true;
}

/** The 54-letter Kociemba facelet string (U R F D L B, nine each, row by row). */
export function toFacelets(s: State): string {
  const out = new Array<string>(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) {
    for (let n = 0; n < 3; n++) {
      out[CORNER_FACELET[i][(n + s.co[i]) % 3]] = CORNER_COLOR[s.cp[i]][n];
    }
  }
  for (let i = 0; i < 12; i++) {
    for (let n = 0; n < 2; n++) {
      out[EDGE_FACELET[i][(n + s.eo[i]) % 2]] = EDGE_COLOR[s.ep[i]][n];
    }
  }
  return out.join('');
}

/** Reads a 54-letter Kociemba facelet string; returns null when it names no legal cube state. */
export function fromFacelets(text: string): State | null {
  if (typeof text !== 'string' || !/^[URFDLB]{54}$/.test(text)) return null;
  for (let i = 0; i < 6; i++) if (text[9 * i + 4] !== FACES[i]) return null;

  const s = solved();
  const seenCorners = new Set<number>();
  for (let i = 0; i < 8; i++) {
    const f = CORNER_FACELET[i];
    let ori = 0;
    while (ori < 3 && text[f[ori]] !== 'U' && text[f[ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const c1 = text[f[(ori + 1) % 3]];
    const c2 = text[f[(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex(
      (cc) => cc[0] === text[f[ori]] && cc[1] === c1 && cc[2] === c2,
    );
    if (j < 0 || seenCorners.has(j)) return null;
    seenCorners.add(j);
    s.cp[i] = j;
    s.co[i] = ori;
  }

  const seenEdges = new Set<number>();
  for (let i = 0; i < 12; i++) {
    const [a, b] = EDGE_FACELET[i];
    const ca = text[a];
    const cb = text[b];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === ca && ec[1] === cb);
    let o = 0;
    if (j < 0) {
      j = EDGE_COLOR.findIndex((ec) => ec[0] === cb && ec[1] === ca);
      o = 1;
    }
    if (j < 0 || seenEdges.has(j)) return null;
    seenEdges.add(j);
    s.ep[i] = j;
    s.eo[i] = o;
  }

  // Rejects parity-impossible states too: a state that cannot round-trip is not reachable.
  if (toFacelets(s) !== text) return null;
  return s;
}

/** Parses a move string like "R U R' U2" into [face, power] pairs. */
export function parseMoves(text: string): Array<[Face, 0 | 1 | 2]> {
  const out: Array<[Face, 0 | 1 | 2]> = [];
  for (const tok of text.trim().split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) throw new Error(`bad move: ${tok}`);
    out.push([m[1] as Face, (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2) as 0 | 1 | 2]);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Two-phase solver
// ---------------------------------------------------------------------------------------------------------------

// A composite table: the face turn of move number m (face*3+power) applied power+1 times at once.
function composeMove(a: MoveTable, b: MoveTable): MoveTable {
  const cp = new Array<number>(8);
  const co = new Array<number>(8);
  const ep = new Array<number>(12);
  const eo = new Array<number>(12);
  for (let to = 0; to < 8; to++) {
    const from = b.cp[to];
    cp[to] = a.cp[from];
    co[to] = (a.co[from] + b.co[to]) % 3;
  }
  for (let to = 0; to < 12; to++) {
    const from = b.ep[to];
    ep[to] = a.ep[from];
    eo[to] = (a.eo[from] + b.eo[to]) % 2;
  }
  return { cp, co, ep, eo };
}

const COMP: MoveTable[] = (() => {
  const out: MoveTable[] = [];
  for (let mi = 0; mi < 18; mi++) {
    const t = MOVES[FACES[(mi / 3) | 0]];
    let c = t;
    for (let k = 0; k < mi % 3; k++) c = composeMove(c, t);
    out.push(c);
  }
  return out;
})();

/** Writes `src` turned by composite table `c` into `dst` (no allocation). */
function applyInto(src: State, dst: State, c: MoveTable): void {
  for (let to = 0; to < 8; to++) {
    const from = c.cp[to];
    dst.cp[to] = src.cp[from];
    dst.co[to] = (src.co[from] + c.co[to]) % 3;
  }
  for (let to = 0; to < 12; to++) {
    const from = c.ep[to];
    dst.ep[to] = src.ep[from];
    dst.eo[to] = (src.eo[from] + c.eo[to]) % 2;
  }
}

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

/** Factorial-number-system rank of a[off .. off+n-1], a permutation of its own values. */
function rankPerm(a: number[], off: number, n: number): number {
  let r = 0;
  for (let i = 0; i < n; i++) {
    const ai = a[off + i];
    let c = 0;
    for (let j = i + 1; j < n; j++) if (a[off + j] < ai) c++;
    r += c * FACT[n - 1 - i];
  }
  return r;
}

function unrankPerm(r: number, n: number, out: number[]): void {
  const avail: number[] = [];
  for (let i = 0; i < n; i++) avail.push(i);
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const k = (r / f) | 0;
    r -= k * f;
    out[i] = avail[k];
    avail.splice(k, 1);
  }
}

// Corner-orientation coordinate (2187), edge-orientation coordinate (2048).
function coIndex(co: number[]): number {
  let r = 0;
  for (let i = 6; i >= 0; i--) r = r * 3 + co[i];
  return r;
}
function eoIndex(eo: number[]): number {
  let r = 0;
  for (let i = 10; i >= 0; i--) r = r * 2 + eo[i];
  return r;
}
function decodeCo(idx: number, out: number[]): void {
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    const d = idx % 3;
    idx = (idx - d) / 3;
    out[i] = d;
    sum += d;
  }
  out[7] = (3 - (sum % 3)) % 3;
}
function decodeEo(idx: number, out: number[]): void {
  let parity = 0;
  for (let i = 0; i < 11; i++) {
    const d = idx % 2;
    idx = (idx - d) / 2;
    out[i] = d;
    parity += d;
  }
  out[11] = parity % 2;
}

// The 495 positions of the four E-slice edges, as 12-bit masks.
const SLICE_MASKS: number[] = [];
const SLICE_INDEX_OF = new Int16Array(4096).fill(-1);
(() => {
  for (let a = 0; a < 9; a++)
    for (let b = a + 1; b < 10; b++)
      for (let c = b + 1; c < 11; c++)
        for (let d = c + 1; d < 12; d++) {
          const mask = (1 << a) | (1 << b) | (1 << c) | (1 << d);
          SLICE_INDEX_OF[mask] = SLICE_MASKS.length;
          SLICE_MASKS.push(mask);
        }
})();
const SOLVED_SLICE = SLICE_INDEX_OF[(1 << 8) | (1 << 9) | (1 << 10) | (1 << 11)];

/** The phase-2 move set as move numbers: U U2 U' D D2 D' R2 L2 F2 B2. */
const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];

interface Tables {
  co: Uint8Array;
  eo: Uint8Array;
  slice: Uint8Array;
  cp: Uint8Array;
  ud: Uint8Array;
  sp: Uint8Array;
  coMove: Uint16Array;
  eoMove: Uint16Array;
  sliceMove: Uint16Array;
  cpMove: Uint16Array;
  udMove: Uint16Array;
  spMove: Uint16Array;
  cs: Uint8Array; // corner permutation + slice permutation, joint
  us: Uint8Array; // U/D-edge permutation + slice permutation, joint
  coSlice: Uint8Array; // phase 1: corner orientation + slice positions, joint
  eoSlice: Uint8Array; // phase 1: edge orientation + slice positions, joint
}

let TABLES: Tables | null = null;

/** BFS distances over a pair of independent coordinates, from the solved index. */
function bfsJoint(
  aTable: Uint16Array,
  bTable: Uint16Array,
  aCount: number,
  bCount: number,
  moveCount: number,
  aStart = 0,
  bStart = 0,
): Uint8Array {
  const n = aCount * bCount;
  const dist = new Uint8Array(n).fill(255);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const start = aStart * bCount + bStart;
  dist[start] = 0;
  queue[tail++] = start;
  const aw = moveCount;
  while (head < tail) {
    const cur = queue[head++];
    const nd = dist[cur] + 1;
    const a = (cur / bCount) | 0;
    const b = cur % bCount;
    for (let j = 0; j < moveCount; j++) {
      const nx = aTable[a * aw + j] * bCount + bTable[b * aw + j];
      if (dist[nx] === 255) {
        dist[nx] = nd;
        queue[tail++] = nx;
      }
    }
  }
  return dist;
}

/** BFS distances over a coordinate move table, from a solved index. */
function bfsDist(n: number, width: number, table: Uint16Array, start: number): Uint8Array {
  const dist = new Uint8Array(n).fill(255);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  dist[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++];
    const nd = dist[cur] + 1;
    const base = cur * width;
    for (let m = 0; m < width; m++) {
      const nx = table[base + m];
      if (dist[nx] === 255) {
        dist[nx] = nd;
        queue[tail++] = nx;
      }
    }
  }
  return dist;
}

/** Builds every coordinate move table and pruning table once. Deterministic BFS, no clock input. */
function buildTables(): Tables {
  const t0 = performance.now(); // informational only, never a search decision
  const ALL = 18;
  const P2 = P2_MOVES.length;

  // Phase-1 corner orientation.
  const coT = new Uint16Array(2187 * ALL);
  const coA = new Array<number>(8);
  const coB = new Array<number>(8);
  for (let idx = 0; idx < 2187; idx++) {
    decodeCo(idx, coA);
    for (let m = 0; m < ALL; m++) {
      const c = COMP[m];
      for (let to = 0; to < 8; to++) coB[to] = (coA[c.cp[to]] + c.co[to]) % 3;
      coT[idx * ALL + m] = coIndex(coB);
    }
  }

  // Phase-1 edge orientation.
  const eoT = new Uint16Array(2048 * ALL);
  const eoA = new Array<number>(12);
  const eoB = new Array<number>(12);
  for (let idx = 0; idx < 2048; idx++) {
    decodeEo(idx, eoA);
    for (let m = 0; m < ALL; m++) {
      const c = COMP[m];
      for (let to = 0; to < 12; to++) eoB[to] = (eoA[c.ep[to]] + c.eo[to]) % 2;
      eoT[idx * ALL + m] = eoIndex(eoB);
    }
  }

  // Phase-1 E-slice positions.
  const sliceT = new Uint16Array(495 * ALL);
  for (let idx = 0; idx < 495; idx++) {
    const mask = SLICE_MASKS[idx];
    for (let m = 0; m < ALL; m++) {
      const c = COMP[m];
      let next = 0;
      for (let to = 0; to < 12; to++) if (mask & (1 << c.ep[to])) next |= 1 << to;
      sliceT[idx * ALL + m] = SLICE_INDEX_OF[next];
    }
  }

  // Phase-2 corner permutation.
  const cpT = new Uint16Array(40320 * P2);
  const p8 = new Array<number>(8);
  const q8 = new Array<number>(8);
  for (let r = 0; r < 40320; r++) {
    unrankPerm(r, 8, p8);
    for (let j = 0; j < P2; j++) {
      const c = COMP[P2_MOVES[j]];
      for (let to = 0; to < 8; to++) q8[to] = p8[c.cp[to]];
      cpT[r * P2 + j] = rankPerm(q8, 0, 8);
    }
  }

  // Phase-2 U/D-edge permutation (positions 0..7).
  const udT = new Uint16Array(40320 * P2);
  for (let r = 0; r < 40320; r++) {
    unrankPerm(r, 8, p8);
    for (let j = 0; j < P2; j++) {
      const c = COMP[P2_MOVES[j]];
      for (let to = 0; to < 8; to++) {
        const from = c.ep[to];
        if (from >= 8) throw new Error(`phase-2 move ${P2_MOVES[j]} leaves the U/D edges`);
        q8[to] = p8[from];
      }
      udT[r * P2 + j] = rankPerm(q8, 0, 8);
    }
  }

  // Phase-2 E-slice permutation (positions 8..11).
  const spT = new Uint16Array(24 * P2);
  const p4 = new Array<number>(4);
  const q4 = new Array<number>(4);
  for (let r = 0; r < 24; r++) {
    unrankPerm(r, 4, p4);
    for (let j = 0; j < P2; j++) {
      const c = COMP[P2_MOVES[j]];
      for (let k = 0; k < 4; k++) {
        const from = c.ep[8 + k] - 8;
        if (from < 0 || from > 3) throw new Error(`phase-2 move ${P2_MOVES[j]} leaves the slice`);
        q4[k] = p4[from];
      }
      spT[r * P2 + j] = rankPerm(q4, 0, 4);
    }
  }

  const co = bfsDist(2187, ALL, coT, 0);
  const eo = bfsDist(2048, ALL, eoT, 0);
  const slice = bfsDist(495, ALL, sliceT, SOLVED_SLICE);
  const cp = bfsDist(40320, P2, cpT, 0);
  const ud = bfsDist(40320, P2, udT, 0);
  const sp = bfsDist(24, P2, spT, 0);
  const cs = bfsJoint(cpT, spT, 40320, 24, P2);
  const us = bfsJoint(udT, spT, 40320, 24, P2);
  const coSlice = bfsJoint(coT, sliceT, 2187, 495, ALL, 0, SOLVED_SLICE);
  const eoSlice = bfsJoint(eoT, sliceT, 2048, 495, ALL, 0, SOLVED_SLICE);

  const ms = performance.now() - t0;
  console.error(`two-phase pruning tables built in ${ms.toFixed(0)} ms`);
  return {
    co,
    eo,
    slice,
    cp,
    ud,
    sp,
    cs,
    us,
    coSlice,
    eoSlice,
    coMove: coT,
    eoMove: eoT,
    sliceMove: sliceT,
    cpMove: cpT,
    udMove: udT,
    spMove: spT,
  };
}

function ensureTables(): Tables {
  if (TABLES === null) TABLES = buildTables();
  return TABLES;
}

/** Preallocated states, one per search depth, so no node allocates. */
const STACK: State[] = [];
for (let i = 0; i < 40; i++) STACK.push(solved());

const NODE_BUDGET = 12_000_000;
/** Phase-1 solutions collected: at the minimal depth, then at minimal depth + 1. */
const COLLECT = 1600;
/** Node ceiling for phase-1 collection inside a per-cube budget. */
const PHASE1_CAP = 6_000_000;
/** Candidates taken at the minimal depth before also taking minimal depth + 1. */
const DEPTH0_BATCH = 25;
/** Smallest node allowance any single phase-2 candidate gets. */
const CANDIDATE_FLOOR = 50_000;

// Phase-2 transposition table: "this (cp, ud, sp) state failed with this many moves left".
const TT_BITS = 21;
const TT_SIZE = 1 << TT_BITS;
const TT_MASK = TT_SIZE - 1;

// Faces that commute when turned one after the other: U<->D, R<->L, F<->B.
const OPPOSITE_FACE = [3, 4, 5, 0, 1, 2];

// Per-depth scratch for ordering phase-2 children by their heuristic value.
const CHILD_MOVE = new Int32Array(40 * 10);
const CHILD_HEUR = new Int32Array(40 * 10);

/** True when `face` repeats the last face, or is a commuting opposite that canonical order forbids. */
function redundantMove(face: number, lastFace: number): boolean {
  if (face === lastFace) return true;
  return lastFace >= 0 && OPPOSITE_FACE[face] === lastFace && face < lastFace;
}

class Searcher {
  nodes = 0;
  /** Hard node ceiling for the current search (<= NODE_BUDGET). */
  limit = NODE_BUDGET;
  readonly budget = NODE_BUDGET;
  readonly solutions: Array<{ moves: number[]; state: State }> = [];
  private readonly path: number[] = [];
  private readonly t: Tables;
  private readonly ttKey = new Float64Array(TT_SIZE).fill(-1);
  private readonly ttVal = new Int8Array(TT_SIZE).fill(-1);

  constructor(t: Tables) {
    this.t = t;
  }

  private ttIndex(cp: number, ud: number, sp: number): number {
    let h = Math.imul(cp, 0x9e3779b1) ^ Math.imul(ud, 0x85ebca6b) ^ Math.imul(sp, 0x27d4eb2f);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return (h >>> 0) & TT_MASK;
  }

  private dist2(cp: number, ud: number, sp: number): number {
    let h = this.t.cp[cp];
    const b = this.t.ud[ud];
    if (b > h) h = b;
    const s = this.t.sp[sp];
    if (s > h) h = s;
    const cs = this.t.cs[cp * 24 + sp];
    if (cs > h) h = cs;
    const us = this.t.us[ud * 24 + sp];
    if (us > h) h = us;
    return h;
  }

  /** Phase-1 admissible lower bound: max of the single and joint coordinate distances. */
  h1(s: State): number {
    const ci = coIndex(s.co);
    const ei = eoIndex(s.eo);
    let mask = 0;
    for (let i = 0; i < 12; i++) if (s.ep[i] >= 8) mask |= 1 << i;
    const si = SLICE_INDEX_OF[mask];
    let h = this.t.co[ci];
    const b = this.t.eo[ei];
    if (b > h) h = b;
    const c = this.t.slice[si];
    if (c > h) h = c;
    const cs = this.t.coSlice[ci * 495 + si];
    if (cs > h) h = cs;
    const es = this.t.eoSlice[ei * 495 + si];
    if (es > h) h = es;
    return h;
  }

  /** Phase-1 IDA*: all 18 moves, no two consecutive moves on the same face. */
  private dfs1(src: State, remaining: number, lastFace: number, maxCollect: number): void {
    if (this.nodes >= this.limit || this.solutions.length >= maxCollect) return;
    this.nodes++;
    const h = this.h1(src);
    if (h > remaining) return;
    if (remaining === 0) {
      this.solutions.push({ moves: this.path.slice(), state: clone(src) });
      return;
    }
    for (let mi = 0; mi < 18; mi++) {
      const face = (mi / 3) | 0;
      if (redundantMove(face, lastFace)) continue;
      applyInto(src, STACK[remaining], COMP[mi]);
      this.path.push(mi);
      this.dfs1(STACK[remaining], remaining - 1, face, maxCollect);
      this.path.pop();
      if (this.nodes >= this.limit || this.solutions.length >= maxCollect) return;
    }
  }

  /**
   * Finds the minimal phase-1 depth, collecting up to COLLECT solutions at that depth and then
   * up to COLLECT in total at minimal depth + 1.
   */
  private solvePhase1(start: State): boolean {
    let d = this.h1(start);
    while (d <= 20) {
      this.dfs1(start, d, -1, Math.min(COLLECT, DEPTH0_BATCH));
      if (this.solutions.length > 0) break;
      if (this.nodes >= this.limit) return false;
      d++;
    }
    if (this.solutions.length === 0) return false;
    const d0 = d;
    if (this.solutions.length < COLLECT && d0 + 1 <= 20 && this.nodes < this.limit) {
      this.dfs1(start, d0 + 1, -1, this.solutions.length + COLLECT);
    }
    return true;
  }

  /**
   * Phase-2 IDA* over U U2 U' D D2 D' R2 L2 F2 B2, no repeated face, coordinates carried
   * incrementally through the move tables, with a transposition table of failed states.
   */
  private dfs2(
    cp: number,
    ud: number,
    sp: number,
    remaining: number,
    lastFace: number,
    out: number[],
  ): boolean {
    if (this.nodes >= this.limit) return false;
    this.nodes++;
    if (this.dist2(cp, ud, sp) > remaining) return false;
    if (remaining === 0) return true;

    const key = (cp * 40320 + ud) * 24 + sp;
    const slot = this.ttIndex(cp, ud, sp);
    if (this.ttKey[slot] === key && this.ttVal[slot] >= remaining) return false;

    const cpT = this.t.cpMove;
    const udT = this.t.udMove;
    const spT = this.t.spMove;
    const cb = cp * 10;
    const ub = ud * 10;
    const sb = sp * 10;

    // Children ordered by increasing heuristic, so short solutions are found early.
    const base = remaining * 10;
    let childCount = 0;
    for (let j = 0; j < 10; j++) {
      const face = (P2_MOVES[j] / 3) | 0;
      if (redundantMove(face, lastFace)) continue;
      const nh = this.dist2(cpT[cb + j], udT[ub + j], spT[sb + j]);
      let p = childCount - 1;
      while (p >= 0 && CHILD_HEUR[base + p] > nh) {
        CHILD_HEUR[base + p + 1] = CHILD_HEUR[base + p];
        CHILD_MOVE[base + p + 1] = CHILD_MOVE[base + p];
        p--;
      }
      CHILD_HEUR[base + p + 1] = nh;
      CHILD_MOVE[base + p + 1] = j;
      childCount++;
    }

    for (let k = 0; k < childCount; k++) {
      const j = CHILD_MOVE[base + k];
      const mi = P2_MOVES[j];
      const face = (mi / 3) | 0;
      out.push(mi);
      if (this.dfs2(cpT[cb + j], udT[ub + j], spT[sb + j], remaining - 1, face, out)) return true;
      out.pop();
      if (this.nodes >= this.limit) return false;
    }

    this.ttKey[slot] = key;
    this.ttVal[slot] = remaining;
    return false;
  }

  /**
   * Full two-phase search: phase 1 collects candidates at the minimal depth and minimal depth + 1,
   * then each candidate gets a capped phase-2 IDA* and the shortest total is kept.
   */
  run(start: State): number[] | null {
    this.limit = Math.min(this.budget, PHASE1_CAP);
    const phase1Ok = this.solvePhase1(start);
    this.limit = this.budget;
    if (!phase1Ok) return null;

    const cands = this.solutions.map((c) => ({
      moves: c.moves,
      cp: rankPerm(c.state.cp, 0, 8),
      ud: rankPerm(c.state.ep, 0, 8),
      sp: rankPerm(c.state.ep, 8, 4),
    }));

    // Try the most promising total (= phase-1 length + lower bound) first.
    const order = cands.map((_, i) => i);
    order.sort((a, b) => {
      const ta = cands[a].moves.length + this.dist2(cands[a].cp, cands[a].ud, cands[a].sp);
      const tb = cands[b].moves.length + this.dist2(cands[b].cp, cands[b].ud, cands[b].sp);
      return ta - tb || cands[a].moves.length - cands[b].moves.length;
    });

    let best: number[] | null = null;
    for (let oi = 0; oi < order.length; oi++) {
      if (this.nodes >= this.budget) break;
      const c = cands[order[oi]];
      const p1len = c.moves.length;
      if (best !== null && p1len >= best.length) break;
      const lb = this.dist2(c.cp, c.ud, c.sp);
      const maxDepth = best === null ? 18 : best.length - p1len - 1;
      if (lb > maxDepth) continue;

      const left = order.length - oi;
      const share = Math.min(left, 4);
      const cap = Math.max(CANDIDATE_FLOOR, Math.floor((this.budget - this.nodes) / share));
      const nodeLimit = Math.min(this.budget, this.nodes + cap);
      this.limit = nodeLimit;
      for (let d = lb; d <= maxDepth; d++) {
        const path: number[] = [];
        if (this.dfs2(c.cp, c.ud, c.sp, d, -1, path)) {
          const total = c.moves.concat(path);
          if (best === null || total.length < best.length) best = total;
          break;
        }
        if (this.nodes >= nodeLimit) break;
      }
      this.limit = this.budget;
    }
    return best;
  }
}

const moveText = (mi: number): string => FACES[(mi / 3) | 0] + ['', '2', "'"][mi % 3];

/** Parses, searches, then verifies by replay before returning the solution string ('' otherwise). */
function solveDetailed(facelets: string): { moves: string; nodes: number } {
  const text = facelets.trim();
  const start = fromFacelets(text);
  if (start === null) return { moves: '', nodes: 0 };
  const t = ensureTables();
  const searcher = new Searcher(t);
  const found = searcher.run(start);
  if (found === null) return { moves: '', nodes: searcher.nodes };
  const moves = found.map(moveText).join(' ');
  const replay = fromFacelets(text);
  if (replay === null) return { moves: '', nodes: searcher.nodes };
  try {
    applyMoves(
      replay,
      found.map((mi): [Face, 0 | 1 | 2] => [FACES[(mi / 3) | 0], (mi % 3) as 0 | 1 | 2]),
    );
  } catch {
    return { moves: '', nodes: searcher.nodes };
  }
  if (!isSolved(replay)) return { moves: '', nodes: searcher.nodes };
  return { moves, nodes: searcher.nodes };
}

/** The public entry point: a solution move string, or '' when none was found or verified. */
export function solve(facelets: string): string {
  return solveDetailed(facelets).moves;
}

// ---------------------------------------------------------------------------------------------------------------
// Self-test (only when TEST is set)
// ---------------------------------------------------------------------------------------------------------------

function selfTest(): void {
  const assert = (ok: boolean, what: string) => {
    if (!ok) throw new Error(`FAIL: ${what}`);
  };

  // 1. U then U' returns to solved.
  let s = solved();
  applyMove(s, 'U', 0);
  applyMove(s, 'U', 2);
  assert(isSolved(s), "U then U' returns to solved");

  // 2. Each face four times returns to solved.
  for (const face of FACES) {
    s = solved();
    for (let k = 0; k < 4; k++) applyMove(s, face, 0);
    assert(isSolved(s), `${face} four times returns to solved`);
  }

  // 3. A scramble then its inverse returns to solved.
  const scramble = parseMoves("R U2 F' L D B2 R' F D2 U L' B");
  const inverse = invertMoves(scramble);
  s = solved();
  applyMoves(s, scramble);
  assert(!isSolved(s), 'scramble actually scrambles');
  applyMoves(s, inverse);
  assert(isSolved(s), 'scramble then inverse returns to solved');

  // 4. Facelet round-trip.
  s = solved();
  applyMoves(s, scramble);
  const text = toFacelets(s);
  assert(text.length === 54, 'facelet string is 54 letters');
  assert(toFacelets(solved()) === SOLVED_STRING, 'solved facelet string is the all-solved one');
  const back = fromFacelets(text);
  assert(back !== null, 'fromFacelets accepts a reachable facelet string');
  assert(
    JSON.stringify(back) === JSON.stringify(s),
    'toFacelets/fromFacelets round-trip',
  );

  console.log('self-test: all checks passed');
}

// ---------------------------------------------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------------------------------------------

function runBatch(): void {
  const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  for (const id of readdirSync(I).sort()) {
    const cube = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
    const { moves } = solveDetailed(cube);
    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), moves + '\n');
  }
}

function runSolveTest(): void {
  const kit = process.env.KIT_DIR ?? '/home/hatch/workspace/makefun/rubiks-cube-solver-01-run-20261129-kit';
  const inDir = process.env.PRACTICE_INPUT_DIR ?? join(kit, 'practice', 'input');
  const manifest = JSON.parse(readFileSync(join(kit, 'practice', 'reference', 'manifest.json'), 'utf8')) as {
    instances: Array<{ id: string; key: { par: number } }>;
  };

  const wallStart = performance.now(); // informational only
  let scoreSum = 0;
  let solvedCount = 0;
  for (const inst of manifest.instances) {
    const cube = readFileSync(join(inDir, inst.id, 'cube.txt'), 'utf8').trim();
    const { moves, nodes } = solveDetailed(cube);
    const count = moves === '' ? 0 : moves.split(/\s+/).length;
    if (count > 0) solvedCount++;
    const par = inst.key.par;
    const ratio = count > 0 ? Math.min(1, par / count) : 0;
    const score = 200 + 800 * ratio * ratio;
    scoreSum += score;
    console.log(
      `${inst.id}  moves=${count}  nodes=${nodes}  par=${par}  score=${score.toFixed(1)}  ${moves}`,
    );
  }
  const total = (1000 * scoreSum) / manifest.instances.length;
  const wallSeconds = (performance.now() - wallStart) / 1000;
  console.log(`solved ${solvedCount}/${manifest.instances.length}, total estimated score ${total.toFixed(1)}`);
  console.log(`total wall time ${wallSeconds.toFixed(2)} s (informational only)`);
}

if (process.env.TEST) {
  selfTest();
} else if (process.env.TEST_SOLVE) {
  runSolveTest();
} else {
  runBatch();
}
