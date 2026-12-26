from pathlib import Path
from math import *
d=Path('demos')
d.mkdir(exist_ok=True)
s=[]
def pair(*args):
    s.extend(str(i) for i in args)
pair(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES')
def roundrect(tag,x,y,w,h,r=0):
    p=[(x+r,y),(x+w-r,y),(x+w,y+r),(x+w,y+h-r),(x+w-r,y+h),(x+r,y+h),(x,y+h-r),(x,y+r)] if r else [(x,y),(x+w,y),(x+w,y+h),(x,y+h)]
    pair(0,'LWPOLYLINE',100,'AcDbEntity',8,tag,100,'AcDbPolyline',90,len(p),70,1)
    for i,(u,v) in enumerate(p):
        pair(10,u,20,-v)
        if r and i%2: pair(42,-tan(pi/8))
def circle(tag,x,y,r):pair(0,'CIRCLE',100,'AcDbEntity',8,tag,100,'AcDbCircle',10,x,20,-y,40,r)
def bolts(tag,x,y,h):
    for u in [x+22,x+362]:
        for v in [y+22,y+h-22]:circle(tag,u,v,6)
tag='Schallwand'
roundrect(tag,0,0,384,522,24)
for y,r in [(92,65),(323,147)]:
    circle(tag,192,y,r)
    for i in range(6):
        a=pi*i/3;circle(tag,192+(r+14)*cos(a),y+(r+14)*sin(a),4.5)
bolts(tag,0,0,522)
tag='Seitenwand'
roundrect(tag,440,0,384,522,22)
roundrect(tag,534,53,196,54,27)
bolts(tag,440,0,522)
tag='Boden'
roundrect(tag,0,580,384,246,14)
bolts(tag,0,580,246)
tag='Verstrebung'
roundrect(tag,440,580,384,246,14)
roundrect(tag,477,616,310,174,35)
bolts(tag,440,580,246)
pair(0,'ENDSEC',0,'EOF')
(d/'Gehaeuse.dxf').write_text('\n'.join(s)+'\n')
(d/'Zubehoer.svg').write_text('''<svg xmlns="http://www.w3.org/2000/svg" width="650mm" height="320mm" viewBox="0 0 650 320" fill="none" stroke="#183444">
  <g id="Adapterring">
    <circle cx="150" cy="150" r="132"/>
    <circle cx="150" cy="150" r="88"/>
    <circle cx="150" cy="40" r="6"/><circle cx="150" cy="260" r="6"/>
    <circle cx="40" cy="150" r="6"/><circle cx="260" cy="150" r="6"/>
  </g>
  <g id="Standfuss"><rect x="320" y="24" width="104" height="104" rx="26"/><circle cx="372" cy="76" r="16"/></g>
  <g id="Winkel"><path d="M470 25 h135 v40 h-65 l-30 30 v60 h-40 Z"/>
  <circle cx="490" cy="45" r="6"/><circle cx="585" cy="45" r="6"/><circle cx="490" cy="135" r="6"/></g>
  <g id="Scheibe"><circle cx="372" cy="220" r="49"/><circle cx="372" cy="220" r="9"/></g>
</svg>''')
