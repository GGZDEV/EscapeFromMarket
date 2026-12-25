import base64, json, numpy as np
def b64(a): return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
def weld(P,N,U,*ex):
    """sommets uniques (pos,normale,uv,extras) -> attributs + index"""
    K=np.concatenate([np.round(P*2e4),np.round(N*120),np.round(U*4096)]+[np.round(e*200) for e in ex],1).astype(np.int64)
    _,i,inv=np.unique(K,axis=0,return_index=True,return_inverse=True); return [x[i] for x in (P,N,U)+ex],inv.reshape(-1).astype(np.uint32)
def packmesh(P,N,U,idx,**ex):
    lo=P.min(0); hi=P.max(0); sc=(hi-lo).max()/65535
    d={'n':len(P),'lo':[float(x) for x in lo],'sc':float(sc),'p':b64(np.round((P-lo)/sc).astype('<u2')),'nm':b64(np.clip(np.round(N*127),-127,127).astype('i1')),'uv':b64(np.clip(np.round(U*65535),0,65535).astype('<u2')),'i':b64(idx.astype('<u2' if len(P)<65536 else '<u4')),'i32':bool(len(P)>=65536)}
    for k,(v,t) in ex.items(): d[k]=b64(v.astype(t))
    return d
Z=lambda v: np.stack([v[:,0],v[:,2],-v[:,1]],1) # Blender -> three
def corners(me):
    me.calc_loop_triangles(); T=me.loop_triangles; nt=len(T); L=np.empty(nt*3,int); T.foreach_get('loops',L); V=np.empty(nt*3,int); T.foreach_get('vertices',V); M=np.empty(nt,int); T.foreach_get('material_index',M)
    co=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); cn=np.empty(len(me.loops)*3); me.corner_normals.foreach_get('vector',cn); cn=cn.reshape(-1,3)
    uv=np.zeros((len(me.loops),2)); 
    if me.uv_layers.active: a=np.empty(len(me.loops)*2); me.uv_layers.active.data.foreach_get('uv',a); uv=a.reshape(-1,2)
    return co[V],cn[L],uv[L],V,L,np.repeat(M,3)
