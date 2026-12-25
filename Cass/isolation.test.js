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

test('Reenvio mantém a sessão, rejeita aviso antigo e confirma autorização no servidor',async()=>{
  const src=fs.readFileSync(__dirname+'/index.js','utf8')
  const ctx={Buffer,require,structuredClone,process:{env:{TOKEN:'test',GUILD_ID:'123456789012345678',MASTER_ID:'123456789012345679'}},console,setInterval:()=>({unref(){}})}
  vm.runInNewContext(src.slice(0,src.indexOf('for(const signal'))+`
    globalThis.init=(s,w)=>{session=s;current=w;consent=w.store}
    globalThis.execute=command
    globalThis.click=bot.listeners(Events.InteractionCreate)[0]
    attach=(s,m)=>s.players.set(m.id,{})
  `,ctx)
  const uid='123456789012345679',guildId='123456789012345678'
  let sent,stored,reply,deferred=false
  const worker={campaign:'a',store:{data:{},has:()=>!!stored,set:()=>{}},call:async(op,x)=>{
    assert.equal(op,'consent');assert(deferred);stored=x[guildId][uid]
  }}
  const fresh={id:'22',url:'https://discord.com/channels/1/2/22',edit:async()=>{}}
  const channel={members:new Map([[uid,{id:uid,user:{bot:false}}]]),guild:{voiceStates:{cache:{filter:()=>new Map()}}},send:async m=>{sent=m;return fresh}}
  const s={channel,id:'test',active:true,players:new Map(),msg:{id:'11',edit:async()=>{}}}
  ctx.init(s,worker)
  const x={campanha:'a',action:'start',resend:'11'}
  assert.equal((await ctx.execute(worker,x)).noticeUrl,fresh.url)
  assert.equal(sent.components[0].components.length,2)
  assert.equal(s.players.size,0)
  await assert.rejects(ctx.execute(worker,x))
  const i={guildId,user:{id:uid},isChatInputCommand:()=>false,isButton:()=>true,customId:'vozsimtest',message:fresh,deferReply:async()=>{i.deferred=deferred=true},editReply:async m=>{reply=m.content}}
  await ctx.click(i)
  assert(stored&&s.players.has(uid));assert.match(reply,/salva/)
})

test('Mestre habilita apenas a própria voz pelo painel e registra trecho autorizado',async()=>{
  const src=fs.readFileSync(__dirname+'/index.js','utf8')
  const ctx={Buffer,require,structuredClone,performance,process:{env:{TOKEN:'test',GUILD_ID:'123456789012345678',MASTER_ID:'123456789012345679'}},console,setInterval:()=>({unref(){}})}
  vm.runInNewContext(src.slice(0,src.indexOf('for(const signal'))+`
    globalThis.init=(s,w)=>{session=s;current=w;consent=w.store}
    globalThis.execute=command
    attach=(s,m)=>{
      const ring=new Window30()
      ring.push(Buffer.alloc(640,5),performance.now())
      s.players.set(m.id,{name:m.displayName,ring,last:performance.now()})
    }
  `,ctx)
  const master='123456789012345679',other='123456789012345680',guild='123456789012345678'
  const allowed=new Set(),saved=[]
  const worker={campaign:'a',store:{data:{},has:id=>allowed.has(id),set:(id,on)=>on?allowed.add(id):allowed.delete(id)},call:async(op,x)=>{
    if(op==='consent'){assert(x[guild][master]);assert(!x[guild][other])}
    else if(op==='save')saved.push(x)
    else throw Error('operação inesperada')
  }}
  const members=new Map([master,other].map(id=>[id,{id,user:{bot:false},displayName:id}]))
  const channel={members,guild:{voiceStates:{cache:{filter:()=>new Map()}}}}
  const s={active:true,channel,players:new Map(),msg:{id:'11',edit:async()=>{}}}
  ctx.init(s,worker)
  await assert.rejects(ctx.execute({...worker,campaign:'b'},{campanha:'b',action:'start',selfVoice:true,noticeId:'11'}))
  await assert.rejects(ctx.execute(worker,{campanha:'a',action:'start',selfVoice:true,noticeId:'old'}))
  await ctx.execute(worker,{campanha:'a',action:'start',selfVoice:true,noticeId:'11',usuario:other})
  assert(allowed.has(master)&&!allowed.has(other))
  assert(s.players.has(master)&&!s.players.has(other))
  const event={campanha:'a',eventId:'00000000-0000-4000-8000-000000000000',personagemId:'ficha',personagem:'Ficha',classe:'Acolhedor',delta:1}
  await assert.rejects(ctx.execute(worker,{...event,action:'prepare',usuario:other}))
  await ctx.execute(worker,{...event,action:'prepare',usuario:master})
  await ctx.execute(worker,{...event,action:'commit',usuario:master})
  assert.equal(saved.length,1)
  assert.equal(saved[0].meta.personagemId,'ficha')
  assert.equal(saved[0].meta.usuario,master)
  assert.equal(saved[0].meta.busy,true)
  assert.equal(Buffer.from(saved[0].wav,'base64').subarray(0,4).toString(),'RIFF')
})
