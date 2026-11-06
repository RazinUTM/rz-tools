#@header
import math
import sys

import numpy as np

#@data


# ==================================================================================================
# {{sec}}. Gauss-Legendre rules{{ref:gq}}
# ==================================================================================================
# The points and weights of the tool: an n-point rule integrates a polynomial of degree 2n - 1 exactly.
GAUSS = {
    1: ([0.0], [2.0]),
    2: ([-0.5773502691896257, 0.5773502691896257], [1.0, 1.0]),
    3: ([-0.7745966692414834, 0.0, 0.7745966692414834], [5 / 9, 8 / 9, 5 / 9]),
    4: ([-0.8611363115940526, -0.3399810435848563, 0.3399810435848563, 0.8611363115940526],
        [0.3478548451374538, 0.6521451548625461, 0.6521451548625461, 0.3478548451374538]),
    5: ([-0.9061798459386640, -0.5384693101056831, 0.0, 0.5384693101056831, 0.9061798459386640],
        [0.2369268850561891, 0.4786286704993665, 0.5688888888888889, 0.4786286704993665, 0.2369268850561891]),
    6: ([-0.9324695142031521, -0.6612093864662645, -0.2386191860831969, 0.2386191860831969, 0.6612093864662645,
         0.9324695142031521],
        [0.1713244923791704, 0.3607615730481386, 0.4679139345726910, 0.4679139345726910, 0.3607615730481386,
         0.1713244923791704]),
}

EDGES = ('s0', 's1', 't0', 't1')        # the edges xi = 0, xi = 1, eta = 0, eta = 1 of the parameter square


# ==================================================================================================
# {{sec}}. B-spline basis functions: the Cox-de Boor recursion{{ref:cdb,cdbd}}
# ==================================================================================================
def find_span(n_basis, p, u, U, side=1):
    """Index i of the knot span with U[i] <= u < U[i+1] (the last non-empty span when u is the last knot).
    With side < 0, a parameter on an interior knot takes the span on its left (the left limit)."""
    n = n_basis - 1
    if u >= U[n + 1]:
        i = n
    elif u <= U[p]:
        i = p
    else:
        i = p
        while not (U[i] <= u < U[i + 1]):
            i += 1
    if side < 0 and u > U[p] and u == U[i]:
        while i > p and U[i - 1] == u:
            i -= 1
        i -= 1
    return i


def basis_funs(i, u, p, U):
    """The p + 1 B-splines N_{i-p..i, p}(u) that are non-zero in span i, and their derivatives (0/0 is taken as 0)."""
    T = [[1.0]]
    for k in range(1, p + 1):
        row = [0.0] * (k + 1)
        for j in range(k + 1):
            a = i - k + j
            d1, d2 = U[a + k] - U[a], U[a + k + 1] - U[a + 1]
            v = 0.0
            if j >= 1 and d1 > 0:
                v += (u - U[a]) / d1 * T[k - 1][j - 1]
            if j <= k - 1 and d2 > 0:
                v += (U[a + k + 1] - u) / d2 * T[k - 1][j]
            row[j] = v
        T.append(row)
    dN = []
    for j in range(p + 1):
        b, dv = i - p + j, 0.0
        if p > 0:
            e1, e2 = U[b + p] - U[b], U[b + p + 1] - U[b + 1]
            if j >= 1 and e1 > 0:
                dv += p / e1 * T[p - 1][j - 1]
            if j <= p - 1 and e2 > 0:
                dv -= p / e2 * T[p - 1][j]
        dN.append(dv)
    return T[p], dN


def distinct(U):
    """The distinct values of a knot vector, in increasing order."""
    out = []
    for x in U:
        if not out or x > out[-1] + 1e-14:
            out.append(x)
    return out


def c0_knots(p, U):
    """Interior knots where a curve of degree p is only C0 (multiplicity >= p): the map may have a kink there."""
    out = []
    for v in distinct(U)[1:-1]:
        mult = sum(1 for x in U if abs(x - v) < 1e-12)
        if p - mult <= 0:
            out.append(v)
    return out


def greville(p, U):
    """Greville abscissae xi*_k = (xi_{k+1} + ... + xi_{k+p}) / p."""
    return [sum(U[k + 1:k + p + 1]) / p for k in range(len(U) - p - 1)]


# ==================================================================================================
# {{sec}}. The NURBS patch of the shape: evaluation{{ref:nurbs,ratd}} and refinement by knot insertion
# ==================================================================================================
class Patch:
    """Tensor-product NURBS patch. Control point (i, j), i along xi and j along eta, is P[i * nv + j] = (x, y, w)."""

    def __init__(self, p, q, U, V, P):
        self.p, self.q = p, q
        self.U, self.V = [float(x) for x in U], [float(x) for x in V]
        self.nu, self.nv = len(U) - p - 1, len(V) - q - 1
        self.P = np.array(P, dtype=float).reshape(self.nu * self.nv, 3)

    def eval(self, u, v, su=1, sv=1):
        """[x, y, dx/dxi, dy/dxi, dx/deta, dy/deta] at (u, v); su, sv < 0 take the left limit on a knot line."""
        p, q, nv = self.p, self.q, self.nv
        iu, iv = find_span(self.nu, p, u, self.U, su), find_span(nv, q, v, self.V, sv)
        Nu, Du = basis_funs(iu, u, p, self.U)
        Nv, Dv = basis_funs(iv, v, q, self.V)
        W = Wu = Wv = X = Xu = Xv = Y = Yu = Yv = 0.0
        for a in range(p + 1):
            base = (iu - p + a) * nv + iv - q
            for b in range(q + 1):
                x, y, w = self.P[base + b]
                n0, n1, n2 = Nu[a] * Nv[b] * w, Du[a] * Nv[b] * w, Nu[a] * Dv[b] * w
                W += n0; Wu += n1; Wv += n2
                X += n0 * x; Xu += n1 * x; Xv += n2 * x
                Y += n0 * y; Yu += n1 * y; Yv += n2 * y
        x0, y0 = X / W, Y / W
        # quotient rule: d(X / W) = (dX - x dW) / W
        return np.array([x0, y0, (Xu - Wu * x0) / W, (Yu - Wu * y0) / W, (Xv - Wv * x0) / W, (Yv - Wv * y0) / W])


def insert_knot(p, U, Pw, u):
    """Boehm's algorithm: insert the knot u once into B-spline curves of degree p with homogeneous control points Pw
    (first axis = control point index). The curves do not change; one control point is added."""
    n = Pw.shape[0]
    k = find_span(n, p, u, U)
    Q = np.empty((n + 1,) + Pw.shape[1:])
    Q[:k - p + 1] = Pw[:k - p + 1]
    for i in range(k - p + 1, k + 1):
        alpha = (u - U[i]) / (U[i + p] - U[i])
        Q[i] = alpha * Pw[i] + (1 - alpha) * Pw[i - 1]
    Q[k + 1:] = Pw[k:]
    return U[:k + 1] + [u] + U[k + 1:], Q


def h_refine(S, direction):
    """Insert the mid-point of every non-empty knot span in one direction ('u' = xi, 'v' = eta). The insertion works on
    the homogeneous points (w x, w y, w), so the map, conic arcs included, stays exactly the same."""
    net = S.P.reshape(S.nu, S.nv, 3)
    Pw = np.concatenate([net[:, :, :2] * net[:, :, 2:3], net[:, :, 2:3]], axis=2)
    if direction == 'v':
        Pw = Pw.transpose(1, 0, 2)
    p, U = (S.p, list(S.U)) if direction == 'u' else (S.q, list(S.V))
    d = distinct(U)
    for u_new in [(d[k] + d[k + 1]) / 2 for k in range(len(d) - 1)]:
        U, Pw = insert_knot(p, U, Pw, u_new)
    if direction == 'v':
        Pw = Pw.transpose(1, 0, 2)
    net = np.concatenate([Pw[:, :, :2] / Pw[:, :, 2:3], Pw[:, :, 2:3]], axis=2)
    if direction == 'u':
        return Patch(S.p, S.q, U, S.V, net.reshape(-1, 3))
    return Patch(S.p, S.q, S.U, U, net.reshape(-1, 3))


def refine(S, level):
    """Refinement level r: every knot span split into 2**r equal parts in each direction."""
    for _ in range(level):
        S = h_refine(h_refine(S, 'u'), 'v')
    return S


#@if mesh | lag
# ==================================================================================================
# {{sec}}. Nodes on the exact patch, and one-dimensional Lagrange polynomials
# ==================================================================================================
#@end
#@if mesh
class Mesh:
    """Nodes of a structured lattice on the exact patch: every knot span of the patch is cut into m * order equal
    parameter intervals, and the nodes are the images of the interval ends. Node (i, j) is number i * J + j."""

    def __init__(self, S0, m, order):
        def sub(d):
            out = []
            for s in range(len(d) - 1):
                for k in range(m * order):
                    out.append(d[s] + (d[s + 1] - d[s]) * k / (m * order))
            out.append(d[-1])
            return out
        self.order, self.m = order, m
        self.us, self.vs = sub(distinct(S0.U)), sub(distinct(S0.V))
        self.I, self.J = len(self.us), len(self.vs)
        self.nn = self.I * self.J
        self.X, self.Y = np.zeros(self.nn), np.zeros(self.nn)
        for i in range(self.I):
            for j in range(self.J):
                o = S0.eval(self.us[i], self.vs[j], -1 if i == self.I - 1 else 1, -1 if j == self.J - 1 else 1)
                self.X[i * self.J + j], self.Y[i * self.J + j] = o[0], o[1]


#@end
#@if lag
def locate(d, u, side=1):
    """Index of the interval of the sorted values d that contains u (the left one on a break when side < 0)."""
    n = len(d) - 1
    if u <= d[0]:
        return 0
    if u >= d[n]:
        return n - 1
    i = 0
    while i < n and not u < d[i + 1]:
        i += 1
    if i > 0 and side < 0 and abs(u - d[i]) < 1e-12:
        i -= 1
    return min(i, n - 1)


def lagrange_1d(order, s):
    """Lagrange polynomials on [-1, 1] and their derivatives{{ref:lag1,lag2}}: nodes at -1, 1 (order 1)
    or at -1, 0, 1 (order 2)."""
    if order == 1:
        return [(1 - s) / 2, (1 + s) / 2], [-0.5, 0.5]
    return [s * (s - 1) / 2, 1 - s * s, s * (s + 1) / 2], [s - 0.5, -2 * s, s + 0.5]


#@end
#@if idx
# ==================================================================================================
# {{sec}}. The index space of the node lattice, as in N-RPIM and NDM
# ==================================================================================================
class IndexAxis:
    """Index coordinate a along one parameter direction. Each knot span of the unrefined patch holds m node
    intervals, so the nodes sit at the integers a = 0, 1, ..., M and a support of radius d covers d node spacings.
    Supports stop only at the C0 knot lines of the unrefined patch."""

    def __init__(self, knots, m, c0_values):
        self.knots = list(knots)
        self.S = len(knots) - 1
        self.m = [m] * self.S
        self.A = [0]
        for s in range(self.S):
            self.A.append(self.A[s] + self.m[s])
        self.M = self.A[-1]
        self.c0 = [self.A[s] for s in range(1, self.S) if any(abs(v - knots[s]) < 1e-12 for v in c0_values)]

    def segment(self, a, side):
        """[lo, hi]: the stretch between C0 lines that contains a (the left one when a is on a line and side < 0)."""
        lo, hi = 0, self.M
        for c in self.c0:
            if a < c - 1e-9 or (abs(a - c) <= 1e-9 and side < 0):
                hi = c
                break
            lo = c
        return lo, hi

    def span(self, a, side):
        for s in range(self.S):
            if a < self.A[s + 1] - 1e-12:
                return s
            if abs(a - self.A[s + 1]) <= 1e-12:
                return s + 1 if (side > 0 and s < self.S - 1) else s
        return self.S - 1

    def param(self, a, side=1):
        """Parameter value of the index coordinate a."""
        s = self.span(a, side)
        return self.knots[s] + (a - self.A[s]) / self.m[s] * (self.knots[s + 1] - self.knots[s])

    def dparam(self, a, side=1):
        """d(parameter)/da, the parameter length of one node interval: d/d(xi) = (1 / dparam) d/da."""
        s = self.span(a, side)
        return (self.knots[s + 1] - self.knots[s]) / self.m[s]

    def index(self, u):
        """Index coordinate of the parameter value u."""
        for s in range(self.S):
            if u <= self.knots[s + 1] + 1e-14 or s == self.S - 1:
                return self.A[s] + (u - self.knots[s]) / (self.knots[s + 1] - self.knots[s]) * self.m[s]
        return self.M


class Lattice:
    """Nodes at the integer points (i, j) of the index space, numbered with the shorter direction running fastest."""

    def __init__(self, ax, ay):
        self.ax, self.ay = ax, ay
        self.I, self.J = ax.M + 1, ay.M + 1
        self.nn = self.I * self.J
        self.id = np.zeros(self.nn, dtype=int)
        self.LI, self.LJ = np.zeros(self.nn, dtype=int), np.zeros(self.nn, dtype=int)
        order = ([(i, j) for i in range(self.I) for j in range(self.J)] if self.J <= self.I
                 else [(i, j) for j in range(self.J) for i in range(self.I)])
        for k, (i, j) in enumerate(order):
            self.id[i * self.J + j], self.LI[k], self.LJ[k] = k, i, j
        self.A, self.B = self.LI.astype(float), self.LJ.astype(float)       # index coordinates of node k


#@if mq
def multiquadric(r2, q=2.1, c2=0.01):
    """Multiquadric R = (r^2 + (alpha_c d_c)^2)^q with alpha_c = 0.1, d_c = 1, and g = R'(r) / r, both as functions
    of r^2."""
    s = r2 + c2
    sq = s ** (q - 1)
    return sq * s, 2 * q * sq


#@end
class IndexApproximation:
    """Meshfree shape functions built in the index space of a lattice."""

    def __init__(self, lat, kind, m, d, c=0.3):
        self.lat, self.kind, self.m, self.d, self.c = lat, kind, m, d, c

    def gather(self, a, b, sa, sb):
        """Nodes closer than the support radius d to the index point (a, b), inside the same C0-bounded stretch:
        their numbers and their offsets (a_K - a, b_K - b)."""
        lat, d = self.lat, self.d
        pad = d + 1e-9
        lo_a, hi_a = lat.ax.segment(a, sa)
        lo_b, hi_b = lat.ay.segment(b, sb)
        idx, ra, rb = [], [], []
        for i in range(max(lo_a, math.ceil(a - pad)), min(hi_a, math.floor(a + pad)) + 1):
            for j in range(max(lo_b, math.ceil(b - pad)), min(hi_b, math.floor(b + pad)) + 1):
                k = lat.id[i * lat.J + j]
                da, db = lat.A[k] - a, lat.B[k] - b
                if da * da + db * db >= d * d:
                    continue
                idx.append(k); ra.append(da); rb.append(db)
        return np.array(idx, dtype=int), np.array(ra), np.array(rb)
#@if imls | irpim

    def at(self, a, b, sa=1, sb=1):
        """(idx, N, dN/da, dN/db) at the index point (a, b), or None where the construction fails."""
        idx, ra, rb = self.gather(a, b, sa, sb)
#@if imls & irpim
        return self._mls(idx, ra, rb) if self.kind == 'mls' else self._rpim(idx, ra, rb)
#@elif imls
        return self._mls(idx, ra, rb)
#@else
        return self._rpim(idx, ra, rb)
#@end
#@end
#@if imls

    def _mls(self, idx, ra, rb):
        """Moving least squares with the truncated Gaussian weight exp(-(r / (c d))^2) and the basis
        p(z_K - z) = [1, da, db, da^2, da db, db^2][:m], centred at the evaluation point."""
        n, m = len(idx), self.m
        if n < m:
            return None
        cd = self.c * self.d
        s2 = 1 / (cd * cd)
        w = np.exp(-(ra * ra + rb * rb) * s2)
        wa, wb = 2 * s2 * w * ra, 2 * s2 * w * rb                 # dw/da and dw/db at the evaluation point
        P = np.stack([np.ones(n), ra, rb, ra * ra, ra * rb, rb * rb], axis=1)[:, :m]
        A = (P.T * w) @ P                                         # moment matrix [A] = sum w_K {p_K}{p_K}^T
        Aa, Ab = (P.T * wa) @ P, (P.T * wb) @ P
        L = cholesky(A)
        if L is None:
            return None
        e1 = np.zeros(m)
        e1[0] = 1.0
        mu = chol_solve(L, e1)                                    # [A]{mu} = {e1}
        ta, tb = -Aa @ mu, -Ab @ mu                               # d{p}/da - d[A]/da {mu}, the centre held fixed
        ta[1] += 1.0
        tb[2] += 1.0
        mu_a, mu_b = chol_solve(L, ta), chol_solve(L, tb)
        Pmu = P @ mu
        return idx, w * Pmu, wa * Pmu + w * (P @ mu_a), wb * Pmu + w * (P @ mu_b)
#@end
#@if irpim

    def _rpim(self, idx, ra, rb):
        """Radial point interpolation: multiquadrics at the nodes plus a linear polynomial centred at the point."""
        n, m = len(idx), self.m
        if n < max(1, m):
            return None
        G = np.zeros((n + m, n + m))                              # [A] = [[R0, P0], [P0^T, 0]]
        dx, dy = ra[:, None] - ra[None, :], rb[:, None] - rb[None, :]
        G[:n, :n] = multiquadric(dx * dx + dy * dy)[0]
        P = np.stack([np.ones(n), ra, rb], axis=1)[:, :m]
        G[:n, n:], G[n:, :n] = P, P.T
        R, g = multiquadric(ra * ra + rb * rb)
        rhs = np.zeros((n + m, 3))
        rhs[:n, 0], rhs[:n, 1], rhs[:n, 2] = R, -g * ra, -g * rb    # {R}, d{R}/da, d{R}/db at the point
        rhs[n, 0] = 1.0
        if m > 1:
            rhs[n + 1, 1] = 1.0
        if m > 2:
            rhs[n + 2, 2] = 1.0
        try:
            sol = np.linalg.solve(G, rhs)                         # N = first n entries of [A]^-1 {R; p}, [A] symmetric
        except np.linalg.LinAlgError:
            return None
        if not np.all(np.isfinite(sol)):
            return None
        return idx, sol[:n, 0], sol[:n, 1], sol[:n, 2]
#@end


#@end
#@if chol
def cholesky(A):
    """Cholesky factor L of a small symmetric matrix ([A] = [L][L]^T), or None when [A] is not positive definite
    (too few nodes in the support, or nodes on one line or one conic)."""
    m = A.shape[0]
    L = np.zeros((m, m))
    scale = max(0.0, max(A[i, i] for i in range(m)))
    for j in range(m):
        s = A[j, j] - L[j, :j] @ L[j, :j]
        if not s > 1e-12 * scale:
            return None
        L[j, j] = math.sqrt(s)
        for i in range(j + 1, m):
            L[i, j] = (A[i, j] - L[i, :j] @ L[j, :j]) / L[j, j]
    return L


def chol_solve(L, b):
    """Solve [L][L]^T {x} = {b}: forward, then backward substitution."""
    m = len(b)
    y = np.zeros(m)
    for i in range(m):
        y[i] = (b[i] - L[i, :i] @ y[:i]) / L[i, i]
    for i in range(m - 1, -1, -1):
        y[i] = (y[i] - L[i + 1:, i] @ y[i + 1:]) / L[i, i]
    return y


#@end
# ==================================================================================================
# {{sec}}. The geometry representation: the map (xi, eta) -> (x, y){{ref:map}} and its Jacobian{{ref:jac}}
# ==================================================================================================
#@if geom=nurbs
class Geometry:
    """The exact rational map of the refined NURBS patch (Section 4)."""
    kind = 'nurbs'

    def __init__(self, S0, Sr, level):
        self.Sr = Sr
        self.du, self.dv = distinct(Sr.U), distinct(Sr.V)       # the knot lines: edges of the integration cells

    def map(self, u, v, su=1, sv=1):
        """[x, y, x_xi, y_xi, x_eta, y_eta]."""
        return self.Sr.eval(u, v, su, sv)


#@end
#@if geom=fe
class Geometry:
    """A mesh of Lagrange elements (Q4 or Q9) whose nodes are points of the exact patch{{ref:femap}} (Section 4).
    Between the nodes a curved boundary is replaced by chords (Q4) or parabolas (Q9)."""
    kind = 'fe'

    def __init__(self, S0, Sr, level):
        self.order = GEOMETRY_ORDER
        self.du, self.dv = distinct(Sr.U), distinct(Sr.V)       # element edges = knot lines of the refined patch
        self.M = Mesh(S0, 2 ** level, self.order)

    def map(self, u, v, su=1, sv=1):
        """[x, y, x_xi, y_xi, x_eta, y_eta] through the element that contains (u, v)."""
        o, M = self.order, self.M
        ei, ej = locate(self.du, u, su), locate(self.dv, v, sv)
        u0, u1, v0, v1 = self.du[ei], self.du[ei + 1], self.dv[ej], self.dv[ej + 1]
        s = max(-1.0, min(1.0, -1 + 2 * (u - u0) / (u1 - u0)))   # parent coordinates{{ref:two}}
        t = max(-1.0, min(1.0, -1 + 2 * (v - v0) / (v1 - v0)))
        La, Da = lagrange_1d(o, s)
        Lb, Db = lagrange_1d(o, t)
        x = y = xs = ys = xt = yt = 0.0
        for a in range(o + 1):
            for b in range(o + 1):
                k = (ei * o + a) * M.J + ej * o + b
                X, Y = M.X[k], M.Y[k]
                x += La[a] * Lb[b] * X; y += La[a] * Lb[b] * Y
                xs += Da[a] * Lb[b] * X; ys += Da[a] * Lb[b] * Y
                xt += La[a] * Db[b] * X; yt += La[a] * Db[b] * Y
        ku, kv = 2 / (u1 - u0), 2 / (v1 - v0)                    # d(parent)/d(parameter)
        return np.array([x, y, xs * ku, ys * ku, xt * kv, yt * kv])


#@end
#@if geom=mf
#@if gbasis=rbf
class RBFMap:
    """RBF interpolation of the node coordinates (multiquadrics plus a polynomial, as RPIM), support radius d.
    The interpolant depends only on the set of nodes in the support, so its coefficients are solved once per set."""

    def __init__(self, lat, X, Y, nt, d):
        self.ix = IndexApproximation(lat, 'rpim', nt, d)       # only its gather() is used
        self.lat, self.X, self.Y, self.nt = lat, X, Y, nt
        self.cache = {}

    def _coefficients(self, idx):
        lat, nt, n = self.lat, self.nt, len(idx)
        ak, bk = lat.A[idx], lat.B[idx]
        a0, b0 = ak[0], bk[0]                                    # polynomial centred on the first node of the set
        G = np.zeros((n + nt, n + nt))
        da, db = ak[:, None] - ak[None, :], bk[:, None] - bk[None, :]
        G[:n, :n] = multiquadric(da * da + db * db)[0]
        pa, pb = ak - a0, bk - b0
        P = np.stack([np.ones(n), pa, pb, pa * pa, pa * pb, pb * pb], axis=1)[:, :nt]
        G[:n, n:], G[n:, :n] = P, P.T
        rhs = np.zeros((n + nt, 2))
        rhs[:n, 0], rhs[:n, 1] = self.X[idx], self.Y[idx]
        try:
            c = np.linalg.solve(G, rhs)
        except np.linalg.LinAlgError:
            return None
        return ak, bk, a0, b0, c

    def at(self, a, b, sa=1, sb=1):
        """[x, y, x_a, y_a, x_b, y_b] at the index point (a, b), or None."""
        idx, _, _ = self.ix.gather(a, b, sa, sb)
        if len(idx) < max(1, self.nt):
            return None
        key = tuple(idx)
        if key not in self.cache:
            self.cache[key] = self._coefficients(idx)
        if self.cache[key] is None:
            return None
        ak, bk, a0, b0, c = self.cache[key]
        n = len(idx)
        da, db = a - ak, b - bk
        R, g = multiquadric(da * da + db * db)
        out = np.array([c[:n, 0] @ R, c[:n, 1] @ R, c[:n, 0] @ (g * da), c[:n, 1] @ (g * da),
                        c[:n, 0] @ (g * db), c[:n, 1] @ (g * db)])
        pa, pb = a - a0, b - b0
        p = np.array([1, pa, pb, pa * pa, pa * pb, pb * pb])[:self.nt]
        p_a = np.array([0, 1, 0, 2 * pa, pb, 0])[:self.nt]
        p_b = np.array([0, 0, 1, 0, pa, 2 * pb])[:self.nt]
        ux, uy = c[n:, 0], c[n:, 1]
        return out + np.array([ux @ p, uy @ p, ux @ p_a, uy @ p_a, ux @ p_b, uy @ p_b])


#@end
class Geometry:
#@if gbasis=rbf
    """Meshfree map: nodes on the exact patch at the points of the index lattice and
    x(xi, eta) = sum_K N^geo_K(xi, eta) x_K{{ref:mfmap}}, by RBF interpolation built in the index space (Section 4).
    Its polynomial order is the lowest one whose boundary error the next order does not at least halve."""
#@else
    """Meshfree map: nodes on the exact patch at the points of the index lattice and
    x(xi, eta) = sum_K N^geo_K(xi, eta) x_K{{ref:mfmap}}, by MLS built in the index space (Section 4).
    Its basis is the lowest order whose boundary error the next order does not at least halve."""
#@end
    kind = 'mf'

    def __init__(self, S0, Sr, level):
        m = 2 ** level
        self.S0 = S0
        self.du, self.dv = distinct(Sr.U), distinct(Sr.V)
        self.M = Mesh(S0, m, 1)
        self.ax = IndexAxis(distinct(S0.U), m, c0_knots(S0.p, S0.U))
        self.ay = IndexAxis(distinct(S0.V), m, c0_knots(S0.q, S0.V))
        self.lat = Lattice(self.ax, self.ay)
        k = self.lat.LI * self.M.J + self.lat.LJ
        self.X, self.Y = self.M.X[k], self.M.Y[k]                 # node coordinates in lattice order
        self.errors = {}
        for order in (1, 2):
            self.approx = self._approximation(order)
            self.errors[order] = self.boundary_error()
        e1, e2 = self.errors[1], self.errors[2]
        self.auto_order = 1 if (e1 <= 1e-10 or not e2 < 0.5 * e1) else 2
        self.order = GEOMETRY_MAP_ORDER or self.auto_order
        self.approx = self._approximation(self.order)

    def _approximation(self, order):
        nt = 6 if order == 2 else 3
#@if gbasis=rbf
        return RBFMap(self.lat, self.X, self.Y, nt, 3.0)
#@else
        return IndexApproximation(self.lat, 'mls', nt, 2.5, 0.3)
#@end

    def map(self, u, v, su=1, sv=1):
        """[x, y, x_xi, y_xi, x_eta, y_eta]; NaN where the approximation fails."""
        a, b = self.ax.index(u), self.ay.index(v)
#@if gbasis=rbf
        out = self.approx.at(a, b, su, sv)
        if out is None:
            return np.full(6, np.nan)
#@else
        res = self.approx.at(a, b, su, sv)
        if res is None:
            return np.full(6, np.nan)
        idx, phi, da, db = res
        X, Y = self.X[idx], self.Y[idx]
        out = np.array([phi @ X, phi @ Y, da @ X, da @ Y, db @ X, db @ Y])
#@end
        ka, kb = 1 / self.ax.dparam(a, su), 1 / self.ay.dparam(b, sv)    # index derivatives -> parameter derivatives
        out[2:4] *= ka
        out[4:6] *= kb
        return out

    def boundary_error(self):
        """Largest distance between the represented and the exact boundary at equal (xi, eta), divided by the
        diagonal of the bounding box (41 samples per edge)."""
        ns, e = 40, 0.0
        lo, hi = np.array([np.inf, np.inf]), np.array([-np.inf, -np.inf])
        for i in range(ns + 1):
            for j in range(ns + 1):
                if 0 < i < ns and 0 < j < ns:
                    continue
                u, v, su, sv = i / ns, j / ns, -1 if i == ns else 1, -1 if j == ns else 1
                o, p = self.S0.eval(u, v, su, sv), self.map(u, v, su, sv)
                lo, hi = np.minimum(lo, o[:2]), np.maximum(hi, o[:2])
                d = math.hypot(p[0] - o[0], p[1] - o[1])
                e = max(e, d) if math.isfinite(d) else math.inf
        return e / math.hypot(*(hi - lo))


#@end
# ==================================================================================================
# {{sec}}. The field: shape functions N_J and their derivatives (Section 5)
# ==================================================================================================
#@if field=nurbs
class Field:
#@if geom=nurbs
    """NURBS basis of the refined patch (the functions of the geometry): N_J = N_{k,p}(xi) M_{l,q}(eta) w_kl / W,
    J = k * n_eta + l. The nodes are drawn at the images of the Greville points; the unknowns are control variables."""
#@else
    """B-spline basis of the refined knot vectors (all weights 1): N_J = N_{k,p}(xi) M_{l,q}(eta), J = k * n_eta + l.
    The nodes are drawn at the images of the Greville points; the unknowns are control variables."""
#@end
    kind = 'nurbs'

    def __init__(self, Sr, rational):
        self.S, self.rational = Sr, rational
        self.n = Sr.nu * Sr.nv
        self.gu, self.gv = greville(Sr.p, Sr.U), greville(Sr.q, Sr.V)
        self.nodes_uv = [(gu, gv) for gu in self.gu for gv in self.gv]

    def at(self, u, v, su=1, sv=1):
        """(idx, N, dN/dxi, dN/deta) of the (p + 1)(q + 1) functions that are non-zero at (u, v)."""
        S = self.S
        p, q, nv = S.p, S.q, S.nv
        iu, iv = find_span(S.nu, p, u, S.U, su), find_span(nv, q, v, S.V, sv)
        Nu, Du = basis_funs(iu, u, p, S.U)
        Nv, Dv = basis_funs(iv, v, q, S.V)
        idx, n0, n1, n2 = [], [], [], []
        for a in range(p + 1):
            for b in range(q + 1):
                k = (iu - p + a) * nv + iv - q + b
                w = S.P[k, 2] if self.rational else 1.0
                idx.append(k); n0.append(Nu[a] * Nv[b] * w); n1.append(Du[a] * Nv[b] * w); n2.append(Nu[a] * Dv[b] * w)
        n0, n1, n2 = np.array(n0), np.array(n1), np.array(n2)
        W, Wu, Wv = n0.sum(), n1.sum(), n2.sum()
        R = n0 / W                                                # quotient rule: R = N w / W
        return np.array(idx), R, (n1 - Wu * R) / W, (n2 - Wv * R) / W


#@end
#@if field=fe
class Field:
    """Lagrange elements (Q4 or Q9) on the cell partition of the parameter square: nodes at the cell corners (and, for
    Q9, at the edge mid-points and centres), numbered i * J + j. The unknowns are nodal values."""
    kind = 'fe'

    def __init__(self, du, dv, order):
        self.du, self.dv, self.order = du, dv, order
        o = order
        self.us = [du[i] + (du[i + 1] - du[i]) * k / o for i in range(len(du) - 1) for k in range(o)] + [du[-1]]
        self.vs = [dv[j] + (dv[j + 1] - dv[j]) * k / o for j in range(len(dv) - 1) for k in range(o)] + [dv[-1]]
        self.I, self.J = len(self.us), len(self.vs)
        self.n = self.I * self.J
        self.nodes_uv = [(u, v) for u in self.us for v in self.vs]

    def at(self, u, v, su=1, sv=1):
        """(idx, N, dN/dxi, dN/deta) of the (order + 1)^2 functions of the cell that contains (u, v)."""
        o = self.order
        ei, ej = locate(self.du, u, su), locate(self.dv, v, sv)
        u0, u1, v0, v1 = self.du[ei], self.du[ei + 1], self.dv[ej], self.dv[ej + 1]
        s, t = -1 + 2 * (u - u0) / (u1 - u0), -1 + 2 * (v - v0) / (v1 - v0)
        ku, kv = 2 / (u1 - u0), 2 / (v1 - v0)                    # chain rule through the affine map
        La, Da = lagrange_1d(o, s)
        Lb, Db = lagrange_1d(o, t)
        idx, n0, n1, n2 = [], [], [], []
        for a in range(o + 1):
            for b in range(o + 1):
                idx.append((ei * o + a) * self.J + ej * o + b)
                n0.append(La[a] * Lb[b]); n1.append(Da[a] * Lb[b] * ku); n2.append(La[a] * Db[b] * kv)
        return np.array(idx), np.array(n0), np.array(n1), np.array(n2)


#@end
#@if field=mf & fspace=param
class Field:
#@if fbasis=rpim
    """Meshfree RPIM (multiquadrics plus a linear polynomial) built on the node lattice in the index space of the
    parameter square, support radius ALPHA node spacings. The functions interpolate: the unknowns are nodal values."""
#@else
    """Meshfree MLS (quadratic basis, truncated Gaussian weight) built on the node lattice in the index space of the
    parameter square, support radius ALPHA node spacings. The functions do not interpolate: the unknowns are
    coefficients, not nodal values."""
#@end
    kind = 'mf'

    def __init__(self, S0, level):
        m = 2 ** level
        self.ax = IndexAxis(distinct(S0.U), m, c0_knots(S0.p, S0.U))
        self.ay = IndexAxis(distinct(S0.V), m, c0_knots(S0.q, S0.V))
        self.lat = Lattice(self.ax, self.ay)
        self.n = self.lat.nn
#@if fbasis=rpim
        self.approx = IndexApproximation(self.lat, 'rpim', 3, ALPHA)
#@else
        self.approx = IndexApproximation(self.lat, 'mls', 6, ALPHA, 0.3)
#@end
        self.nodes_uv = [(self.ax.param(self.lat.A[k], 1), self.ay.param(self.lat.B[k], 1)) for k in range(self.n)]

    def at(self, u, v, su=1, sv=1):
        """(idx, N, dN/dxi, dN/deta) at (u, v), or None where the construction fails."""
        a, b = self.ax.index(u), self.ay.index(v)
        res = self.approx.at(a, b, su, sv)
        if res is None:
            return None
        idx, phi, da, db = res
        return idx, phi, da / self.ax.dparam(a, su), db / self.ay.dparam(b, sv)


#@end
#@if phys
def boundary_loop(M):
    """Node numbers around the boundary of the lattice: eta = 0, xi = 1, eta = 1, xi = 0 (counter-clockwise)."""
    I, J = M.I, M.J
    return ([i * J for i in range(I - 1)] + [(I - 1) * J + j for j in range(J - 1)]
            + [i * J + J - 1 for i in range(I - 1, 0, -1)] + [j for j in range(J - 1, 0, -1)])


def real_edges(M, loop):
    """Segments of the boundary loop, without collapsed edges and without seams (an edge met twice, in opposite
    senses)."""
    n, tol = len(loop), 1e-10

    def same(a, b):
        return abs(M.X[a] - M.X[b]) < tol and abs(M.Y[a] - M.Y[b]) < tol
    E = [(loop[e], loop[(e + 1) % n]) for e in range(n)]
    return [E[e] for e in range(n) if not same(*E[e])
            and not any(f != e and same(E[f][0], E[e][1]) and same(E[f][1], E[e][0]) for f in range(n))]


def in_polygon(X, Y, loop, x, y):
    """Even-odd rule (a seam traversed twice cancels)."""
    inside, n = False, len(loop)
    for k in range(n):
        xi, yi, xj, yj = X[loop[k]], Y[loop[k]], X[loop[k - 1]], Y[loop[k - 1]]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
    return inside


def node_spacing(M, k):
    """Largest distance from node k to its lattice neighbours."""
    i, j, h = k // M.J, k % M.J, 0.0
    for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        a, b = i + di, j + dj
        if 0 <= a < M.I and 0 <= b < M.J:
            h = max(h, math.hypot(M.X[a * M.J + b] - M.X[k], M.Y[a * M.J + b] - M.Y[k]))
    return h


def visibility_polygon(M, loop, edges, geo, sub=4):
    """The boundary used by the visibility criterion. Per interval between two boundary nodes, `sub` samples of the
    boundary of the geometry representation (replaced by the chord where it bends inward); then every vertex is moved
    outward by 3 % of the local node spacing, so that points on the boundary itself stay inside.
    Returns the vertices (X, Y) and the boundary segments as rows [x0, y0, x1, y1]."""
    real = set(edges)
    n = len(loop)
    area = sum(M.X[loop[e]] * M.Y[loop[(e + 1) % n]] - M.X[loop[(e + 1) % n]] * M.Y[loop[e]] for e in range(n))
    sg = 1 if area > 0 else -1                                    # +1: counter-clockwise, outward normal (dy, -dx)
    X, Y, E, H = [], [], [], []
    for e in range(n):
        a, b = loop[e], loop[(e + 1) % n]
        pa, pb = (M.us[a // M.J], M.vs[a % M.J]), (M.us[b // M.J], M.vs[b % M.J])
        cx, cy = M.X[b] - M.X[a], M.Y[b] - M.Y[a]
        Lab = math.hypot(cx, cy)
        nx0, ny0 = (sg * cy / Lab, -sg * cx / Lab) if Lab else (0.0, 0.0)
        first = len(X)
        X.append(M.X[a]); Y.append(M.Y[a]); H.append(Lab)
        for s in range(1, sub):
            u, v = pa[0] + (pb[0] - pa[0]) * s / sub, pa[1] + (pb[1] - pa[1]) * s / sub
            qx, qy = M.X[a] + cx * s / sub, M.Y[a] + cy * s / sub
            o = geo.map(u, v, -1 if u >= 1 else 1, -1 if v >= 1 else 1)
            if (o[0] - qx) * nx0 + (o[1] - qy) * ny0 >= 0:          # the boundary bulges outward: keep it
                X.append(o[0]); Y.append(o[1])
            else:                                                 # it bends inward: the chord
                X.append(qx); Y.append(qy)
            H.append(Lab)
        if (a, b) in real:
            E.extend([k, k + 1] for k in range(first, first + sub))
    nv = len(X)
    for ed in E:
        ed[1] %= nv
    H = [min(H[k], H[k - 1] or H[k]) for k in range(nv)]         # the shorter of the two intervals at the vertex
    NX, NY = np.zeros(nv), np.zeros(nv)
    for e0, e1 in E:
        dx, dy = X[e1] - X[e0], Y[e1] - Y[e0]
        L = math.hypot(dx, dy)
        if not L:
            continue
        nx, ny = sg * dy / L, -sg * dx / L
        NX[e0] += nx; NY[e0] += ny; NX[e1] += nx; NY[e1] += ny
    X2, Y2 = list(X), list(Y)
    for k in range(nv):
        m = math.hypot(NX[k], NY[k])
        if not m:
            continue
        mx, my = NX[k] / m, NY[k] / m
        e0, e1 = next(ed for ed in E if ed[0] == k or ed[1] == k)
        ex, ey = X[e1] - X[e0], Y[e1] - Y[e0]
        el = math.hypot(ex, ey) or 1.0
        c = max(0.5, mx * sg * ey / el - my * sg * ex / el)        # keeps the offset normal to an edge at a corner
        off = 0.03 * H[k] / c
        X2[k], Y2[k] = X[k] + off * mx, Y[k] + off * my
    X2, Y2 = np.array(X2), np.array(Y2)
    seg = np.array([[X2[e0], Y2[e0], X2[e1], Y2[e1]] for e0, e1 in E]).reshape(-1, 4)
    return X2, Y2, seg


def quartic(r):
    """Quartic spline weight w(s) = 1 - 6 s^2 + 8 s^3 - 3 s^4 for s <= 1 (0 beyond), and dw/ds."""
    if r >= 1:
        return 0.0, 0.0
    r2 = r * r
    return 1 - 6 * r2 + 8 * r2 * r - 3 * r2 * r2, -12 * r + 24 * r2 - 12 * r2 * r


class Field:
    """Meshfree MLS built directly in (x, y), as in the element-free Galerkin method (Section 5): quadratic basis,
    quartic spline weight with the support radius d_K = ALPHA h_K, and the visibility criterion."""
    kind = 'mf'

    def __init__(self, S0, level, geo):
        self.M = Mesh(S0, 2 ** level, 1)
        self.n = self.M.nn
        loop = boundary_loop(self.M)
        self.poly_x, self.poly_y, self.poly_seg = visibility_polygon(self.M, loop, real_edges(self.M, loop), geo)
        self.poly_loop = list(range(len(self.poly_x)))
        self.d = np.array([ALPHA * node_spacing(self.M, k) for k in range(self.n)])
        self.hbar = float(np.mean(self.d / ALPHA))                 # mean node spacing: scales the basis
        self.nodes_xy = [(self.M.X[k], self.M.Y[k]) for k in range(self.n)]

    def visible(self, x0, y0, x1, y1, inside0):
        """True when the segment from (x0, y0) to (x1, y1) crosses no boundary segment and stays inside."""
        S = self.poly_seg
        cx, cy, dx, dy = S[:, 0], S[:, 1], S[:, 2], S[:, 3]
        d1 = (dx - cx) * (y0 - cy) - (dy - cy) * (x0 - cx)
        d2 = (dx - cx) * (y1 - cy) - (dy - cy) * (x1 - cx)
        d3 = (x1 - x0) * (cy - y0) - (y1 - y0) * (cx - x0)
        d4 = (x1 - x0) * (dy - y0) - (y1 - y0) * (dx - x0)
        if np.any((d1 * d2 < 0) & (d3 * d4 < 0)):
            return False
        return inside0 or in_polygon(self.poly_x, self.poly_y, self.poly_loop, (x0 + x1) / 2, (y0 + y1) / 2)

    def at_xy(self, x, y):
        """(idx, N, dN/dx, dN/dy) at the physical point (x, y), or None where the construction fails."""
        M, hb = self.M, self.hbar
        inside0 = in_polygon(self.poly_x, self.poly_y, self.poly_loop, x, y)
        r_all = np.hypot(M.X - x, M.Y - y)
        idx, w, wx, wy, P = [], [], [], [], []
        for k in np.nonzero(r_all < self.d)[0]:
            dx, dy, r, d = M.X[k] - x, M.Y[k] - y, r_all[k], self.d[k]
            if r > 1e-12 * d and not self.visible(x, y, M.X[k], M.Y[k], inside0):
                continue
            wk, dw = quartic(r / d)
            dw /= d
            rr = r if r > 1e-300 else 1e-300
            sx, sy = dx / hb, dy / hb                             # scaled local coordinates
            idx.append(k); w.append(wk); wx.append(-dw * dx / rr); wy.append(-dw * dy / rr)
            P.append([1, sx, sy, sx * sx, sx * sy, sy * sy])
        if len(idx) < 6:
            return None
        w, wx, wy, P = np.array(w), np.array(wx), np.array(wy), np.array(P, dtype=float)
        A, Ax, Ay = (P.T * w) @ P, (P.T * wx) @ P, (P.T * wy) @ P
        L = cholesky(A)
        if L is None:
            return None
        e1 = np.zeros(6)
        e1[0] = 1.0
        mu = chol_solve(L, e1)
        tx, ty = -Ax @ mu, -Ay @ mu
        tx[1] += 1 / hb
        ty[2] += 1 / hb
        mux, muy = chol_solve(L, tx), chol_solve(L, ty)
        Pmu = P @ mu
        return np.array(idx), w * Pmu, wx * Pmu + w * (P @ mux), wy * Pmu + w * (P @ muy)


#@end
def shape_at(model, u, v, su=1, sv=1, o=None):
    """Shape functions with physical derivatives at the parameter point (u, v): (idx, N, dN/dx, dN/dy), or None.
    o = the geometry map at the point, when it is already known."""
    if o is None:
        o = model.geo.map(u, v, su, sv)
#@if phys
    return model.field.at_xy(o[0], o[1])                          # built in (x, y): the derivatives are physical
#@else
    res = model.field.at(u, v, su, sv)
    if res is None:
        return None
    idx, phi, d1, d2 = res
    det = o[2] * o[5] - o[4] * o[3]
    # physical derivatives through the inverse Jacobian{{ref:dNx}}
    return idx, phi, (o[5] * d1 - o[3] * d2) / det, (-o[4] * d1 + o[2] * d2) / det
#@end


# ==================================================================================================
# {{sec}}. The model: geometry, field, nodes and integration cells
# ==================================================================================================
class Model:

    def __init__(self):
        self.S0 = Patch(DEGREES[0], DEGREES[1], KNOTS_XI, KNOTS_ETA, CONTROL_POINTS)
#@if geom=mf | field=mf
        self.level = max(1, LEVEL)          # meshfree maps and fields need two node intervals per knot span
#@else
        self.level = LEVEL
#@end
        self.Sr = refine(self.S0, self.level)
        self.geo = Geometry(self.S0, self.Sr, self.level)
#@if field=nurbs
        self.field = Field(self.Sr, rational=(GEOMETRY == 'nurbs'))
#@end
#@if field=fe
        self.field = Field(self.geo.du, self.geo.dv, FIELD_ORDER)
#@end
#@if field=mf & fspace=param
        self.field = Field(self.S0, self.level)
#@end
#@if phys
        self.field = Field(self.S0, self.level, self.geo)
#@end
        self.dof = 1 if PDE == 'heat' else 2
        self.n = self.field.n * self.dof                          # unknowns
        # physical positions of the nodes of the field
#@if phys
        self.xy = list(self.field.nodes_xy)
#@else
        self.xy = [tuple(self.geo.map(u, v, -1 if u >= 1 else 1, -1 if v >= 1 else 1)[:2])
                   for u, v in self.field.nodes_uv]
#@end
        # integration cells: the knot spans of the refined patch (rectangles of the parameter square)
        du, dv = self.geo.du, self.geo.dv
        self.cells = [(du[i], du[i + 1], dv[j], dv[j + 1]) for i in range(len(du) - 1) for j in range(len(dv) - 1)]
        self.ng = max(1, min(6, NG))
        self.bc = dict(BC)


def cell_points(model, cell):
    """Gauss points of an integration cell: (u, v, w, o), w = W_a W_b (du dv / 4) and o = the geometry map."""
    u0, u1, v0, v1 = cell
    pts, wts = GAUSS[model.ng]
    hu, hv = (u1 - u0) / 2, (v1 - v0) / 2
    out = []
    for a in range(len(pts)):
        for b in range(len(pts)):
            u, v = u0 + hu * (1 + pts[a]), v0 + hv * (1 + pts[b])
            out.append((u, v, wts[a] * wts[b] * hu * hv, model.geo.map(u, v)))
    return out


#@if form=galerkin
def edge_normal(geo, tag, u, v):
    """Outward unit normal (nx, ny) and length factor |dGamma/dt| on a boundary edge{{ref:nedge}}: the tangent of the
    counter-clockwise boundary, turned clockwise by a right angle (det J > 0 keeps the orientation)."""
    o = geo.map(u, v, -1 if tag == 's1' else 1, -1 if tag == 't1' else 1)
    if tag == 't0':
        tx, ty = o[2], o[3]
    elif tag == 's1':
        tx, ty = o[4], o[5]
    elif tag == 't1':
        tx, ty = -o[2], -o[3]
    else:
        tx, ty = -o[4], -o[5]
    L = math.hypot(tx, ty) or 1.0
    return ty / L, -tx / L, L


def edge_pieces(model, tag):
    """The pieces of a boundary edge between consecutive knot lines of the refined patch."""
    d = model.geo.dv if tag in ('s0', 's1') else model.geo.du
    return [(d[k], d[k + 1]) for k in range(len(d) - 1)]


def edge_points(model, tag, t0, t1):
    """Gauss points on the piece [t0, t1] of a boundary edge: (u, v, su, sv, w, nx, ny), w including |dGamma/dt|."""
    pts, wts = GAUSS[max(2, model.ng)]
    h, out = (t1 - t0) / 2, []
    for a in range(len(pts)):
        t = t0 + h * (1 + pts[a])
        u = 0.0 if tag == 's0' else 1.0 if tag == 's1' else t
        v = 0.0 if tag == 't0' else 1.0 if tag == 't1' else t
        nx, ny, L = edge_normal(model.geo, tag, u, v)
        out.append((u, v, -1 if tag == 's1' else 1, -1 if tag == 't1' else 1, wts[a] * h * L, nx, ny))
    return out


#@end
#@if pde=stress
def material():
    """Plane-stress material matrix [E] in the Voigt order (xx, yy, xy){{ref:Emat}}."""
    c = E_MODULUS / (1 - POISSON * POISSON)
    return np.array([[c, c * POISSON, 0.0], [c * POISSON, c, 0.0], [0.0, 0.0, c * (1 - POISSON) / 2]])


#@end
def essential_nodes(model):
    """Nodes of the field that lie on an essential edge."""
    f, out, tol = model.field, [], 1e-9
    for k in range(f.n):
#@if phys
        i, j = k // f.M.J, k % f.M.J
        on = ((i == 0 and model.bc['s0'] == 'ess') or (i == f.M.I - 1 and model.bc['s1'] == 'ess')
              or (j == 0 and model.bc['t0'] == 'ess') or (j == f.M.J - 1 and model.bc['t1'] == 'ess'))
#@else
        u, v = f.nodes_uv[k]
        on = ((u < tol and model.bc['s0'] == 'ess') or (u > 1 - tol and model.bc['s1'] == 'ess')
              or (v < tol and model.bc['t0'] == 'ess') or (v > 1 - tol and model.bc['t1'] == 'ess'))
#@end
        if on:
            out.append(k)
    return out


def prescribed():
    """The prescribed value(s) on Gamma_D, one per unknown of a node."""
#@if pde=heat
    return [PRESCRIBED_T]
#@else
    return list(PRESCRIBED_U)
#@end


#@if form=galerkin
# ==================================================================================================
# {{sec}}. Galerkin assembly, cell by cell (Section 6)
# ==================================================================================================
def local_matrix(model, cell):
    """Local matrix [k^e]{{ref:loc}} and local source vector of one cell, over the union of the shape functions met at
    its Gauss points; each entry is a sum over the Gauss points{{ref:gsum}}.
    Returns (nodes, ke, qe, bad), nodes = global node numbers in local order (order of first appearance)."""
    dof, per, nodes, pos, bad = model.dof, [], [], {}, 0
    for u, v, w, o in cell_points(model, cell):
        res = shape_at(model, u, v, 1, 1, o)
        if res is None:
            bad += 1
            continue
        for I in res[0]:
            if I not in pos:
                pos[I] = len(nodes)
                nodes.append(int(I))
        per.append((res, w * (o[2] * o[5] - o[4] * o[3])))        # w_g = det[J] (du dv / 4) W_a W_b
    nl = len(nodes) * dof
    ke, qe = np.zeros((nl, nl)), np.zeros(nl)
#@if pde=stress
    D = material()
#@end
    for (idx, phi, gx, gy), wq in per:
        loc = np.array([pos[I] for I in idx])
#@if pde=heat
        # k_ij += k (dN_i/dx dN_j/dx + dN_i/dy dN_j/dy) w_g
        ke[np.ix_(loc, loc)] += wq * CONDUCTIVITY * (np.outer(gx, gx) + np.outer(gy, gy))
        if SOURCE:
            qe[loc] += wq * phi * HEAT_SOURCE
#@else
        # block (i, j) += t [B_i]^T [E] [B_j] w_g, [B_J] = [[dN_J/dx, 0], [0, dN_J/dy], [dN_J/dy, dN_J/dx]]{{ref:BJ}}
        rows = np.stack([2 * loc, 2 * loc + 1], axis=1).ravel()
        B = np.zeros((3, 2 * len(idx)))
        B[0, 0::2], B[1, 1::2], B[2, 0::2], B[2, 1::2] = gx, gy, gy, gx
        ke[np.ix_(rows, rows)] += wq * THICKNESS * (B.T @ D @ B)
        if SOURCE:
            qe[2 * loc] += wq * THICKNESS * phi * BODY_FORCE[0]
            qe[2 * loc + 1] += wq * THICKNESS * phi * BODY_FORCE[1]
#@end
    return nodes, ke, qe, bad


def assemble(model):
    """[K] = the local matrices added at the global rows and columns I(e, i), cell by cell, and {R} = {Q} + {B}: the
    source and the natural condition on the loaded edges{{ref:edge}}. Returns (K, R, failed points)."""
    n, dof = model.n, model.dof
    K, R, bad = np.zeros((n, n)), np.zeros(n), 0
    for cell in model.cells:
        nodes, ke, qe, b = local_matrix(model, cell)
        g = np.array([dof * I + c for I in nodes for c in range(dof)], dtype=int)    # local -> global unknowns
        K[np.ix_(g, g)] += ke
        R[g] += qe
        bad += b
    for tag in EDGES:
        if model.bc[tag] != 'nat':
            continue
        for t0, t1 in edge_pieces(model, tag):
            for u, v, su, sv, w, nx, ny in edge_points(model, tag, t0, t1):
                res = shape_at(model, u, v, su, sv)
                if res is None:
                    bad += 1
                    continue
                idx, phi = res[0], res[1]
#@if pde=heat
                R[idx] += w * phi * INFLOW                          # B_I = int N_I q_b dGamma
#@else
                R[2 * idx] += w * THICKNESS * phi * (PULL * nx)     # {B_I} = int N_I {b} t dGamma, {b} = sigma_n {n}
                R[2 * idx + 1] += w * THICKNESS * phi * (PULL * ny)
#@end
    return K, R, bad


#@end
#@if form=div
# ==================================================================================================
# {{sec}}. Divergence form: one cell per unknown, one balance per cell (Sections 3 and 6)
# ==================================================================================================
#@if fspace=param
def dual_cells(model):
    """The cell of node (i, j): a rectangle of the parameter square, around the node coordinates (CELL_LAYOUT 'node')
    or the (i, j) cell of a regular grid over the node indices ('grid'), scaled by GAMMA about its centre and clipped.
    Its sides run bottom, right, top, left (counter-clockwise), each tagged with the boundary edge it lies on."""
    f, cells = model.field, []
#@if field=nurbs
    us, vs, I, J = f.gu, f.gv, f.S.nu, f.S.nv
#@end
#@if field=fe
    us, vs, I, J = f.us, f.vs, f.I, f.J
#@end
#@if field=mf
    I, J = f.lat.I, f.lat.J
    us, vs = [f.ax.param(k, 1) for k in range(I)], [f.ay.param(k, 1) for k in range(J)]
#@end
    gam = GAMMA if GAMMA > 0 else 1.0

    def at(c, s, n):
        """Parameter of the fractional node index s (node i at s = i), linear between the nodes."""
        k = min(int(math.floor(s)), n - 2)
        return c[k] + (s - k) * (c[k + 1] - c[k])

    def extent(c, i, n):
        if CELL_LAYOUT == 'grid':
            # cell i of a regular grid over the node index s in [0, n - 1], mapped to the parameter through the nodes:
            # the regular grid of the parameter square when the nodes are evenly spaced, and node i stays in cell i
            mid, h = (i + 0.5) * (n - 1) / n, gam * (n - 1) / (2 * n)
            lo = -1.0 if mid - h < 0 else at(c, mid - h, n)
            hi = 2.0 if mid + h > n - 1 else at(c, mid + h, n)
        else:
            hl = (c[i] - c[i - 1]) / 2 if i > 0 else 0.0
            hr = (c[i + 1] - c[i]) / 2 if i < n - 1 else 0.0
            lo, hi = c[i] - gam * hl, c[i] + gam * hr
        return max(0.0, lo), min(1.0, hi)
    for k in range(f.n):
#@if field=mf
        i, j = f.lat.LI[k], f.lat.LJ[k]
#@else
        i, j = k // J, k % J
#@end
        u0, u1 = extent(us, i, I)
        v0, v1 = extent(vs, j, J)
        e = 1e-12
        cells.append(dict(node=k, pts=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)],
                          tags=['t0' if v0 <= e else None, 's1' if u1 >= 1 - e else None,
                                't1' if v1 >= 1 - e else None, 's0' if u0 <= e else None]))
    return cells


def side_points(model, cell):
    """Gauss points on the sides of a cell, each side split at the knot lines (the map may have a kink there), with
    n dGamma = (T_y, -T_x) w from the mapped tangent T{{ref:ndg}}: dict(u, v, su, sv, o, nx, ny, length, tag, side)."""
    pts, wts = GAUSS[max(2, model.ng)]
    out, P = [], cell['pts']
    for s in range(4):
        A, B = P[s], P[(s + 1) % 4]
        c = 0 if abs(B[1] - A[1]) < 1e-14 else 1               # 0: the side runs along xi, 1: along eta
        lines = model.geo.du if c == 0 else model.geo.dv
        lo, hi = min(A[c], B[c]), max(A[c], B[c])
        brk = sorted([0.0, 1.0] + [(x - A[c]) / (B[c] - A[c]) for x in lines if lo + 1e-12 < x < hi - 1e-12])
        tx, ty = B[0] - A[0], B[1] - A[1]
        for p in range(len(brk) - 1):
            for g in range(len(pts)):
                r = brk[p] + (brk[p + 1] - brk[p]) * (1 + pts[g]) / 2
                w = wts[g] * (brk[p + 1] - brk[p]) / 2
                u, v = A[0] + r * tx, A[1] + r * ty
                su, sv = -1 if u >= 1 - 1e-12 else 1, -1 if v >= 1 - 1e-12 else 1
                o = model.geo.map(u, v, su, sv)
                Tx, Ty = o[2] * tx + o[4] * ty, o[3] * tx + o[5] * ty     # physical tangent times dt
                out.append(dict(u=u, v=v, su=su, sv=sv, o=o, nx=Ty * w, ny=-Tx * w,
                                length=math.hypot(Tx, Ty) * w, tag=cell['tags'][s], side=s))
    return out


def cell_integral(model, cell, value):
    """Integral of a constant over a cell{{ref:cellint}}: triangles from the centroid, three points each,
    det J at every point."""
    P = cell['pts']
    cx, cy = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)
    tot = 0.0
    for k in range(len(P)):
        A, B = P[k], P[(k + 1) % len(P)]
        ar2 = (A[0] - cx) * (B[1] - cy) - (B[0] - cx) * (A[1] - cy)
        for l1, l2 in ((1 / 6, 1 / 6), (2 / 3, 1 / 6), (1 / 6, 2 / 3)):
            l0 = 1 - l1 - l2
            o = model.geo.map(l0 * cx + l1 * A[0] + l2 * B[0], l0 * cy + l1 * A[1] + l2 * B[1])
            tot += ar2 / 2 / 3 * (o[2] * o[5] - o[4] * o[3]) * value
    return tot


#@else
def dual_cells(model):
    """The dual cell of every node of the lattice, in (x, y): the polygon through the mid-points of the lattice edges
    and the centroids of the lattice cells around the node (and through the node itself on the boundary)."""
    M, cells = model.field.M, []
    I, J = M.I, M.J

    def node(i, j):
        return i * J + j

    def mid(a, b):
        return ((M.X[a] + M.X[b]) / 2, (M.Y[a] + M.Y[b]) / 2)

    def cen(i, j):
        a, b, c, d = node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)
        return ((M.X[a] + M.X[b] + M.X[c] + M.X[d]) / 4, (M.Y[a] + M.Y[b] + M.Y[c] + M.Y[d]) / 4)
    for k in range(M.nn):
        i, j = k // J, k % J
        E, N, W, S = i + 1 < I, j + 1 < J, i > 0, j > 0
        tj = 't0' if j == 0 else 't1' if j == J - 1 else None
        ti = 's0' if i == 0 else 's1' if i == I - 1 else None
        dirs = [(mid(k, node(i + 1, j)), tj) if E else None,          # counter-clockwise from +xi:
                (cen(i, j), None) if E and N else None,                # E, NE, N, NW, W, SW, S, SE
                (mid(k, node(i, j + 1)), ti) if N else None,
                (cen(i - 1, j), None) if W and N else None,
                (mid(k, node(i - 1, j)), tj) if W else None,
                (cen(i - 1, j - 1), None) if W and S else None,
                (mid(k, node(i, j - 1)), ti) if S else None,
                (cen(i, j - 1), None) if E and S else None]
        missing = any(d is None for d in dirs)
        start = next(s for s in range(8) if dirs[s - 1] is None and dirs[s] is not None) if missing else 0
        pts, vt = [], []
        for s in range(8):
            d = dirs[(start + s) % 8]
            if d is not None:
                pts.append(d[0]); vt.append(d[1])
        if missing:                                               # a boundary node closes its own cell
            pts.append((M.X[k], M.Y[k])); vt.append('node')
        tags = []
        for s in range(len(pts)):
            ta, tb, tag = vt[s], vt[(s + 1) % len(pts)], None
            if ta and tb:
                tag = ta if ta == tb else tb if ta == 'node' else ta if tb == 'node' else None
            tags.append(tag)
        cells.append(dict(node=k, pts=pts, tags=tags))
    return cells


def side_points(model, cell):
    """Gauss points on the straight sides of a polygon cell in (x, y), with
    n dGamma = (y_B - y_A, -(x_B - x_A)) dtau{{ref:ndg}}."""
    pts, wts = GAUSS[max(2, model.ng)]
    out, P = [], cell['pts']
    for s in range(len(P)):
        A, B = P[s], P[(s + 1) % len(P)]
        tx, ty = B[0] - A[0], B[1] - A[1]
        for g in range(len(pts)):
            r, w = (1 + pts[g]) / 2, wts[g] / 2
            out.append(dict(x=A[0] + r * tx, y=A[1] + r * ty, nx=ty * w, ny=-tx * w,
                            length=math.hypot(tx, ty) * w, tag=cell['tags'][s], side=s))
    return out


def cell_integral(model, cell, value):
    """Integral of a constant over a polygon cell{{ref:cellint}}: triangles from the centroid, three points each."""
    P = cell['pts']
    cx, cy = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)
    tot = 0.0
    for k in range(len(P)):
        A, B = P[k], P[(k + 1) % len(P)]
        ar2 = (A[0] - cx) * (B[1] - cy) - (B[0] - cx) * (A[1] - cy)
        for _ in range(3):
            tot += ar2 / 2 / 3 * value
    return tot


#@end
def assemble(model):
    """Row I: the flux (heat) or traction (plane stress) of the field through the sides of cell I that are not on
    Gamma_N{{ref:comp}}; known boundary terms and the source go to the right-hand side{{ref:bal2}}. A node on Gamma_D
    gets the collocation row sum_J N_J(x_I) u_J = u_bar{{ref:coll}}. Returns (K, R, failed points, rows)."""
    n, dof, f, ubar = model.n, model.dof, model.field, prescribed()
    K, R, bad, rows = np.zeros((n, n)), np.zeros(n), 0, []
    ess = set(essential_nodes(model))
#@if pde=stress
    D = material()
#@end
    for cell in dual_cells(model):
        I = cell['node']
        pts = side_points(model, cell)
        if I in ess:
#@if phys
            res = f.at_xy(*f.nodes_xy[I])
#@else
            u, v = f.nodes_uv[I]
            res = f.at(u, v, -1 if u >= 1 else 1, -1 if v >= 1 else 1)
#@end
            rows.append(('collocation', pts))
            if res is None:
                bad += 1
                continue
            idx, phi = res[0], res[1]
            for c in range(dof):
                K[dof * I + c, dof * idx + c] += phi
                R[dof * I + c] = ubar[c]
            continue
        for P in pts:
            tag = P['tag']
            if tag and model.bc[tag] != 'ess':                     # a side on Gamma_N: its flux is known
                if model.bc[tag] == 'nat':
#@if pde=heat
                    R[I] -= INFLOW * P['length']
#@else
                    R[2 * I] -= THICKNESS * PULL * P['nx']
                    R[2 * I + 1] -= THICKNESS * PULL * P['ny']
#@end
                continue
#@if phys
            res = f.at_xy(P['x'], P['y'])
#@else
            res = shape_at(model, P['u'], P['v'], P['su'], P['sv'], P['o'])
#@end
            if res is None:
                bad += 1
                continue
            idx, _, gx, gy = res
            nx, ny = P['nx'], P['ny']
#@if pde=heat
            K[I, idx] += CONDUCTIVITY * (gx * nx + gy * ny)        # k (dN_J/dx n_x + dN_J/dy n_y) dGamma
#@else
            # the traction of the field of node J, [n][E][B_J] t dGamma{{ref:nEB}}
            K[2 * I, 2 * idx] += THICKNESS * (nx * D[0, 0] * gx + ny * D[2, 2] * gy)
            K[2 * I, 2 * idx + 1] += THICKNESS * (nx * D[0, 1] * gy + ny * D[2, 2] * gx)
            K[2 * I + 1, 2 * idx] += THICKNESS * (ny * D[1, 0] * gx + nx * D[2, 2] * gy)
            K[2 * I + 1, 2 * idx + 1] += THICKNESS * (ny * D[1, 1] * gy + nx * D[2, 2] * gx)
#@end
        if SOURCE:
#@if pde=heat
            R[I] -= cell_integral(model, cell, HEAT_SOURCE)
#@else
            R[2 * I] -= THICKNESS * cell_integral(model, cell, BODY_FORCE[0])
            R[2 * I + 1] -= THICKNESS * cell_integral(model, cell, BODY_FORCE[1])
#@end
        rows.append(('balance', pts))
    return K, R, bad, rows


#@end
#@if form=galerkin
# ==================================================================================================
# {{sec}}. The essential condition (Section 7)
# ==================================================================================================
#@if ebc=penalty | ebc=nitsche | ebc=lagrange
def multiplier_segments(model):
    """Pieces of the essential edges, with the numbers of their end points (shared at the corners)."""
    nodes, key, segs = [], {}, []

    def node_id(u, v):
        k = '%.9f,%.9f' % (u, v)
        if k not in key:
            key[k] = len(nodes)
            nodes.append((u, v))
        return key[k]
    for tag in EDGES:
        if model.bc[tag] != 'ess':
            continue
        for t0, t1 in edge_pieces(model, tag):
            ends = [(0.0, t) if tag == 's0' else (1.0, t) if tag == 's1' else (t, 0.0) if tag == 't0' else (t, 1.0)
                    for t in (t0, t1)]
            segs.append((tag, t0, t1, node_id(*ends[0]), node_id(*ends[1])))
    return nodes, segs


#@end
#@if ebc=penalty
def mean_spacing(model):
    """Mean distance between consecutive nodes along the faster-running index."""
#@if phys
    return model.field.hbar
#@else
    f, xy = model.field, model.xy
#@if field=fe
    J = f.J
#@end
#@if field=nurbs
    J = f.S.nv
#@end
#@if field=mf
    J = f.lat.J
#@end
    d = [math.hypot(xy[k + 1][0] - xy[k][0], xy[k + 1][1] - xy[k][1]) for k in range(len(xy) - 1) if (k + 1) % J]
    return sum(d) / len(d) if d else 1.0
#@end


#@end
def apply_essential(model, K, R):
    """The system that is shown (and solved), with the essential condition imposed by the chosen method."""
    n, dof, ubar = model.n, model.dof, prescribed()
    if not any(model.bc[e] == 'ess' for e in EDGES):
        return dict(A=K, b=R, method='none')
#@if ebc=direct
#@if field=mf
    # Direct imposition needs unknowns that fix the trace of the field on Gamma_D by themselves. This field does not
    # interpolate, so the system is shown without the essential condition, as in the tool (Section 7).
    return dict(A=K, b=R, method='unavailable')
#@else
    # condensation{{ref:part}}: [K_ff]{u_f} = {R_f} - [K_fc]{u_bar_c}
    fixed = np.zeros(n, dtype=bool)
    for k in essential_nodes(model):
        fixed[dof * k:dof * k + dof] = True
    free, pres = np.nonzero(~fixed)[0], np.nonzero(fixed)[0]
    u_c = np.array([ubar[p % dof] for p in pres])
    return dict(A=K[np.ix_(free, free)], b=R[free] - K[np.ix_(free, pres)] @ u_c, method='direct',
                free=free, pres=pres, u_c=u_c)
#@end
#@end
#@if ebc=penalty
    # penalty{{ref:pen}}: ([K] + beta [M]){u} = {R} + beta {g}, beta = 1e4 (largest diagonal of [K]) / (node spacing)
    beta = 1e4 * max(0.0, float(np.max(np.diag(K)))) / mean_spacing(model)
    A, b = K.copy(), R.copy()
    for tag, t0, t1, _, _ in multiplier_segments(model)[1]:
        for u, v, su, sv, w, _, _ in edge_points(model, tag, t0, t1):
            res = shape_at(model, u, v, su, sv)
            if res is None:
                continue
            idx, phi = res[0], res[1]
            for c in range(dof):
                g = dof * idx + c
                b[g] += beta * w * phi * ubar[c]
                A[np.ix_(g, g)] += beta * w * np.outer(phi, phi)
    return dict(A=A, b=b, method='penalty', beta=beta)
#@end
#@if ebc=nitsche
    # Nitsche's method{{ref:nit}}: ([K] - [N] - [N]^T + beta_N [M]){u} = {R} - {n} + beta_N {g}, with
    # N_IJ = int N_I [n][E][B_J] t dGamma (flux or traction of N_J), n_I = int ([n][E][B_I])^T u_bar t dGamma,
    # beta_N = alpha_N k / h (heat) or alpha_N E / h (plane stress), h = |det J| Delta / |dGamma/dt| the width of the
    # cell next to Gamma_D at each boundary point (Delta = parameter width of that cell across the edge)
#@if pde=heat
    t, e = 1.0, CONDUCTIVITY
#@else
    t, e, D = THICKNESS, E_MODULUS, material()
    ub = np.array(ubar, dtype=float)
#@end
    A, b, betas = K.copy(), R.copy(), []
    for tag, t0, t1, _, _ in multiplier_segments(model)[1]:
        d = model.geo.dv if tag in ('t0', 't1') else model.geo.du     # knot lines across the edge
        across = d[1] - d[0] if tag in ('s0', 't0') else d[-1] - d[-2]
        for u, v, su, sv, w, nx, ny in edge_points(model, tag, t0, t1):
            res = shape_at(model, u, v, su, sv)
            if res is None:
                continue
            idx, phi, gx, gy = res
            o = model.geo.map(u, v, su, sv)
            h = abs(o[2] * o[5] - o[4] * o[3]) * across / edge_normal(model.geo, tag, u, v)[2]
            beta = NITSCHE_ALPHA * e / h
            betas.append(beta)
#@if pde=heat
            q = CONDUCTIVITY * (nx * gx + ny * gy)                   # [n][E][B_J]: flux of each N_J through the edge
            A[np.ix_(idx, idx)] += w * t * (beta * np.outer(phi, phi) - np.outer(phi, q) - np.outer(q, phi))
            b[idx] += w * t * (beta * phi - q) * ubar[0]
#@else
            m = len(idx)
            g = np.empty(2 * m, dtype=int)
            g[0::2], g[1::2] = 2 * idx, 2 * idx + 1
            B = np.zeros((3, 2 * m))                                  # [B] of the m nodes, columns (u_1, v_1, u_2, ...)
            B[0, 0::2], B[1, 1::2], B[2, 0::2], B[2, 1::2] = gx, gy, gy, gx
            Nm = np.zeros((2, 2 * m))
            Nm[0, 0::2], Nm[1, 1::2] = phi, phi
            Tr = np.array([[nx, 0.0, ny], [0.0, ny, nx]]) @ D @ B     # [n][E][B]: traction of each unknown
            A[np.ix_(g, g)] += w * t * (beta * Nm.T @ Nm - Nm.T @ Tr - Tr.T @ Nm)
            b[g] += w * t * (beta * Nm.T @ ub - Tr.T @ ub)
#@end
    return dict(A=A, b=b, method='nitsche', beta=(min(betas), max(betas)) if betas else None)
#@end
#@if ebc=lagrange
    # Lagrange multipliers{{ref:lag}}: lambda linear between the multiplier nodes on each piece of Gamma_D,
    # [[K, C], [C^T, 0]] {u; lambda} = {R; g}, C_Il = -int N_I psi_l t dGamma, g_l = -int psi_l u_bar t dGamma
    nodes, segs = multiplier_segments(model)
    nl = len(nodes) * dof
    t = 1.0 if dof == 1 else THICKNESS
    A, b = np.zeros((n + nl, n + nl)), np.zeros(n + nl)
    A[:n, :n], b[:n] = K, R
    for tag, t0, t1, la, lb in segs:
        for u, v, su, sv, w, _, _ in edge_points(model, tag, t0, t1):
            res = shape_at(model, u, v, su, sv)
            if res is None:
                continue
            idx, phi = res[0], res[1]
            s = v if tag in ('s0', 's1') else u
            r = (s - t0) / (t1 - t0)
            for psi, l in ((1 - r, la), (r, lb)):
                for c in range(dof):
                    L = n + dof * l + c
                    b[L] -= w * t * psi * ubar[c]
                    g = -w * t * phi * psi
                    A[dof * idx + c, L] += g
                    A[L, dof * idx + c] += g
    return dict(A=A, b=b, method='lagrange', n_multipliers=nl)
#@end


#@end
# ==================================================================================================
# {{sec}}. The matrix system: size, sparsity, and a check against the numbers of the tool
# ==================================================================================================
def matrix_stats(A):
    """Non-zero entries, half-bandwidth and symmetry, with the tolerances of the tool."""
    mx = float(np.max(np.abs(A))) if A.size else 0.0
    nz = np.abs(A) > 1e-13 * (mx or 1.0)
    i, j = np.nonzero(nz)
    return dict(n=A.shape[0], nnz=int(nz.sum()), bandwidth=int(np.max(np.abs(i - j))) if len(i) else 0, max=mx,
                symmetric=bool(np.max(np.abs(A - A.T)) <= 1e-10 * (mx or 1.0)) if A.size else True)


def geometry_measures(model):
    """Area of the representation and the range of det J at the Gauss points of the integration cells."""
    area, dets = 0.0, []
    for cell in model.cells:
        for _, _, w, o in cell_points(model, cell):
            det = o[2] * o[5] - o[4] * o[3]
            area += w * det
            dets.append(det)
    return area, min(dets), max(dets)


def current_settings():
    return {name: globals()[name] for name in TOOL['settings']}


LABELS = (('n', 'unknowns of the field'), ('size', 'equations in the displayed system'),
          ('nnz', 'non-zero entries'), ('bandwidth', 'half-bandwidth'), ('symmetric', 'symmetric'),
          ('bad', 'failed points'), ('norm', 'Frobenius norm of the matrix'), ('rhs', 'sum of the right-hand side'),
          ('area', 'area of the representation'), ('map_order', 'order of the meshfree map'),
          ('example', 'worked example of Section 8'))


def compare_with_tool(report):
    """Print the numbers of this script beside those of the tool; True when all agree."""
    if current_settings() != TOOL['settings']:
        print('\nSettings changed since the download: the check against the tool is skipped.')
        return True
    print('\nCheck against the tool (same model, independent code):')
    print('  %-40s %20s %20s' % ('', 'this script', 'tool'))
    ok_all = True
    for key, label in LABELS:
        if key not in TOOL or key not in report:
            continue
        mine, tool = report[key], TOOL[key]
        if isinstance(tool, float):
            ok = abs(mine - tool) <= 1e-9 * max(1.0, abs(tool)) or (math.isnan(mine) and math.isnan(tool))
            line = '%-40s %20.12g %20.12g' % (label, mine, tool)
        else:
            ok = mine == tool
            line = '%-40s %20s %20s' % (label, mine, tool)
        ok_all = ok_all and ok
        print('  ' + line + ('   PASS' if ok else '   FAIL'))
    print('  ' + ('ALL CHECKS PASS: this script rebuilds the system of the tool.' if ok_all
                  else 'SOME CHECKS FAILED: please report this script and its output.'))
    return ok_all


# ==================================================================================================
# {{sec}}. Beyond the tool: solve the system and look at the field
# ==================================================================================================
def solve(model, system):
    """The unknowns of the field (and the multipliers), or (None, None) when the system is singular."""
    A, b = system['A'], system['b']
    if system['method'] in ('none', 'unavailable') or A.shape[0] == 0:
        return None, None
    s = np.linalg.svd(A, compute_uv=False)
    if not s[-1] > 1e-12 * s[0]:                                  # a null mode is left: no unique solution
        return None, None
    x = np.linalg.solve(A, b)
    if system['method'] == 'direct':
        u = np.zeros(model.n)
        u[system['free']], u[system['pres']] = x, system['u_c']
        return u, None
    if system['method'] == 'lagrange':
        return x[:model.n], x[model.n:]
    return x, None


def field_at(model, u_hat, u, v):
    """The field (temperature, or the two displacements) at the parameter point (u, v)."""
    res = shape_at(model, u, v, -1 if u >= 1 else 1, -1 if v >= 1 else 1)
    if res is None:
        return np.full(model.dof, np.nan)
    idx, phi = res[0], res[1]
    return np.array([phi @ u_hat[model.dof * idx + c] for c in range(model.dof)])


#@if exact
def exact_solution():
    """Radial conduction in the quarter annulus, r_i = 0.3 (edge xi = 0) to r_o = 0.6 (edge xi = 1), with insulated
    straight edges: T(r) = -q_h r^2 / (4 k) + A ln r + B, the constants from the conditions on the two arcs.
    Returns T(x, y), or None when the boundary conditions do not give a radial problem with a unique solution."""
    if BC['t0'] != 'zero' or BC['t1'] != 'zero' or 'ess' not in (BC['s0'], BC['s1']):
        return None
    k, qh, ri, ro = CONDUCTIVITY, HEAT_SOURCE if SOURCE else 0.0, 0.3, 0.6
    rows, rhs = [], []
    for r, edge, sign in ((ri, 's0', -1.0), (ro, 's1', 1.0)):       # outward normal -r on the inner arc, +r outer
        if BC[edge] == 'ess':                                      # T(r) = T_bar
            rows.append([math.log(r), 1.0])
            rhs.append(PRESCRIBED_T + qh * r * r / (4 * k))
        else:                                                      # sign k dT/dr = q_b (loaded) or 0 (insulated)
            rows.append([sign * k / r, 0.0])
            rhs.append((INFLOW if BC[edge] == 'nat' else 0.0) + sign * qh * r / 2)
    A, B = np.linalg.solve(np.array(rows), np.array(rhs))
    return lambda x, y: -qh * (x * x + y * y) / (4 * k) + A * math.log(math.hypot(x, y)) + B


def error_against_exact(model, u_hat, T_exact):
    """Relative L2 error of the field over the integration cells, and the largest error at their Gauss points."""
    num = den = worst = 0.0
    for cell in model.cells:
        for u, v, w, o in cell_points(model, cell):
            T_h, T = field_at(model, u_hat, u, v)[0], T_exact(o[0], o[1])
            wq = w * (o[2] * o[5] - o[4] * o[3])
            num += wq * (T_h - T) ** 2
            den += wq * T ** 2
            worst = max(worst, abs(T_h - T))
    return math.sqrt(num / den), worst


#@end
def plot(model, system, u_hat):
    """The sparsity pattern of the displayed system, and the solved field on the domain."""
    import matplotlib
    if '--no-show' in sys.argv:
        matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 5.2))
    A = system['A']
    ax1.spy(A, precision=1e-13 * (np.max(np.abs(A)) or 1.0), markersize=max(1.0, 240.0 / A.shape[0]), color='#7B1535')
    ax1.set_title('Sparsity of the displayed system (%d x %d)' % A.shape)
    if u_hat is None:
        ax2.text(0.5, 0.5, 'The displayed system is singular:\nno unique solution', ha='center', va='center')
        ax2.set_axis_off()
    else:
        def samples(d):                                            # about 40 points per direction, on every cell edge
            k = max(1, math.ceil(40 / (len(d) - 1)))
            return np.unique(np.concatenate([np.linspace(d[i], d[i + 1], k + 1) for i in range(len(d) - 1)]))
        us, vs = samples(model.geo.du), samples(model.geo.dv)
        X, Y = np.zeros((len(us), len(vs))), np.zeros((len(us), len(vs)))
        F = np.zeros((len(us), len(vs), model.dof))
        for i, u in enumerate(us):
            for j, v in enumerate(vs):
                o = model.geo.map(u, v, -1 if u >= 1 else 1, -1 if v >= 1 else 1)
                X[i, j], Y[i, j] = o[0], o[1]
                F[i, j] = field_at(model, u_hat, u, v)
        Z = F[:, :, 0] if model.dof == 1 else np.hypot(F[:, :, 0], F[:, :, 1])
        pc = ax2.pcolormesh(X, Y, np.ma.masked_invalid(Z), shading='gouraud', cmap='viridis')
        fig.colorbar(pc, ax=ax2, shrink=0.85, label='T' if model.dof == 1 else '|u|')
#@if pde=stress
        size = max(np.ptp(X), np.ptp(Y))
        scale = 0.1 * size / (np.nanmax(np.abs(F)) or 1.0)          # largest displacement drawn as 10 % of the size
        Xd, Yd = X + scale * F[:, :, 0], Y + scale * F[:, :, 1]

        def rim(Q):
            return np.concatenate([Q[:, 0], Q[-1, :], Q[::-1, -1], Q[0, ::-1]])
        ax2.plot(rim(X), rim(Y), color='0.6', lw=0.8, ls='--', label='undeformed')
        ax2.plot(rim(Xd), rim(Yd), color='#7B1535', lw=1.4, label='deformed (x %.3g)' % scale)
        ax2.legend(loc='best', fontsize=8)
#@end
        xy = np.array(model.xy)
        ax2.plot(xy[:, 0], xy[:, 1], 'k.', ms=3)
        ax2.set_aspect('equal')
        ax2.set_title(('Temperature T' if model.dof == 1 else 'Displacement magnitude |u|') + ', solved by this script')
    fig.tight_layout()
    fig.savefig(SCRIPT_NAME + '.png', dpi=130, bbox_inches='tight')
    print('Figure saved: %s.png' % SCRIPT_NAME)
    if '--no-show' not in sys.argv:
        plt.show()


# ==================================================================================================
# The steps, in the order of the derivation document
# ==================================================================================================
def main():
    model = Model()
    print(TITLE)
    print('Patch: degrees (%d, %d), %d x %d control points; refinement level %d: %d x %d control points.'
          % (model.S0.p, model.S0.q, model.S0.nu, model.S0.nv, model.level, model.Sr.nu, model.Sr.nv))
#@if geom=mf
    print('Meshfree map: boundary error %.3g (linear basis), %.3g (quadratic basis): order %d%s.'
          % (model.geo.errors[1], model.geo.errors[2], model.geo.order, '' if GEOMETRY_MAP_ORDER else ' (optimum)'))
#@end
    area, jmin, jmax = geometry_measures(model)
    print('Area of the representation %.10g%s; det J from %.4g to %.4g at the Gauss points.'
          % (area, '' if EXACT_AREA is None else ' (exact %.10g)' % EXACT_AREA, jmin, jmax))
    print('Field: %d nodes, %d unknowns; %d integration cells with %d x %d Gauss points.'
          % (model.field.n, model.n, len(model.cells), model.ng, model.ng))

#@if form=galerkin
    K, R, bad = assemble(model)
    print('\nAssembled [K] (%d x %d) and {R} cell by cell: sum of {R} = %.10g; failed points: %d.'
          % (model.n, model.n, R.sum(), bad))
    system = apply_essential(model, K, R)
    print('Essential condition: %s; displayed system %d x %d.' % ((system['method'],) + system['A'].shape))
    c = min(EXAMPLE_CELL, len(model.cells) - 1)                    # Section 8: the local matrix of one cell
    nodes, ke, _, _ = local_matrix(model, model.cells[c])
    i0, j0 = 0, min(1, len(nodes) - 1)
    example = ke[i0 * model.dof, j0 * model.dof]
    print('\nWorked example, cell %d: %d shape functions are non-zero in it; entry (%d, %d) of its local matrix = %.10g'
          ' (global %d, %d).' % (c + 1, len(nodes), i0 + 1, j0 + 1, example, nodes[i0] + 1, nodes[j0] + 1))
#@else
    K, R, bad, rows = assemble(model)
    system = dict(A=K, b=R, method='collocation')
    print('\nAssembled [K] (%d x %d) row by row: %d balance rows, %d collocation rows; failed points: %d.'
          % (model.n, model.n, sum(1 for r in rows if r[0] == 'balance'), sum(1 for r in rows if r[0] != 'balance'),
             bad))
    I = min(EXAMPLE_NODE, model.field.n - 1)                       # Section 8: the row of one node
    example = K[model.dof * I, model.dof * I]
    print('\nWorked example, the row of node %d: K_II = %.10g.' % (I + 1, example))
#@end
    st = matrix_stats(system['A'])
    print('Displayed system: %d x %d, %d non-zero entries, half-bandwidth %d, %s.'
          % (st['n'], st['n'], st['nnz'], st['bandwidth'], 'symmetric' if st['symmetric'] else 'not symmetric'))
    report = dict(n=model.n, size=st['n'], nnz=st['nnz'], bandwidth=st['bandwidth'], symmetric=st['symmetric'], bad=bad,
                  norm=float(np.linalg.norm(system['A'])), rhs=float(np.sum(system['b'])), area=area,
                  example=float(example))
#@if geom=mf
    report['map_order'] = model.geo.order
#@end
    ok = compare_with_tool(report)

    u_hat, lam = solve(model, system)                              # one step further than the tool
    if u_hat is None:
        if system['method'] == 'none':
            print('\nNo edge carries an essential condition, so the system is singular: a uniform %s can be added to'
                  ' any solution. Set an edge of BC to \'ess\' to solve it.'
                  % ('temperature' if model.dof == 1 else 'rigid-body motion'))
#@if form=galerkin & ebc=direct & field=mf
        elif system['method'] == 'unavailable':
            print('\nDirect imposition does not apply to this field, so the system shown is singular: download the'
                  ' script with the penalty or the Lagrange method from the tool to solve it.')
#@end
        else:
            print('\nThe displayed system is singular to working precision: it has no unique solution'
                  ' (Section 9 of the document).')
    else:
        print('\nSolved (one step further than the tool): %s from %.6g to %.6g.'
              % ('T_hat' if model.dof == 1 else 'u_hat', u_hat.min(), u_hat.max()))
#@if form=galerkin & ebc=lagrange
        if lam is not None and len(lam):
            print('Multipliers on Gamma_D (the reaction %s): from %.6g to %.6g.'
                  % ('flux' if model.dof == 1 else 'traction', lam.min(), lam.max()))
#@end
#@if exact
        T_exact = exact_solution()
        if T_exact is not None:
            e2, emax = error_against_exact(model, u_hat, T_exact)
            print('Against the exact radial solution: relative L2 error %.3e, largest error %.3e at the Gauss points.'
                  '\n(Raise LEVEL and run again to watch the error fall.)' % (e2, emax))
#@end
    if '--no-plots' not in sys.argv:
        try:
            plot(model, system, u_hat)
        except ImportError:
            print('matplotlib is not installed: no figure (pip install matplotlib).')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
