"""Create the self-contained CM Nesting offline application from local sources."""
from pathlib import Path
import base64,json,runpy
base=Path(__file__).resolve().parent
def read(n):
    return (base/n).read_text(encoding="utf-8")
def encoded(n):
    return base64.b64encode((base/n).read_bytes()).decode('ascii')
def const(name,val):
    return 'const '+name+'='+json.dumps(val,ensure_ascii=False).replace('<','\\u003c')+';\n'
def bundle(name):
    data=runpy.run_path(str(base/'vendor'/name/'bundle.py'))['bundle']()
    if '</script' in data.lower() or not data.strip(): raise ValueError(name)
    return data
demos=[dict(name=f,text=read('demos/'+f)) for f in ('Gehaeuse.dxf','Zubehoer.svg')]
cad={f:encoded('demos/'+f) for f in ('Rahmen.dwg','Griff.dwg','Lochplatte.step','Einlagen.stp')}
credits="""CM Nesting 0.9.0 · 25.12.2026
DWG · @mlightcad/libredwg-web 0.10.1 und GNU LibreDWG (GPL v3)
STEP · occt-import-js 0.0.23 und Open CASCADE Technology (LGPL 2.1, OCCT-Ausnahme)
Projektion · Clipper (Boost Software License) und JSBN.
Quellcode und Hinweise zu den Bibliotheken sind im zugehörigen Windows-Paket enthalten. Die Module laufen lokal.
"""
credits+='\n'.join(read(f) for f in ['vendor/dwg/Emscripten-LICENSE.txt','vendor/dwg/zlib-LICENSE.txt','vendor/dwg/GPL-3.0.txt','vendor/step/lib/LICENSE_LGPL_21.txt','vendor/step/lib/OCCT_LGPL_EXCEPTION.txt','vendor/step/lib/BOOST-LICENSE.txt','vendor/step/lib/JSBN-LICENSE.txt'])
js=const('examplePlan',json.loads(read('demos/Beispielplan.json')))+const('example',demos)+const('cadExamples',cad)
js+=const('fontLicense',read('fonts/OFL.txt')+'\n'+read('fonts/Mono-OFL.txt'))+const('cadCredits',credits)
js+='\n'.join(read(f+'.js') for f in ['dxf','svg','geometry','nest','export','ui','cad','canvas','design','advanced','work','connect','cnc','reports','editor','viewer','workspace','app'])
assert '</script' not in js.lower()
libs=''
for data in [read('vendor/step/lib/clipper.js'),bundle('viewer'),read('vendor/reports/qrcode.js'),read('vendor/reports/pdf-lib.min.js')]:
    assert '</script' not in data.lower()
    libs+='<script>\n'+data+'\n</script>\n'
(base/'win').mkdir(exist_ok=True)
html=read('template.html')
for key,data in [('LIBS',libs),('CSS','\n'.join(read(k+'.css') for k in ['style','workspace','editor','viewer'])),('REGULAR',encoded('fonts/DMSans_400Regular.ttf')),('BOLD',encoded('fonts/DMSans_700Bold.ttf')),('MONO',encoded('fonts/DMMono_400Regular.ttf')),('SCRIPTS',js),('DWG',bundle('dwg')),('STEP',bundle('step'))]:
    assert html.count('%%'+key+'%%')==1
    html=html.replace('%%'+key+'%%',data)
(base/'win'/'cm-nesting.html').write_bytes(html.encode('utf-8'))
print('OK, HTML size',len(html.encode('utf-8')))
