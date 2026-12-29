// Deterministic playthroughs of the release simulation. No free gear, wave
// jumps or stat overrides. Compare these runs across revisions, not to people.
import {readFile} from 'node:fs/promises'
import {createSimulation,COMBAT,SHOP,DEPLOY,EQUIP,BUY,NEXT,AIRSTRIKE,SHOCKWAVE,WEAPONS,ACTOR_SIZE} from '../web/runtime.js'
import {playFrame} from '../web/review.js'

import {initial,presets,nameOf} from '../web/difficulty.js'

const tuning=process.argv.includes('--all-out')?initial:presets[1][1]
console.log(nameOf(tuning))
const wasm=await readFile(new URL('../dist/site/carnage.wasm',import.meta.url))
const seeds=40, waves=14, hz=60
const shotgun=1, rifle=2, minigun=3, launcher=4
const progress=heavy=>wave=>wave===1?shotgun:wave<4?rifle:heavy
function shop({state:s,action,tick},desired){
  // Use the pump gun while saving for a heavy weapon.
  if(s.wave===1&&desired>rifle)action(BUY,shotgun)
  while(action(BUY,desired)){ /* buy each affordable upgrade */ }
  action(EQUIP,desired)
  if(!action(NEXT))throw Error('Failed to depart the armory')
  tick()
}

// A launcher aimed at a lone scout tells us little about splash damage.
// Prefer tight groups unless a threat is already at point-blank range.
function aimAtGroup(s,controls){
  const a=s.raw
  let best=-1
  for(let i=s.actorsAt;i<s.boltsAt;i+=ACTOR_SIZE){
    const x=a[i]-s.x, y=a[i+1]-s.y
    const distance=Math.hypot(x,y)
    if(distance>15)continue
    let score=(distance<3.8?5:0)-.23*distance
    for(let j=s.actorsAt;j<s.boltsAt;j+=ACTOR_SIZE){
      const dx=a[j]-a[i],dy=a[j+1]-a[i+1]
      if(dx*dx+dy*dy<8)score++
    }
    if(score>best){
      controls[2]=x
      controls[3]=y
      best=score
    }
  }
}

// A deliberately limited approximation of what can be seen. Sweep when
// idle and acquire targets only in the pool, beam or a lightning reveal.
function visible(s,x,y){
  const d=x*x+y*y
  const forward=x*s.ax+y*s.ay
  return d<4.7**2 || d<11**2&&forward>0&&forward*forward>.87*d || s.flash>.3&&d<14**2
}

function sweep(s,controls){
  let nearest=Infinity
  controls[2]=Math.cos(3*s.time)
  controls[3]=Math.sin(3*s.time)
  for(let i=s.actorsAt;i<s.boltsAt;i+=ACTOR_SIZE){
    const x=s.raw[i]-s.x, y=s.raw[i+1]-s.y
    if(visible(s,x,y)&&x*x+y*y<nearest){
      nearest=x*x+y*y
      controls[2]=x;controls[3]=y
    }
  }
  controls[4]=Number.isFinite(nearest)
}

function support({state:s,action},controls,dark){
  if(s.air&&s.shock)return
  const len=Math.max(.01,Math.hypot(controls[2],controls[3]))
  let nearby=0,lined=0
  for(let i=s.actorsAt;i<s.boltsAt;i+=ACTOR_SIZE){
    const x=s.raw[i]-s.x, y=s.raw[i+1]-s.y
    if(dark&&!visible(s,x,y))continue
    if(x*x+y*y<25)nearby++
    const forward=(x*controls[2]+y*controls[3])/len
    const across=(x*controls[3]-y*controls[2])/len
    if(forward>1&&forward<18&&Math.abs(across)<3)lined++
  }
  if(!s.shock&&(nearby>=5||s.webbed>0&&nearby>=3))action(SHOCKWAVE)
  else if(!s.air&&lined>=8)action(AIRSTRIKE)
}

async function trial(choose,groups=false,assist=false,dark=false){
  const clears=Array(waves).fill(0)
  let launches=0,kills=0
  for(let seed=1;seed<=seeds;seed++){
    const sim=await createSimulation(wasm)
    const {state:s,action,tick}=sim
    if(!action(DEPLOY,seed,tuning))throw Error('Failed to deploy')
    tick()
    for(let i=0;i<waves;i++){
      if(i)shop(sim,choose(s.wave))
      if(s.phase!==COMBAT||s.wave!==i+1)throw Error('Unexpected wave')
      const range=s.slot===shotgun?14:15
      for(let f=0;f<180*hz&&s.phase===COMBAT;f++){
        const controls=playFrame(s,range*range)
        if(dark)sweep(s,controls)
        if(assist)support(sim,controls,dark)
        const rocket=s.slot===launcher
        if(rocket&&groups&&s.cooldown<.018&&!s.reload&&controls[4])aimAtGroup(s,controls)
        const before=s.guns[launcher].rounds,previous=s.kills
        tick(1/hz,...controls)
        if(rocket){
          if(s.guns[launcher].rounds<before)launches++
          kills+=s.kills-previous
        }
      }
      if(s.phase===COMBAT)throw Error('Timed out on wave '+s.wave+', seed '+seed)
      if(s.phase!==SHOP)break
      clears[i]++
    }
  }
  return {clears,launches,kills}
}

const line=(name,values)=>console.log(name.padEnd(17),values.map(x=>String(x).padStart(3)).join(' '))
console.log('Runs clearing each wave out of '+seeds+' starts')
line('Wave',Array.from({length:waves},(_,i)=>i+1))
line('Mixed',(await trial(progress(minigun))).clears)
line('Mixed + support',(await trial(progress(minigun),false,true)).clears)
line('Beam + support',(await trial(progress(minigun),false,true,true)).clears)
// At 160% wave size even the first trip to the armory pays for a rifle.
if(tuning===initial){
  line('Rifle + support',(await trial(()=>rifle,false,true)).clears)
  line('Rifle + beam',(await trial(()=>rifle,false,true,true)).clears)
}
for(const [slot,name] of WEAPONS.entries())line(name,(await trial(()=>slot)).clears)
const pack=await trial(progress(launcher),true)
line('Launcher groups',pack.clears)
console.log(pack.launches?'Group targeting, '+pack.launches+' rockets, '+(pack.kills/pack.launches).toFixed(2)+' kills per rocket':'Group targeting, no launches')
