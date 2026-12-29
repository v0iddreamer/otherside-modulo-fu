# curvas e tamanho do quadro
import numpy as np,cv2,sys,math
from PIL import Image
S=2;W,H=900*S,1075*S
def cr(pts,fecha=False,n=14):
    p=np.array(pts,float)
    q=p if fecha else np.vstack([2*p[0]-p[1],p,2*p[-1]-p[-2]]);out=[];N=len(p) if fecha else len(p)-1
    for i in range(N):
        a,b,c,d=(q[(i-1)%len(q)],q[i],q[(i+1)%len(q)],q[(i+2)%len(q)]) if fecha else q[i:i+4]
        t=np.linspace(0,1,n,endpoint=False)[:,None];out.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t**2+(3*b-a-3*c+d)*t**3))
    o=np.vstack(out);return o if fecha else np.vstack([o,p[-1]])
