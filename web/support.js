import * as T from 'three'
import {meshes,pose} from './art.js'
import {COMBAT} from './runtime.js'

const pi=Math.PI,tau=pi*2
const floor=(x,y,z,angle,w,d=w)=>pose(x,y,z,angle,w,d,1,0,-pi/2)
const plane=new T.PlaneGeometry(1,1)
const marker=new T.RingGeometry(.947,1,48)
const box=new T.BoxGeometry(1,1,1)
const warm=0xff9926,cold=0x65dafa

// The shock front is a ground-projected shell with an uneven hot edge.
// Several radial harmonics break up the leading arc as the field collapses.
function pulseFront(){
  return new T.Mesh(plane,new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{age:{value:0}},
    vertexShader:`
      varying vec2 local;
      void main(){
        local=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 local;
      uniform float age;
      void main(){
        float d=length(local);
        float theta=atan(local.y,local.x);
        float ripple=.007*sin(theta*13.+age*12.)+.006*sin(theta*49.-age*22.)+.004*sin(theta*163.);
        float front=.047+1.14*(age*(2.-age));
        float r=front-d+ripple;
        float core=exp(-92.*abs(r))+.63*exp(-196.*abs(r-.066+ripple));
        float field=exp(-abs(r)*12.)*.66+exp(-abs(r)*3.9)*.26;
        vec3 glow=core*vec3(.75,1.,1.)+field*vec3(.14,.66,1.);
        gl_FragColor=vec4(glow,(1.-smoothstep(.48,1.,age))*(1.-smoothstep(.81,1.,d)));
      }`
  }))
}

export class SupportFx{
  constructor(scene,art,street,rules,batch){
    this.rules=rules;this.street=street
    const light=(geo,color,n,opacity,map=null)=>{
      const mat=new T.MeshBasicMaterial({
        color,transparent:true,opacity,depthWrite:false,map,blending:T.AdditiveBlending
      })
      const b=batch(new T.Mesh(geo,mat),n)
      for(const m of b.parts)m.renderOrder=10
      return b
    }
    this.vector=light(box,warm,72,.83)
    this.target=light(marker,warm,12,.87)
    this.fire=light(plane,0xff6821,60,.85,street.glow)
    this.core=light(plane,0xffcf61,40,.92,street.glow)
    this.engine=light(plane,cold,10,1,street.glow)
    this.shock=light(plane,cold,4,.9,street.glow)
    this.stun=light(box,0x88eaff,960,.92)
    this.trail=light(box,0xffe6ae,16,.91)
    this.front=batch(pulseFront(),1)
    this.front.parts[0].renderOrder=10
    this.ship=art.Gunship.clone()
    this.ship.matrixAutoUpdate=false
    for(const mesh of meshes(this.ship)){
      // Above the fog layer. Keep depth writes so the cabin occludes the wings.
      const m=mesh.material
      m.transparent=true;m.opacity=1;m.depthWrite=true
      m.emissive.setHex(0x151c20)
      m.color.multiplyScalar(1.63);m.roughness=.58
      mesh.renderOrder=12
    }
    this.ship.visible=false
    scene.add(this.ship)
    this.reset()
  }

  reset(){
    this.flight=null;this.wave=null;this.ship.visible=false;this.street.pulse.z=0
  }

  call(s,audio,x,y,dx,dy){
    this.flight={x,y,dx,dy,a:Math.atan2(dy,dx),t:s.time-(this.rules.air-s.air)}
    audio.play('flight',1.54,1.05,false,(dx-dy)*Math.SQRT1_2)
  }

  repel(s,audio,x,y){
    this.wave={x,y,t:s.time-(this.rules.shock-s.shock)}
    audio.play('shock',1.25)
  }

  stunned(x,y,h,t,id){
    for(let i=0;i<3;i++){
      const a=i*tau/3+id*.53+t*6
      this.stun.add(pose(x+.32*Math.cos(a),y+.32*Math.sin(a),h+.21+.09*Math.sin(t*23+id+i),a,.16,.031,.034,.47))
    }
  }

  draw(s){
    this.ship.visible=false
    this.street.pulse.z=0
    if(s.phase!==COMBAT){this.reset();return}
    if(this.wave){
      const {x,y,t}=this.wave
      const u=Math.max(0,(s.time-t)/.62)
      if(u>=1)this.wave=null
      else{
        const radius=this.rules.radius
        this.street.pulse.set(x,y,Math.min(1,(1-u)*1.62))
        this.front.parts[0].material.uniforms.age.value=u
        this.front.add(floor(x,y,.072,.15,radius*2.35))
        this.shock.add(floor(x,y,.24,0,9*(1-u)))
        const advance=Math.min(1,u*(2-u)*1.28)
        for(let i=0;i<78;i++){
          const a=i*2.39996
          const r=advance*radius*(.68+i%19*.021)
          const z=.089+(i%11)*.097*Math.sin(u*pi)
          this.stun.add(pose(x+Math.cos(a)*r,y+Math.sin(a)*r,z,a,(1-u)*(.32+i%8*.065),.018,.029,.21-.34*u))
        }
        // Keep the pulse in the street even if the player moves through it.
        const lamp=this.street.flash
        const power=147*(1-u)**3
        if(power>lamp.intensity){
          lamp.position.set(x,1.98,-y);lamp.color.setHex(cold);lamp.intensity=power
        }
      }
    }
    if(!this.flight)return
    const {x,y,dx,dy,a,t}=this.flight
    const dt=s.time-t
    const {delay,interval,spacing,salvo}=this.rules
    if(dt>delay+salvo*interval+.72){this.flight=null;return}
    for(let i=0;i<salvo;i++){
      const end=delay+i*interval
      const remaining=end-dt
      const dist=spacing*(i+1)
      const tx=x+dx*dist,ty=y+dy*dist
      if(remaining>0){
        this.target.add(floor(tx,ty,.076,a,.51+Math.min(.33,remaining*.28)))
        for(const side of [-1,1]){
          const ax=tx-side*dy*.96,ay=ty+side*dx*.96
          this.vector.add(pose(ax,ay,.084,a,1.21,.021,.043))
          this.vector.add(pose(tx-dx*.21-dy*side*.17,ty-dy*.21+dx*side*.17,.083,a-side*.73,.52,.021,.054))
        }
        if(remaining<.23){
          const z=remaining*21
          this.trail.add(pose(tx,ty,z+.71,a,1.75,.071,.071,pi/2))
          this.core.add(floor(tx,ty,z,a,1.1))
        }
      }else if(remaining>-.64){
        // Rust already applied the actual damage and destruction at this point.
        const u=-remaining/.64
        const size=Math.pow(1-u,.69)
        for(let j=0;j<6;j++){
          const q=j*2.4+i,r=(.36+1.71*u)*(.57+(j%3)*.33)
          const bx=tx+Math.cos(q)*r,by=ty+Math.sin(q)*r
          const h=.14+u*(2.5+j*.23)
          this.fire.add(floor(bx,by,h,q,size*3.35))
          if(u<.5)this.core.add(floor(bx,by,h+.21,q,2.4*(1-u*2)))
        }
      }
    }
    // A crossing pass above the action with twin hot exhausts. The flight
    // uses the same fixed origin and time base as the sequence of impacts.
    const d=spacing*(1+(dt-delay)/interval)
    const px=x+d*dx+dy*.5,py=y+d*dy-dx*.5,z=4.64+.09*d
    this.ship.visible=true
    this.ship.matrix.copy(pose(px,py,z,a,1,1,1,.045,.12))
    this.ship.matrixWorldNeedsUpdate=true
    for(const side of [-1,1]){
      const tx=px-2.67*dx-1.42*dy*side,ty=py-2.67*dy+1.42*dx*side
      this.engine.add(floor(tx,ty,z+.72,a,2.6,.81))
      this.core.add(floor(tx-.24*dx,ty-.24*dy,z+.69,a,1.6,.47))
      this.trail.add(pose(tx-.69*dx,ty-.69*dy,z+.68,a,1.81,.062,.047,.05))
    }
  }
}
