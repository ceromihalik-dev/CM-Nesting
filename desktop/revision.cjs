'use strict';
// File access originates only in the native chooser. Keys stay on this PC;
// a .cmnest document cannot supply a path or request that a file be opened.
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const formats=['dxf','dwg','svg','step','stp'];
const valid=file=>typeof file==='string'&&path.isAbsolute(file)&&formats.includes(path.extname(file).slice(1).toLowerCase());
const token=key=>typeof key==='string'&&/^[a-f0-9-]{36}$/.test(key);
const stamp=s=>[s.size,s.mtimeNs,s.ctimeNs,s.ino].join('/');
module.exports=({app,dialog,ipcMain,sender})=>{
  const pending=new WeakMap();
  const links=new Map();
  let ready,tail=Promise.resolve();
  const config=()=>path.join(app.getPath('userData'),'cad-sources.json');
  function load(){
    return ready??=(async()=>{
      try{
        const rows=JSON.parse(await fs.readFile(config(),'utf8'));
        if(Array.isArray(rows))for(const item of rows.slice(-1000)){
          if(token(item?.key)&&valid(item.file))links.set(item.key,item.file);
        }
      }catch(err){if(err.code!=='ENOENT')throw Error('CAD');}
    })();
  }
  function change(key,file){
    const commit=tail.then(async()=>{
      const next=new Map(links);
      if(file)next.set(key,file);else next.delete(key);
      if(next.size>1000)throw Error('CAD');
      const target=config(),temp=target+'.'+randomUUID()+'.tmp';
      try{
        await fs.writeFile(temp,JSON.stringify(Array.from(next,([key,file])=>({key,file}))),{flag:'wx',mode:0o600});
        await fs.rename(temp,target);
      }finally{await fs.unlink(temp).catch(()=>{});}
      if(file)links.set(key,file);else links.delete(key);
    });
    tail=commit.catch(()=>{});
    return commit;
  }
  async function metadata(file){
    const stat=await fs.lstat(file,{bigint:true});
    if(!stat.isFile()||stat.size<1n||stat.size>25000000n)throw Error('CAD');
    return stamp(stat);
  }
  async function read(key,file){
    const previous=await metadata(file);
    const handle=await fs.open(file,'r');
    try{
      const stat=await handle.stat({bigint:true});
      if(!stat.isFile()||stamp(stat)!==previous)throw Error('CAD');
      const data=new Uint8Array(Number(stat.size));
      let offset=0;
      while(offset<data.length){
        const {bytesRead}=await handle.read(data,offset,data.length-offset,offset);
        if(!bytesRead)throw Error('CAD');
        offset+=bytesRead;
      }
      if(stamp(await handle.stat({bigint:true}))!==previous)throw Error('CAD');
      return {key,name:path.basename(file),stamp:previous,data};
    }finally{await handle.close();}
  }
  ipcMain.handle('cad-revision',async(e,action,key)=>{
    const w=sender(e);
    try{
      await load();
      if(action==='pick'){
        const choice=await dialog.showOpenDialog(w,{properties:['openFile'],filters:[{name:'CAD',extensions:formats}]});
        if(choice.canceled||!choice.filePaths?.length)return null;
        const file=choice.filePaths[0];
        if(!valid(file)||w.isDestroyed())throw Error('CAD');
        const id=randomUUID(),record=await read(id,file);
        pending.set(w,{key:id,file});
        return record;
      }
      if(!token(key))throw Error('CAD');
      if(action==='link'&&pending.get(w)?.key===key){
        const {file}=pending.get(w);pending.delete(w);
        await change(key,file);
        return true;
      }
      const file=links.get(key);
      if(!file)throw Error('CAD');
      if(action==='check')return await metadata(file);
      if(action==='read')return await read(key,file);
      if(action==='forget'){await change(key,null);return true;}
    }catch{ /* Do not leak paths or native errors to the renderer. */ }
    throw Error('CAD');
  });
};
