"""SVG regression tests with Python 3 and Playwright. Set CHROME_BIN if needed.
Use --reference for the additional checks using svgpathtools and Shapely.
"""
import math
import os
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright, Error

SOURCE = Path(__file__).resolve().parents[1] / "svg.js"
NS = 'xmlns="http://www.w3.org/2000/svg"'
SIZE = 'width="120mm" height="80mm" viewBox="0 0 120 80"'

def assert_near(left, right, tol=1e-7):
    assert len(left) == len(right)
    assert all(abs(a-b) < tol for a,b in zip(left,right)), (left,right)

def bounds(path):
    xs,ys = zip(*path["points"])
    assert all(math.isfinite(x) for x in (*xs,*ys))
    return [min(xs),min(ys),max(xs),max(ys)]

def reference_test(svg):
    from random import Random
    from shapely.geometry import LineString
    from svgpathtools import parse_path

    rnd = Random(3181)
    commands = []
    for _ in range(120):
        kind = rnd.choice("ACQ")
        start = "%g %g" % (rnd.uniform(-100,100),rnd.uniform(-100,100))
        end = "%g %g" % (rnd.uniform(-100,100),rnd.uniform(-100,100))
        if kind == "A":
            params = "%g %g %g %d %d" % (rnd.uniform(8,150),rnd.uniform(8,150),
                                          rnd.uniform(-360,360),rnd.randint(0,1),rnd.randint(0,1))
        else:
            params = " ".join("%g" % rnd.uniform(-100,100) for _ in range(2 if kind == "Q" else 4))
        commands.append(f"M{start} {kind} {params} {end}")
    markup = "".join(f'<path d="{d}" transform="matrix(1.3 .4 -.2 -.6 7 11)"/>' for d in commands)
    out = svg(markup)
    assert not out["warnings"] and len(out["paths"]) == len(commands)
    def xy(z):
        return 1.3*z.real-.2*z.imag+7, .4*z.real-.6*z.imag+11
    errors = []
    for d, geometry in zip(commands,out["paths"]):
        curve = parse_path(d)
        reference = LineString(xy(curve.point(i/1000)) for i in range(1001))
        errors.append(reference.hausdorff_distance(LineString(geometry["points"])))
    assert max(errors) < .02001
    print(f"Reference curves ({len(errors)}) max. deviation {max(errors):.6f} mm")

def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROME_BIN") or os.environ.get("CHROMIUM") or shutil.which("chromium"))
        page = browser.new_page()
        requests = []
        page.route("**/*", lambda route: (requests.append(route.request.url), route.abort()))
        page.add_script_tag(path=str(SOURCE))
        count = 0

        def load(text, unit="auto"):
            nonlocal count
            count += 1
            return page.evaluate("([s,u])=>readSVG(s,u)", [text,unit])

        def svg(body, size=SIZE, unit="auto"):
            return load(f'<svg {NS} {size}>{body}</svg>', unit)

        def rejected(doc):
            try:
                load(doc)
            except Error:
                return
            raise AssertionError(doc[:64])

        # Millimetre scale, layers, implicit line commands, subpath start after z.
        a = svg('<g id="Boden"><path d="M1 2 11 2 11,12 H1 z m2 2 v4 h4 v-4 z"/></g>')
        assert a["unit"] == "mm" and not a["warnings"] and len(a["paths"]) == 2, a
        outer,inner = a["paths"]
        assert outer["closed"] and inner["closed"] and inner["layer"] == "Boden"
        assert len(outer["points"]) == 4 and len(inner["points"]) == 4
        assert_near(bounds(outer), [1,2,11,12])
        assert_near(bounds(inner), [3,4,7,8])

        # Absolute units, aspect ratios, inferred height, non-zero origin.
        box = '<rect x="10" y="12" width="100" height="50"/>'
        for width,millimetres in [('1in',25.4), ('72pt',25.4), ('6pc',25.4), ('10cm',100), ('400Q',100), ('0.1m',100), ('96px',25.4)]:
            p = svg(box, f'width="{width}" viewBox="10 12 100 50"')["paths"][0]
            assert_near(bounds(p), [0,0,millimetres,millimetres/2])
        more = 'width="100mm" height="80mm" viewBox="10 12 100 50"'
        assert_near(bounds(svg(box,more)["paths"][0]), [0,15,100,65])
        assert_near(bounds(svg(box,more+' preserveAspectRatio="none"')["paths"][0]), [0,0,100,80])
        assert_near(bounds(svg(box,more+' preserveAspectRatio="xMinYMax"')["paths"][0]), [0,30,100,80])
        singular = svg('<rect width="96" height="25.4mm"/>',"")
        assert singular["warnings"] and singular["unit"] == "px"
        assert_near(bounds(singular["paths"][0]), [0,0,25.4,25.4])
        for unit,factor in [('mm',1),('cm',10),('m',1000),('in',25.4)]:
            forced = svg(box,more,unit)
            assert forced["unit"] == unit
            assert_near(bounds(forced["paths"][0]), [v*factor for v in [10,12,110,62]])

        # Common CAD export quirks and alternate geometric units.
        no_ns = load('<svg width="100 mm" height="50 mm" viewBox="0 0 100 50"><g id="Teil"><rect width="90" height="25"/></g></svg>')
        assert no_ns['paths'][0]['layer'] == 'Teil'
        assert_near(bounds(no_ns['paths'][0]),[0,0,90,25])
        physical = svg('<rect width="1in" height="2.54cm"/>', "", "mm")
        assert_near(bounds(physical["paths"][0]), [0,0,25.4,25.4])
        # Nested transforms, shape shorthand, assignment of layer labels.
        shapes = svg('''<g id="eins" transform="translate(20,40) scale(2)">
            <g xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" inkscape:label="Löcher" transform="rotate(90 1 1)">
            <polygon points="1 1 3 1 3 4 1 1"/>
            </g>
            <line x2="10" y2="20" transform="matrix(1 0 1 1 0 0)"/>
            <polyline points="0,0 1,1 0,1" transform="skewX(45)" />
            <polyline points="0,0 1,1 0,1 0,0" transform="skewY(45)" />
            </g>''')["paths"]
        assert [p['closed'] for p in shapes] == [True,False,False,True]
        assert shapes[0]["layer"] == "Löcher"
        for path,bb in zip(shapes,[[16,42,22,46],[20,40,80,80],[20,40,24,42],[20,40,22,44]]):
            assert_near(bounds(path),bb)
        nested = svg('<svg x="20" y="15" width="50%" height="20" viewBox="0 0 3 1"><rect width="100%" height="100%"/></svg>')
        assert_near(bounds(nested["paths"][0]),[20,15,80,35])

        # Curves, automatic radius correction, merged arc flags, smooth path commands.
        curves = svg('''<path d="M0 0 A10 10 0 0120 0 a10 10 0 01-20 0 z"/>
            <path d="M0 0 a3,3 0 0 0 20 0"/>
            <path d="M0 0 q10 20 20 0 t20 0"/>
            <path d="M0 0 c0 20 20 20 20 0 s20 -20 20 0"/>
            <path d="M.1e2-5 l0 5 5.0.5 h-5 V-5"/>
            <rect x="0" y="0" width="75" height="100" ry="12"/>
            <ellipse rx="20" ry="10" transform="rotate(45)"/>
            <circle r="50" transform="scale(-1 2)"/>''')["paths"]
        assert len(curves) == 8
        axis = math.sqrt(250)
        for path,bb in zip(curves,[[0,-10,20,10],[0,0,20,10],[0,-10,40,10],[0,-15,40,15],
                                   [10,-5,15,.5],[0,0,75,100],[-axis,-axis,axis,axis],[-50,-100,50,100]]):
            assert_near(bounds(path),bb)
        assert [p['closed'] for p in curves] == [True,False,False,False,True,True,True,True]
        pts = curves[-1]['points']
        for p,q in zip(pts,pts[1:]+pts[:1]):
            u,v = (p[0]+q[0])/100,(p[1]+q[1])/200
            assert 100*(1-math.hypot(u,v)) <= .02000001
        # Repeated use, symbol and cyclic references, non-drawing definitions.
        refs = svg('''<defs>
            <g id="p"><rect width="4" height="2"/></g>
            <symbol id="s" viewBox="0 0 4 2"><use href="#p"/></symbol>
            <use id="loop" href="#loop"/>
          </defs>
          <use href="#p" x="5" y="2" transform="scale(2 3)"/>
          <use xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="#s" width="20" height="10" x="2" y="4"/>
          <use href="#loop"/>
          <rect display="none" width="6" height="4"/>
          <g style="display: none"><circle r="10"/></g>''')
        assert len(refs['paths']) == 2 and refs['warnings'], refs
        assert_near(bounds(refs['paths'][0]),[10,6,18,12])
        assert_near(bounds(refs['paths'][1]),[2,4,22,14])

        # Clearly reject malformed and empty geometry. An invalid subpath must
        # not leak a preceding, apparently valid subpath from the same element.
        for doc in ['', '<not-svg/>', '<svg><path></svg>', '<svg><text>Txt</text></svg>',
                    '<svg><path d="M0 0 L2"/></svg>', '<svg><polygon points="0,0,1"/></svg>',
                    '<svg width="-1"><circle r="2"/></svg>', '<svg viewBox="0 0 1 0"><circle r="2"/></svg>',
                    '<svg><rect width="100ft" height="2"/></svg>',
                    '<svg><path d="M0 0 A2 2 0 2 1 4 0"/></svg>',
                    '<!DOCTYPE svg [<!ENTITY x "123">]><svg><circle r="&x;"/></svg>']:
            rejected(doc)
        bad = svg('<circle r="2"/><path d="M0 0 L0 20 L20 0 Z M2 1 L2"/><text>Schrift</text>')
        assert len(bad['paths']) == 1 and len(bad['warnings']) >= 2

        # No script execution or URL requests from DTDs, image, script, style or use.
        foreign = load(f'''<?xml version="1.0"?>
          <?xml-stylesheet type="text/css" href="https://invalid.invalid/style.css"?>
          <!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "https://invalid.invalid/svg.dtd">
          <svg {NS} {SIZE} onload="globalThis.svgLeak=1">
          <image href="https://invalid.invalid/image.png"/>
          <style>@import url(https://invalid.invalid/a.css);</style>
          <script>globalThis.svgLeak=2</script><use href="https://invalid.invalid/drawing.svg#p"/>
          <rect width="30" height="20"/></svg>''')
        assert len(foreign["paths"]) == 1 and foreign["warnings"]
        page.wait_for_timeout(100)
        assert not requests, requests
        assert page.evaluate('globalThis.svgLeak === undefined')
        if "--reference" in sys.argv:
            reference_test(svg)
        browser.close()
        print(f"SVG import OK ({count} documents)")

if __name__ == "__main__":
    main()
