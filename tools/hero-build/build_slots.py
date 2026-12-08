"""Hero slot assets: fixed green bg with the three empty plates + one transparent
food+shadow layer per (slot, category), cropped to the slot box at 2x device px.
Food only: no source plate in the layers (that was the 'plate on plate' bug)."""
import numpy as np, math, json, os
from PIL import Image
from scipy import ndimage
import layers as LB, place_rgba as P, tv_place as TV, top_slot as TS, final_fit as FF

W,H=1925,817
CSS_HERO_W=740.0
SLOTS=LB.SLOTS
CATS={'top':['sharqiya','feteer','fatayer','pizza'],
      'mid':['cakes','chocolate','western','nawashif'],
      'right':['nuts','pantry','drinks']}
CUT={'cakes':'/downloads/image-edit-cakes-v3.png','drinks':'/downloads/image-edit-drinks.png'}
for c in ('sharqiya','feteer','fatayer','pizza','chocolate','western','nawashif','nuts','pantry'):
    CUT[c]='/downloads/image-edit-%s.png'%c
OUTD='/downloads/hero-slots'; os.makedirs(OUTD,exist_ok=True)

def item_arrays(slot,rgb,al,fill=0.92,cat=None):
    R,A,sh,mm,m=FF.fitted(slot,cat,rgb,al)
    outA=np.clip(A+sh*(1-A),0,1)
    outR=np.where(outA[...,None]>1e-4,(R*A[...,None])/np.maximum(outA[...,None],1e-4),0)
    return outR,outA,A.shape[1],A.shape[0]

def _old(slot,rgb,al,fill=0.92):
    s=SLOTS[slot]
    rgb,al=P.trim(rgb,al)
    h,w=al.shape
    ref=2*s['rx']*fill
    k=ref/max(h,w)
    nw,nh=max(2,int(round(w*k))),max(2,int(round(h*k)))
    r=np.asarray(Image.fromarray((np.clip(rgb,0,1)*255).astype(np.uint8)).resize((nw,nh),Image.LANCZOS)).astype(np.float32)/255.
    a=np.asarray(Image.fromarray((al*255).astype(np.uint8)).resize((nw,nh),Image.LANCZOS)).astype(np.float32)/255.
    if abs(s['ang'])>0.01:
        r=np.asarray(Image.fromarray((r*255).astype(np.uint8)).rotate(s['ang'],resample=Image.BICUBIC,expand=True)).astype(np.float32)/255.
        a=np.asarray(Image.fromarray((a*255).astype(np.uint8)).rotate(s['ang'],resample=Image.BICUBIC,expand=True)).astype(np.float32)/255.
    nh,nw=a.shape
    x0=int(round(s['cx']-nw/2)); y0=int(round(s['cy']-nh/2))
    A=np.zeros((H,W),np.float32); R=np.zeros((H,W,3),np.float32)
    sx0,sy0=max(0,-x0),max(0,-y0); dx0,dy0=max(0,x0),max(0,y0)
    cw=min(nw-sx0,W-dx0); ch=min(nh-sy0,H-dy0)
    A[dy0:dy0+ch,dx0:dx0+cw]=a[sy0:sy0+ch,sx0:sx0+cw]
    R[dy0:dy0+ch,dx0:dx0+cw]=r[sy0:sy0+ch,sx0:sx0+cw]
    sil=ndimage.binary_fill_holes(ndimage.binary_closing(A>0.5,np.ones((9,9)))).astype(np.float32)
    sh=0.20*ndimage.gaussian_filter(np.roll(sil,6,axis=0),16)
    outA=np.clip(A+sh*(1-A),0,1)
    outR=np.where(outA[...,None]>1e-4, (R*A[...,None])/np.maximum(outA[...,None],1e-4), 0)
    return outR,outA,nw,nh

def build(slot,cat):
    s=SLOTS[slot]
    rgb,al=P.load_rgba(CUT[cat])
    R,A,nw,nh=item_arrays(slot,rgb,al,cat=cat)
    ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    hw=math.sqrt((s['rx']*ca)**2+(s['ry']*sa)**2); hh=math.sqrt((s['rx']*sa)**2+(s['ry']*ca)**2)
    pad=2
    LW=int(math.ceil(2*hw))+pad*2; LH=int(math.ceil(2*hh))+pad*2
    left=s['cx']-LW/2.0; top=s['cy']-LH/2.0
    x0=int(round(left)); y0=int(round(top))
    # canvas slice with out-of-frame padding
    lay=np.zeros((LH,LW,4),np.float32)
    for yy in range(LH):
        gy=y0+yy
        if gy<0 or gy>=H: continue
        xa=max(0,-x0); xb=min(LW,W-x0)
        if xb<=xa: continue
        lay[yy,xa:xb,0:3]=R[gy,x0+xa:x0+xb]
        lay[yy,xa:xb,3]=A[gy,x0+xa:x0+xb]
    img=Image.fromarray((np.clip(lay,0,1)*255).astype(np.uint8),'RGBA')
    disp_w=LW/W*CSS_HERO_W; exp_w=int(round(disp_w*2)); exp_h=int(round(LH*exp_w/LW))
    small=img.resize((exp_w,exp_h),Image.LANCZOS)
    fp='%s/%s-%s.webp'%(OUTD,slot,cat); small.save(fp,'WEBP',quality=82,method=6)
    return dict(file=os.path.basename(fp),bytes=os.path.getsize(fp),size=[exp_w,exp_h],
        css=dict(left=round(left/W*100,3),top=round(top/H*100,3),w=round(LW/W*100,3),h=round(LH/H*100,3)),
        px=dict(left=round(left,1),top=round(top,1),w=LW,h=LH))

if __name__=='__main__':
    bg=Image.open('/downloads/master5-bg-1925.png').convert('RGB')
    for wpx,q in ((1925,84),(1400,84),(1200,82)):
        im=bg if wpx==1925 else bg.resize((wpx,int(round(wpx*H/W))),Image.LANCZOS)
        fp='/downloads/hero-bg-%d.webp'%wpx; im.save(fp,'WEBP',quality=q,method=6)
        print('bg',os.path.basename(fp),os.path.getsize(fp)//1024,'KB',im.size)
    meta={}
    for slot,cats in CATS.items():
        for c in cats:
            meta['%s/%s'%(slot,c)]=build(slot,c)
            m=meta['%s/%s'%(slot,c)]
            print('%-14s %-10s %dx%d %3dKB  left %.2f%% top %.2f%% w %.2f%%'%(slot,c,m['size'][0],m['size'][1],
                  m['bytes']//1024,m['css']['left'],m['css']['top'],m['css']['w']))
    json.dump(meta,open('%s/meta.json'%OUTD,'w'),indent=1)
    print('layers total %d KB'%(sum(v['bytes'] for v in meta.values())//1024))
