/* Desktop requests have their own modal so an open editor or form is preserved. */
(()=>{
  const api=window.desktopAPI;
  if(!api?.onNotice)return;
  icons.toneOn='M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12';
  icons.toneOff='M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5';
  const sound=document.createElement('button');
  sound.id='notificationTone';sound.className='icon';
  sound.setAttribute('aria-label','Benachrichtigungstöne');
  $('theme').before(sound);
  let audible=true;
  function showSound(value){
    audible=value;
    sound.title='Benachrichtigungstöne '+(value?'ausschalten':'einschalten');
    sound.innerHTML=icon(value?'toneOn':'toneOff');
    sound.setAttribute('aria-pressed',String(value));
    if($('noticeTone'))$('noticeTone').checked=value;
  }
  async function changeSound(value){
    sound.disabled=true;
    if($('noticeTone'))$('noticeTone').disabled=true;
    try{showSound(await api.setSounds(value));}
    catch{
      showSound(audible);
      const text='Toneinstellung konnte nicht gespeichert werden.';
      if($('noticeError'))$('noticeError').textContent=text;
      else toast(text);
    }finally{
      sound.disabled=false;
      if($('noticeTone'))$('noticeTone').disabled=false;
    }
  }
  showSound(audible);
  sound.onclick=()=>changeSound(!audible);
  api.onSounds(showSound);

  function dirtyTabs(){
    return tabsOpen.flatMap((tab,i)=>{
      const current=i===tabNow;
      if(!(current?changed||$('cadEditor'):tab.changed))return [];
      const name=(current?$('title').value:tab.title)||'Unbenanntes Projekt';
      return ['<li>'+icon('file')+'<span>'+esc(name)+'</span>'+(current&&$('cadEditor')?'<small>2D-Editor</small>':'')+'</li>'];
    });
  }
  api.onNotice(spec=>new Promise(resolve=>{
    const {kind,buttons,message,detail,cancelId=0}=spec;
    const discard=kind==='discard',offer=kind==='offer';
    const dialog=document.createElement('dialog');
    dialog.id='desktopNotice';
    dialog.dataset.kind=kind;
    dialog.setAttribute('aria-labelledby','noticeTitle');
    dialog.setAttribute('aria-describedby','noticeText');
    const glyph={discard:'save',error:'warn',cancel:'download',offer:'download'}[kind]||'rotate';
    let body=detail?'<p>'+esc(detail)+'</p>':'';
    if(discard){
      const dirty=dirtyTabs();
      body='<p>Beim Schließen dieses Fensters gehen die ungespeicherten Änderungen verloren.</p>'+
        '<ul class="noticeFiles scroll">'+dirty.join('')+'</ul>';
    }else if(offer){
      body='<div class="noticeVersion"><span>Installiert<b>'+esc(spec.from)+'</b></span>'+icon('arrow')+
        '<span>Neue Version<b>'+esc(spec.to)+'</b></span><span>Windows x64<b>'+esc(spec.mb)+' MB</b></span></div>'+body;
    }
    const label=discard?'Fenster schließen':kind==='error'?'CM Nesting':'Softwareupdate';
    dialog.innerHTML='<div class="noticeTop"><span class="noticeGlyph">'+icon(glyph)+'</span>'+
      '<div><small>'+label+'</small><h2 id="noticeTitle">'+esc(message)+'</h2></div>'+
      '<button class="icon" id="noticeClose" aria-label="Zurück">'+icon('x')+'</button></div>'+
      '<div class="noticeBody scroll" id="noticeText">'+body+
      '<label class="noticeTone"><input type="checkbox" id="noticeTone">Benachrichtigungstöne</label>'+
      '<p id="noticeError" role="alert"></p></div><div class="noticeActions"></div>';
    const finish=index=>{
      if(!dialog.open)return;
      dialog.close();dialog.remove();resolve(index);
    };
    dialog.querySelector('#noticeClose').onclick=()=>finish(cancelId);
    dialog.oncancel=e=>{e.preventDefault();finish(cancelId);};
    dialog.onkeydown=e=>e.stopPropagation();
    for(const ev of ['dragenter','dragover','drop'])dialog.addEventListener(ev,e=>{e.stopPropagation();e.preventDefault();});
    const toggle=dialog.querySelector('#noticeTone');
    toggle.checked=audible;
    toggle.onchange=()=>changeSound(toggle.checked);
    const actions=dialog.querySelector('.noticeActions');
    buttons.forEach((text,index)=>{
      const button=document.createElement('button');
      button.dataset.answer=index;
      button.textContent=text;
      button.className=index===0?'primary':offer?'noticeLater':'noticeDanger';
      if(index===0&&offer)button.insertAdjacentHTML('afterbegin',icon('download'));
      button.onclick=()=>finish(index);
      if(index===cancelId)button.autofocus=true;
      actions.prepend(button);
    });
    document.body.append(dialog);
    try{dialog.showModal();}
    catch{dialog.remove();resolve(cancelId);}
  }));
})();
