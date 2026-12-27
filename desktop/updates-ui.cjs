'use strict';
const {t}=require('./language.cjs');
const fs=require('node:fs/promises');
const path=require('node:path');
const service=require('./updates.cjs');

// The main process owns the whole exchange. A renderer may request a check or
// cancel its progress, but cannot supply scripts, URLs, paths or release data.
function updateController({app,dialog,windows,backend=service,platform=process.platform}){
  let cancelPrompt=null,active=null,phase='idle',progress=0,automatic=true,starting=false;
  const enabled=platform==='win32'&&app.isPackaged;
  const home=()=>app.getPath('userData');
  const folder=()=>path.join(home(),'update-cache');
  const preference=()=>path.join(home(),'update-check-disabled');
  function live(w){return !!w&&windows.has(w)&&!w.isDestroyed();}
  function state(){return {phase,progress,automatic,enabled:!!enabled};}
  function publish(name,pc=0){
    phase=name;progress=pc;
    for(const w of windows)if(live(w)){
      w.setProgressBar?.(phase==='download'?pc/100:-1);
      w.webContents.send('update-state',state());
    }
  }
  async function init(){
    try{await fs.access(preference());automatic=false;}catch{}
    if(enabled)await backend.cleanup(folder());
  }
  async function setAuto(value){
    const v=!!value;
    if(v)await fs.rm(preference(),{force:true});
    else await fs.writeFile(preference(),'off\n',{mode:0o600});
    automatic=v;publish(phase,progress);
  }
  async function notify(w,message,detail='',kind='info'){
    if(live(w))await dialog.showMessageBox(w,{kind,message,detail,buttons:[t('close')]});
  }
  async function guard(freeze=false){
    // Leave all tabs and projects untouched when there is anything to save.
    const windowsAtStart=[...windows];
    if(!windowsAtStart.length)return false;
    const checks=await Promise.all(windowsAtStart.map(async w=>{
      try{
        if(!live(w)||w.webContents.isLoading())return false;
        return await w.webContents.executeJavaScript(freeze?'window.cmReadyForUpdate(true)':'window.cmReadyForUpdate(false)');
      }catch{return false;}
    }));
    return checks.every(ok=>ok===true)&&windows.size===windowsAtStart.length&&windowsAtStart.every(live);
  }
  async function thaw(){
    await Promise.all([...windows].map(w=>w.webContents.executeJavaScript('document.body.inert=false').catch(()=>{})));
    starting=false;
  }
  const busyNotice=w=>notify(w,t('saveFirst'),t('saveDetails'));
  async function check(w,manual=false){
    if(!live(w))return;
    if(!enabled){if(manual)await notify(w,t('installedOnly'));return;}
    if(active||starting){
      if(manual&&phase==='download'&&!cancelPrompt){
        const pending=active;
        cancelPrompt=dialog.showMessageBox(w,{kind:'cancel',message:t('cancelDownload'),
          detail:t('laterDownload'),buttons:[t('continue'),t('cancel')],cancelId:0});
        try{
          const {response}=await cancelPrompt;
          if(response===1&&active===pending)cancel();
        }finally{cancelPrompt=null;}
      }
      return;
    }
    const controller=new AbortController();active=controller;
    let file=null,offered=false,freezing=false;
    try{
      publish('check');
      const target=await backend.latest({signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])});
      if(!live(w)||controller.signal.aborted)return;
      if(!target){if(manual)await notify(w,t('current',backend.current));return;}
      offered=true;publish('offer');
      const {response}=await dialog.showMessageBox(w,{kind:'offer',from:backend.current,to:target.version,mb:Math.ceil(target.size/1e6),
        message:t('available',target.version),
        detail:t('offer'),
        buttons:[t('install'),t('later')],cancelId:1});
      if(response!==0||!live(w)||controller.signal.aborted)return;
      if(!await guard())return await busyNotice(w);
      publish('download');
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(600000)]);
      file=await backend.download(target,{directory:folder(),signal,progress:pc=>publish('download',pc)});
      // A quick download may finish while the user is still deciding.
      if(cancelPrompt)await cancelPrompt;
      signal.throwIfAborted();
      if(!live(w))return;
      starting=true;freezing=true;
      publish('install');
      if(!await guard(true)){await thaw();freezing=false;return await busyNotice(w);}
      await backend.launch(file,target);
      file=null;freezing=false;
      app.quit();
    }catch(error){
      if(freezing)await thaw();
      if(cancelPrompt)await cancelPrompt;
      if(controller.signal.aborted){if(live(w)&&offered)await notify(w,t('canceled'));}
      else if(manual||offered){
        const reason=error instanceof service.UpdateError?error.message:error.name==='TimeoutError'?t('timeout'):t('check');
        await notify(w,t('failed'),reason,'error');
      }
    }finally{
      if(file)await fs.unlink(file).catch(()=>{});
      active=null;if(!starting)publish('idle');
    }
  }
  function cancel(){if(active&&phase==='download')active.abort();}
  function startup(w){
    if(!enabled||!automatic)return;
    const timer=setTimeout(()=>{if(automatic&&live(w)&&!active)check(w).catch(()=>{});},1800);
    timer.unref?.();
  }
  return {init,state,check,cancel,startup,setAuto,blockNew:()=>starting};
}
module.exports=updateController;
