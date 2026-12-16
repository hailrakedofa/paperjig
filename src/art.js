/* An original travel-print demo, drawn locally at print resolution.
   All paths use a 1000 × 800 artboard. No external images or fonts. */
function alpinePrint() {
  const canvas = document.createElement('canvas');
  canvas.width = 3300; canvas.height = 2640;
  const ctx = canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  ctx.scale(3.3,3.3);
  let seed = 1294;
  const random = () => (seed = seed*16807%2147483647)/2147483647;
  const cream = '#fff3ce', glacier = '#fcebc0', dark = '#072b38';
  const path = (color, d) => {
    ctx.fillStyle=color; ctx.fill(new Path2D(d));
  };
  function gradient(top,bottom,...colors) {
    const g=ctx.createLinearGradient(0,top,0,bottom);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function circle(x,y,r,c) {
    ctx.fillStyle=c;
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  function segment(x1,y1,x2,y2,c,thickness=1) {
    ctx.strokeStyle=c; ctx.lineWidth=thickness;
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  }
  function pine(x,y,h,c) {
    ctx.save(); ctx.translate(x,y); ctx.scale(h/100,h/100);
    ctx.fillStyle = c;
    ctx.fillRect(-1, -90, 2, 92);
    for(let i=0;i<10;i++) {
      const v=-101+i*8.6, width=(3+i*1.15)*(.9+.2*random());
      ctx.beginPath(); ctx.moveTo(0,v);
      ctx.lineTo(-width,v+14);ctx.lineTo(-width*.53,v+13);
      ctx.lineTo(-width*1.2,v+19);ctx.lineTo(0,v+16);
      ctx.lineTo(width*1.25,v+20);ctx.lineTo(width*.6,v+13);ctx.lineTo(width,v+14);
      ctx.closePath();ctx.fill();
    }
    ctx.restore();
  }
  // Sky, lettering and a soft band of high cloud.
  ctx.fillStyle = gradient(0,450,'#e83c22','#fa602d','#ffbb63');
  ctx.fillRect(0,0,1000,800);
  circle(760,281,91,'#ffde77');
  ctx.save();
  ctx.translate(70,65);ctx.scale(1.04,1.9);
  const letters = [
    'M0 100 L33 0 H88 L121 100 H84 L79 80 H42 L37 100 Z M49 58 H73 L61 17 Z',
    'M0 0H37V75H99V100H0Z',
    'M0 100V0H69C102 0 115 12 115 34S100 68 70 68H37V100Z M37 22V46H59C69 46 78 44 78 34S70 22 59 22Z',
    'M0 0H37V100H0Z',
    'M0 0H40L85 54V0H118V100H80L34 44V100H0Z',
    'M0 0H104V23H36V38H96V60H36V77H106V100H0Z'
  ];
  const positions = [0,137,258,389,446,584];
  ctx.scale(1.195,1);
  ctx.fillStyle=cream;
  letters.forEach((l,i)=>{
    ctx.save();ctx.translate(positions[i],0);
    ctx.fill(new Path2D(l),'evenodd');ctx.restore();
  });
  ctx.restore();
  path('#ffc07b','M0 288L77 281 123 282 173 284 94 286 13 295H0Z M820 255L980 242 1000 240V249L925 251Z M643 308L734 302 867 305 704 309Z');
  // Far cirques, two faces of the ridge, then the knife-edge snowfields.
  path('#dd7443','M0 410L112 333 177 354 257 308 330 330 423 277 520 296 650 280 716 343 760 325 819 340 922 275 941 302 978 297 1000 309V547H0Z');
  path('#bd6142','M0 363L103 249 132 284 161 290 186 335 226 349 251 391 336 390 490 410 625 357 746 357 785 368 874 327 921 339 1000 296V510H0Z');
  path('#23647a','M0 408L180 354 244 323 305 309 372 237 403 248 453 189 483 174 501 148 516 166 534 168 562 214 593 231 653 312 680 300 719 331 745 340 764 371 828 408 878 416 1000 421V529H0Z');
  path('#f7ab63','M501 148L483 216 455 242 455 256 437 281 409 291 370 343 363 334 282 394 228 385 203 399 134 398 184 356 244 323 305 309 372 237 403 248 453 189 483 174Z');
  path(cream,'M501 148L483 187 475 187 449 225 425 240 401 278 391 269 372 282 356 279 331 307 306 308 372 237 403 248 453 189 483 174Z');
  path(glacier,'M501 148L520 183 543 204 553 250 579 268 590 293 567 279 541 261 528 226 521 222 511 191Z M534 168L563 214 594 231 624 274 589 252 584 238 555 223Z M371 239L341 292 334 286 294 336 274 341 270 351 218 376 237 343 271 325 307 308Z');
  path('#4293a0','M506 194L498 222 482 244 482 270 452 325 474 307 478 316 501 286 491 332 465 360 445 376 434 430 540 460 594 410 579 388 543 359 524 326 521 304 509 287 511 249Z M576 294L620 371 625 360 655 393 686 421 612 386 590 341Z');
  path('#185069','M684 302L708 357 769 390 791 409 694 381 662 346Z M487 248L475 270 461 311 444 325 426 349 403 389 402 371 374 405 414 350 455 292Z M541 261L558 305 564 346 585 374 570 367 537 313Z M512 192L520 249 526 256 523 282 535 300 528 250Z');
  path('#f2bf7b','M439 243L420 280 413 276 383 327 395 311 405 308 419 283Z M375 273L343 327 359 317 379 288Z M452 211L425 258 430 246Z');
  path('#fdd69a','M654 311L679 300 721 334 688 320 681 313 666 326Z M456 330L449 346 427 365 407 392 448 356Z M265 415L338 360 377 343 339 379Z');
  // Long receding slopes and mountain lake.
  path('#15848b','M0 351L100 309 203 383 272 388 328 409 410 430 502 447 612 406 689 393 761 348 855 348 898 295 949 299 1000 264V551H0Z');
  path('#0f6772','M0 313L87 345 109 375 214 409 278 427 334 444 483 464 549 469 644 447 721 421 809 416 868 369 953 336 1000 339V530H0Z');
  ctx.fillStyle=gradient(477,788,'#96d8c0','#46b4ac','#10848b');
  ctx.fillRect(0,477,1000,323);
  path('#185360','M0 362L96 406 187 430 261 473 365 477 474 487 253 500 0 498Z M1000 348L937 387 817 446 675 472 562 483 701 487 768 497 1000 511Z');
  for(let i=0;i<340;i++){
    const h=2+random()*14;
    let x=random()*450;
    pine(x,487-Math.pow((450-x)/450,1.6)*82,h,'#185360');
    x=620+random()*380;
    pine(x,483-Math.pow((x-620)/380,1.45)*106,h,'#185360');
  }
  for (let i=0;i<205;i++){
    const x=random()*940, y=483+Math.pow(random(),2)*249;
    segment(x,y,x+1+random()*67,y,random()>.55?'#8cd4b9':'#55baae', .5+random()*1.7);
  }
  // Lake light, distant island and boathouse.
  for (let i=0;i<62;i++) {
    const y=486+random()*132, x=536+(random()-.5)*(y-412);
    segment(x,y,x+random()*40,y,'#ffe6a0',.45+random()*1.4);
  }
  path('#0d4b55','M1000 453L928 471 878 486 839 498 821 522 710 532 641 545 724 551 854 549 899 562 1000 563Z');
  for(let i=0;i<42;i++){
    const x=730+random()*261;
    pine(x,544-(x-730)*.28,13+random()*49,'#0d4b55');
  }
  path('#f0542a','M681 519L713 519 729 535 697 535Z');
  path('#fbd18a','M669 535L681 519 697 535V545H669Z');
  path('#082f3c','M697 535H729V545H697Z M680 535H687V545H680Z');
  path('#fa8844','M683 553L718 554 693 559 703 562 678 563 690 558Z');
  // Small red canoe, two paddlers and a broken reflection.
  path('#f64d23','M461 626 Q497 632 536 620L527 632 Q494 640 472 634Z');
  path('#072a35','M467 627Q516 629 531 622Q505 634 467 627Z');
  for (const px of [484,511]) {
    circle(px-2,612,3.5,dark);
    path(dark,'M'+(px-5)+' 628l2-11 5-1 5 11Z');
    segment(px-9,614,px+10,635,dark,1.5);
    segment(px+9,634,px+13,638,dark,3);
  }
  for(let i=0;i<10;i++) {
    const x=479+random()*43, y=638+random()*12;
    segment(x,y,x+3+random()*10,y,'#ff8c50',1.1);
  }
  // Foreground cliff with a trail and a dense silhouette of pines.
  path('#0a3c49','M0 483L97 516 125 538 216 551 265 569 338 576 398 593 379 607 259 617 143 616 0 612Z');
  for(let i=0;i<47;i++) {
    const x=random()*355;
    pine(x,607-(1-x/355)*77,15+(1-x/355)*113*random(),'#0a3c49');
  }
  path(dark,'M0 514L109 555 170 617 271 645 292 673 361 706 388 744 461 765 491 800H0Z M1000 460L933 515 907 581 820 620 796 659 773 671 746 709 678 737 635 768 535 792 513 800H1000Z');
  for (let i=0;i<26;i++){
    const x=736+random()*264;
    pine(x,756-(x-736)*.7,28+random()*110,dark);
  }
  for(const [x,y,h] of [[4,668,378],[78,644,280],[118,670,251],[168,689,130],[200,688,148],[250,699,118],[311,737,115],[958,687,412],[905,664,300],[860,715,294],[786,739,181],[752,748,123],[687,771,91]]) pine(x,y,h,dark);
  path('#f5ad56','M0 717L126 704 168 711 109 742 254 723 301 728 238 753 279 760 405 748 372 764 304 773 330 789 374 800H344L268 780 269 765 191 758 266 733 220 738 82 752 68 748 133 716 119 713 0 733Z');
  path('#196170','M1000 750L943 736 901 721 854 747 839 774 797 799 850 789 898 775 886 754 923 748Z M407 799L342 764 379 759 466 794Z');
  for(const [x,y,s] of [[825,291,11],[857,266,7],[873,284,5],[790,273,6]]) {
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);
    path('#123946','M-1.3 -.5Q-.6 -.55 0 .04Q.62 -.68 1.33 -.8Q.65 -.55 0 .4Q-.51 -.18 -1.3 -.5Z');
    ctx.restore();
  }
  // Sparse print grain; keep the preview clean instead of simulating blur.
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  const data=pixels.data;
  for(let i=0;i<data.length;i+=4) {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=(seed>>>28)-7;
    data[i]+=noise; data[i+1]+=noise; data[i+2]+=noise;
  }
  ctx.putImageData(pixels,0,0);
  return canvas;
}
