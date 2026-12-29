import * as T from 'three'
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
// Render each impact once into a world-space mask. The cost of the ground
// pass stays constant as the number of kills in a run grows.
export class Stains {
  constructor(renderer){
    this.renderer=renderer
    this.scene=new T.Scene()
    this.camera=new T.OrthographicCamera(-32,32,32,-32,.1,4)
    this.camera.position.z=2
    const size=Math.min(renderer.capabilities.maxTextureSize,window.innerWidth<760?2048:4096)
    this.target=new T.WebGLRenderTarget(size,size,{depthBuffer:false,stencilBuffer:false})
    this.texture=this.target.texture
    this.brushes=Array.from({length:8},(_,i)=>{
      const material=new T.MeshBasicMaterial({
        map:i===7?softSpot():i===6?sole():brush(i*77+16,i<3?'pool':'jet'),
        opacity:i===7?.64:1,
        depthTest:false,depthWrite:false,transparent:true,toneMapped:false
      })
      return new Batch(this.scene,new T.Mesh(new T.PlaneGeometry(1,1),material),768,false)
    })
    this.clear()
  }
  clear(){
    this.needsClear=true
    this.dirty=false
    for(const b of this.brushes)b.count=0
    this.count=0
  }
  add(x,y,a,w,h,acid,seed,pool=false){
    this.mark((pool?0:3)+seed%3,x,y,a,w,h,acid)
  }
  mark(index,x,y,a,w,h,acid){
    if(this.brushes[index].count===this.brushes[index].capacity)this.flush()
    stamp.position.set(x,y,0)
    stamp.rotation.z=a
    stamp.scale.set(w,h,1)
    stamp.updateMatrix()
    this.brushes[index].add(stamp.matrix,stainTint[+acid])
    this.count++
    this.dirty=true
  }
  flush(){
    if(!this.dirty&&!this.needsClear)return
    const r=this.renderer
    const prior=r.getRenderTarget()
    r.setRenderTarget(this.target)
    if(this.needsClear){
      const alpha=r.getClearAlpha(),color=r.getClearColor(new T.Color())
      r.setClearColor(0,0);r.clear(true,false,false);r.setClearColor(color,alpha)
      this.needsClear=false
    }
    if(this.dirty){
      for(const b of this.brushes)b.flush()
      r.render(this.scene,this.camera)
      this.dirty=false
    }
    r.setRenderTarget(prior)
  }
}
