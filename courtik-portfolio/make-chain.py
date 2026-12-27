"""Generate the shared chain geometry for the portfolio and its 3D inspector."""
from math import sin, cos, pi
import struct, json, pathlib
pos, nor, triangles = [], [], []
sides, arcs = 24, 24
for end in range(2):
    for i in range(arcs+1):
        a = pi*(end-.5+i/arcs)
        u,v = cos(a),sin(a)
        for j in range(sides):
            b = j*2*pi/sides
            r = .222 + .082*cos(b)
            pos.extend([.196*(1-2*end)+u*r, v*r, .082*sin(b)])
            nor.extend([u*cos(b),v*cos(b),sin(b)])
count = len(pos)//3
for i in range(count):
    j = i+1 if i%sides != sides-1 else i-sides+1
    k,l = (i+sides)%count,(j+sides)%count
    triangles.extend((i,k,l,i,l,j))
binary = bytearray()
views, accessors = [], []
for values,fmt,target in [(pos,'f',34962),(nor,'f',34962),(triangles,'H',34963)]:
    chunk = struct.pack('<%d%s'%(len(values),fmt), *values)
    views.append(dict(buffer=0,byteOffset=len(binary),byteLength=len(chunk),target=target))
    binary.extend(chunk)
    accessors.append(dict(bufferView=len(views)-1,componentType=5126 if fmt=='f' else 5123,
                          count=count if fmt=='f' else len(values),type='VEC3' if fmt=='f' else 'SCALAR'))
accessors[0].update(min=[min(pos[i::3]) for i in range(3)],max=[max(pos[i::3]) for i in range(3)])
nodes=[]
for i in range(-3,4):
    angle=.58+(i%2)*pi/2
    nodes.append(dict(name='Link %02d'%(i+4),translation=[.659*i,0,0],rotation=[sin(angle/2),0,0,cos(angle/2)],mesh=int(i==0)))
data=dict(asset=dict(version='2.0',generator='Courtik'),scene=0,scenes=[dict(nodes=list(range(len(nodes))))],nodes=nodes,
          materials=[dict(name=name,pbrMetallicRoughness=dict(baseColorFactor=color,metallicFactor=m,roughnessFactor=r))
                     for name,color,m,r in [('Steel',[.78,.8,.86,1],.98,.2),('Enamel',[.96,.008,.005,1],.56,.19)]],
          meshes=[dict(primitives=[dict(attributes=dict(POSITION=0,NORMAL=1),indices=2,material=i)]) for i in range(2)],
          accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(binary))])
meta = json.dumps(data,separators=(',',':')).encode()
meta += b' '*(-len(meta)%4)
glb = struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(binary),len(meta),b'JSON')+meta+struct.pack('<I4s',len(binary),b'BIN\0')+binary
pathlib.Path('art/chain.glb').write_bytes(glb)
