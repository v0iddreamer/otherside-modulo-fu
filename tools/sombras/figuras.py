# conjunto de silhuetas de lado: base de proporção + cabelo e uma peça por função, tudo em planos chapados
import sys;sys.path.insert(0,__import__('os').path.dirname(__file__))
import chapada as C
from chapada import *
PELE,CAB,ROUPA,CLARO,MEIO,ESC=106,46,72,206,96,40
BASE=dict(guarda='homem',nobre='homem',dama='mulher',clerigo='idoso',curandeira='mulher',erudito='homem',feiticeira='mulher',trabalhador='homem',musico='rapaz',andarilha='moca',encapuzado='homem')
# cabelo e o que vai na cabeça: unidades da altura do crânio, origem na linha dos olhos
CURTO=[[(.82,-.6),(.86,-.9),(.6,-1.13),(.1,-1.2),(-.5,-1.12),(-.98,-.72),(-1.06,-.1),(-.9,.45),(-.66,.74)],[(-.66,.74),(-.42,.55),(-.28,.22)],[(-.28,.22),(-.1,.02),(.08,.26)],[(.08,.26),(.2,-.15),(.44,-.38),(.82,-.6)]]
LONGO=[[(.84,-.58),(.82,-.92),(.4,-1.18),(-.3,-1.2),(-.95,-.86),(-1.18,-.1),(-1.16,.7),(-1.1,1.4)],[(-1.1,1.4),(-.6,1.62),(0,1.42)],[(0,1.42),(.16,.9),(.16,.3),(.36,-.2),(.84,-.58)]]
SOLTO=[[(.86,-.32),(1.02,-.6),(.86,-.94)],[(.86,-.94),(.72,-1.2),(.34,-1.2)],[(.34,-1.2),(0,-1.36),(-.4,-1.16)],[(-.4,-1.16),(-.86,-1.1),(-1.02,-.6)],[(-1.02,-.6),(-1.2,-.16),(-1.0,.34),(-.7,.7)],[(-.7,.7),(-.36,.5),(-.25,.2)],[(-.25,.2),(-.05,0),(.1,.24)],[(.1,.24),(.26,-.2),(.5,-.26),(.86,-.32)]]
PRESO=[[(.84,-.56),(.84,-.9),(.45,-1.16),(-.2,-1.2),(-.8,-.96),(-1.04,-.4),(-.96,.1),(-.72,.5)],[(-.72,.5),(-.4,.36),(-.2,.02)],[(-.2,.02),(.1,.02),(.3,-.2),(.84,-.56)]]
FRANJA=[[(.9,-.18),(.98,-.5),(.82,-.92),(.4,-1.18),(-.2,-1.2),(-.86,-.98),(-1.04,-.4),(-.98,.1),(-.72,.5)],[(-.72,.5),(-.4,.36),(-.22,.04)],[(-.22,.04),(.02,.02),(.12,.3)],[(.12,.3),(.26,-.02),(.5,-.2),(.9,-.18)]]
JOVEM=[[(.98,-.34),(1.08,-.66),(.84,-1.04),(.36,-1.3),(-.3,-1.26),(-.88,-.96),(-1.08,-.4),(-1.0,.2),(-.72,.66)],[(-.72,.66),(-.42,.5),(-.28,.2)],[(-.28,.2),(-.1,.0),(.06,.2)],[(.06,.2),(.2,-.18),(.5,-.4),(.98,-.34)]]
BARBA=[[(.02,.12),(.2,.42),(.44,.50),(.68,.42),(.94,.48)],[(.94,.48),(.98,.82),(.9,1.25),(.60,1.74)],[(.60,1.74),(.24,1.4),(0,.86),(.02,.12)]]
BARBAC=[[(.04,.1),(.2,.44),(.46,.56),(.72,.46),(.98,.5)],[(.98,.5),(1.02,.8),(.9,1.12)],[(.9,1.12),(.5,1.06),(.14,.74),(.04,.1)]]
COROA=[[(-.2,-.32),(-.62,-.5),(-.94,-.4),(-1.04,-.02),(-.97,.36),(-.72,.72)],[(-.72,.72),(-.42,.5),(-.3,.2)],[(-.3,.2),(-.12,.0),(.02,.3)],[(.02,.3),(.1,.0),(-.2,-.32)]]
bola=lambda x,y,r,q=1.:[[(x+r*q*math.cos(t),y+r*math.sin(t)) for t in np.linspace(0,6.283,17)]]
def faixa(p,w):  # tira de largura constante sobre uma curva
    q=cr(p,n=14);d=np.gradient(q,axis=0);d/=np.linalg.norm(d,axis=1)[:,None]+1e-6;n=np.stack([-d[:,1],d[:,0]],1)*w/2;return [[tuple(z) for z in np.vstack([q+n,(q-n)[::-1]])]]
def reta(s):return s
# roupa: x a partir do meio do pescoço, y a partir da gola, em pontos do quadro
GOLA=[([[(-150,50),(-136,-26),(-64,-60),(4,-24),(66,-40),(122,-22),(142,42)],[(142,42),(86,104),(-8,122),(-94,96),(-150,50)]],MEIO)]
CAPUZB=[([[(-150,40),(-168,-50),(-116,-112),(-40,-96),(10,-40),(20,20)],[(20,20),(-60,70),(-150,40)]],44),([[(-160,44),(-140,-20),(-70,-10),(0,60)],[(0,60),(-70,104),(-160,44)]],MEIO),([[(136,40),(120,-24),(70,-30),(0,60)],[(0,60),(76,98),(136,40)]],54)]
V=[([[(-110,-10),(-76,-52),(-30,10),(6,120)],[(6,120),(-70,96),(-110,-10)]],MEIO),([[(112,-6),(80,-40),(40,14),(6,120)],[(6,120),(76,92),(112,-6)]],50)]
ALTA=[([[(-140,60),(-196,-60),(-176,-170)],[(-176,-170),(-96,-70),(-20,0),(20,120)],[(20,120),(-70,110),(-140,60)]],MEIO),([[(130,50),(150,-20),(132,-66)],[(132,-66),(70,0),(20,120)],[(20,120),(86,100),(130,50)]],50)]
MANTO=[([[(-104,-16),(-210,40),(-330,130),(-400,280),(-420,470)],[(-420,470),(-90,470)],[(-90,470),(-60,260),(20,110),(-104,-16)]],MEIO),([[(100,-14),(190,40),(280,130),(320,280),(330,470)],[(330,470),(40,470)],[(40,470),(60,260),(20,110),(100,-14)]],48)]
LENCO=[([[(-150,60),(-150,-30),(-70,-70),(10,-40),(84,-56),(140,-20),(150,50)],[(150,50),(60,150),(-40,150),(-150,60)]],128)]
alca=lambda t:(faixa([(-190,60),(-60,190),(70,340),(150,480)],44),t)
D=dict(
 menino=dict(cab=[(SOLTO,CAB)],roupa=CAPUZB,esc=.86),
 menina=dict(tras=[([[(-.7,-.55),(-1.3,-.72),(-1.7,-.2),(-1.66,.6),(-1.86,1.2)],[(-1.86,1.2),(-1.3,1.1),(-1.06,.4),(-.84,-.1),(-.7,-.55)]],CAB)],cab=[(FRANJA,CAB),(faixa([(-.98,-.66),(-.86,-.4),(-.94,-.12)],.16),170)],roupa=GOLA,esc=.86),
 rapaz=dict(cab=[(JOVEM,CAB)],roupa=V,esc=.96),
 moca=dict(tras=[([[(-.5,-.95),(-1.1,-1.3),(-1.62,-.8),(-1.6,.2),(-1.36,1.1),(-1.5,1.7)],[(-1.5,1.7),(-1.02,1.3),(-1.02,.4),(-1.06,-.3),(-.5,-.95)]],CAB)],cab=[(PRESO,CAB)],roupa=V,esc=.96),
 homem=dict(cab=[(CURTO,CAB)],roupa=GOLA),
 mulher=dict(cab=[(LONGO,CAB)],roupa=GOLA),
 idoso=dict(cab=[(COROA,CLARO),(BARBA,CLARO)],roupa=MANTO,meia=1),
 idosa=dict(tras=[(bola(-1.12,-.62,.42),CLARO)],cab=[(PRESO,CLARO)],roupa=LENCO,meia=1),
 guarda=dict(cab=[([[(.98,-.36),(.9,-.86),(.5,-1.22),(-.1,-1.3),(-.7,-1.12),(-1.1,-.6),(-1.14,.1),(-1.0,.8)],[(-1.0,.8),(-.5,.92),(.12,.86)],[(.12,.86),(.2,.3),(.3,-.1),(.98,-.36)]],178)],roupa=[([[(-124,24),(-112,-46),(0,-14),(100,-46),(110,24)],[(110,24),(60,76),(-8,90),(-76,74),(-124,24)]],128)],ombro=1,meia=1),
 nobre=dict(cab=[(CURTO,CAB),(faixa([(.90,-.60),(.3,-.72),(-.4,-.62),(-1.03,-.36)],.15),220)],roupa=ALTA),
 dama=dict(tras=[(bola(-.86,-1.06,.56,1.1),CAB),(faixa([(-.36,-1.3),(-.5,-.96),(-.86,-.66)],.13),220)],cab=[(PRESO,CAB),(bola(-.14,.5,.10,.8),232)],roupa=ALTA),
 clerigo=dict(cab=[(COROA,CLARO),([[(.42,-.98),(-.1,-1.12),(-.64,-.96),(-.94,-.6),(-1.0,-.36)],[(-1.0,-.36),(-.4,-.52),(.42,-.98)]],50)],roupa=MANTO[:0]+[(faixa([(-112,-20),(-60,110),(-44,470)],84),190),(faixa([(98,-20),(96,110),(110,470)],64),150)],meia=1),
 curandeira=dict(cab=[(PRESO,CAB),([[(.88,-.60),(.82,-.94),(.36,-1.2),(-.3,-1.22),(-.94,-.86),(-1.12,-.3),(-1.02,.22)],[(-1.02,.22),(-1.44,.5),(-1.66,1.06)],[(-1.66,1.06),(-1.1,.92),(-.78,.42)],[(-.78,.42),(-.34,-.06),(.24,-.40),(.88,-.60)]],188)],roupa=[alca(150)]+GOLA,meia=1),
 erudito=dict(cab=[(CURTO,CAB),(BARBAC,CAB),(faixa([(-.1,.0),(.3,-.04),(.62,-.04)],.07),30),(bola(.76,.03,.17,.72),236)],roupa=V),
 feiticeira=dict(tras=[([[(-.6,-.9),(-1.3,-.5),(-1.6,.4),(-1.5,1.4),(-1.9,2.2)],[(-1.9,2.2),(-1.1,2.1),(-.6,1.5),(-.6,-.9)]],CAB)],cab=[(LONGO,CAB)],roupa=ALTA,orbes=1),
 trabalhador=dict(cab=[(CURTO,CAB),([[(.92,-.52),(.92,-.96),(.5,-1.3),(-.1,-1.38),(-.72,-1.16),(-1.1,-.6),(-1.12,-.16)],[(-1.12,-.16),(-.2,-.4),(.92,-.52)]],150),(faixa([(.95,-.56),(.0,-.44),(-1.12,-.18)],.24),120)],roupa=[(faixa([(-150,20),(-120,170),(-116,470)],62),128),(faixa([(120,20),(130,170),(132,470)],50),104)]),
 musico=dict(alaude=1,cab=[(JOVEM,CAB)],roupa=[alca(170)]+V,esc=.98),
 andarilha=dict(mochila=1,cab=[(PRESO,CAB)],tras=[(bola(-1.06,-.1,.34),CAB)],roupa=LENCO,esc=.98),
 encapuzado=dict(cab=[([[(1.06,-.36),(1.02,-.92),(.62,-1.32),(.0,-1.46),(-.66,-1.36),(-1.42,-.92)],[(-1.42,-.92),(-1.24,-.42),(-1.16,.3),(-1.36,1.2)],[(-1.36,1.2),(-.6,1.74),(.44,1.66)],[(.44,1.66),(.5,1.0),(.44,.4),(.62,.0),(1.06,-.36)]],104),([[(1.06,-.36),(.66,-.5),(.26,-.1),(.16,.5),(.2,1.1),(.44,1.66)],[(.44,1.66),(.5,1.0),(.44,.4),(.62,.0),(1.06,-.36)]],36)],roupa=MANTO,sombra=1),
)
# os pares: a mesma peça de cada função, na outra versão
BASE.update(guardia='mulher',cleriga='idosa',curandeiro='homem',erudita='mulher',feiticeiro='homem',trabalhadora='mulher',musicista='moca',andarilho='homem',encapuzada='mulher')
MEDIO=[[(.84,-.58),(.84,-.92),(.5,-1.16),(-.2,-1.2),(-.9,-.9),(-1.12,-.2),(-1.08,.5),(-1.24,1.02)],[(-1.24,1.02),(-.7,1.02),(-.3,.7)],[(-.3,.7),(-.14,.2),(.1,-.1),(.4,-.36),(.84,-.58)]]
TRANCA=[[(-.7,.3),(-1.16,.5),(-1.34,1.1),(-1.22,1.7),(-1.36,2.2)],[(-1.36,2.2),(-.96,2.0),(-.82,1.3),(-.7,.3)]]
CAVANHA=[[(.04,.1),(.2,.44),(.46,.56),(.72,.46),(.98,.5)],[(.98,.5),(1.02,.86),(.84,1.36)],[(.84,1.36),(.5,1.1),(.14,.74),(.04,.1)]]
D.update(
 guardia=dict(D['guarda'],tras=[(TRANCA,CAB)]),
 cleriga=dict(cab=[(PRESO,CLARO),([[(.40,-1.14),(-.2,-1.28),(-.9,-1.02),(-1.24,-.3),(-1.2,.6),(-1.5,1.7)],[(-1.5,1.7),(-.7,1.86),(-.12,1.5)],[(-.12,1.5),(-.26,.7),(-.3,.0),(-.1,-.6),(.40,-1.14)]],60),(faixa([(.38,-1.12),(-.08,-.6),(-.27,.0),(-.24,.7),(-.12,1.46)],.12),190)],roupa=D['clerigo']['roupa'],meia=1),
 curandeiro=dict(D['curandeira'],cab=[(CURTO,CAB),D['curandeira']['cab'][1],(BARBAC,CAB)]),
 erudita=dict(tras=[(bola(-1.06,.28,.36),CAB)],cab=[(PRESO,CAB)]+D['erudito']['cab'][2:],roupa=V),
 feiticeiro=dict(cab=[(MEDIO,CAB),(CAVANHA,CAB)],roupa=ALTA,orbes=1),
 trabalhadora=dict(tras=[(TRANCA,CAB)],cab=[(PRESO,CAB)]+D['trabalhador']['cab'][1:],roupa=D['trabalhador']['roupa']),
 musicista=dict(alaude=1,cab=[(LONGO,CAB)],roupa=[alca(170)]+V,esc=.98),
 andarilho=dict(mochila=1,cab=[(CURTO,CAB),(BARBAC,CAB)],roupa=LENCO),
 encapuzada=dict(cab=D['encapuzado']['cab']+[([[(.44,.2),(.62,.5),(.5,1.0),(.66,1.6),(.52,2.2)],[(.52,2.2),(.26,1.7),(.2,1.0),(.44,.2)]],CAB)],roupa=MANTO,sombra=1),
)
def figura(n):
    d=D[n];b=BASE.get(n,n);A,pele,olho=C.carrega('q',b);LU=C.LU;corpo=suave(A&~pele,7);pl=suave(pele,1.6)
    ys,xs=np.where(pele[:420*S]);y0=ys.min()/S;ey=np.where(olho)[0].mean()/S;yt=ys<(ey-20)*S;cx=(xs[yt].min()+xs[yt].max())/2/S;U=ey-y0
    ca=np.where(corpo[:,int((cx-.05*U)*S)]>.5)[0].min()/S;mx=cx-.10*U
    tr=lambda a,b_:(cx+a*U,ey+b_*U);g=lambda x,y:(mx+x,ca+y);sv=lambda q,t:suave(poly(q,t),2.5)
    ln=np.where(corpo[840*S]>.5)[0];oE,oD=ln.min()/S,ln.max()/S;yy=np.mgrid[0:H,0:W][0]/S
    cam=[]
    if d.get('alaude'):cam+=[(sv(faixa([(oE+170,820),(oE+100,600),(oE+52,430)],46),lambda x,y:(x,y)),120),(sv(faixa([(oE+60,452),(oE+36,366)],66),lambda x,y:(x,y)),168)]+[(sv(faixa([(oE+8+k*7,400+k*26),(oE+88+k*7,378+k*26)],13),lambda x,y:(x,y)),210) for k in range(2)]
    if d.get('mochila'):cam+=[(sv([[(oE+40,1075),(oE-20,1000),(oE-28,800),(oE+10,690),(oE+130,690),(oE+140,1075)]],lambda x,y:(x,y)),96),(sv(faixa([(oE-24,668),(oE+150,646)],104),lambda x,y:(x,y)),150)]
    cam+=[(sv(q,tr),t) for q,t in d.get('tras',[])]
    if n=='menino':cam.append((sv(CAPUZB[0][0],g),44))
    cam+=[(corpo,ROUPA),(pl,PELE)];ip=len(cam)-1
    lim=np.maximum(corpo,(yy<ca+90)*1.)
    for q,t in (d['roupa'][1:] if n=='menino' else d['roupa']):
        if d['roupa'] is MANTO or n=='clerigo':m=sv(q,g)*corpo
        else:m=sv(q,g)*lim
        cam.append((m,t))
    for q,t in d['cab']:cam.append((sv(q,tr),t))
    if d.get('ombro'):
        for sx,ex in((1,oE),(-1,oD)):
            k=1. if sx>0 else .7;f=lambda a,b_,sx=sx,ex=ex,k=k:(ex+sx*a*k,b_);cam.append((sv([[(-20,900),(-22,800),(20,716),(96,684),(168,712)],[(168,712),(150,820),(90,890),(-20,900)]],f),112 if sx>0 else 150))
    if d.get('orbes'):
        for x,y,r in((1.6,-1.0,.17),(1.98,-.3,.11),(-1.5,-1.3,.13)):cam.append((sv([[(x,y-r*1.7),(x+r,y)],[(x+r,y),(x,y+r*1.7)],[(x,y+r*1.7),(x-r,y)],[(x-r,y),(x,y-r*1.7)]],tr),220))
    luz=suave(cv2.GaussianBlur(LU,(0,0),13*S)>56,9)*pl
    for v_ in(1,0):
        k_,lb_,st_,_=cv2.connectedComponentsWithStats(((luz>.5) if v_ else (pl>.5)&(luz<.5)).astype(np.uint8))
        for i_ in range(1,k_):
            if st_[i_,4]<(6000 if v_ else 3500)*S:luz[cv2.dilate((lb_==i_).astype(np.uint8),np.ones((19,19)))>0]=0 if v_ else 1
    luz=luz*pl*(.55 if d.get('meia') else .5 if d.get('sombra') else 1)
    aa=np.zeros((H,W),np.float32);so=aa.copy()
    for m,_ in cam:aa=np.maximum(aa,m)
    for i,(m,_) in enumerate(cam):
        if i!=ip:so=np.maximum(so,m*(1-pl) if i<ip else m)
    z=cv2.warpAffine(aa,np.float32([[1,0,-70*S],[0,1,44*S]]),(W,H),borderMode=cv2.BORDER_REPLICATE);fora=suave(np.clip(aa-z,0,1),12)
    luz=np.where(so>.5,fora,luz)
    im=compoe(cam,-1,f'/tmp/mh/r/L-{n}.png',1.,luz)
    # rosto no lugar que as travas de tamanho esperam: centro em 450, olhos em 442
    esc=d.get('esc',1.);fx=cx+.10*U;q=im.resize((round(900*esc),round(1075*esc)),Image.LANCZOS);o=Image.new('RGBA',(900,1075));o.paste(q,(round(450-fx*esc),1075-q.height));o.save(f'/tmp/mh/r/L-{n}.png')
    al=np.asarray(o)[...,3];return n,round(1075-q.height+ey*esc),int(np.where((al>127).sum(1)>3)[0].min())
if __name__=='__main__':
    for n in sys.argv[1:] or D:print(*figura(n))
