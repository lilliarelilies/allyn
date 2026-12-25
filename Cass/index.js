const {Client,GatewayIntentBits,ChannelType,Events,MessageFlags}=require('discord.js')
const {joinVoiceChannel,VoiceConnectionStatus:V,entersState}=require('@discordjs/voice')
const Opus=require('opusscript')
const {Window30,transcribe,validateEvent}=require('./core')
const fs=require('node:fs'),{randomUUID}=require('node:crypto')
const {ConsentStore,rosterPlan}=require('./consent')
const {rpc,delay}=require('./remote')
if(fs.existsSync('.env'))process.loadEnvFile('.env')
const {TOKEN,GUILD_ID,MASTER_ID}=process.env
if(!TOKEN||![GUILD_ID,MASTER_ID].every(x=>/^\d{16,22}$/.test(x)))throw Error('Confira TOKEN, MASTER_ID e GUILD_ID')
let consent, current
const workers=[]
const bot=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildVoiceStates]})
const jobs=new Map(),prepared=new Map()
let session=null,status='Conectando ao Discord…'
function people(channel){return [...channel.members.values()].filter(m=>!m.user.bot)}
function unknownCount(channel){return channel.guild.voiceStates.cache.filter(v=>v.channelId===channel.id&&!v.member).size}
function message(s){
  const all=people(s.channel),allowed=all.filter(m=>consent.has(m.id)).length
  const active=s.active?'🟣 **Sessão ativa**':s.starting?'Conectando…':'Iniciando…'
  return {content:'**Cass · Allyn** | '+active+'\nCanal <#'+s.channel.id+'> · '+allowed+'/'+all.length+' jogadores habilitados para captura. A sessão não depende de todos autorizarem.\nO Cass mantém até 30 s de voz dos jogadores que autorizaram. Ao alterar a afinidade de uma ficha, a mestre pode salvar e transcrever esse trecho na nuvem privada da campanha (Supabase). A autorização vale para próximas sessões nesta campanha e pode ser revogada a qualquer momento em /cass-voz. Enquanto houver pessoas no canal, a sessão continua.',
    components:[{type:1,components:[{type:2,style:3,label:'Autorizar voz (uma vez)',custom_id:'vozsim'+s.id},{type:2,style:2,label:'Desativar minha voz',custom_id:'voznao'+s.id}]}],allowedMentions:{parse:[]}}
}
function editNotice(s){if(session===s)s.msg?.edit(message(s)).catch(e=>console.error('Aviso Discord:',e.message))}
function detach(s,id){
  const p=s.players.get(id)
  if(!p)return
  s.players.delete(id)
  p.stream?.destroy();p.ring.clear();p.decoder?.delete()
}
function stop(s,why){
  if(!s||session!==s)return
  session=null;s.active=false;status=why
  for(const id of [...s.players.keys()])detach(s,id)
  // Trechos que já foram separados por um clique podem concluir o registro.
  // Eles expiram automaticamente caso o site não confirme o ponto.
  if(s.conn && s.conn.state.status!==V.Destroyed)s.conn.destroy()
  s.msg?.edit({content:'Cass · '+why,components:[]}).catch(()=>{})
}
function syncRoster(s,{notice=true}={}){
  if(!s||session!==s)return
  const members=people(s.channel)
  const plan=rosterPlan(members,new Set(s.players.keys()),id=>consent.has(id),unknownCount(s.channel))
  if(plan.empty)return stop(s,'Não há mais jogadores no canal. Cass saiu automaticamente.')
  for(const id of plan.remove)detach(s,id)
  if(s.active)for(const m of plan.add)attach(s,m)
  for(const m of members){const p=s.players.get(m.id);if(p)p.name=m.displayName}
  if(s.active)status='Captura ativa · '+s.channel.name+' · '+s.players.size+'/'+members.length+' habilitados'
  if(notice)editNotice(s)
}
function attach(s,member){
  const id=member.id
  if(session!==s||!s.active||s.players.has(id)||!consent.has(id))return
  let decoder,stream
  try{
    decoder=new Opus(16000,1,Opus.Application.AUDIO)
    stream=s.conn.receiver.subscribe(id)
  }catch(e){decoder?.delete();console.error('Falha ao iniciar microfone:',e.message);return}
  const p={name:member.displayName,ring:new Window30(),decoder,stream}
  s.players.set(id,p)
  stream.on('error',e=>{
    console.error('Microfone interrompido:',e.message)
    if(session===s&&s.players.get(id)===p){detach(s,id);setTimeout(()=>syncRoster(s,{notice:false}),1000).unref()}
  }).on('data',packet=>{
    if(!s.active||session!==s||s.players.get(id)!==p||!consent.has(id))return
    try{p.ring.push(p.decoder.decode(packet),performance.now());p.last=performance.now()}
    catch(e){console.error('Pacote de voz ignorado:',e.message)}
  })
}
async function connect(s){
  s.starting=true
  syncRoster(s,{notice:false})
  if(session!==s)return
  const c=s.conn=joinVoiceChannel({guildId:GUILD_ID,channelId:s.channel.id,adapterCreator:s.channel.guild.voiceAdapterCreator,selfDeaf:false,selfMute:true,daveEncryption:true})
  const fail=()=>stop(s,'Voz interrompida. Confira a conexão e inicie a captura novamente pelo Allyn.')
  c.on('error',fail);c.on(V.Disconnected,fail);c.on(V.Destroyed,fail)
  await entersState(c,V.Ready,25000)
  if(session!==s)return
  s.active=true;s.starting=false
  syncRoster(s)
}
function newSession(){
  if(!bot.isReady())throw Error('Cass ainda está conectando ao Discord.')
  if(session)throw Error('Já existe uma sessão ativa.')
  const guild=bot.guilds.cache.get(GUILD_ID)
  const channel=guild?.voiceStates.cache.get(MASTER_ID)?.channel
  if(channel?.type!==ChannelType.GuildVoice)throw Error('Entre em um canal de voz comum no Discord.')
  if(!people(channel).some(m=>m.id===MASTER_ID))throw Error('Tente novamente depois de entrar na chamada.')
  const s=session={id:randomUUID(),channel,players:new Map(),starting:true,active:false}
  status='Conectando ao canal de voz…'
  return s
}
async function resendNotice(expected){
  const s=session
  if(!s?.active||!s.msg||s.msg.id!==expected)throw Error('Atualize o Cass para conferir a sessão atual.')
  if(Date.now()-(s.resentAt||0)<15000)throw Error('Aguarde 15 segundos antes de reenviar.')
  const old=s.msg
  let fresh
  try{fresh=await s.channel.send(message(s))}
  catch{throw Error('Não consegui reenviar no chat da chamada. Confira a permissão de enviar mensagens ou use /cass-voz.')}
  if(session!==s){
    await fresh.edit({content:'Sessão encerrada.',components:[]}).catch(()=>{})
    throw Error('Sessão encerrada.')
  }
  s.msg=fresh
  s.resentAt=Date.now()
  await old.edit({content:'Aviso atualizado. '+fresh.url,components:[]}).catch(()=>{})
  return {noticeUrl:fresh.url}
}
async function startFromSite(){
  if(session)return {active:!!session.active,starting:!!session.starting}
  const s=newSession()
  // A gravação só começa depois do aviso público de consentimento no canal.
  try{
    s.msg=await s.channel.send(message(s))
    if(session!==s){await s.msg.edit({content:'Sessão encerrada.',components:[]});return {active:false}}
  }catch(e){stop(s,'Não foi possível enviar o aviso de voz no canal.');throw Error('Permita que o Cass envie mensagens no chat do canal de voz antes de iniciar.')}
  connect(s).catch(e=>{console.error('Conexão de voz:',e.message);stop(s,'Não foi possível conectar ao canal de voz.')})
  return {active:false,starting:true}
}
async function changeConsent(id,allow,worker){
  if(!worker||worker!==current)throw Error("Sessão indisponível.")
  if(!allow)consent.set(id,false)
  if(!allow){
    for(const [eventId,j] of prepared)if(j.usuario===id)discard(eventId)
    if(session)detach(session,id)
  }
  syncRoster(session)
  const next=structuredClone(consent.data)
  next[GUILD_ID]??={}
  if(allow)next[GUILD_ID][id]=new Date().toISOString()
  else delete next[GUILD_ID][id]
  try{await worker.call('consent',next)}catch(e){stop(session,'Erro ao salvar autorização. Repita a alteração com /cass-voz.');throw e}
  if(allow)worker.store.set(id,true)
  syncRoster(session)
}
bot.on(Events.VoiceStateUpdate,(a,b)=>{
  const s=session
  if(!s||a.guild.id!==GUILD_ID||a.channelId===b.channelId)return
  if(a.id===bot.user.id){
    if(b.channelId!==s.channel.id)stop(s,'Cass saiu do canal.')
  }else if([a.channelId,b.channelId].includes(s.channel.id))syncRoster(s)
})
bot.on(Events.ShardDisconnect,()=>stop(session,'Discord desconectado.'))
bot.on(Events.InteractionCreate,async i=>{
  if(i.guildId!==GUILD_ID)return
  const privateReply=content=>i.deferred?i.editReply({content}):i.reply({content,flags:MessageFlags.Ephemeral})
  let s=session
  try{
    if(i.isChatInputCommand()&&i.commandName==='cass-voz'){
      if(!current||!session)return await privateReply('Aguarde a sessão da campanha para ajustar sua voz.')
      const allow=i.options.getString('opcao',true)==='autorizar'
      await i.deferReply({flags:MessageFlags.Ephemeral})
      if(session!==s)return await privateReply("A sessão mudou. Use o aviso atual.")
      await serializeConsent(i.user.id,allow)
      return await privateReply(allow?'Sua autorização foi salva para as próximas sessões desta campanha. Você pode revogar quando quiser.':'Sua captura foi desativada. Os demais jogadores continuam normalmente.')
    }
    if(i.isChatInputCommand()&&i.commandName==='cass'){
      return await privateReply('Somente a mestre inicia a sessão pelo site do Allyn.')
    }
    if(!i.isButton()||!/^voz(sim|nao)/.test(i.customId))return
    if(!s||!s.msg||i.message.id!==s.msg.id||!['vozsim'+s.id,'voznao'+s.id].includes(i.customId))return await privateReply('Sessão indisponível. Use /cass-voz para autorizar ou revogar.')
    const allow=i.customId==='vozsim'+s.id
    await i.deferReply({flags:MessageFlags.Ephemeral})
    if(session!==s)return await privateReply("A sessão mudou. Use o aviso atual.")
    await serializeConsent(i.user.id,allow)
    await privateReply(allow?'Autorização salva. Você não precisa repetir nas próximas sessões.':'Sua voz foi desativada. Os demais jogadores continuam normalmente.')
  }catch(e){
    console.error('Sessão:',e.name,e.code,e.message)
    if(i.commandName==='cass')stop(s,'Não foi possível manter a sessão. Verifique as permissões e a voz.')
    if(!i.replied)await privateReply('Não consegui confirmar a alteração. Confira a sessão e tente novamente com /cass-voz.').catch(()=>{})
  }
})
// Verificação adicional caso alguma atualização de presença não chegue.
setInterval(()=>{if(session)syncRoster(session,{notice:false})},3000).unref()
setInterval(()=>{
  if(session)for(const p of session.players.values())p.ring.prune(performance.now())
},200).unref()
function prepare(x){
  const event=validateEvent(x),s=session,p=s?.players.get(event.usuario)
  if(prepared.has(event.id)||jobs.has(event.id))throw Error('Evento já recebido.')
  if(!s?.active||!p||!consent.has(event.usuario)||!people(s.channel).some(m=>m.id===event.usuario))throw Error('Jogador sem captura ativa.')
  if(prepared.size>=30)throw Error('Fila de gravação cheia.')
  const wav=p.ring.clip(performance.now())
  if(!wav)throw Error('Nenhuma fala recebida nos últimos 30 segundos.')
  prepared.set(event.id,{...event,quando:new Date().toISOString(),jogador:p.name,servidor:GUILD_ID,wav,expires:Date.now()+120000})
}
function discard(id){
  const j=prepared.get(id);if(j){j.wav.fill(0);prepared.delete(id)}
}
setInterval(()=>{for(const [id,j] of prepared)if(j.expires<Date.now())discard(id)},1000).unref()
bot.once(Events.ClientReady,async()=>{
  const guild=bot.guilds.cache.get(GUILD_ID)
  if(!guild){status='Confira GUILD_ID e a instalação do bot.';return}
  status='Cass ligado. Inicie a captura pela Área do Mestre.'
  try{
    const old=(await guild.commands.fetch()).find(c=>c.name==='cass');if(old)await old.delete()
    await guild.commands.create({name:'cass-voz',description:'Gerenciar sua autorização de voz nas sessões do Allyn',options:[{type:3,name:'opcao',description:'Autorizar uma vez ou revogar',required:true,choices:[{name:'Autorizar futuras sessões',value:'autorizar'},{name:'Revogar autorização',value:'revogar'}]}]})
  }catch(e){console.error('Comandos Discord:',e.message)}
})
let chain=Promise.resolve()
function serializeConsent(id,allow){
  const worker=current
  const task=chain.then(()=>changeConsent(id,allow,worker))
  chain=task.catch(()=>{})
  return task
}
async function command(worker,x){
  const campaign=worker.campaign
  if(x.campanha!==campaign)throw Error('Campanha inválida.')
  // O painel só pode autorizar a voz da própria mestre configurada no bot.
  // Não aceita um ID de jogador fornecido pelo navegador.
  if(x.action==='start'&&typeof x.selfVoice==='boolean'){
    const s=session
    if(current!==worker||!s?.active||!s.msg||s.msg.id!==x.noticeId||!people(s.channel).some(m=>m.id===MASTER_ID))throw Error('Entre na chamada e atualize o Cass.')
    await serializeConsent(MASTER_ID,x.selfVoice)
    return {ok:true,authorized:consent.has(MASTER_ID)}
  }
  if(current!==worker){
    if(session||x.action!=='start')throw Error('Sessão indisponível nesta campanha.')
    await chain
    for(const id of prepared.keys())discard(id)
    jobs.clear()
    current=worker
    consent=worker.store
  }
  const id=x.eventId
  switch(x.action){
    case 'start':return x.resend?resendNotice(x.resend):startFromSite()
    case 'stop':stop(session,'Sessão encerrada pela mestre.');break
    case 'prepare':prepare(x);break
    case 'abort':discard(id);break
    case 'commit':{
      if(jobs.has(id))break
      const j=prepared.get(id)
      if(!j||!consent.has(j.usuario))throw Error('Trecho indisponível ou expirado.')
      const {wav,expires,...row}=j
      const meta={...row,busy:true,hasAudio:true,aviso:'Na fila de transcrição'}
      await worker.call('save',{meta,wav:wav.toString('base64')})
      discard(id)
      jobs.set(id,true)
      if(jobs.size>100)jobs.delete(jobs.keys().next().value)
      wake=true
      break
    }
    default:throw Error('Comando inválido.')
  }
  return {ok:true}
}
let wake=true
async function processAudio(){
  for(;;){
    try{
      wake=false
      for(const worker of workers){
      const item=await worker.call('pending')
      if(item){
        let texto='',aviso
        try{texto=await transcribe(Buffer.from(item.wav,'base64'));aviso=texto?'Transcrito':'Nenhuma fala reconhecida'}
        catch{aviso='Falha na transcrição · áudio preservado'}
        await worker.call('finish',{id:item.meta.id,texto,aviso})
        wake=true
      }
      }
    }catch{console.error('Fila de transcrição indisponível.')}
    for(let i=0;i<60&&!wake;i++)await delay(500)
  }
}
function rosterForPanel(own){
  const channel=session?(own?session.channel:null):bot.guilds.cache.get(GUILD_ID)?.voiceStates.cache.get(MASTER_ID)?.channel
  if(!channel)return []
  return people(channel).map(m=>{
    const p=own&&session?.active?session.players.get(m.id):null
    return {id:m.id,name:m.displayName,isMaster:m.id===MASTER_ID,authorized:!!(own&&session?.active&&consent.has(m.id)),capturing:!!p,audioRecent:!!(p&&typeof p.last==='number'&&performance.now()-p.last<30000)}
  })
}
async function run(){
  for(const key of new Set([process.env.CASS_KEY,process.env.CASS_TEST_KEY].filter(Boolean))){
    const call=(op,x)=>rpc(key,op,x)
    const init=await call('init')
    const store=new ConsentStore('/tmp/voice-'+init.campanha+'.json',GUILD_ID)
    store.data=init.consent
    workers.push({call,store,campaign:init.campanha,last:0,connected:Date.now()})
  }
  if(!workers.length)throw Error('Campanha não configurada.')
  await bot.login(TOKEN)
  processAudio()
  for(;;){
    let handled=false
    for(const worker of workers){
      const own=worker===current
      if(session&&!own&&Date.now()-worker.last<8000)continue
      try{
        const state={
          status:own?status:session?'Cass ocupado em outra campanha.':'Cass disponível.',
          ready:bot.isReady()&&bot.guilds.cache.has(GUILD_ID)&&(!session||own),
          active:own&&!!session?.active,starting:own&&!!session?.starting,
          noticeUrl:own&&session?.active?session.msg?.url:null,
          players:rosterForPanel(own)
        }
        const json=JSON.stringify(state),publish=json!==worker.previous||Date.now()-worker.last>=8000
        const request=await worker.call('poll',publish?{state}:{})
        worker.connected=Date.now()
        if(publish){worker.previous=json;worker.last=worker.connected}
        if(request){
          handled=true
          let result
          try{result=await command(worker,request.payload)}catch(e){result={error:e.message}}
          await worker.call('reply',{id:request.id,result})
        }
      }catch{
        if(worker===current&&Date.now()-worker.connected>20000)stop(session,'Sem conexão com o painel.')
        console.error('Conexão com o painel interrompida.')
      }
    }
    if(!handled)await delay(session?500:4000)
  }
}
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{stop(session,'Cass desligado.');bot.destroy();process.exit()})
run().catch(()=>{console.error('Confira as variáveis do serviço e a conexão.');process.exit(1)})
