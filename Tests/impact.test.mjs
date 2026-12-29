import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Cast} from '../web/actors.js'
import {Gore} from '../web/gore.js'
import {remains} from '../web/remains.js'
import {SPECIES} from '../web/runtime.js'

function scene(){
  const marks=[]
  const ground={city:{span:288},clear(){marks.length=0},add(...args){marks.push(args)},mark(){}}
  const batch=()=>({add(matrix){assert.ok(matrix.elements.every(Number.isFinite))}})
  const pieces=[]
  const layer={
    kit:remains(key=>({add(matrix,color){
      assert.ok(matrix.elements.every(Number.isFinite)&&color.isColor)
      pieces.push(key)
    }}),64),
    save(n){this.total+=n},
    clear(){this.total=pieces.length=0}
  }
  const gore=new Gore(batch,ground,layer,null)
  return {marks,gore,pieces}
}

test('airborne drops land once and stay in the street off camera',()=>{
  const {marks,gore}=scene()
  gore.impact(2,1,1,0,0,0,false)
  assert.equal(gore.husks.length,0)
  assert.ok(gore.hits[0].drops.length>=20)
  gore.draw(1.05,()=>true)
  assert.equal(marks.length,1)
  gore.draw(2.2,()=>false)
  assert.ok(marks.some(([x])=>x>2.6))
  const n=marks.length
  assert.equal(gore.hits.length,0)
  gore.draw(3600,()=>true)
  assert.equal(marks.length,n)
  gore.reset()
  assert.equal(marks.length,0)
})

test('old bodies, severed pieces, armor and footprints survive a long run off camera',()=>{
  const {marks,gore,pieces}=scene()
  const count=4096
  gore.armor(0,0,-1,0,1,3)
  for(let i=0;i<count;i++){
    const species=i%SPECIES.length
    gore.impact(i===0?0:10+i%6,1,i,0,i===0?4:i%5,species,true)
    if(i%32===31)gore.draw(i+2,()=>false)
  }
  gore.draw(6200,()=>true)
  assert.equal(gore.visible+gore.layer.total,count+2)
  assert.ok(gore.visible<192)
  assert.equal(gore.hits.length,0)
  assert.ok(marks.some(m=>m[5])&&marks.some(m=>!m[5]))
  assert.ok(pieces.includes('Plate')&&pieces.includes('Mask'))
  for(const name of SPECIES){
    assert.ok(pieces.includes(name+'Fallen'))
    for(let i=0;i<3;i++)assert.ok(pieces.includes(name+'_Part'+i))
  }
  const n=pieces.length
  gore.draw(16000,()=>true)
  assert.equal(pieces.length,n)
  const prints=[]
  gore.ground.mark=(...args)=>prints.push(args)
  gore.footsteps({moving:true,x:0,y:0,gait:0})
  gore.footsteps({moving:true,x:0,y:1,gait:.5})
  assert.equal(prints.length,1)
  gore.reset()
  assert.equal(gore.husks.length+gore.layer.total,0)
  assert.equal(marks.length,0)
  assert.ok(gore.tracks.every(v=>v===0))
})

test('sliding pieces and broken armor stay visible when the impact leaves the view',()=>{
  const {gore}=scene()
  gore.armor(0,0,0,0,1,3)
  gore.impact(0,0,0,0,4,0,true,false,5)
  for(const b of gore.husks){
    for(const p of b.parts??[b]){
      const travel=b.parts?1.36:1.23
      assert.ok(b.padding>=travel*Math.max(Math.abs(p.dx+p.dy),Math.abs(p.dx-p.dy)))
    }
  }
  gore.draw(2,(x,y,pad=0)=>pad>0)
  assert.equal(gore.visible,3)
})

test('rockets split all species and walking through blood leaves a short trail',()=>{
  const {gore}=scene()
  const prints=[]
  gore.ground.mark=(...args)=>prints.push(args)
  for(let k=0;k<SPECIES.length;k++){
    gore.impact(k*2,0,1,0,4,k,true,false,5)
    assert.equal(gore.husks[k].parts.filter(p=>!p.organ).length,3)
    assert.ok(gore.husks[k].parts.every(p=>Number.isFinite(p.height)))
  }
  gore.draw(1.14,()=>true)
  gore.draw(2.5,()=>true)
  assert.ok(gore.husks.every(h=>h.parts.every(p=>p.settled)))
  for(let i=0;i<15;i++)gore.footsteps({moving:true,x:0,y:i-1,gait:(i%2)*.5})
  assert.equal(prints.length,8)
  gore.reset()
  assert.equal(gore.boots,0)
})

test('bloody footprints use the same quarter-metre cells across city seams',()=>{
  const {gore}=scene()
  const prints=[]
  gore.ground.mark=(...args)=>prints.push(args)
  gore.impact(-.1,288.3,1,0,4,2,true)
  gore.footsteps({moving:true,x:287.2,y:.4,gait:0})
  gore.footsteps({moving:true,x:288.1,y:.3,gait:.5})
  assert.equal(prints.length,1)
  assert.equal(prints[0][6],true)
  assert.equal(gore.tracks[gore.cell(0,0)],2)
  assert.equal(gore.tracks[gore.cell(4*96,0)],0)
})

test('live tracers, gunship, shockwave, footprints and pieces cross both edges together',()=>{
  const atEdge=()=>({x:287,y:-289,dx:2,dy:4})
  const cast={localX:279,localY:-276,street:{stains:{city:{size:24,span:288}}},
    support:{wave:atEdge(),flight:atEdge()},gore:{hits:[atEdge()],husks:[atEdge()],lastStep:atEdge()},
    traces:[atEdge()],hot:[atEdge()],cases:[atEdge()],chips:[atEdge()],howls:[atEdge()],webs:[atEdge()],burst:atEdge()}
  Cast.prototype.follow.call(cast,{x:1,y:-1})
  for(const p of [cast.support.wave,cast.support.flight,cast.gore.hits[0],cast.gore.husks[0],cast.gore.lastStep,
    cast.traces[0],cast.hot[0],cast.cases[0],cast.chips[0],cast.howls[0],cast.webs[0],cast.burst]){
    assert.deepEqual(p,{x:-1,y:-1,dx:2,dy:4})
  }
  Cast.prototype.follow.call(cast,{x:277,y:0})
  assert.equal(cast.gore.husks[0].x,287)
})
