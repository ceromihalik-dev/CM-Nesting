/* Exercise the native CAD registry using an isolated profile and a simulated
   file chooser. Neither the renderer nor a project may supply arbitrary paths. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const service=require('../desktop/revision.cjs');
async function run(folder){
  let chosen=null;
  const window={isDestroyed(){return false;}},other={isDestroyed(){return false;}};
  const app={getPath(key){assert.equal(key,'userData');return folder;}};
  const dialog={async showOpenDialog(w,opts){
    assert.equal(w,window);assert.deepEqual(opts.properties,['openFile']);
    return chosen?{filePaths:[chosen]}:{canceled:true};
  }};
  function init(){
    let invoke;
    service({app,dialog,ipcMain:{handle(name,fn){assert.equal(name,'cad-revision');invoke=fn;}},
      sender:e=>{if(!e.w)throw Error('wrong sender');return e.w;}});
    return (op,key,w=window)=>invoke({w},op,key);
  }
  let api=init();
  assert.equal(await api('pick'),null);
  const target=path.join(folder,'Blende Ä.dxf');
  await fs.writeFile(target,'test');
  await assert.rejects(api('read',target));
  await assert.rejects(api('pick',null,null),/wrong sender/);
  chosen=target+'.txt';await fs.writeFile(chosen,'abc');
  await assert.rejects(api('pick'));
  chosen=target;
  const request=await api('pick');
  assert.equal(request.name,path.basename(target));assert.equal(Buffer.from(request.data).toString(),'test');
  assert(!JSON.stringify(request).includes(folder));
  await assert.rejects(api('link',request.key,other));
  await assert.rejects(api('check',request.key));
  await api('link',request.key);
  await assert.rejects(api('link',request.key));
  assert.equal(await api('check',request.key),request.stamp);
  console.log('PASS source picker, file type and path checks, sender validation, explicit links and revoked pending tokens');
  api=init();
  assert.equal(await api('check',request.key),request.stamp);
  await fs.writeFile(target,'updated');
  assert.notEqual(await api('check',request.key),request.stamp);
  assert.equal(Buffer.from((await api('read',request.key)).data).toString(),'updated');
  await fs.truncate(target,25000001);
  await assert.rejects(api('read',request.key));
  await fs.unlink(target);
  await assert.rejects(api('check',request.key));
  await api('forget',request.key);
  await fs.writeFile(target,'recreated');
  await assert.rejects(init()('read',request.key));
  console.log('PASS source links persist across restarts, changed, oversized and missing files detected, unlink retained');
}
(async()=>{
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'cm-revision-'));
  try{await run(temp);}finally{await fs.rm(temp,{recursive:true,force:true});}
})().catch(err=>{console.error(err);process.exitCode=1;});
