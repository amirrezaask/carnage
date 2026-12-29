import {lens} from './lens.js'
import {AUDIO,COMBAT,DEPLOY,EQUIP,HOME} from '../runtime.js'
import {rand} from '../art.js'
import {opening,street,rush,finale,teaser} from './shots.js'

const edits={wideStory:opening,wideStreet:street,wideRush:rush,wideEnd:finale,tallCut:teaser}
const silent={play(){},shot(){}}
const fps=30,rate=48000

// Each reel starts its own sample clock. A slow snapshot can never drop
// a simulation frame, change a camera move or move an impact out of sync.
export async function capture(ctx,trial,send,playback){
  const {sim,view,step,canvas,audio}=ctx
  const edit=edits[trial]
  if(!edit)throw Error('Unknown reel '+trial)
  const frames=edit.reduce((sum,[n])=>sum+n,0)
  const tall=trial.startsWith('tall')
  const film=lens(view,canvas)
  if(canvas.width!==(tall?1080:1920)||canvas.height!==(tall?1920:1080))throw Error('Check capture size')
  const style=document.createElement('style')
  style.textContent='body.film > :not(#world):not(.artwork){display:none!important} body *{transition:none!important}'
  document.head.append(style)
  const track=new OfflineAudioContext(2,rate*frames/fps,rate)
  let frame=0
  Object.defineProperty(audio,'now',{get:()=>frame/fps})
  audio.music=false
  audio.effects=true
  await audio.connect(track)
  if(Object.keys(audio.cache).length!==AUDIO.length)throw Error('Missing audio')
  // Rain and the score run on a continuous timeline across the hard cuts.
  audio.score.gain.cancelScheduledValues(0)
  audio.score.gain.value=0
  audio.storm.src.stop(0)
  audio.storm=null
  Math.random=rand(453)
  const {action,tick,state:s}=sim
  const zoom=z=>{view.zoom=view.target=z}
  const start=(stage=106,gun,weather=0,address=0)=>{
    view.cast.reset()
    if(stage===DEPLOY)action(HOME)
    if(!action(stage,stage===DEPLOY||stage===106?1803:address))throw Error('Cannot start scene')
    if(gun!==undefined&&!action(EQUIP,gun))throw Error('Weapon absent')
    if(weather&&!action(107,weather))throw Error('Invalid weather offset')
    tick()
    audio.flashing=false
    audio.silenceUntil.fill(0)
    audio.previousAlerts.clear()
    audio.alerts.clear()
    return s
  }
  const draw=(options,shot=null,z=26)=>{
    film.shot=shot
    zoom(z)
    view.draw({...s,...options},1/fps,silent,-1,0,0)
  }
  const live=(input,z,dt=1/fps)=>{
    film.shot=null
    zoom(z)
    step(dt,input)
    if(s.phase!==COMBAT)throw Error('Left combat at '+frame)
  }
  const api={...ctx,playFrame:playback.playFrame,tall,s,action,tick,start,draw,live}
  await send({log:'Film '+canvas.width+' × '+canvas.height+' / '+frames+' frames'})
  for(const [length,setup,hud=false]of edit){
    document.body.classList.toggle('film',!hud)
    film.shot=null
    const renderFrame=setup(api)
    for(let i=0;i<length;i++){
      renderFrame(i,i/(length-1))
      await send({shot:'frame'+String(frame++).padStart(4,'0'),format:'jpg'})
    }
    audio.windDown(false)
    await send({log:frame+' / '+s.kills+' kills / '+s.hp+' HP'})
  }
  await send({track:playback.encodeWave(await track.startRendering())})
}
