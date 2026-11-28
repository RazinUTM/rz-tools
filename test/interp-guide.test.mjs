// Interpolation Functions Explorer: the teaching content (src/interp/guide.js) is complete in both languages, points at
// things that exist on the page, and says only what the tool shows. Each prediction of Dr RJ is checked against the
// calculation: the option marked correct must hold, and the numbers quoted in its explanation must be the tool's numbers
// for the starting parameters. Run: npm test
// © 2026 Universiti Teknologi Malaysia - All Rights Reserved.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {}; ctx.globalThis = ctx;
for (const f of ['../src/interp/core.js', '../src/interp/guide.js']) vm.runInNewContext(readFileSync(new URL(f, import.meta.url), 'utf8'), ctx);
const { Model: M, TF, Guide: G } = ctx.RZINTERP;
const doc = readFileSync(new URL('../src/interp/doc.html', import.meta.url), 'utf8');
const ui = readFileSync(new URL('../src/interp/ui.js', import.meta.url), 'utf8');
const IDS = M.METHODS.map((m) => m.id);
const pair = (v) => Array.isArray(v) && v.length === 2 && v.every((s) => typeof s === 'string' && s.trim().length > 0);

// the uniform points of the 1D plot (src/interp/ui.js, points1D) and one run of a method, as the tool does it
function pts1D(n) { const Mx = 20 * (n - 1) * Math.max(1, Math.round(12 / (n - 1))), x = [], uni = []; for (let i = 0; i <= Mx; i++) { x.push(i / Mx); uni.push(1); } return { x, uni }; }
function run1(id, tf, n, q, fitted = false) { const P = pts1D(n); return M.run({ dim: 1, id, n, p: M.defaults(id), sel: Math.floor((n - 1) / 2), fitted, tf: TF[tf], x: P.x, uni: P.uni, q }); }
const TFI = Object.fromEntries(TF.map((f, i) => [f[0], i]));

test('guide: every step is complete in English and Malay, and its targets exist', () => {
  assert.equal(G.STEPS.length, 9);
  assert.equal(new Set(G.STEPS.map((s) => s.id)).size, G.STEPS.length, 'step ids are unique');
  for (const s of G.STEPS) {
    assert.ok(pair(s.text) && pair(s.label), s.id + ': text and label');
    if (s.hint) assert.ok(pair(s.hint), s.id + ': hint');
    if (s.intro) assert.ok(pair(s.intro), s.id + ': intro');
    assert.ok(!!s.read !== !!s.ms, s.id + ': a step reads blocks or reaches a milestone');
    for (const id of s.read || []) assert.match(doc, new RegExp('<details id="ix-' + id + '"'), s.id + ': block ix-' + id);
    const [kind, at] = s.go.split(':');
    if (kind === 'doc') assert.match(doc, new RegExp('id="ix-' + at + '"'), s.id + ': go ' + s.go);
    else assert.match(ui, new RegExp('data-at="' + at + '"'), s.id + ': go ' + s.go);
  }
  assert.deepEqual([...G.MILESTONES], [...G.STEPS.filter((s) => s.ms).map((s) => s.ms)]); // copies: the arrays come from the vm realm
  assert.equal(G.STEPS[0].ms, 'x1', 'the guide starts in the tool, not in the notes');
});

test('guide: every control or block named in quotes in a task is a label that exists, in the same language', () => {
  for (const s of G.STEPS) for (const k of [0, 1]) for (const m of s.text[k].matchAll(/“([^”]+)”/g)) {
    const name = m[1];
    assert.ok(ui.includes("'" + name + "'") || ui.includes('>' + name + '<') || doc.includes('>' + name + '<'), `${s.id} [${k ? 'ms' : 'en'}]: “${name}” is not a label of the tool or the notes`);
  }
});

test('guide: every milestone step asks for a prediction first, with one marked option and an explanation', () => {
  for (const s of G.STEPS.filter((x) => x.ms)) {
    const a = s.ask;
    assert.ok(a, s.id + ': has a prediction');
    assert.ok(pair(a.q) && pair(a.why), s.id + ': question and explanation');
    assert.ok(a.opts.length >= 2 && a.opts.length <= 4 && a.opts.every(pair), s.id + ': two to four options');
    assert.ok(Number.isInteger(a.ok) && a.ok >= 0 && a.ok < a.opts.length, s.id + ': the correct option');
    assert.equal(new Set(a.opts.map((o) => o[0])).size, a.opts.length, s.id + ': options differ');
  }
});

test('guide: "Try it in the tool" points at blocks of the notes, with valid settings', () => {
  for (const [id, tr] of Object.entries(G.TRY)) {
    assert.match(doc, new RegExp('<details id="ix-' + id + '"><summary>'), 'block ix-' + id);
    assert.ok(tr.on.length >= 1 && tr.on.every((m) => IDS.includes(m)), id + ': methods');
    assert.ok(Number.isInteger(tr.tf) && tr.tf >= 0 && tr.tf < TF.length, id + ': test function');
    assert.ok([0, 1, 2].includes(tr.q) && tr.n >= 3 && tr.n <= 21, id + ': quantity and nodes');
    assert.ok(pair(tr.say), id + ': description');
  }
  for (const id of Object.values(G.GLOSS)) assert.match(doc, new RegExp('<dt id="' + id + '"'), 'glossary entry ' + id);
});

// ---------------------------------------------------------------- the predictions against the calculation
test('x1: between the nodes FEM quadratic is closer to the exact curve than FEM linear (every test function)', () => {
  for (let tf = 0; tf < TF.length; tf++) assert.ok(run1('FEM2', tf, 7, 0).err < run1('FEM1', tf, 7, 0).err, TF[tf][0]);
});

test('x2: Runge, one global Lagrange element: the error near the ends grows with the nodes while the middle improves', () => {
  const ends = {}, mid = {};
  for (const n of [7, 13, 17]) {
    const r = run1('FEMLG', TFI.runge, n, 0), P = pts1D(n); ends[n] = 0; mid[n] = 0;
    P.x.forEach((x, i) => { const e = Math.abs(r.approx[i] - r.exact[i]); if (x < 0.15 || x > 0.85) ends[n] = Math.max(ends[n], e); else mid[n] = Math.max(mid[n], e); });
  }
  assert.ok(ends[13] > ends[7] && ends[17] > ends[13], 'ends grow');
  assert.ok(mid[13] < mid[7] && mid[17] < mid[13], 'middle falls');
  assert.ok(ends[7] > 0.15 && ends[7] < 0.25 && ends[17] > 0.35 && ends[17] < 0.45, '"about 0.2 at 7 nodes to 0.4 at 17"');
  assert.ok(run1('FEM2', TFI.runge, 13, 0).err < run1('FEMLG', TFI.runge, 13, 0).err, 'FEM quadratic does better');
});

test('x3: MLS, RKPM and SPH do not pass through the nodal values (starting parameters)', () => {
  const kd = (id) => run1(id, TFI.trig, 7, 0).KD;
  for (const id of ['EFG', 'SPH']) assert.ok(kd(id) > 0.005 && kd(id) < 0.02, id + ': "about 0.01"');
  assert.ok(kd('RKPM') > 0.14 && kd('RKPM') < 0.18, 'RKPM: "0.16"');
});

test('x4: SPH is a partition of unity, yet its error in du/dx is about ten times its error in u', () => {
  const u = run1('SPH', TFI.trig, 7, 0), du = run1('SPH', TFI.trig, 7, 1);
  assert.ok(u.PU < 1e-12, 'partition of unity');
  assert.ok(du.err / u.err > 7 && du.err / u.err < 15, '"about ten times"');
  assert.ok(du.err > 0.7 && du.err < 0.9, '"around 80 %"');
});

test('x5: a B-spline with "u at the nodes" misses the values; solved control values fit about a hundred times better', () => {
  const a = run1('NURBS', TFI.trig, 7, 0), b = run1('NURBS', TFI.trig, 7, 0, true);
  assert.ok(a.KD > 0.4 && a.KD < 0.47, '"about 0.44"');
  assert.ok(b.fitted && a.err / b.err > 50 && a.err / b.err < 300, '"about a hundredfold"');
});

test('x6: in 2D, FEM linear along a line between two rows of nodes is straight inside each element', () => {
  const s = M.linspace(0, 1, 101), h = 1 / 6;
  const r = M.run({ dim: 2, id: 'FEM1', n: 7, p: {}, sel: -1, fitted: false, tf: TF[TFI.trig], points: s.map((v) => [v, 0.55]), uni: null, q: 0 });
  let inside = 0, bends = 0;
  for (let i = 1; i < 100; i++) {
    const d2 = Math.abs(r.approx[i - 1] - 2 * r.approx[i] + r.approx[i + 1]), near = Math.abs(s[i] / h - Math.round(s[i] / h)) * h;
    if (near > 0.011) inside = Math.max(inside, d2); else if (d2 > 1e-6) bends++;
  }
  assert.ok(inside < 1e-12, 'linear inside the elements');
  assert.ok(bends > 0, 'bends at the grid lines');
  const c = M.run({ dim: 2, id: 'FEM1', n: 7, p: {}, sel: -1, fitted: false, tf: TF[TFI.trig], points: s.map((v) => [v, 0.5]), uni: null, q: 0 });
  assert.ok(r.err > c.err, 'further from the exact curve than on the row of nodes (half wave)');
});

test('"Try it in the tool": what the descriptions promise', () => {
  assert.ok(run1('EFG', TFI.poly2, 7, 1).err < 1e-10 && run1('RKPM', TFI.poly2, 7, 1).err < 1e-10, 'MLS and RKPM exact for du/dx of a quadratic');
  assert.ok(run1('SPH', TFI.poly2, 7, 1).err > 0.1, 'SPH is not');
  const p = run1('PIM', TFI.runge, 13, 0), g = run1('FEMLG', TFI.runge, 13, 0);
  assert.ok(p.approx.every((v, i) => Math.abs(v - g.approx[i]) < 1e-6) && p.rcond < 1e-8, 'PIM = global Lagrange, small rcond');
  assert.ok(run1('RPIM', TFI.trig, 7, 0).PU < 1e-12 && run1('RBF', TFI.trig, 7, 0).PU > 1e-8, 'RPIM a partition of unity, RBF not');
});
