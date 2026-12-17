/* A full poster shares one image across pages. A reprint encodes only
   the selected sheet. Trim and registration marks stay outside the art. */
const Press = (() => {
  const pt = mm => mm * 72 / 25.4;
  const n = value => String(+value.toFixed(5));
  const mm = value => n(pt(value));
  const ascii = s => new TextEncoder().encode(s);
  const join = fragments => {
    const parts = fragments.map(f => typeof f === 'string' ? ascii(f) : f);
    const out = new Uint8Array(parts.reduce((s,p) => s + p.length, 0));
    let pos = 0;
    for (const part of parts) { out.set(part,pos); pos += part.length; }
    return out;
  };
  function documentBytes(plan, pages, image) {
    const objects = [];
    const add = (...obj) => objects.push(obj);
    const base = image ? 6 : 5;
    add('<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>');
    add('<< /Type /Pages /Count ' + pages.length + ' /Kids [' +
      pages.map((_,i) => (base + 2 * i) + ' 0 R').join(' ') + '] >>');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
    if (image) {
      const { width, height, bytes, lossless } = image;
      if (!bytes?.length || !(bytes instanceof Uint8Array)) throw Error('Image encoding failed.');
      add('<< /Type /XObject /Subtype /Image /Width ' + width + ' /Height ' + height +
        ' /BitsPerComponent 8 /ColorSpace /DeviceRGB /Filter /' +
        (lossless ? 'FlateDecode' : 'DCTDecode') + ' /Length ' + bytes.length +
        ' >>\nstream\n', bytes, '\nendstream');
    }
    for (const page of pages) {
      const content = ascii(page);
      add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + mm(plan.pw) + ' ' + mm(plan.ph) +
        '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>' +
        (image ? ' /XObject << /Art 5 0 R >>' : '') +
        ' >> /Contents ' + (objects.length + 2) + ' 0 R >>');
      add('<< /Length ' + content.length + ' >>\nstream\n',content,'\nendstream');
    }
    const header = new Uint8Array([37,80,68,70,45,49,46,55,10,37,224,225,226,227,10]);
    const parts = [header], offsets = [];
    let position = header.length;
    function push(chunk) {
      const bytes = typeof chunk === 'string' ? ascii(chunk) : chunk;
      parts.push(bytes); position += bytes.length;
    }
    objects.forEach((obj,i) => {
      offsets.push(position); push((i+1) + ' 0 obj\n');
      obj.forEach(push); push('\nendobj\n');
    });
    const refs = position, total = objects.length + 1;
    push('xref\n0 ' + total + '\n0000000000 65535 f \n');
    offsets.forEach(pos => push(String(pos).padStart(10,'0') + ' 00000 n \n'));
    push('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + refs + '\n%%EOF\n');
    return join(parts);
  }
  // Print drawing helpers take a top-left origin like the live preview.
  function page(plan) {
    const ops = ['0 G 0 g 0.4 w'];
    const v = y => mm(plan.ph - y);
    function line(x, y, xx, yy, weight = .4) {
      ops.push(n(weight) + ' w ' + mm(x)+' '+v(y)+' m '+mm(xx)+' '+v(yy)+' l S');
    }
    function text(x, y, content, size=8, bold=false) {
      const clean = content.replace(/[^ -~]/g,'?').replace(/[()\\]/g,'\\$&');
      ops.push('BT /F' + (bold ? 2 : 1) + ' ' + n(size) + ' Tf ' +
        mm(x)+' '+v(y)+' Td (' + clean + ') Tj ET');
    }
    return { ops, text, line, value: () => ops.join('\n') + '\n' };
  }
  function sheet(plan, tile, artwork = plan) {
    const { x, y, ph, count, overlap, pw } = plan;
    const { width, height, left = 0, top = 0 } = artwork;
    const { ops, text, line, value } = page(plan);
    const x1 = x.offset, x2 = x1 + x.span, y1 = y.offset, y2 = y1 + y.span;
    ops.push('q', [x1, ph-y2, x.span, y.span].map(mm).join(' ') + ' re W n',
      [width,0,0,height,x1-tile.left+left,ph-y1+tile.top-top-height].map(mm).join(' ') + ' cm',
      '/Art Do','Q');
    for (const xx of [x1,x2]) {
      line(xx,y1-4,xx,y1-1); line(xx,y2+1,xx,y2+4);
    }
    for (const yy of [y1,y2]) {
      line(x1-4,yy,x1-1,yy); line(x2+1,yy,x2+4,yy);
    }
    // A pair of shorter marks points to the next sheet's leading edge.
    if (overlap > 0 && tile.col + 1 < x.count) {
      line(x2-overlap,y1-2.5,x2-overlap,y1-.5,.8);
      line(x2-overlap,y2+.5,x2-overlap,y2+2.5,.8);
    }
    if (overlap > 0 && tile.row + 1 < y.count) {
      line(x1-2.5,y2-overlap,x1-.5,y2-overlap,.8);
      line(x2+.5,y2-overlap,x2+2.5,y2-overlap,.8);
    }
    // Labels always occupy the outside page border, not the trim area.
    const titleY=Math.min(15,y1-4.4);
    const footerY=ph-Math.min(13,y1-6);
    text(13,titleY,tile.id + '    /    ' + (tile.index+1) + ' of ' + count, 8, true);
    text(pw-60,titleY,plan.paper + '    /    PRINT AT 100%',7);
    text(13,footerY,'Paperjig    /    ' + x.count + ' x ' + y.count + ' sheets    /    ' +
      (count === 1 ? 'no seams' : n(overlap)+' mm overlap'),7);
    return value();
  }
  function poster(plan, image, only = null) {
    // Never accept the former clip-only signature with a full encoded image.
    if (only !== null) throw Error('Use reprint for an individual sheet.');
    return documentBytes(plan, plan.tiles.map(tile => sheet(plan,tile)),image);
  }
  // A trim can cut through a source pixel. Keep every intersecting cell at
  // its original scale, snapping away floating-point noise at integer edges.
  function pixelRange(start, span, length, pixels) {
    const scale = pixels / length;
    const epsilon = 8 * Number.EPSILON * pixels;
    const first = Math.max(0, Math.floor(start * scale + epsilon));
    const end = Math.min(pixels, Math.ceil((start + span) * scale - epsilon));
    return { first, count: end - first };
  }
  async function reprint(plan, canvas, lossless, index) {
    const tile = plan.tiles[index];
    if (!Number.isInteger(index) || !tile) throw Error('Unknown sheet.');
    const x = pixelRange(tile.left, plan.x.span, plan.width, canvas.width);
    const y = pixelRange(tile.top, plan.y.span, plan.height, canvas.height);
    const image = await encode(canvas, lossless, {
      left: x.first, top: y.first, width: x.count, height: y.count
    });
    // Do not stretch a rounded crop to the trim box. Its fractional edges
    // are clipped in PDF space so registration matches the full poster.
    const mmX = plan.width / canvas.width, mmY = plan.height / canvas.height;
    const artwork = {
      left: x.first * mmX, top: y.first * mmY,
      width: x.count * mmX, height: y.count * mmY
    };
    return documentBytes(plan, [sheet(plan,tile,artwork)], image);
  }
  function proof(plan) {
    const { pw, ph, x, y } = plan;
    const { text, line, value } = page(plan);
    const xx = (pw-101.6)/2;
    text(14, 17, 'Paperjig   /   Check the scale', 16, true);
    text(14, 25, plan.paper+' '+plan.direction+'    /    '+n(pw)+' x '+n(ph)+' mm    /    Actual size (100%)',9);
    text(14, 32, 'Disable Fit to page, shrinking and borderless enlargement.',9);
    line(xx,47,xx+100,47,.8);
    for (let i=0;i<=100;i++) line(xx+i,47,xx+i,47-(i%10===0?4:i%5===0?2.5:1.5));
    text(xx,53,'100 mm   /   10 cm',9,true);
    line(xx,65,xx+101.6,65,.8);
    for (let i=0;i<=32;i++) line(xx+i*3.175,65,xx+i*3.175,65-(i%8===0?4:i%4===0?3:1.7));
    text(xx,71,'4 inches',9,true);
    text(14,82,'Measure both lines before printing the poster.',10,true);
    text(14,88,'If either differs, check the paper size and print settings.',9);
    text(14,99,'Assembly: '+ x.count +' across x '+ y.count +' down   /   '+plan.count+' sheets',10,true);
    text(14,106,'Start at A1. Trim to the longer corner marks on each sheet.',9);
    text(14,112,plan.overlap && plan.count > 1
      ? 'Match the artwork with '+n(plan.overlap)+' mm overlap, then tape the backs.'
      : 'Join matching cut edges and tape the backs if needed.',9);
    text(14,118,'Finished size: '+ (+plan.width.toFixed(2)) +' x '+ (+plan.height.toFixed(2)) +' mm.',9);
    const cell = Math.min((pw-28)/x.count, (ph-135)/y.count, 24);
    if (cell >= 6) {
      const top = 124;
      for (let col=0;col<=x.count;col++) line(14+col*cell,top,14+col*cell,top+cell*y.count);
      for (let row=0;row<=y.count;row++) line(14,top+row*cell,14+cell*x.count,top+row*cell);
      for (const tile of plan.tiles)
        text(14+cell*(tile.col+.16),top+cell*(tile.row+.6),tile.id,Math.min(10,cell*.83),true);
    } else text(14,129,'Letters mark rows from top to bottom. Numbers run left to right.',8);
    return documentBytes(plan, [value()]);
  }
  async function encode(canvas, lossless, crop = null) {
    const {width, height} = crop || canvas;
    const left = crop?.left ?? 0, top = crop?.top ?? 0;
    if (!lossless) {
      // Crop before JPEG compression: even a block on the edge must not
      // sample off-sheet colors. No resampling or downscaled preview.
      let source = canvas;
      if (width !== canvas.width || height !== canvas.height) {
        source = document.createElement('canvas');
        source.width = width; source.height = height;
        const ctx = source.getContext('2d', {alpha:false});
        if (!ctx) throw Error('Insufficient memory for this sheet. Try a smaller image.');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(canvas,left,top,width,height,0,0,width,height);
      }
      let blob;
      try {
        blob = await new Promise(resolve => source.toBlob(resolve, 'image/jpeg', .97));
      } finally {
        if (source !== canvas) source.width = 0;
      }
      if (!blob || blob.type !== 'image/jpeg') throw Error('Could not encode the photo.');
      return { width, height, lossless, bytes: new Uint8Array(await blob.arrayBuffer()) };
    }
    const ctx = canvas.getContext('2d');
    // Stream narrow strips so the extra working memory does not scale with height.
    let next = 0;
    const strips = new ReadableStream({
      pull(controller) {
        if (next === height) { controller.close(); return; }
        const h = Math.min(64,height-next);
        const rgba = ctx.getImageData(left,top+next,width,h).data;
        const rgb = new Uint8Array(width*h*3);
        for (let i=0,j=0;i<rgba.length;i+=4) {
          rgb[j++] = rgba[i]; rgb[j++] = rgba[i+1]; rgb[j++] = rgba[i+2];
        }
        next += h; controller.enqueue(rgb);
      }
    });
    const compressed = strips.pipeThrough(new CompressionStream('deflate'));
    const bytes = new Uint8Array(await new Response(compressed).arrayBuffer());
    return { width, height, lossless, bytes };
  }
  return { poster, reprint, proof, encode };
})();
if (typeof module !== 'undefined') module.exports = Press;
