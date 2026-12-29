import * as T from 'three'
import {paint,rand} from './art.js'

// Irregular rings of exposed aggregate, branching cracks and rubber streaks.
// These use the same stain shader as the street so old footprints stay on top.
function brokenRoad(){
  const random=rand(4819)
  return paint(512,c=>{
    c.translate(256,256)
    c.lineCap='round'
    for(let j=0;j<24;j++){
      const angle=Math.PI*2*random()
      let x=Math.cos(angle)*31,y=Math.sin(angle)*31
      const length=8+Math.floor(random()*15)
      for(let i=0;i<length;i++){
        c.beginPath();c.moveTo(x,y)
        const a=angle+(random()-.5)*1.61,d=random()*10+6
        x+=Math.cos(a)*d;y+=Math.sin(a)*d
        if(Math.hypot(x,y)>244)break
        c.lineTo(x,y)
        c.lineWidth=(1-i/length)*4.4+.55
        c.strokeStyle='#101317';c.stroke()
        if(random()<.37){
          c.beginPath();c.moveTo(x,y)
          c.lineTo(x+Math.cos(a+1.2)*d*1.41,y+Math.sin(a+1.2)*d*1.41)
          c.lineWidth=1.15+.93*random();c.stroke()
        }
      }
    }
    for(let ring=0;ring<4;ring++){
      c.fillStyle=['#191c1e','#56514b','#292829','#191c1f'][ring]
      c.beginPath()
      for(let i=0;i<136;i++){
        const a=i/136*2*Math.PI
        const r=(111-ring*18)*(1+.17*Math.cos(a*4)+.09*Math.sin(a*7)+random()*.22)
        c.lineTo(Math.cos(a)*r,Math.sin(a)*r*.85+ring*4)
      }
      c.closePath();c.fill()
    }
    for(let i=0;i<1550;i++){
      const a=random()*Math.PI*2,d=random()**.68*146,r=.55+random()**3*6.8
      const x=Math.cos(a)*d,y=Math.sin(a)*d*.85
      c.fillStyle='#111215';c.fillRect(x-r*.2,y+r*.3,r,r*.75)
      c.fillStyle=['#615d58','#252426','#433f39','#29282a'][i%4]
      c.fillRect(x,y,r,r*.72)
    }
  })
}

function rubber(){
  const random=rand(1445)
  return paint(512,c=>{
    c.lineWidth=2
    for(const offset of [124,385])for(let i=0;i<24;i++){
      const y=offset+i*2
      c.beginPath()
      c.moveTo(random()*77,y);c.quadraticCurveTo(195,y-12,450+random()*55,y-109)
      c.strokeStyle=i%8===0?'#37393b':'#191a1e';c.stroke()
    }
    c.globalCompositeOperation='destination-out'
    for(let i=0;i<2300;i++)c.fillRect(random()*512,random()*512,random()*9,random()*3)
  })
}

function access(){
  return paint(256,c=>{
    c.translate(128,128)
    for(const [i,r] of [126,120,105,99,91].entries()){
      c.fillStyle=['#16171a','#56534c','#181818','#757067','#3b3d3f'][i]
      c.beginPath();c.arc(0,0,r,0,2*Math.PI);c.fill()
    }
    c.clip()
    c.rotate(.58)
    for(let x=-110;x<112;x+=16)for(let y=-110;y<112;y+=12){
      c.fillStyle='#202326';c.fillRect(x,y,10,5)
      c.fillStyle='#747879';c.fillRect(x,y,9,2)
    }
    c.fillStyle='#121519';c.fillRect(-75,-7,14,14);c.fillRect(61,-7,14,14)
  })
}

export function scars(group,surface){
  const quad=new T.PlaneGeometry(1,1)
  const decal=(map,metalness,roughness)=>{
    map.anisotropy=4
    const mat=new T.MeshStandardMaterial({map,metalness,roughness,alphaTest:.32})
    surface(mat,'decal')
    const add=group(new T.Mesh(quad,mat),64,false)
    return (x,y,w,d,a,h)=>add([x,y,h,a,w,d,1,0,-Math.PI/2])
  }
  return {damage:decal(brokenRoad(),.07,.83),skid:decal(rubber(),.1,.64),cover:decal(access(),.63,.37)}
}
