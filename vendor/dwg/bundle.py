"""Generate a network-free classic worker script for DWG to ASCII DXF.

Source artifacts are kept unmodified. At packaging time we replace Emscripten's
generated runtime function constructors with ordinary closures, so the browser
needs wasm-unsafe-eval but not unsafe-eval. Changes for CM Nesting, 2026-12-25.
"""
from pathlib import Path
import base64,gzip,hashlib
HERE=Path(__file__).resolve().parent

# Emscripten calls invoker(fn,...wired) with one free/static binding or a member.
# Destructor handling follows both modes of the original Embind glue.
INVOKER="""
function createJsInvoker(types,method,returns,isAsync){
  const n=types.length-2,stack=usesDestructorStack(types);
  return function(name,throwBindingError,invoke,fn,cleanup,fromWire,thisWire,...helpers){
    return function(...args){
      const dtors=stack?[]:null, wired=[];
      if(method)wired.push(thisWire(dtors,this));
      for(let i=0;i<n;i++)wired.push(helpers[i](dtors,args[i]));
      const result=invoke(fn,...wired);
      if(stack)cleanup(dtors);
      else {
        const first=method?1:2;
        let x=n;
        for(let i=first;i<types.length;i++)if(types[i].destructorFunction!==null)helpers[x++](wired[i-first]);
      }
      if(returns)return fromWire(result);
    };
  };
}
"""
EMVAL="""
var invokerFunction=function(handle,methodName,destructorsRef,args){
  const params=argFromPtr.map((decode,i)=>decode(args+i*GenericWireTypeSize));
  let ret;
  switch(kind){
    case 0:ret=Emval.toValue(handle)(...params);break;
    case 1:ret=Emval.toValue(handle)[getStringOrSymbol(methodName)](...params);break;
    case 2:ret=Reflect.construct(Emval.toValue(handle),params);break;
    case 3:ret=params.at(-1);break;
    default:throw new Error('Unbekannter Embind-Aufruf');
  }
  if(!retType.isVoid)return emval_returnValue(toReturnWire,destructorsRef,ret);
};
"""
def replace_between(source,start,end,replacement):
    left=source.index(start)
    right=source.index(end,left+len(start))
    return source[:left]+replacement+source[right:]

def bundle():
    glue=(HERE/'libredwg-web.js').read_bytes()
    data=(HERE/'libredwg-web.wasm.gz').read_bytes()
    if hashlib.sha256(glue).hexdigest()!='d8149b65fd46a9d453323efe4c8df31423f0cbfe0aa34c80518d369213396545' or hashlib.sha256(gzip.decompress(data)).hexdigest()!='c97614412e3cdf44e62f520fa877a50f2304e415c009a4567cdfb957efa0a9f9':
        raise ValueError('Unexpected LibreDWG artifact. Review wrapper compatibility before updating.')
    js=glue.decode('utf-8')
    js=replace_between(js,'function createJsInvoker(','function craftInvokerFunction(',INVOKER)
    js=replace_between(js,'var captures={toValue:Emval.toValue};','var functionName=`methodCaller',EMVAL)
    js=replace_between(js,'var ENVIRONMENT_IS_NODE=','var programArgs=[]','var ENVIRONMENT_IS_NODE=false;')
    js=replace_between(js,'var _scriptName=','var out=',"""var _scriptName='',scriptDirectory='',readAsync,readBinary;
function locateFile(){return 'embedded.wasm';}
""")
    js=js.replace('import.meta.url','self.location.href').replace('export default createModule;','')
    assert all(token not in js for token in ['import.meta','new Function(','export default','eval('])
    js='''/* @mlightcad/libredwg-web 0.10.1 · GPL-3.0
       GNU LibreDWG · Free Software Foundation, Inc. · GPL-3.0-or-later
       Offline wrapper modified by CM Nesting on 2026-12-25. */
'''+js+'\nconst dwgGzip="'+base64.b64encode(data).decode('ascii')+'";\n'+(HERE.parents[1]/'dwg-worker.js').read_text(encoding='utf-8')+'\n'
    assert '</script' not in js.lower()
    return js
if __name__=='__main__':print(bundle())
