"""Exercise the actual file:// entry points offline and decode their downloaded PDFs."""
import argparse
import base64
import io
import os
from pathlib import Path
import re
import tempfile

import fitz
from PIL import Image
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
MM = 25.4 / 72
WIDTHS = (320, 360, 375, 376, 390, 430, 555, 556, 640, 768, 900, 901, 1024,
          1100, 1101, 1280, 1366, 1440, 1920)
TILES = ("A1", "A2", "A3", "B1", "B2", "B3")


def near(actual, expected):
    assert abs(actual - expected) < .001, (actual, expected)


def fixture(fmt="PNG", size=(500, 400), exif=None):
    """Generated test pattern. Each block has an independently predictable color."""
    img = Image.new("RGBA", size)
    if size == (500, 400):
        for row in range(4):
            for col in range(5):
                img.paste((30 + col * 40, 20 + row * 60, 40, 255),
                          (col * 100, row * 100, col * 100 + 100, row * 100 + 100))
        img.paste((0, 0, 0, 0), (0, 0, 3, 3))
    raw = io.BytesIO()
    if fmt == "JPEG":
        img = img.convert("RGB")
    img.save(raw, fmt, **({"exif": exif} if exif else {}))
    return {"name": "Test chart." + fmt.lower(), "mimeType": "image/" + fmt.lower(),
            "buffer": raw.getvalue()}


def verify_poster(doc, png=False, only=None):
    assert doc.page_count == (6 if only is None else 1)
    resource_ids = set()
    span_x, span_y = (550 + 2 * 8) / 3, (440 + 8) / 2
    margin_x, margin_y = (210 - span_x) / 2, (297 - span_y) / 2
    for i, page in enumerate(doc):
        index = i if only is None else only
        row, col = divmod(index, 3)
        near(page.rect.width * MM, 210)
        near(page.rect.height * MM, 297)
        caption = " ".join(page.get_text().split())
        assert f"{TILES[index]} / {index+1} of 6" in caption, caption
        assert "8 mm overlap" in caption and "PRINT AT 100%" in caption
        (image,) = page.get_images()
        width, height = (500, 400) if png else (3300, 2640)
        left, top, right, bottom = 0, 0, width, height
        if only is not None:
            # Fixed reference windows for the 55 x 44 cm, 8 mm overlap job.
            if png:
                left, right = [(0, 172), (164, 336), (328, 500)][col]
                top, bottom = [(0, 204), (196, 400)][row]
            else:
                left, top = col * 1084, row * 1296
                right, bottom = left + 1132, top + 1344
        assert image[2:4] == (right - left, bottom - top)
        assert image[-1] == ("FlateDecode" if png else "DCTDecode")
        resource_ids.add(image[0])
        (placed,) = page.get_image_rects(image[0])
        near(placed.width * MM, (right - left) * 550 / width)
        near(placed.height * MM, (bottom - top) * 440 / height)
        near(placed.x0 * MM, margin_x - col * (span_x - 8) + left * 550 / width)
        near(placed.y0 * MM, margin_y - row * (span_y - 8) + top * 440 / height)
        crop = re.search(rb"([0-9. ]+) re W n", page.read_contents())
        assert crop
        for value, expected in zip(crop.group(1).split(), (margin_x, margin_y, span_x, span_y)):
            near(float(value) * MM, expected)
        assert len(page.get_drawings()) == 8 + (col < 2) * 2 + (row < 1) * 2
        # A separate PDF renderer, not the live canvas preview, must see the
        # right color in the middle of every sheet and white unprinted borders.
        raster = page.get_pixmap()
        assert raster.pixel(5, 5) == (255, 255, 255)
        center = raster.pixel(raster.width // 2, raster.height // 2)
        if png:
            assert center == (30 + col * 80, 20 + (1 + row) * 60, 40), (index, center)
        else:
            assert min(center) < 220, (index, center)
    assert len(resource_ids) == 1
    if png:
        raw = doc.xref_stream(resource_ids.pop())
        with Image.open(io.BytesIO(fixture()['buffer'])) as source:
            white = Image.new('RGB', source.size, 'white')
            white.paste(source, mask=source.getchannel('A'))
        assert raw == white.crop((left, top, right, bottom)).tobytes()


def verify_proof(doc, size, assembly):
    assert doc.page_count == 1
    page = doc[0]
    near(page.rect.width * MM, size[0])
    near(page.rect.height * MM, size[1])
    assert not page.get_images()
    assert assembly in " ".join(page.get_text().split())
    lengths = [stroke['rect'].width * MM for stroke in page.get_drawings()
               if stroke['rect'].width * MM > 90 and stroke['width'] > .7]
    assert len(lengths) == 2
    near(lengths[0], 100)
    near(lengths[1], 101.6)
    for block in page.get_text("blocks"):
        assert page.rect.contains(fitz.Rect(block[:4]))
    page.get_pixmap()


def verify_isolation(page, download):
    """Change every pixel outside B2. Neither reprint may change, even in JPEG mode."""
    page.click('summary')
    page.fill('#overlap', '0')
    page.select_option('#paper', 'Letter')
    page.click('#landscape')
    page.fill('#width', '60')
    posters, reprints = [], []
    # A 3 x 2 grid of 259 x 251 px on landscape Letter. Non-JPEG-aligned
    # boundaries force the encoder to handle partial edge blocks.
    tile = Image.new('RGB', (259, 251), (253, 235, 30))
    tile.paste((28, 70, 192), (3, 5, 257, 249))
    for variant in (0, 1):
        source = Image.new('RGB', (777, 502))
        for i, color in enumerate(('red', 'lime', 'blue', 'cyan', 'black', 'magenta')):
            row, col = divmod(i, 3)
            block = Image.new('RGB', tile.size, color)
            if variant:
                block = Image.eval(block, lambda x: 255 - x)
            source.paste(tile if i == 4 else block, (259 * col, 251 * row))
        buf = io.BytesIO()
        source.save(buf, format='PNG')
        name = f'Tiles-{variant}.png'
        page.set_input_files('#file', {'name': name, 'mimeType': 'image/png', 'buffer': buf.getvalue()})
        expect(page.locator('#filename')).to_have_text(name)
        assert page.inner_text('#layout') == '3 across × 2 down · landscape'
        with download(page, '#save', '3x2-Letter.pdf') as full:
            assert full.page_count == 6
            assert full[0].get_images()[0][2:4] == source.size
            posters.append(Path(full.name).read_bytes())

        outputs = []
        for lossless in (True, False):
            page.set_checked('#lossless', lossless)
            page.click('#pieces button:nth-child(5)')
            assert page.inner_text('#reprintNote') == 'The PDF is cropped to B2. No overlap.'
            with download(page, '#single', 'B2-Letter.pdf') as doc:
                assert doc.page_count == 1 and not doc.embfile_count()
                sheet = doc[0]
                near(sheet.rect.width * MM, 279.4)
                near(sheet.rect.height * MM, 215.9)
                assert 'B2' in sheet.get_text() and len(sheet.get_drawings()) == 8
                (image,) = sheet.get_images()
                assert image[2:4] == tile.size
                assert image[-1] == ('FlateDecode' if lossless else 'DCTDecode')
                assert [i for i in range(1, doc.xref_length())
                        if doc.xref_get_key(i, 'Subtype')[1] == '/Image'] == [image[0]]
                (placed,) = sheet.get_image_rects(image[0])
                near(placed.width * MM, 200)
                near(placed.height * MM, 200 * 251 / 259)
                if lossless:
                    assert doc.xref_stream(image[0]) == tile.tobytes()
                else:
                    rgb = fitz.Pixmap(doc, image[0]).pixel(129, 125)
                    assert max(abs(a - b) for a, b in zip(rgb, tile.getpixel((129, 125)))) < 5
                outputs.append(Path(doc.name).read_bytes())
            page.keyboard.press('Escape')
        reprints.append(outputs)
        # Reprinting in either mode must not replace the full-image cache.
        page.check('#lossless')
        with download(page, '#save', '3x2-Letter.pdf') as full:
            assert Path(full.name).read_bytes() == posters[-1]
    assert posters[0] != posters[1]
    assert reprints[0] == reprints[1]
    print('✓ Zero overlap: changing every off-sheet pixel leaves both B2 PDFs byte-identical')


def exercise(browser, out, screenshots):
    errors, network = [], []
    exports = 0

    def open_app(file='Paperjig.html', touch=False, no_lossless=False):
        ctx = browser.new_context(offline=True, accept_downloads=True, has_touch=touch,
                                  is_mobile=touch, reduced_motion='reduce',
                                  viewport={'width': 390 if touch else 1420,
                                            'height': 844 if touch else 880})
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        page.on("request", lambda req: network.append(req.url)
                if req.url.startswith(("http:", "https:", "ws:", "wss:")) else None)
        if no_lossless:
            page.add_init_script("window.CompressionStream = undefined")
        page.goto((ROOT / file).as_uri())
        expect(page.locator('#count')).to_have_text('6 sheets')
        expect(page.locator('#thumbnail')).to_have_js_property('complete', True)
        assert page.locator('#thumbnail').evaluate('el=>el.naturalWidth') > 0
        return page

    def download(page, selector, suffix):
        nonlocal exports
        with page.expect_download() as event:
            page.click(selector)
        transfer = event.value
        assert transfer.suggested_filename.endswith(suffix), transfer.suggested_filename
        path = out / transfer.suggested_filename
        transfer.save_as(path)
        exports += 1
        return fitz.open(path)

    def check_bounds(page, width):
        page.set_viewport_size({'width': width, 'height': 768})
        page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        violations = page.evaluate("""() => {
          const bad=[];
          if (document.documentElement.scrollWidth > innerWidth) bad.push('page');
          for(const selector of ['.toolbar','.artboard','.filebar','.setup','.full','.size-title',
               '.inputs','.budget-line','.budget-result','.navigation','dialog[open]']) {
            const el=document.querySelector(selector);
            if(el && el.clientWidth && el.scrollWidth>el.clientWidth+1)bad.push(selector);
          }
          for (const el of document.querySelectorAll('button,input[type=number],select,summary')) {
            const r=el.getBoundingClientRect();
            if(r.width && (r.x< -1 || r.right>innerWidth+1))bad.push(el.id||el.className);
          }
          return bad;
        }""")
        assert not violations, (width, violations)

    desktop = open_app()
    assert desktop.locator('#layout').inner_text() == '3 across × 2 down · portrait'
    assert desktop.locator('button.tile').count() == 6
    if screenshots:
        desktop.mouse.move(0, 0)
        desktop.wait_for_timeout(350)
        desktop.screenshot(path=ROOT/'docs'/'workbench.png')
    with download(desktop, '#save', 'Alpine-3x2-A4.pdf') as doc:
        verify_poster(doc)
    with download(desktop, '#proof', 'scale-check-A4.pdf') as doc:
        verify_proof(doc, (210, 297), '3 across x 2 down')
    desktop.click('#exploded')
    assert desktop.locator('#exploded').get_attribute('aria-pressed') == 'true'
    if screenshots:
        desktop.mouse.move(0, 0)
        desktop.wait_for_timeout(150)
        desktop.locator('#artboard').screenshot(path=ROOT/'docs'/'sheets.png')
    desktop.focus('button.tile:first-child')
    for key in ['ArrowRight', 'ArrowDown', 'Enter']:
        desktop.keyboard.press(key)
    assert desktop.inner_text('#inspectTitle') == 'Sheet B2'
    desktop.keyboard.press('ArrowRight')
    assert desktop.is_disabled('#next')
    assert 'cropped to B3' in desktop.inner_text('#reprintNote')
    desktop.keyboard.press('ArrowLeft')
    assert desktop.inner_text('#reprintNote') == 'The PDF is cropped to B2, including the 8 mm overlap.'
    with download(desktop, '#single', 'Alpine-B2-A4.pdf') as doc:
        verify_poster(doc, only=4)
    desktop.keyboard.press('Escape')
    assert desktop.evaluate("document.activeElement.title.endsWith('B2')")
    assert desktop.locator('button.tile[tabindex="0"]').count() == 1
    print("✓ Original six-page PDF, vector trim marks, shared raster, B2 reprint and exact proof scales")

    for _ in range(3):
        desktop.click('#in')
        assert desktop.input_value('#width') == '21.65'
        desktop.click('#cm')
        assert desktop.input_value('#width') == '55'
    desktop.click('#portrait')
    desktop.click('#landscape')
    assert desktop.inner_text('#count') == '9 sheets'
    assert '6 sheets' in desktop.inner_text('#savings')
    desktop.click('#auto')
    desktop.click('#rotate')
    assert desktop.input_value('#width') == '44' and desktop.input_value('#height') == '55'
    desktop.click('#rotate')
    desktop.click('#rotate')
    desktop.click('#rotate')
    desktop.click('#in')
    desktop.fill('#height', '8')
    assert desktop.input_value('#width') == '10'
    desktop.select_option('#paper', 'Letter')
    desktop.click('#landscape')
    with download(desktop, '#save', 'Alpine-1x2-Letter.pdf') as doc:
        assert doc.page_count == 2
        near(doc[0].rect.width * MM, 279.4)
        near(doc[0].rect.height * MM, 215.9)
    desktop.click('#reset')
    for value in ('', '0', '-1', '500', '501'):
        desktop.fill('#width', value)
        assert desktop.is_disabled('#save') and desktop.is_visible('#error'), value
    desktop.fill('#width', '55')
    desktop.click('summary')
    for field, bad, original in [('margin', '8', '10'), ('overlap', '21', '8')]:
        desktop.fill('#'+field, bad)
        assert desktop.is_disabled('#proof')
        desktop.fill('#'+field, original)
    desktop.click('#fit')
    desktop.fill('#limit', '2.5')
    assert desktop.is_disabled('#applyFit')
    desktop.click('[data-limit="6"]')
    assert '55.4 × 44.32 cm' in desktop.inner_text('#bestDimensions')
    desktop.click('#applyFit')
    assert desktop.input_value('#width') == '55.4'
    desktop.click('#fit')
    desktop.fill('#limit', '1')
    desktop.keyboard.press('Enter')
    assert desktop.inner_text('#count') == '1 sheet'
    desktop.click('#pieces button:first-child')
    assert 'entire image' in desktop.inner_text('#reprintNote')
    with download(desktop, '#single', 'Alpine-A1-A4.pdf') as doc:
        assert doc.page_count == 1 and doc[0].get_images()[0][2:4] == (3300, 2640)
    desktop.keyboard.press('Escape')
    desktop.click('#fit')
    desktop.fill('#limit','144')
    desktop.click('#applyFit')
    assert 120 <= desktop.locator('.tile').count() <= 144
    desktop.click('#reset')
    for paper in ('A3', 'Letter', 'Tabloid', 'Legal', 'A5'):
        desktop.select_option('#paper', paper)
        assert not desktop.is_disabled('#save')
    desktop.click('#landscape')
    desktop.click('#help')
    with download(desktop, '#guideProof', 'scale-check-A5.pdf') as doc:
        verify_proof(doc, (210, 148), 'Assembly:')
    desktop.keyboard.press('Escape')
    desktop.click('#reset')
    print("✓ Units, rotations, six papers, invalid states, orientation savings and sheet budgets")

    chart = fixture()
    with desktop.expect_file_chooser() as picker:
        desktop.click('#open')
    picker.value.set_files(chart)
    expect(desktop.locator('#pixels')).to_have_text('500 × 400 px')
    assert desktop.is_checked('#lossless')
    assert 'Low resolution' in desktop.inner_text('#dpi')
    with download(desktop, '#save', 'Test-chart-3x2-A4.pdf') as doc:
        verify_poster(doc, png=True)
    for index, label in enumerate(TILES):
        desktop.click(f'#pieces button:nth-child({index+1})')
        with download(desktop, '#single', f'Test-chart-{label}-A4.pdf') as doc:
            verify_poster(doc, png=True, only=index)
        desktop.keyboard.press('Escape')
    print("✓ Every lossless A4 reprint matches its exact source pixels and physical placement")
    # A 12 × 12 layout at the precise physical boundary. This fixture is
    # untextured so its full-resolution lossless image should be very small.
    desktop.set_input_files('#file',fixture(size=(548,809)))
    expect(desktop.locator('#pixels')).to_have_text('548 × 809 px')
    desktop.fill('#width','219.2')
    assert desktop.input_value('#height') == '323.6'
    assert desktop.inner_text('#count') == '144 sheets'
    desktop.focus('button.tile:first-child')
    desktop.keyboard.press('End')
    assert desktop.evaluate("document.activeElement.title.endsWith('L12')")
    with download(desktop, '#save', 'Test-chart-12x12-A4.pdf') as doc:
        assert doc.page_count == 144
        assert 'L12' in doc[-1].get_text()
        assert len({page.get_images()[0][0] for page in doc}) == 1
        for i in [0, 77, 143]:
            doc[i].get_pixmap()
    desktop.focus('button.tile:last-child')
    desktop.keyboard.press('Enter')
    with download(desktop, '#single', 'L12-A4.pdf') as doc:
        assert doc.page_count == 1 and 'L12' in doc[0].get_text()
        (image,) = doc[0].get_images()
        assert image[2:4] == (48, 70)
        assert doc.xref_stream(image[0]) == b'\xff' * (48 * 70 * 3)
    desktop.keyboard.press('Escape')
    desktop.fill('#width','219.21')
    assert desktop.is_disabled('#save')
    desktop.click('#reset')
    print('✓ 144-sheet limit, L12 keyboard navigation and export, over-limit rejection')
    desktop.set_input_files('#file', {'name': 'bad.svg', 'mimeType': 'image/svg+xml', 'buffer': b'<svg/>'})
    expect(desktop.locator('#notice')).to_contain_text('Use a JPEG')
    assert desktop.inner_text('#filename') == 'Test chart.png'
    desktop.set_input_files('#file', fixture(size=(8193, 30)))
    expect(desktop.locator('#notice')).to_contain_text('too large')
    assert desktop.inner_text('#filename') == 'Test chart.png'
    desktop.set_input_files('#file', fixture(size=(1, 500)))
    expect(desktop.locator('#pixels')).to_have_text('1 × 500 px')
    assert not desktop.is_disabled('#save')
    desktop.click('#sample')

    def dispatch(kind, file):
        desktop.evaluate("""({kind,name,mime,data}) => {
          const store = new DataTransfer();
          store.items.add(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name,{type:mime}));
          const e=kind==='paste'?new ClipboardEvent('paste',{clipboardData:store}):
            new DragEvent('drop',{dataTransfer:store});
          document.dispatchEvent(e);
        }""",{"kind":kind,"name":file['name'],"mime":file['mimeType'],
              "data":base64.b64encode(file['buffer']).decode()})
        expect(desktop.locator('#filename')).to_have_text(file['name'])

    dispatch("paste",fixture("WEBP"))
    assert not desktop.is_checked('#lossless')
    exif = Image.Exif()
    exif[274] = 6
    dispatch("drop",fixture("JPEG",exif=exif))
    assert desktop.inner_text('#pixels') == '400 × 500 px'
    desktop.click('#sample')
    if desktop.locator('#finishing').get_attribute('open') is not None:
        desktop.click('summary')
    print("✓ File chooser, lossless PNG, rendered pixels on all six pages, alpha, invalid files, WebP paste, JPEG drop and EXIF")

    for w in WIDTHS:
        check_bounds(desktop,w)
        desktop.click('#fit')
        check_bounds(desktop,w)
        desktop.keyboard.press('Escape')
        desktop.click('#pieces button:nth-child(3)')
        check_bounds(desktop,w)
        desktop.keyboard.press('Escape')
    desktop.context.close()
    mobile = open_app(touch=True)
    mobile.tap('#exploded')
    mobile.tap('#pieces button:nth-child(4)')
    assert mobile.inner_text('#inspectTitle') == 'Sheet B1'
    mobile.tap('#next')
    mobile.tap('[aria-label="Close sheet preview"]')
    mobile.tap('#fit')
    mobile.tap('[data-limit="4"]')
    mobile.tap('#applyFit')
    assert mobile.locator('.tile').count() <= 4
    mobile.context.close()
    print(f"✓ {len(WIDTHS)} viewport widths in three states, 390 px touch emulation")
    source = open_app('index.html', no_lossless=True)
    source.set_input_files('#file', chart)
    expect(source.locator('#pixels')).to_have_text('500 × 400 px')
    assert source.is_disabled('#lossless') and not source.is_checked('#lossless')
    with download(source, '#save', 'Test-chart-3x2-A4.pdf') as doc:
        assert doc.page_count == 6 and doc[0].get_images()[0][-1] == 'DCTDecode'
    source.click('#pieces button:first-child')
    with download(source, '#single', 'Test-chart-A1-A4.pdf') as doc:
        (image,) = doc[0].get_images()
        assert image[2:4] == (172, 204) and image[-1] == 'DCTDecode'
    source.context.close()
    isolation = open_app()
    verify_isolation(isolation, download)
    isolation.context.close()
    if screenshots:
        card = browser.new_page(offline=True, viewport={'width':1280,'height':640})
        card.goto((ROOT/'tools'/'social.html').as_uri())
        assert card.locator('article').count() == 6
        card.screenshot(path=ROOT/'docs'/'social.png')
        card.close()
    assert not network, network
    assert not errors, errors
    print(f"✓ Both entry points offline, {exports} PDF downloads, no HTTP requests or console errors")


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", action="store_true", help="Regenerate the README images")
    opts = parser.parse_args()
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as tempdir:
        chromium = pw.chromium.launch(headless=True, executable_path=os.getenv('CHROME_BIN'))
        try:
            print('Chromium',chromium.version)
            exercise(chromium, Path(tempdir), opts.screenshots)
        finally:
            chromium.close()
