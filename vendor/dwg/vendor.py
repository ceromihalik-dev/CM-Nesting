"""Reproduce the local vendor files, with no npm build scripts or installation.
Opt-in online preparatory step. Not used by CM Nesting or its offline build.
"""
import gzip, hashlib, io, tarfile, tempfile, subprocess
from pathlib import Path
BASE = Path(__file__).resolve().parent
VERSION = '0.10.1'
NPM = 'https://registry.npmjs.org/@mlightcad/libredwg-web/-/libredwg-web-0.10.1.tgz'
SRC = 'https://codeload.github.com/mlightcad/libredwg-web/tar.gz/refs/tags/v0.10.1'
TGZ_SHA512 = 'd35cd0740874e0015206ae50dc02a1f93047168845ba8d51c23e076d58b31d0817988f44003aac80843ecaea12cf64b24cad25c0b9294e746bae7ded2d7adbc4'
SRC_SHA256 = '72a97f2f8a4012b2c3007a60c5c9ce4ba8f75180c3b0e30cc705117829034ceb'
def fetch(url, target):
    if not target.exists():
        subprocess.run(['curl','-fsSL','--retry','2',url,'-o',str(target)],check=True)
    return target.read_bytes()
def compress(data,path):
    with open(path,'wb') as target,gzip.GzipFile(filename='',mode='wb',fileobj=target,compresslevel=9,mtime=0) as zipped:
        zipped.write(data)
def vendor(folder):
    pkg=fetch(NPM,folder/'dwg.tgz')
    src=fetch(SRC,folder/'full.tgz')
    if hashlib.sha512(pkg).hexdigest()!=TGZ_SHA512 or hashlib.sha256(src).hexdigest()!=SRC_SHA256:
        raise ValueError('Archive differs from pinned v0.10.1')
    notices=[
        ('https://raw.githubusercontent.com/emscripten-core/emscripten/6.0.0/LICENSE','Emscripten-LICENSE.txt','620a78084fc7ca97c0b5dea9abf891f3ffcadfdbf305276f099c9c4e12fc1d86'),
        ('https://raw.githubusercontent.com/madler/zlib/v1.3.1/LICENSE','zlib-LICENSE.txt','845efc77857d485d91fb3e0b884aaa929368c717ae8186b66fe1ed2495753243')]
    for url,name,digest in notices:
        text=fetch(url,folder/name)
        if hashlib.sha256(text).hexdigest()!=digest:raise ValueError('Changed license text')
        (BASE/name).write_bytes(text)
    tag='libredwg-web-'+VERSION+'/'
    with tarfile.open(fileobj=io.BytesIO(pkg),mode='r:gz') as package, tarfile.open(fileobj=io.BytesIO(src),mode='r:gz') as upstream:
        for ext in ['js','wasm']:
            file='wasm/libredwg-web.'+ext
            binary=package.extractfile('package/'+file).read()
            if binary!=upstream.extractfile(tag+'bindings/javascript/'+file).read():
                raise ValueError('Source tag and release files differ')
            if ext=='js':(BASE/'libredwg-web.js').write_bytes(binary)
            else:compress(binary,BASE/'libredwg-web.wasm.gz')
        for file,name in [('COPYING','GPL-3.0.txt'),('AUTHORS','AUTHORS.txt')]:
            (BASE/name).write_bytes(upstream.extractfile(tag+file).read())
        tar=io.BytesIO()
        with tarfile.open(fileobj=tar,mode='w',format=tarfile.PAX_FORMAT) as out:
            for item in upstream:
                if not item.name.startswith(tag) or not item.isfile():continue
                relative=item.name[len(tag):]
                if relative.startswith(('test/test-data/','bindings/javascript/wasm/','bindings/javascript/examples/', 'bindings/javascript/test/')):continue
                if relative.startswith('examples/') and relative.endswith(('.log','.inc','.pi')):continue
                if relative.endswith(('.dwg','.dxf','.wasm','.png','.pdf','.jpg','.jpeg','.gif')):continue
                if relative=='AGENTS.md':continue
                item.mtime=0;item.pax_headers={}
                out.addfile(item,upstream.extractfile(item))
        compress(tar.getvalue(),BASE/'libredwg-web-0.10.1-source.tar.gz')
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as work:vendor(Path(work))
