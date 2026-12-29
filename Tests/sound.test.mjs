import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Sound} from '../web/sound.js'
import {ACTOR_SIZE,AUDIO,SPECIES,COMBAT,TITLE} from '../web/runtime.js'

function actor(name,id,x,y,windup=0,stun=0){
  const row=Array(ACTOR_SIZE).fill(0)
  row[0]=x;row[1]=y;row[4]=SPECIES.indexOf(name)
  row[6]=windup;row[8]=id;row[12]=stun
  return row
}
function listen(){
  const audio=new Sound(),heard=[]
  audio.play=(name,gain,rate,loop,pan)=>{
    assert.ok(AUDIO.includes(name+'.wav'))
    assert.ok(gain>0&&gain<1.5&&rate===1&&!loop)
    assert.ok(Math.abs(pan)<1)
    heard.push({name,pan})
  }
  const frame=(time,...actors)=>audio.threats({
    raw:actors.flat(),actorsAt:0,boltsAt:actors.length*ACTOR_SIZE,x:0,y:0,time
  })
  return {frame,heard}
}

test('new threats warn from the correct side, even outside the light',()=>{
  const {frame,heard}=listen()
  frame(0,actor('Shade',1,-7,7),actor('Husk',2,1,-1),actor('Weaver',3,6,0,.4,.9))
  assert.equal(heard.length,0)
  const pack=[actor('Shade',1,-5,5),actor('Husk',2,1,-1,.88),
    actor('Weaver',3,6,0,.4),actor('Hound',4,-4,4,.2)]
  frame(1,...pack)
  frame(1.02,...pack)
  assert.deepEqual(heard.map(c=>[c.name,Math.sign(c.pan)]),[
    ['shade',-1],['husk',1],['weaver',1],['hound',-1]
  ])
})

test('crowds share a warning, with no late echo when the gate expires',()=>{
  const {frame,heard}=listen()
  const pack=[actor('Husk',11,0,2,.81),actor('Husk',15,0,-1,.78)]
  frame(0,...pack)
  frame(.6,...pack)
  assert.equal(heard.length,1)
  frame(.95)
  frame(1.2,...pack)
  assert.equal(heard.length,2)
})

test('thunder follows each combat flash once, even if a frame skips the peak',()=>{
  const audio=new Sound(),heard=[]
  audio.ctx={currentTime:0}
  audio.music=false
  audio.scoreMix=()=>{}
  audio.play=(name,gain)=>{assert.ok(gain>0);heard.push(name)}
  const frame=(flash,phase=COMBAT)=>audio.mix({phase,flash,raw:[],actorsAt:0,boltsAt:0})
  assert.ok(AUDIO.includes('thunder.wav'))
  frame(1,TITLE);frame(0)
  assert.deepEqual(heard,[])
  frame(.91);frame(.88);frame(.42);frame(.1);frame(0)
  assert.deepEqual(heard,['thunder'])
  audio.effects=false
  frame(1);frame(.95)
  audio.effects=true
  frame(.42);frame(0)
  assert.deepEqual(heard,['thunder'])
  frame(1);frame(.98);frame(0)
  assert.deepEqual(heard,['thunder','thunder'])
})

test('thunder makes room in the score and keeps the weapons on their own envelope',()=>{
  const sound=new Sound(),music=[]
  sound.ctx={currentTime:3}
  sound.phase=COMBAT
  sound.cache.thunder={}
  sound.play=()=>{}
  sound.thunderDuck={gain:{
    cancelScheduledValues:t=>music.push(t),
    setTargetAtTime:(v,t,tau)=>music.push([v,t,tau])
  }}
  for(const flash of [1,.88,.42,0])sound.mix({phase:COMBAT,flash,actorsAt:0,boltsAt:0})
  assert.deepEqual(music,[3,[.48,3,.018],[1,3.62,.54]])
})
