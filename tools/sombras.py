"""Como as sombras da conversa foram feitas (styles/sombras). Fora do módulo publicado.

Etapa 1, recorte: python3 -c a partir da parte 1, com raw/<id>.jpg do Met (storage.googleapis.com/gcs-public-data--met/<id>/0.jpg)
e birefnet.onnx (BiRefNet-portrait, lançamentos do rembg). Etapa 2, enquadramento: rosto achado pelo YuNet, mesmo tamanho e lugar
em todos, ombro arredondado onde o quadro acaba e corpo que segue na sombra.
"""
import sys


def recorta(ids):
    import onnxruntime as ort,numpy as np,sys,time,os
    from PIL import Image
    o=ort.SessionOptions();o.enable_cpu_mem_arena=False;o.enable_mem_pattern=False
    s=ort.InferenceSession('birefnet.onnx',o,providers=['CPUExecutionProvider'])
    n=s.get_inputs()[0].name
    for i in ids:
        if os.path.exists(f'mask/{i}.png'): continue
        t=time.time()
        im=Image.open(f'raw/{i}.jpg').convert('RGB');w,h=im.size;im=im.crop((int(w*.03),int(h*.03),int(w*.97),int(h*.97)));im.save(f'mask/{i}.jpg',quality=95)
        a=np.asarray(im.resize((1024,1024),Image.BILINEAR),np.float32)/255
        a=((a-[.485,.456,.406])/[.229,.224,.225]).transpose(2,0,1)[None].astype(np.float32)
        o=s.run(None,{n:a})[-1].squeeze();o=1/(1+np.exp(-o))
        Image.fromarray((o*255).astype(np.uint8)).resize(im.size,Image.BICUBIC).save(f'mask/{i}.png')
        print(i,round(time.time()-t,1),flush=True)


def enquadra():
    import cv2,numpy as np,json
    from PIL import Image
    G=[('menino','436588'),('menina','437448'),('rapaz','438603'),('moca','437879'),('homem','437392'),('mulher','437531'),('idoso','436260'),('idosa','436028'),
    ('encapuzado','440840'),('guarda','437416'),('nobre','436621'),('dama','437325'),('clerigo','437823'),('curandeira','436986'),('erudito','437610'),('feiticeira','437332'),('trabalhador','438407'),('musico','505722'),('andarilha','437412')]
    W,H=900,1075;CX,CY,FH=450,470,235
    info={};LARGO={'encapuzado':190,'moca':60,'devota':40}
    for nome,i in G:
        im=cv2.imread(f'mask/{i}.jpg');m=cv2.imread(f'mask/{i}.png',0)
        h,w=im.shape[:2];k=640/max(h,w);s=cv2.resize(im,None,fx=k,fy=k)
        d=cv2.FaceDetectorYN.create('yunet.onnx','',(s.shape[1],s.shape[0]),.3);_,f=d.detect(s)
        if f is None: print('sem rosto',nome,i);continue
        f=max(f,key=lambda r:r[2]*r[3]*r[-1])/k
        x,y,fw,fh=f[:4];cx,cy=x+fw/2,y+fh/2
        z=FH/max(fh,fw*1.25)
        A=np.float32([[z,0,CX-cx*z],[0,z,CY-cy*z]])
        g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)
        G2=cv2.warpAffine(g,A,(W,H),flags=cv2.INTER_AREA if z<1 else cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
        M=cv2.warpAffine(m,A,(W,H),flags=cv2.INTER_LINEAR)
        # só a maior peça
        # onde o quadro original acaba: ombro arredondado dos lados e o corpo segue para baixo, na sombra
        x0,x1=A[0,2],A[0,2]+w*z;yb=min(H,int(A[1,2]+h*z))
        if nome=='curandeira': M[790:]=0;G2[790:]=G2[789]
        P=140;K=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(151,151))
        big=cv2.copyMakeBorder(M,P,P,P,P,cv2.BORDER_CONSTANT,value=0)
        if yb<H: big[P+yb-6:]=big[P+yb-8]
        else: big[P+H:]=big[P+H-1]
        ab=cv2.GaussianBlur(cv2.morphologyEx(big,cv2.MORPH_OPEN,K),(5,5),0)[P:P+H,P:P+W]
        xx=np.arange(W)[None,:].astype(np.float32);yy=np.arange(H)[:,None]
        e0,e1=max(x0,0),min(x1,W)
        if nome!='encapuzado':
            te=(M[540:min(yb-10,H),int(min(e0+4,W-1))]>128).sum()>30;td=(M[540:min(yb-10,H),int(max(e1-5,0))]>128).sum()>30
            perto=(((xx-e0<130)&te)|((e1-xx<130)&td))&(yy>540)
            M=np.where(perto,np.minimum(M,ab),M).astype(np.uint8)
        pes=np.where((M>128).sum(1)>60)[0][-1]
        if pes<H-3:
            r=pes-8;q=min(H-r,260)
            row=G2[r-6:r].mean(0,keepdims=True);row=cv2.GaussianBlur(row,(301,1),0)
            f2=np.clip((np.arange(H-r)[:,None])/q,0,1)
            G2=G2.astype(np.float32);G2[r-230:r]*=np.linspace(1,.3,230)[:,None]**1.2;bl=np.repeat(row,H-r,0)*.3**1.2*(1-f2)**1.5
            G2[r:]=bl;G2=np.clip(G2,0,255).astype(np.uint8)
            on=np.where(M[r-8]>128)[0];a0,a1=on[0],on[-1]
            for y in range(r-4,H):
                c=LARGO.get(nome,26)*(1-np.exp(-(y-r+4)/(90 if nome not in LARGO else 150))); M[y]=(np.clip((np.arange(W)-(a0-c))/2+.5,0,1)*np.clip(((a1+c)-np.arange(W))/2+.5,0,1)*255)
        n,lab,st,_=cv2.connectedComponentsWithStats((M>40).astype(np.uint8));b=1+np.argmax(st[1:,4]);M=np.where(cv2.dilate((lab==b).astype(np.uint8),np.ones((5,5)))>0,M,0).astype(np.uint8)
        # tons iguais em todas: percentis dentro da figura e contraste local leve
        v=G2[(M>200)&(np.arange(H)[:,None]<pes-10)];lo,hi=np.percentile(v,[1,99.3]);t=np.clip((G2.astype(np.float32)-lo)/(hi-lo),0,1)
        med=np.median(t[(M>200)&(np.arange(H)[:,None]<pes-10)]);t=t**np.clip(np.log(.30)/np.log(max(med,.02)),.45,1.6)
        t=cv2.createCLAHE(1.6,(6,6)).apply((t*255).astype(np.uint8))
        if pes<H-3:
            z0=pes-8;t[z0:]=cv2.GaussianBlur(t,(0,0),12)[z0:]
        pe=[r for r in np.where(M.max(1)>128)[0]][-1]
        info[nome]=dict(olho=round(float((f[5]+f[7])/2*z+A[1,2])),z=round(float(z),2),pe=int(pe),topo=int(np.where(M.max(1)>128)[0][0]),esq=int((M[:,0]>128).sum()),dir=int((M[:,-1]>128).sum()))
        Image.merge('LA',[Image.fromarray(t),Image.fromarray(M)]).convert('RGBA').save(f'out/{nome}.webp',quality=82,method=5)
    print(json.dumps(info).replace('}, ','},\n'))
    C=8;o=Image.new('RGB',(C*250,3*300),(130,120,110))
    for k,(n,_) in enumerate(G):
        try:a=Image.open(f'out/{n}.webp')
        except: continue
        a.thumbnail((250,298));o.paste(a,(k%C*250,k//C*300),a)
    o.save('prep.jpg')


if __name__ == '__main__':
    recorta(sys.argv[2:]) if sys.argv[1] == 'recorta' else enquadra()
