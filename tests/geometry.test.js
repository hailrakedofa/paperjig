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
  const tie=Layout.plan({...base,width:390,pixelsX:390,pixelsY:410});
  assert.deepEqual(tie.options.map(o=>o.count),[6,6]);
  assert.equal(tie.direction,'landscape');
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
// The lossless path can be checked without a browser: track every strip read.
function blankCanvas(width,height) {
  const reads = [];
  return {width,height,reads,getContext:()=>({
    getImageData(x,y,w,h) {
      reads.push([x,y,w,h]);
      return {data:new Uint8Array(w*h*4)};
    }
  })};
}
test('PDF xref byte offsets and stream sizes are exact with binary content', async () => {
  const plan = Layout.plan({...base,pixelsX:10,pixelsY:8});
  const sheet = await Press.reprint(plan,blankCanvas(10,8),true,5);
  for (const raw of [Press.proof(plan),Press.poster(plan,demoImage),sheet]) {
    const file=Buffer.from(raw).toString('latin1');
    assert.match(file,/^%PDF-1\.7/);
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
test('one XObject per document and replacement sheets retain labels', async () => {
  const plan=Layout.plan({...base,pixelsX:10,pixelsY:8});
  const pdf=Buffer.from(Press.poster(plan,demoImage)).toString('latin1');
  assert.equal(pdf.match(/\/Subtype \/Image/g).length,1);
  assert.equal(pdf.match(/\/Art Do/g).length,6);
  const canvas=blankCanvas(10,8);
  const page=Buffer.from(await Press.reprint(plan,canvas,true,4)).toString('latin1');
  assert.deepEqual(canvas.reads,[[3,3,4,5]]); // both trims cross a pixel
  assert.match(page,/\/Width 4 \/Height 5 /);
  assert.match(page,/B2    \/    5 of 6/); assert.match(page,/\/Count 1 /);
  assert.throws(()=>Press.poster(plan,demoImage,4), /reprint/);
  for (const bad of [6,-1,null,1.5,'2'])
    await assert.rejects(Press.reprint(plan,canvas,true,bad), /Unknown sheet/);
  assert.equal(canvas.reads.length,1);
  assert.throws(()=>Press.poster(plan,{...demoImage,bytes:null}));
});

test('exact trim boundaries do not pull in the next pixel or read outside a strip', async () => {
  const plan=Layout.plan({width:420,pixelsX:2835,pixelsY:75,orientation:'portrait'});
  // The end of A1 is exactly pixel 981 (981.0000000000001 in binary64).
  const canvas=blankCanvas(2835,75);
  await Press.reprint(plan,canvas,true,0);
  assert.deepEqual(canvas.reads,[[0,0,981,64],[0,64,981,11]]);
});
test('a single source pixel can legitimately span several sheets', async () => {
  const plan=Layout.plan({width:550,pixelsX:1,pixelsY:1,overlap:0});
  const canvas=blankCanvas(1,1);
  for (const t of plan.tiles) await Press.reprint(plan,canvas,true,t.index);
  assert.deepEqual(canvas.reads,plan.tiles.map(()=>[0,0,1,1]));
});

test('a six-sheet A4 budget can fit a slightly wider example without an extra page', () => {
  const p=Layout.fit(base,6);
  near(p.width,554); near(p.height,443.2);
  assert.equal(p.count,6);assert.equal(p.direction,'portrait');
  for (const bad of [NaN,-1,0,1.5,145]) assert.throws(()=>Layout.fit(base,bad));
  assert.throws(()=>Layout.fit({pixelsX:1,pixelsY:400},4),/More sheets/);
  for (const dims of [[1,500],[500,1]]) {
    const thin=Layout.fit({pixelsX:dims[0],pixelsY:dims[1],paper:'A5',margin:30,overlap:20},144);
    near(Math.max(thin.width,thin.height),5000);
    assert.ok(thin.count<=144);
  }
});
test('the budget result matches an independent exhaustive scan, including unused sheets', () => {
  for (const [paper,dimensions] of Object.entries(Layout.sizes)) {
    for(const orientation of ['portrait','landscape','auto']) {
      for(let budget=1;budget<=36;budget++) {
        const margin=10+budget%21,overlap=budget%16;
        const pixelsX=125+budget*31,pixelsY=503;
        const p=Layout.fit({pixelsX,pixelsY,paper,orientation,margin,overlap},budget);
        let maximum=0;
        for(const direction of ['landscape','portrait']) {
          if(orientation!=='auto' && orientation!==direction)continue;
          const [w,h]=direction==='portrait'?dimensions:[dimensions[1],dimensions[0]];
          for(let i=1;i<=budget;i++)for(let j=1;j*i<=budget;j++) {
            const width=i*(w-2*margin)-(i-1)*overlap;
            const height=j*(h-2*margin)-(j-1)*overlap;
            maximum=Math.max(maximum,Math.min(width,5000,Math.min(height,5000)*pixelsX/pixelsY));
          }
        }
        near(p.width,maximum);assert.ok(p.count<=budget);
      }
    }
  }
});
