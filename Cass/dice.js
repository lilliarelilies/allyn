'use strict'
const {randomInt}=require('node:crypto')
const {ChannelType,PermissionFlagsBits,MessageFlags}=require('discord.js')

const DICE_COMMAND={
  name:'rolar',description:'Lançar dados de RPG e registrar o resultado na conversa',
  options:[
    {type:3,name:'dados',description:'Ex.: d20, 2d6+3, 3#d20, 1d100',required:true,maxLength:64},
    {type:3,name:'motivo',description:'Ação ou perícia (opcional)',required:false,maxLength:120}
  ]
}
const CHANNEL_NAME='✧・𝒓𝒐𝒍𝒂𝒈𝒆𝒎-𝒅𝒆-𝒅𝒂𝒅𝒐𝒔'
const normalize=s=>String(s||'').normalize('NFKD').toLowerCase()
  .replace(/[\p{M}\p{Cf}]/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
function parseDice(expr){
  const match=/^(\d{0,2})d(\d{1,4}|%)([+-]\d{1,4})?$/.exec(expr)
  if(!match)throw Error('Use uma expressão como d20, 2d6+3, 3#d20 ou 1d100-2.')
  const quantity=Number(match[1]||1),sides=match[2]==='%'?100:Number(match[2]),modifier=Number(match[3]||0)
  if(quantity<1||quantity>20||sides<2||sides>1000||Math.abs(modifier)>1000)
    throw Error('Limites: 1 a 20 dados por teste, 2 a 1000 faces e modificador de −1000 a +1000.')
  const mod=modifier===0?'':modifier>0?'+'+modifier:String(modifier)
  return {quantity,sides,modifier,expression:quantity+'d'+sides+mod}
}
function launch(parsed,random){
  const {quantity,sides,modifier,expression}=parsed
  const rolls=Array.from({length:quantity},()=>random(1,sides+1))
  const individual=rolls.map(n=>n+modifier)
  const sum=rolls.reduce((a,b)=>a+b,0)+modifier
  return {expression,rolls,individual,sum,modifier}
}
function roll(expression,random=randomInt){
  const expr=String(expression||'').trim().toLowerCase().replace(/\s+/g,'').replaceAll('−','-')
  const repeat=/^(\d{1,2})#(.+)$/.exec(expr)
  if(!repeat)return launch(parseDice(expr),random)
  const count=Number(repeat[1]),parsed=parseDice(repeat[2])
  if(count<1||count>20||count*parsed.quantity>100)
    throw Error('Limites: 1 a 20 testes independentes e até 100 dados no total.')
  return {expression:count+'#'+(parsed.quantity===1?parsed.expression.slice(1):parsed.expression),
    groups:Array.from({length:count},()=>launch(parsed,random))}
}
async function handleDice(i){
  let result
  try{result=roll(i.options.getString('dados',true))}
  catch(e){return i.reply({content:e.message,flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}})}
  const reason=i.options.getString('motivo')?.trim()
  const displayRolls=r=>r.rolls.map(n=>'`'+n+'`').join('  ')
  const embed={
    title:'✧ · Rolagem de dados',
    description:result.groups?
      '**'+result.expression+'** · '+result.groups.length+' teste(s) independente(s)\n\n'+
      result.groups.map((r,i)=>'**'+(i+1)+'.** '+displayRolls(r)+' → **'+r.sum+'**').join('\n'):
      '**'+result.expression+'** · Dados: '+displayRolls(result),
    color:0xb18a48,
    author:{name:String(i.member?.displayName||i.user.globalName||i.user.username||'Jogador').slice(0,256)},
    fields:[
      ...(reason?[{name:'Ação',value:reason.slice(0,120)}]:[]),
      ...(result.groups?[]:[
        ...(result.rolls.length>1&&result.modifier!==0?[{name:'Resultados individuais com modificador',value:result.individual.join(' · ')}]:[]),
        {name:result.rolls.length===1?'Resultado':result.modifier?'Soma dos dados + modificador':'Soma dos dados',value:'**'+result.sum+'**'}
      ])
    ],
    footer:{text:'Allyn · Cass'},timestamp:new Date().toISOString()
  }
  return i.reply({embeds:[embed],allowedMentions:{parse:[]}})
}
async function ensureRollChannel(guild){
  // Se o canal já existir, não o move, não altera seu nome ou suas permissões.
  const channels=await guild.channels.fetch()
  const existing=channels.find(c=>c?.type===ChannelType.GuildText&&
    /^(?:rolagem de dados|rolagens de dados|rolar dados|rolagem|rolagens|dados)$/.test(normalize(c.name)))
  if(existing)return 'Canal de dados já existe: '+existing.name
  const categories=channels.filter(c=>c?.type===ChannelType.GuildCategory&&/(?:^| )cronicas de allyn(?: |$)/.test(normalize(c.name)))
  if(categories.size!==1)return 'Canal de dados não criado: categoria Crônicas de Allyn não identificada de forma única.'
  const parent=categories.first()
  const me=guild.members.me
  if(!me||!parent.permissionsFor(me)?.has(PermissionFlagsBits.ManageChannels))
    return 'Canal de dados não criado: Cass não tem permissão Gerenciar canais em Crônicas de Allyn.'
  const channel=await guild.channels.create({
    name:CHANNEL_NAME,type:ChannelType.GuildText,parent:parent.id,
    topic:'Registros de rolagens da Allyn. Use /rolar com uma expressão de dados (ex.: 1d20+3).',
    reason:'Adicionar canal de rolagem de dados solicitado pela mestre da Allyn'
  })
  return 'Canal de dados criado: '+channel.name
}
module.exports={DICE_COMMAND,CHANNEL_NAME,roll,handleDice,ensureRollChannel}
