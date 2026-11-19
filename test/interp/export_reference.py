# Title: Reference data for the validation of the JavaScript SF codes
# Attempt: to run the Python SF codes on fixed inputs & save inputs + outputs as JSON
# Created on: 13/11/2026 by Claude (not yet double checked by Razin)
# Last updated: 13/11/2026 by Claude
# Double checked on: -
#
# Run (the validated codes are only read, nothing is written next to them):
#   PYTHONDONTWRITEBYTECODE=1 python3 export_reference.py \
#       --src "<...>/Meshless_Kemas/python/01_shape_functions" \
#       [--matlab originals_reference.json]
# Output: reference.json.gz (next to this file), read by test/interp.test.mjs
#
# Groups in reference.json
#   2D      the seven SF codes of Meshless_Kemas (SF_FEMLG, SF_PIM, SF_RBF, SF_RPIM,
#           SF_EFG, SF_SPH, SF_RKPM), three sets of nodes & points
#   1D      (a) the same codes with nodes on a line (SF_FEMLG, SF_PIM, SF_RBF, SF_SPH)
#           (b) references written here for the 1D forms that those codes cannot give
#               (RPIM, EFG, RKPM, FEM, Hermite, NURBS); each one follows a different
#               route from the JavaScript code (see the comment above each function)
#   2Dnew   references written here for SF_FEM, SF_HERMITE, SF_NURBS (tensor products)
#   TF      the test functions of MAIN_CompareSF.py at a few points
#   orig    values from the original NURBS_SF.m & HERMITE_CON_SF.m (exported by MATLAB)

import sys, os, json, argparse
import numpy as np
from numpy.linalg import solve, inv
from scipy.interpolate import BSpline, CubicHermiteSpline

ap = argparse.ArgumentParser()
ap.add_argument('--src', required=True, help='folder of the Python SF codes (read only)')
ap.add_argument('--matlab', default='', help='JSON written by MATLAB from the original NURBS/Hermite files')
arg = ap.parse_args()

sys.dont_write_bytecode = True
sys.path.insert(0, arg.src)
from SF_FEMLG import SF_FEMLG
from SF_PIM import SF_PIM
from SF_RBF import SF_RBF
from SF_RPIM import SF_RPIM
from SF_EFG import SF_EFG
from SF_SPH import SF_SPH
from SF_RKPM import SF_RKPM

L = lambda A: np.asarray(A, dtype=float).tolist()

#======================================================
# %% 2D: THE SEVEN SF CODES

def grid(a, b, nx, ny):
    # nodes as in MAIN_CompareSF.py (sorted by y then x)
    x1, y1 = np.meshgrid(np.linspace(0, a, nx+1), np.linspace(0, b, ny+1))
    nodes = np.c_[x1.flatten('F'), y1.flatten('F')]
    return nodes[np.argsort(nodes[:, 1], kind='stable')]

P12 = np.array([[0, 0], [1, 1], [0.25, 0.5], [0.5, 0.5], [0.1, 0.9], [0.37, 0.62],
                [0.5, 0.13], [0.93, 0.5], [0.77, 0.21], [0.05, 0.5], [0.5, 0.95], [0.66, 0.66]])
P6 = np.array([[0.5, 0.5], [0.23, 0.5], [0.5, 0.81], [0.05, 0.5], [0.5, 0.02], [0.71, 0.5]])

# [id , a , b , nx , ny , h , points]
CASE = [
    ['A: 5x5 nodes, 1 x 1', 1, 1, 4, 4, 0.25, P12],
    ['B: 7x6 nodes, 2 x 1.5', 2, 1.5, 6, 5, 1/3, P12*np.array([2, 1.5])],
    ['C: 11x11 nodes, 1 x 1', 1, 1, 10, 10, 0.1, P6],
    ]

G2D = []
for cid, a, b, nx, ny, h, points in CASE:
    nodes = grid(a, b, nx, ny)
    ac = 1; dc = h; r = 3*h #SF parameters of MAIN_CompareSF.py
    res = {
        'SF_FEMLG': SF_FEMLG(points, nodes),
        'SF_PIM': SF_PIM(points, nodes, nx, ny),
        'SF_RBF': SF_RBF(points, nodes, ac, dc),
        'SF_RBF, dc = h/5': SF_RBF(points, nodes, ac, dc/5), #dc = h after the 5*dc inside: Ro is well conditioned
        'SF_RPIM': SF_RPIM(points, nodes, ac, dc),
        'SF_EFG': SF_EFG(points, nodes, r),
        'SF_SPH': SF_SPH(points, nodes, 0.45*h),
        'SF_RKPM': SF_RKPM(points, nodes, h),
        }
    G2D.append({'id': cid, 'nodes': L(nodes), 'points': L(points),
        'par': {'nx': nx, 'ny': ny, 'h': h, 'ac': ac, 'dc': dc, 'r': r, 'hsph': 0.45*h, 'hrkpm': h},
        'out': {k: [L(v) for v in res[k]] for k in res}})
    print('2D case %s is done' % cid)

#======================================================
# %% 1D: REFERENCES

# 4th-order central differences of a matrix function f(x)
def fd1(f, x, e):
    return (-f(x+2*e) + 8*f(x+e) - 8*f(x-e) + f(x-2*e))/(12*e)
def fd2(f, x, e):
    return (-f(x+2*e) + 16*f(x+e) - 30*f(x) + 16*f(x-e) - f(x-2*e))/(12*e**2)

def RPIM_1D_ref(x, xc, ac, dc, m):
    # route of the 1D notes RPIM_meshfreeConvert.m, equations (22), (26) & (28):
    # phi = R*Ac + P*Bc (the JavaScript code solves the big matrix G instead);
    # RBF-EXP of SF_RPIM, polynomial in the raw coordinate
    f_RBF = lambda ri: np.exp(-ac*(ri/dc)**2)
    n = len(xc)
    Rc = f_RBF(np.abs(xc[:, None]-xc[None, :]))
    Pc = xc[:, None]**np.arange(m)
    Bc = solve(Pc.T@solve(Rc, Pc), Pc.T@inv(Rc)) #(Pc'/Rc*Pc)\(Pc'/Rc)
    Ac = solve(Rc, np.eye(n)-Pc@Bc)              #Rc\(eye(size(Rc))-Pc*Bc)
    d = x[:, None]-xc[None, :]
    R = f_RBF(np.abs(d))
    dR = -2*ac*d/dc**2*R
    ddR = (4*ac**2*d**2/dc**4-2*ac/dc**2)*R
    k = np.arange(m)
    P = x[:, None]**k
    dP = np.where(k >= 1, k*x[:, None]**np.maximum(k-1, 0), 0.0)
    ddP = np.where(k >= 2, k*(k-1)*x[:, None]**np.maximum(k-2, 0), 0.0)
    return R@Ac+P@Bc, dR@Ac+dP@Bc, ddR@Ac+ddP@Bc

def EFG_1D_ref(x, xc, r, m):
    # MLS written directly: N(x) = p(x)'*inv(P'*W*P)*P'*W, raw coordinate, weight of SF_EFG;
    # derivatives by central differences (the JavaScript code differentiates analytically)
    c = r/4
    def N(x):
        out = np.zeros((len(x), len(xc)))
        for i in range(len(x)):
            d = np.abs(x[i]-xc)
            w = np.where(d <= r, (np.exp(-(d/c)**2)-np.exp(-(r/c)**2))/(1-np.exp(-(r/c)**2)), 0.0)
            P = xc[:, None]**np.arange(m)
            A = P.T@(w[:, None]*P)
            out[i, :] = (x[i]**np.arange(m))@solve(A, P.T*w)
        return out
    h = np.min(np.diff(np.sort(xc)))
    return N(x), fd1(N, x, 1e-3*h), fd2(N, x, 1e-3*h)

def RKPM_1D_ref(x, xc, h, k):
    # generalised code of the 1D notes RKPM_meshfreeConvert.m, line by line (phi only);
    # derivatives by central differences (the JavaScript code differentiates analytically)
    dvi = 1 # particle volume - assumed constant
    def N(x):
        phi = np.zeros((len(x), len(xc)))
        for i in range(len(x)): # loop over x
            xx = x[i] # reference node j
            ri = np.abs(xx-xc) # distance (in vector)
            Wx = 1/(h*np.sqrt(np.pi))*np.exp(-(ri**2/h**2)) # smoothing Wx (in vector)
            x_xi = xx-xc
            m = (x_xi[None, :]**np.arange(0, 2*k-1)[:, None])@Wx*dvi
            M = np.zeros((k, k))
            for j in range(k):
                M[:, j] = m[j:j+k]
            C = (x_xi[:, None]**np.arange(0, k)[None, :])@solve(M, np.r_[1, np.zeros(k-1)]) # correction function
            phi[i, :] = C*Wx*dvi # shape function
        return phi
    hn = np.min(np.diff(np.sort(xc)))
    return N(x), fd1(N, x, 1e-3*hn), fd2(N, x, 1e-3*hn)

def FEM_1D_ref(x, xc, p):
    # element-wise Lagrange: a polynomial fitted (polyfit) through a unit value at one node
    n = len(xc); ne = int(np.ceil((n-1)/p))
    N = np.zeros((len(x), n)); dN = N.copy(); ddN = N.copy()
    for q in range(len(x)):
        e = 0
        while e < ne-1 and x[q] >= xc[min((e+1)*p, n-1)]: e += 1
        i1 = e*p; i2 = min(i1+p, n-1)
        xe = xc[i1:i2+1]
        for j in range(len(xe)):
            cf = np.polyfit(xe-xe[0], np.eye(len(xe))[j], len(xe)-1)
            N[q, i1+j] = np.polyval(cf, x[q]-xe[0])
            dN[q, i1+j] = np.polyval(np.polyder(cf), x[q]-xe[0])
            ddN[q, i1+j] = np.polyval(np.polyder(cf, 2), x[q]-xe[0]) if len(xe) > 2 else 0.0
    return N, dN, ddN

def HERMITE_1D_ref(x, xc):
    # scipy CubicHermiteSpline with a unit value or a unit slope at one node
    n = len(xc)
    N = np.zeros((len(x), 2*n)); dN = N.copy(); ddN = N.copy()
    for k in range(2*n):
        y = np.zeros(n); dy = np.zeros(n)
        if k % 2 == 0: y[k//2] = 1
        else: dy[k//2] = 1
        cs = CubicHermiteSpline(xc, y, dy)
        N[:, k] = cs(x); dN[:, k] = cs(x, 1); ddN[:, k] = cs(x, 2)
    return N, dN, ddN

def BSPL(x, p, knotv):
    # scipy BSpline basis & derivatives: [N , dN , ddN]
    n = len(knotv)-p-1
    b = BSpline(np.asarray(knotv, dtype=float), np.eye(n), p)
    return b(x), b(x, 1), (b(x, 2) if p >= 2 else np.zeros((len(x), n)))

def NURBS_1D_ref(x, w, p, knotv):
    # scipy BSpline + quotient rule
    N, dN, ddN = BSPL(x, p, knotv)
    A = N*w; A1 = dN*w; A2 = ddN*w
    W = A.sum(1, keepdims=True); W1 = A1.sum(1, keepdims=True); W2 = A2.sum(1, keepdims=True)
    R = A/W
    R1 = (A1-R*W1)/W
    R2 = (A2-2*R1*W1-R*W2)/W
    return R, R1, R2

def knots(n, p, Lk):
    return np.r_[np.zeros(p+1), Lk*np.arange(1, n-p)/(n-p), Lk*np.ones(p+1)]

rng = np.random.default_rng(20261113)
G1D = []
for sid, xc in [['uniform, 7 nodes', np.linspace(0, 1, 7)],
                ['non-uniform, 6 nodes', np.array([0, 0.15, 0.4, 0.55, 0.8, 1.0])]]:
    n = len(xc)
    x = np.sort(np.r_[0, 1, rng.uniform(0.01, 0.99, 23)]) # points (not on a node, except the ends)
    h = 1/(n-1)
    ac = 1; dc = h
    r = 2.9*h #not 3*h: with r = 3*h the end points lie exactly on the edge of a support (d = r),
              #where the weight of SF_EFG has a small jump in slope & a central difference is not valid
    nodes = np.c_[xc, 0*xc]; points = np.c_[x, 0*x]
    pick = lambda S: [S[0], S[1], S[3]] #N, dN/dx, d2N/dx2
    out = {}
    # (a) the codes of Meshless_Kemas with nodes on a line
    out['SF_FEMLG_1D'] = pick(SF_FEMLG(points, nodes))
    out['SF_PIM_1D'] = pick(SF_PIM(points, nodes, n-1, 0))
    out['SF_RBF_1D'] = pick(SF_RBF(points, nodes, ac, dc))
    out['SF_SPH_1D'] = pick(SF_SPH(points, nodes, 0.45*h))
    # (b) references written here
    out['SF_RPIM_1D m=3'] = RPIM_1D_ref(x, xc, ac, dc, 3)
    out['SF_RPIM_1D m=5'] = RPIM_1D_ref(x, xc, ac, dc, 5)
    out['SF_EFG_1D m=3'] = EFG_1D_ref(x, xc, r, 3)
    out['SF_EFG_1D m=2'] = EFG_1D_ref(x, xc, r, 2)
    out['SF_RKPM_1D k=3'] = RKPM_1D_ref(x, xc, h, 3)
    out['SF_RKPM_1D k=2'] = RKPM_1D_ref(x, xc, h, 2)
    out['SF_FEM_1D p=1'] = FEM_1D_ref(x, xc, 1)
    out['SF_FEM_1D p=2'] = FEM_1D_ref(x, xc, 2)
    out['SF_HERMITE_1D'] = HERMITE_1D_ref(x, xc)
    w = 1+0.5*np.sin(np.arange(1, n+1)) # weights (not all equal)
    for p in [1, 2, 3]:
        out['SF_NURBS_1D p=%d' % p] = NURBS_1D_ref(x, w, p, knots(n, p, 1))
    G1D.append({'id': sid, 'xc': L(xc), 'x': L(x), 'w': L(w),
        'par': {'h': h, 'ac': ac, 'dc': dc, 'r': r, 'hsph': 0.45*h, 'hrkpm': h},
        'out': {k: [L(v) for v in out[k]] for k in out}})
    print('1D set %s is done' % sid)

#======================================================
# %% 2D: REFERENCES FOR THE NEW CODES (tensor products of the 1D references)

def tensor(Fx, Fy):
    # column k = j*nx+i (nodes sorted by y then x) ; [N , dNx , dNy , dNxx , dNxy , dNyy]
    T = lambda A, B: np.einsum('pj,pi->pji', B, A).reshape(A.shape[0], -1)
    return [T(Fx[0], Fy[0]), T(Fx[1], Fy[0]), T(Fx[0], Fy[1]),
            T(Fx[2], Fy[0]), T(Fx[1], Fy[1]), T(Fx[0], Fy[2])]

def tensorH(Fx, Fy):
    # Hermite: column 4k+t, t = [u , du/dx , du/dy , d2u/dxdy]
    nx = Fx[0].shape[1]//2; ny = Fy[0].shape[1]//2; npt = Fx[0].shape[0]
    def T(A, B):
        out = np.zeros((npt, 4*nx*ny))
        for j in range(ny):
            for i in range(nx):
                for t in range(4):
                    out[:, 4*(j*nx+i)+t] = A[:, 2*i+(t % 2)]*B[:, 2*j+(1 if t > 1 else 0)]
        return out
    return [T(Fx[0], Fy[0]), T(Fx[1], Fy[0]), T(Fx[0], Fy[1]),
            T(Fx[2], Fy[0]), T(Fx[1], Fy[1]), T(Fx[0], Fy[2])]

a = 2; b = 1.5; nx = 6; ny = 4
nodes = grid(a, b, nx, ny)
Xm = np.unique(nodes[:, 0]); Ym = np.unique(nodes[:, 1])
points = np.c_[np.r_[0, a, rng.uniform(0.01, 0.99, 10)*a], np.r_[0, b, rng.uniform(0.01, 0.99, 10)*b]]
X = points[:, 0]; Y = points[:, 1]
out = {}
out['SF_FEM p=1'] = tensor(FEM_1D_ref(X, Xm, 1), FEM_1D_ref(Y, Ym, 1))
out['SF_FEM p=2'] = tensor(FEM_1D_ref(X, Xm, 2), FEM_1D_ref(Y, Ym, 2))
out['SF_HERMITE'] = tensorH(HERMITE_1D_ref(X, Xm), HERMITE_1D_ref(Y, Ym))
p = 3; q = 2
xi = knots(nx+1, p, a); eta = knots(ny+1, q, b)
w = 1+0.5*np.sin(np.arange(1, (nx+1)*(ny+1)+1))
A = [v*w for v in tensor(BSPL(X, p, xi), BSPL(Y, q, eta))]
W = [v.sum(1, keepdims=True) for v in A]
R = A[0]/W[0]
Ra = (A[1]-R*W[1])/W[0]
Rb = (A[2]-R*W[2])/W[0]
out['SF_NURBS'] = [R, Ra, Rb, (A[3]-2*Ra*W[1]-R*W[3])/W[0],
    (A[4]-Ra*W[2]-Rb*W[1]-R*W[4])/W[0], (A[5]-2*Rb*W[2]-R*W[5])/W[0]]
G2N = {'id': '7x5 nodes, 2 x 1.5', 'nodes': L(nodes), 'points': L(points),
    'par': {'p': p, 'q': q, 'xi': L(xi), 'eta': L(eta), 'w': L(w)},
    'out': {k: [L(v) for v in out[k]] for k in out}}
print('2D references for the new codes are done')

#======================================================
# %% TEST FUNCTIONS OF MAIN_CompareSF.py

src = open(os.path.join(arg.src, 'MAIN_CompareSF.py')).read()
src = src[src.index('# %% TEST FUNCTIONS'):src.index('# %% CALCULATION')]
ns = {'np': np}
exec(src, ns) #only the block that defines TF (the driver itself is not run)
TFp = ns['TF']
xt = np.array([0.0, 0.13, 0.25, 0.5, 0.5, 0.62, 0.75, 0.88, 1.0, 0.31])
yt = np.array([0.0, 0.5, 0.5, 0.5, 0.21, 0.5, 0.75, 0.37, 1.0, 0.94])
GTF = {'x': L(xt), 'y': L(yt), 'name': [t[0] for t in TFp],
    'out': [[L(f(xt, yt)+0*xt) for f in t[1:]] for t in TFp]}
print('test functions are done')

#======================================================
# %% SAVE

ref = {'meta': {'made_by': 'export_reference.py', 'date': '13/11/2026',
        'python': sys.version.split()[0], 'numpy': np.__version__,
        'note': 'inputs & outputs of the Python SF codes, for the validation of the JavaScript SF codes'},
    'g2d': G2D, 'g1d': G1D, 'g2n': G2N, 'tf': GTF}
if arg.matlab:
    ref['orig'] = json.load(open(arg.matlab))
here = os.path.dirname(os.path.abspath(__file__))
import gzip
with gzip.GzipFile(os.path.join(here, 'reference.json.gz'), 'wb', compresslevel=9, mtime=0) as f:
    f.write(json.dumps(ref, separators=(',', ':')).encode())
print('=> reference.json.gz (%.2f MB)' % (os.path.getsize(os.path.join(here, 'reference.json.gz'))/1e6))
