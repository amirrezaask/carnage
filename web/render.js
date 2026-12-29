import * as T from 'three'
import {loadArt,environment} from './art.js'
import {buildStreet} from './street.js'
import {Cast} from './actors.js'
import {CAST,FIRST_WEAPON,SHOP,TITLE} from './runtime.js'
import {prepareArmor,previewKit} from './armor.js'

import {PITCH as pitch,RemainsLayer} from './remains.js'
const hyp=Math.SQRT1_2
const forward=48*Math.cos(pitch)*hyp
const up=48*Math.sin(pitch)

class Showcase {
  constructor(art,env){
    this.scene=new T.Scene()
    this.scene.environment=env
    this.scene.environmentIntensity=.68
    this.camera=new T.OrthographicCamera(-1,1,1,-1,.1,80)
    this.camera.position.set(0,.65,6);this.camera.lookAt(0,0,0)
    this.root=new T.Group()
    this.scene.add(this.root,new T.HemisphereLight(0xffedcc,0xa9d7ff,1.3))
    for(const [color,strength,x,y,z] of [[0xffdcaf,3.8,2,4,3],[0xc0e2ff,4.2,-2,2,-3],[0xff8734,2.1,4,1,-2],[0xb5c9fa,.57,-3,0,3]]){
      const lamp=new T.DirectionalLight(color,strength)
      lamp.position.set(x,y,z);this.scene.add(lamp)
    }
    this.index=-1;this.rank=1;this.yaw=.4;this.tilt=0;this.zoom=1
    this.bodies=CAST.map((key,i)=>{
      const m=art[key].clone()
      if(!i){ const gun=art.Carbine.clone();gun.position.set(.37,1.45,.06);m.add(gun) }
      const kit=i>0&&i<FIRST_WEAPON?previewKit(art,key,m):[]
      const box=new T.Box3().setFromObject(m),size=box.getSize(new T.Vector3())
      m.position.sub(box.getCenter(new T.Vector3()))
      return {m,size,kit}
    })
  }
  open(index){
    if(index===this.index)return
    this.root.clear()
    const {m,size}=this.bodies[index]
    this.root.add(m);this.size=size;this.index=index
    this.yaw=index<FIRST_WEAPON?-.6:-.14;this.tilt=index<FIRST_WEAPON?.08:.1;this.zoom=1
  }
  draw(renderer,x,y,w,h,spin){
    if(!this.size||w<1||h<1)return
    this.bodies[this.index].kit.forEach((piece,i)=>{piece.visible=this.rank>i+1})
    const aspect=w/h,s=this.size
    const half=Math.max(Math.hypot(s.x,s.z)/(1.78*aspect),(s.y+.16*s.z)/1.56,Math.max(s.x,s.y)*.17)/this.zoom
    Object.assign(this.camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half})
    this.camera.updateProjectionMatrix()
    this.root.rotation.set(this.tilt,this.yaw+spin,0,'XYZ')
    renderer.setViewport(x,y,w,h);renderer.setScissor(x,y,w,h)
    renderer.setScissorTest(true);renderer.clearDepth()
    renderer.render(this.scene,this.camera)
    renderer.setScissorTest(false)
  }
}

export async function makeView(canvas,city,rules,progress) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  if(__REVIEW__)renderer.debug.onShaderError=(gl,program,vert,frag)=>{
    throw Error([gl.getProgramInfoLog(program),gl.getShaderInfoLog(vert),gl.getShaderInfoLog(frag)].join('\n'))
  }
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.13
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.autoClear=false
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-1,1,1,-1,.2,110)
  scene.environment=environment(renderer)
  scene.environmentIntensity=.48
  const art=await loadArt(progress)
  prepareArmor(art)
  const street=buildStreet(scene,art,renderer,city)
  const layer=new RemainsLayer(scene,renderer,art,city)
  const cast=new Cast(scene,art,street,layer,rules)
  const preview=new Showcase(art,scene.environment)
  const view={width:31.5,height:18,zoom:31.5,target:21.5,preview,renderer,cast,lightning:true}
  let w=1,h=1
  const size=()=>{
    w=Math.max(1,canvas.clientWidth);h=Math.max(1,canvas.clientHeight)
    const cap=Math.sqrt((w<850?1400000:2304000)/(w*h))
    renderer.setPixelRatio((__REVIEW__&&view.film)?2:Math.min(window.devicePixelRatio||1,cap))
    renderer.setSize(w,h,false)
  }
  size()
  new ResizeObserver(size).observe(canvas)
  // Avoid compiling walk, armor and impact variants during the first shot.
  await Promise.all([renderer.compileAsync(scene,camera),renderer.compileAsync(layer.scene,layer.camera)])
  view.draw=(s,dt,audio,index,slot,spin)=>{
    const narrow=w<760&&!(h<=520&&w>h)
    renderer.setViewport(0,0,w,h)
    renderer.setClearColor(0x10151b,1)
    renderer.clear()
    if(view.difficulty!=null&&w>880&&h>535){
      const savedRank=preview.rank
      const [monster,rank,scale]=[[1,1,1.08],[5,1,1.01],[9,2,1.22],[12,3,1.05],[2,3,.94]][view.difficulty]
      preview.open(monster)
      preview.rank=rank;preview.yaw=-2.09;preview.tilt=.086;preview.zoom=scale
      preview.draw(renderer,w*.54,h*.083,w*.521,h*.97,.16*Math.sin(s.time*.47))
      preview.rank=savedRank
      return
    }
    if(index>=0){
      preview.open(index)
      preview.draw(renderer,narrow?w*.04:w*.345,narrow?h*.44:h*.135,narrow?w*.92:w*.62,narrow?h*.445:h*.76,spin)
      return
    }
    view.zoom=s.phase===TITLE?31.5:view.zoom+(view.target-view.zoom)*(1-Math.exp(-dt*10))
    const aspect=w/h
    const width=view.width=view.zoom*Math.min(1,Math.max(.63,aspect/1.53))
    const height=view.height=width/aspect
    const z=.81
    camera.position.set(s.x-forward,z+up,-s.y+forward)
    camera.lookAt(s.x,z,-s.y)
    Object.assign(camera,{left:-width/2,right:width/2,top:height/2,bottom:-height/2})
    camera.updateProjectionMatrix()
    street.stains.atlas.follow(s)
    layer.follow(s)
    cast.update(s,dt,audio,width,height)
    street.update(s,view.lightning,width,height)
    street.stains.flush()
    layer.flush()
    if(__REVIEW__&&view.film)view.film(scene,camera,s)
    else renderer.render(scene,camera)
    if(s.phase===SHOP){
      preview.open(slot+FIRST_WEAPON)
      preview.draw(renderer,narrow?w*.13:w*.535,narrow?h*.665:h*.41,narrow?w*.74:w*.395,narrow?h*.19:h*.33,-Math.sin(s.time*.95)*.32)
    }
  }
  view.aim=(x,y)=>{
    const right=(x/w-.5)*view.width,front=(.5-y/h)*view.height/Math.sin(pitch)
    return [(front+right)*hyp,(front-right)*hyp]
  }
  if(__REVIEW__)view.cursor=(x,y)=>{
    const scale=Math.hypot(x,y)<1.5?6:1
    return [w*(.5+(x-y)*hyp*scale/view.width),h*(.5-(x+y)*hyp*scale*Math.sin(pitch)/view.height)]
  }
  return view
}
