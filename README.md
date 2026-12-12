# RoofRackConfig

Simple configurator for designing roof racks. Set the dimensions of a welded tube basket rack, see the fabrication drawing update live, and export it as a 2-sheet 11x17 PDF.

**Run it:** turn on GitHub Pages (Settings > Pages > Deploy from branch > `main` / root), then open `https://isocordev.github.io/RoofRackConfig/`. It also runs by opening `index.html` directly. No build step, no server; jsPDF is vendored in `vendor/`.

## What it models

| Mark | Part | Notes |
|---|---|---|
| A | Top frame | Rolled rectangle, 4 bends, one butt seam |
| B | Floor frame | Rolled rectangle under A, set by rail spacing (c-c) and inset |
| C | Posts | Evenly spaced between A and B, saddle coped both ends |
| D | Floor slats | Run lengthwise in the plane of B, coped into B |
| E | Mount bars | Run across the width under B and the slats |
| F | Mount legs | Coped to E, length set by mount height |

Lengths accept fractions (`31 1/2`, `3/4`) or decimals. Wall accepts `solid` for rod.

## The PDF

- **Sheet 1:** plan view, front and right side elevations to a standard scale, an isometric, balloons keyed to the cut list, and general notes.
- **Sheet 2:** cut list (c-c length, long point and short point cut lengths, end prep, total length and weight per mark), stock totals by tube size, bend schedules with tape marks for both frames, and a saddle cope detail.

The preview in the browser uses the same drawing data as the PDF, so what you see is what exports.

## Assumptions to check

- Cope math assumes a branch tube meeting a rail at 90 degrees on center. Long point = c-c minus the distance from each rail's centerline to where the branch edge meets it.
- Frame lengths are on the tube centerline. Bend marks are tangent starts; test bend a drop first, because CLR and springback depend on your die.
- If inset is not zero, posts lean and need angled copes; the cut list gives the straight-line c-c only.
- The app flags posts or slats that land in a bend, copes that can't work (branch bigger than rail) and similar conflicts.

## Files

- `js/geometry.js` parses inputs, builds the geometry and cut list, runs the checks
- `js/drawing.js` lays out both sheets
- `js/render.js` draws sheet primitives to SVG (preview) or jsPDF (export)
- `js/app.js` handles the form, preview, export, save/load JSON, shareable link
