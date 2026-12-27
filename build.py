"""Create the self-contained CM Nesting offline application from local sources."""
from pathlib import Path
import base64,json,re,runpy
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
# One plain-text release history for GitHub and the offline application.
def changelog():
    releases=[]
    for line in read('CHANGELOG.md').splitlines():
        if not line or line=='# CM Nesting':
            continue
        header=re.fullmatch(r'## (\d+\.\d+\.\d+) · (\d{2}\.\d{2}\.\d{4})',line)
        if header:
            releases.append(dict(version=header[1],date=header[2],changes=[]))
        elif releases and line.startswith('- ') and line[2:].strip():
            releases[-1]['changes'].append(line[2:])
        else:
            raise ValueError(f'Unexpected CHANGELOG.md line: {line}')
    if not releases or any(not r['changes'] for r in releases):
        raise ValueError('Missing changelog entries')
    return releases

package=json.loads(read('desktop/package.json'))
version=package['version']
history=changelog()
if version!=history[0]['version'] or version!=read('release/version.txt').strip():
    raise ValueError('Version mismatch in package.json, release/version.txt or CHANGELOG.md')
credits=f"""CM Nesting {version} · {history[0]['date']}
Entwickelt von {package['author']['name']}
DWG · @mlightcad/libredwg-web 0.10.1 und GNU LibreDWG (GPL v3)
STEP · occt-import-js 0.0.23 und Open CASCADE Technology (LGPL 2.1, OCCT-Ausnahme)
Projektion · Clipper (Boost Software License) und JSBN.
Quellcode und Lizenzangaben findest du über Hinweise.txt im Installationsordner. Die Module laufen lokal.
"""
credits+='\n'.join(read(f) for f in ['vendor/dwg/Emscripten-LICENSE.txt','vendor/dwg/zlib-LICENSE.txt','vendor/dwg/GPL-3.0.txt','vendor/step/lib/LICENSE_LGPL_21.txt','vendor/step/lib/OCCT_LGPL_EXCEPTION.txt','vendor/step/lib/BOOST-LICENSE.txt','vendor/step/lib/JSBN-LICENSE.txt'])
js=const('examplePlan',json.loads(read('demos/Beispielplan.json')))+const('example',demos)+const('cadExamples',cad)
js+=const('appInfo',{key:package[key] for key in ('version','author','homepage','funding')})
js+=const('releaseHistory',history)
def lexicon(lang):
    catalog={}
    for file in sorted((base/'languages').glob('*-'+lang+'.json'),key=lambda f:('auto','tools','core','more','release','import').index(f.name.split('-')[0])):
        catalog.update(json.loads(file.read_text(encoding="utf-8")))
    return catalog
language_names=json.loads(read('languages/names.json'))
langs=list(language_names)
js+=const('languageNames',language_names)
assert langs[0]=='de' and set(langs)==set(json.loads(read('desktop/native.json')))
guides={lang:json.loads(read('guide/'+lang+'.json')) for lang in langs}
js+=const('guideBooks',guides)+const('localeTables',{lang:lexicon(lang) for lang in langs[1:]})
js+=const('fontLicense',read('fonts/OFL.txt')+'\n'+read('fonts/Mono-OFL.txt'))+const('cadCredits',credits)
js+='\n'.join(read(f+'.js') for f in ['dxf','svg','geometry','nest','export','ui','cad','canvas','design','advanced','work','zones','connect','cnc','reports','editor','viewer','workspace','checks','dxf-panel','fillers','library','manual','measure','live','machines','estlcam','pool','home','locale','performance','book-pdf','handbook','units','history098','inventory098','revision098','import099','groups099','app','closing','settings'])
assert '</script' not in js.lower()
libs=''
for data in [read('vendor/step/lib/clipper.js'),bundle('viewer'),read('vendor/reports/qrcode.js'),read('vendor/reports/pdf-lib.min.js')]:
    assert '</script' not in data.lower()
    libs+='<script>\n'+data+'\n</script>\n'
(base/'win').mkdir(exist_ok=True)
html=read('template.html').replace('%%VERSION%%',version)
for key,data in [('LIBS',libs),('CSS','\n'.join(read(k+'.css') for k in ['style','workspace','editor','viewer','checks','dxf-panel','fillers','library','manual','measure','live','zones095','machines','estlcam','pool','home','closing','handbook','units','history098','inventory098','revision098','import099'])),('REGULAR',encoded('fonts/DMSans_400Regular.ttf')),('BOLD',encoded('fonts/DMSans_700Bold.ttf')),('MONO',encoded('fonts/DMMono_400Regular.ttf')),('SCRIPTS',js),('DWG',bundle('dwg')),('STEP',bundle('step'))]:
    assert html.count('%%'+key+'%%')==1
    html=html.replace('%%'+key+'%%',data)
(base/'win'/'cm-nesting.html').write_bytes(html.encode('utf-8'))
print('OK, HTML size',len(html.encode('utf-8')))
