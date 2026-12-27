'use strict';
// Local counters only. No process names, command lines or paths cross IPC.
const os=require('node:os');
const path=require('node:path');
const {execFile}=require('node:child_process');

function physicalCoreCount(receive){
  // Windows may decline the optional lookup. Never guess from the logical
  // count, and never shell out on the periodic statistics path.
  const root=process.env.SystemRoot;
  if(process.platform!=='win32'||!root||!path.isAbsolute(root))return;
  try{
    execFile(path.join(root,'System32','WindowsPowerShell','v1.0','powershell.exe'),
      ['-NoLogo','-NoProfile','-NonInteractive','-Command',
        '(Get-CimInstance -ClassName Win32_Processor -Property NumberOfCores -ErrorAction Stop | Measure-Object -Property NumberOfCores -Sum).Sum'],
      {timeout:8000,windowsHide:true,maxBuffer:16384},(err,out)=>{
        const cores=Number(out);
        if(!err&&Number.isSafeInteger(cores)&&cores>0)receive(cores);
      });
  }catch{}
}
const percent=(part,whole)=>whole>0&&part>=0&&Number.isFinite(part)?Math.min(100,100*part/whole):null;
function systemMonitor(app,system=os,clock=()=>performance.now(),probe=physicalCoreCount){
  let last,cache,physicalCores=null,started=false;
  return ()=>{
    if(!started){started=true;probe(n=>{physicalCores=n;});}
    const at=clock();
    if(cache&&at-last.at<500)return cache; // share one sample across windows
    const ticks=system.cpus().map(({times:t})=>({total:t.user+t.nice+t.sys+t.idle+t.irq,idle:t.idle}));
    const cores=ticks.length,ramTotal=system.totalmem(),free=system.freemem();
    const ramUsed=free>=0&&free<=ramTotal?ramTotal-free:null;
    const valid=last&&cores===last.ticks.length&&at-last.at<=15000;
    let busy=0,total=0;
    const perCore=ticks.map((t,i)=>{
      if(!valid)return null;
      const elapsed=t.total-last.ticks[i].total,idle=t.idle-last.ticks[i].idle;
      if(idle<0||idle>elapsed||!elapsed)return null;
      total+=elapsed;busy+=elapsed-idle;
      return percent(elapsed-idle,elapsed);
    });
    let metrics=[];
    try{metrics=app.getAppMetrics();}catch{}
    // Electron returns working sets in KiB. Shared pages can be counted more
    // than once. CPU time is in seconds, divided by total logical capacity.
    const bytes=metrics.map(m=>m.memory?.workingSetSize);
    const appRam=bytes.length&&bytes.every(v=>Number.isFinite(v)&&v>=0)?bytes.reduce((a,b)=>a+b,0)*1024:null;
    const usage=new Map();
    let seconds=0,matched=false;
    for(const m of metrics){
      const value=m.cpu?.cumulativeCPUUsage;
      if(!Number.isFinite(value)||value<0)continue;
      const key=m.pid+':'+m.creationTime;
      usage.set(key,value);
      const old=valid?last.usage.get(key):undefined;
      if(old!==undefined&&value>=old){seconds+=value-old;matched=true;}
    }
    const appCpu=matched?percent(seconds*1000,(at-last.at)*cores):null;
    last={at,ticks,usage};
    cache={cores,physicalCores,cpu:percent(busy,total),appCpu,ramTotal,ramUsed,appRam,perCore};
    return cache;
  };
}
module.exports=systemMonitor;
