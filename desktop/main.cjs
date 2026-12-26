'use strict';
const {app,screen,BrowserWindow,dialog,ipcMain,Menu,session,shell}=require('electron');
const path=require('node:path'),fs=require('node:fs/promises');
const {randomUUID}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const page=path.join(__dirname,'cm-nesting.html');
const allowed=new Set(['cmnest','xlsx','pdf','csv','svg','dxf','zip']);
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
const updates=require('./updates-ui.cjs')({app,dialog,windows});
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
  wc.on('will-prevent-unload',e=>{
    if(dialog.showMessageBoxSync(w,{type:'question',title:'CM Nesting',message:'Ungespeicherte Projekte schließen?',buttons:['Zurück','Verwerfen und schließen'],defaultId:0,cancelId:0})===1)e.preventDefault();
  });
  w.on('close',()=>{const r=w.getNormalBounds();fs.writeFile(posFile,JSON.stringify({...r,maximized:w.isMaximized()})).catch(()=>{});});
  w.on('closed',()=>windows.delete(w));
  w.loadFile(page).catch(err=>dialog.showErrorBox('Start fehlgeschlagen',err.message));
}
app.whenReady().then(async()=>{
  await updates.init();
  const ses=session.defaultSession;
  ses.setPermissionRequestHandler((wc,p,cb)=>cb(false));
  ses.setPermissionCheckHandler(()=>false);
  ses.on('will-download',e=>e.preventDefault());
  const action=(label,id,accelerator)=>({label,accelerator,click:(_,w)=>w?.webContents.send('action',id)});
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:'&Datei',submenu:[action('Neuer Projektreiter','addProject','Ctrl+N'),action('Projekt öffnen','load','Ctrl+O'),action('CAD importieren','import','Ctrl+I'),action('Speichern','save','Ctrl+S'),action('Exportieren','export','Ctrl+E'),{type:'separator'},{label:'Neues Fenster',accelerator:'Ctrl+Shift+N',click:(_,w)=>createWindow(w)},{label:'Fenster schließen',role:'close'}]},
    {label:'&Ansicht',submenu:[{label:'Vergrößern',role:'zoomIn'},{label:'Verkleinern',role:'zoomOut'},{label:'Originalgröße',role:'resetZoom'},{label:'Vollbild',role:'togglefullscreen',accelerator:'F11'},action('Layout','layouts')]},
    {label:'&Hilfe',submenu:[action('Anleitung und Beispiele','help','F1'),
      action('Über CM Nesting','about'),action('Changelog','changelog'),{type:'separator'},
      {label:'Nach Updates suchen',click:(_,w)=>updates.check(w,true)},
      {label:'Beim Start nach Updates suchen',type:'checkbox',checked:updates.state().automatic,click:async item=>{
        try{await updates.setAuto(item.checked);}
        catch{item.checked=updates.state().automatic;dialog.showErrorBox('CM Nesting','Die Updateeinstellung konnte nicht gespeichert werden.');}
      }}]}
  ]));
  posFile=path.join(app.getPath('userData'),'window.json');
  let initial=null;
  try{const r=JSON.parse(await fs.readFile(posFile,'utf8'));if(['x','y','width','height'].every(k=>Number.isSafeInteger(r[k])))initial=r;}catch{}
  createWindow(null,initial);
});
app.on('window-all-closed',()=>app.quit());
