/* The print tree contains only trusted manual text, never drawings, names or
 * preview canvases. It is assembled on demand and is independent of search. */
async function printHandbook(lang){
  if($('printBook'))return false;
  const book=guideBooks[lang],t=x=>esc(i18n.tr(x)),print=document.createElement('div');
  print.id='printBook';print.translate=false;print.lang=lang;
  print.innerHTML='<div id="bookToc"><div class="bookBanner">CM Nesting <b>'+esc(appInfo.version)+'</b></div><h1>'+t('Benutzerhandbuch')+'</h1><h3>'+t('Inhalt')+'</h3>'+
    book.map((c,i)=>'<a href="#page-'+c.id+'"><b>'+code(i)+'</b> '+esc(c.title)+'</a>').join('')+
    (['de','en','fr','hu'].includes(lang)?'':'<p>'+t('Maschinell übersetzt. Bei Unklarheiten die deutsche Fassung prüfen.')+'</p>')+'</div>'+
    book.map((c,i)=>'<article id="page-'+c.id+'"><div class="bookBanner">CM Nesting '+esc(appInfo.version)+' <b>'+code(i)+' / '+book.length+'</b></div>'+
      '<h1>'+esc(c.title)+'</h1><p class="lead">'+esc(c.intro)+'</p>'+guideArt(c.id,true)+
      c.topics.map(z=>'<div class="printTopic"><h3>'+esc(z.title)+'</h3><ol>'+z.steps.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol>'+
        (z.note?'<div class="guideNote"><b>'+t('Hinweis')+'</b> '+esc(z.note)+'</div>':'')+'</div>').join('')+
      '<a class="tocLink" href="#bookToc">'+t('Zurück zum Inhalt')+'</a></article>').join('');
  document.body.append(print);
  try{
    await document.fonts.ready;
    if(window.desktopAPI?.saveManual)return await window.desktopAPI.saveManual('CM-Nesting-'+appInfo.version+'-'+lang+'.pdf');
    window.print();return false;
  }finally{print.remove();}
}

/* Dimensioned examples use the same local coordinates as the instructions. */
function guideArt(id,print=false){
  const key=(print?'paper':'screen')+id;
  const lines=(x,y,w,h,fill='#dce6f0')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="2" fill="'+fill+'" stroke="#43617a"/>';
  const text=(x,y,v,color='#213a50')=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" text-anchor="middle" font-family="DM, sans-serif" font-weight="bold" font-size="12">'+v+'</text>';
  const arrow='<path d="M253 52h34m-9-8 9 8-9 8" stroke="#1b665f" stroke-width="2" fill="none"/>';
  let drawing='',height=104;
  if(id==='fillers'||id==='start'){
    const panel=(x,after)=>{
      let group=lines(x,6,220,92,'#ffefd8')+lines(x+8,14,81,76)+lines(x+97,14,64,76);
      group+='<circle cx="'+(x+48)+'" cy="52" r="26" fill="#ffefd8" stroke="#43617a"/>';
      if(id==='start'&&!after){
        group=lines(x+8,14,81,76)+lines(x+97,14,64,76)+'<circle cx="'+(x+48)+'" cy="52" r="26" fill="#f3f6f9" stroke="#43617a"/>';
      }
      if(id==='start'||after){
        const circles=id==='start'?[after?48:191]:[48,190,190];
        circles.forEach((v,i)=>{
          const y=i===0?52:i===1?32:72;
          group+='<circle cx="'+(x+v)+'" cy="'+y+'" r="17" fill="'+(id==='start'?'#dce6f0':'#72daba')+'" stroke="#1d6259"/>'+text(x+v,y+4,id==='start'?'03':'F');
        });
      }
      return group+text(x+48,87,'01')+text(x+129,56,'02');
    };
    drawing=panel(12,false)+arrow+panel(308,true);
  }else if(id==='measure'){
    drawing=lines(16,12,508,80,'#ffefd8')+lines(34,22,146,60)+
      '<circle cx="388" cy="52" r="30" fill="#dce6f0" stroke="#43617a"/>'+
      '<path d="M180 52H358m-7-5 7 5-7 5M187 47l-7 5 7 5M358 52h60m-7-5 7 5-7 5M365 47l-7 5 7 5" fill="none" stroke="#1b665f" stroke-width="1.5"/>'+
      text(269,44,'178 mm')+text(388,44,'Ø 60')+text(107,56,'01');
  }else if(id==='zones'&&!print){
    height=174;
    drawing='<defs><pattern id="'+key+'" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#2b3038"/><rect width="4" height="8" fill="#ffca4b"/></pattern></defs>'+
      lines(82,12,240,150,'#ffefd8')+lines(178,69.75,27,19.5,'url(#'+key+')')+
      '<path d="M82 12V70H178V12M82 70v6m0-6h-6M178 12v-5m0 5h6M205 80h56" stroke="#285879" fill="none" stroke-dasharray="3 2"/>'+
      text(129,33,'X 640')+text(48,46,'Y 385')+text(278,84,'180 × 130')+
      text(202,145,'1 600 × 1 000 mm')+lines(363,136,145,13,'#ffefd8')+lines(399,63.5,73,72.5,'url(#'+key+')')+
      '<path d="M472 64h22m-22 72h22m-5-72v72" stroke="#285879" fill="none"/>'+text(516,104,'Z 145');
  }else return '';
  return '<svg class="guideArt" viewBox="0 0 540 '+height+'" aria-hidden="true">'+drawing+'</svg>';
}
