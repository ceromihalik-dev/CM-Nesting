"""Generate two original complementary DWG fixtures for the 2D nesting example.

Requirements: Python 3, ezdxf 1.4.5, GNU LibreDWG 0.15 (dxf2dwg and
dwg2dxf in PATH). Run "python tests/fixture_dwgs.py" from the source folder.
The optional --tools DIR points to the directory containing both executables.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import subprocess
import ezdxf

DEMO = Path(__file__).resolve().parents[1] / "demos"

def drawing(release, name, width, height):
    doc = ezdxf.new(release, units=ezdxf.units.MM)
    doc.layers.add(name)
    doc.header["$DIMSTYLE"] = "Standard"
    doc.header["$MEASUREMENT"] = 1
    doc.header["$LIMMIN"] = (0, 0)
    doc.header["$LIMMAX"] = (width, height)
    doc.modelspace().dxf_layout.dxf.extmin = (0, 0, 0)
    doc.modelspace().dxf_layout.dxf.extmax = (width, height, 0)
    doc.set_modelspace_vport(height*1.25, center=(width/2, height/2))
    return doc

def frame():
    """360 x 240 mm, centered 270 x 150 mm cutout, 4x diameter 12 mm."""
    doc = drawing('R2000', 'Rahmen', 360, 240)
    model = doc.modelspace()
    d = dict(layer='Rahmen')
    model.add_lwpolyline([(0,0), (360,0), (360,240), (0,240)],close=True,dxfattribs=d)
    model.add_lwpolyline([(45,45), (45,195), (315,195), (315,45)],close=True,dxfattribs=d)
    for x in [22.5,337.5]:
        for y in [22.5,217.5]:
            model.add_circle((x,y),6,dxfattribs=d)
    return doc

def grip():
    """240 x 120 mm with R20 corners, 130 x 36 mm handhold, 4x diameter 10 mm."""
    doc = drawing('R2018', 'Griff', 240, 120)
    model = doc.modelspace()
    d = dict(layer='Griff')
    # Intentionally separate lines and arcs requiring the importer's contour join.
    for a,b in [((20,0),(220,0)), ((240,20),(240,100)), ((20,120),(220,120)),
                ((0,20),(0,100)), ((73,42),(167,42)), ((73,78),(167,78))]:
        model.add_line(a,b,dxfattribs=d)
    for c,r,a,b in [((220,20),20,270,360), ((220,100),20,0,90),
                    ((20,100),20,90,180), ((20,20),20,180,270),
                    ((73,60),18,90,270), ((167,60),18,270,90)]:
        model.add_arc(c,r,a,b,dxfattribs=d)
    for x in [25,215]:
        for y in [25,95]:
            model.add_circle((x,y),5,dxfattribs=d)
    return doc

def compare(original, imported):
    def signature(entity):
        d = entity.dxf
        typ = entity.dxftype()
        xy = lambda p: tuple(round(x,7) for x in p[:2])
        if typ == 'LWPOLYLINE':
            data = (entity.closed,tuple(xy(p) for p in entity.get_points('xy')))
        if typ == 'CIRCLE':
            data = (xy(tuple(d.center)),round(d.radius,7))
        if typ == 'LINE':
            data = (xy(tuple(d.start)),xy(tuple(d.end)))
        if typ == 'ARC':
            data = (xy(tuple(d.center)),round(d.radius,7),round(d.start_angle%360,7)%360,round(d.end_angle%360,7)%360)
        return typ, d.layer, data
    audit = imported.audit()
    assert not audit.errors and not audit.fixes, (audit.errors, audit.fixes)
    assert imported.units == original.units == 4, imported.units
    a = sorted(map(signature,original.modelspace()))
    b = sorted(map(signature,imported.modelspace()))
    assert a == b, (a,b)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tools',type=Path)
    parser.add_argument('--out',type=Path,default=DEMO)
    args = parser.parse_args()
    tool = lambda name: str(args.tools.resolve()/name) if args.tools else name
    ezdxf.options.write_fixed_meta_data_for_testing = True
    args.out.mkdir(exist_ok=True,parents=True)
    for name,doc,release in [('Rahmen',frame(),'r2000'),('Griff',grip(),'r2018')]:
        with TemporaryDirectory() as work:
            folder = Path(work)
            ascii_dxf,binary,reopened = folder/'master.dxf',folder/(name+'.dwg'),folder/'roundtrip.dxf'
            doc.saveas(ascii_dxf)
            subprocess.run([tool('dxf2dwg'),'--as',release,'-o',str(binary),str(ascii_dxf)], check=True)
            data = binary.read_bytes()
            assert data[:6] == doc.dxfversion.encode('ascii'),data[:6]
            subprocess.run([tool('dwg2dxf'),'-o',str(reopened),str(binary)],check=True)
            compare(doc,ezdxf.readfile(reopened))
            target = args.out / (name+'.dwg')
            target.write_bytes(data)
            print(f'PASS {target.name} {doc.dxfversion}, {len(data)} bytes, {len(doc.modelspace())} entities')

if __name__ == '__main__':
    main()
