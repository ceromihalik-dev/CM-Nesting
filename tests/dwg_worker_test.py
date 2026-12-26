"""Offline viewer, JS worker and CAD geometry checks. Set CHROME_BIN if needed.
Optionally pass --matrix /path/to/libredwg/test/test-data (upstream fixtures).
"""
from pathlib import Path
import base64, json, os, runpy, tempfile, argparse
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--matrix',type=Path)
    args=parser.parse_args()
    js=runpy.run_path(str(ROOT/'vendor/dwg/bundle.py'))['bundle']()
    js+="""
    self.onmessage=async e=>{
      try{postMessage(await importDwg(new Uint8Array(e.data)))}
      catch(e){postMessage({failure:e.message,stack:e.stack})}
    };
    """
    html="""<!doctype html><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; worker-src blob:; connect-src 'none'">
    <script>
    """+(ROOT/'dxf.js').read_text(encoding='utf-8')+'\n'+(ROOT/'geometry.js').read_text(encoding='utf-8')+"""
    const code="""+json.dumps(js)+""";
    function decode(data){
      return new Promise(resolve=>{
        const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
        const worker=new Worker(url);
        function done(payload){
          worker.terminate(); URL.revokeObjectURL(url);
          clearTimeout(timer); resolve(payload);
        }
        const timer=setTimeout(()=>done({failure:'timeout'}),12000);
        worker.onerror=e=>done({failure:e.message+' @ line '+e.lineno});
        worker.onmessage=e=>{
          const {dxf,version,warnings,failure}=e.data;
          if(failure)return done(e.data);
          const input=readDXF(dxf),res=makeGeometry().detect(input.paths);
          return done({unit:input.unit,version,issues:[...warnings,...input.warnings,...res.warnings],paths:input.paths.length,
             parts:res.parts.map(p=>[p.w,p.h,p.rings.length,p.layer])});
        };
        worker.postMessage(Uint8Array.from(atob(data),x=>x.charCodeAt(0)).buffer);
      });
    }
    </script>"""
    with tempfile.TemporaryDirectory() as work, sync_playwright() as pw:
        app=Path(work)/'index.html'
        app.write_text(html,encoding='utf-8')
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        page=browser.new_page()
        traffic=[];errors=[]
        page.on('request',lambda r:traffic.append(r.url) if not r.url.startswith(('file:','blob:')) else None)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(app.as_uri())
        def decode(data):
            return page.evaluate('data=>decode(data)',base64.b64encode(data).decode('ascii'))
        for label,version,width,height,paths in [('Rahmen','AC1015',360,240,6),('Griff','AC1032',240,120,16)]:
            item=decode((ROOT/'demos'/(label+'.dwg')).read_bytes())
            assert item.get('version')==version,item
            assert not item['issues'] and item['unit']=='mm' and item['paths']==paths,item
            assert len(item['parts'])==1,item
            w,h,n,l=item['parts'][0]
            assert l==label and abs(w-width)<0.0001 and abs(h-height)<0.0001 and n==6,item
            print('PASS: DWG worker',label,item)
        for malformed in [b'',b'0\nEOF\n',b'AC1032'+bytes(120)]:
            item=decode(malformed)
            assert 'failure' in item and 'DWG' in item['failure'],item
        if args.matrix:
            for year in (2000,2004,2007,2010,2013,2018):
                item=decode((args.matrix/str(year)/'Polygon.dwg').read_bytes())
                assert item.get('unit')=='in' and len(item['parts'])==1,item
                assert abs(item['parts'][0][0]-323.91215059)<0.0001,item
                print('PASS: DWG',year,item['version'],'inch to mm')
        assert not traffic and not errors,(traffic,errors)
        browser.close()
        print('PASS: malformed DWG rejected, worker ran offline without network requests')
if __name__=='__main__':main()
