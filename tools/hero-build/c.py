import numpy as np, json, math
from PIL import Image, ImageDraw
import layers as LB

W,H=1925,817
orig=np.asarray(Image.open('/downloads/hero-original-1925x817.png').convert('RGB')).astype(np.float32)/255.
bg=Image.open('/tmp/hero/final/hero-bg-1925.webp').convert('RGB')
meta=json.load(open('/tmp/hero/final/meta.json'))
SLOTS=LB.SLOTS
yy,xx=np.mgrid[0:H,0:W]

def ring(slot,lo=0.93,hi=1.0):
    s=SLOTS[slot]; ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    u=(xx-s['cx'])*ca+(yy-s['cy'])*sa; v=-(xx-s['cx'])*sa+(yy-s['cy'])*ca
    r2=(u/s['rx'])**2+(v/s['ry'])**2
    return (r2<=hi*hi)&(r2>=lo*lo)

def canvas(slot,cat):
    m=meta['%s/%s'%(slot,cat)]
    im=Image.open('/tmp/hero/final/'+m['file']).convert('RGBA').resize((m['px']['w'],m['px']['h']),Image.LANCZOS)
    can=Image.new('RGBA',(W,H),(0,0,0,0)); can.paste(im,(int(round(m['px']['left'])),int(round(m['px']['top']))),im)
    a=np.asarray(can).astype(np.float32)/255.
    return a[...,:3],a[...,3]

slot='top'; cats=['feteer','pizza','fatayer']
R=ring(slot)
tgt=orig[R].reshape(-1,3)
tm,ts=tgt.mean(0),tgt.std(0)
print('hero rim mean',np.round(tm*255,1),'std',np.round(ts*255,1))
res={}
outs={}
for c in cats:
    rgb,al=canvas(slot,c)
    msk=R&(al>0.5)
    src=rgb[msk].reshape(-1,3)
    sm,ss=src.mean(0),np.maximum(src.std(0),1e-3)
    print('%-9s src rim mean %s std %s'%(c,np.round(sm*255,1),np.round(ss*255,1)))
    # global per-channel mean/std match
    norm=np.clip((rgb-sm)/ss*ts+tm,0,1)
    # keep the food's own look: blend the correction by distance from the rim
    ca,sa=math.cos(math.radians(SLOTS[slot]['ang'])),math.sin(math.radians(SLOTS[slot]['ang']))
    u=(xx-SLOTS[slot]['cx'])*ca+(yy-SLOTS[slot]['cy'])*sa; v=-(xx-SLOTS[slot]['cx'])*sa+(yy-SLOTS[slot]['cy'])*ca
    r=np.sqrt((u/SLOTS[slot]['rx'])**2+(v/SLOTS[slot]['ry'])**2)
    wgt=np.clip((r-0.55)/0.40,0,1)[...,None]      # full correction at the rim, none at the centre
    corr=rgb*(1-wgt)+norm*wgt
    m2=R&(al>0.5)
    after=corr[m2].reshape(-1,3)
    res[c]=dict(before=round(float(np.abs(src-tm).mean()*255),1),after=round(float(np.abs(after-tm).mean()*255),1))
    print('   rim diff vs hero: before %.1f  after %.1f  (of 255)'%(res[c]['before'],res[c]['after']))
    outs[c]=corr
json.dump(res,open('/tmp/hero/rimC.json','w'),indent=1)

# render (C) composites and compare with (B)
def comp(rgbarr):
    a=np.asarray(bg).astype(np.float32)/255.
    al=canvas(slot,cats[0])[1]*0  # placeholder
    return a
def comp2(rgbarr,cat):
    _,al=canvas(slot,cat)
    a=np.asarray(bg).astype(np.float32)/255.
    out=a*(1-al[...,None])+rgbarr*al[...,None]
    return Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8))
box=(1080,180,1520,420); sc=2
rows=[];labels=[]
B={c:Image.open('/tmp/hero/B-%s.png'%c).convert('RGB') for c in ['feteer','pizza']}
for c in ['feteer','pizza']:
    rows.append(B[c].crop(box)); labels.append('B  master ceramic + matted food (%s)'%c)
for c in ['feteer','pizza']:
    rows.append(comp2(outs[c],c).crop(box)); labels.append('C  source plate + rim colour match (%s)'%c)
w=rows[0].width*sc; h=rows[0].height*sc
out=Image.new('RGB',(w*2+30,(h+30)*2+20),(24,24,26)); d=ImageDraw.Draw(out)
for i,r_ in enumerate(rows):
    rr=i//2; cc=i%2; x=10+cc*(w+10); y=10+rr*(h+30)
    d.text((x+2,y+2),labels[i],fill=(235,235,235))
    out.paste(r_.resize((w,h),Image.LANCZOS),(x,y+22))
out.save('/downloads/BC-rim-compare-2x.png')
print('saved BC-rim-compare-2x',out.size)
