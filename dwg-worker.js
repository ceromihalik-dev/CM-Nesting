/* A fresh dedicated worker receives DWG bytes and returns a DXF in memory.
   LibreDWG only sees hard-coded filenames inside its own memory filesystem.
   CM Nesting uses the same layer, block, curve and unit handling as DXF. */
async function loadDwgRuntime(){
  if(!globalThis.DecompressionStream||!globalThis.WebAssembly)
    throw Error('DWG benötigt einen aktuellen Browser mit WebAssembly und Gzip-Unterstützung.');
  const raw=atob(dwgGzip),zip=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)zip[i]=raw.charCodeAt(i);
  const stream=new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'));
  const wasmBinary=new Uint8Array(await new Response(stream).arrayBuffer());
  let notices=0;
  try{
    const module=await createModule({wasmBinary,locateFile:()=> 'embedded.wasm',
      print:()=>{},printErr:()=>{notices++;}});
    return {module,notices:()=>notices};
  }catch{
    throw Error('Das integrierte DWG-Modul konnte nicht gestartet werden. Bitte eine aktuelle Version von Edge oder Chrome verwenden.');
  }
}

// Omit thumbnails and non-graphical dictionaries. Keep the original header
// including units, TABLES (visibility), BLOCKS (instances) and ENTITIES.
function dwgSections(text){
  const wanted=new Set(['HEADER','TABLES','BLOCKS','ENTITIES']);
  const sections=[];
  const re=/(?:^|\n)[ \t]*0[ \t]*\r?\nSECTION[ \t]*\r?\n[ \t]*2[ \t]*\r?\n([A-Z_]+)[ \t]*\r?\n/g;
  const end=/\n[ \t]*0[ \t]*\r?\nENDSEC[ \t]*\r?(?=\n|$)/g;
  let m,len=0,model=false;
  while((m=re.exec(text))){
    end.lastIndex=re.lastIndex-1;
    if(!end.exec(text))throw Error('Der DWG-Konverter lieferte einen unvollständigen Abschnitt.');
    re.lastIndex=end.lastIndex;
    if(!wanted.has(m[1]))continue;
    if(m[1]==='ENTITIES')model=true;
    len+=end.lastIndex-m.index+1;
    if(len>19999990)throw Error('Zu viele DWG-Geometriedaten. Bitte die Zeichnung aufteilen.');
    sections.push(text.slice(m.index,end.lastIndex).trim());
  }
  if(!model || !/\n[ \t]*0[ \t]*\r?\nEOF\s*$/.test(text))
    throw Error('Keine vollständigen Zeichnungsdaten aus der DWG erhalten.');
  return sections.join('\n')+'\n0\nEOF\n';
}

async function importDwg(bytes){
  if(!(bytes instanceof Uint8Array))bytes=new Uint8Array(bytes);
  if(bytes.length>25000000)throw Error('DWG zu groß. Bitte auf höchstens 25 MB verkleinern.');
  const version=String.fromCharCode(...bytes.subarray(0,6));
  if(!/^AC\d{4}$/.test(version)||bytes.length<96)
    throw Error('Keine lesbare binäre DWG-Datei. Bitte Dateityp und Vollständigkeit prüfen.');
  const {module:m,notices}=await loadDwgRuntime(),fs=m.FS;
  const warnings=[];
  const input='drawing.dwg',output='drawing.dxf';
  let data;
  try{
    fs.writeFile(input,bytes);
    let status;
    try{status=m.dwg_write_dxf(input,output);}
    catch{throw Error('DWG konnte nicht dekodiert werden. Bitte die Datei überprüfen oder als ASCII-DXF speichern.');}
    if(status&8192)throw Error('Zu wenig Speicher für diese DWG. Die Zeichnung bitte vereinfachen.');
    if(status<0||status>=128||!fs.analyzePath(output).exists)
      throw Error('DWG '+version+' nicht lesbar (Code '+status+'). Beschädigte, geschützte oder inkompatible Datei. Bei Bedarf als ASCII-DXF speichern.');
    if(fs.stat(output).size>80000000)throw Error('Die DWG ist nach dem Entpacken zu umfangreich. Bitte in kleinere Zeichnungen teilen.');
    if(status||notices())warnings.push('Der DWG-Konverter hat Hinweise gemeldet. Bitte Maße und Vollständigkeit der Konturen prüfen.');
    data=fs.readFile(output);
  }finally{
    for(const entry of [input,output])try{fs.unlink(entry);}catch{}
  }
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(data);}
  catch{
    const meta=new TextDecoder('windows-1252').decode(data.subarray(0,2000));
    const cp=meta.match(/\$DWGCODEPAGE\s+3\s+ANSI_(\d+)/)?.[1];
    let decoder;
    try{if(cp)decoder=new TextDecoder('windows-'+cp);}catch{}
    text=(decoder||new TextDecoder('windows-1252')).decode(data);
    if(!decoder)warnings.push('Ältere Zeichenkodierung. Namen der DWG-Ebenen kontrollieren.');
  }
  const dxf=dwgSections(text);
  if(!/\$INSUNITS\s+70\s+\d+/.test(dxf))
    warnings.push('DWG ohne eindeutige Zeichnungseinheit. Maße prüfen und bei Bedarf die Einheit manuell wählen.');
  return {dxf,warnings,version};
}
