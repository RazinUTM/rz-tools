// 2D Formulation and Discretization Explorer (form2d): © 2026 Universiti Teknologi Malaysia - All Rights Reserved.
// Checks of the Formulation and Discretization Explorer core (RZFORM): every feasible geometry × field pair must give matrices with the
// properties the derivation claims. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { Math, isFinite, NaN, Infinity, Date, Float64Array, Int32Array, Uint8Array, Int8Array, Array, Object, Number, String, Error, JSON };
ctx.globalThis = ctx;
for (const f of ['../src/nurbs/core.js', '../src/geo/core.js', '../src/form/core.js']) vm.runInNewContext(readFileSync(new URL(f, import.meta.url), 'utf8'), ctx);
const F = ctx.RZFORM;

const ZERO = { s0: 'zero', s1: 'zero', t0: 'zero', t1: 'zero' };
function cfg(o) { return Object.assign({ pde: 'heat', form: 'galerkin', geom: 'nurbs', field: 'nurbs', shape: 'annMin', level: 2, ng: 3, bc: ZERO, ebc: 'direct', source: 0, alpha: 3, mfKind: 'mls' }, o); }
// all feasible pairs (geometry options × field options)
const GEOMS = [{ geom: 'nurbs' }, { geom: 'fe', gOrder: 1 }, { geom: 'fe', gOrder: 2 }, { geom: 'mf', gBasis: 'mls' }, { geom: 'mf', gBasis: 'rbf' }];
const FIELDS = [{ field: 'nurbs' }, { field: 'fe', fOrder: 1 }, { field: 'fe', fOrder: 2 }, { field: 'mf', space: 'param', mfKind: 'mls' }, { field: 'mf', space: 'param', mfKind: 'rpim' }, { field: 'mf', space: 'phys' }];
const PAIRS = [];
for (const g of GEOMS) for (const f of FIELDS) if (!F.combo({ ...g, ...f })) PAIRS.push({ ...g, ...f });
function name(p) { return `${p.geom}${p.gOrder || ''}${p.gBasis || ''} × ${p.field}${p.fOrder || ''}${p.space ? '-' + p.space : ''}${p.mfKind && p.field === 'mf' && p.space === 'param' ? '-' + p.mfKind : ''}`; }
function matvec(M, x) { const n = M.n, y = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) s += M.a[i * n + j] * x[j]; y[i] = s; } return y; }
function maxAbs(v) { let m = 0; for (const x of v) m = Math.max(m, Math.abs(x)); return m; }
// fields whose span contains the linear functions of x, y on this geometry (iso- or subparametric; MLS in x, y reproduces them anyway)
function reproducesLinear(p) {
  if (p.field === 'mf') return p.space === 'phys';
  if (p.field === 'nurbs') return p.geom === 'nurbs';
  return p.geom === 'fe' && p.fOrder >= p.gOrder;      // a meshfree map is not in any Lagrange space
}

test('every geometry × field pair is feasible (each representation maps the same parameter square)', () => {
  assert.equal(PAIRS.length, 30);
  assert.equal(F.combo({ geom: 'mf', field: 'nurbs' }), null);
  assert.ok(!F.run(cfg({ geom: 'mf', field: 'fe' })).error);
});

test('meshfree geometry map: exact for an affine patch, optimum order chosen by the halving rule, close to the exact boundary', () => {
  for (const gBasis of ['mls', 'rbf']) {
    const sq = F.setup(cfg({ geom: 'mf', gBasis, field: 'fe', shape: 'square' })).geo;
    assert.equal(sq.mf.order, 1); assert.ok(sq.mf.err[1] < 1e-12, gBasis + ' square linear exact ' + sq.mf.err[1]);
    const L = F.setup(cfg({ geom: 'mf', gBasis, field: 'fe', shape: 'lshape' })).geo;
    assert.equal(L.mf.order, 2); assert.ok(L.mf.err[2] < 1e-12, gBasis + ' L-shape quadratic exact');
  }
  // quarter annulus: the quadratic map halves the boundary error of the linear one at least (measured 4.1e-3 vs 1.8e-2 at level 2)
  const ann = F.setup(cfg({ geom: 'mf', gBasis: 'mls', field: 'fe', shape: 'annMin', level: 2 })).geo;
  assert.equal(ann.mf.order, 2); assert.ok(ann.mf.err[2] < 1e-2 && ann.mf.err[1] > 2 * ann.mf.err[2], JSON.stringify(ann.mf.err));
  // a forced order is kept; the RBF map passes through its nodes, MLS does not
  const lin = F.setup(cfg({ geom: 'mf', gBasis: 'mls', gOrd: 1, field: 'fe', shape: 'annMin', level: 2 })).geo;
  assert.equal(lin.mf.order, 1); assert.ok(!lin.mf.auto);
  const rbf = F.setup(cfg({ geom: 'mf', gBasis: 'rbf', field: 'fe', shape: 'annMin', level: 2 })).geo, k = rbf.lat.node(1, 1);
  const p = rbf.map(rbf.ax.param(1, 1), rbf.ay.param(1, 1), null, 1, 1);
  assert.ok(Math.hypot(p[0] - rbf.X[k], p[1] - rbf.Y[k]) < 1e-9, 'RBF interpolates its nodes');
  // derivatives of the map agree with central differences
  const h = 1e-6, a = rbf.map(0.37, 0.61), b = rbf.map(0.37 + h, 0.61), c = rbf.map(0.37, 0.61 + h);
  assert.ok(Math.abs((b[0] - a[0]) / h - a[2]) < 1e-4 && Math.abs((c[1] - a[1]) / h - a[5]) < 1e-4);
  // level 0 is raised to 1 for a meshfree map
  assert.equal(F.setup(cfg({ geom: 'mf', field: 'fe', level: 0 })).level, 1);
});

test('Q4 on the unit square: the textbook element stiffness (k = 1)', () => {
  const m = F.run(cfg({ geom: 'fe', gOrder: 1, field: 'fe', fOrder: 1, shape: 'square', level: 0, ng: 2 }));
  assert.equal(m.size, 4);
  const K = m.sys.A;
  // nodes (i, j): 0 = (0,0), 1 = (0,1), 2 = (1,0), 3 = (1,1): diagonal 2/3, edge neighbours −1/6, opposite corner −1/3
  assert.ok(Math.abs(K.get(0, 0) - 2 / 3) < 1e-14); assert.ok(Math.abs(K.get(0, 1) + 1 / 6) < 1e-14);
  assert.ok(Math.abs(K.get(0, 2) + 1 / 6) < 1e-14); assert.ok(Math.abs(K.get(0, 3) + 1 / 3) < 1e-14);
  assert.ok(m.stats.symmetric);
});

test('Galerkin heat: K·1 = 0 (partition of unity), symmetric, Σ f = s · area, for every pair', () => {
  for (const p of PAIRS) {
    const m = F.run(cfg({ ...p, source: 1 }));
    assert.ok(!m.error && !m.bad, name(p) + ' assembled');
    const K = m.sys.A, one = new Float64Array(K.n).fill(1), r = matvec(K, one);
    assert.ok(maxAbs(r) < 1e-10 * m.stats.max, `${name(p)}: K·1 = ${maxAbs(r)}`);
    assert.ok(m.stats.symmetric, name(p) + ' symmetric');
    let sf = 0; for (const v of m.sys.b) sf += v;
    assert.ok(Math.abs(sf - F.HEAT.s * m.area) < 1e-10 * Math.max(1, m.area), `${name(p)}: Σf = ${sf} vs area ${m.area}`);
  }
});

test('Galerkin plane stress: rigid translations give zero force for every pair, rigid rotation where linear fields are reproduced', () => {
  for (const p of PAIRS) {
    const m = F.run(cfg({ ...p, pde: 'stress' }));
    assert.ok(!m.error && !m.bad, name(p));
    const K = m.sys.A, n = K.n, nn = n / 2, md = m.md;
    for (const d of [0, 1]) { const t = new Float64Array(n); for (let I = 0; I < nn; I++) t[2 * I + d] = 1; assert.ok(maxAbs(matvec(K, t)) < 1e-10 * m.stats.max, `${name(p)} translation ${d}`); }
    assert.ok(m.stats.symmetric, name(p) + ' symmetric');
    if (!reproducesLinear(p)) continue;
    // rotation u = (−y, x): the parameters are the coordinates of the control points (NURBS) or of the nodes
    const rot = new Float64Array(n), pts = p.field === 'nurbs' ? md.field.S.P : md.xy;
    for (let I = 0; I < nn; I++) { rot[2 * I] = -pts[I][1]; rot[2 * I + 1] = pts[I][0]; }
    assert.ok(maxAbs(matvec(K, rot)) < 1e-9 * m.stats.max, `${name(p)} rotation: ${maxAbs(matvec(K, rot))}`);
  }
});

test('divergence form: A·1 = 0 on every cell row; A·x = 0 on interior cells where x is reproduced; collocation rows sum to 1', () => {
  for (const p of PAIRS) {
    const m = F.run(cfg({ ...p, form: 'div', ng: 4 }));
    assert.ok(!m.error && !m.bad, name(p) + ' assembled');
    const A = m.A, one = new Float64Array(A.n).fill(1), r = matvec(A, one);
    assert.ok(maxAbs(r) < 1e-10 * m.stats.max, `${name(p)}: A·1 = ${maxAbs(r)}`);
    assert.ok(!m.stats.symmetric || A.n < 6, name(p) + ' non-symmetric');
    if (reproducesLinear(p)) {
      const pts = p.field === 'nurbs' ? m.md.field.S.P : m.md.xy, x = new Float64Array(A.n);
      for (let I = 0; I < A.n; I++) x[I] = pts[I][0];
      const rx = matvec(A, x);
      // 4-point Gauss on a rational side is not exact: ∮ n_x dΓ of a mapped cell vanishes to quadrature accuracy only
      m.dual.forEach((c, I) => { if (c.tags.every((t) => t === null)) assert.ok(Math.abs(rx[I]) < 1e-8 * m.stats.max, `${name(p)} cell ${I}: A·x = ${rx[I]}`); });
    }
    // with an essential edge the boundary rows become Σ φ_J(x_I) = 1 conditions
    const m2 = F.run(cfg({ ...p, form: 'div', bc: { ...ZERO, s0: 'ess' } }));
    const r2 = matvec(m2.A, one);
    m2.rows.forEach((row, I) => { if (row.kind === 'dirichlet') assert.ok(Math.abs(r2[I] - 1) < 1e-10, `${name(p)} collocation row ${I}`); else assert.ok(Math.abs(r2[I]) < 1e-10 * m2.stats.max); });
    assert.ok(m2.rows.some((row) => row.kind === 'dirichlet'), name(p) + ' has collocation rows');
  }
});

test('essential conditions: direct partition removes the boundary dofs, penalty, Nitsche and multipliers keep symmetry, multipliers enlarge the system', () => {
  const base = cfg({ geom: 'nurbs', field: 'fe', fOrder: 1, bc: { ...ZERO, s0: 'ess', s1: 'nat' } });
  const d = F.run(base), n = d.md.n;
  assert.equal(d.sys.method, 'direct'); assert.equal(d.sys.size, n - d.sys.npres); assert.ok(d.sys.npres > 0);
  const pen = F.run({ ...base, ebc: 'penalty' });
  assert.equal(pen.sys.size, n); assert.ok(pen.stats.symmetric); assert.ok(pen.sys.beta > 0);
  const nit = F.run({ ...base, ebc: 'nitsche' });
  assert.equal(nit.sys.size, n); assert.ok(nit.stats.symmetric); assert.ok(nit.sys.betaMin > 0 && nit.sys.betaMax < pen.sys.beta);
  const lag = F.run({ ...base, ebc: 'lagrange' });
  assert.ok(lag.sys.nlambda > 0); assert.equal(lag.sys.size, n + lag.sys.nlambda); assert.ok(lag.stats.symmetric);
  // the (λ, λ) block is zero
  for (let i = n; i < lag.sys.size; i++) for (let j = n; j < lag.sys.size; j++) assert.equal(lag.sys.A.get(i, j), 0);
  // the direct method is not available for a non-interpolating meshfree field
  const mf = F.run({ ...base, field: 'mf', space: 'param' });
  assert.ok(mf.sys.unavailable);
  // the loaded edge puts a positive total inflow into f equal to q̄ × its length
  let total = 0; for (const v of d.f) total += v;
  const Lexact = Math.PI / 2 * 0.6;    // outer arc of the quarter annulus, r = 0.6
  assert.ok(Math.abs(total - F.HEAT.qbar * Lexact) < 1e-6, `inflow ${total} vs ${F.HEAT.qbar * Lexact}`);
});

test('geometry measures: the NURBS map gives the exact area, Q4 chords lose area, det J stays positive', () => {
  const ex = F.run(cfg({ ng: 4 })), q4 = F.run(cfg({ geom: 'fe', gOrder: 1, field: 'fe', fOrder: 1 }));
  assert.ok(Math.abs(ex.area - ex.md.exactArea) < 1e-6 * ex.md.exactArea, `nurbs area ${ex.area} vs ${ex.md.exactArea}`);
  assert.ok(q4.area < ex.md.exactArea && q4.area > 0.95 * ex.md.exactArea, `Q4 area ${q4.area}`);
  for (const m of [ex, q4]) assert.ok(m.jmin > 0);
});

test('one cell in detail: the local matrices scattered over all cells rebuild K', () => {
  for (const p of [{ geom: 'nurbs', field: 'nurbs' }, { geom: 'fe', gOrder: 1, field: 'mf', space: 'phys' }, { geom: 'nurbs', field: 'mf', space: 'param' }]) {
    const m = F.run(cfg({ ...p, level: 1, source: 1 })), n = m.md.n, K = new Float64Array(n * n), f = new Float64Array(n);
    for (let c = 0; c < m.md.cells.length; c++) {
      const L = F.localGalerkin(m, c);
      for (let a = 0; a < L.nodes.length; a++) { f[L.nodes[a]] += L.fe[a]; for (let b = 0; b < L.nodes.length; b++) K[L.nodes[a] * n + L.nodes[b]] += L.ke[a * L.nl + b]; }
    }
    let err = 0; for (let k = 0; k < n * n; k++) err = Math.max(err, Math.abs(K[k] - m.K.a[k]));
    let ef = 0; for (let k = 0; k < n; k++) ef = Math.max(ef, Math.abs(f[k] - m.f[k]));
    assert.ok(err < 1e-12 * m.stats.max && ef < 1e-12, `${name(p)}: ${err}, ${ef}`);
  }
  const dv = F.run(cfg({ form: 'div', geom: 'nurbs', field: 'nurbs' })), L = F.localDivergence(dv, 4);
  assert.ok(L.cols.length > 1 && L.cols.length <= dv.md.field.n);
});

test('shape functions: partition of unity at the chosen node; FE interpolates, NURBS and MLS do not', () => {
  const fe = F.checks(F.run(cfg({ geom: 'fe', gOrder: 1, field: 'fe', fOrder: 1 })));
  assert.ok(Math.abs(fe.pu - 1) < 1e-12 && Math.abs(fe.own - 1) < 1e-12);
  for (const p of [{ field: 'nurbs' }, { field: 'mf', space: 'param' }, { field: 'mf', space: 'phys' }]) {
    const c = F.checks(F.run(cfg(p)));
    assert.ok(Math.abs(c.pu - 1) < 1e-10, name(p) + ' PU ' + c.pu);
    assert.ok(c.own < 0.999, name(p) + ' own ' + c.own);
  }
});

test('stats: nnz and bandwidth of a Q4 mesh on the square', () => {
  const m = F.run(cfg({ geom: 'fe', gOrder: 1, field: 'fe', fOrder: 1, shape: 'square', level: 2, ng: 2 }));
  // 5 × 5 nodes, j fastest: an interior node couples to its 8 neighbours and itself
  assert.equal(m.size, 25); assert.equal(m.stats.bandwidth, 6);
  assert.equal(m.stats.nnz, 9 * 9 + 12 * 6 + 4 * 4);
});

test('divergence cells independent of the nodes: regular grid and scaled cells keep A·1 = 0 and the closed-cell identity', () => {
  for (const p of PAIRS) {
    if (p.field === 'mf' && p.space === 'phys') continue;     // physical-space fields keep their dual cells
    for (const o of [{ cellMode: 'grid', gamma: 1 }, { cellMode: 'grid', gamma: 1.5 }, { cellMode: 'node', gamma: 0.7 }, { cellMode: 'node', gamma: 1.6 }]) {
      const m = F.run(cfg({ ...p, form: 'div', ng: 4, ...o }));
      assert.ok(!m.error && !m.bad && m.md.space === 'param', name(p) + JSON.stringify(o));
      const one = new Float64Array(m.A.n).fill(1), r = matvec(m.A, one);
      assert.ok(maxAbs(r) < 1e-10 * m.stats.max, `${name(p)} ${JSON.stringify(o)}: A·1 = ${maxAbs(r)}`);
      // every cell is a rectangle inside the parameter square; in grid mode the nodes are not at the cell centres
      m.dual.forEach((c) => { assert.ok(c.pts[0][0] >= 0 && c.pts[1][0] <= 1 && c.pts[0][1] >= 0 && c.pts[2][1] <= 1); assert.ok(c.pts[1][0] > c.pts[0][0] && c.pts[2][1] > c.pts[0][1]); });
      if (o.cellMode === 'grid' && o.gamma === 1) {
        // the grid cells tile the square exactly: total parameter area 1
        let area = 0; m.dual.forEach((c) => { area += (c.pts[1][0] - c.pts[0][0]) * (c.pts[2][1] - c.pts[0][1]); });
        assert.ok(Math.abs(area - 1) < 1e-12, `${name(p)} grid area ${area}`);
      }
      if (reproducesLinear(p)) {
        const pts = p.field === 'nurbs' ? m.md.field.S.P : m.md.xy, x = new Float64Array(m.A.n);
        for (let I = 0; I < m.A.n; I++) x[I] = pts[I][0];
        const rx = matvec(m.A, x);
        m.dual.forEach((c, I) => { if (c.tags.every((t) => t === null) && m.rows[I].kind === 'cell') assert.ok(Math.abs(rx[I]) < 1e-8 * m.stats.max, `${name(p)} ${JSON.stringify(o)} cell ${I}: ${rx[I]}`); });
      }
    }
  }
  // an interior node whose enlarged cell reaches an essential edge keeps its balance row (the node is not on Γ_D)
  const m2 = F.run(cfg({ geom: 'nurbs', field: 'fe', fOrder: 1, form: 'div', cellMode: 'node', gamma: 2, bc: { ...ZERO, s0: 'ess' } }));
  const touching = m2.dual.filter((c, I) => c.tags.indexOf('s0') >= 0 && m2.rows[I].kind === 'cell');
  assert.ok(touching.length > 0);
});

test('meshfree in (x, y) on curved boundaries: the visibility polygon follows the representation, so every Gauss point sees nodes', () => {
  // Gauss points between a convex arc and its chord, and edge Gauss points on the arc itself, used to see no node at all
  for (const geom of [{ geom: 'nurbs' }, { geom: 'fe', gOrder: 2 }, { geom: 'mf', gBasis: 'mls' }])
    for (const shape of ['annMin', 'arch', 'blade'])
      for (const form of ['galerkin', 'div']) {
        const m = F.run(cfg({ ...geom, field: 'mf', space: 'phys', shape, level: 2, form, bc: { s0: 'nat', s1: 'ess', t0: 'nat', t1: 'zero' }, ebc: 'penalty' }));
        assert.ok(!m.error && !m.bad, `${geom.geom} ${shape} ${form}: ${m.bad} failed points`);
      }
  // the support of a node on the concave inner arc does not reach across the hole
  const m = F.run(cfg({ geom: 'nurbs', field: 'mf', space: 'phys', shape: 'arch', level: 2, alpha: 4 })), f = m.md.field;
  const inner = f.support(0);     // node (0, 0): on the inner arc at ξ = 0
  assert.ok(inner.across.length > 0 && inner.across.every((k) => inner.inside.indexOf(k) >= 0));
});

// Nitsche's method is consistent: on the quarter annulus with an exact radial solution it converges at the optimal
// rate of the field (2 for Q4 and the quadratic NURBS map with a linear B-spline field, 3 for Q9), as the direct method does
test("Nitsche's method: symmetric positive definite, optimal convergence against the exact radial temperature", () => {
  const k = F.HEAT.k, qh = F.HEAT.s, ri = 0.3, ro = 0.6, Tb = F.HEAT.Tbar, qb = F.HEAT.qbar;
  const A = (qb + qh * ro / 2) * ro / k, B = Tb + qh * ri * ri / (4 * k) - A * Math.log(ri);
  const Tex = (x, y) => -qh * (x * x + y * y) / (4 * k) + A * Math.log(Math.hypot(x, y)) + B;
  function solve(M, b, n) {
    const a = Float64Array.from(M.a), x = Float64Array.from(b);
    for (let j = 0; j < n; j++) {               // Cholesky: also proves positive definiteness
      let s = a[j * n + j]; for (let q = 0; q < j; q++) s -= a[j * n + q] ** 2;
      assert.ok(s > 0, 'not positive definite'); a[j * n + j] = Math.sqrt(s);
      for (let i = j + 1; i < n; i++) { let t = a[i * n + j]; for (let q = 0; q < j; q++) t -= a[i * n + q] * a[j * n + q]; a[i * n + j] = t / a[j * n + j]; }
    }
    for (let i = 0; i < n; i++) { let s = x[i]; for (let q = 0; q < i; q++) s -= a[i * n + q] * x[q]; x[i] = s / a[i * n + i]; }
    for (let i = n - 1; i >= 0; i--) { let s = x[i]; for (let q = i + 1; q < n; q++) s -= a[q * n + i] * x[q]; x[i] = s / a[i * n + i]; }
    return x;
  }
  function err(fld, level) {
    const m = F.run(cfg({ geom: 'nurbs', ...fld, ebc: 'nitsche', shape: 'annMin', level, ng: 4, source: 1, bc: { s0: 'ess', s1: 'nat', t0: 'zero', t1: 'zero' } }));
    const md = m.md, u = solve(m.sys.A, m.sys.b, m.sys.size);
    let num = 0, den = 0;
    for (const c of md.cells) for (const P of F.cellPoints(md, c)) {
      const n2 = F.shapeAt(md, P.u, P.v, 1, 1, [P.x, P.y].concat(P.J)); let T = 0;
      for (let a = 0; a < n2; a++) T += md.field.phi[a] * u[md.field.idx[a]];
      const e = Tex(P.x, P.y); num += P.w * P.det * (T - e) ** 2; den += P.w * P.det * e * e;
    }
    return Math.sqrt(num / den);
  }
  for (const [fld, rate] of [[{ field: 'fe', fOrder: 1 }, 2], [{ field: 'fe', fOrder: 2 }, 3], [{ field: 'nurbs' }, 2]]) {
    const e2 = err(fld, 2), e3 = err(fld, 3), r = Math.log2(e2 / e3);
    assert.ok(Math.abs(r - rate) < 0.15, `${JSON.stringify(fld)}: rate ${r.toFixed(2)}, expected ${rate}`);
  }
});


// Grid cells of the divergence form follow the node spacing: on the cellular-beam web post (unequal knot spans) every node
// lies in its own cell and the NDM system stays regular at level 3 (a grid that ignored the nodes was singular there)
test('divergence form, grid cells: every node inside its own cell, NDM regular on unequal knot spans', () => {
  for (const field of [{ field: 'mf', space: 'param', mfKind: 'mls' }, { field: 'fe', fOrder: 1 }, { field: 'nurbs' }]) {
    const m = F.run(cfg({ ...field, form: 'div', cellMode: 'grid', gamma: 1, shape: 'cell', level: 3, ng: 4, source: 1, bc: { s0: 'nat', s1: 'ess', t0: 'zero', t1: 'zero' } }));
    const f = m.md.field;
    m.dual.forEach((c, k) => {
      const uv = f.nodesUV[k], [u0, v0] = c.pts[0], [u1, v1] = c.pts[2];
      assert.ok(uv[0] >= u0 - 1e-12 && uv[0] <= u1 + 1e-12 && uv[1] >= v0 - 1e-12 && uv[1] <= v1 + 1e-12, `${field.field}: node ${k} outside its cell`);
    });
    // LU with partial pivoting: smallest / largest pivot clearly above 0
    const n = m.sys.size, M = Float64Array.from(m.sys.A.a); let pmin = Infinity, pmax = 0;
    for (let k = 0; k < n; k++) {
      let p = k; for (let i = k + 1; i < n; i++) if (Math.abs(M[i * n + k]) > Math.abs(M[p * n + k])) p = i;
      if (p !== k) for (let j = 0; j < n; j++) { const t = M[k * n + j]; M[k * n + j] = M[p * n + j]; M[p * n + j] = t; }
      const d = Math.abs(M[k * n + k]); pmin = Math.min(pmin, d); pmax = Math.max(pmax, d);
      for (let i = k + 1; i < n; i++) { const r = M[i * n + k] / M[k * n + k]; if (r) for (let j = k; j < n; j++) M[i * n + j] -= r * M[k * n + j]; }
    }
    assert.ok(pmin / pmax > 1e-6, `${field.field}: pivot ratio ${pmin / pmax}`);
  }
});
