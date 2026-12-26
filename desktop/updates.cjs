'use strict';
// A single public repository. Renderer input cannot select a URL, executable or target path.
const {createHash}=require('node:crypto');
const fs=require('node:fs/promises');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {repository,repositoryId}=require('./channel.json');
const current=require('./package.json').version;
const api='https://api.github.com/repos/'+repository;
const homepage='https://github.com/'+repository;
const cap=512*1024*1024;
const requestHeaders={'User-Agent':'CM-Nesting/'+current,'X-GitHub-Api-Version':'2022-11-28'};
class UpdateError extends Error {
  constructor(code,message){super(message);this.code=code;}
}
function bad(){throw new UpdateError('invalid','Die Angaben zur Windows-Version sind unvollständig oder ungültig.');}
function version(s){
  if(typeof s!=='string'||!/^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}$/.test(s)||s.split('.').some(x=>Number(x)>65535))bad();
  return s.split('.').map(Number);
}
function newer(a,b){
  const x=version(a),y=version(b);
  for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];
  return false;
}
function release(doc,installed=current){
  if(!doc||typeof doc.tag_name!=='string'||doc.tag_name[0]!=='v')bad();
  if(doc.draft===true||doc.prerelease===true)return null;
  if(doc.draft!==false||doc.prerelease!==false)bad();
  const next=doc.tag_name.slice(1);
  if(!newer(next,installed))return null;
  if(doc.html_url!==homepage+'/releases/tag/v'+next||!Array.isArray(doc.assets))bad();
  const name='CM-Nesting-'+next+'-Setup-x64.exe',found=doc.assets.filter(a=>a?.name===name);
  if(found.length!==1)bad();
  const a=found[0];
  if(a.state!=='uploaded'||!Number.isSafeInteger(a.id)||a.id<=0||!Number.isSafeInteger(a.size)||
    a.size<1024||a.size>cap||!/^sha256:[a-f0-9]{64}$/.test(a.digest)||a.url!==api+'/releases/assets/'+a.id||
    a.browser_download_url!==homepage+'/releases/download/v'+next+'/'+name)bad();
  return Object.freeze({version:next,id:a.id,name,size:a.size,sha256:a.digest.slice(7)});
}
async function request(fetchFn,url,accept,signal){
  let r;
  try{r=await fetchFn(url,{method:'GET',redirect:'manual',signal,credentials:'omit',
    headers:{...requestHeaders,Accept:accept,'Cache-Control':'no-cache'}});}
  catch{signal.throwIfAborted();throw new UpdateError('offline','GitHub ist zurzeit nicht erreichbar. Deine installierte Version bleibt nutzbar.');}
  if(r.status===403||r.status===429)throw new UpdateError('limit','GitHub begrenzt derzeit die Anfragen. Bitte versuche es später erneut.');
  return r;
}
async function latest({fetchFn=fetch,installed=current,signal=AbortSignal.timeout(10000)}={}){
  const r=await request(fetchFn,api+'/releases/latest','application/vnd.github+json',signal);
  if(r.status===404)throw new UpdateError('empty','Auf GitHub ist noch keine stabile Version abrufbar.');
  if(r.status!==200||!r.body)throw new UpdateError('unavailable','Die Versionsabfrage ist fehlgeschlagen. Bitte später erneut versuchen.');
  let bytes=0,buf=[];
  for await(const b of r.body){signal.throwIfAborted();bytes+=b.length;if(bytes>1024*1024)bad();buf.push(b);}
  let doc;
  try{doc=JSON.parse(Buffer.concat(buf).toString('utf8'));}catch{bad();}
  return release(doc,installed);
}
function trustedLocation(raw){
  if(!raw)bad();
  let u;try{u=new URL(raw);}catch{bad();}
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||
    !['release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(u.hostname)||
    !u.pathname.startsWith('/github-production-release-asset/'+repositoryId+'/'))bad();
  return u.href;
}
async function verify(file,target){
  const size=(await fs.stat(file)).size;
  if(size!==target.size||size>cap)bad();
  const hash=createHash('sha256');
  const f=await fs.open(file,'r');
  try{
    const chunk=Buffer.alloc(64);
    if((await f.read(chunk,0,64,0)).bytesRead!==64||chunk.toString('ascii',0,2)!=='MZ')bad();
    const offset=chunk.readUInt32LE(60);
    if(offset<64||offset+6>size||(await f.read(chunk,0,6,offset)).bytesRead!==6||chunk.readUInt32LE(0)!==0x4550||![0x14c,0x8664].includes(chunk.readUInt16LE(4)))bad();
    for await(const buf of f.createReadStream({start:0,autoClose:false}))hash.update(buf);
  }finally{await f.close();}
  if(hash.digest('hex')!==target.sha256)throw new UpdateError('hash','Die SHA-256-Prüfsumme stimmt nicht mit GitHub überein. Das Update wurde verworfen.');
}
async function download(target,{directory,fetchFn=fetch,signal=AbortSignal.timeout(600000),progress=()=>{}}){
  if(!newer(target.version,current)||target.name!=='CM-Nesting-'+target.version+'-Setup-x64.exe'||
    !Number.isSafeInteger(target.id)||target.id<1||!Number.isSafeInteger(target.size)||target.size<1024||target.size>cap||!/^[a-f0-9]{64}$/.test(target.sha256))bad();
  const r=await request(fetchFn,api+'/releases/assets/'+target.id,'application/octet-stream',signal);
  let stream=r;
  if([301,302,303,307,308].includes(r.status)){
    await r.body?.cancel();
    const url=trustedLocation(r.headers.get('location'));
    stream=await request(fetchFn,url,'application/octet-stream',signal);
  }
  if(stream.status!==200||!stream.body)throw new UpdateError('http','Die Installationsdatei ist nicht verfügbar.');
  if(stream.headers.has('content-length')&&Number(stream.headers.get('content-length'))!==target.size)bad();
  await fs.mkdir(directory,{recursive:true});
  const dir=await fs.mkdtemp(path.join(directory,'cm-update-'));
  const dest=path.join(dir,target.name),temp=dest+'.part';
  try{
    const handle=await fs.open(temp,'wx',0o600);let count=0,last=-1;
    try{
      for await(const chunk of stream.body){
        signal.throwIfAborted();
        count+=chunk.length;
        if(count>target.size)bad();
        await handle.writeFile(chunk);
        const pc=Math.floor(100*count/target.size);if(pc!==last){last=pc;progress(pc);}
      }
      signal.throwIfAborted();
      if(count!==target.size)throw new UpdateError('short','Der Download wurde vorzeitig beendet.');
      await handle.sync();
    }finally{await handle.close();}
    await verify(temp,target);signal.throwIfAborted();
    await fs.rename(temp,dest);return dest;
  }catch(e){await fs.rm(dir,{recursive:true,force:true}).catch(()=>{});throw e;}
}
async function cleanup(folder){
  let entries;try{entries=await fs.readdir(folder,{withFileTypes:true});}catch{return;}
  for(const ent of entries){
    if(!ent.isDirectory()||!/^cm-update-[A-Za-z0-9]{6}$/.test(ent.name))continue;
    const dir=path.join(folder,ent.name);
    try{
      for(const f of await fs.readdir(dir,{withFileTypes:true})){
        if(f.isFile()&&/^CM-Nesting-\d+\.\d+\.\d+-Setup-x64\.exe(?:\.part)?$/.test(f.name))await fs.unlink(path.join(dir,f.name));
      }
      await fs.rmdir(dir);
    }catch{}
  }
}
async function launch(file,target,spawnFn=spawn){
  if(path.basename(file)!==target.name||!newer(target.version,current))bad();
  await verify(file,target);
  await new Promise((ok,fail)=>{
    const child=spawnFn(file,['/UPDATE'],{detached:true,shell:false,windowsHide:false,stdio:'ignore',cwd:path.dirname(file)});
    child.once('error',fail);child.once('spawn',()=>{child.unref();ok();});
  });
}
module.exports={current,api,homepage,latest,release,newer,download,verify,cleanup,launch,UpdateError};
