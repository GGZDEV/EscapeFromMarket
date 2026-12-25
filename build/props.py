"""Modèles : aliments, emballages, caddies, autolaveuse. Modélisés dans Blender (biseaux, subdivision, déplacement), couleur par sommet + étiquettes."""
import bpy, bmesh, sys, json, math, numpy as np; sys.path.insert(0,'build'); from lib import *; from mathutils import noise as MN, Vector, Matrix
bpy.ops.wm.read_factory_settings(use_empty=True); OUT={}
def hx(c): 
    v=np.array([int(c[i:i+2],16) for i in(1,3,5)],float)/255; return np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4)
def fb(p,f=4,o=3,s=0): return MN.fractal(Vector(p)*f+Vector((s*7.3,s*3.1,s)),.7,2.1,o)
# une pièce = (P,N,U,C,idx) en repère three (y vers le haut)
def frommesh(me,col,uv=None,M=None):
    if M is not None: me.transform(M)
    P,N,U,V,L,_=corners(me); n=len(P); C=np.zeros((n,3)); C[:]=0
    if callable(col): C=np.array([col(p,q) for p,q in zip(P,N)])
    else: C[:]=hx(col)
    if uv is None: U=np.tile([.02,.98],(n,1))
    elif callable(uv): U=np.array([uv(p,q) for p,q in zip(P,N)])
    bpy.data.meshes.remove(me); return [P,N,U,C]
def ev(ob):
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(ob.evaluated_get(dg),depsgraph=dg); bpy.data.objects.remove(ob); return me
def obj(bm,smooth=True):
    me=bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free(); 
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    ob=bpy.data.objects.new('o',me); bpy.context.collection.objects.link(ob); return ob
def T(p=(0,0,0),r=(0,0,0),s=(1,1,1)):
    from mathutils import Euler; return Matrix.LocRotScale(Vector(p),Euler(r,'XYZ'),Vector(s))
def box(w,d,h,col,p=(0,0,0),r=(0,0,0),b=.02,seg=2,taper=1.,uv=None,s=(1,1,1)):
    """boîte biseautée, centrée ; w=x d=y h=z (repère Blender)"""
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts: k=taper if v.co.z>0 else 1; v.co=Vector((v.co.x*w*k,v.co.y*d*k,v.co.z*h))
    o=obj(bm); m=o.modifiers.new('b','BEVEL'); m.width=min(b,min(w,d,h)*.49); m.segments=seg; m.harden_normals=True; m.limit_method='NONE'; return frommesh(ev(o),col,uv,T(p,r,s))
def lathe(pr,col,n=24,p=(0,0,0),r=(0,0,0),uv=None,sub=0,disp=None,s=(1,1,1),flat=False):
    bm=bmesh.new(); R=[[bm.verts.new((q*math.cos(6.28318*i/n),q*math.sin(6.28318*i/n),z)) for i in range(n)] if q>1e-5 else [bm.verts.new((0,0,z))] for q,z in pr]
    for a,b in zip(R,R[1:]):
        for i in range(n):
            j=(i+1)%n; f=[a[i%len(a)],a[j%len(a)],b[j%len(b)],b[i%len(b)]]; f=list(dict.fromkeys(f)); 
            if len(f)>2: bm.faces.new(f)
    o=obj(bm); 
    if sub: m=o.modifiers.new('s','SUBSURF'); m.levels=sub
    me=ev(o)
    if disp:
        for v in me.vertices: v.co=disp(v.co)
        me.update()
    if not flat and not sub: 
        me.set_sharp_from_angle(angle=.7)
    return frommesh(me,col,uv,T(p,r,s))
def blob(col,disp,lv=4,p=(0,0,0),r=(0,0,0),s=(1,1,1),dec=1.):
    bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=lv,radius=1); o=obj(bm)
    for v in o.data.vertices: v.co=disp(v.co)
    if dec<1: m=o.modifiers.new('d','DECIMATE'); m.ratio=dec
    return frommesh(ev(o),col,None,T(p,r,s))
def tube(pts,rad,col,n=8,p=(0,0,0),r=(0,0,0),res=6,cyc=False,s=(1,1,1),flat=1.):
    cu=bpy.data.curves.new('c','CURVE'); cu.dimensions='3D'; cu.bevel_depth=1; cu.bevel_resolution=max(0,n//4-1) if n>4 else 0; cu.resolution_u=res; cu.use_fill_caps=not cyc; sp=cu.splines.new('POLY' if res<2 else 'NURBS'); sp.points.add(len(pts)-1); rd=rad if hasattr(rad,'__len__') else [rad]*len(pts)
    for q,a,b in zip(sp.points,pts,rd): q.co=(*a,1); q.radius=b
    sp.use_cyclic_u=cyc; sp.use_endpoint_u=not cyc; sp.order_u=3; sp.use_smooth=True; o=bpy.data.objects.new('c',cu); bpy.context.collection.objects.link(o); return frommesh(ev(o),col,None,T(p,r,s))
def pillow(w,h,d,uv,col='#ffffff',n=14,crimp=.05):
    bm=bmesh.new(); g={}
    for s in(1,-1):
        for i in range(n+1):
            for j in range(n+1):
                u=i/n*2-1; v=j/n*2-1; e=max(0,(1-abs(u)**3)*(1-abs(v)**5))**.55; z=s*d/2*e*(1+.13*fb((u,v,s),2.3)); k=(i,j) if e<1e-3 else (i,j,s)
                if k not in g: g[k]=bm.verts.new((u*w/2*(1-.05*(1-abs(v))),z,v*h/2+h/2))
        for i in range(n):
            for j in range(n):
                q=[g.get((a,b,s)) or g.get((a,b)) for a,b in((i,j),(i+1,j),(i+1,j+1),(i,j+1))]; bm.faces.new(q if s<0 else q[::-1])
    return frommesh(ev(obj(bm)),col,uv)
def cell(i,u0=0,u1=1,v0=0,v1=1):
    """fonction uv -> cellule i de l'atlas 8x8 (0 = blanc uni)"""
    cx,cy=i%8,i//8
    return lambda a,b: ((cx+.02+.96*(u0+(u1-u0)*min(1,max(0,a))))/8, 1-(cy+.98-.96*(v0+(v1-v0)*min(1,max(0,b))))/8)
W0=(.02,.98)
def uvbox(i,w,d,h,z0=0,only=False):
    f=cell(i)
    def g(p,n):
        if abs(n[2])>.75: return cell(i,0,.12,0,.02)(.5,.5)
        if abs(n[1])>=abs(n[0]): return f(.5+p[0]/w*(1 if n[1]<0 else -1),(p[2]-z0)/h)
        return W0 if only else cell(i,.0,.16)(.5+p[1]/d,(p[2]-z0)/h)
    return g
def uvcyl(i,z0,z1,rep=2,ang=-1.5708):
    f=cell(i); return lambda p,n: f(((math.atan2(p[1],p[0])-ang)/6.28318*rep+.5)%1,(p[2]-z0)/(z1-z0))
def put(name,parts,kind='food',center=False,s=1.,M=None,rough=None):
    P=np.concatenate([x[0] for x in parts]); N=np.concatenate([x[1] for x in parts]); U=np.concatenate([x[2] for x in parts]); C=np.concatenate([x[3] for x in parts]); N=np.nan_to_num(N); l=np.linalg.norm(N,axis=1,keepdims=True); N=np.where(l>1e-6,N/np.maximum(l,1e-6),[0,0,1])
    if M is not None: m=np.array(M); P=P@m[:3,:3].T+m[:3,3]; N=N@m[:3,:3].T; N/=np.linalg.norm(N,axis=1,keepdims=True)
    P=P*s
    if center: P=P-(P.min(0)+P.max(0))/2
    (P,N,U,C),idx=weld(Z(P),Z(N),U,C); C=np.clip(np.where(C<.0031308,C*12.92,1.055*np.maximum(C,1e-9)**(1/2.4)-.055),0,1)
    OUT[name]=packmesh(P,N,U,idx,c=(np.round(C*255),'u1')); OUT[name]['k']=kind; print(f'{name}:{len(P)}v/{len(idx)//3}t',end='  ')
mixc=lambda a,b,t:(1-t)*a+t*b
ss=lambda a,b,x: (lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a))))
# ═════ ALIMENTS
def loaf(L,R,cuts=5,ang=.5,seed=0,flat=.86):
    """pain : croûte dorée, grignes ouvertes plus claires, dessous farineux"""
    c0,c1,c2,fl=hx('#b06a26'),hx('#7a3f14'),hx('#e9c184'),hx('#f3e2c0')
    def g(x,y): # profondeur de grigne
        m=0
        for k in range(cuts): xc=(k-(cuts-1)/2)*L*1.75/cuts; q=(x-xc)*math.cos(ang)-y*math.sin(ang); l=(x-xc)*math.sin(ang)+y*math.cos(ang); m=max(m,math.exp(-(q/(R*.17))**2)*max(0,1-(l/(R*1.15))**2))
        return m
    def disp(v):
        x=v.x*L; k=(1-abs(v.x)**3.2)**.5 if abs(v.x)<1 else 0; q=Vector((v.y,v.z)).normalized() if (v.y or v.z) else Vector((0,1)); a=1+.05*fb((x*5,q.x,q.y),1.4,3,seed); y=q.x*R*k*a; z=q.y*R*k*flat*a; 
        if z>0: z-=g(x,y)*R*.2; 
        else: z*=.72
        return Vector((x,y,z))
    def col(p,n):
        t=.5+.5*fb(p/R*.7,1.5,4,seed); c=mixc(c0,c1,min(1,max(0,t*1.1-.1+max(0,abs(p[0])/L-.8)*2))); m=g(p[0],p[1]) if n[2]>0 else 0; c=mixc(c,c2,min(1,m*1.25)); return mixc(c,fl,ss(-.1,-.9,n[2])*.5+max(0,fb(p/R,3,3,seed+4))*.22)
    return disp,col
for nm,L,R,c,sd,lv in(('baguette',.52,.088,6,1,5),('miche',.2,.17,3,2,4),('batard',.27,.12,4,3,4)):
    d,c=loaf(L,R,c,.55 if nm!='miche' else 1.2,sd); put(nm,[blob(c,d,lv)]); put(nm+'_l',[blob(c,d,lv,dec=.11 if lv==5 else .16)])
def cro(seg=7,lv=4,dec=.5):
    parts=[]; ca,cb,cc=hx('#c47a2a'),hx('#8a4a17'),hx('#e8b765')
    for i in range(-3,4):
        a=i*.44; R0=(.165-abs(i)*.03)
        def disp(v,i=i,a=a,R0=R0): r=1+.035*math.sin(v.x*11)+.05*fb(v,3,2,i); q=Vector((v.x*R0*1.0*r,v.y*R0*1.15*r,v.z*R0*1.05*r)); q=Matrix.Rotation(a+.18,3,'Z')@q; return q+Vector((math.sin(a)*.29,-math.cos(a)*.29+.2,0))
        parts.append(blob(lambda p,n:mixc(mixc(ca,cb,min(1,max(0,.45+.9*fb(p,9,3)))),cc,ss(.35,-.4,n[2])+.25*max(0,math.sin(p[0]*70+p[1]*50))),disp,lv,dec=dec))
    return parts
put('croissant',cro(),center=True,s=1.15,M=T(r=(.45,0,0))); put('croissant_l',cro(lv=3,dec=.3),center=True,s=.62)
def fruit(name,R,ca,cb,sq=1,dim=.0,spots=0,stem=True,lob=0,lod=True,el=1.):
    A,B=hx(ca),hx(cb)
    def disp(v): 
        a=math.atan2(v.y,v.x); r=R*(1+.02*fb(v,2,2)+lob*math.cos(a*5)*(1-abs(v.z))); z=v.z*sq; rho=math.hypot(v.x,v.y); z-=dim*math.exp(-(rho/.28)**2)*(1 if v.z>0 else -.6); e=1-(el-1)*0; w=1 if el==1 else (1-.28*ss(-.2,1,v.z)); return Vector((v.x*r*w,v.y*r*w,z*R*el))
    def col(p,n): t=.5+.6*fb(p/R,1.1,3)+.35*(p[2]/R); c=mixc(A,B,min(1,max(0,t))); return c*(1-spots*max(0,fb(p/R,14,1)))
    st=[tube([(0,0,R*(sq*el-dim)*.9),(R*.03,0,R*(sq*el-dim*.4)),(R*.16,0,R*(sq*el+.22))],[R*.05,R*.045,R*.07],'#5a3f20',6)] if stem else []
    put(name,[blob(col,disp,4)]+st); 
    if lod: put(name+'_l',[blob(col,disp,3,dec=.42)])
fruit('pomme','x' and .13,'#8f1f1a','#d9a23a',.92,.3); fruit('pommev',.13,'#6f9a2c','#b9c653',.92,.3); fruit('orange',.135,'#d9731a','#e8922e',.96,.06,.25); fruit('citron',.115,'#e8c52f','#e2d24a',.95,0,.2,el=1.22); fruit('peche',.13,'#c9553a','#ecb35a',.95,.16,.1); fruit('aubergine',.105,'#2a1430','#472252',1,0,0,el=1.75); fruit('poivron',.135,'#b3231b','#c9341f',1.02,.3,0,lob=.07); fruit('chou',.19,'#7f9f4f','#b7c98a',.92,0,.5,False,lob=.05); fruit('patate',.115,'#a57d4c','#c4a06b',.8,0,.35,False,el=1.25); fruit('prune',.085,'#3a1d3f','#5e3560',1,.1)
tA,tB=hx('#b31c10'),hx('#dc4a22')
def tom(p,R,lv=4,s=0):
    def d(v): a=math.atan2(v.y,v.x); z=v.z*.82-.24*math.exp(-(math.hypot(v.x,v.y)/.3)**2)*(v.z>0); return Vector((v.x*R*(1+.045*math.cos(a*6+s)*(1-abs(v.z)*.5)),v.y*R*(1+.045*math.cos(a*6+s)*(1-abs(v.z)*.5)),z*R))
    o=[blob(lambda q,n:mixc(tA,tB,ss(.2,1,n[2])*.55+.2*fb(q/R,1.2,2)),d,int(lv+.6),p,dec=.42 if lv<3 else 1)]
    if lv>2: o+= [tube([(0,0,0),(math.cos(a)*R*.3,math.sin(a)*R*.3,R*.06),(math.cos(a)*R*.62,math.sin(a)*R*.62,-R*.05)],[R*.05,R*.075,.002],'#4c7a2a',6,(p[0],p[1],p[2]+R*.6)) for a in np.arange(5)*1.257+s]
    return o
put('tomates',sum([tom((math.cos(a)*.17,math.sin(a)*.17,0),.165,4,a) for a in(.4,2.5,4.6)],[])+tom((0,0,.21),.165,4)+[tube([(-.2,.02,.12),(0,.02,.33),(.14,0,.42)],[.014,.013,.018],'#4c7a2a',6)],center=True); put('tomate_l',tom((0,0,0),.13,2.5))
wA,wB,wC=hx('#1f4a22'),hx('#5f9a45'),hx('#a9b870')
put('pasteque',[blob(lambda p,n:mixc(mixc(wB,wA,ss(-.15,.35,math.cos(math.atan2(p[1],p[0])*9+2.2*fb(p,6,3))+.5*fb(p,14,2)-.15)),wC,ss(-.8,-1,n[2]) ),lambda v:Vector((v.x*.33,v.y*.33,v.z*.38))*(1+.01*fb(v,2)),5,r=(0,1.2,0),dec=.45),tube([(.33,0,.1),(.4,.01,.16),(.42,.05,.23)],[.018,.012,.016],'#6d6a35',6)],center=True)
def ban(n=5,nn=8,rs=6):
    o=[]; a0,a1,a2=hx('#d9a81e'),hx('#efcf3f'),hx('#6a5a22')
    for i in range(n):
        t=(i-(n-1)/2)*.27; pts=[]; rad=[]
        for k in range(13): u=k/12; a=-.35+u*1.75; pts.append((math.cos(a)*.34-.34+.05,0,-math.sin(a)*.34+.16)); rad.append(.062*min(1,.32+u*6 if u<.12 else 1)*(1 if u<.86 else max(.22,1-(u-.86)*5.6)))
        x=tube(pts,rad,'#ffffff',nn,res=rs,p=(0,t*.34,abs(t)*-.05),r=(t*.55,0,t*.5+3.14)); P=x[0]; q=np.array([.5+.5*fb(p,8,3,i) for p in P]); zz=P[:,2]; x[3]=np.array([mixc(mixc(a0,a1,min(1,max(0,b))),a2,max(ss(.17,.26,z),ss(-.14,-.19,z),ss(.72,.86,b)*.6)) for b,z in zip(q,zz)]); o.append(x)
    o.append(blob('#6a5a22',lambda v:Vector((v.x*.05,v.y*.085,v.z*.05)),3,(.0,0,.27))); return o
put('bananes',ban(),center=True,s=1.05); put('bananes_l',[ [y for y in x] for x in ban(3,4,2)],center=True,s=.8)
# boucherie
mA,mB,fat=hx('#8c1a18'),hx('#b8332a'),hx('#efd3bb')
def stk(lv,dec):
    ed=lambda x,y: 1+.12*math.cos(2*math.atan2(y,x)+.5)+.08*math.cos(3*math.atan2(y,x))
    def d(v): r=.36*ed(v.x,v.y); z=math.copysign(abs(v.z)**.45,v.z)*.075; return Vector((v.x*r*(1.15),v.y*r*.85,z+.012*fb(v,3,3)))
    def c(p,n): q=math.hypot(p[0]/.414,p[1]/.306)/ed(p[0]/1.15,p[1]/.85); m=fb(p,7,4,3); k=ss(.86,.93,q+.03*m); mar=ss(.12,.3,abs(fb(p,4.5,3,9))*-1+.34) if 0 else ss(.055,.0,abs(fb(p,5,3,9))); return mixc(mixc(mA,mB,.5+m*.8),fat,min(1,max(k,mar*.7)))
    return blob(c,d,lv,dec=dec)
bone=lambda p=(0,0,0),r=(0,0,0),s=(1,1,1): lathe([(0,-.16),(.05,-.15),(.055,-.1),(.036,0),(.055,.1),(.05,.15),(0,.16)],'#efe2c8',12,p,r,sub=1,s=s)
put('steak',[stk(5,.5),bone((-.24,.02,.03),(1.57,0,.3),(1,1,.9))],center=True,M=T(r=(1.0,0,0))); put('steak_l',[stk(3,1)])
def ham(lv,dec,net=True):
    def d(v): z=v.z; r=.3*(1-.42*ss(-.1,1,z))*(1+.06*fb(v,2,3)); return Vector((v.x*r,v.y*r*.92,z*.42))
    ca,cb=hx('#8e3a22'),hx('#c4703f'); o=[blob(lambda p,n:mixc(mixc(ca,cb,.5+.8*fb(p,5,4)),hx('#e9b79a'),ss(-.35,-.41,p[2])),d,lv,dec=dec),lathe([(0,.3),(.045,.34),(.04,.55),(.075,.6),(.06,.66),(0,.67)],'#ecdfc6',12,sub=1)]
    if net:
        for k in range(7): z=-.34+k*.11; r=.3*(1-.42*ss(-.1,1,z/.42))*math.sqrt(max(0,1-(z/.42)**2))+.006; o.append(tube([(math.cos(a)*r,math.sin(a)*r*.92,z) for a in np.arange(16)*.3927],.006,'#e6d6b4',5,cyc=True,res=2))
        for a in np.arange(8)*.785: o.append(tube([(math.cos(a)*(.3*(1-.42*ss(-.1,1,z/.42))*math.sqrt(max(0,1-(z/.42)**2))+.006),math.sin(a)*.92*(.3*(1-.42*ss(-.1,1,z/.42))*math.sqrt(max(0,1-(z/.42)**2))+.006),z) for z in np.linspace(-.4,.4,9)],.006,'#e6d6b4',5,res=2))
    return o
put('jambon',ham(4,.7),center=True,s=.95,M=T(r=(0,.5,0))); put('jambon_l',ham(2,1,False)+[tube([(0,0,.62),(0,0,.95)],.008,'#ddd0b0',5,res=1)])
sg=lambda L,R,c1,c2,sd: blob(lambda p,n:mixc(hx(c1),hx(c2),min(1,max(0,.5+fb(p,16,3,sd)))),lambda v:Vector((v.x*R*(1+.06*fb(v,3,2,sd)),v.y*R*(1+.06*fb(v,3,2,sd)),math.copysign(abs(v.z)**.6,v.z)*L)),3)
put('saucisson_l',[sg(.27,.075,'#6d2f22','#d3b9a0',1),tube([(0,0,.26),(0,0,.5)],.006,'#ddd0b0',5,res=1)]); put('saucisse_l',[sg(.16,.05,'#a5492f','#c7694a',2)])
# poisson
def fish(ca,cb,cc,lv,dec,s=1):
    A,B,D=hx(ca),hx(cb),hx(cc)
    def d(v): x=v.x; k=(1-.72*ss(-.1,-1,x))*(1-.2*ss(.5,1,x)); return Vector((x*.46,v.y*.1*k,v.z*.185*k+.02*x))
    def c(p,n): sc=.5+.5*math.sin(p[0]*95+math.sin(p[2]*95)*1.2)*math.sin(p[2]*95); t=ss(-.1,.12,p[2]+.02*fb(p,8,2)); q=mixc(B,A,t); q=q*(.82+.28*sc); return mixc(q,D,ss(.27,.3,p[0])*.35)
    fin=lambda pts,c: (lambda bm:frommesh(ev(obj(bm)),c))(mk(pts))
    def mk(pts):
        bm=bmesh.new(); 
        for y in(.004,-.004): v=[bm.verts.new((a,y,b)) for a,b in pts]; bm.faces.new(v if y<0 else v[::-1])
        return bm
    o=[blob(c,d,lv,dec=dec),fin([(-.42,.015),(-.62,.2),(-.57,.02),(-.63,-.17),(-.42,-.04)],ca),fin([(.12,.16),(-.02,.27),(-.2,.2),(-.24,.09)],ca),fin([(-.05,-.14),(-.13,-.23),(-.2,-.1)],ca)]
    for y in(-1,1): o+=[blob('#f2ead2',lambda v:v*.032,2,(.33,y*.063,.04),s=(1,.5,1)),blob('#101010',lambda v:v*.018,2,(.335,y*.077,.04),s=(1,.5,1))]
    return o
put('poisson',fish('#4d6b7c','#d9dedb','#9b5b48',5,.4),center=True,s=1.05,M=T(r=(0,-.35,0))); put('poisson_l',fish('#54707f','#dcdfda','#9b5b48',2,1),M=T(r=(1.5,0,0))); put('rouget_l',fish('#b8452f','#e9a68c','#8c2f22',2,1),M=T(r=(1.5,0,0)),s=.75)
cr=[]; 
for i in range(7): a=i*.42; cr.append(blob(lambda p,n:mixc(hx('#d9643c'),hx('#f0b390'),.5+fb(p,20,2)),lambda v,i=i:v*(.055-.004*i),2,(math.cos(a)*.11,0,math.sin(a)*.11),s=(.75,.85,1)))
cr.append(lathe([(0,0),(.035,.02),(.002,.1)],'#c9502c',6,(-.09,0,.04),(0,-.8,0),s=(1,.3,1))); put('crevette_l',cr,M=T(r=(1.57,0,0)))
# fromage
hol=[(.05,-.05,.14,.05),(.2,-.02,.14,.035),(-.05,.03,.14,.03),(.1,.09,.14,.045),(.25,.1,.14,.03)]
def wedge():
    bm=bmesh.new(); n=14; bo=[(-.28,0)]+[(-.28+.62*math.cos(a),.62*math.sin(a)) for a in np.linspace(-.42,.42,n)]; lo=[bm.verts.new((x,y,-.14)) for x,y in bo]; hi=[bm.verts.new((x,y,.14)) for x,y in bo]; bm.faces.new(lo[::-1]); bm.faces.new(hi)
    for i in range(len(bo)): j=(i+1)%len(bo); bm.faces.new([lo[i],lo[j],hi[j],hi[i]])
    o=obj(bm); m=o.modifiers.new('b','BEVEL'); m.width=.012; m.segments=2; m.limit_method='ANGLE'; m.harden_normals=True
    for i,(x,y,z,r) in enumerate(hol+[(-.05,-.13,.0,.05),(.1,-.2,-.03,.04),(-.05,.12,.03,.045),(.12,.2,-.04,.05),(.0,-.11,-.08,.03)]):
        bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=2,radius=r); h=obj(bm); h.location=(x,y,z); k=o.modifiers.new('h%d'%i,'BOOLEAN'); k.operation='DIFFERENCE'; k.object=h; k.solver='EXACT'
    bpy.context.view_layer.update(); me=ev(o); [bpy.data.objects.remove(q) for q in list(bpy.data.objects)]; me.set_sharp_from_angle(angle=.6); a,b=hx('#e9b445'),hx('#a8641f'); return frommesh(me,lambda p,n:mixc(a*(.93+.1*fb(p,9,3)),b,ss(.315,.33,math.hypot(p[0]+.28,p[1])-.29) if math.hypot(p[0]+.28,p[1])>.6 else 0))
put('fromage',[wedge()],center=True,s=1.1)
put('meule_l',[lathe([(0,-.12),(.36,-.12),(.39,-.09),(.4,0),(.39,.09),(.36,.12),(0,.12)],lambda p,n:mixc(hx('#c98f3a'),hx('#8f5a20'),min(1,max(0,.5+fb(p,7,4)))),24)]); put('camembert_l',[lathe([(0,0),(.17,0),(.18,.02),(.18,.07),(.17,.085),(0,.085)],lambda p,n:mixc(hx('#efe4cb'),hx('#d2b98a'),max(0,fb(p,12,3))),18)])
put('oeufs',[box(.86,.5,.1,lambda p,n:hx('#8f9a90')*(.9+.2*fb(p,30,2)),(0,0,-.09),b=.035,seg=3,taper=.96)]+[lathe([(.02,-.05),(.075,-.02),(.105,.045),(.1,.05),(.07,-.01),(0,-.03)],'#87938a',12,(x,y,-.04)) for x in(-.27,-.09,.09,.27) for y in(-.12,.12)]+[blob((lambda k:lambda p,n:mixc(hx('#d9a47c' if k%3 else '#efdcc4'),hx('#b97f58'),max(0,fb(p,40,2))*.5))(i),lambda v:Vector((v.x*.078,v.y*.078,v.z*(.105 if v.z>0 else .088))),3,(x,y,.02)) for i,(x,y) in enumerate([(x,y) for x in(-.27,-.09,.09,.27) for y in(-.12,.12)])],center=True)
# ═════ EMBALLAGES
put('lait',[box(.34,.34,.5,'#ffffff',(0,0,.25),b=.012,uv=uvbox(1,.34,.34,.5)),(lambda bm:frommesh(ev(obj(bm,False)),'#f4eedf'))((lambda bm:(lambda v:[bm.faces.new([v[i] for i in f]) for f in((0,1,5,4),(2,3,4,5),(1,2,5),(3,0,4))])([bm.verts.new(q) for q in((-.17,-.17,.5),(.17,-.17,.5),(.17,.17,.5),(-.17,.17,.5),(-.17,0,.68),(.17,0,.68))]) and bm)(bmesh.new())),box(.34,.02,.09,'#f4eedf',(0,0,.7),b=.005,seg=1),lathe([(0,0),(.05,0),(.05,.04),(0,.04)],'#b8412a',14,(0,-.09,.585),(.8,0,0))],center=True)
put('cereales',[box(.5,.17,.72,'#ffffff',(0,0,.36),b=.01,uv=uvbox(2,.5,.17,.72))],center=True)
pz=[box(.76,.76,.075,'#ffffff',(0,0,0),b=.01,uv=lambda p,n:cell(3)(.5+p[0]/.76,.5+p[1]/.76) if n[2]>.7 else cell(3,0,.1,0,.05)(.5,.5))]; put('pizza',pz,center=True,M=T(r=(.8,0,0)))
canp=[(0,0),(.095,0),(.115,.025),(.115,.31),(.098,.345),(.092,.345),(.088,.335),(0,.335)]
canuv=lambda i,z0=.02,z1=.32:(lambda f:lambda p,n: f(p,n) if z0<=p[2]<=z1 and abs(n[2])<.6 else W0)(uvcyl(i,z0,z1))
cc=lambda p,n: hx('#ffffff') if .02<=p[2]<=.32 and abs(n[2])<.6 else hx('#b9bdbf')
put('soda',[lathe(canp,cc,20,(x,y,0),uv=canuv(4)) for x in(-.125,.125) for y in(-.125,.125)]+[tube([(x*.245,y*.245,.31) for x,y in((-1,-1),(1,-1),(1,1),(-1,1))],.02,'#f1ead9',6,cyc=True,res=5)],center=True,s=1.05)
jarp=[(0,0),(.17,0),(.19,.03),(.19,.27),(.16,.32),(.16,.335)]; put('confiture',[lathe(jarp,lambda p,n:hx('#ffffff') if .05<=p[2]<=.25 else hx('#8f1026'),26,uv=canuv(5,.05,.25)),lathe([(0,.42),(.17,.42),(.18,.41),(.18,.34),(.165,.335)][::-1],lambda p,n:hx('#c8452f') if (int(math.floor(math.atan2(p[1],p[0])*3.2+20))+int(p[2]*30))%2 else hx('#f6ead0'),40)],center=True,s=1.1)
def jug():
    def pr(z): return .22 if z<.42 else .22-.12*ss(.42,.6,z)
    b=lathe([(0,0),(.19,0),(.21,.03),(.215,.2),(.21,.42),(.17,.52),(.09,.58),(.07,.6)],'#2f5b7c',28,s=(1.1,.66,1)); f=box(.3,.02,.3,'#ffffff',(-.02,-.137,.23),b=.004,seg=1,uv=lambda p,n:cell(6)(.5+(p[0]+.02)/.3,(p[2]-.08)/.3))
    return [b,f,tube([(.13,0,.53),(.25,0,.6),(.29,0,.42),(.215,0,.3)],[.03,.032,.03,.028],'#2f5b7c',10),lathe([(0,.56),(.085,.56),(.085,.7),(.07,.715),(0,.715)],'#e7a93a',22)]
put('lessive',jug(),center=True)
put('pq',[lathe([(.055,-.15),(.165,-.15),(.172,-.14),(.172,.14),(.165,.15),(.055,.15),(.05,.14),(.05,-.14),(.055,-.15)],lambda p,n:hx('#f7f3ea') if math.hypot(p[0],p[1])>.06 else hx('#b08a5e'),26,(x,0,z),(1.57,0,0)) for x in(-.18,.18) for z in(-.175,.175)]+[box(.74,.315,.22,'#ffffff',(0,0,0),b=.03,uv=lambda p,n:cell(9,0,1,.25,.85)(.5-p[0]/.74*(1 if n[1]>0 else -1),.5+p[2]/.22) if abs(n[1])>.7 else W0)],center=True)
put('rouleau',[lathe([(.055,-.15),(.18,-.15),(.19,-.14),(.19,.14),(.18,.15),(.055,.15),(.05,-.15)],lambda p,n:hx('#f4efe4') if math.hypot(p[0],p[1])>.06 else hx('#b08a5e'),20)],'pack')
put('glace',[lathe([(0,0),(.19,0),(.2,.015),(.25,.3),(0,.3)],'#ffffff',28,uv=uvcyl(7,0,.3)),lathe([(.262,.27),(.268,.3),(.262,.325),(.2,.33),(0,.33)],'#f6ead0',28)]+[blob(lambda p,n,c=c:hx(c)*(.9+.2*fb(p,18,3)),lambda v,k=k:v*.13*(1+.05*fb(v,4,3,k)),3,q) for k,(c,q) in enumerate((('#eec1bb',(-.1,-.05,.37)),('#5a3623',(.11,-.03,.37)),('#f3e2b0',(0,.1,.38))))],center=True)
# rayon : formes génériques, étiquette choisie par instance (uv dans la cellule 0..1, l'instance décale)
def gen(f): return lambda p,n:(lambda q:(q[0],q[1]))(f(p,n))
c0=lambda a,b:(.02+.96*min(1,max(0,a)),.02+.96*min(1,max(0,b)))
gb=lambda w,d,h:(lambda p,n:c0(.05,.01) if abs(n[2])>.7 else c0(.5+p[0]/w*(1 if n[1]<0 else -1),p[2]/h) if abs(n[1])>=abs(n[0]) else c0(.06+p[1]/d*.1,p[2]/h))
gc=lambda z0,z1,rep=2:(lambda p,n:c0(((math.atan2(p[1],p[0])+1.5708)/6.28318*rep+.5)%1,(p[2]-z0)/(z1-z0)))
no=(-1.,-1.)  # pas d'étiquette
def lab(z0,z1): f=gc(z0,z1); return lambda p,n:(f(p,n) if z0-1e-4<=p[2]<=z1+1e-4 and abs(n[2])<.6 else (2.,2.))
def P2(name,parts): # uv hors [0,1] -> blanc, marqué par v=1
    for x in parts:
        m=x[2][:,0]>1.5; x[2][m]=(.0,1.); 
    put(name,parts,'pack')
wh='#ffffff'; gl=lambda c,z0,z1:(lambda p,n:hx(wh) if z0-1e-4<=p[2]<=z1+1e-4 and abs(n[2])<.6 else hx(c))
P2('g_box',[box(.33,.2,.5,wh,(0,0,.25),b=.007,seg=1,uv=gb(.33,.2,.5))]); P2('g_boxl',[box(.42,.24,.3,wh,(0,0,.15),b=.007,seg=1,uv=gb(.42,.24,.3))])
P2('g_can',[lathe([(0,0),(.105,0),(.118,.012),(.118,.024),(.113,.03),(.113,.31),(.118,.316),(.118,.328),(.105,.34),(.1,.325),(0,.325)],lambda p,n:hx(wh) if .03<=p[2]<=.31 and abs(n[2])<.6 else hx('#c3c6c6'),16,uv=lab(.03,.31))])
P2('g_bot',[lathe([(0,0),(.09,0),(.1,.015),(.1,.09)],'#3c4a22',14,uv=lab(9,9.1)),lathe([(.1,.09),(.1,.27)],wh,14,uv=lab(.09,.27)),lathe([(.1,.27),(.092,.33),(.045,.41),(.036,.5),(.045,.505),(.045,.55),(0,.555)],lambda p,n:hx('#c9973a') if p[2]>.5 else hx('#3c4a22'),14,uv=lab(9,9.1))])
P2('g_jar',[lathe([(0,0),(.1,0),(.118,.03),(.118,.05)],'#a8552a',16,uv=lab(9,9.1)),lathe([(.118,.05),(.118,.2)],wh,16,uv=lab(.05,.2)),lathe([(.118,.2),(.1,.245),(.1,.25)],'#a8552a',16,uv=lab(9,9.1)),lathe([(.112,.25),(.114,.255),(.114,.305),(.105,.315),(0,.315)],'#e0d6c0',16,uv=lab(9,9.1))])
P2('g_bag',[pillow(.38,.46,.17,lambda p,n:c0(.5+p[0]/.38*(1 if p[1]<0 else -1),p[2]/.46),n=8)])
P2('g_tub',[lathe([(0,0),(.13,0),(.14,.01),(.17,.2)],wh,18,uv=lab(0,.2)),lathe([(.178,.19),(.182,.2),(.182,.225),(.17,.235),(0,.232)],'#f3ecdc',18,uv=lab(9,9.1))])
P2('g_spray',[lathe([(0,0),(.11,0),(.12,.02),(.12,.27)],wh,16,uv=lab(0,.27),s=(1,.7,1)),lathe([(.12,.27),(.1,.33),(.045,.38),(.04,.42)],'#e8dfca',16,uv=lab(9,9.1),s=(1,.7,1)),box(.07,.16,.08,'#c8452f',(0,-.03,.46),b=.02,uv=lambda p,n:(2.,2.)),box(.04,.03,.1,'#c8452f',(0,-.075,.4),(.4,0,0),b=.01,uv=lambda p,n:(2.,2.))])
# versions lointaines
P2('g_box_f',[box(.33,.2,.5,wh,(0,0,.25),b=.0005,seg=1,uv=gb(.33,.2,.5))]) if 0 else None
def bx12(w,d,h,f):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts: v.co=Vector((v.co.x*w,v.co.y*d,(v.co.z+.5)*h))
    return frommesh(ev(obj(bm,False)),wh,f)
P2('g_box_f',[bx12(.33,.2,.5,gb(.33,.2,.5))]); P2('g_boxl_f',[bx12(.42,.24,.3,gb(.42,.24,.3))]); P2('g_bag_f',[bx12(.34,.13,.44,gb(.34,.13,.44))])
P2('g_can_f',[lathe([(.113,0),(.113,.34),(0,.335)],wh,8,uv=lab(0,.34))]); P2('g_tub_f',[lathe([(.14,0),(.17,.2)],wh,8,uv=lab(0,.2)),lathe([(.18,.2),(.18,.23),(0,.23)],'#f3ecdc',8,uv=lab(9,9.1))])
P2('g_jar_f',[lathe([(.118,0),(.118,.2)],wh,8,uv=lab(0,.2)),lathe([(.112,.2),(.112,.31),(0,.31)],'#e0d6c0',8,uv=lab(9,9.1))]); P2('g_bot_f',[lathe([(.1,0),(.1,.27)],wh,7,uv=lab(0,.27)),lathe([(.1,.27),(.04,.4),(.04,.54),(0,.55)],'#3c4a22',7,uv=lab(9,9.1))]); P2('g_spray_f',[lathe([(.12,0),(.12,.27)],wh,8,uv=lab(0,.27),s=(1,.7,1)),lathe([(.12,.27),(.04,.38),(.04,.5),(0,.5)],'#e8dfca',7,uv=lab(9,9.1),s=(1,.7,1))])
put('conserve',[lathe([(0,-.21),(.155,-.21),(.17,-.195),(.17,-.18),(.163,-.17),(.163,.17),(.17,.18),(.17,.195),(.155,.21),(.15,.19),(0,.19)],lambda p,n:hx(wh) if abs(p[2])<=.1705 and abs(n[2])<.6 else hx('#c3c6c6'),20,uv=(lambda f:lambda p,n:f(p,n) if abs(p[2])<=.1705 and abs(n[2])<.6 else W0)(uvcyl(14,-.17,.17)))],'pack')
put('carton',[box(.95,.8,.8,lambda p,n:hx('#b58a58')*(.9+.14*fb(p,3,4))*(1-.25*ss(.03,.0,abs(p[1])) *(abs(n[2])>.7)),b=.008,seg=1),box(.955,.09,.805,'#d8bd8a',b=.004,seg=1)],'pack')
exec(open('build/vehicles.py').read())
