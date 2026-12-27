'use strict';
// A single user preference shared by setup, app windows, dialogs and updater.
const path=require('node:path');
const fs=require('node:fs/promises');
const {randomUUID}=require('node:crypto');
const catalog=require('./native.json');
const languages=Object.keys(catalog);
let current='de',tail=Promise.resolve();
const get=()=>current;
function t(key,value){
  const text=catalog[current].labels[key];
  return value===undefined?text:text.replace('%',()=>value);
}
function file(app){
  const root=process.platform==='win32'&&app.isPackaged?
    path.join(app.getPath('appData'),'CM Nesting'):app.getPath('userData');
  return path.join(root,'language.txt');
}
async function load(app){
  current='de';
  try{
    const code=(await fs.readFile(file(app),'utf8')).trim();
    if(languages.includes(code))current=code;
  }catch{}
  return current;
}
function save(app,code){
  const operation=tail.then(async()=>{
    if(!languages.includes(code))throw Error(t('badLanguage'));
    const target=file(app),tmp=target+'.'+randomUUID()+'.tmp';
    await fs.mkdir(path.dirname(target),{recursive:true});
    try{
      await fs.writeFile(tmp,code,{mode:0o600,flag:'wx',flush:true});
      await fs.rename(tmp,target);
    }finally{await fs.unlink(tmp).catch(()=>{});}
    current=code;
    return current;
  });
  tail=operation.catch(()=>{});
  return operation;
}
module.exports={get,t,load,save};
