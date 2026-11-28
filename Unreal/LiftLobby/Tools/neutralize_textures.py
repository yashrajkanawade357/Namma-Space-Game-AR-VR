import os, shutil
import numpy as np
from PIL import Image
root=os.path.dirname(os.path.abspath(__file__))
src=os.path.join(root,"SourceTextures")
backup=os.path.join(src,"_raw_original")
os.makedirs(backup,exist_ok=True)
# Gentle white-balance corrections; texture detail and normal maps remain unchanged.
adjust={
 "T_WallPlaster.png":(1.00,1.025,1.075),
 "T_CreamMarble.png":(0.98,1.06,1.16),
 "T_BrownStone.png":(1.04,1.12,1.25),
 "T_FloorTile.png":(0.99,1.03,1.11),
 "T_Ceiling.png":(1.00,1.01,1.05),
}
for name,mul in adjust.items():
    path=os.path.join(src,name)
    raw=os.path.join(backup,name)
    if not os.path.exists(raw): shutil.copy2(path,raw)
    arr=np.asarray(Image.open(raw).convert("RGB"),dtype=np.float32)
    arr*=np.asarray(mul,dtype=np.float32)[None,None,:]
    Image.fromarray(np.uint8(np.clip(arr,0,255)),"RGB").save(path)
    print("neutralized",name,mul)
print("COMPLETE")
