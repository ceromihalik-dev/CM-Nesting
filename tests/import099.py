"""Public synthetic fixtures. No customer drawings or local paths are embedded."""
from pathlib import Path
import io, os, sys
import ezdxf
from playwright.sync_api import sync_playwright, expect
APP = Path(sys.argv[1] if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()

def cad(name, rear=False, width=120, layer='MARK', loose=False):
    doc=ezdxf.new('R2000')
    doc.units=4
    m=doc.modelspace()
    def box(x,y,w,h,key):
        m.add_lwpolyline([(x,y),(x+w,y),(x+w,y+h),(x,y+h)],close=True,dxfattribs={'layer':key})
    box(0,0,width,80,'BEZUG_NICHT_FRAESEN' if rear else 'AUSSEN')
    if not rear:
        box(10,10,20,20,'INNEN')
        box(5,-2,3,84,'T21_NUT')
        m.add_circle((85,40),4,dxfattribs={'layer':'BOHRUNG_D8'})
    box(54,13,18,14,'TASCHE_30')
    m.add_circle((160 if loose else 45,45),4,dxfattribs={'layer':layer})
    m.add_line((31,39),(31,60),dxfattribs={'layer':'GRAVUR_040'})
    stream=io.StringIO()
    doc.write(stream)
    return dict(name=name,mimeType='application/dxf',buffer=stream.getvalue().encode())

def csv(text):
    return dict(name='materials.csv',mimeType='text/csv',buffer=text.encode('utf-8-sig'))

def main():
  with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    p=browser.new_page(locale='de-DE',viewport={'width':1060,'height':750},offline=True)
    p.set_default_timeout(12000)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(APP.as_uri())
    js=p.evaluate
    before=js('projectJSON()')
    apply=p.locator('#modalButtons .primary')
    def preview(files):
        p.set_input_files('#ixPick',files)
        p.wait_for_selector('#ixPanel')
    def tab(i):p.click('[data-ix-tab="'+str(i)+'"]')
    def upload(text):
        p.set_input_files('#ixCSV',csv(text))
        p.wait_for_timeout(90)
    preview([cad('Panel.dxf'),cad('Panel_U.dxf',True,135)])
    expect(apply).to_be_disabled()
    expect(p.locator('#ixReport')).to_contain_text('Maße')
    p.click('#close')
    preview([cad('Panel.dxf',loose=True)])
    expect(apply).to_be_disabled()
    p.click('#close')
    assert before==js('projectJSON()')
    print('PASS reject mismatched backs and unattached engravings without changing existing work')
    preview([cad('Panel.dxf',layer='Logo'),cad('Panel_U.dxf',True),cad('Z.dxf',layer='Logo')])
    assert p.locator('#ixView path').count()>=4
    p.select_option('#ixEdit select[aria-label="Logo"]','engrave')
    p.click('#ixAll')
    p.select_option('#ixSource','2')
    assert p.input_value('#ixEdit select[aria-label="Logo"]')=='engrave'
    p.select_option('#ixSource','0')
    tab(1)
    assert p.input_value('#ixBack')=='1'
    p.click('#ixOther')
    assert p.input_value('#ixSource')=='1' and p.input_value('#ixBack')=='1'
    p.select_option('#ixAxis','y')
    tab(2)
    for bad in ['Datei;Anzahl\nPanel;7\nPANEL.dxf;4','Datei,Anzahl\nPanel,0','Datei;Anzahl\nPanel;5001','Datei;Anzahl\nPanel;"123','Datei;Anzahl\nX;4','Datei;Anzahl\nPanel;5000\nZ;1']:
        upload(bad)
        expect(apply).to_be_disabled()
    upload('Datei vorn;Datei unten;Werkstück;Anzahl;Material;Einkauf mm\r\nx/Panel.dxf;Panel_U.dxf;"Brett; ""A""";8;Pappelsperrholz;6\r\nZ.dxf;;Z;3;Acrylglas;4,5')
    expect(apply).to_be_enabled()
    apply.click()
    assert js('parts.map(p=>[p.qty,p.name,p.rings.length,p.drills.length,p.operations.length,materialFor(p).thickness])')==[[8,'Brett; "A"',3,1,4,6],[3,'Z',3,1,4,4.5]]
    assert js('[count(),files.length,parts[0].back.axis,parts[0].back.operations.length]')==[11,2,'y',3]
    assert js('''[0,90,180,270].every(a=>{
       const s=G.shape(parts[0],a,true),m=cfg.margin;
       return !G.valid(s,m,m,[],cfg)&&G.valid(s,m+2,m+2,[],cfg)&&s.holes.length===0
    })''')
    print('PASS manual layer overrides, separate back, CSV quoting and validation, edge-pocket clearance')
    with p.expect_download() as save:p.click('#save')
    prior=js('projectJSON()')
    p.reload()
    p.set_input_files('#project',dict(name='test.cmnest',mimeType='application/json',buffer=save.value.path().read_bytes()))
    p.locator('#busy').wait_for(state='hidden')
    assert prior==js('projectJSON()') and js('parts[0].back.operations.length')==3
    assert not errors,errors
    print('PASS project retains pairing, operation types, materials, quantities and winding axis')
    browser.close()

if __name__=='__main__':main()
