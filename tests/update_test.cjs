'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {EventEmitter}=require('node:events');
const {createHash}=require('node:crypto');
const s=require('../desktop/updates.cjs'),init=require('../desktop/updates-ui.cjs');
const current=s.current,nums=current.split('.').map(Number);
const future=[nums[0],nums[1],nums[2]+1].join('.');
const hash=b=>createHash('sha256').update(b).digest('hex');
const bytes=Buffer.alloc(50000,15);
bytes.write('MZ');bytes.writeUInt32LE(64,60);bytes.writeUInt32LE(0x4550,64);bytes.writeUInt16LE(0x14c,68);
const name='CM-Nesting-'+future+'-Setup-x64.exe',id=123456;
const blob={id,name,state:'uploaded',size:bytes.length,digest:'sha256:'+hash(bytes),
  url:s.api+'/releases/assets/'+id,browser_download_url:s.homepage+'/releases/download/v'+future+'/'+name};
const doc={tag_name:'v'+future,html_url:s.homepage+'/releases/tag/v'+future,draft:false,prerelease:false,assets:[blob]};
const target=s.release(doc);
const redirect='https://release-assets.githubusercontent.com/github-production-release-asset/1512576293/uuid?sig=example';
const redirectTo=location=>new Response(null,{status:302,headers:{location}});
const invalid=e=>e.code==='invalid';
async function core(directory){
  assert(s.newer('0.10.0','0.9.99')&&s.newer('1.0.0','0.10.1'));
  assert(!s.newer(current,current)&&!s.newer('0.9.2','0.9.10'));
  for(const a of ['0.1.1-beta','0.1.1.0','v2.0.1','2.1','2.01.0','01.1.1','1.2.65536','0.2.1/../'])assert.throws(()=>s.newer(a,current),invalid);
  assert.equal(s.release(doc,future),null);
  for(const key of ['draft','prerelease'])assert.equal(s.release({...doc,[key]:true}),null);
  for(const c of [{url:'https://example.org'},{state:'deleted'},{name:'x.exe'},{digest:null},{size:0},{size:1e10},{id:-1},{browser_download_url:'file:///test'}])
    assert.throws(()=>s.release({...doc,assets:[{...blob,...c}]}),invalid);
  assert.throws(()=>s.release({...doc,assets:[blob,blob]}),invalid);
  assert.throws(()=>s.release({...doc,html_url:'https://github.com/other'}),invalid);
  const latest=await s.latest({fetchFn:async(url,settings)=>{
    assert.equal(url,s.api+'/releases/latest');assert.equal(settings.method,'GET');assert.equal(settings.redirect,'manual');
    assert(!settings.body&&!settings.headers.Authorization);return Response.json(doc);
  }});
  assert.deepEqual(latest,target);
  for(const [status,code] of [[404,'empty'],[429,'limit'],[403,'limit'],[500,'unavailable'],[200,'invalid']])
    await assert.rejects(s.latest({fetchFn:()=>new Response('no metadata',{status})}),e=>e.code===code);
  await assert.rejects(s.latest({fetchFn:()=>{throw Error('offline');}}),e=>e.code==='offline');
  for(const url of ['http://example.org','https://github.com/owner/release','file:///c:/test','https://release-assets.githubusercontent.com.evil.example/a',redirect.replace('1512576293','12'),redirect.replace('https://','https://user@')])
    await assert.rejects(s.download(target,{directory,fetchFn:()=>redirectTo(url)}),invalid);
  for(const data of [bytes.subarray(0,20),Buffer.alloc(50000,1),Buffer.concat([bytes,bytes]),Buffer.from(bytes).fill(1,1000,1008)])
    await assert.rejects(s.download(target,{directory,fetchFn:()=>new Response(data)}));
  const controller=new AbortController();
  await assert.rejects(s.download(target,{directory,fetchFn:()=>new Response(bytes),signal:controller.signal,progress:()=>controller.abort()}),e=>e.name==='AbortError');
  assert.equal((await fs.readdir(directory)).length,0);
  const events=[];
  const file=await s.download(target,{directory,progress:p=>events.push(p),fetchFn:(u,opts)=>{
    assert.equal(opts.headers.Accept,'application/octet-stream');
    if(u===blob.url)return redirectTo(redirect);
    assert.equal(u,redirect);return new Response(bytes);
  }});
  assert.equal(events.at(-1),100);assert.deepEqual(await fs.readFile(file),bytes);
  let spawns=0;
  const spawn=(cmd,args,opts)=>{
    spawns++;assert.equal(cmd,file);assert.deepEqual(args,['/UPDATE']);assert.equal(opts.shell,false);assert(opts.detached);
    const child=new EventEmitter();child.unref=()=>{};process.nextTick(()=>child.emit('spawn'));return child;
  };
  await s.launch(file,target,spawn);
  await fs.writeFile(file,Buffer.from(bytes).fill(0,1000));
  await assert.rejects(s.launch(file,target,spawn),e=>e.code==='hash');
  assert.equal(spawns,1);
  await fs.writeFile(path.join(directory,'example.cmnest'),'keep me');
  await s.cleanup(directory);assert.deepEqual(await fs.readdir(directory),['example.cmnest']);
  console.log('PASS versions, stable releases, no metadata, offline, timeout limits, redirects, validation, cancellation, tampering, detached /UPDATE and scoped cleanup.');
}
async function ui(tmp){
  const messages=[],events=[],windows=new Set();
  let downloads=0,launches=0,quit=0,accept=0,fail=null,checks=0,editWhileLoading=false,decline=false;
  const app={isPackaged:true,getPath:()=>tmp,quit:()=>quit++};
  function win(){
    const w={isDestroyed:()=>false,dirty:false,frozen:false,webContents:{isLoading:()=>false,send:(n,st)=>events.push(st.phase),
      executeJavaScript:async script=>{
        if(script==='document.body.inert=false'){w.frozen=false;return false;}
        if(w.dirty)return false;
        if(script.includes('(true)'))w.frozen=true;
        return true;
      }}};
    windows.add(w);return w;
  }
  const first=win(),second=win();
  const backend={current,cleanup:async()=>{},
    latest:async()=>{checks++;if(fail==='offline')throw Error('offline');return decline?null:target;},
    download:async(t,{progress,signal})=>{
      downloads++;progress(57);if(editWhileLoading)second.dirty=true;
      if(fail==='cancel')controller.cancel();
      signal.throwIfAborted();return path.join(tmp,'simulated');
    },
    launch:async()=>{
      assert(first.frozen&&second.frozen);
      if(fail==='spawn')throw Error('Launch error');launches++;
    }};
  const dialog={showMessageBox:async(w,args)=>{messages.push(args.message);return {response:accept};}};
  const make=()=>init({app,dialog,windows,backend,platform:'win32'});
  const controller=make();await controller.init();
  await controller.setAuto(false);const after=make();await after.init();assert(!after.state().automatic);
  await controller.setAuto(true);
  fail='offline';await controller.check(first);assert(!messages.length);await controller.check(first,true);assert.equal(messages.length,1);
  fail=null;decline=true;await controller.check(first,true);assert(messages.at(-1).includes('aktuell'));decline=false;
  accept=1;await controller.check(first,true);assert(!downloads);accept=0;
  second.dirty=true;await controller.check(first);assert(!downloads);
  second.dirty=false;editWhileLoading=true;await controller.check(first);
  assert.equal(downloads,1);assert(!launches&&!quit&&!first.frozen&&!second.frozen);
  second.dirty=false;editWhileLoading=false;
  for(fail of ['spawn','cancel']){
    await controller.check(first,true);assert(!launches&&!quit&&!first.frozen&&!second.frozen);
    assert.equal(controller.state().phase,'idle');
  }
  fail=null;
  const before=checks;controller.startup(first);
  await new Promise(resolve=>setTimeout(resolve,2000));
  assert.equal(checks,before+1);
  assert.equal(launches,1);assert.equal(quit,1);
  assert(events.includes('download')&&events.includes('offer')&&events.includes('install'));
  console.log('PASS automatic check, saved opt-out, background errors, manual status, postpone, two windows, new edits mid-download, abort, failed launch and restart dispatch.');
}
// Finishing the download must not race a decision in the cancel dialog.
async function delayedChoice(tmp){
  const events=[];
  let resolveCancel,finish,launched=false;
  const app={isPackaged:true,getPath:()=>tmp,quit:()=>{launched=true;}};
  const w={isDestroyed:()=>false,webContents:{isLoading:()=>false,send:()=>{},executeJavaScript:async()=>true}};
  const backend={current,latest:async()=>target,cleanup:async()=>{},
    download:()=>new Promise(resolve=>{finish=()=>resolve(path.join(tmp,'simulated'));}),
    launch:async()=>{launched=true;}};
  const dialog={showMessageBox:async(_,spec)=>{
    events.push(spec.kind);
    if(spec.kind==='cancel')return new Promise(resolve=>{resolveCancel=()=>resolve({response:1});});
    if(spec.kind==='offer'){
      assert.equal(spec.to,future);assert.equal(spec.from,current);assert.equal(spec.cancelId,1);
    }
    return {response:0};
  }};
  const u=init({app,backend,dialog,platform:'win32',windows:new Set([w])});
  await u.init();
  const running=u.check(w,true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(u.state().phase,'download');
  const pending=u.check(w,true);
  finish();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(events,['offer','cancel']);
  assert.equal(u.state().phase,'download');
  assert(!launched);
  resolveCancel();
  await Promise.all([pending,running]);
  assert.deepEqual(events,['offer','cancel','info']);
  assert(!launched);
  assert.equal(u.state().phase,'idle');
  console.log('PASS dialog cancellation while the download finishes');
}
(async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'cm-update-tests-'));
  try{await core(directory);await ui(directory);await delayedChoice(directory);}
  finally{await fs.rm(directory,{recursive:true,force:true});}
})().catch(err=>{console.error(err);process.exitCode=1;});
