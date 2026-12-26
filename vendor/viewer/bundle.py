"""Embed Earcut for the offline viewer. No node modules or downloads required."""
from pathlib import Path
import hashlib
root=Path(__file__).resolve().parent
def bundle():
    data=(root/'earcut.js').read_bytes()
    if hashlib.sha256(data).hexdigest()!='de601e32e96778444b45bcb9ccf57f423a453df43ebc50bfaf8236bd5284083e':
        raise ValueError('Verify the new Earcut source before building.')
    terms=(root/'LICENSE').read_text(encoding='utf-8')
    source='/* Mapbox Earcut 2.2.4\n'+terms+'*/\n;globalThis.cmEarcut=(()=>{const module={exports:{}};\n'+data.decode()+'\nreturn module.exports;})();\n'
    assert '</script' not in source.lower()
    return source
if __name__=='__main__':print(bundle())
