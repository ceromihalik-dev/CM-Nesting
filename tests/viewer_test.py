"""Test the 3D inspector and STEP worker in a standalone, offline Chromium page.
Use CHROME_BIN for a local browser. Optional VIEWER_SHOTS points to a screenshot directory.
"""
import base64
import os
from pathlib import Path
import runpy
import tempfile
import sys

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
def contents(path):
    return (root/path).read_text(encoding="utf-8")

def bundle(which):
    return runpy.run_path(str(root/'vendor'/which/'bundle.py'))['bundle']()

def harness():
    return """<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy"
      content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; worker-src blob:; connect-src 'none'">
      <style>"""+contents('style.css')+'\n'+contents('viewer.css')+"""</style><body>
      <script id="worker" type="text/plain">"""+bundle('step')+"""
      self.onmessage=async e=>{
         try{postMessage(await importStep(e.data.bytes,e.data.axis,e.data.opts));}
         catch(err){postMessage({error:err.message});}
      };
      </script><script>"""+contents('geometry.js')+'\n'+bundle('viewer')+'\n'+contents('viewer.js')+"""
      const script=document.getElementById('worker').textContent;
      const link=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
      const worker=new Worker(link),G=makeGeometry();
      let sheet=0,files=[],errors=[],saved=null;
      const parts=[{name:'Rahmen',color:['#bb77ff']},{name:'Füllung',color:['#55bb99']}];
      const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
      const board=[
        {id:0,copy:0,x:10,y:10,angle:0,s:{w:300,h:170,rings:[rect(0,0,300,170),rect(35,25,230,120)]}},
        {id:1,copy:0,x:55,y:45,angle:90,s:{w:60,h:100,rings:[rect(0,0,60,100)]}},
      ];
      function sheetInfo(){return {w:320,h:190,thickness:18,material:'Eiche'};}
      function current(){return board;}
      function toast(msg){errors.push(msg);}
      async function perform(i,opts={}){
        const bytes=Uint8Array.from(atob(files[i].bytes),c=>c.charCodeAt(0));
        return new Promise((ok,fail)=>{
          const timeout=setTimeout(()=>fail(new Error('STEP time limit')),60000);
          worker.onerror=e=>{clearTimeout(timeout);fail(new Error(e.message));};
          worker.onmessage=e=>{clearTimeout(timeout);ok(e.data);};
          worker.postMessage({bytes,axis:'auto',opts},[bytes.buffer]);
        });
      }
      async function previewStep(i){
        const {visible,faces}=files[i],data=await perform(i,{preview:true,visible,faces});
        if(data.error)throw Error(data.error);
        return data;
      }
      async function applyStepSelection(i,opts){
        const d=await perform(i,opts);
        if(d.error)throw Error(d.error);
        Object.assign(files[i],opts);
        const ps=G.detect(d.paths).parts.map(p=>[p.w,p.h,p.rings.length,p.layer]);
        saved={...opts,ps,details:d.details};
      }
      function pixel(x,y){
        const can=document.querySelector('#cm3d canvas');
        return [...can.getContext('2d').getImageData(can.width*x,can.height*y,1,1).data];
      }
      function fingerprint(){
        const c=document.querySelector('#cm3d canvas'),a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        let s=0;for(let i=0;i<a.length;i+=484)s=(s*31+a[i]+a[i+1]+a[i+2]+a[i+3])|0;
        return s;
      }
      </script>"""

def run():
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        app=Path(temp)/'viewer.html'
        app.write_text(harness(),encoding='utf-8')
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'),args=['--disable-gpu'])
        ctx=browser.new_context(offline=True,viewport={'width':1366,'height':768})
        page=ctx.new_page()
        page.set_default_timeout(4000)
        network=[];errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('request',lambda r:network.append(r.url) if r.url.startswith(('http:','https:')) else None)
        page.goto(app.as_uri())
        raw=[dict(name=name,bytes=base64.b64encode((root/'demos'/name).read_bytes()).decode('ascii')) for name in ['Lochplatte.step','Einlagen.stp']]
        extra_cases='--extra' in sys.argv
        if extra_cases:
            from step_examples import extra
            extra(Path(temp))
            for name in ['Blind.step','Tilted.step','Ball.step']:
                raw.append(dict(name=name,bytes=base64.b64encode((Path(temp)/name).read_bytes()).decode('ascii')))
        page.evaluate('args=>{files=args}',raw)
        page.evaluate("files[0].name='Rahmen <img src=x onerror=alert()> .step'")
        def draw():
            page.evaluate("()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(1))))")
            assert not page.evaluate('errors') and not errors,(page.evaluate('errors'),errors)
        def click(s):
            page.locator(s).click()
            draw()
        def view(name):
            click('[data-view="'+name+'"]')
        def shot(name):
            if 'VIEWER_SHOTS' in os.environ:
                page.screenshot(path=str(Path(os.environ['VIEWER_SHOTS'])/(name+'.png')))
        def start(i):
            page.evaluate("i=>openViewer(i)",i);draw()
            assert page.locator('#cm3d[open]').count()==1
            assert not page.locator('#cm3d img').count()
        def close():
            page.keyboard.press('Escape');draw()
            assert page.locator('#cm3d').count()==0
        def apply():
            page.evaluate('saved=null')
            click('#v3apply')
            page.evaluate('''async()=>{for(let i=0;i<100&&!saved&&!errors.length;i++)await new Promise(ok=>setTimeout(ok,40))}''')
            draw()
            return page.evaluate('saved')
        def canvas_point(x,y,move=False):
            b=page.locator('#cm3d canvas').bounding_box()
            pos=[b['x']+b['width']*x,b['y']+b['height']*y]
            if move:page.mouse.move(*pos)
            else:page.mouse.click(*pos)
            draw()
        def check_fit():
            assert page.evaluate("""()=>{
              const el=document.querySelector('#v3apply'),d=document.querySelector('#cm3d');
              return el.getBoundingClientRect().bottom<=d.getBoundingClientRect().bottom+1&&d.scrollWidth<=d.clientWidth+1;
            }""")
        start(0)
        shot('step')
        check_fit()
        assert '320 × 190 × 18 mm' in page.inner_text('#v3dims'),page.inner_text('#v3dims')
        before=page.evaluate('fingerprint()')
        canvas_point(.5,.4,True)
        page.mouse.down()
        canvas_point(.59,.59,True)
        page.mouse.up();draw()
        assert page.evaluate('fingerprint()')!=before
        page.mouse.wheel(0,-200);draw()
        draw();assert page.inner_text('#v3scale')!='100 %'
        click('#v3fit')
        assert page.inner_text('#v3scale')=='100 %'
        click('#v3in');assert page.inner_text('#v3scale')=='125 %'
        click('#v3out')
        view('top')
        assert page.evaluate('pixel(.5,.5)[3]')==0
        assert page.evaluate('pixel(.5,.2)[3]')==255
        click('#v3pick')
        canvas_point(.5,.2,True)
        assert page.evaluate('pixel(.5,.2)[1] > pixel(.5,.2)[0]')
        canvas_point(.5,.2)
        assert page.input_value('#v3plane')!=''
        view('cut');shot('cut')
        assert page.evaluate('pixel(.5,.5)[3]')==0
        assert page.evaluate('pixel(.5,.24)[3]')>0
        first=apply()
        assert first['ps'][0][:3]==[320,190,6],first
        start(0)
        assert page.input_value('#v3plane')==str(first['faces']['0'])
        click('#v3reset')
        assert page.input_value('#v3plane')==''
        view('front')
        click('#v3pick')
        canvas_point(.5,.5)
        assert page.inner_text('#v3dims')=='320 × 18 × 190 mm',page.inner_text('#v3dims')
        side=apply()
        assert side['ps'][0][:3]==[320,18,1] and side['details'][0]['depth']==190,side
        start(0)
        view('side');click('#v3pick');canvas_point(.5,.5)
        assert page.inner_text('#v3dims')=='190 × 18 × 320 mm'
        click('#v3pick');page.keyboard.press('Escape')
        assert page.is_visible('#cm3d')
        close()
        start(1)
        assert page.locator('.v3row').count()==2
        shot('assembly')
        click('.v3row[data-id="1"] button')
        click('#v3solo')
        assert page.inner_text('#v3count')=='1 / 2 sichtbar'
        click('.v3row[data-id="1"] input')
        assert page.is_disabled('#v3apply')
        click('#v3all')
        click('.v3row[data-id="0"] input')
        one=apply()
        assert one['visible']==[1] and len(one['ps'])==1 and one['details'][0]['mesh']==1,one
        start(1)
        assert not page.is_checked('.v3row[data-id="0"] input')
        click('#v3all')
        assert len(apply()['ps'])==2
        for opts in [{'visible':[]},{'visible':[2]},{'visible':[.2]},{'faces':{'0':99999}},{'faces':{'0':-1}}]:
            assert page.evaluate("opts=>perform(0,opts).then(x=>x.error)",opts)
        # Only the support face, not the inner walls, can become the machining plane.
        interior=page.evaluate('''async()=>{const m=(await previewStep(0)).meshes[0];
            return m.planar.find(f=>{
                const v=f.axes[2],i=3*f.vertex,p=m.position;
                const z0=v[0]*p[i]+v[1]*p[i+1]+v[2]*p[i+2];
                let lo=false,hi=false;
                for(let j=0;j<p.length;j+=3){
                    const z=v[0]*p[j]+v[1]*p[j+1]+v[2]*p[j+2];
                    lo||=z<z0-.001;hi||=z>z0+.001;
                }
                return lo&&hi;
            }).id;
        }''')
        assert 'Körper' in page.evaluate("f=>perform(0,{faces:{0:f}}).then(x=>x.error)",interior)
        start(0)
        page.select_option('#v3plane',str(interior));draw()
        assert 'außen' in page.inner_text('#v3hint')
        close()
        if extra_cases:
            start(2);view('top');click('#v3pick')
            # Pocket floor of the blind drilling on top left.
            box=page.locator('#cm3d canvas').bounding_box()
            scale=min(box['width']*.86/250,box['height']*.73/148)
            canvas_point(.5-65*scale/box['width'],.5-30*scale/box['height'])
            assert 'außen' in page.inner_text('#v3hint')
            canvas_point(.5,.2)
            result=apply()
            assert result['ps'][0][:3]==[250,148,2],result
            start(3)
            for i in [1,2]:
                choice=page.locator('#v3plane option').nth(i).get_attribute('value')
                page.select_option('#v3plane',choice);draw()
                assert page.inner_text('#v3dims')=='197 × 89 × 12 mm'
                view('cut')
            tilted=apply()
            assert tilted['ps'][0][:3]==[197,89,2],tilted
            start(4)
            assert page.is_disabled('#v3pick') and page.is_disabled('#v3plane')
            close()
        page.evaluate("openBoard3D()");draw()
        check_fit();shot('wood')
        assert page.input_value('#v3finish')=='oak'
        assert '300 × 170 × 18 mm' in page.inner_text('#v3dims')
        view('top')
        assert page.evaluate('pixel(.5,.5)[3]')==0
        assert page.evaluate('pixel(.35,.5)[3]')==255
        canvas_point(.35,.5)
        assert 'Füllung' in page.inner_text('#v3label')
        click('.v3row[data-id="1"] input')
        assert page.evaluate('pixel(.35,.5)[3]')==0
        click('#v3all');click('#v3frame')
        hashes=set()
        for mat in ['birch','walnut','oak','plastic','mdf','metal','colors']:
            page.select_option('#v3finish',mat);draw()
            hashes.add(page.evaluate('fingerprint()'))
        assert len(hashes)==7,hashes
        view('iso');page.evaluate("document.documentElement.classList.add('light')")
        page.set_viewport_size(dict(width=1024,height=640));draw();check_fit();shot('light')
        click('#v3apply')
        start(1);check_fit();close()
        page.evaluate('files[0].edited=[{}];saved=null')
        start(0)
        click('#v3apply');assert page.is_visible('#v3warning')
        click('#v3warning button[autofocus]')
        assert page.is_visible('#cm3d') and not page.evaluate('saved')
        click('#v3apply');click('#v3replace')
        assert not page.is_visible('#cm3d')
        assert not errors and not network,(errors,network)
        print('PASS 3D offline: real STEP face clicks, depth and openings, orbit, zoom, body selection, persistence, invalid options, wood board with nested part, seven materials, light and dark layout.')
        browser.close()

if __name__=='__main__':run()
