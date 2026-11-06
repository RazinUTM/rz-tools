// 2D Formulation and Discretization Explorer (form2d): © 2026 Universiti Teknologi Malaysia - All Rights Reserved.
// The Python script of a formulation (RZFORM.python): cut from one template for every pairing, plain ASCII with no
// directive or placeholder left, valid Python, and, when python3 with numpy is available, a script that rebuilds the
// matrix system of the tool (its own check against the numbers of the tool prints ALL CHECKS PASS).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const ctx = { Math, isFinite, NaN, Infinity, Date, Float64Array, Int32Array, Uint8Array, Int8Array, Array, Object, Number, String, Error, JSON };
ctx.globalThis = ctx;
for (const f of ['../src/nurbs/core.js', '../src/geo/core.js', '../src/form/core.js', '../src/form/math.js', '../src/form/notes.js', '../src/form/notes-content.js']) vm.runInNewContext(readFileSync(new URL(f, import.meta.url), 'utf8'), ctx);
const TEMPLATE = readFileSync(new URL('../src/form/python-template.py', import.meta.url), 'utf8');
ctx.RZFORM._py = TEMPLATE;
vm.runInNewContext(readFileSync(new URL('../src/form/python.js', import.meta.url), 'utf8'), ctx);
const F = ctx.RZFORM;

const GEOMS = [{ geom: 'nurbs' }, { geom: 'fe', gOrder: 1 }, { geom: 'fe', gOrder: 2 }, { geom: 'mf', gBasis: 'mls' }, { geom: 'mf', gBasis: 'rbf' }];
const FIELDS = [{ field: 'nurbs' }, { field: 'fe', fOrder: 1 }, { field: 'fe', fOrder: 2 }, { field: 'mf', space: 'param', mfKind: 'mls' }, { field: 'mf', space: 'param', mfKind: 'rpim' }, { field: 'mf', space: 'phys' }];
const BC = { s0: 'nat', s1: 'ess', t0: 'zero', t1: 'zero' };
// every pairing, both problems, both forms, the four essential-condition methods of the Galerkin form
function* configs() {
  for (const g of GEOMS) for (const f of FIELDS) for (const pde of ['heat', 'stress']) {
    for (const ebc of ['direct', 'penalty', 'nitsche', 'lagrange']) yield { ...g, ...f, pde, form: 'galerkin', ebc, shape: 'annMin', level: 1, ng: 2, alpha: 3, bc: BC, source: 1 };
    yield { ...g, ...f, pde, form: 'div', cellMode: 'node', gamma: 1, shape: 'annMin', level: 1, ng: 2, alpha: 3, bc: BC, source: 1 };
  }
}
function script(cfg, i) {
  const m = F.run(cfg);
  return F.python(m, { cell: i % m.md.cells.length, node: (3 * i) % m.md.field.n, shapeName: 'Quarter annulus', version: 'test', date: 'today' });
}

test('every directive of the template names a known key or flag, and the #@if blocks are balanced', () => {
  const fl = F._pyFlags(F.run({ geom: 'nurbs', field: 'nurbs', pde: 'heat', form: 'galerkin', shape: 'annMin', level: 1 }));
  let depth = 0;
  TEMPLATE.split('\n').forEach((line, k) => {
    const m = /^#@(if|elif|else|end)\b\s*(.*)$/.exec(line);
    if (!m) return;
    if (m[1] === 'if') depth++;
    if (m[1] === 'end') depth--;
    assert.ok(depth >= 0, `line ${k + 1}: #@end without #@if`);
    if (m[1] === 'if' || m[1] === 'elif') {
      for (const term of m[2].split(/[|&]/)) {
        const t = term.trim().replace(/^!/, '').trim(), kv = /^(\w+)\s*=\s*(\w+)$/.exec(t);
        assert.ok(kv ? kv[1] in fl : /^\w+$/.test(t) && t in fl, `line ${k + 1}: unknown "${t}"`);
      }
    }
  });
  assert.equal(depth, 0, 'every #@if is closed');
  assert.ok(!/<\/script|<!--/i.test(TEMPLATE), 'the template is inlined in the bundle: no "</script" or "<!--"');
});

test('a script is cut for every pairing: ASCII only, nothing left unresolved, the data of the model and the numbers of the tool in it', () => {
  let i = 0;
  for (const cfg of configs()) {
    const py = script(cfg, i++), t = py.text;
    assert.match(py.name, /^formulation_[a-z0-9_]+_(heat|stress)_(galerkin|divergence)\.py$/);
    assert.ok(!/[^\x09\x0a\x20-\x7e]/.test(t), `non-ASCII character in ${py.name}`);
    assert.ok(!/\{\{|^#@/m.test(t), `unresolved placeholder or directive in ${py.name}`);
    assert.ok(t.startsWith('"""\n') && /\nCONTROL_POINTS = \[\n/.test(t) && /\nTOOL = \{\n/.test(t) && /\ndef main\(\):/.test(t));
    // one formulation only: the code of the other choices is cut away
    assert.equal(/\nclass RBFMap:/.test(t), cfg.geom === 'mf' && cfg.gBasis === 'rbf');
    assert.equal(/\ndef visibility_polygon\(/.test(t), cfg.field === 'mf' && cfg.space === 'phys');
    assert.equal(/\ndef dual_cells\(/.test(t), cfg.form === 'div');
    assert.equal(/\ndef multiplier_segments\(/.test(t), cfg.form === 'galerkin' && cfg.ebc !== 'direct');
    assert.equal((t.match(/^class Field:/gm) || []).length, 1);
    assert.equal((t.match(/^class Geometry:/gm) || []).length, 1);
    // sections numbered 1, 2, ... and equation references to the derivation document
    const secs = [...t.matchAll(/^# (\d+)\. /gm)].map((m) => +m[1]);
    assert.deepEqual(secs, secs.map((_, k) => k + 1));
    assert.ok(/\(Eqs?\. \d+/.test(t), 'equation numbers of the document');
  }
});

const python = spawnSync('python3', ['-c', 'import numpy'], { encoding: 'utf8' });
const HAVE_PY = !python.error, HAVE_NUMPY = HAVE_PY && python.status === 0;

test('every script is valid Python', { skip: !HAVE_PY && 'python3 not found' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'rzpy-'));
  try {
    let i = 0;
    const files = [];
    for (const cfg of configs()) { const py = script(cfg, i); const f = join(dir, `s${i++}_${py.name}`); writeFileSync(f, py.text); files.push(f); }
    const r = spawnSync('python3', ['-I', '-c', 'import sys, ast\nfor f in sys.argv[1:]:\n    ast.parse(open(f).read(), f)', ...files], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the scripts rebuild the matrix system of the tool and solve it', { skip: !HAVE_NUMPY && 'python3 with numpy not found' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'rzpy-'));
  try {
    // one script per geometry, per field, per problem, per form and per essential-condition method, on several shapes
    const pick = [
      { geom: 'nurbs', field: 'nurbs', pde: 'heat', form: 'galerkin', ebc: 'direct', shape: 'annMin', level: 2 },
      { geom: 'fe', gOrder: 2, field: 'fe', fOrder: 2, pde: 'stress', form: 'galerkin', ebc: 'penalty', shape: 'arch', level: 1, ng: 3 },
      { geom: 'mf', gBasis: 'rbf', field: 'mf', space: 'phys', pde: 'stress', form: 'galerkin', ebc: 'lagrange', shape: 'plate', level: 1 },
      { geom: 'nurbs', field: 'mf', space: 'param', mfKind: 'mls', pde: 'heat', form: 'div', cellMode: 'grid', gamma: 1.2, shape: 'cell', level: 1 },
      { geom: 'mf', gBasis: 'mls', field: 'mf', space: 'param', mfKind: 'rpim', pde: 'stress', form: 'div', shape: 'lshape', level: 1 },
      { geom: 'fe', gOrder: 1, field: 'nurbs', pde: 'heat', form: 'galerkin', ebc: 'lagrange', shape: 'blade', level: 1 },
      { geom: 'nurbs', field: 'mf', space: 'phys', pde: 'heat', form: 'div', shape: 'square', level: 2, source: 1 }
    ];
    pick.forEach((c, i) => {
      const cfg = { ng: 2, alpha: 3, bc: { s0: 'ess', s1: 'nat', t0: 'zero', t1: 'nat' }, source: i % 2, ...c };
      const py = script(cfg, i), f = join(dir, py.name);
      writeFileSync(f, py.text);
      const r = spawnSync('python3', ['-I', f, '--no-plots'], { cwd: dir, encoding: 'utf8', timeout: 120000 });
      assert.equal(r.status, 0, `${py.name}\n${r.stdout}\n${r.stderr}`);
      assert.match(r.stdout, /ALL CHECKS PASS/, py.name);
      assert.match(r.stdout, /Solved \(one step further than the tool\)/, py.name);
    });
    // the default model of the tool also meets the exact radial solution, and the error falls with refinement
    const errs = [1, 2].map((level) => {
      const py = script({ geom: 'nurbs', field: 'nurbs', pde: 'heat', form: 'galerkin', ebc: 'direct', shape: 'annMin', level, ng: 2, bc: BC, source: 0 }, 0);
      const f = join(dir, 'exact' + level + '.py'); writeFileSync(f, py.text);
      const r = spawnSync('python3', ['-I', f, '--no-plots'], { cwd: dir, encoding: 'utf8', timeout: 120000 });
      return +/relative L2 error ([0-9.e+-]+)/.exec(r.stdout)[1];
    });
    assert.ok(errs[1] < errs[0] / 3.5 && errs[1] > errs[0] / 4.5, `second-order convergence: ${errs}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
