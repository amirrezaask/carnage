import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Gore} from '../web/gore.js'

function scene(){
  const marks=[]
  const ground={clear(){marks.length=0},add(...args){marks.push(args)}}
  const gore=new Gore(()=>({add(matrix){
    assert.ok(matrix.elements.every(Number.isFinite))
  }}),ground,null)
  return {marks,gore}
}

test('airborne drops land once and stay in the yard off camera',()=>{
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

test('bodies outlive a whole swarm, with a fixed memory ceiling',()=>{
  const {marks,gore}=scene()
  for(let i=0;i<320;i++)gore.impact(i%8,1,i,0,i%5,i%4,true)
  gore.draw(3000,()=>true)
  assert.equal(gore.visible,320)
  assert.ok(marks.some(m=>m[5]))
  assert.ok(marks.some(m=>!m[5]))
  for(let i=320;i<1000;i++)gore.impact(i%8,1,3000,0,i%5,i%4,true)
  assert.equal(gore.husks.length,768)
  assert.equal(gore.hits.length,96)
  gore.draw(3200,()=>true)
  assert.equal(gore.visible,768)
  gore.reset()
  assert.equal(gore.husks.length,0)
  assert.equal(marks.length,0)
})
