"""Cross-check stock allocation, copy identity, scores and geometric safety with GEOS."""
import json
from collections import Counter
import subprocess
from nest_validation import cases, rect, oval, part, verify, EPS, ROOT
from shapely import affinity
from shapely.geometry import Polygon, box

def run(jobs):
    js = """
    const g=require('./geometry.js'), a=require('./advanced.js');
    const run=Function(g.toString()+';return '+a.toString())();
    const jobs=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
    const output=jobs.map(({parts,cfg})=>{
      const ticks=[];
      try {
        const res=run(parts,cfg,v=>ticks.push(v));
        if(ticks[0]!==0||ticks.at(-1)!==1||ticks.some((v,i)=>v<ticks[i-1]||v>1||v<0))throw Error('progress');
        return res;
      }catch(e){return {error:String(e)};}
    });
    process.stdout.write(JSON.stringify(output));
    """
    res = subprocess.run(['node', '-e', js], cwd=ROOT, input=json.dumps(jobs),
                         text=True, capture_output=True, timeout=120)
    if res.returncode:
        raise RuntimeError(res.stderr)
    return json.loads(res.stdout)


def verify_advanced(job, plan):
    cfg = job['cfg']
    parts = job['parts']
    stocks = {s['id']: s for s in cfg['stocks']}
    margin, gap = cfg['margin'], cfg['gap']
    req = {(i, j) for i, p in enumerate(parts) for j in range(p['qty'])}
    used = Counter(plan['stockIds'])
    assert all(used[sid] <= stocks[sid]['qty'] for sid in used)
    assert len(plan['sheets']) == len(plan['stockIds']) == len(plan['remnants'])
    locks = {(a['id'], a['copy']): a for a in cfg.get('locks', [])}
    area, net, cost, remnant, pairs = 0, 0, 0, 0, 0
    for sid, sheet, left in zip(plan['stockIds'], plan['sheets'], plan['remnants']):
        s = stocks[sid]
        area += s['w']*s['h']
        cost += s.get('price', 0)
        obs = [box(z['x'], z['y'], z['x']+z['w'], z['y']+z['h']) for z in s.get('zones', [])]
        if left['area']:
            x,y,w,h = (left[k] for k in ('x','y','w','h'))
            assert min(x, y, s['w']-x-w, s['h']-y-h) >= margin-EPS
            assert abs(left['area']-w*h)<EPS
            r = box(x,y,x+w,y+h)
            assert all(r.distance(o)>=gap-EPS for o in obs)
            remnant = max(remnant, w*h)
            obs.append(r)
        for pos in sheet:
            k = pos['id'], pos['copy']
            req.remove(k)
            if k in locks:
                old = locks.pop(k)
                assert old['stockId']==sid and pos['locked']
                assert all(old[v]==pos[v] for v in ('x','y','angle'))
            p = parts[pos['id']]
            assert p['materialId']==s['materialId']
            assert pos['angle'] in range(0,360,p.get('step',cfg.get('step',90)))
            net += Polygon(p['rings'][0],p['rings'][1:]).area
            poly = Polygon(p['rings'][0],p['rings'][1:] if cfg.get('holes',True) else [])
            q = affinity.rotate(poly,pos['angle'],origin=(0,0))
            q = affinity.translate(q,pos['x']-q.bounds[0],pos['y']-q.bounds[1])
            x,y,x1,y1 = q.bounds
            assert min(x, y, s['w']-x1, s['h']-y1)>=margin-EPS
            for b in obs:
                pairs += 1
                assert q.distance(b)>=gap-EPS, (pos, b.bounds, q.distance(b))
            obs.append(q)
    for pos in plan['missing']:
        req.remove((pos['id'], pos['copy']))
    assert not req and not locks
    expected = dict(area=area,net=net,waste=area-net,cost=cost,remnant=remnant)
    for k,v in expected.items():
        assert abs(v-plan['metrics'][k])<1e-5, (k,v,plan['metrics'][k])
    return pairs

def stock(sid,w,h,n=1,m='wood',price=0,zones=()):
    return dict(id=sid,w=w,h=h,qty=n,price=price,materialId=m,zones=zones)

def item(r,*holes,m='wood',n=1,step=90):
    return dict(**part(r,*holes,qty=n),materialId=m,step=step)

def job(parts,stocks,**kw):
    return dict(parts=parts,cfg={'gap':5,'margin':0,'seconds':2,'alternatives':4,'stocks':stocks,**kw})

def main():
    if not __debug__: raise RuntimeError("Run without -O")
    samples=list(cases())
    for c in samples:
        for p in c['parts']: p['materialId']='wood'
        cfg=c['cfg']
        cfg.update(stocks=[stock('std',cfg['w'],cfg['h'],500)],seconds=1.5,alternatives=3)
    count=0
    pairs=0
    for c,res in zip(samples,run(samples)):
        assert 'error' not in res, (c['name'],res)
        for i,p in enumerate(res['plans']):
            try:
                # A non-winning strategy can legitimately leave more parts unplaced.
                verify(c if i==0 else {**c,'expected':None},p)
                pairs+=verify_advanced(c,p)
            except Exception as e:
                raise RuntimeError((c['name'], i, p['method'], res['timedOut'])) from e
            count+=1
    print('PASS',len(samples),'legacy jobs,',count,'advanced layouts,',pairs,'distance checks.')
    lock=dict(stockId='a',sheet=2,id=0,copy=1,x=5,y=5,angle=0)
    z=dict(x=42,y=0,w=30,h=100)
    stocks=[stock('a',120,100,zones=[z]),stock('b',200,200,2,'oak'),stock('c',100,100,0,'zero')]
    order=[item(rect(30,40),n=4),item(rect(190,190),n=3,m='oak'),
           item(rect(10,10),m='metal'),item(rect(90,60),m='zero'),item(rect(200,201))]
    target=job(order,stocks,locks=[lock],margin=5)
    qa=[target]
    plank=affinity.rotate(Polygon(rect(140,12)),17,origin=(0,0))
    plank=affinity.translate(plank,-plank.bounds[0],-plank.bounds[1])
    qa.append(job([item(list(plank.exterior.coords)[:-1],step=1)],[stock('p',140,12)]))
    qa.append(job([item(oval(70,35,sides=720),step=1)],[stock('p',35,70)]))
    goals=['cost','sheets','waste','remnant','travel']
    for obj in goals:
        qa.append(job([item(rect(100,100),n=2)],[stock('s',105,105,2,price=3),stock('l',220,110,price=5)],objective=obj))
    qa.append(job([item(oval(90,90,sides=160),step=1,n=500)],[stock('t',400,300,500)],seconds=.02))
    qa.append(job([item(rect(8,8),n=500,step=360)],[stock('t',350,350)],seconds=3,alternatives=1))
    qa.append(job([item(rect(25,18.75),n=500,step=1)],[stock('t',1200,800)],seconds=1,alternatives=3))
    qa.append(job([item(rect(100,100),n=2)],[stock('s',105,105,2,price=3),stock('l',220,110,price=5)],
                  objective='cost',thorough=False,alternatives=1))
    for i,(jobdata,res) in enumerate(zip(qa,run(qa))):
        assert 'error' not in res,res
        for p in res['plans']: verify_advanced(jobdata,p)
        best=res['plans'][0]
        if i==0: assert sorted(b['reason'] for b in best['missing'])==['material','oversize','space','stock'],best
        elif i==8: assert res['timedOut']
        else: assert not best['missing'],(i,len(best['missing']))
        if i==10: assert all(not p['missing'] for p in res['plans'])
        if i==11: assert best['stockIds']==['l']
        if 3<=i<=7:
            assert len(res['plans'])>=2
            assert best['stockIds']==(['s','s'] if goals[i-3] in ('waste','travel') else ['l'])
    bad=[]
    for patch in [dict(x=-1),dict(x=31),dict(stockId='b'),dict(angle=1),dict(copy=5)]:
        bad.append(job(order,stocks,locks=[{**lock,**patch}]))
    bad += [job(order,stocks,locks=[lock,lock]),job(order,stocks,locks=[lock,{**lock,'sheet':3,'copy':2}]),
            job(order,stocks,gap=0),job(order,stocks,margin=-1),job([item(rect(3,3),n=501)],stocks)]
    for res in run(bad):
        assert 'error' in res and 'Error:' in res['error'],res
    print('PASS',len(qa),'advanced stock, angle, metric and budget jobs,',len(bad),'invalid input rejections.')

if __name__=='__main__': main()
