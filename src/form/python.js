/* ═══════════════════════════════════════════════════════════════
   2D Formulation and Discretization Explorer — a Python script of the chosen formulation (RZFORM.python)
   © 2026 Universiti Teknologi Malaysia - All Rights Reserved. Not covered by any open-source licence.
   Authors: A. R. Zainal Abidin (UTM), A. Y. Mohd Yassin (Heriot-Watt University Malaysia), H. Hirol (UTM),
   M. H. Mokhtaram and M. A. A. Mohd Noor (Universiti Selangor), N. Rasin (MILA University).
   python(model, { doc, shapeName, version, date }) → { text, name }
   The script is cut from one template, src/form/python-template.py, which the build injects as
   RZFORM._py. A line "#@if <condition>" … "#@elif <condition>" … "#@else" … "#@end" keeps the
   lines that follow it only when the condition holds for the current pairing, so the student
   reads the code of one formulation only.
     condition: terms key=value (keys pde, form, geom, gbasis, field, fspace, fbasis, ebc) or a
     flag (phys, mesh, lag, idx, imls, irpim, mq, chol, exact); "!" negates; "&" binds tighter than "|"
     placeholders: {{sec}} the next section number; {{ref:a,b}} " (Eqs. n and m)" with the numbers of
     the equations a, b in the derivation document of the same settings (empty when it has none)
   The script rebuilds the model of the tool from the patch data, assembles the same system,
   checks its numbers against those of the tool, then solves the system and plots the field.
   ═══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var F = root.RZFORM;
  var PAGE = 'https://people.utm.my/arazin/2d-formulation-and-discretization-explorer/';

  /* ── the switches of the template for this model ─────────────── */
  function flags(model) {
    var cfg = model.cfg, md = model.md, geo = md.geo, fld = md.field;
    var fl = {
      pde: md.dof === 1 ? 'heat' : 'stress', form: cfg.form === 'div' ? 'div' : 'galerkin',
      geom: geo.kind, gbasis: geo.mf ? geo.mf.basis : 'none',
      field: fld.kind, fspace: fld.space, fbasis: fld.kind === 'mf' ? (fld.basis || 'mls') : 'none',
      ebc: cfg.form === 'div' ? 'none' : (cfg.ebc || 'direct')
    };
    fl.phys = fl.field === 'mf' && fl.fspace === 'phys';
    fl.mesh = fl.geom === 'fe' || fl.geom === 'mf' || fl.phys;
    fl.lag = fl.geom === 'fe' || fl.field === 'fe';
    fl.idx = fl.geom === 'mf' || (fl.field === 'mf' && fl.fspace === 'param');
    fl.imls = (fl.geom === 'mf' && fl.gbasis === 'mls') || (fl.field === 'mf' && fl.fspace === 'param' && fl.fbasis === 'mls');
    fl.irpim = fl.field === 'mf' && fl.fspace === 'param' && fl.fbasis === 'rpim';
    fl.mq = fl.irpim || (fl.geom === 'mf' && fl.gbasis === 'rbf');
    fl.chol = fl.imls || fl.phys;
    fl.exact = fl.pde === 'heat' && cfg.shape === 'annMin' && !cfg.surf;     // radial conduction in the quarter annulus
    return fl;
  }
  function holds(expr, fl, where) {
    return expr.split('|').some(function (alt) {
      return alt.split('&').every(function (term) {
        term = term.trim();
        var neg = term.charAt(0) === '!', m, v;
        if (neg) term = term.slice(1).trim();
        if ((m = /^(\w+)\s*=\s*(\w+)$/.exec(term))) {
          if (!(m[1] in fl)) throw new Error('python template ' + where + ': unknown key "' + m[1] + '"');
          v = fl[m[1]] === m[2];
        } else {
          if (!/^\w+$/.test(term) || !(term in fl)) throw new Error('python template ' + where + ': unknown flag "' + term + '"');
          v = !!fl[term];
        }
        return neg ? !v : v;
      });
    });
  }
  // the lines of the template that this pairing keeps
  function cut(tpl, fl) {
    var out = [], stack = [], on = true;
    tpl.split('\n').forEach(function (line, k) {
      var m = /^#@(if|elif|else|end)\b\s*(.*)$/.exec(line), where = 'line ' + (k + 1), top, c;
      if (!m) { if (on) out.push(line); return; }
      if (m[1] === 'if') { c = holds(m[2], fl, where); stack.push({ up: on, done: c }); on = on && c; return; }
      top = stack[stack.length - 1];
      if (!top) throw new Error('python template ' + where + ': #@' + m[1] + ' without #@if');
      if (m[1] === 'elif') { c = holds(m[2], fl, where); on = top.up && !top.done && c; top.done = top.done || c; }
      else if (m[1] === 'else') { on = top.up && !top.done; top.done = true; }
      else { stack.pop(); on = top.up; }
    });
    if (stack.length) throw new Error('python template: ' + stack.length + ' #@if not closed');
    return out;
  }

  /* ── Python literals (ASCII only, so the script prints on any console) ── */
  function ascii(s) {
    return String(s).replace(/[‘’′]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, '-')
      .replace(/×/g, 'x').replace(/ξ/g, 'xi').replace(/η/g, 'eta').replace(/…/g, '...')
      .normalize('NFKD').replace(/[^\x20-\x7e]/g, '');
  }
  function pyStr(s) { return "'" + ascii(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'"; }
  function pyNum(x) {
    if (!isFinite(x)) return isNaN(x) ? "float('nan')" : (x > 0 ? "float('inf')" : "-float('inf')");
    var s = String(+x);
    return /^-?\d+$/.test(s) ? s + '.0' : s;
  }
  function pyBool(b) { return b ? 'True' : 'False'; }
  function pyDict(o) { return '{' + Object.keys(o).map(function (k) { return pyStr(k) + ': ' + o[k]; }).join(', ') + '}'; }
  function pad(s, n) { while (s.length < n) s += ' '; return s; }
  function assign(name, lit, note) { var s = name + ' = ' + lit; return note ? pad(s, 31) + '# ' + note : s; }

  /* ── what the script may change: [name, Python literal, comment] ── */
  function settings(model, fl) {
    var cfg = model.cfg, md = model.md, geo = md.geo, fld = md.field, H = F.HEAT, S = F.STRESS, out = [], heat = fl.pde === 'heat';
    function add(name, lit, note) { out.push([name, lit, note]); }
    add('LEVEL', String(md.level), 'refinement level: every knot span split into 2**LEVEL equal parts' + (fl.geom === 'mf' || fl.field === 'mf' ? ' (1 at least)' : ''));
    add('NG', String(md.ng), 'Gauss points per direction in every cell (1 to 6)');
    if (fl.geom === 'fe') add('GEOMETRY_ORDER', String(geo.order), 'elements of the geometry mesh: 1 = Q4, 2 = Q9');
    if (fl.geom === 'mf') add('GEOMETRY_MAP_ORDER', String(geo.mf.auto ? 0 : geo.mf.order), 'basis of the map: 0 = the optimum, 1 = linear, 2 = quadratic');
    if (fl.field === 'fe') add('FIELD_ORDER', String(fld.order), 'elements of the field: 1 = Q4, 2 = Q9');
    if (fl.field === 'mf') add('ALPHA', pyNum(fld.alpha), 'support radius of the field, in node spacings');
    if (fl.form === 'div' && fl.fspace === 'param') {
      add('CELL_LAYOUT', pyStr(cfg.cellMode === 'grid' ? 'grid' : 'node'), "'node': cells around the nodes; 'grid': a regular grid (NDM)");
      add('GAMMA', pyNum(cfg.gamma > 0 ? +cfg.gamma : 1), 'cell size factor: < 1 leaves gaps, > 1 overlaps');
    }
    if (fl.form === 'galerkin' && fl.ebc === 'nitsche') add('NITSCHE_ALPHA', pyNum(md.cfg.alphaN > 0 ? +md.cfg.alphaN : F.NITSCHE_ALPHA), 'alpha_N in beta_N = alpha_N k / h (or E / h): Nitsche stabilization');
    var bc = {}; F.EDGES.forEach(function (e) { bc[e] = pyStr(md.bc[e]); });
    add('BC', pyDict(bc), null);
    add('SOURCE', pyBool(md.src), heat ? 'heat source q_h in the domain' : 'body force {f} in the domain');
    if (heat) {
      add('CONDUCTIVITY', pyNum(H.k), 'k');
      add('PRESCRIBED_T', pyNum(H.Tbar), 'T_bar on the essential edges');
      add('INFLOW', pyNum(H.qbar), 'q_b, heat flowing in through the loaded edges');
      add('HEAT_SOURCE', pyNum(H.s), 'q_h per unit area, when SOURCE is True');
    } else {
      add('E_MODULUS', pyNum(S.E), "E, Young's modulus");
      add('POISSON', pyNum(S.nu), "nu, Poisson's ratio");
      add('THICKNESS', pyNum(S.t), 't');
      add('PRESCRIBED_U', '(' + pyNum(S.ubar) + ', ' + pyNum(S.ubar) + ')', '(u_bar, v_bar) on the essential edges');
      add('PULL', pyNum(S.tbar), 'sigma_n, normal traction on the loaded edges (> 0 pulls outward)');
      add('BODY_FORCE', '(' + pyNum(S.b[0]) + ', ' + pyNum(S.b[1]) + ')', '{f} per unit volume, when SOURCE is True');
    }
    return out;
  }

  /* ── the numbers of the tool for this model ───────────────────── */
  function numbers(model, fl, P) {
    var md = model.md, sys = model.sys, st = model.stats, A = sys.A.a, b = sys.b, nrm = 0, rs = 0, k, ex;
    for (k = 0; k < A.length; k++) nrm += A[k] * A[k];
    for (k = 0; k < b.length; k++) rs += b[k];
    if (fl.form === 'galerkin') {
      var LG = F.localGalerkin(model, P.cell), nl = LG.nodes.length, j0 = Math.min(1, nl - 1);
      ex = LG.ke[0 * LG.nl + md.dof * j0];
    } else ex = model.A.get(md.dof * P.node, md.dof * P.node);
    var out = [['n', String(md.n)], ['size', String(st.n)], ['nnz', String(st.nnz)], ['bandwidth', String(st.bandwidth)],
      ['symmetric', pyBool(st.symmetric)], ['bad', String(model.bad || 0)], ['norm', pyNum(Math.sqrt(nrm))], ['rhs', pyNum(rs)],
      ['area', pyNum(model.area)]];
    if (fl.geom === 'mf') out.push(['map_order', String(md.geo.mf.order)]);
    out.push(['example', pyNum(ex)]);
    return out;
  }

  /* ── the data block ───────────────────────────────────────────── */
  var RULE = '# ' + new Array(99).join('=');
  function dataBlock(model, fl, P, name) {
    var md = model.md, S0 = md.S0, heat = fl.pde === 'heat', set = settings(model, fl), L = [];
    L.push(RULE, '# The model of the tool: written for this pairing', RULE, assign('TITLE', pyStr(P.title)), assign('SCRIPT_NAME', pyStr(name)), '');
    L.push('# The pairing (fixed: the code below was cut for it)');
    L.push(assign('PDE', pyStr(fl.pde), heat ? 'steady heat conduction: one unknown (T) per node' : 'plane stress: two unknowns (u, v) per node'));
    L.push(assign('FORM', pyStr(fl.form), fl.form === 'div' ? 'divergence theorem, one balance per cell' : 'Galerkin weak form'));
    L.push(assign('GEOMETRY', pyStr(fl.geom), ascii(P.geoShort)));
    L.push(assign('FIELD', pyStr(fl.field), ascii(P.fldShort)));
    if (fl.form === 'galerkin') L.push(assign('ESSENTIAL', pyStr(fl.ebc), { direct: 'condensation (partition)', penalty: 'penalty', nitsche: "Nitsche's method", lagrange: 'Lagrange multipliers' }[fl.ebc]));
    L.push('');
    L.push('# Settings you may change (the check against the tool is then skipped)');
    set.forEach(function (s) {
      if (s[0] === 'BC') {
        L.push('# boundary conditions on the edges xi = 0, xi = 1, eta = 0, eta = 1:',
          '#   ' + (heat ? "'ess' prescribed temperature, 'nat' heat inflow q_b, 'zero' insulated" : "'ess' prescribed displacement, 'nat' normal traction sigma_n, 'zero' free"));
      }
      L.push(assign(s[0], s[1], s[2]));
    });
    L.push('');
    L.push('# The shape, before refinement: a NURBS patch; control point (i, j) is entry i * n_eta + j: (x, y, weight)');
    L.push(assign('SHAPE', pyStr(P.shape)));
    L.push(assign('DEGREES', '(' + S0.p + ', ' + S0.q + ')', 'p along xi, q along eta'));
    L.push(assign('KNOTS_XI', '[' + S0.U.map(pyNum).join(', ') + ']'));
    L.push(assign('KNOTS_ETA', '[' + S0.V.map(pyNum).join(', ') + ']'));
    L.push('CONTROL_POINTS = [');
    S0.P.forEach(function (c) { L.push('    (' + pyNum(c[0]) + ', ' + pyNum(c[1]) + ', ' + pyNum(c.length > 2 ? c[2] : 1) + '),'); });
    L.push(']');
    L.push(assign('EXACT_AREA', md.exactArea == null ? 'None' : pyNum(md.exactArea), md.exactArea == null ? 'not known for this shape' : null));
    L.push('');
    L.push('# The worked example of Section 8 (numbered from 0 here, from 1 in the document)');
    L.push(fl.form === 'galerkin' ? assign('EXAMPLE_CELL', String(P.cell), 'cell ' + (P.cell + 1)) : assign('EXAMPLE_NODE', String(P.node), 'node ' + (P.node + 1)));
    L.push('');
    L.push('# The numbers of the tool for this model, to check the script against');
    L.push('TOOL = {');
    L.push('    ' + pyStr('settings') + ': {');
    set.forEach(function (s) { L.push('        ' + pyStr(s[0]) + ': ' + s[1] + ','); });
    L.push('    },');
    numbers(model, fl, P).forEach(function (q) { L.push('    ' + pyStr(q[0]) + ': ' + q[1] + ','); });
    L.push('}');
    return L.join('\n');
  }

  /* ── the docstring at the top ─────────────────────────────────── */
  function header(model, fl, P, opt, file) {
    var cfg = model.cfg, md = model.md, heat = fl.pde === 'heat', D = fl.form === 'div', u = heat ? 'T' : 'u';
    var ess = D ? "collocation rows at the nodes on the edges marked 'ess'"
      : fl.ebc === 'penalty' ? "penalty method on the edges marked 'ess'"
        : fl.ebc === 'nitsche' ? "Nitsche's method (symmetric) on the edges marked 'ess'"
        : fl.ebc === 'lagrange' ? "Lagrange multipliers on the edges marked 'ess'"
          : fl.field === 'mf' ? 'condensation, which this field does not allow (it does not interpolate): the system is shown without it'
            : "condensation (partition of the unknowns) on the edges marked 'ess'";
    var form = D ? 'divergence theorem cell by cell: one balance per cell, one cell per unknown' + (fl.fspace === 'param' ? ', cells ' + (cfg.cellMode === 'grid' ? 'on a regular grid' : 'around the nodes') : ', dual cells in (x, y)')
      : 'Galerkin weak form, assembled cell by cell';
    var L = [
      '"""',
      ascii(P.name) + ': ' + (heat ? 'steady heat conduction' : 'plane stress') + ', ' + (D ? 'divergence theorem cell by cell' : 'Galerkin weak form') + ', on the shape "' + ascii(P.shape) + '".',
      'From the governing equation to the matrix system [K]{' + u + '} = {R}, and one step further: solve it and look at the field.',
      '',
      'Written by the 2D Formulation and Discretization Explorer (rz-tools' + (opt.version ? ' v' + opt.version : '') + ')' + (opt.date ? ' on ' + ascii(opt.date) : '') + ',',
      'for teaching and learning: ' + PAGE,
      'Authors of the tool: ' + ascii(F.CREDIT.authors) + '.',
      '(c) 2026 Universiti Teknologi Malaysia - All Rights Reserved.',
      '',
      'The choices',
      '    problem      ' + (heat ? 'steady heat conduction: the temperature T, one unknown per node' : 'plane stress: the displacements u and v, two unknowns per node'),
      '    form         ' + form,
      '    geometry     ' + ascii(P.geoShort) + ', refinement level ' + md.level,
      '    field        ' + ascii(P.fldShort) + (fl.field === 'mf' ? ', support radius alpha = ' + md.field.alpha : ''),
      '    essential    ' + ess,
      '    method       ' + ascii(P.name),
      '',
      'What the script does (sections and equations of the derivation document of the tool, PDF or LaTeX,',
      'downloaded with the same settings)',
      '    1. builds the patch and refines it, then the geometry map and the shape functions (Sections 4 and 5);',
      '    2. assembles [K] and {R} ' + (D ? 'row by row, one cell balance per unknown' : 'cell by cell') + ' (Section 6)' + (D ? '' : ' and imposes the essential condition (Section 7)') + ';',
      '    3. repeats the worked example of Section 8 and checks the size, sparsity, norm and right-hand side of the',
      '       system against the numbers of the tool (PASS or FAIL);',
      '    4. goes one step further than the tool: solves the system and plots the field' + (fl.exact ? ', with the error against' : '.'),
    ];
    if (fl.exact) L.push('       the exact radial solution of this model when the boundary conditions allow one.');
    L.push('',
      'How to run it (Python 3 with numpy; matplotlib for the figure)',
      '    python ' + file + '               numbers and figure',
      '    python ' + file + ' --no-plots    numbers only',
      '    python ' + file + ' --no-show     save the figure without opening a window',
      '',
      'What to change',
      '    The settings in the block below (LEVEL, NG, BC, the material and the loads); the check against the tool',
      '    is then skipped. The pairing itself is fixed: this file holds the code of this formulation only.',
      '    Download another script from the tool for another geometry, field, form or essential-condition method.',
      '"""');
    return L.join('\n');
  }

  /* ── the script ───────────────────────────────────────────────── */
  function refText(keys, eq) {
    var ns = keys.split(',').map(function (k) { return eq[k.trim()]; }).filter(function (v) { return typeof v === 'number'; });
    if (!ns.length) return '';
    return ns.length === 1 ? ' (Eq. ' + ns[0] + ')' : ' (Eqs. ' + ns.slice(0, -1).join(', ') + ' and ' + ns[ns.length - 1] + ')';
  }
  function python(model, opt) {
    if (!model || model.error) throw new Error('no model');
    if (typeof F._py !== 'string') throw new Error('the Python template is not loaded (RZFORM._py)');
    opt = opt || {};
    var doc = opt.doc || F.notes(model, opt), P0 = doc.py || {}, fl = flags(model), md = model.md, cfg = model.cfg;
    var heat = fl.pde === 'heat', D = fl.form === 'div';
    var P = {
      name: P0.name || 'formulation', shape: P0.shapeName || opt.shapeName || cfg.shape || 'imported patch',
      geoShort: P0.geoShort || md.geo.kind, fldShort: P0.fldShort || md.field.kind,
      cell: P0.cell != null ? P0.cell : 0, node: P0.node != null ? P0.node : F.checks(model).node, eq: P0.eq || {}
    };
    P.title = ascii(P.name) + ' | ' + (heat ? 'steady heat conduction' : 'plane stress') + ' | ' + (D ? 'divergence theorem, cell by cell' : 'Galerkin weak form') + ' | ' + ascii(P.shape);
    var slug = '';      // whole words, 48 characters at most
    ascii(P.name).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).every(function (w) { var s = slug ? slug + '_' + w : w; if (s.length > 48) return false; slug = s; return true; });
    slug = slug || 'formulation';
    var name = 'formulation_' + slug + '_' + fl.pde + '_' + (D ? 'divergence' : 'galerkin');
    var sec = 0, text = cut(F._py, fl).join('\n')
      .replace(/^#@header$/m, function () { return header(model, fl, P, opt, name + '.py'); })
      .replace(/^#@data$/m, function () { return dataBlock(model, fl, P, name); })
      .replace(/\{\{sec\}\}/g, function () { return String(++sec); })
      .replace(/\{\{ref:([\w,\s]+)\}\}/g, function (_, k) { return refText(k, P.eq); })
      .replace(/[ \t]+$/gm, '').replace(/\n{4,}/g, '\n\n\n').replace(/\s*$/, '\n');
    if (/\{\{|#@/.test(text)) throw new Error('python template: an unresolved placeholder or directive is left');
    return { text: text, name: name + '.py' };
  }
  F.python = python;
  F._pyFlags = flags;     // for the tests
})(typeof window !== 'undefined' ? window : globalThis);
