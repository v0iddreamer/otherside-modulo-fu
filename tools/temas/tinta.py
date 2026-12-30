# traço de pincel: simulação de cerdas (cada cerda com carga própria), papel que segura a tinta, poça na borda
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, map_coordinates
import os
O='t/';os.makedirs(O,exist_ok=True)
def noise(rng,h,w,sy,sx):
    n=G(rng.standard_normal((h,w)),(sy,sx),mode='reflect');n-=n.min();return n/n.max()
def stroke(w,h,seed,dry=.55,start=.06,end=.12,thick=.78,wob=.05,left_dry=True,ss=2):
    """devolve (alfa, tom). A ponta seca fica à direita."""
    r=np.random.default_rng(seed);W,H=w*ss,h*ss
    x=np.linspace(0,1,W)[None,:];y=np.linspace(-1,1,H)[:,None]
    c=G(r.standard_normal(W),W/7);c=c/abs(c).max()*wob
    prof=thick*(1+.10*(noise(r,1,W,.1,W/9)[0]-.5))
    v=(y-c[None,:])/prof[None,:]             # -1..1 dentro do traço
    nb=int(h*.55);idx=np.clip((v+1)/2*nb,0,nb-1)   # cerda de cada ponto
    load=G(r.random(nb),.8);load=(load-load.min())/(load.max()-load.min())
    clump=G(r.random(nb),nb/16);clump=(clump-clump.min())/(clump.max()-clump.min())
    L=.45*load+.55*clump
    li=np.interp(idx,np.arange(nb),L)
    s0=np.interp(idx,np.arange(nb),r.normal(0,1,nb)*.5+G(r.normal(0,1,nb),nb/10)*3)*start*.5+start*.8
    e0=1-end*.6-np.interp(idx,np.arange(nb),np.abs(G(r.normal(0,1,nb),1.2))*2.2+np.abs(G(r.normal(0,1,nb),nb/9))*6)*end
    edge=1-np.clip((np.abs(v)-.9)/.1+ (noise(r,H,W,2,26)-.5)*1.6,0,1)
    on=(x>s0)&(x<e0)
    # tinta que resta: cai ao longo do caminho; papel áspero segura
    ink=1.32-x*dry*1.55*(1.25-li)-.22*(1-li)
    paper=.55*noise(r,H,W,1.1,1.6)+.45*noise(r,H,W,.7,38)
    a=np.clip((ink-paper)*7,0,1)*(edge>.35)*on*(np.abs(v)<1.02)
    a=G(a.astype(float),ss*.42)
    # tom: poça na beira e no começo, risco das cerdas
    pool=np.exp(-((1-np.abs(v))/.10)**2)*.5+np.exp(-(x/.05)**2)*.25
    tone=.5+.34*(li-.5)*1.6+.28*(noise(r,H,W,1.2,70)-.5)-pool*.5+.22*(noise(r,H,W,h*.35,w*.12)-.5)
    im=lambda z:Image.fromarray((np.clip(z,0,1)*255).astype('uint8')).resize((w,h),Image.LANCZOS)
    return np.asarray(im(a))/255.,np.asarray(im(tone))/255.
def drops(h,w,seed,pts):
    r=np.random.default_rng(seed);a=np.zeros((h,w));Y,X=np.mgrid[:h,:w]
    for (cx,cy,n,sp,big,ang) in pts:
        for i in range(n):
            d=abs(r.normal(0,sp));t=r.uniform(*ang);px,py=cx+np.cos(t)*d,cy+np.sin(t)*d
            R=max(1.1,big*r.random()**4);e=1+min(1.8,d/sp*.6)*r.random()
            x0,x1,y0,y1=[int(v) for v in(max(0,px-R*5),min(w,px+R*5+1),max(0,py-R*5),min(h,py+R*5+1))]
            if x1<=x0 or y1<=y0:continue
            dx,dy=X[y0:y1,x0:x1]-px,Y[y0:y1,x0:x1]-py
            u=dx*np.cos(t)+dy*np.sin(t);q=-dx*np.sin(t)+dy*np.cos(t)
            a[y0:y1,x0:x1]=np.maximum(a[y0:y1,x0:x1],np.clip((R-np.hypot(u/e,q))+.5,0,1))
    return a
def alpha(a,f):
    z=np.zeros(a.shape+(4,),'uint8');z[...,3]=(np.clip(a,0,1)*255).astype('uint8');Image.fromarray(z).save(O+f)
def tone(t,f):   # claro e escuro por cima da cor da paleta
    z=np.zeros(t.shape+(4,),'uint8');d=t-.5
    z[...,:3]=np.where(d[...,None]>0,255,0);z[...,3]=(np.clip(np.abs(d)*np.where(d>0,.75,1.25),0,.6)*255).astype('uint8');Image.fromarray(z).save(O+f)
if __name__=='__main__':
    A=np.zeros((960,1280));T=np.full((960,1280),.5)
    for i,(s,d) in enumerate([(3,.40),(12,.46),(27,.38),(41,.34)]):
        a,t=stroke(1240,232,s,dry=d,thick=.90 if i==3 else .60,end=.075)
        a=np.roll(np.pad(a,((4,4),(0,40))),0,1);t=np.pad(t,((4,4),(0,40)),constant_values=.5)
        A[i*240:i*240+240]=a;T[i*240:i*240+240]=t
        A[i*240:i*240+240]=np.maximum(A[i*240:i*240+240],drops(240,1280,s,[(1130,120,9 if i<3 else 22,60,6 if i<3 else 12,(-.6,.6))]))
    alpha(A,'tracos.png');tone(T,'tom.png')
    for n,w,h,s,k in[('linha',720,120,5,dict(dry=.5,end=.09,thick=.88,start=.02,wob=.03)),('faixa',720,120,33,dict(dry=.34,end=.045,thick=.9,start=.02,wob=.03)),('linha2',720,120,8,dict(dry=.55,end=.10,thick=.88,start=.02,wob=.03)),('chefe',900,240,14,dict(dry=.5,end=.07,thick=.86,start=.02,wob=.03)),
                     ('barra',560,52,4,dict(dry=.35,end=.03,thick=.82,start=.012,wob=.06)),('gasta',560,52,9,dict(dry=1.05,end=.03,thick=.74,start=.012,wob=.06)),('fina',560,40,19,dict(dry=.45,end=.05,thick=.6,start=.012,wob=.12))]:
        a,t=stroke(w,h,s,**k);alpha(a,n+'.png');tone(t,n+'-tom.png')
    # cartão: três passadas largas, uma por cima da outra
    def carta(s,w=480,h=416):
        A=np.zeros((h,w));T=np.full((h,w),.5)
        for i,y in enumerate([0,h*.27,h*.53]):
            a,t=stroke(w,int(h*.46),s+i,dry=.28,end=.035,thick=.93,start=.015,wob=.025);y=int(y);H=min(h-y,a.shape[0]);m=a[:H]>.5
            T[y:y+H][m]=t[:H][m];A[y:y+H]=np.maximum(A[y:y+H],a[:H])
        return A,T
    a,t=carta(60);alpha(a,'carta.png');tone(t,'carta-tom.png')
    a,t=carta(70,400,152);alpha(a,'olho.png')
    # atrás do herói: uma pincelada redonda só, dada de uma vez, com o respingo
    N=1100;a,t=stroke(2600,300,77,dry=.6,end=.10,thick=.86,start=.03,wob=.04,ss=1)
    Y,X=np.mgrid[:N,:N];dx,dy=X-560,Y-560;R=np.hypot(dx,dy*1.03);th=(np.arctan2(dy,dx)-2.2)%(2*np.pi)
    u=th/(2*np.pi*.93)*2600;v=(R-(300+40*np.cos(th)))/260*300
    AA=map_coordinates(a,[v,u],order=1,cval=0);TT=map_coordinates(t,[v,u],order=1,cval=.5)
    AA=np.maximum(AA,drops(N,N,5,[(180,220,60,130,14,(2.4,5)),(880,150,30,90,10,(4.4,6.5))]))
    alpha(AA,'roda.png');tone(np.where(AA>.3,TT,.5),'roda-tom.png')
    # amostra
    S=Image.new('RGB',(1900,1500),'#c9b184')
    def put(f,x,y,c,tm=None):
        m=Image.open(O+f).split()[3];S.paste(Image.new('RGB',m.size,c),(x,y),m)
        if tm:
            z=Image.open(O+tm);al=np.minimum(np.asarray(z.split()[3]).astype(float),np.asarray(m).astype(float));z.putalpha(Image.fromarray(al.astype('uint8')));S.paste(z,(x,y),z)
    put('tracos.png',0,0,'#2f3ae0','tom.png');put('chefe.png',0,960,'#2f3ae0','chefe-tom.png');put('linha.png',0,1210,'#0d0a18','linha-tom.png');put('barra.png',0,1360,'#ff4f97','barra-tom.png');put('gasta.png',600,1360,'#ff4f97');put('fina.png',0,1430,'#2f9bff');put('carta.png',900,960,'#0d0a18','carta-tom.png')
    r=Image.open(O+'roda.png');S2=S;put('roda.png',1000,300,'#e23',None)
    S.save('/tmp/ti.jpg')
