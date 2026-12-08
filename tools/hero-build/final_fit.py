import numpy as np
import top_slot as TS, tv_place as TV, fitcheck as F
CENTRE={'top':(1483.0,60.0),'mid':(1199.1,557.9),'right':(1701.0,593.0)}
START={'top':500.0,'mid':402.0,'right':412.0}
_C={}
def fitted(slot,cat,rgb,al):
    key=(slot,cat)
    if key in _C: return _C[key]
    m=START[slot]
    for it in range(16):
        Rr,A,sh,ox,oy=TS.arrays(slot,rgb,al,m,CENTRE[slot])
        mm=F.measure(slot,A)
        if mm['pass_']: break
        m*=max(0.90, mm['limit']/mm['full_w']*0.99)
    _C[key]=(Rr,A,sh,mm,round(m,1))
    return _C[key]
