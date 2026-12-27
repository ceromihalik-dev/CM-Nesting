/* Translate the presentation layer only. Project files, input values, CAD
 * identifiers and the solver always use the same representation. */

const i18n=(()=>{
  let language='de',dict={},patterns=[],observer=null;
  const source=new WeakMap(),attrs=['title','aria-label','placeholder','alt'];
  const skip='script,style,textarea,pre,code,[translate="no"],[contenteditable],.fileName .ellipsis,[data-rename],#projectTabs [data-activate],.homeCard strong,#sourceFile option,.noticeFiles li span,#stage,#ed-stage,#liveCanvas';
  // A bounded scan of fixed substrings avoids evaluating patterns from user data.
  function compile(table){
    return Object.entries(table).filter(([k])=>k.includes('{0}')).map(([key,target])=>{
      const pieces=key.split(/\{\d+\}/);
      return {pieces,target,length:pieces.join('').length};
    }).filter(p=>p.length>1&&p.pieces.slice(1,-1).every(Boolean)).sort((a,b)=>b.length-a.length);
  }
  function lookup(s,depth=0){
    if(language==='de'||!s||depth>3)return s;
    if(s.trim()!==s&&s.trim())return s.replace(s.trim(),()=>lookup(s.trim(),depth+1));
    if(Object.hasOwn(dict,s))return dict[s];
    if(!/[A-Za-zÄÖÜäöüß]/.test(s)||s.length>1500)return s;
    for(const {pieces,target} of patterns){
      if(!s.startsWith(pieces[0])||!s.endsWith(pieces.at(-1)))continue;
      let pos=pieces[0].length,ok=true;
      const matches=[];
      for(let i=1;i<pieces.length;i++){
        const end=i===pieces.length-1?s.length-pieces[i].length:s.indexOf(pieces[i],pos);
        if(end<pos){ok=false;break;}
        matches.push(s.slice(pos,end));pos=end+pieces[i].length;
      }
      if(ok&&pos===s.length)return target.replace(/\{(\d+)\}/g,(_,n)=>lookup(matches[+n]??'',depth+1));
    }
    for(const sep of [' · ','\n',': ',' / ',' → ']){
      if(s.includes(sep))return s.split(sep).map(k=>lookup(k,depth+1)).join(sep);
    }
    const prefix=s.match(/^(\d+ (?:× )?)(.+)$/);
    if(prefix)return prefix[1]+lookup(prefix[2],depth+1);
    const suffix=s.match(/^(.+?)( [\d.,\s]+ mm)$/);
    if(suffix&&Object.hasOwn(dict,suffix[1]))return dict[suffix[1]]+suffix[2];
    if(s.includes('. ')&&s.endsWith('.')){
      const sentences=s.split(/(?<=\.) (?=[A-ZÄÖÜ])/);
      if(sentences.length>1){
        let joined=[];
        for(let i=0;i<sentences.length;i++){
          const pair=sentences[i]+' '+sentences[i+1];
          if(Object.hasOwn(dict,pair)){joined.push(dict[pair]);i++;}
          else joined.push(lookup(sentences[i],depth+1));
        }
        return joined.join(' ');
      }
    }
    return s;
  }
  function tr(s,...args){return lookup(s).replace(/\{(\d+)\}/g,(token,n)=>args[n]??token);}
  function translate(node,key){
    const text=key?node.getAttribute(key):node.data;
    if(!text?.trim())return;
    const prev=source.get(node)?.[key];
    const original=prev?.display===text?prev.original:text;
    const bare=original.trim(),output=lookup(bare);
    const display=output===bare?original:original.replace(bare,()=>output);
    if(prev||original!==display){
      if(!source.has(node))source.set(node,Object.create(null));
      source.get(node)[key]={original,display};
    }
    if(display!==text){
      if(key)node.setAttribute(key,display);
      else {
        const parent=node.parentElement;
        if(parent.tagName==='OPTION'&&!parent.hasAttribute('value'))parent.value=parent.value;
        node.data=display;
      }
    }
  }
  function visit(node){
    if(node.nodeType===3){translate(node,'');return;}
    if(node.nodeType!==1||node.matches(skip))return;
    for(const key of attrs)if(node.hasAttribute(key))translate(node,key);
    if(node.namespaceURI==='http://www.w3.org/2000/svg'&&!node.querySelector('text,title'))return;
    for(const n of node.childNodes)visit(n);
  }
  function update(lang){
    if(!Object.hasOwn(languageNames,lang))lang='de';
    observer?.disconnect();
    const before=language;language=lang;
    document.documentElement.lang=lang;
    if(before!==lang){
      units.configure();
      if(!worker&&!batch&&!$('cadEditor')&&!$('cm3d')){renderList();draw();stats();tools();refreshWorkspace();units.hint();}
    }
    dict=localeTables[lang]||{};patterns=compile(dict);
    if(before!=='de'||lang!=='de')visit(document.body);
    if(lang!=='de'){
      observer??=new MutationObserver(records=>{
        for(const r of records){
          const el=r.target.nodeType===1?r.target:r.target.parentElement;
          if(!el?.isConnected||el.closest(skip))continue;
          if(r.type==='attributes')translate(el,r.attributeName);
          else if(r.type==='characterData')translate(r.target,'');
          else for(const n of r.addedNodes)if(n.isConnected)visit(n);
        }
      });
      observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});
    }
    window.dispatchEvent(new CustomEvent('cm-language',{detail:lang}));
  }
  function init(){
    let selected=localRead('language','de');
    try{if(window.desktopAPI?.getLanguage)selected=window.desktopAPI.getLanguage();}catch{}
    update(selected);
    window.desktopAPI?.onLanguage?.(code=>{if(code!==language)update(code);});
    window.addEventListener('storage',e=>{if(!window.desktopAPI&&e.key==='cm9-language')update(localRead('language','de'));});
  }
  return {init,tr,get lang(){return language;},async set(lang){
    if(!Object.hasOwn(languageNames,lang))throw Error('language');
    if(window.desktopAPI?.setLanguage)await window.desktopAPI.setLanguage(lang);
    localWrite('language',lang);
    if(lang!==language)update(lang);
  }};
})();
