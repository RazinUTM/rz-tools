/* ═══════════════════════════════════════════════════════════════
   Interpolation Functions Explorer — core (window.RZINTERP)
   Shape functions of finite elements (Lagrange linear, quadratic and one
   global element; cubic Hermite), meshfree methods (PIM, RBF, RPIM, MLS as
   in EFG, RKPM, SPH) and B-spline / NURBS, each with its first and second
   derivatives, in 2D on a tensor grid and in 1D on a line.
   The 2D functions keep the names and the arithmetic of the author's
   Python codes SF_*.py (Meshless_Kemas, module 01, 2021-2026); test/interp
   compares them with those codes on stored inputs (npm test).
   One section per original file, in the author's style (header block,
   formula comment before its implementation).
   © 2026 Universiti Teknologi Malaysia - All Rights Reserved.
   ═══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  /* ── UT_LinAlg.js ────────────────────────────────────────────── */
  // Title: Small dense linear algebra for the Interpolation Functions Explorer
  // Attempt: to give the MATLAB operators A\B, B/A, rcond(A) to the JavaScript SF codes
  // Created on: 13/11/2026 by Claude (not yet double checked by Razin)
  // Last updated: 13/11/2026 by Claude
  // Double checked on: -
  //
  // A matrix is an array of rows; each row is a Float64Array.
  // MATLAB operators:  A\B -> ldiv(A,B)   B/A -> rdiv(B,A)   A*B -> mtimes(A,B)   A' -> transpose(A)

  var UT_LinAlg = (function () {

      function zeros(m, n) {
          var A = new Array(m);
          for (var i = 0; i < m; i++) A[i] = new Float64Array(n);
          return A;
      }

      function eye(n) {
          var A = zeros(n, n);
          for (var i = 0; i < n; i++) A[i][i] = 1;
          return A;
      }

      function transpose(A) {
          var m = A.length, n = A[0].length, T = zeros(n, m);
          for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) T[j][i] = A[i][j];
          return T;
      }

      function mtimes(A, B) { //A (m x k) * B (k x n)
          var m = A.length, k = B.length, n = B[0].length, C = zeros(m, n);
          for (var i = 0; i < m; i++) {
              var Ai = A[i], Ci = C[i];
              for (var l = 0; l < k; l++) {
                  var a = Ai[l];
                  if (a === 0) continue;
                  var Bl = B[l];
                  for (var j = 0; j < n; j++) Ci[j] += a * Bl[j];
              }
          }
          return C;
      }

      function mv(A, v) { //matrix * column vector
          var m = A.length, n = v.length, c = new Float64Array(m);
          for (var i = 0; i < m; i++) {
              var s = 0, Ai = A[i];
              for (var j = 0; j < n; j++) s += Ai[j] * v[j];
              c[i] = s;
          }
          return c;
      }

      function vm(v, A) { //row vector * matrix
          var k = A.length, n = A[0].length, c = new Float64Array(n);
          for (var l = 0; l < k; l++) {
              var a = v[l];
              if (a === 0) continue;
              var Al = A[l];
              for (var j = 0; j < n; j++) c[j] += a * Al[j];
          }
          return c;
      }

      //A = P*L*U with partial pivoting (L & U kept in one matrix)
      function lu(A) {
          var n = A.length, LU = new Array(n), piv = new Int32Array(n), i, j, k;
          for (i = 0; i < n; i++) { LU[i] = Float64Array.from(A[i]); piv[i] = i; }
          for (k = 0; k < n; k++) {
              var p = k, mx = Math.abs(LU[k][k]);
              for (i = k + 1; i < n; i++) {
                  var v = Math.abs(LU[i][k]);
                  if (v > mx) { mx = v; p = i; }
              }
              if (p !== k) {
                  var t = LU[p]; LU[p] = LU[k]; LU[k] = t;
                  var tp = piv[p]; piv[p] = piv[k]; piv[k] = tp;
              }
              var d = LU[k][k];
              if (d === 0) continue; //singular: the solution comes out as Inf or NaN
              var Lk = LU[k];
              for (i = k + 1; i < n; i++) {
                  var Li = LU[i], f = Li[k] / d;
                  Li[k] = f;
                  if (f !== 0) for (j = k + 1; j < n; j++) Li[j] -= f * Lk[j];
              }
          }
          return { LU: LU, piv: piv, n: n };
      }

      //solve A*X = B with the factors F = lu(A); B is a matrix (n x m)
      function lusolve(F, B) {
          var n = F.n, LU = F.LU, m = B[0].length, X = new Array(n), i, j, k, f, Xi, Xk;
          for (i = 0; i < n; i++) X[i] = Float64Array.from(B[F.piv[i]]);
          for (i = 0; i < n; i++) { //forward
              Xi = X[i];
              for (k = 0; k < i; k++) {
                  f = LU[i][k];
                  if (f !== 0) { Xk = X[k]; for (j = 0; j < m; j++) Xi[j] -= f * Xk[j]; }
              }
          }
          for (i = n - 1; i >= 0; i--) { //backward
              Xi = X[i];
              for (k = i + 1; k < n; k++) {
                  f = LU[i][k];
                  if (f !== 0) { Xk = X[k]; for (j = 0; j < m; j++) Xi[j] -= f * Xk[j]; }
              }
              var d = LU[i][i];
              for (j = 0; j < m; j++) Xi[j] /= d;
          }
          return X;
      }

      function isvec(B) { return typeof B[0] === 'number'; }

      //A\B (B is a matrix, or a column vector given as a plain array)
      function ldiv(A, B) {
          var F = lu(A);
          if (isvec(B)) {
              var Bc = zeros(B.length, 1), i;
              for (i = 0; i < B.length; i++) Bc[i][0] = B[i];
              var X = lusolve(F, Bc), x = new Float64Array(B.length);
              for (i = 0; i < B.length; i++) x[i] = X[i][0];
              return x;
          }
          return lusolve(F, B);
      }

      //B/A for every B in the list; A is factorised once
      function rdivs(Bs, A) {
          var F = lu(transpose(A)), out = [];
          for (var q = 0; q < Bs.length; q++) out.push(transpose(lusolve(F, transpose(Bs[q]))));
          return out;
      }

      //B/A
      function rdiv(B, A) { return rdivs([B], A)[0]; }

      function inv(A) { return lusolve(lu(A), eye(A.length)); }

      function norm1(A) { //largest column sum
          var m = A.length, n = A[0].length, mx = 0;
          for (var j = 0; j < n; j++) {
              var s = 0;
              for (var i = 0; i < m; i++) s += Math.abs(A[i][j]);
              if (!(s <= mx)) mx = s; //NaN goes through
          }
          return mx;
      }

      //reciprocal condition number in the 1-norm, 1/(norm1(A)*norm1(inv(A)))
      //(Ai = inv(A) can be given if it is already known)
      function rcond(A, Ai) {
          if (!Ai) Ai = inv(A);
          var c = norm1(A) * norm1(Ai);
          if (!isFinite(c) || c === 0) return 0;
          return 1 / c;
      }

      //sorted values without repetition (as unique in MATLAB)
      function unique(v) {
          var s = Array.from(v).sort(function (a, b) { return a - b; }), u = [];
          for (var i = 0; i < s.length; i++) if (i === 0 || s[i] !== s[i - 1]) u.push(s[i]);
          return u;
      }

      return { zeros: zeros, eye: eye, transpose: transpose, mtimes: mtimes, mv: mv, vm: vm,
          lu: lu, lusolve: lusolve, ldiv: ldiv, rdiv: rdiv, rdivs: rdivs, inv: inv,
          norm1: norm1, rcond: rcond, unique: unique };
  })();

  /* ── SF_FEMLG.js ─────────────────────────────────────────────── */
  // Title: 2D SF Code considering Lagrange interpolation
  // Attempt: JavaScript form of SF_FEMLG.py for the Interpolation Functions Explorer (SF & 1st & 2nd derivatives)
  // Created on: 13/11/2026 by Claude (not yet double checked by Razin)
  //   from SF_FEMLG.py (Razin 05/07/2021; 2nd derivatives added 12/11/2026)
  // Last updated: 13/11/2026 by Claude
  // Double checked on: -
  //   (1) one global Lagrange element on a tensor grid, as in SF_FEMLG.py
  //   (2) the 1D part is SF_FEMLG_1D; N, dN & ddN are built with the product rule,
  //       one factor (x-xm)/(xj-xm) at a time, instead of the dA/dB pattern of
  //       SF_FEMLG.py (same polynomial; n^2 operations per point instead of n^4)

  function SF_FEMLG_1D(Xp, Xm) {
      // Lagrange SF through all nodes Xm (one element), at points Xp
      var zeros = UT_LinAlg.zeros;

      var Nx = zeros(Xp.length, Xm.length);
      var dNx = zeros(Xp.length, Xm.length);
      var ddNx = zeros(Xp.length, Xm.length);
      for (var p = 0; p < Xp.length; p++) { //loops over points of interest
          for (var j = 0; j < Xm.length; j++) {
              //N = prod(A/B), A = X-Xm (numerator), B = Xj-Xm (denominator)
              var N = 1, dN = 0, ddN = 0;
              for (var m = 0; m < Xm.length; m++) {
                  if (m === j) continue;
                  var B = Xm[j] - Xm[m];
                  var f = (Xp[p] - Xm[m]) / B;
                  var df = 1 / B;
                  ddN = ddN * f + 2 * dN * df; //2nd derivative
                  dN = dN * f + N * df;        //derivative
                  N = N * f;
              }
              Nx[p][j] = N;
              dNx[p][j] = dN;
              ddNx[p][j] = ddN;
          }
      }

      return [Nx, dNx, ddNx];
  }

  function SF_FEMLG(points, nodes) {
      var zeros = UT_LinAlg.zeros, unique = UT_LinAlg.unique;

      // calculate SFunc for 1 element
      // in 1D (x-direction)
      var Xp = points.map(function (P) { return P[0]; });
      var Xm = unique(nodes.map(function (P) { return P[0]; }));
      var Lx = SF_FEMLG_1D(Xp, Xm);
      var Nx = Lx[0], dNx = Lx[1], ddNx = Lx[2];

      // in 1D (y-direction)
      var Yp = points.map(function (P) { return P[1]; });
      var Ym = unique(nodes.map(function (P) { return P[1]; }));
      var Ly = SF_FEMLG_1D(Yp, Ym);
      var Ny = Ly[0], dNy = Ly[1], ddNy = Ly[2];

      // in 2D (x-y directions)
      var np = points.length, nn = Xm.length * Ym.length;
      var NN = zeros(np, nn), dNNx = zeros(np, nn), dNNy = zeros(np, nn);
      var dNNxx = zeros(np, nn), dNNxy = zeros(np, nn), dNNyy = zeros(np, nn);
      for (var p = 0; p < np; p++) {
          var k = 0;
          for (var j = 0; j < Ym.length; j++) {
              for (var i = 0; i < Xm.length; i++) {
                  NN[p][k] = Nx[p][i] * Ny[p][j];
                  dNNx[p][k] = dNx[p][i] * Ny[p][j];
                  dNNy[p][k] = Nx[p][i] * dNy[p][j];
                  dNNxx[p][k] = ddNx[p][i] * Ny[p][j];
                  dNNxy[p][k] = dNx[p][i] * dNy[p][j];
                  dNNyy[p][k] = Nx[p][i] * ddNy[p][j];
                  k = k + 1;
              }
          }
      }

      return [NN, dNNx, dNNy, dNNxx, dNNxy, dNNyy];
  }

  /* ── SF_FEM.js ───────────────────────────────────────────────── */
  // Title: 2D SF Code considering element-wise Lagrange FEM (linear, quadratic)
  // Attempt: SF & 1st & 2nd derivatives of Lagrange elements of degree p on a tensor grid
  // Created on: 13/11/2026 by Claude (new for the Interpolation Functions Explorer; not yet double checked by Razin)
  // Last updated: 13/11/2026 by Claude
  // Double checked on: -
  //   (1) 1D: element e holds nodes e*p ... e*p+p (2 nodes when p = 1, 3 nodes when p = 2);
  //       if (number of nodes - 1) is not a multiple of p, the last element takes the nodes
  //       that are left (lower degree)
  //   (2) 2D: tensor product of the 1D functions (Q4 when p = 1, Q9 when p = 2)
  //   (3) a point on the border of two elements is given to the element on its right
  //       (the derivatives jump there)

  function SF_FEM_1D(Xp, Xm, p) {
      // Xm must be sorted (ascending)
      var zeros = UT_LinAlg.zeros;

      var n = Xm.length;
      var Nx = zeros(Xp.length, n), dNx = zeros(Xp.length, n), ddNx = zeros(Xp.length, n);
      var ne = Math.ceil((n - 1) / p); //number of elements
      for (var q = 0; q < Xp.length; q++) { //loops over points of interest

          //the element that holds the point
          var e = 0;
          while (e < ne - 1 && Xp[q] >= Xm[Math.min((e + 1) * p, n - 1)]) e = e + 1;
          var i1 = e * p, i2 = Math.min(i1 + p, n - 1);

          //Lagrange SF of that element
          var L = SF_FEMLG_1D([Xp[q]], Xm.slice(i1, i2 + 1));
          for (var j = i1; j <= i2; j++) {
              Nx[q][j] = L[0][0][j - i1];
              dNx[q][j] = L[1][0][j - i1];
              ddNx[q][j] = L[2][0][j - i1];
          }
      }

      return [Nx, dNx, ddNx];
  }

  function SF_FEM(points, nodes, p) {
      var zeros = UT_LinAlg.zeros, unique = UT_LinAlg.unique;

      // in 1D (x-direction)
      var Xp = points.map(function (P) { return P[0]; });
      var Xm = unique(nodes.map(function (P) { return P[0]; }));
      var Lx = SF_FEM_1D(Xp, Xm, p);
      var Nx = Lx[0], dNx = Lx[1], ddNx = Lx[2];

      // in 1D (y-direction)
      var Yp = points.map(function (P) { return P[1]; });
      var Ym = unique(nodes.map(function (P) { return P[1]; }));
      var Ly = SF_FEM_1D(Yp, Ym, p);
      var Ny = Ly[0], dNy = Ly[1], ddNy = Ly[2];

      // in 2D (x-y directions)
      var np = points.length, nn = Xm.length * Ym.length;
      var NN = zeros(np, nn), dNNx = zeros(np, nn), dNNy = zeros(np, nn);
      var dNNxx = zeros(np, nn), dNNxy = zeros(np, nn), dNNyy = zeros(np, nn);
      for (var q = 0; q < np; q++) {
          var k = 0;
          for (var j = 0; j < Ym.length; j++) {
              for (var i = 0; i < Xm.length; i++) {
                  NN[q][k] = Nx[q][i] * Ny[q][j];
                  dNNx[q][k] = dNx[q][i] * Ny[q][j];
                  dNNy[q][k] = Nx[q][i] * dNy[q][j];
                  dNNxx[q][k] = ddNx[q][i] * Ny[q][j];
                  dNNxy[q][k] = dNx[q][i] * dNy[q][j];
                  dNNyy[q][k] = Nx[q][i] * ddNy[q][j];
                  k = k + 1;
              }
          }
      }

      return [NN, dNNx, dNNy, dNNxx, dNNxy, dNNyy];
  }

  /* ── SF_HERMITE.js ───────────────────────────────────────────── */
  // Title: 2D SF Code considering cubic Hermite elements (conforming, 4 dof per node)
  // Attempt: SF & 1st & 2nd derivatives of Hermite elements on a tensor grid
  // Created on: 13/11/2026 by Claude (new for the Interpolation Functions Explorer; not yet double checked by Razin)
  //   the four cubic polynomials are the factors of HERMITE_CON_SF.m ("From Dr Razin" block,
  //   BACKUP/CODING/MODULES/SHAPE_FUNCTION, Sept 2021), written here in xg = -1...1
  // Last updated: 13/11/2026 by Claude
  // Double checked on: -
  //   (1) 1D: 2 dof per node [u , du/dx]; column 2i is the value SF of node i,
  //       column 2i+1 is the slope SF of node i (multiplied by J = L/2, so the dof is du/dx)
  //   (2) 2D: 4 dof per node [u , du/dx , du/dy , d2u/dxdy], tensor product of the 1D SF,
  //       column 4k+0...3 for node k (nodes sorted by y then x, as in SF_FEMLG)
  //   (3) a point on the border of two elements is given to the element on its right

  function SF_HERMITE_1D(Xp, Xm) {
      // Xm must be sorted (ascending)
      var zeros = UT_LinAlg.zeros;

      var n = Xm.length;
      var Nx = zeros(Xp.length, 2 * n), dNx = zeros(Xp.length, 2 * n), ddNx = zeros(Xp.length, 2 * n);
      for (var q = 0; q < Xp.length; q++) { //loops over points of interest

          //the element that holds the point
          var e = 0;
          while (e < n - 2 && Xp[q] >= Xm[e + 1]) e = e + 1;
          var J = (Xm[e + 1] - Xm[e]) / 2;            //Jacobian, dx/dxg
          var xg = (Xp[q] - Xm[e]) / J - 1;           //natural coordinate, -1...1

          //SF in xg: [value 1 , slope 1 , value 2 , slope 2]
          var N = [xg * xg * xg / 4 - 3 * xg / 4 + 1 / 2,
              xg * xg * xg / 4 - xg * xg / 4 - xg / 4 + 1 / 4,
              -xg * xg * xg / 4 + 3 * xg / 4 + 1 / 2,
              xg * xg * xg / 4 + xg * xg / 4 - xg / 4 - 1 / 4];
          //derivative over xg
          var dN = [3 * xg * xg / 4 - 3 / 4,
              3 * xg * xg / 4 - xg / 2 - 1 / 4,
              -3 * xg * xg / 4 + 3 / 4,
              3 * xg * xg / 4 + xg / 2 - 1 / 4];
          //2nd derivative over xg
          var ddN = [3 * xg / 2,
              3 * xg / 2 - 1 / 2,
              -3 * xg / 2,
              3 * xg / 2 + 1 / 2];

          //map to x (the slope SF carry J; each derivative carries 1/J)
          var s = [1, J, 1, J];
          for (var k = 0; k < 4; k++) {
              Nx[q][2 * e + k] = s[k] * N[k];
              dNx[q][2 * e + k] = s[k] * dN[k] / J;
              ddNx[q][2 * e + k] = s[k] * ddN[k] / (J * J);
          }
      }

      return [Nx, dNx, ddNx];
  }

  function SF_HERMITE(points, nodes) {
      var zeros = UT_LinAlg.zeros, unique = UT_LinAlg.unique;

      // in 1D (x-direction)
      var Xp = points.map(function (P) { return P[0]; });
      var Xm = unique(nodes.map(function (P) { return P[0]; }));
      var Lx = SF_HERMITE_1D(Xp, Xm);
      var Nx = Lx[0], dNx = Lx[1], ddNx = Lx[2];

      // in 1D (y-direction)
      var Yp = points.map(function (P) { return P[1]; });
      var Ym = unique(nodes.map(function (P) { return P[1]; }));
      var Ly = SF_HERMITE_1D(Yp, Ym);
      var Ny = Ly[0], dNy = Ly[1], ddNy = Ly[2];

      // in 2D (x-y directions): dof [u , du/dx , du/dy , d2u/dxdy] of every node
      var np = points.length, nd = 4 * Xm.length * Ym.length;
      var NN = zeros(np, nd), dNNx = zeros(np, nd), dNNy = zeros(np, nd);
      var dNNxx = zeros(np, nd), dNNxy = zeros(np, nd), dNNyy = zeros(np, nd);
      for (var q = 0; q < np; q++) {
          var k = 0;
          for (var j = 0; j < Ym.length; j++) {
              for (var i = 0; i < Xm.length; i++) {
                  for (var t = 0; t < 4; t++) {
                      var ii = 2 * i + (t % 2);         //value or slope SF in x
                      var jj = 2 * j + (t > 1 ? 1 : 0); //value or slope SF in y
                      NN[q][k] = Nx[q][ii] * Ny[q][jj];
                      dNNx[q][k] = dNx[q][ii] * Ny[q][jj];
                      dNNy[q][k] = Nx[q][ii] * dNy[q][jj];
                      dNNxx[q][k] = ddNx[q][ii] * Ny[q][jj];
                      dNNxy[q][k] = dNx[q][ii] * dNy[q][jj];
                      dNNyy[q][k] = Nx[q][ii] * ddNy[q][jj];
                      k = k + 1;
                  }
              }
          }
      }

      return [NN, dNNx, dNNy, dNNxx, dNNxy, dNNyy];
  }

  /* ── SF_PIM.js ───────────────────────────────────────────────── */
  // Title: 2D SF Code considering Meshfree-PIM
  // Attempt: port of SF_PIM.py for the Interpolation Functions Explorer (SF & 1st & 2nd derivatives)
  // Created on: 13/11/2026 by Claude (not yet double checked by Razin)
  //   from SF_PIM.py (Razin 05/07/2021; 2nd derivatives added 12/11/2026), line by line
  // Last updated: 13/11/2026 by Claude
  // Double checked on: -
  //   (1) rcond(Pm) is attached to the output (out.rcond), for the warning on the page
  //   (2) SF_PIM_1D is the same code for nodes on a line (ny = 0)

  function SF_PIM(points, nodes, nx, ny) {
      // UDF to calculates
      // shape function [Nx] and its derivatives [dNx],[dNy],[dNxx],[dNxy],[dNyy]
      // from given domain nodes (nodes) and points to be evaluated (points)
      // and the polynomial order (nx ny)
      var zeros = UT_LinAlg.zeros, rdivs = UT_LinAlg.rdivs, rcond = UT_LinAlg.rcond;
      var pow = Math.pow;
      var i, j, k, n, x, y;

      // Generate matrix Pm
      var nt = (nx + 1) * (ny + 1);
      var Pm = zeros(nodes.length, nt);
      for (n = 0; n < nodes.length; n++) {
          x = nodes[n][0]; y = nodes[n][1];
          k = 0;
          for (j = 1; j <= ny + 1; j++) {
              for (i = 1; i <= nx + 1; i++) {
                  Pm[n][k] = pow(x, i - 1) * pow(y, j - 1);
                  k = k + 1;
              }
          }
      }

      // Generate matrix pT(x)
      var d0 = 1e-99; //adjustment to avoid 0/0
      var px = zeros(points.length, nt), dpx = zeros(points.length, nt), dpy = zeros(points.length, nt);
      var dpxx = zeros(points.length, nt), dpxy = zeros(points.length, nt), dpyy = zeros(points.length, nt);
      for (n = 0; n < points.length; n++) {
          x = points[n][0]; y = points[n][1];
          k = 0;
          for (j = 1; j <= ny + 1; j++) {
              for (i = 1; i <= nx + 1; i++) {
                  px[n][k] = pow(x, i - 1) * pow(y, j - 1);
                  dpx[n][k] = (i - 1) * pow(x + d0, i - 2) * pow(y, j - 1);
                  dpy[n][k] = (j - 1) * pow(y + d0, j - 2) * pow(x, i - 1);
                  //2nd derivatives
                  dpxx[n][k] = (i - 1) * (i - 2) * pow(x + d0, i - 3) * pow(y, j - 1);
                  dpxy[n][k] = (i - 1) * (j - 1) * pow(x + d0, i - 2) * pow(y + d0, j - 2);
                  dpyy[n][k] = (j - 1) * (j - 2) * pow(y + d0, j - 3) * pow(x, i - 1);
                  k = k + 1;
              }
          }
      }

      // Calculate SF (Nx) & derivatives (dNx dNy dNxx dNxy dNyy)
      // Nx = px/Pm, dNx = dpx/Pm, ...
      var out = rdivs([px, dpx, dpy, dpxx, dpxy, dpyy], Pm);
      out.rcond = rcond(Pm);

      return out;
  }

  function SF_PIM_1D(Xp, Xm) {
      // nodes on a line: polynomial order nx = (number of nodes - 1), ny = 0
      var points = Xp.map(function (x) { return [x, 0]; });
      var nodes = Xm.map(function (x) { return [x, 0]; });
      var S = SF_PIM(points, nodes, Xm.length - 1, 0);
      var out = [S[0], S[1], S[3]]; //N, dN/dx, d2N/dx2
      out.rcond = S.rcond;

      return out;
  }

  /* ── SF_RBF.js ───────────────────────────────────────────────── */
  // Title: 2D SF Code considering Meshfree-RBF
  // Attempt: port of SF_RBF.py for the Interpolation Functions Explorer (SF & 1st & 2nd derivatives)
  // Created on: 13/11/2026 by Claude (not yet double checked by Razin)
  //   from SF_RBF.py (Razin 05/07/2021; 2nd derivatives added 12/11/2026), line by line
  // Last updated: 13/11/2026 by Claude
  // Double checked on: -
  //   (1) dc = 5*dc inside the function is kept, as in SF_RBF.py (Ro is then close to singular)
  //   (2) q = 0.98 of SF_RBF.py is not used there, so it is left out here
  //   (3) Ro, Rx & derivatives are sized first and filled (they were grown with cat)
  //   (4) rcond(Ro) is attached to the output (out.rcond), for the warning on the page
  //   (5) SF_RBF_1D is the same code for nodes on a line

  function SF_RBF(points, nodes, ac, dc) {
      var zeros = UT_LinAlg.zeros, rdivs = UT_LinAlg.rdivs, rcond = UT_LinAlg.rcond;
      var exp = Math.exp, sqrt = Math.sqrt;
      var i, n, xc, yc, xi, yi, ri, E;

      //Generate matrix Ro (RBF/EXP)
      dc = 5 * dc;
      var Ro = zeros(nodes.length, nodes.length);
      for (i = 0; i < nodes.length; i++) {
          xc = nodes[i][0]; // x coordinate of center node
          yc = nodes[i][1]; // y coordinate of center node
          for (n = 0; n < nodes.length; n++) {
              xi = nodes[n][0]; yi = nodes[n][1];
              ri = sqrt((xc - xi) * (xc - xi) + (yc - yi) * (yc - yi)); // distance
              Ro[n][i] = exp(-ac * (ri / dc) * (ri / dc));
          }
      }

      //Generate matrix RT(x) (RBF/EXP) - one row per point (= Rx' of SF_RBF.py)
      var Rx = zeros(points.length, nodes.length), dRx = zeros(points.length, nodes.length);
      var dRy = zeros(points.length, nodes.length), dRxx = zeros(points.length, nodes.length);
      var dRxy = zeros(points.length, nodes.length), dRyy = zeros(points.length, nodes.length);
      var dc2 = dc * dc, dc4 = dc2 * dc2;
      for (i = 0; i < points.length; i++) {
          xc = points[i][0]; // x coordinate of center point
          yc = points[i][1]; // y coordinate of center point
          for (n = 0; n < nodes.length; n++) {
              xi = nodes[n][0]; yi = nodes[n][1];
              ri = sqrt((xc - xi) * (xc - xi) + (yc - yi) * (yc - yi)); // distance
              E = exp(-ac * (ri / dc) * (ri / dc));
              Rx[i][n] = E;

              //derivatives x & y
              dRx[i][n] = -(ac * E * (2 * xc - 2 * xi)) / dc2;
              dRy[i][n] = -(ac * E * (2 * yc - 2 * yi)) / dc2;

              //derivatives xx, xy & yy
              dRxx[i][n] = (ac * ac * E * (2 * xc - 2 * xi) * (2 * xc - 2 * xi)) / dc4 - (2 * ac * E) / dc2;
              dRxy[i][n] = (ac * ac * E * (2 * xc - 2 * xi) * (2 * yc - 2 * yi)) / dc4;
              dRyy[i][n] = (ac * ac * E * (2 * yc - 2 * yi) * (2 * yc - 2 * yi)) / dc4 - (2 * ac * E) / dc2;
          }
      }

      //Calculate SF (Nx) & derivatives (dNx dNy dNxx dNxy dNyy)
      // Nx = Rx'/Ro, dNx = dRx'/Ro, ...
      var out = rdivs([Rx, dRx, dRy, dRxx, dRxy, dRyy], Ro);
      out.rcond = rcond(Ro);

      return out;
  }

  function SF_RBF_1D(Xp, Xm, ac, dc) {
      // nodes on a line
      var points = Xp.map(function (x) { return [x, 0]; });
      var nodes = Xm.map(function (x) { return [x, 0]; });
      var S = SF_RBF(points, nodes, ac, dc);
      var out = [S[0], S[1], S[3]]; //N, dN/dx, d2N/dx2
      out.rcond = S.rcond;

      return out;
  }

  /* ── SF_RPIM.js ──────────────────────────────────────────────── */
  // Title: 2D SF Code considering Meshfree-RPIM
  // Attempt: port of SF_RPIM.py for the Interpolation Functions Explorer (SF & 1st & 2nd derivatives)
  // Created on: 13/11/2026 by Claude (not yet double checked by Razin)
  //   from SF_RPIM.py (Razin 20/05/2022; updated 11/11/2026), line by line
  // Last updated: 13/11/2026 by Claude
  // Double checked on: -
  //   (1) all six outputs are always calculated (no nout)
  //   (2) q = 0.98 of SF_RPIM.py is not used there, so it is left out here
  //   (3) rcond(G) is attached to the output (out.rcond), for the warning on the page
  //   (4) SF_RPIM_1D (new): nodes on a line, m polynomial terms [1 x ... x^(m-1)]
  //       in the same scaled coordinate; m = 5 is px = 4 of SF_RPIM

  function SF_RPIM(points, nodes, ac, dc) {
      var zeros = UT_LinAlg.zeros, rdivs = UT_LinAlg.rdivs, rcond = UT_LinAlg.rcond;
      var exp = Math.exp, sqrt = Math.sqrt, pow = Math.pow, max = Math.max, min = Math.min;
      var i, j, k, n, x, y, xc, yc, xi, yi, ri, E;

      var px = 4;
      var py = 4;
      var nn = nodes.length, np = points.length, nt = (px + 1) * (py + 1);

      //scaled coordinates for the polynomial part: (x-x0)/sx & (y-y0)/sy in [-1,1]
      var xmax = -Infinity, xmin = Infinity, ymax = -Infinity, ymin = Infinity;
      for (n = 0; n < nn; n++) {
          xmax = max(xmax, nodes[n][0]); xmin = min(xmin, nodes[n][0]);
          ymax = max(ymax, nodes[n][1]); ymin = min(ymin, nodes[n][1]);
      }
      var x0 = (xmax + xmin) / 2, sx = (xmax - xmin) / 2;
      var y0 = (ymax + ymin) / 2, sy = (ymax - ymin) / 2;
      if (sx === 0) sx = 1;
      if (sy === 0) sy = 1;

      //Generate matrix Pm (PIM)
      var Pm = zeros(nn, nt);
      for (n = 0; n < nn; n++) {
          x = (nodes[n][0] - x0) / sx; y = (nodes[n][1] - y0) / sy;
          k = 0;
          for (j = 1; j <= py + 1; j++) {
              for (i = 1; i <= px + 1; i++) {
                  Pm[n][k] = pow(x, i - 1) * pow(y, j - 1);
                  k = k + 1;
              }
          }
      }

      //Generate matrix pT(x) (PIM) - each derivative carries 1/sx or 1/sy
      var d0 = 1e-99; //adjustment to avoid 0/0
      var Px = zeros(np, nt), dPx = zeros(np, nt), dPy = zeros(np, nt);
      var dPxx = zeros(np, nt), dPxy = zeros(np, nt), dPyy = zeros(np, nt);
      for (n = 0; n < np; n++) {
          x = (points[n][0] - x0) / sx; y = (points[n][1] - y0) / sy;
          k = 0;
          for (j = 1; j <= py + 1; j++) {
              for (i = 1; i <= px + 1; i++) {
                  Px[n][k] = pow(x, i - 1) * pow(y, j - 1);
                  //1st derivatives
                  dPx[n][k] = (i - 1) * pow(x + d0, i - 2) * pow(y, j - 1) / sx;
                  dPy[n][k] = (j - 1) * pow(y + d0, j - 2) * pow(x, i - 1) / sy;
                  //2nd derivatives
                  dPxx[n][k] = (i - 1) * (i - 2) * pow(x + d0, i - 3) * pow(y, j - 1) / (sx * sx);
                  dPxy[n][k] = (i - 1) * (j - 1) * pow(x + d0, i - 2) * pow(y + d0, j - 2) / (sx * sy);
                  dPyy[n][k] = (j - 1) * (j - 2) * pow(y + d0, j - 3) * pow(x, i - 1) / (sy * sy);
                  k = k + 1;
              }
          }
      }

      //Generate matrix G = [Ro Pm; Pm' 0], Ro (RBF/EXP)
      var G = zeros(nn + nt, nn + nt);
      for (i = 0; i < nn; i++) {
          xc = nodes[i][0]; // x coordinate of center node
          yc = nodes[i][1]; // y coordinate of center node
          for (n = 0; n < nn; n++) {
              xi = nodes[n][0]; yi = nodes[n][1];
              ri = sqrt((xc - xi) * (xc - xi) + (yc - yi) * (yc - yi)); // distance
              G[n][i] = exp(-ac * (ri / dc) * (ri / dc));
          }
          for (k = 0; k < nt; k++) {
              G[i][nn + k] = Pm[i][k];
              G[nn + k][i] = Pm[i][k];
          }
      }

      //Generate matrix [RT(x) pT(x)] (RBF/EXP) - one row per point
      var R = zeros(np, nn + nt), dR1 = zeros(np, nn + nt), dR2 = zeros(np, nn + nt);
      var dR11 = zeros(np, nn + nt), dR12 = zeros(np, nn + nt), dR22 = zeros(np, nn + nt);
      var dc2 = dc * dc, dc4 = dc2 * dc2;
      for (i = 0; i < np; i++) {
          xc = points[i][0]; // x coordinate of center point
          yc = points[i][1]; // y coordinate of center point
          for (n = 0; n < nn; n++) {
              xi = nodes[n][0]; yi = nodes[n][1];
              ri = sqrt((xc - xi) * (xc - xi) + (yc - yi) * (yc - yi)); // distance
              E = exp(-ac * (ri / dc) * (ri / dc));
              R[i][n] = E;

              //derivatives x & y
              dR1[i][n] = -(ac * E * (2 * xc - 2 * xi)) / dc2;
              dR2[i][n] = -(ac * E * (2 * yc - 2 * yi)) / dc2;

              //derivatives xx, xy & yy
              dR11[i][n] = (ac * ac * E * (2 * xc - 2 * xi) * (2 * xc - 2 * xi)) / dc4 - (2 * ac * E) / dc2;
              dR12[i][n] = (ac * ac * E * (2 * xc - 2 * xi) * (2 * yc - 2 * yi)) / dc4;
              dR22[i][n] = (ac * ac * E * (2 * yc - 2 * yi) * (2 * yc - 2 * yi)) / dc4 - (2 * ac * E) / dc2;
          }
          for (k = 0; k < nt; k++) {
              R[i][nn + k] = Px[i][k];
              dR1[i][nn + k] = dPx[i][k];
              dR2[i][nn + k] = dPy[i][k];
              dR11[i][nn + k] = dPxx[i][k];
              dR12[i][nn + k] = dPxy[i][k];
              dR22[i][nn + k] = dPyy[i][k];
          }
      }

      //Calculate SF (Nx) & derivatives: Nx0 = [Rx' Px]/G, Nx = Nx0(:,1:length(nodes))
      var S = rdivs([R, dR1, dR2, dR11, dR12, dR22], G);
      var out = S.map(function (N0) {
          return N0.map(function (row) { return row.slice(0, nn); });
      });
      out.rcond = rcond(G);

      return out;
  }

  function SF_RPIM_1D(Xp, Xm, ac, dc, m) {
      // nodes on a line; m = number of polynomial terms (m <= number of nodes)
      var zeros = UT_LinAlg.zeros, rdivs = UT_LinAlg.rdivs, rcond = UT_LinAlg.rcond;
      var exp = Math.exp, pow = Math.pow;
      var i, k, n, x, ri, E;

      var nn = Xm.length, np = Xp.length;
      m = Math.min(m, nn);

      //scaled coordinate for the polynomial part: (x-x0)/sx in [-1,1]
      var xmax = Math.max.apply(null, Xm), xmin = Math.min.apply(null, Xm);
      var x0 = (xmax + xmin) / 2, sx = (xmax - xmin) / 2;
      if (sx === 0) sx = 1;

      //Generate matrix G = [Ro Pm; Pm' 0]
      var G = zeros(nn + m, nn + m);
      for (i = 0; i < nn; i++) {
          for (n = 0; n < nn; n++) {
              ri = Math.abs(Xm[i] - Xm[n]); // distance
              G[n][i] = exp(-ac * (ri / dc) * (ri / dc));
          }
          x = (Xm[i] - x0) / sx;
          for (k = 1; k <= m; k++) {
              G[i][nn + k - 1] = pow(x, k - 1);
              G[nn + k - 1][i] = pow(x, k - 1);
          }
      }

      //Generate matrix [RT(x) pT(x)] - one row per point
      var d0 = 1e-99; //adjustment to avoid 0/0
      var R = zeros(np, nn + m), dR1 = zeros(np, nn + m), dR11 = zeros(np, nn + m);
      var dc2 = dc * dc, dc4 = dc2 * dc2;
      for (i = 0; i < np; i++) {
          for (n = 0; n < nn; n++) {
              ri = Math.abs(Xp[i] - Xm[n]); // distance
              E = exp(-ac * (ri / dc) * (ri / dc));
              R[i][n] = E;
              dR1[i][n] = -(ac * E * (2 * Xp[i] - 2 * Xm[n])) / dc2;
              dR11[i][n] = (ac * ac * E * (2 * Xp[i] - 2 * Xm[n]) * (2 * Xp[i] - 2 * Xm[n])) / dc4 - (2 * ac * E) / dc2;
          }
          x = (Xp[i] - x0) / sx;
          for (k = 1; k <= m; k++) {
              R[i][nn + k - 1] = pow(x, k - 1);
              dR1[i][nn + k - 1] = (k - 1) * pow(x + d0, k - 2) / sx;
              dR11[i][nn + k - 1] = (k - 1) * (k - 2) * pow(x + d0, k - 3) / (sx * sx);
          }
      }

      //Calculate SF (Nx) & derivatives
      var S = rdivs([R, dR1, dR11], G);
      var out = S.map(function (N0) {
          return N0.map(function (row) { return row.slice(0, nn); });
      });
      out.rcond = rcond(G);

      return out;
  }

  /* ── SF_EFG.js ───────────────────────────────────────────────── */
  // Title: 2D SF Code considering Meshfree-EFG
  // Attempt: port of SF_EFG.py for the Interpolation Functions Explorer (SF & 1st & 2nd derivatives)
  // Created on: 13/11/2026 by Claude (not yet double checked by Razin)
  //   from SF_EFG.py (Razin 05/07/2021; updated 11/11/2026), line by line
  // Last updated: 13/11/2026 by Claude
  // Double checked on: -
  //   (1) inv(A) is calculated once for each point: A\B is written Ai*B and B/A is written B*Ai
  //   (2) the number of skipped points & the smallest rcond(A) are attached to the output
  //       (out.nskip, out.rcond) instead of being printed
  //   (3) SF_EFG_1D (new): nodes on a line, basis P = [1 x x^2] (m = 3) or [1 x] (m = 2),
  //       the same weight function and the same order of calculation

  function SF_EFG(points, nodes, r) {
      var zeros = UT_LinAlg.zeros, mtimes = UT_LinAlg.mtimes, vm = UT_LinAlg.vm;
      var inv = UT_LinAlg.inv, rcond = UT_LinAlg.rcond;
      var exp = Math.exp, sqrt = Math.sqrt;
      var a, b, n, q;

      //shape parameters in EFG
      var c = r / 4;

      //number of terms in P = [1 x y x^2 xy y^2]
      var nP = 6;

      //(w.*P)*P' & w.*P for a weight vector w
      function WPP(w, P) {
          var A = zeros(nP, nP);
          for (var n = 0; n < w.length; n++)
              for (var a = 0; a < nP; a++)
                  for (var b = 0; b < nP; b++) A[a][b] += w[n] * P[a][n] * P[b][n];
          return A;
      }
      function WP(w, P) {
          var B = zeros(nP, w.length);
          for (var a = 0; a < nP; a++)
              for (var n = 0; n < w.length; n++) B[a][n] = w[n] * P[a][n];
          return B;
      }
      //-(X*Y*Z), X+Y
      function neg3(X, Y, Z) {
          var M = mtimes(mtimes(X, Y), Z);
          for (var a = 0; a < nP; a++) for (var b = 0; b < nP; b++) M[a][b] = -M[a][b];
          return M;
      }
      function plus(X, Y) {
          var M = zeros(nP, nP);
          for (var a = 0; a < nP; a++) for (var b = 0; b < nP; b++) M[a][b] = X[a][b] + Y[a][b];
          return M;
      }

      //calculate the shape function & derivatives
      var np = points.length, nn = nodes.length;
      var Nx = zeros(np, nn), dNx = zeros(np, nn), dNy = zeros(np, nn);
      var dNxx = zeros(np, nn), dNxy = zeros(np, nn), dNyy = zeros(np, nn);
      var nskip = 0, rcmin = Infinity;
      var Er = exp(-(r / c) * (r / c));
      for (var i = 0; i < np; i++) { //loop over gauss points

          //weight function, w  &  derivatives of wx, wy, wxx, wxy, wyy
          //(only the nodes with wi~=0 are kept: j)
          var j = [], wi = [], dw1 = [], dw2 = [], dw11 = [], dw12 = [], dw22 = [];
          var x = [], y = [];
          for (n = 0; n < nn; n++) {
              var dd1 = points[i][0] - nodes[n][0];
              var dd2 = points[i][1] - nodes[n][1];
              var d = sqrt(dd1 * dd1 + dd2 * dd2); //distance
              if (!(d <= r)) continue;
              var w = (exp(-(d / c) * (d / c)) - Er) / (1 - Er);
              if (w === 0) continue;
              j.push(n);
              wi.push(w);
              //d=0 is included: dw11 & dw22 are not zero on a node
              var Ed = exp(-(d * d) / (c * c));
              dw1.push(-(2 * dd1 * Ed) / (c * c * (1 - Er)));
              dw2.push(-(2 * dd2 * Ed) / (c * c * (1 - Er)));
              var D = exp((dd1 * dd1 + dd2 * dd2) / (c * c)) * (1 / exp((r * r) / (c * c)) - 1);
              dw11.push(2 / (c * c * D) - (4 * dd1 * dd1) / (c * c * c * c * D));
              dw12.push(-(4 * dd1 * dd2) / (c * c * c * c * D));
              dw22.push(2 / (c * c * D) - (4 * dd2 * dd2) / (c * c * c * c * D));
              //P in local coordinates (xi-x)/r, so A does not depend on units or mesh size
              x.push((nodes[n][0] - points[i][0]) / r);
              y.push((nodes[n][1] - points[i][1]) / r);
          }
          var nj = j.length;
          if (nj === 0) { nskip = nskip + 1; rcmin = 0; continue; }

          //calculate matrix A & B (vectorised)
          var P = zeros(nP, nj);
          for (n = 0; n < nj; n++) {
              P[0][n] = 1; P[1][n] = x[n]; P[2][n] = y[n];
              P[3][n] = x[n] * x[n]; P[4][n] = x[n] * y[n]; P[5][n] = y[n] * y[n];
          }
          var A = WPP(wi, P);
          var B = WP(wi, P);

          //matrix pT(x) (the point is the local origin; each derivative carries 1/r)
          // Px = [1 0 0 0 0 0], dPx1 = [0 1 0 0 0 0]/r, dPx2 = [0 0 1 0 0 0]/r,
          // dPx11 = [0 0 0 2 0 0]/r^2, dPx12 = [0 0 0 0 1 0]/r^2, dPx22 = [0 0 0 0 0 2]/r^2
          // so Px*M is row 1 of M, dPx1*M is row 2 of M divided by r, and so on

          var Ai = inv(A);
          var rc = rcond(A, Ai);
          if (rc < rcmin) rcmin = rc;
          if (rc > 1e-12) {
              //to avoid warning: matrix singular to machine precision

              //shape function: Px*(A\B)
              var AiB = mtimes(Ai, B);

              //with respect to x
              var dAx1 = WPP(dw1, P);
              var dAix1 = neg3(Ai, dAx1, Ai);         // (-(A\dAx1))/A
              var dBx1 = WP(dw1, P);
              var AidBx1 = mtimes(Ai, dBx1);          // A\dBx1
              var dAix1B = mtimes(dAix1, B);

              //with respect to y
              var dAx2 = WPP(dw2, P);
              var dAix2 = neg3(Ai, dAx2, Ai);
              var dBx2 = WP(dw2, P);
              var AidBx2 = mtimes(Ai, dBx2);
              var dAix2B = mtimes(dAix2, B);

              //with respect to xx
              var dAx11 = WPP(dw11, P);
              // dAix11 = -dAix1*(dAx1/A) - A\((dAx11/A)+(dAx1*dAix1))
              var dAix11 = plus(neg3(dAix1, dAx1, Ai),
                  neg3(Ai, plus(mtimes(dAx11, Ai), mtimes(dAx1, dAix1)), UT_LinAlg.eye(nP)));
              var dBx11 = WP(dw11, P);

              //with respect to xy
              var dAx12 = WPP(dw12, P);
              var dBx12 = WP(dw12, P);
              // dAix12 = -dAix2*(dAx1/A) - A\((dAx12/A)+(dAx1*dAix2))
              var dAix12 = plus(neg3(dAix2, dAx1, Ai),
                  neg3(Ai, plus(mtimes(dAx12, Ai), mtimes(dAx1, dAix2)), UT_LinAlg.eye(nP)));

              //with respect to yy
              var dAx22 = WPP(dw22, P);
              // dAix22 = -dAix2*(dAx2/A) - A\((dAx22/A)+(dAx2*dAix2))
              var dAix22 = plus(neg3(dAix2, dAx2, Ai),
                  neg3(Ai, plus(mtimes(dAx22, Ai), mtimes(dAx2, dAix2)), UT_LinAlg.eye(nP)));
              var dBx22 = WP(dw22, P);

              //rows that are needed (Px*... is row 1)
              var t11 = vm(dAix11[0], B), u11 = vm(Ai[0], dBx11), v11 = vm(dAix1[0], dBx1);
              var t12 = vm(dAix12[0], B), u12 = vm(Ai[0], dBx12);
              var v12 = vm(dAix1[0], dBx2), v21 = vm(dAix2[0], dBx1);
              var t22 = vm(dAix22[0], B), u22 = vm(Ai[0], dBx22), v22 = vm(dAix2[0], dBx2);

              for (n = 0; n < nj; n++) {
                  q = j[n];
                  Nx[i][q] = AiB[0][n];
                  // dNx = dPx1*(A\B) + Px*dAix1*B + Px*(A\dBx1)
                  dNx[i][q] = AiB[1][n] / r + dAix1B[0][n] + AidBx1[0][n];
                  dNy[i][q] = AiB[2][n] / r + dAix2B[0][n] + AidBx2[0][n];
                  // dNxx = dPx11*(A\B) + Px*(dAix11*B) + Px*(A\dBx11)
                  //      + 2*dPx1*(dAix1*B) + 2*dPx1*(A\dBx1) + 2*Px*(dAix1*dBx1)
                  dNxx[i][q] = 2 * AiB[3][n] / (r * r) + t11[n] + u11[n] +
                      2 * dAix1B[1][n] / r + 2 * AidBx1[1][n] / r + 2 * v11[n];
                  // dNxy = dPx12*(A\B) + Px*(dAix12*B) + Px*(A\dBx12)
                  //      + dPx1*(dAix2*B) + dPx2*(dAix1*B) + dPx1*(A\dBx2)
                  //      + dPx2*(A\dBx1) + Px*(dAix1*dBx2) + Px*(dAix2*dBx1)
                  dNxy[i][q] = AiB[4][n] / (r * r) + t12[n] + u12[n] +
                      dAix2B[1][n] / r + dAix1B[2][n] / r + AidBx2[1][n] / r +
                      AidBx1[2][n] / r + v12[n] + v21[n];
                  // dNyy = dPx22*(A\B) + Px*(dAix22*B) + Px*(A\dBx22)
                  //      + 2*dPx2*(dAix2*B) + 2*dPx2*(A\dBx2) + 2*Px*(dAix2*dBx2)
                  dNyy[i][q] = 2 * AiB[5][n] / (r * r) + t22[n] + u22[n] +
                      2 * dAix2B[2][n] / r + 2 * AidBx2[2][n] / r + 2 * v22[n];
              }

          } else { nskip = nskip + 1; }
      }

      var out = [Nx, dNx, dNy, dNxx, dNxy, dNyy];
      out.nskip = nskip; //points skipped (A is singular; increase r)
      out.rcond = rcmin;

      return out;
  }

  function SF_EFG_1D(Xp, Xm, r, m) {
      // nodes on a line; m = number of terms in P = [1 x x^2] (3) or [1 x] (2)
      var zeros = UT_LinAlg.zeros, mtimes = UT_LinAlg.mtimes, vm = UT_LinAlg.vm;
      var inv = UT_LinAlg.inv, rcond = UT_LinAlg.rcond, eye = UT_LinAlg.eye;
      var exp = Math.exp;
      var n, q;

      //shape parameters in EFG
      var c = r / 4;

      //number of terms in P
      var nP = m;

      function WPP(w, P) {
          var A = zeros(nP, nP);
          for (var n = 0; n < w.length; n++)
              for (var a = 0; a < nP; a++)
                  for (var b = 0; b < nP; b++) A[a][b] += w[n] * P[a][n] * P[b][n];
          return A;
      }
      function WP(w, P) {
          var B = zeros(nP, w.length);
          for (var a = 0; a < nP; a++)
              for (var n = 0; n < w.length; n++) B[a][n] = w[n] * P[a][n];
          return B;
      }
      function neg3(X, Y, Z) {
          var M = mtimes(mtimes(X, Y), Z);
          for (var a = 0; a < nP; a++) for (var b = 0; b < nP; b++) M[a][b] = -M[a][b];
          return M;
      }
      function plus(X, Y) {
          var M = zeros(nP, nP);
          for (var a = 0; a < nP; a++) for (var b = 0; b < nP; b++) M[a][b] = X[a][b] + Y[a][b];
          return M;
      }

      var np = Xp.length, nn = Xm.length;
      var Nx = zeros(np, nn), dNx = zeros(np, nn), dNxx = zeros(np, nn);
      var nskip = 0, rcmin = Infinity;
      var Er = exp(-(r / c) * (r / c));
      for (var i = 0; i < np; i++) { //loop over points

          //weight function, w  &  derivatives wx, wxx (nodes with wi~=0: j)
          var j = [], wi = [], dw1 = [], dw11 = [], x = [];
          for (n = 0; n < nn; n++) {
              var dd1 = Xp[i] - Xm[n];
              var d = Math.abs(dd1); //distance
              if (!(d <= r)) continue;
              var w = (exp(-(d / c) * (d / c)) - Er) / (1 - Er);
              if (w === 0) continue;
              j.push(n);
              wi.push(w);
              var Ed = exp(-(d * d) / (c * c));
              dw1.push(-(2 * dd1 * Ed) / (c * c * (1 - Er)));
              var D = exp((dd1 * dd1) / (c * c)) * (1 / exp((r * r) / (c * c)) - 1);
              dw11.push(2 / (c * c * D) - (4 * dd1 * dd1) / (c * c * c * c * D));
              x.push((Xm[n] - Xp[i]) / r); //local coordinate (xi-x)/r
          }
          var nj = j.length;
          if (nj === 0) { nskip = nskip + 1; rcmin = 0; continue; }

          //calculate matrix A & B
          var P = zeros(nP, nj);
          for (n = 0; n < nj; n++) {
              P[0][n] = 1;
              if (nP > 1) P[1][n] = x[n];
              if (nP > 2) P[2][n] = x[n] * x[n];
          }
          var A = WPP(wi, P);
          var B = WP(wi, P);

          // Px = [1 0 0], dPx1 = [0 1 0]/r, dPx11 = [0 0 2]/r^2
          var Ai = inv(A);
          var rc = rcond(A, Ai);
          if (rc < rcmin) rcmin = rc;
          if (rc > 1e-12) {

              //shape function: Px*(A\B)
              var AiB = mtimes(Ai, B);

              //with respect to x
              var dAx1 = WPP(dw1, P);
              var dAix1 = neg3(Ai, dAx1, Ai);
              var dBx1 = WP(dw1, P);
              var AidBx1 = mtimes(Ai, dBx1);
              var dAix1B = mtimes(dAix1, B);

              //with respect to xx
              var dAx11 = WPP(dw11, P);
              var dAix11 = plus(neg3(dAix1, dAx1, Ai),
                  neg3(Ai, plus(mtimes(dAx11, Ai), mtimes(dAx1, dAix1)), eye(nP)));
              var dBx11 = WP(dw11, P);
              var t11 = vm(dAix11[0], B), u11 = vm(Ai[0], dBx11), v11 = vm(dAix1[0], dBx1);

              for (n = 0; n < nj; n++) {
                  q = j[n];
                  Nx[i][q] = AiB[0][n];
                  dNx[i][q] = (nP > 1 ? AiB[1][n] / r : 0) + dAix1B[0][n] + AidBx1[0][n];
                  dNxx[i][q] = (nP > 2 ? 2 * AiB[2][n] / (r * r) : 0) + t11[n] + u11[n] +
                      (nP > 1 ? 2 * dAix1B[1][n] / r + 2 * AidBx1[1][n] / r : 0) + 2 * v11[n];
              }

          } else { nskip = nskip + 1; }
      }

      var out = [Nx, dNx, dNxx];
      out.nskip = nskip;
      out.rcond = rcmin;

      return out;
  }

  /* ── SF_SPH.js ───────────────────────────────────────────────── */
  // Title: 2D SF Code considering Meshfree-SPH
  // Attempt: port of SF_SPH.py for the Interpolation Functions Explorer (SF & 1st & 2nd derivatives)
  // Created on: 13/11/2026 by Claude (not yet double checked by Razin)
  //   from SF_SPH.py (Claude 12/11/2026, 2D form of the 1D notes SPH_meshfreeConvert.m,
  //   Razin 2021, equations (3), (9) & (12)), line by line
  // Last updated: 13/11/2026 by Claude
  // Double checked on: -
  //   (1) SF_SPH_1D: the form of the 1D notes, W = 1/(h*sqrt(pi))*exp(-ri^2/h^2),
  //       with the same derivatives (quotient rule)

  function SF_SPH(points, nodes, h) {
      // UDF to calculates
      // shape function [Nx] and its derivatives [dNx],[dNy],[dNxx],[dNxy],[dNyy]
      // from given domain nodes (nodes) and points to be evaluated (points)
      // and the smoothing length (h)
      var zeros = UT_LinAlg.zeros;
      var n;

      var np = points.length, nn = nodes.length;
      var m = new Float64Array(nn).fill(1); // particle mass - assumed constant

      var Nx = zeros(np, nn), dNx = zeros(np, nn), dNy = zeros(np, nn);
      var dNxx = zeros(np, nn), dNxy = zeros(np, nn), dNyy = zeros(np, nn);
      var Wx = new Float64Array(nn), dW1 = new Float64Array(nn), dW2 = new Float64Array(nn);
      var dW11 = new Float64Array(nn), dW12 = new Float64Array(nn), dW22 = new Float64Array(nn);
      var h2 = h * h, h4 = h2 * h2;
      for (var i = 0; i < np; i++) { // loop over points
          var xc = points[i][0]; // x coordinate of reference point
          var yc = points[i][1]; // y coordinate of reference point

          var px = 0, dp1 = 0, dp2 = 0, dp11 = 0, dp12 = 0, dp22 = 0;
          for (n = 0; n < nn; n++) {
              var xi = nodes[n][0], yi = nodes[n][1];
              var ri = Math.sqrt((xc - xi) * (xc - xi) + (yc - yi) * (yc - yi)); // distance

              //smoothing function, W(x-xi) = 1/(h^2*pi)*exp(-ri^2/h^2) (Gaussian in 2D)
              Wx[n] = 1 / (h2 * Math.PI) * Math.exp(-(ri * ri / h2));

              //derivatives of Wx: x, y, xx, xy, yy
              dW1[n] = -2 * (xc - xi) / h2 * Wx[n];
              dW2[n] = -2 * (yc - yi) / h2 * Wx[n];
              dW11[n] = (4 * (xc - xi) * (xc - xi) / h4 - 2 / h2) * Wx[n];
              dW12[n] = 4 * (xc - xi) * (yc - yi) / h4 * Wx[n];
              dW22[n] = (4 * (yc - yi) * (yc - yi) / h4 - 2 / h2) * Wx[n];

              //density, p(x) = sum(mj*Wj(x)), and its derivatives
              px += m[n] * Wx[n];
              dp1 += m[n] * dW1[n];
              dp2 += m[n] * dW2[n];
              dp11 += m[n] * dW11[n];
              dp12 += m[n] * dW12[n];
              dp22 += m[n] * dW22[n];
          }

          var px2 = px * px, px3 = px2 * px;
          for (n = 0; n < nn; n++) {
              //shape function, phi = m*W/p
              Nx[i][n] = 1 / px * m[n] * Wx[n];

              //with respect to x & y (quotient rule)
              dNx[i][n] = m[n] * (dW1[n] / px - Wx[n] * dp1 / px2);
              dNy[i][n] = m[n] * (dW2[n] / px - Wx[n] * dp2 / px2);

              //with respect to xx, xy & yy
              dNxx[i][n] = m[n] * (dW11[n] / px - 2 * dW1[n] * dp1 / px2 - Wx[n] * dp11 / px2 +
                  2 * Wx[n] * dp1 * dp1 / px3);
              dNxy[i][n] = m[n] * (dW12[n] / px - dW1[n] * dp2 / px2 - dW2[n] * dp1 / px2 -
                  Wx[n] * dp12 / px2 + 2 * Wx[n] * dp1 * dp2 / px3);
              dNyy[i][n] = m[n] * (dW22[n] / px - 2 * dW2[n] * dp2 / px2 - Wx[n] * dp22 / px2 +
                  2 * Wx[n] * dp2 * dp2 / px3);
          }
      }

      return [Nx, dNx, dNy, dNxx, dNxy, dNyy];
  }

  function SF_SPH_1D(Xp, Xm, h) {
      // nodes on a line (the 1D notes)
      var zeros = UT_LinAlg.zeros;
      var n;

      var np = Xp.length, nn = Xm.length;
      var m = new Float64Array(nn).fill(1); // particle mass - assumed constant

      var Nx = zeros(np, nn), dNx = zeros(np, nn), dNxx = zeros(np, nn);
      var Wx = new Float64Array(nn), dW1 = new Float64Array(nn), dW11 = new Float64Array(nn);
      var h2 = h * h, h4 = h2 * h2;
      for (var i = 0; i < np; i++) { // loop over x
          var xx = Xp[i]; // reference node j

          var px = 0, dp1 = 0, dp11 = 0;
          for (n = 0; n < nn; n++) {
              var ri = Math.abs(xx - Xm[n]); // distance
              Wx[n] = 1 / (h * Math.sqrt(Math.PI)) * Math.exp(-(ri * ri / h2)); // smoothing Wx
              dW1[n] = -2 * (xx - Xm[n]) / h2 * Wx[n];
              dW11[n] = (4 * (xx - Xm[n]) * (xx - Xm[n]) / h4 - 2 / h2) * Wx[n];
              px += m[n] * Wx[n]; // density
              dp1 += m[n] * dW1[n];
              dp11 += m[n] * dW11[n];
          }

          var px2 = px * px, px3 = px2 * px;
          for (n = 0; n < nn; n++) {
              Nx[i][n] = 1 / px * m[n] * Wx[n]; // shape function
              dNx[i][n] = m[n] * (dW1[n] / px - Wx[n] * dp1 / px2);
              dNxx[i][n] = m[n] * (dW11[n] / px - 2 * dW1[n] * dp1 / px2 - Wx[n] * dp11 / px2 +
                  2 * Wx[n] * dp1 * dp1 / px3);
          }
      }

      return [Nx, dNx, dNxx];
  }

  /* ── SF_RKPM.js ──────────────────────────────────────────────── */
  // Title: 2D SF Code considering Meshfree-RKPM
  // Attempt: port of SF_RKPM.py for the Interpolation Functions Explorer (SF & 1st & 2nd derivatives)
  // Created on: 13/11/2026 by Claude (not yet double checked by Razin)
  //   from SF_RKPM.py (Claude 12/11/2026, 2D form of the 1D notes RKPM_meshfreeConvert.m,
  //   Razin 2021, equations (3), (15)-(18) & (23)), line by line
  // Last updated: 13/11/2026 by Claude
  // Double checked on: -
  //   (1) inv(M) is calculated once for each point: M\b is written Mi*b
  //   (2) the number of skipped points & the smallest rcond(M) are attached to the output
  //       (out.nskip, out.rcond) instead of being printed
  //   (3) SF_RKPM_1D: the form of the 1D notes with k correction terms
  //       C = c0 + c1*x + ... + c(k-1)*x^(k-1), x = (x-xi)/h (k = 3 in the notes)

  function SF_RKPM(points, nodes, h) {
      // UDF to calculates
      // shape function [Nx] and its derivatives [dNx],[dNy],[dNxx],[dNxy],[dNyy]
      // from given domain nodes (nodes) and points to be evaluated (points)
      // and the smoothing length (h)
      var zeros = UT_LinAlg.zeros, mv = UT_LinAlg.mv, inv = UT_LinAlg.inv, rcond = UT_LinAlg.rcond;
      var a, b, n;

      var dvi = 1; // particle volume - assumed constant

      //number of terms in the correction function
      //C = c0 + c1*x + c2*y + c3*x^2 + c4*x*y + c5*y^2, x = (x-xi)/h, y = (y-yi)/h
      var k = 6;

      var np = points.length, nn = nodes.length;

      //moment of A & B with weight w - equation (16)
      function mm(A, B, w) {
          var M = zeros(k, k);
          for (var n = 0; n < nn; n++) {
              var wn = w[n] * dvi;
              for (var a = 0; a < k; a++) {
                  var s = A[a][n] * wn;
                  if (s === 0) continue;
                  for (var b = 0; b < k; b++) M[a][b] += s * B[b][n];
              }
          }
          return M;
      }
      //sum of matrices with factors: f1*M1 + f2*M2 + ...
      function msum() {
          var M = zeros(k, k);
          for (var q = 0; q < arguments.length; q += 2) {
              var f = arguments[q], X = arguments[q + 1];
              for (var a = 0; a < k; a++) for (var b = 0; b < k; b++) M[a][b] += f * X[a][b];
          }
          return M;
      }
      //-(Mi*(sum of vectors with factors)): -M\(f1*v1 + f2*v2 + ...)
      function nsolve(Mi) {
          var v = new Float64Array(k);
          for (var q = 1; q < arguments.length; q += 2) {
              var f = arguments[q], u = arguments[q + 1];
              for (var a = 0; a < k; a++) v[a] += f * u[a];
          }
          var c = mv(Mi, v);
          for (var a2 = 0; a2 < k; a2++) c[a2] = -c[a2];
          return c;
      }
      //H'*c for all nodes
      function Htc(H, c) {
          var C = new Float64Array(nn);
          for (var a = 0; a < k; a++) {
              if (c[a] === 0) continue;
              for (var n = 0; n < nn; n++) C[n] += H[a][n] * c[a];
          }
          return C;
      }

      var Nx = zeros(np, nn), dNx = zeros(np, nn), dNy = zeros(np, nn);
      var dNxx = zeros(np, nn), dNxy = zeros(np, nn), dNyy = zeros(np, nn);
      var Wx = new Float64Array(nn), dW1 = new Float64Array(nn), dW2 = new Float64Array(nn);
      var dW11 = new Float64Array(nn), dW12 = new Float64Array(nn), dW22 = new Float64Array(nn);
      var H = zeros(k, nn), H1 = zeros(k, nn), H2 = zeros(k, nn);
      var H11 = zeros(k, nn), H12 = zeros(k, nn), H22 = zeros(k, nn);
      var h2 = h * h, h4 = h2 * h2;
      var nskip = 0, rcmin = Infinity;
      for (var i = 0; i < np; i++) { // loop over points
          var xc = points[i][0]; // x coordinate of reference point
          var yc = points[i][1]; // y coordinate of reference point

          for (n = 0; n < nn; n++) {
              var xi = nodes[n][0], yi = nodes[n][1];
              var ri = Math.sqrt((xc - xi) * (xc - xi) + (yc - yi) * (yc - yi)); // distance

              //smoothing function, W(x-xi) = 1/(h^2*pi)*exp(-ri^2/h^2) (Gaussian in 2D)
              Wx[n] = 1 / (h2 * Math.PI) * Math.exp(-(ri * ri / h2));

              //derivatives of Wx: x, y, xx, xy, yy
              dW1[n] = -2 * (xc - xi) / h2 * Wx[n];
              dW2[n] = -2 * (yc - yi) / h2 * Wx[n];
              dW11[n] = (4 * (xc - xi) * (xc - xi) / h4 - 2 / h2) * Wx[n];
              dW12[n] = 4 * (xc - xi) * (yc - yi) / h4 * Wx[n];
              dW22[n] = (4 * (yc - yi) * (yc - yi) / h4 - 2 / h2) * Wx[n];

              //vector H = [1 x y x^2 xy y^2]' for all nodes & its derivatives
              //(each derivative carries 1/h)
              var x = (xc - xi) / h;
              var y = (yc - yi) / h;
              H[0][n] = 1; H[1][n] = x; H[2][n] = y; H[3][n] = x * x; H[4][n] = x * y; H[5][n] = y * y;
              H1[1][n] = 1 / h; H1[3][n] = 2 * x / h; H1[4][n] = y / h;
              H2[2][n] = 1 / h; H2[4][n] = x / h; H2[5][n] = 2 * y / h;
              H11[3][n] = 2 / h2;
              H12[4][n] = 1 / h2;
              H22[5][n] = 2 / h2;
          }

          //the moment matrix - equation (15)
          var M = mm(H, H, Wx);

          var Mi = inv(M);
          var rc = rcond(M, Mi);
          if (rc < rcmin) rcmin = rc;
          if (rc > 1e-12) {
              //to avoid warning: matrix singular to machine precision

              //derivatives of M
              var M1 = msum(1, mm(H1, H, Wx), 1, mm(H, H1, Wx), 1, mm(H, H, dW1));
              var M2 = msum(1, mm(H2, H, Wx), 1, mm(H, H2, Wx), 1, mm(H, H, dW2));
              var M11 = msum(1, mm(H11, H, Wx), 2, mm(H1, H1, Wx), 1, mm(H, H11, Wx),
                  2, mm(H1, H, dW1), 2, mm(H, H1, dW1), 1, mm(H, H, dW11));
              var M12 = msum(1, mm(H12, H, Wx), 1, mm(H1, H2, Wx), 1, mm(H2, H1, Wx), 1, mm(H, H12, Wx),
                  1, mm(H1, H, dW2), 1, mm(H, H1, dW2), 1, mm(H2, H, dW1), 1, mm(H, H2, dW1),
                  1, mm(H, H, dW12));
              var M22 = msum(1, mm(H22, H, Wx), 2, mm(H2, H2, Wx), 1, mm(H, H22, Wx),
                  2, mm(H2, H, dW2), 2, mm(H, H2, dW2), 1, mm(H, H, dW22));

              //unknowns c(x) = inv(M)*[1 0 0 0 0 0]' - equation (17)
              var c = new Float64Array(k);
              for (a = 0; a < k; a++) c[a] = Mi[a][0];
              var c1 = nsolve(Mi, 1, mv(M1, c));
              var c2 = nsolve(Mi, 1, mv(M2, c));
              var c11 = nsolve(Mi, 1, mv(M11, c), 2, mv(M1, c1));
              var c12 = nsolve(Mi, 1, mv(M12, c), 1, mv(M1, c2), 1, mv(M2, c1));
              var c22 = nsolve(Mi, 1, mv(M22, c), 2, mv(M2, c2));

              //correction function - equation (18)
              var C = Htc(H, c);
              var C1a = Htc(H1, c), C1b = Htc(H, c1);
              var C2a = Htc(H2, c), C2b = Htc(H, c2);
              var C11a = Htc(H11, c), C11b = Htc(H1, c1), C11c = Htc(H, c11);
              var C12a = Htc(H12, c), C12b = Htc(H1, c2), C12c = Htc(H2, c1), C12d = Htc(H, c12);
              var C22a = Htc(H22, c), C22b = Htc(H2, c2), C22c = Htc(H, c22);

              for (n = 0; n < nn; n++) {
                  var C1 = C1a[n] + C1b[n];
                  var C2 = C2a[n] + C2b[n];
                  var C11 = C11a[n] + 2 * C11b[n] + C11c[n];
                  var C12 = C12a[n] + C12b[n] + C12c[n] + C12d[n];
                  var C22 = C22a[n] + 2 * C22b[n] + C22c[n];

                  //shape function, phi = C*W*dvi - equation (23)
                  Nx[i][n] = C[n] * Wx[n] * dvi;

                  //with respect to x & y
                  dNx[i][n] = (C1 * Wx[n] + C[n] * dW1[n]) * dvi;
                  dNy[i][n] = (C2 * Wx[n] + C[n] * dW2[n]) * dvi;

                  //with respect to xx, xy & yy
                  dNxx[i][n] = (C11 * Wx[n] + 2 * C1 * dW1[n] + C[n] * dW11[n]) * dvi;
                  dNxy[i][n] = (C12 * Wx[n] + C1 * dW2[n] + C2 * dW1[n] + C[n] * dW12[n]) * dvi;
                  dNyy[i][n] = (C22 * Wx[n] + 2 * C2 * dW2[n] + C[n] * dW22[n]) * dvi;
              }

          } else { nskip = nskip + 1; }
      }

      var out = [Nx, dNx, dNy, dNxx, dNxy, dNyy];
      out.nskip = nskip; //points skipped (M is singular; increase h)
      out.rcond = rcmin;

      return out;
  }

  function SF_RKPM_1D(Xp, Xm, h, k) {
      // nodes on a line (the 1D notes); k = number of terms in the correction function
      var zeros = UT_LinAlg.zeros, mv = UT_LinAlg.mv, inv = UT_LinAlg.inv, rcond = UT_LinAlg.rcond;
      var a, b, n;

      var dvi = 1; // particle volume - assumed constant

      var np = Xp.length, nn = Xm.length;

      function mm(A, B, w) {
          var M = zeros(k, k);
          for (var n = 0; n < nn; n++) {
              var wn = w[n] * dvi;
              for (var a = 0; a < k; a++) {
                  var s = A[a][n] * wn;
                  if (s === 0) continue;
                  for (var b = 0; b < k; b++) M[a][b] += s * B[b][n];
              }
          }
          return M;
      }
      function msum() {
          var M = zeros(k, k);
          for (var q = 0; q < arguments.length; q += 2) {
              var f = arguments[q], X = arguments[q + 1];
              for (var a = 0; a < k; a++) for (var b = 0; b < k; b++) M[a][b] += f * X[a][b];
          }
          return M;
      }
      function nsolve(Mi) {
          var v = new Float64Array(k);
          for (var q = 1; q < arguments.length; q += 2) {
              var f = arguments[q], u = arguments[q + 1];
              for (var a = 0; a < k; a++) v[a] += f * u[a];
          }
          var c = mv(Mi, v);
          for (var a2 = 0; a2 < k; a2++) c[a2] = -c[a2];
          return c;
      }
      function Htc(H, c) {
          var C = new Float64Array(nn);
          for (var a = 0; a < k; a++) {
              if (c[a] === 0) continue;
              for (var n = 0; n < nn; n++) C[n] += H[a][n] * c[a];
          }
          return C;
      }

      var Nx = zeros(np, nn), dNx = zeros(np, nn), dNxx = zeros(np, nn);
      var Wx = new Float64Array(nn), dW1 = new Float64Array(nn), dW11 = new Float64Array(nn);
      var H = zeros(k, nn), H1 = zeros(k, nn), H11 = zeros(k, nn);
      var h2 = h * h, h4 = h2 * h2;
      var nskip = 0, rcmin = Infinity;
      for (var i = 0; i < np; i++) { // loop over x
          var xx = Xp[i]; // reference node j

          for (n = 0; n < nn; n++) {
              var ri = Math.abs(xx - Xm[n]); // distance
              Wx[n] = 1 / (h * Math.sqrt(Math.PI)) * Math.exp(-(ri * ri / h2)); // smoothing Wx
              dW1[n] = -2 * (xx - Xm[n]) / h2 * Wx[n];
              dW11[n] = (4 * (xx - Xm[n]) * (xx - Xm[n]) / h4 - 2 / h2) * Wx[n];

              //vector H = [1 x x^2 ...]' & its derivatives, x = (x-xi)/h
              var x = (xx - Xm[n]) / h;
              for (a = 0; a < k; a++) {
                  H[a][n] = Math.pow(x, a);
                  H1[a][n] = a > 0 ? a * Math.pow(x, a - 1) / h : 0;
                  H11[a][n] = a > 1 ? a * (a - 1) * Math.pow(x, a - 2) / h2 : 0;
              }
          }

          //the moment matrix - equation (15)
          var M = mm(H, H, Wx);

          var Mi = inv(M);
          var rc = rcond(M, Mi);
          if (rc < rcmin) rcmin = rc;
          if (rc > 1e-12) {

              //derivatives of M
              var M1 = msum(1, mm(H1, H, Wx), 1, mm(H, H1, Wx), 1, mm(H, H, dW1));
              var M11 = msum(1, mm(H11, H, Wx), 2, mm(H1, H1, Wx), 1, mm(H, H11, Wx),
                  2, mm(H1, H, dW1), 2, mm(H, H1, dW1), 1, mm(H, H, dW11));

              //unknowns c(x) = inv(M)*[1 0 0]' - equation (17)
              var c = new Float64Array(k);
              for (a = 0; a < k; a++) c[a] = Mi[a][0];
              var c1 = nsolve(Mi, 1, mv(M1, c));
              var c11 = nsolve(Mi, 1, mv(M11, c), 2, mv(M1, c1));

              //correction function - equation (18)
              var C = Htc(H, c);
              var C1a = Htc(H1, c), C1b = Htc(H, c1);
              var C11a = Htc(H11, c), C11b = Htc(H1, c1), C11c = Htc(H, c11);

              for (n = 0; n < nn; n++) {
                  var C1 = C1a[n] + C1b[n];
                  var C11 = C11a[n] + 2 * C11b[n] + C11c[n];
                  Nx[i][n] = C[n] * Wx[n] * dvi; // shape function - equation (23)
                  dNx[i][n] = (C1 * Wx[n] + C[n] * dW1[n]) * dvi;
                  dNxx[i][n] = (C11 * Wx[n] + 2 * C1 * dW1[n] + C[n] * dW11[n]) * dvi;
              }

          } else { nskip = nskip + 1; }
      }

      var out = [Nx, dNx, dNxx];
      out.nskip = nskip;
      out.rcond = rcmin;

      return out;
  }

  /* ── SF_NURBS.js ─────────────────────────────────────────────── */
  // Title: 2D SF Code considering NURBS
  // Attempt: SF & 1st & 2nd derivatives of NURBS (B-spline when all weights are 1)
  // Created on: 13/11/2026 by Claude (not yet double checked by Razin)
  //   after NURBS_SF.m (MSNM 05/07/2021, BACKUP/CODING/MODULES/SHAPE_FUNCTION):
  //   the same Cox-de Boor recursion, knot-span rule and quotient rule
  // Last updated: 13/11/2026 by Claude
  // Double checked on: -
  //   (1) 2nd derivatives are new (NURBS_SF.m gives Ri, dRds, dRdn only)
  //   (2) the basis is calculated for the knot span of the point only
  //       (NURBS_SF.m calculates it for all spans, then selects one)
  //   (3) derivatives are over the knot coordinate; with the knot vector written in x
  //       (0...L) and the control points at the Greville abscissae, that coordinate is x
  //   (4) cpw = [x , y , weight] of every control point, as in NURBS_SF.m (only the
  //       weight is used); for SF_NURBS_1D, w = vector of weights

  //basis functions of degree P at x: [N , dN , ddN] (vectors over the control points)
  function SF_NURBS_Basis(x, P, knotv) {
      var nk = knotv.length;  //no.of knot vector
      var ncp = nk - P - 1;   //no.of control points
      var i, j;

      //select the knot span: sum(knotv(1:end-P-1)<=x)
      var s = 0;
      for (i = 0; i < ncp; i++) if (knotv[i] <= x) s = s + 1;
      s = Math.max(s, 1) - 1; //0-based

      //N(d)(i) for d = 0...P ; D1(d)(i) = 1st derivative of degree d
      var N = [], D1 = [];
      for (j = 0; j <= P; j++) { N.push(new Float64Array(ncp + 1)); D1.push(new Float64Array(ncp + 1)); }

      //for P=0
      N[0][s] = 1;

      //for P=1,2,3...
      for (j = 1; j <= P; j++) {
          var pp = j;
          for (i = 0; i < ncp; i++) {
              if (i + pp + 1 >= nk) continue;
              //numerators & denominators
              var num1 = x - knotv[i];
              var num2 = knotv[i + pp + 1] - x;
              var den1 = knotv[i + pp] - knotv[i];
              var den2 = knotv[i + pp + 1] - knotv[i + 1];

              //terms 1 & 2 (0/0 = 0)
              var term1 = den1 !== 0 ? num1 / den1 : 0;
              var term2 = den2 !== 0 ? num2 / den2 : 0;

              //terms 1 & 2 (for derivative)
              var term1d = den1 !== 0 ? pp / den1 : 0;
              var term2d = den2 !== 0 ? -pp / den2 : 0;

              //calculate according to the formula
              N[j][i] = term1 * N[j - 1][i] + term2 * N[j - 1][i + 1];
              D1[j][i] = term1d * N[j - 1][i] + term2d * N[j - 1][i + 1];
          }
      }

      //2nd derivative of degree P, from the 1st derivative of degree P-1
      var D2 = new Float64Array(ncp);
      if (P >= 2) {
          for (i = 0; i < ncp; i++) {
              var e1 = knotv[i + P] - knotv[i];
              var e2 = knotv[i + P + 1] - knotv[i + 1];
              D2[i] = (e1 !== 0 ? P / e1 : 0) * D1[P - 1][i] + (e2 !== 0 ? -P / e2 : 0) * D1[P - 1][i + 1];
          }
      }

      return [N[P].slice(0, ncp), D1[P].slice(0, ncp), D2];
  }

  function SF_NURBS(points, cpw, p, q, xi, eta) {
      // NURBS SF (Ri) & derivatives over the knot coordinates (a,b)
      var zeros = UT_LinAlg.zeros;
      var i, j, k;

      var nx = xi.length - p - 1, ny = eta.length - q - 1; //control points along a & b
      var np = points.length, nn = nx * ny;
      var Ri = zeros(np, nn), dRa = zeros(np, nn), dRb = zeros(np, nn);
      var dRaa = zeros(np, nn), dRab = zeros(np, nn), dRbb = zeros(np, nn);
      for (var n = 0; n < np; n++) {
          var a = points[n][0];
          var b = points[n][1];

          //get the basis function (BF)
          var BN = SF_NURBS_Basis(a, p, xi);
          var BM = SF_NURBS_Basis(b, q, eta);

          //B-spline surface: Ni*Mj*w & derivatives, and the terms W, dWa, dWb, ...
          var W = 0, Wa = 0, Wb = 0, Waa = 0, Wab = 0, Wbb = 0;
          k = 0;
          for (j = 0; j < ny; j++) {
              for (i = 0; i < nx; i++) {
                  var w = cpw[k][2]; // weights
                  Ri[n][k] = BN[0][i] * BM[0][j] * w;
                  dRa[n][k] = BN[1][i] * BM[0][j] * w;
                  dRb[n][k] = BN[0][i] * BM[1][j] * w;
                  dRaa[n][k] = BN[2][i] * BM[0][j] * w;
                  dRab[n][k] = BN[1][i] * BM[1][j] * w;
                  dRbb[n][k] = BN[0][i] * BM[2][j] * w;
                  W += Ri[n][k]; Wa += dRa[n][k]; Wb += dRb[n][k];
                  Waa += dRaa[n][k]; Wab += dRab[n][k]; Wbb += dRbb[n][k];
                  k = k + 1;
              }
          }

          //quotient rule: R = A/W
          for (k = 0; k < nn; k++) {
              var R = Ri[n][k] / W;                       //shape function
              var Ra = (dRa[n][k] - R * Wa) / W;          //derivative over a
              var Rb = (dRb[n][k] - R * Wb) / W;          //derivative over b
              dRaa[n][k] = (dRaa[n][k] - 2 * Ra * Wa - R * Waa) / W;
              dRab[n][k] = (dRab[n][k] - Ra * Wb - Rb * Wa - R * Wab) / W;
              dRbb[n][k] = (dRbb[n][k] - 2 * Rb * Wb - R * Wbb) / W;
              Ri[n][k] = R; dRa[n][k] = Ra; dRb[n][k] = Rb;
          }
      }

      return [Ri, dRa, dRb, dRaa, dRab, dRbb];
  }

  function SF_NURBS_1D(Xp, w, p, knotv) {
      // NURBS SF on a line; w = weights of the control points
      var zeros = UT_LinAlg.zeros;
      var k;

      var nn = knotv.length - p - 1, np = Xp.length;
      var Ri = zeros(np, nn), dRa = zeros(np, nn), dRaa = zeros(np, nn);
      for (var n = 0; n < np; n++) {
          var BN = SF_NURBS_Basis(Xp[n], p, knotv);
          var W = 0, Wa = 0, Waa = 0;
          for (k = 0; k < nn; k++) {
              Ri[n][k] = BN[0][k] * w[k];
              dRa[n][k] = BN[1][k] * w[k];
              dRaa[n][k] = BN[2][k] * w[k];
              W += Ri[n][k]; Wa += dRa[n][k]; Waa += dRaa[n][k];
          }
          for (k = 0; k < nn; k++) {
              var R = Ri[n][k] / W;
              var Ra = (dRa[n][k] - R * Wa) / W;
              dRaa[n][k] = (dRaa[n][k] - 2 * Ra * Wa - R * Waa) / W;
              Ri[n][k] = R; dRa[n][k] = Ra;
          }
      }

      return [Ri, dRa, dRaa];
  }

  //open (clamped) uniform knot vector for n control points of degree p on 0...L
  function SF_NURBS_Knots(n, p, L) {
      var knotv = [], i;
      for (i = 0; i <= p; i++) knotv.push(0);
      for (i = 1; i <= n - p - 1; i++) knotv.push(L * i / (n - p));
      for (i = 0; i <= p; i++) knotv.push(L);
      return knotv;
  }

  //Greville abscissae: the knot coordinate of every control point
  function SF_NURBS_Greville(p, knotv) {
      var n = knotv.length - p - 1, g = [];
      for (var i = 0; i < n; i++) {
          var s = 0;
          for (var j = 1; j <= p; j++) s += knotv[i + j];
          g.push(s / p);
      }
      return g;
  }

  /* ── TF_TestFunctions.js ─────────────────────────────────────── */
  // Title: Test functions for comparing the performance of various SF
  // Attempt: the table TF of MAIN_CompareSF.py, with the analytic derivatives
  // Created on: 13/11/2026 by Claude (not yet double checked by Razin)
  //   from MAIN_CompareSF.py (Claude 12/11/2026), line by line
  // Last updated: 13/11/2026 by Claude
  // Double checked on: -
  //   every function is written for one point (x,y)
  //   1D (stage 1 of the Explorer) = the same function along the centre line y = 0.5

  var TF = (function () {
      var pi = Math.PI, sin = Math.sin, cos = Math.cos, exp = Math.exp, tanh = Math.tanh;
      var abs = Math.abs, sign = Math.sign;

      //gaussian bump at the centre
      var c = 0.1;
      function G(x, y) { return exp(-((x - 0.5) * (x - 0.5) + (y - 0.5) * (y - 0.5)) / c); }

      //cubic B-spline B(t) on -2<=t<=2 & its derivatives (t = 4x-2 covers 0<=x<=1)
      function B(t) {
          if (abs(t) <= 1) return 2 / 3 - t * t + abs(t) * abs(t) * abs(t) / 2;
          if (abs(t) <= 2) return (2 - abs(t)) * (2 - abs(t)) * (2 - abs(t)) / 6;
          return 0;
      }
      function dB(t) {
          if (abs(t) <= 1) return -2 * t + 3 * t * abs(t) / 2;
          if (abs(t) <= 2) return -sign(t) * (2 - abs(t)) * (2 - abs(t)) / 2;
          return 0;
      }
      function ddB(t) {
          if (abs(t) <= 1) return -2 + 3 * abs(t);
          if (abs(t) <= 2) return 2 - abs(t);
          return 0;
      }

      //runge function at the centre, 1/Q
      function Q(x, y) { return 1 + 25 * ((x - 0.5) * (x - 0.5) + (y - 0.5) * (y - 0.5)); }

      //steep front along the diagonal x+y = 1
      var k = 5;
      function T(x, y) { return tanh(k * (x + y - 1)); }

      // [name , u , du/dx , du/dy , d2u/dx2 , d2u/dxdy , d2u/dy2]
      return [
          //polynomial, degree 2: x^2 + x*y + y^2
          ['poly2', function (x, y) { return x * x + x * y + y * y; },
              function (x, y) { return 2 * x + y; }, function (x, y) { return x + 2 * y; },
              function (x, y) { return 2; }, function (x, y) { return 1; }, function (x, y) { return 2; }],
          //polynomial, degree 3 in x & y: x^3*y^3
          ['poly3', function (x, y) { return x * x * x * y * y * y; },
              function (x, y) { return 3 * x * x * y * y * y; }, function (x, y) { return 3 * x * x * x * y * y; },
              function (x, y) { return 6 * x * y * y * y; }, function (x, y) { return 9 * x * x * y * y; },
              function (x, y) { return 6 * x * x * x * y; }],
          //trigonometric, half wave: sin(pi*x)*sin(pi*y)
          ['trig', function (x, y) { return sin(pi * x) * sin(pi * y); },
              function (x, y) { return pi * cos(pi * x) * sin(pi * y); },
              function (x, y) { return pi * sin(pi * x) * cos(pi * y); },
              function (x, y) { return -pi * pi * sin(pi * x) * sin(pi * y); },
              function (x, y) { return pi * pi * cos(pi * x) * cos(pi * y); },
              function (x, y) { return -pi * pi * sin(pi * x) * sin(pi * y); }],
          //trigonometric, shorter waves: sin(3*pi*x)*cos(2*pi*y)
          ['trig2', function (x, y) { return sin(3 * pi * x) * cos(2 * pi * y); },
              function (x, y) { return 3 * pi * cos(3 * pi * x) * cos(2 * pi * y); },
              function (x, y) { return -2 * pi * sin(3 * pi * x) * sin(2 * pi * y); },
              function (x, y) { return -9 * pi * pi * sin(3 * pi * x) * cos(2 * pi * y); },
              function (x, y) { return -6 * pi * pi * cos(3 * pi * x) * sin(2 * pi * y); },
              function (x, y) { return -4 * pi * pi * sin(3 * pi * x) * cos(2 * pi * y); }],
          //exponential: exp(2*x-y)
          ['exp', function (x, y) { return exp(2 * x - y); },
              function (x, y) { return 2 * exp(2 * x - y); }, function (x, y) { return -exp(2 * x - y); },
              function (x, y) { return 4 * exp(2 * x - y); }, function (x, y) { return -2 * exp(2 * x - y); },
              function (x, y) { return exp(2 * x - y); }],
          //gaussian bump: exp(-((x-0.5)^2+(y-0.5)^2)/c)
          ['gauss', function (x, y) { return G(x, y); },
              function (x, y) { return -2 * (x - 0.5) / c * G(x, y); },
              function (x, y) { return -2 * (y - 0.5) / c * G(x, y); },
              function (x, y) { return (4 * (x - 0.5) * (x - 0.5) / (c * c) - 2 / c) * G(x, y); },
              function (x, y) { return 4 * (x - 0.5) * (y - 0.5) / (c * c) * G(x, y); },
              function (x, y) { return (4 * (y - 0.5) * (y - 0.5) / (c * c) - 2 / c) * G(x, y); }],
          //cubic B-spline bump (piecewise cubic, C2): B(4x-2)*B(4y-2)
          ['spline', function (x, y) { return B(4 * x - 2) * B(4 * y - 2); },
              function (x, y) { return 4 * dB(4 * x - 2) * B(4 * y - 2); },
              function (x, y) { return 4 * B(4 * x - 2) * dB(4 * y - 2); },
              function (x, y) { return 16 * ddB(4 * x - 2) * B(4 * y - 2); },
              function (x, y) { return 16 * dB(4 * x - 2) * dB(4 * y - 2); },
              function (x, y) { return 16 * B(4 * x - 2) * ddB(4 * y - 2); }],
          //rational (runge): 1/(1+25*((x-0.5)^2+(y-0.5)^2))
          ['runge', function (x, y) { return 1 / Q(x, y); },
              function (x, y) { return -50 * (x - 0.5) / (Q(x, y) * Q(x, y)); },
              function (x, y) { return -50 * (y - 0.5) / (Q(x, y) * Q(x, y)); },
              function (x, y) { return -50 / (Q(x, y) * Q(x, y)) + 5000 * (x - 0.5) * (x - 0.5) / (Q(x, y) * Q(x, y) * Q(x, y)); },
              function (x, y) { return 5000 * (x - 0.5) * (y - 0.5) / (Q(x, y) * Q(x, y) * Q(x, y)); },
              function (x, y) { return -50 / (Q(x, y) * Q(x, y)) + 5000 * (y - 0.5) * (y - 0.5) / (Q(x, y) * Q(x, y) * Q(x, y)); }],
          //steep front: tanh(k*(x+y-1))
          ['tanh', function (x, y) { return T(x, y); },
              function (x, y) { return k * (1 - T(x, y) * T(x, y)); },
              function (x, y) { return k * (1 - T(x, y) * T(x, y)); },
              function (x, y) { return -2 * k * k * T(x, y) * (1 - T(x, y) * T(x, y)); },
              function (x, y) { return -2 * k * k * T(x, y) * (1 - T(x, y) * T(x, y)); },
              function (x, y) { return -2 * k * k * T(x, y) * (1 - T(x, y) * T(x, y)); }]
      ];
  })();

  /* ── EX_Model.js ─────────────────────────────────────────────── */
  // Title: Calculation layer of the SF Explorer
  // Attempt: to call the SF codes for the chosen method, fit a test function & measure the SF properties
  // Created on: 13/11/2026 by Claude (not yet double checked by Razin)
  // Last updated: 13/11/2026 by Claude
  // Double checked on: -
  //
  // The fitting follows MAIN_CompareSF.py: nodal parameters Us = u(nodes), approximate = N*Us,
  // relative error = ||approximate - exact|| / ||exact||, PU = max|sum(N)-1|, KD = max|N(nodes)-I|.

  var EX_Model = (function () {

      // [id , name , family , colour slot , dash , marker , parameters {key: [default, min, max, step]}]
      // SF parameters are the values of MAIN_CompareSF.py: ac = 1, dc = h, r = 3h, SF_SPH 0.45h, SF_RKPM h
      var METHODS = [
          { id: 'FEM1', name: 'FEM linear', code: 'SF_FEM (p = 1)', fam: 'fem', col: 'blue', dash: [], mk: 'circle', par: {} },
          { id: 'FEM2', name: 'FEM quadratic', code: 'SF_FEM (p = 2)', fam: 'fem', col: 'blue', dash: [7, 4], mk: 'square', par: {} },
          { id: 'FEMLG', name: 'Lagrange, one global element', code: 'SF_FEMLG', fam: 'fem', col: 'blue', dash: [2, 3], mk: 'triangle', par: {} },
          { id: 'HERM', name: 'Hermite cubic', code: 'SF_HERMITE', fam: 'fem', col: 'violet', dash: [], mk: 'diamond', par: {} },
          { id: 'NURBS', name: 'B-spline / NURBS (IGA)', code: 'SF_NURBS', fam: 'iga', col: 'violet', dash: [9, 3, 2, 3], mk: 'cross',
              par: { p: [3, 1, 4, 1], w: [1, 0.2, 5, 0.1] } },
          { id: 'PIM', name: 'PIM', code: 'SF_PIM', fam: 'mf', col: 'orange', dash: [7, 4], mk: 'plus', par: {} },
          { id: 'RBF', name: 'RBF', code: 'SF_RBF', fam: 'mf', col: 'yellow', dash: [2, 3], mk: 'circle', par: { ac: [1, 0.2, 5, 0.1], dc: [1, 0.2, 3, 0.1] } },
          { id: 'RPIM', name: 'RPIM', code: 'SF_RPIM', fam: 'mf', col: 'red', dash: [], mk: 'square',
              par: { ac: [1, 0.2, 5, 0.1], dc: [1, 0.2, 3, 0.1], m: [5, 1, 5, 1] } },
          { id: 'EFG', name: 'MLS (EFG)', code: 'SF_EFG', fam: 'mf', col: 'aqua', dash: [], mk: 'triangle', par: { r: [3, 1.2, 6, 0.1], m: [3, 2, 3, 1] } },
          { id: 'RKPM', name: 'RKPM', code: 'SF_RKPM', fam: 'mf', col: 'green', dash: [9, 4], mk: 'diamond', par: { hs: [1, 0.4, 2.5, 0.05], k: [3, 1, 4, 1] } },
          { id: 'SPH', name: 'SPH', code: 'SF_SPH', fam: 'mf', col: 'magenta', dash: [2, 3], mk: 'cross', par: { hs: [0.45, 0.2, 1.5, 0.05] } }
      ];

      function method(id) { for (var i = 0; i < METHODS.length; i++) if (METHODS[i].id === id) return METHODS[i]; return null; }
      function defaults(id) { var m = method(id), p = {}; Object.keys(m.par).forEach(function (k) { p[k] = m.par[k][0]; }); return p; }
      function linspace(a, b, n) { var v = []; for (var i = 0; i < n; i++) v.push(a + (b - a) * i / (n - 1)); return v; }

      // ------------------------------------------------------------------ 1D
      // nodes (or control points) of the method on 0...1
      function sites1D(id, n, p) {
          if (id === 'NURBS') {
              var P = Math.min(p.p, n - 1);
              return SF_NURBS_Greville(P, SF_NURBS_Knots(n, P, 1));
          }
          return linspace(0, 1, n);
      }

      // SF & derivatives [N , dN , ddN] at points x ; sel = selected node (for the NURBS weight)
      function sf1D(id, n, p, x, sel) {
          var h = 1 / (n - 1), xn = linspace(0, 1, n);
          if (id === 'FEM1') return SF_FEM_1D(x, xn, 1);
          if (id === 'FEM2') return SF_FEM_1D(x, xn, 2);
          if (id === 'FEMLG') return SF_FEMLG_1D(x, xn);
          if (id === 'HERM') return SF_HERMITE_1D(x, xn);
          if (id === 'PIM') return SF_PIM_1D(x, xn);
          if (id === 'RBF') return SF_RBF_1D(x, xn, p.ac, p.dc * h);
          if (id === 'RPIM') return SF_RPIM_1D(x, xn, p.ac, p.dc * h, p.m);
          if (id === 'EFG') return SF_EFG_1D(x, xn, p.r * h, p.m);
          if (id === 'RKPM') return SF_RKPM_1D(x, xn, p.hs * h, p.k);
          if (id === 'SPH') return SF_SPH_1D(x, xn, p.hs * h);
          if (id === 'NURBS') {
              var P = Math.min(p.p, n - 1), w = [];
              for (var i = 0; i < n; i++) w.push(i === sel ? p.w : 1);
              return SF_NURBS_1D(x, w, P, SF_NURBS_Knots(n, P, 1));
          }
          return null;
      }

      // ------------------------------------------------------------------ 2D
      function grid2D(xs, ys) { // sorted by y then x, as in MAIN_CompareSF.py
          var g = [];
          for (var j = 0; j < ys.length; j++) for (var i = 0; i < xs.length; i++) g.push([xs[i], ys[j]]);
          return g;
      }
      function sites2D(id, n, p) {
          var s = sites1D(id, n, p);
          return grid2D(s, s);
      }
      function sf2D(id, n, p, points) {
          var h = 1 / (n - 1), xn = linspace(0, 1, n), nodes = grid2D(xn, xn);
          if (id === 'FEM1') return SF_FEM(points, nodes, 1);
          if (id === 'FEM2') return SF_FEM(points, nodes, 2);
          if (id === 'FEMLG') return SF_FEMLG(points, nodes);
          if (id === 'HERM') return SF_HERMITE(points, nodes);
          if (id === 'PIM') return SF_PIM(points, nodes, n - 1, n - 1);
          if (id === 'RBF') return SF_RBF(points, nodes, p.ac, p.dc * h);
          if (id === 'RPIM') return SF_RPIM(points, nodes, p.ac, p.dc * h);
          if (id === 'EFG') return SF_EFG(points, nodes, p.r * h);
          if (id === 'RKPM') return SF_RKPM(points, nodes, p.hs * h);
          if (id === 'SPH') return SF_SPH(points, nodes, p.hs * h);
          if (id === 'NURBS') {
              var P = Math.min(p.p, n - 1), kn = SF_NURBS_Knots(n, P, 1), cpw = [];
              for (var i = 0; i < n * n; i++) cpw.push([0, 0, 1]);
              return SF_NURBS(points, cpw, P, P, kn, kn);
          }
          return null;
      }

      // ------------------------------------------------------------------ fitting & properties
      function matvec(A, u) {
          var v = new Float64Array(A.length);
          for (var i = 0; i < A.length; i++) { var s = 0, Ai = A[i]; for (var j = 0; j < u.length; j++) s += Ai[j] * u[j]; v[i] = s; }
          return v;
      }

      var KEEP = {};

      // run one method. o = { dim: 1|2, id, n, p (parameters), sel, fitted, tf (row of TF),
      //   x (1D points) | points (2D points), uni (flags: point counts in the error), q (output index) }
      function run(o) {
          var t0 = (typeof performance !== 'undefined' ? performance.now() : 0);
          var herm = o.id === 'HERM', d1 = o.dim === 1;
          var S = d1 ? sf1D(o.id, o.n, o.p, o.x, o.sel) : sf2D(o.id, o.n, o.p, o.points);
          var sites = d1 ? sites1D(o.id, o.n, o.p) : sites2D(o.id, o.n, o.p);
          // SF at the nodes: kept from the last call when the method, the nodes & the parameters are the same
          var key = o.dim + '|' + o.id + '|' + o.n + '|' + JSON.stringify(o.p) + '|' + (d1 && o.id === 'NURBS' ? o.sel : '');
          var Sn = KEEP[o.id] && KEEP[o.id].key === key ? KEEP[o.id].Sn : null;
          if (!Sn) { Sn = d1 ? sf1D(o.id, o.n, o.p, sites, o.sel) : sf2D(o.id, o.n, o.p, sites); KEEP[o.id] = { key: key, Sn: Sn }; }
          var ns = sites.length, nd = S[0][0].length, per = herm ? (d1 ? 2 : 4) : 1; // dof per node
          var i, j, k;

          // PU = max|sum(N)-1| over the value SF ; KD = max|N(nodes)-I|
          var PU = 0, KD = 0;
          for (i = 0; i < S[0].length; i++) {
              var s = 0;
              for (j = 0; j < nd; j += per) s += S[0][i][j];
              var e = Math.abs(s - 1);
              if (!(e <= PU)) PU = e;
          }
          for (i = 0; i < ns; i++) for (j = 0; j < ns; j++) {
              var v = Math.abs(Sn[0][i][j * per] - (i === j ? 1 : 0));
              if (!(v <= KD)) KD = v;
          }

          // nodal parameters Us
          var tf = o.tf, Us = new Float64Array(nd), Y = 0.5;
          function at(f, P) { return d1 ? f(P, Y) : f(P[0], P[1]); }
          for (i = 0; i < ns; i++) {
              Us[i * per] = at(tf[1], sites[i]);
              if (herm && d1) Us[i * per + 1] = at(tf[2], sites[i]);
              if (herm && !d1) { Us[i * per + 1] = at(tf[2], sites[i]); Us[i * per + 2] = at(tf[3], sites[i]); Us[i * per + 3] = at(tf[5], sites[i]); }
          }
          var fitted = false;
          if (o.fitted && !herm) { // parameters solved so that the curve passes through the nodes: N(nodes)*Us = u(nodes)
              var sol = UT_LinAlg.ldiv(Sn[0], Array.from(Us)), ok = true;
              for (i = 0; i < nd; i++) if (!isFinite(sol[i])) ok = false;
              if (ok) { Us = sol; fitted = true; }
          }

          // approximate & relative error of the chosen output
          var approx = matvec(S[o.q], Us), fx = d1 ? [1, 2, 4][o.q] : o.q + 1;
          var pts = d1 ? o.x : o.points, exact = new Float64Array(pts.length), num = 0, den = 0;
          for (i = 0; i < pts.length; i++) {
              exact[i] = at(tf[fx], pts[i]);
              if (!o.uni || o.uni[i]) { num += (approx[i] - exact[i]) * (approx[i] - exact[i]); den += exact[i] * exact[i]; }
          }
          var err = den > 1e-28 ? Math.sqrt(num / den) : Math.sqrt(num);

          return { id: o.id, S: S, sites: sites, per: per, nd: nd, Us: Us, approx: approx, exact: exact,
              PU: PU, KD: KD, err: err, relative: den > 1e-28, fitted: fitted,
              rcond: S.rcond === undefined ? null : S.rcond, nskip: S.nskip || 0,
              ms: (typeof performance !== 'undefined' ? performance.now() : 0) - t0 };
      }

      // length of the region where |N| of column c is above tol*max|N| (uniform points only), in the units of x
      function support(S0, c, x, uni, tol) {
          var mx = 0, i, cnt = 0, tot = 0;
          for (i = 0; i < x.length; i++) mx = Math.max(mx, Math.abs(S0[i][c]));
          for (i = 0; i < x.length; i++) if (!uni || uni[i]) { tot++; if (Math.abs(S0[i][c]) > tol * mx) cnt++; }
          return (x[x.length - 1] - x[0]) * cnt / Math.max(tot - 1, 1);
      }

      return { METHODS: METHODS, method: method, defaults: defaults, linspace: linspace,
          sites1D: sites1D, sf1D: sf1D, sites2D: sites2D, sf2D: sf2D, run: run, support: support };
  })();

  root.RZINTERP = {
    LinAlg: UT_LinAlg, TF: TF, Model: EX_Model,
    SF: { SF_FEMLG: SF_FEMLG, SF_FEMLG_1D: SF_FEMLG_1D, SF_FEM: SF_FEM, SF_FEM_1D: SF_FEM_1D,
          SF_HERMITE: SF_HERMITE, SF_HERMITE_1D: SF_HERMITE_1D, SF_PIM: SF_PIM, SF_PIM_1D: SF_PIM_1D,
          SF_RBF: SF_RBF, SF_RBF_1D: SF_RBF_1D, SF_RPIM: SF_RPIM, SF_RPIM_1D: SF_RPIM_1D,
          SF_EFG: SF_EFG, SF_EFG_1D: SF_EFG_1D, SF_SPH: SF_SPH, SF_SPH_1D: SF_SPH_1D,
          SF_RKPM: SF_RKPM, SF_RKPM_1D: SF_RKPM_1D, SF_NURBS: SF_NURBS, SF_NURBS_1D: SF_NURBS_1D,
          SF_NURBS_Basis: SF_NURBS_Basis, SF_NURBS_Knots: SF_NURBS_Knots, SF_NURBS_Greville: SF_NURBS_Greville }
  };
})(typeof window !== 'undefined' ? window : globalThis);
