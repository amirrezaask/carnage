import * as T from 'three'
import {StreetAtlas} from './atlas.js'
import {Batch,paint,rand,softSpot} from './art.js'

const turn=2*Math.PI

// A small set of rotating brushes, shared by impact spray, puddles and mist.
export function brush(seed,mode){
  const random=rand(seed)
  return paint(512,(c,n)=>{
    c.translate(n*.5,n*.5)
    const drop=(x,y,w,h,ang)=>{
      const shade=Math.round(145+110*random())
      c.fillStyle='rgb('+shade+','+shade+','+shade+')'
      c.beginPath()
      c.ellipse(x,y,w,h,ang,0,turn)
      c.fill()
    }
    const pool=mode==='pool'
    if(pool){
      c.fillStyle='#bababa'
      c.beginPath()
      for(let j=0;j<90;j++){
        const a=turn*j/90
        const r=(.69+.065*Math.sin(a*7)+.13*Math.sin(a*3+seed)+.18*random())*150
        c.lineTo(Math.cos(a)*r,Math.sin(a)*r*.77)
      }
      c.closePath();c.fill()
    }
    for(let i=0;i<58;i++){
      const a=turn*random()
      const d=(pool?127:65)*Math.sqrt(random())
      const s=(pool?42:19)*random()+4
      drop(Math.cos(a)*d,Math.sin(a)*d*.69,s,s*(.31+random()*.65),a)
    }
    for(let i=0;i<34;i++){
      const a=(random()-.5)*(pool?turn:1.04)
      const reach=55+random()**1.4*160
      c.save();c.rotate(a)
      const start=random()*37,thick=random()**2*(pool?7:13)+1
      const curl=(random()-.5)*35
      c.fillStyle='#eee'
      c.beginPath();c.moveTo(start,-thick)
      c.quadraticCurveTo(reach*.6,curl,reach,0)
      c.quadraticCurveTo(reach*.65,curl+thick*.3,start,thick)
      c.fill()
      drop(reach+random()*15,random()*7-3,random()*6+1,random()*3+1,0)
      c.restore()
    }
    for(let j=0;j<330;j++){
      const a=(random()-.5)*(pool||j<53?turn:1.9)
      const len=(pool?78:35)+(pool?147:192)*random()
      const size=.6+random()**4*6.6
      drop(len*Math.cos(a),len*Math.sin(a)*.78,size*(1+random()*2),size*.86,a)
    }
  })
}

const stainTint=[new T.Color(1,0,0),new T.Color(0,1,0),new T.Color(0,0,1)]
const stamp=new T.Object3D()
function sole(){
  return paint(128,c=>{
    const random=rand(432)
    c.fillStyle='#bbbbbb'
    c.beginPath()
    c.roundRect(11,25,32,78,11)
    c.roundRect(42,19,70,90,[10,32,32,10])
    c.fill()
    c.globalCompositeOperation='destination-out'
    c.lineWidth=5
    c.strokeStyle='white'
    for(let i=3;i<123;i+=13){
      c.beginPath();c.moveTo(i,8);c.lineTo(i+12,64);c.lineTo(i,120);c.stroke()
    }
    for(let i=0;i<80;i++)c.fillRect(128*random(),128*random(),3+6*random(),7*random())
  })
}
// Draw all brush types in impact order. A replay has the same layering as
// the original firefight even when acid and blood hit the same spot.
function sheet(){
  const canvas=document.createElement('canvas')
  canvas.width=2048;canvas.height=1024
  const ctx=canvas.getContext('2d')
  for(let i=0;i<8;i++){
    const source=i===7?softSpot():i===6?sole():brush(i*77+16,i<3?'pool':'jet')
    ctx.drawImage(source.image,(i%4)*512+4,i<4?516:4,504,504)
    source.dispose()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshBasicMaterial({map,depthTest:false,depthWrite:false,transparent:true,toneMapped:false})
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float brush;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vMapUv=(vMapUv+vec2(mod(brush,4.),floor(brush*.25)))*vec2(.25,.5);`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      if(vMapUv.x>=.75&&vMapUv.y>=.5)diffuseColor.a*=.64;`)
  }
  return material
}

const capacity=1024
export class Stains {
  constructor(renderer,city){
    this.renderer=renderer
    this.scene=new T.Scene()
    this.city=city
    this.camera=new T.OrthographicCamera(0,city.size,city.size,0,.1,4)
    this.camera.position.z=2
    this.atlas=new StreetAtlas(renderer,city,7,{depthBuffer:false})
    this.texture=this.atlas.target.texture
    this.ids=new T.InstancedBufferAttribute(new Float32Array(capacity),1)
    const plane=new T.PlaneGeometry(1,1)
    plane.setAttribute('brush',this.ids)
    this.brushes=new Batch(this.scene,new T.Mesh(plane,sheet()),capacity,false)
    this.clear()
  }
  clear(){
    this.atlas.clear()
    this.count=0
  }
  add(x,y,a,w,h,acid,seed,pool=false){
    this.mark((pool?0:3)+seed%3,x,y,a,w,h,acid)
  }
  mark(index,x,y,a,w,h,acid){
    this.atlas.record(x,y,.5*Math.hypot(w,h)+.05,[0,0,index,a,w,h,+acid])
    this.count++
  }
  flush(){
    this.atlas.flush((data,start,end)=>{
      const batch=this.brushes
      for(let i=start;i<end;i+=7){
        stamp.position.set(data[i],data[i+1],0)
        this.ids.setX(batch.count,data[i+2])
        stamp.rotation.z=data[i+3]
        stamp.scale.set(data[i+4],data[i+5],1)
        stamp.updateMatrix()
        batch.add(stamp.matrix,stainTint[data[i+6]])
        if(batch.count===capacity||i+7===end){
          this.ids.needsUpdate=true
          batch.flush()
          this.renderer.render(this.scene,this.camera)
        }
      }
    })
  }
}
