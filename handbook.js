/* Help runs in a separate dialog. F1 never replaces a user's open form. */
function helpContext(){
  if(worker)return typeof groups099!=='undefined'&&count()>500?'groups099':'performance';
  if($('measureButton')?.classList.contains('on'))return 'measure';
  if($('cadEditor'))return 'editor';
  if($('cm3d'))return 'viewer';
  if(modal.open){
    if($('ixPanel'))return ['import099','back099','groups099'][+$('ixPanel').dataset.tab]||'import099';
    if($('dxSide')?.value==='back')return 'back099';
    if($('dxPro')&&!$('dxPro').hidden)return 'professional';
    if($('dxProfile')?.value.startsWith('estlcam'))return 'estlcam';
    const match=[
      ['#offcutManager,#offcutForm,#offcutBooking','offcuts'],['#archive098','history'],['#revPanel','revisions'],
      ['#appLanguage','setup'],['#machineManager,#machineEditor,#machineClamp','machines'],
      ['#dxPanel','dxf'],['#geoCheck','checks'],['#fillPanel','fillers'],['#partsCatalog,#libEditor','library'],
      ['#zones','zones'],['#variantGrid','variants'],['#cpuMode','optimize'],['#cncMachines','cnc'],
      ['[name="cmDoc"],[name="ex"]','reports'],['[data-mat],#thick','materials'],
      ['#autoSaveOn,#recallLayout','projects'],['#inputAxis','step'],['#inputUnit','import'],
      ['[data-stock],#sMaterial,#sQty','stock'],['#alignPane','manual'],['#pName,#partQty','parts']
    ].find(([q])=>$('modalBody').querySelector(q));
    if(match)return match[1];
  }
  if($('perfDetails')?.open)return 'performance';
  if(startPage.visible())return 'home';
  return mode==='source'?'import':'start';
}
function openHandbook(context=true){
  if(document.body.inert||$('desktopNotice')?.open)return;
  if($('guidePanel')?.open){$('helpQuery').focus();return;}
  const {tr,lang}=i18n,book=guideBooks[lang],t=s=>esc(tr(s)),id=context?helpContext():'start';
  const actionsFree=!blocked();
  let selected=Math.max(0,book.findIndex(c=>c.id===id)),tokens=[],hits=[],printing=false;
  const dialog=document.createElement('dialog');
  dialog.id='guidePanel';dialog.translate=false;dialog.setAttribute('aria-labelledby','guideTitle');
  dialog.innerHTML='<div class="guideHead"><div class="bookBrand">'+icon('library')+'<h2 id="guideTitle">'+t('Benutzerhandbuch')+'</h2><small>CM Nesting '+esc(appInfo.version)+'</small></div>'+
    '<button id="saveBook">'+icon('download')+t(window.desktopAPI?.saveManual?'Als PDF speichern':'Drucken')+'</button>'+
    '<button class="icon" id="closeBook" title="Esc" aria-label="'+t('Schließen')+'">'+icon('x')+'</button></div>'+
    '<div class="bookGrid"><div class="bookSide"><div class="guideFind">'+icon('search')+
    '<input type="search" id="helpQuery" maxlength="96" placeholder="'+t('Hilfe durchsuchen')+'" aria-label="'+t('Hilfe durchsuchen')+'" autocomplete="off">'+
    '<button id="clearHelp" class="icon" aria-label="'+t('Suche löschen')+'" hidden>'+icon('x')+'</button></div>'+
    '<div class="chaptersLead" id="bookCount" role="status"></div><div id="bookIndex" class="scroll"></div></div>'+
    '<div class="bookPage scroll" id="bookPage" tabindex="0"></div></div>'+
    '<div class="guideLinks"><span id="bookMessage" role="status"></span>'+
    (actionsFree?'<button id="tryZones">'+t('Sperrflächen testen')+'</button><button id="tryCad">'+t('DWG & STEP testen')+'</button><button id="tryDemo">'+t('Lautsprecherbox')+'</button><span class="spacer"></span><button id="helpAbout">'+t('Über CM Nesting')+'</button><button id="helpChangelog">'+t('Changelog')+'</button>':'')+
    '<button id="bookCredits">'+t('Lizenzen')+'</button></div>';
  document.body.append(dialog);
  const input=$('helpQuery'),page=$('bookPage'),index=$('bookIndex');
  const fold=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/ß/g,'ss');
  const articles=book.map((c,i)=>{
    const local=fold([c.title,c.keywords,c.intro,...c.topics.flatMap(x=>[x.title,...x.steps,x.note])].join(' '));
    const alt=[guideBooks.de[i],guideBooks.en[i]].map(k=>k.title+' '+k.keywords).join(' ');
    return {i,local,all:local+' '+fold(alt),title:fold(c.title),tags:fold(c.keywords)};
  });
  // Highlight by slicing text, never interpreting the search query as markup or a regular expression.
  function mark(s){
    if(!tokens.length)return esc(s);
    const charMap=[],chars=Array.from(s);let normal='';
    for(const [i,ch] of chars.entries()){
      const v=fold(ch);normal+=v;for(let j=0;j<v.length;j++)charMap.push(i);
    }
    const ranges=[];
    for(const tok of tokens){
      let pos=0;
      while((pos=normal.indexOf(tok,pos))!==-1){
        ranges.push([charMap[pos],charMap[pos+tok.length-1]+1]);pos+=tok.length;
      }
    }
    let html='',n=0;
    for(const [a,b] of ranges.sort((x,y)=>x[0]-y[0])){
      if(a<n)continue;
      html+=esc(chars.slice(n,a).join(''))+'<mark>'+esc(chars.slice(a,b).join(''))+'</mark>';n=b;
    }
    return html+esc(chars.slice(n).join(''));
  }
  function show(i,scroll=false){
    selected=i;
    const c=book[i],pos=hits.indexOf(i);
    for(const a of index.children)a.setAttribute('aria-current',String(+a.dataset.chapter===i));
    if(scroll)index.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
    page.innerHTML='<div class="chapterTop"><span>CM Nesting</span><b>'+code(i)+' / '+book.length+'</b></div>'+
      '<h1>'+mark(c.title)+'</h1><p class="lead">'+mark(c.intro)+'</p>'+guideArt(c.id)+
      c.topics.map(topic=>'<h3>'+mark(topic.title)+'</h3><ol>'+topic.steps.map(s=>'<li>'+mark(s)+'</li>').join('')+
        '</ol>'+(topic.note?'<div class="guideNote"><b>'+t('Hinweis')+'</b> '+mark(topic.note)+'</div>':'')).join('')+
      '<div class="guideArrows"><button id="prevChapter" '+(pos<1?'disabled':'')+'>‹ '+t('Vorheriges Kapitel')+'</button>'+
      '<button id="nextChapter" '+(pos===hits.length-1?'disabled':'')+'>'+t('Nächstes Kapitel')+' ›</button></div>'+
      (['de','en','fr','hu'].includes(lang)?'':'<small class="autoText">'+t('Maschinell übersetzt. Bei Unklarheiten die deutsche Fassung prüfen.')+'</small>');
    $('prevChapter').onclick=()=>show(hits[pos-1],true);$('nextChapter').onclick=()=>show(hits[pos+1],true);
    page.scrollTop=0;
    if(tokens.length)page.querySelector('mark')?.scrollIntoView({block:'nearest'});
  }
  function find(keep){
    tokens=fold(input.value).replace(/[aou]e/g,(s)=>lang==='de'?s[0]:s).split(/\s+/).filter(Boolean).slice(0,10);
    $('clearHelp').hidden=!input.value;
    const score=a=>tokens.reduce((n,k)=>n+(a.title.includes(k)?10:a.tags.includes(k)?6:a.local.includes(k)?2:0),0);
    if(lang==='de')tokens=tokens.map((s,i)=>{const normal=fold(input.value).split(/\s+/).filter(Boolean)[i];return articles.some(a=>a.all.includes(normal))?normal:s;});
    hits=articles.filter(a=>tokens.every(k=>a.all.includes(k))).sort((a,b)=>score(b)-score(a)||a.i-b.i).map(a=>a.i);
    $('bookCount').textContent=tr(tokens.length?'Treffer':'Kapitel')+' · '+hits.length;
    index.innerHTML=hits.map(i=>'<button data-chapter="'+i+'"><span>'+code(i)+'</span>'+mark(book[i].title)+'</button>').join('');
    if(hits.length)show(keep&&hits.includes(selected)?selected:hits[0],true);
    else page.innerHTML='<p class="nothingFound">'+t('Keine Treffer. Versuche ein kürzeres Stichwort.')+'</p>';
  }
  index.onclick=e=>{const b=e.target.closest('button');if(b)show(+b.dataset.chapter);};
  input.oninput=()=>find(false);
  $('clearHelp').onclick=()=>{input.value='';find(true);input.focus();};
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='Escape'&&input.value){e.preventDefault();$('clearHelp').click();}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();input.select();}
    if(e.target!==input||!hits.length)return;
    const offset=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;
    if(offset){e.preventDefault();show(hits[(hits.indexOf(selected)+offset+hits.length)%hits.length],true);}
    if(e.key==='Enter'){e.preventDefault();page.focus();}
  };
  if(actionsFree){
    for(const [id,fn] of Object.entries({helpAbout:showAbout,helpChangelog:showChangelog,tryZones:showZoneExample,tryDemo:()=>replaceProject(loadDemo),tryCad:loadMoreExamples})){
      $(id).onclick=()=>{dialog.close();if(blocked())return;
        if(startPage.visible()&&id.startsWith('try'))startPage.hide();
        fn();};
    }
  }
  $('bookCredits').onclick=()=>{
    page.innerHTML='<h1>'+t('Lizenzen')+'</h1><h3>'+t('CAD-Module und Lizenzen')+'</h3><pre>'+esc(cadCredits)+'</pre><h3>'+t('Schriften · DM Sans und DM Mono')+'</h3><pre>'+esc(fontLicense)+'</pre>';page.scrollTop=0;
  };
  $('closeBook').onclick=()=>dialog.close();
  $('saveBook').onclick=async()=>{
    if(printing)return;
    const message=$('bookMessage');printing=true;
    $('saveBook').disabled=true;message.textContent=tr('PDF wird erstellt …');
    try{message.textContent=await printHandbook(lang)?tr('PDF gespeichert.'):'';}
    catch{message.textContent=tr('PDF konnte nicht gespeichert werden.');}
    finally{printing=false;dialog.querySelector('#saveBook').disabled=false;}
  };
  dialog.onclose=()=>dialog.remove();
  dialog.showModal();find(true);input.focus();
}
$('help').onclick=()=>openHandbook(true);
$('handbook').onclick=()=>openHandbook(false);
window.addEventListener('keydown',e=>{
  if(e.key!=='F1')return;
  e.preventDefault();e.stopImmediatePropagation();openHandbook(true);
},true);
