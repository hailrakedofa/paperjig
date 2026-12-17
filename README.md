# Paperjig

Print one image as a **full-size poster across multiple sheets** of A4, Letter or other everyday paper. Paperjig turns a JPEG, PNG or WebP into a tiled PDF with numbered pages, trim marks and adjustable overlap. It runs offline in a single HTML file.

**[Get Paperjig.html](https://github.com/hailrakedofa/paperjig/blob/main/Paperjig.html)** → click **Download raw file** (↓). The separate **Raw** link displays the source as text.

[See the six-sheet preview](docs/sheets.png) · [Read the design brief](DESIGN.md)

![Paperjig showing the original Alpine illustration at 55 by 44 centimetres on six A4 sheets, alongside print controls.](docs/workbench.png)

## Quick start

1. **Save [Paperjig.html](https://github.com/hailrakedofa/paperjig/blob/main/Paperjig.html)** using GitHub’s **Download raw file** button. Double-click the saved file and open it in a modern desktop browser. No installation, local server, account or internet connection is needed after download.
2. Try the built-in **Alpine** print first. Switch from **Poster** to **Sheets** to separate the image into the pages that will come out of the printer. Select a tile for a close look.
3. **Open image**, drop a file onto the workbench or paste an image. Set the final width or height in centimetres or inches. The other dimension follows automatically.
4. Pick your paper. Download a **scale test sheet** first. Print it single-sided at **Actual size / 100%**. Disable Fit, Shrink and borderless enlargement. Measure both lines with a ruler: 100 mm and 4 inches.
5. **Download PDF** when the lines measure correctly. Print with the same settings. Note the page IDs on the backs, trim to the long corner marks, line up the repeated artwork and tape the backs together.

## How big can I go with six sheets?

A teacher needs a **55 × 44 cm** classroom display. With a 10 mm minimum margin and 8 mm overlap, the sample takes **six portrait A4 sheets instead of nine landscape sheets**. Auto picks the smaller job. Choose **Fit to sheets → 6** to get the largest version that fits the same supply: **55.4 × 44.32 cm**.

![The six sheets are arranged in two rows, A1–A3 on top and B1–B3 beneath.](docs/sheets.png)

Smudged the middle page of the bottom row? Choose **B2 → Download B2 only** instead of rerunning the whole job. For keyboard navigation, tab into the poster, move with the arrow keys, then press Enter. In the preview, Left and Right step through pages and Escape returns to the poster.

## Paper, precision and privacy

- **Paper:** A4, US Letter, A3, US Legal, A5 and Tabloid. Portrait, landscape and automatic orientation. The minimum artwork margin ranges from 10 to 30 mm. Overlap ranges from 0 to 20 mm. Short ticks indicate where the adjoining image starts. At zero overlap, join the cut edges directly.
- **Size:** 1–500 cm on each side and at most 144 sheets. The internal geometry uses millimetres, not screen pixels or the image’s DPI metadata. Linked dimensions are rounded for display. PPI is a viewing-quality hint, not a guarantee of print sharpness. If your printer clips the marks, increase the margin and run the scale test again.
- **Images:** up to 24 MiB, 20 megapixels and 8,192 pixels per side. Transparent pixels become white. Animated images use a single frame. The PDF uses a high-quality JPEG for photos. For diagrams, use lossless compression under **Margins & overlap**. It is selected by default for PNGs when the browser supports CompressionStream.
- **Local processing:** no uploads, analytics, external fonts, persistent image storage or runtime dependencies. Closing the tab clears the workbench. The full poster PDF stores the entire image once, shared across all its pages.
- **Sharing a single sheet:** use **Download B2 only** in Paperjig rather than picking a page from the full PDF. Paperjig crops the artwork before JPEG or lossless compression, keeping the same resolution and print scale. Check the overlap before sharing: repeated artwork and pixels that straddle a cut are included. This is not a redaction tool. Older reprints may contain the full image; regenerate them with the updated HTML.
- **Test before printing:** the PDF requests no scaling, but a printer driver can override that setting. Use the test sheet before printing a large job or relying on a precise physical measurement.

## How the layout works

For each axis, let `P` be the usable paper length after margins, `S` the final print length and `O` the overlap. Paperjig computes:

```text
sheet count = max(1, ceil((S − O) / (P − O)))
tile length = (S + (sheet count − 1) × O) / sheet count
tile step   = tile length − O
```

Every tile on the axis has the same length. This avoids a thin strip on the last page. Auto compares both orientations and breaks ties by total interior seam length. The reverse calculator tries each affordable column count with the tallest grid that the sheet budget permits, then selects the largest uncropped print.

## Develop and verify

Open `index.html` to run directly from source. With Node.js 20 or newer, no npm install is needed:

```sh
node --test
node tools/build.js          # regenerate the standalone HTML
node tools/build.js --check  # fail if the checked-in build differs
```

The optional browser suite uses Python, Playwright, Pillow and PyMuPDF:

```sh
python -m pip install -r tests/requirements.txt
python -m playwright install chromium
python tests/browser.py
```

Set `CHROME_BIN` to use an existing Chromium executable. Pass `--screenshots` to refresh the workbench screenshot, sheet preview and [social card](docs/social.png). The suite opens the actual local files offline, checks 19 viewport widths, imports generated image fixtures, downloads PDFs and renders their pages independently. It checks the scale bars, seams, 144-sheet limit and the actual pixels in every A4 reprint. On a synthetic Letter job, changing all artwork outside one sheet must leave that sheet’s PDF byte-identical in both compression modes. Touch emulation is not a physical phone test; digital PDF checks do not replace a print test.

## Share

> Turn a picture into a wall poster with the printer you already own. Paperjig shows every sheet before you use any ink, and the whole tool works offline. https://github.com/hailrakedofa/paperjig
