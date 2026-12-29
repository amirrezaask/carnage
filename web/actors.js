import * as T from 'three'
import {Batch,paint,pose} from './art.js'
import {SupportFx} from './support.js'
import {Gore} from './gore.js'
import {Armor} from './armor.js'
import {PITCH} from './remains.js'
import {streak,tracerTransform} from './tracers.js'
import {SPECIES,GUNS,ACTOR_SIZE,BOLT_SIZE,EVENT_SIZE,TITLE} from './runtime.js'

const pi=Math.PI, tau=2*pi
const white=new T.Color(1,1,1),burn=new T.Color(2.2,.39,.27),enraged=new T.Color(1.7,.7,.54)
const plane=new T.PlaneGeometry(1,1), ball=new T.IcosahedronGeometry(1,1)
const flat=(x,y,h,r,a,b=a)=>pose(x,y,h,r,a,b,1,0,-pi/2)
const offsets=[.23,.42,.37,.44,.37]
const armorHeight=[.76,1.85,.64,.87,1.2,.46,.74,2.1,.69,.65,.75,1.69]
const shadowRadius=[1.45,2.2,1.48,1.56,1.59,1.72,1.95,1.85,1.37,1.71,1.35,1.77]
const solid=(geo,props)=>new T.Mesh(geo,new T.MeshBasicMaterial(props))
const cold=new T.Color(.58,1.04,1.42),blazing=new T.Color(2.84,.68,.26)
const hound=SPECIES.indexOf('Hound'),weaver=SPECIES.indexOf('Weaver')
const husk=SPECIES.indexOf('Husk'),shade=SPECIES.indexOf('Shade')
function silk(){
  return paint(256,(ctx,n)=>{
    ctx.translate(n/2,n/2)
    ctx.lineWidth=3.3;ctx.strokeStyle='#d2f3ff'
    ctx.beginPath()
    for(let i=0;i<9;i++){
      const a=i*tau/9,b=a+tau/9
      ctx.moveTo(0,0);ctx.lineTo(128*Math.cos(a),128*Math.sin(a))
      for(let j=1;j<=4;j++){
        const r=28*j
        ctx.moveTo(r*Math.cos(a),r*Math.sin(a))
        ctx.quadraticCurveTo(r*.68*Math.cos((a+b)/2),r*.68*Math.sin((a+b)/2),r*Math.cos(b),r*Math.sin(b))
      }
    }
    ctx.stroke()
  })
}

export class Cast {
  constructor(scene,art,street,layer,rules){
    this.scene=scene;this.art=art;this.street=street
    this.groups=[]
    const batch=(source,cap,shadow=false,override=null)=>{
      const b=new Batch(scene,source,cap,shadow,override)
      this.groups.push(b)
      return b
    }
    const colored=(source,n,shadows=false)=>{
      const b=batch(source,n,shadows)
      for(const m of b.parts)m.setColorAt(0,white)
      return b
    }
    this.walk=SPECIES.map(k=>art[k+'Motion'].map(m=>colored(m,320,true)))
    this.stand=SPECIES.map(k=>colored(art[k],320,true))
    this.armor=new Armor(art,batch)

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
    this.gore=new Gore((source,n)=>colored(typeof source==='string'?art[source]:source,n),street.stains,layer)
    this.shadow=batch(solid(plane,{map:street.glow,color:0x030308,transparent:true,opacity:.93,depthWrite:false}),2750)
    this.ammo=batch(new T.Mesh(ball,new T.MeshStandardMaterial({
      color:0x9aca31,emissive:0x58730c,emissiveIntensity:.75,roughness:.17
    })),1280)
    this.aura=batch(solid(plane,{map:street.glow,color:0xb8ea4c,transparent:true,opacity:.39,
      blending:T.AdditiveBlending,depthWrite:false}),320)
    this.fire=batch(solid(ball,{color:0xff9f38}),200)
    this.spark=batch(streak(),128)
    this.flare=batch(solid(plane,{map:street.glow,color:0xff9a32,transparent:true,opacity:.91,
      blending:T.AdditiveBlending,depthWrite:false}),12)
    const dash=new T.BoxGeometry(1,1,1)
    this.warning=batch(solid(dash,{color:0xff9d47}),1280)
    this.shards=batch(solid(dash,{color:0xffd98e}),1024)
    this.barbs=batch(solid(ball,{color:0xff5421}),480)
    this.ripple=batch(solid(new T.RingGeometry(.976,1,72),{
      color:0xff4423,transparent:true,opacity:.73,depthWrite:false,blending:T.AdditiveBlending
    }),160)
    const icy={color:0x91e4ff,transparent:true,opacity:.85,blending:T.AdditiveBlending,depthWrite:false}
    this.silk=batch(solid(plane,{...icy,map:silk()}),140)
    this.thread=batch(solid(dash,icy),180)
    this.mist=batch(solid(plane,{...icy,map:street.glow,opacity:.41}),240)
    this.fuse=batch(solid(plane,{...icy,map:street.glow,color:0xff491e,opacity:.89}),240)
    // The smoke hides bodies. Keep the attack tells just bright enough to dodge.
    for(const batch of [this.warning,this.barbs,this.ripple,this.ammo,this.aura,this.silk,this.thread,this.fuse]){
      for(const m of batch.parts){
        m.material.transparent=true
        m.material.depthWrite=false
        m.renderOrder=10
      }
    }
    this.support=new SupportFx(scene,art,street,rules,batch)
    this.reset()
  }
  reset(){
    this.support.reset();this.gore.reset();this.traces=[];this.hot=[];this.cases=[];this.chips=[];this.howls=[];this.webs=[]
    this.burst=null;this.street.flash.intensity=0;this.kick=0
    this.localX=this.localY=0
  }
  // Keep the nearest copy of each live effect. Settled remains may be a
  // whole lap behind even when no coordinate rebase has happened yet.
  follow(s){
    const {size,span}=this.street.stains.city
    if(Math.abs(this.localX-s.x)<size&&Math.abs(this.localY-s.y)<size)return
    this.localX=s.x;this.localY=s.y
    const wrap=p=>{
      if(!p)return
      p.x-=Math.round((p.x-s.x)/span)*span
      p.y-=Math.round((p.y-s.y)/span)*span
    }
    for(const list of [this.gore.husks,this.gore.hits,this.traces,this.hot,this.cases,this.chips,this.howls,this.webs]){
      for(const effect of list)wrap(effect)
    }
    wrap(this.burst);wrap(this.support.flight);wrap(this.support.wave);wrap(this.gore.lastStep)
  }
  read(state,audio){
    this.follow(state)
    const f=state.raw,t=state.time
    let shot=false,hit=false,metal=false
    for(let j=state.eventsAt;j<f.length;j+=EVENT_SIZE){
      const what=f[j],x=f[j+1],y=f[j+2],dx=f[j+3],dy=f[j+4],gun=f[j+5],kind=f[j+6]
      const yaw=Math.atan2(dy,dx)
      if(what===0){
        const {level,width}=state.guns[gun]
        const height=1.45-(state.moving?.056*Math.sin(state.gait*tau)**2:0)
        if(!shot){
          audio.shot(gun,level);shot=true
          const a=Math.atan2(state.ay,state.ax)
          this.burst={x,y,t,a,gun,height,level}
          this.kick=(gun===4?.94:gun===1?.71:.39)*(1+.09*(level-1))
          if(gun!==4){
            this.cases.push({x:state.x,y:state.y,t,a:a+1.5+Math.random()*.55})
            if(this.cases.length>176)this.cases.shift()
          }
        }
        if(gun!==4&&(dx-x)*state.ax+(dy-y)*state.ay>0){
          this.traces.push({x,y,t,height,width,dx:dx-x,dy:dy-y,life:gun===3?.081:gun===2?.094:.119})
        }
      }else if(what===1||what===2){
        this.gore.impact(x,y,t,yaw,gun,kind,what===1,false,state.guns[gun].level)
        if(!hit){audio.play('hit',what===1?1.08:.64,what===1?.94:1.13);hit=true}
      }else if(what===3){this.hot.push({x,y,t});audio.play('thump',1.1,.78);this.kick=1.2}
      else if(what===4)this.gore.impact(x,y,t,0,0,2,false,true)
      else if(what===5)audio.play('snarl',.48)
      else if(what===6){
        // The payload is a bit mask here. A single blast can throw both pieces.
        this.gore.armor(x,y,t,yaw,kind,gun)
        this.chips.push({x,y,t,height:armorHeight[kind],yaw,broken:gun>0})
        if(!metal){audio.play('lock',gun?.56:.19,gun?1.31:1.76);metal=true}
      }else if(what===7){
        this.howls.push({x,y,t});audio.play('snarl',.68,.7)
      }else if(what===8)this.chips.push({x,y,t,height:.14,yaw,broken:false})
      else if(what===9)this.webs.push({x,y,t})
      else if(what===10){
        this.hot.push({x,y,t});audio.play('thump',.85,1.1);this.kick=.67
      }else if(what===11)this.support.call(state,audio,x,y,dx,dy)
      else if(what===12){
        this.support.repel(state,audio,x,y)
        this.kick=.61
      }
    }
  }
  update(s,dt,audio,width,height){
    this.read(s,audio)
    this.kick*=Math.exp(-dt*21)
    const t=s.time,f=s.raw
    const inSight=(x,y,pad=0)=>Math.abs(x-s.x-y+s.y)<width*.7072+3.5+pad &&
      Math.abs(x-s.x+y-s.y)<height*.97+5.4+pad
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
    if(s.webbed>0){
      this.silk.add(flat(s.x,s.y,.096,.2,2.2*Math.min(1,s.webbed*5)))
      this.mist.add(flat(s.x,s.y,.23,0,2.94))
    }
    this.visibleCount=0
    for(let j=s.actorsAt;j<s.boltsAt;j+=ACTOR_SIZE){
      const x=f[j],y=f[j+1],k=f[j+4],tell=f[j+6],hurt=f[j+7],id=f[j+8]
      const rush=f[j+9],rank=f[j+10],frenzy=f[j+11],stun=f[j+12]
      if(!inSight(x,y))continue
      const a=Math.atan2(f[j+3],f[j+2])
      const sx=(x-s.x-y+s.y)*Math.SQRT1_2
      const sy=(x-s.x+y-s.y)*Math.SQRT1_2*Math.sin(PITCH)
      if(Math.abs(sx)<width*.5 && Math.abs(sy)<height*.5)this.visibleCount++
      const jump=k===shade?.41+.14*Math.sin(t*3.2+id):k===3&&rush>0?1.3*Math.sin(pi*rush/.46):0
      const gait=f[j+5]
      const resting=s.phase===TITLE||tell>0||stun>0||(k===2&&(x-s.x)**2+(y-s.y)**2<74)||(k===weaver&&(x-s.x)**2+(y-s.y)**2<40)
      const frame=resting?12:Math.floor(gait*12)%12
      const body=resting?this.stand[k]:this.walk[k][frame]
      const scale=.94+((id*17)%19)*.0065+(k===husk&&tell>0?.36*(.91-tell):0)
      const breathing=resting?.018*Math.sin(t*2.7+id):0
      const h=scale+breathing-(tell>0&&k!==7&&k!==husk?.16:0)
      const transform=pose(x,y,jump,a,scale,h,scale,-hurt*.87-(tell>0&&k===6?.12:0))
      body.add(transform,hurt>.06?burn:k===husk&&tell>0?blazing:frenzy>0?enraged:k===shade?cold:white)
      this.armor.add(k,frame,rank,transform)
      const r=shadowRadius[k]
      this.shadow.add(flat(x,y,.017,a,r*1.5-jump*.6,r-jump*.36))
      if(stun>0)this.support.stunned(x,y,armorHeight[k]+.34+jump,t,id)
      if(k===shade){
        for(let i=0;i<3;i++){
          const d=.16+i*.35
          this.mist.add(flat(x-d*f[j+2],y-d*f[j+3],jump+i*.13,a,2.2-i*.47,1.61-i*.34))
        }
      }else if(k===hound&&(tell>0||rush>0)){
        const d=.66+(tell>0?.04:0)
        this.fuse.add(flat(x+d*f[j+2],y+d*f[j+3],.65,a,tell>0?1.18:.68,.56))
      }else if(tell>0&&k===husk){
        this.ripple.add(flat(x,y,.072,0,3.05))
        this.ripple.add(flat(x,y,.09,0,3.05*(1.-tell/.9)))
        this.fuse.add(flat(x,y,1.04,0,2.93+.37*Math.sin(t*29)))
      }else if(tell>0&&k===weaver){
        this.silk.add(flat(x+f[j+2]*.74,y+f[j+3]*.74,.61,a,1.24-tell))
        this.thread.add(pose(x+f[j+2]*1.3,y+f[j+3]*1.3,.57,a,1.54,.024,.024))
      }else if(tell>0&&k===3){
        const tx=x+f[j+2]*2.05,ty=y+f[j+3]*2.05
        for(const sign of [-1,1]){
          const q=a+sign*.42
          this.warning.add(pose(tx-.32*Math.cos(q),ty-.32*Math.sin(q),.052,q,.69,.018,.036))
        }
      }else if(tell>0&&k===6){
        for(let i=0;i<8;i++){
          const d=1.94+i*1.04
          this.warning.add(pose(x+Math.cos(a)*d,y+Math.sin(a)*d,.052,a,.6,.018,.045+.04*(1-tell)))
        }
      }else if(tell>0&&k===5){
        for(const q of [a-.28,a,a+.28]){
          this.barbs.add(pose(x+1.6*Math.cos(q),y+1.6*Math.sin(q),.33,q,.34,.044,.044))
        }
      }else if(tell>0&&k===7){
        this.ripple.add(flat(x,y,.06,a,1.16+.63*Math.sin(t*14)))
      }
    }
    for(let j=s.boltsAt;j<s.eventsAt;j+=BOLT_SIZE){
      const x=f[j],y=f[j+1],payload=f[j+4],a=Math.atan2(f[j+3],f[j+2])
      if(payload===1){
        const width=s.guns[4].width
        this.fire.add(pose(x,y,.87,a,.41,width*.66,width*.66))
        this.spark.add(pose(x-f[j+2]*1.17,y-f[j+3]*1.17,.87,a,2.4,width,1))
        this.flare.add(flat(x,y,.86,a,2.5,1.26))
      }else if(payload===3){
        this.silk.add(flat(x,y,.58,a+t*3,.83))
        this.thread.add(pose(x-f[j+2]*.52,y-f[j+3]*.52,.55,a,1.28,.036,.034))
        this.mist.add(flat(x,y,.57,a,1.78))
      }else if(payload===2){
        this.barbs.add(pose(x,y,.72,a,.41,.068,.068))
        this.shards.add(pose(x+f[j+2]*.23,y+f[j+3]*.23,.72,a,.31,.05,.05))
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
    this.support.draw(s)
    for(const b of this.groups)b.flush()
  }
  paintImpacts(time,inSight,s){
    const light=this.street.flash
    light.color.setHex(0xff9a34)
    light.intensity=0
    const shot=this.burst
    if(shot && time-shot.t<.077 && Math.cos(shot.a)*s.ax+Math.sin(shot.a)*s.ay>.9){
      const life=1-(time-shot.t)/.077
      const heat=1+.14*(shot.level-1)
      const size=(shot.gun===1?1.74:1.06)*Math.sqrt(life)*heat
      if(life>.18)this.muzzle.add(pose(shot.x,shot.y,shot.height,shot.a,size,size,size,0,time*8))
      this.flare.add(flat(shot.x,shot.y,shot.height,shot.a,size*2.35,size*1.86))
      light.position.set(shot.x,shot.height+.16,-shot.y)
      light.intensity=(shot.gun===1?102:74)*life*heat
    }
    while(this.traces.length&&time-this.traces[0].t>=this.traces[0].life)this.traces.shift()
    for(const tr of this.traces){
      if(time-tr.t>=tr.life)continue
      const beam=tracerTransform(tr,time)
      if(beam)this.spark.add(beam)
    }
    this.gore.draw(time,inSight,this.shadow)
    this.gore.footsteps(s)
    while(this.chips.length&&time-this.chips[0].t>.25)this.chips.shift()
    for(const c of this.chips){
      const u=(time-c.t)*4
      for(let i=0;i<(c.broken?17:6);i++){
        const a=c.yaw+2.4*i,r=u*(.4+i%5*.38)
        const z=c.height+u*(i%7*.25-.51)-u*u*1.1
        if(z>.025)this.shards.add(pose(c.x+Math.cos(a)*r,c.y+Math.sin(a)*r,z,a,
          (1-u)*.27,.022,.023,.24*(i%6-3)-u))
      }
    }
    while(this.webs.length&&time-this.webs[0].t>.4)this.webs.shift()
    for(const p of this.webs){
      const u=(time-p.t)/.4
      this.silk.add(flat(p.x,p.y,.055,0,2.36*Math.sin(u*pi)))
    }
    while(this.howls.length&&time-this.howls[0].t>.53)this.howls.shift()
    for(const p of this.howls)this.ripple.add(flat(p.x,p.y,.058,0,.4+11.5*(time-p.t)))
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
