"""Generate stand-alone STEP worker with compressed WASM and CSP-safe closures.

CM Nesting, 2026-12-25. Original npm artifacts stay intact on disk. Replace
Emscripten's dynamic invoker generation during bundling. Keep arguments,
converters and destructor handling for the synchronous OCCT/Embind bindings.
"""
import base64, gzip, hashlib
from pathlib import Path
here=Path(__file__).resolve().parent

INVOKER="""
function craftInvokerFunction(humanName,argTypes,classType,cppInvokerFunc,cppTargetFunc,isAsync){
  const first=(argTypes[1]!==null && classType!==null)?1:2;
  const stack=usesDestructorStack(argTypes),returns=argTypes[0].name!=='void';
  return createNamedFunction(humanName,function(...args){
    const cleanup=stack?[]:null, values=[];
    for(let i=first;i<argTypes.length;i++){
      const arg=i===1?this:args[i-2];
      values.push(argTypes[i].toWireType(cleanup,arg));
    }
    const result=cppInvokerFunc(cppTargetFunc,...values);
    if(stack)runDestructors(cleanup);
    else for(let i=first;i<argTypes.length;i++){
      const destroy=argTypes[i].destructorFunction;
      if(destroy!==null)destroy(values[i-first]);
    }
    if(returns)return argTypes[0].fromWireType(result);
  });
}
"""
EMVAL="""
var invokerFunction=function(obj,func,destructorsRef,args){
  const values=[];
  let offset=0;
  for(const type of types){
    values.push(type.readValueFromPointer(args+offset));
    offset+=type.argPackAdvance;
  }
  const rv=kind===1?Reflect.construct(func,values):func.apply(obj,values);
  if(!retType.isVoid)return emval_returnValue(retType,destructorsRef,rv);
};
"""
def replace_between(js,start,end,new):
    a=js.index(start)
    b=js.index(end,a+len(start))
    return js[:a]+new+js[b:]
def bundle():
    lib=here/'lib'
    code=(lib/'occt-import-js.js').read_bytes()
    if hashlib.sha256(code).hexdigest()!='3fb44ce11d00611f9b3f3c5775d520ebab48930c1f08279b7b1316f05f0d3379':
        raise ValueError('OCCT wrapper changed. Review CSP compatibility before rebuilding.')
    code=code.decode('utf-8')
    code=replace_between(code,'function newFunc(constructor,argumentList)','var ensureOverloadTable=',INVOKER)
    code=replace_between(code,'var emval_get_global=','var __emval_get_global=', 'var emval_get_global=()=>globalThis;')
    code=replace_between(code,'var functionBody=`return function (obj, func, destructorsRef, args)','var functionName=`methodCaller',EMVAL)
    assert 'newFunc(Function' not in code and 'new Function(' not in code and 'eval(' not in code
    clipping=(lib/'clipper.js').read_text(encoding='utf-8')
    wasm=base64.b64encode(gzip.compress((lib/'occt-import-js.wasm').read_bytes(),compresslevel=9,mtime=0)).decode('ascii')
    binary="""async function stepWasmBinary(){
      if(typeof DecompressionStream!=='function')throw Error('Für STEP bitte eine aktuelle Edge- oder Chrome-Version verwenden.');
      const text=atob('"""+wasm+"""'),data=new Uint8Array(text.length);
      for(let j=0;j<text.length;j++)data[j]=text.charCodeAt(j);
      const raw=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Uint8Array(await new Response(raw).arrayBuffer());
    }"""
    notices=['Open CASCADE Technology (OCCT) is used by this STEP importer.',
             'occt-import-js 0.0.23 / LGPL 2.1 / https://github.com/kovacsv/occt-import-js',
             'Offline wrapper adapted by CM Nesting on 2026-12-25 for CSP-safe execution.']
    for name in ('license.occt-import-js.txt','OCCT_LGPL_EXCEPTION.txt','BOOST-LICENSE.txt','JSBN-LICENSE.txt'):
        notices.append((lib/name).read_text(encoding='utf-8'))
    licenses='\n'.join('// '+line for line in '\n'.join(notices).splitlines())
    worker=(here.parents[1]/'step-worker.js').read_text(encoding='utf-8')
    result='\n;\n'.join([licenses,code,clipping,binary,worker])+'\n'
    assert '</script' not in result.lower()
    return result
if __name__=='__main__':
    print(bundle())
