import numpy as np, math
from PIL import Image
from scipy import ndimage
import layers as LB

CATS=['sharqiya','feteer','fatayer','pizza','cakes','chocolate','western','nawashif','nuts','pantry','drinks']
rows=[]
for c in CATS:
    im,f=LB.src_plate(c)
    a=np.asarray(im).astype(np.float32)/255.
    al=a[...,3]; rgb=a[...,:3]
    H,W=al.shape
    cx,cy,a1,a2,ang,resid=f
    ca,sa=math.cos(math.radians(ang)),math.sin(math.radians(ang))
    yy,xx=np.mgrid[0:H,0:W]
    u=(xx-cx)*ca+(yy-cy)*sa; v=-(xx-cx)*sa+(yy-cy)*ca
    r2=(u/a1)**2+(v/a2)**2
    mx=rgb.max(2); mn=rgb.min(2)
    s=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
    ceramic=(mx>0.62)&(s<0.24)
    food=(al>0.5)&(~ceramic)
    food=ndimage.binary_opening(food,np.ones((3,3)))
    fl,fn=ndimage.label(food); fs=ndimage.sum(food,fl,range(1,fn+1))
    food=np.isin(fl,[i+1 for i in range(fn) if fs[i]>150])
    inside=food&(r2<=1.0)
    outside=food&(r2>1.0)
    tot=inside.sum()+outside.sum()
    pct=outside.sum()/max(tot,1)*100
    # how far outside (in plate radii)
    rr=np.sqrt(r2[outside]) if outside.sum() else np.array([1.0])
    rows.append((c,pct,int(outside.sum()),int(tot),float(rr.max()) if outside.sum() else 1.0))
rows.sort(key=lambda t:-t[1])
print('%-10s %8s %9s %9s %8s'%('name','outside%','px out','px food','max r'))
for c,pct,po,tot,rmax in rows:
    print('%-10s %7.2f%% %9d %9d %8.3f'%(c,pct,po,tot,rmax))
print('\nscale test: uniform scaling keeps food/plate ratio, so outside%% is invariant')
for c in ['cakes','pizza','feteer']:
    im,f=LB.src_plate(c)
    a=np.asarray(im).astype(np.float32)/255.
    al=a[...,3]; rgb=a[...,:3]
    mx=rgb.max(2); mn=rgb.min(2); s=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
    ceramic=(mx>0.62)&(s<0.24)
    food=(al>0.5)&(~ceramic)
    fl,fn=ndimage.label(food); fs=ndimage.sum(food,fl,range(1,fn+1))
    food=np.isin(fl,[i+1 for i in range(fn) if fs[i]>150])
    ys,xs=np.where(food)
    cx,cy,a1,a2,ang,resid=f
    ca,sa=math.cos(math.radians(ang)),math.sin(math.radians(ang))
    u=(xs-cx)*ca+(ys-cy)*sa; v=-(xs-cx)*sa+(ys-cy)*ca
    rr=np.sqrt((u/a1)**2+(v/a2)**2)
    print('  %-9s food extent = %.3f of the plate radius (99.5pct)  max %.3f'%(c,np.percentile(rr,99.5),rr.max()))
