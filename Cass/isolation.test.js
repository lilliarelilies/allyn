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
    globalThis.init=(a,b,channel,c)=>{
      workers.push(a,b,c)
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
  const c=worker('c','extra')
  ctx.init(a,b,channel,c)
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
  assert(a.store.has(third)&&b.store.has(third)&&!c.store.has(third))
  await choose(third,'ambas','revogar')
  assert(!a.store.has(third)&&!b.store.has(third)&&!c.store.has(third))
  await choose(third,'todas','autorizar')
  assert(a.store.has(third)&&b.store.has(third)&&c.store.has(third))
  assert(!c.store.has(master)&&!c.store.has(other))
  await choose(third,'todas','revogar')
  assert(!a.store.has(third)&&!b.store.has(third)&&!c.store.has(third))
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


const {masterChannels,resolveMasterChannel,masterRole,roleStatus}=require('./masters')
function discordFixture(){
  const cache=new Map(), role={name:'🎲 Mestre',id:'R',members:new Map()}
  const guild={id:'guild',roles:{cache:new Map([[role.id,role]])},
    voiceStates:{cache,fetch:async()=>{throw Object.assign(Error('ausente'),{status:404})}},
    members:{fetch:async({user})=>cache.get(user).member}}
  function enter(id,channel,isMaster,bot=false){
    const member={id,displayName:'Mestre',user:{bot},roles:{cache:new Map(isMaster?[[role.id,role]]:[])}}
    if(isMaster)role.members.set(id,member)
    cache.set(id,{id,member,channel,channelId:channel.id})
    return member
  }
  return {cache,guild,role,enter}
}
test('Nome do cargo, variações e escolha por ID sem aceitar apelidos ou cargos auxiliares',()=>{
  const {role,guild}=discordFixture()
  for(const name of ['Mestre','「🎲」𝑀𝑒𝑠𝑡𝑟𝑒','Mestra','MESTRES','Mestre de RPG','Mestre da mesa','ᴍᴇꜱᴛʀᴇ','Ｍ Ｅ Ｓ Ｔ Ｒ Ｅ']){
    role.name=name
    assert.equal(masterRole(guild),role)
    assert.match(roleStatus(guild),/encontrado/)
  }
  for(const name of ['Ajudante de Mestre','Ex-Mestre','Mestre de testes','Jogador']){
    role.name=name
    assert.equal(masterRole(guild),null)
  }
  role.name='Mestre'
  guild.roles.cache.set('x',{name:'Mestre',id:'x'})
  assert.equal(masterRole(guild),null)
  assert.equal(masterRole(guild,role.id),role)
  assert.equal(masterRole(guild,'nada'),null)
  guild.roles.cache.set(guild.id,{name:'@everyone',id:guild.id})
  assert.equal(masterRole(guild,guild.id),null)
})
test('Somente o cargo Mestre em canal de voz, sem depender de uma conta fixa',async()=>{
  const {guild,enter,cache,role}=discordFixture()
  const a={id:'10',type:2},b={id:'20',type:2},stage={id:'30',type:13}
  enter('apelido',a,false);enter('bot',a,true,true);enter('palco',stage,true)
  assert.deepEqual(masterChannels(guild),[])
  await assert.rejects(resolveMasterChannel(guild),/cargo Mestre/)
  const master=enter('mestre1',b,true)
  enter('mestre2',b,true)
  assert.deepEqual(masterChannels(guild),[b])
  assert.equal(await resolveMasterChannel(guild),b)
  await assert.rejects(resolveMasterChannel(guild,a.id),/cargo Mestre/)
  enter('mestre3',a,true)
  await assert.rejects(resolveMasterChannel(guild),/chamadas diferentes/)
  assert.equal(await resolveMasterChannel(guild,b.id),b)
  assert.equal(await resolveMasterChannel(guild,a.id),a)
  guild.members.fetch=async()=>{cache.get('mestre3').member.roles.cache.clear()}
  await assert.rejects(resolveMasterChannel(guild,a.id),/cargo Mestre/)
  master.roles.cache.clear();role.name='Ajudante de Mestre'
  assert.deepEqual(masterChannels(guild),[])
  await assert.rejects(resolveMasterChannel(guild),/único cargo/)
  role.name='MESTRE'
  guild.roles.cache.set('duplicado',{name:'Mestre',id:'duplicado'})
  await assert.rejects(resolveMasterChannel(guild),/único cargo/)
})
test('Recupera presença perdida, revalida o cargo e recusa canal se a pessoa sair',async()=>{
  const {guild,cache,enter}=discordFixture()
  const channel={id:'10',type:2}
  const master=enter('mestre',channel,true),voice=cache.get(master.id)
  cache.clear()
  let lookups=0
  guild.voiceStates.fetch=async(id,opts)=>{
    assert(opts.force&&opts.cache)
    if(id!==master.id)throw Object.assign(Error('ausente'),{status:404})
    lookups++;cache.set(id,voice);return voice
  }
  assert.equal(await resolveMasterChannel(guild),channel)
  assert.equal(await resolveMasterChannel(guild),channel)
  assert.equal(lookups,1)
  guild.members.fetch=async()=>cache.clear()
  await assert.rejects(resolveMasterChannel(guild),/cargo Mestre/)
  guild.voiceStates.fetch=async()=>{throw Object.assign(Error('forbidden'),{status:403})}
  await assert.rejects(resolveMasterChannel(guild),/Não consegui consultar/)
})
