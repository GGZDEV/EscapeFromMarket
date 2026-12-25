exec(open('build/textures.py').read().split('# ───────── Emballages')[0].split("wood('wood'")[0])
W,D=120,84
# mur : grande vague peinte (40 m par répétition)
im=Image.new('RGB',(4096,900),'#dccdb0'); d=ImageDraw.Draw(im)
for i,c in enumerate(['#24483f','#d8a23a','#c8452f','#7a2f25']): 
    y=lambda x:250+i*58+math.sin(x/4096*6.2832)*92; d.polygon([(x,y(x)-29) for x in range(0,4097,16)]+[(x,y(x)+29.5) for x in range(4096,-1,-16)],fill=c)
d.rectangle([0,700,4096,900],fill='#a9875d'); d.rectangle([0,694,4096,712],fill='#5f3a22'); d.rectangle([0,868,4096,900],fill='#3a2a20')
for x in range(0,4096,128): d.line([x,712,x,868],fill='#8d6d47',width=5)
a=np.asarray(im,np.float32)/255; g=cv2.resize(noise(1024,6,6,6,.6,33),(4096,900)); a=a*(.9+.14*g)[...,None]; Image.fromarray((np.clip(a,0,1)*255).astype('u1')).resize((2048,450),Image.LANCZOS).save(O+'mur.webp',quality=88)
# ciel de fin de journée, ville floue et réverbères
h,w=512,2048; y=np.linspace(0,1,h)[:,None]; st=[(0,'#101a30'),(.35,'#3b3355'),(.56,'#a8564c'),(.68,'#f0a052'),(.715,'#ffd08a'),(.72,'#1c1a22'),(1,'#15141a')]
sky=np.stack([np.interp(y[:,0],[s[0] for s in st],[hx(s[1])[k] for s in st]) for k in range(3)],1)[:,None].repeat(w,1).astype(np.float32); cl=cv2.resize(noise(1024,3,14,6,.55,7),(w,h)); sky+=((cl-.5)*.22*(y<.7))[...,None]*np.array([1.2,.8,.7])
im=Image.fromarray((np.clip(sky,0,1)*255).astype('u1')); d=ImageDraw.Draw(im); r=random.Random(3); x=0
while x<w: b=r.randint(18,60); q=r.randint(10,80); d.rectangle([x,int(h*.715)-q,x+b,int(h*.73)],fill=(24+r.randint(0,10),21,32)); [d.rectangle([x+3+i*7,int(h*.715)-q+5+j*9,x+6+i*7,int(h*.715)-q+9+j*9],fill=(255,205,130)) for i in range(b//7-1) for j in range(max(0,q//9-1)) if r.random()<.35]; x+=b
im=im.filter(__import__('PIL.ImageFilter',fromlist=['x']).GaussianBlur(1.6)); g=np.zeros((h,w,3),np.float32)
for i in range(70): x,yy,q=r.randint(0,w),int(h*.75+r.random()**2*h*.18),r.randint(4,13); cv2.circle(g,(x,yy),q,[(1,.72,.36),(1,.9,.7),(1,.3,.2),(.6,.8,1)][r.choice([0,0,0,1,1,2,3])],-1,cv2.LINE_AA)
a=np.asarray(im,np.float32)/255+cv2.GaussianBlur(g,(0,0),1.2)*.55+cv2.GaussianBlur(g,(0,0),14)*.6; Image.fromarray((np.clip(a,0,1)*255).astype('u1')).save(O+'ciel.webp',quality=86)
# décor peint au sol (alpha) : 2048 x 1463
S=4096/(2*W); im=Image.new('RGBA',(4096,int(2*D*S)),(0,0,0,0)); d=ImageDraw.Draw(im); X=lambda x:(x+W)*S; Zz=lambda z:(z+D)*S
def rr(x0,x1,z0,z1,rad,c,wd): d.rounded_rectangle([X(x0),Zz(z0),X(x1),Zz(z1)],rad*S,outline=c,width=int(wd*S))
for c,o in(('#c8452f',0),('#e0a02e',.9),('#2f5d56',1.8)): rr(-79+o,79-o,-72+o,66-o,11-o,c,.62)
for s in(-1,1):
    for c,o in(('#2f5d56',0),('#e0a02e',.5)): x=s*(11.6-o); d.rectangle([X(x-.16),Zz(-59),X(x+.16),Zz(46)],fill=c)
    for z in range(-60,60,7): d.rectangle([X(s*60.9-.09),Zz(z),X(s*60.9+.09),Zz(z+3.2)],fill='#efe0c2')
    for z in range(-58,46,7): d.rectangle([X(s*4.2-.09),Zz(z),X(s*4.2+.09),Zz(z+3.2)],fill='#efe0c2')
for z in(-50,-34,-4,4,32,48):
    for q,c in((3.2,'#2f5d56'),(2.5,'#efe0c2'),(1.8,'#c8452f'),(1.0,'#e0a02e')): d.polygon([(X(0),Zz(z-q)),(X(q),Zz(z)),(X(0),Zz(z+q)),(X(-q),Zz(z))],fill=c)
for x,z,h in[(0,-16,0),(0,16,3.14159),(-65,-34,0),(65,22,3.14159),(-65,22,3.14159),(65,-34,0),(-50,62,1.5708),(50,62,-1.5708),(-48,-68,1.5708),(48,-68,-1.5708)]:
    s_,c_=math.sin(h),math.cos(h)
    for k in range(4):
        b=-3.6-k*1.5; pts=[(-1.7,b),(0,b+1.1),(1.7,b),(1.7,b+.6),(0,b+1.7),(-1.7,b+.6)]; d.polygon([(X(x+p*c_+q*s_),Zz(z-p*s_+q*c_)) for p,q in pts],fill='#c8452f')
for x in range(-48,49,24):
    for k in range(5): z=65.5+k*1.6; d.polygon([(X(x-1.2),Zz(z)),(X(x),Zz(z+.9)),(X(x+1.2),Zz(z)),(X(x+1.2),Zz(z+.6)),(X(x),Zz(z+1.5)),(X(x-1.2),Zz(z+.6))],fill='#2f7a55')
a=np.asarray(im).astype(np.float32); g=cv2.resize(noise(1024,30,22,5,.65,91),(a.shape[1],a.shape[0])); a[...,3]*=np.clip(.97-np.clip(g-.55,0,1)*2.2,.3,1); Image.fromarray(a.astype('u1')).resize((3072,int(3072*D/W)),Image.LANCZOS).save(O+'sol.webp',quality=86)
# enseignes : 16 caissons 1024x200 dans un atlas 2048x1600
SG=[('Boucherie','#8f2a22'),('Crèmerie','#b97a22'),('Poissonnerie','#2b5f7d'),('Primeur','#4d7a3a'),('Boulangerie','#a3622b'),('Surgelés','#2f7d94'),('Maison','#7b4a66'),('Caisses','#c8452f'),('Céréales','#2f5d56'),('Boissons','#2f5d56'),('Conserves','#2f5d56'),('Confitures','#2f5d56'),('Café, thé','#2f5d56'),('Biscuits','#2f5d56'),('Hyper Chouette','#c8452f'),('Sortie','#1f7a4c')]
im=Image.new('RGB',(2048,1600)); d=ImageDraw.Draw(im)
for i,(t,c) in enumerate(SG):
    x,y0=(i%2)*1024,(i//2)*200; d.rectangle([x,y0,x+1024,y0+200],fill=c); d.rounded_rectangle([x+18,y0+18,x+1006,y0+182],30,outline='#f3e6cb',width=6); f=font('caprasimo',122); b=d.textbbox((0,0),t,font=f); d.text((x+512-(b[0]+b[2])/2,y0+100-(b[1]+b[3])/2),t,font=f,fill='#fbf1dc')
im.save(O+'signes.webp',quality=88)
