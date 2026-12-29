import numpy as np,os
D='/tmp/mh/makehuman-master/makehuman/data/'
V=[];G={};g=None
for l in open(D+'3dobjs/base.obj'):
    p=l.split()
    if not p:continue
    if p[0]=='v':V.append([float(a) for a in p[1:4]])
    elif p[0]=='g':g=p[1];G.setdefault(g,[])
    elif p[0]=='f':G[g].append([int(a.split('/')[0])-1 for a in p[1:]])
V=np.array(V)
def alvo(n):
    d=np.zeros_like(V)
    for l in open(D+'targets/'+n+'.target'):
        p=l.split()
        if len(p)==4 and p[0][0]!='#':d[int(p[0])]=[float(a) for a in p[1:]]
    return d
def corpo(mix,extra={},bracos=42):
    v=V.copy()
    for (sexo,idade),w in mix.items():
        for r in('african','asian','caucasian'):v+=w/3*alvo(f'macrodetails/{r}-{sexo}-{idade}')
        v+=w*alvo(f'macrodetails/universal-{sexo}-{idade}-averagemuscle-averageweight')
    for n,w in extra.items():v+=w*alvo(n)
    J=lambda n:v[sorted({i for f in G['joint-'+n] for i in f})].mean(0)
    s=J('l-shoulder');e=J('l-elbow');n=J('neck');h=J('head');olho=J('l-eye')
    # braços para baixo
    for sg,sx in((1,s),(-1,s*[-1,1,1])):
        x=sg*v[:,0];t=np.clip((x-s[0]*.72)/(s[0]*.55),0,1)*(v[:,1]<s[1]+1.2)*(v[:,1]>s[1]-9);t=t*t*(3-2*t)
        a=-np.deg2rad(bracos)*t*sg;c=np.cos(a);q=np.sin(a);dx=v[:,0]-sx[0];dy=v[:,1]-sx[1]
        on=x>0;v[on,0]=(sx[0]+dx*c-dy*q)[on];v[on,1]=(sx[1]+dx*q+dy*c)[on]
    return v,dict(ombro=s,cotovelo=e,pescoco=n,cabeca=h,olho=olho)
