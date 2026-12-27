"""Audit front and back DXF downloads independently, in sheet and part coordinates."""
from io import BytesIO, StringIO
from pathlib import Path
import os, sys, zipfile
import ezdxf
from playwright.sync_api import sync_playwright, expect

APP = (Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()

def audit(raw):
    doc=ezdxf.read(StringIO(raw.decode('ascii'),newline=None))
    issues=doc.audit()
    assert not issues.errors and not issues.fixes and doc.units==4
    return doc.modelspace()

def starts(entities):
    assert set(e.dxf.layer for e in entities)=={'GRAVUR_040','T12_OPAL','BOHRUNG_D3'}
    return sorted(tuple(e.dxf.start)[:2] for e in entities if e.dxftype()=='LINE')

def main():
  with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    p=b.new_page(offline=True,locale='de-DE',viewport={'width':960,'height':650})
    p.set_default_timeout(12000)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(APP.as_uri())
    js=p.evaluate
    click=lambda k:p.click('#'+k)
    select=lambda k,v:p.select_option('#'+k,v)
    save=p.locator('#modalButtons .primary')
    def download():
      with p.expect_download() as saveAs:save.click()
      return saveAs.value.suggested_filename,saveAs.value.path().read_bytes()
    js("""()=>{
      newProject();commitDrawing(-1,[
        {layer:'AUSSEN',closed:true,operation:'cut',points:[[0,0],[100,0],[100,60],[0,60]]},
        {layer:'AUSSEN',closed:true,operation:'cut',points:[[150,10],[180,10],[180,30],[150,30]]}
      ],'Zweiseitig');
      parts[0].qty=2;
      const circle=Array.from({length:48},(_,i)=>[62+1.5*Math.cos(i*Math.PI/24),42+1.5*Math.sin(i*Math.PI/24)]);
      const ops=[{layer:'GRAVUR_040',operation:'engrave',closed:false,points:[[15,8],[35,20]]},
        {layer:'T12_OPAL',operation:'pocket',closed:true,points:[[20,10],[40,10],[40,30],[20,30]]},
        {layer:'BOHRUNG_D3',operation:'drill',closed:true,points:circle,circle:true}];
      Exports.trackCurves([{x:0,y:0,rings:[],operations:ops}],ops);
      parts[0].back={name:'Zweiseitig_U.dxf',axis:'x',operations:ops};
      result=decodePlan({sheets:[[{id:1,copy:0,x:20,y:20,angle:0}],
        [{id:0,copy:0,x:60,y:50,angle:0},{id:0,copy:1,x:220,y:50,angle:90}]],missing:[]},parts,cfg);
      setMode('plan');changed=false
    }""")
    before=js("projectJSON()")
    click('dxfButton')
    assert p.input_value('#dxSide')=='front'
    assert p.inner_text('#dxProfile option[value=estlcam]')=='Estlcam Standard'
    assert p.inner_text('#dxProfile option[value=estlcamPlus]')=='Estlcam mit Werkzeugdaten'
    assert p.inner_text('#dxProfile option[value=estlcamPro]')=='Estlcam mit individueller Konturzuordnung'
    select('dxProfile','estlcamPro')
    p.check('#dxOutline')
    select('dxSide','back')
    assert p.input_value('#dxItem')=='1' and p.input_value('#dxFlip')=='x'
    assert not p.is_visible('#dxProfile') and not p.is_visible('#dxPro') and not p.is_visible('#dxOutline')
    assert p.locator('#modalBody').evaluate('el=>el.scrollWidth===el.clientWidth')
    assert 'T12_OPAL' in p.inner_text('#dxLegend')
    name,raw=download()
    assert 'Rueckseite-X' in name and 'Platte-02' in name
    sheet=audit(raw)
    assert starts(sheet)==[(75,102),(228,65)] and len(sheet)==6
    assert sorted(tuple(e.dxf.center)[:2] for e in sheet.query('CIRCLE'))==[(122,68),(262,112)]
    click('dxfButton')
    select('dxSide','back');select('dxFlip','y')
    name,raw=download()
    assert 'Rueckseite-Y' in name and starts(audit(raw))==[(972,735),(1125,698)]
    click('dxfButton');select('dxSide','back');select('dxScope','combined')
    assert starts(audit(download()[1]))==[(1325,102),(1478,65)]
    print('PASS back view, rotated copies, two sheet axes, exact circles, unpaired sheet offset, no through cut or outline.')
    click('dxfButton');select('dxSide','back');select('dxScope','part')
    assert not p.is_visible('#dxFlip')
    assert starts(audit(download()[1]))==[(15,52)]
    for scope in ['each','parts']:
      click('dxfButton');select('dxSide','back');select('dxScope',scope)
      name,raw=download()
      assert 'Rueckseite' in name
      with zipfile.ZipFile(BytesIO(raw)) as z:
        assert len(z.namelist())==1
        assert 'Rueckseite' in z.namelist()[0]
        assert starts(audit(z.read(z.namelist()[0])))==([(15,52)] if scope=='parts' else [(75,102),(228,65)])
    click('dxfButton');select('dxSide','back');select('dxSide','front')
    name,raw=download()
    assert 'Rueckseite' not in name
    assert {e.dxf.layer for e in audit(raw)}=={'AUSSEN'}
    assert js('projectJSON()')==before
    js("parts[0].back.operations[0].operation='cut'")
    click('dxfButton');select('dxSide','back');expect(save).to_be_disabled()
    click('close')
    assert not errors,errors
    print('PASS part in original orientation, sparse ZIPs, front separation and invalid reverse operation rejected.')
    js("""()=>{
      newProject();commitDrawing(-1,[
        {layer:'AUSSEN',closed:true,operation:'cut',points:[[0,0],[100,0],[100,60],[0,60]]},
        {layer:'BOHRUNG_D34',closed:true,operation:'drill',points:Array.from({length:48},(_,i)=>
          [20+1.7*Math.cos(i*Math.PI/24),30+1.7*Math.sin(i*Math.PI/24)])}
      ],'Bohrung');
    }""")
    click('dxfButton');select('dxProfile','estlcamPro')
    expect(p.locator('#dxMessage')).to_contain_text('Bohrungsmaß')
    assert '_D34_' not in p.inner_text('#dxLegend')
    select('dxProContour','1');select('dxProMode','layer');select('dxProTool','1')
    expect(p.locator('#dxMessage')).not_to_contain_text('Bohrungsmaß')
    expect(p.locator('#dxLegend')).to_contain_text('BOHRUNG_T02_D3_Z18')
    click('dxProSave')
    expect(p.locator('#dxProStatus')).to_contain_text('übernommen')
    assert not errors,errors
    print('PASS bare CAD drill label cannot force an oversized cutter, manual tool override persists.')
    b.close()

if __name__=='__main__':main()
