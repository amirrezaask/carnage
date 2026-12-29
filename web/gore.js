import * as T from 'three'
import {pose,rand} from './art.js'
import {brush} from './stains.js'
import {SPECIES} from './runtime.js'

const pi=Math.PI,tau=2*pi
const bodyLimit=768
const flecks=6144
const speed=[1,1.34,1.12,1.16,1.55]
const mass=[1,1.46,1.22,1.18]
const chest=[.55,1.45,.76,.62]
const settled=[.225,.25,.23,.26]
const corpseTint=[new T.Color(.76,.38,.42),new T.Color(.59,.59,.27)]
const fragmentTint=[new T.Color(.72,.58,.52),new T.Color(.43,.34,.34),new T.Color(.82,.33,.32),new T.Color(.52,.61,.62)]
const rupture=[.24,.84,.46,.74,1]
const material=(geo,props)=>new T.Mesh(geo,new T.MeshBasicMaterial(props))
const shades=[[0x72000d,0xb40414,0xe9121a,0xf33036],[0x5b7c15,0x92ac18,0xc0e22c,0xedf889]]
  .map(palette=>palette.map(hex=>new T.Color(hex)))

function spray(w){
  const random=rand(w.seed)
  const {kind,yaw,heavy,killed,blast}=w
  const drops=[]
  const n=killed?(blast?136:heavy?105:82):heavy?53:38
  for(let i=0;i<n;i++){
    const large=i%8===0
    const a=blast?random()*tau:yaw+(random()-.5)*(i%4?1.26:tau)
    const v=(.85+random()**1.25*(large?4.7:7.65))*w.force
    const vz=(random()*(killed?4.65:3.3)-.64)*(large?1.09:1)
    const h=w.z*(.64+.54*random())
    const width=(large?.04+random()*.047:.011+random()**2*.028)*mass[kind]
    const end=(vz+Math.sqrt(vz*vz+28*h))/14
    drops.push({a,v,vz,h,end,dx:Math.cos(a),dy:Math.sin(a),width,large,
      tint:shades[+w.acid][large?0:i%11===1?3:i%2+1],landed:false})
  }
  return drops
}

// Decelerate across the deck after the initial ballistic arc. The last few
// centimeters of travel leave a smear in the same permanent ground texture.
function toss(random,w,index){
  const organ=index>=3
  const fan=(index===1?0:index===0?-1:1)
  const yaw=w.yaw+(organ||w.blast?random()*tau:fan*(.67+random()*.78)+(random()-.5)*.8)
  const impulse=(organ?.75+random()*1.8:.61+random()*.98)*w.force
  const flight=(.36+random()*.275)*(w.blast?1.18:1)
  const height=organ?.068:[.164,.238,.14,.189][w.kind]
  const reach=organ?.68+random()*.65:1
  return {
    yaw,flight,reach,height,organ,
    dx:Math.cos(yaw)*impulse,dy:Math.sin(yaw)*impulse,
    arc:.32+random()*(w.heavy?1.1:.65),pitch:(random()-.5)*1.24,
    roll:organ?.16:1.55+(random()-.5)*1.37,spin:(random()>.5?1:-1)*tau,
    settled:false,seed:w.seed+index
  }
}

export class Gore {
  constructor(batch,ground,sprayMap=brush(48,'jet')){
    this.ground=ground
    this.bodies=SPECIES.map(k=>batch(k+'Fallen',bodyLimit))
    this.pieces=SPECIES.map(k=>[0,1,2].map(n=>batch(k+'_Part'+n,bodyLimit)))
    this.organs=[0,1,2,3].map(i=>batch('Viscera'+i,bodyLimit))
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
    this.boots=0
    this.lastStep=null
  }
  footsteps(s){
    if(!s.moving)return
    const foot=Math.floor(s.gait*2)
    const prev=this.lastStep
    if(prev&&prev.foot===foot)return
    this.lastStep={x:s.x,y:s.y,foot}
    if(!prev)return
    for(let i=this.husks.length-1;i>=0;i--){
      const b=this.husks[i]
      if((s.x-b.x)**2+(s.y-b.y)**2<1.17){
        this.boots=7
        this.acidBoots=b.acid
        break
      }
    }
    if(!this.boots)return
    const angle=Math.atan2(s.y-prev.y,s.x-prev.x)
    const offset=foot?.12:-.12
    const scale=.54+.46*this.boots/7
    this.ground.mark(6,s.x-Math.sin(angle)*offset,s.y+Math.cos(angle)*offset,
      angle,.43*scale,.21*scale,this.acidBoots)
    this.boots--
  }
  impact(x,y,t,yaw,gun,kind,killed,acidSplash=false,level=1){
    const seed=(Math.imul(++this.sequence,31337)+Math.round(x*391+y*97))>>>0
    const random=rand(seed)
    const heavy=gun===1||gun>2,acid=kind===2
    const force=(acidSplash?.55:speed[gun])*(killed?1:.75)*(1+.046*(level-1))
    const w={x,y,t,yaw,gun,kind,seed,killed,heavy,acid,force,blast:gun===4,
      z:acidSplash?.31:chest[kind],pool:false}
    w.drops=spray(w)
    this.hits.push(w)
    if(this.hits.length>96)this.hits.shift()
    const size=(killed?5.33:3.13)*force
    // A fan of fine spray reaches beyond the larger drops.
    this.ground.add(x+.18*Math.cos(yaw),y+.18*Math.sin(yaw),yaw,size,size*(.7+random()*.48),acid,seed)
    if(!killed)return
    const side=random()<.5?1:-1
    const slide=(.48+random()*.38)*force*(heavy?1.34:1)/(kind===1?1.36:1)
    const skew=(random()-.5)*1.38
    const broken=random()<rupture[gun]+(level-1)*.069
    const parts=[]
    if(broken)for(let i=0;i<3;i++)parts.push(toss(random,w,i))
    const spills=gun===4?3:heavy?2:1
    for(let i=0;i<spills;i++)parts.push(toss(random,w,i+3))
    const remains={x,y,t,yaw,kind,seed,side,slide,skew,broken,gun,force,acid,parts}
    this.husks.push(remains)
    if(this.husks.length>bodyLimit)this.husks.shift()
    // Major kills cast a second spray and a drag mark on the opposite side.
    this.ground.add(x,y,yaw+(gun===4?pi:side*.86),size*.79,size*.75,false,seed+1)
    if(broken)this.ground.add(x,y,yaw-side*1.21,size*.71,size*.81,false,seed+2)
  }
  scatter(b,age,shadow){
    for(let j=0;j<b.parts.length;j++){
      const p=b.parts[j]
      const u=Math.min(1,age/p.flight)
      const slide=Math.min(1,Math.max(0,(age-p.flight)*3.45))
      const drag=.36*slide*(2-slide)
      const x=b.x+p.dx*(u+drag)
      const y=b.y+p.dy*(u+drag)
      const z=chest[b.kind]*(1-u)+p.height*u+4*p.arc*u*(1-u)+.16*Math.sin(pi*slide)
      const variant=p.seed%4
      const body=p.organ?this.organs[variant]:this.pieces[b.kind][j]
      const a=p.yaw+pi+p.spin*(u+.05*slide)
      const roll=p.roll*u+p.spin*u
      const pitch=(p.pitch+(b.kind===1&&!p.organ?1.32:0))*u
      body.add(pose(x,y,z,a,p.reach,p.reach,p.reach,pitch,roll),
        p.organ?fragmentTint[variant]:corpseTint[+b.acid])
      if(p.organ){
        if(u===1&&!p.settled){
          this.ground.add(x,y,p.yaw,.93*p.reach,.61*p.reach,false,p.seed,true)
          p.settled=true
        }
        continue
      }
      shadow?.add(pose(x,y,.016,a,1.56,1,1,0,-pi/2))
      if(u===1&&!p.settled){
        const s=(1.74+.12*j)*b.force
        this.ground.add(b.x+p.dx,b.y+p.dy,p.yaw,s,s*.57,false,p.seed,true)
        this.ground.add(b.x+1.25*p.dx,b.y+1.25*p.dy,p.yaw,s*1.62,s*.49,false,p.seed)
        p.settled=true
      }
    }
  }
  draw(t,inSight,shadow){
    this.visible=0
    for(let i=this.husks.length-1;i>=0;i--){
      const b=this.husks[i]
      const {x,y,yaw,side,kind,skew,force,broken,acid}=b
      if(!inSight(x,y))continue
      this.visible++
      const age=Math.max(0,t-b.t)
      this.scatter(b,age,shadow)
      if(broken)continue
      const u=Math.min(1,age/(kind===1?.49:.355))
      const thrown=1-(1-u)**2
      const bounce=Math.sin(u*pi)*(.18+.21*(force-1))
      const twist=thrown*(1.55+skew*.33)*side
      const distance=thrown*b.slide
      const px=x+Math.cos(yaw)*distance,py=y+Math.sin(yaw)*distance
      const a=yaw+pi+skew*thrown
      const tilt=kind===1?1.53*thrown:.17*thrown*skew
      const roll=kind===1?.73*twist:twist
      const shade=mass[kind]
      shadow?.add(pose(px,py,.014,a,2.4*shade,1.42*shade,1,0,-pi/2))
      this.bodies[kind].add(pose(px,py,settled[kind]*thrown+bounce,a,
        1,1-thrown*(kind===1?.24:.31),1-.32*thrown,tilt,roll),corpseTint[+acid])
    }
    for(const w of this.hits){
      const {x,y,yaw,acid,killed,seed,force}=w
      const age=Math.max(0,t-w.t),visible=inSight(x,y)
      if(!w.pool&&age>.14){
        w.pool=true
        const off=killed?.35*force:.1
        const size=(killed?3.88:1.14)*mass[w.kind]*force
        this.ground.add(x+Math.cos(yaw)*off,y+Math.sin(yaw)*off,yaw,size,size*(.76+(seed%13)*.018),acid,seed,true)
      }
      if(visible&&age<.325){
        const life=age/.325
        const len=(killed?4.45:3.16)*force*(.34+Math.sqrt(life)*.82)
        const width=len*(.85-life*.72)
        this.jet[+acid].add(pose(x+Math.cos(yaw)*life*1.12,y+Math.sin(yaw)*life*1.12,
          w.z+.14+Math.sin(life*pi)*.43,yaw,len,width,1,.21-life*.48,-1.34))
        if(killed)this.jet[0].add(pose(x,y,w.z+Math.sin(life*pi)*.64,yaw+(seed%2?1:-1)*1.24,len*.63,width*.81,1,.33-life*.51,-1.19))
      }
      for(let i=0;i<w.drops.length;i++){
        const p=w.drops[i]
        if(p.landed)continue
        const elapsed=Math.min(age,p.end)
        const distance=p.v*elapsed
        const px=x+p.dx*distance,py=y+p.dy*distance
        if(age>=p.end){
          p.landed=true
          if(p.large||i%6===1){
            const r=(p.large?6.6:4.2)*p.width
            this.ground.add(px,py,p.a,r*1.95,r,acid,seed+i,true)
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
