/* ═══════════════════════════════════════════════════════════════
   2D NURBS-based Geometry Explorer — UI
   Registered as RZTools tool 'nurbs2d'; mount with <div data-rz-tool="nurbs2d"></div>
   Drag control points, change weights, refine (h, p, single knots) and compare
   the NURBS patch with a B-spline (weights 1) and with Lagrange finite element meshes.
   © 2026 Universiti Teknologi Malaysia - All Rights Reserved.
   Copyright filing no. LY2026E09924 (23 October 2026). Licensing only through the UTM Innovation and
   Commercialisation Centre (ICC). Not covered by any open-source licence.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var G = window.RZGEO, NB = window.RZNURBS, V = NB.view, RZT = window.RZTools, U = RZT.util, fmt = U.fmt;
  var SUPD = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶'], SUBD = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
  function cont(c) { return c < 0 ? 'C⁻¹' : 'C' + (SUPD[c] || '^' + c); }
  function subs(n) { return String(n).split('').map(function (d) { return SUBD[+d]; }).join(''); }
  var MAXN = 40, MAXDEG = 5, NISO = 10;

  var T = {
    en: {
      gShape: 'Geometry', gSel: 'Selected control point', gRef: 'Refinement · shape preserved', gView: 'View',
      shape: 'Shape', gBasic: 'Basic', gCirc: 'Circles and arcs (exact conics)', gPaper: 'From our papers',
      s_square: 'Square, quadratic 3 × 3', s_free: 'Free-form patch, cubic 4 × 4', s_lshape: 'L-shaped domain (C⁰ corner)',
      s_disc: 'Disc, one patch', s_annMin: 'Quarter annulus, minimal (2 × 3)', s_arch: 'Semicircular arch', s_plateC1: 'Plate with a hole, C¹ (Hughes et al. 2005)',
      s_annPaper: 'Quarter annulus (Rasin et al. 2025)', s_plate: 'Plate with a hole (N-RPIM, NDM)', s_blade: 'Fan blade (Rasin et al. 2025)', s_cell: 'Cellular-beam unit cell, web post (Mokhtaram et al. 2022)',
      rep: 'Representation', r_nurbs: 'NURBS (rational)', r_bspline: 'B-spline (all weights = 1)', r_fe1: 'Lagrange FE mesh, linear (Q4)', r_fe2: 'Lagrange FE mesh, quadratic (Q9)',
      m: 'Elements per knot span', none: 'Tap or drag a control point in either view to select it.',
      selP: 'P{ij}', x: 'x', y: 'y', w: 'w', wlog: 'Weight `w`', w1: 'Set w = 1',
      hU: 'h-refine ξ', hV: 'h-refine η', pU: 'p-elevate ξ', pV: 'p-elevate η', ins: 'Insert one knot', insBtn: 'Insert', undo: 'Undo', redo: 'Redo',
      refHint: 'h: a knot at the middle of every span. p: degree + 1. The control net grows, the shape does not change.',
      field: 'Colour', f_none: 'Plain', f_jac: 'Jacobian determinant det J', f_basis: 'Basis function R of the selected point',
      show: 'Show', oNet: 'Control net', oKnots: 'Knot lines', oIso: 'Iso-curves', oGrev: 'Greville points', oWlab: 'Weights', oRef: 'Exact outline', reset: 'Reset',
      mCp: 'control points, ξ × η', mFeN: 'FE nodes, ξ × η', mDeg: 'degree · continuity across knots: {c}', mFeDeg: 'Lagrange · C⁰ across every element edge',
      mSpan: 'knot spans · the elements of isogeometric analysis', mFeEl: 'finite elements',
      mArea: 'Area · exact {v}', mAreaNo: 'Area · no closed form', mAreaEd: 'Area of the edited shape',
      mArc: 'max |r − R| / R on the circular edges', mArcNo: 'no circular edges in this shape', mArcEd: 'reference circle no longer applies',
      mJac: 'min det J ÷ mean det J', exact: 'exact', approx: 'approximate', valid: 'valid', singular: 'singular point', folded: 'folded',
      inside: 'one span', p1: 'Physical space', p1n: 'Drag a gold control point to change the shape; tap one to select it. Hollow squares have w ≠ 1. Dashed: knot lines (heavy where only C⁰). Faint: iso-curves ξ, η = const. Shaded: the support of the selected point.',
      p1f: 'The Lagrange mesh: nodes on the exact NURBS geometry (dashed), joined by {e} element edges. You can still drag the NURBS control points; the mesh follows.', eStraight: 'straight', eParab: 'parabolic',
      p2: 'Parameter space', p2s: 'Every patch is the image of the unit square. Knot lines cut it into knot spans; squares mark the Greville points ξ̄ᵢ = (ξᵢ₊₁ + … + ξᵢ₊ₚ) / p, where each control point acts most. Hover to follow a point into the physical space; tap a square to select its control point.',
      p3: 'Basis functions along', dU: 'ξ', dV: 'η',
      p3s: 'Dashed: B-spline basis Nᵢ,ₚ, fixed by the knot vector and the degree. Solid: NURBS basis Rᵢ = Nᵢwᵢ / Σₖ Nₖwₖ with the weights of the row of control points through the selected one ({row}). Both are non-negative and sum to 1.',
      p3b: 'With all weights 1 the NURBS basis is the B-spline basis: Rᵢ = Nᵢ.',
      p3f: 'Lagrange basis of the mesh: each function is 1 at its node and 0 at the others, so the mesh passes through its nodes. The quadratic ones dip below zero, and all are only C⁰ across element edges.',
      iKu: 'Knots ξ', iKv: 'Knots η', iDeg: 'Degree', iCont: 'Continuity', iNet: 'Control net', iSel: 'Selected', iPt: 'Point',
      iNetV: '{a} × {b} = {n} control points · weights {w}', iSelV: 'P{ij} = ({x}, {y}), w = {w} · Greville ({gu}, {gv}) · support [{u0}, {u1}] × [{v0}, {v1}], {ns} spans', iNone: 'no interior knots: one polynomial (Bézier) span, smooth (C^∞) inside',
      iContV: '{d} = {v}: multiplicity {m} → {c}', readPt: '(ξ, η) = ({u}, {v}) → (x, y) = ({x}, {y}) · det J = {j}', readCp: 'P{ij} = ({x}, {y}) · w = {w}',
      readBasis: '{d} = {u} · N{i} = {n} · R{i} = {r} · Σ = {s}', readLag: '{d} = {u} · Σ = {s}',
      nExact: 'Exact: on every circular edge the radius error is {e}, round-off. The middle control points of each arc carry w = cos(θ/2), half the arc angle ({w} for 90°); with these weights the rational patch traces the circle exactly.',
      nBs: 'B-spline view: the same control points with every weight set to 1. A polynomial patch cannot trace a circle: radius error {e}, area error {a}. Refine the NURBS and the control net hugs the curve more closely, so this error shrinks, but it never vanishes.',
      nFe: 'Lagrange mesh, {n} elements: the nodes lie on the exact geometry, but between them the edges are {e}. Radius error {r}, area error {a}. Halving the element size cuts the radius error by about {k}; NURBS are exact on the coarsest mesh.',
      nRef: 'Refined from {n0} to {n} control points, yet the shape has not moved: the area changed by {da}. This is why isogeometric analysis can refine (h, p, or k = p then h) without going back to the CAD model.',
      nEdit: 'You have changed the control net, so the exact reference values of this shape no longer apply.',
      nFold: 'The map folds over itself: det J < 0 in part of the domain (blue in the det J view). Elements there would have negative area and an analysis would fail. Move the point back, or Undo.',
      nSing: 'det J = 0 at (ξ, η) = ({u}, {v}): a singular point of the map.',
      n_disc: 'The disc as one patch: the four corners of the parameter square land on the circle where the boundary is smooth, so the angle there is 180° and det J = 0. Analysis still works, but these four points need care.',
      n_plateC1: 'Two control points coincide at the outer corner (4, 4), so det J = 0 there. The plate used in our N-RPIM and NDM work repeats the knot η = 0.5 instead (C⁰ on the diagonal), which keeps the corner regular.',
      n_annPaper: 'The quarter-annular disc of Rasin et al. (2025), Table 3. It is exactly “Quarter annulus, minimal” after one p-elevation in ξ and one h-refinement in η: try it and compare the control nets.',
      n_annMin: 'The smallest NURBS description of a quarter annulus: linear through the thickness, one quadratic span around. The weight of the middle control points is cos 45° = 0.7071.',
      n_plate: 'The plate of our N-RPIM and NDM explorers: two quadratic spans meet on the diagonal, where the knot η = 0.5 is repeated (C⁰), so the corner (4, 4) is a regular point.',
      n_blade: 'Fan blade from Rasin et al. (2025), Table 1 (after Luo et al. 2023), with C⁰ at ξ = 0.5. Weights from 0.50 to 1 shape the curved edges; there is no closed-form area.',
      n_cell: 'Web post of a cellular beam (Mokhtaram et al. 2022, Table 1). Three C⁰ knot lines in η place the corners where the straight edges meet the half openings, whose arcs are exact.',
      n_lshape: 'With degree 1, every interior knot gives a C⁰ line, so the re-entrant corner is sharp. Elevate p in ξ: the knot ξ = 0.5 is repeated and the corner stays sharp.',
      n_arch: 'The knot ξ = 0.5 is repeated, so the basis is only C⁰ there, yet the arch is smooth: the three control points at the crown are collinear and equally weighted. Drag the crown control point and a kink appears. A repeated knot allows a kink; it does not force one.',
      n_square: 'The patch touches its control net only at the four corners: interior control points pull on the shape but do not lie on it.',
      n_free: 'One cubic Bézier patch: every control point influences the whole domain. Insert knots and drag again: now each point moves only part of the patch (local support).',
      eRange: 'A knot must lie strictly inside ({a}, {b}).', eMult: 'This knot already has multiplicity {m} = p: one more would make the patch discontinuous.', eBig: 'The control net is at its size limit ({n} per direction).', eDeg: 'Degree is limited to {n} here.',
      eW: 'Weights must stay positive.',
      s_cellRing: 'Cellular-beam unit cell, centred opening', s_import: 'Imported: {n}', gImport: 'Imported',
      n_cellRing: 'The same cellular beam cut another way: one full opening in the middle of a 0.8 × 1 cell instead of the web post between two half openings, with the same area, 0.8 − π·0.3² = 0.517. A domain with a hole is still one patch: the edges ξ = 0 and ξ = 1 meet in a seam, and eight C⁰ spans put the four corners exactly on the rectangle.',
      r_mf: 'Meshfree nodes in x, y (EFG-type)', r_mfn: 'Meshfree nodes in ξ, η (N-RPIM, NDM)',
      mn: 'Node intervals per knot span', alpha: 'Support radius `d = α h`, α',
      mMfN: 'meshfree nodes, ξ × η lattice', mMfK: 'EFG-type', mMfKl: 'nodes in x, y; the boundary is known only through its nodes',
      mMfnK: 'N-RPIM / NDM type', mMfnKl: 'nodes in ξ, η, mapped by the exact NURBS', mSup: 'nodes in the support of the selected node, d = α h in x, y',
      mSupN: 'nodes in the support of the selected node, d = α in the parameter lattice', mSupNo: 'tap a node to see its support',
      across: '{n} across the boundary', noAcross: 'none across',
      p1mf: 'Meshfree nodes placed on the geometry, but stored only as points in x, y: the boundary is the polygon through the boundary nodes (solid), against the exact NURBS outline (dashed). Tap a node to see its circular support; red lines join nodes that are inside the circle but not connected through the material.',
      p1mfn: 'Meshfree nodes on a lattice in the parameter space, mapped by the NURBS: the geometry stays exact. Tap a node to see its support, a circle in the parameter space that bends with the geometry and stops at C⁰ knot lines.',
      nMf: 'EFG-type meshfree: the method needs only the nodes, but then the geometry is known only through them. The boundary is the polygon through the boundary nodes, as in a background mesh of straight-sided cells: radius error {r}, area error {a}, the same as linear finite elements on the same nodes.',
      nMfA: 'The support of node {i} reaches {n} nodes across the boundary (red): close in x, y, but not connected through the material. Codes cut such supports with the visibility criterion or the diffraction method.',
      nMfG: 'EFG-type meshfree: the method needs only the nodes, but then the geometry is known only through them. The boundary is the polygon through the boundary nodes (solid), as in a background mesh of straight-sided cells; compare it with the exact outline (dashed): curved edges become chords.',
      nMfnG: 'Meshfree in the NURBS parameter space, as in our N-RPIM (Mokhtaram et al. 2022) and NDM (Rasin et al. 2025): the nodes sit on a lattice in ξ, η and are mapped by the NURBS, so the geometry is exact for any number of nodes. A support is a circle in the parameter space; in x, y it bends with the geometry, cannot reach across a hole and stops at C⁰ knot lines.',
      nMfn: 'Meshfree in the NURBS parameter space, as in our N-RPIM (Mokhtaram et al. 2022) and NDM (Rasin et al. 2025): the nodes sit on a lattice in ξ, η and are mapped by the NURBS, so the geometry is exact for any number of nodes (radius error {r}). A support is a circle in the parameter space; in x, y it bends with the geometry, cannot reach across a hole and stops at C⁰ knot lines.',
      p3mf: 'Meshfree (MLS) shape functions along one line of nodes, in parameter-lattice units: quadratic basis, weight e^(−(r/0.3d)²) inside d = α. They are smooth, overlap over several nodes and sum to 1, but at an interior node its own function reaches only {v}, not 1 (at an end node it is close to 1): MLS does not interpolate. In the N-RPIM / NDM view the supports stop at C⁰ knot lines.',
      readMls: '{d} = {u} · φ{i} = {f} · Σφ = {s}', readNode: 'node {i},{j} at ({x}, {y}) · support {n} nodes',
      kCount: '{n} values', delBtn: 'Delete', gKnots: 'Knot vectors', kU: 'Knots ξ', kV: 'Knots η', kApply: 'Apply knot vectors',
      kHint: 'Edit and apply. Repeat a knot to lower the continuity there (multiplicity m gives C^(p−m)); added knots keep the shape, moved or removed knots change it, and the change is reported.',
      gIO: 'Import / export', imp: 'Import', exp: 'Export', tpl: 'Template', paste: 'Paste text instead', load: 'Load text',
      ioHint: 'Plain text, format RZNURBS 1: DEGREE, KNOTS_XI, KNOTS_ETA, CONTROL_POINTS and rows “i j x y w”. Download the template to see it annotated.',
      okIns: 'Knot vector {d} applied by knot insertion: the shape is unchanged (largest shift {e}); now {n} control points.',
      okProj: 'Knot vector {d} applied: the shape fits the new space exactly (largest shift {e}); now {n} control points.',
      wMove: 'Same number of knots in {d}, so the control points were kept and the knots moved: the shape changed by up to {e} ({r} of its size).',
      wProj: 'Knot vector {d} applied by a least-squares fit (patch corners kept): the shape changed by up to {e} ({r} of its size). Undo restores it.',
      okDel: 'Knot {d} = {v} removed exactly: the shape is unchanged (largest shift {e}). That knot was not needed.',
      wDel: 'Knot {d} = {v} removed by a least-squares fit (patch corners kept): the shape changed by up to {e} ({r} of its size). Removing a knot is exact only when the shape is smooth enough there.',
      okImp: 'Imported “{n}”: {a} × {b} control points, degree ({p}, {q}).', okExp: 'Exported “{f}”. The same text is in the box below, ready to copy.', okTpl: 'Template “{f}” downloaded; it is also in the box below.',
      k_num: '{w}: not a number.', k_order: '{w}: knots must not decrease.', k_short: '{w}: at least {need} knots are needed.', k_ends: '{w}: the first and last values must each appear {need} times (open knot vector, degree + 1).',
      k_mult: '{w}: the knot {v} appears {m} times; at most p = {p} inside the vector.', k_range: '{w}: keep the end values {a} and {b}.', k_weights: '{w}: the fit gave a non-positive weight; try another knot vector.',
      k_nf: 'There is no interior knot {d} = {v} to delete.', k_big: '{w}: more than {n} control points.',
      e_num: 'line {line}: a value is not a number.', e_degree: 'line {line}: DEGREE needs two whole numbers from 1 to {max}.', e_ncp: 'line {line}: CONTROL_POINTS needs two whole numbers from 2 to {max}.',
      e_key: 'line {line}: unknown keyword “{key}”.', e_row: 'line {line}: a control point row needs “i j x y w” (or “x y w”) after CONTROL_POINTS.', e_index: 'line {line}: index outside the control net.',
      e_weight: 'line {line}: weights must be positive.', e_dup: 'line {line}: control point ({i}, {j}) given twice.', e_missing: 'missing {what}.',
      e_count: '{dir}: {k} knots with degree {p} need {k}−{p}−1 control points, not {n}.', e_missingcp: 'control point ({i}, {j}) is missing.', impFail: 'Import failed: {m}',
      copy: '© 2026 Universiti Teknologi Malaysia - All Rights Reserved. Copyright filing no. LY2026E09924 (23 October 2026).'
    },
    ms: {
      gShape: 'Geometri', gSel: 'Control point terpilih', gRef: 'Refinement · bentuk kekal', gView: 'Paparan',
      shape: 'Bentuk', gBasic: 'Asas', gCirc: 'Bulatan dan lengkok (konik exact)', gPaper: 'Daripada paper kami',
      s_square: 'Segi empat sama, kuadratik 3 × 3', s_free: 'Patch bentuk bebas, kubik 4 × 4', s_lshape: 'Domain bentuk L (sudut C⁰)',
      s_disc: 'Cakera, satu patch', s_annMin: 'Suku anulus, minimum (2 × 3)', s_arch: 'Gerbang separuh bulatan', s_plateC1: 'Plat berlubang, C¹ (Hughes et al. 2005)',
      s_annPaper: 'Suku anulus (Rasin et al. 2025)', s_plate: 'Plat berlubang (N-RPIM, NDM)', s_blade: 'Bilah kipas (Rasin et al. 2025)', s_cell: 'Unit cell cellular beam, web post (Mokhtaram et al. 2022)',
      rep: 'Perwakilan', r_nurbs: 'NURBS (rasional)', r_bspline: 'B-spline (semua weight = 1)', r_fe1: 'Mesh FE Lagrange, linear (Q4)', r_fe2: 'Mesh FE Lagrange, kuadratik (Q9)',
      m: 'Element setiap knot span', none: 'Ketik atau seret control point dalam mana-mana paparan untuk memilihnya.',
      selP: 'P{ij}', x: 'x', y: 'y', w: 'w', wlog: 'Weight `w`', w1: 'Tetapkan w = 1',
      hU: 'h-refine ξ', hV: 'h-refine η', pU: 'p-elevate ξ', pV: 'p-elevate η', ins: 'Sisip satu knot', insBtn: 'Sisip', undo: 'Undo', redo: 'Redo',
      refHint: 'h: satu knot di tengah setiap span. p: darjah + 1. Control net bertambah, bentuk tidak berubah.',
      field: 'Warna', f_none: 'Biasa', f_jac: 'Penentu Jacobian det J', f_basis: 'Basis function R bagi titik terpilih',
      show: 'Papar', oNet: 'Control net', oKnots: 'Knot lines', oIso: 'Iso-curves', oGrev: 'Greville points', oWlab: 'Weight', oRef: 'Garis exact', reset: 'Set semula',
      mCp: 'control points, ξ × η', mFeN: 'nod FE, ξ × η', mDeg: 'darjah · keselanjaran merentasi knot: {c}', mFeDeg: 'Lagrange · C⁰ merentasi setiap sisi element',
      mSpan: 'knot spans · element dalam isogeometric analysis', mFeEl: 'finite element',
      mArea: 'Luas · exact {v}', mAreaNo: 'Luas · tiada bentuk tertutup', mAreaEd: 'Luas bentuk yang telah diubah',
      mArc: 'max |r − R| / R pada sisi bulat', mArcNo: 'tiada sisi bulat dalam bentuk ini', mArcEd: 'bulatan rujukan tidak lagi terpakai',
      mJac: 'min det J ÷ purata det J', exact: 'exact', approx: 'anggaran', valid: 'sah', singular: 'titik singular', folded: 'terlipat',
      inside: 'satu span', p1: 'Ruang fizikal', p1n: 'Seret control point emas untuk mengubah bentuk; ketik untuk memilihnya. Segi empat berongga mempunyai w ≠ 1. Putus-putus: knot lines (tebal jika hanya C⁰). Garis halus: iso-curves ξ, η = malar. Kawasan berlorek: support bagi titik terpilih.',
      p1f: 'Mesh Lagrange: nod pada geometri NURBS exact (putus-putus), disambung oleh sisi element yang {e}. Anda masih boleh menyeret control point NURBS; mesh akan mengikut.', eStraight: 'lurus', eParab: 'parabola',
      p2: 'Ruang parameter', p2s: 'Setiap patch ialah imej segi empat sama unit. Knot lines membahagikannya kepada knot spans; segi empat kecil menandakan Greville points ξ̄ᵢ = (ξᵢ₊₁ + … + ξᵢ₊ₚ) / p, tempat setiap control point paling berpengaruh. Halakan tetikus untuk menjejak titik ke ruang fizikal; ketik segi empat untuk memilih control point-nya.',
      p3: 'Basis functions sepanjang', dU: 'ξ', dV: 'η',
      p3s: 'Putus-putus: basis B-spline Nᵢ,ₚ, ditentukan oleh knot vector dan darjah sahaja. Padu: basis NURBS Rᵢ = Nᵢwᵢ / Σₖ Nₖwₖ dengan weight bagi baris control point yang melalui titik terpilih ({row}). Kedua-duanya tidak negatif dan jumlahnya 1.',
      p3b: 'Apabila semua weight = 1, basis NURBS sama dengan basis B-spline: Rᵢ = Nᵢ.',
      p3f: 'Basis Lagrange bagi mesh: setiap fungsi bernilai 1 pada nodnya dan 0 pada nod lain, jadi mesh melalui nod-nodnya. Fungsi kuadratik turun di bawah sifar, dan semuanya hanya C⁰ merentasi sisi element.',
      iKu: 'Knot ξ', iKv: 'Knot η', iDeg: 'Darjah', iCont: 'Keselanjaran', iNet: 'Control net', iSel: 'Terpilih', iPt: 'Titik',
      iNetV: '{a} × {b} = {n} control points · weight {w}', iSelV: 'P{ij} = ({x}, {y}), w = {w} · Greville ({gu}, {gv}) · support [{u0}, {u1}] × [{v0}, {v1}], {ns} span', iNone: 'tiada knot dalaman: satu span polinomial (Bézier), licin (C^∞) di dalamnya',
      iContV: '{d} = {v}: multiplicity {m} → {c}', readPt: '(ξ, η) = ({u}, {v}) → (x, y) = ({x}, {y}) · det J = {j}', readCp: 'P{ij} = ({x}, {y}) · w = {w}',
      readBasis: '{d} = {u} · N{i} = {n} · R{i} = {r} · Σ = {s}', readLag: '{d} = {u} · Σ = {s}',
      nExact: 'Exact: pada setiap sisi bulat, ralat jejari ialah {e}, iaitu round-off. Control point tengah bagi setiap lengkok mempunyai w = cos(θ/2), separuh sudut lengkok ({w} untuk 90°); dengan weight ini patch rasional mengikut bulatan secara exact.',
      nBs: 'Paparan B-spline: control point yang sama dengan semua weight = 1. Patch polinomial tidak dapat mengikut bulatan: ralat jejari {e}, ralat luas {a}. Refine NURBS dan control net semakin rapat dengan lengkung, jadi ralat ini mengecil, tetapi tidak pernah hilang.',
      nFe: 'Mesh Lagrange, {n} element: nod terletak pada geometri exact, tetapi di antaranya sisi element adalah {e}. Ralat jejari {r}, ralat luas {a}. Mengecilkan saiz element separuh mengurangkan ralat jejari kira-kira {k}; NURBS sudah exact pada mesh paling kasar.',
      nRef: 'Di-refine daripada {n0} kepada {n} control points, namun bentuk tidak bergerak: luas berubah sebanyak {da}. Inilah sebabnya isogeometric analysis boleh refine (h, p, atau k = p kemudian h) tanpa kembali kepada model CAD.',
      nEdit: 'Anda telah mengubah control net, jadi nilai rujukan exact bagi bentuk ini tidak lagi terpakai.',
      nFold: 'Pemetaan terlipat: det J < 0 pada sebahagian domain (biru dalam paparan det J). Element di situ mempunyai luas negatif dan analisis akan gagal. Gerakkan titik kembali, atau Undo.',
      nSing: 'det J = 0 pada (ξ, η) = ({u}, {v}): titik singular bagi pemetaan.',
      n_disc: 'Cakera sebagai satu patch: empat bucu segi empat parameter jatuh pada bulatan di tempat sempadan licin, jadi sudut di situ 180° dan det J = 0. Analisis masih boleh dibuat, tetapi empat titik ini perlu diberi perhatian.',
      n_plateC1: 'Dua control point bertindih pada bucu luar (4, 4), jadi det J = 0 di situ. Plat dalam kerja N-RPIM dan NDM kami mengulang knot η = 0.5 (C⁰ pada pepenjuru), yang mengekalkan bucu itu sebagai titik biasa.',
      n_annPaper: 'Suku anulus daripada Rasin et al. (2025), Jadual 3. Ia sama tepat dengan “Suku anulus, minimum” selepas satu p-elevation dalam ξ dan satu h-refinement dalam η: cuba dan bandingkan control net-nya.',
      n_annMin: 'Perihalan NURBS paling ringkas bagi suku anulus: linear merentasi ketebalan, satu span kuadratik mengelilingi. Weight bagi control point tengah ialah cos 45° = 0.7071.',
      n_plate: 'Plat dalam explorer N-RPIM dan NDM kami: dua span kuadratik bertemu pada pepenjuru, di mana knot η = 0.5 diulang (C⁰), jadi bucu (4, 4) ialah titik biasa.',
      n_blade: 'Bilah kipas daripada Rasin et al. (2025), Jadual 1 (berdasarkan Luo et al. 2023), dengan C⁰ pada ξ = 0.5. Weight dari 0.50 hingga 1 membentuk sisi melengkung; tiada luas bentuk tertutup.',
      n_cell: 'Web post cellular beam (Mokhtaram et al. 2022, Jadual 1). Tiga knot lines C⁰ dalam η meletakkan bucu di tempat sisi lurus bertemu separuh bukaan, yang lengkoknya exact.',
      n_lshape: 'Dengan darjah 1, setiap knot dalaman memberi garis C⁰, jadi sudut masuk adalah tajam. Elevate p dalam ξ: knot ξ = 0.5 diulang dan sudut kekal tajam.',
      n_arch: 'Knot ξ = 0.5 diulang, jadi basis hanya C⁰ di situ, namun gerbang tetap licin: tiga control point di puncak segaris dan sama weight-nya. Seret control point puncak dan satu kink muncul. Knot berulang membenarkan kink; ia tidak memaksanya.',
      n_square: 'Patch hanya menyentuh control net-nya pada empat bucu: control point dalaman menarik bentuk tetapi tidak terletak padanya.',
      n_free: 'Satu patch Bézier kubik: setiap control point mempengaruhi seluruh domain. Sisip knot dan seret semula: kini setiap titik hanya menggerakkan sebahagian patch (local support).',
      eRange: 'Knot mesti terletak di dalam ({a}, {b}).', eMult: 'Knot ini sudah mempunyai multiplicity {m} = p: satu lagi akan menjadikan patch tidak selanjar.', eBig: 'Control net sudah mencapai had saiz ({n} setiap arah).', eDeg: 'Darjah dihadkan kepada {n} di sini.',
      eW: 'Weight mesti kekal positif.',
      s_cellRing: 'Unit cell cellular beam, bukaan di tengah', s_import: 'Diimport: {n}', gImport: 'Diimport',
      n_cellRing: 'Cellular beam yang sama dipotong secara lain: satu bukaan penuh di tengah cell 0.8 × 1 dan bukannya web post di antara dua separuh bukaan, dengan luas yang sama, 0.8 − π·0.3² = 0.517. Domain berlubang tetap boleh jadi satu patch: sisi ξ = 0 dan ξ = 1 bertemu pada satu seam, dan lapan span C⁰ meletakkan empat bucu tepat pada segi empat.',
      r_mf: 'Nod meshfree dalam x, y (jenis EFG)', r_mfn: 'Nod meshfree dalam ξ, η (N-RPIM, NDM)',
      mn: 'Selang nod setiap knot span', alpha: 'Jejari support `d = α h`, α',
      mMfN: 'nod meshfree, kekisi ξ × η', mMfK: 'Jenis EFG', mMfKl: 'nod dalam x, y; sempadan hanya diketahui melalui nod-nodnya',
      mMfnK: 'Jenis N-RPIM / NDM', mMfnKl: 'nod dalam ξ, η, dipetakan oleh NURBS exact', mSup: 'nod dalam support bagi nod terpilih, d = α h dalam x, y',
      mSupN: 'nod dalam support bagi nod terpilih, d = α dalam kekisi parameter', mSupNo: 'ketik satu nod untuk melihat support-nya',
      across: '{n} merentasi sempadan', noAcross: 'tiada yang merentas',
      p1mf: 'Nod meshfree diletakkan pada geometri, tetapi disimpan hanya sebagai titik dalam x, y: sempadan ialah poligon melalui nod sempadan (garis padu), berbanding garis NURBS exact (putus-putus). Ketik satu nod untuk melihat support bulatnya; garis merah menyambung nod yang berada di dalam bulatan tetapi tidak bersambung melalui bahan.',
      p1mfn: 'Nod meshfree pada kekisi dalam ruang parameter, dipetakan oleh NURBS: geometri kekal exact. Ketik satu nod untuk melihat support-nya, iaitu bulatan dalam ruang parameter yang melengkung mengikut geometri dan berhenti pada knot lines C⁰.',
      nMf: 'Meshfree jenis EFG: kaedah ini hanya memerlukan nod, tetapi geometri kemudiannya hanya diketahui melalui nod tersebut. Sempadan ialah poligon melalui nod sempadan, seperti background mesh dengan cell bersisi lurus: ralat jejari {r}, ralat luas {a}, sama seperti finite element linear pada nod yang sama.',
      nMfA: 'Support bagi nod {i} mencapai {n} nod merentasi sempadan (merah): dekat dalam x, y, tetapi tidak bersambung melalui bahan. Kod biasanya memotong support sebegini dengan visibility criterion atau diffraction method.',
      nMfG: 'Meshfree jenis EFG: kaedah ini hanya memerlukan nod, tetapi geometri kemudiannya hanya diketahui melalui nod tersebut. Sempadan ialah poligon melalui nod sempadan (garis padu), seperti background mesh dengan cell bersisi lurus; bandingkan dengan garis exact (putus-putus): sisi melengkung menjadi perentas.',
      nMfnG: 'Meshfree dalam ruang parameter NURBS, seperti N-RPIM (Mokhtaram et al. 2022) dan NDM (Rasin et al. 2025) kami: nod terletak pada kekisi dalam ξ, η dan dipetakan oleh NURBS, jadi geometri exact untuk sebarang bilangan nod. Support ialah bulatan dalam ruang parameter; dalam x, y ia melengkung mengikut geometri, tidak dapat merentasi lubang dan berhenti pada knot lines C⁰.',
      nMfn: 'Meshfree dalam ruang parameter NURBS, seperti N-RPIM (Mokhtaram et al. 2022) dan NDM (Rasin et al. 2025) kami: nod terletak pada kekisi dalam ξ, η dan dipetakan oleh NURBS, jadi geometri exact untuk sebarang bilangan nod (ralat jejari {r}). Support ialah bulatan dalam ruang parameter; dalam x, y ia melengkung mengikut geometri, tidak dapat merentasi lubang dan berhenti pada knot lines C⁰.',
      p3mf: 'Shape functions meshfree (MLS) sepanjang satu garis nod, dalam unit kekisi parameter: basis kuadratik, weight e^(−(r/0.3d)²) di dalam d = α. Ia licin, bertindih merentasi beberapa nod dan jumlahnya 1, tetapi pada nod dalaman fungsi itu hanya mencapai {v} pada nodnya sendiri, bukan 1 (pada nod hujung hampir 1): MLS tidak menginterpolasi. Dalam paparan N-RPIM / NDM, support berhenti pada knot lines C⁰.',
      readMls: '{d} = {u} · φ{i} = {f} · Σφ = {s}', readNode: 'nod {i},{j} pada ({x}, {y}) · support {n} nod',
      kCount: '{n} nilai', delBtn: 'Padam', gKnots: 'Knot vectors', kU: 'Knot ξ', kV: 'Knot η', kApply: 'Guna knot vectors',
      kHint: 'Ubah dan tekan Guna. Ulang satu knot untuk menurunkan keselanjaran di situ (multiplicity m memberi C^(p−m)); knot yang ditambah mengekalkan bentuk, knot yang dialih atau dibuang mengubahnya, dan perubahannya dilaporkan.',
      gIO: 'Import / export', imp: 'Import', exp: 'Export', tpl: 'Templat', paste: 'Atau tampal teks', load: 'Muat teks',
      ioHint: 'Teks biasa, format RZNURBS 1: DEGREE, KNOTS_XI, KNOTS_ETA, CONTROL_POINTS dan baris “i j x y w”. Muat turun templat untuk melihat versi beranotasi.',
      okIns: 'Knot vector {d} digunakan melalui knot insertion: bentuk tidak berubah (anjakan terbesar {e}); kini {n} control points.',
      okProj: 'Knot vector {d} digunakan: bentuk muat secara exact dalam ruang baharu (anjakan terbesar {e}); kini {n} control points.',
      wMove: 'Bilangan knot dalam {d} sama, jadi control points dikekalkan dan knot dialihkan: bentuk berubah sehingga {e} ({r} daripada saiznya).',
      wProj: 'Knot vector {d} digunakan melalui least-squares fit (bucu patch dikekalkan): bentuk berubah sehingga {e} ({r} daripada saiznya). Undo memulihkannya.',
      okDel: 'Knot {d} = {v} dibuang secara exact: bentuk tidak berubah (anjakan terbesar {e}). Knot itu tidak diperlukan.',
      wDel: 'Knot {d} = {v} dibuang melalui least-squares fit (bucu patch dikekalkan): bentuk berubah sehingga {e} ({r} daripada saiznya). Membuang knot hanya exact jika bentuk cukup licin di situ.',
      okImp: '“{n}” diimport: {a} × {b} control points, darjah ({p}, {q}).', okExp: '“{f}” dieksport. Teks yang sama ada dalam kotak di bawah, sedia untuk disalin.', okTpl: 'Templat “{f}” dimuat turun; ia juga ada dalam kotak di bawah.',
      k_num: '{w}: bukan nombor.', k_order: '{w}: knot tidak boleh menurun.', k_short: '{w}: sekurang-kurangnya {need} knot diperlukan.', k_ends: '{w}: nilai pertama dan terakhir mesti muncul {need} kali setiap satu (open knot vector, darjah + 1).',
      k_mult: '{w}: knot {v} muncul {m} kali; paling banyak p = {p} di dalam vector.', k_range: '{w}: kekalkan nilai hujung {a} dan {b}.', k_weights: '{w}: fit memberi weight tidak positif; cuba knot vector lain.',
      k_nf: 'Tiada knot dalaman {d} = {v} untuk dipadam.', k_big: '{w}: melebihi {n} control points.',
      e_num: 'baris {line}: satu nilai bukan nombor.', e_degree: 'baris {line}: DEGREE perlukan dua nombor bulat dari 1 hingga {max}.', e_ncp: 'baris {line}: CONTROL_POINTS perlukan dua nombor bulat dari 2 hingga {max}.',
      e_key: 'baris {line}: kata kunci “{key}” tidak dikenali.', e_row: 'baris {line}: baris control point perlukan “i j x y w” (atau “x y w”) selepas CONTROL_POINTS.', e_index: 'baris {line}: indeks di luar control net.',
      e_weight: 'baris {line}: weight mesti positif.', e_dup: 'baris {line}: control point ({i}, {j}) diberi dua kali.', e_missing: '{what} tiada.',
      e_count: '{dir}: {k} knot dengan darjah {p} perlukan {k}−{p}−1 control points, bukan {n}.', e_missingcp: 'control point ({i}, {j}) tiada.', impFail: 'Import gagal: {m}',
      copy: '© 2026 Universiti Teknologi Malaysia - All Rights Reserved. No. pemfailan hakcipta LY2026E09924 (23 Oktober 2026).'
    }
  };

  function seg(name, opts) {
    return '<div class="rzt-seg" role="group" data-seg="' + name + '">' + opts.map(function (o) {
      return '<button type="button" data-v="' + o[0] + '"' + (o[1] ? ' data-k="' + o[1] + '"' : '') + '>' + (o[2] || '') + '</button>';
    }).join('') + '</div>';
  }
  function chip(k) { return '<button type="button" data-ov="' + k + '" data-k="o' + k.charAt(0).toUpperCase() + k.slice(1) + '"></button>'; }
  function num(k, step) { return '<input class="rzt-sel rzt-num" type="number" step="' + step + '" data-in="' + k + '" inputmode="decimal">'; }

  var HTML =
    '<div class="rzt-body">' +
      '<div class="rzt-ctrl">' +
        '<p class="rzt-grp" data-k="gShape"></p>' +
        '<label class="rzt-field rzt-wide"><span class="rzt-lab" data-k="shape"></span><select class="rzt-sel" data-in="shape">' +
          G.MENU.map(function (g) { return '<optgroup data-kl="' + g[0] + '">' + g[1].map(function (k) { return '<option value="' + k + '" data-k="s_' + k + '"></option>'; }).join('') + '</optgroup>'; }).join('') +
        '</select></label>' +
        '<label class="rzt-field rzt-wide"><span class="rzt-lab" data-k="rep"></span><select class="rzt-sel" data-in="rep">' +
          ['nurbs', 'bspline', 'fe1', 'fe2', 'mf', 'mfn'].map(function (k) { return '<option value="' + k + '" data-k="r_' + k + '"></option>'; }).join('') + '</select></label>' +
        '<label class="rzt-field" data-fld="m"><span class="rzt-lab"><span data-k="m"></span><output data-out="m"></output></span><input class="rzt-rng" type="range" min="1" max="8" step="1" data-in="m"></label>' +
        '<label class="rzt-field" data-fld="mn"><span class="rzt-lab"><span data-k="mn"></span><output data-out="mn"></output></span><input class="rzt-rng" type="range" min="2" max="10" step="1" data-in="mn"></label>' +
        '<label class="rzt-field" data-fld="alpha"><span class="rzt-lab"><span data-k="alpha"></span><output data-out="alpha"></output></span><input class="rzt-rng" type="range" min="1.5" max="5" step="0.5" data-in="alpha"></label>' +
        '<p class="rzt-grp" data-k="gSel"></p>' +
        '<div class="rzt-field rzt-wide" data-fld="sel">' +
          '<p class="rzt-size" data-out="selnone" data-k="none"></p>' +
          '<div data-box="sel"><div class="rzt-xyw">' +
            '<label><span data-out="selname"></span>' + num('x', 0.01) + '</label><label><span>y</span>' + num('y', 0.01) + '</label><label><span>w</span>' + num('w', 0.01) + '</label></div>' +
            '<span class="rzt-lab" style="margin-top:10px"><span data-k="wlog"></span><output data-out="w"></output></span>' +
            '<input class="rzt-rng" type="range" min="-1.3" max="1.3" step="0.01" data-in="wlog" aria-label="weight">' +
            '<button type="button" class="rzt-btn" data-act="w1" data-k="w1"></button>' +
          '</div>' +
        '</div>' +
        '<p class="rzt-grp" data-k="gRef"></p>' +
        '<div class="rzt-field rzt-wide"><div class="rzt-btns">' +
          '<button type="button" class="rzt-btn" data-act="hU" data-k="hU"></button><button type="button" class="rzt-btn" data-act="hV" data-k="hV"></button>' +
          '<button type="button" class="rzt-btn" data-act="pU" data-k="pU"></button><button type="button" class="rzt-btn" data-act="pV" data-k="pV"></button></div>' +
          '<span class="rzt-size" data-k="refHint"></span></div>' +
        '<div class="rzt-field rzt-wide"><span class="rzt-lab" data-k="ins"></span>' +
          '<div class="rzt-insrow">' + seg('insDir', [['u', 'dU'], ['v', 'dV']]) + num('insVal', 0.05) + '</div>' +
          '<div class="rzt-btns"><button type="button" class="rzt-btn" data-act="ins" data-k="insBtn"></button><button type="button" class="rzt-btn" data-act="del" data-k="delBtn"></button></div></div>' +
        '<p class="rzt-grp" data-k="gKnots"></p>' +
        '<label class="rzt-field rzt-wide"><span class="rzt-lab"><span data-k="kU"></span><output data-out="kU"></output></span><input class="rzt-sel rzt-knot" type="text" spellcheck="false" autocomplete="off" data-in="kU"></label>' +
        '<label class="rzt-field rzt-wide"><span class="rzt-lab"><span data-k="kV"></span><output data-out="kV"></output></span><input class="rzt-sel rzt-knot" type="text" spellcheck="false" autocomplete="off" data-in="kV"></label>' +
        '<div class="rzt-field rzt-wide"><button type="button" class="rzt-btn" data-act="knots" data-k="kApply"></button><span class="rzt-size" data-k="kHint"></span></div>' +
        '<div class="rzt-field rzt-wide"><div class="rzt-btns"><button type="button" class="rzt-btn" data-act="undo" data-k="undo"></button><button type="button" class="rzt-btn" data-act="redo" data-k="redo"></button></div></div>' +
        '<p class="rzt-grp" data-k="gIO"></p>' +
        '<div class="rzt-field rzt-wide"><div class="rzt-btns rzt-btns3">' +
          '<button type="button" class="rzt-btn" data-act="imp" data-k="imp"></button><button type="button" class="rzt-btn" data-act="exp" data-k="exp"></button><button type="button" class="rzt-btn" data-act="tpl" data-k="tpl"></button></div>' +
          '<input type="file" accept=".txt,.dat,text/plain" data-file hidden>' +
          '<details class="rzt-paste"><summary data-k="paste"></summary><textarea class="rzt-sel rzt-ta" rows="8" spellcheck="false" data-ta></textarea>' +
          '<button type="button" class="rzt-btn" data-act="load" data-k="load"></button></details>' +
          '<span class="rzt-size" data-k="ioHint"></span></div>' +
        '<p class="rzt-grp" data-k="gView"></p>' +
        '<label class="rzt-field rzt-wide"><span class="rzt-lab" data-k="field"></span><select class="rzt-sel" data-in="field">' +
          ['none', 'jac', 'basis'].map(function (k) { return '<option value="' + k + '" data-k="f_' + k + '"></option>'; }).join('') + '</select></label>' +
        '<div class="rzt-field rzt-wide"><span class="rzt-lab" data-k="show"></span><div class="rzt-chips">' +
          chip('net') + chip('knots') + chip('iso') + chip('grev') + chip('wlab') + chip('ref') + '</div></div>' +
        '<button type="button" class="rzt-btn rzt-reset" data-act="reset" data-k="reset"></button>' +
      '</div>' +
      '<div class="rzt-main">' +
        '<div class="rzt-metrics">' +
          '<div class="rzt-m"><span class="rzt-mv" data-m="cp"></span><span class="rzt-ml" data-m="cpl"></span></div>' +
          '<div class="rzt-m"><span class="rzt-mv" data-m="deg"></span><span class="rzt-ml" data-m="degl"></span></div>' +
          '<div class="rzt-m"><span class="rzt-mv"><span data-m="sp"></span> <span class="rzt-chip" data-m="spc"></span></span><span class="rzt-ml" data-m="spl"></span></div>' +
          '<div class="rzt-m"><span class="rzt-mv"><span data-m="ar"></span> <span class="rzt-chip" data-m="arc"></span></span><span class="rzt-ml" data-m="arl"></span></div>' +
          '<div class="rzt-m"><span class="rzt-mv"><span data-m="rr"></span> <span class="rzt-chip" data-m="rrc"></span></span><span class="rzt-ml" data-m="rrl"></span></div>' +
          '<div class="rzt-m"><span class="rzt-mv"><span data-m="jac"></span> <span class="rzt-chip" data-m="jacc"></span></span><span class="rzt-ml" data-k="mJac"></span></div>' +
        '</div>' +
        '<div class="rzt-note rzt-warn" data-note="warn" hidden></div>' +
        '<div class="rzt-note rzt-ok" data-note="ok" hidden></div>' +
        '<div class="rzt-plot"><div class="rzt-ph"><span class="rzt-h" data-k="p1"></span><span class="rzt-sub" data-sub="1"></span></div>' +
          '<div class="rzt-cvwrap"><canvas class="rzt-cv rzt-cv-geo" data-cv="1"></canvas><canvas class="rzt-ov" data-ov="1" aria-hidden="true"></canvas></div>' +
          '<div class="rzt-cbar" data-cbar></div><span class="rzt-read rzt-read-b" data-read="1"></span></div>' +
        '<div class="rzt-plot"><div class="rzt-ph"><span class="rzt-h" data-k="p2"></span><span class="rzt-sub" data-k="p2s"></span></div>' +
          '<div class="rzt-ps"><div class="rzt-cvwrap"><canvas class="rzt-cv rzt-cv-ps" data-cv="p"></canvas><canvas class="rzt-ov" data-ov="p" aria-hidden="true"></canvas></div>' +
          '<div><dl class="rzt-info" data-info></dl></div></div></div>' +
        '<div class="rzt-plot"><div class="rzt-ph"><span class="rzt-h"><span data-k="p3"></span> <span class="rzt-seg rzt-seg-inline" role="group" data-seg="dir"><button type="button" data-v="u" data-k="dU"></button><button type="button" data-v="v" data-k="dV"></button></span></span>' +
          '<span class="rzt-sub" data-sub="3"></span><div class="rzt-legend" data-lg="3"></div></div>' +
          '<canvas class="rzt-cv" data-cv="3"></canvas><span class="rzt-read rzt-read-b" data-read="3"></span></div>' +
      '</div>' +
    '</div>' +
    '<p class="rzt-copy" data-k="copy"></p>';

  var DEFAULTS = { shape: 'annMin', rep: 'nurbs', m: 2, mn: 4, alpha: 3, field: 'none', dir: 'v', insDir: 'v', insVal: 0.5,
                   ov: { net: true, knots: true, iso: true, grev: true, wlab: false, ref: true } };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  RZT.register('nurbs2d', function (root) {
    root.classList.add('rzt', 'rzt-on');
    root.innerHTML = HTML;
    var S = clone(DEFAULTS), C = U.readColors(root), lang = 'en', lastW = 0;
    var geo = null;       // { def, surf, edited, base: { n, area } }
    var sel = null, undoS = [], redoS = [], editTok = null, msg = null, msgOk = null, imported = null;
    var cur = null;       // derived quantities of the current representation
    var view = null, pview = null, P3 = null, hoverUV = null, drag = null, lockFit = null;
    function q(s) { return root.querySelector(s); }
    function qa(s) { return Array.prototype.slice.call(root.querySelectorAll(s)); }
    function t(k) { return (T[lang] || T.en)[k] || T.en[k] || k; }
    var cv1 = q('[data-cv="1"]'), ov1 = q('[data-ov="1"]'), cvp = q('[data-cv="p"]'), ovp = q('[data-ov="p"]'), cv3 = q('[data-cv="3"]');
    // isFE: the geometry comes from a Lagrange mesh (FE meshes and EFG-type nodes); isMF: a meshfree node view
    var isFE = function () { return S.rep === 'fe1' || S.rep === 'fe2' || S.rep === 'mf'; };
    var isMF = function () { return S.rep === 'mf' || S.rep === 'mfn'; };
    var nsel = null, nKey = null;
    var rational = function () { return S.rep !== 'bspline'; };

    /* ── geometry state, undo ──────────────────────────────────── */
    function load(key) {
      var d = key === 'import' && imported ? { key: 'import', surf: G.clone(imported.surf), area: null, arcs: [], name: imported.name } : G.shape(key);
      geo = { def: d, surf: d.surf, edited: false, base: { n: d.surf.nu * d.surf.nv, area: G.area(d.surf, true) } };
      sel = null; undoS = []; redoS = []; editTok = null; msg = null; msgOk = null;
      qa('.rzt-knot').forEach(function (el) { el.removeAttribute('data-dirty'); });
    }
    function snap() { return { surf: G.clone(geo.surf), edited: geo.edited, sel: sel }; }
    function push(tok) {       // one undo step per edit gesture (tok groups slider moves on the same point)
      if (tok && editTok === tok) return;
      editTok = tok || null; undoS.push(snap()); if (undoS.length > 60) undoS.shift(); redoS = [];
    }
    function restore(s) { geo.surf = s.surf; geo.edited = s.edited; sel = s.sel != null && s.sel < s.surf.nu * s.surf.nv ? s.sel : null; editTok = null; }

    /* ── derived quantities ────────────────────────────────────── */
    function compute() {
      var sf = geo.surf, d = geo.def, r = { rep: S.rep }, rat = rational();
      if (isFE()) {
        var M = S.rep === 'mf' ? G.feMesh(sf, S.mn, 1) : G.feMesh(sf, S.m, S.rep === 'fe2' ? 2 : 1);
        r.mesh = M; r.area = G.feArea(M, sf);
        r.arc = d.arcs.length ? G.arcError(G.fePointAt(M, sf), d.arcs) : NaN;
        var jr = G.feJacRange(M, 4); r.jmin = jr.min; r.jmax = jr.max; r.jat = null;
        r.cells = sampleFE(M);
      } else {
        r.area = G.area(sf, rat);
        r.arc = d.arcs.length ? G.arcError(G.nurbsPointAt(sf, rat), d.arcs) : NaN;
        var j2 = G.jacRange(sf, rat, 8); r.jmin = j2.min; r.jmax = j2.max; r.jat = j2.at;
        r.cells = sampleNurbs(sf, rat);
      }
      var pa = (sf.U[sf.U.length - 1] - sf.U[0]) * (sf.V[sf.V.length - 1] - sf.V[0]);
      r.jmean = r.area / pa;
      var sg = r.jmean < 0 ? -1 : 1, lo = sg > 0 ? r.jmin : -r.jmax, hi = sg > 0 ? r.jmax : -r.jmin;
      r.jrel = lo / Math.abs(r.jmean); r.jhi = hi / Math.abs(r.jmean);
      r.state = r.jrel < -1e-9 ? 'folded' : r.jrel < 1e-9 ? 'singular' : 'valid';
      r.sign = sg;
      if (isMF()) {
        if (!r.mesh) r.mesh = G.feMesh(sf, S.mn, 1);
        var Mn = r.mesh, key = S.shape + '|' + Mn.I + 'x' + Mn.J;
        r.loop = G.boundaryLoop(Mn); r.edges = G.realEdges(Mn, r.loop);
        if (nsel == null || nsel >= Mn.nn || key !== nKey) {
          // start on the node whose physical support reaches furthest across the boundary (the most telling one)
          var best = Math.floor(Mn.nn / 2), bc = -1;
          for (var k = 0; k < Mn.nn; k++) { var c = G.supportPhys(Mn, k, S.alpha, r.loop, r.edges).across.length; if (c > bc) { bc = c; best = k; } }
          nsel = best; nKey = key;
        }
        r.sup = S.rep === 'mf' ? G.supportPhys(Mn, nsel, S.alpha, r.loop, r.edges) : G.supportParam(Mn, sf, nsel, S.alpha);
      }
      cur = r;
    }
    function sub() { return 8; }
    function sampleNurbs(sf, rat) {
      var du = G.distinct(sf.U), dv = G.distinct(sf.V), cells = [], o = new Float64Array(6), N = sub(), S1 = N + 1;
      if ((du.length - 1) * (dv.length - 1) > 200) N = 4, S1 = 5;
      for (var a = 0; a < du.length - 1; a++) for (var b = 0; b < dv.length - 1; b++) {
        var c = { N: N, u: new Float64Array(S1 * S1), v: new Float64Array(S1 * S1), x: new Float64Array(S1 * S1), y: new Float64Array(S1 * S1), j: new Float64Array(S1 * S1) };
        for (var jj = 0; jj <= N; jj++) for (var ii = 0; ii <= N; ii++) {
          var k = jj * S1 + ii, u = du[a] + (du[a + 1] - du[a]) * ii / N, v = dv[b] + (dv[b + 1] - dv[b]) * jj / N;
          G.evalS(sf, u, v, o, rat, ii === N ? -1 : 1, jj === N ? -1 : 1);
          c.u[k] = u; c.v[k] = v; c.x[k] = o[0]; c.y[k] = o[1]; c.j[k] = o[2] * o[5] - o[4] * o[3];
        }
        cells.push(c);
      }
      return cells;
    }
    function sampleFE(M) {
      var cells = [], o = new Float64Array(6), N = M.nel > 200 ? 3 : 6, S1 = N + 1, od = M.order;
      for (var ei = 0; ei < M.ne[0]; ei++) for (var ej = 0; ej < M.ne[1]; ej++) {
        var u0 = M.us[ei * od], u1 = M.us[(ei + 1) * od], v0 = M.vs[ej * od], v1 = M.vs[(ej + 1) * od], hu = (u1 - u0) / 2, hv = (v1 - v0) / 2;
        var c = { N: N, u: new Float64Array(S1 * S1), v: new Float64Array(S1 * S1), x: new Float64Array(S1 * S1), y: new Float64Array(S1 * S1), j: new Float64Array(S1 * S1) };
        for (var jj = 0; jj <= N; jj++) for (var ii = 0; ii <= N; ii++) {
          var k = jj * S1 + ii, s = -1 + 2 * ii / N, tt = -1 + 2 * jj / N;
          G.feEval(M, ei, ej, s, tt, o);
          c.u[k] = u0 + (s + 1) * hu; c.v[k] = v0 + (tt + 1) * hv; c.x[k] = o[0]; c.y[k] = o[1]; c.j[k] = (o[2] * o[5] - o[4] * o[3]) / (hu * hv);
        }
        cells.push(c);
      }
      return cells;
    }
    function rim(c, px, py) {   // outline of a sample cell as screen points
      var N = c.N, S1 = N + 1, out = [], a;
      for (a = 0; a <= N; a++) out.push([px(c, a), py(c, a)]);
      for (a = 1; a <= N; a++) out.push([px(c, a * S1 + N), py(c, a * S1 + N)]);
      for (a = N - 1; a >= 0; a--) out.push([px(c, N * S1 + a), py(c, N * S1 + a)]);
      for (a = N - 1; a > 0; a--) out.push([px(c, a * S1), py(c, a * S1)]);
      return out;
    }
    function fieldVals() {
      if (S.field === 'none') return null;
      if (S.field === 'basis' && (sel == null || isFE())) return null;
      var lo = Infinity, hi = -Infinity, sf = geo.surf, rat = rational();
      var vals = cur.cells.map(function (c) {
        var v = new Float64Array(c.u.length), S1 = c.N + 1;
        for (var k = 0; k < v.length; k++) {
          var x = S.field === 'jac' ? c.j[k] * cur.sign : G.basisOf(sf, sel, c.u[k], c.v[k], rat, (k % S1) === c.N ? -1 : 1, Math.floor(k / S1) === c.N ? -1 : 1);
          v[k] = x; if (isFinite(x)) { if (x < lo) lo = x; if (x > hi) hi = x; }
        }
        return v;
      });
      return { vals: vals, lo: lo, hi: hi };
    }
    function painter(fv) {
      if (S.field === 'jac') {
        // a sign change (folding) gets the diverging scale; round-off below zero at a singular point does not
        if (fv.lo < -1e-9 * Math.abs(fv.hi)) return U.bandPainter(fv.lo, fv.hi, true, C);
        return U.bandPainter(Math.max(0, fv.lo), fv.hi, false, C);
      }
      return U.bandPainter(0, Math.max(fv.hi, 1e-9), false, C);
    }
    function paintCells(g, fv, bp, X, Y) {
      cur.cells.forEach(function (c, ci) {
        var N = c.N, S1 = N + 1, v = fv.vals[ci];
        for (var jj = 0; jj < N; jj++) for (var ii = 0; ii < N; ii++) {
          var k0 = jj * S1 + ii, k1 = k0 + 1, k2 = k0 + S1 + 1, k3 = k0 + S1;
          var A = [X(c, k0), Y(c, k0), v[k0]], B = [X(c, k1), Y(c, k1), v[k1]], Cc = [X(c, k2), Y(c, k2), v[k2]], D = [X(c, k3), Y(c, k3), v[k3]];
          bp.tri([A, B, Cc]); bp.tri([A, Cc, D]);
        }
      });
      bp.paint(g);
    }

    /* ── language ─────────────────────────────────────────────── */
    function applyLang() {
      var b = document.body && document.body.getAttribute('data-rzlang'); lang = b === 'ms' ? 'ms' : 'en';
      qa('[data-k]').forEach(function (el) {
        var key = el.getAttribute('data-k'); if (!key) return;
        var txt = t(key);
        if (el.tagName !== 'OPTION' && /[`α-ω]/.test(txt)) el.innerHTML = U.labelHtml(txt); else el.textContent = U.plain(txt);
      });
      qa('[data-kl]').forEach(function (el) { el.label = t(el.getAttribute('data-kl')); });
      update();
    }

    /* ── controls, metrics, notes ─────────────────────────────── */
    function sync() {
      var sf = geo.surf;
      q('[data-in="rep"]').value = S.rep; q('[data-in="field"]').value = S.field;
      q('[data-in="m"]').value = S.m; q('[data-out="m"]').textContent = S.m; q('[data-fld="m"]').hidden = !(S.rep === 'fe1' || S.rep === 'fe2');
      q('[data-in="mn"]').value = S.mn; q('[data-out="mn"]').textContent = S.mn; q('[data-fld="mn"]').hidden = !isMF();
      q('[data-in="alpha"]').value = S.alpha; q('[data-out="alpha"]').textContent = S.alpha.toFixed(1); q('[data-fld="alpha"]').hidden = !isMF();
      if (document.activeElement !== q('[data-in="insVal"]')) q('[data-in="insVal"]').value = S.insVal;
      [['kU', sf.U, sf.p], ['kV', sf.V, sf.q]].forEach(function (k) {
        var el = q('[data-in="' + k[0] + '"]'); if (document.activeElement !== el && !el.getAttribute('data-dirty')) el.value = k[1].map(function (x) { return +x.toFixed(6); }).join(' ');
        q('[data-out="' + k[0] + '"]').textContent = (k[0] === 'kU' ? 'p' : 'q') + ' = ' + k[2] + ' · ' + U.fill(t('kCount'), { n: k[1].length });
      });
      var og = q('optgroup[data-imp]');
      if (imported) {
        if (!og) { og = document.createElement('optgroup'); og.setAttribute('data-imp', '1'); og.innerHTML = '<option value="import"></option>'; q('[data-in="shape"]').appendChild(og); }
        og.label = t('gImport'); og.firstChild.textContent = U.fill(t('s_import'), { n: imported.name || 'patch' });
      }
      ['insDir', 'dir'].forEach(function (gk) { qa('[data-seg="' + gk + '"] button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === S[gk])); }); });
      qa('[data-ov]').forEach(function (b) { if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(!!S.ov[b.getAttribute('data-ov')])); });
      q('[data-in="field"] option[value="basis"]').disabled = isFE();
      var has = sel != null;
      q('[data-out="selnone"]').hidden = has; q('[data-box="sel"]').hidden = !has;
      if (has) {
        var c = sf.P[sel], i = Math.floor(sel / sf.nv), j = sel % sf.nv, act = document.activeElement;
        q('[data-out="selname"]').textContent = 'x · P' + subs(i) + ',' + subs(j);
        if (act !== q('[data-in="x"]')) q('[data-in="x"]').value = +c[0].toFixed(4);
        if (act !== q('[data-in="y"]')) q('[data-in="y"]').value = +c[1].toFixed(4);
        if (act !== q('[data-in="w"]')) q('[data-in="w"]').value = +c[2].toFixed(4);
        q('[data-in="wlog"]').value = Math.log10(c[2]); q('[data-out="w"]').textContent = c[2].toFixed(3);
      }
      q('[data-act="undo"]').disabled = !undoS.length; q('[data-act="redo"]').disabled = !redoS.length;
      q('[data-act="hU"]').disabled = sf.nu + G.distinct(sf.U).length - 1 > MAXN; q('[data-act="hV"]').disabled = sf.nv + G.distinct(sf.V).length - 1 > MAXN;
      q('[data-in="shape"]').value = S.shape;
      q('[data-act="pU"]').disabled = sf.p >= MAXDEG || sf.nu + G.distinct(sf.U).length - 1 > MAXN; q('[data-act="pV"]').disabled = sf.q >= MAXDEG || sf.nv + G.distinct(sf.V).length - 1 > MAXN;
    }
    function contSummary(p, Uk) {
      var ki = G.knotInfo(p, Uk); if (!ki.length) return t('inside');
      var mn = Math.min.apply(null, ki.map(function (k) { return k.cont; })), mx = Math.max.apply(null, ki.map(function (k) { return k.cont; }));
      return mn === mx ? cont(mn) : cont(mn) + '–' + cont(mx);
    }
    function pctTxt(e) { var a = Math.abs(e); return a < 1e-12 ? U.sci(a) : a < 1e-4 ? U.sci(e) : (e < 0 ? '−' : '+') + (a * 100 < 0.1 ? (a * 100).toFixed(3) : (a * 100).toFixed(2)) + '%'; }
    function setMetrics() {
      function put(k, v) { q('[data-m="' + k + '"]').textContent = v; }
      var sf = geo.surf, d = geo.def, r = cur, arc = q('[data-m="arc"]'), rrc = q('[data-m="rrc"]'), jc = q('[data-m="jacc"]');
      [arc, rrc, jc].forEach(function (c) { c.className = 'rzt-chip'; c.textContent = ''; });
      var su = G.distinct(sf.U).length - 1, sv = G.distinct(sf.V).length - 1;
      var spc = q('[data-m="spc"]'); spc.className = 'rzt-chip'; spc.textContent = '';
      if (isMF()) {
        var Mm = r.mesh, mf = S.rep === 'mf';
        put('cp', Mm.I + ' × ' + Mm.J + ' = ' + Mm.nn); put('cpl', t('mMfN'));
        put('deg', t(mf ? 'mMfK' : 'mMfnK')); put('degl', t(mf ? 'mMfKl' : 'mMfnKl'));
        put('sp', String(r.sup.inside.length)); put('spl', t(mf ? 'mSup' : 'mSupN'));
        var na = r.sup.across.length; spc.textContent = na ? U.fill(t('across'), { n: na }) : t('noAcross'); spc.classList.add(na ? 'is-bad' : 'is-good');
      } else if (isFE()) {
        var M = r.mesh;
        put('cp', M.I + ' × ' + M.J + ' = ' + M.nn); put('cpl', t('mFeN'));
        put('deg', 'Q' + (M.order === 1 ? 4 : 9)); put('degl', t('mFeDeg'));
        put('sp', M.ne[0] + ' × ' + M.ne[1] + ' = ' + M.nel); put('spl', t('mFeEl'));
      } else {
        put('cp', sf.nu + ' × ' + sf.nv + ' = ' + sf.nu * sf.nv); put('cpl', t('mCp'));
        put('deg', 'p = ' + sf.p + ', q = ' + sf.q); put('degl', U.fill(t('mDeg'), { c: 'ξ ' + contSummary(sf.p, sf.U) + ', η ' + contSummary(sf.q, sf.V) }));
        put('sp', su + ' × ' + sv + ' = ' + su * sv); put('spl', t('mSpan'));
      }
      put('ar', fmt(Math.abs(r.area)));
      if (geo.edited) put('arl', t('mAreaEd'));
      else if (d.area == null) put('arl', t('mAreaNo'));
      else {
        put('arl', U.fill(t('mArea'), { v: fmt(d.area) }));
        var ea = (Math.abs(r.area) - d.area) / d.area; arc.textContent = pctTxt(ea); arc.classList.add(Math.abs(ea) < 1e-10 ? 'is-good' : Math.abs(ea) < 1e-3 ? 'is-ok' : 'is-bad');
      }
      if (!d.arcs.length) { put('rr', '—'); put('rrl', t('mArcNo')); }
      else if (geo.edited) { put('rr', '—'); put('rrl', t('mArcEd')); }
      else {
        put('rr', U.sci(r.arc)); put('rrl', t('mArc'));
        var ex = r.arc < 1e-10; rrc.textContent = t(ex ? 'exact' : 'approx'); rrc.classList.add(ex ? 'is-good' : r.arc < 1e-3 ? 'is-ok' : 'is-bad');
      }
      put('jac', r.state === 'singular' ? '0' : r.jrel.toFixed(3)); jc.textContent = t(r.state); jc.classList.add(r.state === 'valid' ? 'is-good' : r.state === 'singular' ? 'is-ok' : 'is-bad');

      // notes
      var W = [], O = [], warn = q('[data-note="warn"]'), ok = q('[data-note="ok"]');
      if (msg) W.push(msg);
      if (msgOk) O.push(msgOk);
      if (r.state === 'folded') W.push(t('nFold'));
      if (S.rep === 'mf' && r.sup.across.length) W.push(U.fill(t('nMfA'), { i: nodeName(nsel), n: r.sup.across.length }));
      if (geo.edited) W.push(t('nEdit'));
      if (!geo.edited) {
        if (d.arcs.length && S.rep === 'nurbs') O.push(U.fill(t('nExact'), { e: U.sci(r.arc), w: Math.SQRT1_2.toFixed(4) }));
        if (d.arcs.length && S.rep === 'bspline') W.push(U.fill(t('nBs'), { e: U.sci(r.arc), a: d.area ? pctTxt((Math.abs(r.area) - d.area) / d.area) : '—' }));
        var aerr = d.area ? pctTxt((Math.abs(r.area) - d.area) / d.area) : '—';
        if (S.rep === 'mf') O.push(d.arcs.length ? U.fill(t('nMf'), { r: U.sci(r.arc), a: aerr }) : t('nMfG'));
        if (S.rep === 'mfn') O.push(d.arcs.length ? U.fill(t('nMfn'), { r: U.sci(r.arc) }) : t('nMfnG'));
        if (S.rep !== 'mf' && isFE() && d.arcs.length) O.push(U.fill(t('nFe'), { n: r.mesh.nel, e: t(r.mesh.order === 1 ? 'eStraight' : 'eParab'), r: U.sci(r.arc), a: d.area ? pctTxt((Math.abs(r.area) - d.area) / d.area) : '—', k: r.mesh.order === 1 ? '4' : '8' }));
        var n = sf.nu * sf.nv;
        if (n !== geo.base.n && !isFE()) O.push(U.fill(t('nRef'), { n0: geo.base.n, n: n, da: U.sci(Math.abs(G.area(sf, true) - geo.base.area)) }));
        if (r.state === 'singular' && r.jat && !isFE()) O.push(U.fill(t('nSing'), { u: fmt(r.jat[0]), v: fmt(r.jat[1]) }));
        var sn = t('n_' + S.shape); if (sn !== 'n_' + S.shape && !(isFE() && (S.shape === 'disc' || S.shape === 'plateC1'))) O.push(sn);
      }
      warn.textContent = W.join(' '); warn.hidden = !W.length; ok.textContent = O.join(' '); ok.hidden = !O.length;
    }

    /* ── physical view ────────────────────────────────────────── */
    function setSize(cvs, W, H) {
      var dpr = window.devicePixelRatio || 1;
      cvs.forEach(function (c) { c.style.height = H + 'px'; if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); } });
    }
    function bbox() {
      var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      cur.cells.forEach(function (c) { for (var k = 0; k < c.x.length; k++) { x0 = Math.min(x0, c.x[k]); x1 = Math.max(x1, c.x[k]); y0 = Math.min(y0, c.y[k]); y1 = Math.max(y1, c.y[k]); } });
      if (S.ov.net) geo.surf.P.forEach(function (c) { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); });
      var pad = 0.02 * Math.max(x1 - x0, y1 - y0, 1e-9);
      return [x0 - pad, x1 + pad, y0 - pad, y1 + pad];
    }
    // polyline of a parameter-space path through the current representation
    function curveUV(f, n, SX, SY) {
      var o = new Float64Array(6), out = [], sf = geo.surf, rat = rational();
      for (var k = 0; k <= n; k++) {
        var uv = f(k / n), x, y;
        if (isFE()) { var pt = fePoint(uv[0], uv[1]); x = pt[0]; y = pt[1]; }
        else { G.evalS(sf, uv[0], uv[1], o, rat, uv[2] || 1, uv[3] || 1); x = o[0]; y = o[1]; }
        out.push([SX(x), SY(y)]);
      }
      return out;
    }
    function fePoint(u, v) {
      var M = cur.mesh, od = M.order, o = new Float64Array(6);
      function loc(vals, x, ne) { for (var k = 0; k < ne; k++) { var a = vals[k * od], b = vals[(k + 1) * od]; if (x <= b + 1e-14 || k === ne - 1) return [k, -1 + 2 * (x - a) / (b - a)]; } }
      var A = loc(M.us, u, M.ne[0]), B = loc(M.vs, v, M.ne[1]);
      G.feEval(M, A[0], B[0], A[1], B[1], o); return [o[0], o[1]];
    }
    function exactPoint(u, v) { var o = new Float64Array(6); G.evalS(geo.surf, u, v, o, true, 1, 1); return o; }
    function drawPhys() {
      var dpr = window.devicePixelRatio || 1, W = cv1.parentNode.clientWidth; if (!W) return;
      var bb = lockFit || bbox(), fit = V.fit(W, bb[0], bb[1], bb[2], bb[3], 26, 260, 540), SX = fit.SX, SY = fit.SY, H = fit.H;
      setSize([cv1, ov1], W, H);
      var g = cv1.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      var sf = geo.surf, X = function (c, k) { return SX(c.x[k]); }, Y = function (c, k) { return SY(c.y[k]); };
      var fv = fieldVals(), cbar = q('[data-cbar]');
      if (fv) { var bp = painter(fv); paintCells(g, fv, bp, X, Y); U.colorbar(cbar, bp.cols, bp.lev, ''); }
      else {
        cbar.innerHTML = '';
        g.fillStyle = U.rgba(C.accent, C.dark ? 0.16 : 0.08);
        cur.cells.forEach(function (c) { V.stroke(g, rim(c, X, Y), true); g.fill(); });
      }
      var U0 = sf.U[0], U1 = sf.U[sf.U.length - 1], V0 = sf.V[0], V1 = sf.V[sf.V.length - 1];
      // iso-curves
      if (S.ov.iso) {
        g.save(); g.strokeStyle = U.rgba(C.fg, 0.16); g.lineWidth = 0.8;
        for (var k = 1; k < NISO; k++) {
          var uu = U0 + (U1 - U0) * k / NISO, vv = V0 + (V1 - V0) * k / NISO;
          V.stroke(g, curveUV(function (s) { return [uu, V0 + (V1 - V0) * s]; }, 48, SX, SY)); g.stroke();
          V.stroke(g, curveUV(function (s) { return [U0 + (U1 - U0) * s, vv]; }, 48, SX, SY)); g.stroke();
        }
        g.restore();
      }
      // knot lines or element edges
      if (S.ov.knots) {
        g.save();
        if (isFE()) {
          g.strokeStyle = U.rgba(C.fg, 0.75); g.lineWidth = 1;
          cur.cells.forEach(function (c) { V.stroke(g, rim(c, X, Y), true); g.stroke(); });
        } else {
          g.setLineDash([7, 3, 2, 3]);
          G.knotInfo(sf.p, sf.U).forEach(function (ki) { g.strokeStyle = ki.cont <= 0 ? C.fg : U.rgba(C.fg, 0.6); g.lineWidth = ki.cont <= 0 ? 1.6 : 1; V.stroke(g, curveUV(function (s) { return [ki.v, V0 + (V1 - V0) * s, 1, 1]; }, 64, SX, SY)); g.stroke(); });
          G.knotInfo(sf.q, sf.V).forEach(function (ki) { g.strokeStyle = ki.cont <= 0 ? C.fg : U.rgba(C.fg, 0.6); g.lineWidth = ki.cont <= 0 ? 1.6 : 1; V.stroke(g, curveUV(function (s) { return [U0 + (U1 - U0) * s, ki.v, 1, 1]; }, 64, SX, SY)); g.stroke(); });
        }
        g.restore();
      }
      // exact outline (NURBS) under an approximation
      if (S.ov.ref && S.rep !== 'nurbs') {
        g.save(); g.setLineDash([5, 4]); g.strokeStyle = C.fg2; g.lineWidth = 1.6;
        ['t0', 's1', 't1', 's0'].forEach(function (e) { var pts = []; for (var k2 = 0; k2 <= 160; k2++) { var uv = G.edgeUV(sf, e, k2 / 160), o = exactPoint(uv[0], uv[1]); pts.push([SX(o[0]), SY(o[1])]); } V.stroke(g, pts); g.stroke(); });
        g.restore();
      }
      // boundary of the current representation
      g.save(); g.strokeStyle = C.fg; g.lineWidth = 1.8;
      ['t0', 's1', 't1', 's0'].forEach(function (e) { V.stroke(g, curveUV(function (s) { var uv = G.edgeUV(sf, e, s); return [uv[0], uv[1], uv[0] >= U1 ? -1 : 1, uv[1] >= V1 ? -1 : 1]; }, 160, SX, SY)); g.stroke(); });
      g.restore();
      // support of the selected control point
      if (sel != null && !isFE() && !isMF()) {
        var i = Math.floor(sel / sf.nv), j = sel % sf.nv, a0 = sf.U[i], a1 = sf.U[i + sf.p + 1], b0 = sf.V[j], b1 = sf.V[j + sf.q + 1];
        var pts = curveUV(function (s) {
          var L = 4 * s, side = Math.min(3, Math.floor(L)), f = L - side;
          if (side === 0) return [a0 + (a1 - a0) * f, b0, 1, 1]; if (side === 1) return [a1, b0 + (b1 - b0) * f, -1, 1];
          if (side === 2) return [a1 - (a1 - a0) * f, b1, -1, -1]; return [a0, b1 - (b1 - b0) * f, 1, -1];
        }, 240, SX, SY);
        V.stroke(g, pts, true); g.fillStyle = U.rgba(C.accent, 0.13); g.fill();
        g.save(); g.setLineDash([5, 4]); g.strokeStyle = C.accent; g.lineWidth = 1.4; g.stroke(); g.restore();
      }
      // FE nodes, or meshfree nodes with the support of the selected node
      if (isMF()) drawNodes(g, SX, SY, fit.k);
      else if (isFE()) {
        var M = cur.mesh, r0 = M.nn > 500 ? 1.6 : 2.6;
        g.lineWidth = 1; g.strokeStyle = C.fg; g.fillStyle = C.surface;
        for (var n = 0; n < M.nn; n++) { g.beginPath(); g.arc(SX(M.X[n]), SY(M.Y[n]), r0, 0, Math.PI * 2); g.fill(); g.stroke(); }
      }
      // control net
      if (S.ov.net) drawNet(g, SX, SY);
      view = { SX: SX, SY: SY, IX: fit.IX, IY: fit.IY, H: H, W: W, bb: bb };
      var sb = q('[data-sub="1"]');
      sb.textContent = isMF() ? t(S.rep === 'mf' ? 'p1mf' : 'p1mfn') : isFE() ? U.fill(t('p1f'), { e: t(S.rep === 'fe1' ? 'eStraight' : 'eParab') }) : t('p1n');
      drawHover();
    }
    function badCol() { return C.dark ? '#F08A8A' : '#B3261E'; }
    function nodeName(k) { var J = cur.mesh.J; return Math.floor(k / J) + ',' + (k % J); }
    function idxParam(vals, a) { var i = Math.max(0, Math.min(vals.length - 2, Math.floor(a))); return vals[i] + (vals[i + 1] - vals[i]) * (a - i); }
    // outline of a parameter-space support (index circle clipped to its C⁰ segments) as (u, v) pairs
    function paramSupport(M, sp) {
      var i0 = Math.floor(nsel / M.J), j0 = nsel % M.J, out = [], su = sp.seg[0], sv = sp.seg[1];
      for (var k = 0; k <= 120; k++) {
        var th = 2 * Math.PI * k / 120, a = Math.max(su[0], Math.min(su[1], i0 + sp.d * Math.cos(th))), b = Math.max(sv[0], Math.min(sv[1], j0 + sp.d * Math.sin(th)));
        out.push([idxParam(M.us, a), idxParam(M.vs, b)]);
      }
      return out;
    }
    function drawNodes(g, SX, SY, scale) {
      var M = cur.mesh, sp = cur.sup, r0 = M.nn > 500 ? 1.8 : 2.8, inS = {}, acr = {}, k, o = new Float64Array(6);
      sp.inside.forEach(function (n) { inS[n] = 1; }); sp.across.forEach(function (n) { acr[n] = 1; });
      var x0 = SX(M.X[nsel]), y0 = SY(M.Y[nsel]);
      g.save();
      if (S.rep === 'mf') { g.beginPath(); g.arc(x0, y0, sp.d * scale, 0, Math.PI * 2); }
      else {
        var pts = paramSupport(M, sp).map(function (uv) { G.evalS(geo.surf, uv[0], uv[1], o, true, 1, 1); return [SX(o[0]), SY(o[1])]; });
        V.stroke(g, pts, true);
      }
      g.fillStyle = U.rgba(C.accent, 0.12); g.fill(); g.setLineDash([5, 4]); g.strokeStyle = C.accent; g.lineWidth = 1.5; g.stroke(); g.setLineDash([]);
      g.strokeStyle = badCol(); g.lineWidth = 1.4;
      sp.across.forEach(function (n) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(SX(M.X[n]), SY(M.Y[n])); g.stroke(); });
      g.lineWidth = 1;
      for (k = 0; k < M.nn; k++) {
        g.beginPath(); g.arc(SX(M.X[k]), SY(M.Y[k]), r0 + (inS[k] ? 0.6 : 0), 0, Math.PI * 2);
        g.fillStyle = acr[k] ? badCol() : inS[k] ? C.accent : C.surface; g.strokeStyle = acr[k] ? badCol() : C.fg; g.fill(); g.stroke();
      }
      g.beginPath(); g.arc(x0, y0, r0 + 3.5, 0, Math.PI * 2); g.fillStyle = C.accent; g.fill(); g.lineWidth = 2; g.strokeStyle = C.surface; g.stroke();
      g.restore();
    }
    function drawNet(g, SX, SY) {
      var sf = geo.surf, i, j, c, fe = isFE();
      g.save(); g.strokeStyle = U.rgba(C.gold, fe ? 0.55 : 0.95); g.lineWidth = 1.1; g.setLineDash([4, 3]);
      for (i = 0; i < sf.nu; i++) { g.beginPath(); for (j = 0; j < sf.nv; j++) { c = sf.P[i * sf.nv + j]; if (j) g.lineTo(SX(c[0]), SY(c[1])); else g.moveTo(SX(c[0]), SY(c[1])); } g.stroke(); }
      for (j = 0; j < sf.nv; j++) { g.beginPath(); for (i = 0; i < sf.nu; i++) { c = sf.P[i * sf.nv + j]; if (i) g.lineTo(SX(c[0]), SY(c[1])); else g.moveTo(SX(c[0]), SY(c[1])); } g.stroke(); }
      g.setLineDash([]);
      var big = sf.nu * sf.nv > 150 ? 3 : 4.5;
      g.font = '11px "IBM Plex Mono", ui-monospace, monospace'; g.textAlign = 'left'; g.textBaseline = 'bottom';
      for (var k = 0; k < sf.P.length; k++) {
        c = sf.P[k]; var x = SX(c[0]), y = SY(c[1]);
        g.beginPath(); g.rect(x - big, y - big, 2 * big, 2 * big);
        if (Math.abs(c[2] - 1) < 1e-9) { g.fillStyle = C.gold; g.fill(); } else { g.fillStyle = C.surface; g.fill(); g.lineWidth = 1.8; g.strokeStyle = C.gold; g.stroke(); }
        if (S.ov.wlab && Math.abs(c[2] - 1) > 1e-9) { g.fillStyle = C.fg; g.fillText(c[2].toFixed(3), x + 7, y - 4); }
      }
      if (sel != null) {
        c = sf.P[sel]; g.beginPath(); g.arc(SX(c[0]), SY(c[1]), big + 5, 0, Math.PI * 2); g.lineWidth = 2.2; g.strokeStyle = C.accent; g.stroke();
      }
      g.restore();
    }
    // hover overlay in both views
    function drawHover() {
      var dpr = window.devicePixelRatio || 1;
      [[ov1, view], [ovp, pview]].forEach(function (pair) {
        var cv = pair[0], vw = pair[1]; if (!vw) return;
        var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, vw.W, vw.H);
      });
      var rd = q('[data-read="1"]');
      if (!hoverUV || !view) { rd.textContent = isMF() && nsel != null ? nodeRead() : sel != null ? cpRead() : ''; return; }
      var u = hoverUV[0], v = hoverUV[1], o = new Float64Array(6), x, y, dj;
      if (isFE()) { var p = fePoint(u, v); x = p[0]; y = p[1]; dj = NaN; }
      else { G.evalS(geo.surf, u, v, o, rational(), 1, 1); x = o[0]; y = o[1]; dj = o[2] * o[5] - o[4] * o[3]; }
      var g1 = ov1.getContext('2d'); mark(g1, view.SX(x), view.SY(y));
      if (pview) { var g2 = ovp.getContext('2d'); mark(g2, pview.SX(u), pview.SY(v)); }
      rd.textContent = U.fill(t('readPt'), { u: u.toFixed(3), v: v.toFixed(3), x: fmt(x), y: fmt(y), j: isFinite(dj) ? fmt(dj) : '—' });
    }
    function nodeRead() { var M = cur.mesh, J = M.J; return U.fill(t('readNode'), { i: Math.floor(nsel / J), j: nsel % J, x: fmt(M.X[nsel]), y: fmt(M.Y[nsel]), n: cur.sup.inside.length }); }
    function cpRead() { var c = geo.surf.P[sel], i = Math.floor(sel / geo.surf.nv), j = sel % geo.surf.nv; return U.fill(t('readCp'), { ij: subs(i) + ',' + subs(j), x: fmt(c[0]), y: fmt(c[1]), w: fmt(c[2]) }); }
    function mark(g, x, y) {
      g.save(); g.strokeStyle = C.accent; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x + 9, y); g.moveTo(x, y - 9); g.lineTo(x, y + 9); g.stroke();
      g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fillStyle = C.accent; g.fill(); g.restore();
    }

    /* ── parameter space ──────────────────────────────────────── */
    function drawParam() {
      var dpr = window.devicePixelRatio || 1, W = cvp.parentNode.clientWidth; if (!W) return;
      var sf = geo.surf, M0 = 30, side = Math.min(W - 2 * M0, 340), H = side + 2 * M0 + 6, ox = (W - side) / 2;
      var U0 = sf.U[0], U1 = sf.U[sf.U.length - 1], V0 = sf.V[0], V1 = sf.V[sf.V.length - 1];
      var SX = function (u) { return ox + (u - U0) / (U1 - U0) * side; }, SY = function (v) { return M0 + (1 - (v - V0) / (V1 - V0)) * side; };
      setSize([cvp, ovp], W, H);
      var g = cvp.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      var X = function (c, k) { return SX(c.u[k]); }, Y = function (c, k) { return SY(c.v[k]); }, fv = fieldVals();
      if (fv) paintCells(g, fv, painter(fv), X, Y);
      else { g.fillStyle = U.rgba(C.accent, C.dark ? 0.16 : 0.08); g.fillRect(SX(U0), SY(V1), side, side); }
      if (S.ov.iso) {
        g.strokeStyle = U.rgba(C.fg, 0.16); g.lineWidth = 0.8; g.beginPath();
        for (var k = 1; k < NISO; k++) { var a = SX(U0 + (U1 - U0) * k / NISO), b = SY(V0 + (V1 - V0) * k / NISO); g.moveTo(a, SY(V0)); g.lineTo(a, SY(V1)); g.moveTo(SX(U0), b); g.lineTo(SX(U1), b); }
        g.stroke();
      }
      if (sel != null && !isFE()) {
        var i = Math.floor(sel / sf.nv), j = sel % sf.nv, a0 = SX(sf.U[i]), a1 = SX(sf.U[i + sf.p + 1]), b0 = SY(sf.V[j]), b1 = SY(sf.V[j + sf.q + 1]);
        g.fillStyle = U.rgba(C.accent, 0.13); g.fillRect(a0, b1, a1 - a0, b0 - b1);
        g.save(); g.setLineDash([5, 4]); g.strokeStyle = C.accent; g.lineWidth = 1.4; g.strokeRect(a0, b1, a1 - a0, b0 - b1); g.restore();
      }
      if (S.ov.knots) {
        g.save();
        if (isFE()) {
          var Mm = cur.mesh, od = Mm.order; g.strokeStyle = U.rgba(C.fg, 0.75); g.lineWidth = 1; g.beginPath();
          for (var e1 = 0; e1 <= Mm.ne[0]; e1++) { var xx = SX(Mm.us[e1 * od]); g.moveTo(xx, SY(V0)); g.lineTo(xx, SY(V1)); }
          for (var e2 = 0; e2 <= Mm.ne[1]; e2++) { var yy = SY(Mm.vs[e2 * od]); g.moveTo(SX(U0), yy); g.lineTo(SX(U1), yy); }
          g.stroke();
          g.fillStyle = C.surface; g.strokeStyle = C.fg;
          if (!isMF()) for (var a2 = 0; a2 < Mm.I; a2++) for (var b2 = 0; b2 < Mm.J; b2++) { g.beginPath(); g.arc(SX(Mm.us[a2]), SY(Mm.vs[b2]), 2.2, 0, Math.PI * 2); g.fill(); g.stroke(); }
        } else {
          g.setLineDash([7, 3, 2, 3]);
          G.knotInfo(sf.p, sf.U).forEach(function (ki) { g.strokeStyle = ki.cont <= 0 ? C.fg : U.rgba(C.fg, 0.6); g.lineWidth = ki.cont <= 0 ? 1.6 : 1; g.beginPath(); g.moveTo(SX(ki.v), SY(V0)); g.lineTo(SX(ki.v), SY(V1)); g.stroke(); });
          G.knotInfo(sf.q, sf.V).forEach(function (ki) { g.strokeStyle = ki.cont <= 0 ? C.fg : U.rgba(C.fg, 0.6); g.lineWidth = ki.cont <= 0 ? 1.6 : 1; g.beginPath(); g.moveTo(SX(U0), SY(ki.v)); g.lineTo(SX(U1), SY(ki.v)); g.stroke(); });
        }
        g.restore();
      }
      g.strokeStyle = C.fg; g.lineWidth = 1.4; g.strokeRect(SX(U0), SY(V1), side, side);
      // knot values on the axes (with multiplicity)
      g.fillStyle = C.fg2; g.font = '11px "IBM Plex Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'top';
      G.distinct(sf.U).forEach(function (u) { g.fillText(String(+u.toFixed(3)), SX(u), SY(V0) + 5); });
      g.textAlign = 'right'; g.textBaseline = 'middle';
      G.distinct(sf.V).forEach(function (v) { g.fillText(String(+v.toFixed(3)), SX(U0) - 5, SY(v)); });
      g.fillStyle = C.fg; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText('ξ →', SX(U1) - 24, SY(V0) + 22);
      g.save(); g.translate(SX(U0) - 22, SY(V1) + 18); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('η', 0, 0); g.restore();
      // Greville points
      var gu = G.greville(sf.p, sf.U), gv = G.greville(sf.q, sf.V);
      if (isMF()) {
        var Mn = cur.mesh, sp = cur.sup, inS = {}, acr = {};
        sp.inside.forEach(function (n) { inS[n] = 1; }); sp.across.forEach(function (n) { acr[n] = 1; });
        if (S.rep === 'mfn') {
          var pp = paramSupport(Mn, sp).map(function (uv) { return [SX(uv[0]), SY(uv[1])]; });
          V.stroke(g, pp, true); g.fillStyle = U.rgba(C.accent, 0.12); g.fill(); g.save(); g.setLineDash([5, 4]); g.strokeStyle = C.accent; g.lineWidth = 1.5; g.stroke(); g.restore();
        }
        g.lineWidth = 1;
        for (var a3 = 0; a3 < Mn.I; a3++) for (var b3 = 0; b3 < Mn.J; b3++) {
          var kk = a3 * Mn.J + b3; g.beginPath(); g.arc(SX(Mn.us[a3]), SY(Mn.vs[b3]), 2.6, 0, Math.PI * 2);
          g.fillStyle = acr[kk] ? badCol() : inS[kk] ? C.accent : C.surface; g.strokeStyle = acr[kk] ? badCol() : C.fg; g.fill(); g.stroke();
        }
        var sx0 = SX(Mn.us[Math.floor(nsel / Mn.J)]), sy0 = SY(Mn.vs[nsel % Mn.J]);
        g.beginPath(); g.arc(sx0, sy0, 6, 0, Math.PI * 2); g.fillStyle = C.accent; g.fill(); g.lineWidth = 2; g.strokeStyle = C.surface; g.stroke();
      }
      if (S.ov.grev && !isFE() && !isMF()) {
        for (var ii = 0; ii < sf.nu; ii++) for (var jj = 0; jj < sf.nv; jj++) {
          var c = sf.P[ii * sf.nv + jj], x = SX(gu[ii]), y = SY(gv[jj]);
          g.beginPath(); g.rect(x - 3.5, y - 3.5, 7, 7);
          if (Math.abs(c[2] - 1) < 1e-9) { g.fillStyle = C.gold; g.fill(); } else { g.fillStyle = C.surface; g.fill(); g.lineWidth = 1.6; g.strokeStyle = C.gold; g.stroke(); }
        }
      }
      if (sel != null && !isFE() && !isMF()) { var si = Math.floor(sel / sf.nv), sj = sel % sf.nv; g.beginPath(); g.arc(SX(gu[si]), SY(gv[sj]), 8, 0, Math.PI * 2); g.lineWidth = 2.2; g.strokeStyle = C.accent; g.stroke(); }
      pview = { SX: SX, SY: SY, W: W, H: H, IX: function (px) { return U0 + (px - ox) / side * (U1 - U0); }, IY: function (py) { return V0 + (1 - (py - M0) / side) * (V1 - V0); }, gu: gu, gv: gv };
      info();
    }
    function knotTxt(Uk) { return '{' + Uk.map(function (v) { return +v.toFixed(4); }).join(', ') + '}'; }
    function info() {
      var sf = geo.surf, rows = [], ws = {};
      sf.P.forEach(function (c) { ws[(+c[2].toFixed(4))] = 1; });
      var wl = Object.keys(ws).map(Number).sort(function (a, b) { return a - b; });
      var wtxt = wl.length > 6 ? fmt(wl[0]) + ' … ' + fmt(wl[wl.length - 1]) + ' (' + wl.length + ')' : wl.map(function (w) { return fmt(w); }).join(', ');
      rows.push([t('iKu'), knotTxt(sf.U)], [t('iKv'), knotTxt(sf.V)], [t('iDeg'), 'p = ' + sf.p + ' (ξ), q = ' + sf.q + ' (η)']);
      var ct = [];
      G.knotInfo(sf.p, sf.U).forEach(function (k) { ct.push(U.fill(t('iContV'), { d: 'ξ', v: +k.v.toFixed(4), m: k.mult, c: cont(k.cont) })); });
      G.knotInfo(sf.q, sf.V).forEach(function (k) { ct.push(U.fill(t('iContV'), { d: 'η', v: +k.v.toFixed(4), m: k.mult, c: cont(k.cont) })); });
      if (ct.length > 8) ct = ct.slice(0, 8).concat(['…']);
      rows.push([t('iCont'), ct.length ? ct.join('<br>') : t('iNone').replace('C^∞', 'C\u221E')]);
      rows.push([t('iNet'), U.fill(t('iNetV'), { a: sf.nu, b: sf.nv, n: sf.nu * sf.nv, w: wtxt })]);
      if (sel != null) {
        var c = sf.P[sel], i = Math.floor(sel / sf.nv), j = sel % sf.nv, gu = G.greville(sf.p, sf.U), gv = G.greville(sf.q, sf.V);
        var ns = (G.distinct(sf.U.slice(i, i + sf.p + 2)).length - 1) * (G.distinct(sf.V.slice(j, j + sf.q + 2)).length - 1);
        rows.push([t('iSel'), U.fill(t('iSelV'), { ij: subs(i) + ',' + subs(j), x: fmt(c[0]), y: fmt(c[1]), w: fmt(c[2]), gu: fmt(gu[i]), gv: fmt(gv[j]), u0: fmt(sf.U[i]), u1: fmt(sf.U[i + sf.p + 1]), v0: fmt(sf.V[j]), v1: fmt(sf.V[j + sf.q + 1]), ns: ns })]);
      }
      q('[data-info]').innerHTML = rows.map(function (r) { return '<dt>' + U.esc(r[0]) + '</dt><dd>' + (r[1].indexOf('<br>') >= 0 ? r[1].split('<br>').map(U.esc).join('<br>') : U.esc(r[1])) + '</dd>'; }).join('');
    }

    /* ── basis functions along one direction ──────────────────── */
    function drawBasis() {
      var sf = geo.surf, dir = S.dir, p = dir === 'u' ? sf.p : sf.q, Uk = dir === 'u' ? sf.U : sf.V, n = Uk.length - p - 1, lg = q('[data-lg="3"]'), sb = q('[data-sub="3"]');
      var a = Uk[0], b = Uk[Uk.length - 1], NS = 241, xs = [], lines = [], items = [], k, i;
      for (k = 0; k < NS; k++) xs.push(a + (b - a) * k / (NS - 1));
      var series = [];
      if (isMF()) { drawMls(); return; }
      if (isFE()) {
        var M = cur.mesh, vals = dir === 'u' ? M.us : M.vs, od = M.order, nn = vals.length, LA = new Float64Array(3), LD = new Float64Array(3), Y = [];
        for (i = 0; i < nn; i++) Y.push(new Array(NS).fill(NaN));
        xs.forEach(function (x, kk) {
          var ne = (nn - 1) / od, e;
          for (e = 0; e < ne; e++) if (x <= vals[(e + 1) * od] + 1e-14 || e === ne - 1) break;
          var x0 = vals[e * od], x1 = vals[(e + 1) * od], s = -1 + 2 * (x - x0) / (x1 - x0);
          G.lag1(od, s, LA, LD); for (var aa = 0; aa <= od; aa++) Y[e * od + aa][kk] = LA[aa];
        });
        Y.forEach(function (y) { lines.push({ x: xs, y: y, stroke: U.rgba(C.accent, 0.75), width: 1.4 }); });
        series = { Y: Y };
        sb.textContent = t('p3f'); lg.innerHTML = '';
        P3 = U.plot(cv3, { xr: [a, b], yr: [-0.25, 1.1], xlabel: dir === 'u' ? 'ξ' : 'η', ml: 44, lines: lines, hlines: [{ y: 0, stroke: C.fg2, width: 1 }], ticks: G.distinct(Uk).map(function (x) { return { x: x, stroke: C.fg, width: 2, len: 9 }; }) }, C);
        cur.basisPlot = { fe: true, xs: xs, Y: Y, dir: dir };
        return;
      }
      // the row of control points through the selected one (or the first row)
      var ii0 = sel != null ? Math.floor(sel / sf.nv) : 0, jj0 = sel != null ? sel % sf.nv : 0, w = [];
      for (i = 0; i < n; i++) w.push(rational() ? (dir === 'u' ? sf.P[i * sf.nv + jj0][2] : sf.P[ii0 * sf.nv + i][2]) : 1);
      var selI = sel != null ? (dir === 'u' ? ii0 : jj0) : -1, N = [], R = [];
      for (i = 0; i < n; i++) { N.push(new Array(NS)); R.push(new Array(NS)); }
      xs.forEach(function (x, kk) {
        var nb = G.basis1(p, Uk, x, kk === NS - 1 ? -1 : 1), W = 0;
        for (i = 0; i < n; i++) W += nb[i] * w[i];
        for (i = 0; i < n; i++) { N[i][kk] = nb[i]; R[i][kk] = nb[i] * w[i] / W; }
      });
      var allOne = w.every(function (x) { return Math.abs(x - 1) < 1e-12; }), cols = U.series(C);
      for (i = 0; i < n; i++) if (i !== selI) {
        lines.push({ x: xs, y: N[i], stroke: U.rgba(C.fg2, 0.55), width: 1, dash: [4, 3] });
        if (!allOne) lines.push({ x: xs, y: R[i], stroke: U.rgba(C.accent, 0.45), width: 1.3 });
      }
      if (selI >= 0) {
        lines.push({ x: xs, y: N[selI], stroke: C.fg, width: 2, dash: [5, 3] });
        lines.push({ x: xs, y: R[selI], stroke: C.accent, width: 2.6 });
      }
      var gr = G.greville(p, Uk), pts = gr.map(function (x, gi) { return { x: x, y: -0.06, r: gi === selI ? 4.5 : 3, shape: 'square', fill: Math.abs(w[gi] - 1) < 1e-9 ? C.gold : C.surface, stroke: C.gold, lw: 1.4 }; });
      P3 = U.plot(cv3, { xr: [a, b], yr: [-0.12, 1.08], xlabel: dir === 'u' ? 'ξ' : 'η', ml: 44, lines: lines, points: pts,
        ticks: G.distinct(Uk).map(function (x) { return { x: x, stroke: C.fg, width: 2, len: 9 }; }) }, C);
      var rowTxt = sel != null ? (dir === 'u' ? 'j = ' + jj0 : 'i = ' + ii0) : (dir === 'u' ? 'j = 0' : 'i = 0');
      sb.textContent = U.fill(t('p3s'), { row: rowTxt }) + (allOne ? ' ' + t('p3b') : '');
      items.push({ t: 'Nᵢ,' + subsP(p), c: C.fg2, type: 'dash' });
      if (!allOne) items.push({ t: 'Rᵢ', c: C.accent });
      if (selI >= 0) items.push({ t: (dir === 'u' ? 'i = ' : 'j = ') + selI, c: C.accent });
      items.push({ t: 'Greville', c: C.gold, type: 'marker', shape: 'square' });
      lg.innerHTML = U.legendHtml(items);
      cur.basisPlot = { fe: false, xs: xs, N: N, R: R, selI: selI, dir: dir, cols: cols };
    }
    function drawMls() {
      var M = cur.mesh, dir = S.dir, n = dir === 'u' ? M.I : M.J, vals = dir === 'u' ? M.us : M.vs, lg = q('[data-lg="3"]'), sb = q('[data-sub="3"]');
      var c0 = S.rep === 'mfn' ? G.c0Index(M, geo.surf, dir) : [], selI = dir === 'u' ? Math.floor(nsel / M.J) : nsel % M.J, NS = 40 * (n - 1) + 1, xs = [], Y = [], k, i;
      for (i = 0; i < n; i++) Y.push(new Array(NS));
      for (k = 0; k < NS; k++) {
        var a = (n - 1) * k / (NS - 1), ae = Math.min(n - 1, a + 1e-9), f = G.mlsLine(n, S.alpha, ae, c0);
        xs.push(idxParam(vals, a)); for (i = 0; i < n; i++) Y[i][k] = isFinite(f[i]) && (f[i] !== 0 || Math.abs(i - a) < S.alpha) ? f[i] : NaN;
      }
      var lines = [];
      for (i = 0; i < n; i++) if (i !== selI) lines.push({ x: xs, y: Y[i], stroke: U.rgba(C.accent, 0.4), width: 1.2 });
      lines.push({ x: xs, y: Y[selI], stroke: C.accent, width: 2.6 });
      // an interior node away from the ends and off any C⁰ line, as close to the middle as possible
      var mid = Math.floor((n - 1) / 2);
      for (var off = 0; off < n; off++) { var cand = [mid - off, mid + off].filter(function (x) { return x > 0 && x < n - 1 && c0.indexOf(x) < 0; }); if (cand.length) { mid = cand[0]; break; } }
      var own = G.mlsLine(n, S.alpha, mid + 1e-9, c0)[mid];
      var pts = vals.map(function (x, i2) { return { x: x, y: -0.12, r: i2 === selI ? 4.5 : 3, fill: i2 === selI ? C.accent : C.surface, stroke: C.fg, lw: 1.2 }; });
      P3 = U.plot(cv3, { xr: [vals[0], vals[n - 1]], yr: [-0.2, 1.1], xlabel: dir === 'u' ? 'ξ' : 'η', ml: 44, lines: lines, points: pts,
        hlines: [{ y: 1, stroke: U.rgba(C.fg2, 0.6), width: 1, dash: [3, 3] }], ticks: G.distinct(dir === 'u' ? geo.surf.U : geo.surf.V).map(function (x) { return { x: x, stroke: C.fg, width: 2, len: 9 }; }) }, C);
      sb.textContent = U.fill(t('p3mf'), { v: isFinite(own) ? own.toFixed(3) : '—' });
      lg.innerHTML = U.legendHtml([{ t: 'φᵢ (MLS)', c: C.accent }, { t: (dir === 'u' ? 'i = ' : 'j = ') + selI, c: C.accent }]);
      cur.basisPlot = { mls: true, xs: xs, Y: Y, dir: dir, selI: selI };
    }
    function subsP(p) { return ['₀', '₁', '₂', '₃', '₄', '₅', '₆'][p] || p; }
    cv3.addEventListener('mousemove', function (ev) {
      var bpl = cur && cur.basisPlot; if (!P3 || !bpl) return;
      var r = cv3.getBoundingClientRect(), x = P3.invX(ev.clientX - r.left), xs = bpl.xs, k = 0, bd = Infinity;
      for (var i = 0; i < xs.length; i++) { var d = Math.abs(xs[i] - x); if (d < bd) { bd = d; k = i; } }
      var dn = bpl.dir === 'u' ? 'ξ' : 'η', rd = q('[data-read="3"]');
      if (bpl.mls) { var sm2 = 0; bpl.Y.forEach(function (y) { if (isFinite(y[k])) sm2 += y[k]; }); rd.textContent = U.fill(t('readMls'), { d: dn, u: xs[k].toFixed(3), i: subs(bpl.selI), f: isFinite(bpl.Y[bpl.selI][k]) ? bpl.Y[bpl.selI][k].toFixed(4) : '0', s: sm2.toFixed(6) }); return; }
      if (bpl.fe) { var s = 0; bpl.Y.forEach(function (y) { s += y[k]; }); rd.textContent = U.fill(t('readLag'), { d: dn, u: xs[k].toFixed(3), s: s.toFixed(6) }); return; }
      var sm = 0; bpl.R.forEach(function (y) { sm += y[k]; });
      var si = bpl.selI >= 0 ? bpl.selI : 0;
      rd.textContent = U.fill(t('readBasis'), { d: dn, u: xs[k].toFixed(3), i: subs(si), n: bpl.N[si][k].toFixed(4), r: bpl.R[si][k].toFixed(4), s: sm.toFixed(6) });
    });
    cv3.addEventListener('mouseleave', function () { q('[data-read="3"]').textContent = ''; });

    /* ── pointer interaction ──────────────────────────────────── */
    function hitCP(px, py, touch) {
      if (!view || !S.ov.net) return -1;
      var sf = geo.surf, best = -1, bd = touch ? 22 * 22 : 14 * 14;
      for (var k = 0; k < sf.P.length; k++) { var dx = view.SX(sf.P[k][0]) - px, dy = view.SY(sf.P[k][1]) - py, d = dx * dx + dy * dy; if (d <= bd) { bd = d; best = k; } }
      return best;
    }
    function nearestUV(px, py) {     // nearest sample of the physical view (inverse of the map by search)
      if (!cur || !view) return null;
      var best = null, bd = 18 * 18;
      cur.cells.forEach(function (c) { for (var k = 0; k < c.x.length; k++) { var dx = view.SX(c.x[k]) - px, dy = view.SY(c.y[k]) - py, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = [c.u[k], c.v[k]]; } } });
      return best;
    }
    function pos(ev, el) { var r = el.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; }
    ov1.addEventListener('pointerdown', function (ev) {
      var p = pos(ev, ov1), touch = ev.pointerType === 'touch', k = hitCP(p[0], p[1], touch);
      if (isMF() && cur && cur.mesh) {
        var M = cur.mesh, bn = -1, bd = touch ? 20 * 20 : 12 * 12;
        for (var n = 0; n < M.nn; n++) { var dx = view.SX(M.X[n]) - p[0], dy = view.SY(M.Y[n]) - p[1], d = dx * dx + dy * dy; if (d <= bd) { bd = d; bn = n; } }
        var dcp = k >= 0 ? Math.pow(view.SX(geo.surf.P[k][0]) - p[0], 2) + Math.pow(view.SY(geo.surf.P[k][1]) - p[1], 2) : Infinity;
        if (bn >= 0 && bd < dcp) { nsel = bn; update(); return; }
      }
      if (k < 0) { if (sel != null) { sel = null; editTok = null; update(); } return; }
      sel = k; editTok = null; msg = null;
      drag = { k: k, before: snap(), moved: false, id: ev.pointerId };
      lockFit = view.bb.slice();
      try { ov1.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      ev.preventDefault();
      update();
    });
    ov1.addEventListener('pointermove', function (ev) {
      var p = pos(ev, ov1);
      if (drag) {
        var c = geo.surf.P[drag.k], x = view.IX(p[0]), y = view.IY(p[1]);
        if (!drag.moved) { undoS.push(drag.before); if (undoS.length > 60) undoS.shift(); redoS = []; drag.moved = true; }
        c[0] = x; c[1] = y; geo.edited = true; hoverUV = null;
        update(true);
        return;
      }
      ov1.style.cursor = hitCP(p[0], p[1]) >= 0 ? 'grab' : 'crosshair';
      hoverUV = nearestUV(p[0], p[1]); drawHover();
    });
    function endDrag() { if (!drag) return; drag = null; lockFit = null; update(); }
    ov1.addEventListener('pointerup', endDrag); ov1.addEventListener('pointercancel', endDrag);
    ov1.addEventListener('mouseleave', function () { if (!drag) { hoverUV = null; drawHover(); } });
    ovp.addEventListener('pointermove', function (ev) {
      if (!pview) return; var p = pos(ev, ovp), u = pview.IX(p[0]), v = pview.IY(p[1]), sf = geo.surf;
      if (u < sf.U[0] || u > sf.U[sf.U.length - 1] || v < sf.V[0] || v > sf.V[sf.V.length - 1]) { hoverUV = null; drawHover(); return; }
      hoverUV = [u, v]; drawHover();
    });
    ovp.addEventListener('mouseleave', function () { hoverUV = null; drawHover(); });
    ovp.addEventListener('click', function (ev) {
      if (!pview) return; var p = pos(ev, ovp), sf = geo.surf, best = -1, bd = 14 * 14;
      if (isMF()) {
        var M = cur.mesh;
        for (var a = 0; a < M.I; a++) for (var b = 0; b < M.J; b++) { var ex = pview.SX(M.us[a]) - p[0], ey = pview.SY(M.vs[b]) - p[1], dd = ex * ex + ey * ey; if (dd <= bd) { bd = dd; best = a * M.J + b; } }
        if (best >= 0) { nsel = best; update(); }
        return;
      }
      if (isFE()) return;
      for (var i = 0; i < sf.nu; i++) for (var j = 0; j < sf.nv; j++) { var dx = pview.SX(pview.gu[i]) - p[0], dy = pview.SY(pview.gv[j]) - p[1], d = dx * dx + dy * dy; if (d <= bd) { bd = d; best = i * sf.nv + j; } }
      if (best >= 0) { sel = best; editTok = null; update(); }
    });

    /* ── refinement and edits ─────────────────────────────────── */
    function refine(fn) {
      var before = snap(), r;
      try { r = fn(geo.surf); } catch (e) { msg = String(e.message || e); update(); return; }
      if (!r) return;
      if (r.error) { msg = r.msg; msgOk = null; update(); return; }
      var sf2 = r.surf || r;
      undoS.push(before); if (undoS.length > 60) undoS.shift(); redoS = [];
      // keep the selection on the control point nearest the old one
      if (sel != null) { var old = geo.surf.P[sel], bd = Infinity, bk = null; sf2.P.forEach(function (c, k) { var d = Math.hypot(c[0] - old[0], c[1] - old[1]); if (d < bd) { bd = d; bk = k; } }); sel = bk; }
      geo.surf = sf2; if (r.edited) geo.edited = true; editTok = null; msg = r.warn || null; msgOk = r.ok || null; update();
    }
    function limitMsg(sf, dir, deg) {
      var n = dir === 'u' ? sf.nu : sf.nv, Uk = dir === 'u' ? sf.U : sf.V;
      if (deg && (dir === 'u' ? sf.p : sf.q) >= MAXDEG) return U.fill(t('eDeg'), { n: MAXDEG });
      if (n + G.distinct(Uk).length - 1 > MAXN) return U.fill(t('eBig'), { n: MAXN });
      return null;
    }
    function act(a) {
      msg = null; msgOk = null;
      if (a === 'hU' || a === 'hV' || a === 'pU' || a === 'pV') {
        var dir = a.charAt(1) === 'U' ? 'u' : 'v', isP = a.charAt(0) === 'p', lm = limitMsg(geo.surf, dir, isP);
        if (lm) { msg = lm; update(); return; }
        refine(function (sf) { return isP ? G.pElevate(sf, dir) : G.hRefine(sf, dir); });
      } else if (a === 'ins') {
        var sf = geo.surf, Uk = S.insDir === 'u' ? sf.U : sf.V, val = +q('[data-in="insVal"]').value;
        if ((S.insDir === 'u' ? sf.nu : sf.nv) >= MAXN) { msg = U.fill(t('eBig'), { n: MAXN }); update(); return; }
        refine(function (s0) {
          var r = G.insertKnot(s0, S.insDir, val);
          if (r.error === 'range') return { error: 1, msg: U.fill(t('eRange'), { a: Uk[0], b: Uk[Uk.length - 1] }) };
          if (r.error === 'mult') return { error: 1, msg: U.fill(t('eMult'), { m: r.mult }) };
          return r.surf;
        });
      } else if (a === 'del') {
        var dv0 = +q('[data-in="insVal"]').value, dn = S.insDir === 'u' ? 'ξ' : 'η';
        refine(function (s0) {
          var r = G.removeKnot(s0, S.insDir, dv0);
          if (r.error) return { error: 1, msg: U.fill(t('k_' + r.error), { d: dn, v: fmt(dv0), w: dn }) };
          var f = { d: dn, v: fmt(r.v), e: U.sci(r.dev.abs), r: pctRel(r.dev.rel) };
          return r.dev.exact ? { surf: r.surf, ok: U.fill(t('okDel'), f) } : { surf: r.surf, warn: U.fill(t('wDel'), f), edited: true };
        });
      } else if (a === 'knots') applyKnots();
      else if (a === 'imp') q('[data-file]').click();
      else if (a === 'exp') { var nm = fileName(); var txt = G.toText(geo.surf, { name: shapeName(), source: 'exported from rz-tools v' + (RZT.version || '') + ', 2D NURBS-based Geometry Explorer · people.utm.my/arazin', extra: exportExtra() }); download(nm, txt); showText(txt); msgOk = U.fill(t('okExp'), { f: nm }); update(); }
      else if (a === 'tpl') { var tx = template(); download('rznurbs-template.txt', tx); showText(tx); msgOk = U.fill(t('okTpl'), { f: 'rznurbs-template.txt' }); update(); }
      else if (a === 'load') importText(q('[data-ta]').value);
      else if (a === 'undo' && undoS.length) { redoS.push(snap()); restore(undoS.pop()); clearKnotEdits(); update(); }
      else if (a === 'redo' && redoS.length) { undoS.push(snap()); restore(redoS.pop()); clearKnotEdits(); update(); }
      else if (a === 'w1' && sel != null) { push(); geo.surf.P[sel][2] = 1; geo.edited = true; editTok = null; update(); }
      else if (a === 'reset') { S = clone(DEFAULTS); load(S.shape); update(); }
    }
    function pctRel(r) { return r < 1e-4 ? U.sci(r * 100) + '%' : (r * 100).toFixed(r < 0.01 ? 3 : 2) + '%'; }
    function parseKnots(str) { return String(str).replace(/[{}\[\]()]/g, ' ').split(/[\s,;]+/).filter(function (x) { return x.length; }).map(Number); }
    function applyKnots() {
      var jobs = [['u', 'kU', 'ξ'], ['v', 'kV', 'η']], out = { ok: [], warn: [] }, err = null, cur0 = geo.surf;
      var res = cur0;
      jobs.forEach(function (jb) {
        if (err) return;
        var el = q('[data-in="' + jb[1] + '"]'), U2 = parseKnots(el.value), Uo = jb[0] === 'u' ? res.U : res.V;
        if (U2.length === Uo.length && U2.every(function (x, k) { return Math.abs(x - Uo[k]) < 1e-12; })) return;
        var p = jb[0] === 'u' ? res.p : res.q;
        if (U2.length - p - 1 > MAXN + 20) { err = U.fill(t('k_big'), { w: jb[2], n: MAXN + 20 }); return; }
        var r = G.setKnots(res, jb[0], U2);
        if (r.error) { if (r.error !== 'same') err = U.fill(t('k_' + r.error), { w: jb[2], need: r.need, v: r.v, m: r.m, p: r.p, a: r.a, b: r.b }); return; }
        var f = { d: jb[2], e: U.sci(r.dev.abs), r: pctRel(r.dev.rel), n: r.surf.nu * r.surf.nv };
        if (r.mode === 'insert') out.ok.push(U.fill(t('okIns'), f));
        else if (r.mode === 'move') out.warn.push(U.fill(t('wMove'), f));
        else if (r.dev.exact) out.ok.push(U.fill(t('okProj'), f));
        else out.warn.push(U.fill(t('wProj'), f));
        res = r.surf;
      });
      ['kU', 'kV'].forEach(function (k) { q('[data-in="' + k + '"]').removeAttribute('data-dirty'); });
      if (err) { msg = err; msgOk = null; update(); return; }
      if (res === cur0) { update(); return; }
      refine(function () { return { surf: res, ok: out.ok.join(' ') || null, warn: out.warn.join(' ') || null, edited: out.warn.length > 0 }; });
    }
    function clearKnotEdits() { qa('.rzt-knot').forEach(function (el) { el.removeAttribute('data-dirty'); }); }
    function shapeName() { return S.shape === 'import' && imported ? imported.name || 'patch' : U.plain(t('s_' + S.shape)); }
    function fileName() { return 'rznurbs-' + (S.shape === 'import' ? 'imported' : S.shape) + '.txt'; }
    function exportExtra() {
      var sf = geo.surf, a = G.area(sf, true), su = G.distinct(sf.U).length - 1, sv = G.distinct(sf.V).length - 1;
      return ['area ' + (+Math.abs(a).toPrecision(12)) + ' · ' + su + ' × ' + sv + ' knot spans · ' + (geo.edited ? 'edited in the tool' : 'as in the library')];
    }
    function template() {
      return G.toText(G.shape('annMin').surf, { name: 'My patch (example: quarter annulus, ri = 0.3, ro = 0.6)', source: 'TEMPLATE. Replace the values with your own patch and keep the keywords. Indices start at 0.',
        extra: ['Notes:', '  DEGREE p q: p along xi (index i), q along eta (index j); 1 to 6.',
          '  Knot vectors must be open: the first and last values repeated p + 1 times. Inside, a value may repeat at most p times.',
          '  n_xi = (number of KNOTS_XI) - p - 1 and n_eta = (number of KNOTS_ETA) - q - 1 must match CONTROL_POINTS.',
          '  Rows "i j x y w" may come in any order. Rows "x y w" (or "x y" with w = 1) are read in order with i running fastest,',
          '  as in Piegl and Tiller, so the example above could also be written: 0.3 0 1 / 0.6 0 1 / 0.3 0.3 0.7071 / 0.6 0.6 0.7071 / ...',
          '  Up to 60 control points per direction. Keywords KNOTS_U, KNOTS_V and CP are accepted as aliases.'] });
    }
    function download(name, txt) {
      try {
        var blob = new Blob([txt], { type: 'text/plain;charset=utf-8' }), url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
      } catch (e) { /* the text is also shown in the paste box */ }
    }
    function showText(txt) { var ta = q('[data-ta]'); ta.value = txt; q('.rzt-paste').open = true; }
    function importText(txt) {
      var r = G.parseText(txt, { maxN: 60, maxDeg: 6 });
      msgOk = null;
      if (r.error) { msg = U.fill(t('impFail'), { m: U.fill(t('e_' + r.error) !== 'e_' + r.error ? t('e_' + r.error) : t('k_' + r.error), { line: r.line, max: r.max, key: r.key, i: r.i, j: r.j, what: r.what, dir: r.dir, k: r.k, p: r.p, n: r.n, need: r.need, v: r.v, m: r.m, w: r.dir }) }); update(); return; }
      imported = { surf: r.surf, name: r.name || 'patch' };
      S.shape = 'import'; load('import'); S.field = S.field === 'basis' ? 'none' : S.field;
      msgOk = U.fill(t('okImp'), { n: imported.name, a: r.surf.nu, b: r.surf.nv, p: r.surf.p, q: r.surf.q });
      update();
    }
    q('[data-file]').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var txt = String(rd.result);
        if (!/^\s*NAME\s/im.test(txt)) txt = 'NAME ' + f.name.replace(/\.[^.]*$/, '') + '\n' + txt;     // the file name, if the file has no NAME
        importText(txt); e.target.value = '';
      };
      rd.readAsText(f);
    });
    function setCP(k, comp, v) {
      if (sel == null || !isFinite(v)) return;
      if (comp === 2 && !(v > 0)) { msg = t('eW'); update(); return; }
      push(); geo.surf.P[sel][comp] = v; geo.edited = true; msg = null; update();
    }

    /* ── redraw / update ──────────────────────────────────────── */
    var pending = false, light = false;
    function redraw() { compute(); sync(); setMetrics(); drawPhys(); drawParam(); drawBasis(); }
    function update(fast) {
      light = light || !!fast;
      if (pending) return; pending = true;
      requestAnimationFrame(function () { pending = false; light = false; redraw(); });
    }
    root.addEventListener('input', function (e) {
      var k = e.target.getAttribute('data-in'); if (!k || e.target.tagName === 'SELECT') return;
      if (k === 'm') { S.m = +e.target.value; update(); }
      else if (k === 'mn') { S.mn = +e.target.value; update(); }
      else if (k === 'alpha') { S.alpha = +e.target.value; update(); }
      else if (k === 'insVal') S.insVal = +e.target.value;
      else if (k === 'wlog' && sel != null) { push('w' + sel); geo.surf.P[sel][2] = Math.pow(10, +e.target.value); geo.edited = true; msg = null; update(true); }
    });
    root.addEventListener('keydown', function (e) {
      var k = e.target.getAttribute && e.target.getAttribute('data-in');
      if ((k === 'kU' || k === 'kV') && e.key === 'Enter') { e.preventDefault(); act('knots'); }
    });
    root.addEventListener('change', function (e) {
      var k = e.target.getAttribute('data-in'); if (!k) return;
      if (k === 'kU' || k === 'kV') { e.target.setAttribute('data-dirty', '1'); return; }
      var v = e.target.value;
      if (k === 'shape') { S.shape = v; load(v); S.field = S.field === 'basis' ? 'none' : S.field; update(); }
      else if (k === 'rep') { S.rep = v; if (isFE() && S.field === 'basis') S.field = 'none'; update(); }
      else if (k === 'field') { S.field = v; update(); }
      else if (k === 'x') setCP(sel, 0, +v);
      else if (k === 'y') setCP(sel, 1, +v);
      else if (k === 'w') setCP(sel, 2, +v);
      else if (k === 'insVal') S.insVal = +v;
      else if (k === 'wlog') editTok = null;
    });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !root.contains(b)) return;
      var sg = b.parentNode.getAttribute('data-seg');
      if (sg) { S[sg] = b.getAttribute('data-v'); update(); return; }
      var ov = b.getAttribute('data-ov');
      if (ov && b.tagName === 'BUTTON') { S.ov[ov] = !S.ov[ov]; update(); return; }
      var a = b.getAttribute('data-act'); if (a) act(a);
    });

    if ('ResizeObserver' in window) new ResizeObserver(function () { var w = root.clientWidth; if (w !== lastW) { lastW = w; update(); } }).observe(root);
    else window.addEventListener('resize', function () { update(); });
    function themeChanged() { C = U.readColors(root); update(); }
    var mo = new MutationObserver(function (list) { list.forEach(function (m) { if (m.attributeName === 'data-rzlang') applyLang(); else themeChanged(); }); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    if (document.body) mo.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-rzlang', 'data-theme'] });
    if (window.matchMedia) { var mq = window.matchMedia('(prefers-color-scheme: dark)'); (mq.addEventListener ? mq.addEventListener('change', themeChanged) : mq.addListener(themeChanged)); }

    load(S.shape); applyLang();
  });
})();
