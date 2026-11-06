# Third-party components

| Component | Version | Licence (SPDX) | How used | Obligation / notice | Source |
| --- | --- | --- | --- | --- | --- |
| KaTeX (script and fonts) | 0.16.11 | MIT | form2d loads the script and fonts from jsDelivr at run time (SRI-pinned) | none for linking | github.com/KaTeX/KaTeX |
| KaTeX stylesheet | 0.16.11 | MIT | vendored as `src/form/katex.min.css`, carried inside the bundle | keep `src/form/KATEX-LICENSE` | github.com/KaTeX/KaTeX |
| terser | 5.31.6 | BSD-2-Clause | development dependency: minifies the bundle | none (not distributed) | npmjs.com/package/terser |
| terser's dependencies (acorn, commander, source-map, source-map-support, buffer-from, @jridgewell/*) | as locked | MIT, BSD-3-Clause | development only | none (not distributed) | npm |
| numpy, matplotlib | user's own installation | BSD-3-Clause; matplotlib licence (PSF-based) | imported by the Python scripts that form2d writes | none (not distributed) | numpy.org, matplotlib.org |
