import os, math, random
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

OUT=os.path.join(os.path.dirname(__file__),"SourceTextures")
os.makedirs(OUT,exist_ok=True)
N=1024
rng=np.random.default_rng(41)
def periodic_noise(n, cells, seed):
    r=np.random.default_rng(seed)
    g=r.random((cells,cells),dtype=np.float32)
    yy=np.linspace(0,cells,n,endpoint=False,dtype=np.float32)
    xx=np.linspace(0,cells,n,endpoint=False,dtype=np.float32)
    y0=np.floor(yy).astype(int); x0=np.floor(xx).astype(int)
    fy=(yy-y0)[:,None]; fx=(xx-x0)[None,:]
    y1=(y0+1)%cells; x1=(x0+1)%cells
    a=g[y0[:,None],x0[None,:]]*(1-fx)+g[y0[:,None],x1[None,:]]*fx
    b=g[y1[:,None],x0[None,:]]*(1-fx)+g[y1[:,None],x1[None,:]]*fx
    return a*(1-fy)+b*fy
def fbm(seed=1):
    v=np.zeros((N,N),np.float32); w=0
    for i,(c,a) in enumerate([(3,.42),(7,.26),(15,.16),(31,.1),(63,.06)]):
        v+=periodic_noise(N,c,seed+i*13)*a; w+=a
    return v/w
def make_normal(height, strength=7.0):
    # Wrap-aware finite differences preserve texture tiling.
    dx=(np.roll(height,-1,axis=1)-np.roll(height,1,axis=1))*strength
    dy=(np.roll(height,-1,axis=0)-np.roll(height,1,axis=0))*strength
    nx=-dx; ny=-dy
    nz=np.ones_like(nx)
    l=np.sqrt(nx*nx+ny*ny+nz*nz)
    rgb=np.stack((nx/l*.5+.5,ny/l*.5+.5,nz/l*.5+.5),axis=-1)
    return Image.fromarray(np.uint8(np.clip(rgb*255,0,255)),"RGB")
def save(name, rgb, height):
    Image.fromarray(np.uint8(np.clip(rgb,0,255)),"RGB").save(os.path.join(OUT,name+".png"),quality=95)
    make_normal(height).save(os.path.join(OUT,name+"_N.png"))
    print("generated",name)
yy,xx=np.mgrid[0:N,0:N].astype(np.float32); x=xx/N; y=yy/N
# Warm ivory painted plaster: subtle roller texture and tiny tonal clouding.
f=fbm(10); fine=periodic_noise(N,210,12); grain=periodic_noise(N,360,13)
h=.46+.09*(f-.5)+.025*(fine-.5)+.012*(grain-.5)
base=np.array([224,218,202],np.float32)
var=(f-.5)*15+(fine-.5)*5+(grain-.5)*3
rgb=base[None,None,:]+var[:,:,None]
save("T_WallPlaster",rgb,h)
# Cream stone/marble wall cladding: warm limestone clouding with quiet diagonal veins.
f=fbm(21); warp=fbm(33)-.5; micro=periodic_noise(N,140,45)
vein_phase=2*np.pi*(x*2.2+y*.48+warp*.28)
vein=np.exp(-np.abs(np.sin(vein_phase))*27)
vein2=np.exp(-np.abs(np.sin(2*np.pi*(x*3.4-y*.72+warp*.18)+1.7))*42)
shade=(f-.5)*32+(micro-.5)*7-vein*15-vein2*8
base=np.array([194,176,149],np.float32)
rgb=base[None,None,:]+shade[:,:,None]*np.array([1,.93,.83])[None,None,:]
h=.48+(f-.5)*.14+vein*.055+vein2*.025
save("T_CreamMarble",rgb,h)
# Brown stone dado: taupe and chestnut natural stone with long soft veins.
f=fbm(52); warp=fbm(71)-.5; micro=periodic_noise(N,180,74)
phase=2*np.pi*(x*1.8+y*.4+warp*.3)
veins=np.exp(-np.abs(np.sin(phase))*23)
shade=(f-.5)*37+(micro-.5)*9-veins*18
base=np.array([119,91,69],np.float32)
rgb=base[None,None,:]+shade[:,:,None]*np.array([1,.85,.68])[None,None,:]
h=.49+(f-.5)*.18+veins*.04
save("T_BrownStone",rgb,h)
# Light cream porcelain floor tile. The material represents one tile; geometry supplies grout joints.
f=fbm(90); micro=periodic_noise(N,250,92); speck=periodic_noise(N,400,93)
shade=(f-.5)*14+(micro-.5)*5+(speck-.5)*2
# slightly darker perimeter on each tile
edge=np.minimum(np.minimum(x,1-x),np.minimum(y,1-y))
edgefade=np.clip(edge/.045,0,1)
shade-=((1-edgefade)**2)*9
base=np.array([211,202,185],np.float32)
rgb=base[None,None,:]+shade[:,:,None]*np.array([1,.97,.91])[None,None,:]
h=.5+(f-.5)*.055+(micro-.5)*.018
save("T_FloorTile",rgb,h)
# Dark polished granite: fine mineral flecks and scattered quartz grains.
f=fbm(110); micro=periodic_noise(N,260,111); crystals=periodic_noise(N,480,112)
flecks=np.clip((crystals-.69)*5,0,1)
flecks2=np.clip((micro-.76)*4,0,1)
shade=(f-.5)*12+(micro-.5)*9
base=np.array([24,25,24],np.float32)
rgb=base[None,None,:]+shade[:,:,None]+flecks[:,:,None]*np.array([125,130,128])[None,None,:]+flecks2[:,:,None]*np.array([50,54,52])[None,None,:]
h=.45+(f-.5)*.12+flecks*.12
save("T_BlackGranite",rgb,h)
# Brushed stainless steel: fine, directional, horizontal satin grain with gentle reflected bands.
f=fbm(130); fine=periodic_noise(N,380,131)
stripe=np.sin(2*np.pi*(y*190+(periodic_noise(N,18,132)-.5)*.06))
shade=(f-.5)*7+(fine-.5)*5+stripe*2.2
base=np.array([164,171,176],np.float32)
rgb=base[None,None,:]+shade[:,:,None]
h=.5+(fine-.5)*.025+stripe*.006
save("T_BrushedSteel",rgb,h)
# Dark walnut door: vertical wood fibres, long warm ribbons, restrained dark knots.
f=fbm(150); fine=periodic_noise(N,180,151)
phase=2*np.pi*(x*86+(f-.5)*.22+(fine-.5)*.08)
fibres=np.sin(phase)*.5+.5
darkgrain=np.clip((fibres-.79)*4,0,1)
lightgrain=np.clip((.18-fibres)*3,0,1)
cloud=(f-.5)*17+(fine-.5)*10
base=np.array([83,43,24],np.float32)
rgb=base[None,None,:]+cloud[:,:,None]*np.array([1,.65,.42])[None,None,:]-darkgrain[:,:,None]*np.array([26,18,12])[None,None,:]+lightgrain[:,:,None]*np.array([14,9,5])[None,None,:]
# Add restrained vertical knots as concentric subtle grain distortions.
for cx,cy,rx,ry in [(0.27,0.32,.035,.12),(.72,.73,.025,.09)]:
    rr=np.sqrt(((x-cx)/rx)**2+((y-cy)/ry)**2)
    knot=np.exp(-((rr-1.0)/.16)**2)
    rgb-=knot[:,:,None]*np.array([12,8,5])[None,None,:]
h=.48+(f-.5)*.11+darkgrain*.06
save("T_WalnutWood",rgb,h)
# Ceiling: very subtle warm off-white skim coat.
f=fbm(170); grain=periodic_noise(N,220,171)
shade=(f-.5)*5+(grain-.5)*2
base=np.array([231,228,218],np.float32)
rgb=base[None,None,:]+shade[:,:,None]
h=.49+(f-.5)*.025+(grain-.5)*.01
save("T_Ceiling",rgb,h)
print("TEXTURE_BATCH_COMPLETE",OUT)
