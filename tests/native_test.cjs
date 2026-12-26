/* Offline integration test for the actual desktop scripts. The Electron main
 * process and preload run against small EventEmitter doubles, with real Node
 * file operations confined to one temporary directory. No graphical shell.
 */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const os=require('node:os');
const fs=require('node:fs/promises');
const {EventEmitter}=require('node:events');
const Module=require('node:module');
const {pathToFileURL}=require('node:url');
const desktop=path.resolve(__dirname,'../desktop');
const page=path.join(desktop,'cm-nesting.html');
const event=()=>({preventDefault(){this.prevented=true;},prevented:false});
const displays=[
  {id:1,workArea:{x:0,y:0,width:1280,height:720}},
  {id:2,workArea:{x:1280,y:0,width:1920,height:1080}}
];

async function test(temp){
  const handlers=new Map(),windows=[],calls=[],failures=[];
  const point=path.join(temp,'window.json');
  await fs.writeFile(point,JSON.stringify({x:-5000,y:-4,width:3200,height:1550,maximized:true}));
  let ready,identity,api,menu,canceled=true,target,choice=0,quit=false,renderer;
  const ipcRenderer=new EventEmitter();
  ipcRenderer.invoke=async(key,...args)=>handlers.get(key)({sender:renderer,senderFrame:renderer.mainFrame},...args);
  const ipcMain={handle(key,fn){assert(!handlers.has(key));handlers.set(key,fn);}};
  const contextBridge={exposeInMainWorld(key,obj){assert.equal(key,'desktopAPI');api=obj;}};
  class BrowserWindow extends EventEmitter{
    static fromWebContents(wc){return windows.find(w=>w.webContents===wc);}
    constructor(opts){
      super();windows.push(this);this.opts=opts;this.shown=false;this.maximized=false;
      this.webContents=Object.assign(new EventEmitter(),{
        mainFrame:{url:pathToFileURL(page).href},
        setWindowOpenHandler(fn){this.open=fn;},
        send(name,...args){ipcRenderer.emit(name,{},...args);}
      });
    }
    getBounds(){return this.getNormalBounds();}
    getNormalBounds(){const {x,y,width,height}=this.opts;return {x,y,width,height};}
    maximize(){this.maximized=true;}
    isMaximized(){return this.maximized;}
    show(){this.shown=true;}
    async loadFile(file){assert.equal(file,page);this.file=file;}
  }
  const screen={
    getAllDisplays:()=>displays,
    getPrimaryDisplay:()=>displays[0],
    getDisplayMatching:r=>displays[+(r.x>=1280)]
  };
  const dialog={
    async showSaveDialog(w,opts){calls.push([w,opts]);return {canceled,filePath:target};},
    showMessageBoxSync(w,opts){assert.equal(opts.cancelId,0);assert.equal(opts.defaultId,0);return choice;},
    showErrorBox(...args){failures.push(args);}
  };
  const defaultSession=Object.assign(new EventEmitter(),{
    setPermissionRequestHandler(fn){this.request=fn;},
    setPermissionCheckHandler(fn){this.check=fn;}
  });
  const Menu={buildFromTemplate:t=>t,setApplicationMenu:m=>menu=m};
  const app=Object.assign(new EventEmitter(),{
    getPath(key){assert.equal(key,'userData');return temp;},
    setName(name){assert.equal(name,'CM Nesting');},
    setAppUserModelId(id){identity=id;},
    whenReady(){return {then(fn){ready=Promise.resolve().then(fn);return ready;}};},
    quit(){quit=true;}
  });
  const opened=[];
  const shell={openExternal:async url=>opened.push(url)};
  const electron={BrowserWindow,ipcRenderer,ipcMain,app,session:{defaultSession},screen,dialog,Menu,contextBridge,shell};
  const original=Module._load;
  try{
    Module._load=function(name,...args){return name==='electron'?electron:original.call(this,name,...args);};
    require(path.join(desktop,'main.cjs'));
    require(path.join(desktop,'preload.cjs'));
  }finally{Module._load=original;}
  await ready;
  assert.equal(identity,'CM.Nesting.Desktop');assert.equal(windows.length,1);
  assert.deepEqual(Object.keys(api).sort(),['checkUpdates','newWindow','onAction','onUpdate','openInfoLink','save']);
  const w=windows[0];renderer=w.webContents;
  assert.equal(w.file,page);
  assert.equal(w.shown,false);w.emit('ready-to-show');assert(w.shown&&w.isMaximized());
  assert.deepEqual(w.getBounds(),displays[0].workArea,'Restore and clamp a distant monitor');
  const prefs=w.opts.webPreferences;
  assert(prefs.sandbox&&prefs.webSecurity&&prefs.contextIsolation&&!prefs.nodeIntegration&&!prefs.webviewTag);
  assert.equal(prefs.preload,path.join(desktop,'preload.cjs'));
  assert.equal(defaultSession.check(renderer,'camera','file://'),false);
  let granted;
  defaultSession.request(renderer,'media',x=>granted=x);assert.equal(granted,false);
  const clickAway=event();renderer.emit('will-navigate',clickAway,'https://example.invalid');
  assert(clickAway.prevented);assert.equal(renderer.open({url:'https://example.invalid'}).action,'deny');
  const download=event();defaultSession.emit('will-download',download);assert(download.prevented);
  const back=event();renderer.emit('will-prevent-unload',back);assert.equal(back.prevented,false);
  choice=1;const discard=event();renderer.emit('will-prevent-unload',discard);assert(discard.prevented);
  const actions=[];
  assert.equal(api.onAction((...args)=>actions.push(args)),undefined);
  const byKey=key=>menu.flatMap(x=>x.submenu).find(x=>x.accelerator===key);
  for(const [label,id] of [['Über CM Nesting','about'],['Changelog','changelog']]){
    menu.find(x=>x.label==='&Hilfe').submenu.find(x=>x.label===label).click(null,w);
    assert.deepEqual(actions.pop(),[id]);
  }
  for(const key of ['profile','project','donate'])await api.openInfoLink(key);
  assert.deepEqual(opened,['https://github.com/ceromihalik-dev','https://github.com/ceromihalik-dev/CM-Nesting',
    'https://www.paypal.com/donate/?hosted_button_id=Y39Q96VMSJWG2']);
  for(const key of ['https://example.invalid','file:///usr/bin','constructor','__proto__',['donate'],null]){
    await assert.rejects(api.openInfoLink(key),/Unbekannter Link/);
  }
  await assert.rejects(handlers.get('open-info-link')({sender:renderer,senderFrame:{...renderer.mainFrame}},'donate'),/Quelle/);
  assert.equal(opened.length,3);
  for(const [key,expected] of [['Ctrl+O','load'],['Ctrl+S','save'],['Ctrl+I','import'],['Ctrl+E','export'],['Ctrl+N','addProject'],['F1','help']]){
    byKey(key).click(null,w);
    assert.deepEqual(actions.pop(),[expected]);
  }
  const bytes=Uint8Array.of(0,8,127,254,255);
  target=path.join(temp,'test.cmnest');
  assert.equal(await api.save('test.cmnest',bytes),false);
  assert.deepEqual(calls.at(-1)[1].filters[0].extensions,['cmnest']);
  await assert.rejects(fs.access(target),{code:'ENOENT'});
  canceled=false;
  await fs.writeFile(target,'existing');
  assert.equal(await api.save('test.cmnest',bytes),true);
  assert.deepEqual(await fs.readFile(target),Buffer.from(bytes));
  for(const ext of ['xlsx','pdf','csv','svg','dxf','zip']){
    target=path.join(temp,'out.'+ext);
    assert(await api.save('out.'+ext,bytes));
    assert.deepEqual(await fs.readFile(target),Buffer.from(bytes));
  }
  const start=calls.length;
  for(const args of [['test.txt',bytes],['../bad.pdf',bytes],['ok.pdf','wrong type'],['test',bytes]]){
    await assert.rejects(api.save(...args),/gespeichert/);
  }
  assert.equal(calls.length,start);
  target=path.join(temp,'output.other');
  await assert.rejects(api.save('file.pdf',bytes),/Dateiendung/);
  await assert.rejects(fs.access(target),{code:'ENOENT'});
  target=path.join(temp,'folder.pdf');await fs.mkdir(target);
  await assert.rejects(api.save('report.pdf',bytes));
  assert.equal((await fs.readdir(temp)).some(n=>n.endsWith('.tmp')),false);
  const frame=renderer.mainFrame;
  await assert.rejects(handlers.get('save')({sender:renderer,senderFrame:{...frame}},'doc.pdf',bytes),/Quelle/);
  renderer.mainFrame={url:'file:///untrusted.html'};
  await assert.rejects(api.newWindow(),/Quelle/);
  renderer.mainFrame=frame;
  assert.equal(await api.newWindow(),true);
  assert.equal(windows.length,2);
  assert.deepEqual(windows[1].getBounds(),{x:1500,y:70,width:1480,height:940});
  byKey('Ctrl+Shift+N').click(null,windows[1]);assert.equal(windows.length,3);
  assert.deepEqual(windows[2].getBounds(),displays[0].workArea);
  w.emit('close');w.emit('closed');
  await assert.rejects(api.newWindow(),/Quelle/);
  const expected={...w.getNormalBounds(),maximized:true};
  let saved;
  for(let i=0;i<80;i++){
    try{saved=JSON.parse(await fs.readFile(point,'utf8'));}catch{}
    if(saved?.x===expected.x)break;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  assert.deepEqual(saved,expected);
  app.emit('window-all-closed');assert(quit);
  assert.deepEqual(failures,[]);
  console.log('PASS desktop mocks: preload IPC, menu, restore, multiple displays, close confirmation, allowed formats, canceled/failed saves, atomic replacement, navigation and permissions.');
}
(async()=>{
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'cmnest-test-'));
  try{await test(temp);}finally{await fs.rm(temp,{recursive:true,force:true});}
})().catch(err=>{console.error(err);process.exitCode=1;});
