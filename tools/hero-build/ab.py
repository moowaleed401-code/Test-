import numpy as np, json, math, os
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
import layers as LB

orig=Image.open('/downloads/hero-original-1925x817.png').convert('RGB')
A=np.asarray(orig).astype(np.float32)/255.
H,W,_=A.shape
SLOTS=LB.SLOTS; CATS=LB.CATS
meta=json.load(open('/tmp/hero/final/meta.json'))

# ---------- A) rim difference between categories inside one slot ----------
def rim_band(slot, scale=0.93):
    s=SLOTS[slot]
    ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    LW,LH=0,0
    yy,xx=np.mgrid[0:H,0:W]
    u=(xx-s['cx'])*ca+(yy-s['cy'])*sa; v=-(xx-s['cx'])*sa+(yy-s['cy'])*ca
    outer=((u/s['rx'])**2+(v/s['ry'])**2)<=1.0
    inner=((u/(s['rx']*scale))**2+(v/(s['ry']*scale))**2)<=1.0
    return outer&~inner

def layer_rgba(slot,cat):
    m=meta['%s/%s'%(slot,cat)]
    im=Image.open('/tmp/hero/final/'+m['file']).convert('RGBA')
    return im,m

def composite_layer(base_img,slot,cat):
    im,m=layer_rgba(slot,cat)
    c=base_img.copy()
    c.paste(im,(int(round(m['px']['left'])),int(round(m['px']['top']))),im)
    return c

out={}
for slot,cats in CATS.items():
    band=rim_band(slot)
    arrs=[]
    for cat in cats:
        im,m=layer_rgba(slot,cat)
        # render the layer onto the full canvas
        can=Image.new('RGBA',(W,H),(0,0,0,0))
        can.paste(im,(int(round(m['px']['left'])),int(round(m['px']['top']))),im)
        arrs.append(np.asarray(can).astype(np.float32)/255.)
    diffs=[]
    for i in range(1,len(arrs)):
        d=np.abs(arrs[0][...,:3]-arrs[i][...,:3]).mean(2)
        msk=band&(arrs[0][...,3]>0.5)&(arrs[i][...,3]>0.5)
        diffs.append(float(d[msk].mean()*255))
    out[slot]=dict(cats=cats,rim_mean_diff=diffs,rim_max=max(diffs) if diffs else 0)
    print('%s rim diff vs %s: %s (mean of channel abs diff /255)'%(slot,cats[0],['%.1f'%x for x in diffs]))
json.dump(out,open('/tmp/hero/rimA.json','w'),indent=1)

# ---------- B) one master ceramic (the original hero plate, cleaned) + food mattes ----------
def clean_plate(slot):
    s=SLOTS[slot]
    ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    yy,xx=np.mgrid[0:H,0:W]
    u=(xx-s['cx'])*ca+(yy-s['cy'])*sa; v=-(xx-s['cx'])*sa+(yy-s['cy'])*ca
    well=((u/(s['rx']*0.90))**2+(v/(s['ry']*0.90))**2)<=1.0
    mx=A.max(2); mn=A.min(2); sat=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
    food=well&((sat>0.22)|(mx<0.60))
    food=ndimage.binary_opening(food,np.ones((3,3)))
    fl,fn=ndimage.label(food); fs=ndimage.sum(food,fl,range(1,fn+1))
    food=np.isin(fl,[i+1 for i in range(fn) if fs[i]>150])
    fmd=ndimage.binary_dilation(food,np.ones((17,17)))
    fm=ndimage.gaussian_filter(fmd.astype(np.float32),6.0)[...,None]
    ok=(~fmd)
    w=ndimage.gaussian_filter(ok.astype(np.float32),45); w=np.maximum(w,1e-4)
    fill=np.stack([ndimage.gaussian_filter(A[...,c]*ok,45)/w for c in range(3)],2)
    return np.clip(A*(1-fm)+np.clip(fill,0,1)*fm,0,1), well

def src_matte(name):
    im=Image.open('/home/sandbox/Test-/img/hero/plates/src/%s.png'%name).convert('RGBA')
    a=np.asarray(im).astype(np.float32)/255.
    al=a[...,3]; rgb=a[...,:3]
    mx=rgb.max(2); mn=rgb.min(2)
    sat=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
    hh,ww=al.shape
    yy,xx=np.mgrid[0:hh,0:ww]
    s=LB.src_plate(name)[1]
    scx,scy,srx,sry,sang,resid=s
    ca,sa=math.cos(math.radians(sang)),math.sin(math.radians(sang))
    u=(xx-scx)*ca+(yy-scy)*sa; v=-(xx-scx)*sa+(yy-scy)*ca
    well=((u/(srx*0.93))**2+(v/(sry*0.93))**2)<=1.0
    floorpx=well&(al>0.5)&(mx>0.70)&(sat<0.22)
    w=ndimage.gaussian_filter(floorpx.astype(np.float32),45); w=np.maximum(w,1e-4)
    floor=np.stack([ndimage.gaussian_filter(rgb[...,c]*floorpx,45)/w for c in range(3)],2)
    res=np.abs(rgb-np.clip(floor,0,1)).max(2)
    lum=rgb.mean(2)
    tex=np.abs(lum-ndimage.gaussian_filter(lum,3))
    alpha=np.clip((np.maximum(res-0.025,0)/0.075),0,1)
    alpha=np.maximum(alpha,np.clip((tex-0.012)/0.05,0,1)*0.9)
    alpha=np.where(well,alpha,0)
    alpha=np.where(al>0.5,alpha,0)
    alpha=ndimage.gaussian_filter(alpha,1.2)
    strong=alpha>0.45
    fl,fn=ndimage.label(strong); fs=ndimage.sum(strong,fl,range(1,fn+1))
    keep=np.isin(fl,[i+1 for i in range(fn) if fs[i]>250])
    keep=ndimage.binary_dilation(keep,np.ones((5,5)))
    alpha=alpha*ndimage.gaussian_filter(keep.astype(np.float32),2.0)
    # food extent
    ys,xs=np.where(alpha>0.35)
    if len(xs)==0: return None
    uu=(xs-scx)*ca+(ys-scy)*sa; vv=-(xs-scx)*sa+(ys-scy)*ca
    fr=float(np.percentile(np.sqrt((uu/srx)**2+(vv/sry)**2),99.5))
    return dict(rgb=rgb,alpha=alpha,cx=scx,cy=scy,rx=srx,ry=sry,ang=sang,fr=fr,floor=floor)

def build_B(slot,cat,clean,well):
    s=SLOTS[slot]
    mm=src_matte(cat)
    if mm is None: return None
    TFR=0.855
    src_r=(mm['rx']*mm['fr'],mm['ry']*mm['fr'])
    dst_r=(s['rx']*TFR, s['ry']*TFR)
    ca_t,sa_t=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    ca_s,sa_s=math.cos(math.radians(mm['ang'])),math.sin(math.radians(mm['ang']))
    Rs=np.array([[ca_s,-sa_s],[sa_s,ca_s]]); Rt=np.array([[ca_t,-sa_t],[sa_t,ca_t]])
    S=np.array([[dst_r[0]/src_r[0],0],[0,dst_r[1]/src_r[1]]])
    L=Rt@S@Rs.T; t=np.array([s['cx'],s['cy']])-L@np.array([mm['cx'],mm['cy']])
    Li=np.linalg.inv(L); ti=-Li@t
    coeff=(Li[0,0],Li[0,1],ti[0],Li[1,0],Li[1,1],ti[1])
    al=Image.fromarray((mm['alpha']*255).astype(np.uint8)).transform((W,H),Image.AFFINE,coeff,resample=Image.BICUBIC)
    rgb=Image.fromarray((np.clip(mm['rgb'],0,1)*255).astype(np.uint8)).transform((W,H),Image.AFFINE,coeff,resample=Image.BICUBIC)
    a=np.asarray(al).astype(np.float32)/255.
    c=np.asarray(rgb).astype(np.float32)/255.
    # colour match source floor -> hero floor
    tf=clean[well].mean(0)
    gain=np.clip(tf/np.maximum(mm['floor'].reshape(-1,3).mean(0),1e-3),0.9,1.2)
    c=np.clip(c*gain,0,1)
    out=clean*(1-a[...,None])+c*a[...,None]
    return Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8)), gain

clean,well=clean_plate('top')
Image.fromarray((clean*255).astype(np.uint8)).save('/downloads/B-clean-top.png')
resB={}
for cat in ['feteer','pizza','fatayer','sharqiya']:
    r=build_B('top',cat,clean,well)
    if r is None: print('B fail',cat); continue
    img,gain=r
    img.save('/tmp/hero/B-%s.png'%cat)
    resB[cat]=[round(float(x),3) for x in gain]
    print('B top/%s gain=%s'%(cat,resB[cat]))
json.dump(resB,open('/tmp/hero/Bgains.json','w'),indent=1)
