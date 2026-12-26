"""Independent geometry and quantity checks. Run with Python 3, Shapely and Node.

    python3 tests/nest_validation.py

The JavaScript engine supplies only index, copy, angle, and origin. GEOS via
Shapely reconstructs every polygon from the original coordinates and verifies
all clearances without using the JS transformation or intersection routines.
"""
import json
import math
from pathlib import Path
import random
import subprocess
from time import perf_counter

from shapely import affinity
from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parents[1]
EPS = 2e-7  # millimetres, larger than engine comparison tolerance (1e-7)
DEFAULTS = dict(w=500, h=400, margin=10, gap=5, step=90,
                holes=True, multi=True, thorough=False)


def rect(w, h, x=0, y=0):
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]


def oval(w, h, x=0, y=0, sides=48):
    return [[x + w/2 * (1 + math.cos(math.tau*j/sides)),
             y + h/2 * (1 + math.sin(math.tau*j/sides))] for j in range(sides)]


def part(outer, *holes, qty=1):
    p = Polygon(outer, holes)
    x, y, w, h = p.bounds
    assert p.is_valid and abs(x) < EPS and abs(y) < EPS and p.area > 0
    return dict(rings=[outer, *holes], w=w, h=h, qty=qty)


def fixture(name, parts, expected=None, **cfg):
    return dict(name=name, parts=parts, cfg={**DEFAULTS, **cfg}, expected=expected)


def cases():
    # A full-plate frame, two pieces with exactly 5 mm remaining on all sides.
    frame = part(rect(300, 220), rect(200, 120, 50, 50))
    fill = part(rect(92.5, 110), qty=2)
    for enabled, multi, expected in [(True, True, (1, 0, 2)), (False, True, (2, 0, 0)),
                                     (False, False, (1, 2, 0))]:
        yield fixture(f'frame holes={enabled} multi={multi}', [frame, fill], expected,
                      w=320, h=240, holes=enabled, multi=multi, step=360)
    yield fixture('two levels of nesting', [
        part(rect(390, 340), rect(330, 280, 30, 30)),
        part(rect(320, 270), rect(260, 210, 30, 30)),
        part(rect(250, 200)),
    ], (1, 0, 2), w=410, h=360)
    yield fixture('two holes, circle and rectangle', [
        part(rect(380, 240), oval(160, 160, 20, 40), rect(160, 200, 200, 20)),
        part(oval(146, 146)), part(rect(150, 190)),
    ], (1, 0, 2), w=400, h=260, step=360)
    yield fixture('diagonal fit in hole', [
        part(rect(130, 130), rect(100, 100, 15, 15)), part(rect(110, 10))
    ], (1, 0, 1), w=150, h=150, step=45)
    yield fixture('insufficient clearance in hole', [
        frame, part(rect(190.0001, 110))
    ], (1, 1, 0), w=320, h=240, multi=False)
    yield fixture('concave open pocket', [
        part([[0, 0], [160, 0], [160, 40], [40, 40], [40, 140], [0, 140]]),
        part(rect(111, 91))
    ], (1, 0, 0), w=180, h=160, step=360)
    yield fixture('concave closed pocket', [
        part(rect(210, 180), [[15, 15], [195, 15], [195, 60],
                              [80, 60], [80, 165], [15, 165]]),
        part(rect(54, 138)), part(rect(104, 34)),
    ], (1, 0, 2), w=230, h=200, step=360)
    yield fixture('circle inside circular cutout', [
        part(oval(200, 200), oval(150, 150, 25, 25)), part(oval(138, 138)),
    ], (1, 0, 1), w=220, h=220)
    yield fixture('minimum gap rectangular', [part(rect(45, 80), qty=2)],
                  (1, 0, 0), w=90.01, h=80, margin=0, gap=.01, step=360)
    yield fixture('minimum gap rotation search', [part(rect(45, 80), qty=2)],
                  (1, 0, 0), w=90.01, h=80, margin=0, gap=.01, step=90, thorough=True)
    yield fixture('minimum gap irregular', [part(oval(50, 50), qty=10),
                  part([[0, 0], [50, 0], [47, 42], [5, 47]], qty=3)],
                  w=225, h=148, margin=0, gap=.01)
    for step in (360, 180, 90, 45):
        fits = step <= 90
        yield fixture(f'rotation {step} vertical plank', [part(rect(120, 30))],
                      (int(fits), int(not fits), 0), w=50, h=140, step=step)
        fits = step == 45
        yield fixture(f'rotation {step} diagonal plank', [part(rect(110, 10))],
                      (int(fits), int(not fits), 0), w=110, h=110, step=step)
    yield fixture('quantity zero, overflow and impossible', [
        part(rect(10, 10), qty=0), part(rect(70, 70), qty=3),
        part(rect(1200, 1200), qty=2),
    ], (1, 4, 0), w=100, h=100, multi=False)
    yield fixture('quantity zero only', [part(rect(40, 30), qty=0)], (0, 0, 0))
    yield fixture('empty selection', [], (0, 0, 0))
    yield fixture('multi-plate exact capacity', [part(rect(50, 70), qty=13)],
                  (4, 0, 0), w=125, h=165, step=360)
    yield fixture('fractional dimensions', [
        part(rect(23.125, 45.125), qty=5), part(oval(35.62, 18.625), qty=4),
        part(rect(90.5, 100.5), rect(74.5, 83.5, 8, 8.5), qty=2),
    ], w=190.125, h=170.625, margin=5.875, gap=2.375, thorough=True)
    # Repeatable, non-axis-aligned convex and concave contours.
    rng = random.Random(510082)
    for run in range(12):
        pieces = [part(rect(158, 133), oval(136, 104, 11, 12), qty=1+run % 2)]
        for idx in range(5):
            n = rng.randrange(5, 13)
            points = []
            for j in range(n):
                theta = math.tau*j/n
                r = rng.uniform(24, 55) * (0.53 if j % 2 else 1)
                points.append([r*math.cos(theta), r*math.sin(theta)])
            x, y, _, _ = Polygon(points).bounds
            pieces.append(part([[a-x, b-y] for a, b in points], qty=rng.randint(1, 3)))
        pieces.append(part(rect(57.5, 88.75), qty=2))
        yield fixture(f'irregular set {run}', pieces, w=310, h=255,
                      step=(360, 180, 90, 45)[run % 4], holes=bool(run % 3),
                      gap=(.01, 2.5, 5)[run % 3], margin=(0, 4, 10)[run % 3],
                      multi=bool(run % 4), thorough=run in (2, 7))


def verify(case, result):
    parts, cfg = case['parts'], case['cfg']
    w, h, margin, gap = (cfg[k] for k in ('w', 'h', 'margin', 'gap'))
    requests = {(i, j) for i, p in enumerate(parts) for j in range(p['qty'])}
    remaining = set(requests)
    angles = range(0, 360, cfg['step'])
    variants = {}
    possible = set()
    for i, p in enumerate(parts):
        poly = Polygon(p['rings'][0], p['rings'][1:] if cfg['holes'] else [])
        for angle in angles:
            rotated = affinity.rotate(poly, angle, origin=(0, 0))
            x, y, x1, y1 = rotated.bounds
            variants[i, angle] = affinity.translate(rotated, -x, -y)
            if x1-x <= w-2*margin+EPS and y1-y <= h-2*margin+EPS:
                possible.add(i)

    assert cfg['multi'] or len(result['sheets']) <= 1
    nested, pairs = 0, 0
    for sheet in result['sheets']:
        assert sheet
        polygons = []
        holes = []
        for pos in sheet:
            key = pos['id'], pos['copy']
            assert key in remaining, ('unrequested, duplicate or unselected', pos)
            remaining.remove(key)
            assert pos['angle'] in angles, ('disallowed rotation', pos)
            p = affinity.translate(variants[pos['id'], pos['angle']], pos['x'], pos['y'])
            x, y, x1, y1 = p.bounds
            assert p.is_valid and min(x, y, w-x1, h-y1) >= margin-EPS, ('boundary', pos, p.bounds)
            for other, q in polygons:
                pairs += 1
                clearance = p.distance(q)
                assert clearance >= gap-EPS, ('clearance', pos, other, clearance, gap)
            holes.extend(Polygon(r) for r in p.interiors)
            polygons.append((pos, p))
        nested += sum(any(hole.contains(p) for hole in holes) for _, p in polygons)

    for missing in result['missing']:
        key = missing['id'], missing['copy']
        assert key in remaining, ('unrequested missing or already placed', missing)
        remaining.remove(key)
        assert bool(missing['oversize']) == (missing['id'] not in possible), ('oversize', missing)
        assert not cfg['multi'] or missing['oversize'], ('placeable part omitted', missing)
    assert not remaining, ('unaccounted requests', remaining)
    counts = len(result['sheets']), len(result['missing']), nested
    if case['expected'] is not None:
        assert counts == case['expected'], ('sheets, missing, nested', counts, case['expected'])
    return len(requests)-counts[1], pairs, nested, counts[1]


def verify_detection(case, recovered):
    # Every fixture part was also imported in JS as disordered loose edges
    # (alternating orientation) plus reversed closed inner rings.
    assert len(recovered) == len(case['parts'])
    for original, detected in zip(case['parts'], recovered):
        assert len(detected['parts']) == 1 and not detected['open'] and not detected['warnings']
        p = detected['parts'][0]
        expected = Polygon(original['rings'][0], original['rings'][1:])
        got = affinity.translate(Polygon(p['rings'][0], p['rings'][1:]), p['x'], p['y'])
        assert got.is_valid and expected.symmetric_difference(got).area < EPS
        assert abs(expected.area - p['area']) < EPS


def main():
    if not __debug__:
        raise RuntimeError('Run without python -O to enable validation.')
    fixtures = list(cases())
    js = """
    const makeGeometry=global.makeGeometry=require('./geometry.js');
    const nest=require('./nest.js');
    const fixtures=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
    const g=makeGeometry();
    function detect({rings}){
        const paths=rings[0].map((p,i,r)=>{
            const q=r[(i+1)%r.length];
            return {points:i%2?[q,p]:[p,q],closed:false,layer:'CUT'};
        });
        const shuffled=paths.filter((_,i)=>!(i%2)).concat(paths.filter((_,i)=>i%2));
        for(const hole of rings.slice(1))
            shuffled.unshift({points:hole.slice().reverse(),closed:true,layer:'INNER'});
        return g.detect(shuffled);
    }
    const output=fixtures.map(({parts,cfg})=>({layout:nest(parts,cfg),recovered:parts.map(detect)}));
    process.stdout.write(JSON.stringify(output));
    """
    t = perf_counter()
    res = subprocess.run(['node', '-e', js], cwd=ROOT, input=json.dumps(fixtures),
                         text=True, capture_output=True, timeout=120)
    if res.returncode:
        raise RuntimeError(res.stderr)
    results = json.loads(res.stdout)
    assert len(fixtures) == len(results)
    t1 = perf_counter()
    totals = [0, 0, 0, 0]
    for case, result in zip(fixtures, results):
        try:
            verify_detection(case, result['recovered'])
            values = verify(case, result['layout'])
        except AssertionError as err:
            raise AssertionError(f"{case['name']} {case['cfg']} {err}") from err
        totals = [a + b for a, b in zip(totals, values)]
    contours = sum(len(c['parts']) for c in fixtures)
    print(f'PASS {len(fixtures)} cases, {contours} detected parts, {totals[0]} placements, {totals[1]} pair clearances, '
          f'{totals[2]} nested, {totals[3]} unplaced accounted for.')
    print(f'Node {t1-t:.2f} s, Shapely {perf_counter()-t1:.2f} s.')


if __name__ == '__main__':
    main()
