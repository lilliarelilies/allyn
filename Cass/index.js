const {Client,GatewayIntentBits,ChannelType,Events,MessageFlags}=require('discord.js')
const {joinVoiceChannel,VoiceConnectionStatus:V,entersState}=require('@discordjs/voice')
const Opus=require('opusscript')
const {Window30,transcribe,saveEvent,updateEvent,validateEvent}=require('./core')
const fs=require('node:fs'),http=require('node:http'),{randomUUID}=require('node:crypto')
const {archiveHistory,archiveAudio}=require('./archive')
if(fs.existsSync('.env'))process.loadEnvFile('.env')
const {TOKEN,GUILD_ID,MASTER_ID}=process.env
if(!TOKEN||![GUILD_ID,MASTER_ID].every(x=>/^\d{16,22}$/.test(x)))throw Error('Configure .env conforme LEIA-ME.txt')
const bot=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildVoiceStates]})
const jobs=new Map(),prepared=new Map(),key=randomUUID(),dir='registros'
let session=null,status='Conectando ao Discord…',queue=Promise.resolve()
function people(channel){return [...channel.members.values()].filter(m=>!m.user.bot)}
function unknownCount(channel){return channel.guild.voiceStates.cache.filter(v=>v.channelId===channel.id&&!v.member).size}
function message(s){
  const all=people(s.channel)
  const active=s.active?'🟣 **Sessão ativa**':s.starting?'Conectando…':'Iniciando…'
  return {content:'**Cass · Allyn** | '+active+'\nCanal <#'+s.channel.id+'> · '+all.length+' jogadores na chamada.\nO Cass mantém até 30 s de voz dos jogadores. Ao alterar a afinidade de uma ficha, a mestre pode salvar e transcrever esse trecho no PC. Enquanto houver pessoas no canal, a sessão continua.',
    allowedMentions:{parse:[]}}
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
  const present=new Set(members.map(m=>m.id))
  const empty=members.length===0&&unknownCount(s.channel)===0
  if(empty)return stop(s,'Não há mais jogadores no canal. Cass saiu automaticamente.')
  for(const id of [...s.players.keys()])if(!present.has(id))detach(s,id)
  if(s.active)for(const m of members)if(!s.players.has(m.id))attach(s,m)
  for(const m of members){const p=s.players.get(m.id);if(p)p.name=m.displayName}
  if(s.active)status='Captura ativa · '+s.channel.name+' · '+s.players.size+'/'+members.length+' capturando'
  if(notice)editNotice(s)
}
function attach(s,member){
  const id=member.id
  if(session!==s||!s.active||s.players.has(id))return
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
    if(!s.active||session!==s||s.players.get(id)!==p)return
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
async function startFromSite(){
  if(session)return {active:!!session.active,starting:!!session.starting}
  const s=newSession()
  try{
    s.msg=await s.channel.send(message(s))
    if(session!==s){await s.msg.edit({content:'Sessão encerrada.',components:[]});return {active:false}}
  }catch(e){stop(s,'Não foi possível enviar o aviso de voz no canal.');throw Error('Permita que o Cass envie mensagens no chat do canal de voz antes de iniciar.')}
  connect(s).catch(e=>{console.error('Conexão de voz:',e.message);stop(s,'Não foi possível conectar ao canal de voz.')})
  return {active:false,starting:true}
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
  const privateReply=content=>i.reply({content,flags:MessageFlags.Ephemeral})
  let s=session
  try{
    if(i.isChatInputCommand()&&i.commandName==='cass'){
      if(i.user.id!==MASTER_ID)return await privateReply('Somente a mestre inicia a sessão.')
      if(s)return await privateReply('Já existe uma sessão. Use o painel para encerrar.')
      s=newSession()
      await i.reply(message(s))
      s.msg=await i.fetchReply()
      if(session!==s){await s.msg.edit({content:'Sessão encerrada.',components:[]});return}
      await connect(s)
      return
    }
  }catch(e){
    console.error('Sessão:',e.name,e.code,e.message)
    if(i.commandName==='cass')stop(s,'Não foi possível manter a sessão. Verifique as permissões e a voz.')
    if(!i.replied&&!i.deferred)await privateReply('Não foi possível concluir esta ação. Confira o terminal.').catch(()=>{})
  }
})
// Verificação adicional caso alguma atualização de presença não chegue.
setInterval(()=>{if(session)syncRoster(session,{notice:false})
