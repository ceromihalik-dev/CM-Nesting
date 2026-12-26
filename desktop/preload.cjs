const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('desktopAPI',{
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
