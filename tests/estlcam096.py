"""Audit R12 tool layers and sequence, origin checks, and desktop handoff."""
from pathlib import Path
from io import BytesIO, StringIO
import os, sys, zipfile
import ezdxf
from playwright.sync_api import sync_playwright, expect
from operation_test import fixture

APP = (Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()

def audit(raw,version='AC1009'):
    doc=ezdxf.read(StringIO(raw,newline=None))
    issues=doc.audit()
    assert not issues.errors and not issues.fixes and doc.dxfversion==version
    assert doc.units==4
    return doc

def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        p=browser.new_page(locale='de-DE',viewport={'width':980,'height':620},offline=True)
        p.set_default_timeout(10000)
        err=[]
        p.on('pageerror',lambda e:err.append(str(e)))
        p.goto(APP.as_uri())
        js=p.evaluate
        def download():
            with p.expect_download() as save:
                p.click('#modalButtons .primary')
            return save.value.path().read_bytes()
        def click(s):
            p.click('#'+s)
        save=p.locator('#modalButtons .primary')
        js("""paths=>{
            newProject();commitDrawing(-1,paths,'Fräsprobe');
            work.tools[1].d=3.175;
            work.machine={id:'a',name:'Fräse A',x:2000,y:1000,z:100,origin:'center',machineOrigin:'bl',zOrigin:'top',fixtures:[]};
            result=decodePlan({sheets:[[
              {id:0,copy:0,x:50,y:40,angle:90},{id:1,copy:0,x:125,y:240,angle:270}
            ]],missing:[]},parts,cfg);setMode('plan');
            window.calls=[];
            window.desktopAPI={openEstlcam:async(name,text)=>{
              calls.push({name,text});
              return [null,{ok:false,canceled:true},{ok:false,error:'Testfehler'},{ok:true}][calls.length];
            }};
        }""",fixture())
        click('dxfButton')
        p.select_option('#dxProfile','estlcamPlus')
        assert p.input_value('#dxOrigin')=='center' and p.input_value('#dxVersion')=='R12'
        assert p.is_hidden('#dxZeroFix')
        expect(p.locator('#dxLegend')).to_contain_text('AUSSEN_T01_D6_Z18')
        p.select_option('#dxOrigin','br')
        assert 'weicht' in p.inner_text('#dxMessage')
        click('dxZeroFix')
        assert p.input_value('#dxOrigin')=='center' and 'weicht' not in p.inner_text('#dxMessage')
        p.select_option('#dxToolTASCHE','1')
        p.select_option('#dxToolGRAVUR','1')
        p.fill('#dxDepthTASCHE','-1')
        expect(save).to_be_disabled()
        expect(p.locator('#dxMessage')).to_contain_text('Tiefe')
        p.fill('#dxDepthTASCHE','4.5')
        p.fill('#dxDepthGRAVUR','0.25')
        expect(p.locator('#dxLegend')).to_contain_text('TASCHE_T02_D3P175_Z4P5')
        p.click('#dxLayers summary')
        p.fill('#dxNameGRAVUR','L'*30)
        expect(p.locator('#dxMessage')).to_contain_text('31 Zeichen')
        expect(save).to_be_disabled()
        p.fill('#dxNameGRAVUR','MARK')
        expect(save).to_be_enabled()
        click('dxStore')
        click('dxSequence')
        cam=js("machining(0).map(o=>[o.layer,code(o.id)+'.'+code(o.copy)])")
        assert int(p.get_attribute('#dxStep','max'))==len(cam)==9
        assert js("$('modalBody').scrollWidth===$('modalBody').clientWidth&&$('dxStage').scrollHeight===$('dxStage').clientHeight")
        layers=[]
        for i,(layer,item) in enumerate(cam):
            if i:click('dxNextStep')
            label=p.inner_text('#dxStepText')
            parts=label.split(' · ')
            assert (layer if layer!='GRAVUR' else 'MARK')+'_' in parts[-1] and item in parts[1],label
            layers.append(parts[-1])
        assert p.is_disabled('#dxNextStep')
        click('dxPlay')
        p.wait_for_function("()=>$('dxStep').value==='2'")
        click('dxPlay')
        assert p.inner_text('#dxPlay')=='Start'
        click('dxLaunch');click('dxLaunch')
        expect(p.locator('#dxMessage')).to_contain_text('Testfehler')
        click('dxLaunch')
        assert not p.is_visible('#modal')
        called=js("delete window.desktopAPI;calls")
        assert len(called)==3 and called[0]==called[1]==called[2] and called[0]['name'].endswith('.dxf')
        raw=called[0]['text']
        doc=audit(raw)
        assert [e.dxf.layer for e in doc.modelspace()]==layers
        assert set(layers)=={'AUSSEN_T01_D6_Z18','INNEN_T01_D6_Z18','BOHRUNG_T01_D6_Z18','TASCHE_T02_D3P175_Z4P5','MARK_T02_D3P175_Z0P25'}
        assert js("""text=>{
          const f=makeFile({name:'Probe.dxf',text});
          return [f.items.length,f.items.flatMap(p=>p.drills).length,
            f.items.flatMap(p=>p.operations).map(o=>o.operation).sort()];
        }""",raw)==[2,1,['engrave']*3+['pocket']*2]
        click('dxfButton')
        assert p.is_hidden('#dxLaunch')
        assert p.input_value('#dxToolTASCHE')=='1' and p.input_value('#dxDepthTASCHE')=='4.5'
        assert download().decode('ascii')==raw
        print('PASS R12 roles, tool library, depth, preset, validation, origin match, sequence, mock launcher, exact DXF handoff and re-import.')
        js('window.desktopAPI={openEstlcam:async()=>{throw Error("unexpected handoff")}}')
        click('dxfButton')
        p.select_option('#dxScope','parts')
        assert p.is_hidden('#dxLaunch')
        js('delete window.desktopAPI')
        with zipfile.ZipFile(BytesIO(download())) as archive:
            assert len(archive.namelist())==2
            for name in archive.namelist():
                assert audit(archive.read(name).decode('ascii')).modelspace().query('*[layer=="AUSSEN_T01_D6_Z18"]')
        js("""()=>{
            delete work.machine;
            const raw={stockIds:[],sheets:[],missing:[]};
            parts[0].qty=parts[1].qty=5;
            for(let i=0;i<5;i++){
                work.stocks.push({id:'s'+i,materialId:work.defaultMat,w:400,h:300,qty:1,zones:[],price:1});
                raw.stockIds.push('s'+i);
                raw.sheets.push([{id:0,copy:i,x:20,y:20,angle:0},{id:1,copy:i,x:205,y:82,angle:0}]);
            }
            result=decodePlan(raw,parts,cfg);
            render();
        }""")
        click('dxfButton')
        p.select_option('#dxScope','combined')
        p.select_option('#dxVersion','R2000')
        p.click('#dxMachining summary')
        p.select_option('#dxTools','diameter')
        p.uncheck('#dxDepths')
        raw=download().decode('ascii')
        doc=audit(raw,'AC1015')
        assert len(doc.modelspace())==45
        assert {e.dxf.layer for e in doc.modelspace()}=={'AUSSEN_D6','INNEN_D6','BOHRUNG_D6','TASCHE_D3P175','MARK_D3P175'}
        # Multiple thicknesses of the same contour create more than seven
        # semantic layer names. Ensure the importer preserves all role tags.
        raw=js("""()=>{
            const o=localRead('dxf-settings-v1',null);
            const boards=result.sheets.map((sheet,i)=>({sheet,w:400,h:300,zones:[],index:i,thickness:10+i}));
            return Estlcam.render(boards,o).text;
        }""")
        doc=audit(raw)
        assert {e.dxf.layer for e in doc.modelspace() if e.dxf.layer.startswith('BOHRUNG_')}=={'BOHRUNG_T01_D6_Z'+str(10+i) for i in range(5)}
        assert js("text=>makeFile({name:'Test.dxf',text}).items.flatMap(p=>p.drills).length",raw)==5
        # A preset from another machine must not silently use the same
        # library slot when the tool in it has changed.
        js("work.tools[1].d=4")
        click('dxfButton')
        expect(save).to_be_disabled()
        expect(p.locator('#dxMessage')).to_contain_text('Werkzeug fehlt')
        assert p.input_value('#dxToolTASCHE')=='missing'
        p.select_option('#dxToolTASCHE','0')
        p.select_option('#dxToolGRAVUR','0')
        expect(save).to_be_enabled()
        expect(p.locator('#dxLegend')).to_contain_text('TASCHE_T01_D6_Z4P5')
        assert not err,err
        print('PASS ZIP with individual parts, R2000, five boards, per-board thicknesses and extended metadata round-trip.')
        browser.close()

if __name__=='__main__':main()
