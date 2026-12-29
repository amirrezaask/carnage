import {gzipSync,gunzipSync} from 'node:zlib'
import {readFile,readdir,open,rename,stat} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {strict as assert} from 'node:assert'

process.chdir(fileURLToPath(new URL('../dist/site/',import.meta.url)))
const read=path=>readFile(path,'utf8')
const escape=code=>code.replaceAll(/<\/script/gi,'<\\/script')
const markup=(await read('index.html'))
  .replace('<link rel="icon" href="icon.png">','<link rel="icon" href="data:image/png;base64,'+(await readFile('icon.png')).toString('base64')+'">')
  .replace('<link rel="stylesheet" href="theme.css">','<style>'+await read('theme.css')+'</style>')
const parts=markup.split('<script src="game.js"></script>')
assert.equal(parts.length,2)
const output=await open('../Carnage.html.part','w')
try{
  await output.writeFile(parts[0])
  const files=['carnage.wasm']
  for(const category of ['art','audio']){
    for(const name of (await readdir(category)).sort()){
      if(/\.(glb|wav|mp3)$/.test(name))files.push(category+'/'+name)
    }
  }
  for(const file of files){
    const original=await readFile(file)
    const encoded=gzipSync(original,{level:6}).toString('base64')
    assert.ok(gunzipSync(Buffer.from(encoded,'base64')).equals(original),file)
    await output.writeFile('<script type="application/octet-stream" id="asset-'+file+'">'+encoded+'</script>\n')
  }
  await output.writeFile('<script type="text/plain" id="credits">'+escape(await read('CREDITS.md'))+'</script>\n')
  await output.writeFile('<script>'+escape(await read('game.js'))+'</script>'+parts[1])
  console.log('Verified '+files.length+' packed assets')
}finally{
  await output.close()
}
await rename('../Carnage.html.part','../Carnage.html')
console.log('Built dist/Carnage.html, '+((await stat('../Carnage.html')).size/1048576).toFixed(1)+' MiB')
