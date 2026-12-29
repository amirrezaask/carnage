import * as T from 'three'
import {Batch,meshes,paint,pose,rand} from './art.js'

const pi=Math.PI
const steel=0x343a3d, soot=0x232226, paintGold=0xffbc2c, ivory=0xe6e1cc
const box=new T.BoxGeometry(1,1,1)
const plane=new T.PlaneGeometry(1,1)
const pole=new T.CylinderGeometry(.5,.53,1,9)
const pavement=new T.MeshStandardMaterial({roughness:.72,metalness:.18})
const markings=()=>new T.MeshStandardMaterial({roughness:.55,metalness:.1})
const shape=(geometry,material=pavement)=>new T.Mesh(geometry,material)
const cross=[-10.4,10.4],main=[-18.5,0,18.5]

// Dimensions here are in metres. Only the wrecks are solid at street level.
// Keep the taller ruins beyond the two far curbs so the operator stays visible.
export function district(scene,art,wrecks,surface,lamp,smoke){
  const random=rand(6406)
  const between=(a,b)=>a+(b-a)*random()
  const batches=[]
  const group=(source,shadow=true)=>{
    const entries=[]
    batches.push({source,entries,shadow})
    return (args,color=0xffffff)=>entries.push([args,color])
  }
  const road=group(art.Asphalt,false)
  const gutter=group(art.Drain,false)
  const concrete=group(art.Deck,false)
  const masonry=group(art.Rubble)
  const building=group(art.Tenement,false)
  const cars=[group(art.Sedan),group(art.Wagon)]
  const hydrant=group(art.Hydrant)
  const bin=group(art.Bin)
  const lantern=group(art.Lantern)
  const signal=group(art.Signal)
  const block=group(shape(box))
  const scrap=group(shape(box),false)
  const cylinder=group(shape(pole))
  const shadow=group(shape(plane,new T.MeshBasicMaterial({map:art.glow,transparent:true,opacity:.94,depthWrite:false,color:0x030305})),false)
  const paintMat=markings()
  const stripe=group(shape(plane,paintMat),false)
  const signMat=markings()
  signMat.map=paint(512,(ctx,n)=>{
    ctx.fillStyle='white';ctx.textAlign='center'
    ctx.font='bold 174px Arial';ctx.fillText('STOP',256,422,496)
    ctx.fillRect(240,83,32,144)
    ctx.beginPath();ctx.moveTo(256,9);ctx.lineTo(346,126);ctx.lineTo(256,104);ctx.lineTo(166,126);ctx.fill()
  })
  signMat.alphaTest=.45
  const stop=group(shape(plane,signMat),false)
  const bits=group(shape(plane,new T.MeshStandardMaterial({
    roughness:.88,map:paint(128,(c,n)=>{
      c.fillStyle='#b9b2a1';c.fillRect(0,0,n,n)
      c.fillStyle='#464344';c.fillRect(9,11,110,15)
      c.fillRect(8,32,54,34)
      for(let i=0;i<2;i++)for(let y=i?32:69;y<119;y+=5)c.fillRect(8+58*i,y,46*between(.7,1.1),2)
    })
  })),false)
  const glass=group(shape(box,new T.MeshBasicMaterial({toneMapped:false})),false)
  const bulb=group(shape(new T.SphereGeometry(.5,10,6),new T.MeshBasicMaterial({toneMapped:false})),false)
  const mark=(x,y,w,d,a=0,c=ivory)=>stripe([x,y,.009,a,w,d,1,0,-pi/2],c)
  const occlude=(x,y,w,d,a=0)=>shadow([x,y,.021,a,w,d,1,0,-pi/2])
  for(const {material:m} of meshes(art.Asphalt)){
    for(const map of new Set([m.map,m.normalMap,m.roughnessMap,m.metalnessMap])){
      if(!map)continue
      map.wrapS=map.wrapT=T.RepeatWrapping
      map.repeat.set(14,14)
    }
    m.normalScale.setScalar(.78)
    surface(m,'asphalt')
  }
  for(const {material:m} of meshes(art.Deck))surface(m,'concrete')
  for(const {material:m} of meshes(art.Drain))surface(m,'drain')
  surface(paintMat,'markings')
  surface(signMat,'markings')
  road([0,0,0,0,14,1,14])
  for(const {material:m} of meshes(art.Signal)){
    // Only the active bulb should emit, even if the source texture glows.
    m.emissiveIntensity=0
  }
  // Two perpendicular sets of streets. Interrupt the divider and edge paint
  // at real junctions, with a zebra crossing and stop line on each approach.
  function avenue(y,angle,corners){
    const c=Math.cos(angle),s=Math.sin(angle)
    const at=(u,v)=>[u*c-(v+y)*s,u*s+(v+y)*c]
    const line=(u,v,w,d,col)=>mark(...at(u,v),w,d,angle,col)
    const cuts=[-42,...corners,42]
    for(let i=0;i<cuts.length-1;i++){
      const left=cuts[i]+6.96,right=cuts[i+1]-6.96
      const length=right-left
      if(length<.1)continue
      for(const side of [-1,1]){
        line(left+length/2,.132*side,length,.116,paintGold)
        line(left+length/2,4.92*side,length,.098,ivory)
        for(let x=left+.45;x<right-.3;x+=2.96)line(x,2.84*side,1.05,.094,ivory)
        if(length>6){
          const u=side>0?left+1.93:right-1.93
          stop([...at(u,2.04*side),.011,angle+side*pi/2,2.16,3.33,1,0,-pi/2],ivory)
        }
      }
    }
    for(const x of corners)for(const side of [-1,1]){
      const u=x+side*5.96
      for(let j=-7;j<=7;j++)line(u,j*.635,1.34,.32,ivory)
      line(x+6.9*side,2.44*side,.22,4.81,ivory)
      gutter([...at(x+side*7.7,side*5.38),.003,angle+pi/2,.61,.8,.39])
    }
  }
  for(const y of main)avenue(y,0,cross)
  for(const x of cross)avenue(-x,pi/2,main)
  // Cracked sidewalks and curb cuts stay low enough for the fixed camera
  // and for severed pieces, footmarks and puddles to remain on the surface.
  for(const [x,w] of [[-25.65,19.2],[0,9.5],[25.65,19.2]]){
    for(const [y,h] of [[-29.4,10.4],[-9.25,7.13],[9.25,7.13],[29.4,10.4]]){
      const nx=Math.ceil(w/2.6),ny=Math.ceil(h/2.6)
      const sx=w/nx,sy=h/ny
      for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
        const px=x-w/2+sx*(.5+i),py=y-h/2+sy*(.5+j)
        concrete([px,py,.008,0,sx/4,.7,sy/4],random()<.34?0xb7b2aa:0xc9ccd1)
      }
      for(const s of [-1,1]){
        for(let i=0;i<nx*2;i++){
          const px=x-w/2+.5*sx*(.5+i)
          scrap([px,y+s*h/2,.004,0,.49*sx,.036,.16],random()<.3?0x847159:0x616668)
        }
        for(let i=0;i<ny*2;i++){
          const py=y-h/2+.5*sy*(.5+i)
          scrap([x+s*w/2,py,.004,0,.16,.036,.49*sy],random()<.3?0x847159:0x616668)
        }
      }
      for(let i=0;i<w*h*.4;i++){
        const px=x+between(-.5,.5)*w,py=y+between(-.5,.5)*h
        const l=between(.045,.22)
        scrap([px,py,.019,random()*pi,l,.05*random()+.01,l*.75,between(-.3,.3)],random()<.25?0x704739:0x3e4144)
      }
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
  for(let i=0;i<46;i++)debris(between(-30,30),between(-30,30),17,2.25)
  for(const [i,[x,y,a]] of wrecks.entries()){
    cars[i%2]([x,y,0,a],i%3===0?0xaa9892:0xb1b5b7)
    occlude(x,y,7.1,3.75,a)
    debris(x,y,56,2.43)
    const dx=Math.cos(a),dy=Math.sin(a)
    for(const k of [-1,1]){
      const tx=x-dx*2.08+k*dy*.62,ty=y-dy*2.08-k*dx*.62
      glass([tx,ty,.637,a,.07,.1,.25],0xc92413)
    }
    const hot=i%3===0||i===2
    if(hot)lamp(x+1.24*dx,y+1.24*dy,1.02,0xff5315,20,'fire')
    if(hot||i%4===1){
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
  for(const [x,y,a,lean] of [[16.14,12.8,pi-.11,.28],[4.58,24.21,-.57,-.21],[4.55,-5.64,.32,.13],
    [-16.03,5.76,pi,-.41],[-4.64,-12.84,-pi/2,.15],[-16.05,-24.19,.4,-.14],[-4.6,12.83,-pi/2,.4]]){
    crossing(x,y,a,lean)
  }
  for(const [x,y] of [[-4,-23.9],[16.65,24.24],[23.6,12.7],[-16.23,12.63],[-24.7,-5.63],[1.87,5.6]]){
    hydrant([x,y,0,random()*pi]);occlude(x,y,1.1,1.1)
  }
  // Ruined blocks along the far edges. The camera looks along positive X/Y.
  for(let side=0;side<4;side++){
    const a=side*pi/2,c=Math.cos(a),s=Math.sin(a)
    const at=(u,v)=>[u*c-v*s,u*s+v*c]
    const far=side<2
    if(far)for(let i=-3;i<=3;i++){
      const y=i*10.56+1.8
      const k=between(1.95,2.32)
      building([...at(37.52,y),-.82,a+(i%2?pi:pi/2),k,between(1.78,2.74),2.06],i%3?0xaaaeb3:0x92807a)
      // Intermittent lit shopfronts under the gutted apartments.
      const col=i%3===1?0x75babc:i%3===0?0xe45123:0xed9b45
      const u=31.98
      block([...at(u,y),1.75,a,.48,3.5,5.05],0x292f33)
      for(let j=0;j<14;j++)scrap([...at(u-.27,y),.16+j*.181,a,.11,.08,4.84],0x46494a)
      block([...at(u-.38,y),3.12,a,.65,.56,5.18],0x191b1d)
      glass([...at(u-.73,y),3.16,a,.045,.089,4.66],col)
      lamp(...at(u-.91,y),3.09,col,13,'strip')
      if(i%2)bin([...at(30.87,y-.9),0,a+pi/2+.17])
    }
    for(let i=0;i<15;i++){
      const v=-28+4*i
      const size=between(1.11,2.42)
      masonry([...at(31.62,v),-.09,a+random()*pi,size,far?size:size*.71,size],0x97857b)
      if(i%3===0)smoke.add(...at(30.8,v),.97,6.45,3.4)
      // Split lengths of scuffed barricade and alternating caution stripes.
      const r=a+between(-.04,.04)
      block([...at(30.28,v),.24,r,.46,.56,3.85],0x55585a)
      for(let j=-1;j<2;j++)block([...at(30.28,v+j*.85),.536,r+.36,.51,.025,.32],paintGold)
      if(far&&i%3===0){
        lantern([...at(29.98,v),0,a])
        lamp(...at(29.98,v),3.67,0xff9b48,44,'lamp')
      }
      if(!far&&i%5===1)lamp(...at(30.2,v),.75,0xff621c,14,'fire')
    }
  }
  // Use one static draw per material. Reuse transforms for any multi-part GLB.
  for(const {source,entries,shadow} of batches){
    if(!entries.length)continue
    const draw=new Batch(scene,source,entries.length,shadow)
    const tint=new T.Color()
    for(const [args,color] of entries)draw.add(pose(...args),tint.set(color))
    draw.flush()
    for(const mesh of draw.parts){
      mesh.receiveShadow=true
      mesh.instanceMatrix.setUsage(T.StaticDrawUsage)
      if(!mesh.boundingSphere)mesh.computeBoundingSphere()
      mesh.frustumCulled=true
    }
  }
}
