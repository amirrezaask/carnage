import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MODELS,SPECIES} from './runtime.js'

export async function binary(path) {
  // A standalone HTML export stores the identical release bytes inline.
  const asset=document.getElementById('asset-'+path)
  if(asset){
    const text=asset.textContent
    let bytes
    if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(text)
    else {
      const raw=atob(text)
      bytes=new Uint8Array(raw.length)
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
    }
    asset.remove()
    const decoded=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Response(decoded).arrayBuffer()
  }
  const response=await fetch(path)
  if(!response.ok) throw Error(path+' returned '+response.status)
  return response.arrayBuffer()
}

export const meshes=object=>{
  const parts=[]
  object.traverse(o=>{if(o.isMesh)parts.push(o)})
  return parts
}

export async function loadArt(progress) {
  const loader=new GLTFLoader()
  const items=MODELS
  const art={}
  let next=0,done=0
  async function load() {
    while(next<items.length) {
      const key=items[next++]
      const scene=(await loader.parseAsync(await binary('art/'+key+'.glb'),'')).scene
      // Kits in the GLB have their transforms baked in Blender. All render
      // passes can share a material and texture across every copy of a rig.
      for(const m of meshes(scene)) {
        const mat=m.material
        if(mat.name==='eyes'){
          mat.transmission=0;mat.transparent=false;mat.opacity=1
          mat.color.setHex(0x31403c);mat.roughness=0.28
        }
        if(['Small_Parts','Slide_Magazine','flood_lights_glass'].includes(mat.name)){
          mat.transparent=false;mat.opacity=1;mat.alphaTest=0
        }
        if(mat.name==='Ceramic'||mat.name==='flood_lights_glass'){
          mat.emissive.setHex(0xffbb6a);mat.emissiveIntensity=5.5
        }
        if(['Deck','Street','Drain'].includes(key)){
          for(const map of [mat.map,mat.roughnessMap,mat.normalMap])if(map)map.anisotropy=4
        }
        m.castShadow=true;m.receiveShadow=true
      }
      if(key.endsWith('Motion')) {
        const name=key.slice(0,-6)
        if(name!=='Operator')art[name+'Fallen']=scene.getObjectByName(name+'_Fallen')
        art[key]=Array.from({length:12},(_,i)=>{
          const obj=scene.getObjectByName(name+'_Stride'+String(i).padStart(2,'0'))
          if(!obj)throw Error('Missing '+name+' pose '+i)
          return obj
        })
      } else art[key]=scene
      progress(++done/items.length)
    }
  }
  await Promise.all([load(),load(),load()])
  for(const node of art.Street.children)art[node.name]=node
  // Walking poses and stationary models have identical UVs. Load and upload
  // just one copy of each PBR map across the full set of poses and debris.
  for(const name of ['Operator',...SPECIES]){
    const skin=new Map(meshes(art[name]).map(m=>[m.material.name,m.material]))
    const poses=art[name+'Motion']
    for(const obj of name==='Operator'?poses:[...poses,art[name+'Fallen']]){
      for(const m of meshes(obj)){
        const material=skin.get(m.material.name)
        if(!material)throw Error('Missing '+name+' skin '+m.material.name)
        m.material=material
      }
    }
  }
  for(const name of SPECIES){
    const skin=new Map(meshes(art[name]).map(m=>['Reuse_'+name+'_'+m.material.name,m.material]))
    for(let i=0;i<3;i++){
      const key=name+'_Part'+i
      const section=art.Remains.getObjectByName(key)
      if(!section)throw Error('Missing '+key)
      for(const m of meshes(section)){
        if(!m.material.name.startsWith('Reuse_'))continue
        const mat=skin.get(m.material.name)
        if(!mat)throw Error('Missing hide '+m.material.name)
        m.material=mat
      }
      art[key]=section
    }
  }
  for(let i=0;i<4;i++)art['Viscera'+i]=art.Remains.getObjectByName('Viscera'+i)
  return art
}

export const vec=new T.Vector3()
const rotation=new T.Quaternion(),scale=new T.Vector3(),axis=new T.Vector3(0,1,0)
const matrix=new T.Matrix4(),euler=new T.Euler(0,0,0,'YXZ')
export function pose(x,y,z,yaw=0,sx=1,sy=sx,sz=sx,pitch=0,roll=0) {
  if(!pitch&&!roll)rotation.setFromAxisAngle(axis,yaw)
  else rotation.setFromEuler(euler.set(roll,yaw,pitch,'YXZ'))
  return matrix.compose(vec.set(x,z,-y),rotation,scale.set(sx,sy,sz))
}

// One draw per material and unique pose regardless of attacker count.
export class Batch {
  constructor(parent,source,capacity,shadow=true,override=null) {
    this.count=0;this.capacity=capacity
    this.parts=meshes(source).map(part=>{
      const mesh=new T.InstancedMesh(part.geometry,override||part.material,capacity)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.count=0;mesh.visible=false
      // The torch illuminates a fraction of the crowd. Keep the bounds of
      // moving shadow casters current for each camera and shadow pass.
      mesh.frustumCulled=shadow
      mesh.castShadow=shadow;mesh.receiveShadow=shadow
      parent.add(mesh)
      return mesh
    })
  }
  add(transform,tint) {
    if(this.count===this.capacity)return
    for(const m of this.parts){
      m.setMatrixAt(this.count,transform)
      if(tint)m.setColorAt(this.count,tint)
    }
    this.count++
  }
  flush() {
    for(const m of this.parts){
      m.visible=this.count>0
      m.count=this.count
      if(m.visible){
        m.instanceMatrix.clearUpdateRanges()
        m.instanceMatrix.addUpdateRange(0,this.count*16)
        m.instanceMatrix.needsUpdate=true
        if(m.instanceColor){
          m.instanceColor.clearUpdateRanges()
          m.instanceColor.addUpdateRange(0,this.count*3)
          m.instanceColor.needsUpdate=true
        }
        if(m.frustumCulled)m.computeBoundingSphere()
      }
    }
    this.count=0
  }
}

export function paint(size,draw) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  draw(canvas.getContext('2d'),size)
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  return texture
}

export function softSpot() {
  return paint(96,(ctx,n)=>{
    const g=ctx.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2)
    for(const [x,a]of [[0,1],[0.12,0.82],[0.37,0.34],[0.65,0.105],[1,0]])g.addColorStop(x,'rgba(255,255,255,'+a+')')
    ctx.fillStyle=g;ctx.fillRect(0,0,n,n)
  })
}

export function rand(seed=824) {
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
}

export function environment(renderer) {
  // A small HDR studio reflection map brings back the bevels on dark metals.
  const scene=new T.Scene()
  scene.background=new T.Color(0x1e2936)
  for(const [x,y,z,s,c,p] of [[-2,4,0,3.8,0x93bdff,1.8],[5,1,3,1.8,0xffac56,2],[-1,0,-4,1.5,0xff8731,2.1],[2,4,-2,2.5,0xb0cced,2.5]]){
    const material=new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(p)})
    const box=new T.Mesh(new T.BoxGeometry(s,0.35,s),material)
    box.position.set(x,y,z);box.lookAt(0,0,0);scene.add(box)
  }
  const gen=new T.PMREMGenerator(renderer)
  const target=gen.fromScene(scene,0.04,0.1,20,{size:128})
  gen.dispose()
  for(const o of scene.children){o.geometry.dispose();o.material.dispose()}
  return target.texture
}
