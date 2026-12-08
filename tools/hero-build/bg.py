import numpy as np, json, math, os
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

orig=Image.open('/downloads/hero-original-1925x817.png').convert('RGB')
A=np.asarray(orig).astype(np.float32)/255.
H,W,_=A.shape
SLOTS={
 'top':  dict(cx=1483.1,cy=-22.5, rx=424.7,ry=375.1,ang=3.5),
 'mid':  dict(cx=1199.1,cy=557.9, rx=257.4,ry=237.7,ang=2.5),
 'right':dict(cx=1787.9,cy=610.5, rx=314.3,ry=291.6,ang=-1.6),
}
yy,xx=np.mgrid[0:H,0:W]
plate=np.zeros((H,W),bool)
for k,s in SLOTS.items():
    ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    u=(xx-s['cx'])*ca+(yy-s['cy'])*sa; v=-(xx-s['cx'])*sa+(yy-s['cy'])*ca
    plate|=((u/(s['rx']+4))**2+(v/(s['ry']+4))**2)<=1.0
print('plate area %.1f%% of the image'%(plate.mean()*100))
ok=~ndimage.binary_dilation(plate,np.ones((5,5)))
# smooth green from the surrounding background only
w=ndimage.gaussian_filter(ok.astype(np.float32),60); w=np.maximum(w,1e-4)
fill=np.stack([ndimage.gaussian_filter(A[...,c]*ok,60)/w for c in range(3)],2)
fm=ndimage.gaussian_filter(plate.astype(np.float32),3.0)[...,None]
bg=np.clip(A*(1-fm)+fill*fm,0,1)
Image.fromarray((bg*255).astype(np.uint8)).save('/tmp/hero/hero-bg-platefree-1925.png')
# how visible is the seam? sample a ring just outside each plate
for k,s in SLOTS.items():
    ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    ring=np.zeros((H,W),bool)
    for i in range(360):
        th=math.radians(i)
        for rr in (1.0,1.02,1.05):
            ux=s['rx']*rr*math.cos(th); uy=s['ry']*rr*math.sin(th)
            x=int(round(s['cx']+ux*ca-uy*sa)); y=int(round(s['cy']+ux*sa+uy*ca))
            if 0<=x<W and 0<=y<H: ring[y,x]=True
    print('  %s ring px=%d mean colour before %s after %s'%(k,ring.sum(),np.round(A[ring].mean(0)*255,1),np.round(bg[ring].mean(0)*255,1)))

# ---- test composite with one layer per slot ----
meta=json.load(open('/tmp/hero/layers/meta.json'))
comp=Image.fromarray((bg*255).astype(np.uint8))
pick={'top':'feteer','mid':'cakes','right':'nuts'}
for slot,cat in pick.items():
    m=meta['%s/%s'%(slot,cat)]
    lyr=Image.open(m['file']).convert('RGBA')
    comp.paste(lyr,(int(round(m['pos'][0])),int(round(m['pos'][1]))),lyr)
comp.save('/downloads/hero-test-composite.png')
comp.resize((1400,594),Image.LANCZOS).save('/tmp/hero/test-composite-1400.png')
print('saved test composite')
