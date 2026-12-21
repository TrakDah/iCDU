# Interface of `NavSystems/Shared/Templates/Highlight/Highlight.js` (specification for iCDU's own implementation)

The sim's fs-base file defines the element `<glasscockpit-highlight>`, which older glass cockpits use to dim
the instrument and frame selected rectangles (e.g. in tutorials). iCDU replaces the file because the TriStar's INS/PMS
loads it but not `dataStorage.js`. Since 2026-12-20 iCDU's file is an **independent implementation**; the behaviour is
described here in our own words, and the implementation was written against this description.

## The element

- The class is called `Highlight` and is registered as `glasscockpit-highlight`.
- Observed attributes: `active`, `elements`, `background-opacity`.
- The element draws an SVG the size of the instrument. Size and position are taken from
  `globalPanelData.daInstruments[0].vPosAndSize` (`x`, `y` = position, `z` = width, `w` = height). Built the first time
  the height is not 0 (when connected to the document and on every attribute change).
- **active:** `"true"` shows the SVG and sets the class `fade` on the element; anything else hides it and removes the class.
- **background-opacity:** a black overlay with that opacity (default `0.30`).
- **elements:** rectangles separated by `;`, each rectangle `"x1 y1 x2 y2"` in panel coordinates (integers). Each rectangle
  is widened by 4 px in every direction, moved to the instrument's coordinates (minus the instrument's position) and clipped to
  the instrument's surface. The overlay has holes where the rectangles (their union) are. The union's outline is drawn with a 6 px
  cyan line (`#01b0f1`). Empty entries are skipped.

## Known, intentional differences

- The original merges the rectangles into polygons with its own geometry (the helper classes `drawPoint` and `drawPath`).
  iCDU's file produces the same picture with SVG masks and does not have those helper classes. None of the scripts examined
  (the TriStar's INS) uses them.
- The corners of the lines where two rectangles meet can differ by a pixel.

## Dependency on Sim Updates

Checked before every release and after major Sim Updates (docs/GLOBAL-OVERRIDES.md): compare the sim's current file with
the attribute list and format above. Uses the sim's global `Avionics.SVG.NS`, `diffAndSetAttribute` and
`globalPanelData`.

Verified 2026-12-20 against MSFS 2024 1.9.37: automated tests; a visual comparison with the original in 12 cases
(tools/highlight-compare.html); in the sim, loaded in the TriStar's INS/PMS (the iCDU screen works), and an element created
via the debugger in the instrument with the sim's own globals: size from the panel, holes and outline, opacity, `fade`
and deactivation as expected. No instrument has yet been seen using the element on its own.
