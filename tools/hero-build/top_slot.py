import numpy as np, math
from PIL import Image
from scipy import ndimage
import layers as LB, place_rgba as P
W,H=1925,817
SLOTS=LB.SLOTS
TARGET=560; MINC=500; CENTRE=(1483.0,95.0); CLEAR=20.0
def plate_mask(slot):
    s=SLOTS[slot]; yy,xx=np.mgrid[0:H,0:W]
    ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    u=(xx-s['cx'])*ca+(yy-s['cy'])*sa; v=-(xx-s['cx'])*sa+(yy-s['cy'])*ca
    return ((u/s['rx'])**2+(v/s['ry'])**2)<=1.0
PLATES=plate_mask('mid')|plate_mask('right')
DIST=ndimage.distance_transform_edt(~PLATES)
def arrays(slot,rgb,al,target,centre,shadow=0.12,sh_off=6,sh_blur=16):
    rgb,al=P.trim(rgb,al)
    h,w=al.shape
    x0,y0,x1,y1=P.mass_box(al)
    ext=max(x1-x0,y1-y0)
    k=target/max(ext,1e-3)
    nw,nh=max(2,int(round(w*k))),max(2,int(round(h*k)))
    r=np.asarray(Image.fromarray((np.clip(rgb,0,1)*255).astype(np.uint8)).resize((nw,nh),Image.LANCZOS)).astype(np.float32)/255.
    a=np.asarray(Image.fromarray((al*255).astype(np.uint8)).resize((nw,nh),Image.LANCZOS)).astype(np.float32)/255.
    ang=SLOTS[slot]['ang']
    if abs(ang)>0.01:
        r=np.asarray(Image.fromarray((r*255).astype(np.uint8)).rotate(ang,resample=Image.BICUBIC,expand=True)).astype(np.float32)/255.
        a=np.asarray(Image.fromarray((a*255).astype(np.uint8)).rotate(ang,resample=Image.BICUBIC,expand=True)).astype(np.float32)/255.
    nh,nw=a.shape
    mx0,my0,mx1,my1=P.mass_box(a)
    ox=int(round(centre[0]-(mx0+mx1)/2.0)); oy=int(round(centre[1]-(my0+my1)/2.0))
    A=np.zeros((H,W),np.float32); Rr=np.zeros((H,W,3),np.float32)
    sx0,sy0=max(0,-ox),max(0,-oy); dx0,dy0=max(0,ox),max(0,oy)
    cw=min(nw-sx0,W-dx0); ch=min(nh-sy0,H-dy0)
    A[dy0:dy0+ch,dx0:dx0+cw]=a[sy0:sy0+ch,sx0:sx0+cw]
    Rr[dy0:dy0+ch,dx0:dx0+cw]=r[sy0:sy0+ch,sx0:sx0+cw]
    sil=ndimage.binary_fill_holes(ndimage.binary_closing(A>0.5,np.ones((9,9)))).astype(np.float32)
    sh=shadow*ndimage.gaussian_filter(np.roll(sil,sh_off,axis=0),sh_blur)
    return Rr,A,sh,ox,oy
def place_top(master,rgb,al):
    t=TARGET; hist=[]
    while True:
        Rr,A,sh,ox,oy=arrays('top',rgb,al,t,CENTRE)
        m=A>0.5
        cl=float(DIST[m].min()) if m.any() else 999.0
        hist.append((round(t,1),round(cl,1)))
        if cl>=CLEAR or t<=MINC: break
        t=max(MINC,t*0.95)
    out=master*(1-A[...,None])+Rr*A[...,None]
    out=out*(1-(sh*(1-A))[...,None])
    return np.clip(out,0,1),dict(target=round(t,1),clearance=round(cl,1),tries=hist,offset=[ox,oy])
