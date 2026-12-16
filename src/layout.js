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
  function plan({ width, pixelsX, pixelsY, paper = 'A4', orientation = 'auto',
    margin = 10, overlap = 8 }) {
    if (!Object.hasOwn(sizes, paper)) throw Error('Select a supported paper size.');
    if (![...axes, 'auto'].includes(orientation)) throw Error('Choose a paper orientation.');
    if (!Number.isSafeInteger(pixelsX) || pixelsX < 1 ||
        !Number.isSafeInteger(pixelsY) || pixelsY < 1) throw Error('Image dimensions are missing.');
    const height = width * pixelsY / pixelsX;
    if (![width, height].every(n => Number.isFinite(n) && n >= 10 - 1e-8 && n <= 5000 + 1e-8))
      throw Error('Both poster sides must be between 1 and 500 cm (0.40 to 196.85 in).');
    if (!Number.isFinite(margin) || margin < 10 || margin > 30)
      throw Error('Use a margin from 10 to 30 mm.');
    if (!Number.isFinite(overlap) || overlap < 0 || overlap > 20)
      throw Error('Use an overlap from 0 to 20 mm.');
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
  const unit = name => name === 'in' ? 25.4 : 10;
  const show = (mm, name='cm') => String(Number((mm / unit(name)).toFixed(2)));
  return { plan, sizes, unit, show, rowID, sheetLimit };
})();
if (typeof module !== 'undefined') module.exports = Layout;
