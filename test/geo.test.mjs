// Checks of the NURBS geometry explorer core (RZGEO). Run: npm test
// © 2026 Universiti Teknologi Malaysia - All Rights Reserved. Copyright filing no. LY2026E09924.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { Math, isFinite, NaN, Infinity, Date };
ctx.globalThis = ctx;
for (const f of ['../src/nurbs/core.js', '../src/geo/core.js']) vm.runInNewContext(readFileSync(new URL(f, import.meta.url), 'utf8'), ctx);
const G = ctx.RZGEO;
const KEYS = Object.keys(G.SHAPES);

function maxDiff(A, B, rat = true) {
  const o1 = new Float64Array(6), o2 = new Float64Array(6); let d = 0;
  for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) {
    const u = i / 24, v = j / 24, su = i === 24 ? -1 : 1, sv = j === 24 ? -1 : 1;
    G.evalS(A, u, v, o1, rat, su, sv); G.evalS(B, u, v, o2, rat, su, sv);
    d = Math.max(d, Math.hypot(o1[0] - o2[0], o1[1] - o2[1]));
  }
  return d;
}

test('shape library: exact areas and circular edges, consistent orientation', () => {
  for (const k of KEYS) {
    const s = G.shape(k), S = s.surf, A = G.area(S, true), J = G.jacRange(S, true, 10);
    if (s.area != null) assert.ok(Math.abs(A - s.area) < 1e-12 * Math.max(1, s.area), `${k} area ${A} vs ${s.area}`);
    if (s.arcs.length) assert.ok(G.arcError(G.nurbsPointAt(S, true), s.arcs) < 1e-14, `${k} circle`);
    assert.ok(A > 0 && J.max > 0, `${k} positive orientation`);
    const singular = k === 'disc' || k === 'plateC1';
    if (singular) assert.ok(Math.abs(J.min) < 1e-12 * J.max, `${k} has a singular point`);
    else assert.ok(J.min > 1e-3 * J.max, `${k} det J > 0`);
  }
});

test('basis functions: partition of unity and non-negativity, rational and polynomial', () => {
  for (const k of ['annPaper', 'blade', 'cell', 'plate']) {
    const S = G.shape(k).surf;
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) {
      const u = i / 12, v = j / 12;
      for (const rat of [true, false]) assert.ok(Math.abs(G.basisSum(S, u, v, rat) - 1) < 1e-13);
      for (let c = 0; c < S.nu * S.nv; c++) assert.ok(G.basisOf(S, c, u, v, true) >= -1e-15);
    }
  }
  // with all weights 1 the rational basis is the B-spline basis
  const Q = G.shape('free').surf;
  assert.ok(Math.abs(G.basisOf(Q, 5, 0.3, 0.6, true) - G.basisOf(Q, 5, 0.3, 0.6, false)) < 1e-15);
});

test('h- and p-refinement and single knots leave the geometry unchanged', () => {
  for (const k of KEYS) {
    const S = G.shape(k).surf;
    let T = G.hRefine(S, 'u'); T = G.pElevate(T, 'v'); T = G.hRefine(T, 'v'); T = G.pElevate(T, 'u');
    const ins = G.insertKnot(T, 'u', 0.3).surf;
    assert.ok(maxDiff(S, T) < 1e-12 && maxDiff(S, ins) < 1e-12, `${k} refined geometry`);
    assert.equal(T.p, S.p + 1); assert.equal(T.q, S.q + 1);
    assert.equal(T.nu, T.U.length - T.p - 1);
    assert.ok(Math.abs(G.area(T, true) - G.area(S, true)) < 1e-12 * Math.abs(G.area(S, true)));
  }
});

test('degree elevation keeps the continuity, knot insertion lowers it, multiplicity is capped at p', () => {
  let S = G.shape('free').surf;                                  // cubic, one span
  S = G.hRefine(S, 'u');                                          // ξ = 0.5 once: C²
  assert.equal(JSON.stringify(G.knotInfo(S.p, S.U).map((k) => k.cont)), '[2]');
  const E = G.pElevate(S, 'u');                                   // quartic, multiplicity 2: still C²
  assert.equal(JSON.stringify(G.knotInfo(E.p, E.U).map((k) => [k.mult, k.cont])), '[[2,2]]');
  S = G.insertKnot(S, 'u', 0.5).surf; S = G.insertKnot(S, 'u', 0.5).surf;
  assert.equal(JSON.stringify(G.knotInfo(S.p, S.U).map((k) => k.cont)), '[0]');
  assert.equal(G.insertKnot(S, 'u', 0.5).error, 'mult');
  assert.equal(G.insertKnot(S, 'u', 1).error, 'range');
});

test('minimal quarter annulus + p-elevation in ξ + h-refinement in η = the control net of Rasin et al. (2025)', () => {
  let S = G.pElevate(G.shape('annMin').surf, 'u'); S = G.hRefine(S, 'v');
  const P = G.shape('annPaper').surf;
  assert.deepEqual(Array.from(S.U), Array.from(P.U)); assert.deepEqual(Array.from(S.V), Array.from(P.V));
  let d = 0; S.P.forEach((c, k) => { for (let t = 0; t < 3; t++) d = Math.max(d, Math.abs(c[t] - P.P[k][t])); });
  assert.ok(d < 1e-14, 'same control points and weights');
});

test('B-splines only approximate a circle; refining the NURBS net makes them converge', () => {
  const s = G.shape('annMin'); let S = s.surf, prev = Infinity;
  for (let k = 0; k < 4; k++) {
    const e = G.arcError(G.nurbsPointAt(S, false), s.arcs);
    assert.ok(e > 1e-6 && e < prev, 'error positive and falling');
    prev = e; S = G.hRefine(S, 'v');
  }
  assert.ok(Math.abs(G.arcError(G.nurbsPointAt(s.surf, false), s.arcs) - 0.0607) < 1e-3, '6.07% with w = 1');
});

test('Lagrange meshes on the exact geometry: geometric error rates of about 2 (Q4) and 3 (Q9)', () => {
  const s = G.shape('disc');
  for (const [order, lo, hi] of [[1, 1.8, 2.2], [2, 2.7, 3.3]]) {
    const e = [4, 8, 16].map((m) => G.arcError(G.fePointAt(G.feMesh(s.surf, m, order), s.surf), s.arcs));
    const r = Math.log2(e[1] / e[2]);
    assert.ok(r > lo && r < hi, `order ${order} rate ${r}`);
  }
  // one Q4 on the disc is the inscribed square: area 2
  assert.ok(Math.abs(G.feArea(G.feMesh(s.surf, 1, 1), s.surf) - 2) < 1e-12);
  // a Q4 mesh of the L-shape is exact
  const L = G.shape('lshape');
  assert.ok(Math.abs(G.feArea(G.feMesh(L.surf, 3, 1), L.surf) - 3) < 1e-12);
});

test('a folded control net is detected by det J', () => {
  const S = G.clone(G.shape('square').surf);
  S.P[4][0] = 1.6; S.P[4][1] = 1.6;                               // centre point dragged past the corner
  const J = G.jacRange(S, true, 12);
  assert.ok(J.min < 0 && J.max > 0);
});

test('typed knot vectors: insertion is exact, moved knots keep the control points, fewer knots are projected', () => {
  const S = G.shape('annPaper').surf;
  let r = G.setKnots(S, 'v', [0, 0, 0, 0.5, 0.5, 1, 1, 1]);
  assert.equal(r.mode, 'insert'); assert.ok(r.dev.exact); assert.equal(r.surf.nv, 5);
  r = G.setKnots(S, 'v', [0, 0, 0, 1, 1, 1]);                    // this arc needs no interior knot
  assert.equal(r.mode, 'project'); assert.ok(r.dev.exact); assert.equal(r.surf.nv, 3);
  r = G.setKnots(S, 'v', [0, 0, 0, 0.3, 1, 1, 1]);               // same count: control points kept, shape changes
  assert.equal(r.mode, 'move'); assert.ok(!r.dev.exact && r.dev.rel > 0.01);
  assert.equal(G.setKnots(S, 'v', [0, 0, 0.5, 1, 1]).error, 'short');
  assert.equal(G.setKnots(S, 'v', [0, 0, 0.5, 1, 1, 1]).error, 'ends');
  assert.equal(G.setKnots(S, 'v', [0, 0, 0, 0.5, 0.5, 0.5, 1, 1, 1]).error, 'mult');
  assert.equal(G.setKnots(S, 'v', [0, 0, 0, 0.6, 0.4, 1, 1, 1]).error, 'order');
  assert.equal(G.setKnots(S, 'v', [0, 0, 0, 0.5, 2, 2, 2]).error, 'range');
});

test('knot removal: exact where the knot is not needed, a least-squares fit with fixed corners where it is', () => {
  const S = G.shape('annMin').surf, T = G.insertKnot(S, 'u', 0.4).surf;
  let r = G.removeKnot(T, 'u', 0.4);
  assert.ok(r.dev.exact); assert.equal(r.surf.nu, S.nu);
  r = G.removeKnot(G.shape('plate').surf, 'v', 0.5);              // the C⁰ corner on the diagonal cannot go
  assert.ok(!r.dev.exact && r.dev.rel > 0.05);
  const c0 = G.shape('plate').surf.P, c1 = r.surf.P, nv = r.surf.nv;
  assert.ok(Math.hypot(c1[0][0] - c0[0][0], c1[0][1] - c0[0][1]) < 1e-12, 'corner kept');
  assert.equal(G.removeKnot(S, 'v', 0.5).error, 'nf');
});

test('RZNURBS 1 text format: round trip for every shape, sequential rows, clear errors', () => {
  for (const k of KEYS) {
    const S = G.shape(k).surf, r = G.parseText(G.toText(S, { name: k }));
    assert.ok(!r.error, k); assert.equal(r.name, k);
    assert.ok(G.deviation(S, r.surf).rel < 1e-13, `${k} round trip`);
  }
  const seq = G.parseText('DEGREE 1 1\nKNOTS_XI 0 0 1 1\nKNOTS_ETA 0 0 1 1\nCONTROL_POINTS 2 2\n0 0\n2 0\n0.5 1\n1.5 1 2\n');
  assert.ok(!seq.error);
  assert.equal(JSON.stringify(seq.surf.P), '[[0,0,1],[0.5,1,1],[2,0,1],[1.5,1,2]]');   // i runs fastest in the file
  assert.equal(G.parseText('DEGREE 1 1\nKNOTS_XI 0 0 1 1\nKNOTS_ETA 0 0 1 1\nCONTROL_POINTS 2 2\n0 0 0 0 1\n').error, 'missingcp');
  assert.equal(G.parseText('DEGREE 1 1\nKNOTS_XI 0 0 1 1\nKNOTS_ETA 0 0 0.5 1 1\nCONTROL_POINTS 2 2\n').error, 'count');
  assert.equal(G.parseText('DEGREE 1 1\nFOO 2').error, 'key');
  assert.equal(G.parseText('DEGREE 1 1\nKNOTS_XI 0 0 1 1\nKNOTS_ETA 0 0 1 1\nCONTROL_POINTS 2 2\n0 0 0 0 -1\n').error, 'weight');
});

test('meshfree views: MLS line functions, supports across the boundary in x, y but not in the parameter space', () => {
  let e = 0;
  for (let a = 0; a <= 10; a += 0.05) {
    const f = G.mlsLine(11, 3, a, []); let s0 = 0, s2 = 0;
    for (let k = 0; k < 11; k++) { s0 += f[k]; s2 += f[k] * k * k; }
    e = Math.max(e, Math.abs(s0 - 1), Math.abs(s2 - a * a));
  }
  assert.ok(e < 1e-11, 'partition of unity and quadratic reproduction');
  assert.ok(G.mlsLine(11, 3, 5, [])[5] < 0.95, 'MLS does not interpolate');
  // with a C⁰ break at node 4 nothing on the other side is used
  const f = G.mlsLine(11, 3, 3.5, [4]); assert.ok(f.slice(5).every((v) => v === 0));
  for (const k of ['square', 'free', 'disc']) {           // convex: no support reaches across the boundary
    const M = G.feMesh(G.shape(k).surf, 4, 1);
    for (let n = 0; n < M.nn; n++) assert.equal(G.supportPhys(M, n, 3.5).across.length, 0, k);
  }
  for (const k of ['plate', 'lshape', 'annMin', 'cellRing']) {   // a hole or a re-entrant corner: some do
    const S = G.shape(k).surf, M = G.feMesh(S, 4, 1); let mx = 0, mxP = 0;
    for (let n = 0; n < M.nn; n++) { mx = Math.max(mx, G.supportPhys(M, n, 3).across.length); mxP = Math.max(mxP, G.supportParam(M, S, n, 3).across.length); }
    assert.ok(mx > 0 && mxP === 0, k);
  }
  // parameter-space supports stop at the C⁰ line η = 0.5 of the plate
  const S = G.shape('plate').surf, M = G.feMesh(S, 4, 1), sp = G.supportParam(M, S, 2 * M.J + 3, 3);
  assert.ok(sp.inside.every((n) => n % M.J <= 4));
});
