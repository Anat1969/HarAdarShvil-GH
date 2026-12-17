"""Builds src/data/site.json for the Har Adar 214-3-30 model.
Inputs (produced while reading the deposited plan sheets, kept outside the repo):
  zones_raw.json  colour-segmented land-use zones of the plan sheet, georeferenced to ITM
  env.json        OpenStreetMap buildings/roads and Terrarium elevation tiles around the site
  spots.py        ground levels read from the plan's own survey background
Every figure carries a provenance tag in the app: plan / computed / assumed / illustration.
"""
import json, math, sys, numpy as np
from shapely.geometry import Polygon, Point
from shapely.ops import unary_union
from pyproj import Transformer
sys.path.insert(0,'.')
from spots import SPOTS
E0,N0=212550,637350
L=lambda e,n:(round(e+212000-E0,1),round(n+637000-N0,1))
env=json.load(open('env.json')); zr=json.load(open('zones_raw.json'))
# ---- zones
names={'orange':'resC','yellow':'resA','green':'open','road':'road'}
zones=[]
for k,ps in zr['zones'].items():
    if k=='blue': continue
    for p in ps:
        zones.append({'kind':names[k],'p':[L(e,n) for e,n in p['itm']],'area':p['area_m2']})
boundary=unary_union([Polygon(z['p']).buffer(1.2) for z in zones]).buffer(-1.0)
if boundary.geom_type!='Polygon': boundary=max(boundary.geoms,key=lambda g:g.area)
boundary=boundary.simplify(0.8)
bpts=[(round(x,1),round(y,1)) for x,y in list(boundary.exterior.coords)[:-1]]
# ---- proposed buildings: footprints digitised from the drainage sheet (1:500), +-1.5 m
FL=3.3; PAR=1.1
def bld(id,plot,p,lvl0,above,below,units,hmax,kind='apt',label=''):
    return {'id':id,'plot':plot,'p':[L(e,n) for e,n in p],'level0':lvl0,'above':above,'below':below,'floors':above+below,
            'units':units,'hmax':hmax,'kind':kind,'label':label,
            'top':round(lvl0+above*FL+PAR,1),'base':round(lvl0-below*FL,1)}
B=[
 bld('A',1106,[(548.8,425.4),(576.3,406.4),(563.6,388.1),(536.3,406.7)],858.0,2,4,16,25,label='בניין צפוני'),
 bld('B',1106,[(531.0,398.6),(557.9,380.3),(545.1,362.0),(518.2,380.3)],858.0,2,5,16,25,label='בניין אמצעי'),
 bld('C',1106,[(512.5,372.2),(539.0,353.5),(526.2,335.2),(499.3,353.5)],858.0,2,4,16,25,label='בניין דרומי'),
 bld('D',1105,[(552.1,348.1),(568.5,336.5),(552.9,314.6),(536.6,325.9)],860.0,4,1,16,19,label='בניין מערבי'),
 bld('E',1105,[(574.5,341.0),(602.0,341.0),(602.0,319.5),(574.5,319.5)],860.0,4,0,16,19,label='בניין מזרחי'),
 bld('H0',1100,[(593.9,399.2),(610.7,388.1),(604.1,379.6),(589.5,390.7)],858.2,2,1,2,12,'house'),
 bld('H1',1101,[(618.0,378.0),(633.0,366.0),(627.0,359.5),(612.0,371.5)],859.2,2,1,2,12,'house'),
 bld('H2',1102,[(627.0,344.0),(640.0,344.0),(640.0,326.0),(627.0,326.0)],860.7,2,1,2,12,'house'),
 bld('H3',1103,[(626.0,309.0),(640.0,309.0),(640.0,291.0),(626.0,291.0)],861.7,2,1,2,12,'house'),
 bld('H4',1104,[(619.6,273.0),(632.0,265.8),(626.6,254.2),(613.4,261.4)],861.7,2,1,2,12,'house'),
]
# massing follows the plan's own sections A-A / B-B (environmental document, fig. 5):
# plot 1106 steps down the slope in terraces, plot 1105 has a partial top floor, houses have pitched roofs
def lerp(a,b,t): return (a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t)
def rnd(ps): return [(round(x,1),round(y,1)) for x,y in ps]
for b in B:
    p=b['p']
    if b['kind']=='house':
        b['base']=round(b['level0']-3.0,1); b['eave']=round(b['level0']+6.2,1); b['top']=round(b['level0']+9.2,1)
        b['parts']=[{'p':p,'z0':b['base'],'z1':round(b['level0']+7.7,1)}]
    elif b['plot']==1106:
        # corners: N, E, S, W ; long axis runs from the low north-west face (N-W edge) to the south-east face (E-S edge)
        Nn,Ee,Ss,Ww=p; Ln=math.dist(Nn,Ee)
        sb=[0,0,3.4,3.4,6.8,10.2,10.2] if b['floors']==7 else [0,0,3.4,6.8,10.2,10.2]
        parts=[]
        for k,s0 in enumerate(sb):
            t=s0/Ln; q=[lerp(Nn,Ee,t),Ee,Ss,lerp(Ww,Ss,t)]
            z0=b['base']+k*FL; z1=z0+FL+(PAR if (k==len(sb)-1 or sb[k+1]>s0) else 0)
            parts.append({'p':rnd(q),'z0':round(z0,1),'z1':round(z1,1)})
        b['parts']=parts
    else:
        full=b['floors']-1; zf=b['base']+full*FL
        c=Polygon(p).centroid; small=[(c.x+(x-c.x)*0.62,c.y+(y-c.y)*0.62) for x,y in p]
        b['parts']=[{'p':p,'z0':b['base'],'z1':round(zf+PAR,1)},{'p':rnd(small),'z0':round(zf,1),'z1':round(zf+FL+PAR,1)}]
# binding envelope: residential-C zone inset by the 3 m building line, to the binding height. The building appendix is guiding only.
resC=max((Polygon(z['p']) for z in zones if z['kind']=='resC'),key=lambda g:g.area)
P1=L(557.8,360.3); P2=L(532.6,318.0)
dx,dy=P2[0]-P1[0],P2[1]-P1[1]
big=600
half_nw=Polygon([ (P1[0]-dx*5,P1[1]-dy*5),(P2[0]+dx*5,P2[1]+dy*5),(P2[0]+dx*5-dy*big/50,P2[1]+dy*5+dx*big/50),(P1[0]-dx*5-dy*big/50,P1[1]-dy*5+dx*big/50)])
a=resC.intersection(half_nw); c2=resC.difference(half_nw)
if a.centroid.x>c2.centroid.x: a,c2=c2,a      # a = north-west part = plot 1106
def env_poly(g):
    g=g.buffer(-3.0)
    if g.geom_type!='Polygon': g=max(g.geoms,key=lambda q:q.area)
    return rnd(list(g.simplify(0.5).exterior.coords)[:-1])
envelopes=[{'plot':1106,'p':env_poly(a),'z0':840.7,'z1':865.7,'hmax':25,'area':round(a.area)},
           {'plot':1105,'p':env_poly(c2),'z0':855.3,'z1':874.3,'hmax':19,'area':round(c2.area)}]
print('plot split areas',round(a.area),round(c2.area))
# ---- terrain: public DEM corrected by the plan's survey spots (inverse-distance residuals)
dem=env['dem']; R=dem['half']; st=dem['step']; Z=np.array(dem['z'])
def demz(x,y):
    fx=min(max((x+R)/st,0),Z.shape[1]-1.001); fy=min(max((y+R)/st,0),Z.shape[0]-1.001)
    i=int(fx); j=int(fy); dx=fx-i; dy=fy-j
    return (Z[j,i]*(1-dx)+Z[j,i+1]*dx)*(1-dy)+(Z[j+1,i]*(1-dx)+Z[j+1,i+1]*dx)*dy
ctl=[]
for e,n,h in SPOTS:
    x,y=L(e,n); r=h-demz(x,y)
    if abs(r)>6.5: continue   # design levels / uncertain readings are not ground control
    ctl.append((x,y,h,r))
def ground(x,y):
    num=den=0; 
    for cx,cy,h,r in ctl:
        d2=(x-cx)**2+(y-cy)**2
        w=1/(d2+36); num+=w*r; den+=w
    near=min(math.hypot(x-cx,y-cy) for cx,cy,_,_ in ctl)
    fade=1/(1+(near/70)**3)
    return demz(x,y)+fade*num/den
TS=5; TH=260; tn=int(2*TH/TS)+1
terr=[[round(ground(-TH+i*TS,-TH+j*TS),1) for i in range(tn)] for j in range(tn)]
# ---- neighbours from OpenStreetMap
neigh=[]
for b in env['osmBuildings']:
    pg=Polygon(b['p'])
    if not pg.is_valid or pg.area<25: continue
    c=pg.centroid
    if max(abs(c.x),abs(c.y))>TH-10: continue
    if boundary.buffer(-2).contains(c): continue
    d=boundary.distance(pg)
    public=b['type'] in('school','sports_hall') or (b['name'] and b['type']!='house')
    g=ground(c.x,c.y)
    neigh.append({'id':b['id'],'p':[(round(x,1),round(y,1)) for x,y in b['p']],'name':b['name'],'public':bool(public),
                  'ground':round(g,1),'h':9.0 if public else 7.5,'dist':round(d,1),'c':(round(c.x,1),round(c.y,1))})
neigh.sort(key=lambda n:n['dist'])
roads=[{'p':r['p'],'kind':r['kind'],'name':r['name']} for r in env['osmRoads'] if r['kind'] in('residential','tertiary','secondary','unclassified','service','living_street','primary') and min(max(abs(x),abs(y)) for x,y in r['p'])<TH]
# ---- traffic network, all from drawn geometry (local metres)
# 1. the plan's own road: centreline of the road zone (mean of its two edges), from the south tip up to where the head widens
from shapely.geometry import LineString
rz=max((z for z in zones if z['kind']=='road'),key=lambda z:z['area'])['p']
tip=min(range(len(rz)),key=lambda i:rz[i][1])
ea=LineString(rz[0:tip+1]); eb=LineString(rz[tip:]+[rz[0]])
planroad=[]
for i in range(41):
    pa=ea.interpolate(ea.length*(1-i/40)); pb=eb.interpolate(eb.project(pa))
    if not planroad and pa.distance(pb)<11: continue   # the sharp corner of the tip
    if pa.distance(pb)>14.5: break           # the head is wider than the 13.5 m road: it holds the turning circle
    planroad.append((round((pa.x+pb.x)/2,1),round((pa.y+pb.y)/2,1)))
newroad=planroad
# 2. the existing roundabout the plan road connects to (OSM way) and its four legs
rbw=[r for r in env['osmRoads'] if r['name']=='כיכר נוף הרים'][0]['p']
rbc=(sum(x for x,_ in rbw)/len(rbw),sum(y for _,y in rbw)/len(rbw)); rbr=sum(math.hypot(x-rbc[0],y-rbc[1]) for x,y in rbw)/len(rbw)
def walk(pts,length):
    out=[pts[0]]; acc=0
    for a,b in zip(pts,pts[1:]):
        out.append(b); acc+=math.hypot(b[0]-a[0],b[1]-a[1])
        if acc>=length: break
    return out
legs={}
for r in env['osmRoads']:
    if r['name']=='כיכר נוף הרים' or r['kind'] not in('residential','tertiary','secondary'): continue
    for end in (0,-1):
        q=r['p'][end]
        if math.hypot(q[0]-rbc[0],q[1]-rbc[1])<rbr+4:
            pts=r['p'] if end==0 else r['p'][::-1]       # oriented away from the ring
            ang=math.degrees(math.atan2(pts[1][1]-rbc[1],pts[1][0]-rbc[0]))
            legs[len(legs)]={'p':pts,'ang':ang,'oneway':len(r['p'])<=5 and r['kind']=='tertiary','road':r}
nw=[l for l in legs.values() if 100<l['ang']<170][0]; ne=[l for l in legs.values() if 0<l['ang']<60 and len(l['road']['p'])>50][0]
south=[l for l in legs.values() if l['ang']<0]
south.sort(key=lambda l:l['ang'])                   # most negative angle first: the leg that leaves the ring southwards
sout,sin_=south[0],south[1]
joint=sout['p'][-1]
more=[r for r in env['osmRoads'] if r['p'] and r is not sout['road'] and r is not sin_['road'] and any(math.hypot(r['p'][e][0]-joint[0],r['p'][e][1]-joint[1])<3 for e in (0,-1))]
ext=[]
if more:
    r=more[0]; ext=r['p'] if math.hypot(r['p'][0][0]-joint[0],r['p'][0][1]-joint[1])<3 else r['p'][::-1]
    ext=walk(ext,28)
# 3. connector: from the tip of the plan road to the nearest point of the street that leaves the ring to the north-west
street=nw['p']
def foot(pt,line):
    best=None
    for a,b in zip(line,line[1:]):
        ax,ay=a;bx,by=b;dx,dy=bx-ax,by-ay;t=max(0,min(1,((pt[0]-ax)*dx+(pt[1]-ay)*dy)/(dx*dx+dy*dy)))
        q=(ax+t*dx,ay+t*dy);d=math.hypot(q[0]-pt[0],q[1]-pt[1])
        if not best or d<best[0]: best=(d,q,a,b)
    return best
f=foot(planroad[0],street)
junction=(round(f[1][0],1),round(f[1][1],1))
# the street from the ring out to the junction (oriented away from the ring), then on past it for 45 m
i=0
while i<len(street)-1 and street[i+1]!=f[3]: i+=1
head_leg=[tuple(p) for p in street[:i+1]]+[junction]
rest=[junction]+[tuple(p) for p in street[i+1:]]
traffic={'ring':{'c':[round(rbc[0],1),round(rbc[1],1)],'r':round(rbr,1)},
  'nw':[[round(a,1),round(b,1)] for a,b in head_leg],'nwRest':[[round(a,1),round(b,1)] for a,b in walk(rest,45)],
  'ne':[[round(a,1),round(b,1)] for a,b in walk(ne['p'],70)],
  'sOut':[[round(a,1),round(b,1)] for a,b in list(sout['p'])+ext[1:]],
  'sIn':[[round(a,1),round(b,1)] for a,b in (ext[::-1][:-1]+list(sin_['p'][::-1]) if ext else list(sin_['p'][::-1]))][::1],
  'connector':[list(planroad[0]),list(junction)],'plan':[list(p) for p in planroad]}
t=Transformer.from_crs(2039,4326,always_xy=True)
def ll(x,y): return t.transform(x+E0,y+N0)
o=ll(0,0); ex=ll(100,0); ny=ll(0,100)
site={'origin':{'E':E0,'N':N0,'lon':o[0],'lat':o[1]},
      'toLonLat':{'lon0':o[0],'lat0':o[1],'dlon_dx':(ex[0]-o[0])/100,'dlat_dx':(ex[1]-o[1])/100,'dlon_dy':(ny[0]-o[0])/100,'dlat_dy':(ny[1]-o[1])/100},
      'boundary':bpts,'zones':zones,'buildings':B,'envelopes':envelopes,'neighbours':neigh,'roads':roads,'newRoad':newroad,'roundabout':{'c':L(582.5,366),'r':9},'traffic':traffic,
      'terrain':{'step':TS,'half':TH,'n':tn,'z':terr},
      'spots':[{'x':x,'y':y,'h':h} for x,y,h,_ in ctl],'floorHeight':FL,'parapet':PAR}
json.dump(site,open('/home/user/HarAdarShvil-GH/src/data/site.json','w'),ensure_ascii=False,separators=(',',':'))
print('boundary area',round(boundary.area),'pts',len(bpts),'neighbours',len(neigh),'within 60m',sum(1 for n in neigh if n['dist']<60),'roads',len(roads),'ctl',len(ctl))
for b in B[:5]: print(b['id'],b['top'],b['base'],'ground at centre',round(ground(*Polygon(b['p']).centroid.coords[0]),1), 'min ground',round(min(ground(x,y) for x,y in b['p']),1))
print([ (n['name'],n['dist'],n['ground']) for n in neigh[:14]])
