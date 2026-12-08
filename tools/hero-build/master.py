import numpy as np, math, json
from PIL import Image
from scipy import ndimage
import layers as LB

orig=Image.open('/downloads/hero-original-1925x817.png').convert('RGB')
A=np.asarray(orig).astype(np.float32)/255.
H,W,_=A.shape
SLOTS=LB.SLOTS
yy,xx=np.mgrid[0:H,0:W]
mx=A.max(2); mn=A.min(2)
sat=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)

mask_total=np.zeros((H,W),bool)
for k,s in SLOTS.items():
    ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    u=(xx-s['cx'])*ca+(yy-s['cy'])*sa; v=-(xx-s['cx'])*sa+(yy-s['cy'])*ca
    well=((u/(s['rx']*0.925))**2+(v/(s['ry']*0.925))**2)<=1.0
    food=well&((sat>0.20)|(mx<0.62))
    food=ndimage.binary_opening(food,np.ones((3,3)))
    fl,fn=ndimage.label(food); fs=ndimage.sum(food,fl,range(1,fn+1))
    food=np.isin(fl,[i+1 for i in range(fn) if fs[i]>120])
    # include crumbs: any small specks inside the well
    crumb=well&((sat>0.25)|(mx<0.55))
    food=food|ndimage.binary_dilation(crumb,np.ones((3,3)))&well
    mask_total|=ndimage.binary_dilation(food,np.ones((13,13)))
    print(k,'food area %.1f%% of the plate'%(food.sum()/well.sum()*100))

fm=ndimage.gaussian_filter(mask_total.astype(np.float32),5.0)[...,None]
ok=~ndimage.binary_dilation(mask_total,np.ones((9,9)))
w=ndimage.gaussian_filter(ok.astype(np.float32),50); w=np.maximum(w,1e-4)
fill=np.stack([ndimage.gaussian_filter(A[...,c]*ok,50)/w for c in range(3)],2)
clean=np.clip(A*(1-fm)+np.clip(fill,0,1)*fm,0,1)
Image.fromarray((clean*255).astype(np.uint8)).save('/downloads/master-bg-1925.png')
Image.fromarray((clean*255).astype(np.uint8)).resize((1400,594),Image.LANCZOS).save('/tmp/hero/master-bg-1400.png')
print('saved master background')
