import json,math,os,io,sys,urllib.request,concurrent.futures as cf
import numpy as np
from PIL import Image
T=json.load(open(os.environ['THADAM_TRAILS'],encoding='utf8'))['trails']
MIN={'harishchandragad':6.6,'mangi-tungi':4.2,'sandhan-valley':5.0,'tada-falls':4.6,'sondai-fort':3.8,'gundar-zero-point':4.4,'kalu-waterfall':5.2,'velliangiri':6.4}
SHIFT={'harishchandragad':(-0.9,-0.4)}  # km east, north
sites={}
for x in T:
    if x['id']=='longwood-shola':continue
    lo=[p[0] for p in x['route']];la=[p[1] for p in x['route']]
    cx,cy=(min(lo)+max(lo))/2,(min(la)+max(la))/2
    kx=111.32*math.cos(math.radians(cy));ky=110.57
    span=max((max(lo)-min(lo))*kx,(max(la)-min(la))*ky)
    side=max(MIN.get(x['id'],0),span*1.32)
    dx,dy=SHIFT.get(x['id'],(0,0))
    sites[x['id']]=(cx+dx/kx,cy+dy/ky,side)
sites['karnala-fort']=(73.1185,18.8815,4.2)
def tile(url,name):
    p='tiles/'+name
    if not os.path.exists(p):
        for k in range(4):
            try:
                b=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=30).read();open(p,'wb').write(b);break
            except Exception as ex:
                if k==3: raise
    return Image.open(p).convert('RGB')
def merc(lon,lat,z):
    n=2**z*256;return (lon+180)/360*n,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
def grab(kind,box,z):
    x0,y0=merc(box[0],box[3],z);x1,y1=merc(box[2],box[1],z)
    tx0,ty0,tx1,ty1=int(x0//256)-0,int(y0//256),int(x1//256),int(y1//256)
    tx0-=1;ty0-=1;tx1+=1;ty1+=1
    js=[(x,y) for x in range(tx0,tx1+1) for y in range(ty0,ty1+1)]
    f=(lambda a:tile(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{a[0]}/{a[1]}.png',f'e{z}_{a[0]}_{a[1]}.png')) if kind=='e' else (lambda a:tile(f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{a[1]}/{a[0]}.jpg',f's{z}_{a[0]}_{a[1]}.jpg'))
    with cf.ThreadPoolExecutor(8) as ex: ims=list(ex.map(f,js))
    W,H=(tx1-tx0+1)*256,(ty1-ty0+1)*256;A=np.zeros((H,W,3),np.uint8)
    for (x,y),im in zip(js,ims):A[(y-ty0)*256:(y-ty0+1)*256,(x-tx0)*256:(x-tx0+1)*256]=np.asarray(im)
    return A,(x0-tx0*256,y0-ty0*256,x1-tx0*256,y1-ty0*256)
def do(s):
    cx,cy,side=sites[s];kx=111.32*math.cos(math.radians(cy));ky=110.57
    box=(cx-side/2/kx,cy-side/2/ky,cx+side/2/kx,cy+side/2/ky)
    A,b=grab('e',box,13);A=A.astype(np.float32);h=A[...,0]*256+A[...,1]+A[...,2]/256-32768
    H=np.asarray(Image.fromarray(h.astype(np.float32),'F').resize((512,512),Image.BICUBIC,box=b))
    S,b=grab('s',box,14);sat=Image.fromarray(S).resize((1024,1024),Image.LANCZOS,box=b)
    sat.save(f'data/{s}-sat.png');np.save(f'data/{s}-h.npy',H)
    json.dump(dict(id=s,box=box,side=side,min=float(H.min()),max=float(H.max())),open(f'data/{s}.json','w'))
    return s,round(side,2),round(float(H.min())),round(float(H.max())),(b[2]-b[0])
if __name__=='__main__':
    with cf.ThreadPoolExecutor(3) as ex:
        for r in ex.map(do,sites):print(r,flush=True)
