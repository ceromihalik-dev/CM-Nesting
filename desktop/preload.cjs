const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('desktopAPI',{
  save:(name,data)=>ipcRenderer.invoke('save',name,data),
  newWindow:()=>ipcRenderer.invoke('new-window'),
  onAction:fn=>{ipcRenderer.on('action',(_,id)=>fn(id));}
});
