import numpy as np, cv2, os, math, random
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont
O='site/a/'; F='/tmp/fonts/'; os.makedirs(F,exist_ok=True); NM='node_modules/@fontsource/'
for n,w in [('caprasimo',400),('shrikhand',400),('bowlby-one',400),('pacifico',400),('righteous',400),('alfa-slab-one',400),('lobster',400),('chango',400),('titan-one',400),('dm-sans',700),('dm-sans',500)]:
    p=f'{F}{n}{w if n=="dm-sans" else ""}.ttf'
    if not os.path.exists(p): f=TTFont(f'{NM}{n}/files/{n}-latin-{w}-normal.woff2'); f.flavor=None; f.save(p)
def font(n,s): return ImageFont.truetype(f'{F}{n}.ttf',int(s))
rng=np.random.default_rng(4); random.seed(4)
hx=lambda c: np.array([int(c[i:i+2],16) for i in(1,3,5)],np.float32)/255
def noise(n,fx,fy=None,oct=5,gain=.5,seed=0):
    """bruit fractal raccordable"""
    fy=fy or fx; r=np.random.default_rng(seed); o=np.zeros((n,n),np.float32); a=1;t=0
    for k in range(oct):
        g=r.random((fy,fx),np.float32); g=np.pad(g,2,mode='wrap'); sx=n/fx; sy=n/fy
        mx,my=np.meshgrid((np.arange(n)+.5)/sx+1.5,(np.arange(n)+.5)/sy+1.5); o+=a*cv2.remap(g,mx.astype(np.float32),my.astype(np.float32),cv2.INTER_CUBIC); t+=a; a*=gain; fx*=2; fy*=2
        if max(fx,fy)>n//2: break
    o/=t; return (o-o.min())/(o.max()-o.min())
def nrm(h,k):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k; n=np.stack([-dx,dy,np.ones_like(h)],2); return n/np.linalg.norm(n,axis=2,keepdims=True)
def save(name,alb,h,k,rough):
    """couleur + (normale xy, rugosité b) ; tout en 1024 raccordable"""
    n=nrm(h.astype(np.float32),k); a=np.clip(alb,0,1); Image.fromarray((a*255).astype('u1')).save(O+name+'.webp',quality=86,method=5)
    b=np.stack([n[...,0]*.5+.5,n[...,1]*.5+.5,np.clip(rough,0,1)],2); Image.fromarray((np.clip(b,0,1)*255).astype('u1')).save(O+name+'_n.webp',quality=88,method=5)
N=1024; Y,X=np.mgrid[0:N,0:N].astype(np.float32)/N; mix=lambda a,b,t:a*(1-t[...,None])+b*t[...,None]
def wood(name,A,B,C,planks,gap=True,seed=1):
    alb=np.zeros((N,N,3),np.float32); h=np.zeros((N,N),np.float32); rg=np.zeros((N,N),np.float32); w=N//planks
    fib=noise(N,256,4,4,.6,seed); ring=noise(N,24,2,4,.55,seed+1)
    for i in range(planks):
        s=slice(i*w,(i+1)*w); sh=int(rng.integers(N)); r=np.roll(ring,sh,0)[:,s]; f=np.roll(fib,sh,0)[:,s]; q=(np.sin((r*7+np.linspace(0,1,w)[None]*2.2+i)*6.28)*.5+.5)**1.5; t=rng.random()*.35
        c=mix(hx(A),hx(B),np.clip(q*.55+f*.35+t-.1,0,1)); c=mix(c,hx(C),np.clip((f-.62)*2.6,0,.75)); alb[:,s]=c*(.86+rng.random()*.26); h[:,s]=f*.35+q*.1; rg[:,s]=.42+f*.28
        if gap: e=np.minimum(np.arange(w),w-1-np.arange(w))/3.; m=np.clip(e,0,1)[None]; alb[:,s]*=(.35+.65*m)[...,None]; h[:,s]=h[:,s]*m+(m-1)*1.2; j=int(rng.integers(N)); jj=np.clip(np.abs((np.arange(N)-j+N//2)%N-N//2)/3.,0,1); alb[:,s]*=(.35+.65*jj)[:,None,None]; h[:,s]+=(jj-1)[:,None]*1.2
    save(name,alb,h,2.2,rg)
wood('wood','#8a5a34','#5d371d','#371d0e',4,True,3); wood('woodl','#c9965c','#a87340','#7d4f27',5,True,9); wood('parquet','#b98652','#94622f','#5f3a1a',8,True,17)
# granito : éclats polygonaux dans un liant clair, dalles 2x2
r=np.random.default_rng(8); im=Image.new('RGB',(2048,2048),'#d6c8b0'); d=ImageDraw.Draw(im); pal=['#a98f70','#c2ad8d','#7d6a55','#efe5d2','#9b5f45','#5f5a50','#cfae78','#e2d4bb','#8c7b69','#b8a183']; hm=Image.new('L',(2048,2048),128); dh=ImageDraw.Draw(hm)
for i in range(15000):
    x,y=r.random(2)*2048; R=(1.5+r.random()**3*19); a=r.random()*6; k=int(r.integers(5,8)); pts=[(math.cos(a+j*6.283/k)*R*(.6+r.random()*.6),math.sin(a+j*6.283/k)*R*(.6+r.random()*.6)) for j in range(k)]; c=pal[int(r.integers(len(pal)))]; v=int(118+r.random()*20)
    for ox in(0,2048,-2048):
        for oy in(0,2048,-2048):
            if -30<x+ox<2078 and -30<y+oy<2078: q=[(x+ox+p,y+oy+s) for p,s in pts]; d.polygon(q,fill=c); dh.polygon(q,fill=v)
alb=np.asarray(im.resize((N,N),Image.LANCZOS),np.float32)/255; H=np.asarray(hm.resize((N,N),Image.LANCZOS),np.float32)/255; e=np.minimum.reduce([np.minimum(X*2%1,1-X*2%1),np.minimum(Y*2%1,1-Y*2%1)])*N/2; j=np.clip(e/2.2,0,1); s=noise(N,6,6,5,.6,5); tint=np.kron(np.array([[.98,1.03],[1.02,.96]]),np.ones((N//2,N//2)))
alb=(alb*.62+alb.mean((0,1))*.38)*(.92+.14*s)[...,None]*tint[...,None]*(.5+.5*j)[...,None]; save('granito',alb,H*.25+j*1.3+s*.25,1.4,.2+.3*s*s+.35*(1-j)+(H-.5)*.12)
def tiles(name,nx,ny,cols,rough=.12,g='#8f8678',brick=False,rad=5,var=.09,bump=1.):
    alb=np.zeros((N,N,3),np.float32); h=np.zeros((N,N),np.float32); w=N//nx; hh=N//ny; s=noise(N,8,8,5,.6,nx*7+ny); rg=np.full((N,N),.75,np.float32); alb[:]=hx(g)*1.; alb*=(.85+.3*s)[...,None]
    yy,xx=np.mgrid[0:hh,0:w]; ed=np.minimum.reduce([xx,yy,w-1-xx,hh-1-yy]).astype(np.float32); m=np.clip((ed-2.5)/3,0,1); pro=np.clip(ed/14,0,1)**.5
    for jx in range(ny):
        off=(w//2 if brick and jx%2 else 0)
        for i in range(nx):
            c=hx(cols[(i+jx)%len(cols)])*(1+rng.normal()*var); xs=(np.arange(i*w,(i+1)*w)+off)%N; ys=np.arange(jx*hh,(jx+1)*hh); ix=np.ix_(ys,xs); tl=rng.normal(size=2)*.25; alb[ix]=alb[ix]*(1-m[...,None])+(c*(.93+.12*s[ix][...,None]))*m[...,None]; h[ix]=pro*bump+(xx/w*tl[0]+yy/hh*tl[1])*m*.5; rg[ix]=rg[ix]*(1-m)+(rough+.22*s[ix]**2)*m
    save(name,alb,h+s*.12,3,rg)
tiles('metro',6,12,['#f4f1e8'],.09,'#9a9184',True); tiles('damier',8,8,['#f2ebdb','#6d6d6d'],.16,'#7a7064',False,var=.04); tiles('terra',6,6,['#b9693f','#c27a4c','#a95c36'],.4,'#8a7864',var=.08); tiles('dalle',4,4,['#eef2f2'],.14,'#8fa3a8',var=.03)
b=noise(N,40,40,4,.6,40); tiles('brique',5,14,['#9c4b32','#a95a3c','#8a3f2a','#b56848'],.8,'#b9ab98',True,var=.12,bump=1.6)
s1=noise(N,5,5,7,.62,51); s2=noise(N,90,90,3,.6,52); g=np.ones((N,N,3),np.float32)*(.86+.2*s1*.7+.04*s2)[...,None]; save('enduit',g,s2*.35+s1*.6,1.7,.72+.2*s1)
save('laque',np.ones((N,N,3),np.float32)*(.93+.09*s1)[...,None],s2*.12+s1*.2,1.,.3+.28*s1**1.5)
br=noise(N,3,512,3,.7,61); save('inox',np.ones((N,N,3),np.float32)*(.86+.14*br)[...,None],br*.12+s1*.15,1.2,.2+.22*br+.14*s1)
cv=(np.sin(X*6.283*96)*np.sin(Y*6.283*96)); save('toile',np.ones((N,N,3),np.float32)*(.84+.1*s1+.05*cv)[...,None],cv*.35+s1*1.5,1.5,.85+.1*s1)
# plafond : dalles acoustiques
p=np.zeros((N,N),np.float32); e4=np.minimum.reduce([np.minimum(X*2%1,1-X*2%1),np.minimum(Y*2%1,1-Y*2%1)])*N/2; m=np.clip((e4-7)/3,0,1); pit=(noise(N,170,170,2,.5,70)>.66)*m; save('plafond',(np.ones((N,N,3),np.float32)*hx('#d8d2c4'))*(.92+.1*s1-.35*pit)[...,None]*(.55+.45*m)[...,None],m*1.2-pit*.7,2,np.full((N,N),.93,np.float32))

# ───────── Emballages : 64 étiquettes de 256 px (dessinées en 512)
S=512; atlas=Image.new('RGB',(8*S,8*S),'white'); CR='#f6ead0'; INK='#2a1f18'
P=[('#b8412a',CR,'#e7a93a'),('#24483f',CR,'#e7a93a'),('#e2a032','#5a2f1b',CR),('#2f5b7c',CR,'#e36a3a'),(CR,'#b8412a','#24483f'),('#6b3350',CR,'#e9b48c'),('#77853d',CR,'#5a2f1b'),('#d9672c',CR,'#5a2f1b'),(CR,'#2f5b7c','#e2a032'),('#3f2a20','#e7a93a',CR)]
FT=['caprasimo','shrikhand','bowlby-one','pacifico','righteous','alfa-slab-one','lobster','chango','titan-one']
def text(d,xy,t,f,sz,fill,mw,stroke=None):
    while True:
        q=font(f,sz); b=d.textbbox((0,0),t,font=q)
        if b[2]-b[0]<=mw or sz<12: break
        sz*=.94
    d.text((xy[0]-(b[0]+b[2])/2,xy[1]-(b[1]+b[3])/2),t,font=q,fill=fill,**({'stroke_width':stroke[0],'stroke_fill':stroke[1]} if stroke else {}))
def fruit(d,x,y,r,k):
    c={'tomate':'#c5301e','orange':'#e2822a','pois':'#6f8f35','cerise':'#a3172f','mais':'#eebb3a','olive':'#5f6b2d','fraise':'#cf2f38','cafe':'#4a2c1c','ble':'#d9a441','poisson':'#6e93a6','lait':'#ffffff','savon':'#8fc6d4','choco':'#5b3320','citron':'#efcf45'}[k]
    if k=='ble':
        for a in(-.35,0,.35):
            for i in range(7): yy=y+r-i*r*.28; xx=x+math.sin(a)*(i*r*.28); [d.ellipse([xx+s*r*.13-r*.11,yy-r*.19,xx+s*r*.13+r*.11,yy+r*.12],fill=c,outline='#8c5f22',width=2) for s in(-1,1)]
        return
    if k=='poisson': d.ellipse([x-r*1.1,y-r*.5,x+r*.9,y+r*.5],fill=c); d.polygon([(x+r*.7,y),(x+r*1.4,y-r*.5),(x+r*1.4,y+r*.5)],fill=c); d.ellipse([x-r*.8,y-r*.2,x-r*.62,y-r*.02],fill=INK); return
    if k in('savon','lait'):
        for i in range(9): a=i*2.4; q=r*(.2+.05*(i%4)); xx=x+math.cos(a)*r*.6; yy=y+math.sin(a)*r*.5; d.ellipse([xx-q,yy-q,xx+q,yy+q],fill=c,outline='#ffffff' if k=='savon' else '#bcd2dd',width=4)
        return
    for ox,oy,s in((-.5,.18,.62),(.5,.2,.6),(0,-.28,.68)):
        X0,Y0,q=x+ox*r,y+oy*r,r*s; d.ellipse([X0-q,Y0-q,X0+q,Y0+q],fill=c,outline=INK,width=3); d.ellipse([X0-q*.55,Y0-q*.62,X0-q*.05,Y0-q*.2],fill=tuple(int(v*.6+255*.4) for v in (hx(c)*255)))
        if k in('tomate','fraise','orange','cerise'): d.line([X0,Y0-q*.8,X0+q*.2,Y0-q*1.35],fill='#3e6b2c',width=7)
def label(i,brand,name,pic,st,pal,ft,sub='',tall=False):
    a,b,c=pal; im=Image.new('RGB',(S,S),a); d=ImageDraw.Draw(im); cx=S/2
    if st==0: [d.polygon([(cx,300),(cx+700*math.cos(t),300+700*math.sin(t)),(cx+700*math.cos(t+.13),300+700*math.sin(t+.13))],fill=tuple(int(v) for v in (hx(a)*.8+hx(c)*.2)*255)) for t in np.arange(0,6.28,.262)]; d.ellipse([86,130,426,470],fill=b); fruit(d,cx,322,92,pic); d.rectangle([0,30,S,128],fill=c); text(d,(cx,79),brand,ft,86,a if a!=CR else b,470); text(d,(cx,192),name,'dm-sans700',34,a if a!=CR else INK,260)
    elif st==1:
        for k,cc in enumerate((b,c,b)): d.line([(x,330+k*34+math.sin(x/S*6.283)*42) for x in range(-20,S+20,8)],fill=cc,width=26)
        text(d,(cx,100),brand,ft,104,b,460); text(d,(cx,190),name,'dm-sans700',36,c if c!=a else b,420); fruit(d,cx,400,78,pic)
    elif st==2: d.rectangle([34,34,S-34,S-34],outline=b,width=8); d.rounded_rectangle([64,64,S-64,250],90,fill=b); text(d,(cx,142),brand,ft,84,a,350); text(d,(cx,212),name,'dm-sans700',30,a,330); fruit(d,cx,360,86,pic)
    elif st==3: d.rectangle([0,0,S,200],fill=b); d.rectangle([0,200,S,222],fill=c); text(d,(cx,102),brand,ft,110,a,460); fruit(d,cx,340,96,pic); text(d,(cx,468),name,'dm-sans700',38,b,460)
    elif st==4:
        for k,cc in enumerate((c,b,a)): q=250-k*46; d.pieslice([cx-q,S-q-40,cx+q,S+q-40],180,360,fill=cc)
        fruit(d,cx,420,70,pic); text(d,(cx,90),brand,ft,100,b,470); text(d,(cx,172),name,'dm-sans700',34,b,440)
    else:
        for k in range(0,S,64): d.rectangle([k,0,k+32,S],fill=tuple(int(v) for v in (hx(a)*.86+hx(b)*.14)*255))
        d.ellipse([40,96,S-40,416],fill=b,outline=c,width=12); text(d,(cx,190),brand,ft,84,a if a!=CR else INK,370); fruit(d,cx,318,58,pic); text(d,(cx,456),name,'dm-sans700',36,b,470)
    text(d,(cx,S-16),sub or 'POIDS NET 500 g','dm-sans500',18,b if st!=4 else CR,300)
    atlas.paste(im,((i%8)*S,(i//8)*S))
H=[('Vachalait','LAIT ENTIER','lait',1,3,'pacifico','1 LITRE'),('Croustor','CÉRÉALES AU MIEL','ble',0,2,'chango',''),('Bella Notte','PIZZA SURGELÉE','tomate',0,0,'lobster','4 FROMAGES'),('Pschitto','SODA','orange',5,7,'shrikhand','33 cl'),('Mémé Lucette','CONFITURE FRAISE','fraise',2,4,'pacifico',''),('Blanchor','LESSIVE','savon',0,3,'bowlby-one','3 LITRES'),('Polarine','GLACE VANILLE','lait',4,8,'caprasimo','1 LITRE'),('Cocorine','12 ŒUFS FRAIS','mais',3,4,'titan-one',''),('Doudoux','PAPIER TOILETTE','savon',1,5,'righteous','6 ROULEAUX'),('Le Fournil','BAGUETTE','ble',2,4,'lobster',''),('Montfleur','FROMAGE FERMIER','lait',5,2,'shrikhand','')]
for i,h in enumerate(H): label(i+1,h[0],h[1],h[2],h[3],P[h[4]],h[5],h[6])
G=[('Riviera','TOMATES PELÉES','tomate'),('Petit Vert','POIS EXTRA FINS','pois'),('Soleil','MAÏS DOUX','mais'),('Marinette','SARDINES','poisson'),('Olivado','OLIVES VERTES','olive'),('Tante Rose','CERISES','cerise'),('Agrumel','ORANGE AMÈRE','orange'),('Caféor','CAFÉ MOULU','cafe'),('Chocoline','CACAO','choco'),('Blé Noir','GALETTES','ble'),('Pastarella','SPAGHETTI','ble'),('Citronelle','LIMONADE','citron'),('Mousseline','PURÉE','ble'),('Fraîcheur','YAOURT','lait'),('Pim Pom','BONBONS','cerise'),('Le Matinal','BISCOTTES','ble'),('Bonne Soupe','VELOUTÉ','tomate'),('Azurel','EAU GAZEUSE','savon'),('Granola 74','MUESLI','ble'),('Moka Club','CAFÉ GRAINS','cafe'),('Frigolo','ESQUIMAUX','choco'),('Brillo','LIQUIDE VAISSELLE','citron'),('Pinède','NETTOYANT','savon'),('Ratatou','RATATOUILLE','tomate')]
for i in range(51): b=G[i%len(G)]; label(12+i,b[0],b[1],b[2],(i*5+i//6)%6,P[(i*3+i//8)%len(P)],FT[(i*4+i//7)%len(FT)])
atlas=atlas.resize((2048,2048),Image.LANCZOS); a=np.asarray(atlas).copy(); a[1:254,1:254]=255; Image.fromarray(a).save(O+'pack.webp',quality=88,method=5)
# affiches de tête de gondole 4x2
A=Image.new('RGB',(2048,1536),CR); 
PO=[('Prix','cassés','tomate',0),('Le bon','café','cafe',9),('Vive','l’orange','orange',7),('Extra','frais','poisson',3),('Tout','choco','choco',2),('Le plein','de vitamines','citron',6),('Propre !','net !','savon',1),('Du bon','blé','ble',4)]
for i,(t1,t2,k,p) in enumerate(PO):
    im=Image.new('RGB',(512,768),P[p][0]); d=ImageDraw.Draw(im); a_,b_,c_=P[p]
    for q,cc in zip((232,192,152,116),(c_,b_,a_,c_)): d.ellipse([256-q,478-q,256+q,478+q],fill=cc)
    fruit(d,256,484,92,k); text(d,(256,92),t1,'caprasimo',120,b_,450); text(d,(256,196),t2,'caprasimo',92,b_,460); d.rectangle([14,14,498,754],outline=b_,width=6); d.rounded_rectangle([120,672,392,738],30,fill=b_); text(d,(256,704),'HYPER CHOUETTE','dm-sans700',26,a_,240); A.paste(im,((i%4)*512,(i//4)*768))
A.save(O+'posters.webp',quality=86,method=5)
