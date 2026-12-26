"""Inspect the Windows binary, resources and installed payload in a bundle.py build directory."""
from pathlib import Path
import pefile,sys,json,hashlib,struct
root=Path(sys.argv[1]).resolve()
payload=root/'inspect'
exe=payload/'CM-Nesting.exe'
expected=json.loads((Path(__file__).resolve().parents[1]/'desktop/package.json').read_text())['version']
installer=root/f'CM-Nesting-{expected}-Setup-x64.exe'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def info(p):
    pe=pefile.PE(str(p),fast_load=True)
    pe.parse_data_directories(directories=[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_RESOURCE']])
    v=pe.VS_FIXEDFILEINFO[0]
    version=tuple(c for n in (v.FileVersionMS,v.FileVersionLS) for c in (n>>16,n&65535))
    assert version==tuple(map(int,expected.split(".")))+(0,),version
    assert pe.OPTIONAL_HEADER.Subsystem==2
    assert any(e.id==14 for e in pe.DIRECTORY_ENTRY_RESOURCE.entries)
    assert pe.OPTIONAL_HEADER.DATA_DIRECTORY[4].Size==0
    print(p.name,hex(pe.FILE_HEADER.Machine),version,'GUI, icons, unsigned',p.stat().st_size,sha(p))
    return pe
install=info(installer)
assert install.FILE_HEADER.Machine in (0x14c,0x8664)
app=info(exe)
assert app.FILE_HEADER.Machine==0x8664
assert app.OPTIONAL_HEADER.Magic==0x20b
original=Path(__file__).resolve().parents[1]
adir=payload/'resources/app'
assert json.loads((adir/'package.json').read_text())['main']=='main.cjs'
for f in ['main.cjs','preload.cjs','package.json','nest.ico','cm-nesting.html','updates.cjs','updates-ui.cjs','channel.json']:
    src=original/('win' if f.endswith('.html') else 'desktop')/f
    assert sha(src)==sha(adir/f)
for f in ['locales/de.pak','locales/en-US.pak','Schnellstart.txt','Hinweise.txt','LICENSE','LICENSES.chromium.html','icudtl.dat','resources.pak','v8_context_snapshot.bin','ffmpeg.dll']:
    assert (payload/f).is_file()
assert not (payload/'resources/default_app.asar').exists()
assert 'nodeIntegration:false' in (adir/'main.cjs').read_text()
assert '--no-sandbox' not in (adir/'main.cjs').read_text()
assert (payload/'version').read_text().strip()=='45.8.2'
print('PASS version, resources, x64, runtime, application files and licenses.')
