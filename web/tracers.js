import * as T from 'three'
import {pose} from './art.js'

// The long axis follows the shot in 3D. Expand across the projected tangent
// in view space, so shooting into the distance never turns the tracer edge-on.
export function streak(){
  const mat=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
    forceSinglePass:true,
    vertexShader:`
      varying vec2 uv0;
      varying float strength;
      void main(){
        vec4 center=modelViewMatrix*instanceMatrix[3];
        vec3 line=mat3(modelViewMatrix)*instanceMatrix[0].xyz;
        vec2 side=vec2(-line.y,line.x)/max(.001,length(line.xy));
        float w=length(instanceMatrix[1].xyz);
        strength=length(instanceMatrix[2].xyz);
        center.xyz+=line*position.x;
        center.xy+=side*position.y*w*6.4;
        gl_Position=projectionMatrix*center;
        uv0=uv;
      }`,
    fragmentShader:`
      varying vec2 uv0;
      varying float strength;
      void main(){
        float x=uv0.x;
        float cap=smoothstep(.0,.11,x)*(1.-smoothstep(.962,1.,x));
        float d=6.4*abs(uv0.y-.5)/(.66+.39*x);
        float core=(1.-smoothstep(.24,.57,d))*cap;
        float halo=exp(-d*d*.83)*cap;
        float tip=exp(-(x-.91)*(x-.91)*144.-d*d*.38)*cap;
        vec3 rgb=vec3(.96,.91,.72)*core+vec3(1.,.34,.045)*halo+vec3(.94,.56,.18)*tip;
        gl_FragColor=vec4(rgb,strength*(.74+.26*x));
      }`
  })
  return new T.Mesh(new T.PlaneGeometry(1,1),mat)
}

export function tracerTransform(tr,time){
  const u=Math.min(1,(time-tr.t)/tr.life)
  const d=Math.hypot(tr.dx,tr.dy)
  if(d<.09)return null
  const a=Math.atan2(tr.dy,tr.dx)
  // Establish a connection to the barrel in the first frame, then let
  // the head race ahead while the glowing tail decays behind it.
  const start=Math.max(0,1.21*u-.21)
  const end=Math.min(1,.55+u*1.72)
  const mid=(end+start)*.5
  const drop=tr.height-.68
  const length=Math.hypot(d,drop)*(end-start)
  return pose(tr.x+tr.dx*mid,tr.y+tr.dy*mid,tr.height-drop*mid,a,
    length,tr.width,Math.max(.001,1-u*u),-Math.atan2(drop,d))
}
