'use strict';
const {app,screen,BrowserWindow,dialog,ipcMain,Menu,session,shell}=require('electron');
const path=require('node:path'),fs=require('node:fs/promises');
const {randomUUID}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const language=require('./language.cjs'),{t}=language;
const systemStats=require('./system.cjs')(app);
const page=path.join(__dirname,'cm-nesting.html');
const allowed=new Set(['cmnest','cmteile','xlsx','pdf','csv','svg','dxf','zip']);
const windows=new Set();
let posFile;
const pendingFiles=[];
function fileArgument(argv){
  // Only fully qualified CM Nesting documents can be opened from Explorer.
  return argv.slice(1).find(p=>typeof p==='string'&&path.isAbsolute(p)&&path.extname(p).toLowerCase()==='.cmnest');
}
app.setName('CM Nesting');
app.setAppUserModelId('CM.Nesting.Desktop');
if(process.platform==='win32'&&app.isPackaged){
  if(!app.requestSingleInstanceLock()){app.quit();return;}
  app.on('second-instance',(_,argv)=>{
    const file=fileArgument(argv);
    if(file){
      if(!posFile)pendingFiles.push(file);
      else createWindow(null,null,file);
      return;
    }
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
    if(typeof enabled!=='boolean')throw Error(t('badSound'));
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
  if(!url)throw Error(t('badLink'));
  await shell.openExternal(url);
});
function sender(event){
  const w=BrowserWindow.fromWebContents(event.sender);
  if(!w||!windows.has(w)||event.senderFrame!==event.sender.mainFrame||event.senderFrame.url!==pathToFileURL(page).href)throw Error(t('badSource'));
  return w;
}
require('./revision.cjs')({app,dialog,ipcMain,sender});
// Synchronous only to read a two-letter in-memory preference before first paint.
ipcMain.on('get-language',e=>{
  try{sender(e);e.returnValue=language.get();}catch{e.returnValue='de';}
});
ipcMain.handle('set-language',async(e,value)=>{
  sender(e);
  const code=await language.save(app,value);
  makeMenu();
  for(const w of windows)if(!w.isDestroyed())w.webContents.send('language',code);
  return code;
});
ipcMain.handle('system-stats',e=>{sender(e);return systemStats();});
ipcMain.handle('save-manual',async(e,name)=>{
  const w=sender(e);
  if(typeof name!=='string'||path.basename(name)!==name||path.extname(name).toLowerCase()!=='.pdf')
    throw Error(t('badSave'));
  const pdf=await w.webContents.printToPDF({printBackground:true,preferCSSPageSize:true,pageSize:'A4'});
  if(w.isDestroyed())return false;
  return !!await saveSelected(w,name,pdf);
});
ipcMain.handle('save',async(e,name,data)=>!!await saveSelected(sender(e),name,data));
async function saveSelected(w,name,data,folder){
  const ext=path.extname(name).slice(1).toLowerCase();
  if(!allowed.has(ext)||name!==path.basename(name)||!(data instanceof Uint8Array)||data.length>512*1024*1024)throw Error(t('badSave'));
  const result=await dialog.showSaveDialog(w,{title:t('saveAs'),defaultPath:folder?path.join(folder,name):name,filters:[{name:ext.toUpperCase(),extensions:[ext]}]});
  if(result.canceled||!result.filePath)return false;
  const target=result.filePath;
  if(path.extname(target).toLowerCase()!=='.'+ext)throw Error(t('extension',ext));
  const temp=path.join(path.dirname(target),'.cmnest-'+randomUUID()+'.tmp');
  try{await fs.writeFile(temp,data,{flag:'wx',flush:true});await fs.rename(temp,target);}
  finally{await fs.unlink(temp).catch(()=>{});}
  return target;
}
/* Only paths chosen in a native dialog can enter the recent-project list.
   Renderers get opaque keys. Removing a key never deletes a project. */
let recent=[],recentWrites=Promise.resolve();
const recentFile=()=>path.join(app.getPath('userData'),'recent-projects.json');
function commitRecent(){
  const data=JSON.stringify(recent);
  recentWrites=recentWrites.then(async()=>{
    const file=recentFile(),tmp=file+'.'+randomUUID()+'.tmp';
    try{await fs.writeFile(tmp,data,{mode:0o600,flag:'wx'});await fs.rename(tmp,file);}
    finally{await fs.unlink(tmp).catch(()=>{});}
  }).catch(()=>{});
  return recentWrites;
}
function rememberPath(file){
  const found=recent.find(r=>r.file===file);
  const record=found||{key:randomUUID(),file};
  recent=[record,...recent.filter(r=>r!==found)].slice(0,12);
  return record.key;
}
// Only a native folder picker may set the suggested save directory.
// A project never contains local paths and every save still uses the save dialog.
function folderPreference(id){
  if(typeof id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))throw Error(t('badProject'));
  return path.join(app.getPath('userData'),'cm-folders',id+'.txt');
}
ipcMain.handle('project-folder',async(e,id)=>{
  const w=sender(e),file=folderPreference(id);
  const picked=await dialog.showOpenDialog(w,{properties:['openDirectory','createDirectory']});
  if(picked.canceled||!picked.filePaths?.length)return null;
  const dir=picked.filePaths[0];
  if(!path.isAbsolute(dir)||!(await fs.stat(dir)).isDirectory())throw Error(t('badProject'));
  await fs.mkdir(path.dirname(file),{recursive:true});
  const tmp=file+'.'+randomUUID();
  try{await fs.writeFile(tmp,dir,{mode:0o600,flag:'wx'});await fs.rename(tmp,file);}
  finally{await fs.unlink(tmp).catch(()=>{});}
  return dir;
});
ipcMain.handle('project-save',async(e,name,bytes,id)=>{
  if(typeof name!=='string'||!name.toLowerCase().endsWith('.cmnest'))throw Error(t('badProject'));
  const w=sender(e);
  let dir;
  if(id!=null){
    const pref=folderPreference(id);
    try{const candidate=await fs.readFile(pref,'utf8');if(path.isAbsolute(candidate)&&(await fs.stat(candidate)).isDirectory())dir=candidate;}catch{}
  }
  const file=await saveSelected(w,name,bytes,dir);
  if(!file)return null;
  const key=rememberPath(file);await commitRecent();return {key,name:path.basename(file)};
});
ipcMain.handle('project-open',async(e,key)=>{
  const w=sender(e);
  let file;
  if(key==null){
    const r=await dialog.showOpenDialog(w,{title:t('open'),properties:['openFile'],filters:[{name:'CM Nesting',extensions:['cmnest']}]});
    if(r.canceled||!r.filePaths?.length)return null;
    file=r.filePaths[0];
  }else file=recent.find(r=>r.key===key)?.file;
  if(!file||!path.isAbsolute(file)||path.extname(file).toLowerCase()!=='.cmnest')throw Error(t('chooseAgain'));
  const h=await fs.open(file,'r');
  let data;
  try{
    const stat=await h.stat();
    if(!stat.isFile()||stat.size>145000000)throw Error(t('badSize'));
    data=await h.readFile();
  }finally{await h.close();}
  if(data.length>145000000)throw Error(t('tooLarge'));
  const token=rememberPath(file);await commitRecent();
  return {key:token,name:path.basename(file),data};
});
ipcMain.handle('project-forget',async(e,key)=>{
  sender(e);recent=recent.filter(r=>r.key!==key);await commitRecent();
});

/* Only the native file chooser supplies the CAM executable. The renderer
   may supply a single DXF document, never a command or arguments. */
let lastCam;
ipcMain.handle('open-estlcam',async(e,name,text)=>{
  const w=sender(e);
  if(typeof name!=='string'||path.basename(name)!==name||path.extname(name).toLowerCase()!=='.dxf'||
     typeof text!=='string'||text.length>256*1024*1024||text.includes('\0')||
     !/^\s*0\s+SECTION\s/i.test(text)||!/\s0\s+EOF\s*$/i.test(text))
    return {ok:false,error:t('oneDrawing')};
  try{
    const cam=await dialog.showOpenDialog(w,{title:t('chooseCam'),buttonLabel:t('useCam'),
      defaultPath:lastCam||process.env.ProgramFiles,properties:['openFile'],filters:[{name:'Estlcam',extensions:['exe']}]});
    if(cam.canceled||!cam.filePaths?.length)return {ok:false,canceled:true};
    const exe=cam.filePaths[0],base=path.basename(exe);
    const match=/^estlcam[ ._0-9()-]*(?:cam|x64|x86|64bit|32bit|v[0-9]+)?[ ._0-9()-]*\.exe$/i.test(base)||
      /^cam\.exe$/i.test(base)&&/^estlcam/i.test(path.basename(path.dirname(exe)));
    if(!match||!path.isAbsolute(exe)||!(await fs.stat(exe)).isFile())
      return {ok:false,error:t('wrongCam')};
    lastCam=exe;
    const target=await saveSelected(w,name,Buffer.from(text,'utf8'));
    if(!target)return {ok:false,canceled:true};
    if(w.isDestroyed())return {ok:false,canceled:true};
    await new Promise((resolve,reject)=>{
      const child=require('node:child_process').spawn(exe,[target],{cwd:path.dirname(exe),shell:false,detached:true,stdio:'ignore'});
      child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});
    });
    return {ok:true};
  }catch{return {ok:false,error:t('camFailed')};}
});
ipcMain.handle('new-window',e=>{createWindow(sender(e));return true;});
function createWindow(other=null,initial=null,documentFile=null){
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
  wc.on('did-finish-load',()=>{
    wc.send('sounds',sounds);
    if(documentFile){
      const token=rememberPath(documentFile);
      documentFile=null;
      wc.send('open-document',token);
    }
  });
  wc.on('render-process-gone',()=>notices.get(w)?.settle());
  // beforeunload has already kept the original document alive. Only the
  // second attempt, made after explicit consent, may ignore that veto.
  let confirmed=false;
  wc.on('will-prevent-unload',e=>{
    if(confirmed){confirmed=false;e.preventDefault();return;}
    if(notices.has(w))return;
    ask(w,{kind:'discard',message:t('unsaved'),buttons:[t('back'),t('discard')],cancelId:0})
      .then(({response})=>{
        if(response!==1||!windows.has(w)||w.isDestroyed())return;
        confirmed=true;w.close();
      });
  });
  w.on('close',()=>{const r=w.getNormalBounds();fs.writeFile(posFile,JSON.stringify({...r,maximized:w.isMaximized()})).catch(()=>{});});
  w.on('closed',()=>{windows.delete(w);notices.get(w)?.settle();});
  w.loadFile(page).catch(err=>dialog.showErrorBox(t('startFailed'),err.message));
}
app.whenReady().then(async()=>{
  await language.load(app);
  await updates.init();
  try{
    const rows=JSON.parse(await fs.readFile(recentFile(),'utf8'));
    if(Array.isArray(rows))recent=rows.filter(r=>typeof r?.key==='string'&&typeof r.file==='string'&&path.isAbsolute(r.file)&&path.extname(r.file).toLowerCase()==='.cmnest').slice(0,12);
  }catch{}
  try{await fs.access(muteFile());sounds=false;}catch{}
  const ses=session.defaultSession;
  ses.setPermissionRequestHandler((wc,p,cb)=>cb(false));
  ses.setPermissionCheckHandler(()=>false);
  ses.on('will-download',e=>e.preventDefault());
  makeMenu();
  posFile=path.join(app.getPath('userData'),'window.json');
  let initial=null;
  try{const r=JSON.parse(await fs.readFile(posFile,'utf8'));if(['x','y','width','height'].every(k=>Number.isSafeInteger(r[k])))initial=r;}catch{}
  createWindow(null,initial,fileArgument(process.argv));
  for(const file of pendingFiles.splice(0))createWindow(null,null,file);
});
app.on('window-all-closed',()=>app.quit());

function makeMenu(){
  const action=(label,id,accelerator)=>({label,accelerator,click:(_,w)=>{
    if(id==='help'||!notices.has(w))w?.webContents.send('action',id);
  }});
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:t('file'),submenu:[action(t('home'),'homeButton'),action(t('newTab'),'addProject','Ctrl+N'),action(t('open'),'load','Ctrl+O'),action(t('importCad'),'import','Ctrl+I'),action(t('save'),'save','Ctrl+S'),action(t('export'),'export','Ctrl+E'),{type:'separator'},{label:t('newWindow'),accelerator:'Ctrl+Shift+N',click:(_,w)=>createWindow(w)},{label:t('closeWindow'),role:'close'}]},
    {label:t('view'),submenu:[{label:t('zoomIn'),role:'zoomIn'},{label:t('zoomOut'),role:'zoomOut'},{label:t('zoomReset'),role:'resetZoom'},{label:t('full'),role:'togglefullscreen',accelerator:'F11'},action(t('layout'),'layouts'),action(t('preferences'),'preferences'),
      {type:'separator'},{id:'sounds',label:t('tones'),type:'checkbox',checked:sounds,click:async(item,w)=>{
        try{await setSounds(item.checked);}
        catch{item.checked=sounds;await ask(w,{kind:'error',message:t('soundFailure'),buttons:[t('close')]});}
      }}]},
    {label:t('help'),submenu:[action(t('search'),'help','F1'),action(t('handbook'),'handbook'),
      action(t('about'),'about'),action(t('changes'),'changelog'),{type:'separator'},
      {label:t('updates'),click:(_,w)=>updates.check(w,true)},
      {label:t('auto'),type:'checkbox',checked:updates.state().automatic,click:async(item,w)=>{
        try{await updates.setAuto(item.checked);}
        catch{item.checked=updates.state().automatic;await ask(w,{kind:'error',message:t('updateFailure'),buttons:[t('close')]});}
      }}]}
  ]));
}
