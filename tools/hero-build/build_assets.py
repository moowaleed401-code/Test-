import numpy as np, json, math, os
from PIL import Image, ImageDraw
from scipy import ndimage
import layers as LB

OUTD='/tmp/hero/final'
os.makedirs(OUTD,exist_ok=True)
orig=Image.open('/downloads/hero-original-1925x817.png').convert('RGB')
A=np.asarray(orig).astype(np.float32)/255.
H,W,_=A.shape
SLOTS=LB.SLOTS; CATS=LB.CATS

# ---------- background (plates removed) ----------
yy,xx=np.mgrid[0:H,0:W]
plate=np.zeros((H,W),bool)
for k,s in SLOTS.items():
    ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    u=(xx-s['cx'])*ca+(yy-s['cy'])*sa; v=-(xx-s['cx'])*sa+(yy-s['cy'])*ca
    plate|=((u/(s['rx']+4))**2+(v/(s['ry']+4))**2)<=1.0
ok=~ndimage.binary_dilation(plate,np.ones((5,5)))
w=ndimage.gaussian_filter(ok.astype(np.float32),60); w=np.maximum(w,1e-4)
fill=np.stack([ndimage.gaussian_filter(A[...,c]*ok,60)/w for c in range(3)],2)
fm=ndimage.gaussian_filter(plate.astype(np.float32),3.0)[...,None]
bg=np.clip(A*(1-fm)+fill*fm,0,1)
bgi=Image.fromarray((bg*255).astype(np.uint8))
for wpx,q in ((1925,80),(1400,80),(1200,78)):
    im=bgi.resize((wpx,int(round(wpx*H/W))),Image.LANCZOS) if wpx!=1925 else bgi
    fp='%s/hero-bg-%d.webp'%(OUTD,wpx); im.save(fp,'WEBP',quality=q,method=6)
    print('bg %s %d KB'%(os.path.basename(fp),os.path.getsize(fp)//1024))

# ---------- plate layers at 2x display ----------
CSS_HERO_W=740.0
meta={}
for slot,cats in CATS.items():
    s=SLOTS[slot]
    ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    hw=math.sqrt((s['rx']*ca)**2+(s['ry']*sa)**2); hh=math.sqrt((s['rx']*sa)**2+(s['ry']*ca)**2)
    LW=int(math.ceil(2*hw))+4; LH=int(math.ceil(2*hh))+4
    disp_w=LW/W*CSS_HERO_W            # css px
    exp_w=int(round(disp_w*2))        # 2x device px
    for c in cats:
        lyr,pos,m=LB.layer(c,slot)
        im=lyr.resize((exp_w,int(round(LH*exp_w/LW))),Image.LANCZOS)
        fp='%s/%s-%s.webp'%(OUTD,slot,c); im.save(fp,'WEBP',quality=78,method=6)
        meta['%s/%s'%(slot,c)]=dict(file=os.path.basename(fp),bytes=os.path.getsize(fp),
            size=[im.width,im.height],
            css=dict(left=round((s['cx']-LW/2.0)/W*100,3),top=round((s['cy']-LH/2.0)/H*100,3),
                     w=round(LW/W*100,3),h=round(LH/H*100,3)),
            px=dict(left=round(s['cx']-LW/2.0,1),top=round(s['cy']-LH/2.0,1),w=LW,h=LH))
        print('%-16s %-10s %dx%d  %d KB  left %.2f%% top %.2f%% w %.2f%% h %.2f%%'%(slot,c,im.width,im.height,os.path.getsize(fp)//1024,
              meta['%s/%s'%(slot,c)]['css']['left'],meta['%s/%s'%(slot,c)]['css']['top'],meta['%s/%s'%(slot,c)]['css']['w'],meta['%s/%s'%(slot,c)]['css']['h']))
json.dump(meta,open('%s/meta.json'%OUTD,'w'),indent=1)
print('layers total %d KB'%(sum(v['bytes'] for v in meta.values())//1024))
print('first-of-slot %d KB'%(sum(meta['%s/%s'%(sl,CATS[sl][0])]['bytes'] for sl in CATS)//1024))
