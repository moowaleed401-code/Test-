import json, math
import numpy as np
from PIL import Image, ImageDraw

d=json.load(open('/tmp/hero/final_meas.json'))
orig=Image.open('/downloads/hero-original-1925x817.png').convert('RGB')
ov=orig.copy(); dr=ImageDraw.Draw(ov)
cols={'top':(255,70,70),'mid':(80,170,255),'right':(255,215,0)}
def ell(cx,cy,a1,a2,ang,scale=1.0):
    t=np.linspace(0,2*np.pi,720); ca,sa=math.cos(math.radians(ang)),math.sin(math.radians(ang))
    ux=a1*scale*np.cos(t); uy=a2*scale*np.sin(t)
    return np.column_stack([cx+ux*ca-uy*sa, cy+ux*sa+uy*ca])
for k,v in d.items():
    e=v['ellipse']
    p=ell(e['cx'],e['cy'],e['rx'],e['ry'],e['angle'])
    dr.line([tuple(q) for q in p],fill=cols[k],width=4)
    pw=ell(e['cx'],e['cy'],e['rx'],e['ry'],e['angle'],0.88)
    dr.line([tuple(q) for q in pw],fill=(0,255,140),width=3)
    fb=v['food_bbox']
    dr.rectangle(fb,outline=(255,255,255),width=3)
    x0,y0=max(2,min(fb[0],int(e['cx']-e['rx']))+6), max(2,min(fb[1],int(e['cy']-e['ry']))+6)
    dr.text((x0,y0),'%s  plate %.0fx%.0f px (%.1f%% W)  food %.0fx%.0f (%.1f%% W)  tilt %.1f'%(
        k.upper(),v['plate_w'],v['plate_h'],v['plate_w_pct'],v['food_w'],v['food_h'],v['food_w_pct'],v['tilt_deg']),fill=cols[k])
ov.resize((1400,594),Image.LANCZOS).save('/downloads/hero-measurements-1400.png')
print('ok')
