# Decisions

## 2026-11-04 Release v1.4.0 and copyright of the Geometry Explorer
Decision: nurbs2d released with "© 2026 Universiti Teknologi Malaysia - All Rights Reserved." and copyright filing
no. LY2026E09924 (UTM ICC). No open-source licence for the repository; licensing through ICC.
Decided by: Ahmad Razin Zainal Abidin

## 2026-11-05 Name of NURBS geometry + Lagrange field + cell balances
Decision: called NDFEM, the NURBS-Divergence FEM (Rasin et al. 2026, doi:10.21608/auej.2026.482419); the tool also
explains that its cell balances are those of CVFEM on the exact NURBS map.
Decided by: Ahmad Razin Zainal Abidin

## 2026-11-06 Name, authors and copyright of form2d
Decision: "2D Formulation and Discretization Explorer", page slug `2d-formulation-and-discretization-explorer`.
No separate ICC copyright filing (one filed tool is enough); published publicly with
"© 2026 Universiti Teknologi Malaysia - All Rights Reserved." Authors, in this order: A. R. Zainal Abidin (UTM),
A. Y. Mohd Yassin (Heriot-Watt University Malaysia), H. Hirol (UTM), M. H. Mokhtaram and M. A. A. Mohd Noor
(Universiti Selangor), N. Rasin (MILA University).
Decided by: Ahmad Razin Zainal Abidin

## 2026-11-06 Nitsche's method for essential conditions (form2d, Galerkin form)
Decision: symmetric Nitsche with β_N = α_N k/h (or α_N E/h), α_N = 100 as in the EFG explorer, and h the local width of
the cell next to Γ_D at each boundary Gauss point, h = |det J| Δ / |dΓ/dt|.
Alternatives: a mean node spacing (lost positive definiteness on 96 of 2380 test configurations, all on the thin
blade cells); the width per edge piece (27 failures); the pointwise width (0 failures).
Known limit: with the physical-space MLS field (EFG) the boundary quadrature error is larger for Nitsche than for
penalty; stated in the derivation document.
Decided by: Ahmad Razin Zainal Abidin (request); parameter choice proposed by Claude and checked by sweep

## 2026-11-06 Folded descriptions on every tool page
Decision: the description under each tool title is folded ("About this tool"), as on the form2d page.
Decided by: Ahmad Razin Zainal Abidin

## 2026-11-06 Grid cells of the divergence form follow the node spacing
Decision: the "regular grid" cells are a regular grid over the node indices, mapped to the parameter through the node
coordinates. With evenly spaced nodes this is the regular grid of the parameter square of NDM; with unequal knot spans it
keeps every node inside its own cell.
Reason: on the cellular-beam web post (unequal spans) the grid of the parameter square left most nodes outside their
cells and the NDM system was singular at level 3; the owner's NDM codes, with evenly spaced nodes, never meet this case.
Decided by: Ahmad Razin Zainal Abidin (asked to re-check); fix proposed by Claude

## 2026-11-19 Interpolation Functions Explorer (interp), v1.6.0
Decision: the explorer first built as a teaching page in `My_Lectures/Interpolation-Functions` (12–13 Nov 2026) is published as
the ninth rz-tools tool, "Interpolation Functions Explorer", id `interp`, page slug `interpolation-functions-explorer`.
"© 2026 Universiti Teknologi Malaysia - All Rights Reserved.", one author (A. R. Zainal Abidin); MSNM credited for `NURBS_SF.m`,
which `SF_NURBS` follows, with MSNM's permission (owner, 13 Nov 2026). The CC BY-NC-SA / MIT lines of the My_Lectures version
do not apply here.
Decided by: Ahmad Razin Zainal Abidin

## 2026-11-19 Dr RJ inside the interp tool
Decision: unlike the other tools, interp keeps its scripted guide Dr RJ as a third column (controls · plots and table · guide),
as in the owner's layout for Explorer tabs. The seven avatar poses are in `assets/avatar/` and load from beside `dist/` at the
same commit (jsDelivr), not inside the bundle. The avatar is the owner's likeness: excepted from any reuse.
The columns follow the tool's own width (container queries): three at ≥ 1060 px, the guide above the plots below that, one
column below 880 px with the guide first.
Decided by: Ahmad Razin Zainal Abidin (keep Dr RJ); layout details proposed by Claude

## 2026-11-19 Equations of the interp explanation blocks
Decision: the LaTeX source of every equation stays in the page (`data-tex`) and the tool draws it with HTML and CSS
(`RZTools.tex2html`) when it mounts. No KaTeX for this tool (form2d still loads it): the subset needed (fractions, scripts,
sums, matrices, stretchy brackets) is small, and the page content then holds no SVG or script for WordPress to alter.
Alternatives: KaTeX from jsDelivr as in form2d (one more run-time dependency for a page of notes); pre-rendered HTML in the
page (WordPress content full of markup, the source lost).
Decided by: Claude, for the owner to confirm

## 2026-11-19 Reference data of test/interp
Decision: the inputs and outputs of the Python codes are stored gzipped (`test/interp/reference.json.gz`, 0.7 MB instead of
1.8 MB) and read with node's zlib; `export_reference.py` rewrites it from a copy of the Python codes.
Decided by: Claude

## 2026-11-19 Range sliders drawn by base.css, v1.6.1
Decision: `.rzt-rng` sets `appearance: none` itself and draws the track (4 px, `--border` darkened 40 % towards `--fg2`) and the
thumb (16 px, `--accent`; `--fg2` when disabled) with `::-webkit-slider-*` and `::-moz-range-*`, so a slider looks the same on
the demo pages and on the website, where the Divi theme's `input { appearance: none }` had left only the thumb (all nine tools).
The 22 px hit area and the focus ring are kept. The accent fill left of the thumb that Chrome drew natively is gone: WebKit has no
pseudo-element for it, and a fill set from JS would go stale whenever a tool sets a value in code.
Alternatives: `appearance: auto` on `.rzt-rng` (one line, keeps the native fill, but the look then varies by browser and the
unfilled track stays light on a dark page); a fill from a CSS variable updated by every tool.
Decided by: Claude, for the owner to confirm

## 2026-11-28 Predict, observe, explain in the interp tool, v1.7.0
Decision: Dr RJ asks for a prediction (two or three options) before each of the six tasks in the tool, shows the task only
after the choice, and once the task is done explains the result against the prediction; a milestone met before the prediction
counts only after it, and hints no longer give the answer away. The guide starts in the tool (FEM linear alone on screen; the
first prediction is what FEM quadratic will do) and sends the reader to the notes after that. Each block of the notes on a
method gets a “Try it in the tool” button, added by the bundle when the tool mounts, so the WordPress page stays as it is; the
headings of the table open the glossary; a pointwise error plot on a log scale sits under the fit. The texts are in
`src/interp/guide.js`, and `test/interp-guide.test.mjs` checks every option marked correct and every number quoted against the
calculation. Progress saved before v1.7.0 keeps its finished steps. “Start the guide again” also restores the starting settings
(otherwise most milestones are already met and the predictions jump to their explanations), x4 begins from the starting
settings and x5/x6 count only with the quantity u, so the numbers quoted hold where they are read. The 2D line is sampled at 121
points, so every grid line of the nodes (5, 7, 9 or 11 per side) is a sample point and the error plot dips there.
Alternatives: a quiz after the steps (tests recall, not the reasoning before the result is seen); free-text predictions (no
feedback possible without a server).
Decided by: Ahmad Razin Zainal Abidin (package 1 of the proposed upgrades); questions and texts by Claude, for the owner to review

## 2026-11-29 Dr RJ texts revised after a review, v1.7.1
Decision: the texts of `src/interp/guide.js` follow a review from four sides (pedagogy, accuracy against `core.js`, Malay,
a student's view), each suggestion checked by a skeptic who re-ran the numbers; the owner chose "apply as recommended".
x4 now asks how the error of SPH in du/dx changes from 7 to 13 nodes (it stays at 0.81 while FEM linear halves): the old
question, du/dx against u, was answered right by every method, so it did not test partition of unity against reproduction.
The table of key features (g2) moves after the six predictions, because read first it gave their answers away (x5 word for
word); it is now a summary. Hints help with the task instead of opening another topic, wrong options are real
misconceptions, each explanation names its methods (it is shown without the question), the numbers are quoted as the table
prints them, and Nᵢ replaces N_i (the bubble is plain text). The table headings carry a short name above the formula
(partition of unity, Kronecker delta), which the guide and the notes name in words. The Malay buttons of Dr RJ are Malay
(Pergi ke, Petunjuk, Langkau). The milestones check the settings that their numbers need: x1 the starting settings (1D, the
half wave, u, 7 nodes); x2 the quantity u; x3 1D and “u at the nodes”; x4 du/dx, the half wave and the starting h, seen at 7
nodes after the last reset and then at 13 or more; x5 1D, u, 7 nodes, the half wave and the starting degree and weight. Each
task text says how to reach those settings (x1 and x5 start from “Back to the starting settings”), so a step skipped and
brought back later, or settings restored from an earlier visit, cannot show numbers that the table does not. The tests check
these conditions, the step order, plain text, and every new number. Progress is stored by step id, so saved progress is kept.
An independent review of the change (accuracy, Malay, code and tests; each finding checked by a skeptic) confirmed 13
findings, all applied, and refuted 6.
Not done: per-option feedback, a pause before the explanation, glossary links in the bubble (they need code and were left for
later); “alatan” stays (Kamus Dewan: “peralatan bermacam-macam alat”; change it everywhere at once or not at all); doc.html
is unchanged, so the WordPress page needs no paste for this release.
Alternatives: x4 kept as it was with the numbers corrected (text only, but the question still does not single out SPH).
Decided by: Ahmad Razin Zainal Abidin ("Ya, ikut syor", 29 Nov 2026); texts by Claude, for the owner to review
