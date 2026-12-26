"""Exercise the same keep-outs in the editor, 3D overlay, solver and workbook."""
from pathlib import Path
from io import BytesIO
import json
import math
import os
import sys
import openpyxl
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
APP=(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'win/cm-nesting.html').resolve()

def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        p=browser.new_page(locale='de-DE',viewport={'width':1366,'height':830},offline=True)
        p.set_default_timeout(12000)
        err=[]
        p.on('pageerror',lambda e:err.append(str(e)))
        p.goto(APP.as_uri())
        js=p.evaluate
        def ready():
            p.locator('#busy').wait_for(state='hidden',timeout=30000)
            assert not err,err
            assert not p.is_visible('#modal'),p.inner_text('#modalBody')
        def choose(kind):
            p.select_option('#zoneNewShape',kind)
        def values(i,**fields):
            for k,v in fields.items():
                p.fill('#'+k+str(i),str(v))
        def point(x,y):
            b=p.locator('#zoneDeck').bounding_box()
            return b['x']+x*b['width']/1200,b['y']+y*b['height']/800
        def add(kind):
            choose(kind)
            p.click('#addZone')
        def frame():
            js('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1))))')
        def transparency():
            return js("""()=>{
                const c=document.querySelector('#cm3d canvas');
                const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
                let n=0;
                for(let i=3;i<a.length;i+=4)if(a[i]>110&&a[i]<125)n++;
                return n;
            }""")

        ready()
        p.click('#zonesButton')
        add('rect')
        values(0,x=90,y=150,w=170,h=90,angle=31,clearance=14,height=75)
        assert '22 mm' in p.inner_text('#zoneTotal')
        p.click('#zoneCopy')
        assert p.input_value('#angle1')=='31'
        p.click('#zoneFlipX');p.click('#zoneFlipY')
        expected=1200-90-2*(170*math.cos(math.radians(31))+90*math.sin(math.radians(31)))-22
        assert abs(float(p.input_value('#x1'))-expected)<.001
        assert p.input_value('#height1')=='75'
        p.click('#zoneRemove')
        add('circle')
        values(1,x=540,y=96,w=146)
        assert p.is_disabled('#h1') and p.input_value('#h1')=='146'
        p.select_option('#zone1','Ast')
        assert p.input_value('#height1')=='0'
        add('ellipse')
        values(2,x=930,y=105,w=180,h=92,angle=54,height=35)
        choose('polygon')
        for u,v in [(290,450),(420,422),(490,570),(345,525),(340,672)]:
            p.mouse.click(*point(u,v))
        assert p.is_disabled('#modalButtons .primary')
        p.click('#zoneFinish')
        assert p.locator('.zonePoint').count()==5
        p.select_option('#zone3','Fehlstelle')
        p.click('#zoneLibrary')
        p.fill('#zoneName','Pratzen und Äste')
        p.click('#zoneStore')
        assert p.locator('#zoneSaved option').count()==1
        p.click('#zoneLibrary')
        p.click('#zone3D')
        frame()
        assert p.locator('#v3markers span').count()>=3
        assert p.locator('.v3zone').count()==4
        p.uncheck('#v3heights');frame()
        assert p.locator('#v3markers span').count()==0
        p.check('#v3fade');frame()
        assert transparency()>300
        p.check('#v3heights');p.click('#v3close')
        p.click('#modalButtons .primary')
        ready()
        assert js('work.zones.map(z=>z.shape)')==['rect','circle','ellipse','polygon']
        print('PASS rotated clamp, clearance, copy, mirror, circle, ellipse, free polygon, translucent 3D and Z labels.')

        assert js("""()=>{
          const z={type:'Ast',shape:'circle',x:50,y:50,w:100,h:100,clearance:3};
          const c={w:300,h:300,gap:5,margin:0};
          const tile=G.shape({rings:[[[0,0],[4,0],[4,4],[0,4]]]},0,false);
          const valid=(entry,x,y)=>G.valid(tile,x,y,zoneShapes({zones:[entry]}),c);
          const bad={...z,shape:'polygon',points:[[0,0],[1,1],[1,0],[0,1]]};
          return valid(z,50,50)&&!valid(z,96,98)&&!valid(z,157.99,98)&&valid(z,158,98)&&
            !validZone(bad,300,300)&&!validZone({...z,h:55},300,300)&&!validZone({...z,clearance:-1},300,300);
        }""")
        js("work.seconds=2;work.alternatives=1;work.advanced=true;render()")
        p.click('#run');ready()
        assert js("""()=>result.sheets.length&&result.sheets.every((L,i)=>L.every(
          a=>G.valid(a.s,a.x,a.y,zoneShapes(sheetInfo(i)),cfg)))""")
        assert p.locator('#stage [data-obstacle]').count()==4
        with p.expect_download() as save:p.click('#save')
        project=json.loads(save.value.path().read_bytes())
        js('async data=>loadProject(new Blob([JSON.stringify(data)]))',project)
        ready()
        assert js('work.zones')==project['work']['zones']
        p.click('#openReports');p.check('input[value=xlsx]')
        with p.expect_download() as save:p.click('#modalButtons .primary')
        rows=openpyxl.load_workbook(BytesIO(save.value.path().read_bytes()))['Sperrflächen']
        assert rows['G2'].value==75 and rows['H2'].value=='Rechteck' and rows['K2'].value==22
        assert rows['L2'].value>170 and rows['M2'].value>90 and rows['H5'].value=='Polygon'
        assert rows['N5'].value.count('/')==5
        print('PASS polygon validation, round corner clearance, worker and 2D plan, save, reopen, Excel bounds, nominal sizes and vertices.')

        p.reload();ready()
        p.set_viewport_size({'width':980,'height':620})
        p.click('#zonesButton');p.click('#zoneLibrary');p.click('#zoneLoad')
        assert p.locator('#zoneSelect option').count()==4
        assert js("$('modalBody').scrollWidth===$('modalBody').clientWidth")
        p.click('#zoneDelete');p.click('#zoneDelete')
        assert p.is_disabled('#zoneLoad')
        p.click('#close')
        assert js('work.zones.length')==0
        assert not err,err
        print('PASS templates survive restart, load, delete confirmation and project cancellation.')
        browser.close()

if __name__=='__main__':main()
