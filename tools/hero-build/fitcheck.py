"""Final-composite fit check: the rendered item's width must be <= 0.88 * the plate's
minor axis (and <= 0.88 * the visible plate chord at the item's centre line)."""
import numpy as np, math
from PIL import Image
from scipy import ndimage
import layers as LB, place_rgba as P, tv_place as TV, top_slot as TS
W,H=1925,817
SLOTS=LB.SLOTS
def plate_row(slot,y):
    s=SLOTS[slot]
    ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    xs=np.arange(W); yy=np.full(W,y,dtype=np.float32)
    u=(xs-s['cx'])*ca+(yy-s['cy'])*sa; v=-(xs-s['cx'])*sa+(yy-s['cy'])*ca
    m=((u/s['rx'])**2+(v/s['ry'])**2)<=1.0
    if not m.any(): return 0.0
    xi=np.where(m)[0]
    return float(min(xi.max(),W-1)-max(xi.min(),0)+1)
def measure(slot,A):
    m=A>0.5
    ys,xs=np.where(m)
    if len(xs)<10: return None
    x0,x1=np.percentile(xs,[5,95]); y0,y1=np.percentile(ys,[5,95])
    cy=(y0+y1)/2.0
    full_w=float(xs.max()-xs.min()+1)
    mass_w=float(x1-x0)
    chord=plate_row(slot,cy)
    minor=2*SLOTS[slot]['ry']
    limit=0.88*min(minor,chord if chord>0 else minor)
    return dict(mass_w=round(mass_w,1),full_w=round(full_w,1),cy=round(cy,1),
                chord=round(chord,1),minor=round(minor,1),limit=round(limit,1),pass_=bool(full_w<=limit))
def fit_top(rgb,al,centre=TS.CENTRE,target=500,maxiter=6):
    t=target
    for i in range(maxiter):
        Rr,A,sh,ox,oy=TS.arrays('top',rgb,al,t,centre)
        mm=measure('top',A)
        if mm['pass_']: return Rr,A,sh,mm,t
        t*= max(0.90, mm['limit']/mm['full_w']*0.995)
    return Rr,A,sh,mm,t
def fit_circle(slot,rgb,al,fill=0.92,maxiter=6):
    cx,cy,R,how=TV.slot_circle(slot)
    t=2*R*fill
    for i in range(maxiter):
        Rr,A,sh,info=TV.arrays(slot,rgb,al,fill=fill,shadow=0.12)
        mm=measure(slot,A)
        if mm['pass_']: return Rr,A,sh,mm,t
        # shrink the circle radius so the mass target matches the allowed full width
        R=R*max(0.90,mm['limit']/mm['full_w']*0.995)
        fill_new=fill
        TV_override=None
        # recompute with a smaller circle
        t=2*R*fill
        Rr,A,sh,info=TV.arrays_direct(slot,rgb,al,t,shadow=0.12) if hasattr(TV,'arrays_direct') else TV.arrays(slot,rgb,al,fill=fill*R/(R if R else 1),shadow=0.12)
        mm=measure(slot,A)
        if mm['pass_']: return Rr,A,sh,mm,t
    return Rr,A,sh,mm,t
