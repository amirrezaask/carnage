"""Verify the Blender → Three.js exchange without launching the game."""
import json,struct,wave
from pathlib import Path
from math import isfinite

project=Path(__file__).resolve().parents[1]
folder=project/'Intermediate'/'Exchange'
characters=['Operator','Brute','Runner','Spitter','Leaper','Stalker','Stinger','Ravager','Bellower','Hound','Weaver','Husk','Shade']
static=characters+'Plate Mask Sidearm PumpGun Carbine Rotary Launcher Remains Muzzle Case Deck Drain Street'.split()
targets=static+[name+'Motion' for name in characters]
assert {file.stem for file in folder.glob('*.glb')}>=set(targets)-{'Street'}
skins={}
for name in targets:
    source=project/'Art' if name=='Street' else folder
    with (source/(name+'.glb')).open('rb') as file:
        sig,version,length,section,tag=struct.unpack('<4sIII4s',file.read(20))
        assert (sig,version,tag)==(b'glTF',2,b'JSON')
        doc=json.loads(file.read(section))
        file.seek(0,2)
        assert file.tell()==length
    assert all('uri' not in image for image in doc.get('images',[])),name
    if name in characters:
        skins[name]={m['name'] for m in doc['materials']}
    if name.removesuffix('Motion') in characters[1:]:
        for node in doc['nodes']:
            mounts=node.get('extras',{}).get('mounts',[])
            assert len(mounts)==9 and all(isfinite(x) and abs(x)<4 for x in mounts),node['name']
            assert sum((a-b)**2 for a,b in zip(mounts[:3],mounts[6:]))>.04,node['name']
        if not name.endswith('Motion'):
            assert any('baseColorTexture' in mat.get('pbrMetallicRoughness',{}) for mat in doc['materials']),name
    if name in ('Plate','Mask'):
        assert any('emissiveTexture' in m for m in doc['materials']),name
        assert sum(doc['accessors'][p['indices']]['count']//3 for p in doc['meshes'][0]['primitives'])<4100
    if name=='Spitter':
        venom=next(m for m in doc['materials'] if m['name']=='Venom')
        assert 'emissiveTexture' in venom
    if name in ('Operator','Leaper','Runner','Spitter'):
        tris=sum(doc['accessors'][p['indices']]['count']//3 for p in doc['meshes'][0]['primitives'])
        assert tris >= {'Operator':60000,'Leaper':41000,'Runner':22000,'Spitter':14500}[name],name
    if name.endswith('Motion'):
        assert {m['name'] for m in doc['materials']}==skins[name[:-6]],name
        assert not doc.get('images'),name
        assert all('TEXCOORD_0' in p['attributes'] for m in doc['meshes'] for p in m['primitives']),name
        names={mesh['name'] for mesh in doc['meshes']}
        expected={f'{name[:-6]}_Stride{i:02}' for i in range(12)}
        if name!='OperatorMotion':
            fallen=name[:-6]+'_Fallen'
            expected.add(fallen)
            body=next(m for m in doc['meshes'] if m['name']==fallen)
            assert 0<sum(doc['accessors'][p['indices']]['count']//3 for p in body['primitives'])<2500,name
        assert names==expected,names
    elif name=='Remains':
        assert {m['name'] for m in doc['meshes']}=={f'Viscera{j}' for j in range(4)}|{f'{k}_Part{i}' for k in characters[1:] for i in range(3)}
        assert not doc.get('images')
        for mesh in doc['meshes']:
            if mesh['name'].startswith('Viscera'):continue
            assert all('TEXCOORD_0' in p['attributes'] for p in mesh['primitives'])
            assert sum(doc['accessors'][p['indices']]['count']//3 for p in mesh['primitives'])<1400
    elif name=='Street':
        assert {m['name'] for m in doc['meshes']}==set(
            'Asphalt Sedan Wagon Tenement Rubble Hydrant Bin Signal Lantern Gunship'.split())
        assert all(not set(n).intersection(['translation','rotation','scale','matrix']) for n in doc['nodes'])
        road=next(m for m in doc['materials'] if m['name']=='Mercer')
        assert 'normalTexture' in road and 'metallicRoughnessTexture' in road['pbrMetallicRoughness']
    else:assert len(doc['meshes'])==1,name
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']:
            pos=doc['accessors'][primitive['attributes']['POSITION']]
            assert pos['count']>0 and all(isfinite(x) and abs(x)<10 for x in pos['max']+pos['min']),name
            assert 'material' in primitive,name
cues='pistol scatter rifle rotary launch lock hit spin coast thump snarl storm pulse flight shock hound weaver husk shade thunder'.split()
for cue in cues:
    with wave.open(str(project/'Art'/'Audio'/(cue+'.wav'))) as f:
        assert f.getsampwidth()==2 and f.getnframes()>8000
assert (project/'Art/Audio/metal.mp3').stat().st_size>1000000
print(f'{len(static)} props and characters, {12*len(characters)} stride poses, {len(cues)+1} sound cues verified')
