"""Top-view placement: per-slot visible-plate circle.
Top slot: the visible plate is a lens (plate mostly above the frame) -> largest circle
inscribed in (plate ellipse AND frame) via a distance transform.
Mid/right: whole plate visible -> inscribed circle at 0.92 of the plate's semi-minor axis.
Item: its mass box (5-95 pct) is scaled to 0.92 of that circle's diameter and centred on it.
Shadow is light (0.12) because these are overhead views.
"""
import numpy as np, math
from PIL import Image
from scipy import ndimage
import layers as LB, place_rgba as P

W,H=1925,817
SLOTS=LB.SLOTS

def slot_circle(slot):
    s=SLOTS[slot]
    yy,xx=np.mgrid[0:H,0:W]
    ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    u=(xx-s['cx'])*ca+(yy-s['cy'])*sa; v=-(xx-s['cx'])*sa+(yy-s['cy'])*ca
    m=((u/s['rx'])**2+(v/s['ry'])**2)<=1.0
    hw=math.sqrt((s['rx']*ca)**2+(s['ry']*sa)**2); hh=math.sqrt((s['rx']*sa)**2+(s['ry']*ca)**2)
    fully = (s['cx']-hw>=0) and (s['cx']+hw<=W) and (s['cy']-hh>=0) and (s['cy']+hh<=H)
    if fully:
        R=0.92*min(s['rx'],s['ry']); return s['cx'],s['cy'],R,'inscribed0.92'
    m2=np.pad(m,1,mode='constant',constant_values=False)
    dt=ndimage.distance_transform_edt(m2)[1:-1,1:-1]
    i=np.unravel_index(np.argmax(dt),dt.shape)
    return float(i[1]),float(i[0]),float(dt[i]),'lens-dt'

def arrays(slot,rgb,al,fill=0.92,shadow=0.12,sh_off=6,sh_blur=16):
    cx,cy,R,how=slot_circle(slot)
    rgb,al=P.trim(rgb,al)
    h,w=al.shape
    x0,y0,x1,y1=P.mass_box(al)
    ext=max(x1-x0,y1-y0)
    k=(2*R*fill)/max(ext,1e-3)
    nw,nh=max(2,int(round(w*k))),max(2,int(round(h*k)))
    r=np.asarray(Image.fromarray((np.clip(rgb,0,1)*255).astype(np.uint8)).resize((nw,nh),Image.LANCZOS)).astype(np.float32)/255.
    a=np.asarray(Image.fromarray((al*255).astype(np.uint8)).resize((nw,nh),Image.LANCZOS)).astype(np.float32)/255.
    ang=SLOTS[slot]['ang']
    if abs(ang)>0.01:
        r=np.asarray(Image.fromarray((r*255).astype(np.uint8)).rotate(ang,resample=Image.BICUBIC,expand=True)).astype(np.float32)/255.
        a=np.asarray(Image.fromarray((a*255).astype(np.uint8)).rotate(ang,resample=Image.BICUBIC,expand=True)).astype(np.float32)/255.
    nh,nw=a.shape
    mx0,my0,mx1,my1=P.mass_box(a)
    ox=int(round(cx-(mx0+mx1)/2.0)); oy=int(round(cy-(my0+my1)/2.0))
    A=np.zeros((H,W),np.float32); Rr=np.zeros((H,W,3),np.float32)
    sx0,sy0=max(0,-ox),max(0,-oy); dx0,dy0=max(0,ox),max(0,oy)
    cw=min(nw-sx0,W-dx0); ch=min(nh-sy0,H-dy0)
    A[dy0:dy0+ch,dx0:dx0+cw]=a[sy0:sy0+ch,sx0:sx0+cw]
    Rr[dy0:dy0+ch,dx0:dx0+cw]=r[sy0:sy0+ch,sx0:sx0+cw]
    sil=ndimage.binary_fill_holes(ndimage.binary_closing(A>0.5,np.ones((9,9)))).astype(np.float32)
    sh=shadow*ndimage.gaussian_filter(np.roll(sil,sh_off,axis=0),sh_blur)
    info=dict(slot=slot,circle=[round(cx,1),round(cy,1),round(R,1),how],
        mass_target=int(round(2*R*fill)),item_px=[int(nw),int(nh)])
    return Rr,A,sh,info

def place(master,slot,rgb,al,fill=0.92,shadow=0.12,sh_off=6,sh_blur=16):
    Rr,A,sh,info=arrays(slot,rgb,al,fill,shadow,sh_off,sh_blur)
    out=master*(1-A[...,None])+Rr*A[...,None]
    out=out*(1-(sh*(1-A))[...,None])
    return np.clip(out,0,1),info
