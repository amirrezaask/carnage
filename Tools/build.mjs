import {build} from 'esbuild'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile,copyFile,writeFile,stat,readdir,unlink} from 'node:fs/promises'
import {constants} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {MODELS as glbs,AUDIO} from '../web/runtime.js'

process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const review=process.argv.includes('--review')
const destination=review?'dist/review':'dist/site'
const run=(exe,...args)=>execFileSync(exe,args,{stdio:'inherit'})
const copy=(from,to)=>copyFile(from,destination+'/'+to,constants.COPYFILE_FICLONE)
const read=p=>readFile(p,'utf8')
await mkdir(destination+'/art',{recursive:true})
await mkdir(destination+'/audio',{recursive:true})
const files=glbs.map(n=>n==='Street'?'Art/Street.glb':'Intermediate/Exchange/'+n+'.glb')
const modified=async file=>(await stat(file).catch(()=>null))?.mtimeMs??0
const sources=['cast.py','pose.py','armor.py','venom.py','impacts.py','model.py','model.sh'].map(p=>'Tools/'+p)
for(const dir of ['Art/Cast','Art/Surface','Art/Oxide']){
  for(const name of await readdir(dir,{recursive:true})){
    if(/\.(glb|png|jpg|exr)$/.test(name))sources.push(dir+'/'+name)
  }
}
const latest=Math.max(...await Promise.all(sources.map(modified)))
if(Math.min(...await Promise.all(files.filter(p=>p.startsWith('Intermediate/')).map(modified)))<latest){
  run('python3','Tools/guard.py','bash','Tools/model.sh')
}
run('python3','Tools/check_art.py')
run('cargo','build','--release','--locked','--target','wasm32-unknown-unknown',...(review?['--features','review']:[]))
await copy('target/wasm32-unknown-unknown/release/carnage.wasm','carnage.wasm')
// Older builds may have baked separate gore meshes or used different cues.
// Keep retired files out of the signed app and the inline HTML export.
for(const [folder,keep] of [['art',glbs.map(n=>n+'.glb')],['audio',AUDIO]]){
  const dir=destination+'/'+folder
  for(const name of await readdir(dir)){
    if(/\.(glb|mp3|wav)$/.test(name)&&!keep.includes(name))await unlink(dir+'/'+name)
  }
}
await Promise.all(files.map((file,i)=>copy(file,'art/'+glbs[i]+'.glb')))
for(const name of AUDIO)await copy('Art/Audio/'+name,'audio/'+name)
await writeFile(destination+'/CREDITS.md',[
  await read('Art/Cast/CREDITS.md'),await read('Art/README.md'),
  '# Three.js\n',await read('node_modules/three/LICENSE')
].join('\n'))
await build({entryPoints:['web/main.js'],bundle:true,format:'iife',target:'safari17',
  define:{__REVIEW__:JSON.stringify(review)},outfile:destination+'/game.js',minify:!review,legalComments:'inline'})
await copy('web/theme.css','theme.css')
await copy('web/index.html','index.html')
await copy('mac/Carnage.iconset/icon_128x128.png','icon.png')
console.log('Built '+destination)
