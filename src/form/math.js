/* ═══════════════════════════════════════════════════════════════
   2D Formulation and Discretization Explorer — the derivation, step by step (RZFORM.derive)
   © 2026 Universiti Teknologi Malaysia - All Rights Reserved. Not covered by any open-source licence.
   Authors: A. R. Zainal Abidin (UTM), A. Y. Mohd Yassin (Heriot-Watt University Malaysia), H. Hirol (UTM),
   M. H. Mokhtaram and M. A. A. Mohd Noor (Universiti Selangor), N. Rasin (MILA University).
   Six steps from the strong form to the matrix system, written for the
   choices made in the tool and filled with the numbers of the current model.
   One set of symbols for every pairing (FEM, IGA, EFG, N-RPIM, NDM, …), in the
   notation of the MSNM textbooks and the N-RPIM / NDM papers:
   · fraction derivatives ∂T/∂x; the operator vector {∂} and matrix [∂]; [E] for the material
   · matrices in [ ], column vectors in { }; unknowns {T̂}, {û}; prescribed T̄, ū
   · field shape functions N_J of every kind (Lagrange, NURBS / B-spline, MLS, RPIM);
     geometry basis N^geo_k; Galerkin weight functions w_I = N_I
   · global entries K_IJ (row I, column J), local entries k_ij; Galerkin cells Ω_e, divergence cells Ω_I
   · one system for both forms: [K]{T̂} = {R}; locally [k]{T̂_e} = {q} + {b} = {r}
   · parent coordinates of a cell (ξ̃, η̃) ∈ [−1, 1]², parameter (ξ, η) ∈ [0, 1]², physical (x, y)
   · NDM flux {H} = k[G]{∂T/∂ξ ∂T/∂η}ᵀ, [G] = |det J|[J]⁻ᵀ[J]⁻¹, sides b, r, t, l
   LaTeX for KaTeX; narration in English and Bahasa Melayu; paragraphs may hold inline mathematics in \( \).
   No boxed equations: the result of each step is the last display of that step.
   ═══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var F = root.RZFORM;

  /* ── the symbol table, shared by every pairing: [LaTeX, English, Bahasa Melayu] ── */
  var SYMBOLS = [
    ['x,\\ y;\\ \\ \\Omega,\\ \\Gamma;\\ \\ n_x,\\ n_y', 'Physical coordinates; the domain and its boundary; the outward unit normal.', 'Koordinat fizikal; domain dan sempadannya; normal unit keluar.'],
    ['\\Gamma_D,\\ \\Gamma_N', 'Parts of the boundary with an essential (Dirichlet) and a natural (Neumann) condition.', 'Bahagian sempadan dengan essential (Dirichlet) condition dan natural (Neumann) condition.'],
    ['\\xi,\\ \\eta', 'Parameter coordinates in the unit square \\(\\widehat\\Omega = [0,1]^2\\): the NURBS parameters, or the global coordinates of the mesh or of the node lattice. Every representation maps this square onto \\(\\Omega\\).', 'Koordinat parameter dalam segi empat sama unit \\(\\widehat\\Omega = [0,1]^2\\): parameter NURBS, atau koordinat global mesh atau kekisi nod. Setiap perwakilan memetakan segi empat ini ke \\(\\Omega\\).'],
    ['\\tilde\\xi,\\ \\tilde\\eta', 'Parent coordinates of one cell, \\([-1,1]^2\\): Lagrange elements and Gauss rules.', 'Koordinat parent bagi satu cell, \\([-1,1]^2\\): element Lagrange dan petua Gauss.'],
    ['[J],\\ \\det[J]', 'Jacobian matrix of the map \\(x(\\xi,\\eta),\\,y(\\xi,\\eta)\\), rows \\(\\partial/\\partial\\xi\\) and \\(\\partial/\\partial\\eta\\) (as in NDM), and its determinant.', 'Matrix Jacobian bagi map \\(x(\\xi,\\eta),\\,y(\\xi,\\eta)\\), baris \\(\\partial/\\partial\\xi\\) dan \\(\\partial/\\partial\\eta\\) (seperti NDM), dan penentunya.'],
    ['N^{\\mathrm{geo}}_k,\\ \\ x_k,\\ y_k', 'Geometry basis and geometry points: NURBS functions with control points, Lagrange functions with mesh nodes, or MLS / RBF functions with meshfree nodes.', 'Basis geometri dan titik geometri: fungsi NURBS dengan control points, fungsi Lagrange dengan nod mesh, atau fungsi MLS / RBF dengan nod meshfree.'],
    ['R^{p,q}_{k,l},\\ w_{k,l};\\ \\ N_{k,p}(\\xi),\\ M_{l,q}(\\eta)', 'NURBS basis function and NURBS weight of control point \\((k,l)\\); 1D B-spline functions of degree \\(p\\) and \\(q\\) (always two subscripts).', 'Basis function NURBS dan weight NURBS bagi control point \\((k,l)\\); fungsi B-spline 1D berdarjah \\(p\\) dan \\(q\\) (sentiasa dua subskrip).'],
    ['N_J', 'Field shape function \\(J\\), whatever its kind: Lagrange, NURBS / B-spline, MLS or RPIM. The papers write \\(\\Phi_J\\) for RPIM (N-RPIM) and a modified \\(N\\) for MLS (NDM); one symbol is used here for all.', 'Shape function field \\(J\\), apa jua jenisnya: Lagrange, NURBS / B-spline, MLS atau RPIM. Paper menulis \\(\\Phi_J\\) bagi RPIM (N-RPIM) dan \\(N\\) yang diubah suai bagi MLS (NDM); satu simbol digunakan di sini untuk semua.'],
    ['\\hat T_J;\\ \\ \\hat u_J,\\ \\hat v_J', 'Degrees of freedom: nodal values where \\(N_J\\) interpolates (Lagrange, RPIM; NURBS of degree 1), coefficients otherwise (NURBS in general, MLS).', 'Degrees of freedom: nilai nod di mana \\(N_J\\) menginterpolasi (Lagrange, RPIM; NURBS darjah 1), pekali jika tidak (NURBS secara umum, MLS).'],
    ['\\bar T;\\ \\ \\bar u,\\ \\bar v', 'Prescribed values on \\(\\Gamma_D\\).', 'Nilai ditetapkan pada \\(\\Gamma_D\\).'],
    ['q_b;\\ \\ \\{\\bar b\\}', 'Prescribed heat flux into the domain; prescribed traction, on \\(\\Gamma_N\\).', 'Flux haba ditetapkan masuk ke domain; traction ditetapkan, pada \\(\\Gamma_N\\).'],
    ['q_h;\\ \\ \\{f\\};\\ \\ t', 'Heat generation; body force; thickness.', 'Penjanaan haba; body force; ketebalan.'],
    ['[E]', 'Material matrix: conductivity (heat) or plane-stress elasticity (written \\([D]\\) in the N-RPIM paper).', 'Matrix bahan: kekonduksian (haba) atau keanjalan plane stress (ditulis \\([D]\\) dalam paper N-RPIM).'],
    ['\\{\\partial\\},\\ [\\partial];\\ \\ [B_J];\\ \\ [n]', 'Differential operator vector (heat) and matrix (plane stress); strain matrix of node \\(J\\); normal matrix.', 'Vektor operator pembezaan (haba) dan matrix (plane stress); strain matrix nod \\(J\\); matrix normal.'],
    ['w_I', 'Galerkin weight function, \\(w_I = N_I\\) (Bubnov–Galerkin).', 'Weight function Galerkin, \\(w_I = N_I\\) (Bubnov–Galerkin).'],
    ['\\Omega_e,\\ n_e', 'Integration cell \\(e\\) of the Galerkin form (knot span, element or background cell) and the number of such cells.', 'Cell kamiran \\(e\\) bagi Galerkin form (knot span, element atau background cell) dan bilangannya.'],
    ['\\Omega_I', 'Cell of row \\(I\\) in the divergence form: one cell per unknown, placed around node \\(I\\) or on a regular grid.', 'Cell bagi baris \\(I\\) dalam divergence form: satu cell setiap anu, di sekeliling nod \\(I\\) atau pada grid sekata.'],
    ['[K]\\{\\hat T\\} = \\{R\\}', 'The global system in both forms: matrix, unknowns, right-hand side (\\(\\{F\\}\\) in the NDM paper).', 'Sistem global dalam kedua-dua bentuk: matrix, anu, sebelah kanan (\\(\\{F\\}\\) dalam paper NDM).'],
    ['K_{IJ};\\ \\ k_{ij}', 'Global entry (row \\(I\\), column \\(J\\)); local entry of one cell, added into \\(K_{IJ}\\) during assembly.', 'Entri global (baris \\(I\\), lajur \\(J\\)); entri local satu cell, ditambah ke \\(K_{IJ}\\) semasa assembly.'],
    ['[k],\\ \\{r\\} = \\{q\\} + \\{b\\};\\ \\ \\{R\\} = \\{Q\\} + \\{B\\}', 'Local matrix and vectors of one Galerkin cell (heat generation, natural boundary), as in the MSNM books; their global sums.', 'Matrix dan vektor local satu cell Galerkin (penjanaan haba, natural boundary), seperti dalam buku MSNM; jumlah globalnya.'],
    ['[G],\\ \\{H\\}', 'NDM metric \\([G] = |\\det[J]|\\,[J]^{-T}[J]^{-1}\\) and the flux in the parameter directions.', 'Metrik NDM \\([G] = |\\det[J]|\\,[J]^{-T}[J]^{-1}\\) dan flux dalam arah parameter.'],
    ['[A],\\ \\omega_K(r)', 'Moment matrix of a meshfree support (MLS; for RPIM the augmented matrix, written \\([G]\\) in the N-RPIM paper) and the MLS weight function of node \\(K\\).', 'Moment matrix bagi satu support meshfree (MLS; bagi RPIM matrix teraugmentasi, ditulis \\([G]\\) dalam paper N-RPIM) dan MLS weight function nod \\(K\\).'],
    ['R_K(r),\\ \\ \\alpha', 'Radial basis function of node \\(K\\) (one subscript, argument \\(r\\)); support radius in node spacings.', 'Radial basis function nod \\(K\\) (satu subskrip, argumen \\(r\\)); jejari support dalam jarak nod.'],
    ['W_g,\\ \\ n_g', 'Gauss weight; Gauss points per direction.', 'Weight Gauss; Gauss points setiap arah.'],
    ['\\beta;\\ \\ \\beta_N,\\ \\alpha_N;\\ \\ \\lambda,\\ \\psi_l,\\ [C];\\ \\ \\gamma', 'Penalty factor; Nitsche parameter \\(\\beta_N = \\alpha_N k/h\\) (or \\(\\alpha_N E/h\\), \\(h\\) the local cell width at \\(\\Gamma_D\\)) and its dimensionless factor; Lagrange multipliers, their interpolation and the constraint matrix; size factor of the divergence cells.', 'Faktor penalty; parameter Nitsche \\(\\beta_N = \\alpha_N k/h\\) (atau \\(\\alpha_N E/h\\), \\(h\\) lebar cell setempat pada \\(\\Gamma_D\\)) dan faktor tanpa dimensinya; Lagrange multipliers, interpolasinya dan matrix kekangan; faktor saiz cell divergence.']
  ];

  var T = {
    en: {
      s0: 'Symbols (the same in every pairing)', s0p: 'Every pairing in this tool is written with the symbols below, so that FEM, IGA, EFG, N-RPIM and NDM can be read side by side. Where a paper uses another symbol, it is noted.',
      s1: 'Governing equation and boundary conditions', s2: 'From the PDE to an integral statement', s3: 'Geometry: the map from the parameter square', s4: 'Shape functions and degrees of freedom', s5: 'Discretization: the component equations', s6: 'The matrix system',
      in: 'in', on: 'on', edges: 'Boundary of this model', eEss: 'essential (Dirichlet)', eNat: 'natural, loaded', eZero: 'natural, zero', eHeatEss: '\\(T = \\bar T = {v}\\)', eHeatNat: '\\(q_b = {v}\\) (flux into the domain)', eHeatZero: '\\(q_b = 0\\) (insulated)',
      eStressEss: '\\(u = \\bar u = 0,\\ v = \\bar v = 0\\) (fixed)', eStressNat: '\\(\\{\\bar b\\} = \\bar\\sigma_n\\{n\\},\\ \\bar\\sigma_n = {v}\\) (normal pull)', eStressZero: '\\(\\{\\bar b\\} = \\{0\\}\\) (free)',
      // step 1
      p1heat: 'The unknown is the temperature \\(T(x,y)\\). From the energy balance of a differential element with Fourier\'s law, steady heat conduction with heat generation \\(q_h\\) is governed by',
      p1heatOp: 'It is convenient to write this with the differential operator vector \\(\\{\\partial\\}\\) and the conductivity matrix \\([E]\\); here the material is isotropic, \\(k_x = k_y = k = {k}\\), and \\(q_h = {s}\\):',
      p1stress: 'The unknowns are the displacements \\(u(x,y)\\) and \\(v(x,y)\\). Conservation of linear momentum on a differential element gives the equilibrium equations in terms of the stresses, with body forces \\(f_x, f_y\\):',
      p1stressOp: 'With the operator matrix \\([\\partial]\\), the plane-stress constitutive law \\(\\{\\sigma\\} = [E]\\{\\varepsilon\\}\\) and the strain–displacement relation \\(\\{\\varepsilon\\} = [\\partial]^T\\{u\\}\\), the PDE in terms of displacements is',
      p1stressData: 'Here \\(E = {E}\\), \\(\\nu = {nu}\\), thickness \\(t = {t}\\) and \\(\\{f\\} = {b}\\). Note that \\(\\gamma_{xy} = \\partial u/\\partial y + \\partial v/\\partial x\\) is the engineering shear strain.',
      p1bc: 'The PDE must be supplemented by boundary condition equations. On \\(\\Gamma_N\\) the natural (Neumann) condition prescribes the flux or the traction; on \\(\\Gamma_D\\) the essential (Dirichlet) condition prescribes the unknown itself. Every edge of the patch is one or the other, \\(\\Gamma_D \\cup \\Gamma_N = \\Gamma\\):',
      p1choose: 'Change the edges in the control panel and watch which terms survive in the following steps.',
      // step 2, Galerkin
      g2a: 'Inserting an approximation \\(T^h\\) with \\(n\\) unknowns into the PDE does not satisfy it pointwise; the residual is made to vanish in a weighted-integral sense instead. To obtain \\(n\\) independent equations, the residual is multiplied by each weight function \\(w_I\\) in turn and integrated over the domain (weighted residual method):',
      g2as: 'Inserting an approximation \\(\\{u^h\\}\\) with \\(2n\\) unknowns into the PDE leaves a residual; to obtain \\(2n\\) equations it is weighted by each weight function and integrated over the domain:',
      g2b: 'Integration by parts (the divergence theorem applied to the product \\(w_I\\,k\\,\\partial T^h/\\partial x\\), and likewise in \\(y\\)) relaxes the continuity requirement, one derivative moving from \\(T^h\\) to \\(w_I\\), and induces the natural boundary terms explicitly:',
      g2bs: 'Integration by parts moves one derivative from the displacements to the weight functions and brings out the boundary traction \\(\\{b\\} = [n]\\{\\sigma\\}\\), where \\([n]\\) has the pattern of \\([\\partial]\\) with the normal components in place of the derivatives:',
      g2c: 'On \\(\\Gamma_D\\) the weight function is taken as zero (the value is known there), and on \\(\\Gamma_N\\) the flux is the prescribed \\(q_b\\). Rearranging gives the weak form:',
      g2cs: 'On \\(\\Gamma_D\\) the weight functions vanish, on \\(\\Gamma_N\\) the traction is the prescribed \\(\\{\\bar b\\}\\). Rearranging gives the weak form (the principle of virtual work):',
      g2d: 'Both \\(w_I\\) and \\(T^h\\) now carry first derivatives only, so \\(C^0\\) shape functions suffice. The natural condition has entered by itself through the boundary integral; the essential condition has to be imposed on the discretized system (step 6).',
      g2dS: 'Both the weight functions and the displacements now carry first derivatives only, so \\(C^0\\) shape functions suffice. The natural condition has entered by itself through the boundary integral; the essential condition has to be imposed on the discretized system (step 6).',
      // step 2, divergence
      d2a: 'No weight function is used. The PDE is integrated as it stands over one cell \\(\\Omega_I\\) for each unknown, \\(I = 1,\\dots,n\\) (the cells are drawn in the physical view):',
      d2b: 'The divergence theorem turns the integral of the divergence over the cell into the flux through its boundary \\(\\partial\\Omega_I\\), with outward normal \\((n_x, n_y)\\). This is the heat balance of the cell:',
      d2c: 'On a side that lies on \\(\\Gamma_N\\) the flux is the prescribed \\(q_b\\) and moves to the right-hand side. A node on \\(\\Gamma_D\\) does not need a balance; its equation is the value condition at the node, \\(T^h(x_I, y_I) = \\bar T\\).',
      d2d: 'Nothing has been moved onto a weight function, so the unknown keeps its full first derivative on the cell sides, and each equation is the balance of one cell rather than a weighted average: the resulting system is not symmetric. The cells may be chosen independently of the nodes, as long as there is one cell per unknown; this is the construction of our NDM (Rasin et al. 2025), where the field is built in the NURBS parameter space and every cell is a rectangle there.',
      d2as: 'No weight function is used. The equilibrium equations are integrated over one cell \\(\\Omega_I\\) per node, and the divergence theorem turns the stress divergence into the resultant of the tractions on the cell boundary: the equilibrium of the cell, two equations per cell.',
      d2cs: 'Sides on \\(\\Gamma_N\\) carry the prescribed traction \\(\\{\\bar b\\}\\); a node on \\(\\Gamma_D\\) gets the value conditions \\(u^h(x_I, y_I) = \\bar u\\), \\(v^h(x_I, y_I) = \\bar v\\) instead of a balance.',
      // step 3
      g3: 'Every representation offered here is a map from the same parameter square \\(\\widehat\\Omega = [0,1]^2\\) onto the physical domain \\(\\Omega\\), written with a geometry basis \\(N^{\\mathrm{geo}}_k\\) and geometry points \\((x_k, y_k)\\). Derivatives with respect to \\(x, y\\) follow from derivatives with respect to \\(\\xi, \\eta\\) through the Jacobian matrix, and an area element is scaled by its determinant:',
      g3nurbs: 'NURBS: \\(N^{\\mathrm{geo}}_k\\) are the NURBS functions and \\((x_k, y_k)\\) the {np} control points of the patch, degrees \\((p, q) = ({p}, {q})\\); the geometry is exact. The knot lines cut \\(\\widehat\\Omega\\) into {nc} knot spans, which serve as the integration cells. Refinement (level {lev}) inserts knots and control points without moving the shape. Area by Gauss quadrature {area} against the exact {exact} (ratio {ratio}).',
      g3nurbsE: 'NURBS: the exact geometry of the patch, {np} control points, degrees ({p}, {q}), {nc} knot spans, refinement level {lev}. Area by Gauss quadrature {area}.',
      g3fe: 'Finite element mesh: \\(N^{\\mathrm{geo}}_k\\) are the Lagrange functions of the {el} elements and \\((x_k, y_k)\\) the {nn} mesh nodes, placed on the exact geometry; {ne} {kind} elements. Inside element \\(e\\) the map is written in the parent coordinates \\((\\tilde\\xi,\\tilde\\eta)\\in[-1,1]^2\\); the elements tile \\(\\widehat\\Omega\\), so \\((\\xi,\\eta)\\) picks the element and its parent coordinates. Area {area} against the exact {exact} (ratio {ratio}): the geometry error of the mesh.',
      g3feE: 'Finite element mesh: {nn} nodes on the geometry, {ne} {kind} elements ({el}); Lagrange map per element in the parent coordinates. Area {area}.',
      g3mf: 'Meshfree map: \\((x_k, y_k)\\) are {nn} nodes placed on the exact geometry at the lattice points \\((\\xi_k,\\eta_k)\\), and \\(N^{\\mathrm{geo}}_k\\) are {basis} functions built in the index space of the lattice, exactly as the meshfree fields of step 4 are: a {ord} basis, support radius {d} node spacings. {interp} The {nc} lattice cells serve as the integration cells.',
      g3mfMls: 'MLS does not pass through the nodes, so the boundary nodes lie only close to the represented boundary.', g3mfRbf: 'RBF interpolation passes through every node; between the nodes it is accurate but not exact and, as in RPIM, it changes slightly where a node enters or leaves the support.',
      g3mfOrd: 'Order of the geometry basis, judged by the boundary error (the largest distance to the exact boundary at equal \\((\\xi,\\eta)\\), divided by the diagonal of the domain): linear {e1}, quadratic {e2}. {choice}',
      g3mfAuto: 'The optimum order is the lowest one whose error the next order does not at least halve: {o}. No higher order is needed for the geometry.', g3mfHand: 'Order set by hand: {o} (the optimum would be {a}).',
      g3mfArea: 'Area by Gauss quadrature {area} against the exact {exact} (ratio {ratio}).', g3mfAreaE: 'Area by Gauss quadrature {area}.',
      oLin: 'linear', oQuad: 'quadratic',
      g3jac: 'Over the Gauss points \\(\\det[J]\\) ranges from {jmin} to {jmax}: {state}.', jOk: 'the map is valid everywhere sampled', jBad: 'the map folds or degenerates somewhere',
      // step 4
      g4: 'The temperature is interpolated from {n} unknowns \\(\\hat T_J\\) (the degrees of freedom) by {n} shape functions, in scalar and in vector form:',
      g4s: 'The displacements are interpolated from the nodal unknowns \\(\\hat u_J, \\hat v_J\\) ({n} nodes, \\(2n\\) degrees of freedom, ordered \\(\\{\\hat u\\} = \\{\\hat u_1\\ \\hat v_1\\ \\hat u_2\\ \\hat v_2\\ \\cdots\\}^T\\)):',
      g4w: 'In the Galerkin method the weight functions are the shape functions themselves, \\(w_I = N_I\\) (Bubnov–Galerkin).',
      g4nurbs: 'Here \\(N_J\\) are the NURBS basis functions of the patch, the same functions that describe the geometry (isoparametric: isogeometric analysis). They are non-negative, sum to 1, are \\(C^{p-m}\\) across a knot of multiplicity \\(m\\), and each is non-zero on at most \\((p+1)(q+1)\\) knot spans. {interp}',
      g4iAll: 'With \\(p = q = 1\\) they are bilinear and interpolate at every node: \\(\\hat T_J\\) is the value of the field at node \\(J\\).',
      g4iXi: 'With \\(p = 1\\) in \\(\\xi\\) they interpolate at the {k} nodes of the edges \\(\\eta = 0, 1\\), but not at the other nodes, where \\(\\hat T_J\\) is a control value, not the field at a point (at the Greville point of an interior function \\(N_J = {own}\\)).',
      g4iEta: 'With \\(q = 1\\) in \\(\\eta\\) they interpolate at the {k} nodes of the edges \\(\\xi = 0, 1\\), but not at the other nodes, where \\(\\hat T_J\\) is a control value, not the field at a point (at the Greville point of an interior function \\(N_J = {own}\\)).',
      g4iCorner: 'They interpolate only at the four corners of the patch: elsewhere \\(\\hat T_J\\) is a control value, not the field at a point (at the Greville point of an interior function \\(N_J = {own}\\)).',
      g4bspline: 'Here \\(N_J\\) are the B-spline basis functions of the knot vectors of level {lev}, built on a map that is not NURBS: field and geometry use different functions. Non-negative, partition of unity. {interp}',
      g4fe: 'Here \\(N_J\\) are the Lagrange polynomials of the {el} element ({nn} nodes), written in the parent coordinates \\((\\tilde\\xi,\\tilde\\eta)\\) of each cell: each equals 1 at its own node and 0 at the others, \\(N_I(x_J, y_J) = \\delta_{IJ}\\) (checked: {own}), so \\(\\hat T_J\\) is the temperature at node \\(J\\). They are \\(C^0\\) across cell edges and vanish outside the cells that share the node.',
      g4mls: 'Here \\(N_J\\) come from moving least squares in {sp}: at every point a quadratic polynomial \\(\\{p\\}^T\\{a\\}\\) is fitted to the nodes inside the support by weighted least squares, which gives',
      g4mlsP: 'with \\(\\{p\\} = \\{1\\ \\ \\xi\\ \\ \\eta\\ \\ \\xi^2\\ \\ \\xi\\eta\\ \\ \\eta^2\\}^T\\), Gaussian weight \\(\\omega_K = e^{-(r/0.3\\alpha)^2}\\) inside a circle of radius \\(\\alpha = {alpha}\\) node spacings in the lattice of nodes in \\((\\xi,\\eta)\\). The support is a circle in the parameter space and bends with the geometry in \\(x, y\\); it stops only at the \\(C^0\\) knot lines of the unrefined patch (refinement knots do not cut it), as in our N-RPIM and NDM. The functions sum to 1 and are smooth apart from jumps of about \\(1.5\\times10^{-5}\\) where a node leaves a support (the Gaussian is truncated), but do not interpolate: \\(N_J(\\xi_J,\\eta_J) = {own}\\), so \\(\\hat T_J\\) is a coefficient, not the temperature at the node.',
      g4mlsX: 'with \\(\\{p\\} = \\{1\\ \\ x\\ \\ y\\ \\ x^2\\ \\ xy\\ \\ y^2\\}^T\\), a quartic spline weight \\(\\omega_K\\) inside a circle of radius \\(d_K = \\alpha h_K\\), \\(\\alpha = {alpha}\\), in \\(x, y\\) (EFG). A node is in the support of a point only if the straight line between them stays inside the domain (visibility criterion; the boundary used is that of the representation itself, sampled between the boundary nodes). Smooth, partition of unity, not interpolating: \\(N_J(x_J, y_J) = {own}\\).',
      g4rpim: 'Here \\(N_J\\) come from radial point interpolation in the parameter lattice \\((\\xi,\\eta)\\): at every point, the nodes in the support (radius \\(\\alpha = {alpha}\\) spacings) are interpolated exactly by multiquadric radial functions \\(R_K(r) = (r^2 + c^2)^{q}\\) plus a linear polynomial,',
      g4rpimP: 'The moment matrix \\([A]\\) of the support is the augmented matrix above (written \\([G]\\) in the N-RPIM paper; here \\([G]\\) is kept for the NDM metric). The shape functions satisfy \\(N_I(\\xi_J,\\eta_J) = \\delta_{IJ}\\) (checked: {own}) and \\(\\sum_J N_J = 1\\): this is the interpolation of our N-RPIM (Mokhtaram et al. 2022); the support stops at \\(C^0\\) knot lines.',
      g4iso: 'Geometry and field use the same functions here (\\(N^{\\mathrm{geo}}_k = N_k\\)): an isoparametric pairing, which reproduces any linear field in \\(x, y\\) exactly.',
      g4noniso: 'Geometry (step 3) and field use different functions here, so the pairing is not isoparametric: a linear field in \\(x, y\\) is reproduced exactly only if the field space contains the map, or if the field is built directly in \\(x, y\\).',
      g4grad: 'The shape functions are built in \\((\\xi,\\eta)\\), so the derivatives needed in the integral statement come from the chain rule with the Jacobian of step 3:',
      g4gradX: 'The shape functions are built directly in \\(x, y\\), so their derivatives need no Jacobian; the map of step 3 is used only to place and weight the Gauss points.',
      g4num: 'Checked at an interior node: \\(\\sum_J N_J = {pu}\\), \\(N_J\\) at its own node \\(= {own}\\); {sup} shape functions are non-zero at a typical Gauss point.',
      // step 5, Galerkin
      g5: 'Inserting the approximation into the weak form with \\(w_I = N_I\\), and taking the unknowns (constants) outside the integrals, gives one equation for each \\(I\\):',
      g5s: 'Inserting \\(\\{u^h\\} = [N]\\{\\hat u\\}\\) into the weak form and weighting with \\([N]^T\\) gives \\(2n\\) equations; with the strain matrix \\([B] = [\\partial]^T[N]\\) they read',
      g5B: 'A typical \\(2\\times2\\) block of the stiffness matrix couples nodes \\(I\\) and \\(J\\) through their strain matrices:',
      g5def: 'Now let us define the following matrix and vectors. The integral on the left is the conductance matrix, the integrals on the right the heat-generation vector and the natural boundary condition vector:',
      g5defs: 'Now let us define the stiffness matrix, the body force vector and the natural boundary condition vector:',
      g5typ: 'A typical entry, for example \\(K_{34}\\), is obtained by carrying the multiplication from left to right and integrating:',
      g5pull: 'The integrals are evaluated cell by cell: \\(\\Omega\\) is the union of \\(n_e = {nc}\\) cells \\(\\Omega_e\\) ({cells}), each the image of a parameter cell \\(\\widehat\\Omega_e\\), which in turn is the image of the parent square. With the derivative transformation of step 4 and Gauss quadrature, \\(n_g\\times n_g = {ng}\\times{ng}\\) points per cell,',
      g5pullX: 'The integrals are evaluated cell by cell over the \\(n_e = {nc}\\) background cells \\(\\Omega_e\\) with Gauss quadrature, \\(n_g\\times n_g = {ng}\\times{ng}\\) points per cell; the shape functions and their derivatives are evaluated in \\(x, y\\) at each Gauss point:',
      g5W: 'where \\(W_g\\) is the product of the two 1D Gauss weights and \\(\\Delta\\xi_e\\,\\Delta\\eta_e/4\\) is the Jacobian from the parent square to the parameter cell.',
      g5asm: 'The sum over cells is the assembly. Each cell \\(e\\) gives a local matrix \\([k]\\) over the shape functions that are non-zero inside it, \\([k]\\{\\hat T_e\\} = \\{q\\} + \\{b\\} = \\{r\\}\\), and its entries are added into the rows and columns of the corresponding global degrees of freedom, \\(K_{IJ} \\mathrel{+}= k_{ij}\\). Tap a cell in the physical view to see its Gauss points, \\([k]\\) and where it lands in \\([K]\\).',
      g5nat: 'The loaded edges contribute to \\(\\{B\\}\\) through line integrals of the shape functions times the prescribed flux or traction, with Gauss points along the edge (gold arrows).',
      // step 5, divergence
      d5: 'Inserting the approximation \\(T^h = \\sum_J N_J \\hat T_J\\) into the balance of cell \\(\\Omega_I\\), with the unknowns outside the integrals, gives row \\(I\\) of the system, one coefficient \\(K_{IJ}\\) per shape function that reaches the cell boundary:',
      d5s: 'Inserting \\(\\{u^h\\} = [N]\\{\\hat u\\}\\) into the equilibrium of cell \\(\\Omega_I\\), with \\(\\{\\sigma^h\\} = [E][B]\\{\\hat u\\}\\), gives two rows of the system, a \\(2\\times2\\) block per node that reaches the cell boundary:',
      d5map: 'Where the field is built in \\((\\xi,\\eta)\\), the cell is a rectangle in the parameter square with sides bottom (b), right (r), top (t) and left (l). The physical flux through a side follows from the map: with the row-derivative Jacobian of step 3 the flux components in the parameter directions are',
      d5sides: 'and the outward normals of the four sides are simply \\((0,-1)\\), \\((1,0)\\), \\((0,1)\\), \\((-1,0)\\) in the parameter square, so the cell balance becomes four one-dimensional integrals (each with \\(n_g = {ng}\\) Gauss points per knot interval):',
      d5sidesS: 'Along a side, with \\(\\tau\\) the running parameter (\\(\\xi\\) or \\(\\eta\\), counter-clockwise), the normal times the length element follows from the map, so each side is a one-dimensional integral with \\(n_g = {ng}\\) Gauss points per knot interval:',
      d5sidesX: 'The cell of node \\(I\\) is the dual cell of the node lattice in \\(x, y\\) (through the mid-points and centroids of the background cells); each straight side is integrated with \\(n_g = {ng}\\) Gauss points and its normal is the geometric normal of the side. The derivatives of the shape functions are taken directly in \\(x, y\\).',
      d5layoutNode: 'Cell layout: each cell \\(\\Omega_I\\) is centred on its node, reaching half-way to the neighbouring nodes (γ = {g}); at the boundary the node sits on the cell side.',
      d5layoutGrid: 'Cell layout: a regular {I} × {J} grid over the node indices, mapped to the parameter square through the node coordinates and scaled by γ = {g}; with evenly spaced nodes it is the regular grid of the parameter square used by NDM. Node \\(I\\) is paired with cell \\(\\Omega_I\\) by its index and lies inside it, but the cell is not centred on it: the freedom that the divergence form offers. A grid that ignored uneven nodes (unequal knot spans, as in the cellular-beam web post) would leave nodes outside their cells and can make the system singular.',
      d5gamma1: 'With γ < 1 the cells leave gaps and with γ > 1 they overlap; the system stays square because there is still one cell per unknown.',
      d5ess: 'Nodes on \\(\\Gamma_D\\) replace their balance by the collocation row \\(\\sum_J N_J(x_I, y_I)\\,\\hat T_J = \\bar T\\), which is simply \\(\\hat T_I = \\bar T\\) for an interpolating field; for MLS it is a genuine equation over the support, since \\(\\hat T_I\\) is not the temperature at the node.',
      d5essS: 'Nodes on \\(\\Gamma_D\\) replace their equilibrium by \\(\\sum_J N_J(x_I, y_I)\\,\\hat u_J = \\bar u\\) and \\(\\sum_J N_J(x_I, y_I)\\,\\hat v_J = \\bar v\\).',
      d5tap: 'Tap a node in the physical view to see its cell, the Gauss points on its sides and the row of \\([K]\\) it produces.',
      // step 6
      g6: 'Collecting the {n} component equations gives the discretized equation of the problem, a linear system for the {n} unknowns (which would be solved here; this tool stops before that):',
      g6props: '\\([K]\\) is symmetric, \\(K_{IJ} = K_{JI}\\), because the weak form treats \\(w_I\\) and \\(T^h\\) alike, and sparse because each shape function overlaps few others: {nnz} non-zero entries of {n}² ({dens}), bandwidth {bw}.',
      g6propsS: '\\([K]\\) is symmetric, \\(K_{IJ} = K_{JI}\\), because the weak form treats the weight functions and the displacements alike, and sparse because each shape function overlaps few others: {nnz} non-zero entries of {n}² ({dens}), bandwidth {bw}.',
      g6ess: 'The essential boundary condition has not been used yet; without it the system is singular. Methods:',
      g6direct: 'Row–column condensation (partition). The unknowns on \\(\\Gamma_D\\) are known ({np} of them, subscript \\(c\\)); the rest are free (\\(f\\)). Partitioning the system and moving the known columns to the right-hand side:',
      g6directN: 'With {np} values prescribed the system to be solved shrinks to {nf} equations. The second row, \\([K_{cf}]\\{\\hat T_f\\} + [K_{cc}]\\{\\bar T_c\\} = \\{R_c\\}\\), gives the reactions (the boundary fluxes) afterwards. The method needs the boundary values to be nodal values, \\(N_I(x_J,y_J) = \\delta_{IJ}\\) on \\(\\Gamma_D\\), or, for NURBS, that the boundary depends only on the boundary control values (true for an open knot vector; exact here because \\(\\bar T\\) is constant).',
      g6directNS: 'With {np} values prescribed the system to be solved shrinks to {nf} equations. The second row, \\([K_{cf}]\\{\\hat u_f\\} + [K_{cc}]\\{\\bar u_c\\} = \\{R_c\\}\\), gives the support reactions afterwards. The method needs the boundary values to be nodal values, \\(N_I(x_J,y_J) = \\delta_{IJ}\\) on \\(\\Gamma_D\\), or, for NURBS, that the boundary depends only on the boundary control values (true for an open knot vector; exact here because \\(\\bar u = 0\\)).',
      g6directU: 'Condensation is not available for this field: the unknowns are not nodal values, \\(N_I(x_J,y_J)\\ne\\delta_{IJ}\\), so fixing \\(\\hat T_c\\) does not fix \\(T^h\\) on \\(\\Gamma_D\\). The system is shown without the essential condition; choose penalty or Lagrange multipliers.',
      g6pen: 'Penalty. The condition is added to the weak form as a boundary integral weighted by a large number \\(\\beta\\) (here \\(\\beta = {beta}\\)): the system keeps its size and symmetry, the condition is satisfied only approximately, and the conditioning worsens as \\(\\beta\\) grows.',
      g6nit: 'Nitsche\u2019s method (Nitsche 1971). The reaction on \\(\\Gamma_D\\) is written with the field itself, the term is made symmetric, and a penalty term with \\(\\beta_N = \\alpha_N {e}/h\\) keeps the matrix positive definite (\\(\\alpha_N = {alpha}\\); \\(h\\) is the width of the cell next to \\(\\Gamma_D\\) at each boundary point; here \\(\\beta_N\\) {brange}): the system keeps its size and symmetry, and unlike the penalty method it is consistent, so the exact solution satisfies it for any \\(\\beta_N\\) and a moderate \\(\\beta_N\\) suffices.',
      g6nitEq: '= {v}', g6nitRange: 'runs from {a} to {b}',
      g6lag: 'Lagrange multipliers. A multiplier field \\(\\lambda\\) on \\(\\Gamma_D\\) ({nl} values, interpolated linearly between the edge nodes by \\(\\psi_l\\)) enforces the condition exactly; the system grows to {N} equations and becomes a symmetric saddle-point system with a zero block, indefinite but exact.',
      g6none: 'No essential edge has been chosen, so \\([K]\\) is singular: the constant temperature is a null mode, \\([K]\\{1\\} = \\{0\\}\\) (the row sums vanish). At least one value must be prescribed before the system can be solved.',
      g6noneS: 'No essential edge has been chosen, so \\([K]\\) is singular: the three rigid-body motions (two translations and a rotation) are null modes.',
      d6: 'Collecting the rows, one balance per cell plus one value condition per node on \\(\\Gamma_D\\), gives a system of {n} equations for the {n} unknowns:',
      d6props: '\\([K]\\) is not symmetric: row \\(I\\) is the balance of cell \\(\\Omega_I\\), column \\(J\\) the influence of unknown \\(J\\); {nnz} non-zero entries of {n}² ({dens}), bandwidth {bw}. A non-symmetric solver (LU) would be needed; the essential condition is already inside through the collocation rows, so no condensation step follows.',
      d6none: 'No essential edge has been chosen: every row is a balance and the constant temperature is a null mode, \\([K]\\{1\\} = \\{0\\}\\), so \\([K]\\) is singular.',
      // names of the pairings
      m_iga: 'Isogeometric analysis (IGA): the same NURBS basis for the geometry and the field (Hughes, Cottrell and Bazilevs 2005).',
      m_igafv: 'NURBS field with cell balances: control volume isogeometric analysis (CV-IGA, Kamber, Gotovac, Kozulić and Gotovac 2022), one cell per basis function with its sides midway between neighbouring Greville points in the parameter space, as with the cells around the nodes here. They use Fup basis functions; here the basis is NURBS.',
      m_fenurbs: 'Lagrange field on the exact NURBS geometry: the map is exact, the field is \\(C^0\\) finite elements in the parameter space. Geometry and field are chosen independently, as in the Geometry-Independent Field approximaTion (GIFT, Atroshchenko et al. 2018). NEFEM (Sevilla et al. 2008) has the same aim, an exact NURBS boundary with a polynomial field, but it uses the NURBS only on the boundary, standard elements inside and polynomials in \\(x, y\\): a different construction.',
      m_fenurbsD: 'Lagrange field ({el}) on the exact NURBS geometry with cell balances: NDFEM, the NURBS-Divergence FEM (Rasin et al. 2026, with Q4 elements). Lines half-way between neighbouring nodes cut every element into one sub-area per node (for Q4, its two mid-lines), and the cell of a node is the union of its sub-areas, so the balances are those of the control-volume finite element method (CVFEM, Baliga and Patankar 1980), here on the exact NURBS map, as NDM does with meshless fields.',
      m_nrpim: 'N-RPIM (Mokhtaram et al. 2022): meshfree radial point interpolation built in the NURBS parameter space, Galerkin weak form.',
      m_nmls: 'Meshfree MLS built in the NURBS parameter space with the Galerkin weak form: the N-RPIM construction with the MLS approximation of NDM. No established name.',
      m_ndm: 'NDM, NURBS-Divergence-Meshless (Rasin et al. 2025): cells in the NURBS parameter space, divergence theorem, {b} approximation.',
      m_efgN: 'Element-free Galerkin (EFG, Belytschko, Lu and Gu 1994) on the exact geometry: nodes mapped by the NURBS, shape functions and supports in \\(x, y\\). The exact map is used only for integration.',
      m_efgND: 'Meshfree MLS in \\(x, y\\) with the balance of the dual cell of every node: an MLPG5-type scheme (meshless local Petrov–Galerkin with the Heaviside step function as test function, Atluri and Shen 2002), here on an exact map and with polygonal cells instead of circles.',
      m_bsfe: 'B-spline field on a finite element map: the geometry is the mesh, the field is the smooth B-spline basis of the same partition. Unusual (the field is smoother than the map) and shown to make the point that geometry and field need not share a basis.',
      m_bsfeD: 'B-spline field on a finite element map with cell balances.',
      m_fem: 'Isoparametric finite element method: the same Lagrange functions for the geometry and the field ({el}).',
      m_femSub: 'Finite elements with a field of higher order than the map (sub-parametric): {g} geometry, {f} field.',
      m_femSuper: 'Finite elements with a field of lower order than the map (super-parametric): {g} geometry, {f} field. Linear fields in \\(x, y\\) are no longer reproduced exactly.',
      m_femD: 'Lagrange field with cell balances: the control-volume finite element method (CVFEM, Baliga and Patankar 1980), a vertex-centred finite-volume scheme whose fluxes are evaluated with the element shape functions.',
      m_efgFe: 'Element-free Galerkin with a background mesh: the elements only place the Gauss points; the field is meshfree in \\(x, y\\).',
      m_mfFeP: 'Meshfree field built in the parameter space of the mesh (the global \\((\\xi,\\eta)\\) of the structured mesh), Galerkin weak form.',
      m_mfFePD: 'Meshfree field built in the parameter space of the mesh with cell balances: the NDM construction on a finite element map instead of a NURBS map.',
      m_efgFeD: 'Meshfree MLS in \\(x, y\\) with cell balances on the dual cells of the mesh nodes: an MLPG5-type scheme (Atluri and Shen 2002) with polygonal cells.',
      m_bsmf: 'B-spline field on a meshfree map: the geometry is interpolated from the nodes by {gb}, the field is the B-spline basis of the same partition.',
      m_bsmfD: 'B-spline field on a meshfree map ({gb}) with cell balances.',
      m_femf: 'Lagrange field on a meshfree map: {gb} geometry from the nodes, \\(C^0\\) finite elements in the parameter space for the field.',
      m_femfD: 'Lagrange field on a meshfree map ({gb}) with cell balances: CVFEM-type, without NURBS or mesh.',
      m_mfmf: 'Meshfree geometry and meshfree field on the same node lattice ({gb} map, {fb} field), Galerkin weak form. Meshfree in the sense that neither approximation needs element connectivity, only nodes and their parameter coordinates; the integration still uses background cells.',
      m_mfmfD: 'The NDM construction on a meshfree map: cells in the parameter lattice, divergence theorem, {fb} field, and a {gb} geometry from the nodes instead of NURBS.',
      m_efg: 'Element-free Galerkin (EFG, Belytschko, Lu and Gu 1994): MLS in \\(x, y\\); the meshfree map from the same nodes ({gb}) only places and weights the Gauss points. EFG is meshfree in the approximation, not in the integration.',
      m_efgD: 'MLS in \\(x, y\\) with the balance of the dual cell of every node: an MLPG5-type scheme (Atluri and Shen 2002); the meshfree map ({gb}) only places the Gauss points.',
      c_span: 'knot spans', c_el: 'elements', c_bg: 'lattice cells', q4: 'Q4, bilinear', q9: 'Q9, biquadratic', spP: 'the parameter space (ξ, η)', spX: 'the physical space (x, y)',
      gbMls: 'MLS', gbRbf: 'RBF'
    },
    ms: {
      s0: 'Simbol (sama dalam setiap gandingan)', s0p: 'Setiap gandingan dalam tool ini ditulis dengan simbol di bawah, supaya FEM, IGA, EFG, N-RPIM dan NDM boleh dibaca bersebelahan. Jika sesuatu paper menggunakan simbol lain, ia dinyatakan.',
      s1: 'Governing equation dan boundary conditions', s2: 'Daripada PDE kepada pernyataan kamiran', s3: 'Geometri: map daripada parameter square', s4: 'Shape functions dan degrees of freedom', s5: 'Discretization: persamaan komponen', s6: 'Matrix system',
      in: 'dalam', on: 'pada', edges: 'Sempadan model ini', eEss: 'essential (Dirichlet)', eNat: 'natural, berbeban', eZero: 'natural, sifar', eHeatEss: '\\(T = \\bar T = {v}\\)', eHeatNat: '\\(q_b = {v}\\) (flux masuk ke domain)', eHeatZero: '\\(q_b = 0\\) (tertebat)',
      eStressEss: '\\(u = \\bar u = 0,\\ v = \\bar v = 0\\) (tetap)', eStressNat: '\\(\\{\\bar b\\} = \\bar\\sigma_n\\{n\\},\\ \\bar\\sigma_n = {v}\\) (tarikan normal)', eStressZero: '\\(\\{\\bar b\\} = \\{0\\}\\) (bebas)',
      p1heat: 'Anu ialah suhu \\(T(x,y)\\). Daripada imbangan tenaga satu unsur pembezaan dengan hukum Fourier, steady heat conduction dengan penjanaan haba \\(q_h\\) ditadbir oleh',
      p1heatOp: 'Lebih mudah ditulis dengan vektor operator pembezaan \\(\\{\\partial\\}\\) dan matrix kekonduksian \\([E]\\); di sini bahan isotropik, \\(k_x = k_y = k = {k}\\), dan \\(q_h = {s}\\):',
      p1stress: 'Anu ialah sesaran \\(u(x,y)\\) dan \\(v(x,y)\\). Keabadian momentum linear pada satu unsur pembezaan memberi persamaan keseimbangan dalam sebutan tegasan, dengan body force \\(f_x, f_y\\):',
      p1stressOp: 'Dengan matrix operator \\([\\partial]\\), hukum konstitutif plane stress \\(\\{\\sigma\\} = [E]\\{\\varepsilon\\}\\) dan hubungan terikan–sesaran \\(\\{\\varepsilon\\} = [\\partial]^T\\{u\\}\\), PDE dalam sebutan sesaran ialah',
      p1stressData: 'Di sini \\(E = {E}\\), \\(\\nu = {nu}\\), ketebalan \\(t = {t}\\) dan \\(\\{f\\} = {b}\\). Perhatikan \\(\\gamma_{xy} = \\partial u/\\partial y + \\partial v/\\partial x\\) ialah terikan ricih kejuruteraan.',
      p1bc: 'PDE mesti dilengkapi dengan persamaan boundary condition. Pada \\(\\Gamma_N\\) natural (Neumann) condition menetapkan flux atau traction; pada \\(\\Gamma_D\\) essential (Dirichlet) condition menetapkan anu itu sendiri. Setiap sisi patch ialah salah satu daripadanya, \\(\\Gamma_D \\cup \\Gamma_N = \\Gamma\\):',
      p1choose: 'Ubah sisi dalam panel kawalan dan perhatikan sebutan mana yang kekal dalam langkah seterusnya.',
      g2a: 'Memasukkan approximation \\(T^h\\) dengan \\(n\\) anu ke dalam PDE tidak memenuhinya secara pointwise; sebaliknya residual dilenyapkan dalam erti kamiran berpemberat. Untuk mendapat \\(n\\) persamaan tak bersandar, residual didarab dengan setiap weight function \\(w_I\\) secara bergilir dan dikamirkan atas domain (weighted residual method):',
      g2as: 'Memasukkan approximation \\(\\{u^h\\}\\) dengan \\(2n\\) anu ke dalam PDE meninggalkan residual; untuk mendapat \\(2n\\) persamaan, ia diberi pemberat dengan setiap weight function dan dikamirkan atas domain:',
      g2b: 'Integration by parts (divergence theorem dikenakan pada hasil darab \\(w_I\\,k\\,\\partial T^h/\\partial x\\), dan begitu juga dalam \\(y\\)) melonggarkan keperluan keselanjaran, satu derivative berpindah daripada \\(T^h\\) kepada \\(w_I\\), dan menimbulkan sebutan natural boundary secara eksplisit:',
      g2bs: 'Integration by parts memindahkan satu derivative daripada sesaran kepada weight functions dan mengeluarkan traction sempadan \\(\\{b\\} = [n]\\{\\sigma\\}\\), dengan \\([n]\\) berpola seperti \\([\\partial]\\) tetapi komponen normal menggantikan derivative:',
      g2c: 'Pada \\(\\Gamma_D\\) weight function diambil sifar (nilainya diketahui di situ), dan pada \\(\\Gamma_N\\) flux ialah \\(q_b\\) yang ditetapkan. Menyusun semula memberi weak form:',
      g2cs: 'Pada \\(\\Gamma_D\\) weight functions sifar, pada \\(\\Gamma_N\\) traction ialah \\(\\{\\bar b\\}\\) yang ditetapkan. Menyusun semula memberi weak form (prinsip virtual work):',
      g2d: 'Kini \\(w_I\\) dan \\(T^h\\) hanya membawa derivative pertama, jadi shape functions \\(C^0\\) memadai. Natural condition telah masuk dengan sendirinya melalui kamiran sempadan; essential condition perlu dikenakan pada sistem yang telah di-discretize (langkah 6).',
      g2dS: 'Kini weight functions dan sesaran hanya membawa derivative pertama, jadi shape functions \\(C^0\\) memadai. Natural condition telah masuk dengan sendirinya melalui kamiran sempadan; essential condition perlu dikenakan pada sistem yang telah di-discretize (langkah 6).',
      d2a: 'Tiada weight function digunakan. PDE dikamirkan seadanya atas satu cell \\(\\Omega_I\\) bagi setiap anu, \\(I = 1,\\dots,n\\) (cell dilukis dalam paparan fizikal):',
      d2b: 'Divergence theorem menukar kamiran divergence atas cell kepada flux melalui sempadannya \\(\\partial\\Omega_I\\), dengan normal keluar \\((n_x, n_y)\\). Inilah imbangan haba cell itu:',
      d2c: 'Pada sisi yang terletak pada \\(\\Gamma_N\\), flux ialah \\(q_b\\) yang ditetapkan dan berpindah ke sebelah kanan. Nod pada \\(\\Gamma_D\\) tidak memerlukan imbangan; persamaannya ialah syarat nilai pada nod, \\(T^h(x_I, y_I) = \\bar T\\).',
      d2d: 'Tiada apa yang dipindahkan ke weight function, jadi anu mengekalkan derivative pertama penuhnya pada sisi cell, dan setiap persamaan ialah imbangan satu cell dan bukannya purata berpemberat: sistem yang terhasil tidak simetri. Cell boleh dipilih bebas daripada nod, asalkan ada satu cell bagi setiap anu; inilah binaan NDM kami (Rasin et al. 2025), dengan field dibina dalam ruang parameter NURBS dan setiap cell ialah segi empat tepat di situ.',
      d2as: 'Tiada weight function digunakan. Persamaan keseimbangan dikamirkan atas satu cell \\(\\Omega_I\\) setiap nod, dan divergence theorem menukar divergence tegasan kepada paduan traction pada sempadan cell: keseimbangan cell itu, dua persamaan setiap cell.',
      d2cs: 'Sisi pada \\(\\Gamma_N\\) membawa traction \\(\\{\\bar b\\}\\) yang ditetapkan; nod pada \\(\\Gamma_D\\) mendapat syarat nilai \\(u^h(x_I, y_I) = \\bar u\\), \\(v^h(x_I, y_I) = \\bar v\\) dan bukannya imbangan.',
      g3: 'Setiap perwakilan di sini ialah map daripada parameter square yang sama \\(\\widehat\\Omega = [0,1]^2\\) ke domain fizikal \\(\\Omega\\), ditulis dengan basis geometri \\(N^{\\mathrm{geo}}_k\\) dan titik geometri \\((x_k, y_k)\\). Derivative terhadap \\(x, y\\) diperoleh daripada derivative terhadap \\(\\xi, \\eta\\) melalui matrix Jacobian, dan unsur luas diskala oleh penentunya:',
      g3nurbs: 'NURBS: \\(N^{\\mathrm{geo}}_k\\) ialah fungsi NURBS dan \\((x_k, y_k)\\) ialah {np} control points patch, darjah \\((p, q) = ({p}, {q})\\); geometri exact. Knot lines memotong \\(\\widehat\\Omega\\) kepada {nc} knot spans, yang menjadi cell kamiran. Refinement (level {lev}) menyisip knot dan control points tanpa menggerakkan bentuk. Luas melalui Gauss quadrature {area} berbanding exact {exact} (nisbah {ratio}).',
      g3nurbsE: 'NURBS: geometri exact bagi patch, {np} control points, darjah ({p}, {q}), {nc} knot spans, refinement level {lev}. Luas melalui Gauss quadrature {area}.',
      g3fe: 'Mesh finite element: \\(N^{\\mathrm{geo}}_k\\) ialah fungsi Lagrange element {el} dan \\((x_k, y_k)\\) ialah {nn} nod mesh, diletakkan pada geometri exact; {ne} element {kind}. Di dalam element \\(e\\), map ditulis dalam koordinat parent \\((\\tilde\\xi,\\tilde\\eta)\\in[-1,1]^2\\); element-element menjubin \\(\\widehat\\Omega\\), jadi \\((\\xi,\\eta)\\) memilih element dan koordinat parent-nya. Luas {area} berbanding exact {exact} (nisbah {ratio}): ralat geometri mesh.',
      g3feE: 'Mesh finite element: {nn} nod pada geometri, {ne} element {kind} ({el}); map Lagrange setiap element dalam koordinat parent. Luas {area}.',
      g3mf: 'Map meshfree: \\((x_k, y_k)\\) ialah {nn} nod yang diletakkan pada geometri exact di titik kekisi \\((\\xi_k,\\eta_k)\\), dan \\(N^{\\mathrm{geo}}_k\\) ialah fungsi {basis} yang dibina dalam index space kekisi, sama seperti field meshfree dalam langkah 4: basis {ord}, jejari support {d} jarak nod. {interp} {nc} cell kekisi menjadi cell kamiran.',
      g3mfMls: 'MLS tidak melalui nod, jadi nod sempadan hanya berhampiran dengan sempadan yang diwakili.', g3mfRbf: 'Interpolasi RBF melalui setiap nod; di antara nod ia tepat tetapi tidak exact dan, seperti RPIM, berubah sedikit apabila satu nod masuk atau keluar daripada support.',
      g3mfOrd: 'Darjah basis geometri, dinilai melalui ralat sempadan (jarak terbesar ke sempadan exact pada \\((\\xi,\\eta)\\) yang sama, dibahagi pepenjuru domain): linear {e1}, kuadratik {e2}. {choice}',
      g3mfAuto: 'Darjah optimum ialah darjah terendah yang ralatnya tidak dapat dikurangkan sekurang-kurangnya separuh oleh darjah seterusnya: {o}. Darjah lebih tinggi tidak diperlukan untuk geometri.', g3mfHand: 'Darjah ditetapkan secara manual: {o} (optimum ialah {a}).',
      g3mfArea: 'Luas melalui Gauss quadrature {area} berbanding exact {exact} (nisbah {ratio}).', g3mfAreaE: 'Luas melalui Gauss quadrature {area}.',
      oLin: 'linear', oQuad: 'kuadratik',
      g3jac: 'Pada Gauss points, \\(\\det[J]\\) berjulat dari {jmin} hingga {jmax}: {state}.', jOk: 'map sah di semua titik sampel', jBad: 'map terlipat atau merosot di suatu tempat',
      g4: 'Suhu diinterpolasi daripada {n} anu \\(\\hat T_J\\) (degrees of freedom) oleh {n} shape functions, dalam bentuk skalar dan bentuk vektor:',
      g4s: 'Sesaran diinterpolasi daripada anu nod \\(\\hat u_J, \\hat v_J\\) ({n} nod, \\(2n\\) degrees of freedom, disusun \\(\\{\\hat u\\} = \\{\\hat u_1\\ \\hat v_1\\ \\hat u_2\\ \\hat v_2\\ \\cdots\\}^T\\)):',
      g4w: 'Dalam kaedah Galerkin, weight functions ialah shape functions itu sendiri, \\(w_I = N_I\\) (Bubnov–Galerkin).',
      g4nurbs: 'Di sini \\(N_J\\) ialah basis functions NURBS bagi patch, fungsi yang sama yang memerihalkan geometri (isoparametric: isogeometric analysis). Ia tidak negatif, berjumlah 1, \\(C^{p-m}\\) merentasi knot bermultiplicity \\(m\\), dan setiap satu tidak sifar pada paling banyak \\((p+1)(q+1)\\) knot spans. {interp}',
      g4iAll: 'Dengan \\(p = q = 1\\) ia bilinear dan menginterpolasi pada setiap nod: \\(\\hat T_J\\) ialah nilai field pada nod \\(J\\).',
      g4iXi: 'Dengan \\(p = 1\\) dalam \\(\\xi\\) ia menginterpolasi pada {k} nod di sisi \\(\\eta = 0, 1\\), tetapi tidak pada nod lain, di mana \\(\\hat T_J\\) ialah control value, bukan nilai field pada satu titik (pada Greville point fungsi dalaman \\(N_J = {own}\\)).',
      g4iEta: 'Dengan \\(q = 1\\) dalam \\(\\eta\\) ia menginterpolasi pada {k} nod di sisi \\(\\xi = 0, 1\\), tetapi tidak pada nod lain, di mana \\(\\hat T_J\\) ialah control value, bukan nilai field pada satu titik (pada Greville point fungsi dalaman \\(N_J = {own}\\)).',
      g4iCorner: 'Ia menginterpolasi hanya pada empat bucu patch: di tempat lain \\(\\hat T_J\\) ialah control value, bukan nilai field pada satu titik (pada Greville point fungsi dalaman \\(N_J = {own}\\)).',
      g4bspline: 'Di sini \\(N_J\\) ialah basis functions B-spline bagi knot vector level {lev}, dibina atas map yang bukan NURBS: field dan geometri menggunakan fungsi berbeza. Tidak negatif, partition of unity. {interp}',
      g4fe: 'Di sini \\(N_J\\) ialah polinomial Lagrange bagi element {el} ({nn} nod), ditulis dalam koordinat parent \\((\\tilde\\xi,\\tilde\\eta)\\) setiap cell: setiap satu bernilai 1 pada nodnya sendiri dan 0 pada nod lain, \\(N_I(x_J, y_J) = \\delta_{IJ}\\) (disemak: {own}), jadi \\(\\hat T_J\\) ialah suhu pada nod \\(J\\). Ia \\(C^0\\) merentasi sisi cell dan sifar di luar cell yang berkongsi nod itu.',
      g4mls: 'Di sini \\(N_J\\) datang daripada moving least squares dalam {sp}: pada setiap titik satu polinomial kuadratik \\(\\{p\\}^T\\{a\\}\\) dipadankan kepada nod di dalam support melalui weighted least squares, yang memberi',
      g4mlsP: 'dengan \\(\\{p\\} = \\{1\\ \\ \\xi\\ \\ \\eta\\ \\ \\xi^2\\ \\ \\xi\\eta\\ \\ \\eta^2\\}^T\\), weight Gaussian \\(\\omega_K = e^{-(r/0.3\\alpha)^2}\\) di dalam bulatan berjejari \\(\\alpha = {alpha}\\) jarak nod dalam kekisi nod \\((\\xi,\\eta)\\). Support ialah bulatan dalam ruang parameter dan melengkung mengikut geometri dalam \\(x, y\\); ia berhenti hanya pada knot lines \\(C^0\\) bagi patch asal (knot daripada refinement tidak memotongnya), seperti N-RPIM dan NDM kami. Fungsinya berjumlah 1 dan licin kecuali lompatan sekitar \\(1.5\\times10^{-5}\\) apabila satu nod keluar daripada support (Gaussian dipotong), tetapi tidak menginterpolasi: \\(N_J(\\xi_J,\\eta_J) = {own}\\), jadi \\(\\hat T_J\\) ialah pekali, bukan suhu pada nod.',
      g4mlsX: 'dengan \\(\\{p\\} = \\{1\\ \\ x\\ \\ y\\ \\ x^2\\ \\ xy\\ \\ y^2\\}^T\\), weight quartic spline \\(\\omega_K\\) di dalam bulatan berjejari \\(d_K = \\alpha h_K\\), \\(\\alpha = {alpha}\\), dalam \\(x, y\\) (EFG). Satu nod berada dalam support sesuatu titik hanya jika garis lurus antara keduanya kekal di dalam domain (visibility criterion; sempadan yang digunakan ialah sempadan perwakilan itu sendiri, disampel antara nod sempadan). Licin, partition of unity, tidak menginterpolasi: \\(N_J(x_J, y_J) = {own}\\).',
      g4rpim: 'Di sini \\(N_J\\) datang daripada radial point interpolation dalam kekisi parameter \\((\\xi,\\eta)\\): pada setiap titik, nod di dalam support (jejari \\(\\alpha = {alpha}\\) jarak nod) diinterpolasi secara exact oleh fungsi radial multiquadric \\(R_K(r) = (r^2 + c^2)^{q}\\) ditambah polinomial linear,',
      g4rpimP: 'Moment matrix \\([A]\\) bagi support ialah matrix teraugmentasi di atas (ditulis \\([G]\\) dalam paper N-RPIM; di sini \\([G]\\) dikhaskan untuk metrik NDM). Shape functions memenuhi \\(N_I(\\xi_J,\\eta_J) = \\delta_{IJ}\\) (disemak: {own}) dan \\(\\sum_J N_J = 1\\): inilah interpolasi N-RPIM kami (Mokhtaram et al. 2022); support berhenti pada knot lines \\(C^0\\).',
      g4iso: 'Geometri dan field menggunakan fungsi yang sama di sini (\\(N^{\\mathrm{geo}}_k = N_k\\)): gandingan isoparametric, yang menghasilkan semula sebarang field linear dalam \\(x, y\\) secara exact.',
      g4noniso: 'Geometri (langkah 3) dan field menggunakan fungsi berbeza di sini, jadi gandingan ini bukan isoparametric: field linear dalam \\(x, y\\) dihasilkan semula secara exact hanya jika ruang field mengandungi map, atau jika field dibina terus dalam \\(x, y\\).',
      g4grad: 'Shape functions dibina dalam \\((\\xi,\\eta)\\), jadi derivative yang diperlukan dalam pernyataan kamiran datang daripada chain rule dengan Jacobian langkah 3:',
      g4gradX: 'Shape functions dibina terus dalam \\(x, y\\), jadi derivative-nya tidak memerlukan Jacobian; map langkah 3 digunakan hanya untuk meletakkan dan memberi weight kepada Gauss points.',
      g4num: 'Disemak pada satu nod dalaman: \\(\\sum_J N_J = {pu}\\), \\(N_J\\) pada nodnya sendiri \\(= {own}\\); {sup} shape functions tidak sifar pada satu Gauss point tipikal.',
      g5: 'Memasukkan approximation ke dalam weak form dengan \\(w_I = N_I\\), dan mengeluarkan anu (pemalar) daripada kamiran, memberi satu persamaan bagi setiap \\(I\\):',
      g5s: 'Memasukkan \\(\\{u^h\\} = [N]\\{\\hat u\\}\\) ke dalam weak form dan memberi pemberat dengan \\([N]^T\\) memberi \\(2n\\) persamaan; dengan strain matrix \\([B] = [\\partial]^T[N]\\) ia berbunyi',
      g5B: 'Satu blok \\(2\\times2\\) tipikal stiffness matrix menggandingkan nod \\(I\\) dan \\(J\\) melalui strain matrix masing-masing:',
      g5def: 'Sekarang mari kita takrifkan matrix dan vektor berikut. Kamiran di sebelah kiri ialah conductance matrix, kamiran di sebelah kanan ialah vektor penjanaan haba dan vektor natural boundary condition:',
      g5defs: 'Sekarang mari kita takrifkan stiffness matrix, vektor body force dan vektor natural boundary condition:',
      g5typ: 'Satu entri tipikal, contohnya \\(K_{34}\\), diperoleh dengan membuat pendaraban dari kiri ke kanan dan mengamirkan:',
      g5pull: 'Kamiran dinilai cell demi cell: \\(\\Omega\\) ialah kesatuan \\(n_e = {nc}\\) cell \\(\\Omega_e\\) ({cells}), setiap satu imej bagi satu cell parameter \\(\\widehat\\Omega_e\\), yang pula imej bagi parent square. Dengan transformasi derivative langkah 4 dan Gauss quadrature, \\(n_g\\times n_g = {ng}\\times{ng}\\) titik setiap cell,',
      g5pullX: 'Kamiran dinilai cell demi cell atas \\(n_e = {nc}\\) background cells \\(\\Omega_e\\) dengan Gauss quadrature, \\(n_g\\times n_g = {ng}\\times{ng}\\) titik setiap cell; shape functions dan derivative-nya dinilai dalam \\(x, y\\) pada setiap Gauss point:',
      g5W: 'dengan \\(W_g\\) hasil darab dua weight Gauss 1D dan \\(\\Delta\\xi_e\\,\\Delta\\eta_e/4\\) ialah Jacobian daripada parent square ke cell parameter.',
      g5asm: 'Jumlah atas cell ialah assembly. Setiap cell \\(e\\) memberi satu local matrix \\([k]\\) atas shape functions yang tidak sifar di dalamnya, \\([k]\\{\\hat T_e\\} = \\{q\\} + \\{b\\} = \\{r\\}\\), dan entrinya ditambah ke baris dan lajur degrees of freedom global yang sepadan, \\(K_{IJ} \\mathrel{+}= k_{ij}\\). Ketik satu cell dalam paparan fizikal untuk melihat Gauss points-nya, \\([k]\\) dan tempat ia mendarat dalam \\([K]\\).',
      g5nat: 'Sisi berbeban menyumbang kepada \\(\\{B\\}\\) melalui kamiran garis shape functions darab flux atau traction yang ditetapkan, dengan Gauss points sepanjang sisi (anak panah emas).',
      d5: 'Memasukkan approximation \\(T^h = \\sum_J N_J \\hat T_J\\) ke dalam imbangan cell \\(\\Omega_I\\), dengan anu di luar kamiran, memberi baris \\(I\\) sistem, satu pekali \\(K_{IJ}\\) bagi setiap shape function yang mencapai sempadan cell:',
      d5s: 'Memasukkan \\(\\{u^h\\} = [N]\\{\\hat u\\}\\) ke dalam keseimbangan cell \\(\\Omega_I\\), dengan \\(\\{\\sigma^h\\} = [E][B]\\{\\hat u\\}\\), memberi dua baris sistem, satu blok \\(2\\times2\\) bagi setiap nod yang mencapai sempadan cell:',
      d5map: 'Apabila field dibina dalam \\((\\xi,\\eta)\\), cell ialah segi empat tepat dalam parameter square dengan sisi bawah (b), kanan (r), atas (t) dan kiri (l). Flux fizikal melalui satu sisi datang daripada map: dengan Jacobian row-derivative langkah 3, komponen flux dalam arah parameter ialah',
      d5sides: 'dan normal keluar empat sisi hanyalah \\((0,-1)\\), \\((1,0)\\), \\((0,1)\\), \\((-1,0)\\) dalam parameter square, jadi imbangan cell menjadi empat kamiran satu dimensi (setiap satu dengan \\(n_g = {ng}\\) Gauss points setiap selang knot):',
      d5sidesS: 'Sepanjang satu sisi, dengan \\(\\tau\\) parameter berjalan (\\(\\xi\\) atau \\(\\eta\\), lawan arah jam), normal darab unsur panjang datang daripada map, jadi setiap sisi ialah kamiran satu dimensi dengan \\(n_g = {ng}\\) Gauss points setiap selang knot:',
      d5sidesX: 'Cell bagi nod \\(I\\) ialah dual cell kekisi nod dalam \\(x, y\\) (melalui titik tengah dan sentroid background cells); setiap sisi lurus dikamirkan dengan \\(n_g = {ng}\\) Gauss points dan normalnya ialah normal geometri sisi itu. Derivative shape functions diambil terus dalam \\(x, y\\).',
      d5layoutNode: 'Layout cell: setiap cell \\(\\Omega_I\\) berpusat pada nodnya, mencapai separuh jalan ke nod jiran (γ = {g}); di sempadan, nod terletak pada sisi cell.',
      d5layoutGrid: 'Layout cell: grid sekata {I} × {J} atas indeks nod, dipetakan ke parameter square melalui koordinat nod dan diskala oleh γ = {g}; jika nod dijarakkan sama rata, ia ialah grid sekata parameter square yang digunakan oleh NDM. Nod \\(I\\) dipasangkan dengan cell \\(\\Omega_I\\) melalui indeksnya dan terletak di dalamnya, tetapi cell itu tidak berpusat padanya: inilah kebebasan yang ditawarkan oleh divergence form. Grid yang mengabaikan nod tidak sekata (knot span tidak sama, seperti web post cellular beam) akan meninggalkan nod di luar cell-nya dan boleh menjadikan sistem singular.',
      d5gamma1: 'Dengan γ < 1 cell meninggalkan jurang dan dengan γ > 1 ia bertindih; sistem kekal segi empat sama kerana masih ada satu cell bagi setiap anu.',
      d5ess: 'Nod pada \\(\\Gamma_D\\) menggantikan imbangannya dengan baris collocation \\(\\sum_J N_J(x_I, y_I)\\,\\hat T_J = \\bar T\\), iaitu hanya \\(\\hat T_I = \\bar T\\) bagi field yang menginterpolasi; bagi MLS ia persamaan sebenar atas support, kerana \\(\\hat T_I\\) bukan suhu pada nod.',
      d5essS: 'Nod pada \\(\\Gamma_D\\) menggantikan keseimbangannya dengan \\(\\sum_J N_J(x_I, y_I)\\,\\hat u_J = \\bar u\\) dan \\(\\sum_J N_J(x_I, y_I)\\,\\hat v_J = \\bar v\\).',
      d5tap: 'Ketik satu nod dalam paparan fizikal untuk melihat cell-nya, Gauss points pada sisinya dan baris \\([K]\\) yang dihasilkannya.',
      g6: 'Mengumpulkan {n} persamaan komponen memberi persamaan masalah yang telah di-discretize, satu sistem linear bagi {n} anu (yang akan diselesaikan di sini; tool ini berhenti sebelum itu):',
      g6props: '\\([K]\\) simetri, \\(K_{IJ} = K_{JI}\\), kerana weak form melayan \\(w_I\\) dan \\(T^h\\) secara sama, dan sparse kerana setiap shape function bertindih dengan sedikit sahaja yang lain: {nnz} entri tidak sifar daripada {n}² ({dens}), bandwidth {bw}.',
      g6propsS: '\\([K]\\) simetri, \\(K_{IJ} = K_{JI}\\), kerana weak form melayan weight functions dan sesaran secara sama, dan sparse kerana setiap shape function bertindih dengan sedikit sahaja yang lain: {nnz} entri tidak sifar daripada {n}² ({dens}), bandwidth {bw}.',
      g6ess: 'Essential boundary condition belum digunakan lagi; tanpanya sistem singular. Kaedah:',
      g6direct: 'Row–column condensation (partition). Anu pada \\(\\Gamma_D\\) diketahui ({np} daripadanya, subskrip \\(c\\)); selebihnya bebas (\\(f\\)). Memisahkan sistem dan memindahkan lajur yang diketahui ke sebelah kanan:',
      g6directN: 'Dengan {np} nilai ditetapkan, sistem yang perlu diselesaikan mengecil kepada {nf} persamaan. Baris kedua, \\([K_{cf}]\\{\\hat T_f\\} + [K_{cc}]\\{\\bar T_c\\} = \\{R_c\\}\\), memberi tindak balas (flux sempadan) selepas itu. Kaedah ini memerlukan nilai sempadan menjadi nilai nod, \\(N_I(x_J,y_J) = \\delta_{IJ}\\) pada \\(\\Gamma_D\\), atau, bagi NURBS, sempadan hanya bergantung pada control values sempadan (benar bagi open knot vector; exact di sini kerana \\(\\bar T\\) malar).',
      g6directNS: 'Dengan {np} nilai ditetapkan, sistem yang perlu diselesaikan mengecil kepada {nf} persamaan. Baris kedua, \\([K_{cf}]\\{\\hat u_f\\} + [K_{cc}]\\{\\bar u_c\\} = \\{R_c\\}\\), memberi tindak balas penyokong selepas itu. Kaedah ini memerlukan nilai sempadan menjadi nilai nod, \\(N_I(x_J,y_J) = \\delta_{IJ}\\) pada \\(\\Gamma_D\\), atau, bagi NURBS, sempadan hanya bergantung pada control values sempadan (benar bagi open knot vector; exact di sini kerana \\(\\bar u = 0\\)).',
      g6directU: 'Condensation tidak tersedia bagi field ini: anu bukan nilai nod, \\(N_I(x_J,y_J)\\ne\\delta_{IJ}\\), jadi menetapkan \\(\\hat T_c\\) tidak menetapkan \\(T^h\\) pada \\(\\Gamma_D\\). Sistem dipaparkan tanpa essential condition; pilih penalty atau Lagrange multipliers.',
      g6pen: 'Penalty. Syarat ditambah ke dalam weak form sebagai kamiran sempadan yang diberi pemberat nombor besar \\(\\beta\\) (di sini \\(\\beta = {beta}\\)): sistem mengekalkan saiz dan simetrinya, syarat dipenuhi secara anggaran sahaja, dan conditioning memburuk apabila \\(\\beta\\) membesar.',
      g6nit: 'Kaedah Nitsche (Nitsche 1971). Tindak balas pada \\(\\Gamma_D\\) ditulis menggunakan field itu sendiri, sebutan itu dijadikan simetri, dan sebutan penalty dengan \\(\\beta_N = \\alpha_N {e}/h\\) mengekalkan matrix positive definite (\\(\\alpha_N = {alpha}\\); \\(h\\) ialah lebar cell bersebelahan \\(\\Gamma_D\\) pada setiap titik sempadan; di sini \\(\\beta_N\\) {brange}): sistem mengekalkan saiz dan simetrinya, dan tidak seperti kaedah penalty ia konsisten, jadi penyelesaian exact memenuhinya bagi sebarang \\(\\beta_N\\) dan \\(\\beta_N\\) yang sederhana sudah memadai.',
      g6nitEq: '= {v}', g6nitRange: 'berjulat dari {a} hingga {b}',
      g6lag: 'Lagrange multipliers. Field pendarab \\(\\lambda\\) pada \\(\\Gamma_D\\) ({nl} nilai, diinterpolasi linear antara nod sisi oleh \\(\\psi_l\\)) mengenakan syarat secara exact; sistem membesar kepada {N} persamaan dan menjadi sistem saddle-point simetri dengan blok sifar, indefinite tetapi exact.',
      g6none: 'Tiada sisi essential dipilih, jadi \\([K]\\) singular: suhu malar ialah null mode, \\([K]\\{1\\} = \\{0\\}\\) (jumlah baris sifar). Sekurang-kurangnya satu nilai mesti ditetapkan sebelum sistem boleh diselesaikan.',
      g6noneS: 'Tiada sisi essential dipilih, jadi \\([K]\\) singular: tiga gerakan jasad tegar (dua translasi dan satu putaran) ialah null modes.',
      d6: 'Mengumpulkan baris-baris, satu imbangan setiap cell ditambah satu syarat nilai setiap nod pada \\(\\Gamma_D\\), memberi sistem {n} persamaan bagi {n} anu:',
      d6props: '\\([K]\\) tidak simetri: baris \\(I\\) ialah imbangan cell \\(\\Omega_I\\), lajur \\(J\\) pengaruh anu \\(J\\); {nnz} entri tidak sifar daripada {n}² ({dens}), bandwidth {bw}. Penyelesai tidak simetri (LU) diperlukan; essential condition sudah ada di dalamnya melalui baris collocation, jadi tiada langkah condensation selepas ini.',
      d6none: 'Tiada sisi essential dipilih: setiap baris ialah imbangan dan suhu malar ialah null mode, \\([K]\\{1\\} = \\{0\\}\\), jadi \\([K]\\) singular.',
      m_iga: 'Isogeometric analysis (IGA): basis NURBS yang sama untuk geometri dan field (Hughes, Cottrell dan Bazilevs 2005).',
      m_igafv: 'Field NURBS dengan imbangan cell: control volume isogeometric analysis (CV-IGA, Kamber, Gotovac, Kozulić dan Gotovac 2022), satu cell bagi setiap basis function dengan sisinya di tengah-tengah antara Greville points berjiran dalam ruang parameter, sama seperti cell di sekeliling nod di sini. Mereka menggunakan basis functions Fup; di sini basisnya NURBS.',
      m_fenurbs: 'Field Lagrange atas geometri NURBS exact: map exact, field ialah finite element \\(C^0\\) dalam ruang parameter. Geometri dan field dipilih secara bebas, seperti dalam Geometry-Independent Field approximaTion (GIFT, Atroshchenko et al. 2018). NEFEM (Sevilla et al. 2008) mempunyai matlamat yang sama, sempadan NURBS exact dengan field polinomial, tetapi ia menggunakan NURBS hanya pada sempadan, element biasa di dalam dan polinomial dalam \\(x, y\\): binaan yang berbeza.',
      m_fenurbsD: 'Field Lagrange ({el}) atas geometri NURBS exact dengan imbangan cell: NDFEM, NURBS-Divergence FEM (Rasin et al. 2026, dengan element Q4). Garis di pertengahan antara nod jiran memotong setiap element kepada satu sub-area bagi setiap nod (bagi Q4, dua garis tengahnya), dan cell sesuatu nod ialah gabungan sub-area itu, jadi imbangannya ialah imbangan control-volume finite element method (CVFEM, Baliga dan Patankar 1980), di sini atas map NURBS exact, seperti NDM bagi field meshless.',
      m_nrpim: 'N-RPIM (Mokhtaram et al. 2022): radial point interpolation meshfree yang dibina dalam ruang parameter NURBS, Galerkin weak form.',
      m_nmls: 'MLS meshfree dibina dalam ruang parameter NURBS dengan Galerkin weak form: binaan N-RPIM dengan approximation MLS seperti NDM. Tiada nama mantap.',
      m_ndm: 'NDM, NURBS-Divergence-Meshless (Rasin et al. 2025): cell dalam ruang parameter NURBS, divergence theorem, approximation {b}.',
      m_efgN: 'Element-free Galerkin (EFG, Belytschko, Lu dan Gu 1994) atas geometri exact: nod dipetakan oleh NURBS, shape functions dan support dalam \\(x, y\\). Map exact digunakan hanya untuk kamiran.',
      m_efgND: 'MLS meshfree dalam \\(x, y\\) dengan imbangan dual cell setiap nod: skim jenis MLPG5 (meshless local Petrov–Galerkin dengan Heaviside step function sebagai test function, Atluri dan Shen 2002), di sini atas map exact dan dengan cell poligon menggantikan bulatan.',
      m_bsfe: 'Field B-spline atas map finite element: geometri ialah mesh, field ialah basis B-spline licin bagi pembahagian yang sama. Luar biasa (field lebih licin daripada map) dan dipaparkan untuk menegaskan bahawa geometri dan field tidak semestinya berkongsi basis.',
      m_bsfeD: 'Field B-spline atas map finite element dengan imbangan cell.',
      m_fem: 'Finite element method isoparametric: fungsi Lagrange yang sama untuk geometri dan field ({el}).',
      m_femSub: 'Finite element dengan field berdarjah lebih tinggi daripada map (sub-parametric): geometri {g}, field {f}.',
      m_femSuper: 'Finite element dengan field berdarjah lebih rendah daripada map (super-parametric): geometri {g}, field {f}. Field linear dalam \\(x, y\\) tidak lagi dihasilkan semula secara exact.',
      m_femD: 'Field Lagrange dengan imbangan cell: control-volume finite element method (CVFEM, Baliga dan Patankar 1980), skim finite-volume berpusat bucu yang flux-nya dinilai dengan shape functions element.',
      m_efgFe: 'Element-free Galerkin dengan background mesh: element hanya meletakkan Gauss points; field adalah meshfree dalam \\(x, y\\).',
      m_mfFeP: 'Field meshfree dibina dalam ruang parameter mesh (\\((\\xi,\\eta)\\) global bagi mesh berstruktur), Galerkin weak form.',
      m_mfFePD: 'Field meshfree dibina dalam ruang parameter mesh dengan imbangan cell: binaan NDM atas map finite element dan bukannya map NURBS.',
      m_efgFeD: 'MLS meshfree dalam \\(x, y\\) dengan imbangan cell atas dual cells nod mesh: skim jenis MLPG5 (Atluri dan Shen 2002) dengan cell poligon.',
      m_bsmf: 'Field B-spline atas map meshfree: geometri diinterpolasi daripada nod oleh {gb}, field ialah basis B-spline bagi pembahagian yang sama.',
      m_bsmfD: 'Field B-spline atas map meshfree ({gb}) dengan imbangan cell.',
      m_femf: 'Field Lagrange atas map meshfree: geometri {gb} daripada nod, finite element \\(C^0\\) dalam ruang parameter untuk field.',
      m_femfD: 'Field Lagrange atas map meshfree ({gb}) dengan imbangan cell: jenis CVFEM, tanpa NURBS atau mesh.',
      m_mfmf: 'Geometri meshfree dan field meshfree atas kekisi nod yang sama (map {gb}, field {fb}), Galerkin weak form. Meshfree dalam erti kata kedua-dua approximation tidak memerlukan connectivity element, hanya nod dan koordinat parameternya; kamiran masih menggunakan background cells.',
      m_mfmfD: 'Binaan NDM atas map meshfree: cell dalam kekisi parameter, divergence theorem, field {fb}, dan geometri {gb} daripada nod menggantikan NURBS.',
      m_efg: 'Element-free Galerkin (EFG, Belytschko, Lu dan Gu 1994): MLS dalam \\(x, y\\); map meshfree daripada nod yang sama ({gb}) hanya meletakkan dan memberi weight kepada Gauss points. EFG meshfree dari segi approximation, bukan dari segi kamiran.',
      m_efgD: 'MLS dalam \\(x, y\\) dengan imbangan dual cell setiap nod: skim jenis MLPG5 (Atluri dan Shen 2002); map meshfree ({gb}) hanya meletakkan Gauss points.',
      c_span: 'knot spans', c_el: 'element', c_bg: 'cell kekisi', q4: 'Q4, bilinear', q9: 'Q9, biquadratic', spP: 'ruang parameter (ξ, η)', spX: 'ruang fizikal (x, y)',
      gbMls: 'MLS', gbRbf: 'RBF'
    }
  };

  // short names of the pairings (bold at the start of the method line, title of the derivation document)
  var NAMES = {
    en: { m_iga: 'IGA', m_igafv: 'CV-IGA', m_fenurbs: 'Exact-geometry FEM (GIFT-type)', m_fenurbsD: 'NDFEM', m_nrpim: 'N-RPIM',
          m_nmls: 'Parameter-space MLS, Galerkin', m_ndm: 'NDM', m_efgN: 'EFG on the exact geometry', m_efgND: 'MLPG5-type on the exact geometry',
          m_bsfe: 'B-spline field on an FE map', m_bsfeD: 'B-spline field on an FE map, cell balances', m_fem: 'Isoparametric FEM', m_femSub: 'Sub-parametric FEM',
          m_femSuper: 'Super-parametric FEM', m_femD: 'CVFEM', m_efgFe: 'EFG with a background mesh', m_mfFeP: 'Parameter-space meshfree on an FE map',
          m_mfFePD: 'NDM-type on an FE map', m_efgFeD: 'MLPG5-type', m_bsmf: 'B-spline field on a meshfree map', m_bsmfD: 'B-spline field on a meshfree map, cell balances',
          m_femf: 'Lagrange field on a meshfree map', m_femfD: 'CVFEM-type on a meshfree map', m_mfmf: 'Meshfree (map and field)', m_mfmfD: 'NDM-type on a meshfree map',
          m_efg: 'EFG', m_efgD: 'MLPG5-type' },
    ms: { m_iga: 'IGA', m_igafv: 'CV-IGA', m_fenurbs: 'FEM geometri exact (jenis GIFT)', m_fenurbsD: 'NDFEM', m_nrpim: 'N-RPIM',
          m_nmls: 'MLS ruang parameter, Galerkin', m_ndm: 'NDM', m_efgN: 'EFG atas geometri exact', m_efgND: 'Jenis MLPG5 atas geometri exact',
          m_bsfe: 'Field B-spline atas map FE', m_bsfeD: 'Field B-spline atas map FE, imbangan cell', m_fem: 'FEM isoparametric', m_femSub: 'FEM sub-parametric',
          m_femSuper: 'FEM super-parametric', m_femD: 'CVFEM', m_efgFe: 'EFG dengan background mesh', m_mfFeP: 'Meshfree ruang parameter atas map FE',
          m_mfFePD: 'Jenis NDM atas map FE', m_efgFeD: 'Jenis MLPG5', m_bsmf: 'Field B-spline atas map meshfree', m_bsmfD: 'Field B-spline atas map meshfree, imbangan cell',
          m_femf: 'Field Lagrange atas map meshfree', m_femfD: 'Jenis CVFEM atas map meshfree', m_mfmf: 'Meshfree (map dan field)', m_mfmfD: 'Jenis NDM atas map meshfree',
          m_efg: 'EFG', m_efgD: 'Jenis MLPG5' }
  };
  // a regular grid of cells, not centred on the nodes, turns a control-volume scheme with a Lagrange or spline field into the subdomain method
  var GRID = {
    en: { n: ', grid cells (subdomain method)', t: ' With the regular grid of cells, which are not centred on the nodes, this is the subdomain method of weighted residuals with these trial functions rather than a control-volume method.' },
    ms: { n: ', cell grid (subdomain method)', t: ' Dengan grid cell sekata, yang tidak berpusat pada nod, ini ialah subdomain method of weighted residuals dengan trial functions ini, bukan kaedah control-volume.' }
  };

  function fill(s, o) { return s.replace(/\{(\w+)\}/g, function (_, k) { return o[k] != null ? o[k] : '{' + k + '}'; }); }
  function fmt(v, d) { if (!isFinite(v)) return '—'; if (v === 0) return '0'; var a = Math.abs(v); if (a >= 1e4 || a < 1e-3) return v.toExponential(d == null ? 2 : d).replace(/e([+-]?\d+)/, function (_, e) { return ' \\times 10^{' + (+e) + '}'; }); return String(+v.toPrecision(d == null ? 4 : d)); }
  function fmtT(v, d) { return fmt(v, d).replace(/ \\times 10\^\{(-?\d+)\}/, ' × 10^$1'); }

  // name of the method made by the pair geometry × field × form
  function methodKey(cfg, md) {
    var g = cfg.geom, f = cfg.field, D = cfg.form === 'div', sp = md.space;
    if (g === 'nurbs') {
      if (f === 'nurbs') return D ? 'm_igafv' : 'm_iga';
      if (f === 'fe') return D ? 'm_fenurbsD' : 'm_fenurbs';
      if (sp === 'param') return D ? 'm_ndm' : (md.field.basis === 'rpim' ? 'm_nrpim' : 'm_nmls');
      return D ? 'm_efgND' : 'm_efgN';
    }
    if (g === 'fe') {
      if (f === 'nurbs') return D ? 'm_bsfeD' : 'm_bsfe';
      if (f === 'fe') return D ? 'm_femD' : (md.field.order === md.geo.order ? 'm_fem' : md.field.order > md.geo.order ? 'm_femSub' : 'm_femSuper');
      if (sp === 'param') return D ? 'm_mfFePD' : 'm_mfFeP';
      return D ? 'm_efgFeD' : 'm_efgFe';
    }
    if (f === 'nurbs') return D ? 'm_bsmfD' : 'm_bsmf';
    if (f === 'fe') return D ? 'm_femfD' : 'm_femf';
    if (sp === 'param') return D ? 'm_mfmfD' : 'm_mfmf';
    return D ? 'm_efgD' : 'm_efg';
  }
  // geometry and field share their functions: NURBS × NURBS, or Lagrange × Lagrange of the same order
  function isoparametric(md) {
    var g = md.geo, f = md.field;
    return (g.kind === 'nurbs' && f.kind === 'nurbs' && f.rat) || (g.kind === 'fe' && f.kind === 'fe' && f.order === g.order);
  }

  /* ── recurring LaTeX pieces ───────────────────────────────────── */
  var dX = '\\dfrac{\\partial}{\\partial x}', dY = '\\dfrac{\\partial}{\\partial y}';
  var OPV = '\\{\\partial\\} = \\begin{Bmatrix}' + dX + ' & ' + dY + '\\end{Bmatrix}';                         // {∂} row vector (heat)
  var OPM = '[\\partial] = \\begin{bmatrix}' + dX + ' & 0 & ' + dY + '\\\\[4pt] 0 & ' + dY + ' & ' + dX + '\\end{bmatrix}';   // [∂] operator matrix (stress)
  var EH = '[E] = \\begin{bmatrix} k_x & 0\\\\ 0 & k_y\\end{bmatrix}';
  var ES = '[E] = \\frac{E}{1-\\nu^2}\\begin{bmatrix}1 & \\nu & 0\\\\ \\nu & 1 & 0\\\\ 0 & 0 & \\frac{1-\\nu}{2}\\end{bmatrix}';
  var NM = '[N] = \\begin{bmatrix} N_1 & 0 & N_2 & 0 & \\cdots & N_n & 0\\\\ 0 & N_1 & 0 & N_2 & \\cdots & 0 & N_n\\end{bmatrix}';
  function BJ(J) { return '[B_' + J + '] = \\begin{bmatrix}\\frac{\\partial N_' + J + '}{\\partial x} & 0\\\\[3pt] 0 & \\frac{\\partial N_' + J + '}{\\partial y}\\\\[3pt] \\frac{\\partial N_' + J + '}{\\partial y} & \\frac{\\partial N_' + J + '}{\\partial x}\\end{bmatrix}'; }
  var NMAT = '[n] = \\begin{bmatrix} n_x & 0 & n_y\\\\ 0 & n_y & n_x\\end{bmatrix}';
  var JAC = '[J] = \\begin{bmatrix}\\dfrac{\\partial x}{\\partial\\xi} & \\dfrac{\\partial y}{\\partial\\xi}\\\\[6pt] \\dfrac{\\partial x}{\\partial\\eta} & \\dfrac{\\partial y}{\\partial\\eta}\\end{bmatrix}';
  var MAPGEO = 'x(\\xi,\\eta) = \\sum_{k} N^{\\mathrm{geo}}_k(\\xi,\\eta)\\,x_k, \\quad y(\\xi,\\eta) = \\sum_{k} N^{\\mathrm{geo}}_k(\\xi,\\eta)\\,y_k, \\qquad \\frac{\\partial x}{\\partial\\xi} = \\sum_{k} \\frac{\\partial N^{\\mathrm{geo}}_k}{\\partial\\xi}\\,x_k,\\ \\ \\dots';
  function gradT(f) { return '\\begin{Bmatrix}\\frac{\\partial ' + f + '}{\\partial x}\\\\[4pt] \\frac{\\partial ' + f + '}{\\partial y}\\end{Bmatrix} = [J]^{-1}\\begin{Bmatrix}\\frac{\\partial ' + f + '}{\\partial\\xi}\\\\[4pt] \\frac{\\partial ' + f + '}{\\partial\\eta}\\end{Bmatrix}'; }
  var DKk = 'k\\frac{\\partial N_I}{\\partial x}\\frac{\\partial N_J}{\\partial x} + k\\frac{\\partial N_I}{\\partial y}\\frac{\\partial N_J}{\\partial y}';

  function derive(model, lang) {
    var L = T[lang] || T.en, cfg = model.cfg, md = model.md, heat = md.dof === 1, D = cfg.form === 'div', st = model.stats, sys = model.sys, chk = F.checks(model);
    var H = F.HEAT, S = F.STRESS, steps = [], n = md.field.n, ndof = md.n, isP = md.space === 'param', fld = md.field, geo = md.geo;
    function p(s, o) { return { p: fill(s, o || {}) }; }
    function tex(s) { return { tex: s }; }
    var el = function (o) { return L[o === 2 ? 'q9' : 'q4']; };
    var ON = L.on, lev = md.level;
    var gb = geo.mf ? (geo.mf.basis === 'rbf' ? L.gbRbf : L.gbMls) + ' (' + (geo.mf.order === 2 ? L.oQuad : L.oLin) + ')' : '';
    var fb = fld.kind === 'mf' ? (fld.basis === 'rpim' ? 'RPIM' : 'MLS') : '';

    /* 0 ── the symbols */
    steps.push({ title: L.s0, blocks: [p(L.s0p), { symbols: SYMBOLS.map(function (r) { return [r[0], lang === 'ms' ? r[2] : r[1]]; }) }] });

    /* 1 ── governing equation and boundary conditions */
    var s1 = [];
    if (heat) {
      s1.push(p(L.p1heat));
      s1.push(tex(dX + '\\!\\left(k_x\\frac{\\partial T}{\\partial x}\\right) + ' + dY + '\\!\\left(k_y\\frac{\\partial T}{\\partial y}\\right) = -q_h \\qquad \\text{' + L.in + '}\\ \\Omega'));
      s1.push(p(L.p1heatOp, { k: H.k, s: md.src ? H.s : 0 }));
      s1.push(tex('\\{\\partial\\}[E]\\{\\partial\\}^T T = -q_h, \\qquad ' + OPV + ', \\qquad ' + EH + ' = k\\begin{bmatrix}1 & 0\\\\ 0 & 1\\end{bmatrix}'));
      s1.push(p(L.p1bc));
      s1.push(tex('\\left(k_x\\frac{\\partial T}{\\partial x}\\right)\\!\\Big|_b\\, n_x + \\left(k_y\\frac{\\partial T}{\\partial y}\\right)\\!\\Big|_b\\, n_y = q_b \\quad \\text{' + ON + '}\\ \\Gamma_N, \\qquad T\\big|_b = \\bar T \\quad \\text{' + ON + '}\\ \\Gamma_D'));
    } else {
      s1.push(p(L.p1stress));
      s1.push(tex('\\frac{\\partial\\sigma_{xx}}{\\partial x} + \\frac{\\partial\\sigma_{yx}}{\\partial y} + f_x = 0, \\qquad \\frac{\\partial\\sigma_{xy}}{\\partial x} + \\frac{\\partial\\sigma_{yy}}{\\partial y} + f_y = 0 \\qquad \\text{' + L.in + '}\\ \\Omega'));
      s1.push(p(L.p1stressOp));
      s1.push(tex('[\\partial]\\{\\sigma\\} = -\\{f\\}, \\qquad \\{\\sigma\\} = \\begin{Bmatrix}\\sigma_{xx}\\\\ \\sigma_{yy}\\\\ \\sigma_{xy}\\end{Bmatrix} = [E]\\{\\varepsilon\\}, \\qquad \\{\\varepsilon\\} = \\begin{Bmatrix}\\varepsilon_{xx}\\\\ \\varepsilon_{yy}\\\\ \\gamma_{xy}\\end{Bmatrix} = [\\partial]^T\\begin{Bmatrix}u\\\\ v\\end{Bmatrix} = [\\partial]^T\\{u\\}'));
      s1.push(tex(OPM + ', \\qquad ' + ES));
      s1.push(tex('[\\partial][E][\\partial]^T\\{u\\} = -\\{f\\} \\qquad \\text{' + L.in + '}\\ \\Omega'));
      s1.push(p(L.p1stressData, { E: S.E, nu: S.nu, t: S.t, b: md.src ? '\\{' + S.b[0] + '\\ \\ ' + S.b[1] + '\\}^T' : '\\{0\\}' }));
      s1.push(p(L.p1bc));
      s1.push(tex('\\{b\\} = \\begin{Bmatrix}\\sigma_{xx}n_x + \\sigma_{yx}n_y\\\\ \\sigma_{xy}n_x + \\sigma_{yy}n_y\\end{Bmatrix}\\!\\Bigg|_b = [n]\\{\\sigma\\}\\big|_b = \\{\\bar b\\} \\quad \\text{' + ON + '}\\ \\Gamma_N, \\qquad u\\big|_b = \\bar u,\\ \\ v\\big|_b = \\bar v \\quad \\text{' + ON + '}\\ \\Gamma_D'));
      s1.push(tex(NMAT));
    }
    var rows = F.EDGES.map(function (e) {
      var b = md.bc[e], lab = '\\(' + (e === 's0' ? '\\xi = 0' : e === 's1' ? '\\xi = 1' : e === 't0' ? '\\eta = 0' : '\\eta = 1') + '\\)';
      var kind = b === 'ess' ? L.eEss : b === 'nat' ? L.eNat : L.eZero, val = heat ? (b === 'ess' ? fill(L.eHeatEss, { v: H.Tbar }) : b === 'nat' ? fill(L.eHeatNat, { v: H.qbar }) : L.eHeatZero)
        : (b === 'ess' ? L.eStressEss : b === 'nat' ? fill(L.eStressNat, { v: S.tbar }) : L.eStressZero);
      return [lab, b === 'ess' ? '\\(\\Gamma_D\\)' : '\\(\\Gamma_N\\)', kind, val, b];
    });
    s1.push({ table: rows, head: L.edges });
    s1.push(p(L.p1choose));
    steps.push({ title: L.s1, blocks: s1 });

    /* 2 ── integral statement */
    var s2 = [];
    if (!D) {
      if (heat) {
        s2.push(p(L.g2a));
        s2.push(tex('\\int_\\Omega w_I\\left[' + dX + '\\!\\left(k\\frac{\\partial T^h}{\\partial x}\\right) + ' + dY + '\\!\\left(k\\frac{\\partial T^h}{\\partial y}\\right) + q_h\\right]d\\Omega = 0, \\qquad I = 1,\\dots,n'));
        s2.push(p(L.g2b));
        s2.push(tex('-\\int_\\Omega\\left(k\\frac{\\partial w_I}{\\partial x}\\frac{\\partial T^h}{\\partial x} + k\\frac{\\partial w_I}{\\partial y}\\frac{\\partial T^h}{\\partial y}\\right)d\\Omega + \\oint_\\Gamma w_I\\left(k\\frac{\\partial T^h}{\\partial x}n_x + k\\frac{\\partial T^h}{\\partial y}n_y\\right)d\\Gamma + \\int_\\Omega w_I\\,q_h\\,d\\Omega = 0'));
        s2.push(p(L.g2c));
        s2.push(tex('\\int_\\Omega\\left(k\\frac{\\partial w_I}{\\partial x}\\frac{\\partial T^h}{\\partial x} + k\\frac{\\partial w_I}{\\partial y}\\frac{\\partial T^h}{\\partial y}\\right)d\\Omega = \\int_\\Omega w_I\\,q_h\\,d\\Omega + \\int_{\\Gamma_N} w_I\\,q_b\\,d\\Gamma, \\qquad I = 1,\\dots,n'));
        s2.push(p(L.g2d));
      } else {
        s2.push(p(L.g2as));
        s2.push(tex('\\int_\\Omega [N]^T\\Big([\\partial][E][\\partial]^T\\{u^h\\} + \\{f\\}\\Big)\\,d\\Omega = \\{0\\}'));
        s2.push(p(L.g2bs));
        s2.push(tex('-\\int_\\Omega\\big([\\partial]^T[N]\\big)^T[E]\\,[\\partial]^T\\{u^h\\}\\,d\\Omega + \\oint_\\Gamma [N]^T[n][E][\\partial]^T\\{u^h\\}\\,d\\Gamma + \\int_\\Omega [N]^T\\{f\\}\\,d\\Omega = \\{0\\}'));
        s2.push(p(L.g2cs));
        s2.push(tex('\\int_\\Omega\\big([\\partial]^T[N]\\big)^T[E]\\,[\\partial]^T\\{u^h\\}\\,d\\Omega = \\int_\\Omega [N]^T\\{f\\}\\,d\\Omega + \\int_{\\Gamma_N}[N]^T\\{\\bar b\\}\\,d\\Gamma'));
        s2.push(p(L.g2dS));
      }
    } else if (heat) {
      s2.push(p(L.d2a));
      s2.push(tex('\\int_{\\Omega_I}\\left[' + dX + '\\!\\left(k\\frac{\\partial T}{\\partial x}\\right) + ' + dY + '\\!\\left(k\\frac{\\partial T}{\\partial y}\\right)\\right]d\\Omega + \\int_{\\Omega_I} q_h\\,d\\Omega = 0'));
      s2.push(p(L.d2b));
      s2.push(tex('\\oint_{\\partial\\Omega_I}\\left(k\\frac{\\partial T}{\\partial x}\\,n_x + k\\frac{\\partial T}{\\partial y}\\,n_y\\right)d\\Gamma + \\int_{\\Omega_I} q_h\\,d\\Omega = 0, \\qquad I = 1,\\dots,n'));
      s2.push(p(L.d2c));
      s2.push(tex('\\oint_{\\partial\\Omega_I\\setminus\\Gamma_N}\\left(k\\frac{\\partial T}{\\partial x}\\,n_x + k\\frac{\\partial T}{\\partial y}\\,n_y\\right)d\\Gamma = -\\int_{\\Omega_I} q_h\\,d\\Omega - \\int_{\\partial\\Omega_I\\cap\\Gamma_N} q_b\\,d\\Gamma'));
      s2.push(p(L.d2d));
    } else {
      s2.push(p(L.d2as));
      s2.push(tex('\\int_{\\Omega_I}\\big([\\partial]\\{\\sigma\\} + \\{f\\}\\big)\\,d\\Omega = \\{0\\} \\quad\\Rightarrow\\quad \\oint_{\\partial\\Omega_I}[n]\\{\\sigma\\}\\,d\\Gamma + \\int_{\\Omega_I}\\{f\\}\\,d\\Omega = \\{0\\}, \\qquad I = 1,\\dots,n'));
      s2.push(p(L.d2cs));
      s2.push(tex('\\oint_{\\partial\\Omega_I\\setminus\\Gamma_N}[n]\\{\\sigma\\}\\,d\\Gamma = -\\int_{\\Omega_I}\\{f\\}\\,d\\Omega - \\int_{\\partial\\Omega_I\\cap\\Gamma_N}\\{\\bar b\\}\\,d\\Gamma'));
      s2.push(p(L.d2d));
    }
    steps.push({ title: L.s2, blocks: s2 });

    /* 3 ── geometry */
    var s3 = [], nc = md.cells.length, ex = md.exactArea, ratio = ex ? fmtT(model.area / ex, 6) : null, area = fmtT(model.area, 6);
    s3.push(p(L.g3));
    s3.push(tex(MAPGEO));
    s3.push(tex('\\begin{Bmatrix}\\frac{\\partial}{\\partial\\xi}\\\\[4pt] \\frac{\\partial}{\\partial\\eta}\\end{Bmatrix} = [J]\\begin{Bmatrix}\\frac{\\partial}{\\partial x}\\\\[4pt] \\frac{\\partial}{\\partial y}\\end{Bmatrix}, \\qquad ' + JAC + ', \\qquad d\\Omega = |\\det[J]|\\,d\\xi\\,d\\eta'));
    if (geo.kind === 'nurbs') {
      s3.push(tex('x(\\xi,\\eta) = \\sum_{k=1}^{n_\\xi}\\sum_{l=1}^{n_\\eta} R^{p,q}_{k,l}(\\xi,\\eta)\\,x_{k,l}, \\qquad R^{p,q}_{k,l} = \\frac{N_{k,p}(\\xi)\\,M_{l,q}(\\eta)\\,w_{k,l}}{\\sum_{a}\\sum_{b} N_{a,p}(\\xi)\\,M_{b,q}(\\eta)\\,w_{a,b}} \\qquad (N^{\\mathrm{geo}}_k \\to R^{p,q}_{k,l})'));
      s3.push(p(ex ? L.g3nurbs : L.g3nurbsE, { np: geo.Sr.P.length, p: geo.Sr.p, q: geo.Sr.q, nc: nc, lev: lev, area: area, exact: ex ? fmtT(ex, 6) : '', ratio: ratio }));
    } else if (geo.kind === 'fe') {
      s3.push(tex('N^{\\mathrm{geo}}_k = N_a(\\tilde\\xi,\\tilde\\eta) \\ \\ (' + el(geo.order) + ',\\ a = 1,\\dots,' + (geo.order + 1) * (geo.order + 1) + '), \\qquad \\xi = \\xi_e + \\frac{1+\\tilde\\xi}{2}\\,\\Delta\\xi_e, \\quad \\eta = \\eta_e + \\frac{1+\\tilde\\eta}{2}\\,\\Delta\\eta_e'));
      s3.push(p(ex ? L.g3fe : L.g3feE, { nn: geo.M.nn, ne: geo.M.nel, kind: geo.order === 2 ? 'Q9' : 'Q4', el: el(geo.order), area: area, exact: ex ? fmtT(ex, 6) : '', ratio: ratio }));
    } else {
      var mf = geo.mf, oName = function (o) { return o === 2 ? L.oQuad : L.oLin; };
      s3.push(p(L.g3mf, { nn: mf.nn, basis: mf.basis === 'rbf' ? L.gbRbf : L.gbMls, ord: oName(mf.order), d: mf.d, nc: nc, interp: mf.basis === 'rbf' ? L.g3mfRbf : L.g3mfMls }));
      if (mf.basis === 'rbf') s3.push(tex('\\{N^{\\mathrm{geo}}\\} = \\{R(r)\\ \\ p(\\xi,\\eta)\\}\\,[A]^{-1}, \\qquad [A] = \\begin{bmatrix}[R_0] & [P_0]\\\\ [P_0]^T & [0]\\end{bmatrix}, \\qquad \\{p\\} = ' + (mf.order === 2 ? '\\{1\\ \\ \\xi\\ \\ \\eta\\ \\ \\xi^2\\ \\ \\xi\\eta\\ \\ \\eta^2\\}^T' : '\\{1\\ \\ \\xi\\ \\ \\eta\\}^T')));
      else s3.push(tex('N^{\\mathrm{geo}}_k = \\{p\\}^T[A]^{-1}\\{p_k\\}\\,\\omega_k, \\qquad [A] = \\sum_{K\\in S}\\omega_K\\,\\{p_K\\}\\{p_K\\}^T, \\qquad \\{p\\} = ' + (mf.order === 2 ? '\\{1\\ \\ \\xi\\ \\ \\eta\\ \\ \\xi^2\\ \\ \\xi\\eta\\ \\ \\eta^2\\}^T' : '\\{1\\ \\ \\xi\\ \\ \\eta\\}^T')));
      s3.push(p(L.g3mfOrd, { e1: fmtT(mf.err[1], 2), e2: fmtT(mf.err[2], 2), choice: mf.auto ? fill(L.g3mfAuto, { o: oName(mf.order) }) : fill(L.g3mfHand, { o: oName(mf.order), a: oName(mf.autoOrder) }) }));
      s3.push(p(ex ? L.g3mfArea : L.g3mfAreaE, { area: area, exact: ex ? fmtT(ex, 6) : '', ratio: ratio }));
    }
    s3.push(p(L.g3jac, { jmin: fmtT(model.jmin, 3), jmax: fmtT(model.jmax, 3), state: model.jmin > 0 ? L.jOk : L.jBad }));
    steps.push({ title: L.s3, blocks: s3 });

    /* 4 ── shape functions and degrees of freedom */
    var s4 = [], own = fmtT(chk.own, 4), pu = fmtT(chk.pu, 6);
    if (heat) {
      s4.push(p(L.g4, { n: n }));
      s4.push(tex('T^h = N_1\\hat T_1 + N_2\\hat T_2 + \\cdots + N_n\\hat T_n = \\sum_{J=1}^{n} N_J\\,\\hat T_J = \\{N\\}\\{\\hat T\\}, \\qquad \\{N\\} = \\{N_1\\ \\ N_2\\ \\cdots\\ N_n\\}, \\quad \\{\\hat T\\} = \\begin{Bmatrix}\\hat T_1\\\\ \\vdots\\\\ \\hat T_n\\end{Bmatrix}'));
    } else {
      s4.push(p(L.g4s, { n: n }));
      s4.push(tex('u^h = \\sum_{J=1}^{n} N_J\\,\\hat u_J, \\quad v^h = \\sum_{J=1}^{n} N_J\\,\\hat v_J \\qquad\\Longrightarrow\\qquad \\{u^h\\} = \\begin{Bmatrix}u^h\\\\ v^h\\end{Bmatrix} = [N]\\{\\hat u\\}'));
      s4.push(tex(NM));
    }
    if (!D) s4.push(p(L.g4w));
    if (fld.kind === 'nurbs') {
      s4.push(tex(fld.rat ? 'N_J(\\xi,\\eta) = R^{p,q}_{k,l}(\\xi,\\eta), \\qquad J \\leftrightarrow (k,l), \\quad n = n_\\xi n_\\eta = ' + fld.S.nu + '\\times' + fld.S.nv + ' = ' + n
        : 'N_J(\\xi,\\eta) = N_{k,p}(\\xi)\\,M_{l,q}(\\eta), \\qquad J \\leftrightarrow (k,l), \\quad n = ' + fld.S.nu + '\\times' + fld.S.nv + ' = ' + n));
      var NIa = fld.S.p === 1, NIb = fld.S.q === 1, NIk = (NIa ? fld.S.nu : 2) * (NIb ? fld.S.nv : 2);
      s4.push(p(fld.rat ? L.g4nurbs : L.g4bspline, { own: own, lev: lev, interp: fill(NIa && NIb ? L.g4iAll : NIa ? L.g4iXi : NIb ? L.g4iEta : L.g4iCorner, { own: own, k: NIk }) }));
    } else if (fld.kind === 'fe') {
      s4.push(tex('N_J(\\xi,\\eta) = N_a(\\tilde\\xi,\\tilde\\eta) \\ \\ (' + el(fld.order) + '), \\qquad N_a(\\tilde\\xi_b, \\tilde\\eta_b) = \\delta_{ab}, \\qquad n = ' + fld.I + '\\times' + fld.J + ' = ' + n));
      s4.push(p(L.g4fe, { el: el(fld.order), nn: n, own: own }));
    } else if (fld.basis === 'rpim') {
      s4.push(p(L.g4rpim, { alpha: fld.alpha }));
      s4.push(tex('T^h(\\xi,\\eta) = \\sum_{K\\in S} R_K(r)\\,a_K + \\sum_{m=1}^{3} p_m(\\xi,\\eta)\\,b_m, \\qquad \\begin{bmatrix}[R_0] & [P_0]\\\\ [P_0]^T & [0]\\end{bmatrix}\\begin{Bmatrix}\\{a\\}\\\\ \\{b\\}\\end{Bmatrix} = \\begin{Bmatrix}\\{\\hat T_S\\}\\\\ \\{0\\}\\end{Bmatrix}'));
      s4.push(tex('\\{N\\} = \\{R(r)\\ \\ p(\\xi,\\eta)\\}\\,[A]^{-1}, \\qquad [A] = \\begin{bmatrix}[R_0] & [P_0]\\\\ [P_0]^T & [0]\\end{bmatrix}'));
      s4.push(p(L.g4rpimP, { own: own }));
    } else {
      s4.push(p(L.g4mls, { sp: isP ? L.spP : L.spX }));
      s4.push(tex('N_J = \\{p\\}^T[A]^{-1}\\{p_J\\}\\,\\omega_J, \\qquad [A] = \\sum_{K\\in S} \\omega_K\\,\\{p_K\\}\\{p_K\\}^T, \\qquad \\{p_K\\} = \\{p\\}\\big|_{\\text{node }K}'));
      s4.push(p(isP ? L.g4mlsP : L.g4mlsX, { alpha: fld.alpha, own: own }));
    }
    s4.push(p(isoparametric(md) ? L.g4iso : L.g4noniso));
    if (isP) { s4.push(p(L.g4grad)); s4.push(tex(gradT('N_J') + ' = \\frac{1}{\\det[J]}\\begin{bmatrix}\\frac{\\partial y}{\\partial\\eta} & -\\frac{\\partial y}{\\partial\\xi}\\\\[4pt] -\\frac{\\partial x}{\\partial\\eta} & \\frac{\\partial x}{\\partial\\xi}\\end{bmatrix}\\begin{Bmatrix}\\frac{\\partial N_J}{\\partial\\xi}\\\\[4pt] \\frac{\\partial N_J}{\\partial\\eta}\\end{Bmatrix}')); }
    else s4.push(p(L.g4gradX));
    s4.push(p(L.g4num, { pu: pu, own: own, sup: chk.supportGp }));
    steps.push({ title: L.s4, blocks: s4 });

    /* 5 ── discretization: the component equations */
    var s5 = [], ng = md.ng, cellsName = geo.kind === 'nurbs' ? L.c_span : geo.kind === 'fe' ? L.c_el : L.c_bg;
    if (!D) {
      if (heat) {
        s5.push(p(L.g5));
        s5.push(tex('\\sum_{J=1}^{n}\\left[\\int_\\Omega\\left(' + DKk + '\\right)d\\Omega\\right]\\hat T_J = \\int_\\Omega N_I\\,q_h\\,d\\Omega + \\int_{\\Gamma_N} N_I\\,q_b\\,d\\Gamma, \\qquad I = 1,\\dots,n'));
        s5.push(p(L.g5def));
        s5.push(tex('[K] = \\int_\\Omega \\{N\\}^T\\{\\partial\\}[E]\\{\\partial\\}^T\\{N\\}\\,d\\Omega, \\qquad \\{Q\\} = \\int_\\Omega \\{N\\}^T q_h\\,d\\Omega, \\qquad \\{B\\} = \\int_{\\Gamma_N}\\{N\\}^T q_b\\,d\\Gamma'));
        s5.push(p(L.g5typ));
        s5.push(tex('K_{34} = \\int_\\Omega\\left(k_x\\frac{\\partial N_3}{\\partial x}\\frac{\\partial N_4}{\\partial x} + k_y\\frac{\\partial N_3}{\\partial y}\\frac{\\partial N_4}{\\partial y}\\right)d\\Omega, \\qquad Q_3 = \\int_\\Omega N_3\\,q_h\\,d\\Omega, \\qquad B_3 = \\int_{\\Gamma_N} N_3\\,q_b\\,d\\Gamma'));
      } else {
        s5.push(p(L.g5s));
        s5.push(tex('\\left[\\int_\\Omega [B]^T[E][B]\\,t\\,d\\Omega\\right]\\{\\hat u\\} = \\int_\\Omega [N]^T\\{f\\}\\,t\\,d\\Omega + \\int_{\\Gamma_N}[N]^T\\{\\bar b\\}\\,t\\,d\\Gamma'));
        s5.push(tex('[B] = [\\partial]^T[N] = \\big[\\,[B_1]\\ \\ [B_2]\\ \\cdots\\ [B_n]\\,\\big]'));
        s5.push(p(L.g5defs));
        s5.push(tex('[K] = \\int_\\Omega [B]^T[E][B]\\,t\\,d\\Omega, \\qquad \\{Q\\} = \\int_\\Omega [N]^T\\{f\\}\\,t\\,d\\Omega, \\qquad \\{B\\} = \\int_{\\Gamma_N}[N]^T\\{\\bar b\\}\\,t\\,d\\Gamma'));
        s5.push(p(L.g5B));
        s5.push(tex('[K_{IJ}] = \\int_\\Omega [B_I]^T[E][B_J]\\,t\\,d\\Omega \\ \\ (2\\times2), \\qquad ' + BJ('J')));
      }
      s5.push(p(isP ? L.g5pull : L.g5pullX, { ng: ng, nc: nc, cells: cellsName }));
      if (heat) {
        s5.push(tex('K_{IJ} = \\sum_{e=1}^{n_e}\\int_{\\widehat\\Omega_e}\\left(' + DKk + '\\right)|\\det[J]|\\,d\\xi\\,d\\eta'));
        s5.push(tex('\\approx \\sum_{e=1}^{n_e}\\sum_{g=1}^{' + (ng * ng) + '}\\left(' + DKk + '\\right)_{\\!g}|\\det[J]|_g\\,\\frac{\\Delta\\xi_e\\,\\Delta\\eta_e}{4}\\,W_g'));
      } else {
        s5.push(tex('[K_{IJ}] = \\sum_{e=1}^{n_e}\\int_{\\widehat\\Omega_e}[B_I]^T[E][B_J]\\,t\\,|\\det[J]|\\,d\\xi\\,d\\eta \\approx \\sum_{e=1}^{n_e}\\sum_{g=1}^{' + (ng * ng) + '}\\Big([B_I]^T[E][B_J]\\Big)_{\\!g}\\,t\\,|\\det[J]|_g\\,\\frac{\\Delta\\xi_e\\,\\Delta\\eta_e}{4}\\,W_g'));
      }
      s5.push(p(L.g5W));
      s5.push(p(L.g5asm));
      if (F.EDGES.some(function (e) { return md.bc[e] === 'nat'; })) s5.push(p(L.g5nat));
    } else {
      if (heat) {
        s5.push(p(L.d5));
        s5.push(tex('\\sum_{J=1}^{n}\\underbrace{\\left[\\oint_{\\partial\\Omega_I\\setminus\\Gamma_N}\\left(k\\frac{\\partial N_J}{\\partial x}\\,n_x + k\\frac{\\partial N_J}{\\partial y}\\,n_y\\right)d\\Gamma\\right]}_{K_{IJ}}\\hat T_J = \\underbrace{-\\int_{\\Omega_I} q_h\\,d\\Omega - \\int_{\\partial\\Omega_I\\cap\\Gamma_N} q_b\\,d\\Gamma}_{R_I}'));
      } else {
        s5.push(p(L.d5s));
        s5.push(tex('\\sum_{J=1}^{n}\\underbrace{\\left[\\oint_{\\partial\\Omega_I\\setminus\\Gamma_N}[n][E][B_J]\\,t\\,d\\Gamma\\right]}_{[K_{IJ}]\\ (2\\times2)}\\{\\hat u_J\\} = \\underbrace{-\\int_{\\Omega_I}\\{f\\}\\,t\\,d\\Omega - \\int_{\\partial\\Omega_I\\cap\\Gamma_N}\\{\\bar b\\}\\,t\\,d\\Gamma}_{\\{R_I\\}}'));
        s5.push(tex(NMAT + ', \\qquad ' + BJ('J')));
      }
      if (isP) {
        if (heat) {
          s5.push(p(L.d5map));
          s5.push(tex('\\{H\\} = \\begin{Bmatrix}H_\\xi\\\\ H_\\eta\\end{Bmatrix} = k\\,[G]\\begin{Bmatrix}\\frac{\\partial T}{\\partial\\xi}\\\\[4pt] \\frac{\\partial T}{\\partial\\eta}\\end{Bmatrix}, \\qquad [G] = |\\det[J]|\\,[J]^{-T}[J]^{-1}'));
          s5.push(tex('[G] = \\frac{1}{|\\det[J]|}\\begin{bmatrix}\\left(\\frac{\\partial x}{\\partial\\eta}\\right)^{\\!2} + \\left(\\frac{\\partial y}{\\partial\\eta}\\right)^{\\!2} & -\\left(\\frac{\\partial x}{\\partial\\xi}\\frac{\\partial x}{\\partial\\eta} + \\frac{\\partial y}{\\partial\\xi}\\frac{\\partial y}{\\partial\\eta}\\right)\\\\[8pt] -\\left(\\frac{\\partial x}{\\partial\\xi}\\frac{\\partial x}{\\partial\\eta} + \\frac{\\partial y}{\\partial\\xi}\\frac{\\partial y}{\\partial\\eta}\\right) & \\left(\\frac{\\partial x}{\\partial\\xi}\\right)^{\\!2} + \\left(\\frac{\\partial y}{\\partial\\xi}\\right)^{\\!2}\\end{bmatrix}'));
          s5.push(p(L.d5sides, { ng: ng }));
          s5.push(tex('-\\int_{\\mathrm b} H_\\eta\\,d\\xi + \\int_{\\mathrm r} H_\\xi\\,d\\eta + \\int_{\\mathrm t} H_\\eta\\,d\\xi - \\int_{\\mathrm l} H_\\xi\\,d\\eta = -\\int_{\\widehat\\Omega_I} q_h\\,|\\det[J]|\\,d\\xi\\,d\\eta - \\sum_{\\text{sides on }\\Gamma_N}\\int q_b\\,d\\Gamma'));
          s5.push(tex('T \\to T^h = \\sum_{J} N_J\\hat T_J, \\qquad \\begin{Bmatrix}\\frac{\\partial T^h}{\\partial\\xi}\\\\[4pt] \\frac{\\partial T^h}{\\partial\\eta}\\end{Bmatrix} = \\sum_J\\begin{Bmatrix}\\frac{\\partial N_J}{\\partial\\xi}\\\\[4pt] \\frac{\\partial N_J}{\\partial\\eta}\\end{Bmatrix}\\hat T_J \\qquad\\Rightarrow\\qquad \\sum_{J=1}^{n} K_{IJ}\\,\\hat T_J = R_I'));
        } else {
          s5.push(p(L.d5sidesS, { ng: ng }));
          s5.push(tex('n_x\\,d\\Gamma = \\frac{\\partial y}{\\partial\\tau}\\,d\\tau, \\quad n_y\\,d\\Gamma = -\\frac{\\partial x}{\\partial\\tau}\\,d\\tau, \\qquad [n]\\,d\\Gamma = [n_\\tau]\\,d\\tau, \\quad [n_\\tau] = \\begin{bmatrix}\\frac{\\partial y}{\\partial\\tau} & 0 & -\\frac{\\partial x}{\\partial\\tau}\\\\[4pt] 0 & -\\frac{\\partial x}{\\partial\\tau} & \\frac{\\partial y}{\\partial\\tau}\\end{bmatrix}'));
          s5.push(tex('\\sum_{J=1}^{n}\\left[\\sum_{\\text{b, r, t, l}}\\int [n_\\tau][E][B_J]\\,t\\,d\\tau\\right]\\{\\hat u_J\\} = \\{R_I\\}'));
        }
        var fl = fld.kind === 'nurbs' ? [fld.S.nu, fld.S.nv] : fld.kind === 'fe' ? [fld.I, fld.J] : [fld.lat.I, fld.lat.J];
        s5.push(p(cfg.cellMode === 'grid' ? L.d5layoutGrid : L.d5layoutNode, { g: (+cfg.gamma || 1).toFixed(1), I: fl[0], J: fl[1] }));
        if (cfg.gamma && Math.abs(cfg.gamma - 1) > 1e-9) s5.push(p(L.d5gamma1));
      } else s5.push(p(L.d5sidesX, { ng: ng }));
      s5.push(p(heat ? L.d5ess : L.d5essS));
      s5.push(p(L.d5tap));
    }
    steps.push({ title: L.s5, blocks: s5 });

    /* 6 ── the matrix system */
    var s6 = [], dens = (100 * st.density).toFixed(1) + ' %', anyEss = F.EDGES.some(function (e) { return md.bc[e] === 'ess'; });
    var Uh = heat ? '\\hat T' : '\\hat u', Ub = heat ? '\\bar T' : '\\bar u';
    if (!D) {
      s6.push(p(L.g6, { n: ndof }));
      s6.push(tex('[K]\\{' + Uh + '\\} = \\{Q\\} + \\{B\\} = \\{R\\}, \\qquad [K]\\in\\mathbb R^{' + ndof + '\\times' + ndof + '}'));
      s6.push(p(heat ? L.g6props : L.g6propsS, { nnz: st.nnz, n: sys.size, dens: dens, bw: st.bandwidth }));
      if (!anyEss) s6.push(p(heat ? L.g6none : L.g6noneS));
      else {
        s6.push(p(L.g6ess));
        if (sys.method === 'direct' && !sys.unavailable) {
          s6.push(p(L.g6direct, { np: sys.npres }));
          s6.push(tex('\\begin{bmatrix}[K_{ff}] & [K_{fc}]\\\\ [K_{cf}] & [K_{cc}]\\end{bmatrix}\\begin{Bmatrix}\\{' + Uh + '_f\\}\\\\ \\{' + Ub + '_c\\}\\end{Bmatrix} = \\begin{Bmatrix}\\{R_f\\}\\\\ \\{R_c\\}\\end{Bmatrix} \\qquad\\Rightarrow\\qquad [K_{ff}]\\{' + Uh + '_f\\} = \\{R_f\\} - [K_{fc}]\\{' + Ub + '_c\\}, \\qquad ' + sys.size + '\\times' + sys.size));
          s6.push(p(heat ? L.g6directN : L.g6directNS, { np: sys.npres, nf: sys.size }));
        } else if (sys.method === 'direct') s6.push(p(L.g6directU));
        else if (sys.method === 'penalty') {
          s6.push(p(L.g6pen, { beta: fmtT(sys.beta, 3) }));
          s6.push(tex('\\big([K] + \\beta\\,[M_\\Gamma]\\big)\\{' + Uh + '\\} = \\{R\\} + \\beta\\,\\{g_\\Gamma\\}, \\qquad M_{\\Gamma,IJ} = \\int_{\\Gamma_D} N_I\\,N_J\\,d\\Gamma, \\quad g_{\\Gamma,I} = \\int_{\\Gamma_D} N_I\\,' + Ub + '\\,d\\Gamma'));
        } else if (sys.method === 'nitsche') {
          var bm = '\\(' + fmtT(sys.betaMin, 3) + '\\)', bM = '\\(' + fmtT(sys.betaMax, 3) + '\\)';
          s6.push(p(L.g6nit, { e: heat ? 'k' : 'E', alpha: fmtT(sys.alphaN, 3), brange: bm === bM ? fill(L.g6nitEq, { v: bm }) : fill(L.g6nitRange, { a: bm, b: bM }) }));
          s6.push(tex('\\big([K] - [N_\\Gamma] - [N_\\Gamma]^T + \\beta_N[M_\\Gamma]\\big)\\{' + Uh + '\\} = \\{R\\} - \\{n_\\Gamma\\} + \\beta_N\\{g_\\Gamma\\}'));
          s6.push(tex((heat ? 'N_{\\Gamma,IJ} = \\int_{\\Gamma_D} N_I\\,[n][E][B_J]\\,d\\Gamma, \\quad n_{\\Gamma,I} = \\int_{\\Gamma_D} [n][E][B_I]\\,' + Ub + '\\,d\\Gamma' : '[N_{\\Gamma,IJ}] = \\int_{\\Gamma_D} N_I\\,[n][E][B_J]\\,t\\,d\\Gamma, \\quad \\{n_{\\Gamma,I}\\} = \\int_{\\Gamma_D} \\big([n][E][B_I]\\big)^T\\{' + Ub + '\\}\\,t\\,d\\Gamma')));
        } else {
          s6.push(p(L.g6lag, { nl: sys.nlambda, N: sys.size }));
          s6.push(tex('\\begin{bmatrix}[K] & [C]\\\\ [C]^T & [0]\\end{bmatrix}\\begin{Bmatrix}\\{' + Uh + '\\}\\\\ \\{\\lambda\\}\\end{Bmatrix} = \\begin{Bmatrix}\\{R\\}\\\\ \\{g\\}\\end{Bmatrix}, \\qquad C_{Il} = -\\int_{\\Gamma_D} N_I\\,\\psi_l\\,d\\Gamma, \\quad g_l = -\\int_{\\Gamma_D}\\psi_l\\,' + Ub + '\\,d\\Gamma, \\qquad ' + sys.size + '\\times' + sys.size));
        }
      }
    } else {
      s6.push(p(L.d6, { n: ndof }));
      s6.push(tex('\\sum_{J=1}^{n} K_{IJ}\\,' + Uh + '_J = R_I, \\quad I = 1,\\dots,n \\qquad\\Longrightarrow\\qquad [K]\\{' + Uh + '\\} = \\{R\\}, \\qquad [K]\\in\\mathbb R^{' + ndof + '\\times' + ndof + '}, \\quad K_{IJ}\\ne K_{JI}'));
      s6.push(p(L.d6props, { nnz: st.nnz, n: sys.size, dens: dens, bw: st.bandwidth }));
      if (!anyEss) s6.push(p(L.d6none));
    }
    steps.push({ title: L.s6, blocks: s6 });

    var mk = methodKey(cfg, md), method = fill(L[mk], { el: el(fld.order), g: el(geo.order), f: el(fld.order), b: fld.basis === 'rpim' ? 'RBF' : 'MLS', gb: gb, fb: fb });
    var name = (NAMES[lang] || NAMES.en)[mk], gr = GRID[lang] || GRID.en;
    if (cfg.form === 'div' && cfg.cellMode === 'grid' && md.space === 'param' && (fld.kind === 'fe' || fld.kind === 'nurbs')) {
      if (mk === 'm_fenurbsD') name = lang === 'ms' ? 'Jenis NDFEM' : 'NDFEM-type';     // NDFEM's cells are the sub-areas around the nodes
      name += gr.n; method += gr.t;
    }
    return { steps: steps, method: method, methodKey: mk, methodName: name };
  }

  F.derive = derive; F.T = T; F.SYMBOLS = SYMBOLS; F.NAMES = NAMES; F.methodKey = methodKey; F.isoparametric = isoparametric; F.fmtT = fmtT;
})(typeof window !== 'undefined' ? window : globalThis);
