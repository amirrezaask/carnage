import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {extname} from 'node:path'
const mode=process.argv.includes('--review')?'review':'site'
const root=fileURLToPath(new URL('../dist/'+mode+'/',import.meta.url))
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.glb':'model/gltf-binary','.png':'image/png','.wav':'audio/wav','.mp3':'audio/mpeg','.wasm':'application/wasm','.md':'text/plain; charset=utf-8'}
const port=Number(process.env.PORT||4173)
const server=createServer(async(req,res)=>{
  const raw=req.url.split('?')[0]
  const p=raw==='/'?'/index.html':raw
  if(!/^\/(?:audio\/|art\/)?[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(p)||!types[extname(p)]){res.writeHead(404).end();return}
  try{
    const file=mode==='site'&&p==='/Carnage.html'?root+'../Carnage.html':root+p.slice(1)
    const data=await readFile(file)
    res.writeHead(200,{'Content-Type':types[extname(p)],'Cache-Control':'no-store','Content-Length':data.length})
    res.end(data)
  }catch{res.writeHead(404).end()}
})
server.listen(port,'127.0.0.1',()=>console.log('Serving '+mode+' at http://127.0.0.1:'+port+'/'))
