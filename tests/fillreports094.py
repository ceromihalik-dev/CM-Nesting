"""Independent checks for extra pieces in the workshop files and 3D preview."""
from io import BytesIO
from pathlib import Path
import os
import sys
import fitz
import openpyxl
from PIL import Image
from playwright.sync_api import sync_playwright
import zxingcpp

ROOT=Path(__file__).resolve().parents[1]
APP=(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'win/cm-nesting.html').resolve()

def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        p=browser.new_page(locale='de-DE',viewport={'width':1366,'height':768},offline=True)
        p.set_default_timeout(12000)
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.goto(APP.as_uri())
        # Keep the actual shapes and positions. One item supplements its
        # requested quantity, the other is used exclusively to fill gaps.
        p.evaluate("""()=>{
          parts[1].qty=1;
          parts[2].on=false;
          for(const a of current())if((a.id===1&&a.copy===1)||a.id===2)a.filler=true;
          render();
        }""")
        def export(kind):
            p.click('#openReports')
            p.check('input[name=cmDoc][value='+kind+']')
            with p.expect_download() as save:
                p.click('#modalButtons .primary')
            return save.value.path().read_bytes()

        wb=openpyxl.load_workbook(BytesIO(export('xlsx')))
        totals={row[0]:row[1] for row in wb['Kalkulation'].values}
        assert totals['Platziert']==14 and totals['Auftrag gesamt']==12
        assert totals['Auftrag platziert']==12 and totals['Füllteile zusätzlich']==2
        bill=wb['Stückliste']
        assert [bill[k+'3'].value for k in 'IJKMN']==[1,1,0,1,2]
        assert [bill[k+'4'].value for k in 'IJKMN']==[0,0,0,1,1]
        assert bill['M3'].fill.fgColor.rgb=='FF26DCC3'
        assert wb['Platten']['O2'].value==2
        for tab,n in [('Positionen',1),('Bearbeitungsfolge',2)]:
            extra={r[n].value for r in list(wb[tab].rows)[1:] if r[-1].value=='Füllteil'}
            assert extra=={'F02.2','F03.1'}
        print('PASS 12 ordered + 2 extra, one filler-only part, Excel breakdown and operation references.')

        with fitz.open(stream=export('a4'),filetype='pdf') as plan:
            assert len(plan)==2
            assert 'F02' in plan[0].get_text() and 'F03' in plan[0].get_text()
            assert 'davon 2 Füllteile' in plan[1].get_text()
            assert 'Gesamt' in plan[1].get_text() and 'Auftrag' in plan[1].get_text()
            for page in plan:
                fills=[d['fill'] for d in page.get_drawings() if d['fill']]
                assert sum(tuple(round(c*255) for c in f)==(38,220,195) for f in fills)==2
        with fitz.open(stream=export('labels'),filetype='pdf') as labels:
            assert labels[0].get_text().count('Füllteil')==2
            pix=labels[0].get_pixmap(dpi=200,alpha=False)
            barcodes=zxingcpp.read_barcodes(Image.frombytes('RGB',(pix.width,pix.height),pix.samples))
            assert len(barcodes)==14
            assert {b.text.splitlines()[3] for b in barcodes if b.text.endswith('Füllteil')}=={'Pos. F02.2','Pos. F03.1'}
        print('PASS turquoise PDF markers, quantities and 14 distinct QR labels including two extra pieces.')

        p.click('#board3D')
        assert p.locator('#v3list .v3row').filter(has_text='Füllteil').count()==2
        p.click('[data-view="top"]')
        for finish in ['birch','colors','metal']:
            p.select_option('#v3finish',finish)
            assert p.evaluate("""async()=>{
              await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
              const c=document.querySelector('#cm3d canvas');
              const img=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
              let n=0;
              for(let i=0;i<img.length;i+=4)if(img[i+3]&&img[i]<60&&img[i+1]>140&&img[i+2]>110)n++;
              return n>100;
            }""")
        assert not errors,errors
        print('PASS visible turquoise filler marks in 3D wood, parts and metal modes.')
        browser.close()

if __name__=='__main__':main()
