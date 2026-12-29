// Measure what a new player can evade on the opening street with no shots,
// or with the starter pistol firing at the nearest threat inside nine metres.
import {readFile} from 'node:fs/promises'
import {createSimulation,COMBAT,DEPLOY,HOME,SHOP,ACTOR_SIZE} from '../web/runtime.js'

import {initial,presets,nameOf} from '../web/difficulty.js'

const tuning=process.argv.includes('--all-out')?initial:presets[1][1]
console.log(nameOf(tuning))
const wasm=await readFile(new URL('../dist/site/carnage.wasm',import.meta.url))
const hz=30,seeds=40
const routes={
  hold:()=>[0,0],
  east:()=>[1,0],
  west:()=>[-1,0],
  'run and stop':t=>[Number(t%12<7),0],
  'double back':t=>[Math.sign(Math.cos(t*.42)),0],
  circle:t=>[Math.cos(t*.35),Math.sin(t*.35)]
}
for(const armed of [false,true]){
  console.log(armed?'Pistol, nearest target within 9 m':'No firing')
  for(const [name,route] of Object.entries(routes)){
    const gaps=[]
    let frames=0,pressure=0,cleared=0,dead=0,hits=0
    const {state:s,action,tick}=await createSimulation(wasm)
    for(let i=1;i<=seeds;i++){
      if(!action(HOME)||!action(DEPLOY,7919*i,tuning))throw Error('Failed to deploy')
      tick()
      let gap=0,longest=0
      for(let f=0;f<60*hz&&s.phase===COMBAT;f++){
        let ax=1,ay=0,d2=Infinity
        for(let j=s.actorsAt;j<s.boltsAt;j+=ACTOR_SIZE){
          const x=s.raw[j]-s.x,y=s.raw[j+1]-s.y
          if(x*x+y*y<d2){ax=x;ay=y;d2=x*x+y*y}
        }
        if(d2<81){gap=0;pressure++}
        else longest=Math.max(longest,++gap)
        frames++
        tick(1/hz,...route(s.time),ax,ay,armed&&d2<81)
      }
      gaps.push(longest/hz)
      if(s.phase===SHOP)cleared++
      else if(s.phase!==COMBAT)dead++
      if(s.hp<100)hits++
    }
    gaps.sort((a,b)=>a-b)
    const median=gaps[seeds/2].toFixed(2),p95=gaps[seeds*.95-1].toFixed(2)
    console.log(name.padEnd(14),Math.round(100*pressure/frames)+'% in range, longest lull median',median,'p95',p95,'seconds, hit',hits,'dead',dead,'cleared',cleared)
  }
}
