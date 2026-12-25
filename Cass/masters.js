const {ChannelType}=require('discord.js')

// Apenas o cargo do servidor, nunca o apelido ou o nome de usuário.
function masterRole(guild){
  const roles=[...guild.roles.cache.values()].filter(r=>r.id!==guild.id &&
    r.name.normalize('NFKC').toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,'')==='mestre')
  return roles.length===1?roles[0]:null
}
function hasMasterRole(member,role){
  return !!(role&&member&&!member.user.bot&&member.roles.cache.has(role.id))
}
function masterChannels(guild){
  if(!guild)return []
  const role=masterRole(guild),channels=new Map()
  for(const v of guild.voiceStates.cache.values()){
    if(v.channel?.type===ChannelType.GuildVoice&&hasMasterRole(v.member,role))channels.set(v.channel.id,v.channel)
  }
  return [...channels.values()].sort((a,b)=>a.id.localeCompare(b.id))
}
async function resolveMasterChannel(guild,requested){
  if(!guild)throw Error('O servidor configurado não está disponível para o Cass.')
  const role=masterRole(guild)
  if(!role)throw Error('Confira se o servidor tem um único cargo chamado Mestre.')
  // Se a conexão foi refeita, consulte presenças conhecidas que faltam no cache.
  const cache=guild.voiceStates.cache
  if(!masterChannels(guild).length){
    const known=new Set([...role.members.keys()])
    if(process.env.MASTER_ID)known.add(process.env.MASTER_ID)
    await Promise.all([...known].filter(id=>!cache.get(id)?.channelId).map(async id=>{
      try{await guild.voiceStates.fetch(id,{force:true,cache:true})}
      catch(e){if(e.code!==10065&&e.status!==404)throw Error('Não consegui consultar as chamadas. Tente novamente.')}
    }))
  }
  // O cargo pode ter mudado durante a chamada, mesmo sem evento de voz.
  const voices=[...cache.values()].filter(v=>v.channelId&&!v.member?.user.bot&&(!requested||v.channelId===requested))
  await Promise.all(voices.map(async v=>{
    try{
      if(!v.channel)await guild.channels.fetch(v.channelId)
      if(v.channel?.type===ChannelType.GuildVoice)await guild.members.fetch({user:v.id,force:true,cache:true})
    }catch{throw Error('Não consegui confirmar os cargos na chamada. Tente novamente.')}
  }))
  const channels=masterChannels(guild)
  if(!requested&&channels.length>1)throw Error('Há mestres em chamadas diferentes. Escolha o canal no painel.')
  const channel=requested?channels.find(c=>c.id===requested):channels[0]
  if(!channel||!voices.some(v=>cache.get(v.id)?.channelId===channel.id&&hasMasterRole(cache.get(v.id)?.member,role)))
    throw Error('Entre em um canal de voz comum com o cargo Mestre e tente novamente.')
  return channel
}
module.exports={masterRole,hasMasterRole,masterChannels,resolveMasterChannel}
