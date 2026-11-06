/* ═══════════════════════════════════════════════════════════════
   2D Formulation and Discretization Explorer core — window.RZFORM
   © 2026 Universiti Teknologi Malaysia - All Rights Reserved. Not covered by any open-source licence.
   Authors: A. R. Zainal Abidin (UTM), A. Y. Mohd Yassin (Heriot-Watt University Malaysia), H. Hirol (UTM),
   M. H. Mokhtaram and M. A. A. Mohd Noor (Universiti Selangor), N. Rasin (MILA University).
   From a PDE to its matrix system, without solving it.
   · Two problems: steady heat conduction (scalar T) and plane stress (vector u).
   · Two integral forms: the Galerkin weak form ([K]{T̂} = {R}, symmetric) and the
     divergence theorem applied cell by cell ([K]{T̂} = {R}, one row per cell, as in NDM).
   · Three geometry representations and three field interpolations, all built on
     the same parameter square (ξ, η) ∈ [0, 1]²:
       geometry  nurbs  exact rational map of the patch
                 fe     Lagrange mesh (Q4 or Q9) through points of the patch
                 mf     meshfree map: MLS or RBF through nodes on the patch, lowest worthwhile order
       field     nurbs  NURBS / B-spline basis (control variables)
                 fe     Lagrange basis on the cell partition (nodal values)
                 mf     meshfree MLS or RPIM, built in (ξ, η) or in (x, y)
   · Everything is assembled numerically (dense storage, n ≤ a few hundred) so the
     sparsity pattern, one cell's local matrix and the boundary-condition terms can be shown.
   ═══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var N = root.RZNURBS, G = root.RZGEO, GL = N.GL;

  /* ── constants of the model problems ─────────────────────────── */
  var HEAT = { k: 1, Tbar: 1, qbar: 1, s: 1 };                        // conductivity, prescribed T, inflow flux, source
  var STRESS = { E: 1, nu: 0.3, t: 1, ubar: 0, tbar: 1, b: [0, -1] };  // Young, Poisson, thickness, prescribed u, traction (normal), body force
  function Dmat(E, nu) { var c = E / (1 - nu * nu); return [c, c * nu, 0, c * nu, c, 0, 0, 0, c * (1 - nu) / 2]; }

  var SHAPES = ['square', 'lshape', 'arch', 'annMin', 'plate', 'blade', 'cell'];   // the paper's annulus (annPaper) is annMin after one p-elevation and one h-refinement: kept in the Geometry Explorer only
  var EDGES = ['s0', 's1', 't0', 't1'];     // ξ = 0, ξ = 1, η = 0, η = 1
  var NITSCHE_ALPHA = 100;                    // α_N in β_N = α_N e / h̄ (Nitsche's method)

  function refine(S, r) { for (var i = 0; i < r; i++) S = G.hRefine(G.hRefine(S, 'u'), 'v'); return S; }
  function locate(d, u, side) {         // span index in the distinct values d; side < 0 takes the left span on a break
    var n = d.length - 1, i;
    if (u <= d[0]) return 0;
    if (u >= d[n]) return n - 1;
    for (i = 0; i < n; i++) if (u < d[i + 1]) break;
    if (i > 0 && side < 0 && Math.abs(u - d[i]) < 1e-12) i--;
    return Math.min(i, n - 1);
  }

  /* ── geometry: map (ξ, η) → (x, y) with first derivatives ─────── */
  // out = [x, y, x_ξ, y_ξ, x_η, y_η]
  //   nurbs  the exact rational map of the (refined) patch
  //   fe     Lagrange elements (Q4 / Q9) through points of the patch
  //   mf     meshfree map: nodes on the patch at the lattice points (ξ_k, η_k); x(ξ, η) = Σ N^geo_k(ξ, η) x_k with MLS or RBF
  //          built in the index space of the lattice (as the N-RPIM / NDM fields), of the lowest order that is worth it
  var GEO_MF = { mls: { d: 2.5, c: 0.3 }, rbf: { d: 3 } };
  function mfLattice(S0, m) {
    var c0u = G.knotInfo(S0.p, S0.U).filter(function (k) { return k.cont <= 0; }).map(function (k) { return k.v; });
    var c0v = G.knotInfo(S0.q, S0.V).filter(function (k) { return k.cont <= 0; }).map(function (k) { return k.v; });
    var ax = new N.Axis(G.distinct(S0.U), m, c0u), ay = new N.Axis(G.distinct(S0.V), m, c0v);
    return { ax: ax, ay: ay, lat: new N.Lattice(ax, ay, {}) };
  }
  function mfApprox(lat, kind, order, X, Y) {
    var nt = order === 2 ? 6 : 3;
    return kind === 'rbf' ? new RbfMap(lat, X, Y, nt, GEO_MF.rbf.d) : new N.Approx(lat, { kind: 'mls', m: nt, d: GEO_MF.mls.d, c: GEO_MF.mls.c });
  }
  // RBF interpolation of the node coordinates (multiquadric + polynomial, as RPIM). The interpolant depends only on the set of
  // nodes in the support, not on the evaluation point (the polynomial space is translation invariant, so it is centred on the
  // first node of the set): the coefficients are solved once per support set and reused, and an evaluation is a plain sum.
  function RbfMap(lat, X, Y, nt, d) {
    this.lat = lat; this.X = X; this.Y = Y; this.nt = nt; this.d = d;
    this.A = new N.Approx(lat, { kind: 'rpim', rbf: 'mq', m: nt, d: d });      // its gather() and rbfAt() are reused
    this.cache = {}; this.size = 0; this.pat = {}; this.r = [0, 0];
  }
  RbfMap.prototype.coef = function (n) {
    var A = this.A, lat = this.lat, key = '', k, l;
    for (k = 0; k < n; k++) key += A.idx[k] + ',';
    var c = this.cache[key]; if (c) return c;
    var nt = this.nt, M = n + nt, r = this.r, ak = new Float64Array(n), bk = new Float64Array(n), ix = new Int32Array(n);
    for (k = 0; k < n; k++) { ix[k] = A.idx[k]; ak[k] = lat.A[ix[k]]; bk[k] = lat.B[ix[k]]; }
    var a0 = ak[0], b0 = bk[0], pkey = '';
    // the moment matrix depends only on the pattern of the set (integer offsets on the lattice), which repeats across the domain
    for (k = 0; k < n; k++) pkey += (ak[k] - a0) + ':' + (bk[k] - b0) + ',';
    var P = this.pat[pkey];
    if (!P) {
      var G = new Float64Array(M * M), piv = new Int32Array(M);
      for (k = 0; k < n; k++) {
        for (l = k; l < n; l++) { var da = ak[k] - ak[l], db = bk[k] - bk[l]; A.rbfAt(da * da + db * db, r); G[k * M + l] = r[0]; G[l * M + k] = r[0]; }
        var pa = ak[k] - a0, pb = bk[k] - b0, pk = [1, pa, pb, pa * pa, pa * pb, pb * pb];
        for (l = 0; l < nt; l++) { G[k * M + n + l] = pk[l]; G[(n + l) * M + k] = pk[l]; }
      }
      P = this.pat[pkey] = N.luFactor(G, M, piv) ? { G: G, piv: piv } : { bad: true };
    }
    if (P.bad) return null;
    var cx = new Float64Array(M), cy = new Float64Array(M);
    for (k = 0; k < n; k++) { cx[k] = this.X[ix[k]]; cy[k] = this.Y[ix[k]]; }
    N.luSolve(P.G, M, P.piv, cx); N.luSolve(P.G, M, P.piv, cy);
    if (this.size > 50000) { this.cache = {}; this.size = 0; }
    c = { n: n, ak: ak, bk: bk, a0: a0, b0: b0, cx: cx, cy: cy }; this.cache[key] = c; this.size++;
    return c;
  };
  // out = [x, y, x_a, y_a, x_b, y_b] at index point (a, b); false where the support is too small or singular
  RbfMap.prototype.at = function (a, b, sa, sb, out) {
    var n = this.A.gather(a, b, this.d, sa, sb); if (n < Math.max(1, this.nt)) return false;
    var c = this.coef(n); if (!c) return false;
    var r = this.r, x = 0, y = 0, xa = 0, ya = 0, xb = 0, yb = 0, k, nt = this.nt;
    for (k = 0; k < n; k++) {
      var da = a - c.ak[k], db = b - c.bk[k]; this.A.rbfAt(da * da + db * db, r);
      x += c.cx[k] * r[0]; y += c.cy[k] * r[0];
      // dR/da = R'(r) (a − a_k) / r = g (a − a_k)
      xa += c.cx[k] * r[1] * da; ya += c.cy[k] * r[1] * da; xb += c.cx[k] * r[1] * db; yb += c.cy[k] * r[1] * db;
    }
    var pa = a - c.a0, pb = b - c.b0, p = [1, pa, pb, pa * pa, pa * pb, pb * pb], pA = [0, 1, 0, 2 * pa, pb, 0], pB = [0, 0, 1, 0, pa, 2 * pb];
    for (k = 0; k < nt; k++) { var ux = c.cx[n + k], uy = c.cy[n + k]; x += ux * p[k]; y += uy * p[k]; xa += ux * pA[k]; ya += uy * pA[k]; xb += ux * pB[k]; yb += uy * pB[k]; }
    out[0] = x; out[1] = y; out[2] = xa; out[3] = ya; out[4] = xb; out[5] = yb;
    return true;
  };
  function Geometry(cfg, S0, Sr, level) {
    var kind = cfg.geom, m = 1 << level;
    this.kind = kind; this.S0 = S0; this.Sr = Sr;
    this.du = G.distinct(Sr.U); this.dv = G.distinct(Sr.V);
    this.o6 = new Float64Array(6);
    if (kind === 'nurbs') { this.order = Sr.p; return; }
    this.order = kind === 'mf' ? 1 : (cfg.gOrder || 1);
    this.M = G.feMesh(S0, m, this.order);
    this.loop = G.boundaryLoop(this.M); this.edges = G.realEdges(this.M, this.loop);
    if (kind !== 'mf') return;
    // meshfree map: lattice of the corner nodes of the mesh, positions on the exact patch
    var L = mfLattice(S0, m), lat = L.lat, X = new Float64Array(lat.nn), Y = new Float64Array(lat.nn), k;
    for (k = 0; k < lat.nn; k++) { var q = lat.LI[k] * this.M.J + lat.LJ[k]; X[k] = this.M.X[q]; Y[k] = this.M.Y[q]; }
    this.ax = L.ax; this.ay = L.ay; this.lat = lat; this.X = X; this.Y = Y;
    var gk = cfg.gBasis === 'rbf' ? 'rbf' : 'mls', want = cfg.gOrd === 1 || cfg.gOrd === 2 || cfg.gOrd === '1' || cfg.gOrd === '2' ? +cfg.gOrd : 0;
    // boundary error of both orders against the exact patch, relative to the size of the domain
    var err = [NaN, NaN, NaN];
    for (var od = 1; od <= 2; od++) { this.A = mfApprox(lat, gk, od, X, Y); err[od] = this.boundaryError(); }
    // optimum: the lowest order whose error the next order does not at least halve (an exact map stays linear)
    var auto = (err[1] <= 1e-10 || !(err[2] < 0.5 * err[1])) ? 1 : 2, order = want || auto;
    this.A = mfApprox(lat, gk, order, X, Y);
    this.mf = { basis: gk, order: order, auto: !want, autoOrder: auto, err: err, d: GEO_MF[gk].d, nn: lat.nn };
  }
  Geometry.prototype.map = function (u, v, out, su, sv) {
    out = out || new Float64Array(6);
    if (this.kind === 'nurbs') return G.evalS(this.Sr, u, v, out, true, su || 1, sv || 1);
    if (this.kind === 'mf') {
      var sa = su || 1, sb = sv || 1, a = this.ax.index(u), b = this.ay.index(v), A = this.A, z;
      if (A instanceof RbfMap) { if (!A.at(a, b, sa, sb, out)) for (z = 0; z < 6; z++) out[z] = NaN; }
      else {
        var n = A.at(a, b, true, sa, sb), x = 0, y = 0, xa = 0, ya = 0, xb = 0, yb = 0;
        if (n < 0) { for (z = 0; z < 6; z++) out[z] = NaN; return out; }
        for (var k = 0; k < n; k++) { var I = A.idx[k], X = this.X[I], Y = this.Y[I]; x += A.phi[k] * X; y += A.phi[k] * Y; xa += A.da[k] * X; ya += A.da[k] * Y; xb += A.db[k] * X; yb += A.db[k] * Y; }
        out[0] = x; out[1] = y; out[2] = xa; out[3] = ya; out[4] = xb; out[5] = yb;
      }
      // index derivatives → parameter derivatives
      var ka = 1 / this.ax.dparam(a, sa), kb = 1 / this.ay.dparam(b, sb);
      out[2] *= ka; out[3] *= ka; out[4] *= kb; out[5] *= kb;
      return out;
    }
    var M = this.M, ei = locate(this.du, u, su), ej = locate(this.dv, v, sv);
    var u0 = this.du[ei], u1 = this.du[ei + 1], v0 = this.dv[ej], v1 = this.dv[ej + 1];
    var s = Math.max(-1, Math.min(1, -1 + 2 * (u - u0) / (u1 - u0))), t = Math.max(-1, Math.min(1, -1 + 2 * (v - v0) / (v1 - v0)));
    G.feEval(M, ei, ej, s, t, out);
    var ku = 2 / (u1 - u0), kv = 2 / (v1 - v0);
    out[2] *= ku; out[3] *= ku; out[4] *= kv; out[5] *= kv;
    return out;
  };
  // largest distance between the represented and the exact boundary at equal (ξ, η), ÷ the diagonal of the bounding box
  Geometry.prototype.boundaryError = function () {
    var S0 = this.S0, o = new Float64Array(6), p = new Float64Array(6), e = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, ns = 40;
    for (var i = 0; i <= ns; i++) for (var j = 0; j <= ns; j++) {
      if (i > 0 && i < ns && j > 0 && j < ns) continue;
      var u = i / ns, v = j / ns, su = i === ns ? -1 : 1, sv = j === ns ? -1 : 1;
      G.evalS(S0, u, v, o, true, su, sv); this.map(u, v, p, su, sv);
      x0 = Math.min(x0, o[0]); x1 = Math.max(x1, o[0]); y0 = Math.min(y0, o[1]); y1 = Math.max(y1, o[1]);
      var d = Math.hypot(p[0] - o[0], p[1] - o[1]); e = isFinite(d) ? Math.max(e, d) : Infinity;
    }
    return e / Math.hypot(x1 - x0, y1 - y0);
  };
  // drawable nodes of the representation: control points (nurbs) or mesh / meshfree nodes
  Geometry.prototype.points = function () {
    var out = [], k;
    if (this.kind === 'nurbs') { for (k = 0; k < this.Sr.P.length; k++) out.push([this.Sr.P[k][0], this.Sr.P[k][1]]); }
    else for (k = 0; k < this.M.nn; k++) out.push([this.M.X[k], this.M.Y[k]]);
    return out;
  };
  Geometry.prototype.count = function () { return this.kind === 'nurbs' ? this.Sr.P.length : this.M.nn; };
  // outward unit normal and length factor of a boundary edge at (u, v): returns [nx, ny, |dΓ/dt|] with t the edge parameter
  Geometry.prototype.edgeNormal = function (tag, u, v, out) {
    var o = this.map(u, v, this.o6, tag === 's1' ? -1 : 1, tag === 't1' ? -1 : 1), tx, ty;
    // tangent along the edge in the counter-clockwise sense of the parameter square (det J > 0 keeps it counter-clockwise in x, y)
    if (tag === 't0') { tx = o[2]; ty = o[3]; } else if (tag === 's1') { tx = o[4]; ty = o[5]; }
    else if (tag === 't1') { tx = -o[2]; ty = -o[3]; } else { tx = -o[4]; ty = -o[5]; }
    var L = Math.hypot(tx, ty) || 1;
    out = out || [0, 0, 0]; out[0] = ty / L; out[1] = -tx / L; out[2] = L; return out;
  };

  /* ── fields: shape functions and their derivatives ────────────── */
  // A field exposes: n (nodes), dof (1 | 2), space ('param' | 'phys'), kronecker (bool), nodesUV or nodesXY (for drawing and cells),
  // at(u, v, su, sv) → count, filling idx[], phi[], d1[], d2[] (∂/∂ξ, ∂/∂η in 'param'; ∂/∂x, ∂/∂y in 'phys', then at(x, y)).

  // NURBS or B-spline basis of the patch S (rational when `rat`)
  function NurbsField(S, rat) {
    this.kind = 'nurbs'; this.space = 'param'; this.S = S; this.rat = rat; this.kronecker = false;
    this.n = S.nu * S.nv; this.cap = (S.p + 1) * (S.q + 1);
    this.idx = new Int32Array(this.cap); this.phi = new Float64Array(this.cap); this.d1 = new Float64Array(this.cap); this.d2 = new Float64Array(this.cap);
    this.Nu = new Float64Array(S.p + 1); this.Du = new Float64Array(S.p + 1); this.Nv = new Float64Array(S.q + 1); this.Dv = new Float64Array(S.q + 1);
    var gu = G.greville(S.p, S.U), gv = G.greville(S.q, S.V), uv = [];
    for (var i = 0; i < S.nu; i++) for (var j = 0; j < S.nv; j++) uv.push([gu[i], gv[j]]);
    this.nodesUV = uv; this.gu = gu; this.gv = gv;
  }
  NurbsField.prototype.at = function (u, v, su, sv) {
    var S = this.S, p = S.p, q = S.q, nv = S.nv, iu = G.span(S.nu, p, u, S.U, su || 1), iv = G.span(nv, q, v, S.V, sv || 1), a, b, k = 0;
    N.basis(iu, u, p, S.U, this.Nu, this.Du); N.basis(iv, v, q, S.V, this.Nv, this.Dv);
    var W = 0, Wu = 0, Wv = 0;
    for (a = 0; a <= p; a++) for (b = 0; b <= q; b++) {
      var id = (iu - p + a) * nv + iv - q + b, w = this.rat ? S.P[id][2] : 1;
      var n0 = this.Nu[a] * this.Nv[b] * w, n1 = this.Du[a] * this.Nv[b] * w, n2 = this.Nu[a] * this.Dv[b] * w;
      this.idx[k] = id; this.phi[k] = n0; this.d1[k] = n1; this.d2[k] = n2; k++;
      W += n0; Wu += n1; Wv += n2;
    }
    for (a = 0; a < k; a++) {       // quotient rule R = N w / W
      var R = this.phi[a] / W;
      this.d1[a] = (this.d1[a] - Wu * R) / W; this.d2[a] = (this.d2[a] - Wv * R) / W; this.phi[a] = R;
    }
    return k;
  };

  // Lagrange basis (order 1 or 2) on the cell partition du × dv of the parameter square
  function FeField(du, dv, order) {
    this.kind = 'fe'; this.space = 'param'; this.kronecker = true; this.order = order; this.du = du; this.dv = dv;
    var o = order, I = (du.length - 1) * o + 1, J = (dv.length - 1) * o + 1, i, j, us = [], vs = [];
    for (i = 0; i < du.length - 1; i++) for (var k = 0; k < o; k++) us.push(du[i] + (du[i + 1] - du[i]) * k / o); us.push(du[du.length - 1]);
    for (j = 0; j < dv.length - 1; j++) for (var l = 0; l < o; l++) vs.push(dv[j] + (dv[j + 1] - dv[j]) * l / o); vs.push(dv[dv.length - 1]);
    this.I = I; this.J = J; this.us = us; this.vs = vs; this.n = I * J;
    var uv = []; for (i = 0; i < I; i++) for (j = 0; j < J; j++) uv.push([us[i], vs[j]]);
    this.nodesUV = uv; this.cap = (o + 1) * (o + 1);
    this.idx = new Int32Array(this.cap); this.phi = new Float64Array(this.cap); this.d1 = new Float64Array(this.cap); this.d2 = new Float64Array(this.cap);
    this.LA = new Float64Array(3); this.LB = new Float64Array(3); this.DA = new Float64Array(3); this.DB = new Float64Array(3);
  }
  FeField.prototype.node = function (i, j) { return i * this.J + j; };
  FeField.prototype.at = function (u, v, su, sv) {
    var o = this.order, ei = locate(this.du, u, su), ej = locate(this.dv, v, sv);
    var u0 = this.du[ei], u1 = this.du[ei + 1], v0 = this.dv[ej], v1 = this.dv[ej + 1];
    var s = -1 + 2 * (u - u0) / (u1 - u0), t = -1 + 2 * (v - v0) / (v1 - v0), ku = 2 / (u1 - u0), kv = 2 / (v1 - v0), k = 0;
    G.lag1(o, s, this.LA, this.DA); G.lag1(o, t, this.LB, this.DB);
    for (var a = 0; a <= o; a++) for (var b = 0; b <= o; b++) {
      this.idx[k] = (ei * o + a) * this.J + ej * o + b;
      this.phi[k] = this.LA[a] * this.LB[b]; this.d1[k] = this.DA[a] * this.LB[b] * ku; this.d2[k] = this.LA[a] * this.DB[b] * kv; k++;
    }
    return k;
  };

  // meshfree in the parameter space: lattice nodes at the corners of the cell partition, MLS or RPIM in the index space (RZNURBS.Approx)
  function MfParamField(S0, level, opt) {
    var m = 1 << level, c0u = G.knotInfo(S0.p, S0.U).filter(function (k) { return k.cont <= 0; }).map(function (k) { return k.v; });
    var c0v = G.knotInfo(S0.q, S0.V).filter(function (k) { return k.cont <= 0; }).map(function (k) { return k.v; });
    this.kind = 'mf'; this.space = 'param'; this.kronecker = false; this.basis = opt.mfKind;
    this.ax = new N.Axis(G.distinct(S0.U), m, c0u); this.ay = new N.Axis(G.distinct(S0.V), m, c0v);
    this.lat = new N.Lattice(this.ax, this.ay, {});
    this.n = this.lat.nn; this.alpha = opt.alpha;
    this.S = new N.Approx(this.lat, opt.mfKind === 'rpim' ? { kind: 'rpim', rbf: 'mq', m: 3, d: opt.alpha } : { kind: 'mls', m: 6, d: opt.alpha, c: 0.3 });
    this.idx = this.S.idx; this.phi = this.S.phi; this.d1 = this.S.da; this.d2 = this.S.db;
    var uv = []; for (var k = 0; k < this.n; k++) uv.push([this.ax.param(this.lat.A[k], 1), this.ay.param(this.lat.B[k], 1)]);
    this.nodesUV = uv; this.fail = null;
  }
  MfParamField.prototype.at = function (u, v, su, sv) {
    var a = this.ax.index(u), b = this.ay.index(v), n = this.S.at(a, b, true, su || 1, sv || 1);
    if (n < 0) { this.fail = this.S.fail; return -1; }
    var ku = 1 / this.ax.dparam(a, su || 1), kv = 1 / this.ay.dparam(b, sv || 1);
    for (var k = 0; k < n; k++) { this.d1[k] *= ku; this.d2[k] *= kv; }
    return n;
  };
  MfParamField.prototype.support = function (I) {
    var n = this.S.gather(this.lat.A[I], this.lat.B[I], this.alpha, 1, 1), inside = [];
    for (var k = 0; k < n; k++) inside.push(this.S.idx[k]);
    return { d: this.alpha, inside: inside, across: [] };
  };

  // meshfree in the physical space: the same nodes stored as (x, y), MLS with circular supports d_I = α h_I and a visibility test
  // Visibility polygon. The Gauss points lie in the domain of the geometry representation (Galerkin cells) or in the polygon of
  // the node lattice (dual cells in x, y), so the test uses the outer envelope of both: per interval between two boundary nodes,
  // `sub` samples of the representation's boundary, replaced by the chord where the boundary bends inward; then every vertex is
  // moved outward by 3 % of the local node spacing so that points on the boundary itself (edge Gauss points, boundary nodes) stay
  // inside. The polygon through the boundary nodes alone cuts the segment between a convex curved edge and its chord off the
  // domain, and a Gauss point there would see no node. A sub-edge is real boundary when its node edge is (a seam or a collapsed
  // edge of the node loop stays out of the test).
  function visPoly(M, loop, edges, geo, sub) {
    var J = M.J, n = loop.length, X = [], Y = [], E = [], H = [], o = new Float64Array(6), real = {}, e, k, s, area = 0;
    edges.forEach(function (ed) { real[ed[0] + ',' + ed[1]] = 1; });
    for (e = 0; e < n; e++) { var p0 = loop[e], p1 = loop[(e + 1) % n]; area += M.X[p0] * M.Y[p1] - M.X[p1] * M.Y[p0]; }
    var sg = area > 0 ? 1 : -1;     // +1: counter-clockwise loop, outward normal of (dx, dy) is (dy, −dx)
    function uv(q) { return [M.us[Math.floor(q / J)], M.vs[q % J]]; }
    for (e = 0; e < n; e++) {
      var a = loop[e], b = loop[(e + 1) % n], pa = uv(a), pb = uv(b), first = X.length;
      var cx = M.X[b] - M.X[a], cy = M.Y[b] - M.Y[a], Lab = Math.hypot(cx, cy), nx0 = Lab ? sg * cy / Lab : 0, ny0 = Lab ? -sg * cx / Lab : 0;
      X.push(M.X[a]); Y.push(M.Y[a]); H.push(Lab);
      for (s = 1; s < sub; s++) {
        var u = pa[0] + (pb[0] - pa[0]) * s / sub, v = pa[1] + (pb[1] - pa[1]) * s / sub, qx = M.X[a] + cx * s / sub, qy = M.Y[a] + cy * s / sub;
        geo.map(u, v, o, u >= 1 ? -1 : 1, v >= 1 ? -1 : 1);
        if ((o[0] - qx) * nx0 + (o[1] - qy) * ny0 >= 0) { X.push(o[0]); Y.push(o[1]); } else { X.push(qx); Y.push(qy); }
        H.push(Lab);
      }
      if (real[a + ',' + b]) for (k = first; k < first + sub; k++) E.push([k, k + 1]);
    }
    var nv = X.length, lp = [];
    E.forEach(function (ed) { ed[1] %= nv; });
    var H0 = H.slice();      // the shorter of the two intervals at each vertex (from a copy: an in-place pass would chain the minimum)
    for (k = 0; k < nv; k++) { lp.push(k); H[k] = Math.min(H0[k], H0[(k + nv - 1) % nv] || H0[k]); }
    // outward offset of the vertices on real edges: unit normals of the adjacent edges, averaged
    var NX = new Float64Array(nv), NY = new Float64Array(nv), CN = new Float64Array(nv);
    E.forEach(function (ed) {
      var dx = X[ed[1]] - X[ed[0]], dy = Y[ed[1]] - Y[ed[0]], L = Math.hypot(dx, dy); if (!L) return;
      var nx = sg * dy / L, ny = -sg * dx / L;
      NX[ed[0]] += nx; NY[ed[0]] += ny; NX[ed[1]] += nx; NY[ed[1]] += ny; CN[ed[0]] = nx; CN[ed[1]] = ny;   // CN: last normal seen (for the corner factor)
    });
    var X2 = new Float64Array(nv), Y2 = new Float64Array(nv);
    for (k = 0; k < nv; k++) {
      var m = Math.hypot(NX[k], NY[k]); X2[k] = X[k]; Y2[k] = Y[k]; if (!m) continue;
      var mx = NX[k] / m, my = NY[k] / m, ed2 = E.filter(function (q) { return q[0] === k || q[1] === k; })[0];
      var ex = X[ed2[1]] - X[ed2[0]], ey = Y[ed2[1]] - Y[ed2[0]], el = Math.hypot(ex, ey) || 1, c = Math.max(0.5, mx * sg * ey / el - my * sg * ex / el);
      var off = 0.03 * H[k] / c; X2[k] = X[k] + off * mx; Y2[k] = Y[k] + off * my;
    }
    X = X2; Y = Y2;
    // uniform grid of buckets over the edges, so that a segment is tested against the nearby edges only
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (k = 0; k < nv; k++) { x0 = Math.min(x0, X[k]); x1 = Math.max(x1, X[k]); y0 = Math.min(y0, Y[k]); y1 = Math.max(y1, Y[k]); }
    var nb = Math.max(4, Math.min(64, Math.ceil(Math.sqrt(E.length)))), cw = (x1 - x0) / nb || 1, chh = (y1 - y0) / nb || 1, bins = [];
    for (k = 0; k < nb * nb; k++) bins.push([]);
    E.forEach(function (ed, q) {
      var i0 = bin(Math.min(X[ed[0]], X[ed[1]]), x0, cw, nb), i1 = bin(Math.max(X[ed[0]], X[ed[1]]), x0, cw, nb);
      var j0 = bin(Math.min(Y[ed[0]], Y[ed[1]]), y0, chh, nb), j1 = bin(Math.max(Y[ed[0]], Y[ed[1]]), y0, chh, nb);
      for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) bins[i * nb + j].push(q);
    });
    return { X: X, Y: Y, loop: lp, edges: E, grid: { x0: x0, y0: y0, cw: cw, ch: chh, nb: nb, bins: bins, stamp: new Int32Array(E.length), tick: 0 } };
  }
  function bin(v, v0, w, nb) { return Math.max(0, Math.min(nb - 1, Math.floor((v - v0) / w))); }
  function MfPhysField(M, alpha, loop, edges, poly) {
    this.kind = 'mf'; this.space = 'phys'; this.kronecker = false; this.basis = 'mls'; this.M = M; this.n = M.nn; this.alpha = alpha;
    this.loop = loop; this.edges = edges; this.poly = poly || { X: M.X, Y: M.Y, loop: loop, edges: edges };
    var d = new Float64Array(M.nn), k; for (k = 0; k < M.nn; k++) d[k] = alpha * G.nodeSpacing(M, k);
    this.d = d; this.cap = M.nn;
    this.idx = new Int32Array(this.cap); this.phi = new Float64Array(this.cap); this.d1 = new Float64Array(this.cap); this.d2 = new Float64Array(this.cap);
    this.w = new Float64Array(this.cap); this.wx = new Float64Array(this.cap); this.wy = new Float64Array(this.cap);
    this.A = new Float64Array(36); this.Ax = new Float64Array(36); this.Ay = new Float64Array(36); this.L = new Float64Array(36);
    this.P = new Float64Array(this.cap * 6);
    var xy = []; for (k = 0; k < M.nn; k++) xy.push([M.X[k], M.Y[k]]);
    this.nodesXY = xy; this.fail = null; this.hbar = 0;
    for (k = 0; k < M.nn; k++) this.hbar += d[k] / alpha; this.hbar /= M.nn;
  }
  function quartic(r, out) {      // weight and dw/dr on r = |x − x_I| / d
    if (r >= 1) { out[0] = 0; out[1] = 0; return; }
    var r2 = r * r; out[0] = 1 - 6 * r2 + 8 * r2 * r - 3 * r2 * r2; out[1] = -12 * r + 24 * r2 - 12 * r2 * r;
  }
  // in0: the first point is known to lie strictly inside; a segment from it that crosses no boundary edge stays inside
  MfPhysField.prototype.visible = function (x0, y0, x1, y1, in0) {
    var P = this.poly, E = P.edges, PX = P.X, PY = P.Y, gr = P.grid;
    var lx = Math.min(x0, x1), hx = Math.max(x0, x1), ly = Math.min(y0, y1), hy = Math.max(y0, y1);
    if (gr) {
      var tick = ++gr.tick, st = gr.stamp, nb = gr.nb;
      var i0 = bin(lx, gr.x0, gr.cw, nb), i1 = bin(hx, gr.x0, gr.cw, nb), j0 = bin(ly, gr.y0, gr.ch, nb), j1 = bin(hy, gr.y0, gr.ch, nb);
      for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) {
        var bk = gr.bins[i * nb + j];
        for (var q = 0; q < bk.length; q++) {
          var e = bk[q]; if (st[e] === tick) continue; st[e] = tick;
          if (segCross(x0, y0, x1, y1, PX[E[e][0]], PY[E[e][0]], PX[E[e][1]], PY[E[e][1]])) return false;
        }
      }
    } else {
      for (var e2 = 0; e2 < E.length; e2++) if (segCross(x0, y0, x1, y1, PX[E[e2][0]], PY[E[e2][0]], PX[E[e2][1]], PY[E[e2][1]])) return false;
    }
    if (in0) return true;
    return G.inPoly(PX, PY, P.loop, (x0 + x1) / 2, (y0 + y1) / 2);
  };
  function segCross(ax, ay, bx, by, cx, cy, dx, dy) {
    function o(px, py, qx, qy, rx, ry) { return (qx - px) * (ry - py) - (qy - py) * (rx - px); }
    var d1 = o(cx, cy, dx, dy, ax, ay), d2 = o(cx, cy, dx, dy, bx, by), d3 = o(ax, ay, bx, by, cx, cy), d4 = o(ax, ay, bx, by, dx, dy);
    return d1 * d2 < 0 && d3 * d4 < 0;
  }
  MfPhysField.prototype.at = function (x, y) {
    var M = this.M, nn = M.nn, n = 0, k, i, j, tmp = [0, 0], A = this.A, Ax = this.Ax, Ay = this.Ay, P = this.P;
    A.fill(0); Ax.fill(0); Ay.fill(0);
    var Pp = this.poly, in0 = G.inPoly(Pp.X, Pp.Y, Pp.loop, x, y);
    for (k = 0; k < nn; k++) {
      var dx = M.X[k] - x, dy = M.Y[k] - y, r = Math.hypot(dx, dy), d = this.d[k];
      if (r >= d) continue;
      if (r > 1e-12 * d && !this.visible(x, y, M.X[k], M.Y[k], in0)) continue;
      quartic(r / d, tmp);
      var w = tmp[0], dw = tmp[1] / d, rr = r > 1e-300 ? r : 1e-300;
      // ∂w/∂x at the evaluation point: dw/dr · ∂r/∂x, r = |x − x_k| → ∂r/∂x = (x − x_k)/r = −dx/r
      this.idx[n] = k; this.w[n] = w; this.wx[n] = -dw * dx / rr; this.wy[n] = -dw * dy / rr;
      var o = n * 6, sx = dx / this.hbar, sy = dy / this.hbar;     // scaled local coordinates for a well-conditioned moment matrix
      P[o] = 1; P[o + 1] = sx; P[o + 2] = sy; P[o + 3] = sx * sx; P[o + 4] = sx * sy; P[o + 5] = sy * sy;
      for (i = 0; i < 6; i++) for (j = i; j < 6; j++) { var pp = P[o + i] * P[o + j]; A[i * 6 + j] += w * pp; Ax[i * 6 + j] += this.wx[n] * pp; Ay[i * 6 + j] += this.wy[n] * pp; }
      n++;
    }
    if (n < 6) { this.fail = 'few'; return -1; }
    for (i = 0; i < 6; i++) for (j = 0; j < i; j++) { A[i * 6 + j] = A[j * 6 + i]; Ax[i * 6 + j] = Ax[j * 6 + i]; Ay[i * 6 + j] = Ay[j * 6 + i]; }
    if (!N.chol(A, 6, this.L)) { this.fail = 'singular'; return -1; }
    // Basis centred at the evaluation point and held fixed while differentiating (MLS does not depend on where the basis is
    // centred): γ = A⁻¹ p(x) with p(x) = e₁; ∂γ/∂x = A⁻¹ (∂p/∂x − ∂A/∂x γ) with ∂p/∂x = [0, 1/h̄, 0, 0, 0, 0] and ∂A/∂x from the weights only
    var e = new Float64Array(6), g = new Float64Array(6), tx = new Float64Array(6), ty = new Float64Array(6), gx = new Float64Array(6), gy = new Float64Array(6);
    e[0] = 1; N.cholSolve(this.L, 6, e, g);
    tx[1] = 1 / this.hbar; ty[2] = 1 / this.hbar;
    for (i = 0; i < 6; i++) for (j = 0; j < 6; j++) { tx[i] -= Ax[i * 6 + j] * g[j]; ty[i] -= Ay[i * 6 + j] * g[j]; }
    N.cholSolve(this.L, 6, tx, gx); N.cholSolve(this.L, 6, ty, gy);
    for (k = 0; k < n; k++) {
      var o2 = k * 6, gp = 0, gxp = 0, gyp = 0;
      for (i = 0; i < 6; i++) { var pv = P[o2 + i]; gp += g[i] * pv; gxp += gx[i] * pv; gyp += gy[i] * pv; }
      this.phi[k] = this.w[k] * gp;
      this.d1[k] = this.wx[k] * gp + this.w[k] * gxp; this.d2[k] = this.wy[k] * gp + this.w[k] * gyp;
    }
    this.fail = null;
    return n;
  };
  // nodes inside the support circle of node I; 'across' = inside the circle but not visible from the node
  MfPhysField.prototype.support = function (I) {
    var M = this.M, d = this.d[I], x0 = M.X[I], y0 = M.Y[I], inside = [], across = [];
    for (var m = 0; m < M.nn; m++) {
      if (m === I) { inside.push(m); continue; }
      if (Math.hypot(M.X[m] - x0, M.Y[m] - y0) >= d) continue;
      inside.push(m); if (!this.visible(x0, y0, M.X[m], M.Y[m])) across.push(m);
    }
    return { d: d, inside: inside, across: across };
  };

  /* ── model set-up ─────────────────────────────────────────────── */
  // every geometry × field pair is feasible: each representation is a map from the same parameter square
  // (kept for callers of the API; it returned 'noparam' / 'nomesh' for the node cloud of v1.5.0-rc)
  function combo() { return null; }
  function setup(cfg) {
    var S0 = cfg.surf ? cfg.surf : G.shape(cfg.shape).surf, why = combo(cfg);
    if (why) return { error: 'combo', why: why };
    // meshfree maps and fields need two node intervals per knot span at least
    var level = Math.max(cfg.geom === 'mf' || cfg.field === 'mf' ? 1 : 0, cfg.level | 0), Sr = refine(S0, level), geo = new Geometry(cfg, S0, Sr, level), field, space;
    space = cfg.field === 'mf' ? (cfg.space || 'param') : 'param';
    if (cfg.field === 'nurbs') field = new NurbsField(Sr, cfg.geom === 'nurbs');
    else if (cfg.field === 'fe') field = new FeField(geo.du, geo.dv, cfg.fOrder || 1);
    else if (space === 'param') field = new MfParamField(S0, level, { mfKind: cfg.mfKind || 'mls', alpha: cfg.alpha || 3 });
    else {
      var M = cfg.geom === 'mf' || (cfg.geom === 'fe' && geo.order === 1) ? geo.M : G.feMesh(S0, 1 << level, 1);
      var loop = G.boundaryLoop(M), edges = G.realEdges(M, loop);
      field = new MfPhysField(M, cfg.alpha || 3, loop, edges, visPoly(M, loop, edges, geo, 4));
    }
    var dof = cfg.pde === 'stress' ? 2 : 1;
    // physical positions of the field's nodes
    var xy = [], o = new Float64Array(6), k;
    if (field.space === 'param') for (k = 0; k < field.n; k++) { var uv = field.nodesUV[k]; geo.map(uv[0], uv[1], o, uv[0] >= 1 ? -1 : 1, uv[1] >= 1 ? -1 : 1); xy.push([o[0], o[1]]); }
    else xy = field.nodesXY;
    // Galerkin integration cells: the spans of the refined partition
    var cells = [], du = geo.du, dv = geo.dv, i, j;
    for (i = 0; i < du.length - 1; i++) for (j = 0; j < dv.length - 1; j++) cells.push({ i: i, j: j, u0: du[i], u1: du[i + 1], v0: dv[j], v1: dv[j + 1] });
    var bc = {}; EDGES.forEach(function (e) { bc[e] = (cfg.bc && cfg.bc[e]) || 'zero'; });
    return { cfg: cfg, level: level, S0: S0, Sr: Sr, geo: geo, field: field, space: field.space, dof: dof, n: field.n * dof, xy: xy, cells: cells, bc: bc,
             ng: Math.max(1, Math.min(6, cfg.ng || 2)), src: !!cfg.source, exactArea: cfg.surf ? null : G.shape(cfg.shape).area };
  }

  /* ── pointwise helpers ────────────────────────────────────────── */
  var O6 = new Float64Array(6);
  // shape functions with physical derivatives at parameter point (u, v): fills md.gx, md.gy (and uses field.idx/phi); returns count or −1
  function shapeAt(md, u, v, su, sv, o) {
    var f = md.field, n;
    o = o || md.geo.map(u, v, O6, su, sv);
    if (f.space === 'phys') n = f.at(o[0], o[1]);
    else {
      n = f.at(u, v, su, sv);
      if (n > 0) {
        var det = o[2] * o[5] - o[4] * o[3];
        if (!md.gx || md.gx.length < n) { md.gx = new Float64Array(Math.max(n, 64)); md.gy = new Float64Array(Math.max(n, 64)); }
        for (var k = 0; k < n; k++) {      // ∇ₓφ = J⁻ᵀ ∇_ξ φ with J = [[x_ξ, x_η], [y_ξ, y_η]]
          md.gx[k] = (o[5] * f.d1[k] - o[3] * f.d2[k]) / det; md.gy[k] = (-o[4] * f.d1[k] + o[2] * f.d2[k]) / det;
        }
        return n;
      }
    }
    if (n > 0) { md.gx = f.d1; md.gy = f.d2; }
    return n;
  }
  // value of φ_I at a parameter point (0 outside the support, NaN on failure)
  function phiAt(md, I, u, v, su, sv) {
    var f = md.field, n, k;
    if (f.space === 'phys') { var o = md.geo.map(u, v, O6, su, sv); n = f.at(o[0], o[1]); } else n = f.at(u, v, su, sv);
    if (n < 0) return NaN;
    for (k = 0; k < n; k++) if (f.idx[k] === I) return f.phi[k];
    return 0;
  }

  /* ── Galerkin assembly ────────────────────────────────────────── */
  function Dense(n) { this.n = n; this.a = new Float64Array(n * n); }
  Dense.prototype.add = function (i, j, v) { this.a[i * this.n + j] += v; };
  Dense.prototype.get = function (i, j) { return this.a[i * this.n + j]; };

  // Gauss points of a Galerkin cell: [{u, v, w (incl. the parameter-cell measure), x, y, det}]
  function cellPoints(md, c) {
    var g = GL[md.ng], out = [], o = new Float64Array(6), hu = (c.u1 - c.u0) / 2, hv = (c.v1 - c.v0) / 2;
    for (var a = 0; a < g.p.length; a++) for (var b = 0; b < g.p.length; b++) {
      var u = c.u0 + hu * (1 + g.p[a]), v = c.v0 + hv * (1 + g.p[b]);
      md.geo.map(u, v, o);
      out.push({ u: u, v: v, w: g.w[a] * g.w[b] * hu * hv, x: o[0], y: o[1], det: o[2] * o[5] - o[4] * o[3], J: Array.prototype.slice.call(o, 2) });
    }
    return out;
  }
  // Gauss points along a boundary edge piece [t0, t1] of edge tag (edge parameter = ξ for t0/t1, η for s0/s1)
  function edgePoints(md, tag, t0, t1) {
    var g = GL[Math.max(2, md.ng)], out = [], h = (t1 - t0) / 2, nrm = [0, 0, 0], o = new Float64Array(6);
    for (var a = 0; a < g.p.length; a++) {
      var t = t0 + h * (1 + g.p[a]), u = tag === 's0' ? 0 : tag === 's1' ? 1 : t, v = tag === 't0' ? 0 : tag === 't1' ? 1 : t;
      md.geo.edgeNormal(tag, u, v, nrm); md.geo.map(u, v, o, tag === 's1' ? -1 : 1, tag === 't1' ? -1 : 1);
      out.push({ u: u, v: v, su: tag === 's1' ? -1 : 1, sv: tag === 't1' ? -1 : 1, w: g.w[a] * h * nrm[2], nx: nrm[0], ny: nrm[1], x: o[0], y: o[1], L: nrm[2], det: o[2] * o[5] - o[4] * o[3] });
    }
    return out;
  }
  // pieces of a boundary edge: the cell partition along it, each with the cell index and the parameter range
  function edgePieces(md, tag) {
    var d = (tag === 's0' || tag === 's1') ? md.geo.dv : md.geo.du, out = [];
    for (var k = 0; k < d.length - 1; k++) out.push([d[k], d[k + 1]]);
    return out;
  }
  // prescribed values: heat → T̄ on essential edges, q̄ (inflow) on loaded edges; stress → ū = 0, normal traction t̄ n on loaded edges
  function loadAt(md, tag, P) {
    var b = md.bc[tag];
    if (b !== 'nat') return null;
    if (md.dof === 1) return [HEAT.qbar];
    return [STRESS.tbar * P.nx, STRESS.tbar * P.ny];
  }

  function galerkin(md) {
    var n = md.n, dof = md.dof, K = new Dense(n), f = new Float64Array(n), f0 = md.field, c, q, I, J, a, b, bad = 0;
    var D = Dmat(STRESS.E, STRESS.nu), k = HEAT.k, t = STRESS.t, gps = [];
    for (c = 0; c < md.cells.length; c++) {
      var pts = cellPoints(md, md.cells[c]); gps.push(pts);
      for (q = 0; q < pts.length; q++) {
        var P = pts[q], m = shapeAt(md, P.u, P.v, 1, 1, [P.x, P.y].concat(P.J)), wq = P.w * P.det;
        if (m < 0) { bad++; continue; }
        var gx = md.gx, gy = md.gy, idx = f0.idx, phi = f0.phi;
        if (dof === 1) {
          for (a = 0; a < m; a++) {
            I = idx[a];
            if (md.src) f[I] += wq * phi[a] * HEAT.s;
            for (b = 0; b < m; b++) K.add(I, idx[b], wq * k * (gx[a] * gx[b] + gy[a] * gy[b]));
          }
        } else {
          for (a = 0; a < m; a++) {
            I = idx[a];
            if (md.src) { f[2 * I] += wq * t * phi[a] * STRESS.b[0]; f[2 * I + 1] += wq * t * phi[a] * STRESS.b[1]; }
            // Bᵀ D B with B_a = [[gx, 0], [0, gy], [gy, gx]]
            var ax = gx[a], ay = gy[a];
            for (b = 0; b < m; b++) {
              var bx = gx[b], by = gy[b], J2 = idx[b];
              K.add(2 * I, 2 * J2, wq * t * (ax * D[0] * bx + ay * D[8] * by));
              K.add(2 * I, 2 * J2 + 1, wq * t * (ax * D[1] * by + ay * D[8] * bx));
              K.add(2 * I + 1, 2 * J2, wq * t * (ay * D[3] * bx + ax * D[8] * by));
              K.add(2 * I + 1, 2 * J2 + 1, wq * t * (ay * D[4] * by + ax * D[8] * bx));
            }
          }
        }
      }
    }
    // natural boundary terms ∫ φ_I q̄ dΓ or ∫ φ_I t̄ dΓ on loaded edges
    var epts = {};
    EDGES.forEach(function (tag) {
      epts[tag] = [];
      edgePieces(md, tag).forEach(function (pc) {
        var pts = edgePoints(md, tag, pc[0], pc[1]); epts[tag].push(pts);
        if (md.bc[tag] !== 'nat') return;
        pts.forEach(function (P) {
          var m = shapeAt(md, P.u, P.v, P.su, P.sv), load = loadAt(md, tag, P); if (m < 0) { bad++; return; }
          for (var a2 = 0; a2 < m; a2++) for (var d = 0; d < dof; d++) f[dof * f0.idx[a2] + d] += P.w * t * f0.phi[a2] * load[d];
        });
      });
    });
    return { K: K, f: f, gps: gps, epts: epts, bad: bad };
  }

  /* ── essential boundary conditions (Galerkin) ─────────────────── */
  // nodes of the field that lie on an essential edge (for the direct method and for the drawing)
  function essentialNodes(md) {
    var f = md.field, out = [], k, tol = 1e-9;
    for (k = 0; k < f.n; k++) {
      var on = [];
      if (f.space === 'param') {
        var uv = f.nodesUV[k];
        if (md.bc.s0 === 'ess' && uv[0] < tol) on.push('s0'); if (md.bc.s1 === 'ess' && uv[0] > 1 - tol) on.push('s1');
        if (md.bc.t0 === 'ess' && uv[1] < tol) on.push('t0'); if (md.bc.t1 === 'ess' && uv[1] > 1 - tol) on.push('t1');
      } else {
        var M = f.M, i = Math.floor(k / M.J), j = k % M.J;
        if (md.bc.s0 === 'ess' && i === 0) on.push('s0'); if (md.bc.s1 === 'ess' && i === M.I - 1) on.push('s1');
        if (md.bc.t0 === 'ess' && j === 0) on.push('t0'); if (md.bc.t1 === 'ess' && j === M.J - 1) on.push('t1');
      }
      if (on.length) out.push({ node: k, edges: on });
    }
    return out;
  }
  // multiplier nodes along the essential edges: at the ends of each edge piece, corners shared
  function multiplierNodes(md) {
    var nodes = [], key = {}, segs = [];
    function id(u, v) { var k = u.toFixed(9) + ',' + v.toFixed(9); if (key[k] == null) { key[k] = nodes.length; nodes.push([u, v]); } return key[k]; }
    EDGES.forEach(function (tag) {
      if (md.bc[tag] !== 'ess') return;
      edgePieces(md, tag).forEach(function (pc) {
        var p0 = tag === 's0' ? [0, pc[0]] : tag === 's1' ? [1, pc[0]] : tag === 't0' ? [pc[0], 0] : [pc[0], 1];
        var p1 = tag === 's0' ? [0, pc[1]] : tag === 's1' ? [1, pc[1]] : tag === 't0' ? [pc[1], 0] : [pc[1], 1];
        segs.push({ tag: tag, t0: pc[0], t1: pc[1], a: id(p0[0], p0[1]), b: id(p1[0], p1[1]) });
      });
    });
    return { nodes: nodes, segs: segs };
  }
  // apply the chosen essential-BC method; returns the system to display
  function applyEssential(md, sys) {
    var n = md.n, dof = md.dof, f0 = md.field, method = md.cfg.ebc || 'direct', K = sys.K, f = sys.f, out = { method: method };
    var ubar = dof === 1 ? [HEAT.Tbar] : [STRESS.ubar, STRESS.ubar], t = dof === 1 ? 1 : STRESS.t;
    var ess = essentialNodes(md), anyEss = EDGES.some(function (e) { return md.bc[e] === 'ess'; });
    out.essNodes = ess;
    if (!anyEss) { out.A = K; out.b = f; out.size = n; out.nfree = n; out.method = 'none'; return out; }
    if (method === 'direct') {
      if (!f0.kronecker && f0.kind !== 'nurbs') { out.unavailable = true; out.A = K; out.b = f; out.size = n; out.nfree = n; return out; }
      // partition: prescribed dofs p (nodes on the essential edges), free dofs f; K_ff u_f = f_f − K_fp ū_p
      var fixed = new Uint8Array(n), k, i, j;
      ess.forEach(function (e) { for (var d = 0; d < dof; d++) fixed[dof * e.node + d] = 1; });
      var free = [], pres = []; for (k = 0; k < n; k++) (fixed[k] ? pres : free).push(k);
      var nf = free.length, Kff = new Dense(nf), bf = new Float64Array(nf);
      for (i = 0; i < nf; i++) {
        bf[i] = f[free[i]];
        for (j = 0; j < nf; j++) Kff.a[i * nf + j] = K.get(free[i], free[j]);
        for (j = 0; j < pres.length; j++) bf[i] -= K.get(free[i], pres[j]) * ubar[pres[j] % dof];
      }
      out.A = Kff; out.b = bf; out.size = nf; out.nfree = nf; out.fixed = fixed; out.free = free; out.pres = pres; out.npres = pres.length;
      return out;
    }
    var segs = multiplierNodes(md), a, b;
    if (method === 'penalty') {
      // β ∫_Γ_D φ_I φ_J dΓ added to K, β ∫ φ_I ū dΓ to f, β = 10⁴ · (max diagonal of K) / h̄
      var kmax = 0; for (k = 0; k < n; k++) kmax = Math.max(kmax, K.get(k, k));
      var beta = 1e4 * kmax / meanSpacing(md), Kp = new Dense(n), fp = Float64Array.from(f);
      Kp.a.set(K.a);
      segs.segs.forEach(function (sg) {
        edgePoints(md, sg.tag, sg.t0, sg.t1).forEach(function (P) {
          var m = shapeAt(md, P.u, P.v, P.su, P.sv); if (m < 0) return;
          for (a = 0; a < m; a++) for (var d = 0; d < dof; d++) {
            var I = dof * f0.idx[a] + d; fp[I] += beta * P.w * f0.phi[a] * ubar[d];
            for (b = 0; b < m; b++) Kp.add(I, dof * f0.idx[b] + d, beta * P.w * f0.phi[a] * f0.phi[b]);
          }
        });
      });
      out.A = Kp; out.b = fp; out.size = n; out.nfree = n; out.beta = beta; out.penaltyEdges = segs.segs.length;
      return out;
    }
    if (method === 'nitsche') {
      // symmetric Nitsche (Nitsche 1971): K − ∫ N_I [n][E][B_J] − ∫ ([n][E][B_I])ᵀ N_J + β_N ∫ N_I N_J on Γ_D (times t),
      // R − ∫ ([n][E][B_I])ᵀ ū + β_N ∫ N_I ū; β_N = α_N e / h̄ with e = k or E and α_N = 100 (the same choice as the EFG explorer)
      // β_N is set at every edge point with the local width of the cell next to the edge, h = |det J| Δ / |dΓ/dt| (Δ the
      // parameter width of that cell across the edge): a mean node spacing is far too large for thin or tapered cells along
      // Γ_D (the blade), and the matrix would then lose positive definiteness
      var D = Dmat(STRESS.E, STRESS.nu), e = dof === 1 ? HEAT.k : STRESS.E, alphaN = md.cfg.alphaN > 0 ? md.cfg.alphaN : NITSCHE_ALPHA;
      var Kn = new Dense(n), fn = Float64Array.from(f), tr = new Float64Array(4), hmin = Infinity, hmax = 0;
      Kn.a.set(K.a);
      segs.segs.forEach(function (sg) {
        var across = cellAcross(md, sg.tag);
        edgePoints(md, sg.tag, sg.t0, sg.t1).forEach(function (P) {
          var hP = Math.abs(P.det) * across / P.L, betaN = alphaN * e / hP;
          hmin = Math.min(hmin, hP); hmax = Math.max(hmax, hP);
          var m = shapeAt(md, P.u, P.v, P.su, P.sv); if (m < 0) return;
          var phi = f0.phi, idx = f0.idx, gx = md.gx, gy = md.gy, nx = P.nx, ny = P.ny, wt = P.w * t;
          // flux or traction of node b on the boundary: q_b = [n][E][B_b] (1×1 for heat, 2×2 for plane stress)
          function trac(b2) {
            if (dof === 1) { tr[0] = HEAT.k * (nx * gx[b2] + ny * gy[b2]); return; }
            var bx = gx[b2], by = gy[b2];                  // [E][B_b] columns: σ from unit u (bx, 0, by) and unit v (0, by, bx)
            var sxu = D[0] * bx, syu = D[3] * bx, txu = D[8] * by, sxv = D[1] * by, syv = D[4] * by, txv = D[8] * bx;
            tr[0] = nx * sxu + ny * txu; tr[1] = nx * sxv + ny * txv;     // row x of [n][E][B_b]
            tr[2] = nx * txu + ny * syu; tr[3] = nx * txv + ny * syv;     // row y
          }
          for (b = 0; b < m; b++) {
            trac(b);
            for (var dI = 0; dI < dof; dI++) {
              var J = dof * idx[b] + dI;
              // right-hand side of row J: − ([n][E][B_b])ᵀ ū + β_N N_b ū
              var gsum = 0; for (var c2 = 0; c2 < dof; c2++) gsum += tr[c2 * dof + dI] * ubar[c2];
              fn[J] += wt * (-gsum + betaN * phi[b] * ubar[dI]);
              for (a = 0; a < m; a++) for (var c3 = 0; c3 < dof; c3++) {
                var I = dof * idx[a] + c3, q = tr[c3 * dof + dI];       // component c3 of the traction of (b, dI)
                Kn.add(I, J, -wt * phi[a] * q);                         // − ∫ N_a [n][E][B_b]
                Kn.add(J, I, -wt * phi[a] * q);                         // its transpose
                if (c3 === dI) Kn.add(I, J, wt * betaN * phi[a] * phi[b]);
              }
            }
          }
        });
      });
      out.A = Kn; out.b = fn; out.size = n; out.nfree = n; out.alphaN = alphaN; out.hmin = hmin; out.hmax = hmax;
      out.betaMin = alphaN * e / hmax; out.betaMax = alphaN * e / hmin; out.nitscheEdges = segs.segs.length;
      return out;
    }
    // Lagrange multipliers: λ interpolated linearly between multiplier nodes along each edge piece; [[K, G], [Gᵀ, 0]] [u; λ] = [f; q]
    var nl = segs.nodes.length * dof, N2 = n + nl, Ka = new Dense(N2), fa = new Float64Array(N2);
    for (i = 0; i < n; i++) { fa[i] = f[i]; for (j = 0; j < n; j++) Ka.a[i * N2 + j] = K.a[i * n + j]; }
    segs.segs.forEach(function (sg) {
      edgePoints(md, sg.tag, sg.t0, sg.t1).forEach(function (P) {
        var m = shapeAt(md, P.u, P.v, P.su, P.sv); if (m < 0) return;
        var s = ((sg.tag === 's0' || sg.tag === 's1') ? P.v : P.u), r = (s - sg.t0) / (sg.t1 - sg.t0), psi = [1 - r, r], lm = [sg.a, sg.b];
        for (var l = 0; l < 2; l++) for (var d = 0; d < dof; d++) {
          var L = n + dof * lm[l] + d;
          fa[L] -= P.w * t * psi[l] * ubar[d];          // g_l = −∫ ψ_l ū t dΓ (t = 1 for heat)
          for (a = 0; a < m; a++) { var I = dof * f0.idx[a] + d, g = -P.w * t * f0.phi[a] * psi[l]; Ka.add(I, L, g); Ka.add(L, I, g); }
        }
      });
    });
    out.A = Ka; out.b = fa; out.size = N2; out.nfree = n; out.nlambda = nl; out.lambdaNodes = segs.nodes;
    return out;
  }
  // parameter width, across the edge, of the integration cells along a boundary edge
  function cellAcross(md, tag) {
    var d = (tag === 's0' || tag === 's1') ? md.geo.du : md.geo.dv, m = d.length - 1;
    return (tag === 's0' || tag === 't0') ? d[1] - d[0] : d[m] - d[m - 1];
  }
  function meanSpacing(md) {
    var s = 0, c = 0, xy = md.xy, f = md.field;
    if (f.space === 'phys') return f.hbar;
    var J = f.kind === 'fe' ? f.J : f.kind === 'nurbs' ? f.S.nv : f.lat.J;
    for (var k = 0; k + 1 < xy.length; k++) if ((k + 1) % J) { s += Math.hypot(xy[k + 1][0] - xy[k][0], xy[k + 1][1] - xy[k][1]); c++; }
    return c ? s / c : 1;
  }

  /* ── divergence form: one balance equation per node of the field ── */
  // The cell of node I is a polygon in the field's own space: the rectangle between the mid-points of neighbouring node
  // coordinates in (ξ, η) for parameter-space fields, or the dual cell of the node lattice in (x, y) for the physical-space field.
  // Each side is a straight segment there; on a parameter-space side the physical normal follows from the map.
  function dualCells(md) {
    var f = md.field, cells = [], k, mode = md.cfg.cellMode === 'grid' ? 'grid' : 'node', gam = md.cfg.gamma > 0 ? md.cfg.gamma : 1;
    if (f.space === 'param') {
      var us, vs, I, J;
      if (f.kind === 'nurbs') { us = f.gu; vs = f.gv; I = f.S.nu; J = f.S.nv; }
      else if (f.kind === 'fe') { us = f.us; vs = f.vs; I = f.I; J = f.J; }
      else { us = []; vs = []; I = f.lat.I; J = f.lat.J; for (k = 0; k < I; k++) us.push(f.ax.param(k, 1)); for (k = 0; k < J; k++) vs.push(f.ay.param(k, 1)); }
      // the cell of node (i, j) along one direction: 'node' = around the node coordinate, half-way to its neighbours;
      // 'grid' = the (i, j) cell of a regular I × J grid laid over the node index s ∈ [0, n − 1] (node i at s = i) and
      // mapped to the parameter piecewise linearly through the node coordinates. With evenly spaced nodes this is the
      // regular grid of the parameter square used by NDM ((i + 0.5)/n ± 1/(2n)); with uneven nodes (unequal knot spans)
      // it still keeps every node inside its own cell, which a grid ignoring the nodes does not (rank loss).
      // γ scales the cell about its centre (γ < 1 leaves gaps, γ > 1 overlaps the neighbours); cells are clipped to [0, 1].
      function at(a, s, n) {          // parameter of the fractional node index s
        if (s <= 0) return a[0]; if (s >= n - 1) return a[n - 1];
        var k = Math.floor(s); return a[k] + (s - k) * (a[k + 1] - a[k]);
      }
      function range(a, i, n) {
        var lo, hi;
        if (mode === 'grid') { var c = (i + 0.5) * (n - 1) / n, h = gam * (n - 1) / (2 * n); lo = c - h < 0 ? -1 : at(a, c - h, n); hi = c + h > n - 1 ? 2 : at(a, c + h, n); }
        else { var c2 = a[i], hl = i > 0 ? (a[i] - a[i - 1]) / 2 : 0, hr = i < n - 1 ? (a[i + 1] - a[i]) / 2 : 0; lo = c2 - gam * hl; hi = c2 + gam * hr; }
        return [Math.max(0, lo), Math.min(1, hi)];
      }
      for (k = 0; k < f.n; k++) {
        var i, j;
        if (f.kind === 'mf') { i = f.lat.LI[k]; j = f.lat.LJ[k]; } else { i = Math.floor(k / J); j = k % J; }
        var ru = range(us, i, I), rv = range(vs, j, J), u0 = ru[0], u1 = ru[1], v0 = rv[0], v1 = rv[1], e = 1e-12;
        // counter-clockwise polygon with the boundary tag of each side (null inside)
        cells.push({ node: k, space: 'param', pts: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]],
                     tags: [v0 <= e ? 't0' : null, u1 >= 1 - e ? 's1' : null, v1 >= 1 - e ? 't1' : null, u0 <= e ? 's0' : null] });
      }
      return cells;
    }
    // physical space: dual cell of the node lattice M (vertices at cell centroids and edge mid-points); layout and γ do not apply
    var M = f.M, I2 = M.I, J2 = M.J;
    function node(i, j) { return i * J2 + j; }
    function mid(a, b) { return [(M.X[a] + M.X[b]) / 2, (M.Y[a] + M.Y[b]) / 2]; }
    function cen(i, j) { var a = node(i, j), b = node(i + 1, j), c = node(i + 1, j + 1), d = node(i, j + 1); return [(M.X[a] + M.X[b] + M.X[c] + M.X[d]) / 4, (M.Y[a] + M.Y[b] + M.Y[c] + M.Y[d]) / 4]; }
    for (k = 0; k < f.n; k++) {
      var ii = Math.floor(k / J2), jj = k % J2, dirs = [], P = [M.X[k], M.Y[k]];
      // around the node, counter-clockwise from +ξ: E, NE, N, NW, W, SW, S, SE (missing at the boundary)
      var E = ii + 1 < I2, Nn = jj + 1 < J2, W = ii > 0, S = jj > 0;
      dirs.push(E ? { p: mid(k, node(ii + 1, jj)), tag: jj === 0 ? 't0' : jj === J2 - 1 ? 't1' : null } : null);
      dirs.push(E && Nn ? { p: cen(ii, jj), tag: null } : null);
      dirs.push(Nn ? { p: mid(k, node(ii, jj + 1)), tag: ii === 0 ? 's0' : ii === I2 - 1 ? 's1' : null } : null);
      dirs.push(W && Nn ? { p: cen(ii - 1, jj), tag: null } : null);
      dirs.push(W ? { p: mid(k, node(ii - 1, jj)), tag: jj === 0 ? 't0' : jj === J2 - 1 ? 't1' : null } : null);
      dirs.push(W && S ? { p: cen(ii - 1, jj - 1), tag: null } : null);
      dirs.push(S ? { p: mid(k, node(ii, jj - 1)), tag: ii === 0 ? 's0' : ii === I2 - 1 ? 's1' : null } : null);
      dirs.push(E && S ? { p: cen(ii, jj - 1), tag: null } : null);
      var start = 0, anyMissing = dirs.some(function (d) { return !d; });
      if (anyMissing) { for (var s2 = 0; s2 < 8; s2++) if (!dirs[(s2 + 7) % 8] && dirs[s2]) { start = s2; break; } }
      var pts = [], vt = [];
      for (var s3 = 0; s3 < 8; s3++) { var d = dirs[(start + s3) % 8]; if (d) { pts.push(d.p); vt.push(d.tag); } }
      if (anyMissing) { pts.push(P); vt.push('node'); }
      // side tags: a side between two vertices on the same boundary edge (or a mid-point and the node itself on that edge) lies on the boundary
      var tags = [], ne = pts.length;
      for (var s4 = 0; s4 < ne; s4++) {
        var ta = vt[s4], tb = vt[(s4 + 1) % ne], tag = null;
        if (ta && tb) { if (ta === tb) tag = ta; else if (ta === 'node') tag = tb; else if (tb === 'node') tag = ta; }
        tags.push(tag);
      }
      cells.push({ node: k, space: 'phys', pts: pts, tags: tags });
    }
    return cells;
  }
  // Gauss points on the sides of a dual cell: each with x, y, the outward normal times dΓ (nx, ny include w and dΓ), the side tag
  function sidePoints(md, cell) {
    var out = [], g = GL[Math.max(2, md.ng)], f = md.field, o = new Float64Array(6), np = cell.pts.length;
    for (var s = 0; s < np; s++) {
      var A = cell.pts[s], B = cell.pts[(s + 1) % np], tag = cell.tags[s];
      // split parameter-space sides at the knot lines (the map may have a kink there)
      var brk = [0, 1];
      if (cell.space === 'param') {
        var along = Math.abs(B[1] - A[1]) < 1e-14 ? 'u' : 'v', lines = along === 'u' ? md.geo.du : md.geo.dv, lo = Math.min(A[along === 'u' ? 0 : 1], B[along === 'u' ? 0 : 1]), hi = Math.max(A[along === 'u' ? 0 : 1], B[along === 'u' ? 0 : 1]);
        lines.forEach(function (x) { if (x > lo + 1e-12 && x < hi - 1e-12) brk.push((x - A[along === 'u' ? 0 : 1]) / (B[along === 'u' ? 0 : 1] - A[along === 'u' ? 0 : 1])); });
        brk.sort(function (a, b) { return a - b; });
      }
      for (var p = 0; p + 1 < brk.length; p++) for (var q = 0; q < g.p.length; q++) {
        var r = brk[p] + (brk[p + 1] - brk[p]) * (1 + g.p[q]) / 2, w = g.w[q] * (brk[p + 1] - brk[p]) / 2;
        var px = A[0] + r * (B[0] - A[0]), py = A[1] + r * (B[1] - A[1]), tx = B[0] - A[0], ty = B[1] - A[1], pt;
        if (cell.space === 'param') {
          // Gauss points never sit on a break; the hints only matter on the far edges of the parameter square
          var su = px >= 1 - 1e-12 ? -1 : 1, sv = py >= 1 - 1e-12 ? -1 : 1;
          md.geo.map(px, py, o, su, sv);
          var Tx = o[2] * tx + o[4] * ty, Ty = o[3] * tx + o[5] * ty;      // physical tangent · dt
          pt = { u: px, v: py, su: su, sv: sv, x: o[0], y: o[1], nx: Ty * w, ny: -Tx * w, len: Math.hypot(Tx, Ty) * w, tag: tag, side: s, o: Array.prototype.slice.call(o) };
        } else pt = { x: px, y: py, nx: ty * w, ny: -tx * w, len: Math.hypot(tx, ty) * w, tag: tag, side: s };
        out.push(pt);
      }
    }
    return out;
  }
  function cellArea(md, cell, fn) {      // ∫ fn dΩ over a dual cell by triangulation from the centroid and Gauss on each triangle (used for the source term)
    var pts = cell.pts, np = pts.length, cx = 0, cy = 0, k, tot = 0, o = new Float64Array(6);
    for (k = 0; k < np; k++) { cx += pts[k][0]; cy += pts[k][1]; } cx /= np; cy /= np;
    var tri = [[1 / 6, 1 / 6], [2 / 3, 1 / 6], [1 / 6, 2 / 3]];
    for (k = 0; k < np; k++) {
      var A = pts[k], B = pts[(k + 1) % np];
      var ar2 = (A[0] - cx) * (B[1] - cy) - (B[0] - cx) * (A[1] - cy);
      for (var q = 0; q < 3; q++) {
        var l1 = tri[q][0], l2 = tri[q][1], l0 = 1 - l1 - l2, px = l0 * cx + l1 * A[0] + l2 * B[0], py = l0 * cy + l1 * A[1] + l2 * B[1], det = 1;
        if (cell.space === 'param') { md.geo.map(px, py, o); det = o[2] * o[5] - o[4] * o[3]; px = o[0]; py = o[1]; }
        tot += ar2 / 2 / 3 * det * fn(px, py);
      }
    }
    return tot;
  }
  function divergence(md) {
    var n = md.n, dof = md.dof, f0 = md.field, A = new Dense(n), b = new Float64Array(n), cells = dualCells(md), D = Dmat(STRESS.E, STRESS.nu), k = HEAT.k, t = STRESS.t;
    var rows = [], bad = 0, I, c, q, a, d, essSet = {};
    essentialNodes(md).forEach(function (e) { essSet[e.node] = 1; });
    for (c = 0; c < cells.length; c++) {
      var cell = cells[c], node = cell.node, ess = !!essSet[node];
      var pts = sidePoints(md, cell), info = { node: node, pts: pts, kind: ess ? 'dirichlet' : 'cell', cols: 0 };
      if (ess) {
        // the node lies on an essential edge: its row is the collocation condition Σ φ_J(x_I) u_J = ū
        var uv = f0.space === 'param' ? f0.nodesUV[node] : null, m;
        m = f0.space === 'param' ? f0.at(uv[0], uv[1], uv[0] >= 1 ? -1 : 1, uv[1] >= 1 ? -1 : 1) : f0.at(f0.nodesXY[node][0], f0.nodesXY[node][1]);
        if (m < 0) { bad++; rows.push(info); continue; }
        for (a = 0; a < m; a++) for (d = 0; d < dof; d++) A.add(dof * node + d, dof * f0.idx[a] + d, f0.phi[a]);
        for (d = 0; d < dof; d++) b[dof * node + d] = dof === 1 ? HEAT.Tbar : STRESS.ubar;
        info.cols = m; rows.push(info); continue;
      }
      for (q = 0; q < pts.length; q++) {
        var P = pts[q], tag = P.tag;
        if (tag && md.bc[tag] !== 'ess') {
          // known flux or traction on a boundary side goes to the right-hand side (nothing on an insulated or free side)
          if (md.bc[tag] === 'nat') {
            if (dof === 1) b[node] -= HEAT.qbar * P.len;
            else { b[2 * node] -= t * STRESS.tbar * P.nx; b[2 * node + 1] -= t * STRESS.tbar * P.ny; }
          }
          continue;
        }
        var m2 = cell.space === 'param' ? shapeAt(md, P.u, P.v, P.su, P.sv, P.o) : f0.at(P.x, P.y);
        if (m2 < 0) { bad++; continue; }
        var gx = cell.space === 'param' ? md.gx : f0.d1, gy = cell.space === 'param' ? md.gy : f0.d2;
        for (a = 0; a < m2; a++) {
          var J = f0.idx[a], px = gx[a], py = gy[a];
          if (dof === 1) A.add(node, J, k * (px * P.nx + py * P.ny));
          else {
            // traction of the field of node J: N D B_J with N = [[nx, 0, ny], [0, ny, nx]]
            A.add(2 * node, 2 * J, t * (P.nx * D[0] * px + P.ny * D[8] * py)); A.add(2 * node, 2 * J + 1, t * (P.nx * D[1] * py + P.ny * D[8] * px));
            A.add(2 * node + 1, 2 * J, t * (P.ny * D[3] * px + P.nx * D[8] * py)); A.add(2 * node + 1, 2 * J + 1, t * (P.ny * D[4] * py + P.nx * D[8] * px));
          }
        }
      }
      if (md.src) {
        if (dof === 1) b[node] -= cellArea(md, cell, function () { return HEAT.s; });
        else { b[2 * node] -= t * cellArea(md, cell, function () { return STRESS.b[0]; }); b[2 * node + 1] -= t * cellArea(md, cell, function () { return STRESS.b[1]; }); }
      }
      rows.push(info);
    }
    return { A: A, b: b, cells: cells, rows: rows, bad: bad };
  }

  /* ── statistics of the assembled matrix ───────────────────────── */
  function stats(M) {
    var n = M.n, a = M.a, mx = 0, k, i, j, nnz = 0, bw = 0, asym = 0;
    for (k = 0; k < a.length; k++) mx = Math.max(mx, Math.abs(a[k]));
    var tol = 1e-13 * (mx || 1);
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      var v = a[i * n + j];
      if (Math.abs(v) > tol) { nnz++; bw = Math.max(bw, Math.abs(i - j)); }
      asym = Math.max(asym, Math.abs(v - a[j * n + i]));
    }
    return { n: n, nnz: nnz, bandwidth: bw, max: mx, symmetric: asym <= 1e-10 * (mx || 1), density: n ? nnz / (n * n) : 0 };
  }

  /* ── the whole pipeline ───────────────────────────────────────── */
  function run(cfg) {
    var md = setup(cfg); if (md.error) return md;
    var t0 = N.now(), out = { md: md, cfg: cfg, form: cfg.form };
    if (cfg.form === 'div') {
      var dv = divergence(md); out.A = dv.A; out.b = dv.b; out.dual = dv.cells; out.rows = dv.rows; out.bad = dv.bad; out.size = md.n; out.sys = { A: dv.A, b: dv.b, size: md.n, method: 'collocation' };
      // Galerkin cells are still drawn for the geometry (the cell partition) but carry no Gauss points here
    } else {
      var gk = galerkin(md); out.K = gk.K; out.f = gk.f; out.gps = gk.gps; out.epts = gk.epts; out.bad = gk.bad;
      out.sys = applyEssential(md, gk); out.size = out.sys.size;
    }
    out.stats = stats(out.sys.A);
    // geometry measures: area from the Galerkin cells (Gauss), range of det J at the Gauss points
    var area = 0, jmin = Infinity, jmax = -Infinity, c, q;
    for (c = 0; c < md.cells.length; c++) { var pts = cellPoints(md, md.cells[c]); for (q = 0; q < pts.length; q++) { area += pts[q].w * pts[q].det; jmin = Math.min(jmin, pts[q].det); jmax = Math.max(jmax, pts[q].det); } }
    out.area = area; out.jmin = jmin; out.jmax = jmax; out.time = N.now() - t0;
    return out;
  }

  /* ── one cell in detail (for the panel) ───────────────────────── */
  // Galerkin: local matrix of cell c over the union of the shape functions met at its Gauss points, and where it scatters
  function localGalerkin(model, c) {
    var md = model.md, dof = md.dof, f0 = md.field, pts = cellPoints(md, md.cells[c]), D = Dmat(STRESS.E, STRESS.nu), k = HEAT.k, t = STRESS.t;
    var nodes = [], pos = {}, q, a, b, bad = 0, per = [];
    for (q = 0; q < pts.length; q++) {
      var P = pts[q], m = shapeAt(md, P.u, P.v, 1, 1, [P.x, P.y].concat(P.J)); if (m < 0) { bad++; per.push(null); continue; }
      var ids = [], phis = [], gxs = [], gys = [];
      for (a = 0; a < m; a++) { var I = f0.idx[a]; if (pos[I] == null) { pos[I] = nodes.length; nodes.push(I); } ids.push(I); phis.push(f0.phi[a]); gxs.push(md.gx[a]); gys.push(md.gy[a]); }
      per.push({ ids: ids, phi: phis, gx: gxs, gy: gys, m: m });
    }
    var nl = nodes.length * dof, ke = new Float64Array(nl * nl), fe = new Float64Array(nl);
    for (q = 0; q < pts.length; q++) {
      var S = per[q]; if (!S) continue;
      var wq = pts[q].w * pts[q].det;
      for (a = 0; a < S.m; a++) {
        var ia = pos[S.ids[a]];
        if (dof === 1 && md.src) fe[ia] += wq * S.phi[a] * HEAT.s;
        if (dof === 2 && md.src) { fe[2 * ia] += wq * t * S.phi[a] * STRESS.b[0]; fe[2 * ia + 1] += wq * t * S.phi[a] * STRESS.b[1]; }
        for (b = 0; b < S.m; b++) {
          var ib = pos[S.ids[b]];
          if (dof === 1) ke[ia * nl + ib] += wq * k * (S.gx[a] * S.gx[b] + S.gy[a] * S.gy[b]);
          else {
            var ax = S.gx[a], ay = S.gy[a], bx = S.gx[b], by = S.gy[b];
            ke[(2 * ia) * nl + 2 * ib] += wq * t * (ax * D[0] * bx + ay * D[8] * by); ke[(2 * ia) * nl + 2 * ib + 1] += wq * t * (ax * D[1] * by + ay * D[8] * bx);
            ke[(2 * ia + 1) * nl + 2 * ib] += wq * t * (ay * D[3] * bx + ax * D[8] * by); ke[(2 * ia + 1) * nl + 2 * ib + 1] += wq * t * (ay * D[4] * by + ax * D[8] * bx);
          }
        }
      }
    }
    return { cell: md.cells[c], pts: pts, nodes: nodes, per: per, ke: ke, fe: fe, nl: nl, bad: bad };
  }
  // divergence: the row(s) of node I with their non-zero columns and the flux contribution of each side
  function localDivergence(model, I) {
    var md = model.md, dof = md.dof, n = md.n, A = model.A, cols = [], k, d;
    for (k = 0; k < md.field.n; k++) {
      var nz = false;
      for (d = 0; d < dof; d++) for (var e = 0; e < dof; e++) if (Math.abs(A.get(dof * I + d, dof * k + e)) > 1e-13 * (model.stats.max || 1)) nz = true;
      if (nz) cols.push(k);
    }
    var info = model.rows[I], cell = model.dual[I], side = [];
    if (info.kind === 'cell') {
      var np = cell.pts.length; for (k = 0; k < np; k++) side.push({ tag: cell.tags[k], len: 0, known: cell.tags[k] ? md.bc[cell.tags[k]] : null });
      info.pts.forEach(function (P) { side[P.side].len += P.len; });
    }
    return { row: info, cell: cell, cols: cols, sides: side, rhs: dof === 1 ? [model.b[I]] : [model.b[2 * I], model.b[2 * I + 1]] };
  }

  /* ── pointwise checks for the narrative ───────────────────────── */
  function checks(model) {
    var md = model.md, f = md.field, out = {}, k, m, s;
    // partition of unity and the value of a shape function at its own node, at an interior node
    var pick = -1, best = -1;
    for (k = 0; k < f.n; k++) {
      var uv = f.space === 'param' ? f.nodesUV[k] : null, dist;
      if (uv) dist = Math.min(uv[0], 1 - uv[0], uv[1], 1 - uv[1]); else { var i = Math.floor(k / f.M.J), j = k % f.M.J; dist = Math.min(i, f.M.I - 1 - i, j, f.M.J - 1 - j); }
      if (dist > best) { best = dist; pick = k; }
    }
    out.node = pick;
    if (f.space === 'param') { var p = f.nodesUV[pick]; m = f.at(p[0], p[1], 1, 1); } else m = f.at(f.nodesXY[pick][0], f.nodesXY[pick][1]);
    if (m > 0) {
      s = 0; out.own = 0; for (k = 0; k < m; k++) { s += f.phi[k]; if (f.idx[k] === pick) out.own = f.phi[k]; }
      out.pu = s; out.support = m;
    }
    // support size at the first Gauss point of the middle cell
    var c = md.cells[Math.floor(md.cells.length / 2)], P = cellPoints(md, c)[0];
    m = shapeAt(md, P.u, P.v, 1, 1); out.supportGp = m > 0 ? m : 0;
    return out;
  }

  // who wrote the tool, shown under it, in the derivation document and in the Python script
  var CREDIT = {
    copy: '© 2026 Universiti Teknologi Malaysia - All Rights Reserved.',
    authors: 'A. R. Zainal Abidin, A. Y. Mohd Yassin, H. Hirol, M. H. Mokhtaram, M. A. A. Mohd Noor and N. Rasin',
    long: { en: 'A. R. Zainal Abidin (UTM), A. Y. Mohd Yassin (Heriot-Watt University Malaysia), H. Hirol (UTM), M. H. Mokhtaram and M. A. A. Mohd Noor (Universiti Selangor) and N. Rasin (MILA University)',
            ms: 'A. R. Zainal Abidin (UTM), A. Y. Mohd Yassin (Heriot-Watt University Malaysia), H. Hirol (UTM), M. H. Mokhtaram dan M. A. A. Mohd Noor (Universiti Selangor) serta N. Rasin (MILA University)' }
  };

  root.RZFORM = { CREDIT: CREDIT, HEAT: HEAT, STRESS: STRESS, SHAPES: SHAPES, EDGES: EDGES, Dmat: Dmat, combo: combo, setup: setup, run: run, galerkin: galerkin, divergence: divergence,
                  applyEssential: applyEssential, essentialNodes: essentialNodes, multiplierNodes: multiplierNodes, dualCells: dualCells, sidePoints: sidePoints,
                  cellPoints: cellPoints, edgePoints: edgePoints, shapeAt: shapeAt, phiAt: phiAt, stats: stats, localGalerkin: localGalerkin, localDivergence: localDivergence,
                  checks: checks, refine: refine, Dense: Dense, meanSpacing: meanSpacing, NITSCHE_ALPHA: NITSCHE_ALPHA };
})(typeof window !== 'undefined' ? window : globalThis);
