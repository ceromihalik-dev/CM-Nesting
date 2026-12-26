"""Build the per-user Windows x64 installer. Run after build.py."""
import hashlib,sys,zipfile,subprocess,shutil,os
from pathlib import Path
src=Path(__file__).resolve().parent
cache=Path(sys.argv[1]).resolve()
v='45.8.2'
zip_path=cache/f'electron-v{v}-win32-x64.zip'
def sha(f): return hashlib.sha256(f.read_bytes()).hexdigest()
if sha(zip_path)!='995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3':
    raise ValueError('Electron checksum mismatch')
payload=cache/'payload'
if payload.exists():shutil.rmtree(payload)
payload.mkdir()
with zipfile.ZipFile(zip_path) as z:
    for name in z.namelist():
        if name.startswith('locales/') and name.split('/')[-1] not in ('de.pak','en-US.pak'):continue
        if name in ('resources/default_app.asar',):continue
        z.extract(name,payload)
shutil.copy(src/'nest.ico',cache)
subprocess.run(['node',src/'brand.mjs',payload/'electron.exe',cache/'nest.ico',payload/'CM-Nesting.exe'],cwd=cache,check=True)
(payload/'electron.exe').unlink()
app=payload/'resources/app'
app.mkdir(parents=True,exist_ok=True)
for f in ['main.cjs','preload.cjs','nest.ico','package.json']:shutil.copy(src/f,app)
shutil.copy(src.parent/'win/cm-nesting.html',app)
for f in ['Schnellstart.txt','Hinweise.txt']:
    if (src.parent/f).exists():shutil.copy(src.parent/f,payload)
paths=sorted(payload.rglob('*'),key=lambda f:len(f.parts),reverse=True)
size=sum(p.stat().st_size for p in paths if p.is_file())
remove=[]
for p in paths:
    if p.name=='CM-Nesting.exe':continue
    dest=str(p.relative_to(payload)).replace('/','\\')
    remove.append(('Delete' if p.is_file() else 'RMDir')+' "$INSTDIR\\'+dest+'"')
(cache/'remove.nsh').write_text('\n'.join(remove),encoding='utf-8')
shutil.copy(src/'installer.nsi',cache)
subprocess.run([os.environ.get('MAKENSIS','makensis'),'-V2','-DPAYLOAD_SIZE='+str(size//1024),'installer.nsi'],cwd=cache,check=True)
installer=cache/'CM-Nesting-0.9.0-Setup-x64.exe'
print(installer,sha(installer),installer.stat().st_size,flush=True)
out=cache/'inspect'
if out.exists():shutil.rmtree(out)
subprocess.run([os.environ.get('SEVENZIP','7zz'),'x',installer,'-o'+str(out),'-y','-bso0'],check=True)
n=0
for f in paths:
    if f.is_file():
        extracted=out/f.relative_to(payload)
        if not extracted.exists() or sha(extracted)!=sha(f):raise RuntimeError('Installer verification failed '+str(f))
        n+=1
print('Installer extraction and binary comparison passed:',n,'files')
