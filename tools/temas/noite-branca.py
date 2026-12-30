# Noite Branca: vidraça gelada. A geada é fotografia (Tim, "Jack Frost Is Smacking Us"; CC BY 2.0), a estrada na névoa também
# (Steven-L-Johnson, "Fog descends on a spooky evening"; CC BY 2.0). A geada cresce da beira para dentro.
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, distance_transform_edt as D
import glob
V='fotos/';OUT='../../styles/leque/terror-branca-'
r=np.random.default_rng(8)
def L(p,s=1.):
    i=Image.open(glob.glob(V+p+'*')[0]).convert('L');i=i.resize((int(i.width*s),int(i.height*s)),Image.LANCZOS);return np.asarray(i)/255.
F=L('7c22b71cb');hp=F-G(F,34);hp=np.clip((hp-np.percentile(hp,4))/(np.percentile(hp,99.3)-np.percentile(hp,4)),0,1)
def fern(w,h,s,seed):
    q=np.random.default_rng(seed);im=Image.fromarray((hp*255).astype('uint8')).resize((int(1024*s),int(683*s)),Image.LANCZOS);a=np.asarray(im)/255.
    if q.random()<.5:a=a[:,::-1]
    a=np.block([[a,a[:,::-1]],[a[::-1],a[::-1,::-1]]]);a=np.tile(a,(h//a.shape[0]+2,w//a.shape[1]+2));y,x=q.integers(0,683*s),q.integers(0,1024*s);return a[int(y):int(y)+h,int(x):int(x)+w]
def ns(w,h,s,seed):
    n=G(np.random.default_rng(seed).standard_normal((h,w)),s,mode='reflect');return (n-n.min())/(n.max()-n.min())
def col(t,c):   # tom -> cor, por paradas
    k=[x for x,_ in c];return np.stack([np.interp(t,k,[int(y[i:i+2],16) for _,y in c]) for i in(1,3,5)],-1)
NOITE=[(0,'#070d14'),(.35,'#1a2a38'),(.65,'#587080'),(.85,'#a9bcc6'),(1,'#e9f1f4')]
def forma(w,h,m,seed,amp=5,skew=0):
    # borda de vidro partido: quase reta, com lascas pequenas
    Y,X=np.mgrid[:h,:w].astype(float);n=(ns(w,h,9,seed)-.5)*amp*2+(ns(w,h,2.2,seed+1)-.5)*amp*.7;s=(Y/h-.5)*skew
    d=np.minimum(np.minimum(X-m-s,w-1-m-X-s),np.minimum(Y-m,h-1-m-Y))+n;return np.clip(d+.5,0,1),np.maximum(d,0)
def peca(nome,w,h,seed,claro=False,larg=26,m=4,esc=.42,forca=1,skew=0,alfa=1.):
    A,d=forma(w,h,m,seed,3.2 if h<160 else 4.5,skew);f=fern(w,h,esc,seed)
    vag=.12+1.25*ns(w,h,max(22,h/2.6),seed+7)**1.6
    cov=np.exp(-d/(larg*vag))*forca                       # muita geada na beira, nenhuma atrás da letra
    if claro:
        t=.97-.05*ns(w,h,h/2.2,seed+3);g=np.clip((f-.42)/.4,0,1)*np.clip(cov*1.6,0,1);t=t-(1-g)*0-(np.clip((.5-f)/.4,0,1)*np.clip(cov*1.7,0,1))*.20;c=col(t,NOITE);a=A
        c=c*(1-np.exp(-d/1.6)[...,None]*.0)
    else:
        base=.13+.10*ns(w,h,h/1.8,seed+3);g=np.clip((f-(1.02-cov*1.12))/.24,0,1);t=base*(1-g)+g*(.60+.30*f);t=np.maximum(t,np.exp(-d/1.2)*.70);c=col(t,NOITE);a=A*(alfa+(1-alfa)*g)
    salva(nome,c,a)
def salva(nome,c,a):
    im=np.dstack([np.clip(c,0,255),np.clip(a,0,1)*255]).astype('uint8');Image.fromarray(im).save(OUT+nome+'.webp',quality=88)
def barra(nome,w,h,seed,tipo,rosa=((0,'#7d1d47'),(.5,'#d8447f'),(1,'#ff8fb8'))):
    Y,X=np.mgrid[:h,:w].astype(float);A,d=forma(w,h,2,seed,1.6)
    if tipo=='elite':
        cr=np.zeros((h,w));k=np.arange(1,12)*w/12+r.uniform(-9,9,11)
        for q in k:cr=np.maximum(cr,np.clip(2.1-np.abs(X-q-(Y-h/2)*r.uniform(-.9,.9)),0,1))
        A=A*(1-cr)
    if tipo=='fio':A=A*np.clip(1.5-(np.abs(Y-h/2)-h*.2-1.2*(ns(w,h,5,seed)-.5)*3),0,1)
    t=.5+.35*np.exp(-((Y-h*.27)/(h*.13))**2)-.32*(Y/h)+.18*(ns(w,h,(1,26),seed)-.5)
    salva(nome,col(np.clip(t,0,1),rosa),A)
    f=fern(w,h,.3 if h>30 else .22,seed+2);t=.40+.55*np.clip((f-.3)/.5,0,1);n0={'chefe-b':'chefe-b-0','elite-b':'elite-b-0','sold-b':'sold-b-0','pv':'pv-0','pm':'pm-0','crise':'crise-0'}[nome]
    salva(n0,col(t,NOITE),A*(.62+.38*np.clip((f-.3)/.5,0,1)))
def fundo():
    w,h=1372,1512;P=Image.open(glob.glob(V+'a380a6252*')[0]).convert('L').crop((20,0,700,860)).resize((820,1037),Image.LANCZOS)
    x0,y0=640,560;pw,ph=w-x0,h-y0;e=np.asarray(P)/255.;e=e[60:60+ph,30:30+pw]
    e=(e-e.min())/(e.max()-e.min());e=.10+.62*e**1.15
    # alguém parado na estrada, longe
    Y,X=np.mgrid[:ph,:pw].astype(float);cx,cy=88,392;s=np.zeros((ph,pw))
    def el(x,y,a,b):return np.clip((1-np.hypot((X-x)/a,(Y-y)/b))*min(a,b)*.6,0,1)
    for q in((cx,cy-78,12,16),(cx,cy-18,23,52),(cx-1,cy+54,18,64),(cx-19,cy+4,7,52),(cx+19,cy+6,7,52)):s=np.maximum(s,el(*q))
    s=G(s,2.1);nev=np.clip((Y-(cy+40))/90,0,1);e=e*(1-s*(.86*(1-nev)))
    A,d=forma(pw+60,ph+60,5,31,6,10);A,d=A[:ph,:pw],d[:ph,:pw]
    f=.6*fern(pw,ph,.95,4)+.4*fern(pw,ph,.5,9)
    dl=np.minimum(X*2.1,Y*1.05);vag=.5+1.1*ns(pw,ph,60,3);cov=np.exp(-dl/(95*vag))*1.25
    g=np.clip((f*1.15-(1.0-cov))/.22,0,1);t=e*(1-g)+g*(.66+.34*f)
    t=np.maximum(t,np.exp(-np.minimum(d,99)/2)*.7);c=np.zeros((h,w,3));a=np.zeros((h,w))
    c[y0:,x0:]=col(t,NOITE);a[y0:,x0:]=A;salva('fundo',c,a)
fundo()
for i,(n,w,h,k) in enumerate([('linha',559,99,dict(larg=13)),('bot',360,79,dict(larg=11)),('ro',672,96,dict(larg=14)),('placa',264,115,dict(larg=14)),('ripa',1080,72,dict(larg=12)),
  ('cri',768,408,dict(larg=24,esc=.5)),('ficha',325,377,dict(larg=17,esc=.45)),('jan',874,874,dict(larg=26,esc=.6)),('fala',1650,330,dict(larg=28,esc=.6)),('faixa',1960,420,dict(larg=46,esc=.7))]):peca(n,w,h,40+i,**k)
for i,(n,w,h,k) in enumerate([('escolha',1080,190,dict(larg=26,esc=.6)),('opcao',624,99,dict(larg=15)),('etiqueta',154,48,dict(larg=6,esc=.3))]):peca(n,w,h,70+i,claro=True,**k)
for n,w,h,t in[('chefe-b',944,56,'x'),('elite-b',760,44,'elite'),('sold-b',760,28,'fio'),('pv',164,36,'x')]:barra(n,w,h,90+len(n)+w%7,t)
barra('pm',164,24,120,'x',((0,'#1b4a78'),(.5,'#4a9bd6'),(1,'#a8dcff')));barra('crise',164,36,121,'x',((0,'#8a3d0a'),(.5,'#ee8425'),(1,'#ffc27a')))
# Crise: a geada fecha sobre o rosto e sobra só a fresta dos olhos
w,h=420,206;Y,X=np.mgrid[:h,:w].astype(float);f=fern(w,h,.55,5);el=np.hypot((X-w*.5)/(w*.47),(Y-h*.60)/(h*.36));cov=np.clip((el-.55)*1.5,0,1.35)+(ns(w,h,16,2)-.5)*.3
g=np.clip((f*1.05-(1-cov))/.25,0,1);salva('geada',col(.62+.38*f,NOITE),g)
# já agiu: o vidro embaçou
n=ns(w,h,26,6);salva('bafo',col(np.full((h,w),.80),NOITE),.30+.22*n)
