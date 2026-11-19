// Interpolation Functions Explorer: the JavaScript shape functions against the author's Python codes
// (SF_*.py, Meshless_Kemas module 01) and against independent references, on the inputs stored in
// test/interp/reference.json.gz (written by test/interp/export_reference.py). Run: npm test
// The number checked is max|JS − ref| / max|ref|. Where the matrix that is solved is close to singular
// (SF_PIM, SF_RBF on fine grids), round-off differs between the two languages: the tolerance then grows
// with 1/rcond, and SF_RBF is also checked with dc = h/5, where its matrix is well conditioned.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import vm from 'node:vm';

const ctx = {}; ctx.globalThis = ctx;
vm.runInNewContext(readFileSync(new URL('../src/interp/core.js', import.meta.url), 'utf8'), ctx);
const R = ctx.RZINTERP, F = R.SF;
const ref = JSON.parse(gunzipSync(readFileSync(new URL('./interp/reference.json.gz', import.meta.url))).toString());

function maxabs(A) { let m = 0; for (const r of A) for (const v of r) m = Math.max(m, Math.abs(v)); return m; }
function reld(A, B) {
  assert.equal(A.length, B.length); assert.equal(A[0].length, B[0].length);
  let m = 0; for (let i = 0; i < A.length; i++) for (let j = 0; j < A[i].length; j++) m = Math.max(m, Math.abs(A[i][j] - B[i][j]));
  const s = maxabs(B); return s > 0 ? m / s : m;
}
const tolFor = (rc, base) => base + (rc == null ? 0 : 1e-15 / Math.max(rc, 1e-300));

test('2D: the seven codes of Meshless_Kemas give the numbers of the Python codes (3 sets of nodes, 6 outputs)', () => {
  for (const g of ref.g2d) {
    const p = g.par, nodes = g.nodes, pts = g.points;
    const call = {
      SF_FEMLG: () => F.SF_FEMLG(pts, nodes), SF_PIM: () => F.SF_PIM(pts, nodes, p.nx, p.ny),
      SF_RBF: () => F.SF_RBF(pts, nodes, p.ac, p.dc), 'SF_RBF, dc = h/5': () => F.SF_RBF(pts, nodes, p.ac, p.dc / 5),
      SF_RPIM: () => F.SF_RPIM(pts, nodes, p.ac, p.dc), SF_EFG: () => F.SF_EFG(pts, nodes, p.r),
      SF_SPH: () => F.SF_SPH(pts, nodes, p.hsph), SF_RKPM: () => F.SF_RKPM(pts, nodes, p.hrkpm),
    };
    for (const [name, fn] of Object.entries(call)) {
      const S = fn(), tol = tolFor(S.rcond, 1e-9);
      for (let k = 0; k < 6; k++) {
        const d = reld(S[k], g.out[name][k]);
        assert.ok(d <= tol, `${g.id} ${name} output ${k}: ${d.toExponential(2)} > ${tol.toExponential(2)} (rcond ${S.rcond})`);
      }
      if (name === 'SF_RBF, dc = h/5') assert.ok(S.rcond > 1e-3);
    }
  }
});

test('1D forms: against the Python codes on a line and against references that follow another route', () => {
  for (const g of ref.g1d) {
    const p = g.par, xc = g.xc, x = g.x, n = xc.length;
    for (const key of Object.keys(g.out)) {
      const name = key.split(' ')[0], opt = key.includes('=') ? +key.split('=')[1] : null;
      const S = {
        SF_FEMLG_1D: () => F.SF_FEMLG_1D(x, xc), SF_PIM_1D: () => F.SF_PIM_1D(x, xc), SF_RBF_1D: () => F.SF_RBF_1D(x, xc, p.ac, p.dc),
        SF_SPH_1D: () => F.SF_SPH_1D(x, xc, p.hsph), SF_RPIM_1D: () => F.SF_RPIM_1D(x, xc, p.ac, p.dc, opt),
        SF_EFG_1D: () => F.SF_EFG_1D(x, xc, p.r, opt), SF_RKPM_1D: () => F.SF_RKPM_1D(x, xc, p.hrkpm, opt),
        SF_FEM_1D: () => F.SF_FEM_1D(x, xc, opt), SF_HERMITE_1D: () => F.SF_HERMITE_1D(x, xc),
        SF_NURBS_1D: () => F.SF_NURBS_1D(x, g.w, opt, F.SF_NURBS_Knots(n, opt, 1)),
      }[name]();
      // EFG and RKPM references differentiate by finite differences (export_reference.py): looser on dN, ddN
      const fd = name === 'SF_EFG_1D' || name === 'SF_RKPM_1D', tols = fd ? [1e-9, 1e-6, 1e-4] : [1e-9, 1e-9, 1e-8];
      for (let k = 0; k < 3; k++) {
        const d = reld(S[k], g.out[key][k]), tol = tolFor(S.rcond, tols[k]);
        assert.ok(d <= tol, `${g.id} ${key} output ${k}: ${d.toExponential(2)} > ${tol.toExponential(2)}`);
      }
    }
  }
});

test('new 2D codes: SF_FEM, SF_HERMITE, SF_NURBS against tensor products of the 1D references', () => {
  const g = ref.g2n, p = g.par, cpw = p.w.map((w) => [0, 0, w]);
  const call = {
    'SF_FEM p=1': () => F.SF_FEM(g.points, g.nodes, 1), 'SF_FEM p=2': () => F.SF_FEM(g.points, g.nodes, 2),
    SF_HERMITE: () => F.SF_HERMITE(g.points, g.nodes), SF_NURBS: () => F.SF_NURBS(g.points, cpw, p.p, p.q, p.xi, p.eta),
  };
  for (const [name, fn] of Object.entries(call)) { const S = fn(); for (let k = 0; k < 6; k++) assert.ok(reld(S[k], g.out[name][k]) <= 1e-12, name + ' ' + k); }
});

test('the originals: NURBS_SF.m (MSNM 2021) and HERMITE_CON_SF.m, as run in MATLAB R2026a', () => {
  const o = ref.orig.nurbs, cp = o.w.map((w) => [0, 0, w]), S = F.SF_NURBS(o.pts, cp, o.p, o.q, o.xi, o.eta);
  assert.ok(reld(S[0], o.Ri) <= 1e-12); assert.ok(reld(S[1], o.dRds) <= 1e-12); assert.ok(reld(S[2], o.dRdn) <= 1e-12);
  const h = ref.orig.hcon, H = F.SF_HERMITE(h.gp, [[-1, -1], [1, -1], [-1, 1], [1, 1]]);
  assert.ok(reld(H[0], h.N) <= 1e-12); assert.ok(reld(H[3], h.d2s) <= 1e-12); assert.ok(reld(H[4], h.d2sn) <= 1e-12); assert.ok(reld(H[5], h.d2n) <= 1e-12);
});

test('test functions: the table TF of MAIN_CompareSF.py, value and five derivatives', () => {
  ref.tf.name.forEach((name, t) => {
    assert.equal(R.TF[t][0], name);
    for (let k = 0; k < 6; k++) {
      const js = [ref.tf.x.map((x, q) => R.TF[t][k + 1](x, ref.tf.y[q]))];
      assert.ok(reld(js, [ref.tf.out[t][k]]) <= 1e-12, name + ' ' + k);
    }
  });
});

test('1D properties: partition of unity, derivatives against central differences, polynomial reproduction', () => {
  const n = 9, h = 1 / (n - 1), xc = R.Model.linspace(0, 1, n), x = [], e = 1e-5 * h, w1 = xc.map(() => 1);
  for (let i = 0; i < 31; i++) x.push(0.0137 + 0.9713 * i / 30);
  const cases = [
    ['FEMLG', (x) => F.SF_FEMLG_1D(x, xc), 4], ['FEM p=1', (x) => F.SF_FEM_1D(x, xc, 1), 1], ['FEM p=2', (x) => F.SF_FEM_1D(x, xc, 2), 2],
    ['HERMITE', (x) => F.SF_HERMITE_1D(x, xc), 3], ['PIM', (x) => F.SF_PIM_1D(x, xc), 4], ['RPIM m=5', (x) => F.SF_RPIM_1D(x, xc, 1, h, 5), 4],
    ['EFG m=3', (x) => F.SF_EFG_1D(x, xc, 3 * h, 3), 2], ['RKPM k=3', (x) => F.SF_RKPM_1D(x, xc, h, 3), 2], ['SPH', (x) => F.SF_SPH_1D(x, xc, 0.45 * h), 0],
    ['NURBS p=3', (x) => F.SF_NURBS_1D(x, w1, 3, F.SF_NURBS_Knots(n, 3, 1)), 1],
  ];
  for (const [name, f, deg] of cases) {
    const S = f(x), Sp = f(x.map((v) => v + e)), Sm = f(x.map((v) => v - e)), herm = name === 'HERMITE', nurbs = name.startsWith('NURBS');
    for (const row of S[0]) { let s = 0; row.forEach((v, k) => { if (!herm || k % 2 === 0) s += v; }); assert.ok(Math.abs(s - 1) < 1e-12, name + ' PU'); }
    for (const [a, b] of [[0, 1], [1, 2]]) {
      const fd = S[a].map((row, q) => Array.from(row, (_, k) => (Sp[a][q][k] - Sm[a][q][k]) / (2 * e)));
      assert.ok(reld(S[b], fd) < 1e-5, name + ' d' + b + ' vs FD');
    }
    const sites = nurbs ? F.SF_NURBS_Greville(3, F.SF_NURBS_Knots(n, 3, 1)) : xc;
    for (let k = 0; k <= deg; k++) {
      const U = []; sites.forEach((s) => { U.push(Math.pow(s, k)); if (herm) U.push(k ? k * Math.pow(s, k - 1) : 0); });
      x.forEach((xq, q) => {
        let u = 0, u1 = 0, u2 = 0; U.forEach((c, j) => { u += S[0][q][j] * c; u1 += S[1][q][j] * c; u2 += S[2][q][j] * c; });
        assert.ok(Math.abs(u - Math.pow(xq, k)) < 1e-9 && Math.abs(u1 - (k ? k * Math.pow(xq, k - 1) : 0)) < 1e-8
          && Math.abs(u2 - (k > 1 ? k * (k - 1) * Math.pow(xq, k - 2) : 0)) < 1e-7, `${name} reproduces x^${k}`);
      });
    }
  }
});

test('the Explorer model: a fit through the nodes is exact at the nodes, Kronecker delta where the method has it', () => {
  const M = R.Model, x = M.linspace(0, 1, 201);
  for (const id of ['FEM1', 'FEM2', 'FEMLG', 'PIM', 'RPIM']) {
    const r = M.run({ dim: 1, id, n: 9, p: M.defaults(id), sel: 4, fitted: false, tf: R.TF[2], x, uni: null, q: 0 });
    assert.ok(r.KD < 1e-9, id + ' Kronecker delta ' + r.KD);
  }
  for (const id of ['EFG', 'RKPM', 'SPH', 'NURBS']) {
    const a = M.run({ dim: 1, id, n: 9, p: M.defaults(id), sel: 4, fitted: false, tf: R.TF[2], x, uni: null, q: 0 });
    // solved parameters: the curve then passes through the exact values at the nodes (between the nodes it need not
    // improve: SPH still cannot follow a slope); for B-splines the error falls by orders of magnitude
    const b = M.run({ dim: 1, id, n: 9, p: M.defaults(id), sel: 4, fitted: true, tf: R.TF[2], x: M.sites1D(id, 9, M.defaults(id)), uni: null, q: 0 });
    assert.ok(a.KD > 1e-3, id + ' does not interpolate'); assert.ok(b.fitted && b.err < 1e-12, id + ' solved parameters: exact at the nodes ' + b.err);
    if (id === 'NURBS') assert.ok(M.run({ dim: 1, id, n: 9, p: M.defaults(id), sel: 4, fitted: true, tf: R.TF[2], x, uni: null, q: 0 }).err < 1e-2 * a.err);
  }
  const r2 = M.run({ dim: 2, id: 'RKPM', n: 7, p: M.defaults('RKPM'), sel: -1, fitted: false, tf: R.TF[0],
    points: M.linspace(0, 1, 41).map((t) => [t, 0.3]), uni: null, q: 3 });
  assert.ok(r2.err < 1e-9, 'RKPM reproduces the quadratic poly2 and its second derivative in 2D: ' + r2.err);
});
