// The same stencil and hazard marks as the title screen. Weather the
// lettering at output resolution so the pits stay fixed during the move.
import {rand} from '../art.js'

function wordmark(){
  const ink=document.createElement('canvas'),random=rand(184)
  ink.width=1800;ink.height=516
  const p=ink.getContext('2d')
  p.font='normal 480px Impact, "DIN Condensed", sans-serif'
  const metrics=p.measureText('CARNAGE')
  p.save()
  const w=metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight
  const h=metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent
  p.scale(1768/w,456/h)
  const gradient=p.createLinearGradient(0,0,96,h)
  gradient.addColorStop(0,'#fffdf4')
  gradient.addColorStop(.52,'#e9e3d3')
  gradient.addColorStop(1,'#a6a296')
  p.fillStyle=gradient
  p.fillText('CARNAGE',metrics.actualBoundingBoxLeft+13,metrics.actualBoundingBoxAscent+18)
  p.restore()
  p.globalCompositeOperation='destination-out'
  for(let i=0;i<13700;i++){
    const x=random()*ink.width,y=random()*ink.height
    const radius=.5+Math.pow(random(),6)*3.2
    p.globalAlpha=random()*.76
    p.beginPath()
    p.ellipse(x,y,radius*(.11+random()*.66),radius*(.54+random()*1.34),.6,0,2*Math.PI)
    p.fill()
  }
  for(let i=0;i<360;i++){
    const x=random()*ink.width,y=random()*ink.height
    const length=8+random()**3*95
    p.globalAlpha=.12+random()*.63
    p.beginPath()
    p.moveTo(x,y);p.lineTo(x-length*(.35+.48*random()),y+length)
    p.lineTo(x+random()*2.9,y+random());p.fill()
  }
  const pixels=p.getImageData(0,0,ink.width,ink.height)
  for(let i=0;i<pixels.data.length;i+=4){
    const value=(random()-.5)*35
    for(let k=0;k<3;k++)pixels.data[i+k]+=value
  }
  p.putImageData(pixels,0,0)
  return ink
}

export function title({start,draw,canvas,tall}){
  start()
  const layer=document.createElement('canvas'),p=layer.getContext('2d')
  const w=layer.width=canvas.width,h=layer.height=canvas.height
  layer.className='artwork'
  layer.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:90'
  document.body.append(layer)
  const logo=wordmark(),random=rand(42)
  const dust=Array.from({length:178},()=>[random(),random(),random(),random()])
  const ox=w*.5,oy=h*(tall?.48:.493)
  const dark=p.createRadialGradient(ox,oy,0,ox,oy,h*.78)
  dark.addColorStop(0,'#060a10a6');dark.addColorStop(.55,'#050a0fb6');dark.addColorStop(1,'#030508e5')
  return (i,u)=>{
    draw({time:8+i/30,ax:.99,ay:.1,slot:2,rain:.91},{
      from:[4.1-.55*u,.52+.26*u,1.31-u*.44],
      at:[4.41,1.27,4.23],fov:67-7*u,aperture:32,focus:-2.15,fog:.087,
      exposure:.78,warm:0,cold:0
    })
    p.clearRect(0,0,w,h)
    p.fillStyle=dark;p.fillRect(0,0,w,h)
    const attack=Math.exp(-.32*i)
    const width=w*(tall?.839:.678)*(1+(tall?.07:.28)*attack+.068*(1-u))
    p.save()
    p.translate(ox+attack*15*Math.sin(i*7),oy-attack*13)
    p.scale(width/1800,width/1800)
    p.shadowColor='#080a0b';p.shadowBlur=27;p.shadowOffsetY=11
    p.drawImage(logo,-900,-317)
    p.shadowBlur=0;p.shadowOffsetY=0
    p.globalAlpha=Math.min(1,Math.max(0,(i-5)/8))
    p.fillStyle='#ffae3f'
    p.font='bold 77px Menlo, monospace'
    p.textAlign='center'
    for(const [j,l]of [...'BLACKOUT'].entries())p.fillText(l,(j-3.5)*105,285)
    for(const side of [-1,1]){
      p.save();p.translate(498*side,228);p.transform(1,0,-.44,1,0,0)
      for(let j=0;j<4;j++)p.fillRect(j*41*side-12,0,24,57)
      p.restore()
    }
    p.restore()
    p.save()
    p.globalCompositeOperation='lighter'
    p.shadowColor='#fd5620';p.shadowBlur=8
    for(const [a,b,z,t]of dust){
      const age=(b+i*(.004+.005*z))%1
      const x=w*(a-.18+age*.35+.013*Math.sin(t*56+age*7))
      const y=h*(1.08-age*.99)
      p.globalAlpha=(.28+.57*t)*Math.sin(Math.PI*age)**2
      p.fillStyle=z>.65?'#ff8b38':'#bf4619'
      p.fillRect(x,y,1+z*2,1.4+z**4*5)
    }
    p.restore()
  }
}
