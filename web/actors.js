import * as T from 'three'
import {Batch,pose} from './art.js'
import {Gore} from './gore.js'
import {SPECIES,GUNS,ACTOR_SIZE,BOLT_SIZE,EVENT_SIZE,TITLE} from './runtime.js'

const pi=Math.PI, tau=2*pi
const white=new T.Color(1,1,1),burn=new T.Color(2.2,.39,.27)
const plane=new T.PlaneGeometry(1,1), ball=new T.IcosahedronGeometry(1,1)
const flat=(x,y,h,r,a,b=a)=>pose(x,y,h,r,a,b,1,0,-pi/2)
const offsets=[.23,.42,.37,.44,.37]
const solid=(geo,props)=>new T.Mesh(geo,new T.MeshBasicMaterial(props))
export class Cast {
  constructor(scene,art,yard){
    this.scene=scene;this.art=art;this.yard=yard
    this.groups=[]
    const batch=(source,cap,shadow=false,override=null)=>{
      const b=new Batch(scene,source,cap,shadow,override)
      this.groups.push(b)
      return b
    }
    this.walk=SPECIES.map(k=>art[k+'Motion'].map(m=>batch(m,320,true)))
    this.stand=SPECIES.map(k=>batch(art[k],320,true))

    this.hero=[art.Operator,...art.OperatorMotion].map(m=>{
      // Clone only the transforms. Geometry and all PBR maps remain shared.
      const copy=m.clone();copy.visible=false;scene.add(copy)
      return copy
    })
    this.arm=GUNS.map(k=>{
      const copy=art[k].clone();copy.visible=false;scene.add(copy);return copy
    })
    this.muzzle=batch(art.Muzzle,2)
    this.shells=batch(art.Case,180)
    this.gore=new Gore((source,n)=>batch(typeof source==='string'?art[source]:source,n),yard.stains)
    this.shadow=batch(solid(plane,{map:yard.glow,color:0x030308,transparent:true,opacity:.93,depthWrite:false}),1100)
    this.ammo=batch(new T.Mesh(ball,new T.MeshStandardMaterial({
      color:0x9aca31,emissive:0x58730c,emissiveIntensity:.75,roughness:.17
    })),1280)
    this.aura=batch(solid(plane,{map:yard.glow,color:0xb8ea4c,transparent:true,opacity:.39,
      blending:T.AdditiveBlending,depthWrite:false}),320)
    this.fire=batch(solid(ball,{color:0xff9f38}),200)
    this.spark=batch(solid(new T.BoxGeometry(1,1,1),{color:0xffdd99}),260)
    this.warning=batch(solid(new T.BoxGeometry(1,1,1),{color:0xff8e47}),160)
    this.reset()
  }
  reset(){
    this.gore.reset();this.traces=[];this.hot=[];this.cases=[]
    this.burst=null;this.yard.flash.intensity=0;this.kick=0
  }
  read(state,audio){
    const f=state.raw,t=state.time
    let shot=false,hit=false
    for(let j=state.eventsAt;j<f.length;j+=EVENT_SIZE){
      const what=f[j],x=f[j+1],y=f[j+2],dx=f[j+3],dy=f[j+4],gun=f[j+5],kind=f[j+6]
      const yaw=Math.atan2(dy,dx)
      if(what===0){
        if(!shot){
          audio.shot(gun,state.guns[gun].level);shot=true
          const a=Math.atan2(state.ay,state.ax)
          this.burst={x,y,t,a,gun}
          this.kick=gun===4?.94:gun===1?.71:.32
          if(gun!==4){
            this.cases.push({x:state.x,y:state.y,t,a:a+1.5+Math.random()*.55})
            if(this.cases.length>176)this.cases.shift()
          }
        }
        if(gun!==4)this.traces.push({x,y,t,dx:dx-x,dy:dy-y})
      }else if(what===1||what===2){
        this.gore.impact(x,y,t,yaw,gun,kind,what===1)
        if(!hit){audio.play('hit',what===1?1.39:.72,what===1?.94:1.13);hit=true}
      }else if(what===3){this.hot.push({x,y,t});audio.play('thump',1.31,.78);this.kick=1.2}
      else if(what===4)this.gore.impact(x,y,t,0,0,2,false,true)
      else if(what===5)audio.play('snarl',.62)
    }
  }
  update(s,dt,audio,width,height){
    this.read(s,audio)
    this.kick*=Math.exp(-dt*21)
    const t=s.time,f=s.raw
    const inSight=(x,y)=>Math.abs(x-s.x-y+s.y)<width*.7072+3.5 && Math.abs(x-s.x+y-s.y)<height*.97+5.4
    const face=Math.atan2(s.ay,s.ax)
    for(const obj of this.hero)obj.visible=false
    for(const obj of this.arm)obj.visible=false
    const hero=this.hero[s.moving?1+Math.floor(s.gait*12)%12:0]
    hero.visible=true;hero.position.set(s.x,0,-s.y)
    hero.rotation.y=face
    const gun=this.arm[s.slot]
    gun.visible=true
    const grip=offsets[s.slot]-.052*this.kick
    const bob=s.moving?-.056*Math.sin(s.gait*tau)**2:Math.sin(t*2.7)*.006
    gun.position.set(s.x+s.ax*grip+s.ay*.06,1.45+bob,-s.y-s.ay*grip+s.ax*.06)
    gun.rotation.set(0,face,.096*this.kick,'YXZ')
    this.shadow.add(flat(s.x,s.y,.018,face,2.1,1.35))
    this.visibleCount=0
    for(let j=s.actorsAt;j<s.boltsAt;j+=ACTOR_SIZE){
      const x=f[j],y=f[j+1],k=f[j+4],leap=f[j+6],hurt=f[j+7],id=f[j+8]
      if(!inSight(x,y))continue
      const a=Math.atan2(f[j+3],f[j+2])
      const sx=(x-s.x-y+s.y)*Math.SQRT1_2
      const sy=(x-s.x+y-s.y)*Math.SQRT1_2*Math.sin(.846)
      if(Math.abs(sx)<width*.5 && Math.abs(sy)<height*.5)this.visibleCount++
      const jump=leap>0&&leap<.46?1.3*Math.sin(pi*leap/.46):0
      const gait=f[j+5]
      const resting=s.phase===TITLE||leap>.46||(k===2&&(x-s.x)**2+(y-s.y)**2<74)
      const body=resting?this.stand[k]:this.walk[k][Math.floor(gait*12)%12]
      const scale=.94+((id*17)%19)*.0065
      const breathing=resting?.018*Math.sin(t*2.7+id):0
      const h=scale+breathing-(leap>.46?.16:0)
      body.add(pose(x,y,jump,a,scale,h,scale,-hurt*.87),hurt>.06?burn:white)
      const r=k===1?2.2:1.45
      this.shadow.add(flat(x,y,.017,a,r*1.5-jump*.6,r-jump*.36))
      if(leap>.46){
        const tx=x+f[j+2]*2.05,ty=y+f[j+3]*2.05
        for(const sign of [-1,1]){
          const q=a+sign*.42
          this.warning.add(pose(tx-.32*Math.cos(q),ty-.32*Math.sin(q),.052,q,.69,.018,.036))
        }
      }
    }
    for(let j=s.boltsAt;j<s.eventsAt;j+=BOLT_SIZE){
      const x=f[j],y=f[j+1],isRocket=f[j+4]>0,a=Math.atan2(f[j+3],f[j+2])
      if(isRocket){
        this.fire.add(pose(x,y,.87,a,.38,.085,.085))
        this.spark.add(pose(x-f[j+2]*.67,y-f[j+3]*.67,.87,a,.95,.036,.036))
      }else {
        this.ammo.add(pose(x,y,.65,a,.2,.117,.117))
        this.aura.add(flat(x,y,.64,a,1.32,.82))
        for(let i=1;i<=3;i++){
          const d=i*.124+.12
          const r=.079-i*.018
          this.ammo.add(pose(x-f[j+2]*d,y-f[j+3]*d,.64+.04*Math.sin(i+t*20),a,r*2,r,r))
        }
      }
    }
    this.paintImpacts(t,inSight,s)
    for(const b of this.groups)b.flush()
  }
  paintImpacts(time,inSight,s){
    const light=this.yard.flash
    light.intensity=0
    const shot=this.burst
    if(shot && time-shot.t<.077 && Math.cos(shot.a)*s.ax+Math.sin(shot.a)*s.ay>.9){
      const life=1-(time-shot.t)/.077
      if(life>.18)this.muzzle.add(pose(shot.x,shot.y,1.43,shot.a,(shot.gun===1?1.75:1.05)*Math.sqrt(life)))
      light.position.set(shot.x,1.61,-shot.y)
      light.intensity=(shot.gun===1?96:63)*life
    }
    while(this.traces.length&&time-this.traces[0].t>.078)this.traces.shift()
    for(const tr of this.traces){
      const d=Math.hypot(tr.dx,tr.dy)
      if(d<.13)continue
      const a=Math.atan2(tr.dy,tr.dx),len=Math.min(d,2.2)
      const u=((time-tr.t)/.078*(d-len)+len*.5)/d
      this.spark.add(pose(tr.x+tr.dx*u,tr.y+tr.dy*u,1.43-.78*u,a,len,.015,.017,-Math.atan(.78/d)))
    }
    this.gore.draw(time,inSight,this.shadow)
    for(const c of this.cases){
      const dt=Math.min(.77,time-c.t)
      this.shells.add(pose(c.x+1.56*Math.cos(c.a)*dt,c.y+1.56*Math.sin(c.a)*dt,
        Math.max(.028,1.43+1.69*dt-4.9*dt*dt),c.a,1.5,1.5,1.5,dt*22,dt*13))
    }
    while(this.hot.length && time-this.hot[0].t>.34)this.hot.shift()
    for(const h of this.hot){
      const age=time-h.t
      light.position.set(h.x,1.7,-h.y);light.intensity=435*Math.exp(-age*15)
      this.muzzle.add(pose(h.x,h.y,.64,age*8,4.6*Math.exp(-age*13),3,3,1.4))
      for(let j=0;j<20;j++){
        const a=j*2.4,r=age*(4+j%8),w=.076*(1-age/.34)
        this.fire.add(pose(h.x+Math.cos(a)*r,h.y+Math.sin(a)*r,.47+age*(j%7),a,w*2.3,w,w))
      }
    }
  }
}
