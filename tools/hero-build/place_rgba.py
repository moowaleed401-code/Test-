"""Generic hero-plate placement pipeline.
Input: any RGBA cutout (any size). Output: composited 1925x817 frame.
Steps: trim -> scale so max dim = FILL x slot radius (mode A) or x slot diameter (mode B)
       -> rotate to slot angle -> centre on plate food-area centre
       -> contact shadow from the item's own silhouette (0.20, 6px, 16px).
"""
import numpy as np, math
from PIL import Image
from scipy import ndimage
import layers as LB

W,H=1925,817
SLOTS=LB.SLOTS

def load_rgba(path):
    im=Image.open(path).convert('RGBA')
    a=np.asarray(im).astype(np.float32)/255.
    return a[...,:3],a[...,3]

def trim(rgb,al,thr=0.02):
    ys,xs=np.where(al>thr)
    y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    return rgb[y0:y1,x0:x1],al[y0:y1,x0:x1]

def place(master,slot,rgb,al,fill=0.92,mode='radius',shadow=0.20,sh_off=6,sh_blur=16):
    s=SLOTS[slot]
    rgb,al=trim(rgb,al)
    h,w=al.shape
    ref=(s['rx']*fill) if mode=='radius' else (2*s['rx']*fill)
    k=ref/max(h,w)
    nw,nh=max(2,int(round(w*k))),max(2,int(round(h*k)))
    r=np.asarray(Image.fromarray((np.clip(rgb,0,1)*255).astype(np.uint8)).resize((nw,nh),Image.LANCZOS)).astype(np.float32)/255.
    a=np.asarray(Image.fromarray((al*255).astype(np.uint8)).resize((nw,nh),Image.LANCZOS)).astype(np.float32)/255.
    # rotate to the slot angle
    if abs(s['ang'])>0.01:
        r=np.asarray(Image.fromarray((r*255).astype(np.uint8)).rotate(s['ang'],resample=Image.BICUBIC,expand=True)).astype(np.float32)/255.
        a=np.asarray(Image.fromarray((a*255).astype(np.uint8)).rotate(s['ang'],resample=Image.BICUBIC,expand=True)).astype(np.float32)/255.
    nh,nw=a.shape
    # canvas, centred on the plate food-area centre
    cx,cy=s['cx'],s['cy']
    x0=int(round(cx-nw/2)); y0=int(round(cy-nh/2))
    A=np.zeros((H,W),np.float32); R=np.zeros((H,W,3),np.float32)
    sx0,sy0=max(0,-x0),max(0,-y0); dx0,dy0=max(0,x0),max(0,y0)
    cw=min(nw-sx0,W-dx0); ch=min(nh-sy0,H-dy0)
    A[dy0:dy0+ch,dx0:dx0+cw]=a[sy0:sy0+ch,sx0:sx0+cw]
    R[dy0:dy0+ch,dx0:dx0+cw]=r[sy0:sy0+ch,sx0:sx0+cw]
    out=master*(1-A[...,None])+R*A[...,None]
    sil=ndimage.binary_fill_holes(ndimage.binary_closing(A>0.5,np.ones((9,9)))).astype(np.float32)
    ash=ndimage.gaussian_filter(np.roll(sil,sh_off,axis=0),sh_blur)
    out=out*(1-(shadow*ash*(1-A))[...,None])
    return np.clip(out,0,1),dict(slot=slot,fill=fill,mode=mode,item_px=[int(nw),int(nh)],
        maxdim=int(max(nw,nh)),slot_rx=round(s['rx'],1),ratio=round(max(nw,nh)/s['rx'],3))

PLANS=[{'top':'cakes','mid':'cakes','right':'drinks'},
       {'top':'drinks','mid':'drinks','right':'cakes'}]

if __name__=='__main__':
    import sys, json
    master=np.asarray(Image.open('/downloads/master5-bg-1925.png').convert('RGB')).astype(np.float32)/255.
    CUT={'cakes':('/tmp/hero/cake_rgb.npy','/tmp/hero/cake_alpha.npy'),
         'drinks':('/tmp/hero/drink_rgb.npy','/tmp/hero/drink_alpha.npy')}
    items={k:(np.load(v[0]),np.load(v[1])) for k,v in CUT.items()}
    rep=[]
    for mi,mode in enumerate(['radius','diameter']):
        for pi,plan in enumerate(PLANS):
            cur=master.copy(); info={}
            for slot,cat in plan.items():
                cur,d=place(cur,slot,*items[cat],fill=0.92,mode=mode); info[slot]=d
            fn='/downloads/place-%s-comp%d-1925.png'%(mode,pi+1)
            Image.fromarray((np.clip(cur,0,1)*255).astype(np.uint8)).save(fn)
            info['file']=fn; rep.append(info)
    json.dump(rep,open('/tmp/hero/place.json','w'),indent=1)
    print(json.dumps(rep,ensure_ascii=False)[:1200])
