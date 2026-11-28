/* ═══════════════════════════════════════════════════════════════
   Interpolation Functions Explorer — the teaching content of the tool
   (window.RZINTERP.Guide), kept apart from the UI so that it can be read and
   checked on its own (test/interp-guide.test.mjs).
   STEPS      the scripted guide Dr RJ. A step either asks the reader to open
              explanation blocks below the tool (read: details 'ix-<id>') or to
              reach a milestone in the tool (ms). A milestone step first asks for
              a prediction (ask), then gives the task (text), then explains what
              the reader saw (ask.why): predict, observe, explain.
   TRY        "Try it in the tool": the settings that show the point of an
              explanation block, put on a button at the top of that block.
   GLOSS      the glossary entry behind a column of the table of properties.
   Every string is [English, Malay]; technical terms stay in English in both.
   The numbers quoted in ask.why hold for the starting parameters and are
   checked by test/interp-guide.test.mjs.
   © 2026 Universiti Teknologi Malaysia - All Rights Reserved.
   ═══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var STEPS = [
    { id: 'x1', ms: 'x1', go: 'ui:methods', label: ['Methods', 'Kaedah'],
      intro: ['Welcome. I am Dr RJ, and I will go through this tool with you, one step at a time. We begin with the tool itself: the solid blue curve is FEM linear, which passes through every node. First, a prediction.',
        'Selamat datang. Saya Dr RJ, dan saya akan menemani anda dalam alatan ini, satu langkah pada satu masa. Kita mulakan dengan alatan itu sendiri: lengkung biru bergaris penuh ialah FEM linear, yang melalui setiap nod. Mula-mula, buat satu ramalan.'],
      ask: {
        q: ['FEM quadratic passes through the same nodes. Between the nodes, which curve will be closer to the exact one?',
          'FEM quadratic melalui nod yang sama. Di antara nod, lengkung yang mana akan lebih hampir dengan lengkung tepat?'],
        opts: [['FEM linear', 'FEM linear'], ['FEM quadratic', 'FEM quadratic'],
          ['Neither: both pass through the same nodes, so they fit equally well', 'Tiada beza: kedua-duanya melalui nod yang sama, jadi fitting-nya sama baik']],
        ok: 1,
        why: ['Both curves pass through the nodes, yet the quadratic one follows the curvature between them, and its error in the table is smaller. Passing through the nodes does not make a fit exact: what matters is how the shape functions behave between the nodes.',
          'Kedua-dua lengkung melalui nod, tetapi lengkung kuadratik mengikut kelengkungan di antara nod, dan ralatnya dalam jadual lebih kecil. Melalui nod tidak menjadikan fitting itu tepat: yang penting ialah kelakuan shape function di antara nod.'] },
      text: ['Now switch on FEM quadratic beside FEM linear, and compare the two curves with the exact one, in the plot and in the error column of the table.',
        'Sekarang hidupkan FEM quadratic di sebelah FEM linear, dan bandingkan kedua-dua lengkung dengan lengkung tepat, dalam plot dan dalam lajur ralat jadual.'],
      hint: ['Set the quantity to du/dx. Where does the derivative jump, and how large is the jump for each element type?', 'Tetapkan kuantiti kepada du/dx. Di manakah terbitan melompat, dan berapa besar lompatan itu bagi setiap jenis elemen?'] },
    { id: 'g1', read: ['n1'], go: 'doc:n1', label: ['Notes: one idea', 'Nota: satu idea'],
      text: ['Every method in this tool is the same sum: nodal parameters times shape functions. They differ only in how the shape functions are built. Open “One idea, many bases” in the notes below the tool.',
        'Setiap kaedah dalam alatan ini ialah jumlah yang sama: nodal parameter didarab dengan shape function. Bezanya hanya pada cara shape function dibina. Buka “Satu idea, banyak basis” dalam nota di bawah alatan ini.'],
      hint: ['Look for the five properties: partition of unity, Kronecker delta, reproduction, support and continuity.', 'Cari lima sifat: partition of unity, Kronecker delta, reproduction, support dan continuity.'] },
    { id: 'g2', read: ['n2'], go: 'doc:n2', label: ['Notes: key features', 'Nota: ciri utama'],
      text: ['Good. Now look at the table of key features. You do not need to memorise it; notice which methods pass through the nodes and which do not.', 'Bagus. Sekarang lihat jadual ciri utama. Anda tidak perlu menghafalnya; perhatikan kaedah yang melalui nod dan kaedah yang tidak.'],
      hint: ['Read the second column from top to bottom, then the column of known weaknesses.', 'Baca lajur kedua dari atas ke bawah, kemudian lajur kelemahan yang diketahui.'] },
    { id: 'x2', ms: 'x2', go: 'ui:fn', label: ['Test function', 'Fungsi ujian'],
      ask: {
        q: ['Next, one polynomial through all the nodes (Lagrange, one global element) on the Runge function. As you raise the nodes from 7 to 13 and more, what happens near the two ends?',
          'Seterusnya, satu polinomial melalui semua nod (Lagrange, satu elemen global) pada fungsi Runge. Apabila anda menaikkan bilangan nod daripada 7 kepada 13 atau lebih, apakah yang berlaku berhampiran dua hujung?'],
        opts: [['The curve settles onto the exact one: more nodes, more accuracy', 'Lengkung semakin rapat dengan lengkung tepat: lebih banyak nod, lebih tepat'],
          ['The curve swings more and more, although it improves in the middle', 'Lengkung semakin berayun, walaupun bertambah baik di bahagian tengah'],
          ['Nothing changes near the ends', 'Tiada perubahan berhampiran hujung']],
        ok: 1,
        why: ['This is the Runge phenomenon. One polynomial of degree n − 1 through equally spaced nodes swings ever more near the ends: the largest error there grows from about 0.2 at 7 nodes to 0.4 at 17, while in the middle it falls. Read it in the pointwise error plot. A piecewise polynomial such as FEM quadratic does not have this problem.',
          'Inilah fenomena Runge. Satu polinomial berdarjah n − 1 yang melalui nod yang sama jarak semakin berayun berhampiran hujung: ralat terbesar di situ naik daripada kira-kira 0.2 pada 7 nod kepada 0.4 pada 17 nod, sedangkan di bahagian tengah ia turun. Lihat dalam plot ralat titik demi titik. Piecewise polynomial seperti FEM quadratic tidak mengalami masalah ini.'] },
      text: ['Now try it: choose the runge function, switch on “Lagrange, one global element”, and raise the number of nodes to 13 or more.', 'Sekarang cuba: pilih fungsi runge, hidupkan “Lagrange, satu elemen global”, dan naikkan bilangan nod kepada 13 atau lebih.'],
      hint: ['Watch the two ends of the curve as you add nodes, and compare the error in the table with FEM quadratic for the same nodes.', 'Perhatikan dua hujung lengkung semasa anda menambah nod, dan bandingkan ralat dalam jadual dengan FEM quadratic bagi nod yang sama.'] },
    { id: 'x3', ms: 'x3', go: 'ui:table', label: ['Properties', 'Sifat'],
      ask: {
        q: ['MLS (EFG), RKPM and SPH build a smooth curve from the nodes near each point. At a node, their curve will…',
          'MLS (EFG), RKPM dan SPH membina lengkung yang licin daripada nod berhampiran setiap titik. Di sesuatu nod, lengkung ketiga-tiga kaedah ini akan…'],
        opts: [['pass exactly through the nodal value', 'melalui nodal value dengan tepat'],
          ['pass near the nodal value, but not through it', 'lalu berhampiran nodal value, tetapi tidak melaluinya'],
          ['be zero', 'bernilai sifar']],
        ok: 1,
        why: ['They approximate rather than interpolate. The Kronecker delta column is not 0 (about 0.01 for MLS and SPH, 0.16 for RKPM, with the starting parameters), and in the pointwise error plot their error does not dip to zero at the interior nodes (MLS with the starting radius does pass through the two end nodes, where only three nodes are within reach of its quadratic basis). The nodal parameters are then not the values of the field, so an essential boundary condition cannot be set directly on a node.',
          'Ketiga-tiga kaedah ini membuat approximation, bukan interpolation. Lajur Kronecker delta bukan 0 (kira-kira 0.01 bagi MLS dan SPH, 0.16 bagi RKPM, dengan parameter permulaan), dan dalam plot ralat titik demi titik ralatnya tidak menjunam ke sifar di nod dalaman (MLS dengan jejari permulaan memang melalui dua nod hujung, kerana hanya tiga nod berada dalam capaian basis kuadratiknya). Oleh itu nodal parameter bukan nilai medan, jadi essential boundary condition tidak boleh dikenakan terus pada nod.'] },
      text: ['Now switch on MLS (EFG), RKPM or SPH, and read the Kronecker delta column of the table.', 'Sekarang hidupkan MLS (EFG), RKPM atau SPH, dan baca lajur Kronecker delta dalam jadual.'],
      hint: ['Exactly 0, or round-off such as 10⁻¹⁵ (compare FEM linear), means the curve passes through the nodal values; 0.01 already means it does not. Try changing the support radius r or the smoothing length h and see how the value moves.', 'Nilai tepat 0, atau round-off seperti 10⁻¹⁵ (bandingkan FEM linear), bermaksud lengkung melalui nodal value; 0.01 sudah bermaksud ia tidak melaluinya. Cuba ubah jejari support r atau smoothing length h dan lihat bagaimana nilai itu berubah.'] },
    { id: 'x4', ms: 'x4', go: 'ui:q', label: ['Quantity', 'Kuantiti'],
      ask: {
        q: ['The shape functions of SPH add up to 1: a partition of unity. Compared with its error in u, the error of SPH in du/dx will be…',
          'Jumlah shape function SPH ialah 1: partition of unity. Berbanding ralatnya bagi u, ralat SPH bagi du/dx akan…'],
        opts: [['about the same', 'lebih kurang sama'], ['much larger', 'jauh lebih besar'], ['much smaller', 'jauh lebih kecil']],
        ok: 1,
        why: ['With the starting parameters it is about ten times larger, around 80 % for du/dx. A partition of unity reproduces a constant, not a slope: SPH does not reproduce even a straight line, so its derivatives are poor. RKPM adds a correction function for exactly this reason (section 10).',
          'Dengan parameter permulaan ia kira-kira sepuluh kali lebih besar, sekitar 80 % bagi du/dx. Partition of unity menghasilkan semula pemalar, bukan cerun: SPH tidak menghasilkan semula garis lurus pun, jadi terbitannya lemah. Atas sebab inilah RKPM menambah correction function (seksyen 10).'] },
      text: ['First press “Back to the starting settings” (7 nodes, the half wave, quantity u). Then switch on SPH, set the quantity to du/dx, and compare the error of u with the error of du/dx in the table.', 'Tekan dahulu “Kembali ke tetapan permulaan” (7 nod, separuh gelombang, kuantiti u). Kemudian hidupkan SPH, tetapkan kuantiti kepada du/dx, dan bandingkan ralat u dengan ralat du/dx dalam jadual.'],
      hint: ['Change the quantity back and forth between u and du/dx and watch the error column. Then try d²u/dx².', 'Tukar kuantiti antara u dan du/dx berulang kali dan perhatikan lajur ralat. Kemudian cuba d²u/dx².'] },
    { id: 'x5', ms: 'x5', go: 'ui:fitted', label: ['Nodal parameters', 'Nodal parameter'],
      ask: {
        q: ['Now isogeometric analysis. With “u at the nodes”, the control values of a B-spline are simply the values of u at the control points. Will the B-spline curve pass through those values?',
          'Sekarang isogeometric analysis. Dengan “u di nod”, control value bagi B-spline hanyalah nilai u di control point. Adakah lengkung B-spline akan melalui nilai-nilai itu?'],
        opts: [['Yes, at every control point', 'Ya, di setiap control point'], ['No, except at the two ends', 'Tidak, kecuali di dua hujung']],
        ok: 1,
        why: ['B-spline functions of degree 2 or more do not have the Kronecker delta property (the table shows about 0.44 with the starting settings), so the curve is pulled towards the control values without passing through them. Solving for the control values makes the curve pass through the data: for the starting test function, the half wave, the error falls about a hundredfold.',
          'Fungsi B-spline berdarjah 2 atau lebih tidak mempunyai sifat Kronecker delta (jadual menunjukkan kira-kira 0.44 dengan tetapan permulaan), jadi lengkung ditarik ke arah control value tanpa melaluinya. Apabila control value diselesaikan, lengkung melalui data: bagi fungsi ujian permulaan, iaitu separuh gelombang, ralat turun kira-kira seratus kali ganda.'] },
      text: ['Set the quantity back to u, switch on B-spline / NURBS (keep the degree p at 3), then change the nodal parameters from “u at the nodes” to “solved to pass through the nodes”.', 'Tetapkan kuantiti kembali kepada u, hidupkan B-spline / NURBS (kekalkan darjah p pada 3), kemudian tukar nodal parameter daripada “u di nod” kepada “diselesaikan supaya melalui nod”.'],
      hint: ['Read the error before and after. Control values are not nodal values, so they must be solved from the data.', 'Baca ralat sebelum dan selepas. Control value bukan nodal value, jadi ia perlu diselesaikan daripada data.'] },
    { id: 'x6', ms: 'x6', go: 'ui:stage', label: ['Stage', 'Peringkat'],
      ask: {
        q: ['In 2D every method fits a surface on the plate, and the plot shows it along a line. Move the line off the centre, between two rows of nodes. Along that line, FEM linear will be…',
          'Dalam 2D, setiap kaedah fit satu permukaan pada plat, dan plot menunjukkannya sepanjang satu garis. Gerakkan garis itu dari tengah, ke antara dua baris nod. Sepanjang garis itu, lengkung FEM linear akan…'],
        opts: [['straight segments that bend only at the grid lines', 'berupa segmen lurus yang hanya membengkok di garis grid'], ['a smooth curve', 'berupa lengkung yang licin'],
          ['zero, since no node lies on the line', 'bernilai sifar, kerana tiada nod terletak pada garis itu']],
        ok: 0,
        why: ['The 2D shape functions of FEM linear are products of 1D ones, N_i(x) N_j(y). On a line of constant y the factor N_j(y) is just a number (and N_i(x) on a line of constant x), so the curve is linear along the line inside each element and bends only where the line crosses a grid line. Off a row of nodes the curve mixes two rows, and it usually lies further from the exact one.',
          'Shape function 2D bagi FEM linear ialah hasil darab fungsi 1D, N_i(x) N_j(y). Pada garis y malar, faktor N_j(y) hanyalah satu nombor (begitu juga N_i(x) pada garis x malar), jadi lengkung adalah linear sepanjang garis di dalam setiap elemen dan hanya membengkok apabila garis memotong garis grid. Di luar baris nod, lengkung mencampurkan dua baris nod, dan biasanya lebih jauh daripada lengkung tepat.'] },
      text: ['The last task in the tool: go to stage 2D, keep FEM linear on and the quantity on u, and move the line away from the centre, between two rows of nodes.', 'Tugasan terakhir dalam alatan ini: pergi ke peringkat 2D, kekalkan FEM linear dan kuantiti u, dan gerakkan garis dari tengah, ke antara dua baris nod.'],
      hint: ['Try the tanh function with the quantity ∂²u/∂x². Which methods stay close to the exact curve near the steep front?', 'Cuba fungsi tanh dengan kuantiti ∂²u/∂x². Kaedah yang mana kekal hampir dengan lengkung tepat berhampiran cerun curam?'] },
    { id: 'g9', read: ['n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'n10', 'n11'], need: 2, go: 'doc:n3', label: ['Notes: the methods', 'Nota: kaedah'],
      text: ['To finish, open the notes of two methods that you compared. Each section has a “Try it in the tool” button. If one step of a derivation is not clear, note which step and bring it to class.',
        'Untuk menutup, buka nota bagi dua kaedah yang anda bandingkan. Setiap seksyen ada butang “Cuba dalam alatan”. Jika ada satu langkah terbitan yang kurang jelas, catat langkah yang mana dan bawa ke kelas.'],
      hint: ['The sections on PIM, RBF, RPIM, SPH and RKPM follow the author’s own 1D notes; each ends with remarks on how the method behaves, and the table in section 2 lists the known weaknesses of every method.', 'Seksyen PIM, RBF, RPIM, SPH dan RKPM mengikut nota 1D penulis sendiri; setiap satunya berakhir dengan catatan tentang kelakuan kaedah itu, dan jadual dalam seksyen 2 menyenaraikan kelemahan yang diketahui bagi setiap kaedah.'] }
  ];
  var MILESTONES = STEPS.filter(function (s) { return s.ms; }).map(function (s) { return s.ms; });

  // "Try it in the tool": stage 1D; the methods switched on (starting parameters), test function (index in TF), quantity, nodes
  var TRY = {
    n1: { on: ['FEM1', 'EFG', 'NURBS'], tf: 2, q: 0, n: 7,
      say: ['One method from each family: finite elements, meshfree methods and IGA, on the same nodes.', 'Satu kaedah daripada setiap keluarga: finite element, kaedah meshfree dan IGA, pada nod yang sama.'] },
    n3: { on: ['FEM1', 'FEM2', 'FEMLG'], tf: 2, q: 1, n: 7,
      say: ['du/dx of the three Lagrange forms: it jumps at the element borders, except for the one global element.', 'du/dx bagi tiga bentuk Lagrange: ia melompat di sempadan elemen, kecuali bagi satu elemen global.'] },
    n4: { on: ['HERM', 'FEM1'], tf: 2, q: 1, n: 7,
      say: ['Hermite beside FEM linear in du/dx: the slope is continuous at the nodes.', 'Hermite di sebelah FEM linear bagi du/dx: cerun selanjar di nod.'] },
    n5: { on: ['PIM', 'FEMLG'], tf: 7, q: 0, n: 13,
      say: ['PIM and the global Lagrange element on the Runge function with 13 nodes: one and the same curve, and a small rcond.', 'PIM dan elemen Lagrange global pada fungsi Runge dengan 13 nod: lengkung yang sama, dan rcond yang kecil.'] },
    n6: { on: ['RBF', 'PIM'], tf: 2, q: 0, n: 7,
      say: ['RBF beside PIM: read the partition of unity and rcond columns of the table.', 'RBF di sebelah PIM: baca lajur partition of unity dan rcond dalam jadual.'] },
    n7: { on: ['RBF', 'RPIM'], tf: 2, q: 0, n: 7,
      say: ['RPIM adds polynomial terms to the RBF: the sum of its shape functions is 1 to round-off.', 'RPIM menambah sebutan polinomial kepada RBF: jumlah shape function-nya ialah 1 hingga round-off.'] },
    n8: { on: ['EFG', 'FEM1'], tf: 2, q: 0, n: 7,
      say: ['MLS beside FEM linear: read the Kronecker delta column, then change the support radius r.', 'MLS di sebelah FEM linear: baca lajur Kronecker delta, kemudian ubah jejari support r.'] },
    n9: { on: ['SPH', 'EFG'], tf: 0, q: 1, n: 7,
      say: ['du/dx of a polynomial of degree 2: MLS with a quadratic basis is exact, SPH is not.', 'du/dx bagi polinomial darjah 2: MLS dengan basis kuadratik adalah tepat, SPH tidak.'] },
    n10: { on: ['SPH', 'RKPM'], tf: 0, q: 1, n: 7,
      say: ['The correction function at work: RKPM is exact for du/dx of a polynomial of degree 2, SPH is not.', 'Correction function sedang bekerja: RKPM tepat bagi du/dx polinomial darjah 2, SPH tidak.'] },
    n11: { on: ['NURBS', 'FEM2'], tf: 2, q: 0, n: 7,
      say: ['B-spline beside FEM quadratic with “u at the nodes”; then switch the nodal parameters to “solved”.', 'B-spline di sebelah FEM quadratic dengan “u di nod”; kemudian tukar nodal parameter kepada “diselesaikan”.'] }
  };

  // the glossary entry (dt id in the notes) behind a column of the table of properties
  var GLOSS = { unknowns: 'ix-g-np', pu: 'ix-g-pu', kd: 'ix-g-kd', support: 'ix-g-sup', rcond: 'ix-g-cond' };

  root.RZINTERP.Guide = { STEPS: STEPS, MILESTONES: MILESTONES, TRY: TRY, GLOSS: GLOSS };
})(typeof window !== 'undefined' ? window : globalThis);
