import glob,os,numpy as np
from PIL import Image,ImageFilter
for f in glob.glob('bake/*.png'):
    s=os.path.basename(f)[:-4];a=np.asarray(Image.open(f).convert('RGB')).astype(float)/255
    if s.endswith('-gold'):
        m=np.median(a.mean(2)); g=np.clip(np.log(.37)/np.log(m),.6,1.15); a=a**g
    L=a.mean(2,keepdims=True); a=L+(a-L)*1.12; a=np.clip(a,0,1); a=a*.8+(a*a*(3-2*a))*.2
    im=Image.fromarray((a*255).astype('uint8')).filter(ImageFilter.UnsharpMask(1.2,60,0));im.save(f'../../assets/3d/{s}.webp',quality=64,method=6)
