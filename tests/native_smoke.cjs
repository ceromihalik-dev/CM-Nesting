/* Optional smoke harness for an installed Electron runner, not part of the application. */
const {app,dialog,shell}=require('electron');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const start=async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'cmnest-test-'));
  app.setPath('userData',dir);
  const links=[];
  shell.openExternal=async url=>links.push(url);
  let target=path.join(dir,'Paket.cmnest');
  dialog.showSaveDialog=async()=>({filePath:target,canceled:false});
  dialog.showErrorBox=(title,error)=>{console.error(title,error);app.exit(1);};
  app.on('browser-window-created',(_,win)=>{
    const wc=win.webContents;
    wc.on('did-fail-load',(_,code,msg)=>console.error(code,msg));
    wc.on('console-message',(_,details)=>{if(details.level==='error')console.error(details.message);});
    wc.once('did-finish-load',async()=>{
      try{
        const stats=await wc.executeJavaScript('document.getElementById("stats").innerText');
        assert.match(stats,/14\s*\/\s*14/);
        const api=await wc.executeJavaScript('typeof window.desktopAPI.save');
        assert.equal(api,'function');
        const pkg=require(path.resolve(process.argv.at(-1),'package.json'));
        const version=await wc.executeJavaScript(`(()=>{
          $('about').click();
          for(const link of modal.querySelectorAll('[data-info-link]'))link.click();
          $('modalButtons').firstElementChild.click();
          const current=modal.querySelector('.releaseEntry h3').firstChild.textContent.trim();
          $('close').click();
          return current;
        })()`);
        assert.equal(version,pkg.version);
        assert.deepEqual(links,[pkg.author.url,pkg.homepage,pkg.funding.url]);
        console.log('PASS Electron about window, link handoff and offline changelog');
        await wc.executeJavaScript('saveProject()');
        const json=JSON.parse(await fs.readFile(target,'utf8'));
        assert.equal(json.plan.sheets[0].length,14);
        assert.equal(json.format,'CM-Nesting-3');
        console.log('PASS Electron ready, bridge and native save round trip');
        target=path.join(dir,'Estlcam.dxf');
        await wc.executeJavaScript(`(async()=>{
          $('dxfButton').click();
          $('dxProfile').value='estlcam';
          $('dxProfile').dispatchEvent(new Event('change'));
          await $('modalButtons').querySelector('.primary').onclick();
        })()`);
        const drawing=await fs.readFile(target,'ascii');
        for(const value of ['AC1009','CIRCLE','ARC'])assert.ok(drawing.includes(value));
        console.log('PASS native DXF dialog, Estlcam preset and R12 file');
        const result=await wc.executeJavaScript(`(async()=>{
          const entries=Object.entries(cadExamples).map(([name,s])=>new File([fromBase64(s)],name));
          await importFiles(entries,'Beispiel · DWG und STEP');
          work.advanced=true;
          calculate();
          while(worker)await new Promise(r=>setTimeout(r,50));
          return [parts.length,result?.sheets?.flat().length||0,variants.length];
        })()`);
        assert.equal(result[0],5);
        assert.equal(result[1],5);
        assert.ok(result[2]>=1);
        for(const [ext,source] of Object.entries({
          pdf:`await CMReports.pdf(CMReports.snapshot(true),'a4')`,
          xlsx:`CMReports.xlsx(CMReports.snapshot(true))`,
          dxf:`Exports.dxf(current(),sheetInfo(sheet),parts)`,
          svg:`Exports.svg(current(),sheetInfo(sheet),parts)`,
          csv:`Exports.csv(result.sheets,cfg,parts,sheetInfo)`,
          zip:`Exports.zip([{name:'Muster.svg',text:Exports.svg(current(),sheetInfo(sheet),parts)}])`
        })){
          target=path.join(dir,'Probe.'+ext);
          const ok=await wc.executeJavaScript(`(async()=>await download('Probe.${ext}',${source},'application/octet-stream'))()`);
          assert.ok(ok,ext);
          assert.ok((await fs.stat(target)).size>200,ext);
        }
        console.log('PASS live Electron DWG + STEP import, advanced worker and all seven file types');
        app.exit(0);
      }catch(e){console.error(e);app.exit(1);}
    });
  });
  setTimeout(()=>{console.error('Timeout in native smoke test');app.exit(1);},30000);
  require(path.resolve(process.argv.at(-1),'main.cjs'));
};
start().catch(e=>{console.error(e);app.exit(1);});
