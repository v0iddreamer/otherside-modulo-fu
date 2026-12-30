"""Peças das quatro texturas de Pinceladas. python3 pecas.py [seca aquarela giz spray]"""
import sys,os
os.makedirs('t',exist_ok=True)
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, map_coordinates, distance_transform_edt as EDT
import tinta as T
noise=T.noise;OUT='../../styles/leque/tinta-'
SZ=dict(linha=(720,120),linha2=(720,120),faixa=(720,120),chefe=(900,240),barra=(560,52),gasta=(560,52),fina=(560,40),carta=(480,416),olho=(400,152))
def sv(z,name,k=1.):
    im=Image.fromarray(z,'RGBA')
    if k!=1: im=im.resize((int(im.width*k),int(im.height*k)),Image.LANCZOS)
    im.save(OUT+name+'.webp',quality=80,alpha_quality=88,method=6)
def alpha(a,n,k=1.): z=np.zeros(a.shape+(4,),'uint8');z[...,3]=(np.clip(a,0,1)*255);sv(z,n,k)
def tone(t,n,k=1.): # t de -1 (preto) a 1 (branco)
    z=np.zeros(t.shape+(4,),'uint8');z[...,:3]=np.where(t[...,None]>0,255,0);z[...,3]=np.clip(np.abs(t),0,.95)*255;sv(z,n,k)
def grid(h,w): return np.mgrid[:h,:w].astype(float)
def sdf(w,h,m,r,seed,amp,sc,tilt=0):
    """distância à beira de um retângulo arredondado de beira torta (positivo dentro)"""
    Y,X=grid(h,w);g=np.random.default_rng(seed)
    n=lambda s:(noise(g,h,w,s,s)-.5)*2
    X2=X+n(sc)*amp+n(sc/4)*amp*.35;Y2=Y+n(sc)*amp+n(sc/4)*amp*.35+(X-w/2)*tilt
    dx=np.abs(X2-(m[0]+w-m[2])/2)-(w-m[0]-m[2])/2+r;dy=np.abs(Y2-(m[1]+h-m[3])/2)-(h-m[1]-m[3])/2+r
    return -(np.hypot(np.maximum(dx,0),np.maximum(dy,0))+np.minimum(np.maximum(dx,dy),0)-r)
# ---------- aquarela: a água leva o pigmento para a beira
def agua(d,seed,rim=1.,bloom=1.):
    h,w=d.shape;g=np.random.default_rng(seed)
    a=np.clip(d/1.3+.5,0,1)*(.96-.06*noise(g,h,w,h*.3,w*.12))
    k=min(1.,h/150);t=-.62*rim*np.exp(-((d-2.6*k-.8)/(2.0*k+.9))**2)-.30*rim*np.exp(-np.maximum(d,0)/(13*k))+.10
    n=noise(g,h,w,max(h*.30,16),max(w*.075,34))+.05*noise(g,h,w,6,6)
    for lv in(.62,):    # marcas de água: beira escura de um lado, clara do outro
        q=(n-lv)/np.maximum(np.hypot(*np.gradient(n)),.0009)
        t+=bloom*(-.20*np.exp(-((q-1.2)/1.5)**2)+.10*np.exp(-np.maximum(q,0)/16)*(q>0))
    t+=.42*(noise(g,h,w,h*.4,w*.13)-.55)+.30*(noise(g,h,w,1.0,1.0)-.5)*noise(g,h,w,h*.3,w*.1)
    return a,np.clip(t,-.7,.34)
def pingos(h,w,seed,pts):
    a=T.drops(h,w,seed,pts);d=EDT(a>.5);return a*.9,-.45*np.exp(-((d-1.2)/1.2)**2)*(a>.3)
# ---------- giz
def grao(g,h,w,sx=1.0,sy=.8): return .62*noise(g,h,w,sy,sx)+.38*noise(g,h,w,.6,13)
def lousa(w,h,m,seed,line=.8,amp=2.2):
    d=sdf(w,h,m,5,seed,amp,40);g=np.random.default_rng(seed+5)
    a=np.clip(d/1.2+.5,0,1)
    t=np.clip(noise(g,h,w,7,h*.55)-.5,0,1)*.30+np.clip(noise(g,h,w,h*.24,w*.16)-.52,0,1)*.32
    gr=grao(g,h,w,.8,.8)
    for off,wd,s in((7,1.7,line),(9.5+2.5*(noise(g,h,w,40,60)-.5),1.0,line*.5)):
        p=np.exp(-((d-off-1.6*(noise(g,h,w,22,30)-.5)*2)/wd)**2)*s*(.55+.75*noise(g,h,w,30,46))
        t=np.maximum(t,np.clip((p-gr*.62)*3.4,0,.88)*(p>.05))
    return a,t
def passada(w,h,m,seed,cover=.62,curve=0.):
    """giz deitado: o grão da lousa aparece onde a mão pesou menos"""
    g=np.random.default_rng(seed);d=sdf(w,h,m,3,seed,3,26);Y,X=grid(h,w)
    st=noise(g,h,w,1.5,w*.3);pr=cover+.30*(st-.5)+.10*(noise(g,h,w,h*.3,w*.08)-.5)-.12*np.clip((X/w-.72)/.28,0,1)
    a=np.clip((pr-grao(g,h,w)*.92+.02)*6,0,1)*np.clip(d/3+.4,0,1)
    dust=np.exp(-np.maximum(-d,0)/5)*.14*noise(g,h,w,4,20)*(d<4)
    return np.maximum(a*.97,dust),.16*(st-.5)
def po(w,h,m,seed,s=.55):
    g=np.random.default_rng(seed);d=sdf(w,h,m,8,seed,6,30)
    return np.clip(d/9+.4,0,1)*(s*(.55+.7*noise(g,h,w,2.2,w*.2))*(.75+.4*noise(g,h,w,.8,.8)))
# ---------- spray
def nevoa(d,seed,reach,dens=.5):
    h,w=d.shape;g=np.random.default_rng(seed);out=np.maximum(-d,0)
    p=np.exp(-out/reach)*dens*(d<1)
    a=np.zeros((h,w))
    for s,th in((.55,1.),(.95,.55)):
        n=G(g.standard_normal((h,w)),s);n/=n.std();cut=np.quantile(n,1-.5*th);a=np.maximum(a,np.clip((n-np.quantile(n,.55)-(1-p)*3.0)*2.2,0,1))
    return a*(p>.012)
def lata(d,seed,soft=5,reach=13,dens=.55):
    g=np.random.default_rng(seed);h,w=d.shape
    a=np.clip(d/soft+.55,0,1);a=a*a*(3-2*a)
    return np.maximum(a,nevoa(d,seed,reach,dens)),.13*(noise(g,h,w,h*.25,w*.12)-.5)+.12*(noise(g,h,w,.8,.8)-.5)-.10*np.exp(-np.maximum(d,0)/7)
def escorrido(h,w,pts):
    Y,X=grid(h,w);A=np.zeros((h,w))
    for x,y,l,b in pts:
        cx=x+1.4*np.sin(Y/39+x);A=np.maximum(A,np.clip(b*(.62+.5*np.exp(-(Y-y)/22))-np.abs(X-cx)+.5,0,1)*(Y>=y)*(Y<=l));A=np.maximum(A,np.clip(b*1.35-np.hypot(X-cx,(Y-l)/1.4)+.5,0,1))
    return A
def roda_polar(a,t,N=1100,R0=300,larg=260,ini=2.2,volta=.93):
    h,w=a.shape;Y,X=grid(N,N);dx,dy=X-560,Y-560;R=np.hypot(dx,dy*1.03);th=(np.arctan2(dy,dx)-ini)%(2*np.pi)
    u=th/(2*np.pi*volta)*w;v=(R-(R0+40*np.cos(th)))/larg*h
    return map_coordinates(a,[v,u],order=1,cval=0),map_coordinates(t,[v,u],order=1,cval=0)
def folha(f):
    A=np.zeros((960,1280));Z=np.zeros((960,1280))
    for i in range(4): A[i*240:i*240+240],Z[i*240:i*240+240]=f(i)
    return A,Z
def borda(tx):
    # só a beira do tom da peça grande, sumindo antes do miolo liso das janelas
    z=np.asarray(Image.open(OUT+tx+'-carta-tom.webp').convert('RGBA')).copy();h,w=z.shape[:2];Y,X=grid(h,w)
    m=np.minimum.reduce([X,Y,w-1-X,h-1-Y]);z[...,3]=(z[...,3]*np.clip((56-m)/(24 if tx!='giz' else 38),0,1)).astype('uint8');sv(z,tx+'-borda')
def grava(tx,n,a,t=None,k=1.):
    alpha(a,f'{tx}-{n}',k)
    if t is not None: tone(np.where(a>.02,t,0),f'{tx}-{n}-tom',k)
def seca():
    src='t/'
    for f in sorted(os.listdir(src)):
        if f.endswith('.png'): 
            n=f[:-4]; n={'tom':'tracos-tom'}.get(n,n); im=Image.open(src+f)
            k=.75 if n.startswith('tracos') else .7 if n.startswith('roda') else 1
            sv(np.asarray(im.convert('RGBA')),'seca-'+n,k)
def aquarela():
    tx='aquarela'
    def tr(i):
        big=i==3;hh=64 if big else 44
        d=sdf(1280,240,(46,120-hh-(18 if big else 8),70,120-hh-(18 if big else 8)),44,30+i,11,70);a,t=agua(d,40+i)
        p,q=pingos(240,1280,50+i,[(1180,120,7,60,8 if not big else 13,(-.8,.8)),(60,120,3,40,6,(2.4,3.8))]);t=np.where((p>.3)&(a<.3),q,t);return np.maximum(a,p),t
    grava(tx,'tracos',*folha(tr),k=.75)
    for j,(n,(w,h)) in enumerate(SZ.items()):
        s=100+j
        if n in('linha','linha2','faixa'): m,r,amp=(9,9,16,9),26,6
        elif n=='chefe': m,r,amp=(12,14,24,16),44,9
        elif n in('barra','fina'): m,r,amp=(4,7,5,7),12,2.4
        elif n=='gasta': m,r,amp=(4,7,5,7),12,3
        elif n=='carta': m,r,amp=(12,12,13,13),30,9
        else: m,r,amp=(7,7,8,7),22,8
        a,t=agua(sdf(w,h,m,r,s,amp,46 if h>60 else 22),s,.8 if h<60 else 1,.5 if n in('linha','linha2','faixa','barra','fina') else .8)
        if n=='gasta':   # a cor saiu com a água: só a beira ficou
            d=sdf(w,h,m,r,s,amp,22);a=np.clip(d+.5,0,1)*(.24+.75*np.exp(-((d-1.5)/1.5)**2)+.12*noise(np.random.default_rng(s),h,w,5,26))
        grava(tx,n,a,None if n in('gasta','olho') else t)
    N=1100;Y,X=grid(N,N);g=np.random.default_rng(7);R=np.hypot(X-545,(Y-560)*1.02);
    d=430-R+(noise(g,N,N,70,70)-.5)*190+(noise(g,N,N,16,16)-.5)*36;a,t=agua(d,8,1.15,0)
    for c,(cx,cy,r) in enumerate([(470,500,300),(690,360,190),(330,720,170)]): # águas que voltaram para dentro da mancha
        q=np.hypot(X-cx,Y-cy)-r+(noise(np.random.default_rng(60+c),N,N,26,26)-.5)*110;t+=-.30*np.exp(-((q)/2.6)**2)+.13*np.exp(-np.maximum(-q,0)/30)*(q<0)
    p,q=pingos(N,N,5,[(160,240,16,90,17,(2.4,5)),(900,190,14,80,14,(4.4,6.5))]);t=np.where((p>.3)&(a<.3),q,t);grava(tx,'roda',np.maximum(a,p),np.clip(t,-.6,.3),k=.7)
    # Crise: a água sobe pelo papel e leva o rosto
    h,w=416,420;g=np.random.default_rng(3);Y,X=grid(h,w);d=118-Y*1.+(noise(g,h,w,26,26)-.5)*120-60*np.exp(-((X-210)/120)**2)*0
    d=(np.abs(X-210)-120)+(noise(g,h,w,24,24)-.5)*120-np.clip(Y-150,0,999)*1.4;a,t=agua(d,4,1.1,.7);grava(tx,'escorre',a*.8,t)
def giz():
    tx='giz'
    def base(i):
        big=i==3;hh=78 if big else 56;return lousa(1280,240,(36,120-hh,60,120-hh),20+i,line=0)
    def tr(i):
        big=i==3;hh=72 if big else 50;return passada(1280,240,(44,120-hh,68,120-hh),30+i,.80 if big else .72)
    A,Z=folha(tr);B,_=folha(base);grava(tx,'tracos',A,Z,k=.75);alpha(B,'giz-base',.75)
    for j,(n,(w,h)) in enumerate(SZ.items()):
        s=200+j
        if n in('linha','linha2','faixa'): a,t=lousa(w,h,(7,8,8,8),s)
        elif n=='chefe': a,t=lousa(w,h,(10,10,12,12),s,.9,3)
        elif n=='carta': a,t=lousa(w,h,(8,8,9,9),s,.85,3)
        elif n in('barra','fina'): a,t=passada(w,h,(4,8,5,8),s,.74)
        elif n=='gasta': a,t=po(w,h,(3,6,4,6),s),None
        else: a,t=passada(w,h,(8,8,9,8),s,1.25)[0],None
        grava(tx,n,a,t)
    # a mão que apagou a lousa em círculos
    N=1100;Y,X=grid(N,N);g=np.random.default_rng(9);R=np.hypot(X-550,Y-560);d=455-R+(noise(g,N,N,60,60)-.5)*120
    a=np.clip(d/3+.5,0,1);w,h=2600,300
    sw=np.clip((noise(g,h,w,2.6,220)-.30)*.55+1.0*(noise(g,h,w,26,240)-.42),0,1)*np.sin(np.linspace(0,np.pi,h))[:,None]**.7
    t=np.zeros((N,N))
    for R0,la,ini,f in((170,190,1.1,.46),(265,210,3.6,.60)): t=np.maximum(t,roda_polar(sw,sw,N,R0,la,ini,.97)[1]*f)
    gr=grao(g,N,N);p=np.exp(-((d-16)/2.6)**2)*1.1*(.5+.8*noise(g,N,N,60,60));t=np.maximum(t*(.7+.6*gr),np.clip((p-gr*.6)*3.2,0,.85));grava(tx,'roda',a,t,k=.7)
    # Crise: riscado com raiva por cima do retrato
    h,w=416,420;Y,X=grid(h,w);A=np.zeros((h,w));r=np.random.default_rng(12);gr=grao(r,h,w)
    def risco(p0,p1,b):
        nonlocal A
        L=np.hypot(p1[0]-p0[0],p1[1]-p0[1]);u=np.clip(((X-p0[0])*(p1[0]-p0[0])+(Y-p0[1])*(p1[1]-p0[1]))/L**2,0,1)
        q=np.hypot(X-p0[0]-u*(p1[0]-p0[0]),Y-p0[1]-u*(p1[1]-p0[1]));A=np.maximum(A,np.clip((np.exp(-(q/b)**2)*1.15-gr*.6)*4,0,1))
    y=12;x0=14
    for i in range(9): risco((14+r.uniform(-6,8),y),(404+r.uniform(-8,8),y+r.uniform(4,11)),4.6);risco((404,y+7),(14,y+17),3.4);y+=9 if i<4 else 6
    A*=np.clip(1-(Y-30)/54,0,1)**.6+0*(Y);
    for xx in(16,30,396,408): risco((xx,8),(xx+r.uniform(-8,8),190+r.uniform(-50,40)),4.2)
    grava(tx,'escorre',A,np.zeros_like(A))
def spray():
    tx='spray'
    def tr(i):
        big=i==3;hh=62 if big else 42;d=sdf(1280,240,(60,120-hh,80,120-hh),hh-2,70+i,4,60);a,t=lata(d,80+i,10,24,.85)
        return np.maximum(a,escorrido(240,1280,[(700+90*i,120,120+hh+34,3.4),(724+90*i,120,120+hh+15,2.4)])),t
    grava(tx,'tracos',*folha(tr),k=.75)
    for j,(n,(w,h)) in enumerate(SZ.items()):
        s=300+j
        if n in('linha','linha2','faixa'):  # molde: em cima e à esquerda o corte é vivo, embaixo a tinta passou
            d=sdf(w,h,(15,14,22,18),3,s,1.0,50);a,t=lata(d,s,2.2,11,.75)
        elif n=='chefe': d=sdf(w,h,(20,18,30,34),4,s,1.4,60);a,t=lata(d,s,2.6,16,.85);a=np.maximum(a,escorrido(h,w,[(150,180,h-6,4.2),(170,180,h-20,2.8),(610,180,h-9,3.6)]))
        elif n=='carta': d=sdf(w,h,(18,18,20,22),4,s,1.4,60);a,t=lata(d,s,2.4,14,.8)
        elif n in('barra','fina'): d=sdf(w,h,(9,11,10,11),12,s,1,30);a,t=lata(d,s,4,5,.4)
        elif n=='gasta':
            d=sdf(w,h,(9,12,10,12),12,s,1,30);g=np.random.default_rng(s);nn=G(g.standard_normal((h,w)),.75);nn/=nn.std();a=np.clip((nn-.35)*2.2,0,1)*np.clip(d/6+.7,0,1);t=None
        else: d=sdf(w,h,(12,10,13,11),5,s,1.4,40);a,t=lata(d,s,3,7,.4)[0],None
        grava(tx,n,a,t)
    # atrás do herói: uma roda de lata, feita em duas voltas, escorrendo
    N=1100;Y,X=grid(N,N);g=np.random.default_rng(4);R=np.hypot(X-550,Y-520);an=np.arctan2(Y-520,X-550)
    a1,t1=lata(400-R+14*np.sin(an*2+1),5,34,46,.75);R2=np.hypot(X-566,Y-534);r2=np.abs(R2-(388+10*np.sin(an*3)))
    a2,t2=lata(30-r2,6,14,24,.7);dr=escorrido(N,N,[(330,820,1010,6),(352,830,930,4),(610,900,1060,6.5),(760,840,960,4.6),(470,890,975,4)])
    t=np.where(a2>.4,t2-.0+.20*a2,t1);grava(tx,'roda',np.maximum.reduce([a1*.96,a2,dr]),t,k=.7)
    h,w=416,420;d=26-grid(h,w)[0]+(noise(g,h,w,20,60)-.5)*14;a,t=lata(d,9,8,10,.6);a=np.maximum(a,escorrido(h,w,[(14,10,396,5.4),(30,10,150,3.4),(64,10,74,3),(120,10,58,2.6),(300,10,66,3),(352,10,96,3.4),(392,10,330,5),(408,10,190,3.6)]));grava(tx,'escorre',a,t)
def amostra(tx):
    S=Image.new('RGB',(1900,1720),'#b9a274')
    def put(n,x,y,c,tm=True,k=1,o=1):
        try: m=Image.open(OUT+tx+'-'+n+'.webp').convert('RGBA').split()[3]
        except Exception as e: return print(e)
        if k!=1:m=m.resize((int(m.width*k),int(m.height*k)))
        S.paste(Image.new('RGB',m.size,c),(x,y),m.point(lambda v:int(v*o)))
        p=OUT+tx+'-'+n+'-tom.webp'
        if tm and os.path.exists(p):
            z=Image.open(p).convert('RGBA').resize(m.size);z.putalpha(Image.fromarray((np.asarray(z.split()[3]).astype(float)*np.asarray(m)/255).astype('uint8')));S.paste(z,(x,y),z)
    K='#0f1a1c' if tx=='giz' else '#0d0a18'
    if tx=='giz': put('base',0,0,K,False)
    put('tracos',0,0,'#2f3ae0');put('roda',1000,0,K if tx!='aquarela' else '#2b2470');put('chefe',0,740,'#2f3ae0' if tx!='giz' else K);put('linha',0,1000,K);put('faixa',0,1130,K);put('linha2',740,1130,K)
    put('carta',950,720,K);put('olho',1460,900,'#c33');put('barra',0,1270,'#ff4f97');put('gasta',600,1270,'#fff',False);put('fina',0,1330,'#2f9bff');put('escorre',1460,1130,'#ff9d1c');put('barra',1200,1290,'#2f9bff',k=.45)
    S.save(f'/tmp/am-{tx}.jpg')
if __name__=='__main__':
    for x in sys.argv[1:] or ['seca','aquarela','giz','spray']: globals()[x]();borda(x);amostra(x)
