"""Generate original STEP geometry fixtures. Uses CadQuery 2.7."""
from pathlib import Path
import cadquery as cq
from cadquery import exporters

ROOT = Path(__file__).resolve().parents[1]
def write(obj, dest):
    exporters.export(obj, str(dest), exportType='STEP')

def samples(dest):
    dest.mkdir(exist_ok=True,parents=True)
    plate=cq.Workplane("XY").box(320,190,18).edges("|Z").fillet(12)
    opening=cq.Workplane("XY").box(198,102,24).edges("|Z").fillet(12)
    plate=plate.cut(opening)
    plate=plate.faces(">Z").workplane().pushPoints([(x,y) for x in (-142,142) for y in (-77,77)]).hole(10)
    write(plate,dest/'Lochplatte.step')
    wheel=cq.Workplane("XY").circle(34).extrude(18).faces(">Z").workplane().hole(14)
    block=cq.Workplane("XY").box(82,48,18).edges("|Z").fillet(8).faces(">Z").workplane().pushPoints([(-27,0),(27,0)]).hole(8)
    block=block.rotate((0,0,0),(1,0,0),90).translate((0,80,5))
    assembly=cq.Assembly(name="Einlagen")
    assembly.add(wheel,name="Scheibe")
    assembly.add(block,name="Riegel")
    assembly.export(str(dest/'Einlagen.stp'), exportType='STEP')

def extra(dest):
    dest.mkdir(exist_ok=True,parents=True)
    blind=cq.Workplane("XY").box(250,148,18)
    blind=blind.faces(">Z").workplane().pushPoints([(-65,30),(60,-43)]).hole(16,6)
    blind=blind.faces("<Z").workplane().pushPoints([(78,18)]).hole(8,10)
    blind=blind.faces(">Z").workplane().pushPoints([(5,28)]).cboreHole(12,24,5)
    write(blind,dest/'Blind.step')
    tilted=cq.Workplane("XY").box(197,89,12).faces(">Z").workplane().pushPoints([(10,12)]).hole(25)
    tilted=tilted.rotate((0,0,0),(0,1,1),33).rotate((0,0,0),(1,0,0),15)
    write(tilted,dest/'Tilted.step')
    s=cq.Workplane("XY").sphere(20)
    write(s,dest/'Ball.step')
    lshape=cq.Workplane("XY").polyline([(0,0),(140,0),(140,40),(56,40),(56,103),(0,103)]).close().extrude(12)
    write(lshape,dest/'L.step')
    slots=cq.Workplane("XY").box(200,150,16).faces(">Z").workplane().rarray(18,18,10,7).hole(8)
    write(slots,dest/'Slots.step')
    write(cq.Compound.makeCompound([lshape.val(),lshape.val().translate((0,0,30))]),dest/'Parallel.step')
    write(cq.Workplane('XY').rect(100,50).extrude(4).val().Faces()[4],dest/'Face.step')
    frame=cq.Workplane("XY").box(250,170,15)
    frame=frame.cut(cq.Workplane("XY").box(230,150,30))
    write(frame,dest/'ThinFrame.step')
    beveled=cq.Workplane("XY").box(150,90,18).edges(">Z").chamfer(4)
    write(beveled,dest/'Bevel.step')
    # Distinct blind holes on both sides must not be interpreted as through cuts.
    blind2=cq.Workplane("XY").box(200,160,20).faces(">Z").workplane().hole(45,6)
    blind2=blind2.faces("<Z").workplane().hole(45,6)
    write(blind2,dest/'BlindBoth.step')
    # Encode two simple parametric boxes with explicit metre or inch units.
    write(cq.Workplane('XY').box(.16,.11,.018),dest/'Metre.step')
    metre=dest/'Metre.step'
    metre.write_text(metre.read_text().replace('SI_UNIT(.MILLI.,.METRE.)','SI_UNIT($,.METRE.)'))
    write(cq.Workplane('XY').box(4,2,.5),dest/'Inch.step')
    inch=dest/'Inch.step'
    digital=inch.read_text().replace('( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) );',
        '''( CONVERSION_BASED_UNIT('INCH',#99992) LENGTH_UNIT() NAMED_UNIT(#99991) );
#99991 = DIMENSIONAL_EXPONENTS(1.,0.,0.,0.,0.,0.,0.);
#99992 = LENGTH_MEASURE_WITH_UNIT(25.4,#99993);
#99993 = ( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) );''')
    inch.write_text(digital)
if __name__=='__main__':
    samples(ROOT/'demos')
    import tempfile
    with tempfile.TemporaryDirectory() as temp:
        extra(Path(temp))
