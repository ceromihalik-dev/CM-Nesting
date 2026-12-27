/* Exercise the serial solver, disjoint worker lanes and shared incumbents.
   Keep the examples small so these assertions do not depend on clock speed. */
'use strict';
const assert=require('node:assert/strict');
const makeGeometry=require('../geometry.js'),G=makeGeometry();
const solve=Function(makeGeometry.toString()+';return '+require('../advanced.js').toString())();
const stock=(w,h,qty=10,id='a',zones=[])=>({id,w,h,qty,materialId:'m',zones});
const rect=(w,h,qty=1,step=360)=>({w,h,qty,step,materialId:'m',rings:[[[0,0],[w,0],[w,h],[0,h]]]});
const row=(id,x=0,y=0,copy=0,angle=0)=>({id,x,y,copy,angle});
const lock=(id,sheet,x=0,y=0)=>({...row(id,x,y),stockId:'a',sheet});
const cfg={margin:0,gap:2,objective:'sheets',seconds:5,thorough:true,alternatives:3,step:360,stocks:[stock(100,100)]};
function check(plans,parts,settings){
  const stockById=new Map(settings.stocks.map(s=>[s.id,s]));
  const expected=parts.flatMap(({qty},id)=>Array.from({length:qty},(_,copy)=>id+'_'+copy)).sort();
  for(const plan of plans){
    const used=new Map(),placed=[];
    assert.ok(plan.rank.every(Number.isFinite));
    assert.deepEqual(plan.sheets.flat().concat(plan.missing).map(a=>a.id+'_'+a.copy).sort(),expected);
    for(const [i,sheet] of plan.sheets.entries()){
      const stock=stockById.get(plan.stockIds[i]);
      assert.ok(stock&&sheet.length);
      const n=(used.get(stock)||0)+1;
      assert.ok(n<=stock.qty);
      used.set(stock,n);
      const obstacles=stock.zones.map(z=>G.zone(z,stock.w,stock.h));
      for(const a of sheet){
        const p=parts[a.id],s=G.shape(p,a.angle,settings.holes!==false);
        assert.equal(stock.materialId,p.materialId);
        assert.equal(a.angle%p.step,0);
        assert.ok(G.valid(s,a.x,a.y,obstacles,{...settings,...stock}));
        obstacles.push({...a,s});
        if(a.locked)placed.push({...a,sheet:i,stockId:stock.id});
      }
    }
    assert.deepEqual(placed,(settings.locks||[]).map(a=>({...a,locked:true})));
  }
}

async function main(){
  // Same catalogue, fixed order and no timeouts. Every ordinary pass runs
  // once and the merged candidates include exactly the same winning score.
  const pieces=[[45,27],[11,22],[22,31],[14,15],[22,10]].map(([w,h])=>rect(w,h,2,90));
  const options={...cfg,thorough:false,alternatives:5};
  const serial=solve(pieces,options),parallel=Array.from({length:4},(_,lane)=>solve(pieces,{...options,lane,lanes:4}));
  assert.ok(parallel.every(r=>r.attempts&&!r.timedOut));
  assert.equal(serial.attempts,parallel.reduce((sum,r)=>sum+r.attempts,0));
  const all=parallel.flatMap(r=>r.plans);
  assert.ok(all.some(p=>JSON.stringify(p.rank)===JSON.stringify(serial.plans[0].rank)));
  check(all,pieces,options);
  console.log('PASS four lanes split',serial.attempts,'distinct attempts and reproduce the serial winner.');

  // A 20 x 20 blank fits on either pinned plate. The second plate has a
  // small neutral gap. Placing it there preserves a wider offcut on plate 1.
  const blanks=[25,10,20].map(w=>rect(w,20));
  const opened={...cfg,locks:[lock(0,0),lock(1,1,24)],stocks:[stock(100,20)]};
  const first=solve(blanks,{...opened,thorough:false}),compared=solve(blanks,opened);
  check(compared.plans,blanks,opened);
  assert.equal(first.plans[0].metrics.remnant,1280);
  assert.equal(compared.plans[0].metrics.remnant,1460);
  assert.ok(compared.plans[0].sheets[1].some(a=>a.id===2));
  console.log('PASS multi-sheet search retained a 73 x 20 mm remnant instead of 64 x 20 mm.');

  // The target part is too wide for either available gap. Before moving it
  // from page 3, the solver has to displace a different part on page 1 or 2.
  const planks=[62,10,55,20,35].map(w=>rect(w,20));
  const seed={sheets:[[row(0),row(1,64)],[row(2),row(3,57)],[row(4)]],stockIds:['a','a','a']};
  const setup={...cfg,seed,locks:[lock(0,0),lock(2,1)],stocks:[stock(100,20)]};
  const original=JSON.stringify(seed),improved=solve(planks,setup);
  check(improved.plans,planks,setup);
  assert.equal(JSON.stringify(seed),original);
  assert.equal(improved.plans[0].sheets.length,2);
  assert.ok(improved.plans.some(p=>p.method==='Getauscht und Platte eingespart'));
  assert.ok(improved.plans.some(p=>p.method==='Platte eingespart'));
  const next=solve(planks,{...setup,seed:improved.plans[0],round:1});
  check(next.plans,planks,setup);
  assert.equal(next.plans[0].sheets.length,2);
  console.log('PASS three sheets reduced to two by relocation and swapping with two locked pieces.');

  // A V-notch with two inclined edges has a unique, non-grid insertion point.
  const t=50-2*Math.SQRT2;
  const triangle=[{...rect(125,60),rings:[[[0,0],[3,0],[53,50],[103,0],[125,0],[125,60],[0,60]]]},
    {...rect(2*t,t),rings:[[[0,0],[2*t,0],[t,t]]]}];
  const wedge={...cfg,locks:[lock(0,0)],stocks:[stock(125,60,1)]};
  const detailed=solve(triangle,wedge),best=detailed.plans[0];
  check(detailed.plans,triangle,wedge);
  assert.equal(best.missing.length,0);
  assert.ok(Math.abs(best.sheets[0][1].x-(3+2*Math.SQRT2))<1e-8);
  assert.equal(solve(triangle,{...wedge,gap:2.0001}).plans[0].missing.length,1);
  console.log('PASS exact angled contacts in a V-notch with a 2 mm gap. A 2.0001 mm request is rejected.');

  // Lane 0 only sees its first pass here, which cannot place the triangle.
  // A peer publishes the valid solution. An invalid peer cannot move a lock.
  const single={...wedge,lane:0,lanes:12};
  assert.equal(solve(triangle,single).plans[0].missing.length,1);
  const channel={extra:0,snapshot(){channel.incumbent=best;}};
  const collaboration=await solve(triangle,single,()=>{},channel);
  assert.equal(collaboration.plans[0].missing.length,0);
  check(collaboration.plans,triangle,single);
  const corrupt=structuredClone(best);
  corrupt.sheets[0][0].x+=.001;
  assert.equal(solve(triangle,{...single,seed:corrupt}).plans[0].missing.length,1);
  channel.incumbent=corrupt;channel.snapshot=()=>{};
  assert.equal((await solve(triangle,single,()=>{},channel)).plans[0].missing.length,1);
  console.log('PASS peer exchange accepted an improved plan and discarded invalid coordinates.');

  const loose=[rect(20,20),rect(35,25)],looseSeed={sheets:[[row(0,55,45),row(1,10,10)]],stockIds:['a']};
  const work={...cfg,seed:looseSeed,lane:0,lanes:12};
  let firstUpdate;
  const control={extra:1,snapshot(s){if(!firstUpdate){firstUpdate=s;assert.equal(control.extra,0);control.extra=2;}}};
  const packed=await solve(loose,work,()=>{},control);
  check(packed.plans,loose,work);
  assert.equal(firstUpdate.best.method,'Zusammengeschoben');
  assert.equal(control.extra,0);
  assert.equal(firstUpdate.best.metrics.remnant,7300);
  console.log('PASS compaction increases the usable offcut. Extra time is consumed before and after the seed.');

  // A pinned 20 x 20 part starts at (10,20) in sheet coordinates.
  const distances={bl:[10,80],br:[90,80],tl:[10,20],tr:[90,20],center:[40,30]};
  for(const [origin,[x,y]] of Object.entries(distances)){
    const o={...cfg,stocks:[{...stock(100,100),origin}],locks:[lock(0,0,10,20)]};
    const p=solve([rect(20,20)],o).plans[0];
    assert.ok(Math.abs(p.metrics.travel-Math.hypot(x,y))<1e-8);
  }
  console.log('PASS travel metrics start at the selected workpiece origin in all five profiles.');

  // A stale seed must not circumvent reserved stock, material or safety zones.
  const invalidSeeds=[
    {...looseSeed,stockIds:['other']},
    {...looseSeed,sheets:[[row(0,25),row(0,60)]]},
    {...looseSeed,sheets:[[row(0,25,0,0,90),row(1,60)]]},
    {...looseSeed,sheets:[[row(0,20),row(1,41)]]},
    {...looseSeed,sheets:[[row(0,12),row(1,34)]]},
    {...looseSeed,sheets:[[row(0,25)],[row(1,25)]],stockIds:['a','a']}
  ];
  const zones=[{x:0,y:0,w:8,h:20,clearance:4}];
  for(const invalid of invalidSeeds){
    const config={...work,seed:invalid,stocks:[stock(100,100,1,'a',zones),{...stock(100,100,1,'other'),materialId:'oak'}]};
    const r=solve(loose,config);
    assert.ok(r.plans.length);
    check(r.plans,loose,config);
    assert.ok(r.plans.every(p=>p.method!=='Übernommener Plan'));
  }
  console.log('PASS stale seeds cannot change material, copy counts, angles, clearances or inventory.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
