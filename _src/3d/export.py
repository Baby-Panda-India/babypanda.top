import json,glob,os,numpy as np
from PIL import Image
G=200; os.makedirs('out',exist_ok=True)
T={t['id']:t for t in json.load(open(os.environ['THADAM_TRAILS'],encoding='utf8'))['trails']}
ex=json.load(open('exag.json'));tot=0
def rs(a,n): return np.asarray(Image.fromarray(a.astype(np.float32),'F').resize((n,n),Image.LANCZOS))
for f in sorted(glob.glob('data/*.json')):
    m=json.load(open(f));s=m['id'];H=rs(np.load(f'data/{s}-h.npy'),G)
    lo,hi=float(H.min()),float(H.max());q=np.round((H-lo)/(hi-lo)*1600).astype(int)
    b=bytearray()
    for y in range(G):
        for x in range(G):
            l=q[y,x-1] if x else (q[y-1,x] if y else 0);u=q[y-1,x] if y else l;c=q[y-1,x-1] if x and y else u
            d=int(q[y,x]-(l+u-c if x and y else l))
            if -127<=d<=127:b.append(d&255)
            else:b.append(128);b+=int(d).to_bytes(2,'little',signed=True)
    open(f'out/{s}.bin','wb').write(b);tot+=len(b)
    o=dict(id=s,g=G,lo=round(lo,1),hi=round(hi,1),side=m['side'],ex=ex[s])
    t=T.get(s)
    if t and t.get('route'):
        w,so,e,n=m['box'];r=np.array(t['route'],float);cum=np.array(t['cumM'],float)
        my=lambda la:np.log(np.tan(np.pi/4+np.radians(la)/2))
        X=(r[:,0]-w)/(e-w)-.5;Y=(my(r[:,1])-my(so))/(my(n)-my(so))-.5
        k=min(260,max(120,int(cum[-1]/40)));d=np.linspace(0,cum[-1],k)
        o['route']=[[round(float(np.interp(v,cum,X)),4),round(float(np.interp(v,cum,Y)),4),round(float(np.interp(v,cum,r[:,2]))),round(float(v))] for v in d]
        o['out']=int(np.sum((np.abs(X)>.5)|(np.abs(Y)>.5)))
        print(s,len(b),k,'outside',o['out'],[ (w.get('name') or w) for w in (t.get('waypoints') or [])][:6])
    json.dump(o,open(f'out/{s}.json','w'),separators=(',',':'))
print(tot)
