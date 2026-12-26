'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {
  ApplicationFlags, ChannelType, Client, Collection, ComponentType, ContainerBuilder,
  Events, GatewayIntentBits: I, MessageFlags: F, MessagePayload, MessageType,
  PermissionFlagsBits: P, PermissionsBitField
}=require('discord.js')
const {listenForJoins,setupGuide,openGuide}=require('./allyn')
const {roll}=require('./dice')
const user={id:'123456789012345678',bot:false}
function server(){
  const bot=new Client({intents:[I.Guilds,I.GuildVoiceStates]})
  bot.user={id:'222222222222222222'}
  const commands=new Collection(),messages=new Collection()
  const guild={client:bot,id:'111111111111111111',members:{me:bot.user},
    channels:{cache:new Collection()},commands:{cache:commands,create:async c=>{
      const cmd={...c,id:String(440000000000000000n+BigInt(commands.size))}
      commands.set(cmd.id,cmd)
      return cmd
    }}}
  for(const name of ['rolar','cass-voz'])guild.commands.create({name})
  const channel=(id,name)=>{
    const room={id,name,guild,type:ChannelType.GuildText,
      perms:new PermissionsBitField([P.ViewChannel,P.SendMessages,P.AttachFiles,P.ReadMessageHistory]),
      permissionsFor:()=>room.perms,
      send:async data=>{
        const msg={...data,id:String(messages.size+1),channelId:id,author:bot.user}
        messages.set(msg.id,msg)
        return msg
      },
      messages:{fetch:async()=>messages.filter(m=>m.channelId===id)}}
    guild.channels.cache.set(id,room)
    return room
  }
  const welcome=channel('444444444444444444','✧・𝒂𝒄𝒐𝒍𝒉𝒊𝒎𝒆𝒏𝒕𝒐')
  const info=channel('555555555555555555','✧・𝒊𝒏𝒇𝒐𝒓𝒎𝒂𝒄̧𝒐̃𝒆𝒔')
  const dice=channel('666666666666666666','✧・𝒓𝒐𝒍𝒂𝒈𝒆𝒎-𝒅𝒆-𝒅𝒂𝒅𝒐𝒔')
  guild.systemChannel=info
  guild.systemChannelId=info.id
  guild.systemChannelFlags={has:()=>false}
  const start=async flags=>{
    bot.rest.get=async()=>{if(flags==null)throw Error('offline');return {flags}}
    await listenForJoins(bot,guild.id,'test')
    assert(bot.options.intents.has([I.Guilds,I.GuildVoiceStates]))
    assert(!bot.options.intents.has(I.MessageContent))
  }
  return {bot,guild,channel,messages,welcome,info,dice,start}
}
function content(msg){
  return msg.components[0].components.find(c=>c.type===ComponentType.TextDisplay).content
}
async function checkPage(bot,msg){
  assert(msg.flags & F.IsComponentsV2)
  assert(content(msg).length<2000)
  const pack=await MessagePayload.create({client:bot},msg).resolveBody().resolveFiles()
  assert.equal(pack.body.content,undefined)
  const container=new ContainerBuilder(pack.body.components[0]).toJSON()
  assert.equal(container.accent_color,0xb18a48)
  assert.deepEqual(container.components.map(c=>c.type),[12,10,12])
  assert.equal(pack.files.length,2)
  for(const [i,index] of [[0,0],[1,2]]){
    const file=pack.files[i]
    assert.equal('attachment://'+file.name,container.components[index].items[0].media.url)
    assert.equal(file.data.toString('hex',0,8),'89504e470d0a1a0a')
    assert.equal(file.data[25],6) // PNG RGBA
  }
}
test('Carta dourada para quem entra, sem bots, outros servidores ou menções coletivas',async()=>{
  const {bot,guild,welcome,messages,start}=server()
  await start(ApplicationFlags.GatewayGuildMembersLimited)
  assert(bot.options.intents.has(I.GuildMembers))
  assert(!bot.options.intents.has(I.GuildMessages))
  const receive=bot.listeners(Events.GuildMemberAdd).at(-1)
  await receive({guild,user:{...user,bot:true}})
  await receive({guild:{id:'2'},user})
  assert.equal(messages.size,0)
  await receive({guild,user})
  assert.equal(messages.size,1)
  const msg=messages.first()
  assert.equal(msg.channelId,welcome.id)
  assert.deepEqual(msg.allowedMentions,{parse:[],users:[user.id]})
  assert(msg.enforceNonce&&msg.nonce.length<=25)
  assert(content(msg).includes('Hoje, <@'+user.id+'>, recebemos você entre nós.'))
  assert.match(content(msg),/Que o mundo jamais decida por você aquilo que lhe cabe descobrir\./)
  await checkPage(bot,msg)
})
test('Sem permissão privilegiada, só o aviso de entrada nativo gera carta',async()=>{
  for(const flags of [0,null]){
    const {bot,guild,info,welcome,messages,start}=server()
    await start(flags)
    assert(!bot.options.intents.has(I.GuildMembers))
    assert(bot.options.intents.has(I.GuildMessages))
    const receive=bot.listeners(Events.MessageCreate).at(-1)
    const entry={guildId:guild.id,guild,channelId:info.id,author:user,type:MessageType.UserJoin}
    await receive({...entry,type:MessageType.Default})
    await receive({...entry,channelId:welcome.id})
    await receive({...entry,guildId:'outro'})
    await receive({...entry,author:{...user,bot:true}})
    assert.equal(messages.size,0)
    await receive(entry)
    assert.equal(messages.size,1)
    assert.equal(messages.first().channelId,welcome.id)
  }
})
test('Um único guia silencioso em informações, com comandos atuais e exemplos válidos',async()=>{
  const {bot,guild,info,dice,messages,start}=server()
  await start(ApplicationFlags.GatewayGuildMembers)
  await setupGuide(guild)
  await setupGuide(guild)
  assert.equal(messages.size,1)
  const msg=messages.first()
  assert.equal(msg.channelId,info.id)
  assert(msg.flags & F.SuppressNotifications)
  assert.deepEqual(msg.allowedMentions,{parse:[]})
  assert(content(msg).includes('<#'+dice.id+'>'))
  for(const cmd of ['rolar','guia','cass-voz'])assert(content(msg).includes('</'+cmd+':'))
  assert(!/\/play|\/cass:|@everyone|@here/.test(content(msg)))
  for(const expr of ['3d20','3#d20','3#d20+3','2d6−1','d%','d20+3']){
    assert(content(msg).includes(expr))
    assert.doesNotThrow(()=>roll(expr))
  }
  await checkPage(bot,msg)
})
test('Atualiza o guia antigo uma única vez e preserva a carta, a assinatura e as molduras',async()=>{
  const {bot,guild,messages,start}=server()
  await start(ApplicationFlags.GatewayGuildMembersLimited)
  await setupGuide(guild)
  const msg=messages.first(),original=content(msg),frames=msg.files
  assert.doesNotMatch(original,/𝑨̀ 𝒎𝒆𝒔𝒕𝒓𝒆|Com o cargo|Área do Mestre/)
  assert.match(original,/Carta de acolhimento/)
  assert.match(original,/Passei a noite inteira na biblioteca/)
  const outdated='## 𝑨̀ 𝒎𝒆𝒔𝒕𝒓𝒆\nCom o cargo **Mestre**, entre na chamada. Inicie e encerre a captura pela **Área do Mestre** no site do Allyn.\n\n'
  msg.components[0].components[1].content=original.replace('Use </guia:',outdated+'Use </guia:')
  assert(content(msg).includes(outdated))
  let edits=0
  msg.edit=async data=>{edits++;return Object.assign(msg,data)}
  await setupGuide(guild)
  await setupGuide(guild)
  assert.equal(edits,1)
  assert.equal(messages.size,1)
  assert.equal(content(msg),original)
  assert.deepEqual(msg.files,frames)
  assert.deepEqual(msg.allowedMentions,{parse:[]})
  await checkPage(bot,msg)
})
test('Sem canal inequívoco ou histórico, não publica em outro lugar',async()=>{
  const {guild,info,channel,messages,start}=server()
  await start(0)
  info.perms.remove(P.ReadMessageHistory)
  await setupGuide(guild)
  info.perms.add(P.ReadMessageHistory)
  channel('777777777777777777','informações')
  await setupGuide(guild)
  assert.equal(messages.size,0)
})
test('Consulta particular do guia ou da carta, sem menção externa nem nova publicação',async()=>{
  const {guild,messages}=server()
  for(const choice of [null,'carta']){
    let msg,ephemeral=false
    await openGuide({user,guild,options:{getString:()=>choice},
      deferReply:async opts=>{ephemeral=opts.flags===F.Ephemeral},
      editReply:async data=>{assert(ephemeral);msg=data}})
    assert.equal(messages.size,0)
    assert.deepEqual(msg.allowedMentions,{parse:[]})
    assert.equal(content(msg).includes('<@'+user.id+'>'),choice==='carta')
    assert.equal(content(msg).includes('3#d20'),!choice)
    assert.doesNotMatch(content(msg),/𝑨̀ 𝒎𝒆𝒔𝒕𝒓𝒆|Com o cargo|Área do Mestre/)
    if(!choice)assert.match(content(msg),/Use .*guia.*Carta de acolhimento[\s\S]*Passei a noite inteira na biblioteca/)
  }
})
