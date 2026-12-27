/* All geometry stays in millimetres. A displayed inch value is rounded for
 * readability, never used to overwrite an unedited millimetre dimension. */
const units=(()=>{
  const scale={mm:1,cm:10,in:25.4};
  const ranges={w:[1,100000],h:[1,100000],margin:[0],gap:[.01,100000]};
  const saved=localRead('displayUnit','mm');
  const valid=v=>typeof v==='string'&&Object.hasOwn(scale,v);
  let mode=valid(saved)?saved:'mm';
  const values=new Map();
  function input(mm){
    if(!Number.isFinite(mm))return '';
    if(mode==='mm')return String(mm);
    return String(Number((mm/scale[mode]).toFixed(6)));
  }
  function decimal(mm,d=2){
    return fmt(mm/scale[mode],d+(mode==='in'?2:mode==='cm'?1:0));
  }
  function length(mm,d){return decimal(mm,d)+' '+mode;}
  function size(w,h,d,depth){return decimal(w,d)+' × '+(depth==null?length(h,d):decimal(h,d)+' × '+length(depth,d));}
  function toMM(value){
    if(!Number.isFinite(value)||mode==='mm')return value;
    // Shift the decimal point in base ten. For instance, 3 in is 76.2 mm,
    // not the floating-point product 76.19999999999999.
    const [digits,exp]=String(value).split('e'),places=digits.split('.')[1]?.length||0;
    const integer=BigInt(digits.replace('.',''))*(mode==='in'?254n:1n);
    return Number(integer+'e'+(Number(exp||0)-places+(mode==='in'?-1:1)));
  }
  function put(key,mm){
    const field=$(key);
    field.value=input(mm);
    values.set(key,{text:field.value,mm});
  }
  function read(key){
    const field=$(key),last=values.get(key);
    if(last&&field.value===last.text)return last.mm;
    const mm=toMM(field.valueAsNumber);
    values.set(key,{text:field.value,mm});
    return mm;
  }
  function configure(){
    document.documentElement.dataset.displayUnit=mode;
    document.querySelector('.unitTag').textContent=mode;
    for(const [key,[min,max]] of Object.entries(ranges)){
      const field=$(key);
      field.min=input(min);
      if(max!=null)field.max=input(max);
      if(key==='gap'||key==='margin'){
        field.nextElementSibling.textContent=mode;
        field.setAttribute('aria-label',(key==='gap'?'Teileabstand':'Randabstand')+' in '+mode);
      }
    }
    for(const option of $('format').options){
      if(option.value==='custom')continue;
      const [w,h]=option.value.split('x').map(Number);
      option.textContent=size(w,h);
    }
  }
  function hint(){
    for(const key of Object.keys(ranges)){
      const field=$(key);
      if(mode==='mm'||!Number.isFinite(cfg[key]))field.removeAttribute('title');
      else field.title=fmt(cfg[key],6)+' mm';
    }
  }
  function set(next){
    if(!valid(next))throw new RangeError('displayUnit');
    localWrite('displayUnit',next);
    if(next===mode)return;
    mode=next;
    configure();setControls();
    // Do not call changedPlan or render() here. The selected layout, undo
    // stack and dimensions, even in a restored project, must remain intact.
    renderList();draw();
  }
  configure();
  return {configure,get:()=>mode,set,put,read,hint,decimal,length,size,isField:key=>Object.hasOwn(ranges,key)};
})();
