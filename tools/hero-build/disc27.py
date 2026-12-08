import numpy as np, math, json
from PIL import Image
from scipy import ndimage
import layers as LB

W,H=1925,817
SLOTS=LB.SLOTS
orig=Image.open('/downloads/hero-original-1925x817.png').convert('RGB')
A=np.asarray(orig).astype(np.float32)/255.
yy,xx=np.mgrid[0:H,0:W]
SRC='/home/sandbox/Test-/img/hero/plates/src/%s.png'

def rmap(slot):
    s=SLOTS[slot]; ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    u=(xx-s['cx'])*ca+(yy-s['cy'])*sa; v=-(xx-s['cx'])*sa+(yy-s['cy'])*ca
    return np.sqrt((u/s['rx'])**2+(v/s['ry'])**2)

def ss(e0,e1,x):
    t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)

def polyT(un,vn,deg=3):
    cols=[]
    for a in range(deg+1):
        for b in range(deg+1-a):
            cols.append((un**a)*(vn**b))
    return np.stack(cols,-1)

def build_master():
    mx=A.max(2); mn=A.min(2); sat=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
    synths={}; floors={}
    for slot in SLOTS:
        s=SLOTS[slot]; r=rmap(slot)
        ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
        un=((xx-s['cx'])*ca+(yy-s['cy'])*sa)/s['rx']
        vn=(-(xx-s['cx'])*sa+(yy-s['cy'])*ca)/s['ry']
        X=polyT(un,vn,3)
        clean=(mx>0.70)&(sat<0.15)&(r>0.55)&(r<1.00)
        m=clean.copy()
        for _ in range(2):
            coef=np.linalg.lstsq(X[m],A[m],rcond=None)[0]
            d=np.linalg.norm(A-X@coef,axis=2)
            m=clean&(d<=np.percentile(d[clean],75))
        coef=np.linalg.lstsq(X[m],A[m],rcond=None)[0]
        synth=np.clip(X@coef,0,1)
        synths[slot]=synth
        floors[slot]=synth[(r>0.50)&(r<0.72)].mean(0)
    COL=np.mean(np.stack([floors[k] for k in SLOTS]),0)
    out=A.copy(); info={}
    for slot in SLOTS:
        r=rmap(slot); synth=synths[slot]
        g=np.clip(COL/np.maximum(floors[slot],1e-3),0.85,1.25)
        synth=np.clip(synth*g,0,1)
        w=1.0-ss(0.900,0.975,r)
        w=ndimage.gaussian_filter(w.astype(np.float32),1.2)[...,None]
        out=out*(1-w)+synth*w
        crumb=(r>0.90)&(r<0.995)&(sat>0.14)&(mx>0.60)
        crumb=ndimage.binary_dilation(crumb,np.ones((7,7)))
        cw_=ndimage.gaussian_filter(crumb.astype(np.float32),2.5)[...,None]
        out=out*(1-cw_)+synth*cw_
        info[slot]=dict(floor=[round(float(x),3) for x in COL],gain=[round(float(x),3) for x in g])
    return np.clip(out,0,1),info

M,minfo=build_master()

def ss(e0,e1,x):
    t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)

def poly_terms(un,vn,deg=4):
    cols=[]
    for i in range(deg+1):
        for j in range(deg+1-i):
            cols.append((un**i)*(vn**j))
    return np.stack(cols,-1)

def matte(cat):
    im=Image.open(SRC%cat).convert('RGBA')
    a=np.asarray(im).astype(np.float32)/255.
    al=a[...,3]; rgb=a[...,:3]
    h,w=al.shape
    im2,f=LB.src_plate(cat)
    scx,scy,a1,a2,sang,_r=f
    ca,sa=math.cos(math.radians(sang)),math.sin(math.radians(sang))
    yy2,xx2=np.mgrid[0:h,0:w]
    u=(xx2-scx)*ca+(yy2-scy)*sa; v=-(xx2-scx)*sa+(yy2-scy)*ca
    un=u/a1; vn=v/a1; rr=np.sqrt(un*un+vn*vn)
    mx=rgb.max(2); mn=rgb.min(2)
    sat=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
    # 1) smooth floor model: normalized convolution over ceramic pixels only
    hp0=np.abs(rgb-ndimage.gaussian_filter(rgb,(5,5,0)))
    tex0=ndimage.gaussian_filter(hp0.max(2),3)
    rough=((sat>0.12)|(tex0>0.045)|(mx<0.45))&(rr<1.35)
    rough=ndimage.binary_dilation(rough,np.ones((9,9)))
    known=((~rough)&(al>0.5)&(rr<1.16)).astype(np.float32)
    num=rgb*known[...,None]
    for sg in (40.0,20.0,9.0):
        d=ndimage.gaussian_filter(known,sg)
        d=np.maximum(d,1e-3)
        model=np.stack([ndimage.gaussian_filter(num[...,k],sg)/d for k in range(3)],-1)
    model=np.clip(model,0,1)
    delta=np.linalg.norm(rgb-model,axis=2)
    tex=tex0
    # 2) alpha: deviation from the smooth floor model + texture detail, wide transition
    aa=np.maximum(ss(0.058,0.175,delta),0.85*ss(0.022,0.095,tex))
    # 3) ceramic/shadow guard: dark low-saturation low-texture areas are plate, not food
    lum=rgb.mean(2); flum=model.mean(2)
    sh_w=ss(0.020,0.090,flum-lum)*ss(0.34,0.12,sat)*ss(0.17,0.065,tex)
    br_w=ss(0.008,0.050,lum-flum)*ss(0.30,0.10,sat)*ss(0.15,0.055,tex)
    core=ndimage.binary_closing(aa>0.85,np.ones((9,9)))
    core=ndimage.binary_fill_holes(core)
    plate_kill=1.0-0.99*np.maximum(sh_w,br_w)
    aa=np.where(core,aa,aa*plate_kill)
    # any smooth, low-saturation, mid-brightness pixel outside the solid food = plate
    plate_like=ss(0.12,0.045,sat)*ss(0.18,0.05,tex)*ss(0.40,0.56,lum)*ss(0.88,0.76,lum)
    fs_=ndimage.gaussian_filter(core.astype(np.float32),1.5)
    aa=aa*(1.0-0.97*plate_like)
    guard=np.maximum(ss(0.08,0.22,sat),ss(0.030,0.090,tex))
    aa=aa*(0.03+0.97*guard)
    fl_col=model[(rr<0.60)].mean(0)
    cerm=(rr>0.93)&(rr<1.03)&(mx>0.50)
    cer_col=rgb[cerm].mean(0) if cerm.sum()>200 else fl_col
    dfl=np.linalg.norm(rgb-fl_col,axis=2)
    dce=np.linalg.norm(rgb-cer_col,axis=2)
    kill=np.maximum(ss(0.075,0.025,dfl),ss(0.130,0.050,dce))
    susp=float(((kill>0.5)&(aa>0.5)).sum()/max((aa>0.5).sum(),1))
    cor=ndimage.binary_closing(aa>0.90,np.ones((7,7)))
    fs2=ndimage.gaussian_filter(cor.astype(np.float32),1.5)
    aa=aa*(1.0-0.999*kill*(1.0-0.85*fs2))
    aa=aa*ss(0.30,0.90,al)
    aa[rr>1.30]=0
    lab,n=ndimage.label(aa>0.35)
    if n:
        sz=ndimage.sum(aa>0.35,lab,range(1,n+1))
        main=int(sz.argmax())+1
        keep=[main]+[i+1 for i in range(n) if (i+1)!=main and sz[i]>=0.02*sz.max()]
        aa=np.where(np.isin(lab,keep),aa,0)
    aa=ndimage.gaussian_filter(aa,1.3)
    aa=np.clip(aa,0,1)
    ys,xs=np.where(aa>0.5)
    fu=(xs-scx)*ca+(ys-scy)*sa; fv=-(xs-scx)*sa+(ys-scy)*ca
    fn=np.array([fu.mean()/a1,fv.mean()/a2])
    fext=float(np.percentile(np.sqrt((fu/a1)**2+(fv/a2)**2),99.9))
    kk=known>0.5
    core=kk&(rr<0.62)
    src_floor=rgb[core].mean(0) if core.sum()>500 else (rgb[kk].mean(0) if kk.sum()>200 else model.reshape(-1,3).mean(0))
    return rgb,aa,fn,fext,(scx,scy,a1,a2,sang),src_floor,float(delta[aa>0.5].mean()),model,susp

def place(master,slot,cat,inner=0.88,shadow=0.20,sh_off=6,sh_blur=16):
    s=SLOTS[slot]
    rgb,aa,fn,fext,(scx,scy,a1,a2,sang),src_floor,dmean,model,susp=matte(cat)
    r=rmap(slot)
    band=(r<=0.93)&(r>=0.30)
    tgt=master[band].mean(0)
    gain=np.clip(tgt/np.maximum(src_floor,1e-3),0.80,1.35)
    base=np.clip(rgb*gain,0,1)
    mg=np.clip(model*gain,0,1)
    rgbn=base
    ca_s,sa_s=math.cos(math.radians(sang)),math.sin(math.radians(sang))
    ca_t,sa_t=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    Rs=np.array([[ca_s,-sa_s],[sa_s,ca_s]]); Rt=np.array([[ca_t,-ca_t*0+ -sa_t],[sa_t,ca_t]])
    Rt=np.array([[ca_t,-sa_t],[sa_t,ca_t]])
    D=np.diag([1.0/a1,1.0/a1])
    scl=np.array([s['rx']*inner/fext,s['ry']*inner/fext])
    L=Rt@np.diag(scl)@Rs.T@D
    t=np.array([s['cx'],s['cy']])-L@np.array([scx,scy])-Rt@(np.diag(scl)@fn)
    Li=np.linalg.inv(L); ti=-Li@t
    co=(Li[0,0],Li[0,1],ti[0],Li[1,0],Li[1,1],ti[1])
    pr=np.dstack([rgbn,aa,mg]).squeeze()
    chans=[]
    for k in range(7):
        src=Image.fromarray((np.clip(pr[...,k],0,1)*255).astype(np.uint8))
        chans.append(np.asarray(src.transform((W,H),Image.AFFINE,co,resample=Image.BICUBIC)).astype(np.float32)/255.)
    ah=np.clip(chans[3],0,1)
    fh=np.dstack(chans[:3])
    mgh=np.dstack(chans[4:7])
    cw=1.0-ss(0.45,0.80,ah)
    fh=np.clip(fh+cw[...,None]*(master-mgh),0,1)
    out=master*(1-ah[...,None])+fh*ah[...,None]
    halo=(ah>0.02)&(ah<0.25)&(r<=1.05)
    pre=(master*(1-ah[...,None])+fh*ah[...,None])
    hb=[round(float(x),4) for x in pre[halo].mean(0)] if halo.sum()>50 else None
    hm=[round(float(x),4) for x in master[halo].mean(0)] if halo.sum()>50 else None
    sil=ndimage.binary_closing(ah>0.5,np.ones((9,9)))
    sil=ndimage.binary_fill_holes(sil).astype(np.float32)
    ash=np.clip(np.roll(sil,sh_off,axis=0),0,1)
    ash=ndimage.gaussian_filter(ash,sh_blur)
    sh=(shadow*ash*(1-ah))[...,None]
    out=out*(1-sh)
    rows=np.where((ah>0.5).sum(1)>3)[0]
    side=-1
    if len(rows)>5:
        w=(ah>0.5).sum(1)
        top,bot=rows[0],rows[-1]
        widest=top+int(np.argmax(w[top:bot+1]))
        side=int(bot-widest)
    hd=float(np.abs(pre-master)[halo].mean()) if halo.sum()>50 else 0.0
    hd2=float(np.abs(out-master)[halo].mean()) if halo.sum()>50 else 0.0
    return np.clip(out,0,1),dict(cat=cat,food_extent=round(fext,3),
        gain=[round(float(x),3) for x in gain],alpha_px=int((ah>0.5).sum()),
        delta_mean=round(dmean,3),plate_susp=round(susp,5),halo_px=int(halo.sum()),
        halo_diff_noshadow=round(hd,4),halo_diff_withshadow=round(hd2,4),
        halo_master_rgb=hm,halo_composite_rgb=hb,side_px=side,food_h=int(rows[-1]-rows[0]) if len(rows)>5 else 0)

PLAN=[{'top':'feteer','mid':'cakes','right':'nuts'},
      {'top':'pizza','mid':'nawashif','right':'drinks'}]
rep=[]
for i,plan in enumerate(PLAN):
    cur=M.copy(); info={}
    for slot,cat in plan.items():
        cur,d=place(cur,slot,cat,inner=0.92); info[slot]=d
    Image.fromarray((np.clip(cur,0,1)*255).astype(np.uint8)).save('/downloads/disc27-comp%d-1925.png'%(i+1))
    rep.append(info); print('comp%d'%(i+1),json.dumps(info,ensure_ascii=False))
json.dump(rep,open('/tmp/hero/disc27.json','w'),indent=1)
ZOOMS=[(0,'mid','cake'),(1,'right','drinks')]
for i,slot,tag in ZOOMS:
    img=Image.open('/downloads/disc27-comp%d-1925.png'%(i+1)).convert('RGB')
    s=SLOTS[slot]
    b=(int(s['cx']-s['rx']*1.10),int(s['cy']-s['ry']*1.10),int(s['cx']+s['rx']*1.10),int(s['cy']+s['ry']*1.10))
    b=(max(0,b[0]),max(0,b[1]),min(W,b[2]),min(H,b[3]))
    c=img.crop(b); c=c.resize((int(c.width*2),int(c.height*2)),Image.LANCZOS)
    p='/downloads/disc27-zoom-%s.png'%tag; c.save(p); print(p,c.size)
