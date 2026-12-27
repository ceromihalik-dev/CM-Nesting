/* Exercise Explorer launch and PDF creation against a packaged Electron app.
   Only the save path is injected. The renderer and PDF engine are real. */
'use strict';
const {app,dialog}=require('electron'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
(async()=>{
  const base=await fs.mkdtemp(path.join(os.tmpdir(),'cm-nesting-shell-'));
  app.setPath('userData',base);
  const target=path.resolve(process.argv.at(-1)),file=path.join(base,'Arbeitsplan · Größe Ü.cmnest');
  const src=JSON.parse(await fs.readFile(path.join(__dirname,'legacy.cmnest'),'utf8'));
  src.title='Sägeplan 48 × 36';
  await fs.writeFile(file,JSON.stringify(src));
  await fs.writeFile(path.join(base,'update-check-disabled'),'off\n');
  await fs.writeFile(path.join(base,'language.txt'),'hu');
  process.argv.push(file);
  const output=path.join(base,'Test.pdf');
  dialog.showSaveDialog=async(w,o)=>{
    assert.match(o.defaultPath,/^CM-Nesting-\d+\.\d+\.\d+-de\.pdf$/);
    return {filePath:output,canceled:false};
  };
  app.once('browser-window-created',(_,w)=>{
    const wc=w.webContents;
    wc.once('did-finish-load',async()=>{
      try{
        const js=expr=>wc.executeJavaScript(expr);
        const until=async expr=>{
          for(let n=0;n<240;n++){
            if(await js(expr))return;
            await new Promise(resolve=>setTimeout(resolve,70));
          }
          throw Error('Timed out waiting for '+expr);
        };
        await until("$('title').value==='Sägeplan 48 × 36'&&!batch&&!startPage.visible()");
        assert.equal(await js("i18n.lang"),'hu');
        assert.equal(await js('result.sheets.flat().length'),14);
        assert.equal(await fs.readFile(file,'utf8'),JSON.stringify(src));
        console.log('PASS native .cmnest argument, Unicode path, automatic project load with 14 parts in Hungarian.');
        await js("i18n.set('de').then(()=>{ $('help').click();$('saveBook').click(); })");
        await until("$('bookMessage').textContent==='PDF gespeichert.'");
        const pdf=await fs.readFile(output);
        assert(pdf.length>35000&&pdf.subarray(0,5).toString()==='%PDF-');
        assert.equal(await fs.readFile(path.join(base,'language.txt'),'utf8'),'de');
        console.log('PASS real Chromium print to PDF, language persisted and file saved.',pdf.length);
        await js("$('closeBook').click();$('showStats').click()");
        await until("document.querySelector('#coreGraph meter')&&$('showStats').innerText.includes('%')");
        const summary=await js("$('perfSummary').innerText");
        assert.match(summary,/GiB/);
        console.log('PASS live CPU and RAM sampling',summary.replaceAll('\n',' '));
        w.destroy();
        await fs.rm(base,{recursive:true,force:true}).catch(()=>{});
        app.exit(0);
      }catch(e){console.error(e);app.exit(1);}
    });
  });
  require(path.join(target,'main.cjs'));
})().catch(e=>{console.error(e);app.exit(1);});
