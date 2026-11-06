/* ═══════════════════════════════════════════════════════════════
   2D Formulation and Discretization Explorer — content of the derivation document (RZFORM.notes)
   © 2026 Universiti Teknologi Malaysia - All Rights Reserved. Not covered by any open-source licence.
   Authors: A. R. Zainal Abidin (UTM), A. Y. Mohd Yassin (Heriot-Watt University Malaysia), H. Hirol (UTM),
   M. H. Mokhtaram and M. A. A. Mohd Noor (Universiti Selangor), N. Rasin (MILA University).
   notes(model, { cell, node, shapeName, version, date }) → a document model for
   RZFORM.notesHTML (print to PDF) and RZFORM.notesTeX (LaTeX source).
   Sections: 1 the four choices and the notation · 2 governing equation, from the
   differential element · 3 integral statement · 4 geometry · 5 field · 6 discretization ·
   7 matrix system and essential conditions · 8 worked example (the selected cell or
   node, Gauss point by Gauss point) · 9 verification · 10 limitations · references.
   The symbolic steps hold for the whole family; every number comes from the model.
   ═══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var F = root.RZFORM, NB = root.RZNURBS, X = F._notes;
  var Doc = X.Doc, fitFig = X.fitFig, Fig = X.Fig, num = X.num, num0 = X.num0, m$ = X.m$, nm = X.nm;
  var EDGE = { s0: '\\xi = 0', s1: '\\xi = 1', t0: '\\eta = 0', t1: '\\eta = 1' };
  var SIDE = ['b', 'r', 't', 'l'], SIDEN = { b: 'bottom', r: 'right', t: 'top', l: 'left' };

  /* ── small helpers ────────────────────────────────────────────── */
  function clampI(v, n) { v = v | 0; return v < 0 ? 0 : v >= n ? n - 1 : v; }
  function el(o) { return o === 2 ? 'Q9 (biquadratic)' : 'Q4 (bilinear)'; }
  function knots(U) { return '\\{' + U.map(function (u) { return num(u, 4); }).join(',\\ ') + '\\}'; }
  function distinctList(U) {
    var dv = NB.distinct(U);
    if (dv.length <= 12) return dv.map(function (u) { return num(u, 4); }).join(',\\ ');
    return dv.slice(0, 5).map(function (u) { return num(u, 4); }).join(',\\ ') + ',\\ \\dots,\\ ' + num(dv[dv.length - 1], 4);
  }
  // the field reproduces linear functions of x, y on this map (same rule as the tests)
  function reproducesLinear(md) {
    var f = md.field, g = md.geo;
    if (f.kind === 'mf') return f.space === 'phys';
    if (f.kind === 'nurbs') return g.kind === 'nurbs';
    return g.kind === 'fe' && f.order >= g.order;
  }
  // where a NURBS / B-spline field interpolates: a direction of degree 1 has hat functions (1 at their Greville point, a knot),
  // a direction of degree 2 or more reaches 1 only at the two ends of the open knot vector
  function nurbsInterp(S) {
    var a = S.p === 1, b = S.q === 1;
    return { all: a && b, xi: a, eta: b, count: (a ? S.nu : Math.min(2, S.nu)) * (b ? S.nv : Math.min(2, S.nv)) };
  }
  // the edges of the patch: running parameter, the edge point at Gauss point a, and the outward normal times dΓ
  // (counter-clockwise traversal; det[J] > 0 keeps the orientation of the parameter square)
  var EDGEP = {
    t0: { run: '\\xi', pt: '(\\xi_a,\\ 0)', n: ['\\partial y/\\partial\\xi', '-\\partial x/\\partial\\xi'] },
    s1: { run: '\\eta', pt: '(1,\\ \\eta_a)', n: ['\\partial y/\\partial\\eta', '-\\partial x/\\partial\\eta'] },
    t1: { run: '\\xi', pt: '(\\xi_a,\\ 1)', n: ['-\\partial y/\\partial\\xi', '\\partial x/\\partial\\xi'] },
    s0: { run: '\\eta', pt: '(0,\\ \\eta_a)', n: ['-\\partial y/\\partial\\eta', '\\partial x/\\partial\\eta'] }
  };
  function matvec(M, x) { var n = M.n, y = new Float64Array(n); for (var i = 0; i < n; i++) { var s = 0; for (var j = 0; j < n; j++) s += M.a[i * n + j] * x[j]; y[i] = s; } return y; }
  function maxAbs(v) { var m = 0; for (var i = 0; i < v.length; i++) m = Math.max(m, Math.abs(v[i])); return m; }
  // Cholesky factorization on a copy: true when the symmetric matrix is positive definite
  function cholOK(M) {
    var n = M.n, L = Float64Array.from(M.a), i, j, k, s2;
    for (j = 0; j < n; j++) {
      s2 = L[j * n + j]; for (k = 0; k < j; k++) s2 -= L[j * n + k] * L[j * n + k];
      if (!(s2 > 0)) return false;
      var dj = Math.sqrt(s2); L[j * n + j] = dj;
      for (i = j + 1; i < n; i++) { var t2 = L[i * n + j]; for (k = 0; k < j; k++) t2 -= L[i * n + k] * L[j * n + k]; L[i * n + j] = t2 / dj; }
    }
    return true;
  }
  // LU with partial pivoting on a copy: ratio of the smallest to the largest pivot (an indicator of singularity)
  function pivotRatio(M) {
    var n = M.n, a = Float64Array.from(M.a), pmin = Infinity, pmax = 0, i, j, k;
    for (k = 0; k < n; k++) {
      var p = k, mx = Math.abs(a[k * n + k]);
      for (i = k + 1; i < n; i++) { var v = Math.abs(a[i * n + k]); if (v > mx) { mx = v; p = i; } }
      if (p !== k) for (j = 0; j < n; j++) { var t = a[k * n + j]; a[k * n + j] = a[p * n + j]; a[p * n + j] = t; }
      pmin = Math.min(pmin, mx); pmax = Math.max(pmax, mx);
      if (mx === 0) continue;
      var piv = a[k * n + k];
      for (i = k + 1; i < n; i++) { var f = a[i * n + k] / piv; if (f === 0) continue; for (j = k + 1; j < n; j++) a[i * n + j] -= f * a[k * n + j]; }
    }
    return pmax > 0 ? pmin / pmax : 0;
  }

  /* ── context shared by the sections ───────────────────────────── */
  function ctx(model, opt) {
    var cfg = model.cfg, md = model.md, der = F.derive(model, 'en'), geo = md.geo, fld = md.field;
    var C = { model: model, cfg: cfg, md: md, opt: opt, d: new Doc(), heat: md.dof === 1, D: cfg.form === 'div', geo: geo, fld: fld, isP: md.space === 'param',
      H: F.HEAT, S: F.STRESS, st: model.stats, sys: model.sys, n: fld.n, ndof: md.n, ng: md.ng, ngE: Math.max(2, md.ng), e: {},
      der: der, mk: der.methodKey, name: der.methodName, nc: md.cells.length };
    C.anyEss = F.EDGES.some(function (e) { return md.bc[e] === 'ess'; });
    C.anyNat = F.EDGES.some(function (e) { return md.bc[e] === 'nat'; });
    C.Uh = C.heat ? '\\hat T' : '\\hat u'; C.Ub = C.heat ? '\\bar T' : '\\bar u';
    C.cell = clampI(opt.cell, md.cells.length);
    C.node = opt.node != null && opt.node >= 0 && opt.node < fld.n ? opt.node : F.checks(model).node;
    C.Dm = F.Dmat(C.S.E, C.S.nu);
    C.lin = reproducesLinear(md); C.iso = F.isoparametric(md);
    C.shapeName = opt.shapeName || cfg.shape || 'imported patch';
    C.method = C.D ? 'collocation' : (C.sys.method || 'none');
    C.unavail = !!C.sys.unavailable;
    C.interp = fld.kind === 'fe' || (fld.kind === 'mf' && fld.basis === 'rpim' && fld.space === 'param') || (fld.kind === 'nurbs' && nurbsInterp(fld.S).all);
    var bx = domainBox(md); C.size = Math.hypot(bx[1] - bx[0], bx[3] - bx[2]) || 1;     // diagonal of the bounding box
    C.checks = F.checks(model);
    var gb = geo.mf ? (geo.mf.basis === 'rbf' ? 'RBF' : 'MLS') : '', go = geo.mf ? (geo.mf.order === 2 ? 'quadratic' : 'linear') : '';
    C.geoShort = geo.kind === 'nurbs' ? 'NURBS patch (exact map)' : geo.kind === 'fe' ? 'finite element mesh of ' + el(geo.order) + ' elements' : 'meshfree map (' + gb + ', ' + go + ' basis)';
    C.fldShort = fld.kind === 'nurbs' ? (fld.rat ? 'NURBS basis of the patch' : 'B-spline basis of the refined knot vectors') : fld.kind === 'fe' ? 'Lagrange ' + el(fld.order) + ' elements'
      : (fld.basis === 'rpim' ? 'RPIM' : 'MLS') + (C.isP ? ' built in the parameter space' : ' built in the physical space');
    C.cellsName = geo.kind === 'nurbs' ? 'knot spans' : geo.kind === 'fe' ? 'elements' : 'cells of the node lattice';
    return C;
  }

  /* ── figures ──────────────────────────────────────────────────── */
  function sampleEdge(md, tag, k) {      // points of a boundary edge of the representation, in the counter-clockwise sense of the square
    var pts = [], o = new Float64Array(6), d = (tag === 's0' || tag === 's1') ? md.geo.dv : md.geo.du;
    function at(t) {
      var u = tag === 's0' ? 0 : tag === 's1' ? 1 : t, v = tag === 't0' ? 0 : tag === 't1' ? 1 : t;
      md.geo.map(u, v, o, u >= 1 ? -1 : 1, v >= 1 ? -1 : 1); pts.push([o[0], o[1]]);
    }
    for (var s = 0; s < d.length - 1; s++) for (var j = 0; j < k; j++) at(d[s] + (d[s + 1] - d[s]) * j / k);
    at(1);
    if (tag === 't1' || tag === 's0') pts.reverse();
    return pts;
  }
  function rimParam(md, u0, u1, v0, v1, k) {   // image of a parameter rectangle, counter-clockwise
    var out = [], o = new Float64Array(6), C4 = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (var s = 0; s < 4; s++) {
      var A = C4[s], B = C4[(s + 1) % 4];
      for (var j = 0; j < k; j++) {
        var u = A[0] + (B[0] - A[0]) * j / k, v = A[1] + (B[1] - A[1]) * j / k;
        md.geo.map(u, v, o, u >= u1 - 1e-12 && u1 >= 1 ? -1 : 1, v >= v1 - 1e-12 && v1 >= 1 ? -1 : 1); out.push([o[0], o[1]]);
      }
    }
    return out;
  }
  // range of det[J] at the side Gauss points where a parameter-space divergence cell computes its flux from the field
  // (the sides on Γ_N carry a known flux); null for the other forms
  function sideDet(C) {
    if (!C.D) return null;
    var lo = Infinity, hi = -Infinity, bc = C.md.bc;
    C.model.rows.forEach(function (r) { if (r.kind === 'cell') r.pts.forEach(function (P) { if (!P.o || (P.tag && bc[P.tag] !== 'ess')) return; var dj = P.o[2] * P.o[5] - P.o[4] * P.o[3]; lo = Math.min(lo, dj); hi = Math.max(hi, dj); }); });
    return isFinite(lo) ? [lo, hi] : null;
  }
  function domainBox(md) {
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    F.EDGES.forEach(function (e) { sampleEdge(md, e, 8).forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); });
    return [x0, x1, y0, y1];
  }
  // the domain with its cells, nodes, boundary conditions and the selected cell (Galerkin) or cell balance (divergence)
  function figDomain(C) {
    var md = C.md, model = C.model, bb = domainBox(md), fg = fitFig(bb[0], bb[1], bb[2], bb[3], 12, 8.6, 0.75), X = fg.X, Y = fg.Y;
    var curved = !(md.geo.kind === 'fe' && md.geo.order === 1), ks = curved ? (C.nc > 120 ? 3 : 6) : 1;
    function P(p) { return [X(p[0]), Y(p[1])]; }
    // integration cells
    if (!C.D) md.cells.forEach(function (c) { fg.add({ t: 'path', pts: rimParam(md, c.u0, c.u1, c.v0, c.v1, ks).map(P), close: true, stroke: 'soft', lw: 0.4 }); });
    else model.dual.forEach(function (c) {
      var pts = c.space === 'phys' ? c.pts : rimParam(md, c.pts[0][0], c.pts[1][0], c.pts[0][1], c.pts[2][1], ks);
      fg.add({ t: 'path', pts: pts.map(P), close: true, stroke: 'grid', lw: 0.4 });
    });
    // selected cell
    if (!C.D) {
      var c = md.cells[C.cell];
      fg.add({ t: 'path', pts: rimParam(md, c.u0, c.u1, c.v0, c.v1, Math.max(ks, 4)).map(P), close: true, stroke: 'gold', fill: 'gold', op: 0.3, lw: 1.1 });
    } else {
      var dc = model.dual[C.node], dp = dc.space === 'phys' ? dc.pts : rimParam(md, dc.pts[0][0], dc.pts[1][0], dc.pts[0][1], dc.pts[2][1], Math.max(ks, 4));
      fg.add({ t: 'path', pts: dp.map(P), close: true, stroke: 'gold', fill: 'gold', op: 0.3, lw: 1.1 });
    }
    // boundary, with the conditions
    F.EDGES.forEach(function (e) {
      var pts = sampleEdge(md, e, 10).map(P), b = md.bc[e];
      fg.add({ t: 'path', pts: pts, stroke: b === 'ess' ? 'ess' : b === 'nat' ? 'nat' : 'ink', lw: b === 'zero' ? 0.8 : 2.0 });
      // label outside the middle of the edge
      var um = e === 's0' ? 0 : e === 's1' ? 1 : 0.5, vm = e === 't0' ? 0 : e === 't1' ? 1 : 0.5, o = md.geo.map(um, vm, null, um >= 1 ? -1 : 1, vm >= 1 ? -1 : 1), nrm = md.geo.edgeNormal(e, um, vm, [0, 0, 0]);
      var lx = X(o[0]) + 0.3 * nrm[0], ly = Y(o[1]) + 0.3 * nrm[1], an = Math.abs(nrm[0]) > Math.abs(nrm[1]) ? (nrm[0] > 0 ? 'w' : 'e') : (nrm[1] > 0 ? 's' : 'n');
      fg.add({ t: 'label', x: lx, y: ly, tex: EDGE[e], anchor: an, size: 'small' });
    });
    // nodes of the field
    var ess = {}; F.essentialNodes(md).forEach(function (q) { ess[q.node] = 1; });
    var r = md.xy.length <= 50 ? 0.06 : md.xy.length <= 200 ? 0.045 : 0.035;
    md.xy.forEach(function (p, I) { fg.add({ t: C.fld.kind === 'nurbs' ? 'sq' : 'dot', x: X(p[0]), y: Y(p[1]), r: r, fill: ess[I] ? 'ess' : 'ink' }); });
    // Gauss points of the selected cell (×)
    var gp = !C.D ? model.gps[C.cell] : (model.rows[C.node].kind === 'cell' ? model.rows[C.node].pts : []);
    gp.forEach(function (q) { fg.add({ t: 'cross', x: X(q.x), y: Y(q.y), r: 0.075, stroke: 'acc', lw: 0.8 }); });
    return fg;
  }
  // the parameter square: cells, nodes in (ξ, η) for parameter-space fields, the selected cell and its Gauss points
  function figParam(C) {
    var md = C.md, model = C.model, fg = fitFig(0, 1, 0, 1, 6.2, 6.2, 0.7), X = fg.X, Y = fg.Y;
    function rect(u0, u1, v0, v1) { return [[X(u0), Y(v0)], [X(u1), Y(v0)], [X(u1), Y(v1)], [X(u0), Y(v1)]]; }
    md.cells.forEach(function (c) { fg.add({ t: 'path', pts: rect(c.u0, c.u1, c.v0, c.v1), close: true, stroke: C.D ? 'soft' : 'grid', lw: 0.4 }); });
    if (C.D && C.isP) model.dual.forEach(function (c) { fg.add({ t: 'path', pts: rect(c.pts[0][0], c.pts[1][0], c.pts[0][1], c.pts[2][1]), close: true, stroke: 'grid', lw: 0.5 }); });
    if (!C.D) { var c = md.cells[C.cell]; fg.add({ t: 'path', pts: rect(c.u0, c.u1, c.v0, c.v1), close: true, stroke: 'gold', fill: 'gold', op: 0.3, lw: 1.1 }); }
    else if (C.isP) { var dc = model.dual[C.node].pts; fg.add({ t: 'path', pts: rect(dc[0][0], dc[1][0], dc[0][1], dc[2][1]), close: true, stroke: 'gold', fill: 'gold', op: 0.3, lw: 1.1 }); }
    fg.add({ t: 'path', pts: rect(0, 1, 0, 1), close: true, stroke: 'ink', lw: 0.9 });
    if (C.isP) {
      var ess = {}; F.essentialNodes(md).forEach(function (q) { ess[q.node] = 1; });
      C.fld.nodesUV.forEach(function (uv, I) { fg.add({ t: C.fld.kind === 'nurbs' ? 'sq' : 'dot', x: X(uv[0]), y: Y(uv[1]), r: 0.05, fill: ess[I] ? 'ess' : 'ink' }); });
    }
    var gp = !C.D ? model.gps[C.cell] : (C.isP && model.rows[C.node].kind === 'cell' ? model.rows[C.node].pts : []);
    gp.forEach(function (q) { fg.add({ t: 'cross', x: X(q.u), y: Y(q.v), r: 0.07, stroke: 'acc', lw: 0.8 }); });
    fg.add({ t: 'label', x: X(0.5), y: Y(0) - 0.12, tex: '\\xi', anchor: 'n', size: 'small' });
    fg.add({ t: 'label', x: X(0) - 0.12, y: Y(0.5), tex: '\\eta', anchor: 'e', size: 'small' });
    fg.add({ t: 'label', x: X(0), y: Y(0) - 0.12, tex: '0', anchor: 'n', size: 'tiny' });
    fg.add({ t: 'label', x: X(1), y: Y(0) - 0.12, tex: '1', anchor: 'n', size: 'tiny' });
    fg.add({ t: 'label', x: X(0) - 0.12, y: Y(1), tex: '1', anchor: 'e', size: 'tiny' });
    return fg;
  }
  // the selected Galerkin cell: left, its parent square with the Gauss points numbered; right, the cell in (x, y) with the
  // local numbers of the nodes whose functions are non-zero in it
  function figZoomCell(C, LG) {
    var md = C.md, c = md.cells[C.cell], rim = rimParam(md, c.u0, c.u1, c.v0, c.v1, 8), GL = NB.GL[C.ng], fg = new Fig(15.4, 6.6);
    var ox = 0.8, oy = 1.0, sz = 4.6, PX = function (s) { return ox + (s + 1) / 2 * sz; }, PY = function (t) { return oy + (t + 1) / 2 * sz; };
    fg.add({ t: 'path', pts: [[PX(-1), PY(-1)], [PX(1), PY(-1)], [PX(1), PY(1)], [PX(-1), PY(1)]], close: true, stroke: 'gold', fill: 'gold', op: 0.25, lw: 1.0 });
    LG.pts.forEach(function (q, g) {
      var a = Math.floor(g / C.ng), b = g % C.ng, x = PX(GL.p[a]), y = PY(GL.p[b]);
      fg.add({ t: 'cross', x: x, y: y, r: 0.11, stroke: 'acc', lw: 0.9 });
      fg.add({ t: 'label', x: x + 0.13, y: y + 0.1, tex: String(g + 1), anchor: 'sw', size: 'tiny' });
    });
    fg.add({ t: 'label', x: PX(0), y: PY(-1) - 0.15, tex: '\\tilde\\xi', anchor: 'n', size: 'small' });
    fg.add({ t: 'label', x: PX(-1) - 0.15, y: PY(0), tex: '\\tilde\\eta', anchor: 'e', size: 'small' });
    fg.add({ t: 'label', x: PX(-1), y: PY(-1) - 0.15, tex: '-1', anchor: 'n', size: 'tiny' });
    fg.add({ t: 'label', x: PX(1), y: PY(-1) - 0.15, tex: '1', anchor: 'n', size: 'tiny' });
    fg.add({ t: 'label', x: PX(-1) - 0.15, y: PY(1), tex: '1', anchor: 'e', size: 'tiny' });
    // right panel: the physical cell, zoomed
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    rim.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    // the window holds the cell and the nodes of its shape functions (within four cell sizes)
    var cs = Math.max(x1 - x0, y1 - y0), ccx = (x0 + x1) / 2, ccy = (y0 + y1) / 2;
    LG.nodes.forEach(function (I) { var p = md.xy[I]; if (Math.abs(p[0] - ccx) < 4 * cs && Math.abs(p[1] - ccy) < 4 * cs) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } });
    var cxm = (x0 + x1) / 2, cym = (y0 + y1) / 2, half = 0.62 * Math.max(x1 - x0, y1 - y0);
    var bx0 = 7.0, by0 = 0.3, bw = 8.1, bh = 6.0, s = Math.min(bw, bh) / (2 * half);
    var X = function (x) { return bx0 + bw / 2 + (x - cxm) * s; }, Y = function (y) { return by0 + bh / 2 + (y - cym) * s; };
    function P(p) { return [X(p[0]), Y(p[1])]; }
    var inBox = function (p) { var X0 = X(p[0]), Y0 = Y(p[1]); return X0 > bx0 && X0 < bx0 + bw && Y0 > by0 && Y0 < by0 + bh; };
    fg.add({ t: 'clip', box: [bx0, by0, bx0 + bw, by0 + bh] });
    md.cells.forEach(function (q) { var r = rimParam(md, q.u0, q.u1, q.v0, q.v1, 4); if (r.some(inBox)) fg.add({ t: 'path', pts: r.map(P), close: true, stroke: 'soft', lw: 0.5 }); });
    F.EDGES.forEach(function (e) { var pts = sampleEdge(md, e, 10); if (pts.some(inBox)) fg.add({ t: 'path', pts: pts.map(P), stroke: md.bc[e] === 'ess' ? 'ess' : md.bc[e] === 'nat' ? 'nat' : 'ink', lw: md.bc[e] === 'zero' ? 0.8 : 2 }); });
    fg.add({ t: 'path', pts: rim.map(P), close: true, stroke: 'gold', fill: 'gold', op: 0.3, lw: 1.2 });
    LG.pts.forEach(function (q) { fg.add({ t: 'cross', x: X(q.x), y: Y(q.y), r: 0.09, stroke: 'acc', lw: 0.8 }); });
    var loc = {}; LG.nodes.forEach(function (I, i) { loc[I] = i + 1; });
    var lab = [];
    md.xy.forEach(function (p, I) { if (inBox(p)) { fg.add({ t: C.fld.kind === 'nurbs' ? 'sq' : 'dot', x: X(p[0]), y: Y(p[1]), r: 0.065, fill: loc[I] ? 'ink' : 'grid' }); if (loc[I]) lab.push([p, loc[I]]); } });
    fg.add({ t: 'unclip' });
    // local numbers pushed away from the centre of the cell, so they do not sit on the Gauss points
    lab.slice(0, 40).forEach(function (L) {
      var dx = X(L[0][0]) - X(cxm), dy = Y(L[0][1]) - Y(cym), r = Math.hypot(dx, dy) || 1, lx = X(L[0][0]) + 0.2 * dx / r, ly = Y(L[0][1]) + 0.2 * dy / r;
      if (lx > bx0 + 0.1 && lx < bx0 + bw - 0.1 && ly > by0 + 0.1 && ly < by0 + bh - 0.1) fg.add({ t: 'label', x: lx, y: ly, tex: String(L[1]), anchor: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'w' : 'e') : (dy > 0 ? 's' : 'n'), size: 'tiny' });
    });
    fg.add({ t: 'path', pts: [[bx0, by0], [bx0 + bw, by0], [bx0 + bw, by0 + bh], [bx0, by0 + bh]], close: true, stroke: 'soft', lw: 0.4 });
    return fg;
  }
  // sparsity pattern of the displayed system; above 60 unknowns the entries are binned (a square per non-empty block)
  function figSparsity(C) {
    var A = C.sys.A, N = A.n, B = Math.min(N, 60), bs = N / B, fg = fitFig(0, B, 0, B, 7.5, 7.5, 0.25), X = fg.X, Y = fg.Y, tol = 1e-13 * (C.st.max || 1), h = 0.5 * fg.s * 0.92;
    fg.add({ t: 'path', pts: [[X(0), Y(0)], [X(B), Y(0)], [X(B), Y(B)], [X(0), Y(B)]], close: true, stroke: 'ink', lw: 0.6 });
    var nf = C.ndof, mark = new Uint8Array(B * B);      // 1 entry, 2 multiplier block, 3 collocation row
    for (var i = 0; i < N; i++) {
      var coll = C.D && C.model.rows[Math.floor(i / C.md.dof)].kind === 'dirichlet';
      for (var j = 0; j < N; j++) {
        if (Math.abs(A.a[i * N + j]) <= tol) continue;
        var k = Math.min(B - 1, Math.floor(i / bs)) * B + Math.min(B - 1, Math.floor(j / bs)), v = i >= nf || j >= nf ? 2 : coll ? 3 : 1;
        if (v > mark[k]) mark[k] = v;
      }
    }
    for (var q = 0; q < B * B; q++) if (mark[q]) fg.add({ t: 'sq', x: X(q % B + 0.5), y: Y(B - Math.floor(q / B) - 0.5), r: h, fill: mark[q] === 2 ? 'acc' : mark[q] === 3 ? 'ess' : 'ink' });
    fg.binned = B < N ? bs : 0;
    return fg;
  }
  // differential elements of Section 2
  function figHeatElement() {
    var fg = new Fig(10.5, 6.6);
    fg.add({ t: 'path', pts: [[3.2, 1.6], [7.2, 1.6], [7.2, 4.8], [3.2, 4.8]], close: true, stroke: 'ink', fill: 'fill', lw: 0.9 });
    fg.add({ t: 'arrow', a: [1.3, 3.2], b: [3.05, 3.2], stroke: 'acc' }); fg.add({ t: 'label', x: 2.15, y: 3.4, tex: 'q_x', anchor: 's' });
    fg.add({ t: 'arrow', a: [7.35, 3.2], b: [9.1, 3.2], stroke: 'acc' }); fg.add({ t: 'label', x: 7.4, y: 3.45, tex: 'q_x + \\frac{\\partial q_x}{\\partial x}\\,dx', anchor: 'sw' });
    fg.add({ t: 'arrow', a: [5.2, 0.25], b: [5.2, 1.45], stroke: 'acc' }); fg.add({ t: 'label', x: 5.4, y: 0.7, tex: 'q_y', anchor: 'w' });
    fg.add({ t: 'arrow', a: [5.2, 4.95], b: [5.2, 6.15], stroke: 'acc' }); fg.add({ t: 'label', x: 5.4, y: 5.75, tex: 'q_y + \\frac{\\partial q_y}{\\partial y}\\,dy', anchor: 'w' });
    fg.add({ t: 'label', x: 5.2, y: 3.2, tex: 'q_h', anchor: 'c' });
    fg.add({ t: 'label', x: 4.1, y: 1.5, tex: 'dx', anchor: 'n' }); fg.add({ t: 'label', x: 3.1, y: 2.3, tex: 'dy', anchor: 'e' });
    fg.add({ t: 'arrow', a: [0.4, 0.4], b: [1.3, 0.4], stroke: 'ink', lw: 0.5 }); fg.add({ t: 'label', x: 1.35, y: 0.4, tex: 'x', anchor: 'w', size: 'tiny' });
    fg.add({ t: 'arrow', a: [0.4, 0.4], b: [0.4, 1.3], stroke: 'ink', lw: 0.5 }); fg.add({ t: 'label', x: 0.4, y: 1.35, tex: 'y', anchor: 's', size: 'tiny' });
    return fg;
  }
  function figStressElement() {
    var fg = new Fig(11.5, 7.2);
    fg.add({ t: 'path', pts: [[3.6, 1.7], [7.6, 1.7], [7.6, 5.2], [3.6, 5.2]], close: true, stroke: 'ink', fill: 'fill', lw: 0.9 });
    // normal stresses
    fg.add({ t: 'arrow', a: [3.45, 3.45], b: [2.0, 3.45], stroke: 'acc' }); fg.add({ t: 'label', x: 2.6, y: 3.65, tex: '\\sigma_{xx}', anchor: 's' });
    fg.add({ t: 'arrow', a: [7.75, 3.45], b: [9.2, 3.45], stroke: 'acc' }); fg.add({ t: 'label', x: 7.8, y: 3.65, tex: '\\sigma_{xx} + \\frac{\\partial \\sigma_{xx}}{\\partial x}\\,dx', anchor: 'sw' });
    fg.add({ t: 'arrow', a: [6.6, 5.35], b: [6.6, 6.7], stroke: 'acc' }); fg.add({ t: 'label', x: 6.8, y: 6.35, tex: '\\sigma_{yy} + \\frac{\\partial \\sigma_{yy}}{\\partial y}\\,dy', anchor: 'w' });
    fg.add({ t: 'arrow', a: [5.6, 1.55], b: [5.6, 0.25], stroke: 'acc' }); fg.add({ t: 'label', x: 5.8, y: 0.55, tex: '\\sigma_{yy}', anchor: 'w' });
    // shear stresses
    fg.add({ t: 'arrow', a: [7.9, 3.85], b: [7.9, 5.0], stroke: 'gold' }); fg.add({ t: 'label', x: 8.05, y: 4.75, tex: '\\sigma_{xy} + \\frac{\\partial \\sigma_{xy}}{\\partial x}\\,dx', anchor: 'w' });
    fg.add({ t: 'arrow', a: [3.3, 3.05], b: [3.3, 1.9], stroke: 'gold' }); fg.add({ t: 'label', x: 3.15, y: 2.4, tex: '\\sigma_{xy}', anchor: 'e' });
    fg.add({ t: 'arrow', a: [3.9, 5.45], b: [5.2, 5.45], stroke: 'gold' }); fg.add({ t: 'label', x: 3.6, y: 5.6, tex: '\\sigma_{yx} + \\frac{\\partial \\sigma_{yx}}{\\partial y}\\,dy', anchor: 'sw' });
    fg.add({ t: 'arrow', a: [7.3, 1.45], b: [6.1, 1.45], stroke: 'gold' }); fg.add({ t: 'label', x: 6.9, y: 1.3, tex: '\\sigma_{yx}', anchor: 'n' });
    // body force
    fg.add({ t: 'arrow', a: [5.0, 3.0], b: [5.95, 3.0], stroke: 'ink', lw: 0.6 }); fg.add({ t: 'label', x: 6.0, y: 3.0, tex: 'f_x', anchor: 'w' });
    fg.add({ t: 'arrow', a: [5.0, 3.0], b: [5.0, 3.95], stroke: 'ink', lw: 0.6 }); fg.add({ t: 'label', x: 5.0, y: 4.0, tex: 'f_y', anchor: 's' });
    fg.add({ t: 'label', x: 4.4, y: 1.6, tex: 'dx', anchor: 'n' }); fg.add({ t: 'label', x: 3.5, y: 4.4, tex: 'dy', anchor: 'e' });
    fg.add({ t: 'arrow', a: [0.4, 0.4], b: [1.3, 0.4], stroke: 'ink', lw: 0.5 }); fg.add({ t: 'label', x: 1.35, y: 0.4, tex: 'x', anchor: 'w', size: 'tiny' });
    fg.add({ t: 'arrow', a: [0.4, 0.4], b: [0.4, 1.3], stroke: 'ink', lw: 0.5 }); fg.add({ t: 'label', x: 0.4, y: 1.35, tex: 'y', anchor: 's', size: 'tiny' });
    return fg;
  }

  /* ═════════════ 0  front matter ═════════════ */
  function front(C) {
    var d = C.d, md = C.md;
    d.title = 'From the governing equation to the matrix system: ' + C.name;
    d.meta.push((C.heat ? 'Steady heat conduction' : 'Plane stress') + ', ' + (C.D ? 'divergence theorem applied cell by cell' : 'Galerkin weak form'));
    d.meta.push('Geometry: ' + C.geoShort + '. Field: ' + C.fldShort + '.');
    d.meta.push('Model: ' + C.shapeName + ', refinement level ' + md.level + ', ' + C.ndof + ' unknowns. Generated by the 2D Formulation and Discretization Explorer' + (C.opt.version ? ' (rz-tools ' + C.opt.version + ')' : '') + (C.opt.date ? ', ' + C.opt.date : '') + '.');
    d.meta.push('Tool by ' + F.CREDIT.authors + '. ' + F.CREDIT.copy);
    d.p('This document derives, step by step, the matrix system of the formulation chosen in the 2D Formulation and Discretization Explorer, in the order of the MSNM textbook ' + d.cite('book') +
      ': the balance law of a differential element gives the governing equation (Section 2); an integral statement replaces it (Section 3); the geometry and the field are approximated (Sections 4 and 5); the integrals become sums over cells and Gauss points (Section 6); and the essential conditions complete the system (Section 7). Section 8 repeats the computation by hand, with numbers, for ' +
      (C.D ? 'the balance of one cell' : 'one integration cell') + ' of the model, and Section 9 checks the assembled matrices against the identities that the derivation predicts. The symbolic steps hold for any model of this family; every number comes from the model shown in the tool.');
  }

  /* ═════════════ 1  the four choices and the notation ═════════════ */
  function secChoices(C) {
    var d = C.d, md = C.md, geo = C.geo, fld = C.fld, H = C.H, S = C.S;
    d.sec('The formulation in four choices');
    d.sub('What was chosen');
    d.p('A numerical method for a partial differential equation is fixed by four decisions: the problem, the integral form, the representation of the geometry and the interpolation of the field. Table 1 lists them for this document, with what each one implies for the matrix system.');
    var ex = md.exactArea, ratio = ex ? C.model.area / ex : null;
    var geoLong = geo.kind === 'nurbs' ? 'NURBS patch of degrees \\(p = ' + geo.Sr.p + '\\), \\(q = ' + geo.Sr.q + '\\), ' + geo.Sr.nu + ' \\(\\times\\) ' + geo.Sr.nv + ' control points after refinement'
      : geo.kind === 'fe' ? 'mesh of ' + geo.M.nel + ' ' + el(geo.order) + ' elements with ' + geo.M.nn + ' nodes on the exact patch'
      : 'meshfree map through ' + geo.mf.nn + ' nodes on the exact patch, ' + (geo.mf.basis === 'rbf' ? 'RBF (multiquadric with a polynomial)' : 'MLS (Gaussian weight)') + ', ' + (geo.mf.order === 2 ? 'quadratic' : 'linear') + ' basis' + (geo.mf.auto ? ' (the optimum order)' : ' (set by hand)');
    var geoCon = geo.kind === 'nurbs' ? 'exact: the map is the shape itself' + (weightsVary(md.S0) ? ', its conic arcs included' : '') + (ex ? '; area ratio ' + nm(ratio, 7) : '')
      : geo.kind === 'fe' ? 'interpolates the exact geometry at the nodes; ' + (geo.order === 1 ? 'chords' : 'parabolas') + ' in between' + (ex ? '; area ratio ' + nm(ratio, 7) : '')
      : 'approximates the node coordinates; boundary error ' + nm(geo.mf.err[geo.mf.order], 2) + ' of the diagonal' + (ex ? '; area ratio ' + nm(ratio, 7) : '');
    var fldLong = fld.kind === 'nurbs' ? (fld.rat ? 'the NURBS basis of the patch' : 'the B-spline basis of the refined knot vectors') + ', ' + fld.S.nu + ' \\(\\times\\) ' + fld.S.nv + ' = ' + C.n + ' functions'
      : fld.kind === 'fe' ? 'Lagrange ' + el(fld.order) + ' elements on the cell partition, ' + C.n + ' nodes'
      : (fld.basis === 'rpim' ? 'RPIM (multiquadric with a linear polynomial)' : 'MLS (quadratic basis)') + ' built in ' + (C.isP ? 'the parameter space \\((\\xi, \\eta)\\)' : 'the physical space \\((x, y)\\)') + ', support \\(\\alpha = ' + fld.alpha + '\\), ' + C.n + ' nodes';
    var fldCon = C.interp ? 'interpolating: the unknowns are nodal values'
      : fld.kind === 'nurbs' ? 'not interpolating in general (Section 5.2): the unknowns are control variables'
      : 'not interpolating: the unknowns are coefficients (nodal parameters), not values of the field at the nodes';
    var ebc = !C.anyEss ? 'none (no essential edge)' : C.D ? 'collocation rows at the nodes on \\(\\Gamma_D\\)' : C.unavail ? 'direct partition, not available for this field (system shown without it)' : { direct: 'direct partition (row-column condensation)', penalty: 'penalty', nitsche: 'Nitsche\'s method (symmetric)', lagrange: 'Lagrange multipliers' }[C.method];
    var rows = [
      ['Problem', C.heat ? 'Steady heat conduction: the temperature \\(T(x,y)\\), one unknown per node' : 'Plane stress: the displacements \\(u(x,y)\\), \\(v(x,y)\\), two unknowns per node',
        C.heat ? '\\(k = ' + H.k + '\\), \\(\\bar T = ' + H.Tbar + '\\), inflow \\(q_b = ' + H.qbar + '\\), \\(q_h = ' + (md.src ? H.s : 0) + '\\)' : '\\(E = ' + S.E + '\\), \\(\\nu = ' + S.nu + '\\), thickness \\(t = ' + S.t + '\\), normal pull \\(\\bar\\sigma_n = ' + S.tbar + '\\), body force ' + (md.src ? '\\(\\{0\\ \\ -1\\}^T\\)' : 'none')],
      ['Integral form', C.D ? 'Divergence theorem on one cell per unknown' : 'Galerkin weak form (Bubnov-Galerkin, \\(w_I = N_I\\))',
        C.D ? 'one balance per cell; \\([K]\\) not symmetric; nodes on \\(\\Gamma_D\\) get collocation rows' : 'symmetric \\([K]\\); the natural conditions enter through integration by parts'],
      ['Geometry', geoLong, geoCon],
      ['Field', fldLong, fldCon],
      ['Integration', C.D ? C.ngE + ' Gauss points on every piece of a cell side' : C.ng + ' \\(\\times\\) ' + C.ng + ' Gauss points in each of the ' + C.nc + ' cells (' + C.cellsName + ')',
        C.D ? 'side pieces split at the knot lines' : 'loaded edges: ' + C.ngE + ' points per piece'],
      ['Essential conditions', ebc, C.anyEss ? (C.D ? 'square system, ' + C.ndof + ' \\(\\times\\) ' + C.ndof : 'displayed system ' + C.sys.size + ' \\(\\times\\) ' + C.sys.size) : 'the system stays singular'],
      ['Name of the pairing', C.name, C.der.method]
    ];
    d.table({ cols: [{ a: 'p', w: 0.17 }, { a: 'p', w: 0.37 }, { a: 'p', w: 0.42 }], head: ['Choice', 'In this document', 'What follows'], rows: rows, cap: 'The four choices (and their details) behind this document.', size: 'small' });

    d.sub('Three coordinate systems');
    d.p('Three coordinate systems are kept apart throughout. The **physical** coordinates \\((x, y)\\) describe the domain \\(\\Omega\\) and its boundary \\(\\Gamma\\). The **parameter** coordinates \\((\\xi, \\eta)\\) range over the unit square \\(\\widehat\\Omega = [0,1]^2\\); every geometry representation in this document is a map from this square onto \\(\\Omega\\) (Section 4). The **parent** coordinates \\((\\tilde\\xi, \\tilde\\eta) \\in [-1,1]^2\\) belong to one integration cell and carry its Gauss points. A Gauss point is therefore mapped twice:');
    C.e.two = d.eq('(\\tilde\\xi,\\tilde\\eta)\\in[-1,1]^2\\ \\xrightarrow{\\ \\text{affine}\\ }\\ (\\xi,\\eta)\\in\\widehat\\Omega_e\\ \\xrightarrow{\\ \\text{geometry map}\\ }\\ (x,y)\\in\\Omega_e, \\qquad \\xi = \\xi_e + \\frac{1+\\tilde\\xi}{2}\\,\\Delta\\xi_e, \\quad \\eta = \\eta_e + \\frac{1+\\tilde\\eta}{2}\\,\\Delta\\eta_e');
    d.p('where \\(\\widehat\\Omega_e = [\\xi_e, \\xi_e + \\Delta\\xi_e] \\times [\\eta_e, \\eta_e + \\Delta\\eta_e]\\) is the parameter rectangle of cell \\(e\\) and \\(\\Omega_e\\) its image.' +
      (C.isP ? ' The shape functions of this pairing are built in the parameter square and carried to \\((x, y)\\) by the geometry map.' : ' The shape functions of this pairing are built directly in \\((x, y)\\); the parameter square only places the integration points.'));

    d.sub('Symbols');
    d.p('Table 2 lists the symbols. They are the same for every pairing in the tool, so that FEM, IGA, EFG, N-RPIM and NDM can be read side by side; where a paper uses another symbol, the table says so.');
    d.table({ cols: [{ a: 'p', w: 0.27 }, { a: 'p', w: 0.71 }], head: ['Symbol', 'Meaning'], rows: F.SYMBOLS.map(function (r) { return [m$(r[0]), r[1]]; }), cap: 'Symbols used in this document (and in every pairing of the tool).', size: 'small' });

    d.sub('Conventions');
    d.list([
      'Matrices are written in square brackets, \\([K]\\), and column vectors in braces, \\(\\{' + C.Uh + '\\}\\); \\(\\{N\\}\\) is the row of shape functions, as in the textbook ' + d.cite('book') + '. A superscript \\(T\\) transposes.',
      'Derivatives are written as fractions, \\(\\partial T/\\partial x\\), never with commas or primes.',
      'Global indices \\(I, J = 1, \\dots, n\\) number the unknowns and the rows and columns of \\([K]\\); local indices \\(i, j\\) number the shape functions that are non-zero in one cell; \\(e\\) numbers the cells. Every index starts at 1, as in the tool.',
      'Sums are written explicitly; a repeated index does not imply a sum.',
      C.heat ? 'The domain has unit thickness, so \\(d\\Omega = dx\\,dy\\) is an area and \\(d\\Gamma\\) a length.' : 'The plate has thickness \\(t\\); volume integrals carry \\(t\\,d\\Omega\\) and boundary integrals \\(t\\,d\\Gamma\\).'
    ]);
  }

  /* ═════════════ 2  governing equation ═════════════ */
  function secGoverning(C) {
    var d = C.d, md = C.md, H = C.H, S = C.S, e = C.e;
    d.sec('Governing equation and boundary conditions');
    if (C.heat) {
      d.sub('Energy balance of a differential element');
      d.p('Consider a differential element of size \\(dx \\times dy\\) and unit thickness inside the body (Figure ' + (d.nfig + 1) + '). Heat is conducted through its four faces with the heat fluxes \\(q_x\\) and \\(q_y\\) (heat per unit time and unit area of face), and heat is generated inside it at the rate \\(q_h\\) per unit volume. Across the element each flux changes by the first term of its Taylor series: the flux through the face at \\(x + dx\\) is \\(q_x + (\\partial q_x/\\partial x)\\,dx\\).');
      d.fig(figHeatElement(), 'Differential element for heat conduction: heat fluxes on the four faces and heat generation \\(q_h\\) inside, as in the textbook ' + d.cite('book') + '.');
      d.p('Conservation of energy requires the rate of increase of internal energy of the element to equal the net heat conducted into it plus the heat generated inside it. With density \\(\\rho\\) and specific heat \\(C\\), the rate of increase of internal energy is');
      var e1 = d.eq('Q_E = \\rho C\\,\\frac{\\partial T}{\\partial t}\\,dx\\,dy');
      d.p('Balancing the heat entering through the face at \\(x\\) against the heat leaving through the face at \\(x + dx\\) gives the net inflow in the \\(x\\) direction,');
      var e2 = d.eq('Q_x = q_x\\,dy - \\left(q_x + \\frac{\\partial q_x}{\\partial x}\\,dx\\right)dy = -\\frac{\\partial q_x}{\\partial x}\\,dx\\,dy');
      d.p('and, in the same way, in the \\(y\\) direction,');
      var e3 = d.eq('Q_y = q_y\\,dx - \\left(q_y + \\frac{\\partial q_y}{\\partial y}\\,dy\\right)dx = -\\frac{\\partial q_y}{\\partial y}\\,dx\\,dy');
      d.p('The heat generated inside the element is \\(Q_h = q_h\\,dx\\,dy\\). The balance \\(Q_E = Q_x + Q_y + Q_h\\), with (' + e1 + ')-(' + e3 + ') and divided by \\(dx\\,dy\\), gives');
      var e4 = d.eq('\\rho C\\,\\frac{\\partial T}{\\partial t} = -\\frac{\\partial q_x}{\\partial x} - \\frac{\\partial q_y}{\\partial y} + q_h');
      d.p('Equation (' + e4 + ') has three unknown functions, \\(T\\), \\(q_x\\) and \\(q_y\\). Fourier\'s law of conduction relates the fluxes to the temperature gradient,');
      var e5 = d.eq('q_x = -k_x\\,\\frac{\\partial T}{\\partial x}, \\qquad q_y = -k_y\\,\\frac{\\partial T}{\\partial y}');
      d.p('where \\(k_x\\) and \\(k_y\\) are the thermal conductivities; the minus sign makes heat flow from hot to cold. Differentiating (' + e5 + ') once and inserting it into (' + e4 + '),');
      d.eq('\\rho C\\,\\frac{\\partial T}{\\partial t} = \\frac{\\partial}{\\partial x}\\!\\left(k_x\\frac{\\partial T}{\\partial x}\\right) + \\frac{\\partial}{\\partial y}\\!\\left(k_y\\frac{\\partial T}{\\partial y}\\right) + q_h');
      d.p('In a steady state the temperature no longer changes with time, the left-hand side vanishes, and the governing equation is');
      e.pde = d.eq('\\frac{\\partial}{\\partial x}\\!\\left(k_x\\frac{\\partial T}{\\partial x}\\right) + \\frac{\\partial}{\\partial y}\\!\\left(k_y\\frac{\\partial T}{\\partial y}\\right) = -q_h \\qquad \\text{in } \\Omega');
      d.p('For the discretization it is convenient to write (' + e.pde + ') with the operator vector \\(\\{\\partial\\}\\) and the conductivity matrix \\([E]\\):');
      e.op = d.eq('\\{\\partial\\}[E]\\{\\partial\\}^T T = -q_h, \\qquad \\{\\partial\\} = \\begin{Bmatrix}\\dfrac{\\partial}{\\partial x} & \\dfrac{\\partial}{\\partial y}\\end{Bmatrix}, \\qquad [E] = \\begin{bmatrix}k_x & 0\\\\ 0 & k_y\\end{bmatrix}');
      d.p('Read from right to left, \\(\\{\\partial\\}^T T\\) is the temperature gradient, \\([E]\\{\\partial\\}^T T = -\\{q_x\\ \\ q_y\\}^T\\) is minus the heat flux vector, and \\(\\{\\partial\\}\\) takes its divergence. In this model the material is isotropic, \\(k_x = k_y = k = ' + H.k + '\\), and the heat generation is \\(q_h = ' + (md.src ? H.s : 0) + '\\).');
      d.sub('Boundary conditions');
      d.p('Equation (' + e.pde + ') is of second order and needs one condition at every point of the boundary \\(\\Gamma\\). On the part \\(\\Gamma_N\\) the heat flux through the boundary is prescribed (natural, or Neumann, condition); on the part \\(\\Gamma_D\\) the temperature is prescribed (essential, or Dirichlet, condition):');
      e.bc = d.eq('\\left(k_x\\frac{\\partial T}{\\partial x}\\right)\\!\\Big|_b\\, n_x + \\left(k_y\\frac{\\partial T}{\\partial y}\\right)\\!\\Big|_b\\, n_y = q_b \\quad \\text{on } \\Gamma_N, \\qquad T\\big|_b = \\bar T \\quad \\text{on } \\Gamma_D');
      d.p('Here \\(n_x\\) and \\(n_y\\) are the components of the outward unit normal and \\(|_b\\) means evaluated on the boundary. By Fourier\'s law the left-hand side of the natural condition is \\(-(q_x n_x + q_y n_y)\\), the heat flowing into the domain per unit length of boundary, so \\(q_b > 0\\) is an inflow and \\(q_b = 0\\) an insulated edge. The same combination of derivatives and normal components appears when the weighted equation is integrated by parts (Section 3); this is why the condition is called natural: the integral form contains it by itself, whereas the essential condition has to be imposed on the unknowns (Section 7).');
    } else {
      d.sub('Equilibrium of a differential element');
      d.p('Consider a differential element \\(dx \\times dy\\) of a thin plate of thickness \\(t\\), loaded in its own plane (Figure ' + (d.nfig + 1) + '). The normal stresses \\(\\sigma_{xx}\\), \\(\\sigma_{yy}\\) and the shear stresses \\(\\sigma_{xy}\\), \\(\\sigma_{yx}\\) act on its faces and change across the element by the first terms of their Taylor series; \\(f_x\\) and \\(f_y\\) are the body forces per unit volume. For a body at rest the forces in each direction sum to zero. In the \\(x\\) direction, with the thickness common to every term and cancelled,');
      d.fig(figStressElement(), 'Differential element for plane stress: normal stresses (blue), shear stresses (gold) and body forces, as in the textbook ' + d.cite('book') + '.');
      var s1 = d.eq('\\sum F_x = \\left(\\sigma_{xx} + \\frac{\\partial\\sigma_{xx}}{\\partial x}\\,dx - \\sigma_{xx}\\right)dy + \\left(\\sigma_{yx} + \\frac{\\partial\\sigma_{yx}}{\\partial y}\\,dy - \\sigma_{yx}\\right)dx + f_x\\,dx\\,dy = 0');
      d.p('which, after cancelling and dividing by \\(dx\\,dy\\), gives the first equation; the \\(y\\) direction gives the second in the same way:');
      var s2 = d.eq('\\frac{\\partial\\sigma_{xx}}{\\partial x} + \\frac{\\partial\\sigma_{yx}}{\\partial y} + f_x = 0, \\qquad \\frac{\\partial\\sigma_{xy}}{\\partial x} + \\frac{\\partial\\sigma_{yy}}{\\partial y} + f_y = 0');
      d.p('The balance of moments about the centre of the element gives \\(\\sigma_{xy} = \\sigma_{yx}\\), so three stress components remain. Collecting them in \\(\\{\\sigma\\} = \\{\\sigma_{xx}\\ \\ \\sigma_{yy}\\ \\ \\sigma_{xy}\\}^T\\), equations (' + s2 + ') read');
      e.eqs = d.eq('[\\partial]\\{\\sigma\\} = -\\{f\\}, \\qquad [\\partial] = \\begin{bmatrix}\\dfrac{\\partial}{\\partial x} & 0 & \\dfrac{\\partial}{\\partial y}\\\\[6pt] 0 & \\dfrac{\\partial}{\\partial y} & \\dfrac{\\partial}{\\partial x}\\end{bmatrix}, \\qquad \\{f\\} = \\begin{Bmatrix}f_x\\\\ f_y\\end{Bmatrix}');
      d.p('with the differential operator matrix \\([\\partial]\\). Equation (' + e.eqs + ') has three unknown stresses but two equations; it is closed by the kinematic and the constitutive relations. With \\(u\\) and \\(v\\) the displacements in \\(x\\) and \\(y\\), the strains are');
      var s4 = e.kin = d.eq('\\varepsilon_{xx} = \\frac{\\partial u}{\\partial x}, \\quad \\varepsilon_{yy} = \\frac{\\partial v}{\\partial y}, \\quad \\gamma_{xy} = \\frac{\\partial u}{\\partial y} + \\frac{\\partial v}{\\partial x} \\qquad\\Longleftrightarrow\\qquad \\{\\varepsilon\\} = \\begin{Bmatrix}\\varepsilon_{xx}\\\\ \\varepsilon_{yy}\\\\ \\gamma_{xy}\\end{Bmatrix} = [\\partial]^T\\{u\\}, \\quad \\{u\\} = \\begin{Bmatrix}u\\\\ v\\end{Bmatrix}');
      d.p('where \\(\\gamma_{xy}\\) is the engineering shear strain, twice the tensor component \\(\\varepsilon_{xy}\\). The operator in (' + s4 + ') is the transpose of the one in (' + e.eqs + '). In plane stress the stresses through the thickness vanish, \\(\\sigma_{zz} = \\sigma_{xz} = \\sigma_{yz} = 0\\), and Hooke\'s law for an isotropic material with Young\'s modulus \\(E\\) and Poisson\'s ratio \\(\\nu\\) gives');
      var s5 = e.Emat = d.eq('\\{\\sigma\\} = [E]\\{\\varepsilon\\}, \\qquad [E] = \\frac{E}{1-\\nu^2}\\begin{bmatrix}1 & \\nu & 0\\\\ \\nu & 1 & 0\\\\ 0 & 0 & \\dfrac{1-\\nu}{2}\\end{bmatrix} = \\begin{bmatrix}E_{11} & E_{12} & 0\\\\ E_{12} & E_{22} & 0\\\\ 0 & 0 & E_{33}\\end{bmatrix}');
      d.p('where \\(E_{33} = E/(2(1+\\nu))\\) is the shear modulus. Inserting (' + s4 + ') into (' + s5 + ') and the result into (' + e.eqs + ') gives the equilibrium equations in terms of the displacements:');
      e.pde = d.eq('[\\partial][E][\\partial]^T\\{u\\} = -\\{f\\} \\qquad \\text{in } \\Omega');
      d.p('In this model \\(E = ' + S.E + '\\), \\(\\nu = ' + S.nu + '\\), \\(t = ' + S.t + '\\), so \\(E_{11} = E_{22} = ' + num(C.Dm[0], 5) + '\\), \\(E_{12} = ' + num(C.Dm[1], 5) + '\\), \\(E_{33} = ' + num(C.Dm[8], 5) + '\\); the body force is ' + (md.src ? '\\(\\{f\\} = \\{0\\ \\ -1\\}^T\\)' : 'zero') + '.');
      d.sub('Boundary conditions');
      d.p('On the part \\(\\Gamma_N\\) of the boundary the traction (force per unit area of the boundary surface) is prescribed; on the part \\(\\Gamma_D\\) the displacements are:');
      e.bc = d.eq('\\begin{Bmatrix}\\sigma_{xx}n_x + \\sigma_{yx}n_y\\\\ \\sigma_{xy}n_x + \\sigma_{yy}n_y\\end{Bmatrix}\\!\\Bigg|_b = [n]\\{\\sigma\\}\\big|_b = \\{\\bar b\\} \\ \\ \\text{on } \\Gamma_N, \\qquad u\\big|_b = \\bar u,\\ \\ v\\big|_b = \\bar v \\ \\ \\text{on } \\Gamma_D, \\qquad [n] = \\begin{bmatrix}n_x & 0 & n_y\\\\ 0 & n_y & n_x\\end{bmatrix}');
      d.p('The normal matrix \\([n]\\) has the pattern of \\([\\partial]\\), with each derivative replaced by the corresponding component of the outward unit normal; it is what the divergence theorem makes of \\([\\partial]\\) (Section 3). On a loaded edge of this model the traction is a normal pull, \\(\\{\\bar b\\} = \\bar\\sigma_n\\,\\{n_x\\ \\ n_y\\}^T\\) with \\(\\bar\\sigma_n = ' + S.tbar + '\\); the essential edges are fixed, \\(\\bar u = \\bar v = 0\\). The textbook ' + d.cite('book') + ' writes \\(\\{b\\}\\) both for the traction and for the boundary vector of an element; here the prescribed traction is \\(\\{\\bar b\\}\\), and \\(\\{b\\}\\) is kept for the boundary vector of a cell (Section 6).');
    }
    d.sub('The boundary of this model');
    d.p('The four edges of the domain are named by the parameter coordinate that is constant along them (Section 4). Table ' + (d.ntab + 1) + ' lists their conditions.');
    var rows = F.EDGES.map(function (e2) {
      var b = md.bc[e2], kind = b === 'ess' ? 'essential (Dirichlet)' : b === 'nat' ? 'natural, loaded' : 'natural, zero';
      var val = C.heat ? (b === 'ess' ? '\\(T = \\bar T = ' + H.Tbar + '\\)' : b === 'nat' ? '\\(q_b = ' + H.qbar + '\\) (inflow)' : '\\(q_b = 0\\) (insulated)')
        : (b === 'ess' ? '\\(u = v = 0\\) (fixed)' : b === 'nat' ? '\\(\\{\\bar b\\} = \\bar\\sigma_n\\,\\{n_x\\ \\ n_y\\}^T\\) (normal pull)' : '\\(\\{\\bar b\\} = \\{0\\}\\) (free)');
      return [m$(EDGE[e2]), m$(b === 'ess' ? '\\Gamma_D' : '\\Gamma_N'), kind, val];
    });
    d.table({ cols: [{ a: 'l' }, { a: 'l' }, { a: 'l' }, { a: 'l' }], head: ['Edge', 'Part', 'Condition', 'Prescribed'], rows: rows, cap: 'Boundary conditions of the model.' });
  }

  /* ═════════════ 3  integral statement ═════════════ */
  function secIntegral(C) {
    var d = C.d, e = C.e;
    d.sec(C.D ? 'From the governing equation to cell balances' : 'From the governing equation to the weak form');
    if (!C.D) {
      d.sub('Approximation and residual');
      if (C.heat) {
        d.p('The temperature is approximated by \\(n\\) shape functions with unknown coefficients; how the shape functions are built is the subject of Sections 4 and 5:');
        e.approx = d.eq('T(x,y) \\approx T^h(x,y) = \\sum_{J=1}^{n} N_J(x,y)\\,\\hat T_J = \\{N\\}\\{\\hat T\\}');
        d.p('Inserted into (' + e.op + '), the approximation leaves a residual, because a finite combination of shape functions cannot satisfy the differential equation at every point:');
        e.res = d.eq('\\mathcal{R}(x,y) = \\{\\partial\\}[E]\\{\\partial\\}^T T^h + q_h \\neq 0');
        d.p('There are \\(n\\) unknowns but one equation. The method of weighted residuals obtains \\(n\\) equations by requiring the residual to vanish in a weighted average, for \\(n\\) independent weight functions \\(w_I\\):');
        e.wr = d.eq('\\int_\\Omega w_I\\,\\mathcal{R}\\,d\\Omega = \\int_\\Omega w_I\\left[\\frac{\\partial}{\\partial x}\\!\\left(k\\frac{\\partial T^h}{\\partial x}\\right) + \\frac{\\partial}{\\partial y}\\!\\left(k\\frac{\\partial T^h}{\\partial y}\\right) + q_h\\right]d\\Omega = 0, \\qquad I = 1,\\dots,n');
        d.p('In the Bubnov-Galerkin method the weight functions are the shape functions themselves, \\(w_I = N_I\\). The residual is not zero at the points of the domain; it is orthogonal to every shape function.');
      } else {
        d.p('The displacements are approximated by \\(n\\) shape functions per component, \\(\\{u^h\\} = [N]\\{\\hat u\\}\\) (Section 5). Inserted into (' + e.pde + '), the approximation leaves a vector residual,');
        e.res = d.eq('\\{\\mathcal{R}\\} = [\\partial][E][\\partial]^T\\{u^h\\} + \\{f\\} \\neq \\{0\\}');
        d.p('and the Galerkin method weights it with the transposed shape-function matrix and integrates over the volume of the plate, which gives \\(2n\\) equations:');
        e.wr = d.eq('\\int_\\Omega [N]^T\\Big([\\partial][E][\\partial]^T\\{u^h\\} + \\{f\\}\\Big)\\,t\\,d\\Omega = \\{0\\}');
        d.p('Each column of \\([N]^T\\) is a weight vector \\(\\{w\\} = \\{w_u\\ \\ w_v\\}^T\\); for node \\(I\\) the two columns are \\(\\{N_I\\ \\ 0\\}^T\\) and \\(\\{0\\ \\ N_I\\}^T\\).');
      }
      d.sub('Integration by parts in two dimensions');
      if (C.heat) {
        d.p('Equation (' + e.wr + ') contains second derivatives of \\(T^h\\), so the shape functions would have to be continuous with continuous first derivatives across the cells. Integration by parts moves one derivative onto the weight function. The product rule gives, for each direction,');
        var p1 = d.eq('w_I\\,\\frac{\\partial}{\\partial x}\\!\\left(k\\frac{\\partial T^h}{\\partial x}\\right) = \\frac{\\partial}{\\partial x}\\!\\left(w_I\\,k\\frac{\\partial T^h}{\\partial x}\\right) - k\\frac{\\partial w_I}{\\partial x}\\frac{\\partial T^h}{\\partial x}, \\qquad w_I\\,\\frac{\\partial}{\\partial y}\\!\\left(k\\frac{\\partial T^h}{\\partial y}\\right) = \\frac{\\partial}{\\partial y}\\!\\left(w_I\\,k\\frac{\\partial T^h}{\\partial y}\\right) - k\\frac{\\partial w_I}{\\partial y}\\frac{\\partial T^h}{\\partial y}');
        d.p('The divergence theorem (Gauss\'s theorem in the plane) turns the integral of the first terms into a boundary integral: for any differentiable vector field \\((F_x, F_y)\\),');
        e.gauss = d.eq('\\int_\\Omega\\left(\\frac{\\partial F_x}{\\partial x} + \\frac{\\partial F_y}{\\partial y}\\right)d\\Omega = \\oint_\\Gamma\\left(F_x\\,n_x + F_y\\,n_y\\right)d\\Gamma');
        d.p('With \\(F_x = w_I\\,k\\,\\partial T^h/\\partial x\\) and \\(F_y = w_I\\,k\\,\\partial T^h/\\partial y\\), equations (' + p1 + ') and (' + e.gauss + ') turn (' + e.wr + ') into');
        e.ibp = d.eq('-\\int_\\Omega\\left(k\\frac{\\partial w_I}{\\partial x}\\frac{\\partial T^h}{\\partial x} + k\\frac{\\partial w_I}{\\partial y}\\frac{\\partial T^h}{\\partial y}\\right)d\\Omega + \\oint_\\Gamma w_I\\left(k\\frac{\\partial T^h}{\\partial x}\\,n_x + k\\frac{\\partial T^h}{\\partial y}\\,n_y\\right)d\\Gamma + \\int_\\Omega w_I\\,q_h\\,d\\Omega = 0');
        d.p('The bracket in the boundary integral is the left-hand side of the natural condition (' + e.bc + '): the heat flowing into the domain. On \\(\\Gamma_N\\) it is replaced by the prescribed \\(q_b\\). ' + gammaD(C));
        d.sub('The weak form');
        var rD = C.anyEss ? ' + \\int_{\\Gamma_D} N_I\\,\\lambda\\,d\\Gamma' : '';
        d.p('With \\(w_I = N_I\\) and the boundary term split as above, the weak form reads');
        e.weak = d.eq('\\int_\\Omega\\left(k\\frac{\\partial N_I}{\\partial x}\\frac{\\partial T^h}{\\partial x} + k\\frac{\\partial N_I}{\\partial y}\\frac{\\partial T^h}{\\partial y}\\right)d\\Omega = \\int_\\Omega N_I\\,q_h\\,d\\Omega + \\int_{\\Gamma_N} N_I\\,q_b\\,d\\Gamma' + rD + ', \\qquad I = 1,\\dots,n');
        d.p('or, in the operator notation of (' + e.op + '), with the order of multiplication kept from left to right as in the textbook ' + d.cite('book') + ',');
        d.eq('\\int_\\Omega \\big(\\{\\partial\\}^T N_I\\big)^T [E]\\,\\{\\partial\\}^T T^h\\,d\\Omega = \\int_\\Omega N_I\\,q_h\\,d\\Omega + \\int_{\\Gamma_N} N_I\\,q_b\\,d\\Gamma' + rD);
      } else {
        d.p('Equation (' + e.wr + ') contains second derivatives of the displacements. Write \\(\\{\\sigma^h\\} = [E][\\partial]^T\\{u^h\\}\\) for the stress of the approximation. For one weight vector \\(\\{w\\}\\), the product rule gives for the first component');
        var q1 = d.eq('w_u\\left(\\frac{\\partial\\sigma^h_{xx}}{\\partial x} + \\frac{\\partial\\sigma^h_{yx}}{\\partial y}\\right) = \\frac{\\partial}{\\partial x}\\big(w_u\\,\\sigma^h_{xx}\\big) + \\frac{\\partial}{\\partial y}\\big(w_u\\,\\sigma^h_{yx}\\big) - \\left(\\frac{\\partial w_u}{\\partial x}\\,\\sigma^h_{xx} + \\frac{\\partial w_u}{\\partial y}\\,\\sigma^h_{yx}\\right)');
        d.p('and the same with \\(w_v\\), \\(\\sigma^h_{xy}\\) and \\(\\sigma^h_{yy}\\) for the second. The divergence theorem (Gauss\'s theorem in the plane), for any differentiable vector field \\((F_x, F_y)\\),');
        e.gauss = d.eq('\\int_\\Omega\\left(\\frac{\\partial F_x}{\\partial x} + \\frac{\\partial F_y}{\\partial y}\\right)d\\Omega = \\oint_\\Gamma\\left(F_x\\,n_x + F_y\\,n_y\\right)d\\Gamma');
        d.p('applied to \\((w_u\\sigma^h_{xx}, w_u\\sigma^h_{yx})\\) and \\((w_v\\sigma^h_{xy}, w_v\\sigma^h_{yy})\\), and the derivatives of the weight collected in the virtual strain \\([\\partial]^T\\{w\\}\\), turn (' + q1 + ') and its companion into');
        e.ibp = d.eq('\\int_\\Omega \\{w\\}^T[\\partial]\\{\\sigma^h\\}\\,t\\,d\\Omega = \\oint_\\Gamma \\{w\\}^T[n]\\{\\sigma^h\\}\\,t\\,d\\Gamma - \\int_\\Omega \\big([\\partial]^T\\{w\\}\\big)^T\\{\\sigma^h\\}\\,t\\,d\\Omega');
        d.p('The boundary integrand contains the traction \\([n]\\{\\sigma^h\\}\\) of (' + e.bc + '). On \\(\\Gamma_N\\) it is replaced by the prescribed \\(\\{\\bar b\\}\\). ' + gammaD(C));
        d.sub('The weak form');
        d.p('With the weight vectors taken from \\([N]^T\\), the weak form reads');
        e.weak = d.eq('\\int_\\Omega \\big([\\partial]^T[N]\\big)^T[E]\\,[\\partial]^T\\{u^h\\}\\,t\\,d\\Omega = \\int_\\Omega [N]^T\\{f\\}\\,t\\,d\\Omega + \\int_{\\Gamma_N}[N]^T\\{\\bar b\\}\\,t\\,d\\Gamma' + (C.anyEss ? ' + \\int_{\\Gamma_D}[N]^T\\{\\lambda\\}\\,t\\,d\\Gamma' : ''));
        d.p('This is the principle of virtual work: the internal virtual work of the stresses equals the external virtual work of the body forces and the tractions' + (C.anyEss ? ', the reactions included' : '') + '.');
      }
      d.p('The weak form needs only first derivatives, so shape functions that are merely continuous across the cells (\\(C^0\\)) are admissible; the natural condition has entered by itself; and the left-hand side is symmetric in the weight function and the unknown field, which will make \\([K]\\) symmetric.');
    } else {
      d.sub('One cell per unknown');
      var lay = C.isP ? (C.cfg.cellMode === 'grid'
        ? 'In this model the cells are the images of an ' + gridDims(C) + ' regular grid of rectangles laid over the node indices and mapped to the parameter square through the node coordinates: with evenly spaced nodes this is the regular grid of the parameter square of NDM ' + d.cite('ndm') + '. Cell \\(\\Omega_I\\) is paired with node \\(I\\) by index and contains it, without being centred on it; following the node spacing keeps that true when the knot spans are unequal, where a grid ignoring the nodes leaves nodes outside their cells and the system can become singular.'
        : 'In this model each cell is the image of the rectangle of the parameter square around the parameter coordinates of node \\(I\\), extending half-way to its neighbours (a vertex-centred finite-volume layout).')
        + (Math.abs((+C.cfg.gamma || 1) - 1) > 1e-9 ? ' The cells are scaled by \\(\\gamma = ' + (+C.cfg.gamma).toFixed(1) + '\\) about their centres (' + (C.cfg.gamma < 1 ? 'gaps between cells' : 'overlapping cells') + ').' : '')
        : 'In this model the cell of node \\(I\\) is its dual cell in \\((x, y)\\): the polygon through the mid-points of the lattice edges and the centroids of the lattice cells around the node.';
      d.p('The divergence form does not use weight functions. The domain is covered by \\(n\\) integration cells \\(\\Omega_I\\), one per unknown, and the governing equation is integrated over each of them. ' + lay);
      d.sub('Integration over a cell and the divergence theorem');
      if (C.heat) {
        d.p('Integrating (' + e.pde + ') over the cell \\(\\Omega_I\\) gives');
        e.cellint = d.eq('\\int_{\\Omega_I}\\left[\\frac{\\partial}{\\partial x}\\!\\left(k\\frac{\\partial T}{\\partial x}\\right) + \\frac{\\partial}{\\partial y}\\!\\left(k\\frac{\\partial T}{\\partial y}\\right)\\right]d\\Omega + \\int_{\\Omega_I} q_h\\,d\\Omega = 0, \\qquad I = 1,\\dots,n');
        d.p('which is the weighted-residual statement with \\(w_I = 1\\) inside \\(\\Omega_I\\) and \\(0\\) outside (the subdomain method). The divergence theorem, for any differentiable vector field \\((F_x, F_y)\\),');
        e.gauss = d.eq('\\int_{\\Omega_I}\\left(\\frac{\\partial F_x}{\\partial x} + \\frac{\\partial F_y}{\\partial y}\\right)d\\Omega = \\oint_{\\partial\\Omega_I}\\left(F_x\\,n_x + F_y\\,n_y\\right)d\\Gamma');
        d.p('with \\(F_x = k\\,\\partial T/\\partial x\\) and \\(F_y = k\\,\\partial T/\\partial y\\), turns the first integral into the flux through the boundary \\(\\partial\\Omega_I\\) of the cell:');
        e.bal = d.eq('\\oint_{\\partial\\Omega_I}\\left(k\\frac{\\partial T}{\\partial x}\\,n_x + k\\frac{\\partial T}{\\partial y}\\,n_y\\right)d\\Gamma + \\int_{\\Omega_I} q_h\\,d\\Omega = 0');
        d.p('This is the energy balance of Section 2 for a finite cell instead of a differential element: in a steady state, the heat conducted in through the boundary of the cell plus the heat generated inside it is zero. No derivative has been moved onto a weight function; the flux needs the full first derivatives of the field on the cell boundary.');
        d.sub('Known and unknown parts of the cell boundary');
        d.p('Parts of \\(\\partial\\Omega_I\\) may lie on the boundary of the domain. On \\(\\Gamma_N\\) the flux is known from (' + e.bc + '), \\(k\\,\\partial T/\\partial n = q_b\\), and moves to the right-hand side; on the interior sides (and on sides that reach \\(\\Gamma_D\\) while the node itself does not lie on it) the flux is computed from the field:');
        e.bal2 = d.eq('\\oint_{\\partial\\Omega_I\\setminus\\Gamma_N}\\left(k\\frac{\\partial T}{\\partial x}\\,n_x + k\\frac{\\partial T}{\\partial y}\\,n_y\\right)d\\Gamma = -\\int_{\\Omega_I} q_h\\,d\\Omega - \\int_{\\partial\\Omega_I\\cap\\Gamma_N} q_b\\,d\\Gamma');
      } else {
        d.p('Integrating (' + e.eqs + ') over the cell \\(\\Omega_I\\) through the thickness \\(t\\) gives');
        e.cellint = d.eq('\\int_{\\Omega_I}\\big([\\partial]\\{\\sigma\\} + \\{f\\}\\big)\\,t\\,d\\Omega = \\{0\\}, \\qquad I = 1,\\dots,n');
        d.p('Each row of \\([\\partial]\\{\\sigma\\}\\) is the divergence of a vector field: the first of \\((\\sigma_{xx}, \\sigma_{yx})\\), the second of \\((\\sigma_{xy}, \\sigma_{yy})\\). The divergence theorem,');
        e.gauss = d.eq('\\int_{\\Omega_I}\\left(\\frac{\\partial F_x}{\\partial x} + \\frac{\\partial F_y}{\\partial y}\\right)d\\Omega = \\oint_{\\partial\\Omega_I}\\left(F_x\\,n_x + F_y\\,n_y\\right)d\\Gamma');
        d.p('applied to both rows replaces \\([\\partial]\\) by the normal matrix \\([n]\\) of (' + e.bc + '):');
        e.bal = d.eq('\\oint_{\\partial\\Omega_I}[n]\\{\\sigma\\}\\,t\\,d\\Gamma + \\int_{\\Omega_I}\\{f\\}\\,t\\,d\\Omega = \\{0\\}');
        d.p('This is the equilibrium of the forces on the cell: the tractions on its boundary and the body force inside it. On \\(\\Gamma_N\\) the traction is known and moves to the right-hand side:');
        e.bal2 = d.eq('\\oint_{\\partial\\Omega_I\\setminus\\Gamma_N}[n]\\{\\sigma\\}\\,t\\,d\\Gamma = -\\int_{\\Omega_I}\\{f\\}\\,t\\,d\\Omega - \\int_{\\partial\\Omega_I\\cap\\Gamma_N}\\{\\bar b\\}\\,t\\,d\\Gamma');
      }
      d.p('A node on \\(\\Gamma_D\\) does not get a balance equation: its row is replaced by the essential condition at the node (Section 6). The cells need not tile the domain exactly' + (C.isP ? ' (gaps or overlaps are allowed with \\(\\gamma \\ne 1\\))' : '') + '; each one only has to supply one independent equation.');
    }
  }
  function gridDims(C) { var f = C.fld, fl = f.kind === 'nurbs' ? [f.S.nu, f.S.nv] : f.kind === 'fe' ? [f.I, f.J] : [f.lat.I, f.lat.J]; return fl[0] + ' \\(\\times\\) ' + fl[1]; }
  // what happens to the boundary term on Γ_D, for the essential-condition method of this document
  function gammaD(C) {
    if (!C.anyEss) return 'This model has no essential edge, so \\(\\Gamma = \\Gamma_N\\).';
    var s = C.heat ? 'On \\(\\Gamma_D\\) it is not prescribed: it is the reaction \\(\\lambda = k(\\partial T^h/\\partial x\\,n_x + \\partial T^h/\\partial y\\,n_y)\\), the heat that has to flow in through \\(\\Gamma_D\\) to hold the prescribed temperature, and it stays in the weak form as an unknown term. '
      : 'On \\(\\Gamma_D\\) it is not prescribed: it is the reaction \\(\\{\\lambda\\} = [n]\\{\\sigma^h\\}\\), the traction that the supports exert on the plate to hold the prescribed displacements, and it stays in the weak form as an unknown term. ';
    if (C.unavail) return s + 'The direct method that would remove it is not available for this field (Section 7), and the system is shown without the essential condition.';
    if (C.method === 'direct') return s + 'With the direct method it drops out of the equations of the free unknowns, whose weight functions vanish on \\(\\Gamma_D\\); the equations set aside give it afterwards (Section 7).';
    if (C.method === 'penalty') return s + 'The penalty method replaces it by a term proportional to the violation of the essential condition (Section 7).';
    if (C.method === 'nitsche') return s + 'Nitsche\'s method writes it with the field itself, ' + (C.heat ? '\\(k\\,\\partial T^h/\\partial n\\)' : '\\([n]\\{\\sigma^h\\}\\)') + ', and adds a symmetric term and a penalty term (Section 7).';
    return s + 'The Lagrange multiplier method interpolates it on \\(\\Gamma_D\\) and makes its values new unknowns (Section 7).';
  }

  /* ═════════════ 4  geometry ═════════════ */
  function secGeometry(C) {
    var d = C.d, md = C.md, geo = C.geo, e = C.e, model = C.model;
    d.sec('Geometry: the map from the parameter square');
    d.sub('The map, its Jacobian and the transformation of derivatives');
    d.p('Every representation in this tool is a map from the unit square of the parameters onto the domain,');
    e.map = d.eq('x = x(\\xi,\\eta), \\qquad y = y(\\xi,\\eta), \\qquad (\\xi,\\eta)\\in\\widehat\\Omega = [0,1]^2');
    d.p('and the integrals of Sections 3 and 6 are evaluated through it. The chain rule relates the derivatives in both coordinate systems: for any function \\(g\\),');
    var ch = d.eq('\\frac{\\partial g}{\\partial\\xi} = \\frac{\\partial g}{\\partial x}\\frac{\\partial x}{\\partial\\xi} + \\frac{\\partial g}{\\partial y}\\frac{\\partial y}{\\partial\\xi}, \\qquad \\frac{\\partial g}{\\partial\\eta} = \\frac{\\partial g}{\\partial x}\\frac{\\partial x}{\\partial\\eta} + \\frac{\\partial g}{\\partial y}\\frac{\\partial y}{\\partial\\eta}');
    d.p('or, with the Jacobian matrix arranged by rows of parameter derivatives (as in NDM ' + d.cite('ndm') + '),');
    e.jac = d.eq('\\begin{Bmatrix}\\dfrac{\\partial g}{\\partial\\xi}\\\\[6pt] \\dfrac{\\partial g}{\\partial\\eta}\\end{Bmatrix} = [J]\\begin{Bmatrix}\\dfrac{\\partial g}{\\partial x}\\\\[6pt] \\dfrac{\\partial g}{\\partial y}\\end{Bmatrix}, \\qquad [J] = \\begin{bmatrix}\\dfrac{\\partial x}{\\partial\\xi} & \\dfrac{\\partial y}{\\partial\\xi}\\\\[6pt] \\dfrac{\\partial x}{\\partial\\eta} & \\dfrac{\\partial y}{\\partial\\eta}\\end{bmatrix}');
    d.p('Inverting the \\(2 \\times 2\\) matrix gives the physical derivatives that the integral forms need:');
    e.inv = d.eq('\\begin{Bmatrix}\\dfrac{\\partial g}{\\partial x}\\\\[6pt] \\dfrac{\\partial g}{\\partial y}\\end{Bmatrix} = [J]^{-1}\\begin{Bmatrix}\\dfrac{\\partial g}{\\partial\\xi}\\\\[6pt] \\dfrac{\\partial g}{\\partial\\eta}\\end{Bmatrix}, \\qquad [J]^{-1} = \\frac{1}{\\det[J]}\\begin{bmatrix}\\dfrac{\\partial y}{\\partial\\eta} & -\\dfrac{\\partial y}{\\partial\\xi}\\\\[6pt] -\\dfrac{\\partial x}{\\partial\\eta} & \\dfrac{\\partial x}{\\partial\\xi}\\end{bmatrix}, \\qquad \\det[J] = \\frac{\\partial x}{\\partial\\xi}\\frac{\\partial y}{\\partial\\eta} - \\frac{\\partial x}{\\partial\\eta}\\frac{\\partial y}{\\partial\\xi}');
    d.p('A parameter rectangle \\(d\\xi \\times d\\eta\\) is carried by the map onto a parallelogram spanned by \\((\\partial x/\\partial\\xi,\\ \\partial y/\\partial\\xi)\\,d\\xi\\) and \\((\\partial x/\\partial\\eta,\\ \\partial y/\\partial\\eta)\\,d\\eta\\); its area is the cross product of the two sides, and a line element along an edge on which \\(\\eta\\) is constant is the length of the first side:');
    e.area = d.eq('d\\Omega = \\big|\\det[J]\\big|\\,d\\xi\\,d\\eta, \\qquad d\\Gamma = \\sqrt{\\left(\\frac{\\partial x}{\\partial\\xi}\\right)^{2} + \\left(\\frac{\\partial y}{\\partial\\xi}\\right)^{2}}\\;d\\xi \\quad (\\eta \\text{ constant})');
    var sd = sideDet(C);
    d.p('with \\(\\xi\\) and \\(\\eta\\) exchanged on the edges \\(\\xi = 0, 1\\). The map must be one-to-one, \\(\\det[J] > 0\\) everywhere; in this model \\(\\det[J]\\) ranges from ' +
      (!C.D ? nm(model.jmin, 4) + ' to ' + nm(model.jmax, 4) + ' at the Gauss points.'
        : sd ? nm(sd[0], 4) + ' to ' + nm(sd[1], 4) + ' at the Gauss points of the cell sides, where the fluxes are evaluated (and from ' + nm(model.jmin, 4) + ' to ' + nm(model.jmax, 4) + ' at the ' + C.ng + ' \\(\\times\\) ' + C.ng + ' Gauss points of the ' + C.cellsName + ', which give the area in Section 4.3).'
        : nm(model.jmin, 4) + ' to ' + nm(model.jmax, 4) + ' at the ' + C.ng + ' \\(\\times\\) ' + C.ng + ' Gauss points of the ' + C.cellsName + '. The cells of this divergence form are polygons in \\((x, y)\\), so \\([J]\\) only serves the area of the representation (Section 4.3).'));

    d.sub(geo.kind === 'nurbs' ? 'The NURBS patch' : geo.kind === 'fe' ? 'The finite element mesh' : 'The meshfree map');
    if (geo.kind === 'nurbs') {
      d.p('The geometry is the NURBS patch of the shape ' + d.cite('piegl') + ', ' + d.cite('iga') + ': a rational combination of control points \\(\\{x_{k,l}\\ \\ y_{k,l}\\}\\) with weights \\(w_{k,l}\\),');
      e.nurbs = d.eq('\\begin{Bmatrix}x\\\\ y\\end{Bmatrix} = \\sum_{k=1}^{n_\\xi}\\sum_{l=1}^{n_\\eta} R^{p,q}_{k,l}(\\xi,\\eta)\\begin{Bmatrix}x_{k,l}\\\\ y_{k,l}\\end{Bmatrix}, \\qquad R^{p,q}_{k,l} = \\frac{N_{k,p}(\\xi)\\,M_{l,q}(\\eta)\\,w_{k,l}}{W(\\xi,\\eta)}, \\qquad W = \\sum_{a=1}^{n_\\xi}\\sum_{b=1}^{n_\\eta} N_{a,p}(\\xi)\\,M_{b,q}(\\eta)\\,w_{a,b}');
      coxDeBoor(C);
      d.p('The derivatives of the rational functions follow from the quotient rule:');
      e.ratd = d.eq('\\frac{\\partial R^{p,q}_{k,l}}{\\partial\\xi} = \\frac{1}{W}\\left(\\frac{dN_{k,p}}{d\\xi}\\,M_{l,q}\\,w_{k,l} - R^{p,q}_{k,l}\\,\\frac{\\partial W}{\\partial\\xi}\\right), \\qquad \\frac{\\partial W}{\\partial\\xi} = \\sum_{a}\\sum_{b}\\frac{dN_{a,p}}{d\\xi}\\,M_{b,q}\\,w_{a,b}');
      d.p('and the same in \\(\\eta\\); the derivatives of \\(x\\) and \\(y\\) that fill \\([J]\\) are sums of these with the control points. A weight different from 1 is what lets the patch reproduce circular arcs exactly.');
      var S0 = md.S0;
      d.p('The patch of this model has degrees \\(p = ' + S0.p + '\\) in \\(\\xi\\) and \\(q = ' + S0.q + '\\) in \\(\\eta\\), ' + S0.nu * S0.nv + ' control points' + (S0.nu * S0.nv <= 40 ? ' (Table ' + (d.ntab + 1) + ')' : '') + ' and the knot vectors');
      d.eqx('\\Xi = ' + knots(S0.U) + ', \\qquad \\mathcal{H} = ' + knots(S0.V));
      if (S0.nu * S0.nv <= 40) {
        var bb = domainBox(md), sc = Math.max(bb[1] - bb[0], bb[3] - bb[2]);
        var rows = []; for (var k = 0; k < S0.nu; k++) for (var l = 0; l < S0.nv; l++) { var P = S0.P[k * S0.nv + l]; rows.push([m$('(' + (k + 1) + ',\\ ' + (l + 1) + ')'), m$(num0(P[0], sc, 5)), m$(num0(P[1], sc, 5)), nm(P[2], 5)]); }
        d.table({ cols: [{ a: 'l' }, { a: 'r' }, { a: 'r' }, { a: 'r' }], head: ['\\((k, l)\\)', '\\(x_{k,l}\\)', '\\(y_{k,l}\\)', '\\(w_{k,l}\\)'], rows: rows, cap: 'Control points and weights of the patch before refinement.', size: 'small' });
      }
      d.p('Refinement level ' + md.level + ' inserts knots so that every knot span is split into ' + (1 << md.level) + ' equal parts in each direction. Knot insertion adds control points without changing the map, so the geometry stays exactly the same; the refined patch has ' + geo.Sr.nu + ' \\(\\times\\) ' + geo.Sr.nv + ' control points and the distinct knot values');
      d.eqx('\\xi:\\ \\ ' + distinctList(geo.Sr.U) + ', \\qquad \\eta:\\ \\ ' + distinctList(geo.Sr.V));
      d.p('The ' + C.nc + ' knot spans of the refined patch are the integration cells.');
    } else if (geo.kind === 'fe') {
      var o = geo.order;
      d.p('The geometry is a mesh of ' + geo.M.nel + ' ' + el(o) + ' Lagrange elements whose ' + geo.M.nn + ' nodes are points of the exact patch, placed at the parameter values of the cell partition' + (o === 2 ? ' and at their mid-points' : '') + '. Within element \\(e\\), with the parent coordinates of (' + C.e.two + '),');
      e.femap = d.eq(('x(\\tilde\\xi,\\tilde\\eta) = \\sum_{a=1}^{' + (o === 2 ? 9 : 4) + '} N^{\\mathrm{geo}}_a(\\tilde\\xi,\\tilde\\eta)\\,x_a, \\qquad y(\\tilde\\xi,\\tilde\\eta) = \\sum_{a=1}^{' + (o === 2 ? 9 : 4) + '} N^{\\mathrm{geo}}_a(\\tilde\\xi,\\tilde\\eta)\\,y_a'));
      lagrange1D(C, o, 'geo');
      d.p('Through the affine part of (' + C.e.two + '), \\(\\partial x/\\partial\\xi = (2/\\Delta\\xi_e)\\,\\partial x/\\partial\\tilde\\xi\\), and similarly for the other entries of \\([J]\\). The mesh interpolates the exact geometry at its nodes; between them a curved boundary is replaced by ' + (o === 1 ? 'chords' : 'parabolas') + ', so the area of the representation differs from the exact one (Section 4.3).');
    } else {
      var mf = geo.mf;
      d.p('The geometry is a meshfree map. Its ' + mf.nn + ' nodes \\((x_K, y_K)\\) are points of the exact patch at the nodes \\((\\xi_K, \\eta_K)\\) of a lattice in the parameter square; the map interpolates or approximates these coordinates with meshfree functions:');
      e.mfmap = d.eq('x(\\xi,\\eta) = \\sum_{K\\in S(\\xi,\\eta)} N^{\\mathrm{geo}}_K(\\xi,\\eta)\\,x_K, \\qquad y(\\xi,\\eta) = \\sum_{K\\in S(\\xi,\\eta)} N^{\\mathrm{geo}}_K(\\xi,\\eta)\\,y_K');
      d.p('where \\(S(\\xi, \\eta)\\) is the set of nodes whose support contains the point. ' + indexSpace(C));
      if (mf.basis === 'rbf') deriveRBF(C, { what: 'geometry', m: mf.order === 2 ? 6 : 3, d: mf.d });
      else deriveMLS(C, { what: 'geometry', space: 'param', m: mf.order === 2 ? 6 : 3, d: mf.d, c: 0.3 });
      C.e.mfgeoDone = mf.basis;
      d.p('**Order of the map.** A linear basis reproduces affine maps exactly, a quadratic one bilinear maps and approximates curved edges better. The tool measures the largest distance between the represented and the exact boundary at equal \\((\\xi, \\eta)\\), relative to the diagonal of the bounding box: ' + nm(mf.err[1], 3) + ' with the linear basis and ' + nm(mf.err[2], 3) + ' with the quadratic one. The optimum is the lowest order whose error the next order does not at least halve' +
        (mf.auto ? '; here it is the ' + (mf.order === 2 ? 'quadratic' : 'linear') + ' basis.' : '; it would be the ' + (mf.autoOrder === 2 ? 'quadratic' : 'linear') + ' basis, but the ' + (mf.order === 2 ? 'quadratic' : 'linear') + ' one was set by hand.'));
    }
    d.sub('What the representation gives for this model');
    var ex = md.exactArea;
    d.p('The area of the representation, from the Gauss points of the integration cells, is ' + nm(model.area, 7) + (ex ? '; the exact area is ' + nm(ex, 7) + ', a ratio of ' + nm(model.area / ex, 7) + '.' : '; the exact area of an imported patch is not known.') +
      (geo.kind === 'nurbs' ? ' The NURBS map is exact, so the ratio differs from 1 only by the quadrature error of \\(\\det[J]\\)' + (weightsVary(md.S0) ? ', a rational function here.' : ', a polynomial here (no error when the rule is exact for its degree).') : '') +
      ' Figure ' + (d.nfig + 1) + ' shows the domain as the representation knows it, with the ' + (C.D ? 'cells of the divergence form' : 'integration cells') + ', the nodes of the field and the boundary conditions; Figure ' + (d.nfig + 2) + ' shows the parameter square.');
    d.fig(figDomain(C), 'The model in \\((x, y)\\): ' + (C.D ? 'cells of the divergence form (grey), the cell of node ' + (C.node + 1) + ' (gold) and the Gauss points on its sides (blue crosses)' : 'integration cells (light grey), cell ' + (C.cell + 1) + ' (gold) and its Gauss points (blue crosses)') +
      '; nodes of the field (' + (C.fld.kind === 'nurbs' ? 'squares: control variables at the images of the Greville points' : 'dots') + ', red on \\(\\Gamma_D\\)); essential edges red, loaded edges green, edges with a zero natural condition black.');
    d.fig(figParam(C), 'The parameter square: ' + (C.D ? (C.isP ? 'the cells of the divergence form, the selected cell (gold) and its side Gauss points' : 'the integration cells; the cells of this divergence form live in \\((x, y)\\)') : 'the integration cells, cell ' + (C.cell + 1) + ' (gold) and its Gauss points') + (C.isP ? ', and the nodes of the field at their parameter coordinates.' : '; the field of this pairing has no nodes here.'));
  }
  // Cox–de Boor recursion and the derivative of a B-spline function
  function coxDeBoor(C) {
    var d = C.d;
    if (C.e.cdb) { d.p('The univariate B-spline functions \\(N_{k,p}(\\xi)\\) and \\(M_{l,q}(\\eta)\\) and their derivatives are those of (' + C.e.cdb + ') and (' + C.e.cdbd + ').'); return; }
    d.p('The univariate B-spline functions are defined on a knot vector \\(\\Xi = \\{\\xi_1, \\xi_2, \\dots, \\xi_{n+p+1}\\}\\) by the Cox-de Boor recursion ' + d.cite('piegl') + ', starting from piecewise constants (with \\(0/0 = 0\\)):');
    C.e.cdb = d.eq('N_{k,0}(\\xi) = \\begin{cases}1, & \\xi_k \\le \\xi < \\xi_{k+1}\\\\ 0, & \\text{otherwise}\\end{cases}, \\qquad N_{k,p}(\\xi) = \\frac{\\xi - \\xi_k}{\\xi_{k+p} - \\xi_k}\\,N_{k,p-1}(\\xi) + \\frac{\\xi_{k+p+1} - \\xi}{\\xi_{k+p+1} - \\xi_{k+1}}\\,N_{k+1,p-1}(\\xi)');
    d.p('Their derivatives follow from the same recursion,');
    C.e.cdbd = d.eq('\\frac{dN_{k,p}}{d\\xi} = \\frac{p}{\\xi_{k+p} - \\xi_k}\\,N_{k,p-1}(\\xi) - \\frac{p}{\\xi_{k+p+1} - \\xi_{k+1}}\\,N_{k+1,p-1}(\\xi)');
    d.p('and \\(M_{l,q}(\\eta)\\) is built in the same way on the knot vector \\(\\mathcal{H}\\) of \\(\\eta\\). With the half-open intervals of (' + C.e.cdb + ') every function would vanish at \\(\\xi = 1\\); as usual, the last non-empty knot span is taken closed, \\(\\xi_k \\le \\xi \\le \\xi_{k+1}\\). For any knot vector the functions are non-negative, only \\(p + 1\\) of them are non-zero in a knot span, and they sum to 1 between \\(\\xi_{p+1}\\) and \\(\\xi_{n+1}\\). An open knot vector (the first and last values repeated \\(p + 1\\) times) adds interpolation at the ends: \\(N_{1,p}(0) = N_{n,p}(1) = 1\\), so the patch passes through its corner control points and only the functions of a boundary row of control points are non-zero on the edge of that row.');
  }
  // one-dimensional Lagrange polynomials and their tensor products (geometry or field)
  function lagrange1D(C, o, what) {
    var d = C.d;
    if (C.e['lag' + o]) { d.p('The functions are the tensor products of (' + C.e['lag' + o] + ').'); return; }
    d.p('The element functions are tensor products of one-dimensional Lagrange polynomials, each equal to 1 at its own node and 0 at the others: \\(\\ell_a(\\tilde\\xi) = \\prod_{b \\ne a}(\\tilde\\xi - \\tilde\\xi_b)/(\\tilde\\xi_a - \\tilde\\xi_b)\\). With the nodes at ' + (o === 2 ? '\\(\\tilde\\xi = -1, 0, 1\\)' : '\\(\\tilde\\xi = \\pm 1\\)') + ',');
    C.e['lag' + o] = d.eq(o === 2
      ? '\\ell_1 = \\frac{\\tilde\\xi(\\tilde\\xi - 1)}{2},\\quad \\ell_2 = 1 - \\tilde\\xi^2,\\quad \\ell_3 = \\frac{\\tilde\\xi(\\tilde\\xi + 1)}{2}, \\qquad N_a(\\tilde\\xi,\\tilde\\eta) = \\ell_i(\\tilde\\xi)\\,\\ell_j(\\tilde\\eta), \\quad a \\leftrightarrow (i, j),\\ \\ i, j = 1, 2, 3'
      : '\\ell_1 = \\frac{1 - \\tilde\\xi}{2},\\quad \\ell_2 = \\frac{1 + \\tilde\\xi}{2}, \\qquad N_a(\\tilde\\xi,\\tilde\\eta) = \\ell_i(\\tilde\\xi)\\,\\ell_j(\\tilde\\eta) = \\frac{1}{4}(1 + \\tilde\\xi_a\\tilde\\xi)(1 + \\tilde\\eta_a\\tilde\\eta), \\quad a \\leftrightarrow (i, j)');
    d.p('The same functions follow from the procedure of the textbook ' + d.cite('book') + ' (a polynomial with as many terms as nodes, evaluated at the nodes and inverted); the tensor-product form gives them directly. They interpolate, \\(N_a(\\tilde\\xi_b, \\tilde\\eta_b) = \\delta_{ab}\\), and sum to 1; their derivatives are \\(\\partial N_a/\\partial\\tilde\\xi = (d\\ell_i/d\\tilde\\xi)\\,\\ell_j(\\tilde\\eta)\\).');
  }
  // the index space of the node lattice (meshfree map and meshfree field in the parameter space)
  function indexSpace(C) {
    return 'The functions are built in the index space of the node lattice, as in N-RPIM ' + C.d.cite('nrpim') + ' and NDM ' + C.d.cite('ndm') + ': a coordinate \\(a\\) along \\(\\xi\\) (and \\(b\\) along \\(\\eta\\)) in which the nodes sit at the integers, related to the parameter linearly within each knot span of the unrefined patch, \\(a = a_s + m_s(\\xi - \\xi_s)/(\\xi_{s+1} - \\xi_s)\\) with \\(m_s\\) node intervals in span \\(s\\). A support of radius \\(d\\) is therefore a circle of \\(d\\) node spacings, and derivatives transform as \\(\\partial/\\partial\\xi = (m_s/\\Delta\\xi_s)\\,\\partial/\\partial a\\). A support is cut only at the \\(C^0\\) knot lines of the unrefined patch (' + (function (L) { return L.length ? 'here \\(' + L.join('\\), \\(') + '\\)' : 'this patch has none'; })(c0Lines(C.md.S0)) + '), where the map can have a kink; the knots inserted by refinement do not cut supports.';
  }
  // interior knot lines of the unrefined patch with continuity C⁰ or lower (multiplicity ≥ degree)
  function c0Lines(S0) {
    var out = [];
    [[S0.U, S0.p, '\\xi'], [S0.V, S0.q, '\\eta']].forEach(function (A) {
      var U = A[0], p = A[1], i = 0, a = U[0], b = U[U.length - 1];
      while (i < U.length) { var v = U[i], m = 0; while (i < U.length && U[i] === v) { m++; i++; } if (v > a && v < b && m >= p) out.push(A[2] + ' = ' + num(v, 4)); }
    });
    return out;
  }
  // MLS construction (field or geometry)
  function deriveMLS(C, o) {
    var d = C.d, P = o.space === 'phys', z1 = P ? 'x' : 'a', z2 = P ? 'y' : 'b', geo = o.what === 'geometry', f = geo ? 'x' : (C.heat ? 'T' : 'u'), fv = geo ? 'x_K' : (C.heat ? '\\hat T_K' : '\\hat u_K');
    var pv = o.m === 6 ? ('\\{1\\ \\ \\Delta ' + (z1) + '\\ \\ \\Delta ' + (z2) + '\\ \\ \\Delta ' + (z1) + '^2\\ \\ \\Delta ' + (z1) + '\\,\\Delta ' + (z2) + '\\ \\ \\Delta ' + (z2) + '^2\\}^T') : ('\\{1\\ \\ \\Delta ' + (z1) + '\\ \\ \\Delta ' + (z2) + '\\}^T');
    d.p('**Moving least squares** ' + d.cite('mls') + (P ? ', as in the element-free Galerkin method ' + d.cite('efg') : '') + '. Around every evaluation point \\(\\bar{\\mathbf z}\\) (a point \\((' + (P ? 'x, y' : 'a, b') + ')\\) of the space in which the functions are built) the ' + (geo ? 'coordinates are' : 'field is') + ' fitted by a polynomial whose coefficients move with the point:');
    var a1 = d.eq(((f) + '^h(\\mathbf z) = \\sum_{m=1}^{M} p_m(\\mathbf z - \\bar{\\mathbf z})\\,c_m(\\bar{\\mathbf z}) = \\{p(\\mathbf z - \\bar{\\mathbf z})\\}^T\\{c(\\bar{\\mathbf z})\\}, \\qquad \\{p\\} = ') + pv + (', \\quad M = ' + (o.m)));
    d.p('The basis is centred at the evaluation point (\\(\\Delta ' + z1 + ' = ' + z1 + ' - \\bar ' + z1 + '\\)' + (P ? ', scaled by the mean node spacing' : '') + '); this does not change the functions but keeps the moment matrix well conditioned. The coefficients minimise the weighted squared misfit at the nodes of the support \\(S(\\bar{\\mathbf z})\\):');
    d.eq('\\mathcal{J}\\big(\\{c\\}\\big) = \\sum_{K\\in S}\\omega_K(\\bar{\\mathbf z})\\Big(\\{p_K\\}^T\\{c\\} - ' + fv + '\\Big)^2, \\qquad \\{p_K\\} = \\{p(\\mathbf z_K - \\bar{\\mathbf z})\\}');
    d.p('Setting \\(\\partial\\mathcal{J}/\\partial\\{c\\} = \\{0\\}\\) gives the normal equations');
    var a3 = d.eq('\\sum_{K\\in S}\\omega_K\\{p_K\\}\\Big(\\{p_K\\}^T\\{c\\} - ' + fv + '\\Big) = \\{0\\} \\quad\\Longrightarrow\\quad [A]\\{c\\} = \\sum_{K\\in S}\\omega_K\\{p_K\\}\\,' + fv + ', \\qquad [A] = \\sum_{K\\in S}\\omega_K\\,\\{p_K\\}\\{p_K\\}^T \\quad (M\\times M)');
    d.p('Solving for \\(\\{c\\}\\) and evaluating the fit at \\(\\mathbf z = \\bar{\\mathbf z}\\), where \\(\\{p(\\mathbf 0)\\} = \\{1\\ \\ 0\\ \\cdots\\ 0\\}^T = \\{e_1\\}\\), gives the shape functions:');
    var a4 = d.eq(((f) + '^h(\\bar{\\mathbf z}) = \\sum_{K\\in S}N_K(\\bar{\\mathbf z})\\,') + fv + ', \\qquad N_K(\\bar{\\mathbf z}) = \\omega_K(\\bar{\\mathbf z})\\,\\{p_K\\}^T\\{\\mu\\}, \\qquad [A]\\{\\mu\\} = \\{e_1\\}');
    d.p('The functions do not depend on where the basis is centred. To differentiate them, hold the centre at a fixed point \\(\\mathbf c\\): then \\(\\{p_K\\} = \\{p(\\mathbf z_K - \\mathbf c)\\}\\) are constants, \\([A]\\) depends on \\(\\bar{\\mathbf z}\\) only through the weights, and \\(N_K = \\omega_K\\{p_K\\}^T\\{\\mu\\}\\) with \\([A]\\{\\mu\\} = \\{p(\\bar{\\mathbf z} - \\mathbf c)\\}\\), whose right-hand side depends on \\(\\bar{\\mathbf z}\\) as well. Differentiating, and then setting \\(\\mathbf c = \\bar{\\mathbf z}\\), gives');
    d.eq(('\\frac{\\partial N_K}{\\partial ' + (z1) + '} = \\frac{\\partial\\omega_K}{\\partial ' + (z1) + '}\\{p_K\\}^T\\{\\mu\\} + \\omega_K\\{p_K\\}^T\\frac{\\partial\\{\\mu\\}}{\\partial ' + (z1) + '}, \\qquad [A]\\frac{\\partial\\{\\mu\\}}{\\partial ' + (z1) + '} = \\frac{\\partial\\{p\\}}{\\partial ' + (z1) + '}\\bigg|_{\\bar{\\mathbf z}} - \\frac{\\partial[A]}{\\partial ' + (z1) + '}\\{\\mu\\}, \\qquad \\frac{\\partial[A]}{\\partial ' + (z1) + '} = \\sum_{K\\in S}\\frac{\\partial\\omega_K}{\\partial ' + (z1) + '}\\{p_K\\}\\{p_K\\}^T'));
    var jump = Math.exp(-1 / (o.c * o.c));
    d.p('with \\(\\partial\\{p\\}/\\partial ' + z1 + ' = \\{0\\ \\ 1\\ \\ 0\\ \\cdots\\}^T\\) at \\(\\mathbf c = \\bar{\\mathbf z}\\)' + (P ? ' (divided by the scaling length)' : '') + ', and the same in \\(' + z2 + '\\). ' +
      (P ? 'The weight is the quartic spline \\(\\omega_K = 1 - 6s^2 + 8s^3 - 3s^4\\) for \\(s = r_K/d_K \\le 1\\) and \\(0\\) beyond, with \\(r_K\\) the distance from \\(\\bar{\\mathbf z}\\) to node \\(K\\) and the support radius \\(d_K = \\alpha h_K\\) (\\(h_K\\) the largest distance from node \\(K\\) to its lattice neighbours, \\(\\alpha = ' + C.fld.alpha + '\\)). A node belongs to the support of a point only if the straight line between them stays inside the domain (visibility criterion), so that a support does not reach across a hole or a re-entrant corner.'
        : 'The weight is a truncated Gaussian, \\(\\omega_K = \\exp\\!\\big(-(r_K/(' + o.c + '\\,d))^2\\big)\\) for \\(r_K < d\\) and \\(0\\) beyond, with \\(r_K\\) the distance in index units and \\(d = ' + o.d + '\\) node spacings. At \\(r_K = d\\) it drops from \\(e^{-(1/' + o.c + ')^2} \\approx ' + num(jump, 2) + '\\) to 0, so the functions jump by about that fraction of their size where a node leaves a support; subtracting this value and rescaling the Gaussian would remove the jump, which this tool does not do.') +
      ' The functions reproduce every polynomial of the basis exactly and sum to 1; they are ' + (P ? 'as smooth as the weight (\\(C^2\\) for the quartic spline) away from the lines where the visibility criterion cuts a support' : 'smooth apart from the small jumps just described') + '. They do not interpolate, \\(N_J(\\mathbf z_J) \\ne 1\\), so ' + (geo ? 'the map does not pass exactly through the nodes' : '\\(' + fv.replace('K', 'J') + '\\) is a coefficient, not the value at node \\(J\\)') + '. The moment matrix is invertible only if at least \\(M\\) nodes of the support do not lie on one ' + (o.m === 6 ? 'conic' : 'straight line') + '.');
    return { a1: a1, a3: a3, a4: a4 };
  }
  // radial point interpolation (field) or RBF interpolation of the coordinates (geometry)
  function deriveRBF(C, o) {
    var d = C.d, geo = o.what === 'geometry', f = geo ? 'x' : (C.heat ? 'T' : 'u'), fv = geo ? 'x' : (C.heat ? '\\hat T' : '\\hat u');
    var pv = o.m === 6 ? '\\{1\\ \\ \\Delta a\\ \\ \\Delta b\\ \\ \\Delta a^2\\ \\ \\Delta a\\Delta b\\ \\ \\Delta b^2\\}^T' : '\\{1\\ \\ \\Delta a\\ \\ \\Delta b\\}^T';
    d.p('**Radial point interpolation** ' + d.cite('liu') + (geo ? '' : ', as in N-RPIM ' + d.cite('nrpim')) + '. In the support \\(S\\) of an evaluation point \\(\\bar{\\mathbf z} = (\\bar a, \\bar b)\\), with \\(m\\) nodes, the ' + (geo ? 'coordinates are' : 'field is') + ' written as radial basis functions centred at the nodes plus a polynomial with \\(M = ' + o.m + '\\) terms:');
    d.eq(((f) + '^h(\\mathbf z) = \\sum_{K\\in S}R_K(r_K)\\,c_K + \\sum_{j=1}^{M}p_j(\\mathbf z)\\,g_j, \\qquad r_K = \\lvert\\mathbf z - \\mathbf z_K\\rvert, \\qquad \\{p\\} = ') + pv);
    d.p('Requiring the approximation to pass through the ' + (geo ? 'coordinates' : 'nodal values') + ' at the \\(m\\) nodes of the support gives \\(m\\) equations; requiring the radial part to be orthogonal to the polynomial, so that the polynomial is reproduced exactly, gives \\(M\\) more:');
    d.eq(('[R_0]\\{c\\} + [P_0]\\{g\\} = \\{' + (fv) + '_S\\}, \\qquad [P_0]^T\\{c\\} = \\{0\\}, \\qquad R_{0,LK} = R_K(r_{LK}), \\quad P_{0,Lj} = p_j(\\mathbf z_L)'));
    d.p('Together, with the symmetric augmented moment matrix \\([A]\\) (written \\([G]\\) in the N-RPIM paper):');
    d.eq(('[A]\\begin{Bmatrix}\\{c\\}\\\\ \\{g\\}\\end{Bmatrix} = \\begin{Bmatrix}\\{' + (fv) + '_S\\}\\\\ \\{0\\}\\end{Bmatrix}, \\qquad [A] = \\begin{bmatrix}[R_0] & [P_0]\\\\ [P_0]^T & [0]\\end{bmatrix}\\quad\\big((m+M)\\times(m+M)\\big)'));
    d.p('Solving and substituting back expresses the ' + (geo ? 'map' : 'field') + ' through the values at the nodes; the shape functions are the first \\(m\\) entries of a row:');
    d.eq(((f) + '^h(\\bar{\\mathbf z}) = \\big\\{\\{R(\\bar{\\mathbf z})\\}^T\\ \\ \\{p(\\bar{\\mathbf z})\\}^T\\big\\}[A]^{-1}\\begin{Bmatrix}\\{' + (fv) + '_S\\}\\\\ \\{0\\}\\end{Bmatrix} = \\sum_{K\\in S}N_K(\\bar{\\mathbf z})\\,' + (fv) + '_K, \\qquad \\frac{\\partial N_K}{\\partial a} = \\Big(\\big\\{\\{\\tfrac{\\partial R}{\\partial a}\\}^T\\ \\ \\{\\tfrac{\\partial p}{\\partial a}\\}^T\\big\\}[A]^{-1}\\Big)_K'));
    d.p('At a node \\(\\mathbf z_L\\) the row \\(\\{R^T\\ \\ p^T\\}\\) is row \\(L\\) of \\([A]\\), so \\(N_K(\\mathbf z_L) = \\delta_{KL}\\): the functions interpolate. The radial functions are multiquadrics, \\(R_K(r) = (r^2 + (\\alpha_c d_c)^2)^{q}\\) with \\(q = 2.1\\), \\(\\alpha_c = 0.1\\), \\(d_c = 1\\) (index units), and the support has a radius of \\(' + o.d + '\\) node spacings. ' + indexSpaceShort() +
      ' Because the support set changes from point to point, the functions change slightly where a node enters or leaves a support.');
  }
  function indexSpaceShort() { return 'The polynomial is centred at the evaluation point, which keeps \\([A]\\) well conditioned without changing the functions.'; }

  /* ═════════════ 5  field ═════════════ */
  function secField(C) {
    var d = C.d, md = C.md, fld = C.fld, e = C.e, chk = C.checks;
    d.sec('Field interpolation: shape functions and unknowns');
    d.sub('The unknowns');
    if (C.heat) {
      d.p('The temperature is interpolated by \\(n = ' + C.n + '\\) shape functions,');
      e.Tdisc = d.eq('T^h = N_1\\hat T_1 + N_2\\hat T_2 + \\cdots + N_n\\hat T_n = \\sum_{J=1}^{n}N_J\\,\\hat T_J = \\{N\\}\\{\\hat T\\}, \\qquad \\{N\\} = \\{N_1\\ \\ N_2\\ \\cdots\\ N_n\\}, \\quad \\{\\hat T\\} = \\begin{Bmatrix}\\hat T_1\\\\ \\vdots\\\\ \\hat T_n\\end{Bmatrix}');
    } else {
      d.p('Each displacement component is interpolated by the same \\(n = ' + C.n + '\\) shape functions, and the \\(2n = ' + C.ndof + '\\) unknowns are ordered node by node:');
      e.Tdisc = d.eq('\\begin{aligned} u^h &= \\sum_{J=1}^{n}N_J\\,\\hat u_J, \\quad v^h = \\sum_{J=1}^{n}N_J\\,\\hat v_J \\quad\\Longleftrightarrow\\quad \\{u^h\\} = [N]\\{\\hat u\\}, \\\\ {}[N] &= \\begin{bmatrix}N_1 & 0 & N_2 & 0 & \\cdots & N_n & 0\\\\ 0 & N_1 & 0 & N_2 & \\cdots & 0 & N_n\\end{bmatrix}, \\quad \\{\\hat u\\} = \\{\\hat u_1\\ \\ \\hat v_1\\ \\ \\hat u_2\\ \\ \\hat v_2\\ \\cdots\\}^T \\end{aligned}');
      d.p('so the unknowns of node \\(J\\) are the entries \\(2J - 1\\) (\\(x\\)) and \\(2J\\) (\\(y\\)) of \\(\\{\\hat u\\}\\).');
    }
    d.p('Whether \\(' + C.Uh + '_J\\) is the value of the field at node \\(J\\) depends on the shape functions: only interpolating functions, \\(N_J(\\mathbf x_I) = \\delta_{IJ}\\), make it a nodal value.');
    d.sub(fld.kind === 'nurbs' ? (fld.rat ? 'NURBS shape functions' : 'B-spline shape functions') : fld.kind === 'fe' ? 'Lagrange shape functions' : fld.basis === 'rpim' ? 'RPIM shape functions' : 'MLS shape functions');
    if (fld.kind === 'nurbs') {
      if (fld.rat) d.p('The field uses the NURBS basis of the geometry itself, \\(N_J = R^{p,q}_{k,l}\\) with \\(J = (k - 1)\\,n_\\eta + l\\): the same functions as (' + e.nurbs + '), with the derivatives (' + (e.ratd || '') + '). This is the isoparametric idea of isogeometric analysis ' + d.cite('iga') + ': the basis that describes the exact geometry also approximates the field.');
      else { d.p('The field uses the B-spline basis of the refined knot vectors, \\(N_J(\\xi, \\eta) = N_{k,p}(\\xi)\\,M_{l,q}(\\eta)\\) with \\(J = (k - 1)\\,n_\\eta + l\\) (all weights 1), while the geometry is ' + (C.geo.kind === 'fe' ? 'the finite element mesh' : 'the meshfree map') + '.'); coxDeBoor(C); }
      var NI = nurbsInterp(fld.S), Sf = fld.S;
      d.p('There are ' + Sf.nu + ' \\(\\times\\) ' + Sf.nv + ' = ' + C.n + ' functions of degrees ' + Sf.p + ' and ' + Sf.q + '; in each knot span ' + (Sf.p + 1) * (Sf.q + 1) + ' of them are non-zero. Their nodes are placed at the images of the Greville abscissae \\(\\xi^*_k = (\\xi_{k+1} + \\cdots + \\xi_{k+p})/p\\) (and likewise in \\(\\eta\\)). The functions are non-negative and sum to 1. Whether they interpolate at a node depends on the degree in each direction: a function of degree 1 is a hat function that equals 1 at its Greville point (a knot), whereas a function of degree 2 or more reaches 1 only at an end of the open knot vector. ' +
        (NI.all ? 'Here \\(p = q = 1\\): the functions are bilinear and interpolate at every node, \\(N_J(\\mathbf x_I) = \\delta_{IJ}\\), and the unknowns are the ' + (C.heat ? 'temperatures' : 'displacements') + ' at the nodes.'
          : (NI.xi ? 'Here \\(p = 1\\) in \\(\\xi\\), so the functions interpolate at every node of the edges \\(\\eta = 0\\) and \\(\\eta = 1\\) (' + NI.count + ' of the ' + C.n + ' nodes); on the edges \\(\\xi = 0\\) and \\(\\xi = 1\\) they interpolate only at the corners.'
            : NI.eta ? 'Here \\(q = 1\\) in \\(\\eta\\), so the functions interpolate at every node of the edges \\(\\xi = 0\\) and \\(\\xi = 1\\) (' + NI.count + ' of the ' + C.n + ' nodes); on the edges \\(\\eta = 0\\) and \\(\\eta = 1\\) they interpolate only at the corners.'
            : 'Here both degrees are 2 or more, so the functions interpolate only at the four corners of the patch.') +
            ' Elsewhere the unknowns are control variables, not ' + (C.heat ? 'temperatures' : 'displacements') + ' at points: at an interior node the own function is ' + nm(chk.own, 4) + '.'));
    } else if (fld.kind === 'fe') {
      var same = C.geo.kind === 'fe' && C.geo.order === fld.order;
      d.p('The field uses Lagrange ' + el(fld.order) + ' elements on the cell partition of the parameter square: ' + fld.I + ' \\(\\times\\) ' + fld.J + ' = ' + C.n + ' nodes at the cell corners' + (fld.order === 2 ? ', edge mid-points and centres' : '') + '.' + (same ? ' The geometry uses the same functions (isoparametric elements).' : ''));
      lagrange1D(C, fld.order, 'field');
      d.p('Within cell \\(e\\) the ' + (fld.order === 2 ? 9 : 4) + ' functions of its nodes are non-zero, and their parameter derivatives carry the factor of the affine map, \\(\\partial N_a/\\partial\\xi = (2/\\Delta\\xi_e)\\,\\partial N_a/\\partial\\tilde\\xi\\). The unknowns are nodal values; the own function at an interior node is ' + nm(chk.own, 4) + '.');
    } else if (fld.basis === 'rpim') {
      d.p('The field is meshfree, built on the nodes of the lattice in the parameter square. ' + indexSpace(C));
      if (C.e.mfgeoDone === 'rbf') d.p('The construction is that of the geometry map in Section 4.2, now with a linear polynomial (\\(M = 3\\)) and a support of radius \\(\\alpha = ' + fld.alpha + '\\) node spacings.');
      else deriveRBF(C, { what: 'field', m: 3, d: fld.alpha });
      d.p('At an interior node the own function is ' + nm(chk.own, 4) + '.');
    } else {
      if (C.isP) d.p('The field is meshfree, built on the nodes of the lattice in the parameter square. ' + indexSpace(C));
      else d.p('The field is meshfree, built directly in \\((x, y)\\) on ' + C.n + ' nodes: the nodes of the ' + (C.geo.kind === 'mf' ? 'meshfree map' : 'finite element lattice') + ', at points of the exact patch.');
      if (C.isP && C.e.mfgeoDone === 'mls') d.p('The construction is that of the geometry map in Section 4.2, now with the quadratic basis (\\(M = 6\\)) and a support of radius \\(\\alpha = ' + fld.alpha + '\\) node spacings.');
      else deriveMLS(C, { what: 'field', space: C.isP ? 'param' : 'phys', m: 6, d: fld.alpha, c: 0.3 });
      d.p('At an interior node the own function is ' + nm(chk.own, 4) + '.');
    }
    d.sub('Physical derivatives');
    if (C.isP) {
      d.p('The functions are built in the parameter square, but ' + (C.D ? 'the cell fluxes need' : 'the weak form needs') + ' their derivatives in \\(x\\) and \\(y\\). They follow from (' + e.inv + ') at every point where they are evaluated:');
      e.dNx = d.eq('\\begin{Bmatrix}\\dfrac{\\partial N_J}{\\partial x}\\\\[6pt] \\dfrac{\\partial N_J}{\\partial y}\\end{Bmatrix} = \\frac{1}{\\det[J]}\\begin{bmatrix}\\dfrac{\\partial y}{\\partial\\eta} & -\\dfrac{\\partial y}{\\partial\\xi}\\\\[6pt] -\\dfrac{\\partial x}{\\partial\\eta} & \\dfrac{\\partial x}{\\partial\\xi}\\end{bmatrix}\\begin{Bmatrix}\\dfrac{\\partial N_J}{\\partial\\xi}\\\\[6pt] \\dfrac{\\partial N_J}{\\partial\\eta}\\end{Bmatrix}');
      var conseq = !C.D && !C.heat ? '; the rigid rotation check of Section 9 shows the consequence' : C.D && C.heat ? '; the closed-cell check of Section 9 shows the consequence' : '';
      d.p(C.iso ? 'Here the geometry and the field share their functions (isoparametric), so every linear function of \\(x\\) and \\(y\\) is reproduced exactly.' : C.lin ? 'The field reproduces the linear functions of \\(x\\) and \\(y\\) on this map, although geometry and field do not share their functions.' : 'Geometry and field do not share their functions, and a linear function of \\(x\\) and \\(y\\) is in general not reproduced exactly by this field on this map' + conseq + '.');
    } else d.p('The functions are built in \\((x, y)\\), so their derivatives are physical from the start; the geometry map only places the Gauss points and supplies \\(\\det[J]\\). The quadratic basis reproduces every linear function of \\(x\\) and \\(y\\) exactly.');
    var sp = supportAtExample(C);
    d.p('At an interior node of this model the shape functions sum to ' + nm(chk.pu, 8) + ' (partition of unity), and ' + sp.m + ' of them are non-zero ' + sp.where + '.');
  }
  // number of shape functions that are non-zero at the first point of the worked example (Section 8)
  function supportAtExample(C) {
    var md = C.md, model = C.model, fld = C.fld, m, where;
    function count(n) { var c = 0; for (var k = 0; k < n; k++) if (Math.abs(fld.phi[k]) > 1e-14 || Math.abs(fld.d1[k]) > 1e-14 || Math.abs(fld.d2[k]) > 1e-14) c++; return c; }
    if (!C.D) {
      var P = model.gps[C.cell][0];
      m = F.shapeAt(md, P.u, P.v, 1, 1); where = 'at the first Gauss point of cell ' + (C.cell + 1) + ' (the cell of Section 8)';
    } else {
      var row = model.rows[C.node];
      if (row.kind === 'cell' && row.pts.length) {
        var Q = row.pts[0];
        m = Q.o ? F.shapeAt(md, Q.u, Q.v, Q.su, Q.sv, Q.o) : fld.at(Q.x, Q.y); where = 'at the first Gauss point on the sides of the cell of node ' + (C.node + 1) + ' (Section 8)';
      } else {
        if (fld.space === 'param') { var uv = fld.nodesUV[C.node]; m = fld.at(uv[0], uv[1], uv[0] >= 1 ? -1 : 1, uv[1] >= 1 ? -1 : 1); } else m = fld.at(fld.nodesXY[C.node][0], fld.nodesXY[C.node][1]);
        where = 'at node ' + (C.node + 1) + ' itself (its collocation row, Section 8)';
      }
    }
    return { m: m > 0 ? count(m) : 0, where: where };
  }

  /* ═════════════ 6  discretization ═════════════ */
  function secDiscrete(C) {
    var d = C.d, e = C.e, md = C.md, ng = C.ng, GL = NB.GL[ng];
    d.sec('Discretization: the component equations');
    if (!C.D) {
      d.sub('Inserting the approximation');
      if (C.heat) {
        d.p('Inserting \\(T^h = \\sum_J N_J\\hat T_J\\) from (' + e.Tdisc + ') into the weak form (' + e.weak + ') and taking the constants \\(\\hat T_J\\) out of the integrals gives equation \\(I\\):');
        var rDh = C.anyEss ? ' + \\int_{\\Gamma_D}N_I\\,\\lambda\\,d\\Gamma' : '';
        e.comp = d.eq('\\sum_{J=1}^{n}\\left[\\int_\\Omega\\left(k\\frac{\\partial N_I}{\\partial x}\\frac{\\partial N_J}{\\partial x} + k\\frac{\\partial N_I}{\\partial y}\\frac{\\partial N_J}{\\partial y}\\right)d\\Omega\\right]\\hat T_J = \\int_\\Omega N_I\\,q_h\\,d\\Omega + \\int_{\\Gamma_N}N_I\\,q_b\\,d\\Gamma' + rDh + ', \\qquad I = 1,\\dots,n');
        d.p('Now let us define the conductance matrix' + (C.anyEss ? ', the two load vectors and the reaction vector,' : ' and the two load vectors,'));
        e.defs = d.eq(C.anyEss ? '\\begin{aligned} &K_{IJ} = \\int_\\Omega\\left(k\\frac{\\partial N_I}{\\partial x}\\frac{\\partial N_J}{\\partial x} + k\\frac{\\partial N_I}{\\partial y}\\frac{\\partial N_J}{\\partial y}\\right)d\\Omega, \\\\ &Q_I = \\int_\\Omega N_I\\,q_h\\,d\\Omega, \\qquad B_I = \\int_{\\Gamma_N}N_I\\,q_b\\,d\\Gamma, \\qquad B^D_I = \\int_{\\Gamma_D}N_I\\,\\lambda\\,d\\Gamma \\end{aligned}'
          : 'K_{IJ} = \\int_\\Omega\\left(k\\frac{\\partial N_I}{\\partial x}\\frac{\\partial N_J}{\\partial x} + k\\frac{\\partial N_I}{\\partial y}\\frac{\\partial N_J}{\\partial y}\\right)d\\Omega, \\qquad Q_I = \\int_\\Omega N_I\\,q_h\\,d\\Omega, \\qquad B_I = \\int_{\\Gamma_N}N_I\\,q_b\\,d\\Gamma');
        d.p('so that the \\(n\\) equations read');
        e.sys = d.eq(C.anyEss ? '\\begin{aligned} \\sum_{J=1}^{n}K_{IJ}\\,\\hat T_J &= R_I + B^D_I, \\quad R_I = Q_I + B_I, \\quad I = 1,\\dots,n \\\\ \\Longleftrightarrow\\qquad [K]\\{\\hat T\\} &= \\{R\\} + \\{B^D\\}, \\quad \\{R\\} = \\{Q\\} + \\{B\\} \\end{aligned}'
          : '\\sum_{J=1}^{n}K_{IJ}\\,\\hat T_J = Q_I + B_I = R_I, \\quad I = 1,\\dots,n \\qquad\\Longleftrightarrow\\qquad [K]\\{\\hat T\\} = \\{Q\\} + \\{B\\} = \\{R\\}');
        if (C.anyEss) d.p('\\(\\{R\\}\\) collects the known loads. \\(\\{B^D\\}\\) is unknown: it has non-zero entries only in the rows of the functions that do not vanish on \\(\\Gamma_D\\), and Section 7 shows how the essential condition deals with it.');
        d.sub('A typical entry, step by step');
        d.p('As in the textbook ' + d.cite('book') + ', the product \\((\\{\\partial\\}^T N_I)^T[E]\\{\\partial\\}^T N_J\\) is carried out from left to right. Step 1 forms the gradient of the weight function, step 2 multiplies it by the conductivity, step 3 by the gradient of \\(N_J\\), and step 4 integrates:');
        d.eqx('\\begin{aligned} &\\text{Step 1:}\\quad \\{\\partial\\}^T N_I = \\begin{Bmatrix}\\dfrac{\\partial N_I}{\\partial x}\\\\[6pt] \\dfrac{\\partial N_I}{\\partial y}\\end{Bmatrix} \\qquad \\text{Step 2:}\\quad \\big(\\{\\partial\\}^T N_I\\big)^T[E] = \\begin{Bmatrix}\\dfrac{\\partial N_I}{\\partial x} & \\dfrac{\\partial N_I}{\\partial y}\\end{Bmatrix}\\begin{bmatrix}k_x & 0\\\\ 0 & k_y\\end{bmatrix} = \\begin{Bmatrix}k_x\\dfrac{\\partial N_I}{\\partial x} & k_y\\dfrac{\\partial N_I}{\\partial y}\\end{Bmatrix}\\\\[10pt] &\\text{Step 3:}\\quad \\begin{Bmatrix}k_x\\dfrac{\\partial N_I}{\\partial x} & k_y\\dfrac{\\partial N_I}{\\partial y}\\end{Bmatrix}\\begin{Bmatrix}\\dfrac{\\partial N_J}{\\partial x}\\\\[6pt] \\dfrac{\\partial N_J}{\\partial y}\\end{Bmatrix} = k_x\\frac{\\partial N_I}{\\partial x}\\frac{\\partial N_J}{\\partial x} + k_y\\frac{\\partial N_I}{\\partial y}\\frac{\\partial N_J}{\\partial y} \\qquad \\text{Step 4:}\\quad K_{IJ} = \\int_\\Omega\\left(k_x\\frac{\\partial N_I}{\\partial x}\\frac{\\partial N_J}{\\partial x} + k_y\\frac{\\partial N_I}{\\partial y}\\frac{\\partial N_J}{\\partial y}\\right)d\\Omega \\end{aligned}');
        d.p('Two properties are visible already: \\(K_{IJ} = K_{JI}\\), because the integrand is symmetric in \\(I\\) and \\(J\\); and \\(K_{IJ} = 0\\) unless the supports of \\(N_I\\) and \\(N_J\\) overlap, so \\([K]\\) is sparse. Section 8 evaluates one such entry with numbers.');
      } else {
        d.p('Inserting \\(\\{u^h\\} = [N]\\{\\hat u\\}\\) from (' + e.Tdisc + ') into the weak form (' + e.weak + ') gives the \\(2n\\) equations');
        e.comp = d.eq('\\begin{aligned} \\left[\\int_\\Omega [B]^T[E][B]\\,t\\,d\\Omega\\right]\\{\\hat u\\} &= \\int_\\Omega [N]^T\\{f\\}\\,t\\,d\\Omega + \\int_{\\Gamma_N}[N]^T\\{\\bar b\\}\\,t\\,d\\Gamma' + (C.anyEss ? ' + \\int_{\\Gamma_D}[N]^T\\{\\lambda\\}\\,t\\,d\\Gamma' : '') + ', \\\\ {}[B] &= [\\partial]^T[N] = \\big[\\,[B_1]\\ \\ [B_2]\\ \\cdots\\ [B_n]\\,\\big] \\end{aligned}');
        d.p('where the strain-displacement matrix of node \\(J\\) is \\([\\partial]^T\\), the operator of (' + C.e.kin + '), applied to its two columns of \\([N]\\):');
        e.BJ = d.eq('[B_J] = [\\partial]^T\\begin{bmatrix}N_J & 0\\\\ 0 & N_J\\end{bmatrix} = \\begin{bmatrix}\\dfrac{\\partial N_J}{\\partial x} & 0\\\\[6pt] 0 & \\dfrac{\\partial N_J}{\\partial y}\\\\[6pt] \\dfrac{\\partial N_J}{\\partial y} & \\dfrac{\\partial N_J}{\\partial x}\\end{bmatrix}, \\qquad \\{\\varepsilon^h\\} = \\sum_{J=1}^{n}[B_J]\\begin{Bmatrix}\\hat u_J\\\\ \\hat v_J\\end{Bmatrix}');
        d.p('Now let us define, block by block, the stiffness matrix' + (C.anyEss ? ', the load vectors and the reaction vector:' : ' and the load vectors:'));
        e.defs = d.eq(C.anyEss ? '\\begin{aligned} &[K_{IJ}] = \\int_\\Omega [B_I]^T[E][B_J]\\,t\\,d\\Omega\\ \\ (2\\times2), \\qquad \\{Q_I\\} = \\int_\\Omega N_I\\{f\\}\\,t\\,d\\Omega, \\\\ &\\{B_I\\} = \\int_{\\Gamma_N}N_I\\{\\bar b\\}\\,t\\,d\\Gamma, \\qquad \\{B^D_I\\} = \\int_{\\Gamma_D}N_I\\{\\lambda\\}\\,t\\,d\\Gamma \\end{aligned}'
          : '[K_{IJ}] = \\int_\\Omega [B_I]^T[E][B_J]\\,t\\,d\\Omega\\ \\ (2\\times2), \\qquad \\{Q_I\\} = \\int_\\Omega N_I\\{f\\}\\,t\\,d\\Omega, \\qquad \\{B_I\\} = \\int_{\\Gamma_N}N_I\\{\\bar b\\}\\,t\\,d\\Gamma');
        d.p('The braces matter: \\(\\{B_I\\}\\) is the boundary load of node \\(I\\), a vector, while \\([B_I]\\) is its strain matrix. Block \\([K_{IJ}]\\) occupies rows \\(2I-1, 2I\\) and columns \\(2J-1, 2J\\) of \\([K]\\), and the system is');
        e.sys = d.eq(C.anyEss ? '\\begin{aligned} \\sum_{J=1}^{n}[K_{IJ}]\\begin{Bmatrix}\\hat u_J\\\\ \\hat v_J\\end{Bmatrix} &= \\{R_I\\} + \\{B^D_I\\}, \\quad \\{R_I\\} = \\{Q_I\\} + \\{B_I\\}, \\quad I = 1,\\dots,n \\\\ \\Longleftrightarrow\\qquad [K]\\{\\hat u\\} &= \\{R\\} + \\{B^D\\} \\end{aligned}'
          : '\\sum_{J=1}^{n}[K_{IJ}]\\begin{Bmatrix}\\hat u_J\\\\ \\hat v_J\\end{Bmatrix} = \\{Q_I\\} + \\{B_I\\} = \\{R_I\\}, \\quad I = 1,\\dots,n \\qquad\\Longleftrightarrow\\qquad [K]\\{\\hat u\\} = \\{R\\}');
        if (C.anyEss) d.p('\\(\\{R\\}\\) collects the known loads. \\(\\{B^D\\}\\) is unknown: it has non-zero entries only in the rows of the functions that do not vanish on \\(\\Gamma_D\\), and Section 7 shows how the essential condition deals with it.');
        d.sub('A typical block, step by step');
        d.p('Carrying out \\([B_I]^T[E][B_J]\\) from left to right, with \\([E]\\) written by its entries as in (' + e.Emat + '):');
        d.eqx('\\begin{aligned} {}[B_I]^T[E] &= \\begin{bmatrix}\\dfrac{\\partial N_I}{\\partial x} & 0 & \\dfrac{\\partial N_I}{\\partial y}\\\\[6pt] 0 & \\dfrac{\\partial N_I}{\\partial y} & \\dfrac{\\partial N_I}{\\partial x}\\end{bmatrix}\\begin{bmatrix}E_{11} & E_{12} & 0\\\\ E_{12} & E_{22} & 0\\\\ 0 & 0 & E_{33}\\end{bmatrix} = \\begin{bmatrix}E_{11}\\dfrac{\\partial N_I}{\\partial x} & E_{12}\\dfrac{\\partial N_I}{\\partial x} & E_{33}\\dfrac{\\partial N_I}{\\partial y}\\\\[6pt] E_{12}\\dfrac{\\partial N_I}{\\partial y} & E_{22}\\dfrac{\\partial N_I}{\\partial y} & E_{33}\\dfrac{\\partial N_I}{\\partial x}\\end{bmatrix}\\\\[10pt] [B_I]^T[E][B_J] &= \\begin{bmatrix}E_{11}\\dfrac{\\partial N_I}{\\partial x}\\dfrac{\\partial N_J}{\\partial x} + E_{33}\\dfrac{\\partial N_I}{\\partial y}\\dfrac{\\partial N_J}{\\partial y} & E_{12}\\dfrac{\\partial N_I}{\\partial x}\\dfrac{\\partial N_J}{\\partial y} + E_{33}\\dfrac{\\partial N_I}{\\partial y}\\dfrac{\\partial N_J}{\\partial x}\\\\[8pt] E_{12}\\dfrac{\\partial N_I}{\\partial y}\\dfrac{\\partial N_J}{\\partial x} + E_{33}\\dfrac{\\partial N_I}{\\partial x}\\dfrac{\\partial N_J}{\\partial y} & E_{22}\\dfrac{\\partial N_I}{\\partial y}\\dfrac{\\partial N_J}{\\partial y} + E_{33}\\dfrac{\\partial N_I}{\\partial x}\\dfrac{\\partial N_J}{\\partial x}\\end{bmatrix} \\end{aligned}');
        d.p('Integrated over \\(\\Omega\\) with the thickness \\(t\\), these four entries form \\([K_{IJ}]\\). Since \\([E]\\) is symmetric, \\([K_{JI}] = [K_{IJ}]^T\\) and \\([K]\\) is symmetric; and \\([K_{IJ}] = [0]\\) unless the supports of \\(N_I\\) and \\(N_J\\) overlap. Section 8 evaluates one block with numbers.');
      }
      d.sub('From the domain to the integration cells');
      d.p('The domain is the union of the ' + C.nc + ' integration cells, the images of the ' + C.cellsName + ' of the parameter square, so every integral is a sum over cells. In cell \\(e\\) only the functions whose support covers it are non-zero; numbering them locally, \\(i = 1, 2, \\dots\\), with the local-to-global map \\(I = I(e, i)\\), the cell contributes the local matrix and vector');
      e.loc = d.eq(C.heat ? 'k^e_{ij} = \\int_{\\Omega_e}\\left(k\\frac{\\partial N_i}{\\partial x}\\frac{\\partial N_j}{\\partial x} + k\\frac{\\partial N_i}{\\partial y}\\frac{\\partial N_j}{\\partial y}\\right)d\\Omega, \\qquad q^e_i = \\int_{\\Omega_e}N_i\\,q_h\\,d\\Omega, \\qquad K_{IJ} = \\sum_{e}\\ k^e_{ij}\\Big|_{I = I(e,i),\\ J = I(e,j)}'
        : '[k^e_{ij}] = \\int_{\\Omega_e}[B_i]^T[E][B_j]\\,t\\,d\\Omega, \\qquad \\{q^e_i\\} = \\int_{\\Omega_e}N_i\\{f\\}\\,t\\,d\\Omega, \\qquad [K_{IJ}] = \\sum_{e}\\ [k^e_{ij}]\\Big|_{I = I(e,i),\\ J = I(e,j)}');
      d.p('so that each cell gives, as in the textbook, the cell equation \\([k]\\{' + C.Uh + '_e\\} = \\{q\\} + \\{b\\} = \\{r\\}\\), where \\(\\{b\\}\\) holds the boundary terms of the cell: on the boundaries shared by two cells they cancel in the assembly, and only those on \\(\\Gamma_N\\) remain, in \\(\\{B\\}\\)' + (C.anyEss ? ' (and those on \\(\\Gamma_D\\), in \\(\\{B^D\\}\\))' : '') + '. ' + (C.fld.kind === 'mf' ? 'For meshfree functions the set of non-zero functions changes from one Gauss point to the next; the local numbering then runs over their union in the cell.' : 'Here ' + (C.fld.kind === 'nurbs' ? (C.fld.S.p + 1) * (C.fld.S.q + 1) : (C.fld.order === 2 ? 9 : 4)) + ' functions are non-zero in every cell.'));
      d.sub('The parent square and Gauss quadrature');
      d.p('Cell \\(e\\) is the image of the parameter rectangle \\(\\widehat\\Omega_e\\); with the affine map of (' + e.two + '), \\(d\\xi\\,d\\eta = (\\Delta\\xi_e\\,\\Delta\\eta_e/4)\\,d\\tilde\\xi\\,d\\tilde\\eta\\), and with (' + e.area + ') the local entry becomes an integral over the parent square:');
      e.parent = d.eq(C.heat ? 'k^e_{ij} = \\int_{-1}^{1}\\!\\!\\int_{-1}^{1}\\left(k\\frac{\\partial N_i}{\\partial x}\\frac{\\partial N_j}{\\partial x} + k\\frac{\\partial N_i}{\\partial y}\\frac{\\partial N_j}{\\partial y}\\right)\\big|\\det[J]\\big|\\,\\frac{\\Delta\\xi_e\\,\\Delta\\eta_e}{4}\\,d\\tilde\\xi\\,d\\tilde\\eta'
        : '[k^e_{ij}] = \\int_{-1}^{1}\\!\\!\\int_{-1}^{1}[B_i]^T[E][B_j]\\,t\\,\\big|\\det[J]\\big|\\,\\frac{\\Delta\\xi_e\\,\\Delta\\eta_e}{4}\\,d\\tilde\\xi\\,d\\tilde\\eta');
      d.p(C.isP ? 'The physical derivatives inside come from the parameter derivatives through (' + e.dNx + ').' : 'The shape functions inside are evaluated at the physical point \\((x, y)\\) of each Gauss point.');
      d.p('The integral is evaluated with the tensor product of \\(n_g\\)-point Gauss-Legendre rules, exact for polynomials up to degree \\(2n_g - 1\\) in each direction ' + d.cite('zienk') + ':');
      e.gq = d.eq('\\int_{-1}^{1}\\!\\!\\int_{-1}^{1}g(\\tilde\\xi,\\tilde\\eta)\\,d\\tilde\\xi\\,d\\tilde\\eta \\approx \\sum_{a=1}^{n_g}\\sum_{b=1}^{n_g}W_a\\,W_b\\,g(\\tilde\\xi_a,\\tilde\\eta_b)');
      C.glTab = d.ntab + 1;
      d.table({ cols: [{ a: 'c' }, { a: 'r' }, { a: 'r' }, { a: 'l' }], head: ['\\(a\\)', '\\(\\tilde\\xi_a\\)', '\\(W_a\\)', 'exact value'], rows: GL.p.map(function (p, a) { return [String(a + 1), nm(p, 10), nm(GL.w[a], 10), exactGL(ng, a)]; }), cap: 'Gauss-Legendre points and weights for \\(n_g = ' + ng + '\\).', size: 'small' });
      d.p('With \\(W_g = W_a W_b\\) for the Gauss point \\(g = (a, b)\\) of the cell, the local entry is a weighted sum over \\(n_g^2 = ' + ng * ng + '\\) points:');
      e.gsum = d.eq(C.heat ? ('k^e_{ij} \\approx \\sum_{g=1}^{' + (ng * ng) + '}\\left(k\\frac{\\partial N_i}{\\partial x}\\frac{\\partial N_j}{\\partial x} + k\\frac{\\partial N_i}{\\partial y}\\frac{\\partial N_j}{\\partial y}\\right)_{\\!g}\\,\\underbrace{\\big|\\det[J]\\big|_g\\,\\frac{\\Delta\\xi_e\\,\\Delta\\eta_e}{4}\\,W_g}_{w_g}')
        : ('[k^e_{ij}] \\approx \\sum_{g=1}^{' + (ng * ng) + '}\\Big([B_i]^T[E][B_j]\\Big)_{\\!g}\\,t\\,\\underbrace{\\big|\\det[J]\\big|_g\\,\\frac{\\Delta\\xi_e\\,\\Delta\\eta_e}{4}\\,W_g}_{w_g}'));
      d.p(quadNote(C));
      if (C.anyNat || md.src) {
        d.sub(C.anyNat && md.src ? 'Boundary and source terms' : C.anyNat ? 'Boundary terms' : 'Source term');
        if (md.src) d.p('The source term ' + (C.heat ? '\\(Q_I\\)' : '\\(\\{Q_I\\}\\)') + ' is integrated cell by cell with the same Gauss points as the matrix.');
        if (C.anyNat) edgeTerm(C);
      }
      d.sub('Assembly');
      d.algo('Assembly of the Galerkin system', [
        'Set \\([K] = [0]\\) (' + C.ndof + ' \\(\\times\\) ' + C.ndof + ') and \\(\\{R\\} = \\{0\\}\\).',
        'For every cell \\(e = 1, \\dots, ' + C.nc + '\\) and every Gauss point \\(g\\) of the cell: map \\((\\tilde\\xi_g, \\tilde\\eta_g) \\to (\\xi_g, \\eta_g) \\to (x_g, y_g)\\) by (' + e.two + ') and evaluate \\([J]\\) and \\(\\det[J]\\).',
        'Evaluate the shape functions that are non-zero at the point and their derivatives' + (C.isP ? '; convert them to \\(\\partial/\\partial x\\), \\(\\partial/\\partial y\\) by (' + e.dNx + ').' : ' in \\(x\\), \\(y\\).'),
        'For every pair \\((i, j)\\): add the integrand of (' + e.gsum + ') times \\(w_g\\) to \\(K_{I(e,i)\\,I(e,j)}\\)' + (C.heat ? '' : ' (a 2 by 2 block)') + '; add \\(N_i\\,' + (C.heat ? 'q_h' : '\\{f\\}\\,t') + '\\,w_g\\) to \\(R_{I(e,i)}\\).',
        'For every loaded edge, every piece along it and every Gauss point: add the integrand of the boundary term to \\(R_I\\).',
        'Impose the essential conditions (Section 7).'
      ]);
    } else {
      d.sub('Inserting the approximation into the cell balance');
      if (C.heat) {
        d.p('Inserting \\(T^h = \\sum_J N_J\\hat T_J\\) into the cell balance (' + e.bal2 + ') gives row \\(I\\) of the system:');
        e.comp = d.eq('\\sum_{J=1}^{n}\\underbrace{\\left[\\oint_{\\partial\\Omega_I\\setminus\\Gamma_N}k\\left(\\frac{\\partial N_J}{\\partial x}\\,n_x + \\frac{\\partial N_J}{\\partial y}\\,n_y\\right)d\\Gamma\\right]}_{K_{IJ}}\\hat T_J = \\underbrace{-\\int_{\\Omega_I}q_h\\,d\\Omega - \\int_{\\partial\\Omega_I\\cap\\Gamma_N}q_b\\,d\\Gamma}_{R_I}');
        d.p('\\(K_{IJ}\\) is the heat that flows into cell \\(I\\) when \\(\\hat T_J = 1\\) and every other unknown is zero. Unlike the Galerkin matrix, \\(K_{IJ} \\ne K_{JI}\\) in general. Inflow is positive, so the diagonal entries are negative: raising \\(\\hat T_I\\) drives heat out of cell \\(I\\).');
      } else {
        d.p('Inserting \\(\\{u^h\\} = [N]\\{\\hat u\\}\\) into the cell balance (' + e.bal2 + ') gives the two rows of node \\(I\\):');
        e.comp = d.eq('\\sum_{J=1}^{n}\\underbrace{\\left[\\oint_{\\partial\\Omega_I\\setminus\\Gamma_N}[n][E][B_J]\\,t\\,d\\Gamma\\right]}_{[K_{IJ}]\\ (2\\times2)}\\begin{Bmatrix}\\hat u_J\\\\ \\hat v_J\\end{Bmatrix} = \\underbrace{-\\int_{\\Omega_I}\\{f\\}\\,t\\,d\\Omega - \\int_{\\partial\\Omega_I\\cap\\Gamma_N}\\{\\bar b\\}\\,t\\,d\\Gamma}_{\\{R_I\\}}');
        d.p('Block \\([K_{IJ}]\\) is the force on cell \\(I\\) produced by a unit displacement of node \\(J\\) in \\(x\\) or \\(y\\). Multiplying out, with the entries of \\([E]\\) from Section 2:');
        e.nEB = d.eq('[n][E][B_J] = \\begin{bmatrix}n_xE_{11}\\dfrac{\\partial N_J}{\\partial x} + n_yE_{33}\\dfrac{\\partial N_J}{\\partial y} & n_xE_{12}\\dfrac{\\partial N_J}{\\partial y} + n_yE_{33}\\dfrac{\\partial N_J}{\\partial x}\\\\[8pt] n_yE_{12}\\dfrac{\\partial N_J}{\\partial x} + n_xE_{33}\\dfrac{\\partial N_J}{\\partial y} & n_yE_{22}\\dfrac{\\partial N_J}{\\partial y} + n_xE_{33}\\dfrac{\\partial N_J}{\\partial x}\\end{bmatrix}');
      }
      if (C.isP) {
        d.sub('The cell boundary in the parameter square');
        d.p('Cell \\(I\\) is the image of a rectangle \\([\\xi_0, \\xi_1] \\times [\\eta_0, \\eta_1]\\) of the parameter square, so its boundary consists of four mapped sides: bottom (b, \\(\\eta = \\eta_0\\)), right (r, \\(\\xi = \\xi_1\\)), top (t, \\(\\eta = \\eta_1\\)) and left (l, \\(\\xi = \\xi_0\\)), traversed counter-clockwise. On the bottom side the tangent is \\((\\partial x/\\partial\\xi,\\ \\partial y/\\partial\\xi)\\,d\\xi\\); turned clockwise by a right angle it gives the outward normal times the length element:');
        e.ndg = d.eq('n_x\\,d\\Gamma = \\frac{\\partial y}{\\partial\\xi}\\,d\\xi, \\qquad n_y\\,d\\Gamma = -\\frac{\\partial x}{\\partial\\xi}\\,d\\xi \\qquad (\\text{side b},\\ \\det[J] > 0)');
        if (C.heat) {
          d.p('so the flux through the bottom side is \\(k(\\partial T/\\partial x\\ \\partial y/\\partial\\xi - \\partial T/\\partial y\\ \\partial x/\\partial\\xi)\\,d\\xi\\). Writing the physical gradient through (' + e.inv + ') collects the geometry in one matrix:');
          e.H = d.eq('\\{H\\} = \\begin{Bmatrix}H_\\xi\\\\ H_\\eta\\end{Bmatrix} = k\\,[G]\\begin{Bmatrix}\\dfrac{\\partial T}{\\partial\\xi}\\\\[6pt] \\dfrac{\\partial T}{\\partial\\eta}\\end{Bmatrix}, \\qquad [G] = \\big|\\det[J]\\big|\\,[J]^{-T}[J]^{-1} = \\frac{1}{\\lvert\\det[J]\\rvert}\\begin{bmatrix}\\left(\\dfrac{\\partial x}{\\partial\\eta}\\right)^{\\!2} + \\left(\\dfrac{\\partial y}{\\partial\\eta}\\right)^{\\!2} & -\\left(\\dfrac{\\partial x}{\\partial\\xi}\\dfrac{\\partial x}{\\partial\\eta} + \\dfrac{\\partial y}{\\partial\\xi}\\dfrac{\\partial y}{\\partial\\eta}\\right)\\\\[10pt] -\\left(\\dfrac{\\partial x}{\\partial\\xi}\\dfrac{\\partial x}{\\partial\\eta} + \\dfrac{\\partial y}{\\partial\\xi}\\dfrac{\\partial y}{\\partial\\eta}\\right) & \\left(\\dfrac{\\partial x}{\\partial\\xi}\\right)^{\\!2} + \\left(\\dfrac{\\partial y}{\\partial\\xi}\\right)^{\\!2}\\end{bmatrix}');
          d.p('Indeed, \\(\\{H\\} = k\\,|\\det[J]|\\,[J]^{-T}\\{\\partial T/\\partial x\\ \\ \\partial T/\\partial y\\}^T\\), and with \\([J]^{-T}\\) from (' + e.inv + ') its two components are');
          d.eq('H_\\xi = k\\left(\\frac{\\partial y}{\\partial\\eta}\\frac{\\partial T}{\\partial x} - \\frac{\\partial x}{\\partial\\eta}\\frac{\\partial T}{\\partial y}\\right), \\qquad H_\\eta = k\\left(\\frac{\\partial x}{\\partial\\xi}\\frac{\\partial T}{\\partial y} - \\frac{\\partial y}{\\partial\\xi}\\frac{\\partial T}{\\partial x}\\right) \\qquad (\\det[J] > 0)');
          d.p('so the flux through the bottom side is \\(-H_\\eta\\,d\\xi\\). The right side has the tangent \\((\\partial x/\\partial\\eta,\\ \\partial y/\\partial\\eta)\\,d\\eta\\) and gives \\(+H_\\xi\\,d\\eta\\); the top and left sides are traversed backwards and give \\(+H_\\eta\\,d\\xi\\) and \\(-H_\\xi\\,d\\eta\\). Let \\(\\mathcal S_I\\) be the sides of cell \\(I\\) that do not lie on \\(\\Gamma_N\\) (the flux through the others is known and stays on the right-hand side). With every side integral taken in the direction of increasing parameter, the cell balance (' + e.bal2 + ') becomes');
          e.ndm = d.eq('\\sum_{s\\in\\mathcal S_I}\\sigma_s\\int_s H_{(s)}\\,d\\tau_s = -\\int_{\\widehat\\Omega_I}q_h\\,\\big|\\det[J]\\big|\\,d\\xi\\,d\\eta - \\int_{\\partial\\Omega_I\\cap\\Gamma_N}q_b\\,d\\Gamma');
          d.p('with the signs \\(\\sigma_{\\mathrm b} = \\sigma_{\\mathrm l} = -1\\) and \\(\\sigma_{\\mathrm r} = \\sigma_{\\mathrm t} = +1\\) found above, and \\(H_{(s)}\\,d\\tau_s = H_\\eta\\,d\\xi\\) on the sides b and t, \\(H_\\xi\\,d\\eta\\) on the sides r and l. On a rectangle of the parameter square every side has the normal \\((0, \\pm1)\\) or \\((\\pm1, 0)\\): the whole geometry of the curved cell is carried by \\([G]\\). This is the construction of NDM ' + d.cite('ndm') + '. Inserting the approximation, \\(\\partial T^h/\\partial\\xi = \\sum_J (\\partial N_J/\\partial\\xi)\\hat T_J\\), the entry of row \\(I\\) is a sum of side contributions, \\(K_{IJ} = \\sum_{s\\in\\mathcal S_I}K^{(s)}_{IJ}\\), with');
          e.ndmK = d.eq('\\begin{aligned} K^{(\\mathrm b)}_{IJ} &= -\\int_{\\mathrm b}k\\left(G_{21}\\frac{\\partial N_J}{\\partial\\xi} + G_{22}\\frac{\\partial N_J}{\\partial\\eta}\\right)d\\xi, & \\qquad K^{(\\mathrm t)}_{IJ} &= \\int_{\\mathrm t}k\\left(G_{21}\\frac{\\partial N_J}{\\partial\\xi} + G_{22}\\frac{\\partial N_J}{\\partial\\eta}\\right)d\\xi, \\\\ K^{(\\mathrm r)}_{IJ} &= \\int_{\\mathrm r}k\\left(G_{11}\\frac{\\partial N_J}{\\partial\\xi} + G_{12}\\frac{\\partial N_J}{\\partial\\eta}\\right)d\\eta, & \\qquad K^{(\\mathrm l)}_{IJ} &= -\\int_{\\mathrm l}k\\left(G_{11}\\frac{\\partial N_J}{\\partial\\xi} + G_{12}\\frac{\\partial N_J}{\\partial\\eta}\\right)d\\eta \\end{aligned}');
          d.p('A side on \\(\\Gamma_N\\) contributes nothing to \\(K_{IJ}\\): its flux is known and sits in \\(R_I\\). In the code the normal of (' + e.ndg + ') and its counterparts are used directly at every Gauss point; the \\(\\{H\\}\\) form above shows where the metric enters, and Section 8 checks that both give the same number.');
        } else {
          d.p('and on every side, traversed counter-clockwise with running parameter \\(\\tau\\), \\(n_x\\,d\\Gamma = (\\partial y/\\partial\\tau)\\,d\\tau\\) and \\(n_y\\,d\\Gamma = -(\\partial x/\\partial\\tau)\\,d\\tau\\). The traction integral of (' + e.comp + ') is thus taken side by side along the parameter, with the normal matrix built from the mapped tangent:');
          d.eq('[n]\\,d\\Gamma = [n_\\tau]\\,d\\tau, \\qquad [n_\\tau] = \\begin{bmatrix}\\dfrac{\\partial y}{\\partial\\tau} & 0 & -\\dfrac{\\partial x}{\\partial\\tau}\\\\[6pt] 0 & -\\dfrac{\\partial x}{\\partial\\tau} & \\dfrac{\\partial y}{\\partial\\tau}\\end{bmatrix}, \\qquad [K_{IJ}] = \\sum_{s\\in\\mathcal S_I}\\int_s[n_\\tau][E][B_J]\\,t\\,d\\tau');
          d.p('where \\(\\mathcal S_I\\) are the sides of cell \\(I\\) that do not lie on \\(\\Gamma_N\\); the traction on the others is known and sits in \\(\\{R_I\\}\\).');
        }
      } else {
        d.sub('The cell boundary in the physical plane');
        d.p('Cell \\(I\\) is a polygon in \\((x, y)\\). On a straight side from vertex \\(A\\) to vertex \\(B\\), traversed counter-clockwise with \\(\\tau \\in [0, 1]\\), the outward normal times the length element is');
        e.ndg = d.eq('n_x\\,d\\Gamma = (y_B - y_A)\\,d\\tau, \\qquad n_y\\,d\\Gamma = -(x_B - x_A)\\,d\\tau');
        d.p('and the shape functions and their derivatives are evaluated directly at the physical Gauss points of the sides.');
      }
      d.sub('Gauss quadrature on the sides and the source term');
      d.p('Every side is split at the knot lines it crosses (the map may have a kink there) and integrated with \\(n_g\' = ' + C.ngE + '\\) Gauss points per piece, \\(\\int_{\\tau_0}^{\\tau_1}g\\,d\\tau \\approx \\sum_{a} g(\\tau_a)\\,(\\Delta\\tau/2)\\,W_a\\) with \\(\\tau_a = \\tau_0 + (1 + \\tilde\\tau_a)\\,\\Delta\\tau/2\\), where \\(\\tilde\\tau_a\\) and \\(W_a\\) are the points and weights of the one-dimensional Gauss-Legendre rule on \\([-1, 1]\\). The source integral over the cell is computed by splitting the cell into triangles from its centroid' + (C.isP ? ' in the parameter square' : '') + ', with a three-point rule on each triangle' + (C.isP ? ' and \\(|\\det[J]|\\) at each point' : '') + '.');
      d.sub('Rows of the nodes on \\(\\Gamma_D\\)');
      d.p('A node on an essential edge has no balance equation; its row states the essential condition at the node, by collocation:');
      e.coll = d.eq(C.heat ? '\\sum_{J=1}^{n}N_J(\\mathbf x_I)\\,\\hat T_J = \\bar T' : '\\sum_{J=1}^{n}N_J(\\mathbf x_I)\\begin{Bmatrix}\\hat u_J\\\\ \\hat v_J\\end{Bmatrix} = \\begin{Bmatrix}\\bar u\\\\ \\bar v\\end{Bmatrix}');
      d.p(C.interp ? 'For this interpolating field the row reduces to \\(' + C.Uh + '_I = ' + C.Ub + '\\).'
        : C.fld.kind === 'nurbs' ? 'For the NURBS field the row contains only functions of the edge row of control points (the others vanish on the edge): one entry where the functions interpolate, several elsewhere. Together, the collocation rows of an edge determine its control variables, and for a constant prescribed value they give \\(' + (C.heat ? 'T^h = \\bar T' : 'u^h = \\bar u') + '\\) along the whole edge.'
        : 'For this non-interpolating field the row has several entries, interior nodes among them, and the condition holds only at the node, not along the whole edge.');
      d.sub('Assembly');
      d.algo('Assembly of the divergence system, row by row', [
        'Set \\([K] = [0]\\) (' + C.ndof + ' \\(\\times\\) ' + C.ndof + ') and \\(\\{R\\} = \\{0\\}\\).',
        'For every node \\(I\\) on \\(\\Gamma_D\\): write the collocation row (' + e.coll + ').',
        'For every other node \\(I\\): for every side of its cell and every Gauss point on it: if the side lies on \\(\\Gamma_N\\), subtract the known ' + (C.heat ? 'flux' : 'traction') + ' times \\(d\\Gamma\\) from \\(R_I\\); otherwise evaluate the shape functions and their derivatives at the point and add ' + (C.heat ? '\\(k(\\partial N_J/\\partial x\\,n_x + \\partial N_J/\\partial y\\,n_y)\\,d\\Gamma\\) to \\(K_{IJ}\\)' : '\\([n][E][B_J]\\,t\\,d\\Gamma\\) to the block \\([K_{IJ}]\\)') + ' for every non-zero \\(N_J\\).',
        'Subtract the source integral over the cell from \\(R_I\\).'
      ]);
    }
  }
  // the boundary vector of the loaded edge(s), with the edge parameter and, for plane stress, the outward normals of all four edges
  function edgeTerm(C) {
    var d = C.d, md = C.md, e = C.e, le = F.EDGES.filter(function (g) { return md.bc[g] === 'nat'; }), E0 = le[0], P = EDGEP[E0], r = P.run;
    var rule = C.ngE === C.ng && C.glTab ? 'the one-dimensional points \\(\\tilde\\xi_a\\) and weights \\(W_a\\) of Table ' + C.glTab + ', used along the edge' : 'the ' + C.ngE + '-point Gauss-Legendre rule, points \\(\\tilde\\xi_a\\) and weights \\(W_a\\)';
    var list = le.map(function (g) { return '\\(' + EDGE[g] + '\\)'; }).join(' and ');
    var piece = 'for a piece \\([' + r + '_0,\\ ' + r + '_0 + \\Delta ' + r + ']\\) with \\(' + r + '_a = ' + r + '_0 + (1 + \\tilde\\xi_a)\\,\\Delta ' + r + '/2\\)';
    d.p('The boundary integral runs along the loaded edge' + (le.length > 1 ? 's' : '') + ', ' + list + ', piece by piece over the cells along ' + (le.length > 1 ? 'each edge' : 'the edge') + ', in the edge parameter, with \\(n_g\' = ' + C.ngE + '\\) Gauss points per piece (' + rule + ').' +
      (C.heat ? ' On \\(' + EDGE[E0] + '\\) the running parameter is \\(' + r + '\\), \\(d\\Gamma\\) comes from (' + e.area + '), and, ' + piece + ','
        : ' A normal pull needs the outward normal. Along an edge traversed counter-clockwise, the tangent turned clockwise by a right angle gives the outward normal times the length element; the map keeps the orientation of the parameter square (\\(\\det[J] > 0\\)), and on the edges \\(\\eta = 1\\) and \\(\\xi = 0\\) the counter-clockwise direction is that of decreasing parameter, which changes the signs. With every edge integral taken in the direction of increasing parameter,'));
    if (C.heat) {
      e.edge = d.eq('B_I = \\int_{\\Gamma_N}N_I\\,q_b\\,d\\Gamma \\approx \\sum_{\\text{pieces}}\\ \\sum_{a=1}^{' + C.ngE + '}N_I' + P.pt + '\\,q_b\\,\\sqrt{\\left(\\frac{\\partial x}{\\partial ' + r + '}\\right)^{2} + \\left(\\frac{\\partial y}{\\partial ' + r + '}\\right)^{2}}\\,\\bigg|_{a}\\frac{\\Delta ' + r + '}{2}\\,W_a');
      if (le.length > 1) d.p('The other loaded edge is treated in the same way, with its own running parameter.');
      return;
    }
    e.nedge = d.eq('\\begin{aligned} \\begin{Bmatrix}n_x\\\\ n_y\\end{Bmatrix}d\\Gamma = {} & \\begin{Bmatrix}\\partial y/\\partial\\xi\\\\ -\\partial x/\\partial\\xi\\end{Bmatrix}d\\xi\\ \\ \\text{on } \\eta = 0, \\qquad \\begin{Bmatrix}\\partial y/\\partial\\eta\\\\ -\\partial x/\\partial\\eta\\end{Bmatrix}d\\eta\\ \\ \\text{on } \\xi = 1, \\\\[4pt] & \\begin{Bmatrix}-\\partial y/\\partial\\xi\\\\ \\partial x/\\partial\\xi\\end{Bmatrix}d\\xi\\ \\ \\text{on } \\eta = 1, \\qquad \\begin{Bmatrix}-\\partial y/\\partial\\eta\\\\ \\partial x/\\partial\\eta\\end{Bmatrix}d\\eta\\ \\ \\text{on } \\xi = 0 \\end{aligned}');
    d.p('On \\(' + EDGE[E0] + '\\) the running parameter is \\(' + r + '\\) and, ' + piece + ', the boundary vector of the pull \\(\\{\\bar b\\} = \\bar\\sigma_n\\{n_x\\ \\ n_y\\}^T\\) is' + (le.length > 1 ? ' (the other loaded edge in the same way)' : ''));
    e.edge = d.eq('\\{B_I\\} = \\int_{\\Gamma_N}N_I\\{\\bar b\\}\\,t\\,d\\Gamma \\approx \\sum_{\\text{pieces}}\\ \\sum_{a=1}^{' + C.ngE + '}N_I' + P.pt + '\\,\\bar\\sigma_n\\begin{Bmatrix}' + P.n[0] + '\\\\ ' + P.n[1] + '\\end{Bmatrix}_{\\!a}t\\,\\frac{\\Delta ' + r + '}{2}\\,W_a');
  }
  // which integration cells are parallelograms: [J] the same at four interior points
  function affineCells(C) {
    var md = C.md, o = new Float64Array(6), cnt = 0;
    md.cells.forEach(function (c) {
      var J0 = null, ok = true;
      [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.6, 0.7]].forEach(function (r) {
        md.geo.map(c.u0 + r[0] * (c.u1 - c.u0), c.v0 + r[1] * (c.v1 - c.v0), o, 1, 1);
        var J = [o[2], o[3], o[4], o[5]], s = Math.max(Math.abs(J[0]), Math.abs(J[1]), Math.abs(J[2]), Math.abs(J[3])) || 1;
        if (!J0) J0 = J; else for (var k = 0; k < 4; k++) if (Math.abs(J[k] - J0[k]) > 1e-9 * s) ok = false;
      });
      if (ok) cnt++;
    });
    return cnt;
  }
  function weightsVary(S) { var w0 = S.P[0][2]; return S.P.some(function (P) { return Math.abs(P[2] - w0) > 1e-12 * Math.abs(w0); }); }
  // whether the n_g × n_g rule integrates [K] exactly for this pairing, and why not
  function quadNote(C) {
    var f = C.fld, ng = C.ng, nc = C.nc, ex = 2 * ng - 1, rule = ng + ' \\(\\times\\) ' + ng, s = 'An \\(n_g\\)-point rule integrates polynomials up to degree \\(2n_g - 1 = ' + ex + '\\) exactly. ';
    if (f.kind === 'mf') return s + 'Meshfree functions are not polynomials, and their supports do not follow the cells, so no Gauss rule integrates them exactly; the quadrature error decreases as \\(n_g\\) grows, but it is not estimated here.';
    var aff = affineCells(C), dx, dy, what, under = [], tail;
    if (f.kind === 'nurbs') {
      dx = 2 * f.S.p; dy = 2 * f.S.q;
      what = 'Within a knot span the B-spline functions are polynomials of degree \\(p = ' + f.S.p + '\\) in \\(\\xi\\) and \\(q = ' + f.S.q + '\\) in \\(\\eta\\). On a parallelogram the integrand of \\(K_{IJ}\\) is then a polynomial of degree \\(2p = ' + dx + '\\) in \\(\\xi\\) and \\(2q = ' + dy + '\\) in \\(\\eta\\), integrated exactly by \\((p + 1) \\times (q + 1)\\) points, the usual rule of isogeometric analysis. ';
    } else {
      dx = dy = 2 * f.order;
      what = 'On a parallelogram the integrand of \\(K_{IJ}\\) for ' + el(f.order) + ' elements is a polynomial of degree ' + dx + ' in each direction, integrated exactly by ' + (f.order + 1) + ' \\(\\times\\) ' + (f.order + 1) + ' points. ';
    }
    if (dx > ex) under.push('\\(\\xi\\)');
    if (dy > ex) under.push('\\(\\eta\\)');
    var verdict = under.length ? 'The ' + rule + ' rule of this model under-integrates it in ' + under.join(' and ') + '. ' : 'The ' + rule + ' rule of this model would therefore be exact on parallelograms. ';
    var bad = ', the integrand, which contains the inverse of \\([J]\\), is not a polynomial, and no Gauss rule is exact', grow = ' (the error decreases as \\(n_g\\) grows).';
    if (f.kind === 'nurbs' && f.rat && weightsVary(C.md.S0)) tail = (under.length ? 'Moreover, the' : 'The') + ' NURBS functions of this model are rational' + (under.length ? '' : ', however') + ', so the integrand is not a polynomial and every Gauss rule leaves a quadrature error, which decreases as \\(n_g\\) grows.';
    else if (aff === nc) tail = 'All ' + nc + ' cells of this model are parallelograms (affine images of their parameter rectangles), so ' + (under.length ? 'the quadrature error comes from the under-integration alone.' : 'the integrals of \\([K]\\) are exact up to rounding.');
    else if (aff === 0) tail = 'No cell of this model is a parallelogram: \\([J]\\) varies within every cell' + bad + grow;
    else tail = aff + ' of the ' + nc + ' cells of this model are parallelograms; in the others \\([J]\\) varies' + bad + ' there' + grow;
    return s + what + verdict + tail;
  }
  function exactGL(ng, a) {
    var T = { 1: ['\\(0,\\ 2\\)'], 2: ['\\(-1/\\sqrt3,\\ 1\\)', '\\(1/\\sqrt3,\\ 1\\)'], 3: ['\\(-\\sqrt{3/5},\\ 5/9\\)', '\\(0,\\ 8/9\\)', '\\(\\sqrt{3/5},\\ 5/9\\)'] };
    return T[ng] ? T[ng][a] : '';
  }

  /* ═════════════ 7  the matrix system and the essential conditions ═════════════ */
  function secSystem(C) {
    var d = C.d, e = C.e, st = C.st, sys = C.sys, md = C.md, model = C.model;
    d.sec('The matrix system and the essential conditions');
    d.sub('Size, sparsity and symmetry');
    var dens = (100 * st.density).toFixed(1);
    d.p('The assembled matrix has ' + C.ndof + ' rows and columns' + (sys.size !== C.ndof ? ' (the displayed system, after the essential conditions, ' + sys.size + ')' : '') + '. The displayed matrix has ' + st.nnz + ' non-zero entries (' + dens + ' %) and a half-bandwidth of ' + st.bandwidth + '; it is ' + (st.symmetric ? 'symmetric' : 'not symmetric') + '. ' +
      'The bandwidth depends on the numbering of the unknowns: here the nodes are numbered with \\(' + (C.fld.kind === 'mf' && C.fld.lat && C.fld.lat.J > C.fld.lat.I ? '\\xi' : '\\eta') + '\\) running fastest' + (C.heat ? '' : ', and the two unknowns of a node are adjacent') + '.');
    var spf = figSparsity(C);
    d.fig(spf, 'Sparsity pattern of the displayed system (' + sys.size + ' \\(\\times\\) ' + sys.size + ')' + (spf.binned ? ', in blocks of ' + num(spf.binned, 3) + ' \\(\\times\\) ' + num(spf.binned, 3) + ' entries' : '') + (C.method === 'lagrange' && C.anyEss ? '; the multiplier rows and columns in blue' : '') + (C.D && C.anyEss ? '; collocation rows in red' : '') + '.');
    d.sub('Why the matrix is singular before the essential conditions');
    if (!C.D && C.heat) {
      d.p('The shape functions sum to 1 everywhere (partition of unity), so the constant field \\(T^h = c\\) is produced by \\(\\hat T_J = c\\) for every \\(J\\). Its gradient vanishes, and therefore every row of \\([K]\\) sums to zero:');
      e.null = d.eq('\\sum_{J=1}^{n}K_{IJ} = \\int_\\Omega k\\left(\\frac{\\partial N_I}{\\partial x}\\frac{\\partial}{\\partial x}\\sum_{J}N_J + \\frac{\\partial N_I}{\\partial y}\\frac{\\partial}{\\partial y}\\sum_{J}N_J\\right)d\\Omega = 0 \\qquad\\Longleftrightarrow\\qquad [K]\\{1\\} = \\{0\\}');
      d.p('Physically, a uniform temperature produces no heat flow. The essential condition removes this null mode; a model with insulated or loaded edges only has no unique solution.');
    } else if (!C.D) {
      d.p('A rigid translation, \\(\\hat u_J = c_x\\) and \\(\\hat v_J = c_y\\) for every \\(J\\), produces \\(\\{u^h\\} = \\{c_x\\ \\ c_y\\}^T\\) by the partition of unity, hence zero strain and zero force: \\([K]\\) has the two translations as null vectors. A rigid rotation \\(u = -\\theta y\\), \\(v = \\theta x\\) also has zero strain; it is a third null vector only if the field reproduces linear functions of \\(x\\) and \\(y\\)' + (C.lin ? ', which it does here' : ', which it does not exactly on this pairing') + '. The essential conditions remove these modes.');
    } else {
      d.p('The shape functions sum to 1 at every point, so their derivatives sum to zero at every Gauss point of every side:');
      d.eqx('\\sum_{J=1}^{n}N_J = 1 \\quad\\Longrightarrow\\quad \\sum_{J=1}^{n}\\frac{\\partial N_J}{\\partial x} = \\sum_{J=1}^{n}\\frac{\\partial N_J}{\\partial y} = 0');
      d.p((C.heat ? 'A constant field' : 'A rigid translation') + ' therefore has no ' + (C.heat ? 'flux' : 'strain, and no traction,') + ' on any side, whether the sides of the cell form a closed curve or not (a cell with a side on \\(\\Gamma_N\\) leaves that side out), and every balance row sums to zero, \\(\\sum_J K_{IJ} = 0\\)' + (C.heat ? '' : ' over the \\(x\\) columns and over the \\(y\\) columns') + '. Only the collocation rows of the nodes on \\(\\Gamma_D\\) do not have this property; without them the system is singular.');
    }
    d.sub(C.D ? 'Essential conditions: collocation rows' : 'Imposing the essential conditions');
    if (C.D) {
      var nd = model.rows.filter(function (r) { return r.kind === 'dirichlet'; }).length;
      d.p(C.anyEss ? 'The ' + nd + ' nodes on \\(\\Gamma_D\\) carry the collocation rows (' + e.coll + '). The system stays square, ' + C.ndof + ' \\(\\times\\) ' + C.ndof + ', and non-symmetric; no partition is applied. A non-symmetric solver (LU with pivoting, GMRES) is needed.' : 'This model has no essential edge: every row is a balance row and the system is singular.');
      return;
    }
    if (!C.anyEss) { d.p('This model has no essential edge: the singular system is displayed as it is.'); return; }
    if (C.unavail) {
      d.p('The direct partition needs unknowns that fix the trace of the field on \\(\\Gamma_D\\) by themselves: nodal values (Lagrange) or the boundary control variables (NURBS, whose trace on an edge is the NURBS curve of these variables). The meshfree trace on \\(\\Gamma_D\\) also depends on interior nodes, so the tool does not apply the direct method to it and the system is displayed without the essential condition. The penalty and Lagrange multiplier methods below apply to any field.');
      return;
    }
    if (C.method === 'direct') {
      d.p('The unknowns are split into the free ones (f) and the prescribed ones (c), those of the ' + sys.npres / md.dof + ' nodes on \\(\\Gamma_D\\)' + (C.fld.kind === 'nurbs' ? '. For the NURBS field these are the control variables of the boundary rows of control points; the trace of the field on an edge is the NURBS (or B-spline) curve of these variables, whose functions sum to 1, so setting all of them to \\(' + C.Ub + '\\) gives \\(' + (C.heat ? 'T^h = \\bar T' : 'u^h = \\bar u') + '\\) along the whole edge (for a constant prescribed value)' : '') + '. Partitioning the system,');
      e.part = d.eq(('\\begin{bmatrix}[K_{ff}] & [K_{fc}]\\\\ [K_{cf}] & [K_{cc}]\\end{bmatrix}\\begin{Bmatrix}\\{' + (C.Uh) + '_f\\}\\\\ \\{' + (C.Ub) + '_c\\}\\end{Bmatrix} = \\begin{Bmatrix}\\{R_f\\}\\\\ \\{R_c\\} + \\{B^D_c\\}\\end{Bmatrix}'));
      d.p('where \\(\\{B^D_c\\}\\) are the entries of the reaction vector \\(\\{B^D\\}\\) of (' + e.sys + ') in the prescribed rows; in the free rows \\(\\{B^D\\}\\) vanishes, because the free functions vanish on \\(\\Gamma_D\\). The first row gives the system that is solved, of size ' + sys.size + ' \\(\\times\\) ' + sys.size + ', and the second row then gives the reactions:');
      d.eq(('[K_{ff}]\\{' + (C.Uh) + '_f\\} = \\{R_f\\} - [K_{fc}]\\{' + (C.Ub) + '_c\\}, \\qquad \\{B^D_c\\} = [K_{cf}]\\{' + (C.Uh) + '_f\\} + [K_{cc}]\\{' + (C.Ub) + '_c\\} - \\{R_c\\}'));
      d.p('Deleting the prescribed columns without moving \\([K_{fc}]\\{' + C.Ub + '_c\\}\\) to the right-hand side would be wrong whenever the prescribed value is not zero' + (C.heat ? ', as here (\\(\\bar T = ' + C.H.Tbar + '\\))' : '') + '. Row-column condensation keeps \\([K_{ff}]\\) symmetric.');
    } else if (C.method === 'penalty') {
      d.p('The penalty method adds to the total potential a term that grows with the squared violation of the condition on \\(\\Gamma_D\\):');
      e.pen = d.eq(C.heat ? '\\Pi_\\beta = \\frac12\\int_\\Omega k\\left[\\left(\\frac{\\partial T^h}{\\partial x}\\right)^{2} + \\left(\\frac{\\partial T^h}{\\partial y}\\right)^{2}\\right]d\\Omega - \\int_\\Omega T^h q_h\\,d\\Omega - \\int_{\\Gamma_N}T^h q_b\\,d\\Gamma + \\frac{\\beta}{2}\\int_{\\Gamma_D}\\big(T^h - \\bar T\\big)^2\\,d\\Gamma'
        : '\\Pi_\\beta = \\frac12\\int_\\Omega\\{\\varepsilon^h\\}^T[E]\\{\\varepsilon^h\\}\\,t\\,d\\Omega - \\int_\\Omega\\{u^h\\}^T\\{f\\}\\,t\\,d\\Omega - \\int_{\\Gamma_N}\\{u^h\\}^T\\{\\bar b\\}\\,t\\,d\\Gamma + \\frac{\\beta}{2}\\int_{\\Gamma_D}\\big(\\{u^h\\} - \\{\\bar u\\}\\big)^T\\big(\\{u^h\\} - \\{\\bar u\\}\\big)\\,d\\Gamma');
      d.p('Setting \\(\\partial\\Pi_\\beta/\\partial' + C.Uh + '_I = 0\\) for every \\(I\\) gives');
      d.eq(('\\big([K] + \\beta\\,[M_\\Gamma]\\big)\\{' + (C.Uh) + '\\} = \\{R\\} + \\beta\\,\\{g_\\Gamma\\}, \\qquad M_{\\Gamma,IJ} = \\int_{\\Gamma_D}N_I\\,N_J\\,d\\Gamma, \\qquad g_{\\Gamma,I} = \\int_{\\Gamma_D}N_I\\,' + (C.Ub) + '\\,d\\Gamma'));
      d.p('with \\(\\beta = 10^4 \\times \\max_I K_{II} / \\bar h = ' + num(sys.beta, 4) + '\\) (\\(\\bar h\\) the mean node spacing). Compared with (' + e.sys + '), the term \\(\\beta(\\{g_\\Gamma\\} - [M_\\Gamma]\\{' + C.Uh + '\\})\\) takes the place of the unknown reaction \\(\\{B^D\\}\\): the method sets ' + (C.heat ? '\\(\\lambda \\approx \\beta(\\bar T - T^h)\\)' : '\\(\\{\\lambda\\}\\,t \\approx \\beta(\\{\\bar u\\} - \\{u^h\\})\\)') + ' on \\(\\Gamma_D\\), so the condition is violated by an amount proportional to the reaction divided by \\(\\beta\\). The size and the symmetry of \\([K]\\) are kept, and the condition holds only approximately, with an error that decreases like \\(1/\\beta\\), while a very large \\(\\beta\\) worsens the conditioning. The exact solution makes the penalty term vanish but not the reaction, so the method is not variationally consistent; Nitsche\'s method, which keeps the reaction term, is the consistent alternative (choose it in the tool).');
    } else if (C.method === 'nitsche') {
      d.p('Nitsche\'s method ' + d.cite('nitsche') + ' keeps the reaction of the weak form (' + e.weak + ') but writes it with the field itself, ' + (C.heat ? '\\(\\lambda = k\\,\\partial T^h/\\partial n\\)' : '\\(\\{\\lambda\\} = [n][E]\\{\\varepsilon^h\\}\\)') + ', which is exact for the exact solution. That term alone makes the matrix non-symmetric, so its transpose is added, multiplied by the violation of the essential condition (zero for the exact solution), and a penalty term makes the form positive definite. For every weight function \\(w\\) built from the shape functions:');
      e.nit = d.eq(C.heat
        ? '\\begin{aligned} &\\int_\\Omega k\\left(\\frac{\\partial w}{\\partial x}\\frac{\\partial T^h}{\\partial x} + \\frac{\\partial w}{\\partial y}\\frac{\\partial T^h}{\\partial y}\\right)d\\Omega - \\int_{\\Gamma_D} w\\,k\\frac{\\partial T^h}{\\partial n}\\,d\\Gamma - \\int_{\\Gamma_D} k\\frac{\\partial w}{\\partial n}\\big(T^h - \\bar T\\big)\\,d\\Gamma + \\beta_N\\int_{\\Gamma_D} w\\big(T^h - \\bar T\\big)\\,d\\Gamma \\\\ &\\qquad = \\int_\\Omega w\\,q_h\\,d\\Omega + \\int_{\\Gamma_N} w\\,q_b\\,d\\Gamma, \\qquad \\frac{\\partial T^h}{\\partial n} = \\frac{\\partial T^h}{\\partial x}n_x + \\frac{\\partial T^h}{\\partial y}n_y \\end{aligned}'
        : '\\begin{aligned} &\\int_\\Omega\\{\\varepsilon(w)\\}^T[E]\\{\\varepsilon^h\\}\\,t\\,d\\Omega - \\int_{\\Gamma_D}\\{w\\}^T[n][E]\\{\\varepsilon^h\\}\\,t\\,d\\Gamma - \\int_{\\Gamma_D}\\big([n][E]\\{\\varepsilon(w)\\}\\big)^T\\big(\\{u^h\\} - \\{\\bar u\\}\\big)\\,t\\,d\\Gamma + \\beta_N\\int_{\\Gamma_D}\\{w\\}^T\\big(\\{u^h\\} - \\{\\bar u\\}\\big)\\,t\\,d\\Gamma \\\\ &\\qquad = \\int_\\Omega\\{w\\}^T\\{f\\}\\,t\\,d\\Omega + \\int_{\\Gamma_N}\\{w\\}^T\\{\\bar b\\}\\,t\\,d\\Gamma \\end{aligned}');
      d.p('With \\(w = N_I\\) and \\(' + (C.heat ? 'T^h' : '\\{u^h\\}') + ' = \\sum_J N_J\\,' + C.Uh + '_J\\) this is');
      d.eq('\\big([K] - [N_\\Gamma] - [N_\\Gamma]^T + \\beta_N[M_\\Gamma]\\big)\\{' + C.Uh + '\\} = \\{R\\} - \\{n_\\Gamma\\} + \\beta_N\\{g_\\Gamma\\}');
      d.eq(C.heat
        ? 'N_{\\Gamma,IJ} = \\int_{\\Gamma_D} N_I\\,k\\frac{\\partial N_J}{\\partial n}\\,d\\Gamma, \\qquad n_{\\Gamma,I} = \\int_{\\Gamma_D} k\\frac{\\partial N_I}{\\partial n}\\,\\bar T\\,d\\Gamma, \\qquad M_{\\Gamma,IJ} = \\int_{\\Gamma_D}N_I\\,N_J\\,d\\Gamma, \\qquad g_{\\Gamma,I} = \\int_{\\Gamma_D}N_I\\,\\bar T\\,d\\Gamma'
        : '\\begin{aligned} [N_{\\Gamma,IJ}] &= \\int_{\\Gamma_D} N_I\\,[n][E][B_J]\\,t\\,d\\Gamma, & \\{n_{\\Gamma,I}\\} &= \\int_{\\Gamma_D}\\big([n][E][B_I]\\big)^T\\{\\bar u\\}\\,t\\,d\\Gamma, \\\\ [M_{\\Gamma,IJ}] &= \\int_{\\Gamma_D}N_I N_J\\,t\\,d\\Gamma\\,[I_2], & \\{g_{\\Gamma,I}\\} &= \\int_{\\Gamma_D}N_I\\{\\bar u\\}\\,t\\,d\\Gamma \\end{aligned}');
      d.p('where ' + (C.heat ? '\\([N_\\Gamma]\\) holds the heat flux of each shape function through \\(\\Gamma_D\\)' : '\\([n][E][B_J]\\) is the traction on \\(\\Gamma_D\\) of the two unknowns of node \\(J\\), with \\([n] = \\begin{bmatrix} n_x & 0 & n_y\\\\ 0 & n_y & n_x\\end{bmatrix}\\)') + '. The parameter is \\(\\beta_N = \\alpha_N ' + (C.heat ? 'k' : 'E') + '/h\\) with \\(\\alpha_N = ' + num(sys.alphaN, 3) + '\\), where \\(h = |\\det[J]|\\,\\Delta/|d\\Gamma/dt|\\) is the width of the integration cell next to \\(\\Gamma_D\\) at each boundary Gauss point (\\(\\Delta\\) the parameter width of that cell across the edge; ' + (num(sys.hmin, 3) === num(sys.hmax, 3) ? 'here \\(h = ' + num(sys.hmin, 3) + '\\) and \\(\\beta_N = ' + num(sys.betaMin, 3) + '\\)' : 'here \\(h\\) runs from ' + num(sys.hmin, 3) + ' to ' + num(sys.hmax, 3) + ' and \\(\\beta_N\\) from ' + num(sys.betaMin, 3) + ' to ' + num(sys.betaMax, 3)) + '). A local width matters: a mean node spacing would be far too large for thin or tapered cells along \\(\\Gamma_D\\), and the matrix would lose positive definiteness. \\(\\beta_N\\) is much smaller than the penalty factor, because the consistency terms, not \\(\\beta_N\\), enforce the condition. The system keeps its size, ' + C.ndof + ' \\(\\times\\) ' + C.ndof + ', and its symmetry; it is positive definite when \\(\\alpha_N\\) exceeds a constant of the inverse estimate \\(\\|\\partial N/\\partial n\\|^2_{\\Gamma_D} \\le C\\,\\bar h^{-1}\\|\\nabla N\\|^2_{\\Omega}\\), which grows with the order and the support of the shape functions; the tool does not compute that constant but checks the matrix itself (Section 9). For meshfree shape functions the method and the choice of the parameter are discussed by Fern\u00e1ndez-M\u00e9ndez and Huerta ' + d.cite('fmhuerta') + '.');
    } else {
      var nmul = sys.nlambda / md.dof;
      if (C.heat) {
        d.p('The Lagrange multiplier method keeps the reaction \\(\\lambda\\) of the weak form (' + e.weak + ') as an unknown field on \\(\\Gamma_D\\), interpolated linearly between ' + nmul + ' multiplier nodes along the pieces of the essential edges, \\(\\lambda^h = \\sum_l\\psi_l\\,\\lambda_l\\), and imposes the essential condition in the weighted form \\(\\int_{\\Gamma_D}\\psi_l\\,(T^h - \\bar T)\\,d\\Gamma = 0\\) for every \\(l\\). The reaction vector of (' + e.sys + ') becomes \\(\\{B^D\\} = -[C]\\{\\lambda\\}\\), and the two sets of equations form the saddle-point system of size ' + sys.size + ' \\(\\times\\) ' + sys.size + ':');
        d.eq('\\begin{bmatrix}[K] & [C]\\\\ [C]^T & [0]\\end{bmatrix}\\begin{Bmatrix}\\{\\hat T\\}\\\\ \\{\\lambda\\}\\end{Bmatrix} = \\begin{Bmatrix}\\{R\\}\\\\ \\{g\\}\\end{Bmatrix}, \\qquad C_{Il} = -\\int_{\\Gamma_D}N_I\\,\\psi_l\\,d\\Gamma, \\qquad g_l = -\\int_{\\Gamma_D}\\psi_l\\,\\bar T\\,d\\Gamma');
        d.p('The same system makes stationary, with respect to both \\(\\{\\hat T\\}\\) and \\(\\{\\lambda\\}\\), the functional');
        e.lag = d.eq('\\begin{aligned} \\Pi_\\lambda &= \\Pi\\big(T^h\\big) - \\int_{\\Gamma_D}\\lambda^h\\big(T^h - \\bar T\\big)\\,d\\Gamma, \\\\ \\Pi\\big(T^h\\big) &= \\frac12\\int_\\Omega k\\left[\\left(\\frac{\\partial T^h}{\\partial x}\\right)^{2} + \\left(\\frac{\\partial T^h}{\\partial y}\\right)^{2}\\right]d\\Omega - \\int_\\Omega T^h q_h\\,d\\Omega - \\int_{\\Gamma_N}T^h q_b\\,d\\Gamma = \\frac12\\{\\hat T\\}^T[K]\\{\\hat T\\} - \\{\\hat T\\}^T\\{R\\} \\end{aligned}');
        d.p('where \\(\\Pi\\) is the total potential of the problem without the essential condition: \\(\\partial\\Pi_\\lambda/\\partial\\{\\hat T\\} = \\{0\\}\\) is the first block row and \\(\\partial\\Pi_\\lambda/\\partial\\{\\lambda\\} = \\{0\\}\\) the second. The multiplier is the heat flowing into the domain through \\(\\Gamma_D\\). Summing the first block row over \\(I\\), the symmetry of \\([K]\\) and \\([K]\\{1\\} = \\{0\\}\\) remove \\([K]\\), and the partition of unity gives \\(\\sum_I C_{Il} = -\\int_{\\Gamma_D}\\psi_l\\,d\\Gamma\\); hence \\(\\int_{\\Gamma_D}\\lambda^h\\,d\\Gamma = -\\sum_I R_I\\): whatever the solution, the heat that leaves through \\(\\Gamma_D\\) equals the heat generated plus the heat let in through \\(\\Gamma_N\\).');
      } else {
        var nlam = sys.nlambda;
        d.p('The Lagrange multiplier method keeps the reaction \\(\\{\\lambda\\}\\) of the weak form (' + e.weak + ') as an unknown field on \\(\\Gamma_D\\), interpolated linearly between ' + nmul + ' multiplier nodes along the pieces of the essential edges, \\(\\{\\lambda^h\\} = \\sum_l\\psi_l\\{\\lambda_l\\}\\) with \\(\\{\\lambda_l\\} = \\{\\lambda_{x,l}\\ \\ \\lambda_{y,l}\\}^T\\), and imposes the essential condition in the weighted form \\(\\int_{\\Gamma_D}\\psi_l\\,(\\{u^h\\} - \\{\\bar u\\})\\,t\\,d\\Gamma = \\{0\\}\\) for every \\(l\\). The reaction vector of (' + e.sys + ') becomes \\(\\{B^D\\} = -[C]\\{\\lambda\\}\\), and the two sets of equations form the saddle-point system');
        d.eq('\\begin{bmatrix}[K] & [C]\\\\ [C]^T & [0]\\end{bmatrix}\\begin{Bmatrix}\\{\\hat u\\}\\\\ \\{\\lambda\\}\\end{Bmatrix} = \\begin{Bmatrix}\\{R\\}\\\\ \\{g\\}\\end{Bmatrix}, \\qquad [C_{Il}] = -\\int_{\\Gamma_D}N_I\\,\\psi_l\\,t\\,d\\Gamma\\begin{bmatrix}1 & 0\\\\ 0 & 1\\end{bmatrix}, \\qquad \\{g_l\\} = -\\int_{\\Gamma_D}\\psi_l\\,\\{\\bar u\\}\\,t\\,d\\Gamma');
        d.p('\\([C]\\) has ' + C.ndof + ' rows and ' + nlam + ' columns: each pair \\((I, l)\\) is a \\(2 \\times 2\\) block that couples \\(\\hat u_I\\) with \\(\\lambda_{x,l}\\) and \\(\\hat v_I\\) with \\(\\lambda_{y,l}\\), which makes the displayed system \\((' + C.ndof + ' + ' + nlam + ') \\times (' + C.ndof + ' + ' + nlam + ') = ' + sys.size + ' \\times ' + sys.size + '\\). The same system makes stationary, with respect to both \\(\\{\\hat u\\}\\) and \\(\\{\\lambda\\}\\), the functional');
        e.lag = d.eq('\\begin{aligned} \\Pi_\\lambda &= \\Pi\\big(\\{u^h\\}\\big) - \\int_{\\Gamma_D}\\{\\lambda^h\\}^T\\big(\\{u^h\\} - \\{\\bar u\\}\\big)\\,t\\,d\\Gamma, \\\\ \\Pi\\big(\\{u^h\\}\\big) &= \\frac12\\int_\\Omega\\{\\varepsilon^h\\}^T[E]\\{\\varepsilon^h\\}\\,t\\,d\\Omega - \\int_\\Omega\\{u^h\\}^T\\{f\\}\\,t\\,d\\Omega - \\int_{\\Gamma_N}\\{u^h\\}^T\\{\\bar b\\}\\,t\\,d\\Gamma = \\frac12\\{\\hat u\\}^T[K]\\{\\hat u\\} - \\{\\hat u\\}^T\\{R\\} \\end{aligned}');
        d.p('where \\(\\Pi\\) is the total potential energy of the plate without the essential condition. The multiplier is the reaction: the traction that the supports exert on the plate. Summing the \\(x\\) rows of the first block row, a rigid translation removes \\([K]\\) (it is symmetric and \\([K]\\) times a translation is zero) and the partition of unity gives \\(\\sum_I N_I = 1\\) on \\(\\Gamma_D\\); with the \\(y\\) rows in the same way, \\(\\int_{\\Gamma_D}\\{\\lambda^h\\}\\,t\\,d\\Gamma = -\\sum_I\\{R_I\\}\\): whatever the solution, the reactions balance the applied loads.');
      }
      d.p('The system is symmetric but indefinite (the zero block), and the multiplier interpolation must not be too rich compared with the trace of the field on \\(\\Gamma_D\\) (the inf-sup condition); this is not checked here.');
    }
  }

  /* ═════════════ 8  worked example ═════════════ */
  function secExample(C) {
    if (C.D) return exampleDiv(C);
    var d = C.d, md = C.md, model = C.model, c = C.cell, cell = md.cells[c], LG = F.localGalerkin(model, c), e = C.e, GL = NB.GL[C.ng], fld = C.fld, dof = md.dof;
    C.LG = LG;
    var du = cell.u1 - cell.u0, dv = cell.v1 - cell.v0, nl = LG.nodes.length;
    d.sec('Worked example: cell ' + (c + 1) + ', Gauss point by Gauss point');
    d.sub('The cell and its shape functions');
    d.p('Cell ' + (c + 1) + ' is the image of the parameter rectangle \\([' + num(cell.u0, 5) + ',\\ ' + num(cell.u1, 5) + '] \\times [' + num(cell.v0, 5) + ',\\ ' + num(cell.v1, 5) + ']\\), so \\(\\Delta\\xi_e = ' + num(du, 5) + '\\), \\(\\Delta\\eta_e = ' + num(dv, 5) + '\\) and \\(\\Delta\\xi_e\\Delta\\eta_e/4 = ' + num(du * dv / 4, 5) + '\\). ' + nl + ' shape functions are non-zero in it' + (fld.kind === 'mf' ? ' (the union over its Gauss points)' : '') + '; Table ' + (d.ntab + 1) + ' gives their local and global numbers, and Figure ' + (d.nfig + 1) + ' shows the cell with its Gauss points.');
    var bbx = domainBox(md), scl = Math.max(bbx[1] - bbx[0], bbx[3] - bbx[2]);
    var rows = LG.nodes.map(function (I, i) { var p = md.xy[I]; return [String(i + 1), String(I + 1), m$(num0(p[0], scl, 4)), m$(num0(p[1], scl, 4))]; });
    d.table({ cols: [{ a: 'c' }, { a: 'c' }, { a: 'r' }, { a: 'r' }], head: ['local \\(i\\)', 'global \\(I\\)', '\\(x_I\\)', '\\(y_I\\)'], rows: rows, cap: 'Shape functions that are non-zero in cell ' + (c + 1) + ': local and global numbers, and the position of their node' + (fld.kind === 'nurbs' ? ' (image of the Greville point)' : '') + '.', size: nl > 12 ? 'small' : '' });
    d.fig(figZoomCell(C, LG), 'Cell ' + (c + 1) + '. Left: its parent square with the ' + LG.pts.length + ' Gauss points, numbered as in Table ' + (d.ntab + 1) + '. Right: the cell (gold) in \\((x, y)\\), its Gauss points (blue crosses) and the local numbers \\(i\\) of the nodes whose functions are non-zero in it (grey: other nodes).');
    d.sub('Gauss points, Jacobian and weights');
    var grows = LG.pts.map(function (P, g) {
      var a = Math.floor(g / C.ng), b = g % C.ng;
      return [String(g + 1), nm(GL.p[a], 4), nm(GL.p[b], 4), nm(P.u, 5), nm(P.v, 5), nm(P.x, 5), nm(P.y, 5), nm(P.det, 5), nm(GL.w[a] * GL.w[b], 5), nm(P.w * P.det, 5)];
    });
    d.p('Table ' + (d.ntab + 1) + ' lists the Gauss points of the cell through both maps of (' + e.two + '), with \\(\\det[J]\\) and the factor \\(w_g\\) of (' + e.gsum + ').');
    d.table({ cols: [{ a: 'c' }].concat([0, 1, 2, 3, 4, 5, 6, 7, 8].map(function () { return { a: 'r' }; })), head: ['\\(g\\)', '\\(\\tilde\\xi\\)', '\\(\\tilde\\eta\\)', '\\(\\xi\\)', '\\(\\eta\\)', '\\(x\\)', '\\(y\\)', '\\(\\det[J]\\)', '\\(W_g\\)', '\\(w_g\\)'], rows: grows, cap: 'Gauss points of cell ' + (c + 1) + ': parent, parameter and physical coordinates, Jacobian determinant, Gauss weight and \\(w_g = |\\det[J]|\\,(\\Delta\\xi_e\\Delta\\eta_e/4)\\,W_g\\).', size: 'small' });
    var P0 = LG.pts[0], J = P0.J, det = P0.det, i0 = 0, j0 = Math.min(1, nl - 1), Ii = LG.nodes[i0], Ij = LG.nodes[j0];
    d.p('At Gauss point 1 the Jacobian matrix and its inverse are');
    var jmx = Math.max.apply(null, J.map(Math.abs));
    d.eq(('[J]_1 = \\begin{bmatrix}' + (num0(J[0], jmx, 5)) + ' & ' + (num0(J[1], jmx, 5)) + '\\\\ ' + (num0(J[2], jmx, 5)) + ' & ' + (num0(J[3], jmx, 5)) + '\\end{bmatrix}, \\qquad \\det[J]_1 = ' + (num(det, 6)) + ', \\qquad [J]^{-1}_1 = \\begin{bmatrix}' + (num0(J[3] / det, jmx / Math.abs(det), 5)) + ' & ' + (num0(-J[1] / det, jmx / Math.abs(det), 5)) + '\\\\ ' + (num0(-J[2] / det, jmx / Math.abs(det), 5)) + ' & ' + (num0(J[0] / det, jmx / Math.abs(det), 5)) + '\\end{bmatrix}'));
    // shape-function derivatives of the two chosen functions at Gauss point 1
    var dpar = null;
    if (C.isP) {
      var m = fld.at(P0.u, P0.v, 1, 1); dpar = {};
      for (var k = 0; k < m; k++) dpar[fld.idx[k]] = [fld.phi[k], fld.d1[k], fld.d2[k]];
    }
    var per0 = LG.per[0], ph = function (I) { var a = per0 ? per0.ids.indexOf(I) : -1; return a < 0 ? [0, 0, 0] : [per0.phi[a], per0.gx[a], per0.gy[a]]; };
    if (C.isP && dpar) {
      var pi = dpar[Ii] || [0, 0, 0], pj = dpar[Ij] || [0, 0, 0], xi = ph(Ii), xj = ph(Ij);
      d.p('The shape functions of local nodes \\(i = ' + (i0 + 1) + '\\) (global ' + (Ii + 1) + ') and \\(j = ' + (j0 + 1) + '\\) (global ' + (Ij + 1) + ') have, at Gauss point 1, the values \\(N_i = ' + num(pi[0], 5) + '\\), \\(N_j = ' + num(pj[0], 5) + '\\) and the parameter derivatives below; (' + e.dNx + ') turns them into physical derivatives:');
      d.eq(('\\begin{Bmatrix}\\dfrac{\\partial N_i}{\\partial x}\\\\[6pt] \\dfrac{\\partial N_i}{\\partial y}\\end{Bmatrix}_{\\!1} = [J]^{-1}_1\\begin{Bmatrix}' + (num(pi[1], 5)) + '\\\\ ' + (num(pi[2], 5)) + '\\end{Bmatrix} = \\begin{Bmatrix}' + (num(xi[1], 5)) + '\\\\ ' + (num(xi[2], 5)) + '\\end{Bmatrix}, \\qquad \\begin{Bmatrix}\\dfrac{\\partial N_j}{\\partial x}\\\\[6pt] \\dfrac{\\partial N_j}{\\partial y}\\end{Bmatrix}_{\\!1} = [J]^{-1}_1\\begin{Bmatrix}' + (num(pj[1], 5)) + '\\\\ ' + (num(pj[2], 5)) + '\\end{Bmatrix} = \\begin{Bmatrix}' + (num(xj[1], 5)) + '\\\\ ' + (num(xj[2], 5)) + '\\end{Bmatrix}'));
    } else {
      var yi = ph(Ii), yj = ph(Ij);
      d.p('The shape functions of local nodes \\(i = ' + (i0 + 1) + '\\) (global ' + (Ii + 1) + ') and \\(j = ' + (j0 + 1) + '\\) (global ' + (Ij + 1) + ') are evaluated directly at the physical point of Gauss point 1: \\(N_i = ' + num(yi[0], 5) + '\\), \\(\\partial N_i/\\partial x = ' + num(yi[1], 5) + '\\), \\(\\partial N_i/\\partial y = ' + num(yi[2], 5) + '\\); \\(N_j = ' + num(yj[0], 5) + '\\), \\(\\partial N_j/\\partial x = ' + num(yj[1], 5) + '\\), \\(\\partial N_j/\\partial y = ' + num(yj[2], 5) + '\\).');
    }
    // one entry (heat) or the (1, 1) entry of one block (stress), point by point
    d.sub(C.heat ? 'One entry of the local matrix' : 'One block of the local matrix');
    var H = C.H, Dm = C.Dm, t = C.S.t, sum = 0, crow = [], scale = 0;
    LG.pts.forEach(function (P, g) {
      var S = LG.per[g]; if (!S) return;
      var a = S.ids.indexOf(Ii), b = S.ids.indexOf(Ij), ax = a < 0 ? 0 : S.gx[a], ay = a < 0 ? 0 : S.gy[a], bx = b < 0 ? 0 : S.gx[b], by = b < 0 ? 0 : S.gy[b], wq = P.w * P.det;
      var f = C.heat ? H.k * (ax * bx + ay * by) : t * (ax * Dm[0] * bx + ay * Dm[8] * by), cg = f * wq;
      sum += cg; scale = Math.max(scale, Math.abs(cg));
      crow.push([String(g + 1), nm(ax, 5), nm(ay, 5), nm(bx, 5), nm(by, 5), nm(f, 5), nm(wq, 5), nm(cg, 5)]);
    });
    var kij = C.heat ? LG.ke[i0 * LG.nl + j0] : LG.ke[(2 * i0) * LG.nl + 2 * j0];
    C.exK = { manual: sum, code: kij };
    d.p('By (' + e.gsum + '), ' + (C.heat ? '\\(k^e_{' + (i0 + 1) + (j0 + 1) + '}\\)' : 'the first entry of the block \\([k^e_{' + (i0 + 1) + (j0 + 1) + '}]\\), \\(t\\,(E_{11}\\,\\partial N_i/\\partial x\\ \\partial N_j/\\partial x + E_{33}\\,\\partial N_i/\\partial y\\ \\partial N_j/\\partial y)\\) integrated,') + ' is the sum of one integrand value times \\(w_g\\) per Gauss point (Table ' + (d.ntab + 1) + ').');
    d.table({ cols: [{ a: 'c' }, { a: 'r' }, { a: 'r' }, { a: 'r' }, { a: 'r' }, { a: 'r' }, { a: 'r' }, { a: 'r' }],
      head: ['\\(g\\)', '\\(\\partial N_i/\\partial x\\)', '\\(\\partial N_i/\\partial y\\)', '\\(\\partial N_j/\\partial x\\)', '\\(\\partial N_j/\\partial y\\)', 'integrand', '\\(w_g\\)', 'contribution'],
      rows: crow.concat([['', '', '', '', '', '', 'sum', nm(sum, 8)]]), cap: (C.heat ? 'Contributions to \\(k^e_{' + (i0 + 1) + (j0 + 1) + '}\\)' : 'Contributions to the (1, 1) entry of \\([k^e_{' + (i0 + 1) + (j0 + 1) + '}]\\)') + ' (local \\(i = ' + (i0 + 1) + '\\), \\(j = ' + (j0 + 1) + '\\); global ' + (Ii + 1) + ', ' + (Ij + 1) + ').', size: 'small' });
    var okK = Math.abs(sum - kij) <= 1e-12 * Math.max(1, Math.abs(kij), scale);
    d.note(okK ? 'PASS' : 'FAIL', 'The sum, ' + nm(sum, 10) + ', equals the entry assembled by the tool, ' + nm(kij, 10) + '.');
    if (!C.heat) {
      var b0 = 2 * i0 * LG.nl + 2 * j0;
      d.p('The whole block, from the local matrix:');
      d.eq(('[k^e_{' + (i0 + 1) + (j0 + 1) + '}] = \\begin{bmatrix}' + (num0(LG.ke[b0], scale, 5)) + ' & ' + (num0(LG.ke[b0 + 1], scale, 5)) + '\\\\ ' + (num0(LG.ke[b0 + LG.nl], scale, 5)) + ' & ' + (num0(LG.ke[b0 + LG.nl + 1], scale, 5)) + '\\end{bmatrix}'));
    }
    // the local matrix (or its leading block) and where it goes
    d.sub('The local matrix and its place in the global matrix');
    var nshow = C.heat ? Math.min(nl, 9) : Math.min(nl, 4), ns = nshow * dof, kmax = 0;
    for (var q = 0; q < LG.ke.length; q++) kmax = Math.max(kmax, Math.abs(LG.ke[q]));
    // a common power of ten keeps the columns narrow
    var ex = kmax > 0 ? Math.floor(Math.log10(kmax)) : 0; if (ex >= -1 && ex <= 2) ex = 0;
    var sc = Math.pow(10, -ex);
    var lab = function (r) { var node = Math.floor(r / dof), comp = r % dof; return String(LG.nodes[node] + 1) + (dof === 2 ? (comp ? 'y' : 'x') : ''); };
    var head = [''].concat(Array.apply(null, Array(ns)).map(function (_, cc) { return lab(cc); }));
    var dig = fixedDigits(kmax * sc), mrows = []; for (var r = 0; r < ns; r++) { var row = [lab(r)]; for (var cc = 0; cc < ns; cc++) row.push(m$(fixedNum(LG.ke[r * LG.nl + cc] * sc, dig))); mrows.push(row); }
    d.p((ns < LG.nl ? 'The local matrix is ' + LG.nl + ' \\(\\times\\) ' + LG.nl + '; Table ' + (d.ntab + 1) + ' shows its leading ' + ns + ' \\(\\times\\) ' + ns + ' block' : 'Table ' + (d.ntab + 1) + ' shows the local matrix') + ', with every row and column labelled by the global ' + (dof === 2 ? 'unknown (node and direction)' : 'unknown') + ' it is added to. Row \\(i\\) of \\([k^e]\\) is added to row \\(I(e, i)\\) of \\([K]\\), column by column.');
    d.table({ cols: [{ a: 'l' }].concat(head.slice(1).map(function () { return { a: 'r' }; })), head: head, rows: mrows, cap: 'Local matrix of cell ' + (c + 1) + (ns < LG.nl ? ' (leading block)' : '') + ', rows and columns labelled by global unknowns' + (ex ? '; entries \\(\\times 10^{' + ex + '}\\)' : '') + '.', size: ns > 6 ? 'tiny' : 'small' });
    if (md.src) {
      var fv = []; for (var r2 = 0; r2 < Math.min(LG.nl, 12); r2++) fv.push(lab(r2) + ': ' + m$(num0(LG.fe[r2], 1, 4)));
      d.p('The local source vector \\(\\{q^e\\}\\) of the cell' + (LG.nl > 12 ? ' (first 12 entries)' : '') + ' is ' + fv.join(', ') + '; it sums to ' + nm(sumArr(LG.fe, dof, 0), 6) + (C.heat ? ', the source times the area of the cell.' : ' in \\(x\\) and ' + nm(sumArr(LG.fe, dof, 1), 6) + ' in \\(y\\), the body force times the volume of the cell.'));
    }
  }
  // fixed-point numbers with four significant digits for the largest entry of a table (narrow, aligned columns)
  function fixedDigits(max) { return max > 0 ? Math.max(0, Math.min(8, 3 - Math.floor(Math.log10(max)))) : 4; }
  function fixedNum(v, d) { if (Math.abs(v) < 0.5 * Math.pow(10, -d)) return '0'; var s = v.toFixed(d); return s.indexOf('.') >= 0 ? s.replace(/0+$/, '').replace(/\.$/, '') : s; }
  function sumArr(a, dof, comp) { var s = 0; for (var i = comp; i < a.length; i += dof) s += a[i]; return s; }

  function exampleDiv(C) {
    var d = C.d, md = C.md, model = C.model, I = C.node, LD = F.localDivergence(model, I), row = LD.row, cell = LD.cell, e = C.e, fld = C.fld, dof = md.dof, k = C.H.k, t = C.S.t, Dm = C.Dm;
    C.LD = LD;
    d.sec('Worked example: the row of node ' + (I + 1));
    if (row.kind === 'dirichlet') {
      var cols = LD.cols, vals = cols.map(function (J) { return model.A.get(dof * I, dof * J); }), s = vals.reduce(function (a, b) { return a + b; }, 0);
      d.p('Node ' + (I + 1) + ' lies on \\(\\Gamma_D\\), so its row is the collocation condition (' + e.coll + '). The non-zero entries are the values of the shape functions at the node: ' + cols.slice(0, 24).map(function (J, q) { return '\\(N_{' + (J + 1) + '} = ' + num(vals[q], 5) + '\\)'; }).join(', ') + (cols.length > 24 ? ', ...' : '') + '.');
      d.note(Math.abs(s - 1) < 1e-10 ? 'PASS' : 'FAIL', 'They sum to ' + nm(s, 10) + ' (partition of unity), so a uniform field equal to the prescribed value satisfies the row exactly.');
      d.p('Choose a node away from \\(\\Gamma_D\\) in the tool to see a balance row worked out.');
      return;
    }
    d.sub('The cell of node ' + (I + 1));
    var sideName = function (s) { return cell.space === 'param' ? SIDE[s] : String(s + 1); };
    if (cell.space === 'param') {
      var p = cell.pts;
      d.p('The cell of node ' + (I + 1) + ' is the image of the parameter rectangle \\([' + num(p[0][0], 5) + ',\\ ' + num(p[1][0], 5) + '] \\times [' + num(p[0][1], 5) + ',\\ ' + num(p[2][1], 5) + ']\\). Table ' + (d.ntab + 1) + ' lists its four sides with their length in \\((x, y)\\) and what is known on them.');
    } else d.p('The cell of node ' + (I + 1) + ' is a polygon with ' + cell.pts.length + ' sides in \\((x, y)\\). Table ' + (d.ntab + 1) + ' lists them with their length and what is known on them.');
    var srows = LD.sides.map(function (sd, s) {
      var kind = !sd.tag ? 'interior: flux from the field' : sd.known === 'ess' ? 'on \\(\\Gamma_D\\) (node not on it): from the field' : sd.known === 'nat' ? 'on \\(\\Gamma_N\\), loaded: known, to \\(R_I\\)' : 'on \\(\\Gamma_N\\), zero: nothing';
      return [sideName(s) + (cell.space === 'param' ? ' (' + SIDEN[SIDE[s]] + ')' : ''), sd.tag ? m$(EDGE[sd.tag]) : '-', nm(sd.len, 5), kind];
    });
    d.table({ cols: [{ a: 'l' }, { a: 'l' }, { a: 'r' }, { a: 'p', w: 0.42 }], head: ['Side', 'Edge', 'Length', 'Flux'], rows: srows, cap: 'Sides of the cell of node ' + (I + 1) + '.', size: 'small' });
    // the diagonal entry, point by point
    d.sub(C.heat ? 'The diagonal entry \\(K_{II}\\), point by point' : 'The diagonal block, point by point');
    var tot = 0, scale = 0, prow = [], firstP = null, firstD = null;
    row.pts.forEach(function (P, q) {
      if (P.tag && md.bc[P.tag] !== 'ess') { prow.push([sideName(P.side), String(q + 1), nm(P.x, 4), nm(P.y, 4), nm(P.nx, 4), nm(P.ny, 4), '', '', 'known']); return; }
      var m = cell.space === 'param' ? F.shapeAt(md, P.u, P.v, P.su, P.sv, P.o) : fld.at(P.x, P.y);
      var gx = cell.space === 'param' ? md.gx : fld.d1, gy = cell.space === 'param' ? md.gy : fld.d2, a = -1;
      for (var z = 0; z < m; z++) if (fld.idx[z] === I) a = z;
      var nx = a < 0 ? 0 : gx[a], ny = a < 0 ? 0 : gy[a];
      var cgv = C.heat ? k * (nx * P.nx + ny * P.ny) : t * (P.nx * Dm[0] * nx + P.ny * Dm[8] * ny);
      tot += cgv; scale = Math.max(scale, Math.abs(cgv));
      if (!firstP && cell.space === 'param') { firstP = P; firstD = [nx, ny]; }
      prow.push([sideName(P.side), String(q + 1), nm(P.x, 4), nm(P.y, 4), nm(P.nx, 4), nm(P.ny, 4), nm(nx, 4), nm(ny, 4), nm(cgv, 5)]);
    });
    var code = C.heat ? model.A.get(I, I) : model.A.get(2 * I, 2 * I);
    C.exK = { manual: tot, code: code };
    d.p('Every Gauss point on a side contributes ' + (C.heat ? '\\(k(\\partial N_I/\\partial x\\,n_x + \\partial N_I/\\partial y\\,n_y)\\,d\\Gamma\\)' : '\\(t\\,n_x E_{11}\\,(\\partial N_I/\\partial x)\\,d\\Gamma\\) plus \\(t\\,n_y E_{33}\\,(\\partial N_I/\\partial y)\\,d\\Gamma\\) to the first entry of the block') + ', where \\(n_x d\\Gamma\\) and \\(n_y d\\Gamma\\) already include the Gauss weight and the length factor of the piece (Table ' + (d.ntab + 1) + ').');
    d.table({ cols: [{ a: 'c' }, { a: 'c' }, { a: 'r' }, { a: 'r' }, { a: 'r' }, { a: 'r' }, { a: 'r' }, { a: 'r' }, { a: 'r' }],
      head: ['side', '\\(g\\)', '\\(x\\)', '\\(y\\)', '\\(n_x d\\Gamma\\)', '\\(n_y d\\Gamma\\)', '\\(\\partial N_I/\\partial x\\)', '\\(\\partial N_I/\\partial y\\)', 'contribution'],
      rows: prow.concat([['', '', '', '', '', '', '', 'sum', nm(tot, 8)]]), cap: 'Gauss points on the sides of the cell of node ' + (I + 1) + ' and their contributions to ' + (C.heat ? '\\(K_{II}\\)' : 'the (1, 1) entry of \\([K_{II}]\\)') + ' (known: the flux of a loaded or insulated side is not computed from the field).', size: 'tiny' });
    var ok = Math.abs(tot - code) <= 1e-12 * Math.max(1, Math.abs(code), scale);
    d.note(ok ? 'PASS' : 'FAIL', 'The sum, ' + nm(tot, 10) + ', equals the entry assembled by the tool, ' + nm(code, 10) + '.' + (C.heat ? ' It is negative: a unit \\(\\hat T_I\\) drives heat out of its own cell.' : ''));
    // the NDM form at one point
    if (C.heat && firstP) {
      var o = firstP.o, J = [o[2], o[3], o[4], o[5]], det = J[0] * J[3] - J[2] * J[1], s = firstP.side;
      var Ji = [J[3] / det, -J[1] / det, -J[2] / det, J[0] / det];   // [J]⁻¹ = [[a, b], [c, d]]
      var Gm = [Ji[0] * Ji[0] + Ji[2] * Ji[2], Ji[0] * Ji[1] + Ji[2] * Ji[3], Ji[1] * Ji[0] + Ji[3] * Ji[2], Ji[1] * Ji[1] + Ji[3] * Ji[3]].map(function (v) { return v * Math.abs(det); });
      var m2 = fld.at(firstP.u, firstP.v, firstP.su, firstP.sv), dn = [0, 0];
      for (var z = 0; z < m2; z++) if (fld.idx[z] === I) dn = [fld.d1[z], fld.d2[z]];
      var Hx = k * (Gm[0] * dn[0] + Gm[1] * dn[1]), He = k * (Gm[2] * dn[0] + Gm[3] * dn[1]);
      var pts = cell.pts, A0 = pts[s], B0 = pts[(s + 1) % 4], dtau = s % 2 === 0 ? Math.abs(B0[0] - A0[0]) : Math.abs(B0[1] - A0[1]);
      // weight of the point along the side: n dΓ = (T_y, −T_x)·w with T = J-mapped (B − A); recover w from the length
      var Tx = o[2] * (B0[0] - A0[0]) + o[4] * (B0[1] - A0[1]), Ty = o[3] * (B0[0] - A0[0]) + o[5] * (B0[1] - A0[1]), wr = firstP.len / (Math.hypot(Tx, Ty) || 1);
      var sgn = s === 0 || s === 3 ? -1 : 1, Hs = s % 2 === 0 ? He : Hx, viaH = sgn * Hs * dtau * wr, viaN = k * (firstD[0] * firstP.nx + firstD[1] * firstP.ny);
      d.p('The same contribution in the NDM form (' + e.ndmK + '): at the first Gauss point on side ' + SIDE[s] + ',');
      var jm = Math.max.apply(null, J.map(Math.abs)), gm = Math.max.apply(null, Gm.map(Math.abs));
      d.eq(('[J] = \\begin{bmatrix}' + (num0(J[0], jm, 5)) + ' & ' + (num0(J[1], jm, 5)) + '\\\\ ' + (num0(J[2], jm, 5)) + ' & ' + (num0(J[3], jm, 5)) + '\\end{bmatrix}, \\quad [G] = \\begin{bmatrix}' + (num0(Gm[0], gm, 5)) + ' & ' + (num0(Gm[1], gm, 5)) + '\\\\ ' + (num0(Gm[2], gm, 5)) + ' & ' + (num0(Gm[3], gm, 5)) + '\\end{bmatrix}, \\quad \\begin{Bmatrix}\\dfrac{\\partial N_I}{\\partial\\xi}\\\\[6pt] \\dfrac{\\partial N_I}{\\partial\\eta}\\end{Bmatrix} = \\begin{Bmatrix}' + (num(dn[0], 5)) + '\\\\ ' + (num(dn[1], 5)) + '\\end{Bmatrix}, \\quad \\{H\\} = \\begin{Bmatrix}' + (num(Hx, 5)) + '\\\\ ' + (num(He, 5)) + '\\end{Bmatrix}'));
      d.p('and with the length of the side in the parameter, \\(\\Delta\\tau = ' + num(dtau, 5) + '\\), and the weight of the point along it, \\(w = ' + num(wr, 5) + '\\) (its Gauss weight times half the fraction of the side in its piece), the term \\(' + (sgn < 0 ? '-' : '+') + 'H_{' + (s % 2 === 0 ? '\\eta' : '\\xi') + '}\\,\\Delta\\tau\\,w = ' + num(viaH, 8) + '\\), against \\(' + num(viaN, 8) + '\\) from the physical normal.');
      d.note(Math.abs(viaH - viaN) <= 1e-12 * Math.max(1, Math.abs(viaN)) ? 'PASS' : 'FAIL', 'The \\(\\{H\\}\\) form of NDM and the physical normal give the same contribution.');
    }
    // the whole row
    d.sub('The whole row');
    var cols2 = LD.cols, list = [], rs = [0, 0];
    cols2.forEach(function (J) { for (var a = 0; a < dof; a++) { var v = model.A.get(dof * I, dof * J + a); rs[a] += v; } });
    var shown = cols2.slice(0, 32), rmax = 0;
    shown.forEach(function (J) { rmax = Math.max(rmax, Math.abs(model.A.get(dof * I, dof * J))); });
    var rdig = fixedDigits(rmax);
    for (var q = 0; q < shown.length; q += 4) {
      var r = [];
      for (var z2 = 0; z2 < 4; z2++) { var J2 = shown[q + z2]; if (J2 == null) { r.push('', ''); continue; } r.push(String(J2 + 1) + (dof === 2 ? 'x' : ''), m$(fixedNum(model.A.get(dof * I, dof * J2), rdig))); }
      list.push(r);
    }
    d.p('Row ' + (dof === 2 ? 2 * I + 1 : I + 1) + ' of \\([K]\\) has ' + cols2.length + ' non-zero ' + (dof === 2 ? 'blocks' : 'entries') + ' (Table ' + (d.ntab + 1) + (cols2.length > 32 ? ', the first 32' : '') + '): the functions whose support meets the boundary of the cell.');
    d.table({ cols: [{ a: 'c' }, { a: 'r' }, { a: 'c' }, { a: 'r' }, { a: 'c' }, { a: 'r' }, { a: 'c' }, { a: 'r' }], head: ['\\(J\\)', '\\(K_{IJ}\\)', '\\(J\\)', '\\(K_{IJ}\\)', '\\(J\\)', '\\(K_{IJ}\\)', '\\(J\\)', '\\(K_{IJ}\\)'], rows: list, cap: 'Non-zero entries of row ' + (dof === 2 ? 2 * I + 1 : I + 1) + (dof === 2 ? ' (the \\(x\\) columns)' : '') + '.', size: 'small' });
    d.note(Math.abs(rs[0]) <= 1e-10 * C.st.max ? 'PASS' : 'FAIL', 'The row sums to ' + nm(rs[0], 3) + ' over the ' + (dof === 2 ? '\\(x\\) columns' : 'columns') + ': a uniform field has no flux through the cell boundary.');
    var known = 0; row.pts.forEach(function (P) { if (P.tag && md.bc[P.tag] === 'nat') known += C.heat ? -C.H.qbar * P.len : -t * C.S.tbar * P.nx; });
    var Rb = LD.rhs[0], parts = [];
    if (md.src) parts.push('the source part \\(' + num0(Rb - known, 1, 6) + '\\)');
    if (Math.abs(known) > 0) parts.push('the known ' + (C.heat ? 'inflow' : 'traction') + ' part \\(' + num(known, 6) + '\\)');
    d.p('The right-hand side of the row is \\(R_I = ' + num0(Rb, 1, 6) + '\\)' + (dof === 2 ? ' in \\(x\\) and \\(' + num0(LD.rhs[1], 1, 6) + '\\) in \\(y\\)' : '') + (parts.length ? (dof === 2 ? '; in \\(x\\): ' : ': ') + parts.join(' and ') : (md.src || C.anyNat ? '; the cell carries no source and no loaded side' : '')) + '.');
  }

  /* ═════════════ 9  verification ═════════════ */
  function secVerify(C) {
    var d = C.d, md = C.md, model = C.model, st = C.st, rows = [], dof = md.dof, n = C.ndof;
    function add(name, expect, got, status) { rows.push([name, expect, got, '[[' + status + ']]']); }
    d.sec('Verification');
    d.p('The derivation predicts identities that the assembled matrices must satisfy. Table ' + (d.ntab + 1) + ' checks them for this model; PASS means the identity holds to rounding, OPEN that the property is not established by this document. Residuals are divided by \\(\\max|K_{IJ}|\\) and, when the test vector grows linearly with \\(x\\) or \\(y\\), also by the size \\(L = ' + num(C.size, 4) + '\\) of the domain (the diagonal of its bounding box), so that every relative value is dimensionless.');
    if (!C.D) {
      var K = model.K, kmax = maxAbs(K.a);
      if (C.heat) {
        var r1 = maxAbs(matvec(K, new Float64Array(n).fill(1))) / kmax;
        add('Partition of unity: \\([K]\\{1\\} = \\{0\\}\\) before the essential conditions', '0', nm(r1, 2) + ' (relative)', r1 < 1e-10 ? 'PASS' : 'FAIL');
      } else {
        [0, 1].forEach(function (c) { var v = new Float64Array(n); for (var I = 0; I < n / 2; I++) v[2 * I + c] = 1; var r = maxAbs(matvec(K, v)) / kmax; add('Rigid translation in \\(' + (c ? 'y' : 'x') + '\\) gives no force', '0', nm(r, 2) + ' (relative)', r < 1e-10 ? 'PASS' : 'FAIL'); });
        var rot = new Float64Array(n), pts = C.fld.kind === 'nurbs' ? C.fld.S.P : md.xy;
        for (var I2 = 0; I2 < n / 2; I2++) { rot[2 * I2] = -pts[I2][1]; rot[2 * I2 + 1] = pts[I2][0]; }
        var rr = maxAbs(matvec(K, rot)) / (kmax * C.size);
        add('Rigid rotation gives no force', C.lin ? '0' : 'not exact on this pairing', nm(rr, 2) + ' (relative, per unit \\(L\\))', C.lin ? (rr < 1e-9 ? 'PASS' : 'FAIL') : 'NOTE');
      }
      var asym = 0; for (var i = 0; i < n; i++) for (var j = 0; j < i; j++) asym = Math.max(asym, Math.abs(K.a[i * n + j] - K.a[j * n + i]));
      add('Symmetry of \\([K]\\)', '0', nm(asym / kmax, 2) + ' (relative)', asym <= 1e-10 * kmax ? 'PASS' : 'FAIL');
      // source and boundary loads, separated by a second assembly without the source
      var md2 = Object.create(md); md2.src = false; var g2 = F.galerkin(md2), fN = g2.f, fQ = model.f.map(function (v, q) { return v - fN[q]; });
      if (md.src) {
        if (C.heat) { var sQ = fQ.reduce(function (a, b) { return a + b; }, 0); add('Source: \\(\\sum_I Q_I = q_h\\times\\) area of the representation', nm(C.H.s * model.area, 8), nm(sQ, 8), Math.abs(sQ - C.H.s * model.area) < 1e-10 * Math.max(1, model.area) ? 'PASS' : 'FAIL'); }
        else { var sy = sumArr(fQ, 2, 1); add('Body force: \\(\\sum_I Q_{I,y} = f_y\\,t\\times\\) area', nm(C.S.b[1] * C.S.t * model.area, 8), nm(sy, 8), Math.abs(sy - C.S.b[1] * C.S.t * model.area) < 1e-10 * Math.max(1, model.area) ? 'PASS' : 'FAIL'); }
      }
      if (C.anyNat) {
        var L = 0, Lx = 0, Ly = 0;
        F.EDGES.forEach(function (e) { if (md.bc[e] !== 'nat') return; model.epts[e].forEach(function (pc) { pc.forEach(function (P) { L += P.w; Lx += P.w * P.nx; Ly += P.w * P.ny; }); }); });
        if (C.heat) { var sB = fN.reduce(function (a, b) { return a + b; }, 0); add('Inflow: \\(\\sum_I B_I = q_b\\,L_N\\), with \\(L_N\\) the length of the loaded edges by the same edge quadrature (a check of \\(\\sum_I N_I = 1\\) along them)', nm(C.H.qbar * L, 8), nm(sB, 8), Math.abs(sB - C.H.qbar * L) < 1e-10 * Math.max(1, L) ? 'PASS' : 'FAIL'); }
        else { var bx = sumArr(fN, 2, 0), by = sumArr(fN, 2, 1); add('Traction: \\(\\sum_I \\{B_I\\} = \\bar\\sigma_n\\,t\\int\\{n\\}\\,d\\Gamma\\) over the loaded edges, by the same edge quadrature (a check of \\(\\sum_I N_I = 1\\) along them)', '(' + num(C.S.tbar * C.S.t * Lx, 6) + ', ' + num(C.S.tbar * C.S.t * Ly, 6) + ')', '(' + num(bx, 6) + ', ' + num(by, 6) + ')', Math.abs(bx - C.S.tbar * C.S.t * Lx) + Math.abs(by - C.S.tbar * C.S.t * Ly) < 1e-10 * Math.max(1, L) ? 'PASS' : 'FAIL'); }
      }
    } else {
      var A = model.A, amax = maxAbs(A.a), one = matvec(A, new Float64Array(n).fill(1)), cellR = 0, collR = 0, anyColl = false;
      model.rows.forEach(function (r, I) { for (var c2 = 0; c2 < dof; c2++) { var v = one[dof * I + c2]; if (r.kind === 'cell') cellR = Math.max(cellR, Math.abs(v)); else { anyColl = true; collR = Math.max(collR, Math.abs(v - 1)); } } });
      add('Balance rows: \\(\\sum_J K_{IJ} = 0\\)', '0', nm(cellR / amax, 2) + ' (relative)', cellR <= 1e-10 * amax ? 'PASS' : 'FAIL');
      if (anyColl) add('Collocation rows: \\(\\sum_J N_J(\\mathbf x_I) = 1\\)', '1', 'deviation ' + nm(collR, 2), collR < 1e-10 ? 'PASS' : 'FAIL');
      if (C.heat) {
        var pts2 = C.fld.kind === 'nurbs' ? C.fld.S.P : md.xy, xv = new Float64Array(n); for (var I3 = 0; I3 < n; I3++) xv[I3] = pts2[I3][0];
        var rx = matvec(A, xv), worst = 0, cnt = 0;
        model.dual.forEach(function (c3, I) { if (model.rows[I].kind === 'cell' && c3.tags.every(function (tg) { return tg === null; })) { worst = Math.max(worst, Math.abs(rx[I])); cnt++; } });
        add('Closed interior cells: \\([K]\\{x\\} = 0\\) (\\(\\oint n_x\\,d\\Gamma = 0\\))', C.lin ? '0' : 'not exact on this pairing', nm(worst / (amax * C.size), 2) + ' (relative, per unit \\(L\\)) over ' + cnt + ' cells', C.lin ? (worst <= 1e-8 * amax * C.size ? 'PASS' : 'FAIL') : 'NOTE');
      }
      add('Symmetry', 'not expected', st.symmetric ? 'symmetric' : 'non-symmetric', 'NOTE');
    }
    var sd = sideDet(C);
    if (sd) add('\\(\\det[J] > 0\\) at every Gauss point: on the cell sides (fluxes) and in the ' + C.cellsName + ' (area)', '\\(> 0\\)', '\\([' + num(sd[0], 4) + ',\\ ' + num(sd[1], 4) + ']\\) and \\([' + num(model.jmin, 4) + ',\\ ' + num(model.jmax, 4) + ']\\)', Math.min(sd[0], model.jmin) > 0 ? 'PASS' : 'FAIL');
    else add('\\(\\det[J] > 0\\) at every Gauss point' + (C.D ? ' of the ' + C.cellsName + ' (area)' : ''), '\\(> 0\\)', '\\([' + num(model.jmin, 4) + ',\\ ' + num(model.jmax, 4) + ']\\)', model.jmin > 0 ? 'PASS' : 'FAIL');
    if (C.fld.kind === 'mf' || C.geo.kind === 'mf') add('Meshfree evaluations (moment matrix invertible at every point)', 'none failed', (model.bad || 0) + ' failed', model.bad ? 'FAIL' : 'PASS');
    if (C.exK) add('Worked example (Section 8) against the assembled ' + (C.D ? 'row' : 'local matrix'), nm(C.exK.code, 8), nm(C.exK.manual, 8), Math.abs(C.exK.manual - C.exK.code) <= 1e-10 * Math.max(1, Math.abs(C.exK.code)) ? 'PASS' : 'FAIL');
    // solvability indicator of the displayed system
    var expectSing = !C.anyEss || C.unavail, pr = C.sys.size <= 700 ? pivotRatio(C.sys.A) : NaN, sing = isFinite(pr) && !expectSing && !(pr > 1e-12);
    if (isFinite(pr)) add('Displayed system: smallest / largest pivot of LU with partial pivoting', expectSing ? 'about 0 (singular, as derived)' : 'clearly above 0', nm(pr, 2), expectSing ? (pr < 1e-9 ? 'PASS' : 'NOTE') : (pr > 1e-12 ? 'PASS' : 'FAIL'));
    if (!C.D && (C.method === 'nitsche' || C.method === 'penalty') && C.anyEss && C.sys.size <= 700) {
      var pd = cholOK(C.sys.A);
      add('Displayed system positive definite (Cholesky factorization succeeds)', 'yes', pd ? 'yes' : 'no', pd ? 'PASS' : 'FAIL');
      if (!pd) C.indefinite = true;
    }
    add('Accuracy and convergence of the solution', '', 'not computed (the system is not solved)', 'OPEN');
    add('Quadrature error of the integrals', '', 'not estimated', 'OPEN');
    if (C.D) add('Stability of the divergence form (uniqueness on refinement)', '', 'not established here', 'OPEN');
    d.table({ cols: [{ a: 'p', w: 0.4 }, { a: 'p', w: 0.2 }, { a: 'p', w: 0.24 }, { a: 'l' }], head: ['Check', 'Expected', 'Computed', ''], rows: rows, cap: 'Verification of the assembled system for this model.', size: 'small' });
    if (sing) { C.singular = true; d.p(singular(C)); }
    else if (C.indefinite) d.p(indefinite(C));
  }
  // why a Nitsche (or penalty) system that should be positive definite is not
  function indefinite(C) {
    var f = C.fld;
    if (f.kind === 'fe' && f.order === 2 && C.ng < 3)
      return '**The displayed system is not positive definite.** Q9 elements integrated with ' + C.ng + ' \\(\\times\\) ' + C.ng + ' Gauss points have a zero-energy (hourglass) mode, \\(\\phi = (\\tilde\\xi^2 - 1/3)(\\tilde\\eta^2 - 1/3)\\), whose gradient vanishes at the Gauss points. ' +
        (C.method === 'nitsche' ? 'Nitsche\'s method is positive definite only when the domain matrix controls the normal derivative of the field on \\(\\Gamma_D\\) (the inverse estimate of Section 7); under-integration breaks that control, and the indefinite consistency terms \\(-[N_\\Gamma] - [N_\\Gamma]^T\\) are no longer outweighed. ' : '') +
        'With 3 \\(\\times\\) 3 Gauss points the mode disappears and the check passes.';
    return '**The displayed system is not positive definite.** ' + (C.method === 'nitsche' ? 'The factor \\(\\alpha_N = ' + num(C.sys.alphaN, 3) + '\\) is below the constant of the inverse estimate for these shape functions (Section 7); a larger \\(\\alpha_N\\) (NITSCHE_ALPHA in the Python script) restores positive definiteness, at the cost of conditioning.' : 'The penalty term does not remove a null mode of \\([K]\\) on this discretization.');
  }
  // why a system that should be regular came out singular
  function singular(C) {
    var f = C.fld;
    if (f.kind === 'fe' && f.order === 2 && C.ng < 3 && !C.D) {
      return '**The displayed system is singular.** Q9 elements integrated with ' + C.ng + ' \\(\\times\\) ' + C.ng + ' Gauss points have a zero-energy (hourglass) mode: \\(\\phi = (\\tilde\\xi^2 - 1/3)(\\tilde\\eta^2 - 1/3)\\) is biquadratic, so it lies in every Q9 element, yet its gradient vanishes at the Gauss points \\(\\tilde\\xi, \\tilde\\eta = \\pm 1/\\sqrt3\\), so it adds nothing to \\([K]\\); with the same pattern in every element it is a global mode. ' +
        (C.method === 'lagrange' ? 'Its trace on an essential edge, proportional to \\(\\tilde\\eta^2 - 1/3\\) on every piece, is orthogonal to the linear multipliers, so the constraint does not remove it either. ' : C.method === 'penalty' ? 'Its trace on an essential edge vanishes at the two Gauss points of every edge piece, so the penalty term does not remove it either. ' : C.method === 'nitsche' ? 'Its trace and its normal derivative on an essential edge both vanish at the two Gauss points of every edge piece, so Nitsche\'s terms do not remove it either. ' : '') +
        'With 3' + ' \\(\\times\\) ' + '3 Gauss points (exact for this integrand on an affine element) the mode disappears; this is the classical lesson of reduced integration.';
    }
    return '**The displayed system is singular to working precision.** The derivation holds, but this discretization leaves a null mode that the essential conditions do not remove; more Gauss points or another essential-condition method should be tried.';
  }

  /* ═════════════ 10  limitations ═════════════ */
  function secLimits(C) {
    var d = C.d, L = [];
    d.sec('Limitations');
    L.push('The system is assembled but not solved: this document shows how it comes about, not how accurate its solution is. Convergence rates and errors need a solver and a reference solution.');
    L.push(C.heat ? 'All data are dimensionless (\\(k = ' + C.H.k + '\\), unit loads): \\(k\\) scales \\([K]\\), and \\(q_h\\), \\(q_b\\) and \\(\\bar T\\) scale the right-hand side; none of them changes the sparsity pattern or the identities of Section 9.'
      : 'All data are dimensionless (\\(E = ' + C.S.E + '\\), unit loads): \\(E\\) and \\(t\\) scale \\([K]\\) (and \\(\\nu\\) changes its entries), and the loads scale \\(\\{R\\}\\); none of them changes the sparsity pattern or the identities of Section 9.');
    L.push('Integrals are evaluated with a fixed number of Gauss points; for rational or meshfree integrands the quadrature error is not estimated.');
    if (C.geo.kind === 'fe') L.push('The finite element mesh replaces curved edges by ' + (C.geo.order === 1 ? 'chords' : 'parabolas') + '; the geometric error decreases with refinement but is not zero.');
    if (C.geo.kind === 'mf') L.push('The meshfree map approximates the boundary (relative error ' + nm(C.geo.mf.err[C.geo.mf.order], 2) + ')' + (C.geo.mf.basis === 'rbf' ? '; its RBF supports change from point to point, so the map has small jumps where a node enters or leaves a support' : '') + '.');
    if (!C.iso && !C.lin) L.push('Geometry and field do not share their functions, and the field does not reproduce linear functions of \\(x\\), \\(y\\) on this map: the patch test is not passed exactly.');
    if (C.fld.kind === 'mf') L.push('Meshfree shape functions need enough nodes in every support; with too few (coarse levels, small \\(\\alpha\\)' + (C.isP ? '' : ', the visibility criterion near holes') + ') the moment matrix becomes singular and the tool reports failed points.');
    if (!C.interp && !C.D) L.push(C.fld.kind === 'nurbs'
      ? 'The field does not interpolate in general, so the unknowns are control variables. ' + (C.anyEss ? (C.method === 'direct' ? 'The direct imposition is exact here only because the prescribed value is constant and the trace functions of an edge sum to 1; a varying prescribed value would be imposed only approximately (by interpolation or projection onto the edge control variables).' : 'The essential condition is imposed weakly here; for this constant prescribed value the direct method would also be exact, since the trace functions of an edge sum to 1.') : '')
      : 'The field does not interpolate, so the unknowns are coefficients; essential conditions need a weak method (penalty, multipliers) or a transformation.');
    if (!C.D && C.method === 'penalty') L.push('The penalty method satisfies the essential condition only approximately and is not variationally consistent; Nitsche\'s method (also in the tool) is the consistent alternative.');
    if (!C.D && C.method === 'nitsche') L.push('The Nitsche factor \\(\\alpha_N = ' + num(C.sys.alphaN, 3) + '\\) is a fixed choice, not computed from the inverse estimate; the positive definiteness of the matrix is checked numerically (Section 9).' + (C.fld.kind === 'mf' && !C.isP ? ' With the physical-space MLS field (EFG) the boundary integrals of non-polynomial shape functions are taken with the same Gauss rule; the consistency terms make Nitsche\'s method more sensitive to that quadrature error than the penalty method, and a larger \\(\\alpha_N\\) moves it towards penalty.' : ''));
    if (!C.D && C.method === 'lagrange') L.push('The inf-sup stability of the multiplier interpolation is not checked.');
    if (C.D) L.push('The divergence form gives a non-symmetric system whose solvability and stability on refinement are not established here; ' + (C.fld.kind === 'mf' ? 'the NDM paper ' + d.cite('ndm') + ' studies the convergence of its own construction numerically.'
      : C.mk === 'm_fenurbsD' ? 'the NDFEM paper ' + d.cite('ndfem') + ' compares NDFEM temperatures with FEM, NDM and ANSYS on a square and a quarter annulus (Q4 elements, heat conduction), without a convergence-rate analysis.'
      : 'for this field the cell balance is shown for comparison.'));
    if (C.singular) L.push('The displayed system of this model is singular (Section 9): it can be assembled, but not solved.');
    if (C.indefinite && !C.singular) L.push('The displayed system of this model is not positive definite (Section 9): it can be solved with LU, but not with Cholesky or conjugate gradients.');
    L.push('Dense storage limits the size of the models (a few hundred unknowns); a production code would store \\([K]\\) as a sparse matrix.');
    d.list(L);
  }

  /* ── the document ─────────────────────────────────────────────── */
  function notes(model, opt) {
    if (!model || model.error) throw new Error('no model');
    var C = ctx(model, opt || {});
    front(C); secChoices(C); secGoverning(C); secIntegral(C); secGeometry(C); secField(C); secDiscrete(C); secSystem(C); secExample(C); secVerify(C); secLimits(C);
    // for the Python script (RZFORM.python): equation numbers, the worked example, the names used in the document
    C.d.py = { eq: C.e, cell: C.cell, node: C.node, name: C.name, shapeName: C.shapeName, geoShort: C.geoShort, fldShort: C.fldShort, exK: C.exK || null, singular: !!C.singular };
    return C.d;
  }
  F.notes = notes;
})(typeof window !== 'undefined' ? window : globalThis);
