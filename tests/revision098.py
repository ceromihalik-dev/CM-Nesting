"""Non-destructive source revisions, placement stability and opaque local links."""
from pathlib import Path
import os,sys,time
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
APP=(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'win/cm-nesting.html').resolve()

def drawing(width,base=True,extra=False):
    first='<g id="Wand"><rect width="100" height="70"/></g>' if base else ''
    added='<g id="Stift"><rect x="2500" width="21" height="23"/></g>' if extra else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="2800mm" height="200mm" viewBox="0 0 2800 200">{first}<g id="Fuß"><rect x="120" width="{width}" height="60"/></g>{added}</svg>'

def upload(value,name='Holz.svg'):
    return {'name':name,'mimeType':'application/octet-stream','buffer':value.encode() if isinstance(value,str) else value}

def test():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        errors=[]
        def create(mock=None):
            p=browser.new_page(viewport={'width':1260,'height':768},locale='de-DE',offline=True)
            p.set_default_timeout(12000)
            p.on('pageerror',lambda e: errors.append(str(e)))
            if mock:p.add_init_script(mock)
            p.goto(APP.as_uri())
            return p
        p=create()
        js=p.evaluate
        def wait(expr,timeout=30000):
            deadline=time.monotonic()+timeout/1000
            while not p.evaluate(expr):
                if time.monotonic()>deadline:raise AssertionError((expr,errors,p.inner_text('#modalBody')))
                p.wait_for_timeout(40)
        def ready():
            wait('!batch && !worker',timeout=30000)
        def preview(value):
            p.click('#cadRevision')
            p.select_option('#revSource','0')
            p.set_input_files('#revInput',upload(value))
            ready()
            assert p.is_visible('#revPreview'),p.inner_text('#modalBody')
            assert p.locator('#revPreview .revNew path').count()
            assert p.locator('#revPreview .revOld path').count()
        def accept():
            p.click('#modalButtons .primary');ready()
            assert not p.is_visible('#modal'),p.inner_text('#modalBody')
        p.set_input_files('#cad',upload(drawing(40)));ready()
        js("""()=>{
            Object.assign(parts[1],{name:'Sockel',qty:2,materialId:'m0',step:180});
            work.seconds=1;cfg.w=460;cfg.h=210;setControls();
            result=decodePlan({sheets:[[
              {id:0,copy:0,x:115,y:16,angle:0,locked:true},
              {id:1,copy:0,x:20,y:16,angle:0},
              {id:1,copy:1,x:20,y:100,angle:0}
            ]],missing:[]},parts,cfg);setMode('plan')
        }""")
        before=js('projectJSON()')
        preview(drawing(120,True,True))
        p.select_option('#revWhich','0')
        assert p.input_value('#revMatch')=='1',p.inner_text('#revFacts')
        assert 'Sockel' in p.inner_text('#revFacts')
        p.select_option('#revMatch','-1')
        p.click('#close')
        assert js('projectJSON()')==before
        preview(drawing(40,False));expect(p.locator('#modalButtons .primary')).to_be_disabled()
        p.click('#close');assert js('projectJSON()')==before
        p.click('#cadRevision');p.set_input_files('#revInput',upload('<svg/>'));ready()
        assert p.is_visible('#modal') and js('projectJSON()')==before
        p.click('#close')
        preview(drawing(1800));p.click('#modalButtons .primary');ready()
        assert p.is_visible('#modal') and js('projectJSON()')==before
        p.click('#close')
        print('PASS invalid, oversized, removed lock and canceled revision preserve project')
        preview(drawing(120,True,True));accept()
        assert js('parts.map(p=>[p.name,p.qty,p.w,p.materialId,p.step])')[0]==['Sockel',2,120,'m0',180]
        assert js('count()===4 && !result.missing.length && !!decodePlan(encodePlan(),parts,cfg)')
        assert js('result.sheets.flat().filter(a=>a.locked).map(a=>[a.id,a.x,a.y,a.angle])')==[[1,115,16,0]]
        assert js('result.sheets[0].some(a=>a.id===0&&a.copy===1&&a.x===20&&a.y===100&&!a.locked)')
        assert js('result.sheets[0].every(a=>a.id!==0||a.copy!==0||a.x!==20||a.y!==16)')
        saved=js('projectJSON()')
        js('data=>loadProject(new Blob([data]))',saved);ready()
        assert js('projectJSON()')==saved
        p.click('#versions098');p.wait_for_selector('[data-ah-open]')
        assert 'Vor CAD-Aktualisierung' in p.inner_text('#ahRows')
        p.click('[data-ah-open]');wait('!batch && parts.length===2')
        assert js('parts[1].w===40 && parts[1].qty===2 && result.sheets[0][0].locked')
        print('PASS CAD remapping after reorder, metadata, temporary locks, incremental plan, save and archive restore')
        p=create("""window.stamp='a';window.calls=[];window.desktopAPI={onAction(){},cadRevision:async(action,key)=>{
            calls.push([action,key]);
            if(action==='check')return stamp;
            if(action==='pick'||action==='read')return {key:'private-token',stamp,name:'Holz.svg',data:new TextEncoder().encode(window.dwg)};
            return true;
        }};""")
        js=p.evaluate
        js('v=>window.dwg=v',drawing(40))
        p.set_input_files('#cad',upload(drawing(40)));ready()
        p.click('#cadRevision');p.check('#revLink');p.click('#modalButtons .primary');ready()
        wait("calls.some(c=>c[0]==='link')")
        js('v=>{window.dwg=v;stamp="b";return cadRevision098.check()}',drawing(60))
        p.wait_for_selector('#cadRevision.revChanged')
        assert not js("calls.some(c=>c[0]==='read')") and js('parts[1].w')==40
        p.click('#cadRevision');p.click('#revRead');ready();accept()
        assert js('parts[1].w')==60 and 'private-token' not in js('projectJSON()')
        p.click('#cadRevision');p.click('#revForget')
        assert js("calls.some(c=>c[0]==='forget')")
        print('PASS explicit source link, background notification, reviewed changes only and unlink')
        p=create()
        js=p.evaluate
        # Re-import actual binary DWG and STEP sources, including conversion
        # from a .step project drawing to a new .stp assembly.
        for source,target in [('Gehaeuse.dxf','Gehaeuse.dxf'),('Griff.dwg','Rahmen.dwg'),('Lochplatte.step','Einlagen.stp')]:
            js('newProject()')
            p.set_input_files('#cad',ROOT/'demos'/source)
            ready()
            assert js('parts.length>0'),source
            p.click('#cadRevision')
            data=(ROOT/'demos'/target).read_bytes()
            if target.endswith('.dxf'):data=data.replace(b'Schallwand',b'Front')
            p.set_input_files('#revInput',upload(data,target))
            ready()
            assert p.is_visible('#revPreview'),p.inner_text('#modalBody')
            accept()
            assert js('files[0].name')==target and js('parts.length>0')
            saved=js('projectJSON()')
            assert js('data=>loadProject(new Blob([data]))',saved)
            assert js('projectJSON()')==saved
        print('PASS actual DXF, DWG and STEP/STP source replacements and project reloads')
        assert not errors,errors
        browser.close()
if __name__=='__main__':test()
