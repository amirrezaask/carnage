// Run from the repository root after capturing the review reels.
// All frame numbers are 30 fps. A beat of Turbine Yard is twelve frames.
import {execFileSync} from 'node:child_process'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'

const [cut,operation]=process.argv.slice(2)
if(!['tall','wide'].includes(cut)||!['picture','mix','export'].includes(operation))throw Error('Use wide or tall, then picture, mix or export')
const tall=cut==='tall',length=tall?576:1440
const reels=tall?[['tallCut',576]]:[['wideStory',336],['wideStreet',384],['wideRush',432],['wideEnd',288]]
const path=(...files)=>join('dist','negatives',...files)
const movie=path(cut+'.mp4'),sound=path(cut+'.wav')
const run=(...args)=>execFileSync('ffmpeg',['-hide_banner','-nostdin','-loglevel','error','-y',...args],{stdio:'inherit'})
const sec=f=>String(f/30)

function picture(){
  const files=[],channels=[]
  let total=0
  for(const [name,n]of reels){
    const sequence=new Set(readdirSync(path(name)).filter(file=>/^frame\d+\.jpg$/.test(file)))
    if(sequence.size!==n)throw Error('Expected '+n+' frames in '+name)
    for(let i=0;i<n;i++)if(!sequence.has('frame'+String(i).padStart(4,'0')+'.jpg'))throw Error('Missing frame '+i)
    files.push('-framerate','30','-threads','2','-i',path(name,'frame%04d.jpg'))
    channels.push('['+channels.length+':v]')
    total+=n
  }
  if(total!==length)throw Error('Check reel lengths')
  const filters=[
    channels.join('')+'concat=n='+channels.length+':v=1:a=0',
    'scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int',
    'format=yuv420p',
    ...(tall?[]:['fade=in:s=0:n=9']),
    'fade=out:s='+(length-13)+':n=12'
  ]
  run(...files,'-filter_complex_threads','3','-filter_complex',filters.join(','),'-an','-c:v','libx264',
    '-threads','5','-preset','slow','-crf',tall?'18.5':'16.5','-pix_fmt','yuv420p','-colorspace','bt709','-color_trc','bt709',
    '-color_primaries','bt709','-fps_mode','cfr','-r','30','-video_track_timescale','30000',movie)
}

function mix(){
  const sources=[],chains=[],channels=[]
  function cue(file,frame,duration,db,options={}){
    const {at=0,fadeIn=.007,fadeOut=.04,effects='',speed=1}=options
    const n=channels.length
    const input=file.endsWith('.wav')||file.endsWith('.mp3')?file:'Art/Audio/'+file+'.wav'
    sources.push('-ss',String(at),'-t',String(duration*speed),'-i',input)
    const fx=['aresample=48000','aformat=sample_fmts=fltp:channel_layouts=stereo']
    if(speed!==1)fx.push('asetrate='+Math.round(48000*speed),'aresample=48000')
    if(effects)fx.push(effects)
    fx.push('volume='+db+'dB','afade=in:d='+fadeIn,'afade=out:st='+Math.max(0,duration-fadeOut)+':d='+fadeOut,
      'adelay='+Math.round(frame*1600)+'S:all=1')
    chains.push('['+n+':a]'+fx.join(',')+'[s'+n+']')
    channels.push('[s'+n+']')
  }
  // Dialogue, weather, the game effects bus and the score have independent
  // gain envelopes. Preserve the dynamics of the gunship and motor spin.
  const metal=(frame,at,duration,db=-1.85,fadeOut=.026)=>cue('Art/Audio/metal.mp3',frame,duration,db,{at,fadeIn:.003,fadeOut})
  const rain=(frame,duration,db,at=0)=>cue('storm',frame,duration,db,{at,fadeIn:.16,fadeOut:.4})
  const effects=(name,frame,duration,db)=>cue(path(name,'mix.wav'),frame,duration,db,{fadeIn:.002,fadeOut:.09})
  function impact(frame,gain=0){
    cue('thump',frame,1.96,2+gain,{speed:.68,fadeOut:.32})
    cue('lock',frame,.61,-5+gain,{speed:.78})
    cue('shock',frame,2.4,-5.7+gain,{speed:.65,fadeOut:.61,effects:'lowpass=f=1700'})
  }
  function rise(frame,duration,db){
    cue('flight',frame,duration,db,{effects:'areverse,highpass=f=70',fadeIn:duration*.5,fadeOut:.012})
  }
  function radio(frame,duration,level=0){
    cue('lock',frame-3,.12,-13+level,{at:.092,fadeIn:.002,fadeOut:.024})
    cue('storm',frame-2,duration+.08,10+level,{at:4.7,effects:'highpass=f=1530,lowpass=f=5920'})
    cue('Art/Trailer/dispatch.wav',frame,duration,10+level,{effects:[
      'highpass=f=162','lowpass=f=5410','equalizer=f=1810:t=q:w=1:g=2.2',
      'acompressor=threshold=0.1:ratio=3:attack=4:release=118:makeup=1.48',
      'aecho=0.89:0.91:71|159:0.125|0.06'
    ].join(',')})
  }
  if(!tall){
    rain(0,12.4,11)
    rain(357,14,7,1.8)
    rain(760,16,6,2.1)
    rain(1142,9.94,12,5.6)
    cue('pulse',0,9.21,-10.7,{fadeIn:.19,fadeOut:.21})
    radio(14,8.48)
    cue('lock',261,.17,-11,{at:.264})
    cue('thump',132,1.5,-8.4,{speed:.66,fadeOut:.42})
    rise(229,1.58,-10)
    effects('wideStory',0,11.2,-2.8)
    cue('snarl',306,1.14,2.4,{speed:.79,fadeOut:.2})
    cue('hound',312,.84,-4.8,{speed:.73,fadeOut:.16})
    metal(336,25.6,6.4)
    metal(528,89.6,6.4,-3.1)
    metal(720,51.2,12.8,-1.47)
    metal(1104,89.6,1.6,-2.6,.26)
    effects('wideStreet',336,12.8,-4.7)
    cue('spin',657,2.12,-6.5,{speed:.61,fadeIn:.21,fadeOut:.08})
    rise(687,1.1,-9)
    effects('wideRush',720,14.4,-5.7)
    cue('hound',792,.86,-4.2,{speed:.73})
    cue('shade',884,1.25,1.1,{speed:1.04})
    cue('lock',1011,.62,-2.7,{speed:.79})
    cue('thump',1104,1.63,.8,{speed:.61,fadeOut:.41})
    effects('wideEnd',1152,9.6,-1.7)
    cue('pulse',1152,4.81,-12.8,{at:6.4,fadeOut:.42})
    rise(1251,1.5,-7)
    impact(1296)
    metal(1296,89.6,3.2,-2.5,.4)
    radio(1382,1.52,-3)
  }else{
    rain(0,19.2,8)
    effects('tallCut',0,19.2,-4.65)
    metal(0,89.6,3.2,-1.65)
    metal(96,51.2,12.8,-1.65)
    cue('spin',46,1.09,-5.2,{speed:.77,fadeIn:.085,fadeOut:.14})
    cue('snarl',72,.9,1.6,{speed:.76})
    cue('weaver',170,.71,2.8,{speed:.78})
    cue('hound',177,1,-2.1,{speed:.78})
    cue('snarl',336,.95,1.8,{speed:.76})
    cue('lock',371,.68,-3.2,{speed:.74})
    rise(432,1.6,-8)
    impact(480)
    metal(480,89.6,3.2,-2.6,.49)
  }
  chains.push(channels.join('')+'amix=inputs='+channels.length+':normalize=0,highpass=f=27,'+
    'alimiter=limit=0.795:attack=4:release=90:level=false:latency=true,apad,atrim=end_sample='+length*1600+
    ',afade=out:st='+sec(length-12)+':d=0.39[master]')
  run(...sources,'-filter_complex_threads','2','-filter_complex',chains.join(';'),'-map','[master]','-c:a','pcm_s24le',sound)
}

function finish(){
  const credits=['Art/Cast/CREDITS.md','Art/README.md'].map(f=>readFileSync(f,'utf8')).join('\n')
  const subs=tall?[]:['-i','Art/Trailer/dispatch.srt']
  const captions=tall?[]:['-map','2:s:0','-c:s','mov_text','-metadata:s:s:0','language=eng','-disposition:s:0','0']
  const name=tall?'Teaser':'Trailer'
  run('-i',movie,'-i',sound,...subs,'-map','0:v:0','-map','1:a:0',...captions,
    '-map_metadata','-1','-c:v','copy','-c:a','aac','-b:a','256k','-ar','48000',
    '-metadata','title=Carnage • Blackout | Mercer Street '+name,
    '-metadata','comment='+credits,'-movflags','+faststart','dist/Carnage-'+name+'.mp4')
}

if(operation==='picture')picture()
if(operation==='mix')mix()
if(operation==='export')finish()
