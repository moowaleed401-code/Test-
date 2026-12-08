"""Rebuild the 12 promo plates so every slide shares one identical plate layer.
Run from the repo root:  python3 tools/plate_gen.py
Writes img/hero/plates/norm/*.webp (900x900). Plate ellipses below are hand-measured
off a 40px grid overlay of the source photos (cx,cy,rx,ry in source px)."""
import glob, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PL={
 'cakes':(380,360,365,275),'chocolate':(380,327,337,282),'drinks':(377,340,342,300),
 'fatayer':(380,370,355,330),'feteer':(380,342,375,287),'nawashif':(380,335,360,280),
 'nuts':(380,332,365,287),'offers':(380,332,365,287),'pantry':(360,330,340,290),
 'pizza':(380,340,370,300),'sharqiya':(380,365,375,335),'western':(385,342,355,307),
}
CW=CH=900; CX,CY=450.0,460.0; RX,RY=430.0,345.0; K=0.97; BAND=(15,63,47)
names=sorted(PL)

def warp(name,k=K):
    cx,cy,rx,ry=PL[name]
    src=Image.open('img/hero/plates/%s.webp'%name).convert('RGBA')
    sx=(RX*k)/rx; sy=(RY*k)/ry
    big=src.resize((max(1,int(round(src.size[0]*sx))),max(1,int(round(src.size[1]*sy)))),Image.LANCZOS)
    c=Image.new('RGBA',(CW,CH),(0,0,0,0))
    c.alpha_composite(big,(int(round(CX-cx*sx)),int(round(CY-cy*sy))))
    return c

def main():
    W={n:warp(n) for n in names}
    yy,xx=np.mgrid[0:CH,0:CW]
    rr=np.sqrt(((xx-CX)/RX)**2+((yy-CY)/RY)**2)
    surf=np.zeros((CH,CW,3),np.float32)
    for ch,v in enumerate((251,248,242)): surf[...,ch]=v*(1.0-0.05*np.clip(rr,0,1)**2)
    surface=Image.fromarray(np.clip(surf,0,255).astype(np.uint8)).convert('RGBA')
    am=Image.new('L',(CW,CH),0); ImageDraw.Draw(am).ellipse([CX-RX,CY-RY,CX+RX,CY+RY],fill=255)
    surface.putalpha(am.filter(ImageFilter.GaussianBlur(0.9)))
    ring=warp('chocolate',k=1.0).copy()
    rm=Image.new('L',(CW,CH),0); ImageDraw.Draw(rm).ellipse([CX-RX,CY-RY,CX+RX,CY+RY],fill=255)
    inner=Image.new('L',(CW,CH),255); ImageDraw.Draw(inner).ellipse([CX-RX*0.868,CY-RY*0.868,CX+RX*0.868,CY+RY*0.868],fill=0)
    ring.putalpha(Image.composite(rm,Image.new('L',(CW,CH),0),inner).filter(ImageFilter.GaussianBlur(0.8)))
    fade=Image.fromarray((255*np.clip((CW-1-xx)/95.,0,1)*np.clip((CH-1-yy)/45.,0,1)
                          *np.clip(yy/25.,0,1)*np.clip(xx/25.,0,1)).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0))
    for n in names:
        food=W[n].copy()
        m=Image.new('L',(CW,CH),0); ImageDraw.Draw(m).ellipse([CX-RX*0.872,CY-RY*0.872,CX+RX*0.872,CY+RY*0.872],fill=255)
        food.putalpha(Image.composite(food.getchannel('A'),Image.new('L',(CW,CH),0),m.filter(ImageFilter.GaussianBlur(1.0))))
        o=W[n].copy(); o.alpha_composite(surface); o.alpha_composite(food); o.alpha_composite(ring)
        o.putalpha(Image.composite(o.getchannel('A'),Image.new('L',(CW,CH),0),fade))
        bg=Image.new('RGBA',o.size,BAND+(255,)); bg.alpha_composite(o)
        bg.convert('RGB').save('img/hero/plates/norm/%s.webp'%n,quality=90,method=6)
        print('wrote',n)
if __name__=='__main__': main()
