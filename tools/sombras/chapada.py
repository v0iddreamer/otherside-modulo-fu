# silhueta chapada: poucos planos de cor, sem nenhum traço de rosto; a beira de luz faz o volume
import sys;sys.path.insert(0,__import__('os').path.dirname(__file__))
from curvas import *
import json
def suave(m,s):g=cv2.GaussianBlur(m.astype(np.float32),(0,0),s*S);return np.clip((g-.5)*5*s**.5+.5,0,1)
def carrega(d,n):
    i=cv2.resize(np.asarray(Image.open(f'/tmp/mh/{d}/{n}-id.png').convert('RGBA')),(W,H),interpolation=cv2.INTER_CUBIC).astype(np.float32)
    A=i[...,3]>127;l=cv2.resize(np.asarray(Image.open(f'/tmp/mh/{d}/{n}-l.png').convert('RGBA')),(W,H)).astype(np.float32);global LU;LU=l[...,0]*(l[...,3]/255);return A,A&(i[...,2]<110),A&(i[...,1]>120)
PELE,CAB,ROUPA,CLARO=106,46,72,206
def poly(segs,tr):
    m=np.zeros((H,W),np.uint8);p=np.vstack([cr([tr(*q) for q in s],n=16) if len(s)>2 else np.array([tr(*q) for q in s],float) for s in segs]);cv2.fillPoly(m,[np.int32(p*S*16)],255,cv2.LINE_AA,4);return m/255.
def compoe(cam,lado,saida,esc=1.,luz=None):
    # cam: lista (máscara, tom); beira de luz no contorno e, mais fraca, entre planos
    c=np.zeros((H,W),np.float32);a=np.zeros((H,W),np.float32)
    for m,t in cam:
        c=c*(1-m)+t*m;a=np.maximum(a,m)
    def beira(m,dx,dy,s):
        z=cv2.warpAffine(m.astype(np.float32),np.float32([[1,0,dx*S*lado],[0,1,dy*S]]),(W,H),borderMode=cv2.BORDER_REPLICATE);return np.clip(suave(m,s)-suave(z,s),0,1)
    b=beira(a,8,6,2.4);b=np.clip((cv2.GaussianBlur(b,(0,0),1.5*S)-.45)*7,0,1)*a
    c=c+luz*a*np.where(c>140,44,np.where(c>100,70,34))
    c=c*(1-b)+236*b
    yn=np.clip((np.mgrid[0:H,0:W][0]/H-.5)/.5,0,1);c=c/(1-.66*yn*yn*(3-2*yn))
    o=np.dstack([np.clip(c,0,255)]*3+[a*255]).astype(np.uint8);im=Image.fromarray(o,'RGBA').resize((900,1075),Image.LANCZOS)
    if esc!=1:
        q=im.resize((int(900*esc),int(1075*esc)),Image.LANCZOS);im=Image.new('RGBA',(900,1075));im.paste(q,((900-q.width)//2,1075-q.height))
    im.save(saida);return im
