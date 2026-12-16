'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Layout = require('../src/layout.js');
const Press = require('../src/print.js');
const base = { width: 550, pixelsX: 3300, pixelsY: 2640 };
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-6, a+' ≠ '+b);
test('classroom demo: A4, three columns and two rows', () => {
  const p = Layout.plan(base);
  assert.equal(p.direction, 'portrait');
  assert.deepEqual(p.tiles.map(t => t.id), ['A1','A2','A3','B1','B2','B3']);
  assert.equal(p.height,440); near(p.ppi,152.4);
  assert.equal(p.options[1].count,9);
});
test('touching an exact boundary never adds a sliver', () => {
  const plan = width => Layout.plan({...base,orientation:'portrait',width});
  assert.equal(plan(190).x.count,1);
  assert.equal(plan(190.001).x.count,2);
  assert.equal(plan(554).x.count,3);
  assert.equal(plan(554.001).x.count,4);
});
test('same number of sheets prefers shorter joins', () => {
  const p=Layout.plan({...base,width:414,pixelsX:1000,pixelsY:400});
  assert.equal(p.count, 2);
  assert.equal(p.direction,'landscape');
  const tie=Layout.plan({...base,width:475,pixelsX:1000,pixelsY:500});
  assert.deepEqual(tie.options.map(o=>o.count),[3,4]);
  const skinny=Layout.plan({...base,width:280,pixelsX:1000,pixelsY:800});
  assert.equal(skinny.direction, 'portrait');
});
test('dimensions and nominal US sizes use physical units, not CSS resolution', () => {
  const p=Layout.plan({...base,paper:'Letter',width:254,orientation:'landscape'});
  near(p.pw,279.4); near(p.ph,215.9); near(p.ppi,330);
  assert.equal(Layout.show(254,'in'),'10'); assert.equal(Layout.show(254),'25.4');
  assert.equal(Layout.unit('in'),25.4);
});
test('butt seams and single-tile jobs', () => {
  const p=Layout.plan({...base,overlap:0,margin:20});
  for (const a of [p.x,p.y]) near(a.span,a.step);
  assert.equal(Layout.plan({...base,width:15,overlap:20}).count,1);
});
test('labels extend beyond Z', () => {
  assert.deepEqual([0,25,26,27,51,52].map(Layout.rowID),['A','Z','AA','AB','AZ','BA']);
});
test('reject unsupported settings before allocating pages', () => {
  for(const bad of [{paper:'constructor'},{paper:'Roll'},{orientation:'sideways'},{width:0},
    {width:Infinity},{width:5001},{pixelsX:0},{pixelsY:-1},{width:5000},{margin:9},{margin:31},
    {overlap:21},{overlap:-1},{pixelsX:NaN}]) assert.throws(()=>Layout.plan({...base,...bad}));
});
test('all generated cases cover exactly the source with no strips or gaps', () => {
  let seed = 2387, checked = 0;
  const random = () => (seed = seed*16807%2147483647)/2147483647;
  for (let i=0;i<6000;i++) {
    const opts={...base,width:50+random()*1350,pixelsX:1000,pixelsY:Math.floor(300+random()*1400),
      paper:Object.keys(Layout.sizes)[i%6],orientation:['auto','portrait','landscape'][Math.floor(i/6)%3],
      margin:10+Math.floor(21*random()),overlap:Math.floor(21*random())};
    let p;
    try { p=Layout.plan(opts); } catch(e) {assert.match(e.message,/max 144/);continue;}
    checked++;
    for (const [a,size,dimension] of [[p.x,p.width,p.pw],[p.y,p.height,p.ph]]) {
      near(a.step*(a.count-1)+a.span,size);
      near(dimension-2*a.offset,a.span);
      assert.ok(a.offset>=p.margin-1e-6);
      if (a.count>1) {
        near(a.span-a.step,p.overlap);
        assert.ok(a.step>0);
        const oneLess=(a.count-1)*(dimension-2*p.margin)-(a.count-2)*p.overlap;
        assert.ok(oneLess<size+1e-6);
      }
    }
    const last=p.tiles.at(-1);
    near(last.top+p.y.span,p.height); near(last.left+p.x.span,p.width);
    assert.equal(p.count,new Set(p.tiles.map(t=>t.id)).size);
    if(opts.orientation==='auto')assert.equal(p.count,Math.min(...p.options.map(o=>o.count)));
  }
  assert.ok(checked>5000);
});
const demoImage = { bytes: Uint8Array.from([255,216,0,128,200,13,10,255,217]), width:1, height:1 };
test('PDF xref byte offsets and stream sizes are exact with binary content', () => {
  const plan = Layout.plan(base);
  for (const raw of [Press.proof(plan),Press.poster(plan,demoImage),Press.poster(plan,demoImage,5)]) {
    const file=Buffer.from(raw).toString('latin1');
    assert.match(file,/^%PDF-1\.4/);
    assert.match(file,/\/PrintScaling \/None/);
    const start = +(file.match(/startxref\n(\d+)\n%%EOF/)[1]);
    assert.equal(file.slice(start,start+4),'xref');
    const lines=file.slice(start).split('\n');
    for(let i=1;i<Number(lines[1].split(' ')[1]);i++) {
      const idx = Number(lines[i+2].slice(0,10));
      assert.ok(file.slice(idx).startsWith(i+' 0 obj\n'));
    }
    for(const m of file.matchAll(/\/Length (\d+) >>\nstream\n/g)) {
      const offset=m.index+m[0].length+Number(m[1]);
      assert.ok(file.slice(offset).startsWith('\nendstream'));
    }
  }
});
test('one XObject per document and replacement sheets retain labels', () => {
  const plan=Layout.plan(base);
  const pdf=Buffer.from(Press.poster(plan,demoImage)).toString('latin1');
  assert.equal(pdf.match(/\/Subtype \/Image/g).length,1);
  assert.equal(pdf.match(/\/Art Do/g).length,6);
  const page=Buffer.from(Press.poster(plan,demoImage,4)).toString('latin1');
  assert.match(page,/B2    \/    5 of 6/); assert.match(page,/\/Count 1 /);
  assert.throws(()=>Press.poster(plan,demoImage,6));
  assert.throws(()=>Press.poster(plan,{...demoImage,bytes:null}));
});
