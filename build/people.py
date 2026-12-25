import bpy,sys,glob,json,os,numpy as np; sys.path.insert(0,'build'); from lib import *; from PIL import Image
R='/tmp/rb/Assets/'; OUT='site/a/'
AV=[('Adults/Female_Adult_01','f'),('Adults/Female_Adult_04','f'),('Adults/Female_Adult_05','f'),('Adults/Female_Adult_09','f'),('Adults/Female_Adult_13','f'),('Adults/Male_Adult_02','m'),('Adults/Male_Adult_05','m'),('Adults/Male_Adult_06','m'),('Adults/Male_Adult_13','m'),('Adults/Male_Adult_14','m'),('Professions/Chef_Female_01','f'),('Professions/Business_Male_06','m'),('Professions/Gardener_Male_01','m'),('Professions/Delivery_Male_01','m'),('Professions/Security_Male_01','m'),('Professions/Security_Female_01','f')]
CL=[('walk','walk_neutral',30),('look','idle_look_around_01',12),('idle','idle_neutral_01',12),('hop','cheer_01',15),('work','work_table',12),('sit','sit_chair_idle_look_around',12),('angry','gestic_talk_angry_02',15),('push','walk_neutral',30),('pushi','idle_neutral_01',12),('run','run_',30),('reach','work_mid',12),('talk','gestic_talk_neutral_01',12),('list','documents_check',12),('phone','cell_phone_talk_01',12)]
CL0=CL; CLG=[('walk','walk_neutral',30),('push','walk_neutral',30),('pushi','idle_neutral_01',12),('run','run_',30),('look','idle_look_around_01',12),('idle','idle_neutral_01',12),('hop','cheer_01',15),('angry','gestic_talk_angry_02',15)]
KEEP=['Pelvis','Spine','Spine1','Spine2','Neck','Head']+[f'{s} {b}' for s in 'LR' for b in('Clavicle','UpperArm','Forearm','Hand','Thigh','Calf','Foot','Toe0')]
only=sys.argv[1:]; 
for ai,(av,g) in enumerate(AV):
    if only and str(ai) not in only: continue
    CL=CLG if ai>=14 else CL0
    bpy.ops.wm.read_factory_settings(use_empty=True); n=av.split('/')[1]; bpy.ops.import_scene.fbx(filepath=f'{R}Avatars/{av}/Export/{n}.fbx')
    ob=[o for o in bpy.data.objects if o.type=='MESH' and 'hipoly' in o.name][0]; ar=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
    names=[b.name for b in ar.data.bones]; pre=names[0].split(' ')[0]+' '
    def root(b):
        while b and b.name[len(pre):] not in KEEP: b=b.parent
        return KEEP.index(b.name[len(pre):]) if b else 0
    bmap={b.name:root(b) for b in ar.data.bones}
    for m in list(ob.modifiers):
        if m.type=='ARMATURE': m.show_viewport=False
    bpy.context.view_layer.objects.active=ob; d=ob.modifiers.new('d','DECIMATE'); d.ratio=min(1,3000/len(ob.data.polygons)); d.use_collapse_triangulate=True; d.delimit={'UV'} if hasattr(d,'delimit') else set()
    dg=bpy.context.evaluated_depsgraph_get(); ev=ob.evaluated_get(dg); me=bpy.data.meshes.new_from_object(ev,preserve_all_data_layers=True,depsgraph=dg)
    P,N,U,V,L,M=corners(me); W=np.array(ob.matrix_world); P=P@W[:3,:3].T+W[:3,3]; N=N@np.linalg.inv(W[:3,:3]); N/=np.linalg.norm(N,axis=1,keepdims=True)
    vg=[bmap.get(x.name,0) for x in ob.vertex_groups]; J=np.zeros((len(me.vertices),4)); Q=np.zeros((len(me.vertices),4))
    for v in me.vertices:
        w={}
        for e in v.groups: w[vg[e.group]]=w.get(vg[e.group],0)+e.weight
        for k,(b,x) in enumerate(sorted(w.items(),key=lambda t:-t[1])[:4]): J[v.index,k]=b; Q[v.index,k]=x
    Q/=np.maximum(Q.sum(1,keepdims=True),1e-6)
    cell=np.array([0 if 'body' in m.name.lower() else 1 if 'head' in m.name.lower() else 2 for m in ob.data.materials]); cm=cell[M]; U=np.stack([(np.mod(U[:,0],1.0000001)+cm)/3,np.mod(U[:,1],1.0000001)],1); U[:,0]=np.clip(U[:,0],cm/3+.001,(cm+1)/3-.001)
    ex,idx=weld(Z(P),Z(N),U,J[V],Q[V]); P2,N2,U2,J2,Q2=ex
    q=np.round(Q2*255); q[:,0]+=255-q.sum(1)
    # animations
    rest=np.array(ar.matrix_world); restb=np.stack([np.array(ar.data.bones[pre+k].matrix_local) for k in KEEP]); inv=np.stack([np.linalg.inv(rest@b) for b in restb]); C=np.array([[1,0,0,0],[0,0,1,0],[0,-1,0,0],[0,0,0,1.]]); Ci=np.linalg.inv(C)
    rows=[]; clips={}; sc=bpy.context.scene; ARM=None; fn=glob.glob(f'{R}Animations/*/{g}_trolley_idle*.max.fbx')[0]; old=set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=fn); an=[o for o in set(bpy.data.objects)-old if o.type=='ARMATURE'][0]; sc.frame_set(8); ARM=(np.array(an.matrix_world),{x:np.array(an.pose.bones[pre+x].matrix) for x in KEEP if pre+x in an.pose.bones}); [bpy.data.objects.remove(o) for o in set(bpy.data.objects)-old]
    for cn,f,fps in CL:
        fn=sorted(glob.glob(f'{R}Animations/*/{g}_{f}*.max.fbx'))[0]; old=set(bpy.data.objects); oa=set(bpy.data.actions); bpy.ops.import_scene.fbx(filepath=fn)
        an=[o for o in set(bpy.data.objects)-old if o.type=='ARMATURE'][0]; act=an.animation_data.action; a,b=act.frame_range; fr=[]; k=30/fps
        S=[]
        for t in np.arange(a,b,k):
            sc.frame_set(int(t),subframe=t%1); mw=np.array(an.matrix_world); prs=np.array(an.pose.bones[0].matrix); 
            # retarget : rotations de l'animation, longueurs du personnage
            S.append((mw,{x:np.array(an.pose.bones[pre+x].matrix) for x in KEEP if pre+x in an.pose.bones}))
        ab={x:np.array(an.data.bones[pre+x].matrix_local) for x in KEEP if pre+x in an.data.bones}
        def rot(m): u,_,v=np.linalg.svd(m[:3,:3]); return u@v
        par={x:(KEEP.index(ar.data.bones[pre+x].parent.name[len(pre):]) if ar.data.bones[pre+x].parent else -1) for x in KEEP}
        rw=[rest@b for b in restb]; fr=[]
        for mw,pm in S:
            Mx=[None]*len(KEEP)
            for bi,x in enumerate(KEEP):
                Rw=rot(mw@pm[x]) if x in pm else rot(rw[bi]); m=np.eye(4)
                if x in ab: m[:3,:3]=Rw@rot(rot(mw)@rot(ab[x]) if 0 else Rw).T@Rw
                m[:3,:3]=Rw@np.linalg.inv(rot(rw[bi]))
                if cn in('push','pushi') and x[2:] in('UpperArm','Forearm','Hand'):
                    sd=1 if rw[bi][0,3]>0 else -1; nx={'UpperArm':'Forearm','Forearm':'Hand'}.get(x[2:]); d0=rw[KEEP.index(x[:2]+nx)][:3,3]-rw[bi][:3,3] if nx else rw[bi][:3,3]-rw[KEEP.index(x[:2]+'Forearm')][:3,3]; d0/=np.linalg.norm(d0)
                    t={'UpperArm':(sd*.16,-.42,-.89),'Forearm':(sd*-.06,-.98,.16),'Hand':(sd*-.1,-.97,-.2)}[x[2:]]; t=np.array(t)/np.linalg.norm(t); v=np.cross(d0,t); c_=d0@t; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); m[:3,:3]=np.eye(3)+K+K@K/(1+c_)
                if par[x]<0: hp=(mw@pm[x])[:3,3]; m[:3,3]=hp-m[:3,:3]@rw[bi][:3,3]
                else: p=par[x]; j=rw[bi][:3,3]; m[:3,3]=Mx[p][:3,:3]@j+Mx[p][:3,3]-m[:3,:3]@j
                Mx[bi]=m
            fr.append(np.stack([C@m@Ci for m in Mx]))
        F=np.stack(fr); piv=rw[0][:3,3]; pc=C[:3,:3]@piv; pos=np.einsum('fij,j->fi',F[:,0,:3,:3],pc)+F[:,0,:3,3]
        if cn in('walk','push','run'):
            n_=len(F); 
            tr=np.linspace(0,1,n_)[:,None]*(pos[-1]-pos[0])+pos[0]; F[:,:,0,3]-=tr[:,None,0]; F[:,:,2,3]-=tr[:,None,2]; print('walk',n_,'dist',np.round(pos[-1]-pos[0],2)); clips['rv' if cn=='run' else 'v']=float(np.hypot(*(pos[-1]-pos[0])[[0,2]])/(n_/fps))
        else: F[:,:,0,3]-=pos[:,None,0].mean(); F[:,:,2,3]-=pos[:,None,2].mean()
        lim={'look':60,'idle':40,'hop':34,'work':44,'sit':44,'angry':45,'pushi':40,'reach':50,'talk':60,'list':50,'phone':50}.get(cn)
        if lim and len(F)>lim+8: 
            e=np.linspace(0,1,8)[:,None,None,None]; H=F[:lim].copy(); H[:8]=F[lim:lim+8]*(1-e)+F[:8]*e; F=H
        clips[cn]=[sum(len(r) for r in rows),len(F),fps]; rows.append(F)
        for o in set(bpy.data.objects)-old: bpy.data.objects.remove(o)
    A=np.concatenate(rows)[:,:,:3,:]; print(n,'v',len(P2),'t',len(idx)//3,'frames',A.shape,'feet y',round(P2[:,1].min(),2),'h',round(P2[:,1].max(),2),clips)
    json.dump({'mesh':packmesh(P2,N2,U2,idx,j=(J2,'u1'),w=(q,'u1')),'nb':len(KEEP),'frames':int(A.shape[0]),'bones':b64(A.reshape(A.shape[0],-1).astype('<f2')),'clips':clips},open(f'{OUT}p{ai}.json','w'))
    if __import__('os').environ.get('NOTEX'): continue
    T=f'{R}Avatars/{av}/Textures/'; S=640; al=Image.new('RGBA',(S*3,S),(0,0,0,0)); nm=Image.new('RGB',(S*3//2,S//2),(128,128,255))
    for c,k in enumerate(('body','head','opacity')):
        f=sorted(glob.glob(f'{T}*_{k}_color*.tga'))
        if f: im=Image.open(f[0]).convert('RGBA').resize((S,S),Image.LANCZOS); 
        else: continue
        if c<2: im.putalpha(255)
        al.paste(im,(c*S,0))
        f=sorted(glob.glob(f'{T}*_{k}_normal*.tga'))
        if f: nm.paste(Image.open(f[0]).convert('RGB').resize((S//2,S//2),Image.LANCZOS),(c*S//2,0))
    al.save(f'{OUT}p{ai}.webp',quality=84,method=6); nm.save(f'{OUT}p{ai}n.webp',quality=80,method=6)
