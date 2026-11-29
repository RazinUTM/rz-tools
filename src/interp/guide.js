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
   checked by test/interp-guide.test.mjs; the milestones in ui.js check the
   settings that those numbers need (quantity, nodes, test function, h, p).
   No underscores or LaTeX: the bubble shows plain text (Nᵢ, not N_i).
   © 2026 Universiti Teknologi Malaysia - All Rights Reserved.
   ═══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var STEPS = [
    { id: 'x1', ms: 'x1', go: 'ui:methods', label: ['Methods', 'Kaedah'],
      intro: ['Welcome. I am Dr RJ, and I will go through this tool with you, one step at a time. In the plot, the dashed curve is the exact function, and the solid blue curve is FEM linear, which meets it at every node (the small triangles along the bottom edge of the plot). First, a prediction.',
        'Selamat datang. Saya Dr RJ, dan saya akan menemani anda meneroka alatan ini, langkah demi langkah. Dalam plot, lengkung putus-putus ialah fungsi tepat, dan lengkung biru bergaris penuh ialah FEM linear, yang bertemu dengannya di setiap nod (segi tiga kecil di sepanjang tepi bawah plot). Mula-mula, buat satu ramalan.'],
      ask: {
        q: ['FEM quadratic passes through the same nodes. Between the nodes, which curve will be closer to the exact one?',
          'FEM quadratic melalui nod yang sama. Di antara nod, lengkung manakah yang akan lebih hampir dengan lengkung tepat?'],
        opts: [['FEM linear', 'FEM linear'], ['FEM quadratic', 'FEM quadratic'],
          ['Neither: both pass through the same nodes, so they fit equally well', 'Tiada beza: kedua-duanya melalui nod yang sama, jadi fitting-nya sama baik']],
        ok: 1,
        why: ['Both curves pass through the nodes, yet the quadratic one follows the curvature between them: its error in the table is about four times smaller (6.50 × 10⁻³ against 0.0249). Passing through the nodes does not make a fit exact: what matters is how the shape functions behave between the nodes.',
          'Kedua-dua lengkung melalui nod, tetapi lengkung kuadratik mengikut kelengkungan di antara nod: ralatnya dalam jadual kira-kira empat kali lebih kecil (6.50 × 10⁻³ berbanding 0.0249). Melalui nod tidak menjadikan fitting itu tepat: yang penting ialah kelakuan shape function di antara nod.'] },
      text: ['If you have changed any setting, first press “Back to the starting settings” (the button below the list of methods). Then switch on FEM quadratic beside FEM linear, and compare the two curves with the exact one, in the plot and in the error column of the table.',
        'Jika anda telah mengubah mana-mana tetapan, tekan dahulu “Kembali ke tetapan permulaan” (butang di bawah senarai kaedah). Kemudian hidupkan FEM quadratic bersama FEM linear, dan bandingkan kedua-dua lengkung dengan lengkung tepat, dalam plot dan dalam lajur ralat pada jadual.'],
      hint: ['FEM quadratic is in the list of methods, under Finite elements; its curve is dashed blue with square markers. If the two curves look alike, compare their numbers in the error column of the table.',
        'FEM quadratic ada dalam senarai kaedah, di bawah Finite element; lengkungnya biru putus-putus dengan marker segi empat sama. Jika kedua-dua lengkung kelihatan serupa, bandingkan nombornya dalam lajur ralat pada jadual.'] },
    { id: 'g1', read: ['n1'], go: 'doc:n1', label: ['Notes: one idea', 'Nota: satu idea'],
      text: ['Every method in this tool is the same sum: nodal parameters (the unknowns attached to the nodes) times shape functions. They differ only in how the shape functions are built. Open “One idea, many bases” in the notes below the tool, and find the five properties that decide what a shape function is good for. Which of them made the difference between FEM linear and FEM quadratic in step 1?',
        'Setiap kaedah dalam alatan ini ialah jumlah yang sama: nodal parameter (unknown yang dilekatkan pada nod) didarab dengan shape function. Bezanya hanya pada cara shape function dibina. Buka “Satu idea, banyak basis” dalam nota di bawah alatan ini, dan cari lima sifat yang menentukan kegunaan sesuatu shape function. Sifat manakah yang menyebabkan perbezaan antara FEM linear dan FEM quadratic dalam langkah 1?'],
      hint: ['The five are partition of unity, Kronecker delta, reproduction, support and continuity. FEM linear and FEM quadratic both pass through the nodes, and the shape functions of both add up to 1: compare the degree of polynomial that each one reproduces.',
        'Lima sifat itu ialah partition of unity, Kronecker delta, reproduction, support dan continuity. FEM linear dan FEM quadratic kedua-duanya melalui nod, dan jumlah shape function bagi kedua-duanya ialah 1: bandingkan darjah polinomial yang dihasilkan semula oleh setiap satu.'] },
    { id: 'x2', ms: 'x2', go: 'ui:fn', label: ['Test function', 'Fungsi ujian'],
      ask: {
        q: ['Next, one polynomial through all the nodes (Lagrange, one global element) on the Runge function. As you raise the nodes from 7 to 13 and more, what happens to the curve?',
          'Seterusnya, kita cuba satu polinomial yang melalui semua nod (Lagrange, satu elemen global) pada fungsi Runge. Apabila anda menaikkan bilangan nod daripada 7 kepada 13 atau lebih, apakah yang berlaku kepada lengkung itu?'],
        opts: [['It settles onto the exact curve everywhere: more nodes, more accuracy', 'Lengkung semakin rapat dengan lengkung tepat di semua tempat: makin banyak nod, makin tepat'],
          ['It improves in the middle but swings more and more near the ends', 'Lengkung bertambah baik di bahagian tengah tetapi semakin berayun berhampiran kedua-dua hujung'],
          ['It swings more and more everywhere, as the degree rises', 'Lengkung semakin berayun di semua tempat, kerana darjahnya naik']],
        ok: 1,
        why: ['This is the Runge phenomenon. For a function like this one, a single polynomial of degree n − 1 through n equally spaced nodes swings more and more near the ends: there the largest error grows from about 0.2 at 7 nodes to 0.4 at 17, while in the middle it falls. The error in the table is one number for the whole length, so it hides this: it is even a little smaller at 13 nodes than at 7 (0.139 against 0.163). Read the ends in the pointwise error plot. The shape functions show it too: choose “Lagrange, one global element” in the menu of the plot “Every shape function of”; at 13 nodes, those of the middle nodes swing to about ±18 near the ends, far from their own node. A piecewise polynomial such as FEM quadratic does not have this problem, and on the half wave the same single polynomial is very accurate.',
          'Inilah fenomena Runge. Bagi fungsi seperti ini, satu polinomial berdarjah n − 1 yang melalui n nod yang sama jarak semakin berayun berhampiran hujung: di situ ralat terbesar naik daripada kira-kira 0.2 pada 7 nod kepada 0.4 pada 17 nod, sedangkan di bahagian tengah ia turun. Ralat dalam jadual ialah satu nombor bagi seluruh panjang, jadi ia menyembunyikan kesan ini: nilainya malah sedikit lebih kecil pada 13 nod berbanding 7 nod (0.139 berbanding 0.163). Lihat bahagian hujung dalam plot ralat titik demi titik. Shape function juga menunjukkannya: pilih “Lagrange, satu elemen global” dalam menu plot “Semua shape function bagi”; pada 13 nod, shape function bagi nod di bahagian tengah berayun hingga kira-kira ±18 berhampiran hujung, jauh dari nodnya sendiri. Piecewise polynomial seperti FEM quadratic tidak mengalami masalah ini, dan pada separuh gelombang, polinomial tunggal yang sama sangat tepat.'] },
      text: ['Now try it: set the quantity to u, choose the runge function, switch on “Lagrange, one global element”, and raise the number of nodes to 13 or more. Watch the two ends of the curve in the plot, not only the error in the table.',
        'Sekarang cuba: tetapkan kuantiti kepada u, pilih fungsi runge, hidupkan “Lagrange, satu elemen global”, dan naikkan bilangan nod kepada 13 atau lebih. Perhatikan kedua-dua hujung lengkung dalam plot, bukan sekadar ralat dalam jadual.'],
      hint: ['The pointwise error plot, just below the plot of the curves, shows where the error sits as you add nodes. Then compare the two ends with FEM quadratic for the same nodes.',
        'Plot ralat titik demi titik, betul-betul di bawah plot lengkung, menunjukkan di mana ralat itu berada semasa anda menambah nod. Kemudian bandingkan kedua-dua hujung dengan FEM quadratic bagi nod yang sama.'] },
    { id: 'x3', ms: 'x3', go: 'ui:table', label: ['Properties', 'Sifat'],
      ask: {
        q: ['MLS (EFG), RKPM and SPH build a smooth curve from the nodes near each point. At a node, their curve will…',
          'MLS (EFG), RKPM dan SPH membina lengkung yang licin daripada nod berhampiran setiap titik. Di sesuatu nod, lengkung ketiga-tiga kaedah ini akan…'],
        opts: [['pass exactly through the nodal value, as FEM does', 'melalui nodal value dengan tepat, seperti FEM'],
          ['pass near the nodal value, but not through it', 'menghampiri nodal value, tetapi tidak melaluinya'],
          ['pass through the nodal value once there are enough nodes', 'melalui nodal value apabila bilangan nod mencukupi']],
        ok: 1,
        why: ['MLS, RKPM and SPH approximate rather than interpolate. Each shape function reaches beyond its own node, so at a node the curve blends its own nodal parameter with those of its neighbours. The Kronecker delta column is not 0 (about 0.01 for MLS and SPH, 0.16 for RKPM, with the starting parameters), and adding nodes does not change it, because r and h are multiples of the node spacing. In the pointwise error plot their error does not dip to zero at the interior nodes. So a nodal parameter is not the value of u at the node, and a prescribed u (an essential boundary condition) cannot be set directly on a node.',
          'MLS, RKPM dan SPH ialah kaedah approximation, bukan kaedah interpolation. Setiap shape function menjangkau melepasi nodnya sendiri, jadi di sesuatu nod lengkung mencampurkan nodal parameter nod itu dengan nodal parameter nod jirannya. Lajur Kronecker delta bukan 0 (kira-kira 0.01 bagi MLS dan SPH, 0.16 bagi RKPM, dengan parameter permulaan), dan menambah nod tidak mengubahnya, kerana r dan h ialah gandaan jarak nod. Dalam plot ralat titik demi titik, ralatnya tidak menjunam ke sifar di nod dalaman. Jadi nodal parameter bukan nilai u di nod, dan nilai u yang ditetapkan (essential boundary condition) tidak boleh dikenakan terus pada nod.'] },
      text: ['Switch off “Lagrange, one global element”, and make sure the stage is “1D: nodes on a line” and the nodal parameters are “u at the nodes”. Then switch on MLS (EFG), RKPM or SPH, and read the Kronecker delta column of the table.',
        'Matikan “Lagrange, satu elemen global”, dan pastikan peringkat ialah “1D: nod pada satu garis” dan nodal parameter ialah “u di nod”. Kemudian hidupkan MLS (EFG), RKPM atau SPH, dan baca lajur Kronecker delta dalam jadual.'],
      hint: ['Exactly 0, or round-off such as 10⁻¹⁵ (compare FEM linear), means the curve passes through the nodal values; 0.01 already means it does not. Once a method is on, its parameters appear under its name: change the support radius r or the smoothing length h and see how the value moves.',
        'Nilai tepat 0, atau round-off seperti 10⁻¹⁵ (bandingkan FEM linear), bermaksud lengkung melalui nodal value; 0.01 sudah bermaksud ia tidak melaluinya. Apabila sesuatu kaedah dihidupkan, parameternya muncul di bawah namanya: ubah jejari support r atau smoothing length h dan lihat bagaimana nilai itu berubah.'] },
    { id: 'x4', ms: 'x4', go: 'ui:q', label: ['Quantity', 'Kuantiti'],
      ask: {
        q: ['The shape functions of SPH add up to 1: a partition of unity. If you raise the nodes from 7 to 13, the error of SPH in du/dx will…',
          'Jumlah shape function SPH ialah 1: partition of unity. Jika anda menaikkan bilangan nod daripada 7 kepada 13, ralat SPH bagi du/dx akan…'],
        opts: [['fall, as it does for FEM linear', 'turun, seperti bagi FEM linear'], ['stay about the same', 'kekal lebih kurang sama'], ['grow, as in the Runge case', 'naik, seperti dalam kes Runge']],
        ok: 1,
        why: ['The error of SPH in du/dx stays at about 0.81 at 7, 13 and even 21 nodes, while that of FEM linear halves, from 0.15 to 0.0754, when the spacing halves. A partition of unity reproduces a constant, not a straight line, so nothing makes the slope of SPH right as the nodes get closer. With the starting smoothing length its error does not fall at all; with a larger h it falls, but more slowly than that of FEM linear. Polynomial reproduction, not partition of unity, sets the rate at which the error falls when nodes are added (section 1 of the notes). RKPM adds a correction function so that a straight line, and more, is reproduced (section 10).',
          'Ralat SPH bagi du/dx kekal sekitar 0.81 pada 7, 13 malah 21 nod, sedangkan ralat FEM linear menjadi separuh, daripada 0.15 kepada 0.0754, apabila jarak nod menjadi separuh. Partition of unity menghasilkan semula pemalar, bukan garis lurus, jadi tiada apa-apa yang membetulkan cerun SPH apabila nod semakin rapat. Dengan smoothing length permulaan, ralatnya langsung tidak turun; dengan h yang lebih besar, ralat itu turun, tetapi lebih perlahan berbanding FEM linear. Polynomial reproduction, bukan partition of unity, yang menentukan kadar ralat berkurang apabila nod ditambah (seksyen 1 dalam nota). RKPM menambah correction function supaya garis lurus, malah polinomial berdarjah lebih tinggi, dihasilkan semula (seksyen 10).'] },
      text: ['First press “Back to the starting settings” (7 nodes, the half wave, quantity u); the button is below the list of methods. Switch on SPH, set the quantity to du/dx, and note the error of SPH and of FEM linear in the table. Then raise the nodes to 13 and read both again.',
        'Tekan dahulu “Kembali ke tetapan permulaan” (7 nod, separuh gelombang, kuantiti u); butang itu terletak di bawah senarai kaedah. Hidupkan SPH, tetapkan kuantiti kepada du/dx, dan catat ralat SPH dan FEM linear dalam jadual. Kemudian naikkan bilangan nod kepada 13 dan baca kedua-duanya semula.'],
      hint: ['Start from 7 nodes with SPH on and the quantity on du/dx. The Nodes slider is just below the quantity; keep the quantity on du/dx while you move it, and watch the error column.',
        'Mulakan pada 7 nod dengan SPH dihidupkan dan kuantiti du/dx. Gelangsar Bilangan nod terletak betul-betul di bawah kuantiti; kekalkan kuantiti du/dx semasa anda menggerakkannya, dan perhatikan lajur ralat.'] },
    { id: 'x5', ms: 'x5', go: 'ui:fitted', label: ['Nodal parameters', 'Nodal parameter'],
      ask: {
        q: ['Now isogeometric analysis (IGA). The unknowns of a B-spline are control values, one at each control point. With “u at the nodes”, each control value is simply u at its control point. Will the B-spline curve pass through those values?',
          'Sekarang kita beralih kepada isogeometric analysis (IGA). Unknown bagi B-spline ialah control value, satu di setiap control point. Dengan “u di nod”, setiap control value hanyalah nilai u di control point itu. Adakah lengkung B-spline akan melalui nilai-nilai itu?'],
        opts: [['Yes, at every control point', 'Ya, di setiap control point'], ['No, except at the two ends', 'Tidak, kecuali di kedua-dua hujung'], ['No, at none of them', 'Tidak, tidak melalui satu pun']],
        ok: 1,
        why: ['B-spline shape functions of degree 2 or more do not have the Kronecker delta property (the Kronecker delta column shows about 0.44 with the starting settings), so the curve is pulled towards the control values without passing through them, except at the two ends: with an open knot vector only one shape function is non-zero there, and it equals 1. Solving for the control values makes the curve pass through the data: for the half wave with 7 nodes, the error becomes about a hundred times smaller.',
          'Shape function B-spline berdarjah 2 atau lebih tidak mempunyai sifat Kronecker delta (lajur Kronecker delta menunjukkan kira-kira 0.44 dengan tetapan permulaan), jadi lengkung ditarik ke arah control value tanpa melaluinya, kecuali di kedua-dua hujung: dengan open knot vector, hanya satu shape function yang tidak sifar di situ, dan nilainya 1. Apabila control value diselesaikan, lengkung melalui data: bagi separuh gelombang dengan 7 nod, ralat menjadi kira-kira seratus kali lebih kecil.'] },
      text: ['First press “Back to the starting settings” (7 nodes, the half wave, quantity u). Switch on B-spline / NURBS (keep the degree p at 3 and the weight at 1), check whether its markers sit on the exact curve, and read its error in the table. Then change the nodal parameters from “u at the nodes” to “solved to pass through the nodes”, and read the error again.',
        'Tekan dahulu “Kembali ke tetapan permulaan” (7 nod, separuh gelombang, kuantiti u). Hidupkan B-spline / NURBS (kekalkan darjah p pada 3 dan weight pada 1), lihat sama ada marker-nya terletak pada lengkung tepat, dan baca ralatnya dalam jadual. Kemudian tukar nodal parameter daripada “u di nod” kepada “diselesaikan supaya melalui nod”, dan baca ralat itu semula.'],
      hint: ['The markers of the B-spline are drawn on its curve at the control points: where do they meet the exact curve? Control values are not nodal values, so they must be solved from the data.',
        'Marker B-spline dilukis pada lengkungnya di control point: di manakah marker itu bertemu dengan lengkung tepat? Control value bukan nodal value, jadi ia perlu diselesaikan berdasarkan data.'] },
    { id: 'x6', ms: 'x6', go: 'ui:stage', label: ['Stage', 'Peringkat'],
      ask: {
        q: ['In 2D every method fits a surface on the plate, and the plot shows it along one line. If that line runs between two rows of nodes, FEM linear along it will be…',
          'Dalam 2D, setiap kaedah fit satu permukaan pada plat, dan plot menunjukkan permukaan itu sepanjang satu garis. Jika garis itu terletak di antara dua baris nod, FEM linear sepanjang garis itu akan…'],
        opts: [['straight inside each element, bending only at the grid lines', 'berupa garis lurus dalam setiap elemen, dan membengkok hanya di garis grid'],
          ['curved inside each element, because its 2D shape functions are bilinear', 'melengkung dalam setiap elemen, kerana shape function 2D-nya bilinear'],
          ['a smooth curve, because no node lies on the line', 'berupa lengkung licin, kerana tiada nod terletak pada garis itu']],
        ok: 0,
        why: ['On this rectangular grid FEM linear is the bilinear element (Q4): its 2D shape functions are products of 1D ones, Nᵢ(x) Nⱼ(y). On a line of constant y the factor Nⱼ(y) is just a number (and Nᵢ(x) on a line of constant x), so inside each element the curve is straight; the xy term of a bilinear function would bend it only along a slanted line. The kinks where the line crosses a grid line show the C⁰ continuity of FEM linear: the value is continuous there, the slope is not. Between two rows of nodes the curve mixes the values of the two rows, and it usually lies further from the exact one.',
          'Pada grid segi empat tepat ini, FEM linear ialah elemen bilinear (Q4): shape function 2D-nya ialah hasil darab shape function 1D, Nᵢ(x) Nⱼ(y). Pada garis y malar, faktor Nⱼ(y) hanyalah satu nombor (begitu juga Nᵢ(x) pada garis x malar), jadi di dalam setiap elemen lengkung itu lurus; sebutan xy bagi fungsi bilinear hanya akan melengkungkannya sepanjang garis condong. Bengkokan di tempat garis memotong garis grid menunjukkan sifat C⁰ continuity bagi FEM linear: nilainya selanjar di situ, tetapi cerunnya tidak. Apabila garis tidak terletak pada baris nod, lengkung itu mencampurkan nilai dua baris nod, dan biasanya lebih jauh daripada lengkung tepat.'] },
      text: ['The last task in the tool: under “Stage”, choose “2D: a line through a plate”, with the line “along x”. Keep FEM linear on and the quantity on u. Then move the “Line” slider from y = 0.50 to, say, y = 0.55, so that the line runs between two rows of nodes.',
        'Tugasan terakhir dalam alatan ini: di bawah “Peringkat”, pilih “2D: satu garis merentas plat”, dengan garis “sepanjang x”. Kekalkan FEM linear dan kuantiti pada u. Kemudian gerakkan gelangsar “Garis” daripada y = 0.50 kepada, misalnya, y = 0.55, supaya garis itu terletak di antara dua baris nod.'],
      hint: ['With 7 × 7 nodes the rows of nodes lie at y = 0, 0.17, 0.33, 0.50 and so on, so any value between them will do. Then look for the kinks of FEM linear in the plot.',
        'Dengan 7 × 7 nod, baris nod terletak pada y = 0, 0.17, 0.33, 0.50 dan seterusnya, jadi mana-mana nilai di antaranya boleh digunakan. Kemudian cari bengkokan FEM linear dalam plot.'] },
    // the table of key features comes after the predictions: read earlier, it would give their answers away
    { id: 'g2', read: ['n2'], go: 'doc:n2', label: ['Notes: key features', 'Nota: ciri utama'],
      text: ['Good. Now look at the table of key features. You do not need to memorise it: find in it what you saw in the tool, which methods pass through the nodes and which do not, and the known weakness of each method you tried.',
        'Bagus. Sekarang lihat jadual ciri utama. Anda tidak perlu menghafalnya: cari di dalamnya apa yang anda lihat dalam alatan, iaitu kaedah yang melalui nod dan yang tidak, serta kelemahan yang diketahui bagi setiap kaedah yang anda cuba.'],
      hint: ['Read the second column from top to bottom. “yes in exact arithmetic” means the method would pass through the nodes if the computer had no round-off; the measured KD shows how much round-off spoils it. Then read the column of known weaknesses.',
        'Baca lajur kedua dari atas ke bawah. “ya dalam aritmetik tepat” bermaksud kaedah itu akan melalui nod jika komputer tiada round-off; KD yang diukur menunjukkan sejauh mana round-off merosakkannya. Kemudian baca lajur kelemahan yang diketahui.'] },
    { id: 'g9', read: ['n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'n10', 'n11'], need: 2, go: 'doc:n3', label: ['Notes: the methods', 'Nota: kaedah'],
      text: ['To finish, open the notes of two methods that you compared. For each one, write one line: its main weakness, and what it affects (for example boundary conditions, derivatives or accuracy). Each section has a “Try it in the tool” button to check it. If a step of a derivation is not clear, note that step and bring your question to class.',
        'Akhir sekali, buka nota bagi dua kaedah yang anda bandingkan. Bagi setiap satu, tulis satu baris: kelemahan utamanya, dan perkara yang terjejas (contohnya boundary condition, terbitan atau ketepatan). Setiap seksyen ada butang “Cuba dalam alatan” untuk menyemaknya. Jika ada langkah terbitan yang kurang jelas, catat langkah itu dan bawa soalan anda ke kelas.'],
      hint: ['The sections on PIM, RBF, RPIM, SPH and RKPM follow the author’s own 1D notes; each ends with remarks on how the method behaves, and the table in section 2 lists the known weaknesses of every method.', 'Seksyen PIM, RBF, RPIM, SPH dan RKPM mengikut nota 1D penulis sendiri; setiap satunya berakhir dengan catatan tentang kelakuan kaedah itu, dan jadual dalam seksyen 2 menyenaraikan kelemahan yang diketahui bagi setiap kaedah.'] }
  ];
  var MILESTONES = STEPS.filter(function (s) { return s.ms; }).map(function (s) { return s.ms; });

  // "Try it in the tool": stage 1D; the methods switched on (starting parameters), test function (index in TF), quantity, nodes
  var TRY = {
    n1: { on: ['FEM1', 'EFG', 'NURBS'], tf: 2, q: 0, n: 7,
      say: ['One method from each family: finite elements, meshfree methods and IGA, with the same number of nodes. The B-spline’s markers are its control points, which do not all sit on the nodes.', 'Satu kaedah daripada setiap keluarga: finite element, kaedah meshfree dan IGA, dengan bilangan nod yang sama. Marker B-spline ialah control point-nya, yang tidak semuanya terletak pada nod.'] },
    n3: { on: ['FEM1', 'FEM2', 'FEMLG'], tf: 2, q: 1, n: 7,
      say: ['du/dx of the three Lagrange forms: it jumps at the element borders, except for the one global element.', 'du/dx bagi tiga bentuk Lagrange: ia melompat di sempadan elemen, kecuali bagi satu elemen global.'] },
    n4: { on: ['HERM', 'FEM1'], tf: 2, q: 1, n: 7,
      say: ['Hermite beside FEM linear in du/dx: the slope is continuous at the nodes.', 'Hermite bersama FEM linear bagi du/dx: cerun selanjar di nod.'] },
    n5: { on: ['PIM', 'FEMLG'], tf: 7, q: 0, n: 13,
      say: ['PIM and the global Lagrange element on the Runge function with 13 nodes: one and the same curve, and a small rcond.', 'PIM dan elemen Lagrange global pada fungsi Runge dengan 13 nod: lengkung yang sama, dan rcond yang kecil.'] },
    n6: { on: ['RBF', 'PIM'], tf: 2, q: 0, n: 7,
      say: ['RBF beside PIM: read the partition of unity and rcond columns of the table.', 'RBF bersama PIM: baca lajur partition of unity dan rcond dalam jadual.'] },
    n7: { on: ['RBF', 'RPIM'], tf: 2, q: 0, n: 7,
      say: ['RPIM adds polynomial terms to the RBF: the sum of its shape functions is 1 to round-off.', 'RPIM menambah sebutan polinomial kepada RBF: jumlah shape function-nya ialah 1, tepat hingga tahap round-off.'] },
    n8: { on: ['EFG', 'FEM1'], tf: 2, q: 0, n: 7,
      say: ['MLS beside FEM linear: read the Kronecker delta column, then change the support radius r.', 'MLS bersama FEM linear: baca lajur Kronecker delta, kemudian ubah jejari support r.'] },
    n9: { on: ['SPH', 'EFG'], tf: 0, q: 1, n: 7,
      say: ['du/dx of a polynomial of degree 2: MLS with a quadratic basis is exact, SPH is not.', 'du/dx bagi polinomial darjah 2: MLS dengan basis kuadratik memberi du/dx yang tepat, SPH tidak.'] },
    n10: { on: ['SPH', 'RKPM'], tf: 0, q: 1, n: 7,
      say: ['The correction function at work: RKPM is exact for du/dx of a polynomial of degree 2, SPH is not.', 'Kesan correction function: RKPM memberi du/dx yang tepat bagi polinomial darjah 2, SPH tidak.'] },
    n11: { on: ['NURBS', 'FEM2'], tf: 2, q: 0, n: 7,
      say: ['B-spline beside FEM quadratic with “u at the nodes”; then switch the nodal parameters to “solved to pass through the nodes”.', 'B-spline bersama FEM quadratic dengan “u di nod”; kemudian tukar nodal parameter kepada “diselesaikan supaya melalui nod”.'] }
  };

  // the glossary entry (dt id in the notes) behind a column of the table of properties
  var GLOSS = { unknowns: 'ix-g-np', pu: 'ix-g-pu', kd: 'ix-g-kd', support: 'ix-g-sup', rcond: 'ix-g-cond' };

  root.RZINTERP.Guide = { STEPS: STEPS, MILESTONES: MILESTONES, TRY: TRY, GLOSS: GLOSS };
})(typeof window !== 'undefined' ? window : globalThis);
