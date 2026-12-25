const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
test('Uma campanha por vez, sem misturar permissões, áudio ou comandos',async()=>{
  const src=fs.readFileSync(__dirname+'/index.js','utf8')
  const ctx={Buffer,require,process:{env:{TOKEN:'test',GUILD_ID:'123456789012345678',MASTER_ID:'123456789012345679'}},console,setInterval:()=>({unref(){}})}
  vm.runInNewContext(src.slice(0,src.indexOf('for(const signal'))+`
    startFromSite=async()=>{session={};return {starting:true}}
    globalThis.execute=command
    globalThis.release=()=>{session=null}
    globalThis.permissions=()=>consent
    globalThis.add=()=>prepared.set('test',{wav:Buffer.alloc(1,5)})
    globalThis.count=()=>prepared.size
  `,ctx)
  const a={campaign:'a',store:{}},b={campaign:'b',store:{}}
  await assert.rejects(ctx.execute(a,{campanha:'b',action:'start'}))
  await ctx.execute(a,{campanha:'a',action:'start'})
  assert.equal(ctx.permissions(),a.store)
  for(const action of ['start','stop','prepare','commit','abort'])await assert.rejects(ctx.execute(b,{campanha:'b',action}))
  ctx.add()
  ctx.release()
  await ctx.execute(b,{campanha:'b',action:'start'})
  assert.equal(ctx.count(),0)
  assert.equal(ctx.permissions(),b.store)
})
