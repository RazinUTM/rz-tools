// Build the single-file bundle and the demo page.
//   dist/rz-tools.js      readable bundle (CSS injected at load time)
//   dist/rz-tools.min.js  minified bundle, the file the website loads
//   demo/<tool>.html      standalone demo pages that load ../dist/rz-tools.js
// Usage: npm run build
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { minify } from 'terser';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const pkg = JSON.parse(read('./package.json'));
const V = pkg.version;

// Order matters: registry first, then each tool's core and UI, then boot.
const SHARED = ['src/registry.js', 'src/shared.js'];
const TOOLS = [
  { name: 'mls', files: ['src/mls/core.js', 'src/mls/ui.js'] },
  { name: 'fem2d', files: ['src/fem/core.js', 'src/fem/ui.js'] },
  { name: 'bar1d', files: ['src/bar/core.js', 'src/bar/ui.js'] },
  { name: 'efg2d', files: ['src/efg/core.js', 'src/efg/ui.js'] },
  { name: 'nrpim2d', files: ['src/nurbs/core.js', 'src/nurbs/view.js', 'src/nrpim/core.js', 'src/nrpim/ui.js'] },
  { name: 'ndm2d', files: ['src/ndm/core.js', 'src/ndm/ui.js'] },
  // uses RZNURBS and RZNURBS.view, loaded above with nrpim2d
  { name: 'nurbs2d', files: ['src/geo/core.js', 'src/geo/ui.js'] },
  // uses RZNURBS, RZNURBS.view and RZGEO, loaded above
  { name: 'form2d', files: ['src/form/core.js', 'src/form/math.js', 'src/form/notes.js', 'src/form/notes-content.js', 'src/form/python.js', 'src/form/ui.js'] },
  // Interpolation Functions Explorer: shape functions of FEM, meshfree methods and IGA, with the guide Dr RJ (avatar poses in assets/avatar/)
  { name: 'interp', files: ['src/interp/core.js', 'src/interp/guide.js', 'src/interp/ui.js'] },
];

const css = read('./src/base.css');
const injectCss =
  "(function(){if(document.getElementById('rzt-css'))return;var s=document.createElement('style');" +
  "s.id='rzt-css';s.textContent=" + JSON.stringify(css) + ";(document.head||document.documentElement).appendChild(s);})();\n";

const banner = `/*! rz-tools v${V} | A. R. Zainal Abidin, Universiti Teknologi Malaysia | https://github.com/RazinUTM/rz-tools */\n`;
const boot =
  `window.RZTools.version='${V}';\n` +
  "if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',window.RZTools.boot);else window.RZTools.boot();\n";

// KaTeX stylesheet (MIT, src/form/KATEX-LICENSE) carried inside the bundle so the Formulation and Discretization Explorer needs no <link>;
// its fonts are fetched from jsDelivr at the pinned version
const KATEX_V = '0.16.11';
const katexCss = read('./src/form/katex.min.css').replace(/url\(fonts\//g, 'url(https://cdn.jsdelivr.net/npm/katex@' + KATEX_V + '/dist/fonts/');
const katexJs = 'window.RZTools._katexCss=' + JSON.stringify(katexCss) + ';\n';
// the template of the Python script of a formulation (cut for the chosen pairing by src/form/python.js)
const pyJs = 'window.RZFORM._py=' + JSON.stringify(read('./src/form/python-template.py')) + ';\n';
const pre = { 'src/form/ui.js': katexJs, 'src/form/python.js': pyJs };
const body = [...SHARED, ...TOOLS.flatMap((t) => t.files)].map((f) => (pre[f] || '') + read('./' + f)).join('\n');
const notice = `/*! 2D NURBS-based Geometry Explorer (nurbs2d): © 2026 Universiti Teknologi Malaysia - All Rights Reserved. Copyright filing no. LY2026E09924. */\n`
  + `/*! 2D Formulation and Discretization Explorer (form2d): © 2026 Universiti Teknologi Malaysia - All Rights Reserved. */\n`
  + `/*! Interpolation Functions Explorer (interp): © 2026 Universiti Teknologi Malaysia - All Rights Reserved. The avatar of Dr RJ is a likeness of the author and may not be reused. */\n`;
const bundle = banner + notice + injectCss + body + '\n' + boot;

const min = await minify(bundle, {
  compress: { passes: 2 },
  mangle: true,
  format: { comments: /^!/ },
});
if (min.error) throw min.error;
// both bundles are also inlined into <script> blocks (site previews, copyright attachments): a literal "</script" or "<!--"
// anywhere in the code would end that block early and show the rest of the file as text
for (const [name, code] of [['dist/rz-tools.js', bundle], ['dist/rz-tools.min.js', min.code]]) {
  const bad = code.match(/<\/script|<!--/i);
  if (bad) throw new Error(`${name} contains "${bad[0]}" at offset ${bad.index}: escape it as "<\\/script" (or "<\\!--") in the source`);
}

mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./dist/rz-tools.js', import.meta.url), bundle);
writeFileSync(new URL('./dist/rz-tools.min.js', import.meta.url), min.code);

// Demo pages: one per tool, from a shared template
const DEMOS = {
  mls: { title: 'MLS Approximation Explorer', eyebrow: 'Meshfree methods', doc: 'src/mls/doc.html',
    desc: 'Interactive Moving Least Squares (MLS) approximation explorer: dilation parameter, basis, weight function, shape functions and error sweep.',
    en: 'Change the dilation parameter &alpha;, the basis and the weight function, and watch how the Moving Least Squares approximation, its shape functions and its error respond. The sweep finds the &alpha; that minimises the error for your current settings.',
    ms: 'Ubah dilation parameter &alpha;, basis dan weight function, dan lihat bagaimana Moving Least Squares approximation, shape functions dan ralatnya bertindak balas. Sweep mencari &alpha; yang meminimumkan ralat bagi tetapan semasa anda.' },
  fem2d: { title: '2D Plane Stress FEM Explorer', eyebrow: 'Finite element method', doc: 'src/fem/doc.html',
    desc: 'Interactive 2D plane stress finite element solver with T3, Q4, QM6 and Q8 elements, stress contours, exact benchmarks and convergence studies.',
    en: 'Solve three classic plane stress benchmarks with four element types, then compare the stresses and deflections with the exact solutions. See shear locking, stress averaging, mesh distortion and convergence rates for yourself.',
    ms: 'Selesaikan tiga benchmark plane stress klasik dengan empat jenis element, kemudian bandingkan tegasan dan pesongan dengan exact solution. Lihat sendiri shear locking, purata tegasan, herotan mesh dan kadar convergence.' },
  bar1d: { title: '1D Bar FEM Explorer', eyebrow: 'Finite element method', doc: 'src/bar/doc.html',
    desc: 'Interactive 1D axial bar finite element solver: tip and distributed loads, tapered section, linear and quadratic elements, exact solution and convergence.',
    en: 'An axially loaded bar, fixed at one end. Change the material, geometry, loads and mesh, and compare the finite element displacement and stress with the exact solution.',
    ms: 'Bar yang dibebankan secara paksi, ditetapkan pada satu hujung. Ubah bahan, geometri, beban dan mesh, dan bandingkan sesaran dan tegasan finite element dengan exact solution.' },
  efg2d: { title: '2D Meshfree EFG Explorer', eyebrow: 'Meshfree methods', doc: 'src/efg/doc.html',
    desc: 'Interactive 2D Element-Free Galerkin solver with MLS shape functions, penalty and Nitsche boundary conditions, and a comparison with finite elements on exact benchmarks.',
    en: 'Solve the same plane stress benchmarks with the Element-Free Galerkin method: nodes only, no elements. Change the basis, the dilation parameter, the integration and the treatment of the boundary conditions, and compare the accuracy with finite elements on the same nodes.',
    ms: 'Selesaikan benchmark plane stress yang sama dengan Element-Free Galerkin method: nod sahaja, tanpa element. Ubah basis, dilation parameter, kamiran dan rawatan syarat sempadan, dan bandingkan ketepatannya dengan finite element pada nod yang sama.' },
  nrpim2d: { title: '2D N-RPIM Explorer', eyebrow: 'Meshfree methods · NURBS', doc: 'src/nrpim/doc.html',
    desc: 'Interactive 2D N-RPIM solver: exact NURBS geometry with radial point interpolation (MQ or TPS), the parameter space beside the physical domain, and a comparison with finite elements.',
    en: 'NURBS describe the geometry exactly; radial point interpolation, built in the NURBS parameter space, approximates the displacements. Follow a point from the parameter space to the physical domain, change the radial basis function and the support, and compare the accuracy with finite elements on the same nodes.',
    ms: 'NURBS memerihalkan geometri secara exact; radial point interpolation, yang dibina dalam ruang parameter NURBS, menganggarkan sesaran. Jejaki satu titik dari ruang parameter ke domain fizikal, ubah radial basis function dan support, dan bandingkan ketepatannya dengan finite element pada nod yang sama.' },
  ndm2d: { title: '2D NDM Explorer', eyebrow: 'Meshfree methods · NURBS', doc: 'src/ndm/doc.html',
    desc: 'Interactive NURBS-Divergence-Meshless (NDM) solver for steady heat conduction: cell equations from the divergence theorem in the NURBS parameter space, MLS or RBF approximation, direct Dirichlet conditions, and a comparison with finite elements.',
    en: 'The divergence theorem turns the heat equation over each cell into four line integrals, and NURBS make every cell a rectangle in the parameter space, so each normal is simply (0, ±1) or (±1, 0). Inspect the equation of any cell, switch between MLS and RBF, let the cells overlap, and compare the accuracy with finite elements.',
    ms: 'Teorem divergence menukar persamaan haba bagi setiap cell kepada empat line integral, dan NURBS menjadikan setiap cell segi empat tepat dalam ruang parameter, jadi setiap normal hanyalah (0, ±1) atau (±1, 0). Teliti persamaan mana-mana cell, tukar antara MLS dan RBF, biarkan cell bertindih, dan bandingkan ketepatannya dengan finite element.' },
  nurbs2d: { title: '2D NURBS-based Geometry Explorer', eyebrow: 'Isogeometric analysis · NURBS', doc: 'src/geo/doc.html',
    desc: 'Interactive NURBS geometry explorer: drag control points, change weights, refine by knot insertion and degree elevation, and compare exact NURBS with B-splines and Lagrange finite element meshes.',
    en: 'Drag the control points and change the weights of a NURBS patch, and see why a few numbers describe a circle, an annulus or a fan blade exactly. Add control points by knot insertion or degree elevation without moving the shape, then switch to a B-spline, a finite element mesh or a meshfree node cloud and measure what is lost.',
    ms: 'Seret control points dan ubah weight bagi satu patch NURBS, dan lihat mengapa beberapa nombor sahaja dapat memerihalkan bulatan, anulus atau bilah kipas secara exact. Tambah control points melalui knot insertion atau degree elevation tanpa menggerakkan bentuk, kemudian tukar kepada B-spline, mesh finite element atau awan nod meshfree dan ukur apa yang hilang.' },
  form2d: { title: '2D Formulation and Discretization Explorer', eyebrow: 'From the PDE to the matrix system', doc: 'src/form/doc.html', fold: true,
    desc: 'Interactive derivation from a PDE (heat conduction or plane stress) to its matrix system: Galerkin weak form or divergence theorem, NURBS, finite element or meshfree geometry and field, with the integration cells, one cell\u2019s local matrix and the sparsity pattern drawn.',
    en: 'Choose the problem, the integral form, how the geometry is represented and how the field is interpolated, and follow the derivation from the strong form to the matrix system, step by step, with the numbers of your model. The tool assembles the system but does not solve it: the point is to see how NURBS, finite elements and meshfree shape functions enter the same equations. For every choice, a detailed derivation with a worked example can be saved as a PDF or a LaTeX file, and a Python script rebuilds the same system, checks it against the tool and goes one step further: it solves the system and plots the field.',
    ms: 'Pilih masalah, integral form, cara geometri diwakili dan cara field diinterpolasi, dan ikuti derivation daripada strong form hingga matrix system, langkah demi langkah, dengan nombor model anda. Tool ini meng-assemble sistem tetapi tidak menyelesaikannya: tujuannya ialah melihat bagaimana NURBS, finite element dan shape functions meshfree masuk ke dalam persamaan yang sama. Bagi setiap pilihan, derivation terperinci dengan contoh berangka boleh disimpan sebagai PDF atau fail LaTeX, dan skrip Python membina semula sistem yang sama, menyemaknya dengan tool dan melangkah setapak lagi: menyelesaikan sistem itu dan memplot field.' },
  interp: { title: 'Interpolation Functions Explorer', eyebrow: 'Finite elements · Meshfree methods · IGA', doc: 'src/interp/doc.html',
    desc: 'Interactive comparison of the interpolation (shape) functions of finite elements, meshfree methods and isogeometric analysis: Lagrange, Hermite, PIM, RBF, RPIM, MLS, RKPM, SPH and B-spline / NURBS, with their derivatives, on nine test functions in 1D and along a line through a plate.',
    en: 'How finite elements, meshfree methods and isogeometric analysis build their interpolation (shape) functions, and what each choice costs. Switch methods on and off, pick a test function and a derivative, and read the partition of unity, the Kronecker delta, the support and the error as they are calculated. Dr RJ guides you one step at a time; the notes below the tool derive every method.',
    ms: 'Cara finite element, kaedah meshfree dan isogeometric analysis membina fungsi interpolasi (shape function) masing-masing, serta harga bagi setiap pilihan. Hidup dan matikan kaedah, pilih fungsi ujian dan terbitan, dan baca partition of unity, Kronecker delta, support dan ralat yang dikira secara langsung. Dr RJ membimbing anda satu langkah pada satu masa; nota di bawah alatan ini menerbitkan setiap kaedah.' },
};
const tpl = read('./demo/template.html');
for (const [name, d] of Object.entries(DEMOS)) {
  // the description under the title, folded on every page (closed until the reader opens it); `fold: false` shows it open
  const leads = `<p class="lead" lang="en">${d.en}</p>\n    <p class="lead" lang="ms">${d.ms}</p>`;
  const lead = d.fold !== false ? `<details class="lead-fold"><summary><span lang="en">About this tool</span><span lang="ms">Tentang alatan ini</span></summary>\n    ${leads}\n    </details>` : leads;
  const html = tpl.replaceAll('{{VERSION}}', V).replaceAll('{{TITLE}}', d.title).replaceAll('{{EYEBROW}}', d.eyebrow)
    .replace('{{DESC}}', d.desc).replace('{{LEAD}}', lead).replace('{{TOOL}}', name).replace('{{DOC}}', read('./' + d.doc));
  writeFileSync(new URL(`./demo/${name}.html`, import.meta.url), html);
}

const sri = (s) => 'sha384-' + createHash('sha384').update(s, 'utf8').digest('base64');
console.log(`rz-tools v${V}`);
console.log(`  dist/rz-tools.js      ${(bundle.length / 1024).toFixed(1)} KB`);
console.log(`  dist/rz-tools.min.js  ${(min.code.length / 1024).toFixed(1)} KB  ${sri(min.code)}`);
console.log(`  tools: ${TOOLS.map((t) => t.name).join(', ')}`);
