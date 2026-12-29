import * as T from 'three'
import {Batch,meshes,paint,pose,rand} from './art.js'
import {trackBlock} from './atlas.js'
import {scars} from './weathering.js'
import {cutaway,landmark,signs} from './landmarks.js'

const pi=Math.PI
const steel=0x343a3d, soot=0x232226, brass=0xd38c37, paintGold=0xffbc2c, ivory=0xe6e1cc
const box=new T.BoxGeometry(1,1,1)
const plane=new T.PlaneGeometry(1,1)
const pole=new T.CylinderGeometry(.5,.53,1,9)
const pavement=new T.MeshStandardMaterial({roughness:.72,metalness:.18})
const markings=()=>new T.MeshStandardMaterial({roughness:.55,metalness:.1})
const shape=(geometry,material=pavement)=>new T.Mesh(geometry,material)

// A single road-marking sheet gives each intersection a permanent address.
function addressPlates(group,surface,blocks){
  const geom=plane.clone(),id=new T.InstancedBufferAttribute(new Float32Array(16),1)
  geom.setAttribute('address',id)
  const mat=markings()
  mat.map=paint(2048,(ctx,n)=>{
    const step=n/blocks
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.font='78px Impact, sans-serif';ctx.fillStyle='white'
    for(let i=0;i<blocks;i++)for(let j=0;j<blocks;j++){
      const label=String.fromCharCode(65+j)+String(i+1).padStart(2,'0')
      const x=step*(i+.5),y=step*(blocks-j-.5)
      ctx.fillText(label,x,y+4,141)
      for(const s of [-1,1])ctx.fillRect(x-64,y+39*s,128,4)
    }
  })
  mat.alphaTest=.42
  surface(mat,'markings')
  const base=mat.onBeforeCompile
  mat.customProgramCacheKey=()=>'addresses'
  mat.onBeforeCompile=shader=>{
    base(shader)
    shader.vertexShader='attribute float address;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vMapUv=(vMapUv+vec2(mod(address,${blocks}.),floor(address/${blocks}.)))/${blocks}.;`)
  }
  const plate=group(shape(geom,mat),16,false)
  return (tile,x,y)=>{
    const index=plate([x,y,.013,-pi/4,2.52,2.56,1,0,-pi/2],0xe8c479)
    id.setX(index,tile.i+blocks*tile.j)
    id.needsUpdate=true
  }
}

// Refill fixed-size instance buffers when crossing the midpoint of a road.
// The outer row and its crossing lights appear beyond the lightning reveal.
export function district(scene,art,city,surface,lamp,smoke){
  let random=rand(6406)
  const between=(a,b)=>a+(b-a)*random()
  const batches=[]
  const tint=new T.Color(),eye={value:new T.Vector2()}
  const group=(source,capacity,shadow=true)=>{
    const batch=new Batch(scene,source,capacity,shadow)
    for(const mesh of batch.parts){
      mesh.setColorAt(0,tint)
      mesh.receiveShadow=true
      mesh.frustumCulled=true
    }
    batches.push(batch)
    return (args,color=0xffffff)=>{
      if(batch.count===capacity)throw Error('District capacity exceeded for '+source.name+' '+capacity)
      batch.add(pose(...args),tint.set(color))
      return batch.count-1
    }
  }
  const road=group(art.Asphalt,16,false)
  const gutter=group(art.Drain,64,false)
  const concrete=group(art.Deck,400,false)
  const rubble=group(art.Rubble,112,false)
  const building=group(art.Tenement,16,false)
  const cars=[group(art.Sedan,64),group(art.Wagon,64)]
  const hydrant=group(art.Hydrant,16)
  const bin=group(art.Bin,16)
  const lantern=group(art.Lantern,16)
  const signal=group(art.Signal,32)
  const wall=group(shape(box),640)
  const scrap=group(shape(box),6656,false)
  const cylinder=group(shape(pole),128)
  const tube=group(shape(pole),480)
  const shadow=group(shape(plane,new T.MeshBasicMaterial({map:art.glow,transparent:true,opacity:.94,depthWrite:false,color:0x030305})),160,false)
  const paintMat=markings()
  const stripe=group(shape(plane,paintMat),2304,false)
  const signMat=markings()
  signMat.map=paint(512,(ctx,n)=>{
    ctx.fillStyle='white';ctx.textAlign='center'
    ctx.font='bold 174px Arial';ctx.fillText('STOP',256,422,496)
    ctx.fillRect(240,83,32,144)
    ctx.beginPath();ctx.moveTo(256,9);ctx.lineTo(346,126);ctx.lineTo(256,104);ctx.lineTo(166,126);ctx.fill()
  })
  signMat.alphaTest=.45
  const stop=group(shape(plane,signMat),64,false)
  const bits=group(shape(plane,new T.MeshStandardMaterial({
    roughness:.88,map:paint(128,(c,n)=>{
      c.fillStyle='#b9b2a1';c.fillRect(0,0,n,n)
      c.fillStyle='#464344';c.fillRect(9,11,110,15)
      c.fillRect(8,32,54,34)
      for(let i=0;i<2;i++)for(let y=i?32:69;y<119;y+=5)c.fillRect(8+58*i,y,46*between(.7,1.1),2)
    })
  })),1320,false)
  const light=new T.MeshBasicMaterial({toneMapped:false})
  const glass=group(shape(box,light),320,false)
  const bulb=group(shape(new T.SphereGeometry(.5,10,6),light),32,false)
  cutaway(pavement,eye);cutaway(light,eye)
  for(const obj of [art.Tenement,art.Lantern,art.Bin,art.Signal]){
    for(const {material:m} of meshes(obj))cutaway(m,eye)
  }
  const ad=signs(group,eye)
  const mark=(x,y,w,d,a=0,c=ivory)=>stripe([x,y,.009,a,w,d,1,0,-pi/2],c)
  const occlude=(x,y,w,d,a=0)=>shadow([x,y,.021,a,w,d,1,0,-pi/2])
  for(const {material:m} of meshes(art.Asphalt)){
    for(const map of new Set([m.map,m.normalMap,m.roughnessMap,m.metalnessMap])){
      if(!map)continue
      map.wrapS=map.wrapT=T.RepeatWrapping
      map.repeat.set(4,4)
    }
    m.normalScale.setScalar(.78)
    surface(m,'asphalt')
  }
  for(const {material:m} of meshes(art.Deck))surface(m,'concrete')
  for(const {material:m} of meshes(art.Drain))surface(m,'drain')
  surface(paintMat,'markings')
  surface(signMat,'markings')
  for(const {material:m} of meshes(art.Signal)){
    // Only the active bulb should emit, even if the source texture glows.
    m.emissiveIntensity=0
  }
  const {damage,skid,cover}=scars(group,surface)
  const number=addressPlates(group,surface,city.blocks)
  const kit={building,wall,glass,ad,rubble,bin,tube,shadow:occlude,mark,smoke,lamp}
  // A road keeps its profile for its entire length, including the seam.
  // Mercer and the other through roads retain the worn double yellow lines.
  function avenue(x,y,angle,street,crossing){
    const main=street%4===0
    const tram=angle===0&&street%6===3
    const service=!tram&&street%4===2
    const c=Math.cos(angle),s=Math.sin(angle)
    const at=(u,v)=>[x+u*c-v*s,y+u*s+v*c]
    const line=(u,v,w,d,col)=>mark(...at(u,v),w,d,angle,col)
    for(const side of [-1,1]){
      if(main){
        line(12,.132*side,10,.116,paintGold)
        line(12,4.92*side,10,.098,ivory)
        for(let j=0;j<4;j++)line(7.5+3*j,2.84*side,1.05,.094,ivory)
      }else if(tram){
        const v=1.09*side
        scrap([...at(12,v),.003,angle,24,.023,.24],0x181b1e)
        scrap([...at(12,v),.01,angle,24,.016,.083],0x9b9ba0)
        line(12,3.54*side,9.84,.086,paintGold)
      }else if(!service){
        line(12+2.67*side,0,2.83,.148,ivory)
        line(12,4.98*side,10,.104,paintGold)
      }else if(random()<.5){
        for(let k=0;k<8;k++)mark(...at(8+k*1.1,4.36*side),1.18,.18,angle+side*.88,brass)
      }
      const u=side>0?8.89:15.11
      if(main&&random()>.17)stop([...at(u,2.04*side),.011,angle+side*pi/2,2.16,3.33,1,0,-pi/2],ivory)
      if(main||crossing%4===0||(!service&&crossing%2===0)){
        for(let j=-7;j<=7;j++){
          if(random()>(main?.06:.33))line(side*5.96,j*.635,1.34,.32,ivory)
        }
        line(6.9*side,2.44*side,.22,4.81,ivory)
      }else if(!service)line(6.89*side,2.44*side,.33,4.39,ivory)
      if(!service)gutter([...at(side*7.7,side*5.38),.003,angle+pi/2,.61,.8,.39])
    }
    const sign=random()<.5?-1:1
    if(random()<.65)cover(...at(between(8,16),sign*2.88),.89,.89,random()*pi,.0185)
    if(random()<(service?.86:.33)){
      const radius=between(2.1,5.3)
      damage(...at(between(4,17),sign*between(.32,3.5)),radius,radius*between(.69,1),random()*pi,.015)
    }
    if(!service&&random()<.37)skid(...at(12,-sign*1.87),between(6,10),3.7,angle+sign*.16,.014)
  }
  function sidewalk(x,y){
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      concrete([x+2.6*i,y+2.6*j,.008,0,.65,.7,.65],random()<.34?0xb7b2aa:0xc9ccd1)
    }
    for(const s of [-1,1])for(let i=0;i<10;i++){
      const u=(i-4.5)*1.3
      scrap([x+u,y+s*6.5,.004,0,1.27,.036,.16],random()<.3?0x847159:0x616668)
      scrap([x+s*6.5,y+u,.004,0,.16,.036,1.27],random()<.3?0x847159:0x616668)
    }
  }
  function debris(x,y,n,r){
    for(let j=0;j<n;j++){
      const dx=x+between(-r,r),dy=y+between(-r,r)
      const l=between(.033,.26)
      if(j%6===0){
        bits([dx,dy,.03,between(-pi,pi),l+.1,l+.157,1,0,-pi/2],random()<.3?0x645157:0x98989b)
      }else{
        scrap([dx,dy,.017,random()*pi,l,.022+random()*.048,l*.54,random()*.21],random()<.32?0x7d5140:0x42454a)
      }
    }
  }
  function wreck(tile,i,x,y,a){
    cars[(tile.seed+i+tile.j)%2]([x,y,0,a],i%3===0?0xaa9892:0xb1b5b7)
    occlude(x,y,7.1,3.75,a)
    debris(x,y,52,2.43)
    const dx=Math.cos(a),dy=Math.sin(a)
    for(const k of [-1,1]){
      const tx=x-dx*2.08+k*dy*.62,ty=y-dy*2.08-k*dx*.62
      glass([tx,ty,.637,a,.07,.1,.25],0xc92413)
    }
    const hot=tile.i===0&&(tile.j===0&&i===0||tile.j===city.blocks-1&&i===2)||random()<.31
    if(hot)lamp(x+1.24*dx,y+1.24*dy,1.02,0xff5315,20,'fire')
    if(hot||random()<.26){
      smoke.add(x+dx,y+dy,1.96,3.24,4.1)
      smoke.add(x+.55*dx,y+.55*dy,3.16,5.1,3.3)
    }
  }
  // Damaged signals facing traffic, with a reflective bollard and crooked pole.
  function crossing(x,y,a,lean){
    const c=Math.cos(a),s=Math.sin(a)
    const at=(u,v)=>[x+u*c-v*s,y+u*s+v*c]
    const z=3.12
    occlude(x,y,.99,.76)
    cylinder([x,y,.25,a,.24,.52,.24],soot)
    cylinder([...at(-1.5*lean,0),1.69,a,.088,3.46,.088,lean],steel)
    const dx=-3.13*lean+.187
    signal([...at(dx,0),z,a,1.24,1.24,1.24,lean],0xc7b5a2)
    const p=at(dx+.19-.31*lean,0)
    bulb([...p,z+.306,a,.097,.225,.225],0xff3010)
    lamp(...p,z+.306,0xff2409,4,'red')
    for(const h of [.37,.65])cylinder([x-.38*lean*c,y-.38*lean*s,h,a,.14,.13,.14,lean],paintGold)
  }
  function place(i,j){
    const tile=city.block(i,j)
    random=rand(tile.seed)
    const x=city.cornerX+i*city.size,y=city.cornerY+j*city.size
    const px=x+12,py=y+12
    road([px,py,0,0,4,1,4])
    avenue(x,y,0,tile.j,tile.i);avenue(x,y,pi/2,tile.i,tile.j)
    number(tile,x,y)
    sidewalk(px,py)
    if(tile.style===7)damage(px,py,11.4,10.6,random()*pi,.015)
    for(let i=0;i<8;i++)debris(x+24*random(),y+24*random(),18,2.31)
    for(let k=0;k<4;k++){
      const p=tile.sites[k]
      if(p)wreck(tile,k,x+p[0],y+p[1],p[2])
    }
    const home=tile.i===0&&tile.j===0
    if(home||random()<(tile.j%4===0?.81:.47))crossing(x+5.74,y-5.7,pi-.11,home?.28:between(-.37,.37))
    if(home||random()<(tile.i%4===0?.68:.27))crossing(x-5.82,y+5.71,-.57,home?-.21:between(-.42,.42))
    const hx=x+6.25,hy=y+5.74
    hydrant([hx,hy,0,random()*pi]);occlude(hx,hy,1.1,1.1)
    if(tile.style!==7&&random()<.78){
      const lx=px+(random()<.5?6:-6),ly=py+5.7
      lantern([lx,ly,0,random()*pi])
      lamp(lx,ly,3.67,tile.j%6===3?0x7dbfcd:tile.style===6?0xd4e5e9:0xffa356,34,'lamp')
    }
    landmark(kit,tile,px,py,random)
  }
  let cx,cy
  return {
    follow(x,y){
      eye.value.set(x,y)
      const i=trackBlock((x-city.cornerX)/city.size,cx),j=trackBlock((y-city.cornerY)/city.size,cy)
      if(cx===i&&cy===j)return false
      cx=i;cy=j
      return true
    },
    populate(){
      for(let i=cx-2;i<cx+2;i++)for(let j=cy-2;j<cy+2;j++)place(i,j)
      for(const batch of batches)batch.flush()
    }
  }
}
