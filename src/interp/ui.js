/* ═══════════════════════════════════════════════════════════════
   Interpolation Functions Explorer — UI
   Registered as RZTools tool 'interp'; mount with <div data-rz-tool="interp"></div>
   Three columns: the controls, the plots and the table of properties, and the
   scripted guide Dr RJ (Dr Razin Junior), who asks for a prediction before each
   task in the tool and explains the result after it. The steps, the predictions,
   the "Try it in the tool" settings and the glossary links are in guide.js.
   Reads colours from the host page's CSS tokens, follows the site language
   (body[data-rzlang]) and theme, typesets the equations of the explanation blocks
   (.rzt-doc [data-tex]) and puts a "Try it in the tool" button on each of them.
   Nothing is sent anywhere; the guide's progress, the predictions and the settings
   are kept in the reader's browser (localStorage 'rzt-interp-v1').
   © 2026 Universiti Teknologi Malaysia - All Rights Reserved.
   The avatar of Dr RJ is a likeness of the author; it may not be reused.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var RZT = window.RZTools, U = RZT.util, X = window.RZINTERP, M = X.Model, TF = X.TF, G = X.Guide;
  var KEY = 'rzt-interp-v1';

  // the avatar poses live in assets/avatar/ beside dist/ (same commit as the bundle on jsDelivr)
  var BASE = (function () {
    var s = document.currentScript || document.getElementById('rz-tools-js');
    var src = s && s.src ? s.src : '';
    if (/\/dist\/[^\/]*$/.test(src)) return src.replace(/dist\/[^\/]*$/, '');
    return 'https://cdn.jsdelivr.net/gh/RazinUTM/rz-tools@main/'; // previews with the bundle inlined
  })();
  var POSE = { offer: 'welcome', present: 'present', ok: 'ok', think: 'think', crossed: 'arms-crossed', thumbs: 'thumbs-up', cheer: 'cheer' };

  var T = {
    en: {
      stage: 'Stage', st1: '1D: nodes on a line', st2: '2D: a line through a plate', fn: 'Test function', qty: 'Quantity',
      nodes: 'Nodes', sel: 'Selected node', line: 'Line', alongx: 'along x', alongy: 'along y', par: 'Nodal parameters',
      parU: 'u at the nodes', parS: 'solved to pass through the nodes',
      parNote: '“u at the nodes” is what the author’s comparison driver does. “Solved” finds the parameters that make the curve pass through the nodes; it changes only the methods that do not already do so.',
      tf1d: 'In 1D the test function is taken along the centre line y = 0.5.', tf2d: 'The plate is 1 × 1; every method uses the same grid of nodes.',
      methods: 'Methods', methodsNote: 'Switch a method on to see its curve and its parameters. Parameters are multiples of the node spacing.',
      famFem: 'Finite elements', famIga: 'IGA', famMf: 'Meshfree', fixed2d: '(fixed in 2D)', reset: 'Back to the starting settings',
      pFit: 'Fit against the exact curve', pFitS: 'Every active method and the exact curve. Markers sit at the nodes of each method (B-spline: its control points; in 2D, where the line crosses the grid lines of the nodes). Move the pointer over the plot to read the values.',
      cut: 'The y-axis follows the exact curve, so a curve that is far from it is cut.',
      pErr: 'Pointwise error, log scale', pErrS: 'The distance |approximate − exact| at every point. An interpolating method dips towards zero at its nodes; an approximating one does not.', errLab: '|error|',
      pNode: 'Shape function of the selected node', pNodeS: 'Every active method; a marker is 1 at the node itself and 0 at the others when the method has the Kronecker delta property.',
      pAll: 'Every shape function of', pAllS: 'Dashed line: the sum of the shape functions (1 for u when the method is a partition of unity; 0 for a derivative).',
      pTab: 'Properties, calculated live', exact: 'exact',
      tabNote: 'max |ΣN − 1|: partition of unity. max |N(xⱼ) − δᵢⱼ|: Kronecker delta at the nodes. Support: length where |N| of the selected node is above 10⁻⁶ of its peak. Error: ‖approximate − exact‖ ÷ ‖exact‖ at the plotted points. rcond: reciprocal condition number of the matrix that is solved (near 10⁻¹⁶ the matrix is singular to working precision). ms: time in this browser.',
      thM: 'Method', thN: 'unknowns', thSup: 'support ÷ spacing', thErr: 'error of', thNotes: 'notes',
      rjHead: 'Guide · Dr Razin Junior (RJ)', step: 'Step', goto: 'Go to', hint: 'Hint', skip: 'Skip', back: 'Bring back skipped steps', again: 'Start the guide again',
      predQ: 'Your prediction', predYours: 'Your prediction: ', predRight: 'Your prediction was right.', predWrong: 'Not quite: you predicted “{p}”.', next: 'Next', gloss: 'Glossary: ',
      done: 'Well done. You have finished every step. You can keep exploring: change one thing at a time and watch the table.',
      ended: 'You have reached the end of the list. Some steps were skipped; you can bring them back whenever you are ready.'
    },
    ms: {
      stage: 'Peringkat', st1: '1D: nod pada satu garis', st2: '2D: satu garis merentas plat', fn: 'Fungsi ujian', qty: 'Kuantiti',
      nodes: 'Bilangan nod', sel: 'Nod terpilih', line: 'Garis', alongx: 'sepanjang x', alongy: 'sepanjang y', par: 'Nodal parameter',
      parU: 'u di nod', parS: 'diselesaikan supaya melalui nod',
      parNote: '“u di nod” ialah cara pemacu perbandingan penulis. “Diselesaikan” mencari parameter yang menjadikan lengkung melalui nod; ia hanya mengubah kaedah yang belum berbuat demikian.',
      tf1d: 'Dalam 1D, fungsi ujian diambil sepanjang garis tengah y = 0.5.', tf2d: 'Plat berukuran 1 × 1; setiap kaedah menggunakan grid nod yang sama.',
      methods: 'Kaedah', methodsNote: 'Hidupkan sesuatu kaedah untuk melihat lengkung dan parameternya. Parameter ialah gandaan jarak nod.',
      famFem: 'Finite element', famIga: 'IGA', famMf: 'Meshfree', fixed2d: '(tetap dalam 2D)', reset: 'Kembali ke tetapan permulaan',
      pFit: 'Fitting lawan lengkung tepat', pFitS: 'Setiap kaedah aktif dan lengkung tepat. Marker berada di nod setiap kaedah (B-spline: control point-nya; dalam 2D, di tempat garis memotong garis grid nod). Gerakkan penunjuk di atas plot untuk membaca nilai.',
      cut: 'Paksi-y mengikut lengkung tepat, jadi lengkung yang jauh tersasar dipotong.',
      pErr: 'Ralat titik demi titik, skala log', pErrS: 'Jarak |anggaran − tepat| pada setiap titik. Kaedah interpolation menjunam ke arah sifar di nodnya; kaedah approximation tidak.', errLab: '|ralat|',
      pNode: 'Shape function bagi nod terpilih', pNodeS: 'Setiap kaedah aktif; marker bernilai 1 di nod sendiri dan 0 di nod lain apabila kaedah itu mempunyai sifat Kronecker delta.',
      pAll: 'Semua shape function bagi', pAllS: 'Garis putus-putus: jumlah shape function (1 bagi u apabila kaedah itu partition of unity; 0 bagi terbitan).',
      pTab: 'Sifat, dikira secara langsung', exact: 'tepat',
      tabNote: 'max |ΣN − 1|: partition of unity. max |N(xⱼ) − δᵢⱼ|: Kronecker delta di nod. Support: panjang di mana |N| bagi nod terpilih melebihi 10⁻⁶ daripada puncaknya. Ralat: ‖anggaran − tepat‖ ÷ ‖tepat‖ pada titik yang diplot. rcond: reciprocal condition number bagi matriks yang diselesaikan (sekitar 10⁻¹⁶ matriks itu singular pada ketepatan kiraan). ms: masa dalam browser ini.',
      thM: 'Kaedah', thN: 'unknown', thSup: 'support ÷ jarak', thErr: 'ralat', thNotes: 'catatan',
      rjHead: 'Panduan · Dr Razin Junior (RJ)', step: 'Langkah', goto: 'Pergi ke', hint: 'Petunjuk', skip: 'Langkau', back: 'Buka semula langkah yang dilangkau', again: 'Mulakan panduan semula',
      predQ: 'Ramalan anda', predYours: 'Ramalan anda: ', predRight: 'Ramalan anda tepat.', predWrong: 'Belum tepat: anda meramalkan “{p}”.', next: 'Seterusnya', gloss: 'Glosari: ',
      done: 'Syabas. Anda sudah menyelesaikan semua langkah. Anda boleh terus meneroka: ubah satu perkara sahaja setiap kali dan perhatikan jadual.',
      ended: 'Anda sudah sampai ke hujung senarai. Ada langkah yang dilangkau; anda boleh membukanya semula apabila anda bersedia.'
    }
  };

  // ---------------------------------------------------------------- methods: colour, line style and marker
  var PAL = {
    light: { blue: '#2a78d6', orange: '#eb6834', aqua: '#1baf7a', yellow: '#eda100', magenta: '#e87ba4', green: '#008300', violet: '#6250d6', red: '#e34948' },
    dark: { blue: '#3987e5', orange: '#d95926', aqua: '#199e70', yellow: '#c98500', magenta: '#d55181', green: '#008300', violet: '#9085e9', red: '#e66767' }
  };
  var MNAME = { FEM1: ['FEM linear', 'FEM linear'], FEM2: ['FEM quadratic', 'FEM quadratic'], FEMLG: ['Lagrange, one global element', 'Lagrange, satu elemen global'],
    HERM: ['Hermite cubic', 'Hermite cubic'], NURBS: ['B-spline / NURBS (IGA)', 'B-spline / NURBS (IGA)'], PIM: ['PIM', 'PIM'], RBF: ['RBF', 'RBF'],
    RPIM: ['RPIM', 'RPIM'], EFG: ['MLS (EFG)', 'MLS (EFG)'], RKPM: ['RKPM', 'RKPM'], SPH: ['SPH', 'SPH'] };
  var PARL = { ac: ['shape parameter ac', 'shape parameter ac'], dc: ['dc ÷ node spacing', 'dc ÷ jarak nod'], m: ['polynomial terms m', 'bilangan sebutan polinomial m'],
    r: ['support radius r ÷ node spacing', 'jejari support r ÷ jarak nod'], hs: ['smoothing length h ÷ node spacing', 'smoothing length h ÷ jarak nod'],
    k: ['correction terms k', 'bilangan sebutan correction k'], p: ['degree p', 'darjah p'], w: ['weight of the selected control point', 'weight bagi control point terpilih'] };
  var TFL = { poly2: ['x² + xy + y²', 'polynomial, degree 2', 'polinomial, darjah 2'], poly3: ['x³y³', 'polynomial, degree 3', 'polinomial, darjah 3'],
    trig: ['sin(πx) sin(πy)', 'half wave', 'separuh gelombang'], trig2: ['sin(3πx) cos(2πy)', 'shorter waves', 'gelombang lebih pendek'],
    exp: ['exp(2x − y)', 'exponential', 'eksponen'], gauss: ['exp(−((x−½)² + (y−½)²)/0.1)', 'Gaussian bump', 'bonggol Gaussian'],
    spline: ['B(4x−2) B(4y−2)', 'cubic B-spline bump, C² only', 'bonggol B-spline kubik, C² sahaja'],
    runge: ['1/(1 + 25((x−½)² + (y−½)²))', 'Runge function', 'fungsi Runge'], tanh: ['tanh(5(x + y − 1))', 'steep front', 'cerun curam'] };
  var Q1 = ['u', 'du/dx', 'd²u/dx²'], Q2 = ['u', '∂u/∂x', '∂u/∂y', '∂²u/∂x²', '∂²u/∂x∂y', '∂²u/∂y²'];
  var N1 = ['N', 'dN/dx', 'd²N/dx²'], N2 = ['N', '∂N/∂x', '∂N/∂y', '∂²N/∂x²', '∂²N/∂x∂y', '∂²N/∂y²'];

  // ---------------------------------------------------------------- Dr RJ: the steps and their predictions (guide.js)
  // read: explanation blocks below the tool (details id 'ix-<id>'), done when opened; ms: Explorer milestones
  var STEPS = G.STEPS, MILESTONES = G.MILESTONES;

  // ---------------------------------------------------------------- storage (per-viewer convenience; the tool works without it)
  function ld() { try { var v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
  function sv(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }

  // ---------------------------------------------------------------- equations: a LaTeX subset drawn with HTML and CSS
  var SYM = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', eta: 'η', theta: 'θ', lambda: 'λ', mu: 'μ', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', phi: 'ϕ', omega: 'ω', partial: '∂', ell: 'ℓ' };
  var UPS = { Delta: 'Δ', Phi: 'Φ', Omega: 'Ω', Xi: 'Ξ', infty: '∞' };
  var BIN = { cdot: '·', times: '×', ne: '≠', neq: '≠', le: '≤', ge: '≥', approx: '≈', to: '→', pm: '±', 'in': '∈' };
  var ORD = { ldots: '…', dots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱', lbrace: '{', rbrace: '}', lbrack: '[', rbrack: ']', '{': '{', '}': '}', '|': '‖' };
  var FUN = { sin: 1, cos: 1, tan: 1, exp: 1, log: 1, ln: 1, tanh: 1, max: 1, min: 1, det: 1 };
  var SPC = { ',': '.17em', ';': '.28em', ':': '.22em', '!': '-.1em', quad: '1em', qquad: '2em', ' ': '.28em' };
  var FEN = { // stretchy delimiters as SVG paths in a 10 x 100 box (stretched in height only, stroke width kept)
    '(': 'M8 1 C1 25 1 75 8 99', ')': 'M2 1 C9 25 9 75 2 99', '[': 'M8 1 H3 V99 H8', ']': 'M2 1 H7 V99 H2',
    '{': 'M8 1 C4 1 5 6 5 12 V40 C5 46 4 50 1 50 C4 50 5 54 5 60 V88 C5 94 4 99 8 99', '}': 'M2 1 C6 1 5 6 5 12 V40 C5 46 6 50 9 50 C6 50 5 54 5 60 V88 C5 94 6 99 2 99',
    '|': 'M5 1 V99', '‖': 'M3 1 V99 M7 1 V99' };
  var esc = U.esc;
  function tex2html(src, display) {
    var toks = src.match(/\\[a-zA-Z]+|\\[^a-zA-Z]|[0-9]+(?:\.[0-9]+)?|\s+|[^\s]/g) || [], i = 0, big = false;
    function ws() { while (i < toks.length && /^\s+$/.test(toks[i])) i++; }
    function peek() { ws(); return toks[i]; }
    function next() { ws(); return toks[i++]; }
    function raw() { // text of a {group}, spaces kept
      var s = ''; if (peek() !== '{') return next(); next();
      var depth = 1; while (i < toks.length) { var t = toks[i++]; if (t === '{') depth++; if (t === '}') { depth--; if (!depth) break; } s += t; }
      return s;
    }
    function row(stops) {
      var out = '';
      while (i < toks.length) { var t = peek(); if (t === undefined || stops.indexOf(t) >= 0) break; out += scripted(); }
      return out;
    }
    function arg() { if (peek() === '{') { next(); var r = row(['}']); next(); return r; } return atom(); }
    function fence(d) {
      var m = { '.': '', '\\{': '{', '\\}': '}', '\\lbrace': '{', '\\rbrace': '}', '\\lbrack': '[', '\\rbrack': ']', '\\|': '‖' };
      d = m[d] !== undefined ? m[d] : d;
      return d && FEN[d] ? '<span class="fn" aria-hidden="true"><svg viewBox="0 0 10 100" preserveAspectRatio="none"><path d="' + FEN[d] + '"/></svg></span>' : '';
    }
    function lr(a, inner, b) { return '<span class="lr">' + fence(a) + '<span class="in"><span>' + inner + '</span></span>' + fence(b) + '</span>'; }
    function table(env) {
      if (env === 'array' && peek() === '{') raw();
      var rows = [[]];
      while (i < toks.length) {
        rows[rows.length - 1].push(row(['&', '\\\\', '\\end']));
        var t = next();
        if (t === '&') continue;
        if (t === '\\\\') { rows.push([]); continue; }
        raw(); break; // \end{env}
      }
      if (rows.length > 1 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '') rows.pop();
      var nc = Math.max.apply(null, rows.map(function (r) { return r.length; }));
      var t2 = '<span class="mt' + (env === 'cases' ? ' lft' : '') + '" style="grid-template-columns:repeat(' + nc + ',auto)">' + rows.map(function (r) { var c = ''; for (var k = 0; k < nc; k++) c += '<span class="mc">' + (r[k] || '') + '</span>'; return c; }).join('') + '</span>';
      if (env === 'bmatrix') return lr('[', t2, ']');
      if (env === 'pmatrix') return lr('(', t2, ')');
      if (env === 'cases') return lr('{', t2, '.');
      return t2;
    }
    function atom() {
      var t = next(); big = false;
      if (t === undefined) return '';
      if (t === '{') { var r = row(['}']); next(); return r; }
      if (/^[0-9]/.test(t)) return t;
      if (/^[a-zA-Z]$/.test(t)) return '<i>' + t + '</i>';
      if (t === "'") return '′';
      if (t.charAt(0) === '\\') {
        var c = t.slice(1);
        if (c === 'frac') { var a = arg(), b = arg(); return '<span class="fr"><span class="nu">' + a + '</span><span class="de">' + b + '</span></span>'; }
        if (c === 'sqrt') return '<span class="sq">√<span class="rd">' + arg() + '</span></span>';
        if (c === 'mathbf' || c === 'boldsymbol' || c === 'bm') return '<b class="bf">' + arg().replace(/<\/?i>/g, '') + '</b>';
        if (c === 'mathrm') return '<span class="rm">' + esc(raw()) + '</span>';
        if (c === 'text') return '<span class="tx">' + esc(raw()) + '</span>';
        if (c === 'hat' || c === 'bar' || c === 'tilde') return '<span class="ac ' + c + '">' + arg() + '</span>';
        if (c === 'left') { var d = next(), inner = row(['\\right']); next(); var d2 = next(); return lr(d, inner, d2); }
        if (c === 'begin') return table(raw());
        if (SPC[c] !== undefined) return '<span class="sp" style="margin-left:' + SPC[c] + '"></span>';
        if (SYM[c]) return '<i>' + SYM[c] + '</i>';
        if (UPS[c]) return UPS[c];
        if (FUN[c]) return '<span class="rm fnm">' + c + '</span>';
        if (BIN[c]) return '<span class="bn">' + BIN[c] + '</span>';
        if (ORD[c]) return ORD[c];
        if (c === 'sum' || c === 'prod' || c === 'int') { big = c; return '<span class="bg ' + c + '">' + { sum: '∑', prod: '∏', 'int': '∫' }[c] + '</span>'; }
        return esc(t);
      }
      if (t === '-') return '<span class="bn">−</span>';
      if (t === '=' || t === '+' || t === '<' || t === '>') return '<span class="bn">' + esc(t) + '</span>';
      if (t === ',') return '<span class="pc">,</span>';
      return esc(t);
    }
    function scripted() {
      var first = (i === 0), base = atom(), wasBig = big, sub = null, sup = null;
      if (first && base === '<span class="bn">−</span>') base = '−'; // a leading minus is a sign, not an operation
      while (peek() === '_' || peek() === '^') { var c = next(), a = arg(); if (c === '_') sub = a; else sup = a; }
      if (wasBig && display && wasBig !== 'int' && (sub !== null || sup !== null))
        return '<span class="bo"><span class="lm">' + (sup || '') + '</span>' + base + '<span class="lm">' + (sub || '') + '</span></span>';
      if (sub !== null && sup !== null) return base + '<span class="ss"><span>' + sup + '</span><span>' + sub + '</span></span>';
      if (sub !== null) return base + '<sub>' + sub + '</sub>';
      if (sup !== null) return base + '<sup>' + sup + '</sup>';
      return base;
    }
    return '<span class="rzt-m' + (display ? ' dm' : '') + '" role="math" aria-label="' + esc(src) + '">' + row([]) + '</span>';
  }
  RZT.tex2html = tex2html;
  // the explanation blocks carry the LaTeX source in data-tex (display: .rzt-ix-eq with data-n; inline: .rzt-ix-tex)
  function typesetDoc() {
    Array.prototype.forEach.call(document.querySelectorAll('.rzt-doc [data-tex]:not([data-done])'), function (el) {
      var src = el.getAttribute('data-tex'), disp = el.classList.contains('rzt-ix-eq');
      el.setAttribute('data-done', '1');
      try {
        el.innerHTML = disp ? '<span class="rzt-ix-eqm">' + tex2html(src, true) + '</span>' + (el.getAttribute('data-n') ? '<span class="rzt-ix-eqn">(' + esc(el.getAttribute('data-n')) + ')</span>' : '') : tex2html(src, false);
      } catch (e) { el.textContent = src; }
    });
  }

  // ---------------------------------------------------------------- canvas chart with a hover read-out and markers at the nodes
  function Chart(host, env) {
    host.innerHTML = '<canvas class="rzt-ix-cv" role="img"></canvas><div class="rzt-ix-tip" hidden></div>';
    var cv = host.firstChild, tip = host.lastChild, D = null, self = this, hover = null;
    function nice(lo, hi, n) {
      var span = hi - lo; if (!(span > 0)) { span = Math.abs(lo) || 1; lo -= span / 2; hi += span / 2; span = hi - lo; }
      var step = U.niceStep(span, n), t = [], v = Math.ceil(lo / step - 1e-9) * step;
      for (; v <= hi + step * 1e-9; v += step) t.push(Math.abs(v) < step * 1e-9 ? 0 : v);
      return t;
    }
    function tick(v) { var a = Math.abs(v); if (a === 0) return '0'; if (a >= 1e4 || a < 1e-3) return U.sci(v); return String(+v.toPrecision(4)).replace(/^-/, '−'); }
    function marker(g, kind, x, y, r) {
      g.beginPath();
      if (kind === 'circle') g.arc(x, y, r, 0, 6.2832);
      else if (kind === 'square') g.rect(x - r, y - r, 2 * r, 2 * r);
      else if (kind === 'triangle') { g.moveTo(x, y - r * 1.2); g.lineTo(x + r * 1.1, y + r); g.lineTo(x - r * 1.1, y + r); g.closePath(); }
      else if (kind === 'diamond') { g.moveTo(x, y - r * 1.3); g.lineTo(x + r * 1.3, y); g.lineTo(x, y + r * 1.3); g.lineTo(x - r * 1.3, y); g.closePath(); }
      else if (kind === 'cross') { g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); }
      else { g.moveTo(x - r * 1.2, y); g.lineTo(x + r * 1.2, y); g.moveTo(x, y - r * 1.2); g.lineTo(x, y + r * 1.2); }
    }
    function valueAt(s, xm) { // value of the curve at xm: the plotted point there, or between its two neighbours
      var x = s.x, lo = 0, hi = x.length - 1;
      if (xm <= x[0]) return s.y[0];
      if (xm >= x[hi]) return s.y[hi];
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (x[mid] < xm) lo = mid; else hi = mid; }
      if (x[hi] === xm || x[hi] === x[lo]) return s.y[hi];
      return s.y[lo] + (xm - x[lo]) / (x[hi] - x[lo]) * (s.y[hi] - s.y[lo]);
    }
    this.draw = function (d) {
      if (d) D = d; if (!D) return;
      var C = env.C, W = host.clientWidth || 600, H = Math.round(Math.min(Math.max(W * (D.aspect || 0.5), 200), 380));
      var dpr = window.devicePixelRatio || 1;
      cv.style.height = H + 'px'; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      var ml = 52, mr = 10, mt = 10, mb = 38, pw = W - ml - mr, ph = H - mt - mb;
      var x0 = D.xlim[0], x1 = D.xlim[1], y0 = D.ylim[0], y1 = D.ylim[1];
      var X = function (x) { return ml + (x - x0) / (x1 - x0) * pw; }, Y = function (y) { return mt + (1 - (y - y0) / (y1 - y0)) * ph; };
      self.geom = { ml: ml, mt: mt, pw: pw, ph: ph, x0: x0, x1: x1 };
      g.font = '11px "IBM Plex Mono", ui-monospace, monospace'; g.lineWidth = 1;
      g.textAlign = 'right'; g.textBaseline = 'middle';
      // logy: the values are log10 of the data; ticks at whole decades, labelled 10ᵏ
      var yt = D.logy ? (function () {
        var a = Math.ceil(y0 - 1e-9), b = Math.floor(y1 + 1e-9), st = Math.max(1, Math.ceil((b - a) / Math.max(2, Math.round(ph / 30)))), out = [];
        for (var v = b; v >= a; v -= st) out.push(v);
        return out;
      })() : nice(y0, y1, Math.max(3, Math.round(ph / 46)));
      yt.forEach(function (v) {
        var axis = !D.logy && v === 0;
        g.strokeStyle = axis ? C.fg2 : C.border; g.globalAlpha = axis ? 0.6 : 1;
        g.beginPath(); g.moveTo(ml, Math.round(Y(v)) + 0.5); g.lineTo(ml + pw, Math.round(Y(v)) + 0.5); g.stroke(); g.globalAlpha = 1;
        g.fillStyle = C.fg2; g.fillText(D.logy ? (v === 0 ? '1' : v === 1 ? '10' : U.pow10Label(v)) : tick(v), ml - 6, Y(v));
      });
      g.textAlign = 'center'; g.textBaseline = 'top';
      nice(x0, x1, Math.max(4, Math.round(pw / 80))).forEach(function (v) {
        g.strokeStyle = C.border; g.beginPath(); g.moveTo(Math.round(X(v)) + 0.5, mt); g.lineTo(Math.round(X(v)) + 0.5, mt + ph); g.stroke();
        g.fillStyle = C.fg2; g.fillText(tick(v), X(v), mt + ph + 6);
      });
      g.fillStyle = C.fg2; g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillText(D.xlab || 'x', ml + pw, H - 2);
      g.save(); g.translate(12, mt + ph / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(D.ylab || '', 0, 0); g.restore();
      // nodes of the grid as triangles on the x-axis; the selected node larger and darker
      (D.nodes || []).forEach(function (xn, i) {
        var s = i === D.sel; g.fillStyle = s ? C.fg : C.fg2; g.globalAlpha = s ? 1 : 0.55; g.beginPath();
        g.moveTo(X(xn), mt + ph - (s ? 9 : 6)); g.lineTo(X(xn) + (s ? 5 : 3.5), mt + ph); g.lineTo(X(xn) - (s ? 5 : 3.5), mt + ph); g.closePath(); g.fill(); g.globalAlpha = 1;
      });
      g.save(); g.beginPath(); g.rect(ml, mt, pw, ph); g.clip();
      var clipped = false;
      D.series.forEach(function (s) {
        g.strokeStyle = s.color; g.fillStyle = s.color; g.lineWidth = s.width || 2; g.setLineDash(s.dash || []); g.globalAlpha = s.alpha || 1; g.lineJoin = 'round';
        g.beginPath(); var pen = false;
        for (var i = 0; i < s.x.length; i++) {
          var v = s.y[i];
          if (!isFinite(v)) { pen = false; continue; }
          if (v > y1 || v < y0) clipped = true;
          var py = Math.max(-1e4, Math.min(1e4, Y(v)));
          if (pen) g.lineTo(X(s.x[i]), py); else { g.moveTo(X(s.x[i]), py); pen = true; }
        }
        g.stroke(); g.setLineDash([]);
        if (s.mk && s.mkx) { // markers at the nodes of the method, on the curve
          g.lineWidth = 1.6;
          for (var k = 0; k < s.mkx.length; k++) {
            var vm = valueAt(s, s.mkx[k]);
            if (isFinite(vm)) { marker(g, s.mk, X(s.mkx[k]), Y(vm), 3.8); if (s.mk === 'cross' || s.mk === 'plus') g.stroke(); else g.fill(); }
          }
        }
        g.globalAlpha = 1;
      });
      if (hover !== null) { g.strokeStyle = C.fg2; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(hover), mt); g.lineTo(X(hover), mt + ph); g.stroke(); g.setLineDash([]); }
      g.restore();
      self.clipped = clipped;
      cv.setAttribute('aria-label', D.aria || '');
    };
    function at(ev) {
      if (!D || !self.geom) return;
      var r = cv.getBoundingClientRect(), G = self.geom, px = ev.clientX - r.left;
      if (px < G.ml || px > G.ml + G.pw) { leave(); return; }
      var x = G.x0 + (px - G.ml) / G.pw * (G.x1 - G.x0), rows = [];
      hover = x;
      D.series.forEach(function (s) {
        if (s.quiet) return;
        var b = 0, bd = Infinity; for (var i = 0; i < s.x.length; i++) { var dd = Math.abs(s.x[i] - x); if (dd < bd) { bd = dd; b = i; } }
        rows.push('<div><i style="background:' + s.color + '"></i><span>' + esc(s.label) + '</span><b>' + env.fmt(s.raw ? s.raw[b] : s.y[b]) + '</b></div>');
      });
      tip.innerHTML = '<div class="h">' + esc(D.xlab || 'x') + ' = ' + x.toFixed(3) + '</div>' + rows.join('');
      tip.hidden = false;
      var tw = tip.offsetWidth, left = px + 14; if (left + tw > r.width - 4) left = px - tw - 14; if (left < 4) left = 4;
      tip.style.left = left + 'px'; tip.style.top = (G.mt + 6) + 'px';
      self.draw();
    }
    function leave() { if (hover !== null) { hover = null; tip.hidden = true; self.draw(); } }
    cv.addEventListener('pointermove', at); cv.addEventListener('pointerdown', at); cv.addEventListener('pointerleave', leave);
  }

  /* ── markup ──────────────────────────────────────────────────── */
  var HTML =
    '<div class="rzt-body rzt-ix">' +
      '<div class="rzt-ctrl rzt-ix-ctrl">' +
        '<div class="rzt-field rzt-wide" data-at="stage"><span class="rzt-lab" data-k="stage"></span><div class="rzt-seg" data-seg="stage"></div></div>' +
        '<label class="rzt-field rzt-wide" data-at="fn"><span class="rzt-lab" data-k="fn"></span><select class="rzt-sel" data-in="tf"></select><span class="rzt-size" data-out="tfnote"></span></label>' +
        '<div class="rzt-field rzt-wide" data-at="q"><span class="rzt-lab" data-k="qty"></span><div class="rzt-seg rzt-ix-wrap" data-seg="q"></div></div>' +
        '<label class="rzt-field"><span class="rzt-lab"><span data-k="nodes"></span><output data-out="n"></output></span><input class="rzt-rng" type="range" data-in="n"></label>' +
        '<label class="rzt-field" data-box="sel"><span class="rzt-lab"><span data-k="sel"></span><output data-out="sel"></output></span><input class="rzt-rng" type="range" min="1" step="1" data-in="sel"></label>' +
        '<div class="rzt-field" data-box="line" hidden><span class="rzt-lab"><span data-k="line"></span><output data-out="pos"></output></span><div class="rzt-seg" data-seg="dir"></div><input class="rzt-rng" type="range" min="0" max="1" step="0.05" data-in="pos"></div>' +
        '<div class="rzt-field rzt-wide" data-at="fitted"><span class="rzt-lab" data-k="par"></span><div class="rzt-seg rzt-ix-col" data-seg="fitted"></div><span class="rzt-size" data-k="parNote"></span></div>' +
        '<div class="rzt-grp" data-k="methods"></div>' +
        '<p class="rzt-size rzt-wide" data-k="methodsNote"></p>' +
        '<div class="rzt-wide rzt-ix-methods" data-at="methods" data-box="methods"></div>' +
        '<button type="button" class="rzt-btn rzt-reset rzt-wide" data-act="reset" data-k="reset"></button>' +
      '</div>' +
      '<div class="rzt-main rzt-ix-main">' +
        '<div class="rzt-plot" data-at="plot" tabindex="-1" role="region"><div class="rzt-ph"><span class="rzt-h" data-k="pFit"></span><span class="rzt-sub" data-k="pFitS"></span><div class="rzt-legend" data-lg="fit"></div></div><div class="rzt-ix-plot" data-cv="fit"></div><p class="rzt-size" data-out="cut"></p>' +
          '<div class="rzt-ph rzt-ix-errh"><span class="rzt-h" data-k="pErr"></span><span class="rzt-sub" data-k="pErrS"></span></div><div class="rzt-ix-plot" data-cv="err"></div></div>' +
        '<div class="rzt-pair" data-box="shape">' +
          '<div class="rzt-plot"><div class="rzt-ph"><span class="rzt-h" data-k="pNode"></span><span class="rzt-sub" data-k="pNodeS"></span></div><div class="rzt-ix-plot" data-cv="node"></div></div>' +
          '<div class="rzt-plot"><div class="rzt-ph"><span class="rzt-h"><span data-k="pAll"></span> <select class="rzt-sel rzt-sel-inline" data-in="focus"></select></span><span class="rzt-sub" data-k="pAllS"></span></div><div class="rzt-ix-plot" data-cv="all"></div></div>' +
        '</div>' +
        '<div class="rzt-plot" data-at="table"><div class="rzt-ph"><span class="rzt-h" data-k="pTab"></span></div>' +
          '<div class="rzt-ix-tbl"><table class="rzt-tbl"><thead><tr data-th></tr></thead><tbody data-tb></tbody></table></div>' +
          '<p class="rzt-size" data-k="tabNote"></p></div>' +
      '</div>' +
      '<aside class="rzt-rj" data-box="rj">' +
        '<div class="rzt-rj-head"><i></i><span data-k="rjHead"></span></div>' +
        '<div class="rzt-rj-box"><div class="rzt-rj-bubble" data-rj="bubble">' +
          '<span class="rzt-rj-badge">Dr RJ</span><span class="rzt-rj-step" data-rj="step"></span>' +
          '<div class="rzt-rj-say" data-rj="say" aria-live="polite"></div><div class="rzt-rj-act" data-rj="act"></div><div class="rzt-rj-dots" data-rj="dots" aria-hidden="true"></div>' +
        '</div><img class="rzt-rj-av" data-rj="av" alt="" aria-hidden="true" decoding="async"></div>' +
      '</aside>' +
    '</div>';

  // one method at the start: the guide's first step asks what a second one will do
  var DEF = { stage: 1, tf: 2, q: 0, n: 7, sel: 3, fitted: false, n2: 7, dir: 'x', pos: 0.5, focus: 'FEM1', on: { FEM1: true } };

  RZT.register('interp', function (root) {
    root.classList.add('rzt', 'rzt-on', 'rzt-ix-root');
    root.innerHTML = HTML;
    typesetDoc();

    // progress: read (blocks opened), ms (milestones), skip, pred (the option predicted), ack (explanation read)
    var P = ld(); ['read', 'ms', 'skip', 'pred', 'ack'].forEach(function (k) { if (!P[k] || typeof P[k] !== 'object') P[k] = {}; });
    if (P.v !== 2) { // progress saved before the predictions (v1.6): a milestone already reached counts as explained
      STEPS.forEach(function (st) { if (st.ms && P.ms[st.ms]) P.ack[st.id] = 1; });
      P.v = 2; if (Object.keys(P.ms).length) sv(P);
    }
    var S = JSON.parse(JSON.stringify(DEF)); S.par = {};
    M.METHODS.forEach(function (m) { S.par[m.id] = M.defaults(m.id); });
    restore(P.x);
    var lang = 'en', env = { C: U.readColors(root), fmt: fmtE }, R = { runs: [], s: [], exact: [] }, hintOpen = false;
    function q(sel) { return root.querySelector(sel); }
    function qa(sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
    function t(k) { return (T[lang] || T.en)[k] || T.en[k] || k; }
    function L(en, ms) { return lang === 'ms' ? ms : en; }
    function col(m) { return PAL[env.C.dark ? 'dark' : 'light'][m.col]; }
    function name(id) { return MNAME[id][lang === 'ms' ? 1 : 0]; }
    function fmtE(v) { if (v === null || v === undefined || isNaN(v)) return '—'; if (v === 0) return '0'; var a = Math.abs(v); if (a >= 0.01 && a < 1000) return String(+v.toPrecision(3)).replace(/^-/, '−'); return U.sci(v).replace(/^-/, '−'); }

    function restore(st) {
      if (!st || typeof st !== 'object') return;
      ['stage', 'tf', 'q', 'n', 'sel', 'fitted', 'n2', 'dir', 'pos', 'focus'].forEach(function (k) { if (st[k] !== undefined && typeof st[k] === typeof S[k]) S[k] = st[k]; });
      if (st.on && typeof st.on === 'object') { S.on = {}; M.METHODS.forEach(function (m) { if (st.on[m.id]) S.on[m.id] = true; }); }
      if (st.par) M.METHODS.forEach(function (m) { Object.keys(m.par).forEach(function (k) { var v = st.par[m.id] && st.par[m.id][k], p = m.par[k]; if (typeof v === 'number' && v >= p[1] && v <= p[2]) S.par[m.id][k] = v; }); });
      S.n = Math.min(21, Math.max(3, S.n | 0)); S.n2 = [5, 7, 9, 11].indexOf(S.n2) < 0 ? 7 : S.n2; S.sel = Math.min(S.n - 1, Math.max(0, S.sel | 0));
      S.tf = Math.min(TF.length - 1, Math.max(0, S.tf | 0)); if (S.stage !== 2) S.stage = 1; S.q = Math.min(S.stage === 1 ? 2 : 5, Math.max(0, S.q | 0));
      S.pos = Math.min(1, Math.max(0, S.pos)); if (S.dir !== 'y') S.dir = 'x';
    }
    function save() { P.x = JSON.parse(JSON.stringify(S)); sv(P); }
    function active() { return M.METHODS.filter(function (m) { return S.on[m.id]; }); }

    /* ── calculation ─────────────────────────────────────────── */
    function points1D(n, ids) { // uniform points + a point just left of every interior node and knot (to draw the jumps)
      var Mx = 20 * (n - 1) * Math.max(1, Math.round(12 / (n - 1))), x = [], uni = [], i, extra = {};
      for (i = 1; i < n - 1; i++) extra[(i / (n - 1) - 1e-9).toFixed(12)] = 1;
      if (ids.indexOf('NURBS') >= 0) {
        var Pd = Math.min(S.par.NURBS.p, n - 1), kn = X.SF.SF_NURBS_Knots(n, Pd, 1);
        for (i = Pd + 1; i < kn.length - Pd - 1; i++) extra[(kn[i] - 1e-9).toFixed(12)] = 1;
      }
      var all = [];
      for (i = 0; i <= Mx; i++) all.push([i / Mx, 1]);
      Object.keys(extra).forEach(function (k) { all.push([+k, 0]); });
      all.sort(function (a, b) { return a[0] - b[0]; });
      all.forEach(function (a) { x.push(a[0]); uni.push(a[1]); });
      return { x: x, uni: uni };
    }
    function compute() {
      var ids = active().map(function (m) { return m.id; }), tf = TF[S.tf];
      R.runs = []; R.err = null;
      try {
        if (S.stage === 1) {
          var Pt = points1D(S.n, ids);
          R.x = Pt.x; R.uni = Pt.uni; R.s = Pt.x;
          R.exact = Pt.x.map(function (x) { return tf[[1, 2, 4][S.q]](x, 0.5); });
          ids.forEach(function (id) { R.runs.push(M.run({ dim: 1, id: id, n: S.n, p: S.par[id], sel: S.sel, fitted: S.fitted, tf: tf, x: Pt.x, uni: Pt.uni, q: S.q })); });
        } else {
          var s = M.linspace(0, 1, 121), pts = s.map(function (v) { return S.dir === 'x' ? [v, S.pos] : [S.pos, v]; });
          R.x = s; R.uni = null; R.s = s;
          R.exact = pts.map(function (p) { return tf[S.q + 1](p[0], p[1]); });
          ids.forEach(function (id) { R.runs.push(M.run({ dim: 2, id: id, n: S.n2, p: S.par[id], sel: -1, fitted: S.fitted, tf: tf, points: pts, uni: null, q: S.q })); });
        }
      } catch (e) { R.err = String(e && e.message || e); }
    }

    /* ── drawing ─────────────────────────────────────────────── */
    var chFit = new Chart(q('[data-cv="fit"]'), env), chErr = new Chart(q('[data-cv="err"]'), env), chNode = new Chart(q('[data-cv="node"]'), env), chAll = new Chart(q('[data-cv="all"]'), env);
    // pointwise error |approximate − exact| on a log scale: at most 8 decades below the largest error; anything smaller (the
    // exact zeros of an interpolating method at its nodes, or a method that is exact) runs along the bottom edge
    function errSeries(F) {
      var hi = 0, lo = Infinity;
      var out = R.runs.map(function (r) {
        var m = M.method(r.id), raw = Array.from(r.approx, function (v, i) { var e = Math.abs(v - F[i]); if (isFinite(e)) { if (e > hi) hi = e; if (e > 0 && e < lo) lo = e; } return e; });
        return { label: name(r.id), color: col(m), dash: m.dash, x: R.s, raw: raw };
      });
      var top = Math.ceil(Math.log10(Math.max(hi, 1e-300)) - 1e-9), bot = Math.max(isFinite(lo) ? Math.floor(Math.log10(lo)) : top - 2, top - 8);
      if (!(hi > 0)) { top = -14; bot = -16; } else if (top - bot < 2) bot = top - 2;
      var floor = Math.pow(10, bot - 0.1); // at or below 10^bot: drawn just inside the bottom edge
      out.forEach(function (s) { s.y = s.raw.map(function (e) { return isFinite(e) ? Math.log10(Math.max(e, floor)) : NaN; }); });
      return { series: out, ylim: [bot - 0.2, top] };
    }
    function robust(series) { // limits that are not taken over by one wild curve
      var spans = [], lo = Infinity, hi = -Infinity;
      series.forEach(function (s) { var a = Infinity, b = -Infinity; s.y.forEach(function (v) { if (isFinite(v)) { if (v < a) a = v; if (v > b) b = v; } }); if (b >= a) spans.push([a, b]); });
      if (!spans.length) return [-1, 1];
      var w = spans.map(function (p) { return p[1] - p[0]; }).sort(function (a, b) { return a - b; }), med = w[Math.floor((w.length - 1) / 2)] || 1;
      spans.forEach(function (p) { var c = (p[0] + p[1]) / 2, half = Math.min((p[1] - p[0]) / 2, 2.5 * med); lo = Math.min(lo, c - half, Math.max(p[0], c - half)); hi = Math.max(hi, Math.min(p[1], c + half)); });
      if (!(hi > lo)) { lo -= 0.5; hi += 0.5; }
      var pad = 0.06 * (hi - lo); return [lo - pad, hi + pad];
    }
    function sitesAlong(r) { // nodes of the method along the plotted axis (B-spline: its control points)
      if (S.stage === 1) return r.sites;
      var k = S.dir === 'x' ? 0 : 1, seen = {}, out = [];
      r.sites.forEach(function (p) { if (!seen[p[k]]) { seen[p[k]] = 1; out.push(p[k]); } });
      return out.sort(function (a, b) { return a - b; });
    }
    var MKSVG = { circle: '<circle cx="17" cy="6" r="3.4"/>', square: '<rect x="13.6" y="2.6" width="6.8" height="6.8"/>', triangle: '<path d="M17 1.8 21 9.6H13z"/>',
      diamond: '<path d="M17 1.4 21.6 6 17 10.6 12.4 6z"/>', cross: '<path d="M13.6 2.6 20.4 9.4M20.4 2.6 13.6 9.4" fill="none" stroke-width="1.6"/>', plus: '<path d="M12.6 6H21.4M17 1.6V10.4" fill="none" stroke-width="1.6"/>' };
    function swatch(c, dash, mk, w) {
      return '<svg class="rzt-ix-sw" width="34" height="12" aria-hidden="true"><line x1="1" y1="6" x2="33" y2="6" stroke="' + c + '" stroke-width="' + (w || 2) + '" stroke-dasharray="' + (dash || []).join(' ') + '"/>' + (mk ? '<g fill="' + c + '" stroke="' + c + '">' + MKSVG[mk] + '</g>' : '') + '</svg>';
    }
    function draw() {
      var d1 = S.stage === 1, qn = d1 ? Q1[S.q] : Q2[S.q], nn = d1 ? N1[S.q] : N2[S.q], C = env.C;
      var xlab = d1 ? 'x' : (S.dir === 'x' ? 'x  (y = ' + S.pos.toFixed(2) + ')' : 'y  (x = ' + S.pos.toFixed(2) + ')');
      var nodes = M.linspace(0, 1, d1 ? S.n : S.n2);
      // 1. fit: every active method against the exact curve; the y-axis follows the exact curve (as in MAIN_CompareSF)
      var F = R.exact, fmin = Math.min.apply(null, F), fmax = Math.max.apply(null, F), amax = Math.max(Math.abs(fmin), Math.abs(fmax));
      var dd = Math.max(fmax - fmin, 0.1 * amax, 1e-9);
      var series = R.runs.map(function (r) { var m = M.method(r.id); return { label: name(r.id), color: col(m), dash: m.dash, mk: m.mk, mkx: sitesAlong(r), x: R.s, y: Array.from(r.approx) }; });
      series.push({ label: t('exact'), color: C.fg, dash: [5, 4], width: 1.6, x: R.s, y: F });
      chFit.draw({ series: series, xlim: [0, 1], ylim: [fmin - 0.25 * dd, fmax + 0.25 * dd], xlab: xlab, ylab: qn, nodes: nodes, sel: d1 ? S.sel : -1, aspect: 0.5,
        aria: t('pFit') + ': ' + TF[S.tf][0] + ', ' + qn });
      q('[data-out="cut"]').textContent = chFit.clipped ? t('cut') : '';
      var E = errSeries(F);
      chErr.draw({ series: E.series, xlim: [0, 1], ylim: E.ylim, logy: true, xlab: xlab, ylab: t('errLab') + ' ' + qn, nodes: nodes, sel: d1 ? S.sel : -1, aspect: 0.3,
        aria: t('pErr') + ': ' + TF[S.tf][0] + ', ' + qn });
      q('[data-lg="fit"]').innerHTML = series.map(function (s) { return '<span>' + swatch(s.color, s.dash, s.mk, s.width) + esc(s.label) + '</span>'; }).join('');
      // 2. the SF of the selected node, every active method; 3. every SF of one method (1D only)
      q('[data-box="shape"]').hidden = !d1;
      if (d1) {
        var s2 = R.runs.map(function (r) { var m = M.method(r.id), c = S.sel * r.per; return { label: name(r.id), color: col(m), dash: m.dash, mk: m.mk, mkx: r.sites, x: R.s, y: R.s.map(function (_, i) { return r.S[S.q][i][c]; }) }; });
        chNode.draw({ series: s2, xlim: [0, 1], ylim: robust(s2), xlab: 'x', ylab: nn + ', ' + L('node', 'nod') + ' ' + (S.sel + 1), nodes: nodes, sel: S.sel, aspect: 0.62, aria: t('pNode') });
        var fr = null; R.runs.forEach(function (r) { if (r.id === S.focus) fr = r; }); if (!fr && R.runs.length) { fr = R.runs[0]; S.focus = fr.id; }
        q('[data-in="focus"]').innerHTML = R.runs.map(function (r) { return '<option value="' + r.id + '"' + (r.id === S.focus ? ' selected' : '') + '>' + esc(name(r.id)) + '</option>'; }).join('');
        var s3 = [];
        if (fr) {
          var m3 = M.method(fr.id), c3 = col(m3), cs = S.sel * fr.per;
          for (var c = 0; c < fr.nd; c++) if (c !== cs) (function (c) {
            s3.push({ label: (fr.per > 1 && c % fr.per ? L('slope ', 'cerun ') : 'N') + (Math.floor(c / fr.per) + 1), color: c3, alpha: 0.4, width: 1.2, dash: fr.per > 1 && c % fr.per ? [4, 3] : [], quiet: fr.nd > 9, x: R.s, y: R.s.map(function (_, i) { return fr.S[S.q][i][c]; }) });
          })(c);
          s3.push({ label: nn + ' ' + (S.sel + 1), color: c3, width: 2.6, mk: m3.mk, mkx: fr.sites, x: R.s, y: R.s.map(function (_, i) { return fr.S[S.q][i][cs]; }) });
          s3.push({ label: 'Σ ' + nn, color: C.fg, dash: [5, 4], width: 1.4, x: R.s, y: R.s.map(function (_, i) { var v = 0; for (var c = 0; c < fr.nd; c += fr.per) v += fr.S[S.q][i][c]; return v; }) });
        }
        chAll.draw({ series: s3, xlim: [0, 1], ylim: robust(s3), xlab: 'x', ylab: nn, nodes: fr ? fr.sites : nodes, sel: S.sel, aspect: 0.62, aria: t('pAll') });
      }
      table();
    }
    // a column heading that opens its glossary entry in the notes (plain text when the notes are not on the page)
    function dtText(el) {
      var c = el.cloneNode(true);
      Array.prototype.forEach.call(c.querySelectorAll('[lang]'), function (s) { if (s.getAttribute('lang') !== lang) s.parentNode.removeChild(s); });
      return c.textContent.replace(/\s+/g, ' ').trim();
    }
    function gl(key, label) {
      var id = G.GLOSS[key], el = id && document.getElementById(id);
      return el ? '<a class="rzt-ix-gl" href="#' + id + '" data-gl="' + id + '" title="' + esc(t('gloss') + dtText(el)) + '">' + label + '</a>' : label;
    }
    function openDoc(el) { // open the block that holds el, bring el into view and mark it
      var d = el.tagName === 'DETAILS' ? el : el.closest('details'); if (d && !d.open) d.open = true;
      el.scrollIntoView({ block: 'center', behavior: window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      spotlight(el);
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
      try { el.focus({ preventScroll: true }); } catch (e) {}
    }
    function table() {
      var d1 = S.stage === 1, h = 1 / ((d1 ? S.n : S.n2) - 1), rows = '';
      q('[data-th]').innerHTML = '<th>' + t('thM') + '</th><th>' + gl('unknowns', t('thN')) + '</th><th>' + gl('pu', '<span class="rzt-ix-thn">partition of unity</span><span class="rzt-ix-thf">max |ΣN − 1|</span>') + '</th><th>' + gl('kd', '<span class="rzt-ix-thn">Kronecker delta</span><span class="rzt-ix-thf">max |N(xⱼ) − δᵢⱼ|</span>') + '</th><th>' +
        gl('support', d1 ? t('thSup') + ', ' + L('node', 'nod') + ' ' + (S.sel + 1) : 'support') + '</th><th>' + t('thErr') + ' ' + (d1 ? Q1[S.q] : Q2[S.q]) + '</th><th>' + gl('rcond', 'rcond') + '</th><th>ms</th><th>' + t('thNotes') + '</th>';
      R.runs.forEach(function (r) {
        var m = M.method(r.id), notes = [];
        if (r.rcond !== null && r.rcond < 1e-12) notes.push(L('matrix close to singular', 'matriks hampir singular'));
        if (r.nskip) notes.push(r.nskip + L(' points skipped: increase r or h', ' titik dilangkau: besarkan r atau h'));
        if (r.fitted) notes.push(L('parameters solved', 'parameter diselesaikan'));
        if (r.id === 'HERM') notes.push(L('uses u and its slope at the nodes', 'guna u dan cerunnya di nod'));
        if (r.id === 'NURBS') notes.push(L('control points at the Greville abscissae', 'control point di Greville abscissae'));
        if (r.id === 'RBF') notes.push(L('dc × 5 inside SF_RBF', 'dc × 5 di dalam SF_RBF'));
        var sup = d1 ? fmtE(M.support(r.S[0], S.sel * r.per, R.x, R.uni, 1e-6) / h) : '—';
        rows += '<tr><td><i class="rzt-ix-dot" style="background:' + col(m) + '"></i>' + esc(name(r.id)) + '</td><td>' + r.nd + '</td><td>' + fmtE(r.PU) + '</td><td>' + fmtE(r.KD) + '</td><td>' + sup + '</td><td><b>' + fmtE(r.err) + '</b>' + (r.relative ? '' : ' abs') + '</td><td>' + (r.rcond === null ? '—' : fmtE(r.rcond)) + '</td><td>' + (r.ms < 10 ? r.ms.toFixed(1) : Math.round(r.ms)) + '</td><td class="rzt-ix-notes">' + notes.join('; ') + '</td></tr>';
      });
      if (!R.runs.length) rows = '<tr><td colspan="9">' + L('Switch on at least one method.', 'Hidupkan sekurang-kurangnya satu kaedah.') + '</td></tr>';
      if (R.err) rows = '<tr><td colspan="9">' + L('The calculation stopped: ', 'Kiraan terhenti: ') + esc(R.err) + '</td></tr>';
      q('[data-tb]').innerHTML = rows;
    }

    /* ── controls ────────────────────────────────────────────── */
    function seg(name, items, cur) {
      q('[data-seg="' + name + '"]').innerHTML = items.map(function (it) { return '<button type="button" data-v="' + it[0] + '" aria-pressed="' + (String(it[0]) === String(cur)) + '">' + esc(it[1]) + '</button>'; }).join('');
    }
    function methodsUI() {
      var d1 = S.stage === 1, fam = { fem: t('famFem'), iga: t('famIga'), mf: t('famMf') }, last = '', html = '';
      M.METHODS.forEach(function (m) {
        if (m.fam !== last) { html += '<div class="rzt-ix-fam">' + fam[m.fam] + '</div>'; last = m.fam; }
        var on = !!S.on[m.id], pars = '';
        Object.keys(m.par).forEach(function (k) {
          var p = m.par[k], fixed = !d1 && (k === 'm' || k === 'k' || k === 'w'), v = S.par[m.id][k];
          var fx = !d1 && k === 'm' ? (m.id === 'RPIM' ? '5 × 5' : '6') : !d1 && k === 'k' ? '6' : !d1 && k === 'w' ? '1' : null;
          pars += '<label class="rzt-ix-par' + (fixed ? ' is-off' : '') + '"><span>' + esc(PARL[k][lang === 'ms' ? 1 : 0]) + '</span><output>' + (fixed ? fx + ' <em>' + t('fixed2d') + '</em>' : v) + '</output>' +
            '<input class="rzt-rng" type="range" min="' + p[1] + '" max="' + p[2] + '" step="' + p[3] + '" value="' + v + '" data-m="' + m.id + '" data-k="' + k + '"' + (fixed ? ' disabled' : '') + ' aria-label="' + esc(name(m.id) + ': ' + PARL[k][lang === 'ms' ? 1 : 0]) + '"></label>';
        });
        html += '<div class="rzt-ix-m' + (on ? ' is-on' : '') + '" data-mrow="' + m.id + '"><label class="rzt-ix-msw"><input type="checkbox" data-m="' + m.id + '"' + (on ? ' checked' : '') + '>' + swatch(col(m), m.dash, m.mk, 2.2) + '<b>' + esc(name(m.id)) + '</b><code>' + esc(m.code) + '</code></label>' + (on && pars ? '<div class="rzt-ix-pars">' + pars + '</div>' : '') + '</div>';
      });
      q('[data-box="methods"]').innerHTML = html;
    }
    function controlsUI() {
      var d1 = S.stage === 1;
      seg('stage', [[1, t('st1')], [2, t('st2')]], S.stage);
      q('[data-in="tf"]').innerHTML = TF.map(function (f, i) { var d = TFL[f[0]]; return '<option value="' + i + '"' + (i === S.tf ? ' selected' : '') + '>' + f[0] + ': ' + d[0] + ' (' + (lang === 'ms' ? d[2] : d[1]) + ')</option>'; }).join('');
      q('[data-out="tfnote"]').textContent = d1 ? t('tf1d') : t('tf2d');
      seg('q', (d1 ? Q1 : Q2).map(function (v, i) { return [i, v]; }), S.q);
      seg('fitted', [[0, t('parU')], [1, t('parS')]], S.fitted ? 1 : 0);
      seg('dir', [['x', t('alongx')], ['y', t('alongy')]], S.dir);
      var n = q('[data-in="n"]'); n.min = d1 ? 3 : 5; n.max = d1 ? 21 : 11; n.step = d1 ? 1 : 2; n.value = d1 ? S.n : S.n2;
      q('[data-out="n"]').textContent = d1 ? S.n : S.n2 + ' × ' + S.n2;
      q('[data-box="sel"]').hidden = !d1; q('[data-box="line"]').hidden = d1;
      var sl = q('[data-in="sel"]'); sl.max = S.n; sl.value = S.sel + 1; q('[data-out="sel"]').textContent = S.sel + 1;
      q('[data-in="pos"]').value = S.pos; q('[data-out="pos"]').textContent = (S.dir === 'x' ? 'y = ' : 'x = ') + S.pos.toFixed(2);
      methodsUI();
    }
    var timer = 0;
    function refresh(full) {
      if (full) controlsUI();
      clearTimeout(timer); // a timer, not requestAnimationFrame: a page in a background tab still finishes its calculation
      timer = setTimeout(function () { compute(); draw(); milestones(); save(); }, 12);
    }
    function resetS() { S = JSON.parse(JSON.stringify(DEF)); S.par = {}; M.METHODS.forEach(function (m) { S.par[m.id] = M.defaults(m.id); }); x4from7 = false; refresh(true); }
    function set(k, v) { S[k] = v; if (k === 'stage' && v === 1 && S.q > 2) S.q = 0; if (S.sel > S.n - 1) S.sel = S.n - 1; refresh(true); }

    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-seg] button');
      if (b) {
        var g = b.parentNode.getAttribute('data-seg'), v = b.getAttribute('data-v');
        if (g === 'stage') set('stage', +v); else if (g === 'q') set('q', +v); else if (g === 'fitted') set('fitted', v === '1'); else if (g === 'dir') set('dir', v);
        return;
      }
      if (e.target.closest('[data-act="reset"]')) { resetS(); return; }
      var gle = e.target.closest('[data-gl]');
      if (gle) { var gt = document.getElementById(gle.getAttribute('data-gl')); if (gt) { e.preventDefault(); openDoc(gt); } return; }
      var a = e.target.closest('[data-rj-act]');
      if (a) {
        var act = a.getAttribute('data-rj-act'), cur = STEPS[current()];
        if (act === 'go') go();
        else if (act === 'hint') { hintOpen = !hintOpen; paint(); var hb = q('[data-rj-act="hint"]'); if (hb) try { hb.focus({ preventScroll: true }); } catch (e2) {} }
        else if (act === 'skip') { if (cur) { P.skip[cur.id] = 1; sv(P); hintOpen = false; paint(); focusAct(); } }
        else if (act === 'pred') { // the prediction is kept; a milestone already met counts at once
          if (cur && cur.ask) { P.pred[cur.id] = +a.getAttribute('data-v'); sv(P); hintOpen = false; milestones(); paint(); focusAct(); }
        }
        else if (act === 'ack') { if (cur) { P.ack[cur.id] = 1; sv(P); hintOpen = false; paint(); focusAct(); } }
        else if (act === 'back') { P.skip = {}; sv(P); paint(); focusAct(); }
        else if (act === 'again') { // a fresh start: the progress, the tool's starting settings, and the reading steps' blocks closed again
          P.read = {}; P.ms = {}; P.skip = {}; P.pred = {}; P.ack = {}; sv(P); hintOpen = false;
          STEPS.forEach(function (st) { (st.read || []).forEach(function (id) { var d = docEl(id); if (d) d.open = false; }); });
          resetS(); paint(); focusAct();
        }
      }
    });
    root.addEventListener('change', function (e) {
      var el = e.target;
      if (el.matches('[data-in="tf"]')) set('tf', +el.value);
      else if (el.matches('[data-in="focus"]')) { S.focus = el.value; refresh(false); }
      else if (el.type === 'checkbox' && el.getAttribute('data-m')) {
        var id = el.getAttribute('data-m'); if (el.checked) S.on[id] = true; else delete S.on[id];
        refresh(true);
        var again = q('[data-mrow="' + id + '"] input[type=checkbox]'); if (again) again.focus();
      }
    });
    root.addEventListener('input', function (e) {
      var el = e.target, k = el.getAttribute('data-in');
      if (k === 'n') { if (S.stage === 1) { S.n = +el.value; if (S.sel > S.n - 1) S.sel = S.n - 1; } else S.n2 = +el.value; refresh(true); }
      else if (k === 'sel') { S.sel = +el.value - 1; q('[data-out="sel"]').textContent = el.value; refresh(false); }
      else if (k === 'pos') { S.pos = +el.value; q('[data-out="pos"]').textContent = (S.dir === 'x' ? 'y = ' : 'x = ') + S.pos.toFixed(2); refresh(false); }
      else if (el.type === 'range' && el.getAttribute('data-m')) { S.par[el.getAttribute('data-m')][el.getAttribute('data-k')] = +el.value; el.previousElementSibling.textContent = el.value; refresh(false); }
    });

    /* ── Dr RJ: the scripted guide ───────────────────────────── */
    function docEl(id) { return document.getElementById('ix-' + id); }
    function reached(st) { // the blocks are read, or the milestone is met
      if (st.read) {
        var there = st.read.filter(function (id) { return docEl(id); });
        if (!there.length) return true; // the explanation blocks are not on this page
        return there.filter(function (id) { return P.read[id]; }).length >= Math.min(st.need || there.length, there.length);
      }
      return !!P.ms[st.ms];
    }
    // a step with a prediction is done once its explanation has been read as well: predict, observe, explain
    function stepDone(st) { return reached(st) && (!st.ask || !!P.ack[st.id]); }
    function predicted(st) { var v = st.ask && P.pred[st.id]; return typeof v === 'number' && !!st.ask.opts[v]; }
    function focusAct() { var f = q('[data-rj="act"] button'); if (f) try { f.focus({ preventScroll: true }); } catch (e) {} }
    function current() { for (var i = 0; i < STEPS.length; i++) if (!stepDone(STEPS[i]) && !P.skip[STEPS[i].id]) return i; return -1; }
    var av = q('[data-rj="av"]');
    function pose(p) {
      var f = POSE[p]; if (!f || av.getAttribute('data-pose') === f) return;
      av.setAttribute('data-pose', f); av.classList.add('is-swap');
      setTimeout(function () { av.src = BASE + 'assets/avatar/' + f + '.webp'; av.classList.remove('is-swap'); }, 110);
    }
    av.addEventListener('error', function () { av.hidden = true; });
    function paint() {
      var i = current(), k = lang === 'ms' ? 1 : 0, say = q('[data-rj="say"]'), act = q('[data-rj="act"]'), bub = q('[data-rj="bubble"]');
      q('[data-rj="dots"]').innerHTML = STEPS.map(function (st, j) { return '<i class="' + (stepDone(st) ? 'is-done' : P.skip[st.id] ? 'is-skip' : j === i ? 'is-cur' : '') + '"></i>'; }).join('');
      if (i < 0) {
        var all = STEPS.every(stepDone);
        say.textContent = all ? t('done') : t('ended');
        act.innerHTML = '<button type="button" class="rzt-btn" data-rj-act="' + (all ? 'again' : 'back') + '">' + t(all ? 'again' : 'back') + '</button>';
        q('[data-rj="step"]').textContent = ''; bub.className = 'rzt-rj-bubble' + (all ? ' is-ok' : ''); pose(all ? 'cheer' : 'crossed'); return;
      }
      var st = STEPS[i], A = st.ask, has = predicted(st), pr = has ? P.pred[st.id] : -1;
      q('[data-rj="step"]').textContent = t('step') + ' ' + (i + 1) + ' / ' + STEPS.length;
      if (A && reached(st)) { // 3. explain what the reader saw, against the prediction
        var right = has && pr === A.ok;
        say.innerHTML = (has ? '<span class="rzt-rj-pred">' + esc(right ? t('predRight') : U.fill(t('predWrong'), { p: A.opts[pr][k] })) + '</span>' : '') + esc(A.why[k]);
        act.innerHTML = '<button type="button" class="rzt-btn rzt-primary" data-rj-act="ack">' + t('next') + '</button>';
        bub.className = 'rzt-rj-bubble' + (right ? ' is-ok' : '');
        pose(right ? 'thumbs' : has ? 'think' : 'ok');
        return;
      }
      if (A && !has) { // 1. predict first: the task is shown only after a choice
        say.innerHTML = (st.intro ? '<span class="rzt-rj-intro">' + esc(st.intro[k]) + '</span>' : '') + '<span class="rzt-rj-q">' + esc(A.q[k]) + '</span>';
        act.innerHTML = '<div class="rzt-rj-opts" role="group" aria-label="' + esc(t('predQ')) + '">' +
          A.opts.map(function (o, j) { return '<button type="button" class="rzt-btn" data-rj-act="pred" data-v="' + j + '">' + esc(o[k]) + '</button>'; }).join('') + '</div>' +
          '<button type="button" class="rzt-btn rzt-rj-link" data-rj-act="skip">' + t('skip') + '</button>';
        bub.className = 'rzt-rj-bubble is-new';
        pose(st.intro ? 'offer' : 'think');
        return;
      }
      // 2. the task (with the prediction recalled), or a reading step
      say.innerHTML = (has ? '<span class="rzt-rj-pred">' + esc(t('predYours') + A.opts[pr][k]) + '</span>' : '') + esc(st.text[k]) +
        (hintOpen && st.hint ? '<span class="rzt-rj-hint">' + esc(st.hint[k]) + '</span>' : '');
      act.innerHTML = '<button type="button" class="rzt-btn rzt-primary" data-rj-act="go">' + t('goto') + ': ' + esc(st.label[k]) + '</button>' +
        (st.hint ? '<button type="button" class="rzt-btn" data-rj-act="hint" aria-expanded="' + hintOpen + '">' + t('hint') + '</button>' : '') +
        '<button type="button" class="rzt-btn rzt-rj-link" data-rj-act="skip">' + t('skip') + '</button>';
      bub.className = 'rzt-rj-bubble is-new';
      pose(hintOpen ? 'think' : 'present');
    }
    function spotlight(el) { el.classList.remove('rzt-coach'); void el.offsetWidth; el.classList.add('rzt-coach'); setTimeout(function () { el.classList.remove('rzt-coach'); }, 4200); }
    function go() {
      var st = STEPS[current()]; if (!st) return;
      var p = st.go.split(':'), el = null, doc = p[0] === 'doc';
      if (doc) {
        el = docEl(p[1]);
        if (el) {
          var d = el.tagName === 'DETAILS' ? el : el.closest('details');
          if (d && !d.open) d.open = true;
          else if (d && st.read && st.read.indexOf(p[1]) >= 0 && !P.read[p[1]]) { P.read[p[1]] = 1; sv(P); hintOpen = false; paint(); } // already open: no toggle event comes
        }
      } else el = q('[data-at="' + p[1] + '"]');
      pose('ok');
      if (el) {
        // a block of the notes is taller than the screen: show its top (summary, source, Try button), not its middle
        el.scrollIntoView({ block: doc ? 'start' : 'center', behavior: window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        spotlight(el);
        var f = el.querySelector && el.querySelector(doc ? 'summary' : 'summary, button, select, input'); if (f) try { f.focus({ preventScroll: true }); } catch (e) {}
      }
    }
    // the explanation blocks: opening one counts as reading it
    STEPS.forEach(function (st) { (st.read || []).forEach(function (id) {
      var d = docEl(id); if (!d) return;
      d.addEventListener('toggle', function () { if (d.open && !P.read[id]) { P.read[id] = 1; sv(P); hintOpen = false; paint(); } });
    }); });
    function milestone(id) {
      if (P.ms[id] || MILESTONES.indexOf(id) < 0) return;
      var st = null; STEPS.forEach(function (s) { if (s.ms === id) st = s; });
      if (st && st.ask && !predicted(st)) return; // met before the prediction: it counts once the reader has predicted
      P.ms[id] = 1; sv(P); hintOpen = false; paint();
      if (st && st.ask) return; // paint() now explains the result
      q('[data-rj="bubble"]').className = 'rzt-rj-bubble is-ok'; pose('thumbs');
      clearTimeout(milestone.t); milestone.t = setTimeout(paint, 2600);
    }
    // a milestone checks the settings that the numbers in its explanation need (guide.js, test/interp-guide.test.mjs)
    var x4from7 = false; // x4 compares 7 nodes with 13: the reader has seen SPH in du/dx at 7 nodes first
    function milestones() {
      var on = S.on, d1 = S.stage === 1;
      if (d1 && on.FEM1 && on.FEM2 && TF[S.tf][0] === 'trig' && S.q === 0 && S.n === 7) milestone('x1');
      if (d1 && on.FEMLG && TF[S.tf][0] === 'runge' && S.q === 0 && S.n >= 13) milestone('x2');
      if (d1 && !S.fitted && (on.EFG || on.RKPM || on.SPH)) milestone('x3');
      var x4 = d1 && on.SPH && S.q === 1 && TF[S.tf][0] === 'trig' && S.par.SPH.hs === M.defaults('SPH').hs;
      if (x4 && S.n === 7) x4from7 = true;
      if (x4 && x4from7 && S.n >= 13) milestone('x4');
      if (d1 && on.NURBS && S.fitted && S.q === 0 && S.n === 7 && TF[S.tf][0] === 'trig' && S.par.NURBS.p === M.defaults('NURBS').p && S.par.NURBS.w === M.defaults('NURBS').w) milestone('x5');
      // x6: FEM linear and u, on a line between two rows (or columns) of nodes: not the centre, not any grid line of the nodes
      if (!d1 && on.FEM1 && S.q === 0 && Math.abs(S.pos * (S.n2 - 1) - Math.round(S.pos * (S.n2 - 1))) > 1e-9) milestone('x6');
    }

    /* ── "Try it in the tool": a button at the top of an explanation block ── */
    // added when the tool mounts, so the page content stays as it is; the labels follow the page language like the notes
    function tryIt(id) {
      var tr = G.TRY[id]; if (!tr) return;
      S.stage = 1; S.tf = tr.tf; S.q = tr.q; S.n = tr.n; S.fitted = !!tr.fitted; S.sel = Math.floor((tr.n - 1) / 2);
      S.on = {}; tr.on.forEach(function (m) { S.on[m] = true; S.par[m] = M.defaults(m); }); S.focus = tr.on[0];
      refresh(true);
      var el = q('[data-at="plot"]');
      el.scrollIntoView({ block: 'start', behavior: window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      spotlight(el);
      try { el.focus({ preventScroll: true }); } catch (e) {}
    }
    Object.keys(G.TRY).forEach(function (id) {
      var d = docEl(id), box = d && d.querySelector(':scope > div'); if (!box || box.querySelector('.rzt-ix-try')) return;
      var tr = G.TRY[id], p = document.createElement('p'), src = box.querySelector(':scope > .rzt-ix-src');
      p.className = 'rzt-ix-try';
      p.innerHTML = '<button type="button"><span lang="en">Try it in the tool</span><span lang="ms">Cuba dalam alatan</span></button>' +
        '<span><span lang="en">' + esc(tr.say[0]) + '</span><span lang="ms">' + esc(tr.say[1]) + '</span></span>';
      box.insertBefore(p, src ? src.nextSibling : box.firstChild);
      p.querySelector('button').addEventListener('click', function () { tryIt(id); });
    });

    /* ── language, theme, size ───────────────────────────────── */
    function applyLang() {
      var b = document.body && document.body.getAttribute('data-rzlang'); lang = b === 'ms' ? 'ms' : 'en';
      qa('[data-k]').forEach(function (el) { if (el.closest('[data-box="methods"]')) return; var k = el.getAttribute('data-k'); if (T.en[k]) el.textContent = t(k); });
      q('[data-box="rj"]').setAttribute('aria-label', t('rjHead')); q('[data-at="plot"]').setAttribute('aria-label', t('pFit'));
      controlsUI(); paint();
      if (R.runs.length || R.err) draw();
    }
    applyLang();
    refresh(true);
    if ('ResizeObserver' in window) { var rw = 0; new ResizeObserver(function () { var w = root.clientWidth; if (w !== rw) { rw = w; if (R.s.length) draw(); } }).observe(root); }
    else window.addEventListener('resize', function () { if (R.s.length) draw(); });
    function themeChanged() { env.C = U.readColors(root); methodsUI(); if (R.s.length) draw(); }
    var mo = new MutationObserver(function (list) {
      // a language switch and a theme switch can arrive in the same batch: handle both
      var langCh = list.some(function (m) { return m.attributeName === 'data-rzlang'; }), other = list.some(function (m) { return m.attributeName !== 'data-rzlang'; });
      if (other) env.C = U.readColors(root);
      if (langCh) applyLang(); else if (other) themeChanged();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    if (document.body) mo.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-rzlang', 'data-theme'] });
    if (window.matchMedia) { var mq = window.matchMedia('(prefers-color-scheme: dark)'); (mq.addEventListener ? mq.addEventListener('change', themeChanged) : mq.addListener(themeChanged)); }
  });
})();
