/* CM Nesting 0.2 | View controls. Display textures and annotations are never exported. */
function filterParts(){
  const q=$('filter').value.toLocaleLowerCase('de-DE').trim();
  let total=0;
  document.querySelectorAll('#files .fileGroup').forEach(group=>{
    const f=files[group.dataset.group],match=f.name.toLocaleLowerCase('de-DE').includes(q);
    let shown=0;
    for(const row of group.querySelectorAll('.partRow')){
      const p=parts[row.dataset.row];
      row.hidden=!match&&!`${code(p.id)} ${p.name} ${fmt(p.w)} × ${fmt(p.h)}`.toLocaleLowerCase('de-DE').includes(q);
      if(!row.hidden)shown++;
    }
    group.hidden=!!q&&!shown&&!match;
    if(!group.hidden)total++;
  });
  const old=$('notFound');if(old)old.remove();
  if(!total&&q&&files.length)$('files').insertAdjacentHTML('beforeend','<p id="notFound">Keine passenden Werkstücke.</p>');
}
$('filter').oninput=filterParts;
$('search').onclick=()=>{
  const visible=$('find').hidden;$('find').hidden=!visible;
  $('search').classList.toggle('on',visible);
  if(visible)$('filter').focus();
  else{$('filter').value='';filterParts();}
};
$('filter').onkeydown=e=>{if(e.key==='Escape')$('search').click();};
$('titleEdit').onclick=()=>$('title').select();
$('wood').onclick=()=>{
  wood=!wood;tools();draw();
};
function setTheme(light){
  document.documentElement.classList.toggle('light',light);
  const el=$('theme');el.innerHTML=icon(light?'moon':'sun');
  el.title=light?'Dunkles Design':'Helles Design';el.setAttribute('aria-label',el.title);
}
$('theme').onclick=()=>{
  const light=!document.documentElement.classList.contains('light');
  setTheme(light);
  try{localStorage.setItem('cmnesting-ui',light?'light':'dark');}catch{}
};
try{setTheme(localStorage.getItem('cmnesting-ui')==='light');}catch{setTheme(false);}
function wide(on){
  expanded=on;document.body.classList.toggle('wide',on);
  const btn=$('expand');btn.innerHTML=icon(on?'shrink':'expand');
  btn.title=on?'Seitenleisten einblenden':'Arbeitsfläche vergrößern';btn.setAttribute('aria-label',btn.title);
  requestAnimationFrame(draw);
}
$('expand').onclick=()=>wide(!expanded);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&expanded&&!modal.open)wide(false);});
window.addEventListener('resize',()=>{if(innerWidth<950&&expanded)wide(false);});
function projectionTools(f,src){
  $('projector').hidden=!src||!f||!isBinaryCAD(f);
  $('projector').replaceChildren();
  if(src&&f&&isBinaryCAD(f)){
    const info=[f.version,f.info].filter(Boolean).join(' · ');
    $('projector').innerHTML=`${icon(isStep(f)?'box':'file')}<span class="ellipsis" title="${esc(info)}">${esc(info)}</span>`+
      (isStep(f)?`<select aria-label="STEP-Projektion" id="axisNow" title="STEP-Ansicht wechseln">${axisOptions(f.axis)}</select>`:'<span class="muted">2D · Modellbereich</span>')+
      `<button title="Importeinstellungen" class="icon" aria-label="Importeinstellungen">${icon('sliders')}</button>`;
    if($('axisNow'))$('axisNow').onchange=e=>changeProjection(file,e.target.value);
    $('projector').querySelector('button').onclick=()=>settingsFile(file);
  }
  $('wood').hidden=src;
  $('wood').innerHTML=icon(wood?'wood':'colors')+`<span>${wood?'Holz':'Farben'}</span>`;
  $('wood').title=wood?'Nach Werkstücken einfärben':'Holzansicht anzeigen';
  $('wood').classList.toggle('woodView',wood);
  $('labels').setAttribute('aria-pressed',String(labels));
}
function ring(value){
  return `<svg class="ring" width="38" height="38" viewBox="0 0 42 42" aria-hidden="true"><circle cx="21" cy="21" r="17" stroke="var(--line)" stroke-width="4" fill="none"/><circle cx="21" cy="21" r="17" stroke="var(--green)" stroke-width="4" fill="none" transform="rotate(-90 21 21)" stroke-linecap="round" stroke-dasharray="${value*1.06814} 107"/></svg>`;
}
function statBox(title,val,mark){
  return `<div class="stat">${mark}<div><small>${title}</small><b>${val}</b></div></div>`;
}
// The pattern uses millimetres. Translating a part doesn't scale its grain.
const grain=(()=>{
  let seed=501,rand=()=>((seed=seed*16807%2147483647)/2147483647);
  let d='';
  for(let i=0;i<63;i++){
    const y=round((i+rand())*5),offset=round((rand()-.5)*8);
    const color=i%4?'#a56429':'#fff6df',weight=round(.3+rand()*1.7);
    d+=`<path d="M-1 ${y} C 98 ${y+offset} 176 ${y-5+offset} 292 ${y+offset} S 448 ${y-offset} 558 ${y+offset} Q 660 ${y} 761 ${y}" stroke="${color}" opacity="${round(.052+rand()*.1)}" stroke-width="${weight}"/>`;
  }
  for(const [x,y] of [[78,93],[417,238],[655,45]]){
    for(let i=1;i<6;i++)d+=`<path d="M${x-i*18} ${y}q${i*17} ${(i+1)*-4.3} ${i*37} 0 q${-i*17} ${i*4.4} ${-i*37} 0" stroke="#a96427" opacity=".09" stroke-width=".92"/>`;
  }
  return d;
})();
function boardDefs(){
  return `<defs>
    <linearGradient id="birch" x1="0" y1="0" x2="0.08" y2="1"><stop stop-color="#f8d7a4"/><stop offset=".24" stop-color="#edc693"/><stop offset=".57" stop-color="#f5d2a4"/><stop offset=".87" stop-color="#edc792"/><stop offset="1" stop-color="#f6d5aa"/></linearGradient>
    <pattern id="grain" width="760" height="315" patternUnits="userSpaceOnUse"><rect width="760" height="315" fill="url(#birch)"/><g fill="none">${grain}</g></pattern>
    <pattern id="scrap" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--stock)"/><path d="M0 0V6" stroke="var(--hatch)" stroke-width="1"/></pattern>
  </defs>`;
}
stage.addEventListener('pointermove',e=>{
  if(mode!=='plan'||!result||!current().length||gesture)return;
  const [x,y]=point(e),b=sheetInfo(sheet);
  if(x>=0&&y>=0&&x<=b.w&&y<=b.h){
    $('hint').innerHTML=icon('target')+'<span>X '+units.decimal(x,1)+' &nbsp; Y ↑ '+units.length(b.h-y,1)+'</span>';
    $('hint').classList.add('coordinates');
  }else plainHint();
});
function plainHint(){
  $('hint').classList.remove('coordinates');
  $('hint').innerHTML=icon('mouse')+'<span>Strg + Klick für mehrere Teile · Rechtsklick für Aktionen</span>';
}
stage.addEventListener('pointerleave',()=>{if(mode==='plan')plainHint();});

