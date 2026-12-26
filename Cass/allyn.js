'use strict'
const {join}=require('node:path')
const {
  ApplicationFlags, ChannelType, ComponentType, Events, GatewayIntentBits,
  GuildSystemChannelFlags, MessageFlags, MessageType, PermissionFlagsBits: P, Routes
}=require('discord.js')

const GUIDE_COMMAND={
  name:'guia',description:'Consultar os comandos do Cass ou reler a carta de acolhimento em particular',
  options:[{name:'pagina',type:3,description:'Escolha uma página do grimório',required:false,
    choices:[{name:'Guia de comandos',value:'guia'},{name:'Carta de acolhimento',value:'carta'}]}]
}
const GUIDE_ID=1689
const top='allyn-rosa.png',bottom='allyn-livro.png'
const signature='𝓒𝓪𝓼𝓽𝓲𝓮𝓵\n-# Allyn RPG'

function channelFor(guild,pattern){
  const found=[...guild.channels.cache.values()].filter(c=>{
    if(c.type!==ChannelType.GuildText&&c.type!==ChannelType.GuildAnnouncement)return false
    const name=c.name.normalize('NFKD').toLowerCase().replace(/[\p{M}\p{Cf}]/gu,'')
      .replace(/[^\p{L}\p{N}]+/gu,' ').trim()
    return pattern.test(name)
  })
  return found.length===1?found[0]:null
}
function slash(guild,name){
  const command=guild.commands.cache.find(c=>c.name===name)
  return command?`</${name}:${command.id}>`:'`/'+name+'`'
}
function welcomeText(userId){
  return `# 𝐀𝐬𝐲𝐥𝐮𝐦 𝐨𝐟 𝐋𝐲𝐧𝐧
*Salem, Massachusetts — 1689.*

Durante muito tempo, ensinaram-nos que sobreviver significava esconder aquilo que éramos. Que o silêncio era mais seguro que a verdade, e que pertencer exigia renunciar a uma parte de nós mesmos.

**Foi dessa injustiça que nasceu Allyn.**

Entre aqueles que o mundo preferiu esquecer, ergueu-se um refúgio. Não para os inocentes, tampouco para os culpados, mas para aqueles que jamais tiveram a oportunidade de decidir por si mesmos.

**Hoje, <@${userId}>, recebemos você entre nós.**

Seu grimório ainda carrega páginas lacradas. Nenhum Caminho lhe foi atribuído, nenhuma história lhe foi imposta. Aquilo que você se tornará dependerá das escolhas que fizer, das pessoas que decidir proteger e dos limites que estiver disposto a atravessar.

Por ora, permita-se conhecer aqueles que chegaram antes de você.

## 𝑺𝒆𝒋𝒂 𝒃𝒆𝒎-𝒗𝒊𝒏𝒅𝒐 à 𝑨𝒍𝒍𝒚𝒏, 𝑺𝒐𝒃𝒓𝒆𝒗𝒊𝒗𝒆𝒏𝒕𝒆.
*Que o mundo jamais decida por você aquilo que lhe cabe descobrir.*

${signature}`
}
function guideText(guild){
  const room=channelFor(guild,/^(?:rolage(?:m|ns)(?: de dados)?|rolar dados|dados)$/)
  return `# 𝐎 𝐠𝐫𝐢𝐦𝐨́𝐫𝐢𝐨 𝐝𝐞 𝐂𝐚𝐬𝐭𝐢𝐞𝐥
*Asylum of Lynn  ·  Guia de comandos*

> *Três batidas à porta. Uma pausa. Do outro lado, alguém chama pelo seu nome. Você reconheceria a minha voz, Sobrevivente?*

## 𝑪𝒐𝒏𝒔𝒖𝒍𝒕𝒂𝒓 𝒂 𝒔𝒐𝒓𝒕𝒆
${room?`Em <#${room.id}>, escolha`:'Escolha'} ${slash(guild,'rolar')} e preencha **dados**. Se quiser, conte a ação em **motivo**.

\`dados\`  d20+3
\`motivo\`  Reconhecer a voz atrás da porta

**Uma soma ou vários testes?**
\`3d20\`   Some os três dados.
\`3#d20\`   Veja três resultados separados.
\`3#d20+3\`   Some 3 a cada teste.
\`2d6−1\`   Some os dois dados e desconte 1.
\`d%\`   Role um dado de cem faces.

Aceito de **d2 a d1000**. A rolagem aparece na conversa e não altera a ficha.

## 𝑨 𝒔𝒖𝒂 𝒗𝒐𝒛
Em ${slash(guild,'cass-voz')}, escolha a **campanha** e a **opção** de autorizar ou revogar. Só você vê a resposta.

Com sua autorização, guardo até 30 segundos em memória. A mestre pode salvar e transcrever trechos das ações. Revogar interrompe novas capturas e preserva os registros anteriores.

Use ${slash(guild,'guia')} para consultar estas páginas em particular. Em **página**, escolha **Carta de acolhimento** para reler a sua.

*Ah, e se a voz disser que sou eu, não abra. Passei a noite inteira na biblioteca.*

${signature}`
}

// Uma só mensagem do Discord, com texto selecionável entre as duas gravuras.
function page(guild,{userId,privatePage=false,art=true}={}){
  const contents=[{type:ComponentType.TextDisplay,content:userId?welcomeText(userId):guideText(guild)}]
  const files=[]
  if(art){
    function frame(name,description){
      files.push({attachment:join(__dirname,name),name})
      return {type:ComponentType.MediaGallery,items:[{media:{url:'attachment://'+name},description}]}
    }
    contents.unshift(frame(top,'Rosa dos ventos em ouro envelhecido'))
    contents.push(frame(bottom,'Livro aberto sob uma estrela dourada'))
  }
  return {
    flags:MessageFlags.IsComponentsV2 | (!privatePage&&!userId?MessageFlags.SuppressNotifications:0),
    allowedMentions:userId&&!privatePage?{parse:[],users:[userId]}:{parse:[]},
    components:[{type:ComponentType.Container,...(!userId?{id:GUIDE_ID}:{}),accent_color:0xb18a48,components:contents}],
    files
  }
}

function permissions(channel){
  const me=channel?.guild.members.me
  if(!me)return null
  const perms=channel.permissionsFor(me)
  return perms?.has([P.ViewChannel,P.SendMessages])?perms:null
}
function report(label,e){
  // Não copie o corpo da interação, nomes ou cabeçalhos do Discord para os logs.
  console.error(label,e.code||e.name)
}
async function welcome(guild,user){
  if(!user||user.bot||!/^\d{16,22}$/.test(user.id))return
  const channel=channelFor(guild,/^acolhimento$/)
  const perms=permissions(channel)
  if(!perms)return console.warn('Acolhimento: canal ausente, ambíguo ou sem permissão de envio.')
  try{
    await channel.send({...page(guild,{userId:user.id,art:perms.has(P.AttachFiles)}),
      nonce:'a'+user.id,enforceNonce:true})
  }catch(e){report('Carta de acolhimento:',e)}
}

// Só usar o evento privilegiado se o aplicativo já recebeu essa permissão.
// O aviso de entrada nativo não precisa do conteúdo das mensagens de ninguém.
async function listenForJoins(bot,guildId,token){
  let members=false
  try{
    const {flags}=await bot.rest.setToken(token).get(Routes.currentApplication(),{signal:AbortSignal.timeout(5000)})
    members=Boolean(flags & (ApplicationFlags.GatewayGuildMembers | ApplicationFlags.GatewayGuildMembersLimited))
  }catch(e){report('Consulta das permissões de entrada:',e)}
  const intent=members?GatewayIntentBits.GuildMembers:GatewayIntentBits.GuildMessages
  bot.options.intents=bot.options.intents.add(intent).freeze()
  if(members){
    bot.on(Events.GuildMemberAdd,m=>{
      if(m.guild.id===guildId)return welcome(m.guild,m.user)
    })
  }else{
    bot.on(Events.MessageCreate,m=>{
      if(m.guildId===guildId&&m.type===MessageType.UserJoin&&m.channelId===m.guild.systemChannelId)
        return welcome(m.guild,m.author)
    })
  }
}
function checkWelcome(guild){
  const channel=channelFor(guild,/^acolhimento$/)
  const perms=permissions(channel)
  if(!perms)return console.warn('Acolhimento: confira o nome e as permissões de #acolhimento.')
  const direct=guild.client.options.intents.has(GatewayIntentBits.GuildMembers)
  if(!direct&&(!guild.systemChannel?.permissionsFor(guild.members.me)?.has(P.ViewChannel)||
     guild.systemChannelFlags.has(GuildSystemChannelFlags.SuppressJoinNotifications))){
    return console.warn('Acolhimento sem evento de entrada. Ative Server Members Intent no aplicativo e reinicie o Cass.')
  }
  console.log('Acolhimento pronto:',direct?'GuildMemberAdd':'UserJoin',perms.has(P.AttachFiles)?'com molduras':'sem anexos')
}

function guideCard(message){
  return message.components.find(c=>c.type===ComponentType.Container&&c.id===GUIDE_ID)
}
function guideBody(message){
  return guideCard(message)?.components.find(c=>c.type===ComponentType.TextDisplay)?.content
}
// Atualizar a própria mensagem mantém o link do guia e não cria novas publicações.
async function publishGuide(guild){
  const channel=channelFor(guild,/^informacoes$/)
  const perms=permissions(channel)
  if(!perms?.has(P.ReadMessageHistory))return console.warn('Guia: confira #informações e o acesso ao histórico. /guia disponível.')
  let before
  do{
    const batch=await channel.messages.fetch({limit:100,before,cache:false})
    const earlier=batch.find(m=>m.author.id===guild.client.user.id&&guideCard(m))
    if(earlier){
      const expected=guideText(guild)
      if(guideBody(earlier)===expected)return console.log('Guia já publicado:',earlier.url)
      const art=guideCard(earlier).components.some(c=>c.type===ComponentType.MediaGallery)
      const {components,files,allowedMentions}=page(guild,{art})
      const edited=await earlier.edit({components,files,attachments:[],allowedMentions})
      if(edited.id!==earlier.id||guideBody(edited)!==expected)
        return console.warn('Guia: alteração não confirmada pelo Discord.')
      return console.log('Guia atualizado:',edited.url)
    }
    before=batch.size===100?batch.last().id:null
  }while(before)
  const art=perms.has(P.AttachFiles)
  const sent=await channel.send({...page(guild,{art}),nonce:'allyn-guia-1689',enforceNonce:true})
  console.log('Guia publicado:',sent.url,art?'com molduras':'sem anexos')
}
async function openGuide(i){
  try{
    await i.deferReply({flags:MessageFlags.Ephemeral})
    const userId=i.options.getString('pagina')==='carta'?i.user.id:undefined
    await i.editReply(page(i.guild,{userId,privatePage:true,art:i.appPermissions?.has(P.AttachFiles)??true}))
  }catch(e){
    report('Consulta de /guia:',e)
    if(i.deferred&&!i.replied)await i.editReply({content:'Não consegui abrir o grimório. Tente /guia novamente.'}).catch(()=>{})
  }
}
async function setupGuide(guild){
  try{checkWelcome(guild)}catch(e){report('Verificação de acolhimento:',e)}
  try{
    await guild.commands.create(GUIDE_COMMAND)
    console.log('Comando /guia registrado.')
    await publishGuide(guild)
  }catch(e){report('Guia de comandos:',e)}
}
module.exports={listenForJoins,setupGuide,openGuide}
