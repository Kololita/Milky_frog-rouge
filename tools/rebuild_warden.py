"""Build the v0.7.2 game mesh. Run with Python + NumPy. No Blender runtime needed."""
from pathlib import Path
import json
import struct
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'assets-source/blender'
TYPES = {5121: 'u1',5123: '<u2',5125: '<u4',5126: '<f4'}
WIDTH = {'SCALAR': 1,'VEC2': 2,'VEC3': 3,'VEC4': 4,'MAT4':16}

class GLB:
    def __init__(self, path):
        raw = path.read_bytes()
        n = struct.unpack_from('<I',raw,12)[0]
        self.data = json.loads(raw[20:20+n])
        self.blob = raw[28+n:]
    def view(self, idx):
        v = self.data['bufferViews'][idx]
        start = v.get('byteOffset',0)
        return self.blob[start:start+v['byteLength']]
    def array(self, idx):
        a = self.data['accessors'][idx]
        return np.frombuffer(self.view(a['bufferView']),TYPES[a['componentType']],
            offset=a.get('byteOffset',0)).reshape(a['count'],WIDTH[a['type']])

low = GLB(SOURCE/'cinderWarden_low.glb')
old = GLB(SOURCE/'reference/warden-v071.glb')
g = old.data
binary = bytearray()
views,accessors = [],[]

def pack(data):
    binary.extend(bytes(-len(binary)%4))
    views.append(dict(buffer=0,byteOffset=len(binary),byteLength=len(data)))
    binary.extend(data)
    return len(views)-1

def write(a,kind,component=5126,bounds=False,normalized=False):
    a = np.asarray(a,dtype=TYPES[component]).reshape(-1,WIDTH[kind])
    v = dict(bufferView=pack(a.tobytes()),componentType=component,type=kind,count=len(a))
    if bounds:
        v.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
    if normalized:
        v['normalized']=True
    accessors.append(v)
    return len(accessors)-1

# Transfer seams, the cut-out furnace opening and the artist's skin to the
# low mesh. Only new points on the cut rim are absent from the uncut shell.
p = g['meshes'][18]['primitives'][0]
low_vertices = low.array(low.data['meshes'][0]['primitives'][0]['attributes']['POSITION'])*(1.8/.97856116)
coords = {tuple(v):i for i,v in enumerate(np.round(low_vertices,4))}
attrs = {key:old.array(i) for key,i in p['attributes'].items()}
points = attrs['POSITION'].copy()
mapping = np.array([coords.get(tuple(v),-1) for v in np.round(points,4)])
valid = mapping>=0
# All non-source vertices must be in the elliptical recess cut by the rig tool.
recess = points[~valid]
assert valid.mean()>.95
assert np.all(np.hypot(recess[:,0]-.06,(recess[:,1]-.777)/1.08)<.158)
assert np.all((recess[:,2]>.074)&(recess[:,2]<.281))
points[valid]=low_vertices[mapping[valid]]
attrs['POSITION']=points
# A rigid door and its surround share the chassis joint and a single batch.
meshes=[]
def mesh(name,material,arrays,triangles):
    slots={}
    for kind,a in arrays.items():
        dtype={'COLOR_0':5121,'JOINTS_0':5121}.get(kind,5126)
        slots[kind]=write(a,'VEC'+str(a.shape[1]),dtype,kind=='POSITION',kind=='COLOR_0')
    assert np.max(triangles)<len(arrays['POSITION'])<65536
    meshes.append(dict(name=name,primitives=[dict(material=material,attributes=slots,
        indices=write(triangles,'SCALAR',5123))]))
attrs['COLOR_0']=np.rint(attrs['COLOR_0']/257)
mesh('Olive chassis',3,attrs,old.array(p['indices']))

def detail(name,material,vertices,normals,uv,indices):
    weight=np.zeros((len(vertices),4));weight[:,0]=1
    mesh(name,material,dict(POSITION=np.asarray(vertices),NORMAL=np.asarray(normals),
        TEXCOORD_0=np.asarray(uv),JOINTS_0=np.zeros_like(weight),WEIGHTS_0=weight),indices)

def grate():
    xyz,normals,uv,ids=[],[],[],[]
    # Shorten the bars towards the rim of the circular door.
    for axis in (0,1):
        for row in (-1,0,1):
            center=np.array([.060,.777,.274+.008*axis])
            center[1-axis]+=.081*row
            size=np.array([.006,.006,.007])
            size[axis]=np.sqrt(.15**2-(.081*row)**2)
            for d in range(3):
                for sign in (-1,1):
                    k=len(xyz)
                    for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]:
                        xyz.append(center+size*np.roll([sign,x*sign,y],d))
                        normals.append(np.roll([sign,0,0],d));uv.append([0,0])
                    ids.extend([k,k+1,k+2,k,k+2,k+3])
    detail('Six iron bars',4,xyz,normals,uv,ids)
grate()
rng=np.random.default_rng(72)
for heat in range(3):
    xyz,normals,uv,ids=[],[],[],[]
    for row in range(3):
        for col in range(6):
            if (row+col)%3!=heat:continue
            center=np.array([-.061+.049*col,.685+.057*row,.202-.016*row])+rng.uniform(-.007,.007,3)
            base=len(xyz)
            for j in range(5):
                phi=j*np.pi/4
                for i in range(9):
                    a=i*np.pi/4+row*.46+col
                    n=np.array([np.cos(a)*np.sin(phi),np.cos(phi),np.sin(a)*np.sin(phi)])
                    xyz.append(center+n*[.048,.046,.041]*(1+.1*np.sin(a*3+phi*2)))
                    normals.append(n);uv.append([i/8,j/4])
                    k=base+j*9+i
                    if j<4 and i<8:ids.extend([k,k+1,k+9,k+9,k+1,k+10])
    detail('Charcoal '+str(heat),heat,xyz,normals,uv,ids)

# Keep precisely the original joint curves and sample times. Deduplicate
# identical accessors across all eleven clips, including identity scales.
shared={}
def transfer(idx):
    v=g['accessors'][idx]
    data=old.array(idx)
    key=(v['type'],v['componentType'],data.tobytes())
    if key not in shared:
        shared[key]=write(data,v['type'],v['componentType'],'max' in v)
    return shared[key]
for skin in g['skins']:
    skin['inverseBindMatrices']=transfer(skin['inverseBindMatrices'])
for clip in g['animations']:
    for sampler in clip['samplers']:
        sampler['input']=transfer(sampler['input'])
        sampler['output']=transfer(sampler['output'])
for image in g['images']:
    image['bufferView']=pack(old.view(image['bufferView']))
g['nodes']=g['nodes'][:10]+[dict(name=m['name'],skin=0,mesh=i) for i,m in enumerate(meshes)]
g['nodes'].append(dict(name='BoilerRig',children=[9,*range(10,10+len(meshes))]))
g['scenes'][0]['nodes']=[len(g['nodes'])-1]
g.update(meshes=meshes,accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(binary))])
g['asset']['generator']='Naiwa warden mesh builder'
blob=json.dumps(g,separators=(',',':')).encode()
blob+=b' '*(-len(blob)%4)
binary.extend(bytes(-len(binary)%4))
out=struct.pack('<4sIIII',b'glTF',2,28+len(blob)+len(binary),len(blob),0x4e4f534a)
out+=blob+struct.pack('<II',len(binary),0x004e4942)+binary
(ROOT/'public/models/enemies/cinderWarden.glb').write_bytes(out)
print('Transferred low mesh points:',valid.sum(),'batches:',len(meshes),'bytes:',len(out))
