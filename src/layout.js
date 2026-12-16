/* Physical layout: all numbers below are millimetres, except PPI and counts. */
const Layout = (() => {
  const sizes = {
    A4: [210, 297], Letter: [215.9, 279.4], A3: [297, 420],
    Legal: [215.9, 355.6], A5: [148, 210], Tabloid: [279.4, 431.8]
  };
  const sheetLimit = 144;
  const axes = ['portrait', 'landscape'];
  function axis(size, paper, margin, overlap) {
    const usable = paper - 2 * margin;
    // Divide the artwork evenly: never create a nearly empty last strip.
    const count = Math.max(1, Math.ceil((size - overlap) / (usable - overlap) - 1e-10));
    const span = (size + (count - 1) * overlap) / count;
    return { count, span, step: span - overlap, offset: (paper - span) / 2 };
  }
  function rowID(index) {
    let label = '';
    do {
      label = String.fromCharCode(65 + index % 26) + label;
      index = Math.floor(index / 26) - 1;
    } while (index >= 0);
    return label;
  }
  function validate({pixelsX,pixelsY,paper,orientation,margin,overlap}) {
    if (!Object.hasOwn(sizes, paper)) throw Error('Select a supported paper size.');
    if (![...axes, 'auto'].includes(orientation)) throw Error('Choose a paper orientation.');
    if (!Number.isSafeInteger(pixelsX) || pixelsX < 1 ||
        !Number.isSafeInteger(pixelsY) || pixelsY < 1) throw Error('Image dimensions are missing.');
    if (!Number.isFinite(margin) || margin < 10 || margin > 30)
      throw Error('Use a margin from 10 to 30 mm.');
    if (!Number.isFinite(overlap) || overlap < 0 || overlap > 20)
      throw Error('Use an overlap from 0 to 20 mm.');
  }
  function plan({ width, pixelsX, pixelsY, paper = 'A4', orientation = 'auto',
    margin = 10, overlap = 8 }) {
    validate({pixelsX,pixelsY,paper,orientation,margin,overlap});
    const height = width * pixelsY / pixelsX;
    if (![width, height].every(n => Number.isFinite(n) && n >= 10 - 1e-8 && n <= 5000 + 1e-8))
      throw Error('Both poster sides must be between 1 and 500 cm (0.40 to 196.85 in).');
    const options = axes.map(direction => {
      let [pw, ph] = sizes[paper];
      if (direction === 'landscape') [pw, ph] = [ph, pw];
      const x = axis(width, pw, margin, overlap);
      const y = axis(height, ph, margin, overlap);
      return { direction, pw, ph, x, y, count: x.count * y.count };
    });
    // On a tie, prefer the layout with the shorter length of interior seams.
    const cost = o => (o.x.count - 1) * height + (o.y.count - 1) * width;
    const best = [...options].sort((a,b) => a.count - b.count || cost(a) - cost(b))[0];
    const chosen = orientation === 'auto' ? best : options.find(o => o.direction === orientation);
    const { direction, pw, ph, x, y, count } = chosen;
    if (count > sheetLimit)
      throw Error('That takes ' + count + ' sheets. Reduce the size or choose larger paper (max 144 sheets).');
    const tiles = [];
    for (let row = 0; row < y.count; row++) {
      for (let col = 0; col < x.count; col++) {
        const id = rowID(row) + (col + 1);
        tiles.push({ id, row, col, index: tiles.length, left: col * x.step, top: row * y.step });
      }
    }
    return { width, height, paper, pw, ph, margin, overlap, direction, count,
      options, best, x, y, tiles, ppi: pixelsX * 25.4 / width };
  }
  // Inverse of the normal layout problem. For each possible number of
  // columns the tallest affordable grid dominates every shorter grid.
  function fit({pixelsX,pixelsY,paper='A4',orientation='auto',margin=10,overlap=8},budget) {
    if (!Number.isInteger(budget) || budget < 1 || budget > sheetLimit)
      throw Error('Choose a whole number from 1 to 144.');
    validate({pixelsX,pixelsY,paper,orientation,margin,overlap});
    const ratio=pixelsX/pixelsY;
    let widest=0;
    for (const direction of axes) {
      if (orientation!=='auto' && orientation!==direction) continue;
      let [pw,ph]=sizes[paper];
      if (direction==='landscape') [pw,ph]=[ph,pw];
      for(let cols=1;cols<=budget;cols++) {
        const rows=Math.floor(budget/cols);
        const maxW=Math.min(5000,cols*(pw-2*margin-overlap)+overlap);
        const maxH=Math.min(5000,rows*(ph-2*margin-overlap)+overlap);
        widest=Math.max(widest,Math.min(maxW,maxH*ratio));
      }
    }
    if (widest<10-1e-8 || widest/ratio<10-1e-8)
      throw Error('More sheets are needed to keep both sides at least 1 cm.');
    return plan({width:widest,pixelsX,pixelsY,paper,orientation,margin,overlap});
  }
  const unit = name => name === 'in' ? 25.4 : 10;
  const show = (mm, name='cm') => String(Number((mm / unit(name)).toFixed(2)));
  return { plan, fit, sizes, unit, show, rowID, sheetLimit };
})();
if (typeof module !== 'undefined') module.exports = Layout;
