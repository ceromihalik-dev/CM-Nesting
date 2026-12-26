'use strict';
const {app,screen,BrowserWindow,dialog,ipcMain,Menu,session,shell}=require('electron');
const path=require('node:path'),fs=require('node:fs/promises');
const {randomUUID}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const page=path.join(__dirname,'cm-nesting.html');
const allowed=new Set(['cmnest','cmteile','xlsx','pdf','csv','svg','dxf','zip']);
const windows=new Set();
let posFile;
app.setName('CM Nesting');
app.setAppUserModelId('CM.Nesting.Desktop');
if(process.platform==='win32'&&app.isPackaged){
  if(!app.requestSingleInstanceLock()){app.quit();return;}
  app.on('second-instance',()=>{
    const w=BrowserWindow.getAllWindows()[0];
    if(w){if(w.isMinimized())w.restore();w.focus();}
  });
}
// The main process alone decides which actions a dialog can offer. Replies
// belong to a single window and request. Closing the owner always cancels.
const notices=new Map();
let sounds=true,soundWrites=Promise.resolve();
const muteFile=()=>path.join(app.getPath('userData'),'notification-sounds-disabled');
function ask(w,options){
  const cancel=options.cancelId??0;
  if(!w||!windows.has(w)||w.isDestroyed()||w.webContents.isLoading?.()||notices.has(w))return Promise.resolve({response:cancel});
  return new Promise(resolve=>{
    const token=randomUUID();
    const settle=(response=cancel)=>{
      notices.delete(w);
      resolve({response});
    };
    notices.set(w,{token,settle,count:options.buttons.length});
    try{
      w.webContents.send('desktop-notice',token,options);
    }catch{settle();return;}
    if(sounds)try{shell.beep();}catch{}
  });
}
ipcMain.handle('notice-result',(e,key,index)=>{
  const w=sender(e),request=notices.get(w);
  if(!request||request.token!==key)return;
  request.settle(Number.isInteger(index)&&index>=0&&index<request.count?index:undefined);
});
function setSounds(enabled){
  // Serialize changes from the menu and from all project windows.
  const write=soundWrites.then(async()=>{
    if(typeof enabled!=='boolean')throw Error('Ungültige Toneinstellung.');
    if(enabled)await fs.rm(muteFile(),{force:true});
    else await fs.writeFile(muteFile(),'off\n',{mode:0o600});
    sounds=enabled;
    const item=Menu.getApplicationMenu()?.getMenuItemById('sounds');
    if(item)item.checked=sounds;
    for(const w of windows)if(!w.isDestroyed())w.webContents.send('sounds',sounds);
    return sounds;
  });
  soundWrites=write.catch(()=>{});
  return write;
}
ipcMain.handle('set-sounds',(e,value)=>{sender(e);return setSounds(value);});
const updates=require('./updates-ui.cjs')({app,dialog:{showMessageBox:ask},windows});
ipcMain.handle('check-updates',async e=>{const w=sender(e);await updates.check(w,true);});
// Only named destinations from the local application package may leave the app.
const {author,homepage,funding}=require('./package.json');
const infoLinks=new Map([['profile',author.url],['project',homepage],['donate',funding.url]]);
ipcMain.handle('open-info-link',async(event,key)=>{
  sender(event);
  const url=infoLinks.get(key);
  if(!url)throw Error('Unbekannter Link.');
  await shell.openExternal(url);
});
function sender(event){
  const w=BrowserWindow.fromWebContents(event.sender);
  if(!w||!windows.has(w)||event.senderFrame!==event.sender.mainFrame||event.senderFrame.url!==pathToFileURL(page).href)throw Error('Ungültige Quelle.');
  return w;
}
ipcMain.handle('save',async(e,name,data)=>{
  const w=sender(e),ext=path.extname(name).slice(1).toLowerCase();
  if(!allowed.has(ext)||name!==path.basename(name)||!(data instanceof Uint8Array)||data.length>512*1024*1024)throw Error('Datei kann nicht gespeichert werden.');
  const result=await dialog.showSaveDialog(w,{title:'Speichern unter',defaultPath:name,filters:[{name:ext.toUpperCase(),extensions:[ext]}]});
  if(result.canceled||!result.filePath)return false;
  const target=result.filePath;
  if(path.extname(target).toLowerCase()!=='.'+ext)throw Error('Die Dateiendung muss .'+ext+' sein.');
  const temp=path.join(path.dirname(target),'.cmnest-'+randomUUID()+'.tmp');
  try{await fs.writeFile(temp,data,{flag:'wx',flush:true});await fs.rename(temp,target);}
  finally{await fs.unlink(temp).catch(()=>{});}
  return true;
});
ipcMain.handle('new-window',e=>{createWindow(sender(e));return true;});
function createWindow(other=null,initial=null){
  if(updates.blockNew())return;
  let displays=screen.getAllDisplays(),b;
  if(other){
    const index=displays.findIndex(d=>d.id===screen.getDisplayMatching(other.getBounds()).id);
    b=displays[(index+1)%displays.length].workArea;
  }else b=(initial?screen.getDisplayMatching(initial):screen.getPrimaryDisplay()).workArea;
  const width=Math.min(b.width,Math.max(990,initial?.width||1480)),height=Math.min(b.height,Math.max(630,initial?.height||940));
  const x=Math.round(Math.max(b.x,Math.min(initial?.x??b.x+(b.width-width)/2,b.x+b.width-width)));
  const y=Math.round(Math.max(b.y,Math.min(initial?.y??b.y+(b.height-height)/2,b.y+b.height-height)));
  const w=new BrowserWindow({title:'CM Nesting',show:false,backgroundColor:'#181b20',width,height,x,y,
   minWidth:Math.min(b.width,980),minHeight:Math.min(b.height,620),icon:path.join(__dirname,'nest.ico'),autoHideMenuBar:true,
   webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,webviewTag:false,spellcheck:false}});
  windows.add(w);
  w.once('ready-to-show',()=>{if(initial?.maximized)w.maximize();w.show();if(!other)updates.startup(w);});
  const wc=w.webContents;
  wc.setWindowOpenHandler(()=>({action:'deny'}));
  wc.on('will-navigate',e=>e.preventDefault());
  wc.on('did-finish-load',()=>wc.send('sounds',sounds));
  wc.on('render-process-gone',()=>notices.get(w)?.settle());
  // beforeunload has already kept the original document alive. Only the
  // second attempt, made after explicit consent, may ignore that veto.
  let confirmed=false;
  wc.on('will-prevent-unload',e=>{
    if(confirmed){confirmed=false;e.preventDefault();return;}
    if(notices.has(w))return;
    ask(w,{kind:'discard',message:'Ungespeicherte Änderungen',buttons:['Zurück','Verwerfen und schließen'],cancelId:0})
      .then(({response})=>{
        if(response!==1||!windows.has(w)||w.isDestroyed())return;
        confirmed=true;w.close();
      });
  });
  w.on('close',()=>{const r=w.getNormalBounds();fs.writeFile(posFile,JSON.stringify({...r,maximized:w.isMaximized()})).catch(()=>{});});
  w.on('closed',()=>{windows.delete(w);notices.get(w)?.settle();});
  w.loadFile(page).catch(err=>dialog.showErrorBox('Start fehlgeschlagen',err.message));
}
app.whenReady().then(async()=>{
  await updates.init();
  try{await fs.access(muteFile());sounds=false;}catch{}
  const ses=session.defaultSession;
  ses.setPermissionRequestHandler((wc,p,cb)=>cb(false));
  ses.setPermissionCheckHandler(()=>false);
  ses.on('will-download',e=>e.preventDefault());
  const action=(label,id,accelerator)=>({label,accelerator,click:(_,w)=>{
    if(!notices.has(w))w?.webContents.send('action',id);
  }});
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:'&Datei',submenu:[action('Neuer Projektreiter','addProject','Ctrl+N'),action('Projekt öffnen','load','Ctrl+O'),action('CAD importieren','import','Ctrl+I'),action('Speichern','save','Ctrl+S'),action('Exportieren','export','Ctrl+E'),{type:'separator'},{label:'Neues Fenster',accelerator:'Ctrl+Shift+N',click:(_,w)=>createWindow(w)},{label:'Fenster schließen',role:'close'}]},
    {label:'&Ansicht',submenu:[{label:'Vergrößern',role:'zoomIn'},{label:'Verkleinern',role:'zoomOut'},{label:'Originalgröße',role:'resetZoom'},{label:'Vollbild',role:'togglefullscreen',accelerator:'F11'},action('Layout','layouts'),
      {type:'separator'},{id:'sounds',label:'Benachrichtigungstöne',type:'checkbox',checked:sounds,click:async(item,w)=>{
        try{await setSounds(item.checked);}
        catch{item.checked=sounds;await ask(w,{kind:'error',message:'Toneinstellung konnte nicht gespeichert werden.',buttons:['Schließen']});}
      }}]},
    {label:'&Hilfe',submenu:[action('Anleitung und Beispiele','help','F1'),
      action('Über CM Nesting','about'),action('Changelog','changelog'),{type:'separator'},
      {label:'Nach Updates suchen',click:(_,w)=>updates.check(w,true)},
      {label:'Beim Start nach Updates suchen',type:'checkbox',checked:updates.state().automatic,click:async(item,w)=>{
        try{await updates.setAuto(item.checked);}
        catch{item.checked=updates.state().automatic;await ask(w,{kind:'error',message:'Updateeinstellung konnte nicht gespeichert werden.',buttons:['Schließen']});}
      }}]}
  ]));
  posFile=path.join(app.getPath('userData'),'window.json');
  let initial=null;
  try{const r=JSON.parse(await fs.readFile(posFile,'utf8'));if(['x','y','width','height'].every(k=>Number.isSafeInteger(r[k])))initial=r;}catch{}
  createWindow(null,initial);
});
app.on('window-all-closed',()=>app.quit());
