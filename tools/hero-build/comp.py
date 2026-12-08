import numpy as np, json, math
from PIL import Image, ImageDraw
import layers as LB

W,H=1925,817
orig=np.asarray(Image.open('/downloads/hero-original-1925x817.png').convert('RGB')).astype(np.float32)/255.
bgimg=Image.open('/tmp/hero/final/hero-bg-1925.webp').convert('RGB')
bg=np.asarray(bgimg).astype(np.float32)/255.
meta=json.load(open('/tmp/hero/final/meta.json'))
SLOTS=LB.SLOTS
yy,xx=np.mgrid[0:H,0:W]

def r2map(slot):
    s=SLOTS[slot]; ca,sa=math.cos(math.radians(s['ang'])),math.sin(math.radians(s['ang']))
    u=(xx-s['cx'])*ca+(yy-s['cy'])*sa; v=-(xx-s['cx'])*sa+(yy-s['cy'])*ca
    return np.sqrt((u/s['rx'])**2+(v/s['ry'])**2)

def canvas(slot,cat):
    m=meta['%s/%s'%(slot,cat)]
    im=Image.open('/tmp/hero/final/'+m['file']).convert('RGBA').resize((m['px']['w'],m['px']['h']),Image.LANCZOS)
    can=Image.new('RGBA',(W,H),(0,0,0,0)); can.paste(im,(int(round(m['px']['left'])),int(round(m['px']['top']))),im)
    a=np.asarray(can).astype(np.float32)/255.
    return a[...,:3],a[...,3]

STATS={}
def hero_stats(slot):
    if slot in STATS: return STATS[slot]
    r=r2map(slot); R=(r<=1.0)&(r>=0.93)
    t=orig[R].reshape(-1,3)
    STATS[slot]=(t.mean(0),t.std(0))
    return STATS[slot]

def norm_layer(slot,cat):
    rgb,al=canvas(slot,cat)
    tm,ts=hero_stats(slot)
    r=r2map(slot)
    msk=(r<=1.0)&(r>=0.93)&(al>0.5)
    if msk.sum()<200: return rgb,al,dict(skip=True)
    src=rgb[msk].reshape(-1,3)
    sm=src.mean(0); ss=np.maximum(src.std(0),1e-3)
    norm=np.clip((rgb-sm)/ss*ts+tm,0,1)
    wgt=np.clip((r-0.55)/0.40,0,1)[...,None]
    corr=rgb*(1-wgt)+norm*wgt
    after=corr[msk].reshape(-1,3)
    d=dict(before=round(float(np.abs(src-tm).mean()*255),1),after=round(float(np.abs(after-tm).mean()*255),1))
    return np.clip(corr,0,1),al,d

PLAN=[{'top':'feteer','mid':'cakes','right':'nuts'},
      {'top':'pizza','mid':'nawashif','right':'drinks'}]
comps=[];report={}
for i,plan in enumerate(PLAN):
    out=bg.copy()
    for slot,cat in plan.items():
        rgb,al,d=norm_layer(slot,cat)
        report['comp%d/%s/%s'%(i+1,slot,cat)]=d
        out=out*(1-al[...,None])+rgb*al[...,None]
    im=Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8))
    im.save('/downloads/hero-comp%d-1925.png'%(i+1))
    comps.append(im)
    print('comp%d saved %s'%(i+1,im.size))
json.dump(report,open('/tmp/hero/rimC_all.json','w'),indent=1)
for k,v in report.items(): print('  %-24s rim diff before %s after %s'%(k,v.get('before'),v.get('after')))

# pixel diff outside the plates
a1=np.asarray(comps[0]).astype(np.int16); a2=np.asarray(comps[1]).astype(np.int16)
outside=np.ones((H,W),bool)
for slot in SLOTS:
    outside&=~(r2map(slot)<=1.02)
d=np.abs(a1-a2).max(2)
print('pixel diff outside plates: max=%d  mean=%.4f  nonzero px=%d'%(d[outside].max(),d[outside].mean(),(d[outside]>0).sum()))
inside=np.ones((H,W),bool)
for slot in SLOTS:
    inside&=(r2map(slot)<=0.98)
print('inside plates: nonzero px=%d mean=%.1f'%((d[inside]>0).sum(),d[inside].mean()))
json.dump({'outside_max':int(d[outside].max()),'outside_nonzero':int((d[outside]>0).sum()),
           'inside_nonzero':int((d[inside]>0).sum()),'inside_mean':round(float(d[inside].mean()),2)},
          open('/tmp/hero/pixdiff.json','w'),indent=1)

# 2x rim crops: two plates from different categories
box=(1080,180,1500,410); sc=2
crops=[]
for i,im in enumerate(comps):
    crops.append((im.crop(box),'comp%d  top slot: %s'%(i+1,PLAN[i]['top'])))
w=crops[0][0].width*sc; h=crops[0][0].height*sc
o=Image.new('RGB',(w+20,(h+30)*2+10),(24,24,26)); dd=ImageDraw.Draw(o)
for i,(c,lb) in enumerate(crops):
    y=6+i*(h+30); dd.text((8,y),lb,fill=(235,235,235)); o.paste(c.resize((w,h),Image.LANCZOS),(10,y+22))
o.save('/downloads/hero-comp-rim-2x.png'); print('saved hero-comp-rim-2x',o.size)
