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

test('Autorização privada antes da sessão, sem avisos repetidos, com captura independente por campanha',async()=>{
  const src=fs.readFileSync(__dirname+'/index.js','utf8')
  const ctx={Buffer,require,structuredClone,performance,process:{env:{TOKEN:'test',GUILD_ID:'123456789012345678',MASTER_ID:'123456789012345679'}},console,setInterval:()=>({unref(){}})}
  vm.runInNewContext(src.slice(0,src.indexOf('for(const signal'))+`
    globalThis.init=(a,b,channel)=>{
      workers.push(a,b)
      newSession=()=>session={id:'teste',channel,players:new Map(),starting:true,active:false}
      connect=async s=>{s.active=true;s.starting=false;syncRoster(s)}
      attach=(s,m)=>{
        const ring=new Window30()
        ring.push(Buffer.alloc(640,5),performance.now())
        s.players.set(m.id,{name:m.displayName,ring,last:performance.now()})
      }
    }
    globalThis.execute=command
    globalThis.click=bot.listeners(Events.InteractionCreate)[0]
    globalThis.sync=()=>syncRoster(session)
    globalThis.players=()=>session.players
  `,ctx)
  const master='123456789012345679',other='123456789012345680',guild='123456789012345678'
  let posts=0,edits=0
  const saves=[]
  function worker(campaign,slot){
    const store={data:{},has(id){return !!this.data[guild]?.[id]},set(id,allow){this.data[guild]??={};if(allow)this.data[guild][id]='yes';else delete this.data[guild][id]}}
    return {campaign,slot,label:campaign,store,call:async(op,x)=>{
      if(op==='consent')return {ok:true}
      if(op==='save'){saves.push(x);return {ok:true}}
      throw Error('operação inesperada')
    }}
  }
  const a=worker('a','principal'),b=worker('b','teste')
  const members=new Map([master,other].map(id=>[id,{id,user:{bot:false},displayName:id}]))
  const channel={members,guild:{voiceStates:{cache:{filter:()=>new Map()}}},send:async m=>{
    posts++;assert(!m.components?.length);return {edit:async()=>{edits++}}
  }}
  ctx.init(a,b,channel)
  async function choose(id,slot,choice){
    let reply
    const i={guildId:guild,user:{id},isChatInputCommand:()=>true,commandName:'cass-voz',options:{getString:k=>k==='campanha'?slot:choice},deferReply:async()=>{i.deferred=true},editReply:async m=>{reply=m.content}}
    await ctx.click(i);assert(i.deferred&&reply)
  }
  await choose(master,'principal','autorizar')
  await choose(other,'teste','autorizar')
  assert(a.store.has(master)&&!a.store.has(other))
  assert(!b.store.has(master)&&b.store.has(other))
  // Only the participant chooses broader scope, never implicit expansion.
  const third='123456789012345681'
  await choose(third,'ambas','autorizar')
  assert(a.store.has(third)&&b.store.has(third))
  await choose(third,'ambas','revogar')
  assert(!a.store.has(third)&&!b.store.has(third))
  assert.equal(posts,0)
  await ctx.execute(a,{campanha:'a',action:'start'})
  assert.equal(posts,1)
  assert(ctx.players().has(master)&&!ctx.players().has(other))
  ctx.sync();ctx.sync()
  assert.equal(posts,1);assert.equal(edits,0)
  await assert.rejects(ctx.execute(a,{campanha:'a',action:'start',resend:'old'}))
  await assert.rejects(ctx.execute(a,{campanha:'a',action:'start',selfVoice:true}))
  const event={campanha:'a',eventId:'00000000-0000-4000-8000-000000000000',personagemId:'ficha',personagem:'Ficha',classe:'Acolhedor',delta:1}
  await assert.rejects(ctx.execute(a,{...event,action:'prepare',usuario:other}))
  await ctx.execute(a,{...event,action:'prepare',usuario:master})
  await ctx.execute(a,{...event,action:'commit',usuario:master})
  assert.equal(saves.length,1)
  assert.equal(saves[0].meta.personagemId,'ficha')
  assert.equal(saves[0].meta.usuario,master)
  assert.equal(Buffer.from(saves[0].wav,'base64').subarray(0,4).toString(),'RIFF')
  await choose(master,'principal','revogar')
  assert(!ctx.players().has(master)&&!a.store.has(master))
  assert(b.store.has(other))
  assert.equal(posts,1)
  await ctx.execute(a,{campanha:'a',action:'stop'})
  assert.equal(edits,1)
  // Um problema no chat não impede a abertura da sessão já autorizada.
  channel.send=async()=>{throw Error('sem permissão de texto')}
  await ctx.execute(b,{campanha:'b',action:'start'})
  assert(ctx.players().has(other)&&!ctx.players().has(master))
})

test('Permissões persistidas são recuperadas no reinício, sem arquivo local',()=>{
  const {CloudVoicePermissions,rosterPlan}=require('./consent')
  const guild='123456789012345678',alice='123456789012345679',bob='123456789012345680'
  const snapshot={[guild]:{[alice]:'2026-12-25T21:00:00Z'}}
  const store=new CloudVoicePermissions(guild,snapshot)
  assert(store.has(alice)&&!store.has(bob))
  const people=[{id:alice},{id:bob}]
  const plan=rosterPlan(people,new Set(),id=>store.has(id))
  assert.deepEqual(plan.add,[people[0]])
  store.set(alice,false)
  const after=rosterPlan(people,new Set([alice]),id=>store.has(id))
  assert(!after.empty)
  assert.deepEqual(after.remove,[alice])
  assert(!store.has(alice)&&snapshot[guild][alice])
  assert(!new CloudVoicePermissions(guild,null).has(alice))
})


test('O botão encontra o canal da mestre mesmo após perder o cache de voz',async()=>{
  const src=fs.readFileSync(__dirname+'/index.js','utf8')
  const master='123456789012345679',other='123456789012345680'
  const voiceType=2
  const ctx={MASTER_ID:master,ChannelType:{GuildVoice:voiceType},console}
  vm.runInNewContext(src.slice(src.indexOf('function people('),src.indexOf('function unknownCount('))+src.slice(src.indexOf('async function resolveMasterChannel('),src.indexOf('async function newSession('))+';globalThis.resolve=resolveMasterChannel',ctx)
  const channel={type:voiceType,id:'canal',members:new Map()}
  const cache=new Map()
  const voice={channelId:channel.id,channel}
  let lookups=0,memberFetches=0
  const guild={voiceStates:{cache,fetch:async(id,options)=>{
    assert.equal(id,master);assert.equal(options.force,true);lookups++;cache.set(id,voice);return voice
  }},members:{fetch:async({user})=>{
    assert.equal(user,master);memberFetches++;channel.members.set(master,{id:master,user:{bot:false}})
  }}}
  assert.equal(await ctx.resolve(guild),channel)
  assert.equal(lookups,1);assert.equal(memberFetches,1)
  assert.equal(await ctx.resolve(guild),channel)
  assert.equal(lookups,1);assert.equal(memberFetches,1)
  // Other members are never substituted for the configured master.
  cache.clear();channel.members.clear();channel.members.set(other,{id:other,user:{bot:false}})
  guild.voiceStates.fetch=async()=>{throw Object.assign(Error('not found'),{status:404,code:10065})}
  await assert.rejects(ctx.resolve(guild),/mestre não está em uma chamada/)
  guild.voiceStates.fetch=async()=>{throw Object.assign(Error('forbidden'),{status:403,code:50001})}
  await assert.rejects(ctx.resolve(guild),/Não consegui confirmar/)
  cache.set(master,{channelId:'palco',channel:{id:'palco',type:13}})
  await assert.rejects(ctx.resolve(guild),/canal de voz comum/)
})
