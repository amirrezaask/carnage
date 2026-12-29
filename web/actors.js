import * as T from 'three'
import {Batch,pose,paint,rand} from './art.js'
import {SPECIES,GUNS,ACTOR_SIZE,BOLT_SIZE,EVENT_SIZE,TITLE} from './runtime.js'

const pi=Math.PI, tau=2*pi
const white=new T.Color(1,1,1),burn=new T.Color(2.2,.39,.27)
const plane=new T.PlaneGeometry(1,1), ball=new T.IcosahedronGeometry(1,1)
const flat=(x,y,h,r,a,b=a)=>pose(x,y,h,r,a,b,1,0,-pi/2)
const offsets=[.23,.42,.37,.44,.37]
const solid=(geo,props)=>new T.Mesh(geo,new T.MeshBasicMaterial(props))
function spatter(seed,acid) {
  const random=rand(seed)
  return paint(384,(c,n)=>{
    c.translate(n*.43,n*.5)
    for(let i=0;i<165;i++){
      const a=i<52?random()*tau:(random()-.5)*3
      const d=(i<52?random()*.125:.08+.38*random())*n
      const radius=n*(i===0?.146:i<52?.026+.056*random():.002+random()**3*.017)
      const red=Math.floor(56+random()*54)
      c.fillStyle=acid?'rgb('+(red+47)+','+(red+87)+',16)':'rgb('+red+',4,11)'
      c.beginPath()
      c.ellipse(Math.cos(a)*d,.65*Math.sin(a)*d,radius*(i>52?2.45:1.26),radius*(i===0?.83:.72),a,0,tau)
      c.fill()
    }
    for(let i=0;i<22;i++){
      c.rotate(random()*tau)
      c.strokeStyle=acid?'#c5c944':'#860d12'
      c.lineWidth=.95+random()*1.7
      c.beginPath();c.moveTo(random()*53,8)
      c.bezierCurveTo(57,13,76,17,random()*124,-1)
      c.stroke()
    }
  })
}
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
    this.feet=SPECIES.map(k=>batch(art[k],36,false))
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
    this.bone=[batch(art.Foreleg,100),batch(art.Jaw,130)]
    this.blood=[0,1].map(acid=>[0,1,2].map(n=>batch(solid(plane,{
      color:acid?0xc1cf69:0xa2959a,map:spatter(651+n,acid),transparent:true,
      depthWrite:false,alphaTest:.06,polygonOffset:true,polygonOffsetFactor:-2
    }),440)))
    this.shadow=batch(solid(plane,{map:yard.glow,color:0x030308,transparent:true,opacity:.93,depthWrite:false}),360)
    this.gore=[0x94081a,0xc0e22c].map(color=>batch(solid(ball,{color}),650))
    this.ammo=batch(solid(ball,{color:0xc9f63e}),320)
    this.fire=batch(solid(ball,{color:0xff9f38}),200)
    this.spark=batch(solid(new T.BoxGeometry(1,1,1),{color:0xffdd99}),260)
    this.warning=batch(solid(new T.BoxGeometry(1,1,1),{color:0xff8e47}),160)
    this.reset()
  }
  reset(){
    this.stains=[];this.traces=[];this.hot=[];this.cases=[];this.wounds=[]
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
          audio.shot(gun);shot=true
          const a=Math.atan2(state.ay,state.ax)
          this.burst={x,y,t,a,gun}
          this.kick=gun===4?.94:gun===1?.71:.32
          if(gun!==4){
            this.cases.push({x:state.x,y:state.y,t,a:a+1.5+Math.random()*.55})
            if(this.cases.length>176)this.cases.shift()
          }
        }
        if(gun!==4)this.traces.push({x,y,t,dx:dx-x,dy:dy-y})
      }else if(what===1){
        const seed=(this.stains.length*37+Math.round(x*391+y*97))>>>0
        this.stains.push({x,y,t,yaw,gun,kind,seed})
        if(this.stains.length>420)this.stains.shift()
        this.wounds.push({x,y,t,yaw,kind,n:11})
        if(!hit){audio.play('hit',.58);hit=true}
      }else if(what===2)this.wounds.push({x,y,t,yaw,kind,n:5})
      else if(what===3){this.hot.push({x,y,t});audio.play('thump',.54,.8);this.kick=1.2}
      else if(what===4)this.wounds.push({x,y,t,yaw:0,kind:2,n:11})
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
      }else this.ammo.add(pose(x,y,.65,a,.175,.125,.125))
    }
    this.paintImpacts(t,inSight)
    for(const b of this.groups)b.flush()
  }
  paintImpacts(time,inSight){
    const light=this.yard.flash
    light.intensity=0
    const shot=this.burst
    if(shot && time-shot.t<.077){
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
    for(let j=0;j<this.stains.length;j++){
      const {x,y,t,yaw,gun,kind,seed}=this.stains[j]
      if(!inSight(x,y))continue
      const age=time-t,flight=Math.min(.64,age),heavy=gun===1||gun>2,acid=kind===2
      const size=(gun===4?4.7:heavy?3.7:2.86)*Math.min(1,.31+3.2*age)
      this.blood[+acid][seed%3].add(flat(x,y,.021+(seed%13)*.0004,yaw+(seed%8)*.071,size,size*.89))
      if(this.stains.length-j>34)continue
      if(heavy){
        for(let i=0;i<(gun===4?4:2);i++){
          const a=yaw+(gun===4?i*1.56:i*1.2-.6),len=(1.03+.46*i)*flight
          const z=Math.max(.102,.58+1.94*flight-4.9*flight*flight)
          this.bone[i%2].add(pose(x+Math.cos(a)*len,y+Math.sin(a)*len,z,a,.76,.76,.76,9*flight,7*flight))
        }
      } else {
        const f=Math.min(1,age*4.8)
        this.feet[kind].add(pose(x+Math.cos(yaw)*f*.54,y+Math.sin(yaw)*f*.54,(kind===1?.35:.19)*f,
          yaw+pi,1,1-.42*f,.79,f*.03,-1.51*f))
      }
    }
    while(this.wounds.length&&time-this.wounds[0].t>.38)this.wounds.shift()
    for(const w of this.wounds){
      const age=time-w.t
      for(let j=0;j<w.n;j++){
        const a=w.yaw+(j-w.n*.5)*.49,dist=age*(3.3+(j*13%8)*.77)
        const z=Math.max(.041,.68+(j%5)*age*.46-7.5*age*age)
        this.gore[+(w.kind===2)].add(pose(w.x+Math.cos(a)*dist,w.y+Math.sin(a)*dist,z,a,.06+.008*j,.035,.038))
      }
    }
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
