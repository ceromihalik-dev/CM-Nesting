"""Offline STEP importer test in a real Chromium Blob Worker.

Run with Python, Playwright and a recent Chromium via CHROME_BIN.
Pass --extra to generate additional 3D fixtures using CadQuery.
"""
from pathlib import Path
import base64, json, os, runpy, sys, tempfile
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
def run():
    code=runpy.run_path(str(ROOT/'vendor/step/bundle.py'))['bundle']()
    html="""<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy"
      content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; worker-src blob:; connect-src 'none'">
      <script id="worker" type="text/plain">"""+code+"""
      self.onmessage=async e=>{
         try{postMessage(await importStep(e.data.bytes,e.data.axis));}
         catch(err){postMessage({error:err.message});}
      };
      </script><script>"""+(ROOT/'geometry.js').read_text('utf-8')+"""
      const script=document.getElementById('worker').textContent;
      const link=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
      const worker=new Worker(link);
      const G=makeGeometry();
      async function perform([base64,axis]){
        const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
        return new Promise((ok,fail)=>{
          const timeout=setTimeout(()=>fail(new Error('STEP time limit')),60000);
          worker.onerror=e=>{clearTimeout(timeout);fail(new Error(e.message));};
          worker.onmessage=e=>{
            clearTimeout(timeout);
            let d=e.data;
            if(d.error){ok(d);return;}
            let result=G.detect(d.paths);
            d.detect=result.warnings;
            d.parts=result.parts.map(p=>[p.w,p.h,p.rings.length,p.area,p.layer]);
            delete d.paths;ok(d);
          };
          worker.postMessage({bytes,axis},[bytes.buffer]);
        });
      }
      </script>"""
    with tempfile.TemporaryDirectory() as temp:
        dest=Path(temp)
        app=dest/'step-test.html'
        app.write_text(html,encoding='utf-8')
        more='--extra' in sys.argv
        if more:
            from step_examples import extra
            extra(dest)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
            ctx=browser.new_context(offline=True)
            page=ctx.new_page()
            network=[];errors=[]
            page.on('pageerror',lambda e: errors.append(str(e)))
            page.on('request',lambda r:network.append(r.url) if r.url.startswith(('http:','https:')) else None)
            page.goto(app.as_uri())
            def convert(raw,axis='auto'):
                return page.evaluate('args=>perform(args)',[base64.b64encode(raw).decode('ascii'),axis])
            def test(name,expected,axis='auto',warn=False):
                path=dest/name if (dest/name).exists() else ROOT/'demos'/name
                actual=convert(path.read_bytes(),axis)
                assert not actual.get('error'),(name,actual)
                assert not actual['detect'],(name,actual)
                assert len(actual['parts'])==len(expected),(name,actual)
                for (u,v,k),arr in zip(expected,actual['parts']):
                    x,y,count=arr[:3]
                    assert max(abs(u-x),abs(v-y))<=.021 and k==count,(name,actual)
                assert bool(actual['warnings'])==warn,(name,actual)
                return actual
            a=test('Lochplatte.step',[(320,190,6)])
            assert a['version']=='STEP AP214' and abs(a['parts'][0][3]-40289.84)<1
            b=test('Einlagen.stp',[(82,48,3),(68,68,2)])
            assert {part[4] for part in b['parts']}=={'Scheibe','Riegel'}
            test('Lochplatte.step',[(320,18,1)],'xz',True)
            test('Lochplatte.step',[(190,18,1)],'yz',True)
            test('Einlagen.stp',[(68,68,2),(82,18,1)],'xy',True)
            assert 'error' in convert(b'')
            assert 'error' in convert(b'broken step data')
            assert 'error' in convert(b'ISO-10303-21; HEADER; ENDSEC; DATA; ENDSEC; END-ISO-10303-21;')
            assert 'error' in convert(b'test','unknown')
            if more:
                blind=test('Blind.step',[(250,148,2)],warn=True)
                assert abs(blind['parts'][0][3]-(250*148-3.14159265*6**2))<.2
                test('BlindBoth.step',[(200,160,1)],warn=True)
                test('Bevel.step',[(150,90,1)],warn=True)
                test('Slots.step',[(200,150,71)])
                test('Tilted.step',[(197,89,2)],warn=True)
                test('L.step',[(140,103,1)])
                test('ThinFrame.step',[(250,170,2)])
                test('Parallel.step',[(140,103,1),(140,103,1)])
                test('Face.step',[(100,50,1)],warn=True)
                fallback=test('Ball.step',[(40,40,1)],'auto',True)
                assert 'Ersatzansicht' in fallback['info'] and 'Keine ebene' in fallback['warnings'][0]
                test('Metre.step',[(160,110,1)])
                test('Inch.step',[(101.6,50.8,1)])
                test('Ball.step',[(40,40,1)],'xy',True)
            assert not errors and not network,(errors,network)
            print('PASS STEP: offline Blob Worker, real STEP/STP, assembly, holes, XY/XZ/YZ, malformed data'+(', 12 extra 3D fixtures incl. metre and inch units, XY fallback, blind bores, counterbore, bevel, tilted part, coincident solids, perforated plate' if more else ''))
            browser.close()
if __name__=='__main__':run()
