/* ═══════════════════════════════════════════════════════════════
   2D Formulation and Discretization Explorer — UI
   © 2026 Universiti Teknologi Malaysia - All Rights Reserved. Not covered by any open-source licence.
   Authors: A. R. Zainal Abidin (UTM), A. Y. Mohd Yassin (Heriot-Watt University Malaysia), H. Hirol (UTM),
   M. H. Mokhtaram and M. A. A. Mohd Noor (Universiti Selangor), N. Rasin (MILA University).
   Registered as RZTools tool 'form2d'; mount with <div data-rz-tool="form2d"></div>
   Choose the PDE, the integral form, the geometry representation and the field
   interpolation; follow the derivation to the matrix system, with the geometry,
   the integration points, one cell's contribution and the sparsity pattern drawn.
   Mathematics is typeset by KaTeX, loaded from jsDelivr when the tool mounts.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var F = window.RZFORM, G = window.RZGEO, NB = window.RZNURBS, V = NB.view, RZT = window.RZTools, U = RZT.util, fmt = U.fmt;
  var KATEX = { v: '0.16.11', js: 'sha384-7zkQWkzuo3B5mTepMUcHkMB5jZaolc2xDwL6VFqjFALcbeS9Ggm/Yr2r3Dy4lfFg', css: 'sha384-nB0miv6/jRmo5UMMR1wu3Gz6NLsoTkbqJghGIsx//Rlm+ZU03BU6SQNC66uf4l5+' };
  var SUBD = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
  function subs(n) { return String(n).split('').map(function (d) { return SUBD[+d]; }).join(''); }

  /* ── KaTeX, loaded once per page ──────────────────────────────── */
  var katexState = { p: null, ok: false, failed: false };
  function loadKatex() {
    if (katexState.p) return katexState.p;
    if (window.katex) { katexState.ok = true; return (katexState.p = Promise.resolve(true)); }
    katexState.p = new Promise(function (res) {
      try {
        var base = 'https://cdn.jsdelivr.net/npm/katex@' + KATEX.v + '/dist/';
        if (!document.getElementById('rzt-katex-css')) {
          var l;
          if (RZT._katexCss) { l = document.createElement('style'); l.textContent = RZT._katexCss; }
          else { l = document.createElement('link'); l.rel = 'stylesheet'; l.href = base + 'katex.min.css'; l.integrity = KATEX.css; l.crossOrigin = 'anonymous'; }
          l.id = 'rzt-katex-css'; document.head.appendChild(l);
        }
        var s = document.createElement('script'); s.src = base + 'katex.min.js'; s.integrity = KATEX.js; s.crossOrigin = 'anonymous'; s.async = true;
        s.onload = function () { katexState.ok = !!window.katex; res(katexState.ok); };
        s.onerror = function () { katexState.failed = true; res(false); };
        document.head.appendChild(s);
      } catch (e) { katexState.failed = true; res(false); }
    });
    return katexState.p;
  }
  function tex(src, display) {
    if (window.katex) { try { return window.katex.renderToString(src, { displayMode: !!display, throwOnError: false, strict: 'ignore', output: 'html' }); } catch (e) { /* fall through */ } }
    return '<code class="rzt-texraw">' + U.esc(src) + '</code>';
  }
  // Gauss point marker: a cross, as in the textbooks (dots are kept for nodes)
  function cross(g, x, y, r) { g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x - r, y + r); g.lineTo(x + r, y - r); }
  // a set of crosses: halo in the surface colour first (contrast over fills), then the mark
  function crosses(g, pts, r, col, lw, halo) {
    if (!pts.length) return;
    if (halo) { g.beginPath(); pts.forEach(function (p) { cross(g, p[0], p[1], r); }); g.strokeStyle = halo; g.lineWidth = lw + 2; g.lineCap = 'round'; g.stroke(); }
    g.beginPath(); pts.forEach(function (p) { cross(g, p[0], p[1], r); }); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.stroke();
  }
  function fillKeep(s, o) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); }
  function para(s) { return U.esc(s).replace(/\\\((.+?)\\\)/g, function (_, m) { return tex(m.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'), false); }); }

  var T = {
    en: {
      gProb: 'Problem', pde: 'PDE', pde_heat: 'Heat conduction (scalar T)', pde_stress: 'Plane stress (vector u)', form: 'Integral form', form_galerkin: 'Galerkin weak form', form_div: 'Divergence theorem (cells)',
      gGeo: 'Geometry', shape: 'Shape', geom: 'Geometry representation', geom_nurbs: 'NURBS patch (exact)', geom_fe: 'Finite element mesh', geom_mf: 'Meshfree map (MLS / RBF)',
      gBasis: 'Meshfree map basis', gb_mls: 'MLS', gb_rbf: 'RBF', gOrd: 'Order of the map', go_0: 'Optimum', go_1: 'Linear', go_2: 'Quadratic', gMfInfo: 'Map: {b}, {o}{a} · boundary error {e}', gAuto: ' (optimum)',
      gOrder: 'Mesh elements', fOrder: 'Field elements', o1: 'Q4 linear', o2: 'Q9 quadratic', level: 'Refinement level', levHint: 'h-level: 2^level cells per knot span; the nodes of all representations coincide.',
      gField: 'Field interpolation', field: 'Shape functions', field_nurbs: 'NURBS / B-spline basis', field_fe: 'Lagrange finite elements', field_mf: 'Meshfree (MLS / RPIM)',
      mfKind: 'Meshfree basis', mf_mls: 'MLS', mf_rpim: 'RPIM', space: 'Built in', sp_param: 'parameter space (ξ, η)', sp_phys: 'physical space (x, y)', alpha: 'Support radius α (× spacing)',
      gBc: 'Boundary conditions', e_s0: 'ξ = 0', e_s1: 'ξ = 1', e_t0: 'η = 0', e_t1: 'η = 1', bc_ess: 'Essential', bc_nat: 'Load', bc_zero: 'Zero', source: 'Body source / force', srcOn: 'on', srcOff: 'off',
      gInt: 'Integration and essential BC', ng: 'Gauss points per direction', ebc: 'Essential BC method', ebc_direct: 'Condensation (partition)', ebc_penalty: 'Penalty', ebc_nitsche: 'Nitsche', ebc_lagrange: 'Lagrange multipliers',
      cellMode: 'Integration cells', cm_node: 'Around the nodes', cm_grid: 'Regular grid', cmHint: 'One cell per unknown. Around the nodes: dual cells, as a vertex-centred finite volume. Regular grid: cells placed independently of the nodes, as in NDM.',
      gamma: 'Cell size factor γ', gammaHint: 'γ < 1: gaps between cells; γ > 1: overlapping cells (NDM option). Parameter-space fields only.',
      gView: 'View', color: 'Colour', c_none: 'Plain', c_phi: 'Shape function N_J of the selected node', c_jac: 'Jacobian determinant det J',
      show: 'Show', oNodes: 'Nodes', oCells: 'Cells', oGauss: 'Gauss points', oSupport: 'Support', oBc: 'BC', oNet: 'Control net / mesh',
      docT: 'Download the derivation of this choice', docF: 'PDF · LaTeX · Python', docPdf: 'Derivation (PDF)', docTex: 'LaTeX (.tex)', docPy: 'Python script (.py)', docBusy: 'Preparing the derivation…',
      docHint: 'For the current choices, in English: from the differential element to the matrix system, with a worked example of the selected cell (or node) and a verification table. PDF opens a print view in a new tab (choose “Save as PDF”); the .tex file compiles with pdflatex. The Python script rebuilds the same system, checks it against the tool, then solves it and plots the field (numpy, matplotlib).',
      docFail: 'The browser blocked the new tab; allow pop-ups for this page, or use the LaTeX source.', docNo: 'The file could not be saved here ({m}).',
      gIO: 'Your geometry', imp: 'Import', paste: 'Paste RZNURBS 1 text', load: 'Load text', ioHint: 'A patch exported by the 2D NURBS-based Geometry Explorer (format RZNURBS 1) can be analysed here.', impFail: 'Import failed: {m}', s_import: 'Imported: {n}',
      reset: 'Reset',
      mMethod: 'this pairing is', mN: 'unknowns', mNl: '{n} nodes × {d}', mSize: 'equations in the system shown', mNnz: 'non-zero entries · {d} of the matrix', mBw: 'bandwidth', mSym: 'symmetric', mNsym: 'non-symmetric', mSyml: 'matrix structure', mCells: 'integration cells · {g} Gauss points each', mCellsD: 'cells, one per node', mTime: 'assembled in {t} ms',
      p1: 'Physical space', p1s: 'The domain as the chosen representation sees it. Essential edges: maroon with hatching; loaded edges: gold arrows; zero-flux or free edges: thin dashed. Tap a cell or a node to follow it through the derivation; hover for the coordinates.',
      p2: 'Parameter space', p2s: 'The unit square that every representation maps onto the domain, cut into the integration cells. Hover to follow a point into the physical view.', p2x: 'The field is built in x, y: the parameter square only places the integration points.',
      p6: 'Sparsity pattern', p6s: 'Every non-zero entry of [K], stronger colour for larger |value|. Gold: the rows and columns of the selected cell. Hover over an entry to read it.',
      read: '(ξ, η) = ({u}, {v}) → (x, y) = ({x}, {y}) · det[J] = {j}', readN: 'node {i} at ({x}, {y})', readPhi: ' · N{i} = {f}', readM: 'K[{i}, {j}] = {v}',
      cellH: 'Cell \\(\\Omega_e\\), \\(e = {c}\\), in detail', nodeH: 'Row \\(I = {i}\\): the cell \\(\\Omega_I\\) in detail', gp: 'Gauss point', gpCols: ['g', '\\xi', '\\eta', 'x', 'y', '\\det[J]', 'W_g\\,\\Delta\\xi_e\\,\\Delta\\eta_e/4', 'N_J \\ne 0'], side: 'Side', sideCols: ['side', 'on', 'length', 'treatment'],
      inside: 'interior', known: 'known {w}: → right-hand side', unknown: 'unknown flux: → row \\(I\\) of \\([K]\\)', unknownS: 'unknown traction: → rows of node \\(I\\) in \\([K]\\)', essRow: 'This node lies on \\(\\Gamma_D\\): its row is the collocation condition \\(\\sum_J N_J(x_I, y_I)\\,\\hat T_J = {v}\\) over {m} shape functions, right-hand side \\(R_I\\) = {b}.',
      loc: 'Local matrix \\([k]\\) ({n} × {n}) over the shape functions non-zero in this cell, with the local vector \\(\\{r\\}\\) in the last column; each \\(k_{ij}\\) is added into \\(K_{IJ}\\) for the global rows and columns \\(I, J\\) = {list}.',
      locD: 'Row {r} of \\([K]\\): {n} non-zero columns \\(J\\) = {list}; right-hand side \\(R_I\\) = {b}.',
      locBig: 'The local matrix is {n} × {n}: shown as a colour grid, hover for a value.', bigList: '{k} nodes: {list}, …',
      wBad: 'The meshfree approximation failed at {n} integration points (too few nodes in the support, or a singular moment matrix): increase α or the refinement level. The matrix shown is incomplete.',
      wQ9: 'Q9 field with 2 × 2 Gauss points: the integration is reduced and every element matrix has a zero-energy (hourglass) mode; 3 × 3 points remove it (the derivation document explains why).',
      wLevel: 'Meshfree maps and fields need at least refinement level 1 (set).', wDirect: 'Direct imposition is not possible for a non-interpolating field: the system is shown without the essential condition (step 6).',
      wSing: 'No essential edge: the matrix is singular (step 6).',
      tapCell: 'Tap a cell in the physical view.', tapNode: 'Tap a node in the physical view.'
    },
    ms: {
      gProb: 'Masalah', pde: 'PDE', pde_heat: 'Heat conduction (skalar T)', pde_stress: 'Plane stress (vektor u)', form: 'Integral form', form_galerkin: 'Galerkin weak form', form_div: 'Divergence theorem (cell)',
      gGeo: 'Geometri', shape: 'Bentuk', geom: 'Perwakilan geometri', geom_nurbs: 'Patch NURBS (exact)', geom_fe: 'Mesh finite element', geom_mf: 'Map meshfree (MLS / RBF)',
      gBasis: 'Basis map meshfree', gb_mls: 'MLS', gb_rbf: 'RBF', gOrd: 'Darjah map', go_0: 'Optimum', go_1: 'Linear', go_2: 'Kuadratik', gMfInfo: 'Map: {b}, {o}{a} · ralat sempadan {e}', gAuto: ' (optimum)',
      gOrder: 'Element mesh', fOrder: 'Element field', o1: 'Q4 linear', o2: 'Q9 kuadratik', level: 'Refinement level', levHint: 'h-level: 2^level cell setiap knot span; nod semua perwakilan bertindih.',
      gField: 'Interpolasi field', field: 'Shape functions', field_nurbs: 'Basis NURBS / B-spline', field_fe: 'Finite element Lagrange', field_mf: 'Meshfree (MLS / RPIM)',
      mfKind: 'Basis meshfree', mf_mls: 'MLS', mf_rpim: 'RPIM', space: 'Dibina dalam', sp_param: 'ruang parameter (ξ, η)', sp_phys: 'ruang fizikal (x, y)', alpha: 'Jejari support α (× jarak)',
      gBc: 'Boundary conditions', e_s0: 'ξ = 0', e_s1: 'ξ = 1', e_t0: 'η = 0', e_t1: 'η = 1', bc_ess: 'Essential', bc_nat: 'Beban', bc_zero: 'Sifar', source: 'Source / body force', srcOn: 'ada', srcOff: 'tiada',
      gInt: 'Kamiran dan essential BC', ng: 'Gauss points setiap arah', ebc: 'Kaedah essential BC', ebc_direct: 'Condensation (partition)', ebc_penalty: 'Penalty', ebc_nitsche: 'Nitsche', ebc_lagrange: 'Lagrange multipliers',
      cellMode: 'Cell kamiran', cm_node: 'Sekeliling nod', cm_grid: 'Grid sekata', cmHint: 'Satu cell setiap anu. Sekeliling nod: dual cells, seperti finite volume berpusat bucu. Grid sekata: cell diletakkan bebas daripada nod, seperti NDM.',
      gamma: 'Faktor saiz cell γ', gammaHint: 'γ < 1: jurang antara cell; γ > 1: cell bertindih (pilihan NDM). Field ruang parameter sahaja.',
      gView: 'Paparan', color: 'Warna', c_none: 'Biasa', c_phi: 'Shape function N_J bagi nod terpilih', c_jac: 'Penentu Jacobian det J',
      show: 'Papar', oNodes: 'Nod', oCells: 'Cell', oGauss: 'Gauss points', oSupport: 'Support', oBc: 'BC', oNet: 'Control net / mesh',
      docT: 'Muat turun derivation bagi pilihan ini', docF: 'PDF · LaTeX · Python', docPdf: 'Derivation (PDF)', docTex: 'LaTeX (.tex)', docPy: 'Skrip Python (.py)', docBusy: 'Menyediakan derivation…',
      docHint: 'Bagi pilihan semasa, dalam bahasa Inggeris: daripada elemen pembezaan hingga matrix system, dengan contoh berangka bagi cell (atau nod) yang dipilih dan jadual pengesahan. PDF membuka paparan cetak dalam tab baharu (pilih “Save as PDF”); fail .tex boleh dikompil dengan pdflatex. Skrip Python membina semula sistem yang sama, menyemaknya dengan tool, kemudian menyelesaikannya dan memplot field (numpy, matplotlib).',
      docFail: 'Pelayar menyekat tab baharu; benarkan pop-up bagi halaman ini, atau gunakan sumber LaTeX.', docNo: 'Fail tidak dapat disimpan di sini ({m}).',
      gIO: 'Geometri anda', imp: 'Import', paste: 'Tampal teks RZNURBS 1', load: 'Muat teks', ioHint: 'Patch yang dieksport daripada 2D NURBS-based Geometry Explorer (format RZNURBS 1) boleh dianalisis di sini.', impFail: 'Import gagal: {m}', s_import: 'Diimport: {n}',
      reset: 'Set semula',
      mMethod: 'gandingan ini ialah', mN: 'anu', mNl: '{n} nod × {d}', mSize: 'persamaan dalam sistem yang dipaparkan', mNnz: 'entri tidak sifar · {d} daripada matrix', mBw: 'bandwidth', mSym: 'simetri', mNsym: 'tidak simetri', mSyml: 'struktur matrix', mCells: 'cell kamiran · {g} Gauss points setiap satu', mCellsD: 'cell, satu setiap nod', mTime: 'di-assemble dalam {t} ms',
      p1: 'Ruang fizikal', p1s: 'Domain seperti yang dilihat oleh perwakilan terpilih. Sisi essential: merah tua berlorek; sisi berbeban: anak panah emas; sisi flux sifar atau bebas: putus-putus halus. Ketik satu cell atau nod untuk mengikutinya melalui derivation; halakan tetikus untuk koordinat.',
      p2: 'Ruang parameter', p2s: 'Segi empat sama unit yang dipetakan oleh setiap perwakilan ke domain, dipotong kepada cell kamiran. Halakan tetikus untuk menjejak titik ke paparan fizikal.', p2x: 'Field dibina dalam x, y: parameter square hanya meletakkan titik kamiran.',
      p6: 'Sparsity pattern', p6s: 'Setiap entri tidak sifar [K], warna lebih pekat untuk |nilai| lebih besar. Emas: baris dan lajur cell terpilih. Halakan tetikus ke satu entri untuk membacanya.',
      read: '(ξ, η) = ({u}, {v}) → (x, y) = ({x}, {y}) · det[J] = {j}', readN: 'nod {i} pada ({x}, {y})', readPhi: ' · N{i} = {f}', readM: 'K[{i}, {j}] = {v}',
      cellH: 'Cell \\(\\Omega_e\\), \\(e = {c}\\), secara terperinci', nodeH: 'Baris \\(I = {i}\\): cell \\(\\Omega_I\\) secara terperinci', gp: 'Gauss point', gpCols: ['g', '\\xi', '\\eta', 'x', 'y', '\\det[J]', 'W_g\\,\\Delta\\xi_e\\,\\Delta\\eta_e/4', 'N_J \\ne 0'], side: 'Sisi', sideCols: ['sisi', 'pada', 'panjang', 'rawatan'],
      inside: 'dalaman', known: '{w} diketahui: → sebelah kanan', unknown: 'flux tidak diketahui: → baris \\(I\\) bagi \\([K]\\)', unknownS: 'traction tidak diketahui: → baris nod \\(I\\) dalam \\([K]\\)', essRow: 'Nod ini terletak pada \\(\\Gamma_D\\): barisnya ialah syarat collocation \\(\\sum_J N_J(x_I, y_I)\\,\\hat T_J = {v}\\) atas {m} shape functions, sebelah kanan \\(R_I\\) = {b}.',
      loc: 'Local matrix \\([k]\\) ({n} × {n}) atas shape functions yang tidak sifar dalam cell ini, dengan vektor local \\(\\{r\\}\\) pada lajur terakhir; setiap \\(k_{ij}\\) ditambah ke \\(K_{IJ}\\) bagi baris dan lajur global \\(I, J\\) = {list}.',
      locD: 'Baris {r} bagi \\([K]\\): {n} lajur tidak sifar \\(J\\) = {list}; sebelah kanan \\(R_I\\) = {b}.',
      locBig: 'Local matrix bersaiz {n} × {n}: dipaparkan sebagai grid warna, halakan tetikus untuk nilai.', bigList: '{k} nod: {list}, …',
      wBad: 'Approximation meshfree gagal pada {n} titik kamiran (nod dalam support terlalu sedikit, atau moment matrix singular): naikkan α atau refinement level. Matrix yang dipaparkan tidak lengkap.',
      wQ9: 'Field Q9 dengan 2 × 2 Gauss points: kamiran dikurangkan dan setiap matrix element mempunyai mod tenaga sifar (hourglass); 3 × 3 points menghapuskannya (dokumen derivation menerangkan sebabnya).',
      wLevel: 'Map dan field meshfree memerlukan sekurang-kurangnya refinement level 1 (ditetapkan).', wDirect: 'Pengenaan terus tidak mungkin bagi field yang tidak menginterpolasi: sistem dipaparkan tanpa essential condition (langkah 6).',
      wSing: 'Tiada sisi essential: matrix singular (langkah 6).',
      tapCell: 'Ketik satu cell dalam paparan fizikal.', tapNode: 'Ketik satu nod dalam paparan fizikal.'
    }
  };
  var SHAPE_T = { en: { square: 'Square', lshape: 'L-shaped domain', arch: 'Semicircular arch', annMin: 'Quarter annulus', plate: 'Plate with a hole (N-RPIM, NDM)', blade: 'Fan blade (Rasin et al. 2025)', cell: 'Cellular-beam web post (Mokhtaram et al. 2022)' },
                 ms: { square: 'Segi empat sama', lshape: 'Domain bentuk L', arch: 'Gerbang separuh bulatan', annMin: 'Suku anulus', plate: 'Plat berlubang (N-RPIM, NDM)', blade: 'Bilah kipas (Rasin et al. 2025)', cell: 'Web post cellular beam (Mokhtaram et al. 2022)' } };

  function seg(name, opts) {
    return '<div class="rzt-seg" role="group" data-seg="' + name + '">' + opts.map(function (o) { return '<button type="button" data-v="' + o[0] + '" data-k="' + o[1] + '"></button>'; }).join('') + '</div>';
  }
  function chip(k) { return '<button type="button" data-ov="' + k + '" data-k="o' + k.charAt(0).toUpperCase() + k.slice(1) + '"></button>'; }
  function sel(k, opts) { return '<select class="rzt-sel" data-in="' + k + '">' + opts.map(function (o) { return '<option value="' + o + '" data-k="' + k + '_' + o + '"></option>'; }).join('') + '</select>'; }

  var HTML =
    '<div class="rzt-body">' +
      '<div class="rzt-ctrl">' +
        '<p class="rzt-grp" data-k="gProb"></p>' +
        '<div class="rzt-field rzt-wide"><span class="rzt-lab" data-k="pde"></span>' + seg('pde', [['heat', 'pde_heat'], ['stress', 'pde_stress']]) + '</div>' +
        '<div class="rzt-field rzt-wide"><span class="rzt-lab" data-k="form"></span>' + seg('form', [['galerkin', 'form_galerkin'], ['div', 'form_div']]) + '</div>' +
        '<p class="rzt-grp" data-k="gGeo"></p>' +
        '<label class="rzt-field rzt-wide"><span class="rzt-lab" data-k="shape"></span><select class="rzt-sel" data-in="shape">' + F.SHAPES.map(function (k) { return '<option value="' + k + '" data-ks="' + k + '"></option>'; }).join('') + '</select></label>' +
        '<label class="rzt-field rzt-wide"><span class="rzt-lab" data-k="geom"></span>' + sel('geom', ['nurbs', 'fe', 'mf']) + '</label>' +
        '<div class="rzt-field" data-fld="gBasis"><span class="rzt-lab" data-k="gBasis"></span>' + seg('gBasis', [['mls', 'gb_mls'], ['rbf', 'gb_rbf']]) + '</div>' +
        '<div class="rzt-field rzt-wide" data-fld="gOrd"><span class="rzt-lab" data-k="gOrd"></span>' + seg('gOrd', [['0', 'go_0'], ['1', 'go_1'], ['2', 'go_2']]) + '<span class="rzt-size" data-out="gMf"></span></div>' +
        '<div class="rzt-field" data-fld="gOrder"><span class="rzt-lab" data-k="gOrder"></span>' + seg('gOrder', [['1', 'o1'], ['2', 'o2']]) + '</div>' +
        '<label class="rzt-field"><span class="rzt-lab"><span data-k="level"></span><output data-out="level"></output></span><input class="rzt-rng" type="range" min="0" max="3" step="1" data-in="level"><span class="rzt-size" data-k="levHint"></span></label>' +
        '<p class="rzt-grp" data-k="gField"></p>' +
        '<label class="rzt-field rzt-wide"><span class="rzt-lab" data-k="field"></span>' + sel('field', ['nurbs', 'fe', 'mf']) + '</label>' +
        '<div class="rzt-field" data-fld="fOrder"><span class="rzt-lab" data-k="fOrder"></span>' + seg('fOrder', [['1', 'o1'], ['2', 'o2']]) + '</div>' +
        '<div class="rzt-field" data-fld="mfKind"><span class="rzt-lab" data-k="mfKind"></span>' + seg('mfKind', [['mls', 'mf_mls'], ['rpim', 'mf_rpim']]) + '</div>' +
        '<label class="rzt-field rzt-wide" data-fld="space"><span class="rzt-lab" data-k="space"></span>' + sel('space', ['param', 'phys']) + '</label>' +
        '<label class="rzt-field" data-fld="alpha"><span class="rzt-lab"><span data-k="alpha"></span><output data-out="alpha"></output></span><input class="rzt-rng" type="range" min="2" max="5" step="0.5" data-in="alpha"></label>' +
        '<p class="rzt-grp" data-k="gBc"></p>' +
        F.EDGES.map(function (e) { return '<div class="rzt-field rzt-wide rzt-bcrow"><span class="rzt-lab rzt-bclab" data-k="e_' + e + '"></span>' + seg('bc_' + e, [['ess', 'bc_ess'], ['nat', 'bc_nat'], ['zero', 'bc_zero']]) + '</div>'; }).join('') +
        '<div class="rzt-field rzt-wide"><span class="rzt-lab" data-k="source"></span>' + seg('source', [['1', 'srcOn'], ['0', 'srcOff']]) + '</div>' +
        '<p class="rzt-grp" data-k="gInt"></p>' +
        '<label class="rzt-field"><span class="rzt-lab"><span data-k="ng"></span><output data-out="ng"></output></span><input class="rzt-rng" type="range" min="1" max="4" step="1" data-in="ng"></label>' +
        '<label class="rzt-field rzt-wide" data-fld="ebc"><span class="rzt-lab" data-k="ebc"></span>' + sel('ebc', ['direct', 'penalty', 'nitsche', 'lagrange']) + '</label>' +
        '<div class="rzt-field rzt-wide" data-fld="cellMode"><span class="rzt-lab" data-k="cellMode"></span>' + seg('cellMode', [['node', 'cm_node'], ['grid', 'cm_grid']]) + '<span class="rzt-size" data-k="cmHint"></span></div>' +
        '<label class="rzt-field" data-fld="gamma"><span class="rzt-lab"><span data-k="gamma"></span><output data-out="gamma"></output></span><input class="rzt-rng" type="range" min="0.5" max="2" step="0.1" data-in="gamma"><span class="rzt-size" data-k="gammaHint"></span></label>' +
        '<p class="rzt-grp" data-k="gView"></p>' +
        '<label class="rzt-field rzt-wide"><span class="rzt-lab" data-k="color"></span>' + sel('color', ['none', 'phi', 'jac']) + '</label>' +
        '<div class="rzt-field rzt-wide"><span class="rzt-lab" data-k="show"></span><div class="rzt-chips">' + chip('nodes') + chip('net') + chip('cells') + chip('gauss') + chip('support') + chip('bc') + '</div></div>' +
        '<p class="rzt-grp" data-k="gIO"></p>' +
        '<div class="rzt-field rzt-wide"><div class="rzt-btns"><button type="button" class="rzt-btn" data-act="imp" data-k="imp"></button><button type="button" class="rzt-btn" data-act="reset" data-k="reset"></button></div>' +
          '<input type="file" accept=".txt,.dat,text/plain" data-file hidden>' +
          '<details class="rzt-paste"><summary data-k="paste"></summary><textarea class="rzt-sel rzt-ta" rows="6" spellcheck="false" data-ta></textarea><button type="button" class="rzt-btn" data-act="load" data-k="load"></button></details>' +
          '<span class="rzt-size" data-k="ioHint"></span></div>' +
      '</div>' +
      '<div class="rzt-main">' +
        '<div class="rzt-method"><span class="rzt-lab" data-k="mMethod"></span><div class="rzt-method-t" data-m="method"></div></div>' +
        '<details class="rzt-docbar" data-docbar><summary><span class="rzt-doc-t" data-k="docT"></span><span class="rzt-doc-f" data-k="docF"></span></summary>' +
          '<div class="rzt-doc-b"><span class="rzt-size" data-k="docHint"></span>' +
          '<div class="rzt-btns rzt-btns3"><button type="button" class="rzt-btn rzt-primary" data-act="docpdf" data-k="docPdf"></button><button type="button" class="rzt-btn" data-act="doctex" data-k="docTex"></button><button type="button" class="rzt-btn" data-act="docpy" data-k="docPy"></button></div></div></details>' +
        '<div class="rzt-metrics">' +
          '<div class="rzt-m"><span class="rzt-mv" data-m="n"></span><span class="rzt-ml" data-m="nl"></span></div>' +
          '<div class="rzt-m"><span class="rzt-mv" data-m="size"></span><span class="rzt-ml" data-k="mSize"></span></div>' +
          '<div class="rzt-m"><span class="rzt-mv" data-m="nnz"></span><span class="rzt-ml" data-m="nnzl"></span></div>' +
          '<div class="rzt-m"><span class="rzt-mv" data-m="bw"></span><span class="rzt-ml" data-k="mBw"></span></div>' +
          '<div class="rzt-m"><span class="rzt-mv"><span class="rzt-chip" data-m="sym"></span></span><span class="rzt-ml" data-k="mSyml"></span></div>' +
          '<div class="rzt-m"><span class="rzt-mv" data-m="cells"></span><span class="rzt-ml" data-m="cellsl"></span></div>' +
        '</div>' +
        '<div class="rzt-note rzt-warn" data-note="warn" hidden></div>' +
        '<div class="rzt-plot"><div class="rzt-ph"><span class="rzt-h" data-k="p1"></span><span class="rzt-sub" data-k="p1s"></span></div>' +
          '<div class="rzt-cvwrap"><canvas class="rzt-cv rzt-cv-geo" data-cv="1"></canvas><canvas class="rzt-ov" data-ov="1" aria-hidden="true"></canvas></div>' +
          '<div class="rzt-cbar" data-cbar></div><span class="rzt-read rzt-read-b" data-read="1"></span></div>' +
        '<div class="rzt-pair">' +
          '<div class="rzt-plot"><div class="rzt-ph"><span class="rzt-h" data-k="p2"></span><span class="rzt-sub" data-sub="2"></span></div>' +
            '<div class="rzt-cvwrap"><canvas class="rzt-cv rzt-cv-ps" data-cv="p"></canvas><canvas class="rzt-ov" data-ov="p" aria-hidden="true"></canvas></div></div>' +
          '<div class="rzt-plot"><div class="rzt-ph"><span class="rzt-h" data-k="p6"></span><span class="rzt-sub" data-k="p6s"></span></div>' +
            '<div class="rzt-cvwrap"><canvas class="rzt-cv rzt-cv-ps rzt-cv-mat" data-cv="m"></canvas><canvas class="rzt-ov" data-ov="m" aria-hidden="true"></canvas></div><span class="rzt-read rzt-read-b" data-read="m"></span></div>' +
        '</div>' +
        '<div class="rzt-steps" data-steps></div>' +
      '</div>' +
    '</div>' +
    '<p class="rzt-copy" data-copy></p>';

  var DEFAULTS = { pde: 'heat', form: 'galerkin', shape: 'annMin', geom: 'nurbs', gOrder: 1, gBasis: 'mls', gOrd: '0', level: 2, field: 'nurbs', fOrder: 1, mfKind: 'mls', space: 'param', alpha: 3,
                   bc: { s0: 'nat', s1: 'ess', t0: 'zero', t1: 'zero' }, source: 0, ng: 2, ebc: 'direct', cellMode: 'node', gamma: 1, color: 'none',
                   ov: { nodes: true, net: true, cells: true, gauss: true, support: true, bc: true } };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  RZT.register('form2d', function (root) {
    root.classList.add('rzt', 'rzt-on');
    root.innerHTML = HTML;
    var S = clone(DEFAULTS), C = U.readColors(root), lang = 'en', model = null, der = null, imported = null, msg = null;
    var selCell = 0, selNode = null, hover = null, hoverM = null, cellRims = null, fit1 = null, fitP = null, fitM = null;
    function q(s) { return root.querySelector(s); }
    function qa(s) { return Array.prototype.slice.call(root.querySelectorAll(s)); }
    function t(k) { return (T[lang] || T.en)[k] || T.en[k] || k; }
    var cv1 = q('[data-cv="1"]'), ov1 = q('[data-ov="1"]'), cvp = q('[data-cv="p"]'), ovp = q('[data-ov="p"]'), cvm = q('[data-cv="m"]'), ovm = q('[data-ov="m"]');

    /* ── derivation steps: six accordions, content refreshed in place ── */
    var stepsEl = q('[data-steps]');
    stepsEl.innerHTML = [0, 1, 2, 3, 4, 5, 6].map(function (k) {
      return '<details class="rzt-acc rzt-step' + (k ? '' : ' rzt-step0') + '"' + (k === 1 || k === 2 || k === 5 || k === 6 ? ' open' : '') + ' data-step="' + k + '"><summary><span data-st="' + k + '"></span></summary>' +
        '<div class="rzt-der" data-der="' + k + '"></div>' + (k === 5 ? '<div class="rzt-cellbox" data-cellbox></div>' : '') + '</details>';
    }).join('');

    /* ── the download section: closed at first; this browser remembers the reader's choice ── */
    var docbar = q('[data-docbar]'), DOCKEY = 'rzt-form2d-downloads';
    try { if (window.localStorage.getItem(DOCKEY) === 'open') docbar.open = true; } catch (e) { /* storage blocked: stays closed */ }
    docbar.addEventListener('toggle', function () { try { window.localStorage.setItem(DOCKEY, docbar.open ? 'open' : 'closed'); } catch (e) { /* ignore */ } });

    /* ── configuration → model ────────────────────────────────── */
    function cfg() {
      var c = { pde: S.pde, form: S.form, geom: S.geom, gOrder: +S.gOrder, gBasis: S.gBasis, gOrd: +S.gOrd, level: +S.level, field: S.field, fOrder: +S.fOrder, mfKind: S.mfKind, space: S.space, alpha: +S.alpha,
                bc: clone(S.bc), source: +S.source, ng: +S.ng, ebc: S.ebc, cellMode: S.cellMode, gamma: +S.gamma, shape: S.shape };
      if (S.shape === 'import' && imported) c.surf = G.clone(imported.surf);
      return c;
    }
    function compute() {
      if (S.field === 'mf' && +S.level < 1) S.level = 1;
      model = F.run(cfg());
      if (model.error) { der = null; cellRims = null; return; }
      if (selCell >= model.md.cells.length) selCell = 0;
      if (selNode == null || selNode >= model.md.field.n) selNode = F.checks(model).node;
      der = F.derive(model, lang);
      cellRims = null;
    }

    /* ── language ─────────────────────────────────────────────── */
    function applyLang() {
      var b = document.body && document.body.getAttribute('data-rzlang'); lang = b === 'ms' ? 'ms' : 'en';
      qa('[data-k]').forEach(function (el) {
        var key = el.getAttribute('data-k'), txt = t(key);
        if (el.tagName !== 'OPTION' && /[`α-ωξη]/.test(txt)) el.innerHTML = U.labelHtml(txt); else el.textContent = U.plain(txt);
      });
      qa('[data-ks]').forEach(function (el) { el.textContent = (SHAPE_T[lang] || SHAPE_T.en)[el.getAttribute('data-ks')]; });
      var cp = q('[data-copy]'); if (cp) cp.textContent = F.CREDIT.copy + ' ' + (lang === 'ms' ? 'Dibangunkan oleh ' : 'Developed by ') + F.CREDIT.long[lang] + '.';
      if (model && !model.error) der = F.derive(model, lang);
      update();
    }

    /* ── controls ─────────────────────────────────────────────── */
    function sync() {
      ['pde', 'form', 'gOrder', 'gBasis', 'gOrd', 'fOrder', 'mfKind', 'source', 'cellMode'].forEach(function (k) { qa('[data-seg="' + k + '"] button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === String(S[k]))); }); });
      F.EDGES.forEach(function (e) { qa('[data-seg="bc_' + e + '"] button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === S.bc[e])); }); });
      ['shape', 'geom', 'field', 'space', 'ebc', 'color'].forEach(function (k) { q('[data-in="' + k + '"]').value = S[k]; });
      q('[data-in="level"]').value = S.level; q('[data-out="level"]').textContent = S.level;
      q('[data-in="alpha"]').value = S.alpha; q('[data-out="alpha"]').textContent = (+S.alpha).toFixed(1);
      q('[data-in="ng"]').value = S.ng; q('[data-out="ng"]').textContent = S.ng + ' × ' + S.ng;
      q('[data-fld="gOrder"]').hidden = S.geom !== 'fe'; q('[data-fld="fOrder"]').hidden = S.field !== 'fe';
      q('[data-fld="mfKind"]').hidden = S.field !== 'mf'; q('[data-fld="space"]').hidden = S.field !== 'mf'; q('[data-fld="alpha"]').hidden = S.field !== 'mf';
      q('[data-fld="ebc"]').hidden = S.form !== 'galerkin';
      var paramDiv = S.form === 'div' && !(S.field === 'mf' && S.space === 'phys');
      q('[data-fld="cellMode"]').hidden = !paramDiv; q('[data-fld="gamma"]').hidden = !paramDiv;
      q('[data-in="gamma"]').value = S.gamma; q('[data-out="gamma"]').textContent = (+S.gamma).toFixed(1);
      q('[data-seg="mfKind"] [data-v="rpim"]').disabled = S.field === 'mf' && S.space === 'phys';
      q('[data-fld="gBasis"]').hidden = S.geom !== 'mf'; q('[data-fld="gOrd"]').hidden = S.geom !== 'mf';
      var gi = q('[data-out="gMf"]'), gm = model && !model.error && model.md.geo.mf;
      gi.textContent = gm ? U.fill(t('gMfInfo'), { b: gm.basis === 'rbf' ? 'RBF' : 'MLS', o: t('go_' + gm.order).toLowerCase(), a: gm.auto ? t('gAuto') : '', e: fmt(gm.err[gm.order]) }) : '';
      q('[data-in="color"] option[value="phi"]').disabled = false;
      qa('[data-ov]').forEach(function (b) { if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(!!S.ov[b.getAttribute('data-ov')])); });
      var og = q('optgroup[data-imp]');
      if (imported) {
        if (!og) { og = document.createElement('optgroup'); og.setAttribute('data-imp', '1'); og.innerHTML = '<option value="import"></option>'; q('[data-in="shape"]').appendChild(og); }
        og.label = t('gIO'); og.firstChild.textContent = U.fill(t('s_import'), { n: imported.name || 'patch' });
        q('[data-in="shape"]').value = S.shape;
      }
    }
    function metrics() {
      var warn = q('[data-note="warn"]');
      if (!model || model.error) {
        q('[data-m="method"]').textContent = '—';
        ['n', 'size', 'nnz', 'bw', 'cells'].forEach(function (k) { q('[data-m="' + k + '"]').textContent = '—'; });
        q('[data-m="sym"]').textContent = '—'; q('[data-m="sym"]').className = 'rzt-chip';
        warn.hidden = false; warn.textContent = String(model && model.error || '');
        return;
      }
      var md = model.md, st = model.stats;
      q('[data-m="method"]').innerHTML = (der.methodName ? '<b>' + U.esc(der.methodName) + '.</b> ' : '') + para(der.method);
      q('[data-m="n"]').textContent = md.n; q('[data-m="nl"]').textContent = U.fill(t('mNl'), { n: md.field.n, d: md.dof });
      q('[data-m="size"]').textContent = model.size;
      q('[data-m="nnz"]').textContent = U.group(st.nnz); q('[data-m="nnzl"]').textContent = U.fill(t('mNnz'), { d: (100 * st.density).toFixed(1) + ' %' });
      q('[data-m="bw"]').textContent = st.bandwidth;
      var sy = q('[data-m="sym"]'); sy.textContent = st.symmetric ? t('mSym') : t('mNsym'); sy.className = 'rzt-chip ' + (st.symmetric ? 'is-good' : 'is-ok');
      if (model.form === 'div') { q('[data-m="cells"]').textContent = model.dual.length; q('[data-m="cellsl"]').textContent = t('mCellsD'); }
      else { q('[data-m="cells"]').textContent = md.cells.length; q('[data-m="cellsl"]').textContent = U.fill(t('mCells'), { g: md.ng * md.ng }); }
      var w = [];
      if (msg) w.push(msg);
      if (model.bad) w.push(U.fill(t('wBad'), { n: model.bad }));
      if (model.form === 'galerkin' && model.sys.unavailable) w.push(t('wDirect'));
      if (model.form === 'galerkin' && md.field.kind === 'fe' && md.field.order === 2 && md.ng < 3) w.push(t('wQ9'));
      if (!F.EDGES.some(function (e) { return md.bc[e] === 'ess'; })) w.push(t('wSing'));
      warn.hidden = !w.length; warn.textContent = w.join(' ');
    }

    /* ── derivation rendering ─────────────────────────────────── */
    function renderSteps() {
      for (var k = 0; k <= 6; k++) {
        var box = q('[data-der="' + k + '"]'), head = q('[data-st="' + k + '"]');
        if (!der) { box.innerHTML = ''; head.textContent = (k ? k + ' · ' : '') + '—'; continue; }
        var st = der.steps[k]; head.textContent = (k ? k + ' · ' : '') + st.title;
        box.innerHTML = st.blocks.map(function (b) {
          if (b.tex) return '<div class="rzt-tex">' + tex(b.tex, true) + '</div>';
          if (b.p) return '<p>' + para(b.p) + '</p>';
          if (b.symbols) return '<div class="rzt-tblwrap rzt-symwrap"><table class="rzt-tbl rzt-symtbl"><tbody>' + b.symbols.map(function (r) {
            return '<tr><td class="rzt-sym">' + tex(r[0], false) + '</td><td>' + para(r[1]) + '</td></tr>';
          }).join('') + '</tbody></table></div>';
          if (b.table) return '<table class="rzt-tbl rzt-bctbl"><thead><tr><th colspan="4">' + U.esc(b.head) + '</th></tr></thead><tbody>' + b.table.map(function (r) {
            return '<tr class="is-' + r[4] + '"><td>' + para(r[0]) + '</td><td>' + para(r[1]) + '</td><td>' + para(r[2]) + '</td><td>' + para(r[3]) + '</td></tr>';
          }).join('') + '</tbody></table>';
          return '';
        }).join('');
      }
      renderCell();
    }

    /* ── the selected cell / node in detail (inside step 5) ───── */
    function nodeList(arr, max) {
      var s = arr.slice(0, max).join(', ');
      return arr.length > max ? U.fill(t('bigList'), { k: arr.length, list: s }) : s;
    }
    function matrixGrid(a, n, labels, rhs) {
      var mx = 0, i, j; for (i = 0; i < a.length; i++) mx = Math.max(mx, Math.abs(a[i]));
      if (n <= 10) {
        var h = '<div class="rzt-tblwrap rzt-locwrap"><table class="rzt-tbl rzt-loc"><thead><tr><th></th>' + labels.map(function (l) { return '<th>' + U.esc(l) + '</th>'; }).join('') + (rhs ? '<th class="rzt-loc-f">r</th>' : '') + '</tr></thead><tbody>';
        for (i = 0; i < n; i++) { h += '<tr><th>' + U.esc(labels[i]) + '</th>'; for (j = 0; j < n; j++) { var v = a[i * n + j]; h += '<td' + (Math.abs(v) < 1e-13 * (mx || 1) ? ' class="is-zero"' : '') + '>' + fmt(v) + '</td>'; } if (rhs) h += '<td class="rzt-loc-f">' + fmt(rhs[i]) + '</td>'; h += '</tr>'; }
        return h + '</tbody></table></div>';
      }
      var cols = U.ramp(U.scales(C).seq, 8), cells = '';
      for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
        var v2 = a[i * n + j], r = Math.abs(v2) / (mx || 1), b = r < 1e-12 ? -1 : Math.min(7, Math.floor(7.99 * Math.sqrt(r)));
        cells += '<i style="background:' + (b < 0 ? 'transparent' : cols[b]) + '" title="' + U.esc(labels[i] + ', ' + labels[j] + ' = ' + fmt(v2)) + '"></i>';
      }
      return '<p class="rzt-size">' + U.esc(U.fill(t('locBig'), { n: n })) + '</p><div class="rzt-locgrid" style="grid-template-columns:repeat(' + n + ',1fr)">' + cells + '</div>';
    }
    function dofLabels(nodes, dof) { var out = []; nodes.forEach(function (I) { if (dof === 1) out.push(String(I + 1)); else { out.push((I + 1) + 'x'); out.push((I + 1) + 'y'); } }); return out; }   // numbered from 1, as in the derivation
    function renderCell() {
      var box = q('[data-cellbox]'); if (!model || model.error) { box.innerHTML = ''; return; }
      var md = model.md, dof = md.dof, h = '';
      if (model.form === 'galerkin') {
        var L = F.localGalerkin(model, selCell), c = L.cell;
        h += '<p class="rzt-eq-h">' + para(fillKeep(t('cellH'), { c: selCell + 1 })) + ' · ' + tex('\\widehat\\Omega_e = [' + fmt(c.u0) + ',\\ ' + fmt(c.u1) + '] \\times [' + fmt(c.v0) + ',\\ ' + fmt(c.v1) + ']', false) + '</p>';
        h += '<div class="rzt-tblwrap"><table class="rzt-tbl"><thead><tr>' + t('gpCols').map(function (s) { return '<th>' + tex(s, false) + '</th>'; }).join('') + '</tr></thead><tbody>';
        L.pts.forEach(function (P, g) { var m = L.per[g]; h += '<tr><td>' + (g + 1) + '</td><td>' + fmt(P.u) + '</td><td>' + fmt(P.v) + '</td><td>' + fmt(P.x) + '</td><td>' + fmt(P.y) + '</td><td>' + fmt(P.det) + '</td><td>' + fmt(P.w) + '</td><td>' + (m ? m.m : '—') + '</td></tr>'; });
        h += '</tbody></table></div>';
        h += '<p>' + para(fillKeep(t('loc'), { n: L.nl, list: nodeList(dofLabels(L.nodes, dof), 12) })) + '</p>';
        h += matrixGrid(L.ke, L.nl, dofLabels(L.nodes, dof), L.fe);
      } else {
        var D = F.localDivergence(model, selNode), row = D.row;
        h += '<p class="rzt-eq-h">' + para(fillKeep(t('nodeH'), { i: selNode + 1 })) + '</p>';
        if (row.kind === 'dirichlet') {
          h += '<p>' + para(fillKeep(t('essRow'), { v: dof === 1 ? F.HEAT.Tbar : F.STRESS.ubar, m: row.cols, b: D.rhs.map(fmt).join(', ') })) + '</p>';
        } else {
          h += '<div class="rzt-tblwrap"><table class="rzt-tbl"><thead><tr>' + t('sideCols').map(function (s) { return '<th>' + U.esc(s) + '</th>'; }).join('') + '</tr></thead><tbody>';
          var bRtl = D.cell.space === 'param' && D.sides.length === 4 ? ['b', 'r', 't', 'l'] : null;     // the NDM names of the four sides
          D.sides.forEach(function (s, k) {
            var on = s.tag ? '\\(' + (s.tag === 's0' ? '\\xi = 0' : s.tag === 's1' ? '\\xi = 1' : s.tag === 't0' ? '\\eta = 0' : '\\eta = 1') + '\\)' : t('inside');
            var tr = s.known === 'nat' ? fillKeep(t('known'), { w: dof === 1 ? '\\(q_b\\)' : '\\(\\{\\bar b\\}\\)' }) : s.known === 'zero' ? fillKeep(t('known'), { w: '\\(0\\)' }) : t(dof === 1 ? 'unknown' : 'unknownS');
            h += '<tr><td>' + (bRtl ? bRtl[k] : k + 1) + '</td><td>' + para(on) + '</td><td>' + fmt(s.len) + '</td><td>' + para(tr) + '</td></tr>';
          });
          h += '</tbody></table></div>';
          h += '<p>' + para(fillKeep(t('locD'), { r: dof === 1 ? selNode + 1 : (selNode + 1) + 'x, ' + (selNode + 1) + 'y', n: D.cols.length, list: nodeList(D.cols.map(function (J) { return J + 1; }), 16), b: D.rhs.map(fmt).join(', ') })) + '</p>';
          // the row entries as a small table
          var A = model.A, lab = dofLabels(D.cols, dof), vals = [];
          D.cols.forEach(function (J) { for (var e = 0; e < dof; e++) { var v = []; for (var d = 0; d < dof; d++) v.push(A.get(dof * selNode + d, dof * J + e)); vals.push(v); } });
          if (lab.length <= 14) {
            h += '<div class="rzt-tblwrap"><table class="rzt-tbl rzt-loc"><thead><tr><th>K</th>' + lab.map(function (l) { return '<th>' + U.esc(l) + '</th>'; }).join('') + '</tr></thead><tbody>';
            for (var d2 = 0; d2 < dof; d2++) { h += '<tr><th>' + (dof === 1 ? selNode + 1 : (selNode + 1) + (d2 ? 'y' : 'x')) + '</th>' + vals.map(function (v) { return '<td>' + fmt(v[d2]) + '</td>'; }).join('') + '</tr>'; }
            h += '</tbody></table></div>';
          }
        }
      }
      box.innerHTML = h;
    }

    /* ── drawing: physical view ───────────────────────────────── */
    function setSize(cvs, W, H) {
      var dpr = window.devicePixelRatio || 1;
      cvs.forEach(function (c) { c.style.height = H + 'px'; if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); } });
    }
    var SUB = 6;
    function samples() {     // (SUB+1)² samples of every integration cell, mapped; cached on the model
      if (model._sm) return model._sm;
      var md = model.md, o = new Float64Array(6), out = [];
      md.cells.forEach(function (c) {
        var S1 = SUB + 1, s = { u: new Float64Array(S1 * S1), v: new Float64Array(S1 * S1), x: new Float64Array(S1 * S1), y: new Float64Array(S1 * S1), j: new Float64Array(S1 * S1) };
        for (var jj = 0; jj <= SUB; jj++) for (var ii = 0; ii <= SUB; ii++) {
          var k = jj * S1 + ii, u = c.u0 + (c.u1 - c.u0) * ii / SUB, v = c.v0 + (c.v1 - c.v0) * jj / SUB;
          md.geo.map(u, v, o, ii === SUB ? -1 : 1, jj === SUB ? -1 : 1);
          s.u[k] = u; s.v[k] = v; s.x[k] = o[0]; s.y[k] = o[1]; s.j[k] = o[2] * o[5] - o[4] * o[3];
        }
        out.push(s);
      });
      return (model._sm = out);
    }
    function rim(s, X, Y) {
      var S1 = SUB + 1, out = [], a;
      for (a = 0; a <= SUB; a++) out.push([X(s, a), Y(s, a)]);
      for (a = 1; a <= SUB; a++) out.push([X(s, a * S1 + SUB), Y(s, a * S1 + SUB)]);
      for (a = SUB - 1; a >= 0; a--) out.push([X(s, SUB * S1 + a), Y(s, SUB * S1 + a)]);
      for (a = SUB - 1; a > 0; a--) out.push([X(s, a * S1), Y(s, a * S1)]);
      return out;
    }
    function bbox() {
      var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      samples().forEach(function (s) { for (var k = 0; k < s.x.length; k++) { x0 = Math.min(x0, s.x[k]); x1 = Math.max(x1, s.x[k]); y0 = Math.min(y0, s.y[k]); y1 = Math.max(y1, s.y[k]); } });
      model.md.xy.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
      if (model.md.geo.kind === 'nurbs') model.md.geo.points().forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
      var pad = 0.04 * Math.max(x1 - x0, y1 - y0);
      return [x0 - pad, x1 + pad, y0 - pad, y1 + pad];
    }
    function curveUV(f, n, SX, SY) {
      var o = new Float64Array(6), out = [];
      for (var i = 0; i <= n; i++) { var p = f(i / n); model.md.geo.map(p[0], p[1], o, p[2] || 1, p[3] || 1); out.push([SX(o[0]), SY(o[1])]); }
      return out;
    }
    function edgeCurve(e, n, SX, SY) {
      return curveUV(function (s) { var uv = G.edgeUV(model.md.Sr, e, s); return [uv[0], uv[1], uv[0] >= 1 ? -1 : 1, uv[1] >= 1 ? -1 : 1]; }, n, SX, SY);
    }
    function fieldVals() {
      if (S.color === 'none') return null;
      var md = model.md, lo = Infinity, hi = -Infinity;
      var vals = samples().map(function (s) {
        var v = new Float64Array(s.u.length), S1 = SUB + 1;
        for (var k = 0; k < v.length; k++) {
          var x = S.color === 'jac' ? s.j[k] : F.phiAt(md, selNode, s.u[k], s.v[k], (k % S1) === SUB ? -1 : 1, Math.floor(k / S1) === SUB ? -1 : 1);
          v[k] = x; if (isFinite(x)) { if (x < lo) lo = x; if (x > hi) hi = x; }
        }
        return v;
      });
      return { vals: vals, lo: lo, hi: hi };
    }
    function drawPhys() {
      var dpr = window.devicePixelRatio || 1, W = cv1.parentNode.clientWidth; if (!W || !model || model.error) { if (cv1.getContext) cv1.getContext('2d').clearRect(0, 0, cv1.width, cv1.height); return; }
      var bb = bbox(), fit = V.fit(W, bb[0], bb[1], bb[2], bb[3], 26, 280, 560), SX = fit.SX, SY = fit.SY, H = fit.H;
      fit1 = fit; setSize([cv1, ov1], W, H);
      var g = cv1.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      var md = model.md, geo = md.geo, sm = samples(), X = function (s, k) { return SX(s.x[k]); }, Y = function (s, k) { return SY(s.y[k]); };
      cellRims = sm.map(function (s) { return rim(s, X, Y); });
      var fv = fieldVals(), cbar = q('[data-cbar]');
      if (fv && isFinite(fv.lo)) {
        var bp = S.color === 'jac' ? (fv.lo < -1e-9 * Math.abs(fv.hi) ? U.bandPainter(fv.lo, fv.hi, true, C) : U.bandPainter(Math.max(0, fv.lo), fv.hi, false, C)) : U.bandPainter(Math.min(0, fv.lo), Math.max(fv.hi, 1e-9), fv.lo < -1e-6, C);
        sm.forEach(function (s, ci) {
          var S1 = SUB + 1, v = fv.vals[ci];
          for (var jj = 0; jj < SUB; jj++) for (var ii = 0; ii < SUB; ii++) {
            var k0 = jj * S1 + ii, k1 = k0 + 1, k2 = k0 + S1 + 1, k3 = k0 + S1;
            bp.tri([[X(s, k0), Y(s, k0), v[k0]], [X(s, k1), Y(s, k1), v[k1]], [X(s, k2), Y(s, k2), v[k2]]]); bp.tri([[X(s, k0), Y(s, k0), v[k0]], [X(s, k2), Y(s, k2), v[k2]], [X(s, k3), Y(s, k3), v[k3]]]);
          }
        });
        bp.paint(g); U.colorbar(cbar, bp.cols, bp.lev, S.color === 'phi' ? 'N' + subs(selNode + 1) : 'det[J]');
      } else {
        cbar.innerHTML = '';
        g.fillStyle = U.rgba(C.accent, C.dark ? 0.16 : 0.07);
        cellRims.forEach(function (r) { V.stroke(g, r, true); g.fill(); });
      }
      // integration cells (Galerkin) or dual cells (divergence)
      if (S.ov.cells) {
        g.save();
        if (model.form === 'galerkin') { g.strokeStyle = U.rgba(C.fg, 0.35); g.lineWidth = 0.8; cellRims.forEach(function (r) { V.stroke(g, r, true); g.stroke(); }); }
        else { g.strokeStyle = U.rgba(C.fg, 0.5); g.lineWidth = 0.8; model.dual.forEach(function (c) { V.stroke(g, dualRim(c, SX, SY), true); g.stroke(); }); }
        g.restore();
      }
      // representation: control net (nurbs geometry) or mesh edges (fe); knot lines of the field partition
      if (S.ov.net) {
        g.save();
        if (geo.kind === 'nurbs') {
          var P = geo.Sr; g.strokeStyle = U.rgba(C.gold, 0.85); g.lineWidth = 1; g.setLineDash([3, 3]);
          for (var i = 0; i < P.nu; i++) { g.beginPath(); for (var j = 0; j < P.nv; j++) { var c = P.P[i * P.nv + j]; if (j) g.lineTo(SX(c[0]), SY(c[1])); else g.moveTo(SX(c[0]), SY(c[1])); } g.stroke(); }
          for (j = 0; j < P.nv; j++) { g.beginPath(); for (i = 0; i < P.nu; i++) { c = P.P[i * P.nv + j]; if (i) g.lineTo(SX(c[0]), SY(c[1])); else g.moveTo(SX(c[0]), SY(c[1])); } g.stroke(); }
          g.setLineDash([]);
          for (i = 0; i < P.P.length; i++) { c = P.P[i]; g.beginPath(); g.rect(SX(c[0]) - 3, SY(c[1]) - 3, 6, 6); if (Math.abs(c[2] - 1) < 1e-9) { g.fillStyle = C.gold; g.fill(); } else { g.fillStyle = C.surface; g.fill(); g.lineWidth = 1.4; g.strokeStyle = C.gold; g.stroke(); } }
          g.setLineDash([7, 3, 2, 3]); g.strokeStyle = U.rgba(C.fg, 0.6); g.lineWidth = 1;
          G.knotInfo(P.p, P.U).forEach(function (ki) { g.lineWidth = ki.cont <= 0 ? 1.6 : 1; V.stroke(g, curveUV(function (s) { return [ki.v, s, 1, 1]; }, 48, SX, SY)); g.stroke(); });
          G.knotInfo(P.q, P.V).forEach(function (ki) { g.lineWidth = ki.cont <= 0 ? 1.6 : 1; V.stroke(g, curveUV(function (s) { return [s, ki.v, 1, 1]; }, 48, SX, SY)); g.stroke(); });
        } else if (geo.kind === 'fe') { g.strokeStyle = U.rgba(C.fg, 0.8); g.lineWidth = 1; cellRims.forEach(function (r) { V.stroke(g, r, true); g.stroke(); }); }
        else {
          g.strokeStyle = U.rgba(C.fg2, 0.6); g.lineWidth = 0.7; g.setLineDash([2, 3]); cellRims.forEach(function (r) { V.stroke(g, r, true); g.stroke(); });
          g.setLineDash([]); g.strokeStyle = C.gold; g.lineWidth = 1.4;
          for (var gk = 0; gk < geo.lat.nn; gk++) { g.beginPath(); g.arc(SX(geo.X[gk]), SY(geo.Y[gk]), 4.2, 0, 2 * Math.PI); g.stroke(); }
        }
        g.restore();
      }
      // exact outline for approximations
      if (geo.kind !== 'nurbs') {
        g.save(); g.setLineDash([5, 4]); g.strokeStyle = C.fg2; g.lineWidth = 1.2;
        var o = new Float64Array(6);
        ['t0', 's1', 't1', 's0'].forEach(function (e) { var pts = []; for (var k2 = 0; k2 <= 120; k2++) { var uv = G.edgeUV(md.Sr, e, k2 / 120); G.evalS(md.Sr, uv[0], uv[1], o, true, uv[0] >= 1 ? -1 : 1, uv[1] >= 1 ? -1 : 1); pts.push([SX(o[0]), SY(o[1])]); } V.stroke(g, pts); g.stroke(); });
        g.restore();
      }
      // boundary with its conditions; outward normals in screen units from the map (screen y points down)
      g.save();
      var NE = 96;
      function screenNormal(e, k) { var uv = G.edgeUV(md.Sr, e, k / NE), nr = geo.edgeNormal(e, uv[0], uv[1]); return [nr[0], -nr[1]]; }
      F.EDGES.forEach(function (e) {
        var pts = edgeCurve(e, NE, SX, SY), b = md.bc[e];
        if (!S.ov.bc) { g.strokeStyle = C.fg; g.lineWidth = 1.6; g.setLineDash([]); V.stroke(g, pts); g.stroke(); return; }
        if (b === 'ess') {
          g.strokeStyle = C.accent; g.lineWidth = 3; g.setLineDash([]); V.stroke(g, pts); g.stroke();
          g.lineWidth = 1;
          for (var k = 2; k < pts.length - 1; k += 4) { var nn = screenNormal(e, k), tx = -nn[1], ty = nn[0]; g.beginPath(); g.moveTo(pts[k][0], pts[k][1]); g.lineTo(pts[k][0] + nn[0] * 7 + tx * 4, pts[k][1] + nn[1] * 7 + ty * 4); g.stroke(); }
        } else if (b === 'nat') {
          g.strokeStyle = C.fg; g.lineWidth = 1.6; g.setLineDash([]); V.stroke(g, pts); g.stroke();
          g.strokeStyle = C.gold; g.fillStyle = C.gold; g.lineWidth = 1.6;
          for (var k3 = 4; k3 < pts.length - 2; k3 += 8) {
            var n3 = screenNormal(e, k3), nx3 = n3[0], ny3 = n3[1];
            // heat: inflow arrows point into the domain; stress: the normal pull points outward
            var dir = md.dof === 1 ? -1 : 1, off = md.dof === 1 ? 18 : 4, x0 = pts[k3][0] + nx3 * off, y0 = pts[k3][1] + ny3 * off, x1 = x0 + dir * nx3 * 14, y1 = y0 + dir * ny3 * 14;
            g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
            g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - dir * nx3 * 5 - ny3 * 3, y1 - dir * ny3 * 5 + nx3 * 3); g.lineTo(x1 - dir * nx3 * 5 + ny3 * 3, y1 - dir * ny3 * 5 - nx3 * 3); g.closePath(); g.fill();
          }
        } else { g.strokeStyle = C.fg2; g.lineWidth = 1.2; g.setLineDash([4, 3]); V.stroke(g, pts); g.stroke(); }
      });
      g.restore();
      // selected cell (Galerkin) or dual cell (divergence) with its integration points
      g.save();
      if (model.form === 'galerkin') {
        var r = cellRims[selCell]; g.fillStyle = U.rgba(C.gold, 0.28); V.stroke(g, r, true); g.fill(); g.strokeStyle = C.gold; g.lineWidth = 2; g.stroke();
        if (S.ov.gauss) {
          var gpA = [], gpE = [];
          model.gps.forEach(function (pts, ci) { if (ci === selCell) return; pts.forEach(function (P) { gpA.push([SX(P.x), SY(P.y)]); }); });
          F.EDGES.forEach(function (e) { if (md.bc[e] !== 'nat') return; model.epts[e].forEach(function (pts) { pts.forEach(function (P) { gpE.push([SX(P.x), SY(P.y)]); }); }); });
          crosses(g, gpA, 2, U.rgba(C.accent, 0.75), 1);
          crosses(g, gpE, 2.4, U.rgba(C.accent, 0.95), 1.2);
        }
        crosses(g, model.gps[selCell].map(function (P) { return [SX(P.x), SY(P.y)]; }), 4, C.accent, 1.8, C.surface);
      } else if (selNode != null) {
        var dc = model.dual[selNode], dr = dualRim(dc, SX, SY); g.fillStyle = U.rgba(C.gold, 0.28); V.stroke(g, dr, true); g.fill(); g.strokeStyle = C.gold; g.lineWidth = 2; g.stroke();
        var row = model.rows[selNode];
        if (row.kind === 'cell') crosses(g, row.pts.map(function (P) { return [SX(P.x), SY(P.y)]; }), 3.4, C.accent, 1.6, C.surface);
      }
      g.restore();
      // support of the selected node (meshfree)
      if (S.ov.support && selNode != null && md.field.kind === 'mf') {
        var sp = md.field.support(selNode); g.save(); g.strokeStyle = C.accent; g.lineWidth = 1.4; g.setLineDash([4, 3]);
        if (md.field.space === 'phys') { var xy = md.xy[selNode]; g.beginPath(); g.arc(SX(xy[0]), SY(xy[1]), sp.d * fit.k, 0, 2 * Math.PI); g.stroke(); }
        else {
          var f = md.field, a0 = f.lat.A[selNode], b0 = f.lat.B[selNode], pts2 = [];
          for (var k4 = 0; k4 <= 72; k4++) {
            var th = 2 * Math.PI * k4 / 72, a = Math.max(0, Math.min(f.ax.M, a0 + f.alpha * Math.cos(th))), bq = Math.max(0, Math.min(f.ay.M, b0 + f.alpha * Math.sin(th)));
            var o3 = md.geo.map(f.ax.param(a, 1), f.ay.param(bq, 1), new Float64Array(6), a >= f.ax.M ? -1 : 1, bq >= f.ay.M ? -1 : 1); pts2.push([SX(o3[0]), SY(o3[1])]);
          }
          V.stroke(g, pts2, true); g.stroke();
        }
        g.setLineDash([]); g.fillStyle = U.rgba(C.accent, 0.9);
        sp.inside.forEach(function (I) { var p = md.xy[I]; g.beginPath(); g.arc(SX(p[0]), SY(p[1]), 3.4, 0, 2 * Math.PI); g.fill(); });
        g.restore();
      }
      // nodes of the field
      if (S.ov.nodes) {
        g.save(); var ess = {}; F.essentialNodes(md).forEach(function (e) { ess[e.node] = 1; });
        md.xy.forEach(function (p, I) {
          g.beginPath();
          if (md.field.kind === 'nurbs') g.rect(SX(p[0]) - 2.5, SY(p[1]) - 2.5, 5, 5); else g.arc(SX(p[0]), SY(p[1]), 2.6, 0, 2 * Math.PI);
          g.fillStyle = ess[I] ? C.accent : C.fg; g.fill();
        });
        if (selNode != null) { var ps = md.xy[selNode]; g.beginPath(); g.arc(SX(ps[0]), SY(ps[1]), 6, 0, 2 * Math.PI); g.strokeStyle = C.accent; g.lineWidth = 2; g.stroke(); }
        g.restore();
      }
      drawHover();
    }
    function dualRim(c, SX, SY) {
      var out = [], o = new Float64Array(6), np = c.pts.length;
      for (var s = 0; s < np; s++) {
        var A = c.pts[s], B = c.pts[(s + 1) % np];
        if (c.space === 'phys') { out.push([SX(A[0]), SY(A[1])]); continue; }
        for (var k = 0; k < 8; k++) { var r = k / 8, u = A[0] + r * (B[0] - A[0]), v = A[1] + r * (B[1] - A[1]); model.md.geo.map(u, v, o, u >= 1 ? -1 : 1, v >= 1 ? -1 : 1); out.push([SX(o[0]), SY(o[1])]); }
      }
      return out;
    }

    /* ── parameter view ───────────────────────────────────────── */
    function drawParam() {
      var dpr = window.devicePixelRatio || 1, W = cvp.parentNode.clientWidth; if (!W) return;
      var H = Math.min(300, Math.max(220, W)), M = 24, fit = V.fit(W, 0, 1, 0, 1, M, H, H), SX = fit.SX, SY = fit.SY; fitP = fit;
      setSize([cvp, ovp], W, fit.H);
      var g = cvp.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, fit.H);
      if (!model || model.error) return;
      var md = model.md, isP = md.space === 'param';
      q('[data-sub="2"]').textContent = isP ? t('p2s') : t('p2x');
      g.fillStyle = U.rgba(C.accent, C.dark ? 0.16 : 0.07); g.fillRect(SX(0), SY(1), SX(1) - SX(0), SY(0) - SY(1));
      g.strokeStyle = U.rgba(C.fg, 0.35); g.lineWidth = 0.8;
      md.cells.forEach(function (c) { g.strokeRect(SX(c.u0), SY(c.v1), SX(c.u1) - SX(c.u0), SY(c.v0) - SY(c.v1)); });
      if (model.form === 'galerkin') {
        var c = md.cells[selCell]; g.fillStyle = U.rgba(C.gold, 0.3); g.fillRect(SX(c.u0), SY(c.v1), SX(c.u1) - SX(c.u0), SY(c.v0) - SY(c.v1)); g.strokeStyle = C.gold; g.lineWidth = 2; g.strokeRect(SX(c.u0), SY(c.v1), SX(c.u1) - SX(c.u0), SY(c.v0) - SY(c.v1));
        if (S.ov.gauss) { var gpP = []; model.gps.forEach(function (pts, ci) { if (ci === selCell) return; pts.forEach(function (P) { gpP.push([SX(P.u), SY(P.v)]); }); }); crosses(g, gpP, 2, U.rgba(C.accent, 0.75), 1); }
        crosses(g, model.gps[selCell].map(function (P) { return [SX(P.u), SY(P.v)]; }), 3.6, C.accent, 1.6, C.surface);
      } else if (isP) {
        g.strokeStyle = U.rgba(C.fg, 0.5); g.lineWidth = 0.8;
        model.dual.forEach(function (d) { var p = d.pts; g.strokeRect(SX(p[0][0]), SY(p[2][1]), SX(p[1][0]) - SX(p[0][0]), SY(p[0][1]) - SY(p[2][1])); });
        if (selNode != null) { var d2 = model.dual[selNode], p2 = d2.pts; g.fillStyle = U.rgba(C.gold, 0.3); g.fillRect(SX(p2[0][0]), SY(p2[2][1]), SX(p2[1][0]) - SX(p2[0][0]), SY(p2[0][1]) - SY(p2[2][1])); g.strokeStyle = C.gold; g.lineWidth = 2; g.strokeRect(SX(p2[0][0]), SY(p2[2][1]), SX(p2[1][0]) - SX(p2[0][0]), SY(p2[0][1]) - SY(p2[2][1]));
          var row = model.rows[selNode]; if (row.kind === 'cell') crosses(g, row.pts.map(function (P) { return [SX(P.u), SY(P.v)]; }), 3.2, C.accent, 1.5, C.surface); }
      }
      // field nodes in the parameter space, support circle
      if (isP) {
        if (S.ov.support && selNode != null && md.field.kind === 'mf') {
          var f = md.field, a0 = f.lat.A[selNode], b0 = f.lat.B[selNode]; g.save(); g.strokeStyle = C.accent; g.setLineDash([4, 3]); g.lineWidth = 1.4; g.beginPath();
          for (var k = 0; k <= 72; k++) { var th = 2 * Math.PI * k / 72, a = Math.max(0, Math.min(f.ax.M, a0 + f.alpha * Math.cos(th))), b = Math.max(0, Math.min(f.ay.M, b0 + f.alpha * Math.sin(th))), px = SX(f.ax.param(a, 1)), py = SY(f.ay.param(b, 1)); if (k) g.lineTo(px, py); else g.moveTo(px, py); }
          g.closePath(); g.stroke(); g.restore();
        }
        if (S.ov.nodes) {
          g.fillStyle = C.fg;
          md.field.nodesUV.forEach(function (uv) { g.beginPath(); if (md.field.kind === 'nurbs') g.rect(SX(uv[0]) - 2.5, SY(uv[1]) - 2.5, 5, 5); else g.arc(SX(uv[0]), SY(uv[1]), 2.4, 0, 2 * Math.PI); g.fill(); });
          if (selNode != null) { var sv = md.field.nodesUV[selNode]; g.beginPath(); g.arc(SX(sv[0]), SY(sv[1]), 6, 0, 2 * Math.PI); g.strokeStyle = C.accent; g.lineWidth = 2; g.stroke(); }
        }
      }
      // axes labels and the boundary with its conditions
      g.save();
      F.EDGES.forEach(function (e) {
        var b = md.bc[e], x0 = e === 's1' ? SX(1) : SX(0), x1 = e === 's0' ? SX(0) : SX(1), y0 = e === 't1' ? SY(1) : SY(0), y1 = e === 't0' ? SY(0) : SY(1);
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
        g.setLineDash(b === 'zero' ? [4, 3] : []); g.strokeStyle = b === 'ess' ? C.accent : b === 'nat' ? C.gold : C.fg2; g.lineWidth = b === 'zero' ? 1.2 : 3; g.stroke();
      });
      g.restore();
      g.fillStyle = C.fg2; g.font = '11px "IBM Plex Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'top';
      g.fillText('ξ', (SX(0) + SX(1)) / 2, SY(0) + 6); g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText('η', SX(0) - 8, (SY(0) + SY(1)) / 2);
    }

    /* ── sparsity pattern ─────────────────────────────────────── */
    function drawMatrix() {
      var dpr = window.devicePixelRatio || 1, W = cvm.parentNode.clientWidth; if (!W) return;
      var H = Math.min(300, Math.max(220, W)), M = 16, side = Math.min(W, H) - 2 * M, ox = (W - side) / 2, oy = (H - side) / 2 + 4;
      setSize([cvm, ovm], W, H);
      var g = cvm.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      if (!model || model.error) { fitM = null; return; }
      var A = model.sys.A, n = A.n, px = side / n, cols = U.ramp(U.scales(C).seq, 8), mx = model.stats.max || 1, i, j;
      fitM = { ox: ox, oy: oy, side: side, n: n, px: px };
      g.fillStyle = C.surface; g.fillRect(ox, oy, side, side); g.strokeStyle = C.border; g.strokeRect(ox + 0.5, oy + 0.5, side - 1, side - 1);
      for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
        var v = Math.abs(A.a[i * n + j]) / mx; if (v < 1e-13) continue;
        var b = Math.min(7, Math.floor(1 + 6.99 * Math.max(0, 1 + Math.log10(v) / 6)));
        g.fillStyle = cols[b]; g.fillRect(ox + j * px, oy + i * px, Math.max(px, 1), Math.max(px, 1));
      }
      // block lines of the augmented system; highlight of the selected cell's rows and columns
      var nf = model.sys.nfree;
      if (nf && nf < n) { g.strokeStyle = C.fg2; g.setLineDash([3, 3]); g.lineWidth = 1; g.beginPath(); g.moveTo(ox + nf * px, oy); g.lineTo(ox + nf * px, oy + side); g.moveTo(ox, oy + nf * px); g.lineTo(ox + side, oy + nf * px); g.stroke(); g.setLineDash([]); }
      var dofs = selectedDofs();
      if (dofs.length && dofs.length < n) {
        g.fillStyle = U.rgba(C.gold, 0.22);
        dofs.forEach(function (d) { g.fillRect(ox, oy + d * px, side, Math.max(px, 1)); if (model.form === 'galerkin') g.fillRect(ox + d * px, oy, Math.max(px, 1), side); });
        g.strokeStyle = C.gold; g.lineWidth = 1;
        if (model.form === 'galerkin') dofs.forEach(function (d) { dofs.forEach(function (e) { g.strokeRect(ox + e * px, oy + d * px, Math.max(px, 1), Math.max(px, 1)); }); });
      }
      g.fillStyle = C.fg2; g.font = '11px "IBM Plex Mono", ui-monospace, monospace'; g.textAlign = 'right'; g.textBaseline = 'bottom';
      g.fillText(n + ' × ' + n, ox + side, oy - 2);
    }
    // dofs of the system that the selected cell (Galerkin) or node (divergence) touches, in the displayed system's numbering
    function selectedDofs() {
      var md = model.md, dof = md.dof, out = [];
      if (model.form === 'div') { if (selNode == null) return out; for (var d = 0; d < dof; d++) out.push(dof * selNode + d); return out; }
      var L = F.localGalerkin(model, selCell), map = model.sys.free ? (function () { var m = {}; model.sys.free.forEach(function (k, i) { m[k] = i; }); return m; })() : null;
      L.nodes.forEach(function (I) { for (var d = 0; d < dof; d++) { var k = dof * I + d; if (map) { if (map[k] != null) out.push(map[k]); } else out.push(k); } });
      return out;
    }

    /* ── hover crosshairs ─────────────────────────────────────── */
    function drawHover() {
      var dpr = window.devicePixelRatio || 1;
      [ov1, ovp].forEach(function (o) { var g = o.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, o.width, o.height); });
      var rd = q('[data-read="1"]');
      if (!hover || !model || model.error || !fit1 || !fitP) { rd.textContent = ''; return; }
      var md = model.md, o = md.geo.map(hover[0], hover[1], new Float64Array(6), hover[0] >= 1 ? -1 : 1, hover[1] >= 1 ? -1 : 1), det = o[2] * o[5] - o[4] * o[3];
      var g1 = ov1.getContext('2d'), gp = ovp.getContext('2d');
      [[g1, fit1.SX(o[0]), fit1.SY(o[1])], [gp, fitP.SX(hover[0]), fitP.SY(hover[1])]].forEach(function (a) { var g = a[0]; g.strokeStyle = C.accent; g.lineWidth = 1.2; g.beginPath(); g.arc(a[1], a[2], 5, 0, 2 * Math.PI); g.stroke(); g.beginPath(); g.moveTo(a[1] - 9, a[2]); g.lineTo(a[1] + 9, a[2]); g.moveTo(a[1], a[2] - 9); g.lineTo(a[1], a[2] + 9); g.stroke(); });
      var s = U.fill(t('read'), { u: fmt(hover[0]), v: fmt(hover[1]), x: fmt(o[0]), y: fmt(o[1]), j: fmt(det) });
      if (selNode != null && S.color === 'phi') s += U.fill(t('readPhi'), { i: subs(selNode + 1), f: fmt(F.phiAt(md, selNode, hover[0], hover[1], hover[0] >= 1 ? -1 : 1, hover[1] >= 1 ? -1 : 1)) });
      rd.textContent = s;
    }
    // (ξ, η) of a screen point in the physical view: the sampled cell containing it, then bilinear in its sub-cell
    function uvAtScreen(px, py) {
      if (!cellRims) return null;
      var sm = samples(), S1 = SUB + 1;
      for (var ci = 0; ci < sm.length; ci++) {
        if (!inPoly(cellRims[ci], px, py)) continue;
        var s = sm[ci];
        for (var jj = 0; jj < SUB; jj++) for (var ii = 0; ii < SUB; ii++) {
          var k0 = jj * S1 + ii, k1 = k0 + 1, k2 = k0 + S1 + 1, k3 = k0 + S1;
          var quad = [[fit1.SX(s.x[k0]), fit1.SY(s.y[k0])], [fit1.SX(s.x[k1]), fit1.SY(s.y[k1])], [fit1.SX(s.x[k2]), fit1.SY(s.y[k2])], [fit1.SX(s.x[k3]), fit1.SY(s.y[k3])]];
          if (inPoly(quad, px, py)) {
            // interpolate (u, v) on the sub-cell by inverting the bilinear map iteratively
            var u = (s.u[k0] + s.u[k1]) / 2, v = (s.v[k0] + s.v[k3]) / 2, o = new Float64Array(6), X = fit1.IX(px), Y = fit1.IY(py);
            for (var it = 0; it < 8; it++) {
              model.md.geo.map(u, v, o, 1, 1); var det = o[2] * o[5] - o[4] * o[3]; if (!det) break;
              var dx = X - o[0], dy = Y - o[1]; u += (o[5] * dx - o[4] * dy) / det; v += (-o[3] * dx + o[2] * dy) / det;
            }
            return [Math.max(0, Math.min(1, u)), Math.max(0, Math.min(1, v)), ci];
          }
        }
        return [(s.u[0] + s.u[S1 * S1 - 1]) / 2, (s.v[0] + s.v[S1 * S1 - 1]) / 2, ci];
      }
      return null;
    }
    function inPoly(P, x, y) { var c = false; for (var k = 0, l = P.length - 1; k < P.length; l = k++) { if ((P[k][1] > y) !== (P[l][1] > y) && x < (P[l][0] - P[k][0]) * (y - P[k][1]) / (P[l][1] - P[k][1]) + P[k][0]) c = !c; } return c; }
    function nearestNode(px, py) {
      var best = -1, bd = 12;
      model.md.xy.forEach(function (p, I) { var d = Math.hypot(fit1.SX(p[0]) - px, fit1.SY(p[1]) - py); if (d < bd) { bd = d; best = I; } });
      return best;
    }

    /* ── events ───────────────────────────────────────────────── */
    function pos(ev, el) { var r = el.getBoundingClientRect(), p = ev.touches ? ev.touches[0] : ev; return [p.clientX - r.left, p.clientY - r.top]; }
    ov1.addEventListener('mousemove', function (ev) { if (!model || model.error) return; var p = pos(ev, ov1), uv = uvAtScreen(p[0], p[1]); hover = uv ? [uv[0], uv[1]] : null; drawHover(); });
    ov1.addEventListener('mouseleave', function () { hover = null; drawHover(); });
    ovp.addEventListener('mousemove', function (ev) { if (!fitP) return; var p = pos(ev, ovp), u = fitP.IX(p[0]), v = fitP.IY(p[1]); hover = (u >= 0 && u <= 1 && v >= 0 && v <= 1) ? [u, v] : null; drawHover(); });
    ovp.addEventListener('mouseleave', function () { hover = null; drawHover(); });
    function tapPhys(ev) {
      if (!model || model.error) return;
      var p = pos(ev, ov1), I = nearestNode(p[0], p[1]);
      if (I >= 0) { selNode = I; if (model.form === 'div') { redraw(); renderCell(); return; } }
      var uv = uvAtScreen(p[0], p[1]);
      if (uv && model.form === 'galerkin') selCell = uv[2];
      if (I < 0 && !uv) return;
      redraw(); renderCell();
    }
    ov1.addEventListener('click', tapPhys);
    ovp.addEventListener('click', function (ev) {
      if (!model || model.error || !fitP) return;
      var p = pos(ev, ovp), u = fitP.IX(p[0]), v = fitP.IY(p[1]), md = model.md; if (u < 0 || u > 1 || v < 0 || v > 1) return;
      if (model.form === 'galerkin') { md.cells.forEach(function (c, ci) { if (u >= c.u0 && u <= c.u1 && v >= c.v0 && v <= c.v1) selCell = ci; }); }
      else if (md.space === 'param') { var best = -1, bd = Infinity; md.field.nodesUV.forEach(function (q2, I) { var d = Math.hypot(q2[0] - u, q2[1] - v); if (d < bd) { bd = d; best = I; } }); if (best >= 0) selNode = best; }
      redraw(); renderCell();
    });
    ovm.addEventListener('mousemove', function (ev) {
      var rd = q('[data-read="m"]'); if (!fitM || !model || model.error) { rd.textContent = ''; return; }
      var p = pos(ev, ovm), j = Math.floor((p[0] - fitM.ox) / fitM.px), i = Math.floor((p[1] - fitM.oy) / fitM.px);
      if (i < 0 || j < 0 || i >= fitM.n || j >= fitM.n) { rd.textContent = ''; return; }
      rd.textContent = U.fill(t('readM'), { i: i + 1, j: j + 1, v: fmt(model.sys.A.get(i, j)) });
    });
    ovm.addEventListener('mouseleave', function () { q('[data-read="m"]').textContent = ''; });

    root.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b || !root.contains(b)) return;
      var sg = b.closest('[data-seg]');
      if (sg) {
        var name = sg.getAttribute('data-seg'), v = b.getAttribute('data-v');
        if (name.indexOf('bc_') === 0) S.bc[name.slice(3)] = v; else S[name] = v;
        if (['gOrder', 'gBasis', 'gOrd', 'fOrder', 'mfKind'].indexOf(name) >= 0) { selNode = null; selCell = 0; }
        if (name === 'mfKind' && v === 'rpim' && S.space === 'phys') S.space = 'param';
        recompute(); return;
      }
      if (b.hasAttribute('data-ov')) { var k = b.getAttribute('data-ov'); S.ov[k] = !S.ov[k]; sync(); redraw(); return; }
      var act = b.getAttribute('data-act'); if (!act) return;
      if (act === 'reset') { S = clone(DEFAULTS); if (imported) S.shape = 'import'; selCell = 0; selNode = null; msg = null; recompute(); }
      else if (act === 'imp') q('[data-file]').click();
      else if (act === 'load') importText(q('[data-ta]').value);
      else if (act === 'docpdf') docPdf();
      else if (act === 'doctex') docTex();
      else if (act === 'docpy') docPy();
    });
    root.addEventListener('change', function (ev) {
      var el = ev.target, k = el.getAttribute('data-in'); if (!k) return;
      if (k === 'shape') { S.shape = el.value; selCell = 0; selNode = null; }
      else if (k === 'geom') { S.geom = el.value; if (S.geom === 'mf' && +S.level < 1) { S.level = 1; msg = t('wLevel'); } }
      else if (k === 'field') { S.field = el.value; if (S.field === 'mf' && +S.level < 1) { S.level = 1; msg = t('wLevel'); } }
      else if (k === 'space') { S.space = el.value; if (S.space === 'phys' && S.mfKind === 'rpim') S.mfKind = 'mls'; }
      else S[k] = el.value;
      if (['shape', 'geom', 'field', 'space'].indexOf(k) >= 0) { selNode = null; selCell = 0; }
      if (k !== 'color') { if (k !== 'field' && k !== 'geom') msg = null; recompute(); } else { sync(); redraw(); }
    });
    root.addEventListener('input', function (ev) {
      var el = ev.target, k = el.getAttribute('data-in'); if (!k || el.type !== 'range') return;
      S[k] = el.value; if (k === 'level' && (S.field === 'mf' || S.geom === 'mf') && +S.level < 1) { S.level = 1; }
      if (k === 'level') { selNode = null; selCell = 0; }
      msg = null; recompute();
    });
    function importText(txt) {
      var r = G.parseText(txt, { maxN: 60, maxDeg: 6 });
      if (r.error) { msg = U.fill(t('impFail'), { m: r.error + (r.line ? ' (line ' + r.line + ')' : '') }); update(); return; }
      imported = { surf: r.surf, name: r.name || 'patch' }; S.shape = 'import'; selCell = 0; selNode = null; msg = null;
      recompute();
    }
    q('[data-file]').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () { var txt = String(rd.result); if (!/^\s*NAME\s/im.test(txt)) txt = 'NAME ' + f.name.replace(/\.[^.]*$/, '') + '\n' + txt; importText(txt); e.target.value = ''; };
      rd.readAsText(f);
    });

    /* ── update cycle ─────────────────────────────────────────── */
    /* ── the detailed derivation document (PDF through the print dialog, or LaTeX source) ── */
    function docOpt() {
      var d = new Date(), months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      var shapeName = S.shape === 'import' && imported ? 'imported patch “' + (imported.name || 'patch') + '”' : (SHAPE_T.en[S.shape] || S.shape);
      return { cell: selCell, node: model.form === 'div' ? selNode : null, shapeName: shapeName, version: RZT.version || '', date: d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear() };
    }
    function docModel() { return F.notes(model, docOpt()); }
    // the page that embeds the tool may save the files itself (RZTools.host.save / .printView, e.g. a sandboxed preview)
    function host(fn) { var h = RZT.host; return h && typeof h[fn] === 'function' ? h : null; }
    function hostDone(p) {
      if (p && p.then) p.then(null, function (e) { if (e && e.code === 'declined') return; msg = U.fill(t('docNo'), { m: (e && (e.code || e.message)) || 'unavailable' }); metrics(); });
    }
    function docName(doc, ext) {
      var c = model.cfg, slug = (doc.title.split(': ').pop() || 'derivation').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      return 'derivation-' + slug + '-' + c.pde + '-' + (c.form === 'div' ? 'divergence' : 'galerkin') + '.' + ext;
    }
    function download(text, name, type) {
      var h = host('save'); if (h) { hostDone(h.save(name, text, type)); return; }
      var blob = new Blob([text], { type: type }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    }
    function docTex() {
      if (!model || model.error) return;
      try { var doc = docModel(); download(F.notesTeX(doc), docName(doc, 'tex'), 'application/x-tex'); } catch (e) { msg = String(e.message || e); metrics(); }
    }
    function docPy() {
      if (!model || model.error) return;
      try { var o = docOpt(); o.doc = F.notes(model, o); var py = F.python(model, o); download(py.text, py.name, 'text/x-python'); } catch (e) { msg = String(e.message || e); metrics(); }
    }
    function docPdf() {
      if (!model || model.error) return;
      var hp = host('printView');
      if (hp) {
        loadKatex().then(function () {
          try {
            var doc = docModel(), tex = F.notesTeX(doc);
            hostDone(hp.printView(F.notesHTML(doc, window.katex || null, { css: RZT._katexCss || '', autoPrint: true, tex: tex, texName: docName(doc, 'tex'), pageTitle: docName(doc, 'pdf').replace(/\.pdf$/, ''), sri: KATEX.js }), docName(doc, 'html')));
          } catch (e) { msg = String(e.message || e); metrics(); }
        });
        return;
      }
      // the tab is opened inside the click (pop-up blockers), then filled once KaTeX is ready
      var w = null; try { w = window.open('', '_blank'); } catch (e) { w = null; }
      if (w) { try { w.document.write('<!doctype html><meta charset="utf-8"><title>…</title><p style="font:15px system-ui,sans-serif;padding:2em;color:#555">' + U.esc(t('docBusy')) + '</p>'); } catch (e) { /* cross-origin about:blank */ } }
      loadKatex().then(function () {
        var doc = docModel(), tex = F.notesTeX(doc);
        var html = F.notesHTML(doc, window.katex || null, { css: RZT._katexCss || '', autoPrint: true, tex: tex, texName: docName(doc, 'tex'), pageTitle: docName(doc, 'pdf').replace(/\.pdf$/, ''), sri: KATEX.js });
        if (w && !w.closed) { w.document.open(); w.document.write(html); w.document.close(); return; }
        // pop-ups blocked: print from a hidden frame of this page
        var fr = document.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
        document.body.appendChild(fr);
        try {
          var fd = fr.contentWindow.document; fd.open(); fd.write(html); fd.close();
          setTimeout(function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { msg = t('docFail'); metrics(); } }, 1200);
          setTimeout(function () { fr.remove(); }, 120000);
        } catch (e) { fr.remove(); msg = t('docFail'); metrics(); }
      });
    }
    function redraw() { drawPhys(); drawParam(); drawMatrix(); }
    function update() { sync(); metrics(); renderSteps(); redraw(); }
    var pending = null;
    function recompute() {
      sync();
      if (pending) cancelAnimationFrame(pending);
      pending = requestAnimationFrame(function () { pending = null; compute(); update(); });
    }
    var lastW = 0;
    function onResize() { var w = cv1.parentNode.clientWidth; if (w && w !== lastW) { lastW = w; redraw(); } }
    var ro = ('ResizeObserver' in window) ? new ResizeObserver(onResize) : null;
    if (ro) ro.observe(root); else window.addEventListener('resize', onResize);
    new MutationObserver(function () { var b = document.body.getAttribute('data-rzlang'); if ((b === 'ms' ? 'ms' : 'en') !== lang) applyLang(); C = U.readColors(root); redraw(); })
      .observe(document.body, { attributes: true, attributeFilter: ['data-rzlang', 'class'] });
    new MutationObserver(function () { C = U.readColors(root); redraw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });

    compute(); applyLang();
    loadKatex().then(function () { renderSteps(); metrics(); });
  });
})();
