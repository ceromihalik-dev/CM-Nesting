"""Professional profile: audit real DXF, layered overrides and project persistence."""
from io import BytesIO
from pathlib import Path
import os, sys, zipfile
from playwright.sync_api import sync_playwright,expect
from operation_test import fixture
from estlcam096 import audit

app=(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()

def main():
  paths=fixture()
  paths[3]['layer']=paths[7]['layer']='TASCHE_T02_D3P175_Z4'
  paths[1]['layer']='INNEN_T03_D8_Z18'
  paths[2]['layer']='Bohrungen'
  paths[4]['layer']=paths[5]['layer']=paths[8]['layer']='GRAVUR_T01_Z0P5'
  with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    p=b.new_page(offline=True,locale='de-DE',viewport={'width':960,'height':620})
    p.set_default_timeout(12000)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(app.as_uri())
    js=p.evaluate
    click=lambda key:p.click('#'+key)
    choose=lambda key,value:p.select_option('#'+key,str(value))
    fill=lambda key,value:p.fill('#'+key,str(value))
    save=p.locator('#modalButtons .primary')
    def blocked(text):
      expect(save).to_be_disabled()
      expect(p.locator('#dxMessage')).to_contain_text(text)
    def layer(text):
      expect(save).to_be_enabled()
      expect(p.locator('#dxProResult')).to_have_text(text)
    def download():
      with p.expect_download() as saveAs:save.click()
      return saveAs.value.path().read_bytes()
    js("""paths=>{
      newProject();commitDrawing(-1,paths,'Profilprobe');work.tools[1].d=3.175;
      result=decodePlan({sheets:[[
        {id:0,copy:0,x:50,y:40,angle:90},{id:1,copy:0,x:125,y:240,angle:270}
      ]],missing:[]},parts,cfg);setMode('plan');changed=false;
    }""",paths)
    before=js("projectJSON()")
    click('dxfButton')
    choose('dxProfile','estlcamPro')
    expect(p.locator('#dxLegend')).to_contain_text('TASCHE_T02_D3P175_Z4 · 2')
    expect(p.locator('#dxLegend')).to_contain_text('GRAVUR_T01_D6_Z0P5 · 3')
    expect(p.locator('#dxLegend')).to_contain_text('INNEN_T03_D8_Z18')
    # Click the centre of a pocket edge in the rotated drawing.
    p.mouse.click(*js("""()=>{
      const b=$('dxCanvas').getBoundingClientRect();
      const scale=Math.min(($('dxCanvas').clientWidth-52)/1200,($('dxCanvas').clientHeight-52)/800);
      return [b.x+b.width/2+(230-600)*scale,b.y+b.height/2+(130-400)*scale];
    }"""))
    assert p.input_value('#dxProContour')=='3'
    layer('TASCHE_T02_D3P175_Z4')
    choose('dxProMode','layer')
    fill('dxProDepth','7')
    expect(p.locator('#dxLegend')).to_contain_text('TASCHE_T02_D3P175_Z7 · 2')
    choose('dxProMode','part')
    fill('dxProDepth','-1')
    blocked('Tiefe')
    fill('dxProDepth','9')
    choose('dxProTool',0)
    layer('TASCHE_T01_D6_Z9')
    expect(p.locator('#dxLegend')).to_contain_text('TASCHE_T02_D3P175_Z7 · 1')
    assert p.locator('#dxProRuns option').count()>1
    click('dxProLocate')
    assert js("!$('dxSequenceBar').hidden && $('dxStage').scrollWidth===$('dxStage').clientWidth")
    expect(p.locator('#dxStepText')).to_contain_text('TASCHE_T01_D6_Z9')
    p.select_option('#dxProRuns',index=1)
    assert p.input_value('#dxStep')==str(1+int(p.input_value('#dxProRuns')))
    choose('dxProPart',0)
    choose('dxProContour',1)
    choose('dxProRole','TASCHE')
    blocked('Teil im Ausschnitt')
    click('dxProClear')
    choose('dxProContour',4)
    choose('dxProRole','TASCHE')
    fill('dxProDepth','4')
    layer('TASCHE_T01_D6_Z4')
    choose('dxProContour',5)
    assert p.locator('#dxProRole option[value=TASCHE]').count()==0
    assert js("projectJSON()")==before
    click('dxProSave')
    assert js('changed && work.estlPro.parts.length===2 && work.estlPro.layers.length===1')
    old=js("projectJSON()")
    raw=download()
    doc=audit(raw.decode('ascii'))
    layers=[e.dxf.layer for e in doc.modelspace()]
    assert len(layers)==9
    for name in ['TASCHE_T01_D6_Z4','TASCHE_T01_D6_Z9','TASCHE_T02_D3P175_Z7','INNEN_T03_D8_Z18']:
      assert layers.count(name)==1,name
    assert layers.count('GRAVUR_T01_D6_Z0P5')==2
    assert all(doc.layers.get(n).color==3 for n in layers if n.startswith('TASCHE'))
    print('PASS automatic CAD layer detection, depth overrides, roles, DXF layer colors, tool runs and protected nested contours.')
    assert js("""async text=>{newProject();return await loadProject(new File([text],'Fräsprobe.cmnest'));}""",old)
    click('dxfButton')
    expect(p.locator('#dxProfile')).to_have_value('estlcamPro')
    assert download()==raw
    click('dxfButton')
    choose('dxScope','parts')
    with zipfile.ZipFile(BytesIO(download())) as archive:
      groups=[[e.dxf.layer for e in audit(archive.read(k).decode('ascii')).modelspace()] for k in archive.namelist()]
    assert 'TASCHE_T01_D6_Z9' in groups[0] and 'TASCHE_T02_D3P175_Z7' in groups[1]
    js('work.tools[1].d=3.5')
    click('dxfButton')
    blocked('Werkzeug der CAD-Ebene')
    p.uncheck('#dxProAuto')
    expect(save).to_be_enabled()
    click('close')
    js('work.tools[1].d=3.175;parts[0].operations[0].points[0][0]+=.01')
    click('dxfButton')
    blocked('CAD-Geometrie geändert')
    click('dxProReset')
    expect(save).to_be_enabled()
    choose('dxProfile','estlcamPlus')
    assert p.is_hidden('#dxPro') and p.is_hidden('#dxProChanges')
    assert all(e.dxf.layer!='TASCHE_T01_D6_Z9' for e in audit(download().decode('ascii')).modelspace())
    assert not errors,errors
    print('PASS byte-identical profile on reopen, ZIP by part, CAD revision and changed cutter detection, Plus isolation.')
    b.close()
if __name__=='__main__':main()
