import * as T from 'three'

const side=4
const mod=(n,span)=>((n%span)+span)%span

// Keep a 1.44 m margin so strafing across a midpoint does not continually
// evict and replay the very same row of blocks.
export function trackBlock(coordinate,previous){
  return Math.abs(coordinate-previous)<.56?previous:Math.round(coordinate)
}

// Keep just the sixteen closest squares on the GPU. Each city address owns an
// append-only list of local brush or mesh transforms. Crossing a street only
// replaces the outgoing row of squares. A full lap doesn't even move the UVs.
export class StreetAtlas {
  constructor(renderer,city,stride,options){
    this.renderer=renderer
    this.size=city.size
    this.blocks=city.blocks
    this.span=city.size*side
    this.stride=stride
    if(city.blocks%side!==0)throw Error('The atlas must tile the entire district')
    const n=Math.min(renderer.capabilities.maxTextureSize,renderer.domElement.clientWidth<760?2048:4096)
    this.target=new T.WebGLRenderTarget(n,n,{...options,stencilBuffer:false})
    for(const t of this.target.textures)t.wrapS=t.wrapT=T.RepeatWrapping
    this.pages=Array(this.blocks**2)
    this.slots=Array.from({length:side**2},()=>({}))
    this.dirty=new Set()
    this.previousColor=new T.Color()
    this.clear()
  }
  clear(){
    this.pages.fill(null)
    for(const slot of this.slots)slot.key=-1
    this.dirty.clear()
    this.x=this.y=NaN
  }
  key(i,j){return mod(i,this.blocks)+mod(j,this.blocks)*this.blocks}
  slot(i,j){return mod(i,side)+mod(j,side)*side}
  follow(s){
    const x=trackBlock(s.x/this.size,this.x),y=trackBlock(s.y/this.size,this.y)
    if(x===this.x&&y===this.y)return false
    this.x=x;this.y=y
    for(let i=x-side/2;i<x+side/2;i++)for(let j=y-side/2;j<y+side/2;j++){
      const index=this.slot(i,j),slot=this.slots[index],key=this.key(i,j)
      if(slot.key===key)continue
      slot.key=key;slot.from=0;slot.clear=true
      this.dirty.add(index)
    }
    return true
  }
  record(x,y,radius,row){
    // Wide stamps and projected limbs can overlap as many as four squares.
    const n=this.size
    for(let i=Math.floor((x-radius)/n);i<=Math.floor((x+radius)/n);i++){
      for(let j=Math.floor((y-radius)/n);j<=Math.floor((y+radius)/n);j++){
        const key=this.key(i,j),index=this.slot(i,j)
        const page=this.pages[key]??={data:new Float32Array(64*this.stride),used:0}
        if(page.used===page.data.length){
          const buffer=new Float32Array(2*page.used)
          buffer.set(page.data)
          page.data=buffer
        }
        row[0]=x-i*n;row[1]=y-j*n
        page.data.set(row,page.used)
        page.used+=this.stride
        if(this.slots[index].key===key)this.dirty.add(index)
      }
    }
  }
  flush(draw){
    if(!this.dirty.size)return
    const r=this.renderer,t=this.target,n=t.width/side
    const target=r.getRenderTarget(),alpha=r.getClearAlpha()
    r.getClearColor(this.previousColor)
    r.setClearColor(0,0)
    t.scissorTest=true
    for(const index of this.dirty){
      const slot=this.slots[index],page=this.pages[slot.key]
      t.viewport.set((index%side)*n,Math.floor(index/side)*n,n,n)
      t.scissor.copy(t.viewport)
      r.setRenderTarget(t)
      if(slot.clear){
        r.clear(true,t.depthBuffer,false)
        slot.clear=false
      }
      if(page&&page.used>slot.from){
        draw(page.data,slot.from,page.used)
        slot.from=page.used
      }
    }
    this.dirty.clear()
    r.setRenderTarget(target)
    r.setClearColor(this.previousColor,alpha)
  }
}
