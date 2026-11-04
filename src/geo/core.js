/* ═══════════════════════════════════════════════════════════════
   NURBS geometry explorer — numerics (window.RZGEO)
   An editable tensor-product NURBS surface and the operations a student
   needs to see what the representation is:
   · evaluation as NURBS (rational) or as a B-spline (every weight set to 1)
   · basis functions R_ij, Greville points, continuity at the knots
   · geometry-preserving refinement: knot insertion (h) and degree elevation (p),
     both computed as an exact change of basis in homogeneous coordinates
   · Lagrange finite element meshes (Q4, Q9) whose nodes sit on the NURBS geometry
   · checks: area (Green's theorem), radius error on circular edges, det J
   Requires RZNURBS (src/nurbs/core.js) for the B-spline basis, the Gauss rules,
   the dense LU solver and the geometry library of the papers.
   © 2026 Universiti Teknologi Malaysia - All Rights Reserved.
   Copyright filing no. LY2026E09924 (23 October 2026). Licensing only through the UTM Innovation and
   Commercialisation Centre (ICC). Not covered by any open-source licence.
   ═══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var NB = root.RZNURBS, basis = NB.basis, findSpan = NB.findSpan, GL = NB.GL;
  var S2 = Math.SQRT2, H2 = Math.SQRT1_2;

  /* ── surface object ─────────────────────────────────────────── */
  // { p, q, U, V, nu, nv, P }: control point (i, j) is P[i·nv + j] = [x, y, w]; i along ξ (U), j along η (V)
  function make(p, q, U, V, cp) {
    var nu = U.length - p - 1, nv = V.length - q - 1;
    if (cp.length !== nu * nv) throw new Error('control net size');
    return { p: p, q: q, U: U.slice(), V: V.slice(), nu: nu, nv: nv, P: cp.map(function (c) { return [c[0], c[1], c.length > 2 ? c[2] : 1]; }) };
  }
  function clone(S) { return { p: S.p, q: S.q, U: S.U.slice(), V: S.V.slice(), nu: S.nu, nv: S.nv, P: S.P.map(function (c) { return c.slice(); }) }; }
  function fromPatch(P) {
    var cp = []; for (var k = 0; k < P.nu * P.nv; k++) cp.push([P.cp[3 * k], P.cp[3 * k + 1], P.cp[3 * k + 2]]);
    return make(P.p, P.q, Array.from(P.U), Array.from(P.V), cp);
  }
  function distinct(U) { return NB.distinct(U); }
  // span index for u, with the left span on an interior knot when side < 0
  function span(n, p, u, U, side) {
    var i = findSpan(n, p, u, U);
    if (side < 0 && u > U[p] && u === U[i]) { while (i > p && U[i - 1] === u) i--; i--; }
    return i;
  }
  var NU = new Float64Array(12), DU = new Float64Array(12), NV = new Float64Array(12), DV = new Float64Array(12);

  // out = [x, y, x_ξ, y_ξ, x_η, y_η]; rational = false evaluates the B-spline with all weights 1
  function evalS(S, u, v, out, rational, su, sv) {
    var p = S.p, q = S.q, nv = S.nv, P = S.P, a, b;
    var iu = span(S.nu, p, u, S.U, su), iv = span(nv, q, v, S.V, sv);
    basis(iu, u, p, S.U, NU, DU); basis(iv, v, q, S.V, NV, DV);
    var W = 0, Wu = 0, Wv = 0, X = 0, Xu = 0, Xv = 0, Y = 0, Yu = 0, Yv = 0;
    for (a = 0; a <= p; a++) {
      var base = (iu - p + a) * nv + iv - q;
      for (b = 0; b <= q; b++) {
        var c = P[base + b], w = rational ? c[2] : 1;
        var n0 = NU[a] * NV[b] * w, nu = DU[a] * NV[b] * w, nw = NU[a] * DV[b] * w;
        W += n0; Wu += nu; Wv += nw; X += n0 * c[0]; Xu += nu * c[0]; Xv += nw * c[0]; Y += n0 * c[1]; Yu += nu * c[1]; Yv += nw * c[1];
      }
    }
    out = out || new Float64Array(6);
    var x0 = X / W, y0 = Y / W;
    out[0] = x0; out[1] = y0;
    out[2] = (Xu - Wu * x0) / W; out[3] = (Yu - Wu * y0) / W;
    out[4] = (Xv - Wv * x0) / W; out[5] = (Yv - Wv * y0) / W;
    return out;
  }
  // value of the basis function of control point k at (u, v)
  function basisOf(S, k, u, v, rational, su, sv) {
    var i = Math.floor(k / S.nv), j = k % S.nv, p = S.p, q = S.q;
    if (u < S.U[i] || u > S.U[i + p + 1] || v < S.V[j] || v > S.V[j + q + 1]) return 0;
    var iu = span(S.nu, p, u, S.U, su), iv = span(S.nv, q, v, S.V, sv);
    if (i < iu - p || i > iu || j < iv - q || j > iv) return 0;
    basis(iu, u, p, S.U, NU, null); basis(iv, v, q, S.V, NV, null);
    var W = 0, Rk = 0;
    for (var a = 0; a <= p; a++) for (var b = 0; b <= q; b++) {
      var kk = (iu - p + a) * S.nv + iv - q + b, w = rational ? S.P[kk][2] : 1, val = NU[a] * NV[b] * w;
      W += val; if (kk === k) Rk = val;
    }
    return Rk / W;
  }
  // sum of all basis functions at (u, v) (partition of unity check)
  function basisSum(S, u, v, rational) {
    var iu = span(S.nu, S.p, u, S.U, 0), iv = span(S.nv, S.q, v, S.V, 0), s = 0;
    for (var a = iu - S.p; a <= iu; a++) for (var b = iv - S.q; b <= iv; b++) s += basisOf(S, a * S.nv + b, u, v, rational);
    return s;
  }
  // all univariate B-spline basis functions of (p, U) at u: array of length n
  function basis1(p, U, u, side) {
    var n = U.length - p - 1, out = new Float64Array(n), N = new Float64Array(p + 1), i = span(n, p, u, U, side);
    basis(i, u, p, U, N, null);
    for (var a = 0; a <= p; a++) out[i - p + a] = N[a];
    return out;
  }
  function greville(p, U) { var n = U.length - p - 1, g = []; for (var i = 0; i < n; i++) { var s = 0; for (var k = 1; k <= p; k++) s += U[i + k]; g.push(s / p); } return g; }
  // interior distinct knots with multiplicity and continuity C^(p − m)
  function knotInfo(p, U) {
    var d = distinct(U), out = [];
    for (var k = 1; k < d.length - 1; k++) {
      var m = 0; for (var i = 0; i < U.length; i++) if (Math.abs(U[i] - d[k]) < 1e-12) m++;
      out.push({ v: d[k], mult: m, cont: p - m });
    }
    return out;
  }

  /* ── refinement: exact change of basis in homogeneous coordinates ── */
  // The homogeneous curve Σ N_i (w_i x_i, w_i y_i, w_i) is a polynomial B-spline. When the new space (p2, U2)
  // contains the old one, collocation at the Greville points of the new basis (which satisfy the
  // Schoenberg–Whitney condition) recovers its new control points exactly, up to round-off.
  function respace(rows, p, U, p2, U2) {
    var n2 = U2.length - p2 - 1, g = greville(p2, U2), A = new Float64Array(n2 * n2), piv = new Int32Array(n2), r, c, k;
    var B2 = [];
    for (r = 0; r < n2; r++) {
      var nb = basis1(p2, U2, g[r], 1); for (c = 0; c < n2; c++) A[r * n2 + c] = nb[c];
      B2.push(basis1(p, U, g[r], 1));
    }
    if (!NB.luFactor(A, n2, piv)) throw new Error('collocation matrix singular');
    return rows.map(function (row) {
      var out = []; for (c = 0; c < n2; c++) out.push([0, 0, 0]);
      for (k = 0; k < 3; k++) {
        var rhs = new Float64Array(n2);
        for (r = 0; r < n2; r++) { var s = 0, nb2 = B2[r]; for (c = 0; c < row.length; c++) s += nb2[c] * row[c][k]; rhs[r] = s; }
        NB.luSolve(A, n2, piv, rhs);
        for (c = 0; c < n2; c++) out[c][k] = rhs[c];
      }
      return out;
    });
  }
  // dir 'u' (ξ) or 'v' (η); returns a new surface with degree p2 and knot vector U2 in that direction
  function changeBasis(S, dir, p2, U2) {
    var hom = function (c) { return [c[0] * c[2], c[1] * c[2], c[2]]; }, i, j, rows = [];
    var T = clone(S);
    if (dir === 'u') {
      for (j = 0; j < S.nv; j++) { var r = []; for (i = 0; i < S.nu; i++) r.push(hom(S.P[i * S.nv + j])); rows.push(r); }
      var R = respace(rows, S.p, S.U, p2, U2), nu2 = U2.length - p2 - 1;
      T.p = p2; T.U = U2.slice(); T.nu = nu2; T.P = new Array(nu2 * S.nv);
      for (j = 0; j < S.nv; j++) for (i = 0; i < nu2; i++) { var h = R[j][i]; T.P[i * S.nv + j] = [h[0] / h[2], h[1] / h[2], h[2]]; }
    } else {
      for (i = 0; i < S.nu; i++) { var r2 = []; for (j = 0; j < S.nv; j++) r2.push(hom(S.P[i * S.nv + j])); rows.push(r2); }
      var R2 = respace(rows, S.q, S.V, p2, U2), nv2 = U2.length - p2 - 1;
      T.q = p2; T.V = U2.slice(); T.nv = nv2; T.P = new Array(S.nu * nv2);
      for (i = 0; i < S.nu; i++) for (j = 0; j < nv2; j++) { var h2 = R2[i][j]; T.P[i * nv2 + j] = [h2[0] / h2[2], h2[1] / h2[2], h2[2]]; }
    }
    clean(T);
    return T;
  }
  // round-off clean-up: weights and coordinates that are 1, 0 or exact to 1e-13 are snapped
  function clean(S) {
    S.P.forEach(function (c) { for (var k = 0; k < 3; k++) { var r = Math.round(c[k] * 1e9) / 1e9; if (Math.abs(c[k] - r) < 1e-13) c[k] = r; } });
  }
  function knots(S, dir) { return dir === 'u' ? S.U : S.V; }
  function deg(S, dir) { return dir === 'u' ? S.p : S.q; }
  // h-refinement: insert the midpoint of every non-empty span
  function hRefine(S, dir) {
    var U = knots(S, dir), d = distinct(U), U2 = U.slice();
    for (var k = 0; k < d.length - 1; k++) U2.push((d[k] + d[k + 1]) / 2);
    U2.sort(function (a, b) { return a - b; });
    return changeBasis(S, dir, deg(S, dir), U2);
  }
  // p-refinement: degree + 1, every distinct knot repeated once more (continuity unchanged)
  function pElevate(S, dir) {
    var U = knots(S, dir), d = distinct(U), U2 = U.concat(d).sort(function (a, b) { return a - b; });
    return changeBasis(S, dir, deg(S, dir) + 1, U2);
  }
  // insert one knot value; refused (returns null + reason) at the ends or where the multiplicity would exceed the degree
  function insertKnot(S, dir, u) {
    var U = knots(S, dir), p = deg(S, dir);
    if (!(u > U[0] + 1e-9 && u < U[U.length - 1] - 1e-9)) return { error: 'range' };
    var m = 0; U.forEach(function (x) { if (Math.abs(x - u) < 1e-9) { m++; u = x; } });
    if (m >= p) return { error: 'mult', mult: m };
    var U2 = U.concat([u]).sort(function (a, b) { return a - b; });
    return { surf: changeBasis(S, dir, p, U2) };
  }

  /* ── knot vectors typed by the user, knot removal ───────────── */
  function mults(U) {     // [[value, multiplicity], ...]
    var out = [];
    U.forEach(function (x) { var l = out[out.length - 1]; if (l && Math.abs(x - l[0]) < 1e-12) l[1]++; else out.push([x, 1]); });
    return out;
  }
  // checks an open knot vector of degree p: null when valid, else { error, ... }
  function checkKnots(p, U) {
    if (U.some(function (x) { return !isFinite(x); })) return { error: 'num' };
    for (var i = 1; i < U.length; i++) if (U[i] < U[i - 1]) return { error: 'order' };
    if (U.length < 2 * (p + 1)) return { error: 'short', need: 2 * (p + 1) };
    var m = mults(U);
    if (m.length < 2 || m[0][1] !== p + 1 || m[m.length - 1][1] !== p + 1) return { error: 'ends', need: p + 1 };
    for (var k = 1; k < m.length - 1; k++) if (m[k][1] > p) return { error: 'mult', v: m[k][0], m: m[k][1], p: p };
    return null;
  }
  // does the space (p, U2) contain (p, U)? (every knot of U kept, with at least its multiplicity)
  function contains(U, U2) {
    var m2 = mults(U2);
    return mults(U).every(function (a) { return m2.some(function (b) { return Math.abs(a[0] - b[0]) < 1e-12 && b[1] >= a[1]; }); });
  }
  // least-squares (discrete L2) projection of homogeneous curves onto (p2, U2), with the end control points kept,
  // so the corners of the patch stay where they are. Samples: 6 Gauss points on every piece between the knots of both vectors.
  function project(rows, p, U, p2, U2) {
    var n2 = U2.length - p2 - 1, br = distinct(U.concat(U2)).sort(function (a, b) { return a - b; }), g = GL[6], X = [], Wt = [];
    for (var s = 0; s < br.length - 1; s++) { var h = (br[s + 1] - br[s]) / 2; for (var k = 0; k < 6; k++) { X.push(br[s] + h * (1 + g.p[k])); Wt.push(h * g.w[k]); } }
    var A = X.map(function (x) { return basis1(p2, U2, x, 1); }), B = X.map(function (x) { return basis1(p, U, x, 1); });
    var ni = n2 - 2, M = new Float64Array(ni * ni), piv = new Int32Array(ni), r, a, b;
    for (r = 0; r < X.length; r++) for (a = 0; a < ni; a++) { var va = A[r][a + 1] * Wt[r]; if (!va) continue; for (b = 0; b < ni; b++) M[a * ni + b] += va * A[r][b + 1]; }
    if (ni > 0 && !NB.luFactor(M, ni, piv)) throw new Error('projection matrix singular');
    return rows.map(function (row) {
      var out = [], c, k2, n = row.length;
      for (c = 0; c < n2; c++) out.push([0, 0, 0]);
      for (k2 = 0; k2 < 3; k2++) {
        var c0 = row[0][k2], c1 = row[n - 1][k2], rhs = new Float64Array(ni);
        for (r = 0; r < X.length; r++) {
          var f = 0; for (c = 0; c < n; c++) f += B[r][c] * row[c][k2];
          f -= A[r][0] * c0 + A[r][n2 - 1] * c1;
          for (a = 0; a < ni; a++) rhs[a] += Wt[r] * A[r][a + 1] * f;
        }
        if (ni > 0) NB.luSolve(M, ni, piv, rhs);
        out[0][k2] = c0; out[n2 - 1][k2] = c1; for (a = 0; a < ni; a++) out[a + 1][k2] = rhs[a];
      }
      return out;
    });
  }
  function projectSurf(S, dir, p2, U2) {
    var hom = function (c) { return [c[0] * c[2], c[1] * c[2], c[2]]; }, i, j, rows = [], T = clone(S), R, bad = false;
    if (dir === 'u') {
      for (j = 0; j < S.nv; j++) { var r1 = []; for (i = 0; i < S.nu; i++) r1.push(hom(S.P[i * S.nv + j])); rows.push(r1); }
      R = project(rows, S.p, S.U, p2, U2); var nu2 = U2.length - p2 - 1;
      T.p = p2; T.U = U2.slice(); T.nu = nu2; T.P = new Array(nu2 * S.nv);
      for (j = 0; j < S.nv; j++) for (i = 0; i < nu2; i++) { var h = R[j][i]; if (!(h[2] > 0)) bad = true; T.P[i * S.nv + j] = [h[0] / h[2], h[1] / h[2], h[2]]; }
    } else {
      for (i = 0; i < S.nu; i++) { var r2 = []; for (j = 0; j < S.nv; j++) r2.push(hom(S.P[i * S.nv + j])); rows.push(r2); }
      R = project(rows, S.q, S.V, p2, U2); var nv2 = U2.length - p2 - 1;
      T.q = p2; T.V = U2.slice(); T.nv = nv2; T.P = new Array(S.nu * nv2);
      for (i = 0; i < S.nu; i++) for (j = 0; j < nv2; j++) { var h2 = R[i][j]; if (!(h2[2] > 0)) bad = true; T.P[i * nv2 + j] = [h2[0] / h2[2], h2[1] / h2[2], h2[2]]; }
    }
    if (bad) return null;
    clean(T);
    return T;
  }
  // largest distance between two patches over a 25 × 25 parameter grid, and the size (bounding-box diagonal) of A
  function deviation(A, B) {
    var o1 = new Float64Array(6), o2 = new Float64Array(6), d = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, n = 24;
    var ua = A.U[0], ub = A.U[A.U.length - 1], va = A.V[0], vb = A.V[A.V.length - 1];
    for (var i = 0; i <= n; i++) for (var j = 0; j <= n; j++) {
      var u = ua + (ub - ua) * i / n, v = va + (vb - va) * j / n, su = i === n ? -1 : 1, sv = j === n ? -1 : 1;
      evalS(A, u, v, o1, true, su, sv); evalS(B, u, v, o2, true, su, sv);
      d = Math.max(d, Math.hypot(o1[0] - o2[0], o1[1] - o2[1]));
      x0 = Math.min(x0, o1[0]); x1 = Math.max(x1, o1[0]); y0 = Math.min(y0, o1[1]); y1 = Math.max(y1, o1[1]);
    }
    var size = Math.hypot(x1 - x0, y1 - y0) || 1;
    return { abs: d, rel: d / size, exact: d <= 1e-10 * size };
  }
  // replace the knot vector of one direction (same degree, same end values).
  // · the new vector contains the old one → exact knot insertion, the shape is unchanged
  // · same number of knots → the control points are kept and the knots move: the shape changes
  // · otherwise → least-squares projection of the current shape onto the new space (exact if the shape fits it)
  function setKnots(S, dir, U2) {
    var U = knots(S, dir), p = deg(S, dir), e = checkKnots(p, U2);
    if (e) return e;
    if (Math.abs(U2[0] - U[0]) > 1e-12 || Math.abs(U2[U2.length - 1] - U[U.length - 1]) > 1e-12) return { error: 'range', a: U[0], b: U[U.length - 1] };
    if (U2.length === U.length && U2.every(function (x, k) { return Math.abs(x - U[k]) < 1e-12; })) return { error: 'same' };
    var T, mode;
    if (contains(U, U2)) { T = changeBasis(S, dir, p, U2); mode = 'insert'; }
    else if (U2.length === U.length) { T = clone(S); if (dir === 'u') T.U = U2.slice(); else T.V = U2.slice(); mode = 'move'; }
    else { T = projectSurf(S, dir, p, U2); mode = 'project'; if (!T) return { error: 'weights' }; }
    var dv = deviation(S, T);
    return { surf: T, mode: mode, dev: dv };
  }
  // remove one occurrence of the interior knot nearest u (within 1e-6); exact when the shape allows it, else least squares
  function removeKnot(S, dir, u) {
    var U = knots(S, dir), p = deg(S, dir), k = -1, best = 1e-6;
    for (var i = p + 1; i < U.length - p - 1; i++) { var d = Math.abs(U[i] - u); if (d <= best) { best = d; k = i; } }
    if (k < 0) return { error: 'nf' };
    var U2 = U.slice(0, k).concat(U.slice(k + 1)), T = projectSurf(S, dir, p, U2);
    if (!T) return { error: 'weights' };
    return { surf: T, v: U[k], dev: deviation(S, T) };
  }

  /* ── text format RZNURBS 1 ───────────────────────────────────── */
  function n2s(x) { if (Math.abs(x) < 1e-13) return '0'; var s = (+x.toPrecision(15)).toString(); return s === '-0' ? '0' : s; }
  function toText(S, meta) {
    meta = meta || {};
    var L = [], i, j;
    L.push('# rz-tools NURBS patch, format RZNURBS 1 (one tensor-product patch in 2D)');
    if (meta.source) L.push('# ' + meta.source);
    L.push('# Lines: keyword, then numbers separated by spaces, tabs or commas. Text after # is a comment.');
    L.push('# Control points: one row "i j x y w", i = 0 … n_xi − 1 along xi, j = 0 … n_eta − 1 along eta, w > 0.');
    L.push('RZNURBS 1');
    L.push('NAME ' + String(meta.name || 'patch').replace(/[\r\n#]/g, ' ').trim());
    L.push('DEGREE ' + S.p + ' ' + S.q + '            # p (along xi)  q (along eta)');
    L.push('KNOTS_XI ' + S.U.map(n2s).join(' ') + '    # ' + S.U.length + ' = n_xi + p + 1 values, open (end values repeated p + 1 times)');
    L.push('KNOTS_ETA ' + S.V.map(n2s).join(' ') + '    # ' + S.V.length + ' = n_eta + q + 1 values');
    L.push('CONTROL_POINTS ' + S.nu + ' ' + S.nv + '    # n_xi n_eta, then n_xi x n_eta rows: i j x y w');
    for (i = 0; i < S.nu; i++) for (j = 0; j < S.nv; j++) { var c = S.P[i * S.nv + j]; L.push(i + ' ' + j + ' ' + n2s(c[0]) + ' ' + n2s(c[1]) + ' ' + n2s(c[2])); }
    L.push('END');
    if (meta.extra) meta.extra.forEach(function (x) { L.push('# ' + x); });
    return L.join('\n') + '\n';
  }
  // returns { surf, name } or { error, line, ... }. Rows of 4 or 5 numbers are "i j x y [w]"; rows of 2 or 3 numbers
  // are "x y [w]" in order, with i (along xi) running fastest.
  function parseText(txt, opt) {
    opt = opt || {};
    var maxN = opt.maxN || 60, maxDeg = opt.maxDeg || 6;
    var lines = String(txt).replace(/^﻿/, '').split(/\r?\n/), p = null, q = null, U = null, V = null, nu = null, nv = null, name = '', cp = null, seq = 0, inCP = false;
    function nums(s) { return s.split(/[\s,;]+/).filter(function (x) { return x.length; }).map(Number); }
    for (var ln = 0; ln < lines.length; ln++) {
      var raw = lines[ln].replace(/#.*$/, '').trim(); if (!raw) continue;
      var m = /^([A-Za-z_]+)\s*(.*)$/.exec(raw);
      if (m) {
        var key = m[1].toUpperCase(), rest = m[2];
        inCP = false;
        if (key === 'RZNURBS') continue;
        if (key === 'END') break;
        if (key === 'NAME') { name = rest.trim(); continue; }
        var v = nums(rest);
        if (v.some(function (x) { return !isFinite(x); })) return { error: 'num', line: ln + 1 };
        if (key === 'DEGREE') { if (v.length !== 2 || v.some(function (x) { return x !== Math.round(x) || x < 1 || x > maxDeg; })) return { error: 'degree', line: ln + 1, max: maxDeg }; p = v[0]; q = v[1]; }
        else if (key === 'KNOTS_XI' || key === 'KNOTS_U') U = v;
        else if (key === 'KNOTS_ETA' || key === 'KNOTS_V') V = v;
        else if (key === 'CONTROL_POINTS' || key === 'CP') {
          if (v.length !== 2 || v.some(function (x) { return x !== Math.round(x) || x < 2 || x > maxN; })) return { error: 'ncp', line: ln + 1, max: maxN };
          nu = v[0]; nv = v[1]; cp = new Array(nu * nv); seq = 0; inCP = true;
        } else return { error: 'key', line: ln + 1, key: m[1] };
        continue;
      }
      if (!cp) return { error: 'row', line: ln + 1 };
      var r = nums(raw);
      if (r.some(function (x) { return !isFinite(x); })) return { error: 'num', line: ln + 1 };
      var i, j, x, y, w;
      if (r.length === 4 || r.length === 5) { i = r[0]; j = r[1]; x = r[2]; y = r[3]; w = r.length === 5 ? r[4] : 1; }
      else if (r.length === 2 || r.length === 3) { i = seq % nu; j = Math.floor(seq / nu); x = r[0]; y = r[1]; w = r.length === 3 ? r[2] : 1; seq++; }
      else return { error: 'row', line: ln + 1 };
      if (i !== Math.round(i) || j !== Math.round(j) || i < 0 || j < 0 || i >= nu || j >= nv) return { error: 'index', line: ln + 1 };
      if (!(w > 0)) return { error: 'weight', line: ln + 1 };
      if (cp[i * nv + j]) return { error: 'dup', line: ln + 1, i: i, j: j };
      cp[i * nv + j] = [x, y, w];
    }
    if (p == null) return { error: 'missing', what: 'DEGREE' };
    if (!U) return { error: 'missing', what: 'KNOTS_XI' };
    if (!V) return { error: 'missing', what: 'KNOTS_ETA' };
    if (!cp) return { error: 'missing', what: 'CONTROL_POINTS' };
    var e1 = checkKnots(p, U); if (e1) { e1.dir = 'ξ'; return e1; }
    var e2 = checkKnots(q, V); if (e2) { e2.dir = 'η'; return e2; }
    if (U.length - p - 1 !== nu) return { error: 'count', dir: 'ξ', n: nu, k: U.length, p: p };
    if (V.length - q - 1 !== nv) return { error: 'count', dir: 'η', n: nv, k: V.length, p: q };
    for (var k = 0; k < cp.length; k++) if (!cp[k]) return { error: 'missingcp', i: Math.floor(k / nv), j: k % nv };
    return { surf: make(p, q, U, V, cp), name: name };
  }

  /* ── geometry measures ──────────────────────────────────────── */
  // boundary edges in parameter terms: 's0' ξ = 0, 's1' ξ = 1, 't0' η = 0, 't1' η = 1; f(t) → [u, v], t ∈ [0, 1]
  var EDGES = {
    t0: function (t) { return [t, 0]; }, s1: function (t) { return [1, t]; },
    t1: function (t) { return [1 - t, 1]; }, s0: function (t) { return [0, 1 - t]; }
  };
  function edgeUV(S, e, t) { var a = EDGES[e](t), U = S.U, V = S.V; return [U[0] + a[0] * (U[U.length - 1] - U[0]), V[0] + a[1] * (V[V.length - 1] - V[0])]; }
  // breakpoints of the boundary in t for an edge (knots along it), so each piece is smooth
  function edgeBreaks(S, e) {
    var along = (e === 't0' || e === 't1') ? distinct(S.U) : distinct(S.V), rev = (e === 't1' || e === 's0');
    var lo = along[0], hi = along[along.length - 1], out = along.map(function (k) { return (k - lo) / (hi - lo); });
    if (rev) out = out.map(function (t) { return 1 - t; }).reverse();
    return out;
  }
  // signed area by Green's theorem, A = ½ ∮ (x dy − y dx), on the counter-clockwise loop t0 → s1 → t1 → s0.
  // fn(e, t) → [x, y, dx/dt, dy/dt]; each smooth piece gets 8 sub-intervals × 6 Gauss points.
  function greenArea(fn, breaks) {
    var g = GL[6], A = 0;
    ['t0', 's1', 't1', 's0'].forEach(function (e) {
      var br = breaks(e);
      for (var s = 0; s < br.length - 1; s++) for (var k = 0; k < 8; k++) {
        var a = br[s] + (br[s + 1] - br[s]) * k / 8, b = br[s] + (br[s + 1] - br[s]) * (k + 1) / 8, h = (b - a) / 2;
        for (var gp = 0; gp < g.p.length; gp++) { var r = fn(e, a + h * (1 + g.p[gp])); A += 0.5 * (r[0] * r[3] - r[1] * r[2]) * h * g.w[gp]; }
      }
    });
    return A;
  }
  function edgeFnNurbs(S, rational) {
    var o = new Float64Array(6), U = S.U, V = S.V, du = U[U.length - 1] - U[0], dv = V[V.length - 1] - V[0];
    return function (e, t) {
      var uv = edgeUV(S, e, t), side = 0;
      evalS(S, uv[0], uv[1], o, rational, uv[0] >= U[U.length - 1] ? -1 : 1, uv[1] >= V[V.length - 1] ? -1 : 1);
      var dx, dy;
      if (e === 't0') { dx = o[2] * du; dy = o[3] * du; } else if (e === 's1') { dx = o[4] * dv; dy = o[5] * dv; }
      else if (e === 't1') { dx = -o[2] * du; dy = -o[3] * du; } else { dx = -o[4] * dv; dy = -o[5] * dv; }
      return [o[0], o[1], dx, dy, side];
    };
  }
  function area(S, rational) { return greenArea(edgeFnNurbs(S, rational), function (e) { return edgeBreaks(S, e); }); }
  // det J on an (n+1)² grid of every knot span (corners included, with the side hints of each span)
  function jacRange(S, rational, n) {
    var du = distinct(S.U), dv = distinct(S.V), o = new Float64Array(6), mn = Infinity, mx = -Infinity, at = null;
    n = n || 8;
    for (var a = 0; a < du.length - 1; a++) for (var b = 0; b < dv.length - 1; b++)
      for (var i = 0; i <= n; i++) for (var j = 0; j <= n; j++) {
        var u = du[a] + (du[a + 1] - du[a]) * i / n, v = dv[b] + (dv[b + 1] - dv[b]) * j / n;
        evalS(S, u, v, o, rational, i === n ? -1 : 1, j === n ? -1 : 1);
        var d = o[2] * o[5] - o[4] * o[3];
        if (d < mn) { mn = d; at = [u, v]; } if (d > mx) mx = d;
      }
    return { min: mn, max: mx, at: at };
  }
  // max |dist(p, c) − R| / R along circular edge pieces: arcs = [{ e, t0, t1, c: [x, y], R }]
  function arcError(pointAt, arcs, n) {
    var worst = 0; n = n || 400;
    arcs.forEach(function (A) {
      for (var k = 0; k <= n; k++) { var t = A.t0 + (A.t1 - A.t0) * k / n, p = pointAt(A.e, t); worst = Math.max(worst, Math.abs(Math.hypot(p[0] - A.c[0], p[1] - A.c[1]) - A.R) / A.R); }
    });
    return worst;
  }
  function nurbsPointAt(S, rational) { var f = edgeFnNurbs(S, rational); return function (e, t) { return f(e, t); }; }

  /* ── Lagrange finite element mesh on the NURBS geometry ────── */
  // m elements per knot span in each direction, order 1 (Q4) or 2 (Q9). Nodes are points of the exact (rational) geometry.
  function feMesh(S, m, order) {
    var du = distinct(S.U), dv = distinct(S.V), us = [], vs = [], k, s, o = new Float64Array(6);
    function sub(d, out) { for (s = 0; s < d.length - 1; s++) for (k = 0; k < m * order; k++) out.push(d[s] + (d[s + 1] - d[s]) * k / (m * order)); out.push(d[d.length - 1]); }
    sub(du, us); sub(dv, vs);
    var I = us.length, J = vs.length, X = new Float64Array(I * J), Y = new Float64Array(I * J), i, j;
    for (i = 0; i < I; i++) for (j = 0; j < J; j++) {
      // side hints keep nodes on a C⁰ knot line on the left span's limit; both limits agree for a continuous map
      evalS(S, us[i], vs[j], o, true, i === I - 1 ? -1 : 1, j === J - 1 ? -1 : 1); X[i * J + j] = o[0]; Y[i * J + j] = o[1];
    }
    var ne = [(I - 1) / order, (J - 1) / order];
    return { order: order, m: m, us: us, vs: vs, I: I, J: J, X: X, Y: Y, ne: ne, nel: ne[0] * ne[1], nn: I * J };
  }
  function lag1(order, s, N, D) {      // 1D Lagrange on [−1, 1]
    if (order === 1) { N[0] = (1 - s) / 2; N[1] = (1 + s) / 2; D[0] = -0.5; D[1] = 0.5; }
    else { N[0] = s * (s - 1) / 2; N[1] = 1 - s * s; N[2] = s * (s + 1) / 2; D[0] = s - 0.5; D[1] = -2 * s; D[2] = s + 0.5; }
  }
  var LA = new Float64Array(3), LB = new Float64Array(3), LDA = new Float64Array(3), LDB = new Float64Array(3);
  // map of element (ei, ej) at local (s, t) ∈ [−1, 1]²: out = [x, y, x_s, y_s, x_t, y_t]
  function feEval(M, ei, ej, s, t, out) {
    var o = M.order, i0 = ei * o, j0 = ej * o, a, b, x = 0, y = 0, xs = 0, ys = 0, xt = 0, yt = 0;
    lag1(o, s, LA, LDA); lag1(o, t, LB, LDB);
    for (a = 0; a <= o; a++) for (b = 0; b <= o; b++) {
      var k = (i0 + a) * M.J + j0 + b, X = M.X[k], Y = M.Y[k];
      x += LA[a] * LB[b] * X; y += LA[a] * LB[b] * Y; xs += LDA[a] * LB[b] * X; ys += LDA[a] * LB[b] * Y; xt += LA[a] * LDB[b] * X; yt += LA[a] * LDB[b] * Y;
    }
    out = out || new Float64Array(6);
    out[0] = x; out[1] = y; out[2] = xs; out[3] = ys; out[4] = xt; out[5] = yt;
    return out;
  }
  // FE boundary as a function of the edge parameter t ∈ [0, 1] (same parametrization as the NURBS edges, piecewise)
  function fePointAt(M, S) {
    var o = new Float64Array(6), U = S.U, V = S.V;
    function locate(vals, x, ne) {     // element index and local coordinate for parameter x along node values
      var o2 = M.order, k;
      for (k = 0; k < ne; k++) { var a = vals[k * o2], b = vals[(k + 1) * o2]; if (x <= b + 1e-14 || k === ne - 1) return [k, -1 + 2 * (x - a) / (b - a), (b - a) / 2]; }
    }
    return function (e, t) {
      var uv = edgeUV(S, e, t), L1 = locate(M.us, uv[0], M.ne[0]), L2 = locate(M.vs, uv[1], M.ne[1]);
      feEval(M, L1[0], L2[0], Math.max(-1, Math.min(1, L1[1])), Math.max(-1, Math.min(1, L2[1])), o);
      var du = U[U.length - 1] - U[0], dv = V[V.length - 1] - V[0], dx, dy;
      // d/dt = (∂/∂s)(ds/du)(du/dt)
      if (e === 't0') { dx = o[2] / L1[2] * du; dy = o[3] / L1[2] * du; } else if (e === 's1') { dx = o[4] / L2[2] * dv; dy = o[5] / L2[2] * dv; }
      else if (e === 't1') { dx = -o[2] / L1[2] * du; dy = -o[3] / L1[2] * du; } else { dx = -o[4] / L2[2] * dv; dy = -o[5] / L2[2] * dv; }
      return [o[0], o[1], dx, dy];
    };
  }
  function feBreaks(M, S, e) {
    var vals = (e === 't0' || e === 't1') ? M.us : M.vs, o = M.order, out = [], lo = vals[0], hi = vals[vals.length - 1];
    for (var k = 0; k < vals.length; k += o) out.push((vals[k] - lo) / (hi - lo));
    if (e === 't1' || e === 's0') out = out.map(function (t) { return 1 - t; }).reverse();
    return out;
  }
  function feArea(M, S) { return greenArea(fePointAt(M, S), function (e) { return feBreaks(M, S, e); }); }
  function feJacRange(M, n) {
    var o = new Float64Array(6), mn = Infinity, mx = -Infinity; n = n || 4;
    for (var ei = 0; ei < M.ne[0]; ei++) for (var ej = 0; ej < M.ne[1]; ej++)
      for (var i = 0; i <= n; i++) for (var j = 0; j <= n; j++) {
        feEval(M, ei, ej, -1 + 2 * i / n, -1 + 2 * j / n, o);
        // det of ∂(x, y)/∂(ξ, η): divide by the parameter lengths of the element
        var hu = (M.us[(ei + 1) * M.order] - M.us[ei * M.order]) / 2, hv = (M.vs[(ej + 1) * M.order] - M.vs[ej * M.order]) / 2;
        var d = (o[2] * o[5] - o[4] * o[3]) / (hu * hv);
        if (d < mn) mn = d; if (d > mx) mx = d;
      }
    return { min: mn, max: mx };
  }

  /* ── meshfree node clouds ──────────────────────────────────── */
  // Nodes are the corner nodes of feMesh(S, m, 1): a lattice in the parameter space (index coordinates i, j),
  // placed on the exact geometry. Two ways to build supports:
  // · physical space (EFG-type): circle of radius d = α h_I in (x, y), h_I = longest distance to the grid neighbours;
  //   the boundary is then known only through the boundary nodes (the polygon through them)
  // · parameter space (N-RPIM / NDM type): circle of radius α in index units, not crossing C⁰ knot lines
  function boundaryLoop(M) {      // node indices around the boundary, t0 → s1 → t1 → s0 (closed, first not repeated)
    var I = M.I, J = M.J, out = [], i, j;
    for (i = 0; i < I - 1; i++) out.push(i * J);
    for (j = 0; j < J - 1; j++) out.push((I - 1) * J + j);
    for (i = I - 1; i > 0; i--) out.push(i * J + J - 1);
    for (j = J - 1; j > 0; j--) out.push(j);
    return out;
  }
  function inPoly(X, Y, loop, x, y) {    // even–odd rule (a seam traversed twice cancels)
    var c = false, n = loop.length;
    for (var k = 0, l = n - 1; k < n; l = k++) {
      var xi = X[loop[k]], yi = Y[loop[k]], xj = X[loop[l]], yj = Y[loop[l]];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function crosses(ax, ay, bx, by, cx, cy, dx, dy) {    // proper intersection of segments AB and CD
    function o(px, py, qx, qy, rx, ry) { return (qx - px) * (ry - py) - (qy - py) * (rx - px); }
    var d1 = o(cx, cy, dx, dy, ax, ay), d2 = o(cx, cy, dx, dy, bx, by), d3 = o(ax, ay, bx, by, cx, cy), d4 = o(ax, ay, bx, by, dx, dy);
    return d1 * d2 < 0 && d3 * d4 < 0;
  }
  function nodeSpacing(M, k) {
    var I = M.I, J = M.J, i = Math.floor(k / J), j = k % J, h = 0;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (s) {
      var a = i + s[0], b = j + s[1]; if (a < 0 || b < 0 || a >= I || b >= J) return;
      var n = a * J + b; h = Math.max(h, Math.hypot(M.X[n] - M.X[k], M.Y[n] - M.Y[k]));
    });
    return h;
  }
  // { d, inside: [node], across: [node] }: across = inside the circle but not reachable in a straight line through the domain
  // boundary edges of the loop that are real boundary: an edge met twice in opposite directions is a seam (closed patch)
  function realEdges(M, loop) {
    var n = loop.length, E = [], tol = 1e-10;
    function same(a, b) { return Math.abs(M.X[a] - M.X[b]) < tol && Math.abs(M.Y[a] - M.Y[b]) < tol; }
    for (var e = 0; e < n; e++) E.push([loop[e], loop[(e + 1) % n]]);
    return E.filter(function (ed) {
      if (same(ed[0], ed[1])) return false;
      return !E.some(function (o) { return o !== ed && same(o[0], ed[1]) && same(o[1], ed[0]); });
    });
  }
  function nearEdge(M, E, x, y, tol) {
    return E.some(function (ed) {
      var ax = M.X[ed[0]], ay = M.Y[ed[0]], bx = M.X[ed[1]], by = M.Y[ed[1]], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      var t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
      return Math.hypot(ax + t * dx - x, ay + t * dy - y) < tol;
    });
  }
  // { d, inside: [node], across: [node] }: across = inside the circle but not reachable in a straight line through the domain
  function supportPhys(M, k, alpha, loop, edges) {
    loop = loop || boundaryLoop(M); edges = edges || realEdges(M, loop);
    var d = alpha * nodeSpacing(M, k), x0 = M.X[k], y0 = M.Y[k], inside = [], across = [], tol = 1e-9 * d;
    for (var m = 0; m < M.nn; m++) {
      if (m === k) { inside.push(m); continue; }
      var x1 = M.X[m], y1 = M.Y[m];
      if (Math.hypot(x1 - x0, y1 - y0) >= d) continue;
      inside.push(m);
      var bad = false;
      for (var e = 0; e < edges.length && !bad; e++) {
        var a = edges[e][0], b = edges[e][1];
        if (crosses(x0, y0, x1, y1, M.X[a], M.Y[a], M.X[b], M.Y[b])) bad = true;
      }
      for (var s2 = 1; s2 <= 3 && !bad; s2++) {
        var tt = s2 / 4, px = x0 + tt * (x1 - x0), py = y0 + tt * (y1 - y0);
        if (!inPoly(M.X, M.Y, loop, px, py) && !nearEdge(M, edges, px, py, tol)) bad = true;
      }
      if (bad) across.push(m);
    }
    return { d: d, inside: inside, across: across };
  }
  // C⁰ knot lines in node-index units along one direction
  function c0Index(M, S, dir) {
    var p = dir === 'u' ? S.p : S.q, vals = dir === 'u' ? M.us : M.vs, out = [];
    knotInfo(p, dir === 'u' ? S.U : S.V).forEach(function (k) {
      if (k.cont > 0) return;
      for (var i = 0; i < vals.length; i++) if (Math.abs(vals[i] - k.v) < 1e-12) out.push(i);
    });
    return out;
  }
  function segOf(c0, a, n) { var lo = 0, hi = n; c0.forEach(function (c) { if (c <= a && c > lo) lo = c; if (c >= a && c < hi) hi = c; }); return [lo, hi]; }
  // parameter-space support: nodes within alpha (index units) of node k, in the same C⁰-bounded segment
  function supportParam(M, S, k, alpha) {
    var J = M.J, i0 = Math.floor(k / J), j0 = k % J, cu = c0Index(M, S, 'u'), cv = c0Index(M, S, 'v'), inside = [];
    // a node on a C⁰ line takes the segment on its upper side (as the N-RPIM and NDM codes do for points on the line)
    var su = segOf(cu.filter(function (c) { return c !== i0; }).concat(cu.indexOf(i0) >= 0 ? [i0] : []), i0 + 1e-9, M.I - 1);
    var sv = segOf(cv.filter(function (c) { return c !== j0; }).concat(cv.indexOf(j0) >= 0 ? [j0] : []), j0 + 1e-9, J - 1);
    for (var i = Math.max(su[0], Math.ceil(i0 - alpha)); i <= Math.min(su[1], Math.floor(i0 + alpha)); i++)
      for (var j = Math.max(sv[0], Math.ceil(j0 - alpha)); j <= Math.min(sv[1], Math.floor(j0 + alpha)); j++)
        if (Math.hypot(i - i0, j - j0) < alpha) inside.push(i * J + j);
    return { d: alpha, inside: inside, across: [], seg: [su, sv] };
  }
  // 1D MLS shape functions on nodes 0 … n−1 (unit spacing) at index a: quadratic basis, weight exp(−(r/(c d))²) inside d,
  // as in RZNURBS.Approx; c0 = node indices where supports stop. Returns an array (NaN where the moment matrix is singular).
  function mlsLine(n, d, a, c0, c) {
    c = c || 0.3;
    var sg = segOf(c0 || [], a, n - 1), out = new Float64Array(n), A = [0, 0, 0, 0, 0, 0], ks = [], w = [], k;
    for (k = Math.max(sg[0], Math.ceil(a - d)); k <= Math.min(sg[1], Math.floor(a + d)); k++) {
      var r = Math.abs(k - a); if (r >= d) continue;
      var wk = Math.exp(-Math.pow(r / (c * d), 2)), s = k - a; ks.push(k); w.push(wk);
      A[0] += wk; A[1] += wk * s; A[2] += wk * s * s; A[3] += wk * s * s; A[4] += wk * s * s * s; A[5] += wk * s * s * s * s;
    }
    if (ks.length < 3) { out.fill(NaN); return out; }
    // symmetric 3×3 [[A0, A1, A2], [A1, A3, A4], [A2, A4, A5]]; first row of its inverse
    var a00 = A[0], a01 = A[1], a02 = A[2], a11 = A[3], a12 = A[4], a22 = A[5];
    var c00 = a11 * a22 - a12 * a12, c01 = -(a01 * a22 - a12 * a02), c02 = a01 * a12 - a11 * a02, det = a00 * c00 + a01 * c01 + a02 * c02;
    if (!(Math.abs(det) > 1e-14 * Math.pow(a00, 3))) { out.fill(NaN); return out; }
    ks.forEach(function (kk, m) { var s = kk - a; out[kk] = w[m] * (c00 + c01 * s + c02 * s * s) / det; });
    return out;
  }

  /* ── shape library ──────────────────────────────────────────── */
  // Each entry: surf, area (exact, or null), arcs (circular edge pieces for the radius check),
  // grp (menu group) and src (where the geometry comes from).
  function quarterArc(r, cx, cy, a0) {      // three control points of a 90° arc starting at angle a0 (counter-clockwise)
    var c = Math.cos(a0), s = Math.sin(a0), c2 = Math.cos(a0 + Math.PI / 2), s2 = Math.sin(a0 + Math.PI / 2);
    return [[cx + r * c, cy + r * s, 1], [cx + r * (c + c2), cy + r * (s + s2), H2], [cx + r * c2, cy + r * s2, 1]];
  }
  var SHAPES = {
    square: function () {
      var cp = []; for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) cp.push([i / 2, j / 2, 1]);
      return { surf: make(2, 2, [0, 0, 0, 1, 1, 1], [0, 0, 0, 1, 1, 1], cp), area: 1, arcs: [] };
    },
    free: function () {
      var cp = []; for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) cp.push([i / 3, j / 3, 1]);
      return { surf: make(3, 3, [0, 0, 0, 0, 1, 1, 1, 1], [0, 0, 0, 0, 1, 1, 1, 1], cp), area: 1, arcs: [] };
    },
    lshape: function () {
      // ξ runs around the L (C⁰ at the re-entrant corner), η across the arm; linear in both directions
      var cp = [[0, 2], [1, 2], [0, 0], [1, 1], [2, 0], [2, 1]];
      return { surf: make(1, 1, [0, 0, 0.5, 1, 1], [0, 0, 1, 1], cp), area: 3, arcs: [] };
    },
    disc: function () {
      // the whole disc r = 1 as one quadratic patch; each edge is a 90° arc
      var cp = [
        [-H2, -H2, 1], [-S2, 0, H2], [-H2, H2, 1],
        [0, -S2, H2], [0, 0, 1], [0, S2, H2],
        [H2, -H2, 1], [S2, 0, H2], [H2, H2, 1]];
      var arcs = ['t0', 's1', 't1', 's0'].map(function (e) { return { e: e, t0: 0, t1: 1, c: [0, 0], R: 1 }; });
      return { surf: make(2, 2, [0, 0, 0, 1, 1, 1], [0, 0, 0, 1, 1, 1], cp), area: Math.PI, arcs: arcs };
    },
    annMin: function () {
      // quarter annulus, ri = 0.3, ro = 0.6: ξ radial (linear, 2 control points), η angular (one quadratic span)
      var a = quarterArc(0.3, 0, 0, 0), b = quarterArc(0.6, 0, 0, 0);
      return { surf: make(1, 2, [0, 0, 1, 1], [0, 0, 0, 1, 1, 1], a.concat(b)), area: Math.PI * (0.36 - 0.09) / 4,
               arcs: [{ e: 's0', t0: 0, t1: 1, c: [0, 0], R: 0.3 }, { e: 's1', t0: 0, t1: 1, c: [0, 0], R: 0.6 }] };
    },
    annPaper: function () {
      return { surf: fromPatch(NB.GEOM.annulus(0.3, 0.6)), area: Math.PI * (0.36 - 0.09) / 4,
               arcs: [{ e: 's0', t0: 0, t1: 1, c: [0, 0], R: 0.3 }, { e: 's1', t0: 0, t1: 1, c: [0, 0], R: 0.6 }] };
    },
    arch: function () {
      // semicircular arch, ri = 1, ro = 1.3: ξ around (two quadratic spans, knot 0.5 repeated), η through the thickness
      var cp = [], ri = 1, ro = 1.3;
      var arcI = quarterArc(ri, 0, 0, 0).concat(quarterArc(ri, 0, 0, Math.PI / 2).slice(1));
      var arcO = quarterArc(ro, 0, 0, 0).concat(quarterArc(ro, 0, 0, Math.PI / 2).slice(1));
      // ξ runs clockwise, from θ = 180° to 0°, so that det J > 0 with η pointing outwards
      for (var i = 4; i >= 0; i--) cp.push(arcI[i], arcO[i]);
      return { surf: make(2, 1, [0, 0, 0, 0.5, 0.5, 1, 1, 1], [0, 0, 1, 1], cp), area: Math.PI * (ro * ro - ri * ri) / 2,
               arcs: [{ e: 't0', t0: 0, t1: 1, c: [0, 0], R: ri }, { e: 't1', t0: 0, t1: 1, c: [0, 0], R: ro }] };
    },
    plate: function () {
      return { surf: fromPatch(NB.GEOM.plateHole(1, 4)), area: 16 - Math.PI / 4, arcs: [{ e: 's0', t0: 0, t1: 1, c: [0, 0], R: 1 }] };
    },
    plateC1: function () {
      // Hughes et al. (2005): η angular in two C¹ spans, the outer corner (b, b) doubled, so det J = 0 there
      var a = 1, b = 4, WQ = (1 + H2) / 2, t = S2 - 1;
      var hole = [[a, 0, 1], [a, a * t, WQ], [a * t, a, WQ], [0, a, 1]], out = [[b, 0, 1], [b, b, 1], [b, b, 1], [0, b, 1]];
      var mid = hole.map(function (h, k) { return [(h[0] + out[k][0]) / 2, (h[1] + out[k][1]) / 2, (h[2] + out[k][2]) / 2]; });
      return { surf: make(2, 2, [0, 0, 0, 1, 1, 1], [0, 0, 0, 0.5, 1, 1, 1], hole.concat(mid, out)), area: 16 - Math.PI / 4,
               arcs: [{ e: 's0', t0: 0, t1: 1, c: [0, 0], R: 1 }] };
    },
    blade: function () { return { surf: fromPatch(NB.GEOM.fanBlade()), area: null, arcs: [] }; },
    cell: function () {
      var s = 0.8, d = 1, r = 0.3;
      return { surf: fromPatch(NB.GEOM.unitCell(s, d, r)), area: s * d - Math.PI * r * r,
               arcs: [{ e: 's0', t0: 0.2, t1: 0.8, c: [0, d / 2], R: r }, { e: 's1', t0: 0.2, t1: 0.8, c: [s, d / 2], R: r }] };
    },
    cellRing: function () {
      // the same cellular beam cut around one opening: an s × d cell centred on a hole of radius r. ξ runs once around
      // (eight quadratic 45° spans, every knot doubled, so the four corners of the rectangle are C⁰ points; ξ = 0 and
      // ξ = 1 meet in a seam), η from the hole to the outer rectangle.
      var s = 0.8, d = 1, r = 0.3, A = s / 2, B = d / 2, c8 = Math.cos(Math.PI / 8), t8 = Math.tan(Math.PI / 8);
      var hole = [[r, 0, 1], [r, r * t8, c8], [r * H2, r * H2, 1], [r * t8, r, c8], [0, r, 1]];
      var out = [[A, 0, 1], [A, B / 2, 1], [A, B, 1], [A / 2, B, 1], [0, B, 1]];
      function ring(Q) {
        var q2 = Q.map(function (c) { return [-c[0], c[1], c[2]]; }).reverse(), q3 = Q.map(function (c) { return [-c[0], -c[1], c[2]]; }),
            q4 = Q.map(function (c) { return [c[0], -c[1], c[2]]; }).reverse();
        return Q.concat(q2.slice(1), q3.slice(1), q4.slice(1)).reverse();     // clockwise, so det J > 0 with η outwards
      }
      var H = ring(hole), O = ring(out), cp = [], U = [0, 0, 0];
      for (var k = 1; k < 8; k++) U.push(k / 8, k / 8);
      U.push(1, 1, 1);
      for (var i = 0; i < H.length; i++) cp.push(H[i], [(H[i][0] + O[i][0]) / 2, (H[i][1] + O[i][1]) / 2, 1], O[i]);
      return { surf: make(2, 2, U, [0, 0, 0, 1, 1, 1], cp), area: s * d - Math.PI * r * r, arcs: [{ e: 't0', t0: 0, t1: 1, c: [0, 0], R: r }] };
    }
  };
  // menu: group → keys (labels live in the UI)
  var MENU = [['gBasic', ['square', 'free', 'lshape']], ['gCirc', ['disc', 'annMin', 'arch', 'plateC1']], ['gPaper', ['annPaper', 'plate', 'blade', 'cell', 'cellRing']]];
  function shape(key) { var s = SHAPES[key](); s.key = key; return s; }

  root.RZGEO = {
    make: make, clone: clone, evalS: evalS, basisOf: basisOf, basisSum: basisSum, basis1: basis1, greville: greville, knotInfo: knotInfo,
    span: span, changeBasis: changeBasis, hRefine: hRefine, pElevate: pElevate, insertKnot: insertKnot,
    boundaryLoop: boundaryLoop, realEdges: realEdges, inPoly: inPoly, supportPhys: supportPhys, supportParam: supportParam, c0Index: c0Index, mlsLine: mlsLine, nodeSpacing: nodeSpacing,
    checkKnots: checkKnots, setKnots: setKnots, removeKnot: removeKnot, deviation: deviation, toText: toText, parseText: parseText,
    area: area, jacRange: jacRange, arcError: arcError, nurbsPointAt: nurbsPointAt, edgeUV: edgeUV,
    feMesh: feMesh, feEval: feEval, fePointAt: fePointAt, feArea: feArea, feJacRange: feJacRange, lag1: lag1,
    SHAPES: SHAPES, MENU: MENU, shape: shape, distinct: distinct
  };
})(typeof window !== 'undefined' ? window : globalThis);
