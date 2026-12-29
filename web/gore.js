import * as T from 'three'
import {pose,rand} from './art.js'
import {brush} from './stains.js'
import {SPECIES} from './runtime.js'

const pi=Math.PI,tau=2*pi
const bodyLimit=768
const flecks=4096
const speed=[1,1.34,1.12,1.16,1.55]
const mass=[1,1.46,1.22,1.18]
const chest=[.55,1.45,.76,.62]
const settled=[.225,.25,.23,.26]
const corpseTint=[new T.Color(.76,.38,.42),new T.Color(.59,.59,.27)]
const material=(geo,props)=>new T.Mesh(geo,new T.MeshBasicMaterial(props))
const shades=[[0x72000d,0xb40414,0xe9121a,0xf33036],[0x5b7c15,0x92ac18,0xc0e22c,0xedf889]]
  .map(palette=>palette.map(hex=>new T.Color(hex)))

function spray(w){
  const random=rand(w.seed)
  const {kind,yaw,heavy,killed,blast}=w
  const drops=[]
  const n=killed?(blast?88:heavy?72:54):heavy?34:24
  for(let i=0;i<n;i++){
    const large=i%8===0
    const a=blast?random()*tau:yaw+(random()-.5)*(i%4?1.26:tau)
    const v=(.85+random()**1.25*(large?4.7:7.3))*w.force
    const vz=(random()*(killed?4.65:3.3)-.64)*(large?1.09:1)
    const h=w.z*(.64+.54*random())
    const width=(large?.04+random()*.047:.011+random()**2*.028)*mass[kind]
    const end=(vz+Math.sqrt(vz*vz+28*h))/14
    drops.push({a,v,vz,h,end,dx:Math.cos(a),dy:Math.sin(a),width,large,
      tint:shades[+w.acid][large?0:i%11===1?3:i%2+1],landed:false})
  }
  return drops
}

export class Gore {
  constructor(batch,ground,sprayMap=brush(48,'jet')){
    this.ground=ground
    this.bodies=SPECIES.map(k=>batch(k+'Fallen',bodyLimit))
    this.pieces=[batch('Foreleg',bodyLimit),batch('Jaw',bodyLimit)]
    this.drops=batch(new T.Mesh(new T.IcosahedronGeometry(1,1),
      new T.MeshStandardMaterial({roughness:.24,metalness:.03})),flecks)
    const plane=new T.PlaneGeometry(1,1)
    this.jet=[false,true].map(acid=>batch(material(plane,{
      color:acid?0xbbd734:0xba0015,map:sprayMap,transparent:true,opacity:.74,depthWrite:false,
      side:T.DoubleSide,forceSinglePass:true
    }),144))
    this.reset()
  }
  reset(){
    this.ground.clear()
    this.husks=[]
    this.hits=[]
    this.sequence=0
  }
  impact(x,y,t,yaw,gun,kind,killed,acidSplash=false){
    const seed=(Math.imul(++this.sequence,31337)+Math.round(x*391+y*97))>>>0
    const random=rand(seed)
    const heavy=gun===1||gun>2,acid=kind===2
    const force=(acidSplash?.55:speed[gun])*(killed?1:.75)
    const w={x,y,t,yaw,gun,kind,seed,killed,heavy,acid,force,blast:gun===4,
      z:acidSplash?.31:chest[kind],pool:false}
    w.drops=spray(w)
    this.hits.push(w)
    if(this.hits.length>96)this.hits.shift()
    const size=(killed?4.65:2.55)*force
    // A fan of fine spray reaches beyond the larger drops.
    this.ground.add(x+.18*Math.cos(yaw),y+.18*Math.sin(yaw),yaw,size,size*(.7+random()*.48),acid,seed)
    if(!killed)return
    const side=random()<.5?1:-1
    const slide=(.48+random()*.38)*force*(heavy?1.34:1)/(kind===1?1.36:1)
    const skew=(random()-.5)*1.38
    const broken=gun===4||heavy&&random()<.58
    const remains={x,y,t,yaw,kind,seed,side,slide,skew,broken,gun,force,acid}
    this.husks.push(remains)
    if(this.husks.length>bodyLimit)this.husks.shift()
    // Major kills cast a second spray and a drag mark on the opposite side.
    if(heavy)this.ground.add(x,y,yaw+(gun===4?pi:side*.86),size*.75,size*.78,acid,seed+1)
  }
  draw(t,inSight,shadow){
    this.visible=0
    for(let i=this.husks.length-1;i>=0;i--){
      const b=this.husks[i]
      const {x,y,yaw,side,kind,skew,force,broken,acid}=b
      if(!inSight(x,y))continue
      this.visible++
      const age=Math.max(0,t-b.t)
      const u=Math.min(1,age/(kind===1?.49:.355))
      const thrown=1-(1-u)**2
      const bounce=Math.sin(u*pi)*(.18+.21*(force-1))
      const twist=thrown*(1.55+skew*.33)*side
      const distance=thrown*b.slide
      const px=x+Math.cos(yaw)*distance,py=y+Math.sin(yaw)*distance
      const a=yaw+pi+skew*thrown
      const tilt=kind===1?1.53*thrown:.17*thrown*skew
      const roll=kind===1?.73*twist:twist
      const scale=broken?.85:1
      const shade=mass[kind]*scale
      shadow?.add(pose(px,py,.014,a,2.4*shade,1.42*shade,1,0,-pi/2))
      this.bodies[kind].add(pose(px,py,settled[kind]*thrown+bounce,a,
        scale,scale*(1-thrown*(kind===1?.24:.31)),1-.32*thrown,tilt,roll),corpseTint[+acid])
      if(!broken)continue
      const count=b.gun===4?4:2
      for(let j=0;j<count;j++){
        const angle=yaw+(count===4?j*1.57:side*(j?1.07:-.64))+skew
        const elapsed=Math.min(.71,age)
        const r=(1.06+j*.39+skew*.58)*force*elapsed
        const z=Math.max(.083,.61+2.28*elapsed-5.8*elapsed**2)
        const reach=b.gun===4?.94:.8
        this.pieces[j%2].add(pose(x+Math.cos(angle)*r,y+Math.sin(angle)*r,z,
          angle,reach,reach,reach,elapsed*(11+j),elapsed*(6+j)),corpseTint[+acid])
      }
    }
    for(const w of this.hits){
      const {x,y,yaw,acid,killed,seed,force}=w
      const age=Math.max(0,t-w.t),visible=inSight(x,y)
      if(!w.pool&&age>.14){
        w.pool=true
        const off=killed?.35*force:.1
        const size=(killed?3.12:.9)*mass[w.kind]*force
        this.ground.add(x+Math.cos(yaw)*off,y+Math.sin(yaw)*off,yaw,size,size*(.76+(seed%13)*.018),acid,seed,true)
      }
      if(visible&&age<.265){
        const life=age/.265
        const len=(killed?4.45:3.16)*force*(.34+Math.sqrt(life)*.82)
        const width=len*(.85-life*.72)
        this.jet[+acid].add(pose(x+Math.cos(yaw)*life*1.12,y+Math.sin(yaw)*life*1.12,
          w.z+.14+Math.sin(life*pi)*.43,yaw,len,width,1,.21-life*.48,-1.34))
      }
      for(let i=0;i<w.drops.length;i++){
        const p=w.drops[i]
        if(p.landed)continue
        const elapsed=Math.min(age,p.end)
        const distance=p.v*elapsed
        const px=x+p.dx*distance,py=y+p.dy*distance
        if(age>=p.end){
          p.landed=true
          if(p.large||i%7===1){
            const r=(p.large?6.6:4.2)*p.width
            this.ground.add(px,py,p.a,r*1.6,r,acid,seed+i,true)
          }
          continue
        }
        if(!visible)continue
        const z=p.h+p.vz*age-7*age*age
        const a=Math.atan2(p.vz-14*age,p.v)
        const stretch=p.large?1.64:1.55+p.v*.49
        this.drops.add(pose(px,py,z,p.a,p.width*stretch,p.width,p.width*.84,a,i*age),p.tint)
      }
    }
    while(this.hits.length&&t-this.hits[0].t>1.04)this.hits.shift()
  }
}
