# Design brief

People who make a class display, a party sign or an art print often need a poster today, not a print shop tomorrow. The job is turning one image into an exact wall size on ordinary paper without manual cropping, wasting sheets or discovering a scale mistake after printing.

**Use case:** a teacher has a landscape illustration for a 55 cm wide display. Show the finished size, find the more efficient paper orientation, print a scale check, then download only the sheets needed. Let the same preview separate into the numbered pieces of the physical job.

**How people might look for this:** “print a poster on multiple pages”, “split image into A4 sheets PDF”, “print a drawing at actual size”.

## Design principles

- Treat print geometry as physical dimensions, not CSS pixels or image metadata.
- Make real sizes and seam duplication apparent before download.
- Always preserve the entire original composition and aspect ratio.
- Keep the browser offline. No account, uploads, tracking or persistent copy of a visitor's image.
- Do not assume the printer respects the PDF. A measurable test sheet is cheaper than a spoiled poster.
