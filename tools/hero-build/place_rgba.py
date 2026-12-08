"""Hero-plate placement pipeline.
Scale reference = the item's MAIN MASS (5th-95th percentile box of opaque pixels),
not the outermost crumb, so scattered grains don't shrink the subject.
Fill is a fraction of the slot DIAMETER (locked): max dimension of the mass box = 0.92 * 2*rx.
"""
import numpy as np, math
from PIL import Image
from scipy import ndimage
import layers as LB

W,H=1925,817
SLOTS=LB.SLOTS

def load_rgba(path):
    a=np.asarray(Image.open(path).convert('RGBA')).astype(np.float32)/255.
    return a[...,:3],a[...,3]

def trim(rgb,al,thr=0.02):
    ys,xs=np.where(al>thr)
    y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    return rgb[y0:y1,x0:x1],al[y0:y1,x0:x1]

def mass_box(al,lo=5,hi=95):
    ys,xs=np.where(al>0.5)
    if len(xs)<50: ys,xs=np.where(al>0.05)
    x0,x1=np.percentile(xs,[lo,hi]); y0,y1=np.percentile(ys,[lo,hi])
    return float(x0),float(y0),float(x1),float(y1)

def bbox(al):
    ys,xs=np.where(al>0.02)
    return float(xs.min()),float(ys.min()),float(xs.max()+1),float(ys.max()+1)

def fit_arrays(slot,rgb,al,fill=0.92,ref='mass',shadow=0.20,sh_off=6,sh_blur=16):
    s=SLOTS[slot]
    rgb,al=trim(rgb,al)
    h,w=al.shape
    x0,y0,x1,y1=(mass_box(al) if ref=='mass' else bbox(al))
    ext=max(x1-x0,y1-y0)
    k=(2*s['rx']*fill)/max(ext,1e-3)
    nw,nh=max(2,int(round(w*k))),max(2,int(round(h*k)))
    r=np.asarray(Image.fromarray((np.clip(rgb,0,1)*255).astype(np.uint8)).resize((nw,nh),Image.LANCZOS)).astype(np.float32)/255.
    a=np.asarray(Image.fromarray((al*255).astype(np.uint8)).resize((nw,nh),Image.LANCZOS)).astype(np.float32)/255.
    if abs(s['ang'])>0.01:
        r=np.asarray(Image.fromarray((r*255).astype(np.uint8)).rotate(s['ang'],resample=Image.BICUBIC,expand=True)).astype(np.float32)/255.
        a=np.asarray(Image.fromarray((a*255).astype(np.uint8)).rotate(s['ang'],resample=Image.BICUBIC,expand=True)).astype(np.float32)/255.
    nh,nw=a.shape
    mx0,my0,mx1,my1=mass_box(a)
    mc=np.array([(mx0+mx1)/2.0,(my0+my1)/2.0])
    tgt=np.array([s['cx'],s['cy']])
    ox=int(round(tgt[0]-mc[0])); oy=int(round(tgt[1]-mc[1]))
    A=np.zeros((H,W),np.float32); R=np.zeros((H,W,3),np.float32)
    sx0,sy0=max(0,-ox),max(0,-oy); dx0,dy0=max(0,ox),max(0,oy)
    cw=min(nw-sx0,W-dx0); ch=min(nh-sy0,H-dy0)
    A[dy0:dy0+ch,dx0:dx0+cw]=a[sy0:sy0+ch,sx0:sx0+cw]
    R[dy0:dy0+ch,dx0:dx0+cw]=r[sy0:sy0+ch,sx0:sx0+cw]
    sil=ndimage.binary_fill_holes(ndimage.binary_closing(A>0.5,np.ones((9,9)))).astype(np.float32)
    sh=shadow*ndimage.gaussian_filter(np.roll(sil,sh_off,axis=0),sh_blur)
    info=dict(slot=slot,fill=fill,ref=ref,item_px=[int(nw),int(nh)],
              mass_px=[int(round(mx1-mx0)),int(round(my1-my0))],
              mass_vs_plate=round(max(mx1-mx0,my1-my0)/(2*s['rx']),3),
              bbox_px=[int(x1-x0),int(y1-y0)],src_scale=round(k,4))
    return R,A,sh,info

def place(master,slot,rgb,al,fill=0.92,ref='mass',shadow=0.20,sh_off=6,sh_blur=16):
    R,A,sh,info=fit_arrays(slot,rgb,al,fill,ref,shadow,sh_off,sh_blur)
    out=master*(1-A[...,None])+R*A[...,None]
    out=out*(1-(sh*(1-A))[...,None])
    info['alpha_px']=int((A>0.5).sum())
    return np.clip(out,0,1),info
