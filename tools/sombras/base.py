# bustos neutros: cabeca media (CC0, MakeHuman), roupa lisa sempre por cima do corpo, cabelo em mechas
import sys;sys.path.insert(0,__import__('os').path.dirname(__file__))
import bpy,numpy as np,math
from mathutils import Vector,noise
from mathutils.bvhtree import BVHTree
from corpo import *
P={'homem':dict(m={('male','young'):1},cab='curto'),'mulher':dict(m={('female','young'):1},cab='medio'),
'menino':dict(m={('male','child'):.8,('male','baby'):.2},cab='solto'),'menina':dict(m={('female','child'):.8,('female','baby'):.2},cab='chanel'),
'idoso':dict(m={('male','old'):.8,('male','young'):.2},cab='calvo',barba=1,claro=1),'idosa':dict(m={('female','old'):1},cab='coque',claro=1),
'guarda':dict(m={('male','young'):1},cab=None,elmo=1),'encapuzado':dict(m={('male','young'):.5,('female','young'):.5},cab=None,capuz=1)}
P.update(rapaz=dict(m={('male','young'):.62,('male','child'):.38},cab='curto'),moca=dict(m={('female','young'):.8,('female','child'):.2},cab='medio'));nome,saida=sys.argv[1:3];AM=int(sys.argv[3]) if len(sys.argv)>3 else 48;cfg=P[nome]
v,J=corpo(cfg['m'],{'mouth/mouth-angles-up':.55});oy=J['olho'][1];v=v-[0,oy,0];J={k:a-[0,oy,0] for k,a in J.items()}
v0=v.copy();_e=__import__('os').environ;_t,_i=[math.radians(float(x)) for x in _e.get('CABECA','44,0').split(',')];_n=J['pescoco'];_a=np.clip((v[:,1]+.40*np.clip(v[:,2]-_n[2],0,1.2)-(_n[1]-.10))/.50,0,1);_a=_a*_a*(3-2*_a)
_q=v-_n;_c,_s=np.cos(_i*_a),np.sin(_i*_a);_y=_q[:,1]*_c-_q[:,2]*_s;_z=_q[:,1]*_s+_q[:,2]*_c;_c,_s=np.cos(_t*_a),np.sin(_t*_a);_x=_q[:,0]*_c+_z*_s;_z=-_q[:,0]*_s+_z*_c;v=np.stack([_x,_y,_z],1)+_n
B=lambda p:(p[0],-p[2],p[1])            # y para cima -> z para cima
R=np.random.RandomState(sum(map(ord,nome)))
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;raiz=bpy.data.objects.new('raiz',None);S.collection.objects.link(raiz)
def mat(n,c,r=.7):
    m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(c,c,c,1);b.inputs['Roughness'].default_value=r;return m
PELE=mat('pele',.31,.62);ROUPA=mat('roupa',.19,.85);CAB=mat('cab',.62 if cfg.get('claro') else .06,.5);IRIS=mat('iris',.012,.15);OLHO=mat('olho',.46,.3);METAL=mat('metal',.27,.36)
def liga(o,m,sub=0):
    S.collection.objects.link(o);o.parent=raiz;o.data.materials.clear();o.data.materials.append(m)
    if o.type=='MESH':
        for p in o.data.polygons:p.use_smooth=True
        if sub:s=o.modifiers.new('s','SUBSURF');s.levels=s.render_levels=sub
    return o
def malha(n,co,fs):
    u=sorted({i for f in fs for i in f});k={a:b for b,a in enumerate(u)};m=bpy.data.meshes.new(n);m.from_pydata([B(co[i]) for i in u],[],[[k[i] for i in f] for f in fs]);return bpy.data.objects.new(n,m)
ny=J['pescoco'][1];cen=lambda f:v[f].mean(0)
K0=J['ombro'][0]/1.86
gola=lambda c:ny+.02+.30*max(0,-(c[2]-J['pescoco'][2]))-.12*max(0,c[2]-J['pescoco'][2])
# cabeca e pescoco apenas
cab=[f for f in G['body'] if (c:=v0[f].mean(0))[1]>ny-.32 and abs(c[0])<.95 and np.hypot(c[0],c[2]-J['pescoco'][2])<((1.0 if c[2]>J['pescoco'][2]+.1 and abs(c[0])<.5 else .76*(J['ombro'][0]/1.86*.45+.55)) if c[1]<ny+.12 else 9)]
liga(malha('cabeca',v,cab),PELE,2)
# roupa: volume do tronco e bracos, engrossado, refeito e alisado (nenhum detalhe do corpo passa)
tr=[f for f in G['body'] if (c:=cen(f))[1]<gola(c) and c[1]>ny-6.3]
vr=v.copy();yo=J['ombro'][1];tz=[i for f in tr for i in f];tz=np.unique(tz)
ref=np.percentile(vr[tz][(abs(vr[tz][:,1]-(yo-.75*K0))<.25)&(abs(vr[tz][:,0])<.6),2],97)
for i in tz:
    x,y,z=vr[i]
    if y<yo-.3 and abs(x)<J['ombro'][0]*1.02 and z>0:vr[i,2]=min(z,(ref+.10*min(1,(yo-y)/2))*math.sqrt(max(.05,1-(x/(J['ombro'][0]*1.12))**2)))
m=malha('roupa',vr,tr)
import bmesh
bm=bmesh.new();bm.from_mesh(m.data);bm.normal_update()
for x in bm.verts:x.co+=x.normal*.13
bmesh.ops.holes_fill(bm,edges=bm.edges,sides=0);bm.to_mesh(m.data);bm.free();liga(m,ROUPA)
a=m.modifiers.new('r','REMESH');a.mode='VOXEL';a.voxel_size=.07;a.use_smooth_shade=True
a=m.modifiers.new('l','SMOOTH');a.factor=.5;a.iterations=110
tx=bpy.data.textures.new('d','CLOUDS');tx.noise_scale=1.15;tx.noise_depth=1;a=m.modifiers.new('d','DISPLACE');a.texture=tx;a.strength=.0;a.mid_level=.5;a.texture_coords='OBJECT';eo=bpy.data.objects.new('eo',None);S.collection.objects.link(eo);eo.scale=(.55,1,1.9);eo.rotation_euler=(0,.5,0);a.texture_coords_object=eo
dg=bpy.context.evaluated_depsgraph_get
def tubo(pts,r0,r1=0,n=None):
    c=bpy.data.curves.new('t','CURVE');c.dimensions='3D';c.bevel_depth=1;c.bevel_resolution=3;c.use_fill_caps=True;return c
def tubos(n,lst,m,res=3):
    c=bpy.data.curves.new(n,'CURVE');c.dimensions='3D';c.bevel_depth=1;c.bevel_resolution=res;c.use_fill_caps=True
    for pts,rs in lst:
        s=c.splines.new('NURBS');s.points.add(len(pts)-1);s.order_u=4;s.use_endpoint_u=True
        for q,p,r in zip(s.points,pts,rs):q.co=(*B(p),1);q.radius=r
    o=bpy.data.objects.new(n,c);S.collection.objects.link(o);o.parent=raiz;c.materials.append(m);return o
# gola: um anel liso
w=[]
for k in range(36):
    t=k/32*2*math.pi;d=np.array([math.sin(t),0,math.cos(t)]);px=J['pescoco']+d*[.66,0,.66]*(J['ombro'][0]/1.86*.45+.55);w.append(px+[0,(.08 if d[2]<0 else -.16*d[2]),.03])
if nome not in('encapuzado',):tubos('gola',[(w,[.10]*36)],ROUPA)
# olhos dentro das palpebras
for s in(1,-1):
    e=J['olho']*[s,1,1]
    fs=G['helper-l-eye' if s>0 else 'helper-r-eye'];u=sorted({i for f in fs for i in f});q=v[u];c=(q.max(0)+q.min(0))/2;r=(q[:,0].max()-q[:,0].min())/2
    for rr,off,mm in((r*1.0,0,OLHO),(r*.50,r*.555,IRIS)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32,radius=rr,location=B(c+[.012*s if off else 0,-.01 if off else 0,off]));o=bpy.context.object;o.parent=raiz;o.data.materials.append(mm);[setattr(p,'use_smooth',True) for p in o.data.polygons]
# superficie da cabeca para assentar o cabelo
hv=[B(p) for p in v];bvh=BVHTree.FromPolygons(hv,cab);topo=max(v[i][1] for f in cab for i in f)
def assenta(p,h):
    n,nn,_,_=bvh.find_nearest(Vector(B(p)));q=Vector(B(p));d=(q-n).dot(nn)
    if d<h and (q-n).length<.8:q=n+nn*h
    return np.array([q.x,q.z,-q.y])
C=np.array([0,topo*.42,J['cabeca'][2]-.12]);K=topo/1.09
def couro(th,ph):           # th: 0 frente..pi atras ; ph: altura
    d=np.array([math.sin(th)*math.cos(ph),math.sin(ph),math.cos(th)*math.cos(ph)]);h=bvh.ray_cast(Vector(B(C+d*4)),Vector(B(-d)));return np.array([h[0].x,h[0].z,-h[0].y]) if h[0] else C+d
def raiz_ok(p,calvo=False):
    f=(p[2]-C[2])/(.95*K);y=p[1]/K
    lim=.66-.10*abs(p[0]) if f>.45 else np.interp(f,[-.6,-.05,.12,.45],[-.62,-.05,.12,.60])
    if calvo:return lim-.02<y<.52-.25*max(0,f) and f<.22
    return y>lim
def mechas(n,L,fluxo,r=.085,esp=.05,passos=9,grav=.0,calvo=False,jit=.18):
    out=[];t=0
    while len(out)<n and t<n*30:
        t+=1;th=R.uniform(-math.pi,math.pi);ph=math.asin(R.uniform(-.55,1));p=couro(th,ph)
        if not raiz_ok(p,calvo):continue
        l=L(p)*R.uniform(.82,1.12);d=fluxo(p)+R.normal(0,jit,3);pts=[p];q=assenta(p,esp)
        for k in range(passos):
            d=fluxo(q)*.55+d*.45;d[1]-=grav*k/passos;d=d/np.linalg.norm(d);q=assenta(q+d*l/passos,esp+.05*R.rand());pts.append(q)
        rs=[r*K*min(1,.55+k*.3)*(1 if k<passos*.6 else max(.06,1-(k-passos*.6)/(passos*.42))) for k in range(passos+1)];out.append((pts,rs))
    return out
# camera e luz: tres quartos suave
_p=[math.radians(float(x)) for x in __import__('os').environ.get('POSE','0,20').split(',')];raiz.rotation_euler=(_p[0],0,_p[1])
px=152/K if K<1.05 else 152;E=165/((topo)*1.0);cam=bpy.data.cameras.new('c');cam.type='PERSP';cam.lens=110;cam.sensor_fit='HORIZONTAL';co=bpy.data.objects.new('c',cam);S.collection.objects.link(co)
larg=900/E;dist=larg*110/36;co.location=(.12,-dist,(442-537.5)/E);co.rotation_euler=(math.pi/2,0,0);S.camera=co
def luz(p,e,t):
    l=bpy.data.lights.new('l','AREA');l.energy=e;l.size=t;o=bpy.data.objects.new('l',l);S.collection.objects.link(o);o.location=p;o.rotation_euler=(Vector((0,0,-.6))-Vector(p)).to_track_quat('-Z','Y').to_euler()
if len(sys.argv)>4:
    for o in S.objects:
        if o.type in('MESH','CURVE'):
            n0=o.data.materials[0].name;e=bpy.data.materials.new('e');e.use_nodes=True;nt=e.node_tree;nt.nodes.clear();em=nt.nodes.new('ShaderNodeEmission');c0={'pele':(1,0,0,1),'roupa':(0,0,1,1),'olho':(0,1,0,1),'iris':(1,1,0,1)}[n0];em.inputs[0].default_value=c0;ou=nt.nodes.new('ShaderNodeOutputMaterial');nt.links.new(em.outputs[0],ou.inputs[0]);o.data.materials[0]=e
else:
    l=bpy.data.lights.new('sol','SUN');l.energy=3.2;l.angle=.01;o=bpy.data.objects.new('sol',l);S.collection.objects.link(o);_e=[math.radians(float(x)) for x in __import__('os').environ.get('SOL','48,0,-38').split(',')];o.rotation_euler=_e
S.render.engine='CYCLES';S.cycles.samples=AM;S.cycles.use_denoising=len(sys.argv)<5;S.render.film_transparent=True;S.render.resolution_x=900;S.render.resolution_y=1075;S.view_settings.view_transform='Standard'
S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA';S.render.filepath=saida;bpy.ops.render.render(write_still=True)
