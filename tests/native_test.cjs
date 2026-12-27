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
  let ready,identity,api,menu,canceled=true,target,beeps=0,quit=false,renderer;
  const ipcRenderer=new EventEmitter();
  ipcRenderer.invoke=async(key,...args)=>handlers.get(key)({sender:renderer,senderFrame:renderer.mainFrame},...args);
  ipcRenderer.sendSync=key=>{
    const event={sender:renderer,senderFrame:renderer.mainFrame};
    handlers.get(key)(event);return event.returnValue;
  };
  const ipcMain={on(key,fn){assert(!handlers.has(key));handlers.set(key,fn);},handle(key,fn){assert(!handlers.has(key));handlers.set(key,fn);}};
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
    isDestroyed(){return !!this.dead;}
    close(){this.reclose=event();this.webContents.emit('will-prevent-unload',this.reclose);}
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
    showMessageBoxSync(){assert.fail('No native close dialog expected.');},
    showErrorBox(...args){failures.push(args);}
  };
  const defaultSession=Object.assign(new EventEmitter(),{
    setPermissionRequestHandler(fn){this.request=fn;},
    setPermissionCheckHandler(fn){this.check=fn;}
  });
  const Menu={buildFromTemplate:t=>t,setApplicationMenu:m=>menu=m,
    getApplicationMenu:()=>({getMenuItemById:id=>menu.flatMap(x=>x.submenu).find(x=>x.id===id)})};
  const app=Object.assign(new EventEmitter(),{
    getPath(key){assert.equal(key,'userData');return temp;},
    setName(name){assert.equal(name,'CM Nesting');},
    setAppUserModelId(id){identity=id;},
    whenReady(){return {then(fn){ready=Promise.resolve().then(fn);return ready;}};},
    quit(){quit=true;}
  });
  const opened=[];
  const shell={beep:()=>beeps++,openExternal:async url=>opened.push(url)};
  const electron={BrowserWindow,ipcRenderer,ipcMain,app,session:{defaultSession},screen,dialog,Menu,contextBridge,shell};
  const original=Module._load;
  try{
    Module._load=function(name,...args){return name==='electron'?electron:original.call(this,name,...args);};
    require(path.join(desktop,'main.cjs'));
    require(path.join(desktop,'preload.cjs'));
  }finally{Module._load=original;}
  await ready;
  assert.equal(identity,'CM.Nesting.Desktop');assert.equal(windows.length,1);
  assert.deepEqual(Object.keys(api).sort(),['cadRevision','checkUpdates','forgetProject','getLanguage','getSystemStats','newWindow','onAction','onDocument','onLanguage','onNotice','onSounds','onUpdate','openEstlcam','openInfoLink','openProject','projectFolder','save','saveManual','saveProject','setLanguage','setSounds']);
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
  let reply,notices=[],tones=[];
  api.onNotice(options=>new Promise(resolve=>{notices.push(options);reply=resolve;}));
  api.onSounds(value=>tones.push(value));
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  const mute=path.join(temp,'notification-sounds-disabled');
  await assert.rejects(api.projectFolder('../bad'));
  await assert.rejects(handlers.get('project-folder')({sender:renderer,senderFrame:{}},'00000000-0000-0000-0000-000000000000'));
  const catalog=require(path.join(desktop,'native.json'));
  const pref=path.join(temp,'language.txt'),changes=[];
  api.onLanguage(value=>changes.push(value));
  assert.equal(api.getLanguage(),'de');
  await assert.rejects(api.setLanguage('__proto__'));
  await assert.rejects(api.setLanguage(['en']));
  await assert.rejects(handlers.get('set-language')({sender:renderer,senderFrame:{...renderer.mainFrame}},'fr'));
  assert.equal((await api.getSystemStats()).cores,os.cpus().length);
  const lang=require(path.join(desktop,'language.cjs'));
  for(const [code,item] of Object.entries(catalog)){
    assert.equal(await api.setLanguage(code),code);
    assert.equal(changes.at(-1),code);
    assert.equal(await fs.readFile(pref,'utf8'),code);
    assert.equal(await lang.load(app),code);
    assert.equal(api.getLanguage(),code);
    assert.equal(menu[0].label,item.labels.file);
    assert.equal(menu[2].submenu[1].label,item.labels.handbook);
    assert.equal(await api.save('test.cmnest',Uint8Array.of(0)),false);
    assert.equal(calls.at(-1)[1].title,item.labels.saveAs);
    await assert.rejects(require(path.join(desktop,'updates.cjs')).latest({fetchFn:async()=>new Response('',{status:404})}),
      e=>e.message===item.labels.empty);
  }
  await fs.writeFile(pref,'not a supported code');
  assert.equal(await lang.load(app),'de');
  await Promise.all(['fr','en','de'].map(code=>api.setLanguage(code)));
  assert.equal(api.getLanguage(),'de');
  assert.equal(await fs.readFile(pref,'utf8'),'de');
  console.log('PASS native menu, installer language preference, update errors, persistence, invalid values and serialized writes for '+Object.keys(catalog).length+' languages.');
  const soundMenu=Menu.getApplicationMenu().getMenuItemById('sounds');
  renderer.emit('did-finish-load');assert.equal(tones.at(-1),true);
  const back=event();renderer.emit('will-prevent-unload',back);assert.equal(back.prevented,false);
  renderer.emit('will-prevent-unload',event());
  assert.equal(notices.length,1);assert.equal(notices[0].kind,'discard');
  assert.equal(notices[0].cancelId,0);assert.equal(beeps,1);
  await handlers.get('notice-result')({sender:renderer,senderFrame:renderer.mainFrame},'wrong-key',1);
  assert(!w.reclose);reply(0);await tick();assert(!w.reclose);
  await assert.rejects(api.setSounds(0),/Ungültige/);
  assert(await api.setSounds(false)===false);assert.equal(tones.at(-1),false);
  assert.equal(soundMenu.checked,false);assert.equal(await fs.readFile(mute,'utf8'),'off\n');
  renderer.emit('will-prevent-unload',event());
  assert.equal(notices.length,2);assert.equal(beeps,1);
  reply(1);await tick();assert(w.reclose.prevented);
  const next=event();renderer.emit('will-prevent-unload',next);assert(!next.prevented);
  reply(99);await tick();
  const update=api.checkUpdates();
  assert.equal(notices.at(-1).kind,'info');reply(0);await update;
  assert.equal(beeps,1);
  soundMenu.checked=true;await soundMenu.click(soundMenu,w);assert.equal(tones.at(-1),true);
  await assert.rejects(fs.access(mute),{code:'ENOENT'});
  console.log('PASS custom close and update prompts, repeated close, canceled and single-use discard, mute and persistence.');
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
  target=path.join(temp,'handbook.pdf');
  let printed=0;
  renderer.printToPDF=async settings=>{
    assert.deepEqual(settings,{printBackground:true,preferCSSPageSize:true,pageSize:'A4'});
    printed++;return Buffer.from('%PDF-1.7');
  };
  await assert.rejects(api.saveManual('handbook.cmnest'));
  await assert.rejects(api.saveManual('../other.pdf'));
  assert.equal(printed,0);
  assert.equal(await api.saveManual('handbook.pdf'),false);
  await assert.rejects(fs.access(target),{code:'ENOENT'});
  canceled=false;
  assert.equal(await api.saveManual('handbook.pdf'),true);
  assert.equal(await fs.readFile(target,'ascii'),'%PDF-1.7');
  canceled=true;
  console.log('PASS PDF manual, filename checks and canceled save.');
  target=path.join(temp,'test.cmnest');
  assert.equal(await api.save('test.cmnest',bytes),false);
  assert.deepEqual(calls.at(-1)[1].filters[0].extensions,['cmnest']);
  await assert.rejects(fs.access(target),{code:'ENOENT'});
  canceled=false;
  await fs.writeFile(target,'existing');
  assert.equal(await api.save('test.cmnest',bytes),true);
  assert.deepEqual(await fs.readFile(target),Buffer.from(bytes));
  for(const ext of ['cmteile','xlsx','pdf','csv','svg','dxf','zip']){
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
  target=path.join(temp,'Projekt A.cmnest');
  const fid='12345678-4321-4321-4321-123456789012';
  dialog.showOpenDialog=async()=>({canceled:false,filePaths:[temp]});
  assert.equal(await api.projectFolder(fid),temp);
  assert(await api.saveProject('test.cmnest',bytes,fid));
  assert.equal(calls.at(-1)[1].defaultPath,path.join(temp,'test.cmnest'));
  const record=await api.saveProject('test.cmnest',bytes);
  assert.equal(record.name,'Projekt A.cmnest');
  assert.deepEqual((await api.openProject(record.key)).data,Buffer.from(bytes));
  await assert.rejects(api.openProject(target));
  await api.forgetProject(record.key);await assert.rejects(api.openProject(record.key));
  await assert.rejects(api.saveProject('file.dxf',bytes));
  const dxf='0\r\nSECTION\r\n2\r\nENTITIES\r\n0\r\nENDSEC\r\n0\r\nEOF\r\n';
  assert.equal((await api.openEstlcam('foo.exe',dxf)).ok,false);
  assert.equal((await api.openEstlcam('foo.dxf','bad')).ok,false);
  dialog.showOpenDialog=async()=>({canceled:true});
  assert.equal((await api.openEstlcam('foo.dxf',dxf)).canceled,true);
  const exe=path.join(temp,'Estlcam12_CAM.exe');
  await fs.writeFile(exe,'mock');
  dialog.showOpenDialog=async()=>({filePaths:[path.join(temp,'Estlcam12_CNC.exe')]});
  assert.equal((await api.openEstlcam('foo.dxf',dxf)).ok,false);
  dialog.showOpenDialog=async()=>({filePaths:[exe]});
  target=path.join(temp,'Zeichnung 1 & 2.dxf');
  const cp=require('node:child_process'),originalSpawn=cp.spawn;
  let launched=false;
  try{
    cp.spawn=(cmd,args,opts)=>{
      assert.equal(cmd,exe);assert.deepEqual(args,[target]);assert.equal(opts.shell,false);
      const child=new EventEmitter();child.unref=()=>{launched=true;};process.nextTick(()=>child.emit('spawn'));return child;
    };
    assert.equal((await api.openEstlcam('foo.dxf',dxf)).ok,true);
    assert(launched);assert.equal(await fs.readFile(target,'utf8'),dxf);
  }finally{cp.spawn=originalSpawn;}
  console.log('PASS native recent-project handles and Estlcam DXF handoff with simulated process start.');
  const frame=renderer.mainFrame;
  await assert.rejects(handlers.get('save')({sender:renderer,senderFrame:{...frame}},'doc.pdf',bytes),/Quelle/);
  renderer.mainFrame={url:'file:///untrusted.html'};
  await assert.rejects(api.newWindow(),/Quelle/);
  await assert.rejects(api.getSystemStats(),/Quelle/);
  await assert.rejects(api.setLanguage('fr'),/Quelle/);
  await assert.rejects(api.saveManual('book.pdf'),/Quelle/);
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
function metrics(){
  let at=1000,probes=0;
  const system={
    cpus:()=>[.25,.75].map(load=>({times:{user:at*load,nice:0,sys:0,idle:at*(1-load),irq:0}})),
    totalmem:()=>8192,freemem:()=>3072
  };
  const proc={getAppMetrics:()=>[.3,.5].map((rate,pid)=>({pid,creationTime:1000+pid,
    cpu:{cumulativeCPUUsage:rate*at/1000},memory:{workingSetSize:10+pid}}))};
  const monitor=require(path.join(desktop,'system.cjs'))(proc,system,()=>at,cb=>{probes++;cb(1);});
  const first=monitor();
  assert.equal(first.cpu,null);assert.equal(first.appCpu,null);
  at+=100;assert.equal(monitor(),first);
  at+=900;
  assert.deepEqual(monitor(),{cores:2,physicalCores:1,perCore:[25,75],cpu:50,appCpu:40,
    ramTotal:8192,ramUsed:5120,appRam:21504});
  at+=20000;assert.equal(monitor().cpu,null);
  assert.equal(probes,1);
  const empty=require(path.join(desktop,'system.cjs'))({},system,()=>at,()=>{});
  assert.equal(empty().appRam,null);assert.equal(empty().physicalCores,null);
  console.log('PASS CPU deltas, per-core readings, application capacity, memory units, sampling cache, sleep and unavailable counters.');
}
(async()=>{
  metrics();
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'cmnest-test-'));
  try{await test(temp);}finally{await fs.rm(temp,{recursive:true,force:true});}
})().catch(err=>{console.error(err);process.exitCode=1;});
