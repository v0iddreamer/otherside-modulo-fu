# peças grandes do Mangá: janela, balão de fala, faixa de aviso, cartões do OBS. Roda depois de manga.py
exec(open('manga.py').read())
O='../../styles/leque/manga-'
def dots(w,h,cx,cy,R,ink,p=13):
    # retícula que nasce num canto e some: pontos que encolhem
    s=''
    for j,y in enumerate(np.arange(0,h,p/2)):
        for x in np.arange((j%2)*p/2,w,p):
            q=1-np.hypot((x-cx)/R,(y-cy)/R)
            if q>.06:s+=f'M{x-(a:=p*.56*q**.7):.1f} {y:.1f}a{a:.1f} {a:.1f} 0 1 0 {2*a:.1f} 0a{a:.1f} {a:.1f} 0 1 0 {-2*a:.1f} 0Z'
    return f'<path d="{s}" fill="{ink}"/>'
def grande(n,w,h,pts,fill,ink,esp,dot=None,out=None):
    c=np.mean(pts,0);z=lambda k:[np.array(p)+np.sign(c-np.array(p))*k for p in pts]
    b=''
    if out:b+=f'<path d="{P(poly(pts,1.6,40))}" fill="{out}"/>'
    e=esp if out else 0
    i=P(poly(z(e+esp),1.4,40))
    b+=f'<path d="{P(poly(z(e),2,40))}" fill="{ink}"/><path d="{i}" fill="{fill}"/>'
    if dot:b+=f'<clipPath id="c"><path d="{i}"/></clipPath><g clip-path="url(#c)">{dot}</g>'
    svg(n,w,h,b)
grande('janela',900,700,[(4,8),(895,3),(890,696),(8,690)],K,W,6,dots(900,700,900,0,170,'#3a3a3a')+dots(900,700,0,700,170,'#3a3a3a'),K)
grande('caixa',700,300,[(3,8),(697,3),(690,297),(8,291)],K,W,4.5,dots(700,300,700,0,110,'#3a3a3a'),K)
grande('ficha',700,260,[(4,9),(696,3),(690,256),(8,252)],W,K,6)
grande('dado',420,170,[(3,10),(417,3),(411,167),(8,162)],W,K,5)
grande('sala',120,120,[(5,9),(116,4),(112,115),(8,112)],K,W,4,None,K)
grande('sala-c',120,120,[(5,9),(116,4),(112,115),(8,112)],W,K,5)
grande('quadro-k',240,158,[(4,5),(236,3),(234,152),(6,155)],K,W,3.5,None,K)
grande('quadro',520,600,[(4,6),(516,4),(514,596),(6,594)],W,K,7)
# balão de fala: oval espremida de mangá com rabicho para quem fala (a caixa é espelhada quando ele está à direita)
def balao(n,w,h,rab):
    t=np.linspace(0,2*np.pi,90,endpoint=False);m=2/5.2
    f=lambda k:[(w/2+(w/2-14-k)*np.sign(np.cos(a))*abs(np.cos(a))**m,h/2+22+(h/2-34-k)*np.sign(np.sin(a))*abs(np.sin(a))**m) for a in t]
    j=np.convolve(np.r_[x:=r.normal(0,1,90),x[:8]],np.ones(9)/9,'valid')[:90]*3
    a=np.array(f(0))+np.c_[j*0,j];b=np.array(f(8))+np.c_[j*0,j*.6]
    tail=lambda k:f'M{w-300+k*1.4} 90Q{w-190} {50+k} {w-60-k*2.6} {4+k*2.4}Q{w-130-k*.8} 70 {w-170-k*1.4} 100Z' if rab else ''
    svg(n,w,h,f'<path d="{P(a)}{tail(0)}" fill="{K}"/><path d="{P(b)}{tail(8)}" fill="{W}"/>')
balao('balao',1500,360,1);balao('narra',1500,300,0)
