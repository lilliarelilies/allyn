const {ChannelType}=require('discord.js')

// O Discord usa IDs, mesmo quando dois cargos exibem o mesmo nome.
const letras={'ᴍ':'m','ᴇ':'e','ꜱ':'s','ѕ':'s','ᴛ':'t','ʀ':'r','ᴀ':'a','ʏ':'y','ʟ':'l','ɢ':'g','ᴘ':'p','ᴅ':'d','ᴏ':'o'}
function roleName(role){
  return role.name.normalize('NFKD').toLowerCase().replace(/[\p{M}\p{Cf}]/gu,'')
    .replace(/[ᴍᴇꜱѕᴛʀᴀʏʟɢᴘᴅᴏ]/gu,c=>letras[c])
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim()
}
function availableRoles(guild){
  return [...guild.roles.cache.values()].filter(r=>r.id!==guild.id&&!r.managed)
}
function masterRole(guild,roleId=process.env.MASTER_ROLE_ID){
  const roles=availableRoles(guild)
  if(roleId)return roles.find(r=>r.id===roleId)||null
  const exact=roles.filter(r=>roleName(r).replaceAll(' ','')==='mestre')
  if(exact.length)return exact.length===1?exact[0]:null
  const matching=roles.filter(r=>/^mestr[ae]s?( (d[aeo] )?(rpg|mesa|jogo|campanha|allyn))?$/.test(roleName(r)))
  return matching.length===1?matching[0]:null
}
function roleStatus(guild){
  const role=masterRole(guild)
  if(role)return 'Cargo Mestre encontrado ('+roleName(role)+').'
  const possible=[...guild.roles.cache.values()].map(roleName).filter(n=>n.replaceAll(' ','').includes('mestr'))
  return 'Cargo Mestre indisponível. Correspondências: '+(possible.join(', ').slice(0,160)||'nenhuma')+'.'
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
module.exports={masterRole,hasMasterRole,masterChannels,resolveMasterChannel,roleStatus,availableRoles}
