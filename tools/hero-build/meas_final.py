import numpy as np, json, math
from PIL import Image
from scipy import ndimage

orig=Image.open('/downloads/hero-original-1925x817.png').convert('RGB')
A=np.asarray(orig).astype(np.float32)/255.
H,W,_=A.shape
mx=A.max(2); mn=A.min(2)
s=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
m7=json.load(open('/tmp/hero/meas7.json'))

def ell(h,w,cx,cy,rx,ry,ang,scale=1.0):
    yy,xx=np.mgrid[0:h,0:w]
    ca,sa=math.cos(math.radians(ang)),math.sin(math.radians(ang))
    u=(xx-cx)*ca+(yy-cy)*sa; v=-(xx-cx)*sa+(yy-cy)*ca
    return ((u/(rx*scale))**2+(v/(ry*scale))**2)<=1.0

out={}
for k in ('top','mid','right'):
    r=m7[k]; f=r.get('rimfit') or r.get('botfit')
    cx,cy,rx,ry,ang=f['cx'],f['cy'],f['rx'],f['ry'],f['angle']
    well=ell(H,W,cx,cy,rx,ry,ang,0.985)
    food=well&((s>0.25)|(mx<0.56))
    food=ndimage.binary_opening(food,np.ones((3,3)))
    fl,fn=ndimage.label(food); fs=ndimage.sum(food,fl,range(1,fn+1))
    food=np.isin(fl,[i+1 for i in range(fn) if fs[i]>200])
    ys,xs=np.where(food)
    # food extent as fraction of the ellipse radius
    ca,sa=math.cos(math.radians(ang)),math.sin(math.radians(ang))
    u=(xs-cx)*ca+(ys-cy)*sa; v=-(xs-cx)*sa+(ys-cy)*ca
    rr=np.sqrt((u/rx)**2+(v/ry)**2)
    kt=min(0.96,float(np.percentile(rr,99.5))+0.02)
    fb=[int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max())]
    wb=[round(cx-rx*kt),round(cy-ry*kt),round(cx+rx*kt),round(cy+ry*kt)]
    pb=[round(cx-rx),round(cy-ry),round(cx+rx),round(cy+ry)]
    rec=dict(ellipse=dict(cx=round(cx,1),cy=round(cy,1),rx=round(rx,1),ry=round(ry,1),angle=ang),
        aspect=round(rx/ry,4),tilt_deg=round(math.degrees(math.acos(min(1,ry/rx))),1),
        plate_bbox_full=pb,plate_w=round(2*rx),plate_h=round(2*ry),
        plate_w_pct=round(2*rx/W*100,2),plate_h_pct=round(2*ry/H*100,2),
        visible_bbox=r['mask_bbox'],
        food_frac=round(kt,3),
        well_bbox=wb,well_w=round(2*rx*kt),well_h=round(2*ry*kt),
        well_w_pct=round(2*rx*kt/W*100,2),
        food_bbox=fb,food_w=int(fb[2]-fb[0]+1),food_h=int(fb[3]-fb[1]+1),
        food_w_pct=round((fb[2]-fb[0]+1)/W*100,2),
        food_w_pct_plate=round((fb[2]-fb[0]+1)/(2*rx)*100,1),
        display_px=dict(hero_css_w=740, note='image served at 1400 wide, hero box 740 CSS px at 1280 viewport'),
        css_w_at_1400=round(2*rx/1925*740,1), css_well_at_1400=round(2*rx*kt/1925*740,1))
    out[k]=rec
    print('==',k); print(json.dumps(rec,ensure_ascii=False,indent=1))

# span of the three plates
xs0=min(out[k]['visible_bbox'][0] for k in out); xs1=max(out[k]['visible_bbox'][2] for k in out)
print('\nplates occupy x %d..%d = %.1f%%..%.1f%% of width'%(xs0,xs1,xs0/W*100,xs1/W*100))
json.dump(out,open('/tmp/hero/final_meas.json','w'),indent=1)
