/* One record per physical offcut. The shared ledger lives outside snapshots.
 * Check and commit in one readwrite transaction, even across app windows. */
const inventory098=(()=>{
  const enabled=()=>localRead('offcuts',false)===true;
  const preferred=()=>localRead('offcutsFirst',true)!==false;
  const owner=()=>projectHistory098.id();
  const linked=s=>!!s.offcut;
  const detach=model=>{model.stocks=model.stocks.filter(s=>!linked(s));return model;};
  const same=(a,b)=>a.kind===b.kind&&a.name===b.name&&a.thickness===b.thickness;
  const money=n=>n.toLocaleString(document.documentElement.lang,{style:'currency',currency:'EUR'});
  const conflict='Der Bestand hat sich geändert. Bitte erneut prüfen.';
  const booked='Für diese Platte wurde der Zuschnitt bereits gebucht.';
  const turn=()=>uid();
  function store(mutate){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('cm-nesting-offcuts',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('inventory');
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result;
        try{
          const tx=db.transaction('inventory',mutate?'readwrite':'readonly');
          const tab=tx.objectStore('inventory'),get=tab.get('ledger');
          let data,error;
          get.onsuccess=()=>{
            try{
              data=get.result??{next:1,items:[],used:[]};
              if(mutate){
                mutate(data);
                tab.put(data,'ledger');
              }
            }catch(e){error=e;tx.abort();}
          };
          tx.oncomplete=()=>resolve(data);
          tx.onabort=()=>reject(error||tx.error);
        }catch(e){reject(e);}
        finally{db.close();}
      };
    });
  }
  function nextRow(db,data){
    db.items.push({...data,id:'r-'+uid(),code:'R-'+String(db.next++).padStart(6,'0'),stamp:turn()});
  }
  function checked(db,old){
    const row=db.items.find(r=>r.id===old.id);
    if(!row||row.stamp!==old.stamp)throw Error(conflict);
    return row;
  }
  const owns=(row,s,pid)=>!!row&&row.owner===pid&&row.code===s.offcut&&s.qty===1&&
    row.reservation===s.reservation&&row.w===s.w&&row.h===s.h&&same(row.mat,materialFor(s));
  function lookup(db,s){return db.items.find(x=>x.id===s.id);}
  // Serialize actions with a modal and keep the active project stable while
  // IndexedDB commits. Read-only requests never alter a reservation.
  let pending=false;
  async function access(edit,done){
    if(pending)return;
    if(!enabled())return toast('Reststückverwaltung ist ausgeschaltet.');
    pending=true;
    const show=modal.open;
    if(!show)dialog('Reststückverwaltung','<p>Bestand wird geprüft …</p>');
    const body=$('modalBody'),buttons=$('modalButtons'),close=$('close');
    const cancel=e=>e.preventDefault();
    modal.addEventListener('cancel',cancel);
    body.inert=buttons.inert=close.disabled=true;
    let data,error;
    try{data=await store(edit);}
    catch(e){error=e;}
    finally{
      body.inert=buttons.inert=close.disabled=false;
      modal.removeEventListener('cancel',cancel);pending=false;
    }
    if(!show)modal.close();
    if(error)return problem(error);
    try{done(data);}catch(e){problem(e);}
  }
  function problem(e){
    dialog('Reststückverwaltung',esc(e.message||'Bestand nicht verfügbar.'),[['Schließen'],['Aktualisieren',open,'primary']]);
  }
  function opened(db){manager(db);}
  function open(){access(null,opened);}
  function update(model){
    const oldIds=new Set(model.stocks.map(x=>x.id));
    const reset=result?.stockIds.some(id=>id!=='base'&&!oldIds.has(id));
    work=model;demo=false;
    if(reset)changedPlan();
    else{changed=true;clearSearch();historyStack=[];render();}
  }
  function without(id){
    const model=structuredClone(work);
    model.stocks=model.stocks.filter(s=>s.id!==id);
    return model;
  }
  function removeLocal(s){
    const warn='Entfernt nur den Verweis im Projekt. Eine Reservierung bleibt bis zur Freigabe im Reststücklager bestehen.';
    confirmAction('Verweis entfernen?',warn+(result?.stockIds.includes(s.id)?' Der aktuelle Plan wird verworfen.':''),'Entfernen',()=>{
      update(without(s.id));stockDialog();
    });
  }
  function reserve(old){
    const pid=owner(),model=without(old.id),project=$('title').value;
    if(old.owner&&old.owner!==pid)return;
    let mat=model.materials.find(m=>same(m,old.mat));
    if(!mat){
      mat={...old.mat,id:uid()};
      model.materials.push(mat);
    }
    const token=old.reservation||turn();
    model.stocks.push({id:old.id,offcut:old.code,reservation:token,qty:1,materialId:mat.id,w:old.w,h:old.h,
      price:old.value,location:old.code+(old.location?' · '+old.location:''),rest:true,zones:[]});
    try{
      checkWork(model,cfg);
      if(result?.stockIds.includes(old.id))throw Error('Bitte zuerst den ungültigen Verweis entfernen.');
    }catch(e){return problem(e);}
    access(db=>{
      const row=checked(db,old);
      Object.assign(row,{owner:pid,title:project,reservation:token,stamp:turn()});
    },db=>{update(model);manager(db);toast('Reserviert. Bitte das Projekt speichern.');});
  }
  function release(old){
    const own=old.owner===owner(),has=own&&result?.stockIds.includes(old.id);
    const warning=own?'': 'Das andere Projekt kann dieses Reststück danach nicht mehr buchen. ';
    confirmAction('Reservierung freigeben?',old.code+' · '+old.title+' · '+warning+
      (has?'Der aktuelle Plan wird verworfen.':'Das Reststück wird wieder verfügbar.'),'Freigeben',()=>{
      access(db=>{
        const row=checked(db,old);
        delete row.owner;delete row.title;delete row.reservation;row.stamp=turn();
      },db=>{
        if(own&&work.stocks.some(s=>s.id===old.id))update(without(old.id));
        manager(db);
      });
    });
  }
  function editor(old){
    const selected=old&&work.materials.find(m=>same(m,old.mat));
    const options=matOptions();
    if(old&&!selected)options.unshift(['',matLabel(old.mat)]);
    dialog(old?old.code:'Neues Reststück','<div id="offcutForm">'+
      choose('ocMaterial','Material und Stärke',options,old?selected?.id||'':work.defaultMat)+
      '<div class="grid2">'+field('ocWidth','Breite in mm',old?.w??'')+field('ocHeight','Höhe in mm',old?.h??'')+
      field('ocPlace','Lagerort',old?.location||'','text')+field('ocValue','Restwert in €',old?.value??'')+'</div>'+
      '<p class="muted">Ohne Eingabe gilt der anteilige Materialpreis.</p><p id="ocError" role="alert"></p></div>',
      [['Zurück',open],...(old?[['Entfernen',()=>confirmAction('Reststück entfernen?',old.code+' · '+old.location,'Entfernen',()=>{
        access(db=>db.items.splice(db.items.indexOf(checked(db,old)),1),opened);
      })]]:[]),['Speichern',null,'primary']]);
    $('modalButtons').querySelector('.primary').onclick=()=>{
      const mat=work.materials.find(m=>m.id===$('ocMaterial').value)||old?.mat;
      const w=readNum('ocWidth'),h=readNum('ocHeight'),location=$('ocPlace').value.trim();
      const value=$('ocValue').value===''?estimate(w,h,mat):readNum('ocValue');
      if(![w,h].every(n=>n>=1&&n<=100000)||!(value>=0&&value<=1e9)||$('ocValue').validity.badInput)
        return $('ocError').textContent='Maße von 1 bis 100.000 mm und einen gültigen Restwert angeben.';
      const data={w,h,location,value,mat:materialData(mat)};
      access(db=>{
        if(old)Object.assign(checked(db,old),data,{stamp:turn()});
        else nextRow(db,data);
      },opened);
    };
  }
  const materialData=({kind,name,rate,thickness})=>({kind,name,rate,thickness});
  const estimate=(w,h,m)=>Math.round(w*h*m.rate/10000)/100;
  const dims=r=>fmt(r.w,3)+' × '+fmt(r.h,3)+' mm';
  // A4 PDF, one 94 × 37 mm label. Canvas keeps all user-supplied scripts
  // printable. Render QR modules at whole pixels with four quiet modules.
  async function label(row){
    try{
      const data=[row.code,matLabel(row.mat),dims(row),row.location].join('\n');
      const qr=qrcode(0,'M'),prior=qrcode.stringToBytes;
      try{qrcode.stringToBytes=qrcode.stringToBytesFuncs['UTF-8'];qr.addData(data,'Byte');qr.make();}
      finally{qrcode.stringToBytes=prior;}
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
      canvas.width=1504;canvas.height=592;
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.strokeStyle='#bdc7cb';ctx.lineWidth=4;ctx.strokeRect(2,2,canvas.width-4,canvas.height-4);
      const n=qr.getModuleCount(),side=Math.floor(550/(n+8)),x=Math.floor((592-n*side)/2);
      ctx.fillStyle='#000';
      for(let j=0;j<n;j++)for(let k=0;k<n;k++)if(qr.isDark(j,k))ctx.fillRect(x+k*side,x+j*side,side,side);
      const lines=['CM NESTING',row.code,dims(row),row.mat.kind+' · '+fmt(row.mat.thickness,3)+' mm',row.mat.name,row.location];
      for(const [i,t] of lines.entries()){
        ctx.fillStyle=i<2?'#076253':'#1c2732';
        ctx.font=(i===1?'bold 76':i===2?'bold 58':i===0?'bold 40':'47')+'px DM, sans-serif';
        ctx.fillText(t,590,[78,182,278,365,442,522][i],865);
      }
      const doc=await PDFLib.PDFDocument.create(),mm=72/25.4,page=doc.addPage([210*mm,297*mm]);
      page.drawImage(await doc.embedPng(canvas.toDataURL()),{x:10*mm,y:247*mm,width:94*mm,height:37*mm});
      await download('CM-'+row.code+'.pdf',await doc.save(),'application/pdf');
    }catch(e){problem(e);}
  }
  function proposals(){
    if(!result?.sheets?.length)return [];
    decodePlan(encodePlan(),parts,cfg);
    const occurrences=new Map(),pid=owner();
    return result.sheets.map((list,i)=>{
      const stock=sheetInfo(i),num=occurrences.get(stock.id)||0;
      occurrences.set(stock.id,num+1);
      const key=JSON.stringify([pid,stock.id,num]);
      const rect=G.remnant({stock,all:list.concat(zoneShapes(stock))},cfg.margin,cfg.gap);
      const w=Math.floor(rect.w),h=Math.floor(rect.h);
      const mat=materialData(materialFor(stock));
      return {i,stock,key,w,h,mat,rect};
    });
  }
  function book(db){
    let sheets;
    try{sheets=proposals();}catch(e){return problem(e);}
    const pid=owner();
    const available=sheets.filter(r=>!db.used.includes(r.key));
    if(!available.length)return problem(Error(booked));
    dialog('Zuschnitt buchen','<div id="offcutBooking"><p>Nur tatsächlich zugeschnittene Platten markieren. Reservierte Reste auf diesen Platten werden ausgebucht. Projektvorlagen bleiben unverändert.</p>'+
      '<p class="muted">Je Platte wird das größte freie Rechteck vorgeschlagen. Maße am Reststück prüfen und bei Bedarf verkleinern.</p>'+
      available.map(({i,stock,w,h,rect,mat})=>{
        const invalid=linked(stock)&&!owns(lookup(db,stock),stock,pid);
        return '<article><label class="ocCheck"><input id="ocCut'+i+'" type="checkbox" '+(invalid?'disabled':'')+'><b>Platte '+(i+1)+'</b><span translate="no">'+esc(stock.location)+' · '+dims(stock)+'</span></label>'+
          (invalid?'<p class="caution">Keine gültige Reservierung.</p>':w&&h?
            '<div id="ocExtra'+i+'" hidden><label class="ocCheck"><input type="checkbox" id="ocKeep'+i+'"><span>Reststück übernehmen</span><b translate="no">'+dims({w,h})+'</b></label>'+
            '<small translate="no">'+esc(matLabel(mat))+' · X '+fmt(rect.x,3)+' / Y '+fmt(rect.y,3)+' mm</small>'+
            '<div id="ocInputs'+i+'" class="ocInputs" hidden>'+field('ocW'+i,'Breite in mm',w)+field('ocH'+i,'Höhe in mm',h)+field('ocL'+i,'Lagerort','','text')+
            field('ocV'+i,'Restwert in €',estimate(w,h,mat))+'</div></div>':'<small>Kein verwendbares Reststück.</small>')+'</article>';
      }).join('')+
      flag('ocConfirm','Zuschnitt bestätigt',false)+'<p id="ocError" role="alert"></p></div>',
      [['Zurück',open],['Buchen',null,'primary']]);
    const submit=$('modalButtons').querySelector('.primary');
    function refresh(){
      let ready=false;
      for(const {i} of available){
        const checked=$('ocCut'+i).checked;
        if(checked)ready=true;
        if($('ocExtra'+i)){
          $('ocExtra'+i).hidden=!checked;
          $('ocInputs'+i).hidden=!$('ocKeep'+i).checked;
        }
      }
      submit.disabled=!ready||!$('ocConfirm').checked;
    }
    for(const {i,mat} of available)if($('ocInputs'+i)){
      for(const prefix of ['ocW','ocH'])$(prefix+i).oninput=()=>$('ocV'+i).value=estimate(readNum('ocW'+i),readNum('ocH'+i),mat);
    }
    $('offcutBooking').onchange=e=>{if(e.target.id!=='ocConfirm')$('ocConfirm').checked=false;refresh();};
    refresh();
    submit.onclick=()=>{
      if(!$('ocConfirm').checked)return;
      const picked=available.filter(({i})=>$('ocCut'+i).checked&&!$('ocCut'+i).disabled),rests=[];
      if(!picked.length)return;
      for(const r of picked){
        const {i,mat}=r;
        if(!$('ocKeep'+i)?.checked)continue;
        const w=readNum('ocW'+i),h=readNum('ocH'+i),value=readNum('ocV'+i),location=$('ocL'+i).value.trim();
        if(!(w>=1&&w<=r.w&&h>=1&&h<=r.h&&value>=0&&value<=1e9))
          return $('ocError').textContent='Maße und Restwert prüfen. Die vorgeschlagene Größe darf nicht überschritten werden.';
        rests.push({mat,w,h,location,value});
      }
      access(next=>{
        for(const {stock,key} of picked){
          if(next.used.includes(key))throw Error(booked);
          if(linked(stock)){
            const row=lookup(next,stock);
            if(!owns(row,stock,pid))throw Error(conflict);
            next.items.splice(next.items.indexOf(row),1);
          }
          next.used.push(key);
        }
        for(const row of rests)nextRow(next,row);
      },next=>{manager(next);toast('Zuschnitt gebucht.');});
    };
  }
  function manager(db){
    const pid=owner(),rows=db.items.slice().sort((a,b)=>Number(b.owner===pid)-Number(a.owner===pid)||b.code.localeCompare(a.code));
    const links=work.stocks.filter(linked);
    const stale=links.filter(s=>!owns(lookup(db,s),s,pid));
    const offered=rows.filter(r=>!r.owner);
    const summary='<div class="ocSummary"><span>Verfügbar <b>'+offered.length+'</b></span><span>Restwert <b>'+money(offered.reduce((sum,r)=>sum+r.value,0))+'</b></span>'+
      '<span>Reserviert <b>'+(rows.length-offered.length)+'</b></span></div>';
    const warnings=stale.map((s,i)=>'<div class="ocRow"><span>'+esc(s.offcut)+' · Bereits gebucht oder nicht mehr reserviert.</span><button data-unlink="'+i+'">Verweis entfernen</button></div>').join('');
    dialog('Reststückverwaltung','<div id="offcutManager">'+summary+
      '<div class="ocTools"><input id="ocSearch" type="search" aria-label="Reststück suchen" placeholder="Nummer, Material oder Lagerort"><button id="ocRefresh">Aktualisieren</button>'+
      '<button id="ocNew" class="on">'+icon('add')+'Neu</button></div>'+
      flag('ocPrefer','Reservierte Reste bevorzugen',preferred())+
      warnings+'<div id="ocList"></div><p class="muted">Lokaler Bestand für alle Projekte. Reservierungen bleiben beim Schließen und Ausschalten erhalten.</p></div>',
      [['Zurück',stockDialog],['Fertig'],...(result?.sheets?.length?[['Zuschnitt buchen',()=>book(db),'primary']]:[])]);
    $('ocNew').onclick=()=>editor();
    $('ocRefresh').onclick=open;
    $('ocPrefer').onchange=e=>localWrite('offcutsFirst',e.target.checked);
    $('offcutManager').querySelectorAll('[data-unlink]').forEach(b=>b.onclick=()=>removeLocal(stale[+b.dataset.unlink]));
    function draw(){
      const q=$('ocSearch').value.toLocaleLowerCase().trim();
      const list=$('ocList');
      list.innerHTML=rows.map((r,i)=>{
        const title=matLabel(r.mat);
        if(q&&![r.code,title,r.location,r.title||'',dims(r)].join(' ').toLocaleLowerCase().includes(q))return '';
        const own=r.owner===pid,attached=links.some(s=>s.id===r.id&&owns(r,s,pid));
        const active=parts.some(p=>p.on&&same(materialFor(p),r.mat));
        const status=r.owner?own?'Dieses Projekt':'Reserviert':active?'Passendes Material':'Verfügbar';
        return '<article class="ocRow" data-oc="'+i+'"><div class="ocInfo"><strong translate="no">'+r.code+' · '+dims(r)+'</strong><span translate="no">'+esc(title)+'</span>'+
          '<small translate="no">'+esc(r.location||'–')+' · '+money(r.value)+'</small></div><div class="ocState"><b class="'+(r.owner&&!own?'ocOther':'')+'">'+status+'</b>'+
          (r.owner?'<small translate="no">'+esc(r.title)+'</small>':'')+'</div><div class="ocActions">'+
          (!r.owner?'<button data-oc-edit class="icon" title="Bearbeiten" aria-label="Bearbeiten">'+icon('edit')+'</button>':'')+
          '<button data-oc-qr title="QR-Etikett" aria-label="QR-Etikett">'+icon('tag')+'QR</button>'+
          (!r.owner||own&&!attached?'<button data-oc-reserve class="on">'+(own?'Übernehmen':'Reservieren')+'</button>':'')+
          (r.owner?'<button data-oc-release>'+(own?'Freigeben':'Reservierung aufheben')+'</button>':'')+'</div></article>';
      }).join('')||'<p class="muted">'+(rows.length?'Keine Treffer.':'Noch keine Reststücke. Über „Neu“ erfassen oder nach dem Zuschnitt übernehmen.')+'</p>';
      for(const row of list.querySelectorAll('[data-oc]')){
        const r=rows[+row.dataset.oc];
        for(const [key,fn] of Object.entries({edit:editor,qr:label,reserve,release}))row.querySelector('[data-oc-'+key+']')?.addEventListener('click',()=>fn(r));
      }
    }
    $('ocSearch').oninput=draw;draw();
  }
  let verified=false;
  function guard(resume){
    if(verified||!work.stocks.some(linked))return false;
    if(!enabled()){
      dialog('Reststückverwaltung','Das Projekt enthält reservierte Reststücke. Zur Prüfung unter Einstellungen die Reststückverwaltung einschalten oder im Lager die Verweise entfernen.',[['Schließen'],['Lager',stockDialog]]);
      return true;
    }
    access(null,db=>{
      const id=owner();
      if(work.stocks.some(s=>linked(s)&&!owns(lookup(db,s),s,id)))return manager(db);
      verified=true;
      try{resume();}finally{verified=false;}
    });
    return true;
  }
  return {open,guard,enabled,preferred,detach,removeLocal};
})();
