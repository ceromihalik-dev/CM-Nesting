"""Reproduce the upstream STEP components in a new directory.

Optional for maintenance. Running or building the app does not download files.
Use --occt to check out OCCT's C++ source at the revision used by the wrapper.
Use --cache directory to read the three npm archives from disk.
"""
import argparse, hashlib, io, subprocess, tarfile, urllib.request
from pathlib import Path
OCCT='d2abb6d844231cb8f29be6894440874a4700e4a5'
URL='https://registry.npmjs.org/'
ARCHIVES={
    'occt':('occt-import-js/-/occt-import-js-0.0.23.tgz','4457d84176055f90b5981d40cb09b44a17142b35ceaff5734e797384148324e47a60200fb751d80b37975a0d6fc308e7fdc531c2a44d861b5fd5d95ec2865809'),
    'clipper':('clipper-lib/-/clipper-lib-6.4.2.tgz','927825863417e6284d8ff5c222ceb3087ad37a676f1d8dcb3d93fd5c1da7ab6ff78a0c98305b9e157b5fa7ce1b689bc413e7fca4ed594b85157848262e7029ad'),
    'jsbn':('jsbn/-/jsbn-1.1.0.tgz','e1b61557768032d0d34eee3ec6c0d86bab32f46c89ebdfda9acbbdb18176cea8e2128640e71262dc1adf5f7b98fbf21e908bbb33074e6dd6c35a9a19741bf7fc'),
}
def restore():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('destination',type=Path)
    parser.add_argument('--cache',type=Path)
    parser.add_argument('--occt',action='store_true')
    args=parser.parse_args()
    root=args.destination
    root.mkdir(exist_ok=False,parents=True)
    lib=root/'lib'
    lib.mkdir()
    for key,(url,digest) in ARCHIVES.items():
        if args.cache:
            archive=(args.cache/(key+'.tgz')).read_bytes()
        else:
            with urllib.request.urlopen(URL+url,timeout=60) as request:
                archive=request.read()
        if hashlib.sha512(archive).hexdigest()!=digest:
            raise ValueError('Integrity check failed: '+url)
        with tarfile.open(fileobj=io.BytesIO(archive),mode='r:gz') as package:
            for entry in package:
                if not entry.isfile() or not entry.name.startswith('package/'):continue
                name=entry.name[len('package/'):]
                if '..' in Path(name).parts or Path(name).is_absolute():continue
                if key=='occt' and (name in ('.gitmodules','CMakeLists.txt','LICENSE.md','README.md','package.json') or name.startswith(('tools/','occt-import-js/'))):
                    path=root/'source'/name
                elif key=='occt' and name in ('dist/occt-import-js.js','dist/occt-import-js.wasm','dist/license.occt.txt','dist/license.occt-import-js.txt'):
                    path=lib/Path(name).name
                elif key=='clipper' and name=='clipper.js':
                    path=lib/'clipper.js'
                elif key=='jsbn' and name=='LICENSE':
                    path=lib/'JSBN-LICENSE.txt'
                else:continue
                path.parent.mkdir(parents=True,exist_ok=True)
                path.write_bytes(package.extractfile(entry).read())
    for name in ('BOOST-LICENSE.txt','LICENSE_LGPL_21.txt','OCCT_LGPL_EXCEPTION.txt'):
        (lib/name).write_bytes((Path(__file__).parent/'lib'/name).read_bytes())
    for path in (p for p in root.rglob('*') if p.is_file()):
        current=Path(__file__).parent/path.relative_to(root)
        if current.exists() and path.read_bytes()!=current.read_bytes():
            print('Different from current copy:',current)
    if args.occt:
        repo=root/'source'/'occt'
        subprocess.run(['git','init',str(repo)],check=True)
        subprocess.run(['git','-C',str(repo),'fetch','--depth=1','https://github.com/Open-Cascade-SAS/OCCT.git',OCCT],check=True)
        subprocess.run(['git','-C',str(repo),'checkout','--detach',OCCT],check=True)
    print('Restored',root)
if __name__=='__main__':restore()
