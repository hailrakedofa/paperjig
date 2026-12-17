'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const state = { unit:'cm', orientation:'auto', image:null, preview:'', name:'Alpine',
    sample:true, png:false, width:550, separate:false, plan:null, active:0, tabstop:0, encoded:null, busy:false };
  const losslessOK = typeof CompressionStream === 'function' && typeof ReadableStream === 'function';
  const format = n => +n.toFixed(3);
  const px = n => format(n)+'px';
  const as = mm => Layout.show(mm,state.unit);
  const on = (id, fn) => $(id).addEventListener('click',fn);
  const press = (id, active) => $(id).setAttribute('aria-pressed',String(active));
  const text = (id, value) => { $(id).textContent = value; };
  let noticeTimer, announceTimer, dragDepth=0;
  function notice(message, bad=false) {
    const el=$('notice');
    // A modal belongs to the top layer; keep its live messages there too.
    (document.querySelector('dialog[open]') || document.body).append(el);
    el.textContent=message; el.classList.toggle('bad',bad); el.hidden=false;
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>{el.hidden=true;}, bad?6800:3800);
  }
  function announce(message) {
    clearTimeout(announceTimer);
    announceTimer=setTimeout(()=>text('live',message),250);
  }
  const paperNames=Object.keys(Layout.sizes);
  function paperOptions() {
    const previous=$('paper').value || 'A4';
    $('paper').replaceChildren();
    for(const key of paperNames) {
      const [w,h]=Layout.sizes[key];
      const caption=state.unit==='cm' ? w+' × '+h+' mm' : as(w)+' × '+as(h)+' in';
      $('paper').add(new Option(key+'   ·   '+caption,key));
    }
    $('paper').value=previous;
  }
  function setSizeFields(skip) {
    if(skip!=='width') $('width').value=as(state.width);
    if(skip!=='height') $('height').value=as(state.width*state.image.height/state.image.width);
    text('unitW',state.unit); text('unitH',state.unit);
  }
  function changeUnit(unit) {
    if(state.unit===unit || state.busy)return;
    state.unit=unit;
    press('in',unit==='in'); press('cm',unit==='cm');
    paperOptions(); setSizeFields(); refresh();
  }
  function setOrientation(value) {
    if(state.busy)return;
    state.orientation=value;
    for (const id of ['auto','portrait','landscape']) press(id,value===id);
    refresh();
  }
  function defaultWidth(image) {
    const aspect=image.width/image.height;
    return Math.min(Math.max(550,10*aspect,10),5000*aspect,5000);
  }
  const config=()=>({
    pixelsX:state.image.width,pixelsY:state.image.height,paper:$('paper').value,
    orientation:state.orientation,margin:$('margin').valueAsNumber,overlap:$('overlap').valueAsNumber
  });
  let suggestion=null;
  function chooseBudget() {
    const budget=$('limit').valueAsNumber;
    document.querySelectorAll('[data-limit]').forEach(button=>
      button.setAttribute('aria-pressed',String(Number(button.dataset.limit)===budget)));
    try {
      suggestion=Layout.fit(config(),budget);
      const p=suggestion;
      text('bestDimensions',as(p.width)+' × '+as(p.height)+' '+state.unit);
      text('budgetPlan',p.count+' of '+budget+' sheets · '+p.x.count+' across × '+p.y.count+
        ' down · '+p.direction+' · '+(Math.round(p.ppi)||'<1')+' ppi');
      if(p.count===1 && budget===1)text('budgetPlan','1 sheet · '+p.direction+' · '+(Math.round(p.ppi)||'<1')+' ppi');
      $('limit').removeAttribute('aria-invalid');
    } catch(error) {
      suggestion=null;
      text('bestDimensions','Check settings');
      text('budgetPlan',error.message);
      $('limit').setAttribute('aria-invalid','true');
    }
    $('applyFit').disabled=!suggestion;
  }
  function openBudget() {
    if(state.busy)return;
    const c=config();
    text('budgetPaper',' · '+c.paper+' / '+c.orientation);
    $('limit').value=state.plan?.count||6;
    chooseBudget();
    $('budget').showModal();
    $('limit').focus();$('limit').select();
  }
  function applyBudget() {
    if(!suggestion)return;
    state.width=suggestion.width;
    $('budget').close();setSizeFields();refresh();showSheets(true);
    if(matchMedia('(max-width:900px)').matches)$('artboard').scrollIntoView({block:'center'});
  }
  function reset() {
    if(state.busy) return;
    state.width=defaultWidth(state.image);
    $('paper').value='A4'; $('margin').value='10'; $('overlap').value='8';
    $('lossless').checked=losslessOK && state.png;
    state.unit='cm'; paperOptions(); press('cm',true);press('in',false);
    setSizeFields(); setOrientation('auto'); showSheets(false);
  }
  function setEnabled() {
    const unavailable=state.busy || !state.plan;
    for (const id of ['save','proof','single','guideProof','mini']) $(id).disabled=unavailable;
    for (const id of ['open','sample','rotate','reset','prev','next']) $(id).disabled=state.busy;
    $('settings').inert=state.busy; $('pieces').inert=unavailable;
    $('workspace').setAttribute('aria-busy',String(state.busy));
  }
  function invalid(reason, fields=[]) {
    state.plan=null; text('error',reason); $('error').hidden=false;
    $('art').style.opacity='.36'; $('dpi').textContent='Check your print settings';
    for(const id of fields)$(id).setAttribute('aria-invalid','true');
    $('resolution').classList.add('low');
    $('mini').hidden=true; $('savings').hidden=true;
    text('count','Check size'); text('layout','Adjust the values to continue.');
    setEnabled();
  }
  function refresh() {
    if(!state.image)return;
    const width=$('width').valueAsNumber, height=$('height').valueAsNumber;
    const margin=$('margin').valueAsNumber, overlap=$('overlap').valueAsNumber;
    for (const field of ['width','height','margin','overlap']) $(field).removeAttribute('aria-invalid');
    if(!(width>0) || !(height>0))
      return invalid('Enter a positive width and height.',[!(width>0)?'width':'height']);
    if(!(margin>=10 && margin<=30))return invalid('Use a margin from 10 to 30 mm.',['margin']);
    if(!(overlap>=0 && overlap<=20))return invalid('Use an overlap from 0 to 20 mm.',['overlap']);
    let p;
    try {
      p=Layout.plan({...config(),width:state.width});
    } catch (e) { return invalid(e.message,['width','height']); }
    state.plan=p;
    $('error').hidden=true; $('art').style.opacity=''; $('mini').hidden=false;
    text('measureX',as(p.width)+' '+state.unit); text('measureY',as(p.height)+' '+state.unit);
    const ppi=Math.round(p.ppi);
    const quality=p.ppi<75?'Low resolution at this size':p.ppi<140?'Best viewed from a distance':'Good for a poster';
    text('dpi',(ppi||'<1')+' ppi · '+quality);
    $('resolution').classList.toggle('low',p.ppi<75);
    text('finishValue',format(margin)+' / '+format(overlap)+' mm');
    text('count',p.count+' '+(p.count===1?'sheet':'sheets'));
    text('layout',p.x.count+' across × '+p.y.count+' down · '+p.direction);
    text('savings','Auto would use '+p.best.count+' '+(p.best.count===1?'sheet':'sheets')+' in '+p.best.direction+'.');
    $('savings').hidden=p.count<=p.best.count;
    for(const option of p.options) {
      $(option.direction).title=option.count+(option.count===1?' sheet':' sheets');
    }
    $('auto').title='Use the fewest sheets';
    const diagram=$('diagram');
    diagram.replaceChildren();
    const r=Math.min((67-(p.x.count-1)*2)/(p.x.count*p.pw),(44-(p.y.count-1)*2)/(p.y.count*p.ph));
    if(r>0 && r*p.pw>=2 && r*p.ph>=2) {
      diagram.style.gridTemplateColumns='repeat('+p.x.count+', '+px(p.pw*r)+')';
      for(const tile of p.tiles){
        const box=document.createElement('i');box.style.height=px(r*p.ph);diagram.append(box);
      }
    } else {
      diagram.style.gridTemplateColumns='none';
      diagram.textContent=p.x.count+' × '+p.y.count;
    }
    announce('Poster '+as(p.width)+' by '+as(p.height)+' '+state.unit+', '+$('count').textContent+' of '+p.paper+', '+p.direction+'.');
    setEnabled();render();
  }
  function changeSize(id) {
    const value=$(id).valueAsNumber;
    if(value>0 && Number.isFinite(value)) {
      state.width=value*Layout.unit(state.unit)*(id==='height'?state.image.width/state.image.height:1);
      setSizeFields(id);
    }
    refresh();
  }
  function showSheets(enabled) {
    state.separate=enabled;
    press('assembled',!enabled);press('exploded',enabled);
    $('mini').setAttribute('aria-label',enabled?'Show assembled poster':'Show all sheets');
    $('mini').title=enabled?'Show assembled poster':'Show the sheet layout';
    text('tip',enabled?'Select a sheet to inspect or reprint':'Drop or paste an image');
    render();
  }
  function render() {
    const p=state.plan; if(!p)return;
    const box=$('artboard'), art=$('art'), container=$('pieces'), separate=state.separate;
    const compact=box.clientWidth<480;
    const pad=separate ? (compact?13:28) : (compact?31:47);
    const fitW=Math.max(10,box.clientWidth-2*pad),fitH=Math.max(10,box.clientHeight-2*pad);
    const columns=p.x.count, rows=p.y.count;
    const gap=separate?Math.min(compact?7:12,fitW/(columns*5),fitH/(rows*5)):0;
    const width=separate ? columns*p.pw : p.width, height=separate ? rows*p.ph : p.height;
    const scale=Math.min((fitW-gap*(columns-1))/width,(fitH-gap*(rows-1))/height);
    const aw=width*scale+gap*(columns-1), ah=height*scale+gap*(rows-1);
    art.style.width=px(aw); art.style.height=px(ah);
    art.className='art '+(separate?'separated':'joined')+(scale*Math.min(p.pw,p.ph)<44?' tiny':'');
    art.style.backgroundImage=separate?'none':'url('+state.preview+')';
    state.tabstop=Math.min(state.tabstop,p.count-1);
    while(container.children.length>p.count) container.lastElementChild.remove();
    for (const t of p.tiles) {
      let button=container.children[t.index];
      if(!button) {
        button=document.createElement('button'); button.className='tile';
        const ink=document.createElement('span'),code=document.createElement('span');
        ink.className='ink';code.className='code';
        button.append(ink,code);
        button.addEventListener('click',()=>inspect(t.index));
        container.append(button);
      }
      button.tabIndex=t.index===state.tabstop?0:-1;
      const [ink,code]=button.children;
      button.classList.toggle('edge-top',!t.row);
      button.classList.toggle('edge-left',!t.col);
      code.textContent=t.id;
      button.setAttribute('aria-label','Inspect sheet '+t.id);
      button.title='Inspect or reprint '+t.id;
      const left=t.left+(t.col?p.overlap/2:0), top=t.top+(t.row?p.overlap/2:0);
      const right=t.left+p.x.span-(t.col+1<columns?p.overlap/2:0);
      const bottom=t.top+p.y.span-(t.row+1<rows?p.overlap/2:0);
      const bounds=separate?[t.col*(p.pw*scale+gap),t.row*(p.ph*scale+gap),p.pw*scale,p.ph*scale]
        :[left*scale,top*scale,(right-left)*scale,(bottom-top)*scale];
      const inside=separate?[p.x.offset*scale,p.y.offset*scale,p.x.span*scale,p.y.span*scale]:[0,0,bounds[2],bounds[3]];
      for(const [i,prop] of ['left','top','width','height'].entries()) {
        button.style[prop]=px(bounds[i]); ink.style[prop]=px(inside[i]);
      }
      ink.style.backgroundImage='url('+state.preview+')';
      ink.style.backgroundSize=px(p.width*scale)+' '+px(p.height*scale);
      ink.style.backgroundPosition=px(-(separate?t.left:left)*scale)+' '+px(-(separate?t.top:top)*scale);
    }
  }
  function previewImage(canvas) {
    const low=document.createElement('canvas');
    const r=Math.min(1,1550/Math.max(canvas.width,canvas.height));
    low.width=Math.max(1,Math.round(canvas.width*r));low.height=Math.max(1,Math.round(canvas.height*r));
    const c=low.getContext('2d',{alpha:false});
    c.imageSmoothingQuality='high';c.drawImage(canvas,0,0,low.width,low.height);
    const url=low.toDataURL('image/jpeg',.96);
    if(url==='data:,')throw Error('This device could not preview the image. Try a smaller version.');
    // Avoid copying a large data URL into the style of every sheet.
    const data=atob(url.split(',')[1]);
    const bytes=Uint8Array.from(data,c=>c.charCodeAt(0));
    return URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
  }
  function install(canvas, name, sample, width=defaultWidth(canvas), png=false) {
    const preview=previewImage(canvas);
    if(state.preview) URL.revokeObjectURL(state.preview);
    Object.assign(state,{ image:canvas,name,sample,width,preview,png,tabstop:0,encoded:null });
    text('filename',sample?'Alpine · Sample poster':name);
    text('pixels',canvas.width+' × '+canvas.height+' px');
    $('thumbnail').src=preview;
    $('sample').hidden=sample;$('tip').hidden=!sample;
    setSizeFields();refresh();
  }
  async function active(action) {
    if(state.busy)return;
    state.busy=true;setEnabled();
    try { await action(); }
    catch(error) {notice(error.message || 'Could not complete this action. Please try again.',true);}
    finally {
      state.busy=false;setEnabled();
      if($('inspect').open) paintSheet();
    }
  }
  function rotate() {
    if(state.busy||!state.image)return;
    const rotated=document.createElement('canvas');
    const input=state.image;
    rotated.width=input.height;rotated.height=input.width;
    const ctx=rotated.getContext('2d',{alpha:false,willReadFrequently:true});
    ctx.translate(rotated.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(input,0,0);
    install(rotated,state.name,state.sample,state.plan?.height || defaultWidth(rotated),state.png);
  }
  async function loadFile(file) {
    if(!file || state.busy)return;
    await active(async()=>{
      if (file.size>24*1024*1024) throw Error('Choose an image smaller than 24 MiB.');
      const head=new Uint8Array(await file.slice(0,12).arrayBuffer());
      const signature=String.fromCharCode(...head);
      const isPNG=signature.startsWith('\x89PNG\r\n\x1a\n');
      if(!isPNG && !signature.startsWith('\xff\xd8\xff') &&
         !(signature.startsWith('RIFF') && signature.slice(8,12)==='WEBP'))
        throw Error('Use a JPEG, PNG or WebP image. Your previous poster is unchanged.');
      let bitmap;
      try { bitmap=await createImageBitmap(file,{imageOrientation:'from-image'}); }
      catch { throw Error('Could not read this image. Try another JPEG, PNG or WebP.'); }
      try {
        const w=bitmap.width,h=bitmap.height;
        if(w*h>20000000||Math.max(w,h)>8192)throw Error('Image too large. Use up to 20 MP and 8,192 px per side.');
        if(Math.max(w/h,h/w)>500)throw Error('Choose an image with a less extreme aspect ratio.');
        const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
        if(!ctx)throw Error('Insufficient canvas memory. Try a smaller image.');
        ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(bitmap,0,0);
        // Keep the current width where possible, including when changing a design.
        const candidate=state.plan?.width || defaultWidth(canvas);
        const height=candidate*h/w;
        let width=height>=10 && height<=5000 ? candidate : defaultWidth(canvas);
        const opts={...config(),pixelsX:w,pixelsY:h};
        try { Layout.plan({...opts,width}); }
        catch {
          // A tall replacement at a previous wide poster's size may exceed 144 pages.
          // Do not alter unrelated settings, even if a margin is currently invalid.
          const fallback=Math.max(10,10*w/h,Math.min(550,550*w/h));
          width=Math.min(fallback,5000);
        }
        install(canvas,file.name || 'Pasted image',false,width,isPNG);
        $('lossless').checked=losslessOK && isPNG;
        if(state.plan)notice('Image ready · '+$('count').textContent+' on '+state.plan.paper);
      } finally {bitmap.close();}
    });
  }
  function inspect(index) {
    if(!state.plan || state.busy || $('inspect').open)return;
    state.active=index; paintSheet(); $('inspect').showModal();
  }
  function paintSheet() {
    const p=state.plan,t=p?.tiles[state.active];if(!t)return;
    text('inspectTitle','Sheet '+t.id);
    text('pageNumber',(t.index+1)+' of '+p.count+' · '+p.paper+' '+p.direction);
    $('single').querySelector('span').textContent='Download '+t.id+' only';
    text('reprintNote', p.count===1 ? 'This sheet contains the entire image.' :
      'The PDF is cropped to '+t.id+(p.overlap ? ', including the '+p.overlap+' mm overlap.' : '. No overlap.'));
    $('prev').disabled=state.busy||state.active===0;
    $('next').disabled=state.busy||state.active===p.count-1;
    const canvas=$('pagePreview'),s=1400/Math.max(p.pw,p.ph);
    canvas.width=Math.round(s*p.pw);canvas.height=Math.round(s*p.ph);
    const c=canvas.getContext('2d',{alpha:false});
    c.scale(s,s);c.fillStyle='#fff';c.fillRect(0,0,p.pw+1,p.ph+1);
    const sx=state.image.width/p.width,sy=state.image.height/p.height;
    const l=p.x.offset,u=p.y.offset,r=l+p.x.span,b=u+p.y.span;
    c.imageSmoothingQuality='high';
    c.drawImage(state.image,t.left*sx,t.top*sy,p.x.span*sx,p.y.span*sy,l,u,p.x.span,p.y.span);
    c.lineWidth=.2;c.strokeStyle='#111';
    const line=(x,y,a,b)=>{c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();};
    for (const x of [l,r]) { line(x,u-4,x,u-1); line(x,b+1,x,b+4); }
    for (const y of [u,b]) { line(l-4,y,l-1,y); line(r+1,y,r+4,y); }
    if(p.overlap&&t.col+1<p.x.count){line(r-p.overlap,u-2.5,r-p.overlap,u-.5);line(r-p.overlap,b+.5,r-p.overlap,b+2.5);}
    if(p.overlap&&t.row+1<p.y.count){line(l-2.5,b-p.overlap,l-.5,b-p.overlap);line(r+.5,b-p.overlap,r+2.5,b-p.overlap);}
    const titleY=Math.min(15,u-4.4),footerY=p.ph-Math.min(13,u-6);
    c.fillStyle='#111';c.font='bold 3px Arial';c.fillText(t.id+'    /    '+(t.index+1)+' of '+p.count,13,titleY);
    c.font='2.5px Arial';c.fillText(p.paper+'    /    PRINT AT 100%',p.pw-60,titleY);
    c.fillText('Paperjig    /    '+p.x.count+' x '+p.y.count+' sheets    /    '+
      (p.count===1?'no seams':p.overlap+' mm overlap'),13,footerY);
  }
  function moveSheet(dx) {
    if(!state.busy && state.plan?.tiles[state.active+dx]) {state.active+=dx;paintSheet();}
  }
  function download(bytes,name) {
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
    const a=document.createElement('a');a.href=url;a.download=name;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  function save(only=false) {
    const p=state.plan;
    if(!p || state.busy)return;
    const label=$(only?'single':'save').querySelector('span');
    const normal=label.textContent;
    active(async()=>{
      label.textContent='Preparing PDF…';
      try {
        const lossless=$('lossless').checked;
        const index=state.active;
        let output;
        if(only) {
          // A reprint never reads or replaces the full-poster cache.
          output=await Press.reprint(p,state.image,lossless,index);
        } else {
          if(!state.encoded||state.encoded.lossless!==lossless)
            state.encoded=await Press.encode(state.image,lossless);
          output=Press.poster(p,state.encoded);
        }
        const stem=state.name.replace(/\.[a-z0-9]+$/i,'').replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,75) || 'Poster';
        const tag=only?p.tiles[index].id:p.x.count+'x'+p.y.count;
        download(output,'Paperjig-'+stem+'-'+tag+'-'+p.paper+'.pdf');
        notice('PDF ready · Print at Actual size (100%).');
      } finally {label.textContent=normal;}
    });
  }
  function proof() {
    if(!state.plan||state.busy)return;
    download(Press.proof(state.plan),'Paperjig-scale-check-'+state.plan.paper+'.pdf');
    notice('Test sheet ready · Measure both lines after printing.');
  }
  $('settings').addEventListener('submit',event=>event.preventDefault());
  on('open',()=>$('file').click());
  $('file').addEventListener('change',event=>{
    const file=event.target.files[0];event.target.value='';loadFile(file);
  });
  on('sample',()=>{install(alpinePrint(),'Alpine',true);reset();});
  on('rotate',rotate); on('reset',reset);
  on('assembled',()=>showSheets(false)); on('exploded',()=>showSheets(true));
  on('mini',()=>showSheets(!state.separate));
  for (const id of ['cm','in']) on(id,()=>changeUnit(id));
  for (const id of ['portrait','landscape','auto']) on(id,()=>setOrientation(id));
  for (const id of ['width','height']) $(id).addEventListener('input',()=>changeSize(id));
  for (const id of ['margin','overlap','paper']) $(id).addEventListener('input',refresh);
  on('save',()=>save());on('single',()=>save(true));on('proof',proof);on('guideProof',proof);
  on('prev',()=>moveSheet(-1));on('next',()=>moveSheet(1));
  on('help',()=>$('guide').showModal());
  on('fit',openBudget);on('applyFit',applyBudget);
  $('limit').addEventListener('input',chooseBudget);
  $('limit').addEventListener('keydown',e=>{
    if(e.key==='Enter') {e.preventDefault();applyBudget();}
  });
  document.querySelectorAll('[data-limit]').forEach(button=>button.addEventListener('click',()=>{
    $('limit').value=button.dataset.limit;chooseBudget();
  }));
  // Keep even a 144-sheet job to a single Tab stop. Arrows move spatially.
  $('pieces').addEventListener('focusin',e=>{
    const box=$('pieces');
    const index=[...box.children].indexOf(e.target);
    if(index<0)return;
    if(box.children[state.tabstop])box.children[state.tabstop].tabIndex=-1;
    state.tabstop=index;e.target.tabIndex=0;
  });
  $('pieces').addEventListener('keydown',e=>{
    const tile=state.plan?.tiles[state.tabstop];
    if(!tile)return;
    const cols=state.plan.x.count;
    const jump={ArrowLeft:tile.col?-1:0,ArrowRight:tile.col+1<cols?1:0,
      ArrowDown:cols,ArrowUp:-cols,Home:-tile.index,End:state.plan.count-1-tile.index};
    if(!Object.hasOwn(jump,e.key))return;
    e.preventDefault();$('pieces').children[tile.index+jump[e.key]]?.focus();
  });
  $('inspect').addEventListener('keydown',e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();moveSheet(e.key==='ArrowRight'?1:-1);}
  });
  document.querySelectorAll('[data-close]').forEach(el=>el.addEventListener('click',()=>el.closest('dialog').close()));
  document.querySelectorAll('dialog').forEach(el=>el.addEventListener('close',()=>{
    if(el.contains($('notice'))) { $('notice').hidden=true;document.body.append($('notice')); }
  }));
  const dragFiles=e=>e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  document.addEventListener('dragenter',e=>{
    if(!dragFiles(e)||document.querySelector('dialog[open]'))return;
    e.preventDefault();dragDepth++;$('artboard').classList.add('dragging');
  });
  document.addEventListener('dragover',e=>{if(dragFiles(e))e.preventDefault();});
  document.addEventListener('dragleave',()=>{
    dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)$('artboard').classList.remove('dragging');
  });
  document.addEventListener('drop',e=>{
    e.preventDefault();dragDepth=0;$('artboard').classList.remove('dragging');
    if(!document.querySelector('dialog[open]'))loadFile(e.dataTransfer.files[0]);
  });
  document.addEventListener('paste',e=>{
    if(!e.clipboardData?.files.length || document.querySelector('dialog[open]'))return;
    e.preventDefault();loadFile(e.clipboardData.files[0]);
  });
  if(!losslessOK) {
    $('lossless').disabled=true;text('qualityNote','Lossless requires CompressionStream. Photo mode is still available.');
  }
  paperOptions();install(alpinePrint(),'Alpine',true);
  new ResizeObserver(render).observe($('artboard'));
})();
