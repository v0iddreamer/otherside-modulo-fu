# peças de página de mangá: quadros com traço de pena, retícula, hachura, balão de grito e linhas de foco
import numpy as np
r=np.random.default_rng(3);O='t/'
def edge(p,q,n,j):
    p,q=np.array(p,float),np.array(q,float);t=np.linspace(0,1,n)[:,None];d=(q-p);nrm=np.array([-d[1],d[0]])/np.hypot(*d)
    k=np.convolve(r.normal(0,1,n+6),np.ones(7)/7,'valid')[:n];k[0]=k[-1]=0
    return p+t*d+nrm*(k*j)[:,None]
def poly(pts,j=1.6,n=14):return np.vstack([edge(pts[i],pts[(i+1)%len(pts)],n,j)[:-1] for i in range(len(pts))])
P=lambda a:'M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in a)+'Z'
def svg(n,w,h,b):open(O+n+'.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" preserveAspectRatio="none">{b}</svg>')
def quadro(n,w,h,pts,fill,ink='#111',esp=5):
    # contorno de pena: fora e dentro tremem em separado, então a linha engrossa e afina
    c=np.mean(pts,0);inn=[np.array(p)+np.sign(c-np.array(p))*esp for p in pts]
    svg(n,w,h,f'<path d="{P(poly(pts))}" fill="{ink}"/><path d="{P(poly(inn,1.3))}" fill="{fill}"/>')
W,K='#fbfaf6','#111'
for i,p in enumerate([[(4,6),(396,3),(393,95),(7,97)],[(6,3),(394,7),(397,96),(3,94)],[(3,5),(397,4),(394,97),(5,95)]]):
    quadro(f'cx{i}',400,100,p,W);quadro(f'cxk{i}',400,100,p,K,W,4)
quadro('chefe-m',600,150,[(5,5),(595,8),(575,143),(5,146)],W,esp=6)
quadro('lin-m',500,84,[(4,4),(496,4),(484,80),(4,80)],W,esp=4)
for i,p in enumerate([[(4,5),(236,3),(234,152),(6,155)],[(5,3),(235,5),(237,155),(4,152)]]):quadro(f'ficha{i}',240,158,p,W,esp=5)
# balão de grito
def grito(n,w,h,k,fill=W,rab=None,ink=K,esp=7):
    a=np.sort(np.linspace(0,2*np.pi,k,endpoint=False)+r.uniform(-.06,.06,k));o=[];i_=[]
    m=6.5/2
    def sup(t,rx,ry):c,s=np.cos(t),np.sin(t);q=(abs(c)**m+abs(s)**m)**(-1/m);return np.array([w/2+rx*q*c,h/2+ry*q*s])
    for j,t in enumerate(a):
        l=r.uniform(.90,1.0);o.append(sup(t,w/2*l-3,h/2*l-3));t2=(t+(a[(j+1)%k] if j<k-1 else a[0]+2*np.pi))/2;o.append(sup(t2,w/2*.865,h/2*.74))
    o=np.array(o)
    c=np.array([w/2,h/2]);inn=c+(o-c)*np.array([1-esp*2/w,1-esp*2.6/h])
    def cur(q):
        s=f'M{q[-1][0]:.1f} {q[-1][1]:.1f}'
        for z in range(0,len(q),2):
            v=q[z-1];p=q[z];e=q[z+1];m1=(v+p)/2+(c-(v+p)/2)*.03;m2=(e+p)/2+(c-(e+p)/2)*.03
            s+=f'Q{m1[0]:.1f} {m1[1]:.1f} {p[0]:.1f} {p[1]:.1f}Q{m2[0]:.1f} {m2[1]:.1f} {e[0]:.1f} {e[1]:.1f}'
        return s+'Z'
    svg(n,w,h,f'<path d="{cur(o)}" fill="{ink}"/><path d="{cur(inn)}" fill="{fill}"/>')
grito('grito',560,220,26);grito('grito2',560,220,24,K,ink=W,esp=5)
# linhas de foco: cunhas de pena que nascem na beira do quadro e param antes dos olhos
def foco(n,w,h,cx,cy,rx,ry,k,ink,bg):
    b=f'<rect width="{w}" height="{h}" fill="{bg}"/>';d=''
    t=0
    while t<2*np.pi:
        t+=r.uniform(.006,.034);l=r.uniform(.92,1.5);g=r.uniform(.0012,.0085);R=w
        q=lambda a,z:(cx+np.cos(a)*rx*z,cy+np.sin(a)*ry*z)
        (a,e),(f,g1),(h1,i1)=q(t,l),(cx+np.cos(t-g)*R,cy+np.sin(t-g)*R),(cx+np.cos(t+g)*R,cy+np.sin(t+g)*R)
        d+=f'M{a:.1f} {e:.1f}L{f:.1f} {g1:.1f}L{h1:.1f} {i1:.1f}Z'
    svg(n,w,h,b+f'<path d="{d}" fill="{ink}"/>')
foco('foco',1000,400,500,215,330,130,1,K,W);foco('foco-k',1000,400,500,215,330,130,1,W,K)
foco('foco-c',240,110,120,55,70,30,1,K,W);foco('foco-ck',240,110,120,55,70,30,1,W,K)
# vida: três jeitos de escurecer do mangá
d=''.join(f'M{x+r.uniform(-1.5,1.5):.1f} {21}L{x+9+r.uniform(-1,1):.1f} -1L{x+12.5+r.uniform(-1,1):.1f} -1L{x+4.5:.1f} 21Z' for x in np.arange(-14,560,8.5))
svg('hachura',560,20,f'<path d="{d}"/>')
