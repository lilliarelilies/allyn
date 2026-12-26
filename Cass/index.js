const {Client,GatewayIntentBits,Events,MessageFlags}=require('discord.js')
const {joinVoiceChannel,VoiceConnectionStatus:V,entersState}=require('@discordjs/voice')
const Opus=require('opusscript')
const {Window30,transcribe,validateEvent}=require('./core')
const fs=require('node:fs'),{randomUUID}=require('node:crypto')
const {CloudVoicePermissions,rosterPlan}=require('./consent')
const {rpc,delay}=require('./remote')
const {DICE_COMMAND,handleDice,ensureRollChannel}=require('./dice')
const {listenForJoins,setupGuide,openGuide}=require('./allyn')
const {masterRole,hasMasterRole,masterChannels,resolveMasterChannel,roleStatus,availableRoles}=require('./masters')
if(fs.existsSync('.env'))process.loadEnvFile('.env')
const {TOKEN,GUILD_ID}=process.env
if(!TOKEN||!/^\d{16,22}$/.test(GUILD_ID))throw Error('Confira TOKEN e GUILD_ID')
let consent, current
const workers=[]
const bot=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildVoiceStates]})
const jobs=new Map(),prepared=new Map()
let session=null,status='Conectando ao Discord…'
function people(channel){return [...channel.members.values()].filter(m=>!m.user.bot)}
function unknownCount(channel){return channel.guild.voiceStates.cache.filter(v=>v.channelId===channel.id&&!v.member).size}
function message(s){
  return {content:'**Cass · Allyn** | Sessão iniciada. O bot mantém na memória até 30 s de voz de quem autorizou previamente. A mestre pode salvar e transcrever o trecho das ações na campanha privada. Para autorizar ou revogar, use /cass-voz. A sessão continua mesmo sem gravação.',allowedMentions:{parse:[]}}
}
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
function syncRoster(s){
  if(!s||session!==s)return
  const members=people(s.channel)
  const plan=rosterPlan(members,new Set(s.players.keys()),id=>consent.has(id),unknownCount(s.channel))
  if(plan.empty)return stop(s,'Não há mais jogadores no canal. Cass saiu automaticamente.')
  for(const id of plan.remove)detach(s,id)
  if(s.active)for(const m of plan.add)attach(s,m)
  for(const m of members){const p=s.players.get(m.id);if(p)p.name=m.displayName}
  if(s.active)status='Captura ativa · '+s.channel.name+' · '+s.players.size+'/'+members.length+' habilitados'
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
    if(session===s&&s.players.get(id)===p){detach(s,id);setTimeout(()=>syncRoster(s),1000).unref()}
  }).on('data',packet=>{
    if(!s.active||session!==s||s.players.get(id)!==p||!consent.has(id))return
    try{p.ring.push(p.decoder.decode(packet),performance.now());p.last=performance.now()}
    catch(e){console.error('Pacote de voz ignorado:',e.message)}
  })
}
async function connect(s){
  s.starting=true
  syncRoster(s)
  if(session!==s)return
  const c=s.conn=joinVoiceChannel({guildId:GUILD_ID,channelId:s.channel.id,adapterCreator:s.channel.guild.voiceAdapterCreator,selfDeaf:false,selfMute:true,daveEncryption:true})
  const fail=()=>stop(s,'Voz interrompida. Confira a conexão e inicie a captura novamente pelo Allyn.')
  c.on('error',fail);c.on(V.Disconnected,fail);c.on(V.Destroyed,fail)
  await entersState(c,V.Ready,25000)
  if(session!==s)return
  s.active=true;s.starting=false
  syncRoster(s)
}
async function newSession(channelId){
  if(!bot.isReady())throw Error('Cass ainda está conectando ao Discord.')
  if(session)throw Error('Já existe uma sessão ativa.')
  const guild=bot.guilds.cache.get(GUILD_ID)
  const channel=await resolveMasterChannel(guild,channelId)
  if(session)throw Error('Já existe uma sessão ativa.')
  const s=session={id:randomUUID(),channel,players:new Map(),starting:true,active:false}
  status='Conectando ao canal de voz…'
  return s
}
async function startFromSite(channelId){
  if(session)return {active:!!session.active,starting:!!session.starting}
  const s=await newSession(channelId)
  // Um único aviso informativo por sessão, sem botões ou reenvios.
  try{
    s.msg=await s.channel.send(message(s))
    if(session!==s){await s.msg.edit({content:'Sessão encerrada.',components:[]});return {active:false}}
  }catch(e){console.error('Aviso de sessão não enviado:',e.message)}
  if(session!==s)return {active:false}
  connect(s).catch(e=>{console.error('Conexão de voz:',e.message);stop(s,'Não foi possível conectar ao canal de voz.')})
  return {active:false,starting:true}
}
async function changeConsent(id,allow,worker){
  if(!worker||!workers.includes(worker))throw Error("Campanha indisponível.")
  const store=worker.store
  if(!allow){
    store.set(id,false)
    if(worker===current){
      for(const [eventId,j] of prepared)if(j.usuario===id)discard(eventId)
      if(session)detach(session,id)
      syncRoster(session)
    }
  }
  const next=structuredClone(store.data)
  next[GUILD_ID]??={}
  if(allow)next[GUILD_ID][id]=new Date().toISOString()
  else delete next[GUILD_ID][id]
  try{
    const confirmation=await worker.call('consent',next)
    if(confirmation?.ok!==true)throw Error('Alteração não confirmada pelo Supabase.')
  }catch(e){
    if(!allow&&worker===current)stop(session,'Voz desativada. Não foi possível confirmar a alteração no banco.')
    throw e
  }
  if(allow)store.set(id,true)
  if(worker===current)syncRoster(session)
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
  if(i.isChatInputCommand()&&i.commandName==='guia')return openGuide(i)
  // Dados são independentes da sessão de voz e não modificam a campanha.
  if(i.isChatInputCommand()&&i.commandName==='rolar'){
    try{await handleDice(i)}
    catch(e){
      console.error('Rolagem de dados:',e.message)
      if(!i.replied&&!i.deferred)await i.reply({content:'Não foi possível registrar a rolagem. Tente novamente.',flags:MessageFlags.Ephemeral}).catch(()=>{})
    }
    return
  }
  const privateReply=content=>i.deferred?i.editReply({content}):i.reply({content,flags:MessageFlags.Ephemeral})
  try{
    if(i.isChatInputCommand()&&i.commandName==='cass-voz'){
      const scope=i.options.getString('campanha',true)
      // A escolha antiga "ambas" nunca inclui uma terceira campanha.
      const selected=scope==='todas'?workers:workers.filter(w=>scope==='ambas'?['principal','teste'].includes(w.slot):w.slot===scope)
      if(!selected.length)return await privateReply('Campanha indisponível.')
      const choice=i.options.getString('opcao',true)
      if(!['autorizar','revogar'].includes(choice))return await privateReply('Opção inválida.')
      const allow=choice==='autorizar'
      await i.deferReply({flags:MessageFlags.Ephemeral})
      const confirmed=[],failed=[]
      for(const worker of selected){
        try{await serializeConsent(i.user.id,allow,worker);confirmed.push(worker.label)}
        catch(e){failed.push(worker.label);console.error('Configuração de voz:',e.message)}
      }
      const result=confirmed.length?(allow?'Voz autorizada em '+confirmed.join(', ')+'. O Cass mantém até 30 s de áudio e a mestre pode salvar e transcrever os trechos das ações na campanha privada. Vale para as próximas sessões. Você pode revogar quando quiser.':'Voz desativada em '+confirmed.join(', ')+'. Os registros anteriores permanecem.'):'Nenhuma alteração foi confirmada.'
      return await privateReply(result+(failed.length?' Não foi possível confirmar em '+failed.join(', ')+'.':'') )
    }
    if(i.isChatInputCommand()&&i.commandName==='cass'){
      return await privateReply('Somente a mestre inicia a sessão pelo site do Allyn.')
    }
    if(i.isButton()&&/^voz(sim|nao)/.test(i.customId))return await privateReply('Esse botão antigo foi retirado. Use /cass-voz uma única vez para ajustar sua voz na campanha.')
  }catch(e){
    console.error('Sessão:',e.name,e.code,e.message)
    if(!i.replied)await privateReply('Não consegui confirmar a alteração. Confira a sessão e tente novamente com /cass-voz.').catch(()=>{})
  }
})
// Verificação adicional caso alguma atualização de presença não chegue.
setInterval(()=>{if(session)syncRoster(session)},3000).unref()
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
  if(!masterRole(guild))await guild.roles.fetch().catch(()=>console.error('Não foi possível atualizar os cargos.'))
  try{
    const old=(await guild.commands.fetch()).find(c=>c.name==='cass');if(old)await old.delete()
    await guild.commands.create({name:'cass-voz',description:'Configurar sua própria voz uma vez, antes ou durante a campanha',options:[
      {type:3,name:'campanha',description:'Escolha sua campanha',required:true,choices:[...(workers.length>1?[{name:'Todas as campanhas atuais',value:'todas'}]:[]),...workers.map(w=>({name:w.label,value:w.slot}))]},
      {type:3,name:'opcao',description:'Permitir buffer de 30 s e trechos privados salvos pela mestre ou revogar',required:true,choices:[{name:'Autorizar futuras sessões',value:'autorizar'},{name:'Revogar autorização',value:'revogar'}]}
    ]})
    console.log('Comando de voz registrado para '+workers.length+' campanhas. '+roleStatus(guild))
    let previous=roleStatus(guild)
    for(const event of [Events.GuildRoleCreate,Events.GuildRoleDelete,Events.GuildRoleUpdate]){
      bot.on(event,role=>{
        if(role.guild.id!==guild.id)return
        const next=roleStatus(guild)
        if(next!==previous){previous=next;console.log(next)}
      })
    }
  }catch(e){console.error('Comandos Discord:',e.message)}
  try{
    await guild.commands.create(DICE_COMMAND)
    console.log('Comando /rolar registrado.')
  }catch(e){console.error('Registro dos dados:',e.message)}
  try{console.log(await ensureRollChannel(guild))}
  catch(e){console.error('Canal de dados não criado:',e.message)}
  await setupGuide(guild)
})
let chain=Promise.resolve()
function serializeConsent(id,allow,worker){
  const task=chain.then(()=>changeConsent(id,allow,worker))
  chain=task.catch(()=>{})
  return task
}
async function command(worker,x){
  const campaign=worker.campaign
  if(x.campanha!==campaign)throw Error('Campanha inválida.')
  if(x.action==='start'&&(x.resend||typeof x.selfVoice==='boolean'))throw Error('Atualize a página. Esse controle foi retirado.')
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
    case 'start':return startFromSite(x.channelId)
    case 'stop':stop(session,'Sessão encerrada pela mestre.');break
    case 'prepare':prepare(x);break
    case 'abort':discard(id);break
    case 'commit':{
      if(jobs.has(id))break
      const j=prepared.get(id)
      if(!j||!consent.has(j.usuario))throw Error('Trecho indisponível ou expirado.')
      const {wav,expires,...row}=j
      const meta={...row,busy:true,hasAudio:true,aviso:'Na fila de transcrição'}
      const saved=await worker.call('save',{meta,wav:wav.toString('base64')})
      if(saved?.ok!==true)throw Error('O Supabase não confirmou o trecho.')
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
function rosterForPanel(own,channels){
  const channel=session?(own?session.channel:null):(channels.length===1?channels[0]:null)
  if(!channel)return []
  const role=masterRole(channel.guild)
  return people(channel).map(m=>{
    const p=own&&session?.active?session.players.get(m.id):null
    return {id:m.id,name:m.displayName,isMaster:hasMasterRole(m,role),authorized:!!(own&&session?.active&&consent.has(m.id)),capturing:!!p,audioRecent:!!(p&&typeof p.last==='number'&&performance.now()-p.last<30000)}
  })
}
async function run(){
  for(const [slot,label,key] of [['principal','Allyn 1',process.env.CASS_KEY],['teste','Allyn teste 1',process.env.CASS_TEST_KEY],['extra','Teste',process.env.CASS_EXTRA_KEY]]){
    if(!key)continue
    const call=(op,x)=>rpc(key,op,x)
    const init=await call('init')
    const store=new CloudVoicePermissions(GUILD_ID,init.consent)
    if(!workers.some(w=>w.campaign===init.campanha))workers.push({call,store,slot,label,campaign:init.campanha,last:0,connected:Date.now()})
  }
  if(!workers.length)throw Error('Campanha não configurada.')
  await listenForJoins(bot,GUILD_ID,TOKEN)
  await bot.login(TOKEN)
  processAudio()
  for(;;){
    let handled=false
    for(const worker of workers){
      const own=worker===current
      if(session&&!own&&Date.now()-worker.last<8000)continue
      try{
        const guild=bot.guilds.cache.get(GUILD_ID)
        const channels=session?[]:masterChannels(guild)
        const state={
          status:!session&&guild&&!masterRole(guild)?'Confira o cargo Mestre no Discord.':own?status:session?'Cass ocupado em outra campanha.':'Cass disponível.',
          ready:bot.isReady()&&bot.guilds.cache.has(GUILD_ID)&&(!session||own),
          active:own&&!!session?.active,starting:own&&!!session?.starting,
          masterChannels:channels.map(({id,name})=>({id,name})),
          ...(!session&&guild&&worker.slot==='principal'&&!masterRole(guild)
            ?{roleOptions:availableRoles(guild).map(({id,name})=>({id,name}))}:{}),
          players:rosterForPanel(own,channels)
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

