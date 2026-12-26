const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('desktopAPI',{
  save:(name,data)=>ipcRenderer.invoke('save',name,data),
  newWindow:()=>ipcRenderer.invoke('new-window'),
  openInfoLink:key=>ipcRenderer.invoke('open-info-link',key),
  checkUpdates:()=>ipcRenderer.invoke('check-updates'),
  onUpdate:fn=>{ipcRenderer.on('update-state',(_,s)=>fn(s));},
  onAction:fn=>{ipcRenderer.on('action',(_,id)=>fn(id));}
});
