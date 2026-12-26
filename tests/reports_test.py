"""Generate all shop report variants through the JS UI and read them independently."""
from pathlib import Path
import tempfile
import subprocess
import sys
import zipfile

import fitz
import openpyxl
from PIL import Image
import zxingcpp

ROOT = Path(__file__).resolve().parents[1]
NODE = """
const fs=require('node:fs'),path=require('node:path');
global.PDFLib=require('./vendor/reports/pdf-lib.min.js');
global.qrcode=require('./vendor/reports/qrcode.js');
require('./export.js');
global.G=require('./geometry.js')();
global.cfg={gap:3,margin:4};
global.$=()=>({value:'Möbel für Küche & Büro'});
global.baseName=()=>'CM-Test';
const {CMReports,openReports}=require('./reports.js');
const rect=(w,h,x=0,y=0)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
global.parts=Array.from({length:24},(_,id)=>({
  name:id===1?'=1+2':id===2?'X < Probe > & "Tür" 🌲':id?'Teil '+id:'Rückwand',
  file:'Schrank.dxf',w:id?105:400,h:id?90:350,
  rings:id?[rect(105,90)]:[rect(400,350),rect(240,190,80,80)]
}));
const make=(id,x,y,copy=0)=>({id,x,y,copy,s:G.shape(parts[id],0),locked:id===0});
global.result={
  sheets:[[make(0,10,10),make(1,98,98),...Array.from({length:8},(_,i)=>make(i+2,450+i%2*110,10+Math.floor(i/2)*98))],
          [...Array.from({length:5},(_,i)=>make(i+10,10+i%3*110,10+Math.floor(i/3)*98)),make(1,230,108,1)]],
  missing:Array.from({length:9},(_,i)=>({id:i+15,copy:0}))
};
global.materialFor=p=>({name:'Buche',thickness:18});
global.sheetInfo=i=>({w:i?400:800,h:i?300:440,material:'Buche',thickness:18,kind:'Multiplex',price:30,
  location:'Regal A',zones:[{x:10,y:i?250:380,w:90,h:40,type:'Schraube'}]});
global.jobEstimate=()=>({sheets:result.sheets.map(()=>({minutes:23,price:30,cut:10240,travel:3240})),
  minutes:46,materialCost:60,machineCost:45.7,total:105.7});
global.machining=i=>[
  {id:0,copy:0,layer:'GRAVUR',ring:[[25,50],[100,50]],closed:false,tabs:[]},
  {id:0,copy:0,layer:'AUSSEN',ring:rect(400,350,10,10),closed:true,tabs:[[100,10],[100,360]]}
];
global.esc=String;
let option,execute;
global.document={querySelector:s=>({value:option})};
global.dialog=(title,body,opts)=>{
  if(!body.includes('9 Werkstücke'))throw Error(body);
  execute=opts.at(-1)[1];
};
global.download=(name,bytes,type)=>{
  if(!type.startsWith('application/'))throw Error(type);
  fs.writeFileSync(path.join(process.argv[1],name),bytes);
};
(async()=>{
  for(option of ['a4','a3','bom','labels','xlsx']){
    openReports();
    await execute();
  }
})().catch(err=>{console.error(err.stack);process.exit(1)});
"""

def main():
    if not __debug__: raise RuntimeError("Run without -O")
    with tempfile.TemporaryDirectory() as tmp:
        output = Path(tmp)
        subprocess.run(["node", "-e", NODE, tmp], cwd=ROOT, timeout=60, check=True)
        for tag,w,h,n in [('Platten-A4',297,210,4),('Platten-A3',420,297,3),
                           ('Stueckliste',297,210,2),('Etiketten',210,297,2)]:
            with fitz.open(output/f'CM-Test-{tag}.pdf') as pdf:
                assert len(pdf)==n,(tag,len(pdf),n)
                decoded=set()
                for i,page in enumerate(pdf):
                    assert abs(page.rect.width-w*72/25.4)<.02
                    assert abs(page.rect.height-h*72/25.4)<.02
                    text=page.get_text()
                    assert '9 nicht platziert' in text,text
                    if tag!='Etiketten':
                        assert 'Möbel für Küche & Büro' in text
                        assert len(page.get_drawings())>=3
                        if 'STÜCKLISTE' in text:
                            assert 'Fehlt' in text and '105,70' in text
                        else:
                            assert 'Buche' in text and 'Rand 4 mm' in text
                    else:
                        pix=page.get_pixmap(dpi=200,alpha=False)
                        img=Image.frombytes("RGB", (pix.width,pix.height), pix.samples)
                        for symbol in zxingcpp.read_barcodes(img):
                            assert 'Möbel für Küche & Büro' in symbol.text, symbol.text
                            decoded.add(symbol.text.splitlines()[3])
                    if '--inspect' in sys.argv and i in (0,2):
                        page.get_pixmap(dpi=94).save(output/f'{tag}-{i}.png')
                if tag=='Etiketten':
                    assert len(decoded)==16,decoded
        path=output/'CM-Test-Kalkulation.xlsx'
        with zipfile.ZipFile(path) as z:
            assert z.testzip() is None
        doc=openpyxl.load_workbook(path)
        assert len(doc.worksheets)==6
        assert doc['Stückliste']['B3'].value=='=1+2'
        assert doc['Stückliste']['B3'].data_type=='s'
        assert doc['Stückliste']['B4'].value=='X < Probe > & "Tür" 🌲'
        assert doc['Stückliste']['K25'].value==1
        assert doc['Positionen']['E2'].value==80
        assert doc['Positionen'].max_row==17
        assert doc['Sperrflächen']['D2'].value==20
        assert doc['Bearbeitungsfolge']['H2'].value==75
        assert doc['Bearbeitungsfolge']['H3'].value==1500
        assert doc['Bearbeitungsfolge']['I3'].value==2
        assert doc['Kalkulation']['B17'].value==105.7
        assert doc['Kalkulation']['B6'].value==9
        print('PASS 5 report options, 11 PDF pages, 16 decoded QR labels, 6 Excel sheets.',flush=True)
        if '--inspect' in sys.argv:
            input(tmp+'\n')
if __name__=='__main__':main()
