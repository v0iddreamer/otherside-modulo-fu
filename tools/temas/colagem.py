# peças da Colagem: Caderno (folha pautada, furo de espiral, caneta e marca-texto), Jornal (recorte de tesoura, fios de paginação,
# retícula) e Creme (tira de papel rasgada na ponta)
import numpy as np
r=np.random.default_rng(8);O='../../styles/leque/'
P=lambda a,z='Z':'M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in a)+z
def svg(n,w,h,b):open(O+n+'.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" preserveAspectRatio="none">{b}</svg>')
def tremor(n,j,s=7):return np.convolve(r.normal(0,1,n+s-1),np.ones(s)/s,'valid')*j
def lado(p,q,n,j):
    p,q=np.array(p,float),np.array(q,float);t=np.linspace(0,1,n)[:,None];d=q-p;m=np.array([-d[1],d[0]])/np.hypot(*d);k=tremor(n,j);k[0]=k[-1]=0
    return p+t*d+m*k[:,None]
def rasgo(p,q,n,j):
    # rasgo de papel: onda larga mais fiapo
    p,q=np.array(p,float),np.array(q,float);t=np.linspace(0,1,n)[:,None];d=q-p;m=np.array([-d[1],d[0]])/np.hypot(*d)
    k=tremor(n,j*3,9)+r.uniform(-j*.5,j*.5,n);return p+t*d+m*k[:,None]
# ---------- caderno
AZ='#6f9bd8';VM='#e2596c'
def espiral_v(w,h,passo,x=16):
    # beira arrancada da espiral: cada furo rompeu até a borda
    o=[];y=0
    while y<h-2:
        c=min(y+passo/2,h)
        a=passo*.2
        o+=[(2+r.uniform(0,3),y),(1+r.uniform(0,3),c-a-1),(x-6,c-a*.7),(x,c-a),(x+5,c),(x,c+a),(x-7,c+a*.5+r.uniform(-1,1)),(1+r.uniform(0,3),c+a+1)]
        y+=passo
    return o+[(3,h)]
def folha(n,w,h,passo,topo,linhas,marg):
    if topo:
        b=[(y,x) for x,y in espiral_v(h,w,passo)];corpo=b+list(lado((w-2,8),(w-4,h-3),12,1.2))+list(lado((w-4,h-3),(3,h-4),16,1.4))
    else:
        b=espiral_v(w,h,passo);corpo=b[::-1]+list(lado((8,3),(w-4,2),18,1))+list(lado((w-4,2),(w-2,h-4),6,.8))+list(lado((w-2,h-4),(8,h-2),18,1))
    d=P(corpo);g=''.join(f'M0 {y}H{w}' for y in linhas)
    svg(n,w,h,f'<clipPath id="c"><path d="{d}"/></clipPath><path d="{d}" fill="#fbfcfa"/><g clip-path="url(#c)" fill="none" stroke-width="1.6"><path d="{g}" stroke="{AZ}" opacity=".5"/>'+(f'<path d="M{marg} 0V{h}" stroke="{VM}" opacity=".6"/>' if marg else '')+f'</g><path d="{d}" fill="none" stroke="#8a93a8" stroke-width="1.6" opacity=".75"/>')
for i in range(3):folha(f'caderno-tira-{i}',440,84,[21,28,16.8][i],0,[68],34)
folha('caderno-folha',520,380,26,1,range(66,380,34),0)
folha('caderno-ficha',240,170,17,1,[],0)
folha('caderno-linha',500,86,28.6,0,[76],30)
folha('caderno-fala',1500,280,40,0,[252],64)
def marca(n,w,h,k,op):
    # marca-texto: passadas largas de ponta chanfrada que se sobrepõem um pouco
    s='';hh=h/k
    for i in range(k):
        y=i*hh;e=hh*.16;a=lado((r.uniform(1,7),y-e*(i>0)),(w-r.uniform(1,9),y-e*(i>0)+r.uniform(0,2)),24,.9);b=lado((w-r.uniform(4,14),y+hh),(r.uniform(3,12),y+hh+r.uniform(-1,1)),24,.9)
        s+=f'<path d="{P(list(a)+list(b))}" opacity="{op}"/>'
    svg(n,w,h,s)
marca('caderno-marca',400,40,2,.8);marca('caderno-marca-1',400,24,1,.95)
def caneta(n,w,h,cor,voltas=2,esp=2.4,mar=4):
    s=''
    for i in range(voltas):
        z=lambda:r.uniform(0,mar);p=[(z(),z()),(w-z(),z()),(w-z(),h-z()),(z(),h-z())]
        for a in range(4):s+=P(lado(p[a],p[(a+1)%4],16,1.1),'')
    svg(n,w,h,f'<path d="{s}" fill="none" stroke="{cor}" stroke-width="{esp}" stroke-linecap="round" vector-effect="non-scaling-stroke"/>')
caneta('caderno-caixa',400,36,'#22357f')
# rabisco de caneta (PM): vaivém apertado
x=np.arange(0,412,4.2);svg('caderno-rabisco',400,24,f'<path d="{P([(a+r.uniform(-1.5,1.5),(2 if i%2 else 22)+r.uniform(-2,2)) for i,a in enumerate(x)],"")}" fill="none" stroke="#000" stroke-width="3" stroke-linejoin="round"/>')
# círculo de caneta vermelha (Crise)
t=np.linspace(-.4,2*np.pi*1.35,120);k=1+tremor(120,.04)-t*.012
svg('caderno-circulo',260,70,f'<path d="{P(np.c_[130+124*np.cos(t)*k,35+30*np.sin(t)*k],"")}" fill="none" stroke="#d8263f" stroke-width="2.4" vector-effect="non-scaling-stroke" stroke-linecap="round"/>')
# sublinhado
svg('caderno-risco',400,16,f'<path d="{P(lado((2,6),(396,4),24,1.6),"")}{P(lado((390,9),(14,12),24,1.6),"")}" fill="none" stroke="#22357f" stroke-width="3" stroke-linecap="round"/>')
# rabisco grande de marca-texto atrás do herói
def vaivem(n,w,h,k,esp):
    a=[(w*(.12 if i%2 else .9)+r.uniform(-w*.09,w*.09),h*(.06+.88*i/k)+r.uniform(-8,8)) for i in range(k+1)]
    s=f'M{a[0][0]:.0f} {a[0][1]:.0f}'
    for i in range(1,len(a)):
        p,q=a[i-1],a[i];v=26 if i%2 else -26;s+=f'C{p[0]+v:.0f} {p[1]+h/k*.55:.0f} {q[0]+v*3:.0f} {q[1]-h/k*.5:.0f} {q[0]:.0f} {q[1]:.0f}'
    svg(n,w,h,f'<path d="{s}" fill="none" stroke="#000" stroke-width="{esp}" stroke-linejoin="round" stroke-linecap="square"/>')
vaivem('caderno-vaivem',700,900,15,50)
# ---------- jornal: tesoura reta, fios de paginação
PJ='#e6e2d6';TT='#1a1816'
def recorte(n,w,h,q,fill,fios=(),extra=''):
    d=P([p for i in range(4) for p in lado(q[i],q[(i+1)%4],8,.7)])
    f=''.join(f'<path d="M{x0} {y}H{x1}" stroke-width="{e}"/>' for x0,x1,y,e in fios)
    svg(n,w,h,f'<clipPath id="c"><path d="{d}"/></clipPath><path d="{d}" fill="{fill}"/><g clip-path="url(#c)"><g stroke="{TT}">{f}</g>{extra}</g><path d="{d}" fill="none" stroke="{TT}" stroke-width="1" opacity=".35"/>')
QT=[[(3,5),(438,2),(436,81),(5,78)],[(5,2),(436,5),(438,79),(2,82)],[(2,4),(437,3),(434,82),(6,80)]]
for i,q in enumerate(QT):recorte(f'jornal-tira-{i}',440,84,q,PJ,[(14,426,9,4),(14,426,15,1.2),(14,426,73,1.2)])
recorte('jornal-escolhida',440,120,[(3,7),(437,2),(435,116),(6,112)],TT,(),f'<path d="M14 12H426M14 106H426" stroke="{PJ}" stroke-width="1.6"/><path d="M14 18H426" stroke="{PJ}" stroke-width="4"/>')
def coluna(x,y,w,n):
    # corpo de notícia: linhas miúdas, só na beira
    s=''
    for i in range(n):
        a=x
        while a<x+w-3:
            l=min(r.uniform(5,17),x+w-a);s+=f'M{a:.1f} {y+i*7}h{l:.1f}';a+=l+3
    return f'<path d="{s}" stroke="{TT}" stroke-width="2.6" opacity=".22"/>'
recorte('jornal-folha',700,480,[(4,8),(696,3),(692,476),(7,472)],PJ,[(22,678,20,6),(22,678,28,1.4),(22,678,458,1.4)])
recorte('jornal-ficha',240,170,[(3,4),(237,2),(235,167),(5,165)],PJ,[(12,228,160,1.2)])
recorte('jornal-linha',500,86,[(4,3),(497,5),(495,83),(2,81)],PJ,[(12,488,10,1.2)])
recorte('jornal-chefe',600,150,[(3,6),(597,3),(594,146),(6,143)],PJ,[(16,584,13,6),(16,584,21,1.4),(16,584,138,1.4)])
recorte('jornal-topo',900,100,[(3,5),(897,3),(895,96),(5,95)],PJ,[(14,886,12,5),(14,886,20,1.4),(14,886,82,1.4),(14,886,89,4)])
recorte('jornal-fala',1500,280,[(4,9),(1496,3),(1492,276),(8,272)],PJ,[(26,1474,20,6),(26,1474,29,1.4),(26,1474,262,1.4)])
recorte('jornal-sala',120,120,[(4,6),(117,3),(114,116),(6,114)],PJ,[(10,110,13,3)])
# retícula redonda atrás do herói
def reticula(n,w,h,p):
    s=''
    for j,y in enumerate(np.arange(0,h,p/2)):
        for x in np.arange((j%2)*p/2,w,p):
            q=1.08-np.hypot((x-w/2)/(w/2),(y-h/2)/(h/2))
            if q>.05:a=min(p*.62,p*.78*q**.65);s+=f'M{x-a:.1f} {y:.1f}a{a:.1f} {a:.1f} 0 1 0 {2*a:.1f} 0a{a:.1f} {a:.1f} 0 1 0 {-2*a:.1f} 0Z'
    svg(n,w,h,f'<path d="{s}"/>')
reticula('jornal-reticula',760,760,30)
# fim da tinta na vida: a barra some em pontos
s=''
for x in np.arange(0,120,6):
    for j,y in enumerate(np.arange(0,31,6)):
        a=4.6*(1-x/118)**.7;s+=f'M{x+(j%2)*3-a:.1f} {y:.1f}a{a:.1f} {a:.1f} 0 1 0 {2*a:.1f} 0a{a:.1f} {a:.1f} 0 1 0 {-2*a:.1f} 0Z'
svg('jornal-pontos',120,30,f'<path d="{s}"/>')
# ---------- creme: ponta rasgada da tira da vida (máscara: colorido e fibra branca)
ys=np.linspace(0,40,15);b=14+np.convolve(r.normal(0,1,19),np.ones(5)/5,'valid')*9
svg('creme-ponta',34,40,f'<path d="{P([(-1,-1)]+[(a,y) for a,y in zip(b,ys)]+[(-1,41)])}"/>')
f=b+4+r.uniform(0,6,15);svg('creme-fibra',34,40,f'<path d="{P([(-1,-1)]+[(a,y) for a,y in zip(f,ys)]+[(-1,41)])}"/>')

folha('caderno-janela',900,700,30,1,[],0)
recorte('jornal-janela',900,700,[(4,8),(896,3),(892,696),(7,692)],PJ,[(24,876,18,6),(24,876,26,1.4),(24,876,680,1.4)])
recorte('jornal-obs',520,600,[(4,6),(516,4),(514,596),(6,594)],PJ,[(14,506,586,1.4)])
