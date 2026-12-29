import * as T from 'three'
import {PITCH} from './remains.js'

const pi=Math.PI
const steel=0x323739,iron=0x1c2429,brass=0xc5934a

// Fade only the fragments between the camera and the operator. Keep the
// street-level silhouette and contact shadow so the solid is always legible.
export function cutaway(mat,eye){
  mat.onBeforeCompile=shader=>{
    shader.uniforms.streetEye=eye
    shader.vertexShader='varying vec3 facade;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      facade=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;`)
    shader.fragmentShader='varying vec3 facade;uniform vec2 streetEye;\n'+shader.fragmentShader
      .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
        vec2 delta=facade.xz*vec2(1.,-1.)-streetEye;
        float sight=length(delta+(facade.y-.78)*${Math.SQRT1_2/Math.tan(PITCH)});
        if(facade.y>.37 && sight<3.6 && dot(delta,vec2(1.))<0.){
          float fade=smoothstep(1.65,3.55,sight);
          float screen=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
          if(screen>=fade)discard;
        }`)
  }
}

export function signs(group,eye){
  const words=['MERCER   HOTEL','+   EMERGENCY','M   /   TRANSIT','GRID     09']
  const names=['RELAY   HOUSE','+   CLINIC','M   /   SUBWAY','POWER    CO.']
  return [...words,...names].map((word,i)=>{
    const canvas=document.createElement('canvas')
    canvas.width=768;canvas.height=96
    const ctx=canvas.getContext('2d')
    const tint=['#fac87c','#ef6757','#7ce2e0','#ffc75d'][i%4]
    ctx.fillStyle='#0a1013';ctx.fillRect(0,0,768,96)
    ctx.fillStyle=tint
    ctx.fillRect(0,1,768,3);ctx.fillRect(0,92,768,3)
    ctx.font='78px Impact, sans-serif';ctx.textAlign='center'
    ctx.fillText(word,384,80,713)
    ctx.fillStyle='#111418'
    for(let j=0;j<32;j++)ctx.fillRect((j*633+i*7)%768,(j*83+11)%88,1+j%14,1)
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    const mat=new T.MeshBasicMaterial({map,toneMapped:false})
    cutaway(mat,eye)
    return group(new T.Mesh(new T.PlaneGeometry(1,1),mat),16,false)
  })
}

// All four occupied lots use the same Rust footprint. The other four leave
// a walkable plaza, a parking lot, a maintenance pad or a demolition site.
export function landmark(kit,tile,x,y,random){
  const {building,wall,glass,ad,rubble,bin,tube,shadow,mark,smoke,lamp}=kit
  const {style,sites,seed}=tile
  if(!sites[4]){
    if(style===4){
      for(const side of [-1,1]){
        mark(x+side*2.88,y,5.76,.11,0,brass)
        for(let j=-2;j<=2;j++)mark(x+side*2.88,y+j*2.44,5.18,.081,.12*side)
      }
    }else if(style===5){
      for(let i=0;i<9;i++){
        const d=(i-4)*.79
        mark(x+d,y,3.78,.116,pi*.36,brass)
      }
      for(const s of [-1,1])mark(x,y+1.91*s,9.23,.113,0,brass)
    }else if(style===6){
      for(const side of [-1,1]){
        mark(x+3.26*side,y,.25,6.76,0,brass)
        mark(x,y+3.26*side,6.76,.25,0,brass)
        mark(x+1.2*side,y,.47,3.4)
      }
      mark(x,y,2.4,.48)
      smoke.add(x-2.6,y+3.8,.72,5.5,2.9)
    }else{
      for(let j=0;j<6;j++){
        const u=(random()-.5)*8,v=(random()-.5)*8
        rubble([x+u,y+v,-.03,random()*pi,.82+random()*.62,.23+random()*.26,.91],0x726053)
      }
      smoke.add(x+2.6,y+1.3,1.05,6.1,3.3)
    }
    return
  }
  const a=Math.abs(Math.cos(sites[4][2]))>.5?0:-pi*.5
  const c=Math.cos(a),s=Math.sin(a)
  const at=(u,v)=>[x+u*c-v*s,y+u*s+v*c]
  const box=(u,v,z,w,h,d,tint)=>wall([...at(u,v),z,a,w,h,d],tint)
  const strip=(u,v,z,w,h,d,tint)=>glass([...at(u,v),z,a,w,h,d],tint)
  const column=(u,v,z,w,h,color)=>tube([...at(u,v),z,a,w,h,w],color)
  const tint=[0xff932d,0xff3d1d,0x62d7e6,0xffb536][style]
  shadow(x,y,9.3,6.8,a)
  const h=style===2?2.45:style===3?2.69:3.03
  if(style<2){
    // Leave the roof and the shattered upper floor above the shopfront.
    building([x,y,-3.15,a+(seed%2)*pi,1.15,.85+random()*.23,.88],style?0x9d8b86:0x9ca5b0)
    box(0,-2.14,1.59,5.68,3.18,.45,iron)
    for(let i=0;i<17;i++)box(0,-2.39,.12+i*.146,5.46,.092,.091,i<4?0x413b35:0x484b4d)
    if(style===1){
      box(-1.85,-2.52,1.78,1.2,1.27,.13,0x671917)
      strip(-1.85,-2.6,1.78,.76,.19,.04,0xf5d5b9)
      strip(-1.85,-2.6,1.78,.19,.76,.04,0xf5d5b9)
      for(let i=0;i<6;i++)box(i*.58-.6,-2.46,2.42,.51,.096,.61,i%2?0xafa59c:0x972d22)
    }else{
      for(let i=0;i<3;i++)box(1.84-i*1.83,-2.48,1.18,.16,2.32,.16,steel)
      bin([...at(2.07,1.81),0,a+.16])
    }
  }else if(style===2){
    // A black stairwell, chipped concrete parapets and steel handrails.
    box(0,0,.052,6.3,.114,4.14,0x10151a)
    for(let i=0;i<11;i++)box(0,1.94-i*.35,.128,3.96,.07,.29,0x24292d+i*0x030303)
    for(const side of [-1,1]){
      box(side*2.52,0,.42,.71,.83,4.18,0x55595a)
      for(let j=-2;j<=2;j++)column(side*2.46,j*.86,1.12,.071,.84,steel)
      box(side*2.46,0,1.54,.1,.11,3.76,steel)
      column(side*2.46,-1.96,1.36,.174,2.69,iron)
      strip(side*2.46,-2.07,1.88,.085,.38,.09,tint)
    }
    box(0,2.04,.42,5.21,.85,.39,steel)
    smoke.add(x,y,.81,4.3,2.57)
  }else{
    // Three battered transformer drums and an exposed conduit rack.
    for(let i=0;i<3;i++){
      const u=(i-1)*1.9
      column(u,.36,1.11,1.8,2.22,0x525147)
      for(let j=0;j<5;j++)column(u,.36,.25+j*.48,1.86,.11,iron)
      column(u,.36,2.37,.64,.36,steel)
      column(u,.36,2.66,.25,.32,0xc0a179)
      column(u,-1.9,1.26,.19,2.54,iron)
    }
    box(0,-1.78,.63,5.8,1.15,.29,steel)
    for(let j=0;j<7;j++)box(j*.77-2.36,-1.94,.83,.4,.32,.053,j%2?brass:iron)
  }
  box(0,-2.33,h,5.39,.69,.68,iron)
  ad[style+((seed>>5)&1)*4]([...at(0,-2.70),h,a,5.08,.61,1])
  strip(0,-2.66,h-.34,4.82,.047,.094,tint)
  lamp(...at(0,-2.98),h-.54,tint,15,'strip')
  for(let j=0;j<3;j++){
    const u=((j+seed)%2?1:-1)*(2.6+random()*.74)
    rubble([...at(u,random()*2.2-1),-.12,random()*pi,.75+random()*.59,.78,.85],0x80766b)
  }
}
