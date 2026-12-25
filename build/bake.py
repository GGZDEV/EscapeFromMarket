import sys; sys.argv.append('noexport'); exec(open('build/world.py').read().replace("__name__=='__main__'","False")); import base64
Q=float(__import__('os').environ.get('Q','1')); only=__import__('os').environ.get('ONLY','')
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.max_bounces=6; cy.diffuse_bounces=5; cy.glossy_bounces=2; cy.transmission_bounces=2; cy.caustics_reflective=cy.caustics_refractive=False; cy.use_denoising=False; cy.sample_clamp_indirect=8; sc.render.threads_mode='AUTO'
def mat(n,col,em=0,vc=False,mul=(1,1,1)):
    m=bpy.data.materials.new(n); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links; N.clear(); o=N.new('ShaderNodeOutputMaterial')
    if em: e=N.new('ShaderNodeEmission'); e.inputs[0].default_value=(*col,1); e.inputs[1].default_value=em; L.new(e.outputs[0],o.inputs[0]); return m
    b=N.new('ShaderNodeBsdfDiffuse'); L.new(b.outputs[0],o.inputs[0])
    if vc: a=N.new('ShaderNodeVertexColor'); a.layer_name='Col'; x=N.new('ShaderNodeVectorMath'); x.operation='MULTIPLY'; x.inputs[1].default_value=mul; L.new(a.outputs[0],x.inputs[0]); L.new(x.outputs[0],b.inputs[0])
    else: b.inputs[0].default_value=(*col,1)
    return m
def avg(n): return tuple(float(v) for v in (lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4).mean((0,1)))(np.asarray(Image.open(SITE+n+'.webp').convert('RGB'),float)/255))
FLAT=lambda c:tuple(float(v) for v in hx(c)); mats={}
def getm(m):
    if m not in mats:
        b=m[2:] if m[:2]=='F_' else m; mats[m]=mat(m,(1,1,1),0,True,avg(b) if b in TS or b=='mur' else (.35,.25,.2) if b in('poster','sign') else (1,1,1))
    return mats[m]
def mkmesh(n,P,I,C,m):
    me=bpy.data.meshes.new(n); P=np.stack([P[:,0],-P[:,2],P[:,1]],1); me.vertices.add(len(P)); me.vertices.foreach_set('co',P.reshape(-1)); nt=len(I); me.loops.add(nt*3); me.loops.foreach_set('vertex_index',I.reshape(-1)); me.polygons.add(nt); me.polygons.foreach_set('loop_start',np.arange(nt)*3); me.update()
    a=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.concatenate([C,np.ones((len(C),1))],1).reshape(-1)); me.materials.append(m); return me
def link(n,me): o=bpy.data.objects.new(n,me); sc.collection.objects.link(o); return o
for (m,a,b),(P,N,C,U,I,_) in ST.items():
    if m in('glass','glow','glowV'): continue
    link('S',mkmesh(m,np.concatenate(P),np.concatenate(I).reshape(-1,3),np.concatenate(C),getm(m)))
pk=np.asarray(Image.open(SITE+'pack.webp').convert('RGB').resize((8,8),Image.BOX),float)/255
vc=mat('vc',(1,1,1),0,True); AM={}
def dec(k):
    if k in AM: return AM[k]
    d=OUT[k]; P=np.frombuffer(base64.b64decode(d['p']),'<u2').reshape(-1,3)*d['sc']+np.array(d['lo']); I=np.frombuffer(base64.b64decode(d['i']),'<u4' if d['i32'] else '<u2').reshape(-1,3).astype(int); C=np.frombuffer(base64.b64decode(d['c']),'u1').reshape(-1,3)/255.; C=np.where(C<=.04045,C/12.92,((C+.055)/1.055)**2.4)
    if k[:2]=='g_': C=C*np.array([.33,.24,.14])
    if len(I)>700 and k not in('plante',): pass
    AM[k]=mkmesh(k,P,I,C,vc); return AM[k]
C3=np.array([[1,0,0],[0,0,-1],[0,1,0.]])
for k,v in INST.items():
    if k in('etiquette','ampoule','neon'): continue
    me=dec(k)
    for x,y,z,qx,qy,qz,qw,s,_,_ in v: o=link(k,me); o.location=(x,-z,y); o.rotation_mode='QUATERNION'; o.rotation_quaternion=(qw,qx,-qz,qy); o.scale=(s,)*3
# lumières
L=[]
def area(p,w,d,c,e,down=True,night=0.,rot=None):
    l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size=w; l.size_y=d; l.color=FLAT(c); o=link('L',l); o.location=(p[0],-p[2],p[1]); 
    if rot: o.rotation_euler=rot
    L.append((l,e,night))
for x,y,z in LT['tube']: area((x,y-.06,z),.5,4.4,'#eef0fb',95,night=.02)
for w,h,d,c,p,k,ng in EMI: 
    if w>5 and d>5: area((p[0],p[1]-.05,p[2]),w,d,'#f3f2fa',360,night=.16)
def em(w,h,d,c,p,e,ng):
    m=mat('e',FLAT(c),e); bpy.ops.mesh.primitive_cube_add(size=1,location=(p[0],-p[2],p[1])); o=bpy.context.object; o.scale=(w,d,h); o.data.materials.append(m); L.append((m,e,ng))
for w,h,d,c,p,k,ng in EMI:
    if not (w>5 and d>5): em(w,h,d,c,p,k,ng*1.8)
for x,y,z,c in LT['pend']:
    l=bpy.data.lights.new('p','SPOT'); l.spot_size=2.0; l.spot_blend=.8; l.shadow_soft_size=.2; l.color=FLAT(c); o=link('P',l); o.location=(x,-z,y-.05); L.append((l,330,1.1))
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; bg=wd.node_tree.nodes['Background']; bg.inputs[0].default_value=(.55,.28,.2,1); L.append((bg,.55,.35))
def setl(n):
    for l,e,g in L:
        v=e*(g if n else 1)
        if isinstance(l,bpy.types.Material): [x for x in l.node_tree.nodes if x.type=='EMISSION'][0].inputs[1].default_value=v
        elif isinstance(l,bpy.types.Light): l.energy=v; 
        else: l.inputs[1].default_value=v
def bake(ob,w,h,spp):
    im=bpy.data.images.new('b',w,h,float_buffer=True); m=ob.data.materials[0]; nd=m.node_tree.nodes.new('ShaderNodeTexImage'); nd.image=im; m.node_tree.nodes.active=nd; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active=ob; cy.samples=max(1,int(spp*Q)); sc.render.bake.margin=0; sc.render.bake.use_pass_direct=True; sc.render.bake.use_pass_indirect=True; sc.render.bake.use_pass_color=False; t=time.time(); bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},use_clear=True); a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); m.node_tree.nodes.remove(nd); print('cuisson',w,h,round(time.time()-t),'s',flush=True); return a.reshape(h,w,4)[...,:3]
white=mat('white',(.8,.8,.8))
# sondes : 6 facettes par point
CE=2.0; NX,NZ,NY=int(2*W/CE),int(2*D/CE),6; CY=1.4; OY=.28; IW,IH=6*NX,NY*NZ
def probes():
    V=[];F=[];UV=[]; ax=[(1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1)]; e=.004
    for f,n in enumerate(ax):
        n=np.array(n,float); u=np.array([0,1,0.]) if abs(n[1])<.5 else np.array([1,0,0.]); v=np.cross(n,u)
        for j in range(NY):
            for k in range(NZ):
                for i in range(NX):
                    p=np.array([-W+CE*(i+.5),OY+CY*j,-D+CE*(k+.5)])+n*.02; b=len(V); V+=[p-u*e-v*e,p+u*e-v*e,p+u*e+v*e,p-u*e+v*e]; F.append((b,b+1,b+2,b+3)); x=(f*NX+i)/IW; y=(j*NZ+k)/IH; UV+=[(x,y),(x+1/IW,y),(x+1/IW,y+1/IH),(x,y+1/IH)]
    V=np.array(V); V=np.stack([V[:,0],-V[:,2],V[:,1]],1); me=bpy.data.meshes.new('pr'); me.from_pydata(V.tolist(),[],F); 
    # normale : vérifie l'orientation
    n0=me.polygons[0].normal; 
    if n0.x<0: me.flip_normals()
    uvl=me.uv_layers.new(); lv=np.empty(len(me.loops),int); me.loops.foreach_get('vertex_index',lv); uvl.data.foreach_set('uv',np.array(UV)[lv].reshape(-1)); me.materials.append(white); o=link('probes',me); o.visible_diffuse=o.visible_shadow=o.visible_glossy=o.visible_camera=False; return o
IN=np.zeros((NY,NZ,NX),bool)
for j in range(NY):
    y=OY+CY*j
    for x0,x1,z0,z1,h in SOL:
        if y<h+.05: i0,i1=int(np.ceil((x0+W-.25)/CE-.5)),int(np.floor((x1+W+.25)/CE-.5)); k0,k1=int(np.ceil((z0+D-.25)/CE-.5)),int(np.floor((z1+D+.25)/CE-.5)); IN[j,max(k0,0):k1+1,max(i0,0):i1+1]=True
def fill(a):
    a=a.reshape(NY,NZ,6,NX,3).transpose(2,0,1,3,4).copy()
    for f in range(6):
        for j in range(NY):
            b=a[f,j]; w=(~IN[j]).astype(np.float32); b=b*w[...,None]; 
            for _ in range(6):
                if w.min()>0: break
                B2=np.zeros_like(b); W2=np.zeros_like(w)
                for dz in(-1,0,1):
                    for dx in(-1,0,1): 
                        s=np.pad(w,1)[1+dz:1+dz+NZ,1+dx:1+dx+NX]; t=np.pad(b,((1,1),(1,1),(0,0)))[1+dz:1+dz+NZ,1+dx:1+dx+NX]; W2+=s; B2+=t
                m=(w==0)&(W2>0); b[m]=B2[m]/W2[m][:,None]; w[m]=1
            # léger lissage du bruit
            a[f,j]=b
    return a.transpose(1,2,0,3,4).reshape(IH,IW,3)
R=10.
def enc(a,f): Image.fromarray((np.clip(np.sqrt(np.clip(a/R,0,1)),0,1)*255+.5).astype('u1')).save(SITE+f,**({'lossless':True} if 'gi' in f else {'quality':90}))
import cv2
if only in('','p'):
    po=probes()
    for n,f in((0,'giD.webp'),(1,'giN.webp')): setl(n); a=fill(bake(po,IW,IH,85)); print(f,'moy',a.mean((0,1)),'max',np.percentile(a,99.5)); np.save('/tmp/'+f+'.npy',a); enc(a,f)
    bpy.data.objects.remove(po)
if only in('','f'):
    me=bpy.data.meshes.new('fl'); me.from_pydata([(-W,-D,.004),(W,-D,.004),(W,D,.004),(-W,D,.004)],[],[(0,1,2,3)]); u=me.uv_layers.new(); [setattr(u.data[i],'uv',q) for i,q in enumerate(((0,0),(1,0),(1,1),(0,1)))]; me.materials.append(white); fo=link('fl',me); 
    for o in sc.collection.objects:
        if o.type=='MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name.startswith('F_'): o.hide_render=True
    white.node_tree.nodes['Diffuse BSDF'].inputs[0].default_value=(.42,.36,.28,1)
    for n,f in((0,'lmD.webp'),(1,'lmN.webp')):
        setl(n); a=bake(fo,1680,1176,17)[::-1].copy(); np.save('/tmp/'+f+'.npy',a); a=np.clip(a,0,30); a=np.exp(cv2.bilateralFilter(cv2.medianBlur(np.log(a+.02).astype(np.float32),3),9,.4,4)) -.02; enc(cv2.GaussianBlur(a,(0,0),.7),f); print(f,a.mean((0,1)),np.percentile(a,99.5))
if only in('','e'):
    for o in sc.collection.objects:
        if o.type=='MESH': o.hide_render=False if o.name!='fl' else True
    # sols un peu brillants pour l'environnement ; panorama depuis l'allée
    cm=bpy.data.cameras.new('c'); cm.type='PANO'; 
    try: cm.panorama_type='EQUIRECTANGULAR'
    except Exception: cm.cycles.panorama_type='EQUIRECTANGULAR'
    co=link('cam',cm); co.location=(0,4,1.6); co.rotation_euler=(1.5708,0,0); sc.camera=co; setl(0); sc.render.resolution_x=768; sc.render.resolution_y=384; sc.render.resolution_percentage=100; cy.samples=int(90*Q); 
    for l,e,g in L:
        if isinstance(l,bpy.types.Light) and l.type=='AREA': pass
    m=mat('tubeE',FLAT('#fff0da'),22); 
    pm=bpy.data.meshes.new('pl'); pm.from_pydata([(-.5,-.5,0),(.5,-.5,0),(.5,.5,0),(-.5,.5,0)],[],[(0,1,2,3)]); pm.materials.append(m)
    def pln(p,s): o=link('T',pm); o.location=p; o.scale=s; o.visible_diffuse=False
    for x,y,z in LT['tube']: pln((x,-z,y-.09),(.5,4.4,1))
    for w,h,d,c,p,k,ng in EMI:
        if w>5 and d>5: pln((p[0],-p[2],p[1]-.08),(w,d,1))
    sc.render.image_settings.file_format='OPEN_EXR'; sc.render.filepath='/tmp/env.exr'; t=time.time(); bpy.ops.render.render(write_still=True); print('pano',round(time.time()-t),'s'); im=bpy.data.images.load('/tmp/env.exr'); a=np.array(im.pixels[:],np.float32).reshape(384,768,4)[::-1,:,:3]; a=cv2.medianBlur(np.ascontiguousarray(a),3); Image.fromarray((np.clip(np.sqrt(np.clip(a/24.,0,1)),0,1)*255).astype('u1')).save(SITE+'env.webp',quality=92); print('env',a.mean())
