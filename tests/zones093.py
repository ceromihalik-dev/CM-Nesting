"""Offline regression for 2D keep-outs, isolated stock and 3D obstacles."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
APP=(ROOT/'win/cm-nesting.html').as_uri()


def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        p=browser.new_page(offline=True,locale='de-DE',viewport={'width':1024,'height':660})
        p.set_default_timeout(10000)
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.goto(APP)
        js=p.evaluate
        def apply():
            p.click('#modalButtons .primary')
        def drag(a,b):
            p.mouse.move(*a)
            p.mouse.down()
            p.mouse.move(*b,steps=6)
            p.mouse.up()
        def field(name):
            return float(p.input_value('#'+name+'0'))
        def point(x,y):
            r=p.locator('#zoneDeck').bounding_box()
            return r['x']+x*r['width'],r['y']+y*r['height']
        def image():
            js("()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(1))))")
            return js("""()=>{
              const el=document.querySelector('#cm3d canvas'),w=el.width,h=el.height;
              const pixels=el.getContext('2d').getImageData(0,0,w,h).data;
              let yellow=0,black=0,border=0;
              for(let i=0;i<w*h;i++){
                const k=i*4;
                if(pixels[k+3]<255)continue;
                if(pixels[k]>155&&pixels[k+1]>125&&pixels[k+2]<22)yellow++;
                if(pixels[k]<32&&pixels[k+1]<32&&pixels[k+2]<32)black++;
                if(i%w===0||i%w===w-1||i<w||i>=w*(h-1))border++;
              }
              return [yellow,black,border];
            }""")

        p.click('#zonesButton')
        drag(point(.1,.2),point(.35,.5))
        assert abs(field('x')-120)<6 and abs(field('y')-160)<6
        assert abs(field('w')-300)<6 and abs(field('h')-240)<6
        drag(point(.2,.3),point(.5,.4))
        assert abs(field('x')-480)<9 and abs(field('y')-240)<9
        grip=p.locator('.zoneGrip').bounding_box()
        pos=(grip['x']+grip['width']/2,grip['y']+grip['height']/2)
        drag(pos,(pos[0]+15,pos[1]+18))
        assert field('w')>310 and field('h')>250
        p.select_option('#zone0','Ast')
        assert field('height')==0
        p.fill('#height0','-1')
        assert p.is_disabled('#modalButtons .primary') and p.is_disabled('#zone3D')
        p.fill('#height0','0')
        p.fill('#x0','1199')
        assert p.is_disabled('#modalButtons .primary')
        p.fill('#x0','150')
        p.click('#zoneSplit')
        assert p.is_disabled('#zoneSplit')
        assert p.locator('#zoneStock option').count()==2
        p.click('#close')
        assert js('work.zones.length===0&&work.baseQty===500&&work.stocks.length===0')
        p.click('#zonesButton')
        p.click('#addZone')
        p.select_option('#zone0','Ast')
        p.click('#zoneSplit')
        apply()
        assert js('work.zones.length===0&&work.baseQty===499&&work.stocks[0].qty===1&&work.stocks[0].zones[0].height===0')
        print('PASS draw, move, resize, invalid entries, cancel and split one plate from a batch.')

        p.reload()
        p.click('#zonesButton')
        p.click('#addZone')
        for k,v in [('x','310.25'),('y','240.75'),('w','155.5'),('h','140'),('height','1250')]:
            p.fill('#'+k+'0',v)
        p.click('#zone3D')
        assert '1.250' in p.inner_text('#v3detail')
        for view in ['top','front','side','iso']:
            p.click('[data-view="'+view+'"]')
            yellow,black,border=image()
            assert min(yellow,black)>30 and not border,(view,yellow,black,border)
        el=p.locator('#cm3d canvas').bounding_box()
        a=(el['x']+el['width']/2,el['y']+el['height']/2)
        drag(a,(a[0]+150,a[1]+70))
        assert image()[2]==0
        p.click('#v3close')
        p.fill('#height0','45.5')
        apply()
        assert js('!result&&work.zones[0].height===45.5')
        p.click('#board3D')
        assert p.locator('.v3zone').count()==1
        p.click('#v3close')
        print('PASS height from top face, striped 3D solid, camera fit and pre-nesting preview.')

        js('work.seconds=3;work.alternatives=1')
        p.click('#run')
        p.locator('#busy').wait_for(state='hidden',timeout=20000)
        assert not p.is_visible('#modal'),p.inner_text('#modalBody')
        assert js('result.sheets.length>0&&result.sheets.every((L,i)=>L.every(a=>G.valid(a.s,a.x,a.y,zoneShapes(sheetInfo(i)),cfg)))')
        assert js('''()=>{
          const z=work.zones[0],s=G.shape({rings:[[[0,0],[5,0],[5,5],[0,5]]]},0,false);
          return !fits(s,z.x+2,z.y+2,null);
        }''')
        p.click('#stage [data-obstacle="0"]')
        assert field('height')==45.5 and field('x')==310.25
        p.fill('#height0','70')
        before=js('encodePlan()')
        apply()
        assert js('encodePlan()')==before
        p.click('#board3D')
        assert '70 mm' in p.inner_text('#v3detail')
        assert image()[0]>30
        p.click('#v3close')
        with p.expect_download() as save:
            p.click('#save')
        project=json.loads(save.value.path().read_bytes())
        assert project['work']['zones'][0]['height']==70
        assert js('''async raw=>{
          await loadProject(new Blob([JSON.stringify(raw)]));
          return work.zones[0].height===70&&!modal.open;
        }''',project)
        project['work']['zones'][0]['type']='Spannpratze'
        del project['work']['zones'][0]['height']
        assert js('''async raw=>{
          await loadProject(new Blob([JSON.stringify(raw)]));
          return work.zones[0].height===undefined&&!modal.open;
        }''',project)
        p.click('#board3D')
        assert 'bündig' in p.inner_text('#v3detail')
        p.click('#v3close')
        assert js('''()=>{
          const frame=G.shape({rings:[
            [[0,0],[100,0],[100,100],[0,100]],
            [[20,20],[80,20],[80,80],[20,80]]]},0,true);
          const test=(x,w)=>G.valid(frame,10,10,zoneShapes({zones:[{x,y:45,w,h:20}]}),
            {w:120,h:120,margin:5,gap:5});
          return test(35,40)&&!test(34.9,40)&&!test(45,50)&&!test(15,5);
        }''')
        p.fill('#w','400')
        assert p.is_disabled('#save') and p.is_disabled('#run')
        assert 'Sperrfläche' in p.inner_text('#invalid')
        p.click('#zonesButton')
        p.fill('#x0','90')
        apply()
        assert p.is_enabled('#save') and p.is_enabled('#run')
        assert not errors,errors
        print('PASS nesting, manual placement, height-only edit, legacy zones, aperture clearance, resized sheet.')
        browser.close()


if __name__=='__main__':
    main()
