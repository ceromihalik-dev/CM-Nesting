const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('desktopAPI',{
  cadRevision:(action,key)=>ipcRenderer.invoke('cad-revision',action,key),
  getLanguage:()=>ipcRenderer.sendSync('get-language'),
  setLanguage:code=>ipcRenderer.invoke('set-language',code),
  onLanguage:fn=>{ipcRenderer.on('language',(_,code)=>fn(code));},
  getSystemStats:()=>ipcRenderer.invoke('system-stats'),
  openEstlcam:(name,data)=>ipcRenderer.invoke('open-estlcam',name,data),
  saveManual:name=>ipcRenderer.invoke('save-manual',name),
  projectFolder:id=>ipcRenderer.invoke('project-folder',id),
  saveProject:(name,data,id)=>ipcRenderer.invoke('project-save',name,data,id),
  onDocument:fn=>{ipcRenderer.on('open-document',(_,token)=>fn(token));},
  openProject:key=>ipcRenderer.invoke('project-open',key),
  forgetProject:key=>ipcRenderer.invoke('project-forget',key),
  save:(name,data)=>ipcRenderer.invoke('save',name,data),
  newWindow:()=>ipcRenderer.invoke('new-window'),
  openInfoLink:key=>ipcRenderer.invoke('open-info-link',key),
  checkUpdates:()=>ipcRenderer.invoke('check-updates'),
  onNotice:fn=>{ipcRenderer.on('desktop-notice',async(_,token,spec)=>{
    let answer;
    try{answer=await fn(spec);}catch{}
    await ipcRenderer.invoke('notice-result',token,answer).catch(()=>{});
  });},
  onSounds:fn=>{ipcRenderer.on('sounds',(_,value)=>fn(value));},
  setSounds:enabled=>ipcRenderer.invoke('set-sounds',enabled),
  onUpdate:fn=>{ipcRenderer.on('update-state',(_,s)=>fn(s));},
  onAction:fn=>{ipcRenderer.on('action',(_,id)=>fn(id));}
});
