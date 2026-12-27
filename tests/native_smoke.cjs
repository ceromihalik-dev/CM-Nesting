/* Optional smoke harness for an installed Electron runner, not part of the application. */
const {app,dialog,shell,Menu}=require('electron');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const start=async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'cmnest-test-'));
  app.setPath('userData',dir);
  const links=[];
  let beeps=0;
  shell.beep=()=>beeps++;
  // Exercise the real Electron request/response path. Only the next release
  // is synthetic. No network request, download or launch is allowed here.
  const source=path.resolve(process.argv.at(-1));
  const pkg=require(path.join(source,'package.json'));
  const next=pkg.version.replace(/\d+$/,n=>String(+n+1));
  const updateModule=path.join(source,'updates-ui.cjs'),factory=require(updateModule);
  const backend={current:pkg.version,cleanup:async()=>{},
    latest:async()=>({version:next,size:152600000}),
    download:()=>{throw Error('Unexpected download');}};
  await fs.writeFile(path.join(dir,'update-check-disabled'),'off\n');
  require.cache[updateModule].exports=options=>factory({...options,platform:'win32',
    app:{isPackaged:true,getPath:()=>dir},backend});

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
        assert.equal(await wc.executeJavaScript("startPage.visible()"),true);
        await wc.executeJavaScript("$('leaveHome').click()");
        const stats=await wc.executeJavaScript('document.getElementById("stats").innerText');
        assert.match(stats,/14\s*\/\s*14/);
        const api=await wc.executeJavaScript('typeof window.desktopAPI.save');
        assert.equal(api,'function');
        const evaluate=script=>wc.executeJavaScript(script);
        const waitFor=async expression=>{
          for(let i=0;i<150;i++){
            if(await evaluate(expression))return;
            await new Promise(resolve=>setTimeout(resolve,25));
          }
          throw Error('Timed out waiting for '+expression);
        };
        const notice="!!$('desktopNotice')";
        const answer=index=>evaluate(`$('desktopNotice').querySelector('[data-answer="${index}"]').click()`);
        await evaluate("$('checkUpdates').click()");
        await waitFor(notice);
        const offer=await evaluate("[$('desktopNotice').dataset.kind,$('noticeTitle').textContent,document.activeElement.dataset.answer]");
        assert.deepEqual(offer,['offer','CM Nesting '+next+' ist verfügbar.','1']);
        assert.equal(beeps,1);
        await evaluate("$('noticeTone').click()");
        await waitFor("!$('noticeTone').disabled && !$('noticeTone').checked");
        assert.equal(Menu.getApplicationMenu().getMenuItemById('sounds').checked,false);
        assert.equal(await fs.readFile(path.join(dir,'notification-sounds-disabled'),'utf8'),'off\n');
        await answer(1);
        await waitFor("!$('checkUpdates').disabled");
        console.log('PASS custom update offer, postpone, shared mute setting and saved preference');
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
        const diskTitle='Geänderte Zeichnung · Prüflauf';
        await fs.writeFile(target,JSON.stringify({...json,title:diskTitle}));
        await evaluate("$('homeButton').click()");
        await waitFor("!!document.querySelector('.homeCard img')");
        await evaluate("document.querySelector('.homeCard').click()");
        await waitFor("!batch&&!startPage.visible()&&$('title').value==='Geänderte Zeichnung · Prüflauf'");
        assert.equal(await evaluate('result.sheets[0].length'),14);
        console.log('PASS Electron start page, native save and reopening the current on-disk project');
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
        await evaluate("changed=true;activateTab(1);changed=true;$('title').value='Projekt B';renderTabs();$('checkUpdates').click()");
        await waitFor(notice);
        await answer(0);
        await waitFor("$('desktopNotice')?.dataset.kind==='info'");
        assert.match(await evaluate("$('noticeTitle').textContent"),/Projekte speichern/);
        await answer(0);
        await waitFor("!$('checkUpdates').disabled");
        win.close();
        await waitFor(notice);
        win.close();
        await new Promise(resolve=>setTimeout(resolve,60));
        assert.equal(await evaluate("document.querySelectorAll('#desktopNotice .noticeFiles li').length"),2);
        assert.equal(await evaluate('document.activeElement.dataset.answer'),'0');
        await answer(0);
        assert(await evaluate("!$('desktopNotice') && unsavedProjects() && tabsOpen.length===2"));
        win.close();
        await waitFor(notice);
        assert.equal(beeps,1);
        win.once('closed',()=>{
          console.log('PASS real close retry, two unsaved tabs, update deferral, cancellation, discard and muted dialogs');
          app.exit(0);
        });
        await answer(1);
      }catch(e){console.error(e);app.exit(1);}
    });
  });
  setTimeout(()=>{console.error('Timeout in native smoke test');app.exit(1);},45000);
  require(path.resolve(process.argv.at(-1),'main.cjs'));
};
start().catch(e=>{console.error(e);app.exit(1);});
