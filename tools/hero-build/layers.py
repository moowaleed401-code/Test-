import numpy as np, json, math
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

SRC='/home/sandbox/Test-/img/hero/plates/src/%s.png'
OUT='/tmp/hero/layers'
import os; os.makedirs(OUT,exist_ok=True)

SLOTS={
 'top':  dict(cx=1483.1,cy=-22.5, rx=424.7,ry=375.1,ang=3.5),
 'mid':  dict(cx=1199.1,cy=557.9, rx=257.4,ry=237.7,ang=2.5),
 'right':dict(cx=1787.9,cy=610.5, rx=314.3,ry=291.6,ang=-1.6),
}
CATS={'top':['sharqiya','feteer','fatayer','pizza'],
      'mid':['cakes','chocolate','western','nawashif'],
      'right':['nuts','pantry','drinks']}
ALL=['sharqiya','feteer','fatayer','pizza','cakes','chocolate','western','nawashif','nuts','pantry','drinks','offers']

def fit_ell(xs,ys,iters=14):
    xs=np.array(xs,float); ys=np.array(ys,float); keep=np.ones(len(xs),bool); dd=None
    for it in range(iters):
        X=xs[keep]; Y=ys[keep]
        if len(X)<12: return None
        mx_,my_=X.mean(),Y.mean(); s0=max(X.std(),Y.std(),1e-9)
        Xn=(X-mx_)/s0; Yn=(Y-my_)/s0
        A=np.column_stack([Xn**2,Xn*Yn,Yn**2,Xn,Yn,np.ones_like(Xn)])
        _,_,Vt=np.linalg.svd(A,full_matrices=False); c=Vt[-1]
        Aq,Bq,Cq,Dq,Eq,Fq=c
        M=np.array([[Aq,Bq/2],[Bq/2,Cq]])
        try: cen=np.linalg.solve(2*M,[-Dq,-Eq])
        except Exception: return None
        val=Aq*cen[0]**2+Bq*cen[0]*cen[1]+Cq*cen[1]**2+Dq*cen[0]+Eq*cen[1]+Fq
        ev,evec=np.linalg.eigh(M)
        if np.any(-val/ev<=0): return None
        ax=np.sqrt(-val/ev)
        o=np.argsort(ax)[::-1]; ax=ax[o]; evec=evec[:,o]
        ang=math.atan2(evec[1,0],evec[0,0])
        cx=mx_+cen[0]*s0; cy=my_+cen[1]*s0
        a1=ax[0]*s0; a2=ax[1]*s0
        ca,sa=math.cos(ang),math.sin(ang)
        u=(xs-cx)*ca+(ys-cy)*sa; v=-(xs-cx)*sa+(ys-cy)*ca
        dd=np.sqrt((u/a1)**2+(v/a2)**2)-1
        nk=np.abs(dd)<max(0.04,np.percentile(np.abs(dd),85))
        if nk.sum()<12: break
        keep=nk
    a=math.degrees(ang)%180
    if a>90: a-=180
    return cx,cy,a1,a2,a,float(np.abs(dd[keep]).mean())

def src_plate(name):
    """fit the plate ellipse from the alpha silhouette (robust to pale food)"""
    im=Image.open(SRC%name).convert('RGBA')
    a=np.asarray(im).astype(np.float32)/255.
    al=a[...,3]; H,W=al.shape
    m0=al>0.5
    filled=ndimage.binary_fill_holes(m0)
    er=ndimage.binary_erosion(filled,np.ones((3,3)))
    bnd=filled&~er
    ys,xs=np.where(bnd)
    k=(xs>3)&(xs<W-4)&(ys>3)&(ys<H-4)
    f=fit_ell(xs[k],ys[k])
    if f is None:
        ys,xs=np.where(m0)
        f=fit_ell(xs,ys)
    return im,f

def layer(name,slot,pad=2,quality=82):
    sl=SLOTS[slot]
    ca,sa=math.cos(math.radians(sl['ang'])),math.sin(math.radians(sl['ang']))
    hw=math.sqrt((sl['rx']*ca)**2+(sl['ry']*sa)**2)
    hh=math.sqrt((sl['rx']*sa)**2+(sl['ry']*ca)**2)
    LW=int(math.ceil(2*hw))+pad*2; LH=int(math.ceil(2*hh))+pad*2
    im,f=src_plate(name)
    if f is None: raise RuntimeError('fit failed '+name)
    scx,scy,srx,sry,sang,resid=f
    # source ellipse -> layer ellipse (centre of canvas, rx,ry, sl.ang)
    dc=(LW/2.0,LH/2.0)
    Rs=np.array([[math.cos(math.radians(sang)),-math.sin(math.radians(sang))],[math.sin(math.radians(sang)),math.cos(math.radians(sang))]])
    Rt=np.array([[ca,-sa],[sa,ca]])
    S=np.array([[sl['rx']/srx,0],[0,sl['ry']/sry]])
    L=Rt@S@Rs.T
    t=np.array(dc)-L@np.array([scx,scy])
    Li=np.linalg.inv(L); ti=-Li@t
    coeff=(Li[0,0],Li[0,1],ti[0],Li[1,0],Li[1,1],ti[1])
    out=im.transform((LW,LH),Image.AFFINE,coeff,resample=Image.BICUBIC)
    # clip to the layer ellipse so nothing spills past the ceramic edge
    mask=Image.new('L',(LW,LH),0)
    d=ImageDraw.Draw(mask)
    p=[]
    for i in range(181):
        th=2*math.pi*i/180
        ux=sl['rx']*math.cos(th); uy=sl['ry']*math.sin(th)
        p.append((dc[0]+ux*ca-uy*sa, dc[1]+ux*sa+uy*ca))
    d.polygon(p,fill=255)
    out.putalpha(Image.composite(out.getchannel('A'),Image.new('L',(LW,LH),0),mask))
    pos=(sl['cx']-LW/2.0, sl['cy']-LH/2.0)
    return out,pos,dict(name=name,slot=slot,size=[LW,LH],pos=[round(pos[0],2),round(pos[1],2)],
        src_ellipse=dict(cx=round(scx,1),cy=round(scy,1),rx=round(srx,1),ry=round(sry,1),ang=round(sang,1),resid=round(resid,4)))

if __name__=='__main__':
    meta={}
    for slot,cats in CATS.items():
        for c in cats:
            im,pos,m=layer(c,slot)
            fp='%s/%s-%s.webp'%(OUT,slot,c)
            im.save(fp,'WEBP',quality=82,method=6)
            m['file']=fp; m['bytes']=os.path.getsize(fp)
            meta['%s/%s'%(slot,c)]=m
            print('%-16s %-10s layer %dx%d at (%.1f,%.1f)  %d KB  srcfit r=%.3f'%(slot,c,im.width,im.height,pos[0],pos[1],os.path.getsize(fp)//1024,m['src_ellipse']['resid']))
    json.dump(meta,open('/tmp/hero/layers/meta.json','w'),indent=1)
    print('total KB',sum(v['bytes'] for v in meta.values())//1024)
