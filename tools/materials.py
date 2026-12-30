"""Synthesize seamless cloth, paper pulp and brushed grain from a seeded yarn field."""
from pathlib import Path
from PIL import Image
import numpy as np
root=Path(__file__).resolve().parent.parent/'public'
r = np.random.default_rng(74214)
N=1536
def field(w=1, h=None):
    """Periodic, interpolated fibres at the requested scale."""
    rows,cols = round(N/(h or w)),round(N/w)
    grid=r.standard_normal((rows,cols)).astype('f')
    def interpolate(a,n):
        x=np.arange(N,dtype='f')*n/N
        i=x.astype('i')
        t=(x-i).astype('f')
        t=t*t*(3-2*t)
        return a[:,i]*(1-t) + a[:,(i+1)%n]*t
    return interpolate(interpolate(grid,cols).T,rows).T
def grain(name,a):
    im=Image.fromarray(a.clip(0,255).astype('uint8'))
    im.save(root/(name+'.webp'),quality=91,method=5)
Y,X=np.indices((N,N),dtype='f')
u=(X+field(40)*1.8+field(12)*.69+field(2,12)*.45+field(3)*.22)*np.pi*224/N
v=(Y+field(40)*1.8+field(12)*.63+field(9,2)*.48+field(3)*.22)*np.pi*244/N
# Rounded, alternately occluded warp and weft with off-axis overhead light.
warp=(np.cos(u)**2)**.45
weft=(np.cos(v)**2)**.45
over=(np.tanh(5*np.cos(u)*np.cos(v))+1)*.5
warp *= 1+.22*field(2,22)+.13*field(1,5)
weft *= 1+.21*field(22,2)+.13*field(6,1)
z=warp*over+weft*(1-over)
light=62*(z-.65)+54*(np.roll(z,-1,0)-np.roll(z,1,0))+21*(np.roll(z,-1,1)-np.roll(z,1,1))
light+=field(116)*3.1+field(39)*4.3+field(13)*5+field(3)*6
light+=field(66,3)*6+field(2,55)*6+field()*24+field(1,4)*9+field(4,1)*7
# Loose, thin flecks catching light across the nap.
px=r.integers(0,N,49000)
py=r.integers(0,N,49000)
angle=r.random(len(px))*np.pi*2
length=r.uniform(.8,9,len(px))
v=r.normal(6,34,len(px))
for t in np.arange(0,9,.85):
    i=t<length
    light[(py[i]+t*np.sin(angle[i])).astype(int)%N,(px[i]+t*np.cos(angle[i])).astype(int)%N]+=v[i]
grain('linen',127+light-light.mean())
N=512
grain('pulp',128+field()*35+field(2)*21+field(5,1)*15+field(18)*7+field(40)*8)
grain('grain',128+field()*12+field(15,1)*18+field(42,1)*14+field(73,4)*7+field(24)*7+field(9)*6)
