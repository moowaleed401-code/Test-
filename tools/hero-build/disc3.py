import numpy as np, math, json
from PIL import Image
from scipy import ndimage
import layers as LB

W,H=1925,817
SLOTS=LB.SLOTS
orig=Image.open('/downloads/hero-original-1925x817.png').convert('RGB')
A=np.asarray(orig).astype(np.float32)/255.
yy,xx=np.mgrid[0:H,0:W]

def maps(slot):
    s=SLOTS[slot]; ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    u=(xx-s['cx'])*ca+(yy-s['cy'])*sa; v=-(xx-s['cx'])*sa+(yy-s['cy'])*ca
    return np.sqrt((u/s['rx'])**2+(v/s['ry'])**2)

def build_master():
    mx=A.max(2); mn=A.min(2); sat=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
    out=A.copy()
    info={}
    for slot in SLOTS:
        r=maps(slot)
        well=r<=0.945
        food=well&((sat>0.20)|(mx<0.62))
        food=ndimage.binary_opening(food,np.ones((3,3)))
        fl,fn=ndimage.label(food); fs=ndimage.sum(food,fl,range(1,fn+1))
        food=np.isin(fl,[i+1 for i in range(fn) if fs[i]>120])
        food=ndimage.binary_dilation(food,np.ones((9,9)))&(r<=0.955)
        # plate floor colour from the clean inner rim band
        band=(r<=0.945)&(r>=0.90)&(mx>0.70)&(sat<0.18)
        col=A[band].mean(0)
        # radial shading from that band
        lum=A[band].mean()
        fill=np.ones_like(out)*col
        # slight darkening towards the rim
        ramp=(0.985+0.015*(1-np.clip(r,0,1)))[...,None]
        fill=fill*ramp
        m=ndimage.gaussian_filter(food.astype(np.float32),4.0)[...,None]
        out=out*(1-m)+fill*m
        info[slot]=dict(floor_col=[round(float(x),3) for x in col],food_px=int(food.sum()))
    return np.clip(out,0,1),info

M,minfo=build_master()
Image.fromarray((M*255).astype(np.uint8)).save('/downloads/master2-bg-1925.png')
print('master2',json.dumps(minfo,ensure_ascii=False))

def src_info(name):
    im=Image.open('/home/sandbox/Test-/img/hero/plates/src/%s.png'%name).convert('RGBA')
    a=np.asarray(im).astype(np.float32)/255.
    al=a[...,3]; rgb=a[...,:3]
    mx=rgb.max(2); mn=rgb.min(2); s=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
    ceramic=(mx>0.62)&(s<0.24)
    food=(al>0.5)&(~ceramic)
    food=ndimage.binary_opening(food,np.ones((3,3)))
    fl,fn=ndimage.label(food); fs=ndimage.sum(food,fl,range(1,fn+1))
    food=np.isin(fl,[i+1 for i in range(fn) if fs[i]>150])
    cx,cy,a1,a2,ang,resid=LB.src_plate(name)[1]
    ca,sa=math.cos(math.radians(ang)),math.sin(math.radians(ang))
    ys,xs=np.where(food)
    u=(xs-cx)*ca+(ys-cy)*sa; v=-(xs-cx)*sa+(ys-cy)*ca
    rr=np.sqrt((u/a1)**2+(v/a2)**2)
    return im,(cx,cy,a1,a2,ang),float(np.percentile(rr,99.9))

def add_disc(base,slot,cat,inner=0.88,feather=0.022):
    s=SLOTS[slot]
    im,(scx,scy,srx,sry,sang),fr=src_info(cat)
    ca_t,sa_t=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    ca_s,sa_s=math.cos(math.radians(sang)),math.sin(math.radians(sang))
    Rs=np.array([[ca_s,-sa_s],[sa_s,ca_s]]); Rt=np.array([[ca_t,-sa_t],[sa_t,ca_t]])
    S=np.array([[(s['rx']*inner)/srx,0],[0,(s['ry']*inner)/sry]])
    L=Rt@S@Rs.T; t=np.array([s['cx'],s['cy']])-L@np.array([scx,scy])
    Li=np.linalg.inv(L); ti=-Li@t
    coeff=(Li[0,0],Li[0,1],ti[0],Li[1,0],Li[1,1],ti[1])
    C=np.asarray(im.convert('RGB').transform((W,H),Image.AFFINE,coeff,resample=Image.BICUBIC)).astype(np.float32)/255.
    r=maps(slot)
    a=np.clip((inner+feather-r)/(2*feather),0,1); a=ndimage.gaussian_filter(a,1.5)
    ring=(r<=inner*0.995)&(r>=inner*0.86)
    mx=C.max(2); mn=C.min(2); s2=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
    fm=ring&(mx>0.60)&(s2<0.25)
    if fm.sum()<300: fm=ring
    fs_=C[fm].mean(0)
    bm=base.max(2); bn=base.min(2); bs=np.where(bm>0,(bm-bn)/np.maximum(bm,1e-6),0)
    tm=ring&(bm>0.60)&(bs<0.25)
    if tm.sum()<300: tm=ring
    ts_=base[tm].mean(0)
    gain=np.clip(ts_/np.maximum(fs_,1e-3),0.85,1.25)
    w=np.clip((r-0.45)/0.40,0,1)[...,None]
    Cc=C*(1-w)+np.clip(C*gain,0,1)*w
    o=base*(1-a[...,None])+Cc*a[...,None]
    return np.clip(o,0,1),dict(cat=cat,food_extent=round(fr,3),gain=[round(float(x),3) for x in gain],
        src_floor=[round(float(x),3) for x in fs_],tgt_floor=[round(float(x),3) for x in ts_])

PLAN=[{'top':'feteer','mid':'cakes','right':'nuts'},
      {'top':'pizza','mid':'nawashif','right':'drinks'}]
rep=[]
for i,plan in enumerate(PLAN):
    cur=M.copy(); info={}
    for slot,cat in plan.items():
        cur,d=add_disc(cur,slot,cat); info[slot]=d
    Image.fromarray((np.clip(cur,0,1)*255).astype(np.uint8)).save('/downloads/disc3-comp%d-1925.png'%(i+1))
    rep.append(info); print('comp%d %s'%(i+1,json.dumps(info,ensure_ascii=False)))
json.dump(rep,open('/tmp/hero/disc3.json','w'),indent=1)
for i,slot,out in ((0,'mid','/downloads/disc3-zoom-cake.png'),(1,'right','/downloads/disc3-zoom-drinks.png')):
    img=Image.open('/downloads/disc3-comp%d-1925.png'%(i+1)).convert('RGB')
    s=SLOTS[slot]
    b=(int(s['cx']-s['rx']*1.08),int(s['cy']-s['ry']*1.08),int(s['cx']+s['rx']*1.08),int(s['cy']+s['ry']*1.08))
    b=(max(0,b[0]),max(0,b[1]),min(W,b[2]),min(H,b[3]))
    c=img.crop(b); c=c.resize((int(c.width*1.5),int(c.height*1.5)),Image.LANCZOS); c.save(out); print(out,c.size)
