import {title} from './titles.js'
import {ACTOR_SIZE,DEPLOY,AIRSTRIKE,SHOCKWAVE} from '../runtime.js'

const {sin,cos,PI}=Math
const smooth=u=>u*u*(3-2*u)
const aim=a=>({ax:cos(a),ay:sin(a)})

// Keep the soldier and the two wrecks on their actual marks on Mercer.
function patrol({start,draw}){
  start()
  return (i,u)=>{
    const a=-.21+.53*smooth(u)
    draw({time:1+i/30,slot:2,...aim(a)},{
      from:[1.36+.44*u,1.66-.18*u,-1.08-.54*u],at:[.31,1.51-.1*u,0],
      fov:26+6*u,warm:8+8*sin(i*.09)**2,cold:12,exposure:.73+.12*u,
      focus:-.12,roll:-.036+.05*u,aperture:24
    })
  }
}

// Match the camera path on both passes. Only what's on the street changes.
function crossing(bloody){
  return ({start,s,draw,view})=>{
    start()
    const {x,y}=s
    if(bloody){
      const gore=view.cast.gore
      for(let j=0;j<20;j++){
        const a=j*2.39
        gore.impact(x+4.4+2.65*cos(a),y+1.86+1.16*sin(a),-3,a,j%5,j%12,true)
      }
    }
    return (i,u)=>{
      const x0=2.78*u-.61
      const a=.12+.48*smooth(u)
      draw({time:(bloody?14:3)+i/30,x:x+x0,slot:2,moving:true,gait:(x0+2.53)/2.53%1,...aim(a)},{
        from:[-.98+.38*u,1.77+.06*sin(i*.091),-1.44-.23*u],
        at:[2.34-x0*.65,1.2-.34*u,2.4],fov:44+.85*u,roll:.012-.035*u,aperture:9,
        focus:(bloody?-.7:-2.1)+2.6*smooth(Math.min(1,u*2)),fog:.053,warm:6,cold:4,exposure:bloody?.82:.94
      })
    }
  }
}

function listen({start,draw}){
  start()
  return (i,u)=>draw({time:7+i/30,slot:2,...aim(.49-.36*smooth(u))},{
    from:[1.41-.28*u,1.6+.12*u,1.26-.26*u],
    at:[.17,1.655,.05],fov:25-6*u,warm:12+1.5*sin(i*.41),cold:3+5*u,
    focus:-.035,exposure:.71,aperture:25,roll:.032-.048*u
  })
}

function surround({start,live}){
  start(105,2,380)
  return (i,u)=>{
    const a=2.76-u*2.17
    live([0,0,cos(a),sin(a),false],11+19*smooth(u))
  }
}

// Inserts reuse the in-game optical rig, armor fits and twelve Blender poses.
function creature(kind,rank,height,rear=0){
  return ({start,draw,s,tall})=>{
    start()
    const j=s.actorsAt
    const raw=new Float32Array(j+ACTOR_SIZE)
    return (i,u)=>{
      const x=3.12-.93*u
      raw.set([s.x+x,s.y+.02,-1,.063,kind,(u*.75+.13)%1,0,0,11,0,rank,0,0],j)
      draw({raw,count:1,boltsAt:j+ACTOR_SIZE,ax:0,ay:1,time:8+i/30,slot:2},{
        from:[.27+.25*u,height*.77+.09*u,-.72+.57*u],
        at:[x-.27,height+(kind===1?.15*u:0),0],fov:(tall?54:39)-(kind===1?2:7)*smooth(u),aperture:12,
        warm:12+4*sin(i*.41),cold:11,roll:.084-.136*u,focus:rear,exposure:1.04
      })
    }
  }
}

export const opening=[
  [60,patrol],[72,crossing(false)],[60,crossing(true)],[60,listen],
  [54,surround],[30,creature(7,1,1.93,-.12)]
]

// For every overhead fight, feed the same movement, aim, trigger and
// support commands as a player. Only the shot clock and framing vary.
function assault(stage,gun,from,to,weather=0,offset=0,address=0){
  return ({start,playFrame,s,live,tick})=>{
    start(stage,gun,weather,address)
    if(stage===DEPLOY)for(let i=0;i<39;i++)tick(1/30,0,0,1,0,false)
    return (i,u)=>{
      const [,,ax,ay]=playFrame(s)
      const theta=2.8+offset+.022*i
      const moving=stage!==DEPLOY||i>22
      live([moving?cos(theta):0,moving?sin(theta):0,ax,ay,true],from+(to-from)*smooth(u))
    }
  }
}

function travel(block,altitude){
  return ({start,s,sim,tick,draw})=>{
    start()
    const {size,cornerX}=sim.city
    const target=cornerX+block*size-3.4
    while(s.x+s.blockX*size<target&&s.time<56)tick(1/15,1,0,1,0)
    return (i,u)=>{
      tick(1/20,1,0,.98,sin(i*.081)*.2)
      draw({flash:.27+.22*u,rain:.91},{
        from:[-5-u*1.6,altitude+u*.88,-3.15+.62*u],at:[2.1,1.08,.61],
        fov:53,exposure:1.04,aperture:3.2,roll:.021,warm:0,cold:0,fog:.042
      })
    }
  }
}

function armory({start,step,select,s}){
  start(103)
  step(0)
  select(3)
  return (i,u)=>{
    if(i===9||i===28)document.getElementById('buy').click()
    step(1/30)
    if(u===1&&s.guns[3].level!==2)throw Error('Upgrade missing')
  }
}

function rotary({start,draw,tall}){
  start()
  return (i,u)=>draw({time:9+i/30,slot:3,...aim(.16-.24*u)},{
    from:[1.65+.95*u,1.27+.22*u,-.67-.72*u],
    at:[.71-.21*u,1.43+.03*u,0],fov:(tall?43:24)+9*u,
    focus:-.1,roll:-.08+.07*u,warm:22,cold:17,aperture:19
  })
}

export const street=[
  [48,assault(DEPLOY,undefined,13.4,17),true],
  [48,assault(101,1,16.2,12.4,441,-.88,7)],
  [96,assault(101,2,17.1,21.5,266,1.67,35),true],
  [24,travel(2,3)],[24,travel(8,5)],[24,travel(11,8)],
  [48,armory,true],[72,rotary]
]

function broadside({start,action,live,playFrame,s,tall}){
  start(105,2,395,tall?9:4)
  return (i,u)=>{
    const a=tall?.76:-.72
    if(i===5&&!action(AIRSTRIKE))throw Error('Airstrike unavailable')
    const theta=1.96+i*.034
    const [,,ax,ay]=playFrame(s)
    const input=i<8?[0,0,cos(a),sin(a),false]:[cos(theta),sin(theta),ax,ay,true]
    live(input,tall?24+3*smooth(u):21+7*sin(PI*u))
  }
}

function warhead({start,draw,tall}){
  start()
  return (i,u)=>draw({time:5+i/30,slot:4,...aim(-.1+.4*u)},{
    from:[2.02-.35*u,1.39-.2*u,1.2-.34*u],
    at:[.31,1.5,0],fov:(tall?54:34)-6*u,focus:-.28,warm:6,cold:16,roll:.087-.1*u
  })
}

function rockets({start,playFrame,s,live,tall}){
  start(102,4,383,tall?22:26)
  return (i,u)=>{
    const [,,ax,ay]=playFrame(s)
    const a=2.8+.022*i
    const rate=u<.56?1:.13+.87*(1-smooth(Math.min(1,(u-.56)*3)))
    live([cos(a),sin(a),ax,ay,true],(tall?16:21)-7*smooth(u),rate/30)
  }
}

export const rush=[
  [72,assault(105,3,16,20,333,-1.69,42),true],
  [24,creature(1,3,2.13,-.12)],
  [72,assault(102,1,16.8,11.8,346,.36,51)],
  [24,creature(11,1,1.69,-.2)],
  [96,broadside,true],[24,warhead],[120,rockets]
]

// The first wreck, seen from the other side after the rocket barrage.
function aftermath({start,draw,view,s}){
  start()
  const gore=view.cast.gore
  for(let j=0;j<39;j++){
    const a=2.39*j,d=1.6+(j%8)*.49
    gore.impact(s.x+d*cos(a),s.y+d*sin(a),-3,a,j%5,(j*7)%12,true)
  }
  return (i,u)=>draw({time:7+i/30,slot:2,...aim(.34+.68*smooth(u))},{
    from:[4.08+.54*u,1.52+.29*u,4.52-.93*u],at:[.87,.86,.12],fov:36+5*u,roll:.04,
    aperture:11,exposure:.86,focus:1,warm:9,cold:9,fog:.065
  })
}

function lastStand({start,action,live}){
  start(102,3,382)
  return (i,u)=>{
    if(i===48&&!action(SHOCKWAVE))throw Error('Shockwave unavailable')
    const a=1.22-2.84*u
    const reveal=smooth(Math.min(1,i/32))
    const burst=Math.max(0,i-48)
    const width=15+16*reveal-14*smooth(Math.min(1,burst/24))+4*sin(PI*burst/48)
    live([0,0,cos(a),sin(a),false],width,i<48?1/30:1/84)
  }
}

function coldOpen({start,action,tick,live}){
  start(102,3,377,51)
  for(let j=0;j<24;j++)tick(1/30,0,0,1,0,false)
  return (i,u)=>{
    if(i===8&&!action(SHOCKWAVE))throw Error('Shockwave unavailable')
    live([0,0,1,0,false],13.9+10*smooth(u),i<9?1/30:1/64)
  }
}

export const finale=[[48,aftermath],[96,lastStand],[144,title]]
export const teaser=[
  [48,coldOpen],[24,rotary],[24,creature(1,3,2.1,-.12)],
  [72,assault(105,3,15.2,21,328,-1.69,56),true],
  [36,creature(3,1,.85,-.16)],[60,assault(102,1,17,14,353,.36,44)],
  [72,broadside,true],[24,creature(7,1,1.92,-.13)],
  [36,warhead],[84,rockets],[96,title]
]
