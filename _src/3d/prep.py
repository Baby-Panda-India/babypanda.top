# grade colour + add fine canopy / basalt-layer detail; writes <s>-H.npy (metres, 1024) and <s>-col.png
import json,glob,sys,numpy as np
from PIL import Image,ImageFilter
from concurrent.futures import ProcessPoolExecutor
N=1024
def up(a,n): return np.asarray(Image.fromarray(a.astype(np.float32),'F').resize((n,n),Image.BICUBIC))
def noise(rng,f): return up(rng.random((f,f)).astype(np.float32)*2-1,N)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def blur(a,r):
    k=np.arange(-int(3*r)-1,int(3*r)+2);w=np.exp(-k*k/(2*r*r));w/=w.sum();p=len(k)//2;a=a.astype(np.float32)
    for _ in range(2):
        q=np.pad(a,((p,p),(0,0)),'edge');a=sum(w[i]*q[i:i+a.shape[0]] for i in range(len(k))).astype(np.float32).T
    return a
def run(s):
    m=json.load(open(f'data/{s}.json'));rng=np.random.default_rng(abs(hash(s))%999 if 0 else sum(map(ord,s)))
    H=up(np.load(f'data/{s}-h.npy'),N);c=m['side']*1000/(N-1)
    H=blur(H,3)*.75+H*.25
    gy,gx=np.gradient(H,c);sl=np.degrees(np.arctan(np.hypot(gx,gy)));sl=blur(sl,1.5)
    S=np.asarray(Image.open(f'data/{s}-sat.png').convert('RGB')).astype(np.float32)/255
    for k in range(3):
        lo,hi=np.percentile(S[...,k],[1,99]);S[...,k]=np.clip((S[...,k]-lo*.8)/(max(hi,.35)-lo*.8),0,1)
    R,G,B=S[...,0],S[...,1],S[...,2];L=S@np.array([.3,.55,.15],np.float32)
    veg=ss(-.10,.07,blur(G-R,1.2))
    raw=np.asarray(Image.open(f'data/{s}-sat.png').convert('RGB')).astype(np.float32)/255
    wat=blur(((raw[...,2]>raw[...,0]*1.12)&(raw.sum(2)<.75)&(sl<1.1)).astype(np.float32),5);wat=ss(.62,.9,wat)
    rock=ss(38,56,sl+6*noise(rng,90))
    def mix(a,b,t): return a+(b-a)*t[...,None]
    P=lambda h: np.array([int(h[i:i+2],16)/255 for i in(1,3,5)],np.float32)**2.2
    ones=np.ones((N,N,1),np.float32)
    v=mix(ones*P('#1d3511'),ones*P('#7f9a3f'),ss(.12,.75,L)); d=mix(ones*P('#5e5327'),ones*P('#cdb27a'),ss(.2,.85,L))
    base=mix(d,v,np.clip(veg*.85+.28,0,1)); base=base*.72+(S**2.2)*.28
    band=.5+.5*np.sin(H/7.5+1.2*noise(rng,40)); rk=mix(ones*P('#4a4238'),ones*P('#8a7b69'),np.clip(band*.22+.5*L+.2,0,1))
    base=mix(base,rk,rock*.8); base=mix(base,ones*P('#123238'),wat)
    base*=(1+.16*noise(rng,300)+.12*noise(rng,120))[...,None]*(1-.0)
    can=np.abs(noise(rng,420))*.6+np.abs(noise(rng,200))*.6
    amp=c*1.0
    H2=H+(1-wat)*(1-rock)*veg*can*amp*1.5+rock*np.abs(noise(rng,260))*amp*1.2
    np.save(f'data/{s}-H.npy',H2.astype(np.float32))
    out=(np.clip(base,0,1)**(1/2.2)*255).astype(np.uint8);Image.fromarray(out).save(f'data/{s}-col.png')
    return s
if __name__=='__main__':
    ss_=sys.argv[1:] or [f[5:-5] if 0 else __import__('os').path.basename(f)[:-5] for f in glob.glob('data/*.json')]
    with ProcessPoolExecutor(4) as ex: print(*ex.map(run,ss_))
