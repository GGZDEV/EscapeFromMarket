"""Hypermarché : géométrie, implantation et cuisson de la lumière (Cycles)."""
import sys; exec(open('build/props.py').read()); import random, time; from PIL import Image
rn=random.Random(7); SITE='site/a/'; W,D,H=120,84,9.6
ST={}; INST={}; SOL=[]; LT={'tube':[],'pend':[],'sign':[]}; EMI=[]
TS={'wood':2.2,'woodl':1.6,'parquet':3.2,'granito':3.,'metro':1.6,'damier':4.,'terra':3.,'dalle':4.,'brique':2.4,'enduit':6.,'laque':3.,'inox':1.6,'toile':1.2,'plafond':2.4}
def solid(x0,x1,z0,z1,h=2.): SOL.append([round(v,2) for v in(x0,x1,z0,z1,h)])
SG=np.array([(sx,sy,sz) for sx in(-1,1) for sy in(-1,1) for sz in(-1,1)],float)
def rbtab():
    """boîte à arêtes chanfreinées : 24 sommets, 44 triangles"""
    vid=lambda c,a:c*3+a; F=[]; idx=lambda s:int((s[0]>0)*4+(s[1]>0)*2+(s[2]>0))
    for a in range(3):
        for s in(-1,1):
            b,c=(a+1)%3,(a+2)%3; q=[]
            for u,v in((-1,-1),(1,-1),(1,1),(-1,1)): t=[0,0,0]; t[a]=s;t[b]=u;t[c]=v; q.append(vid(idx(t),a))
            q=q if s>0 else q[::-1]; F+=[(q[0],q[1],q[2]),(q[0],q[2],q[3])]
    for a in range(3):
        b,c=(a+1)%3,(a+2)%3
        for u in(-1,1):
            for v in(-1,1):
                t=[0,0,0]; t[b]=u;t[c]=v; t[a]=-1; i0=idx(t); t[a]=1; i1=idx(t); q=[vid(i0,b),vid(i1,b),vid(i1,c),vid(i0,c)]; q=q if u*v>0 else q[::-1]; F+=[(q[0],q[1],q[2]),(q[0],q[2],q[3])]
    for s in SG: i=idx(s); q=[vid(i,0),vid(i,1),vid(i,2)]; F.append(tuple(q if s[0]*s[1]*s[2]>0 else q[::-1]))
    return np.array(F)
RB=rbtab()
def add(mat,P,N,C,I,U=None,uvm=None):
    k=(mat,int((P[:,0].mean()+W)//42),int((P[:,2].mean()+D)//40)); L=ST.setdefault(k,[[],[],[],[],[],0])
    if U is None: # projection cubique en mètres
        s=TS.get(mat,2.); a=np.abs(N); m=a.argmax(1); U=np.where((m==0)[:,None],np.stack([P[:,2],P[:,1]],1),np.where((m==1)[:,None],np.stack([P[:,0],P[:,2]],1),np.stack([P[:,0],P[:,1]],1)))/s
        if uvm=='v': U=U[:,::-1]
    L[0].append(P);L[1].append(N);L[2].append(C);L[3].append(U);L[4].append(I+L[5]);L[5]+=len(P)
def rot(r):
    cx,sx,cy,sy,cz,sz=*(f(r[0]) for f in(math.cos,math.sin)),*(f(r[1]) for f in(math.cos,math.sin)),*(f(r[2]) for f in(math.cos,math.sin)); return np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
def B_(mat,w,h,d,c,p,r=None,b=.012,uvm=None):
    hs=np.array([w,h,d])/2; b=min(b,hs.min()*.8); P=np.repeat(SG*hs,3,0); N=np.zeros((24,3))
    for i in range(8):
        for a in range(3): 
            for q in range(3):
                if q!=a: P[i*3+a,q]-=SG[i,q]*b
            N[i*3+a,a]=SG[i,a]
    if uvm=='v' and w>max(h,d): pass
    M=rot(r) if r else None
    if M is not None: P=P@M.T; N=N@M.T
    add(mat,P+np.array(p),N,np.tile(hx(c),(24,1)),RB,None,uvm)
def quad(mat,pts,c='#ffffff',uv=((0,0),(1,0),(1,1),(0,1))):
    P=np.array(pts,float); n=np.cross(P[1]-P[0],P[3]-P[0]); n/=np.linalg.norm(n); add(mat,P,np.tile(n,(4,1)),np.tile(hx(c),(4,1)),np.array([[0,1,2],[0,2,3]]),np.array(uv,float))
def cyl_(mat,r0,r1,h,c,p,n=16,axis='y',cap=True):
    a=np.arange(n+1)/n*6.28318; cs,sn=np.cos(a),np.sin(a); P=[];N=[];I=[]; P=np.concatenate([np.stack([cs*r0,0*a-h/2,sn*r0],1),np.stack([cs*r1,0*a+h/2,sn*r1],1)]); N=np.concatenate([np.stack([cs,0*a,sn],1)]*2)
    for i in range(n): I+=[(i,i+n+1,i+1),(i+1,i+n+1,i+n+2)]
    if cap:
        for y,r,s in((h/2,r1,1),(-h/2,r0,-1)):
            o=len(P); P=np.concatenate([P,np.stack([cs*r,0*a+y,sn*r],1),[[0,y,0]]]); N=np.concatenate([N,np.tile([0,s,0],(n+2,1))]); I+=[(o+n+1,o+i+1,o+i) if s>0 else (o+n+1,o+i,o+i+1) for i in range(n)]
    if axis=='x': P=P[:,[1,0,2]]*[1,-1,1]; N=N[:,[1,0,2]]*[1,-1,1]
    if axis=='z': P=P[:,[0,2,1]]*[1,-1,1]; N=N[:,[0,2,1]]*[1,-1,1]
    add(mat,P+np.array(p),N,np.tile(hx(c),(len(P),1)),np.array(I))
from mathutils import Euler,Quaternion
def I_(k,x,y,z,ry=0,s=1.,lab=0,rx=0,rz=0,tint=1.): 
    q=Euler((rx,ry,rz),'YXZ').to_quaternion(); INST.setdefault(k,[]).append((x,y,z,q.x,q.y,q.z,q.w,s,lab,tint))
def glow(w,h,d,c,p,k,night=1.): B_('glowV' if w>5 and d>5 else 'glow',w,h,d,c,p,b=.005); EMI.append((w,h,d,c,p,k,night))
CREAM='#efe6d2'; WAL='#ffffff'
# ───── objets d'aménagement (instances)
def newasset(name,f,kind='pack'): put(name,f,kind)
sl=lambda w,h,d,p,c='#b98a55',r=(0,0,0): bx(w,h,d,c,p,r,b=.004,seg=1)
put('cagette',[sl(1.36,.02,.17,(0,.02,z),c) for z,c in zip((-.42,-.21,0,.21,.42),('#b98a55','#a87a48','#c09560','#b08250','#b98a55'))]+[sl(1.4,.085,.018,(0,y,s*.52),c) for s in(-1,1) for y,c in((.07,'#b58650'),(.18,'#a57643'))]+[sl(.018,.085,1.04,(s*.69,y,0),'#ad7e4a') for s in(-1,1) for y in(.07,.18)]+[sl(.05,.26,.05,(a*.665,.13,b*.495),'#8d6236') for a in(-1,1) for b in(-1,1)],'pack')
put('ardoise',[bx(.3,.2,.015,'#22251f',(0,.33,0),b=.004),bx(.32,.22,.01,'#8d6236',(0,.33,-.006),b=.004),bx(.02,.24,.02,'#8d6236',(0,.12,-.01),b=.004)]+[bx(w,.018,.004,'#efe6d2',(x,y,.009),b=.001,seg=1) for w,x,y in((.2,0,.38),(.12,-.04,.335),(.16,.02,.29))],'pack')
put('etiquette',[bx(.11,.062,.006,'#f6e9b0',(0,0,0),b=.002,seg=1),bx(.06,.022,.003,'#b8301e',(.012,-.004,.0045),b=.0005,seg=1)],'pack')
put('seau',[lathe([(0,0),(.36,0),(.4,.03),(.52,.7),(.56,.72),(.56,.78),(.5,.78),(.48,.7),(0,.68)],lambda p,n:hx('#a3522f')*(.85+.25*fb(p,4,4)) if math.hypot(p[0],p[1])>.47 else hx('#2b1d14'),26)],'pack')
def leaf(L,w,cv,c):
    bm=bmesh.new(); n=8; r=[]
    for i in range(n+1): t=i/n; ww=w*math.sin(min(1,t*1.12+.06)*3.14159)**.7; z=L*t*math.cos(cv*t); y=L*t*math.sin(cv*t); r.append([bm.verts.new((-ww,y,z+ww*.35)),bm.verts.new((0,y,z)),bm.verts.new((ww,y,z+ww*.35))])
    for a,b in zip(r,r[1:]): [bm.faces.new((a[j],a[j+1],b[j+1],b[j])) for j in(0,1)]; 
    return ev(obj(bm))
lv=[]; 
for i in range(26): a=i*2.399; t=i/26; me=leaf(1.25-.45*t,.13,1.35-1.05*t+.2*rn.random(),0); lv.append(frommesh(me,(lambda k:lambda p,n:mixc(hx('#24471f'),hx('#6d9a3f'),min(1,max(0,.35+k*.3+.5*fb(p,3,2)+(abs(p[0])<.012)*.5))))(rn.random()),None,T((0,0,.7),(0,0,a))))
put('plante',lv,'leaf')
put('lampe',[lathe([(0,.62),(.05,.62),(.07,.55),(.1,.5),(.3,.36),(.46,.12),(.5,0),(.48,0),(.44,.12),(.28,.34),(0,.42)],lambda p,n:hx('#f3e6cb') if (n[2]<-.1) else hx('#24483f'),30)],'lac'); put('ampoule',[blob('#ffffff',lambda v:v*.13,2,(0,0,.16))],'glow')
put('caisse_e',[bx(.5,.16,.46,'#2b2a28',(0,.08,0),b=.02),bx(.42,.3,.06,'#2b2a28',(0,.34,.08),(-.25,0,0),b=.015),bx(.34,.2,.01,'#8fe0b8',(0,.345,.113),(-.25,0,0),b=.003),bx(.36,.02,.2,'#d9d4c6',(0,.17,-.1),b=.006)]+[bx(.05,.015,.035,'#efe6d2' if (i+j)%4 else '#c8452f',(-.13+i*.066,.187,-.16+j*.05),b=.004,seg=1) for i in range(5) for j in range(3)],'pack')
put('neon',[bx(.62,.1,4.6,'#ece6d8',(0,0,0),b=.02),bx(.5,.04,4.4,'#d8d4c8',(0,-.04,0),b=.01)],'pack')
# ───── rayonnages
KB={'g_box':.35,'g_boxl':.44,'g_can':.25,'g_bot':.225,'g_jar':.255,'g_bag':.4,'g_tub':.385,'g_spray':.27}
LABS=list(range(12,63)); FAM=lambda: rn.choice(LABS)
def row(L,kinds,f,mn=3,mx=8):
    d=.12
    while d<L-.25:
        k=rn.choice(kinds); l=FAM(); s=KB[k]; f('e',k,d,l)
        for i in range(rn.randint(mn,mx)):
            if d+s>L-.05: break
            if rn.random()>.035: f('p',k,d+s/2,l)
            d+=s
        d+=.03
def gondola(x,a,b,kinds,trim,poster,sg=None):
    L=b-a; z=(a+b)/2; solid(x-1.12,x+1.12,a-.34,b+.34,2.5); B_('laque',2.06,.16,L,'#2d2b28',(x,.08,z)); B_('laque',.05,2.3,L,'#e6dcc5',(x,1.25,z)); B_('wood',.5,.1,L+.5,WAL,(x,2.52,z)); B_('laque',.12,.3,L,trim,(x,2.36,z),b=.02)
    n=int(L//1.5)+1
    for i in range(n+1): zz=a+.05+(L-.1)*i/n; [B_('inox',.05,2.2,.05,'#b9bdbd',(x+s*.05,1.25,zz),b=.008) for s in(-1,1)]
    for li,(y,dp) in enumerate(((.17,.98),(.74,.82),(1.3,.74),(1.84,.66))):
        for s in(-1,1):
            B_('laque',dp,.03,L,CREAM,(x+s*(dp/2+.03),y,z),b=.006); B_('laque',.02,.075,L,trim,(x+s*(dp+.035),y+.0,z),b=.006)
            def f(t,k,d,l,s=s,y=y,dp=dp):
                if t=='e': I_('etiquette',x+s*(dp+.05),y+.002,a+d+.12,s*1.5708); return
                I_(k,x+s*(dp-.17),y+.016,a+d,s*1.5708+(rn.random()-.5)*.08,.97+rn.random()*.05,l,tint=.93+rn.random()*.1)
            ks=[k for k in kinds if not(li==3 and k=='g_box')] or ['g_can']; row(L,ks,f)
    for e,s in((a-.17,-1),(b+.17,1)):
        B_('wood',2.24,2.5,.28,WAL,(x,1.25,e),b=.03,uvm='v'); B_('laque',1.42,2.02,.05,'#2a1c13',(x,1.32,e+s*.15),b=.015); u=(poster%4)/4; v=1-(poster//4)/2; e2=e+s*.18
        P=[(x-s*.66,.36,e2),(x+s*.66,.36,e2),(x+s*.66,2.28,e2),(x-s*.66,2.28,e2)]; quad('poster',P,uv=((u,v-.5),(u+.25,v-.5),(u+.25,v),(u,v)))
def sign(i,x,y,z,w,ry=0,hang=True):
    h=w*.195; c,s=math.cos(ry),math.sin(ry); u=(i%2)/2; v=1-(i//2)/8; M=rot((0,ry,0)); B_('wood',w+.16,h+.16,.24,WAL,(x,y,z),(0,ry,0),b=.03); 
    for f in(1,-1):
        P=[(M@np.array([f*a*w/2,b*h/2,f*.135])+[x,y,z]) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))]; quad('sign',P,uv=((u,v-.125),(u+.5,v-.125),(u+.5,v),(u,v)))
    if hang: [cyl_('inox',.018,.018,H-y-h/2,'#8d9290',(x+c*w*k,(H+y+h/2)/2,z-s*w*k),6,cap=False) for k in(-.38,.38)]
    LT['sign'].append((x,y,z,w,ry))
COLS=[(-55,['g_box','g_bag'],'#a8452f',7),(-41,['g_boxl','g_box'],'#c98a3a',4),(-27,['g_can','g_jar'],'#d8a23a',0),(-13,['g_bag','g_boxl','g_box'],'#2f5d56',4),(13,['g_bot','g_can','g_spray'],'#c8452f',2),(27,['g_jar','g_boxl'],'#3c5f7d',5),(41,['g_boxl','g_bag','g_can'],'#6b8a3a',1),(55,['g_bot'],'#6b2f3a',2)]; SEGS=[(-58,-40),(-30,-12),(-2,16),(26,44)]
for x,k,t,p in COLS:
    for i,(a,b) in enumerate(SEGS): gondola(x,a,b,k,t,(p+i)%8)
for x,sg in((-48,8),(-34,13),(-20,10),(20,9),(34,11),(48,12)):
    for z in(45.2,-7,-59.2): sign(sg,x,5.4,z,6.6)
for x in(93,107): gondola(x,26,44,['g_spray','g_bot','g_boxl'],'#7b4a66',6); gondola(x,52,68,['g_spray','g_tub','g_boxl'],'#7b4a66',3)
# ───── étals vitrés
def stall(x0,x1,col,fill,sg,cool):
    L=x1-x0; x=(x0+x1)/2; solid(x0,x1,-D,-77.7,1.4); B_('metro',L+3,3.9,.16,'#ffffff',(x,1.95,-D+.12)); B_('metro',L+3,.42,.18,col,(x,2.75,-D+.13)); B_('wood',L+3.2,.14,.3,WAL,(x,3.95,-D+.2)); B_('metro',L,.86,1.9,col,(x,.45,-79)); B_('inox',L+.06,.14,1.96,'#8f9495',(x,.07,-79)); B_('inox',L+.1,.05,2.1,'#d5d9da',(x,.9,-79)); B_('laque',L+.12,.06,.5,CREAM,(x,1.36,-79.85),b=.02); B_('inox',.0+L+.1,.03,.05,'#d9b36a',(x,1.4,-78.12)); 
    P=[(x0,.93,-78.02),(x1,.93,-78.02),(x1,1.39,-78.14),(x0,1.39,-78.14)]; quad('glass',P,'#dff0f2'); quad('glass',[(x0,1.39,-78.14),(x1,1.39,-78.14),(x1,1.41,-79.6),(x0,1.41,-79.6)],'#dff0f2'); glow(L-.3,.03,.06,'#fff0d8' if not cool else '#e4f6ff',(x,1.35,-78.4),7,.7)
    for i in np.arange(x0+2,x1,2.6): B_('inox',.03,.46,.04,'#d9b36a',(i,1.16,-78.1),(.25,0,0),b=.006)
    i=x0+.58
    while i<x1-.4: fill(i); i+=1.04
    n=int(L/.8); w=L/n
    for i in range(n):
        c=CREAM if i%2 else col; xx=x0+w*(i+.5); B_('toile',w,.03,2.3,c,(xx,4.05,-D+1.35),(.3,0,0),b=.004); B_('toile',w,.34,.025,c,(xx,3.56,-D+2.43),b=.004)
    B_('inox',L,.05,.05,'#8f9495',(x,3.72,-D+2.42)); sign(sg,x,5.75,-76.8,11.5)
def steel(x,z=-78.95): B_('inox',.96,.03,1.55,'#c9cdce',(x,.945,z),b=.008)
def meat(x):
    t=rn.randrange(5); steel(x); y=.98
    if t==0: [I_('steak_l',x-.24+(i%2)*.47,y+.05,-79.5+(i//2)*.42,rn.random()*.6-.3,.62,tint=.9+rn.random()*.2) for i in range(8)]
    elif t==1: [I_('saucisse_l',x-.4+i*.1,y+.05,-79.2+j*.42,0,1.15,rx=1.5708,tint=.9+rn.random()*.2) for i in range(9) for j in(0,1)]
    elif t==2: [I_('jambon_l',x-.2+(i%2)*.42,y+.17,-79.35+(i//2)*.62,rn.random()*3,.62,rz=1.45) for i in range(4)]
    elif t==3: [I_('steak_l',x-.3+(i%3)*.3,y+.05+(i//9)*.07,-79.5+(i%9//3)*.5,rn.random()*3,.42,tint=.8+rn.random()*.25) for i in range(18)]
    else: [I_('saucisson_l',x-.36+i*.145,y+.07,-79,0,.95,rx=1.5708) for i in range(6)]
    I_('ardoise',x+.3,.93,-78.22,0,.55)
stall(-115,-44,'#8f2a22',meat,0,0); cyl_('inox',.03,.03,70,'#c9cdce',(-79.5,3.25,-82.6),8,'x')
x=-114
while x<-45: t=rn.random(); I_('jambon_l' if t<.45 else 'saucisson_l',x,3.25-(.93 if t<.45 else .5)*.95,-82.6,rn.random()*6,.95,tint=.8+rn.random()*.3); x+=.36+(.3 if t<.45 else 0)
def fishs(x):
    B_('laque',1.02,.12,1.7,'#e9f4f7',(x,.98,-78.95),b=.03)
    for i in range(16): I_('glacon',x-.46+rn.random()*.92,1.06,-79.75+rn.random()*1.55,rn.random()*6,.7+rn.random()*.7,rx=rn.random()*3)
    t=rn.randrange(4)
    if t<2: [I_('poisson_l' if t==0 else 'rouget_l',x+(rn.random()-.5)*.06,1.09,-79.55+i*.24,-.25+rn.random()*.12,.78 if t==0 else .95,tint=.85+rn.random()*.25) for i in range(6)]
    elif t==2: [I_('crevette_l',x-.42+(i%9)*.1+rn.random()*.03,1.08+rn.random()*.05,-79.5+(i//9)*.2,rn.random()*6,.75) for i in range(63)]
    else: [I_('poisson_l',x+(i%2)*.1,1.09+(i//5)*.07,-79.5+(i%5)*.28,2.9+rn.random()*.2,.8) for i in range(10)]
    I_('ardoise',x+.3,.98,-78.22,0,.55)
bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=1,radius=.055); put('glacon',[frommesh(ev(obj(bm,False)),'#f2fbff')],'food')
stall(44,115,'#2b5f7d',fishs,2,1)
# crèmerie : armoires froides
solid(-41,41,-D,-D+2.2,3.4)
for i in range(23):
    x=-39.3+i*3.573; B_('laque',3.5,.42,2.0,'#2d2b28',(x,.21,-D+1.05)); B_('laque',3.5,.62,2.0,'#c48a2a',(x,3.35,-D+1.05),b=.04); B_('laque',3.2,.34,.02,CREAM,(x,3.35,-D+2.06)); B_('laque',3.4,2.7,.08,'#f1ede2',(x,1.7,-D+.25))
    for s in(-1,1): B_('inox',.07,2.65,1.75,'#c5cacb',(x+s*1.74,1.72,-D+1.1)); 
    for l,y in enumerate((.46,1.03,1.6,2.17)):
        B_('laque',3.4,.03,1.45-l*.08,'#e9e4d8',(x,y,-D+1.05)); B_('inox',3.4,.05,.02,'#d9b36a',(x,y,-D+1.79-l*.04)); glow(3.25,.02,.04,'#fff4de',(x,y+.53,-D+1.68-l*.05),6,1.)
        def f(t,k,d,lb,y=y,l=l,x=x):
            if t=='e': I_('etiquette',x-1.68+d+.12,y,-D+1.806-l*.04); return
            I_(k,x-1.68+d,y+.016,-D+1.52-l*.05,(rn.random()-.5)*.08,1,lb,tint=.95+rn.random()*.08)
        if i%4==1: 
            for q in range(11): I_('lait',x-1.5+q*.3,y+.27,-D+1.5-l*.05,(rn.random()-.5)*.1,.72)
        elif i%4==3:
            for q in range(8):
                for st in range(3+(q%3)): I_('camembert_l',x-1.45+q*.41,y+.02+st*.09,-D+1.48-l*.05,rn.random()*6,1.,tint=.9+rn.random()*.15)
        else: row(3.36,['g_tub'] if i%4 else ['g_tub','g_jar'],f)
    for s in(-1,1): quad('glass',[(x+s*.86-.84,.45,-D+2.0),(x+s*.86+.84,.45,-D+2.0),(x+s*.86+.84,3.03,-D+2.0),(x+s*.86-.84,3.03,-D+2.0)],'#e8f4f6'); B_('inox',.03,1.1,.05,'#d5d9da',(x+s*.1,1.7,-D+2.05),b=.01)
sign(1,0,5.75,-76.8,11.5)
for x,z in((-31,-73),(-10,-73),(10,-73),(31,-73)):
    solid(x-1.6,x+1.6,z-1.1,z+1.1,1.3); B_('wood',3.1,.8,2.1,WAL,(x,.4,z),b=.03); B_('woodl',3.2,.06,2.2,WAL,(x,.83,z))
    for i in range(6): [I_('meule_l',x-1.05+(i%3)*1.02,.98+st*.25,z-.5+(i//3)*1.0,rn.random()*6,1.12,tint=.85+rn.random()*.3) for st in range(rn.randint(1,3))]
# ───── primeur
FR=[('pomme_l',.13),('pommev_l',.13),('orange_l',.135),('citron_l',.12),('peche_l',.13),('aubergine_l',.13),('poivron_l',.135),('chou_l',.19),('patate_l',.12),('prune_l',.085),('tomate_l',.13)]
fi=0
for x in(-107,-93):
    for z in(-56,-43,-30,-17,-4,9):
        solid(x-1.85,x+1.85,z-4.75,z+4.75,1.35); B_('wood',3.3,.5,9.2,WAL,(x,.27,z),b=.02); B_('wood',.36,1.2,9.2,WAL,(x,.8,z),b=.03); B_('toile',3.36,.28,9.26,'#4d7a3a',(x,.44,z),b=.02)
        for s in(-1,1):
            for i in range(8):
                zz=z-4.0+i*1.143; k,r=FR[(fi*7+fi//5)%len(FR)]; fi+=1; tl=-.27; ca,sa=math.cos(tl),math.sin(tl); cx=x+s*.98; I_('cagette',cx,.72,zz,0,1,rz=s*tl,tint=.85+rn.random()*.25); nx=max(3,int(1.24/(r*1.95))); nz=max(3,int(.94/(r*1.95)))
                for ly in range(2):
                    for u in range(nx-ly):
                        for v in range(nz-ly):
                            if rn.random()<.04+ly*.13: continue
                            a=(u-(nx-1-ly)/2)*r*1.98+(rn.random()-.5)*.02; b=(v-(nz-1-ly)/2)*r*1.98+(rn.random()-.5)*.02; hh=.06+r+ly*r*1.45; I_(k,cx+a*ca-s*sa*-1*0+(-s*tl)*0+ -math.sin(s*tl)*hh,.72+a*math.sin(s*tl)+hh*ca,zz+b,rn.random()*6,.94+rn.random()*.12,rx=rn.random()*.7,rz=rn.random()*.7,tint=.86+rn.random()*.26)
                I_('ardoise',x+s*1.66,.62,zz,s*1.5708,.9)
        for q in(-3.2,0,3.2): LT['pend'].append((x,4.3,z+q,'#ffd9a0'))
sign(3,-81.5,5.8,-23,10.5,1.5708)
# ───── boulangerie
B_('brique',.3,5.4,26,'#ffffff',(-W+.15,2.7,46)); solid(-W,-116.2,34,58,2.)
B_('wood',1.5,1.02,23,WAL,(-117.2,.51,46),b=.03); B_('laque',1.7,.06,23.2,CREAM,(-117.2,1.05,46),b=.02); quad('glass',[(-116.45,1.08,57.5),(-116.45,1.08,34.5),(-116.55,1.5,34.5),(-116.55,1.5,57.5)],'#dff0f2')
B_('brique',.9,3.4,4.6,'#d9b8a0',(-119.4,1.7,46)); glow(.1,1.0,1.9,'#ff7a26',(-118.93,1.75,46),14,1.2); B_('inox',.1,.12,2.3,'#3a3836',(-118.9,2.32,46))
for s in(-1,1):
    for y in(1.55,2.15,2.75,3.35):
        B_('woodl',.75,.05,7.4,WAL,(-119.4,y,46+s*7.2)); 
        q=0
        while q<7: k=('baguette_l','batard_l','miche_l')[int(y*7+s)%3]; I_(k,-119.35,y+.12,46+s*7.2-3.5+q,(0 if k!='miche_l' else rn.random()*6)+rn.random()*.2,1.05,tint=.82+rn.random()*.3); q+=.23 if k=='baguette_l' else .3 if k=='batard_l' else .42
q=34.8
while q<57: 
    k=rn.choice(['croissant','miche_l','batard_l','baguette_l'])
    for j in range(4): I_(k if k!='croissant' else 'croissant_l',-117.0,1.18,q,(1.57 if k!='croissant' else rn.random()*6),.95,tint=.85+rn.random()*.25); q+=.24 if k!='miche_l' else .4
    q+=.1
for x,z in((-103,32),(-103,46),(-103,60),(-91,39),(-91,53)):
    solid(x-1.9,x+1.9,z-2.4,z+2.4,1.5); B_('wood',3.6,.78,4.6,WAL,(x,.39,z),b=.03); B_('toile',3.0,.42,3.9,'#efe6d2',(x,1.0,z),b=.03); B_('woodl',2.1,.4,2.8,WAL,(x,1.4,z),b=.02)
    for a in range(22): t=a/22*6.283; I_('miche_l',x+math.cos(t)*1.28,1.33,z+math.sin(t)*1.7,rn.random()*6,1.1,tint=.82+rn.random()*.3)
    for a in range(26): I_('baguette_l',x-.85+(a%13)*.14,1.7+(a//13)*.14,z+(rn.random()-.5)*.3,1.57,1.1,tint=.85+rn.random()*.25)
    for a in range(24): t=a/24*6.283; I_('batard_l',x+math.cos(t)*1.68*.98,.9,z+math.sin(t)*2.15,t+1.57,.9,tint=.85+rn.random()*.25)
    [LT['pend'].append((x,4.3,z+q,'#ffc98a')) for q in(-1.4,1.4)]
[LT['pend'].append((-115.6,4.4,q,'#ffc98a')) for q in(37,42,50,55)]; sign(4,-81.5,5.8,46,10.5,1.5708)
# ───── surgelés
for x in(93,107):
    for z in(-54,-38,-22,-6,10):
        L=12; solid(x-1.75,x+1.75,z-L/2,z+L/2,1.1); B_('laque',3.36,.9,L,'#e6ebeb',(x,.47,z),b=.09); B_('laque',3.4,.12,L+.04,'#2f7d94',(x,.62,z),b=.02); B_('laque',3.38,.1,L+.02,'#33383a',(x,.06,z)); B_('laque',2.9,.02,L-.5,'#d7eef5',(x,.5,z))
        for s in(-1,1): B_('inox',.16,.12,L,'#cfd4d5',(x+s*1.56,.97,z),b=.03); glow(.03,.06,L-.5,'#d8f4ff',(x+s*1.44,.84,z),9,1.6)
        for q in range(5): B_('inox',3.1,.05,.06,'#cfd4d5',(x,1.03,z-L/2+.1+q*(L-.2)/4),b=.01)
        for l in range(-3,4): row(L-.7,['g_boxl','g_tub','g_box'],lambda t,k,d,lb,l=l:None if t=='e' else I_(k,x+l*.42,.52,z-L/2+.35+d,1.5708,.92,lb,tint=.95+rn.random()*.1))
        quad('glass',[(x-1.5,1.05,z+L/2-.1),(x+1.5,1.05,z+L/2-.1),(x+1.5,1.05,z-L/2+.1),(x-1.5,1.05,z-L/2+.1)],'#dff3fa')
sign(5,81.5,5.8,-22,10.5,-1.5708); sign(6,81.5,5.8,47,10.5,-1.5708)
# ───── caisses
CZ=76; LN=[-60,-36,-12,12,36,60]; EX=[(-48,6,1),(-24,10,2),(0,16,3),(24,8,1),(48,12,2)]
for i,x in enumerate(LN+[66]):
    c=x-2.6 if i<6 else 62.9; solid(c-.68,c+.68,CZ-2.7,CZ+2.7,1.1); B_('wood',1.3,.84,5.4,WAL,(c,.44,CZ),b=.04); B_('inox',1.34,.12,5.44,'#8f9495',(c,.08,CZ)); B_('laque',1.4,.05,5.5,CREAM,(c,.89,CZ),b=.02)
    if i==6: continue
    B_('toile',.72,.03,3.2,'#2b2a29',(c+.18,.92,CZ-.9)); [B_('inox',.05,.06,3.3,'#c9cdce',(c+.18+s*.4,.93,CZ-.9)) for s in(-1,1)]; I_('caisse_e',c+.05,.91,CZ+1.4,-1.5708); cyl_('inox',.035,.035,2.5,'#c9cdce',(c-.4,2.1,CZ+2.3),8); glow(.62,.42,.62,'#ffd06a',(c-.4,3.4,CZ+2.3),2.2,1.3); B_('wood',.7,.05,.7,WAL,(c-.4,3.64,CZ+2.3)); B_('laque',.5,.9,.3,'#a8452f',(c+.5,.5+.44,CZ+2.2),b=.03)
    for q in range(5): I_('g_boxl',c+.62,.42+q*.0,CZ-2.2+q*.5,1.5708,.55,FAM()) if 0 else None
for a,b,(ex,w,_) in zip(LN,LN[1:],EX):
    for x0,x1 in((a+3.2,ex-w/2),(ex+w/2,b-3.5)):
        if x1-x0<.25: x0=x1-.25
        solid(x0,x1,CZ-.3,CZ+.4,1.); [cyl_('inox',.035,.035,x1-x0,'#d9b36a',((x0+x1)/2,y,CZ),8,'x') for y in(.5,.92)]; [cyl_('inox',.05,.07,.95,'#d9b36a',(q,.47,CZ),10) for q in(x0+.1,x1-.1)]
    B_('toile',w-.3,.014,3.3,'#1f6a45',(ex,.008,D-2.2),b=.004); [B_('toile',.16,.016,3.3,'#e9dfc8',(ex+q*(w/2-.4),.009,D-2.2),b=.003) for q in(-1,1)]
    sign(15,ex,4.75,D-.55,min(9,w*.86),3.14159,False)
    for q in(-1,1): # portiques antivol
        px=ex+q*(w/2+.12); solid(px-.12,px+.12,80.7,81.7,1.7); B_('laque',.09,1.62,.9,'#ece6d6',(px,.81,81.2),b=.04); B_('laque',.11,1.2,.5,'#c9c2b0',(px,.86,81.2),b=.03); glow(.12,.07,.9,'#ff5a3c',(px,1.66,81.2),1.2,1.4)
for a,b in((-W,-64),(65,W)): solid(a,b,79.6,D,1.2); B_('wood',b-a,1.0,.4,WAL,((a+b)/2,.5,79.8),b=.03); B_('laque',b-a+.1,.06,.55,CREAM,((a+b)/2,1.03,79.8))
[sign(7,x,5.4,CZ-1.2,5) for x in LN]
# plantes
for x,z in [(-117,-63),(-117,18),(-83.5,19),(83.5,19),(117,19.5),(-83,72),(83,72)]+[(sx*10.9,z) for sx in(-1,1) for z in(-61,-35,-7,21,47)]: I_('seau',x,0,z,rn.random()*6,1); I_('plante',x,0,z,rn.random()*6,1.15+rn.random()*.35); solid(x-.6,x+.6,z-.6,z+.6,1.)
# ───── vie du magasin : piliers, podiums, palettes, fleurs, cave, parc à caddies
def pillar(x,z): solid(x-.42,x+.42,z-.42,z+.42,3); B_('laque',.5,H,.5,'#e2d6bd',(x,H/2,z),b=.03); B_('laque',.62,1.15,.62,'#24483f',(x,.58,z),b=.06); [B_('laque',.64,.12,.64,'#e0a02e',(x,y,z),b=.05) for y in(.45,.95)]
for x in(-80,80):
    for z in(-62,-34,-6,22,50): pillar(x,z)
put('palette',[bx(1.2,.022,.1,c,(0,.135,z),b=.003,seg=1) for z,c in zip(np.linspace(-.35,.35,6),('#b08a58','#a37d4d','#b89263','#a98453','#b08a58','#a07a4a'))]+[bx(.1,.09,.8,'#94703f',(x,.075,0),b=.004,seg=1) for x in(-.55,0,.55)]+[bx(1.2,.02,.1,'#a37d4d',(0,.012,z),b=.003,seg=1) for z in(-.35,0,.35)],'pack')
fl=[]; 
for i in range(34): a=i*2.4; q=.05+.17*(i/34)**.5; c=rn.choice(['#c8301e','#e8a53a','#e7c9d6','#b0477a','#f3e6c8','#d9702a']); fl.append(blob(lambda p,n,c=c:hx(c)*(.7+.5*max(0,n[2])),lambda v:v*(.055+.012*math.sin(v.x*9)*math.sin(v.y*9)),1,(math.cos(a)*q,math.sin(a)*q,.62+.07*math.cos(q*9)+rn.random()*.04)))
fl+=[tube([(0,0,.15),(math.cos(a)*.08,math.sin(a)*.08,.4),(math.cos(a)*.17,math.sin(a)*.17,.6)],[.012,.01,.006],'#3f6b2f',4,res=2) for a in np.arange(9)*.7]+[lathe([(0,0),(.12,0),(.15,.32),(.165,.33),(.15,.34),(.14,.2),(0,.2)],'#9aa3a4',14)]; put('bouquet',fl,'food')
put('panier_m2',[bx(.44,.24,.3,c,(0,.13+i*.055,0),b=.03,seg=2,taper=1.12) for i,c in enumerate(['#8f2a22','#a83224','#8f2a22','#a83224','#8f2a22','#b83a28'])]+[wire([(-.2,.42,0),(-.12,.6,0),(.12,.6,0),(.2,.42,0)],.012,'#2a2a2a',6)],'pack')
put('transpal',[bx(.16,.07,1.15,'#c8452f',(s_*.2,.09,.35),b=.02) for s_ in(-1,1)]+[bx(.56,.5,.22,'#c8452f',(0,.3,-.3),b=.05),tube([B((0,.5,-.34)),B((0,1.0,-.6)),B((0,1.2,-.72))],.022,'#23201d',8),tube([B((x,1.22,-.73)) for x in(-.16,0,.16)],.02,'#23201d',8)],'lac')
def stack(x,z,k,n,ry=0,h=3):
    I_('palette',x,0,z,ry,1); c,s_=math.cos(ry),math.sin(ry); l=FAM()
    for y in range(h):
        for i in range(3):
            for j in range(2): dx,dz=(i-1)*.4,(j-.5)*.4; I_(k,x+dx*c+dz*s_,.16+y*(.3 if k=='g_boxl' else .5),z-dx*s_+dz*c,ry+(rn.random()-.5)*.04,.97,l)
def podium(x,z,ry=0): # opération spéciale : six palettes et un panneau
    solid(x-2.1,x+2.1,z-1.4,z+1.4,1.6) if abs(math.sin(ry))<.5 else solid(x-1.4,x+1.4,z-2.1,z+2.1,1.6)
    for i in range(3):
        for j in range(2): dx,dz=(i-1)*1.3,(j-.5)*1.15; c,s_=math.cos(ry),math.sin(ry); stack(x+dx*c+dz*s_,z-dx*s_+dz*c,rn.choice(['g_boxl','g_box']),1,ry,rn.randint(2,4))
for x in(-70,70):
    for z in(-48,-20,8,36): podium(x,z,1.5708)
for x in(-34,34): podium(x,58)
for x,z in((-22,60),(22,60)): # marché aux fleurs
    solid(x-3.1,x+3.1,z-1.5,z+1.5,1.2)
    for l,(y,dz) in enumerate(((.18,1.1),(.42,.35),(.66,-.4))): B_('woodl',6,y*2,.74,WAL,(x,y,z+dz)); [I_('bouquet',x-2.75+i*.5+rn.random()*.05,y*2,z+dz,rn.random()*6,.95+rn.random()*.35,tint=.85+rn.random()*.3) for i in range(12)]
for x in(-76,-73.6,73.6,76): # parc à caddies emboîtés
    for i in range(16): I_('caddie_l',x,0,66+i*.42-1.6,3.14159,1.)
    solid(x-.6,x+.6,63.4,71.6,1.3)
for x,z in((-62,68),(62,68),(-6,69),(6,69)): I_('panier_m2',x,0,z,rn.random(),1.1); I_('panier_m2',x+.6,0,z,rn.random(),1.1); solid(x-.4,x+1,z-.4,z+.4,.8)
STOCK=[(-34,-44),(20,-20),(34,8),(-20,30),(-48,4),(48,34)] # réassort en cours
for x,z in STOCK: stack(x+3.2,z,'g_boxl',1,.2,4); I_('transpal',x+3.2,0,z-1.5,.1,1); I_('carton',x+3.9,.4,z+1.7,.4,.8); solid(x+2.5,x+3.9,z-.7,z+.7,1.4)
for x in(-W+.1,W-.1): # grandes affiches murales
    for i,z in enumerate(range(-66,72,18)):
        if x<0 and 30<z<62: continue
        k=(i*3+(x>0))%8; u=(k%4)/4; v=1-(k//4)/2; s_=1 if x<0 else -1; B_('wood',.1,5.1,3.5,WAL,(x,5.6,z),b=.02); quad('poster',[(x+s_*.07,3.2,z+s_*1.6),(x+s_*.07,3.2,z-s_*1.6),(x+s_*.07,8.0,z-s_*1.6),(x+s_*.07,8.0,z+s_*1.6)],uv=((u,v-.5),(u+.25,v-.5),(u+.25,v),(u,v)))
# tremplins en planches (x, z, direction, largeur)
RAMP=[(0,-16,0),(0,16,3.14159),(-65,-34,0),(65,22,3.14159),(-65,22,3.14159),(65,-34,0),(-48,62.5,0),(48,62.5,0),(-48,-68,1.5708),(48,-68,-1.5708)]
RW,RL,RHT=4.2,5.2,1.15
for x,z,h in RAMP:
    M=rot((0,h,0)); P0=lambda a,y,b_:tuple(M@np.array([a,y,b_])+[x,0,z]); an=math.atan2(RHT,RL); n=13
    for i in range(n): t=(i+.5)/n; c=M@np.array([0,RHT*t+.02,-RL/2+RL*t])+[x,0,z]; B_('woodl',RW,.05,RL/n*1.03/math.cos(an),['#ffffff','#e8d8c0','#f6ead8'][i%3],tuple(c),(-an,h,0) if False else (-an,h,0),b=.008)
    for s_ in(-1,1):
        for t in(.35,.65,.96): c=M@np.array([s_*(RW/2-.2),RHT*t/2,-RL/2+RL*t])+[x,0,z]; B_('wood',.12,RHT*t,.12,WAL,tuple(c),(0,h,0))
        c=M@np.array([s_*(RW/2-.02),RHT/2+.06,0])+[x,0,z]; B_('laque',.07,.13,RL*1.02,'#c8452f',tuple(c),(-an,h,0))
    for i in range(4): t=.2+.2*i; c=M@np.array([0,RHT*t+.052,-RL/2+RL*t])+[x,0,z]; [B_('laque',.9,.012,.2,'#e0a02e',tuple(M@np.array([q*.36,RHT*(t-.0)+.055,-RL/2+RL*t])+[x,0,z]),(-an,h+q*.0,0),b=.003) for q in(-1,1)]
# ───── enveloppe
def floor(mat,x0,x1,z0,z1,c='#ffffff'): s=TS[mat]; quad('F_'+mat,[(x0,0,z1),(x1,0,z1),(x1,0,z0),(x0,0,z0)],c,((x0/s,z1/s),(x1/s,z1/s),(x1/s,z0/s),(x0/s,z0/s)))
def grid(mat,x0,x1,z0,z1,c='#ffffff'):
    nx=max(1,round((x1-x0)/14)); nz=max(1,round((z1-z0)/14)); [floor(mat,x0+(x1-x0)*i/nx,x0+(x1-x0)*(i+1)/nx,z0+(z1-z0)*j/nz,z0+(z1-z0)*(j+1)/nz,c) for i in range(nx) for j in range(nz)]
grid('damier',-120,-42,-84,-74,'#e8b3a6'); grid('dalle',-42,42,-84,-74,'#f3e2bd'); grid('damier',42,120,-84,-74,'#b9d3e2'); grid('granito',-120,120,-74,-64); grid('parquet',-120,-82,-64,17); grid('granito',-82,82,-64,84); grid('granito',-120,-82,17,24); grid('terra',-120,-82,24,69); grid('granito',-120,-82,69,84); grid('dalle',82,120,-64,18,'#cfe6ee'); grid('granito',82,120,18,23); grid('damier',82,120,23,71,'#e3cbd6'); grid('granito',82,120,71,84)
def wall(p0,p1): 
    L=math.dist(p0,p1); n=round(L/12)
    for i in range(n): a,b=[tuple(np.array(p0)+(np.array(p1)-np.array(p0))*t/n) for t in(i,i+1)]; quad('mur',[(a[0],0,a[1]),(b[0],0,b[1]),(b[0],H,b[1]),(a[0],H,a[1])],uv=((i*L/n/40,0),((i+1)*L/n/40,0),((i+1)*L/n/40,1),(i*L/n/40,1)))
wall((-W,-D),(W,-D)); wall((-W,D),(-W,-D)); wall((W,-D),(W,D))
for i in range(18):
    for j in range(13): x0=-W+i*40/3; z0=-D+j*168/13; quad('plafond',[(x0,H,z0),(x0+40/3,H,z0),(x0+40/3,H,z0+168/13),(x0,H,z0+168/13)],uv=tuple((a/2.4,b/2.4) for a,b in((x0,z0),(x0+40/3,z0),(x0+40/3,z0+168/13),(x0,z0+168/13))))
for x in(-70,70): [cyl_('inox',.5,.5,9.8,'#c5c9c8',(x,H-.85,z),20,'z',False) for z in range(-78,82,10)]; [cyl_('inox',.53,.53,.1,'#9fa4a4',(x,H-.85,z),20,'z') for z in range(-73,82,10)]
for z in range(-74,84,20): B_('laque',2*W,.42,.3,'#24483f',(0,H-.22,z),b=.02)
# verrière lumineuse de l'allée centrale
for z in range(-60,60,8): glow(9.2,.05,7.2,'#fff1dc',(0,H-.12,z+4),2.6,.05); B_('laque',9.9,.3,.3,'#24483f',(0,H-.15,z),b=.02)
for s in(-1,1): B_('laque',.35,.34,120.3,'#24483f',(s*4.95,H-.17,0),b=.02)
for z in range(-56,56,14): # bannières
    for s in(-1,1): c=['#c8452f','#d8a23a','#2f5d56'][(z//12)%3]; B_('toile',.03,2.3,1.1,c,(s*7.4,H-2.0,z),b=.004); B_('toile',.034,.5,1.1,CREAM,(s*7.4,H-2.2,z),b=.004); cyl_('inox',.02,.02,1.3,'#8d9290',(s*7.4,H-.82,z),6,'z')
# néons
TZ=[]
for x in list(range(-114,-8,9))+list(range(15,120,9)):
    for z in range(-79,82,10): I_('neon',x,H-.06,z); LT['tube'].append((x,H-.13,z)); 
# façade vitrée, percée de cinq sorties et de six portes clients
GAP=sorted([(e-w/2,e+w/2) for e,w,_ in EX]+[(x-1.7,x+1.7) for x in LN]); TH=3.6
hole=lambda x:any(a-.05<x<b+.05 for a,b in GAP)
for x in range(-120,121,6):
    y0=TH if hole(x) else 0; B_('laque',.14,H-y0,.18,'#22302b',(x,(H+y0)/2,D-.05))
B_('laque',2*W,.9,.5,'#24483f',(0,H-.45,D-.05)); B_('laque',2*W,.2,.3,'#22302b',(0,TH,D-.05)); sign(14,0,H-1.7,D-.6,13,3.14159,False)
q=-W
for a,b in GAP+[(W,W)]:
    solid(q,a,D-.2,D+.25,TH); quad('glass',[(a,0,D),(q,0,D),(q,TH,D),(a,TH,D)],'#c9d6dc'); B_('laque',a-q,.34,.3,'#24483f',((q+a)/2,.17,D-.05),b=.02)
    for x in(a,b):
        if abs(x)<W: B_('laque',.24,TH,.34,'#1f7a4c' if b-a>4 else '#22302b',(x,TH/2,D-.05),b=.03)
    q=b
for i in range(20): x0=-W+i*12; quad('glass',[(x0+12,TH,D),(x0,TH,D),(x0,H,D),(x0+12,H,D)],'#c9d6dc')
# dehors : parking, marquages, voitures, lampadaires
for z in(D+15,D+38):
    for x in np.arange(-96,97,3.): B_('toile',.12,.012,5.2,'#d8d2c2',(x,-.02,z+2.6),b=.003)
for x in np.arange(-94.5,96,3.):
    for z in(D+17.7,D+40.7):
        if rn.random()<(.62 if z<D+20 else .8) and not(z<D+20 and any(abs(x-e)<w/2+1.6 for e,w,_ in EX)): I_('auto_'+rn.choice('rbcv'),x+rn.uniform(-.12,.12),-.03,z+rn.uniform(-.3,.3),rn.choice((0,3.14159)),1,tint=rn.uniform(.85,1.05))
for x in(-84,-60,-36,-12,12,36,60,84): cyl_('laque',.07,.11,6.4,'#22302b',(x,3.2,D+13),10); glow(.9,.12,.34,'#ffd9a0',(x,6.4,D+12.7),1.6,2.)
for x,y,z,c in LT['pend']: I_('lampe',x,y,z); I_('ampoule',x,y,z); cyl_('inox',.012,.012,H-y-.6,'#22302b',(x,(H+y+.6)/2,z),5,cap=False)
print('\nstatic',sum(l[5] for l in ST.values()),'v; instances',{k:len(v) for k,v in INST.items()},'solides',len(SOL))
if __name__=='__main__' and 'noexport' not in sys.argv:
    st=[]
    for (m,a,b),(P,N,C,U,I,_) in ST.items():
        P,N,C,U,I=np.concatenate(P),np.concatenate(N),np.concatenate(C),np.concatenate(U),np.concatenate(I); C=np.clip(np.where(C<.0031308,C*12.92,1.055*np.maximum(C,1e-9)**(1/2.4)-.055),0,1); d=packmesh(P,N,np.zeros((len(P),2)),I.reshape(-1).astype(np.uint32),c=(np.round(C*255),'u1')); d.pop('uv'); d['uvf']=b64(U.astype('<f4')); st.append({'mat':m,'mesh':d})
    json.dump({'static':st,'inst':{k:b64(np.array(v,'<f4')) for k,v in INST.items()},'solids':SOL,'tubes':LT['tube'],'pend':LT['pend'],'ramp':RAMP,'rdim':[RW,RL,RHT],'stockers':STOCK,'exits':EX,'doors':LN},open(SITE+'world.json','w')); json.dump(OUT,open(SITE+'props.json','w')); import os; print('world.json',os.path.getsize(SITE+'world.json')//1000,'ko')
