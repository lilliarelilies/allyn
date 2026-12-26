const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const {Collection,ChannelType,MessageFlags,PermissionFlagsBits}=require('discord.js')
const {DICE_COMMAND,CHANNEL_NAME,roll,handleDice,ensureRollChannel}=require('./dice')
test('D20, modificadores, dados independentes e soma corretos',()=>{
  const values=[2,19],r=roll('2D20 + 3',(min,max)=>{assert.equal(min,1);assert.equal(max,21);return values.shift()})
  assert.deepEqual(r,{expression:'2d20+3',rolls:[2,19],individual:[5,22],sum:24,modifier:3})
  assert.equal(roll('d20',()=>20).sum,20)
  assert.equal(roll('1d100-2',()=>1).sum,-1)
  assert.equal(roll('20d1000+1000',(_m,max)=>max-1).sum,21000)
  for(let n=0;n<100;n++)assert(roll('d20').rolls.every(v=>v>=1&&v<=20))
})
test('Limites de rolagem e entradas inválidas',()=>{
  for(const x of ['', '0d20','21d20','d1','1d1001','d20+1001','d20/2','alert(1)','1d20 1d20','99d9999'])assert.throws(()=>roll(x))
})
test('Comando publica resultado e mantém mensagens inválidas privadas',async()=>{
  let response
  const interaction={user:{username:'Jogador'},member:{displayName:'Louise'},options:{getString:k=>k==='dados'?'1d2+3':'Investigar'},reply:async r=>response=r}
  assert.equal(DICE_COMMAND.name,'rolar')
  await handleDice(interaction)
  assert.equal(response.embeds[0].author.name,'Louise')
  assert.equal(response.embeds[0].fields[0].value,'Investigar')
  assert.match(response.embeds[0].fields.at(-1).value,/\*\*[45]\*\*/)
  assert.deepEqual(response.allowedMentions,{parse:[]})
  assert(!response.flags)
  interaction.options.getString=()=>'999d20'
  await handleDice(interaction);assert.equal(response.flags,MessageFlags.Ephemeral);assert(!response.embeds)
})
test('Rolagem funciona com a gravação ativa sem tocar sessão, fila ou consentimentos',async()=>{
  const source=fs.readFileSync(__dirname+'/index.js','utf8')
  const ctx={Buffer,require,console,process:{env:{TOKEN:'test',GUILD_ID:'123456789012345678'}},setInterval:()=>({unref(){}})}
  vm.runInNewContext(source.slice(0,source.indexOf('for(const signal'))+`
    const keep=session={id:'registro',active:true,players:new Map([['jogador',{name:'Jogador'}]])}
    globalThis.click=bot.listeners(Events.InteractionCreate)[0]
    globalThis.unchanged=()=>session===keep&&keep.players.size===1&&keep.active&&prepared.size===0
  `,ctx)
  let response
  const i={guildId:'123456789012345678',isChatInputCommand:()=>true,commandName:'rolar',user:{username:'Jogador'},options:{getString:k=>k==='dados'?'d20':null},reply:async r=>response=r}
  await ctx.click(i);assert(response.embeds);assert(ctx.unchanged())
  response=null;await ctx.click({...i,guildId:'987654321098765432'});assert.equal(response,null);assert(ctx.unchanged())
})
test('Cria somente o canal solicitado dentro de Crônicas de Allyn sem duplicar ou alterar permissões',async()=>{
  let writes=0
  const parent={id:'cat',type:ChannelType.GuildCategory,name:'II – 𝑪𝑹𝑶𝑵𝑰𝑪𝑨𝑺 𝑫𝑬 𝑨𝑳𝑳𝒀𝑵',permissionsFor:()=>({has:v=>v===PermissionFlagsBits.ManageChannels})}
  const channels=new Collection([[parent.id,parent]])
  const guild={members:{me:{}},channels:{fetch:async()=>channels,create:async options=>{
    writes++;assert.equal(options.parent,'cat');assert.equal(options.name,CHANNEL_NAME);assert(!('permissionOverwrites' in options))
    const c={id:'dados',...options};channels.set(c.id,c);return c
  }}}
  assert.match(await ensureRollChannel(guild),/criado/)
  assert.match(await ensureRollChannel(guild),/já existe/);assert.equal(writes,1)
  channels.delete('dados');parent.permissionsFor=()=>({has:()=>false})
  assert.match(await ensureRollChannel(guild),/não tem permissão/);assert.equal(writes,1)
  channels.delete('cat');assert.match(await ensureRollChannel(guild),/não identificada/);assert.equal(writes,1)
})

test('Repetições independentes com # não somam os testes',()=>{
  const sequence=[2,19,20]
  const r=roll('3#d20+3',(min,max)=>{assert.equal(min,1);assert.equal(max,21);return sequence.shift()})
  assert.equal(r.expression,'3#d20+3')
  assert.deepEqual(r.groups.map(g=>g.sum),[5,22,23])
  assert.equal(r.sum,undefined)
  const seq=[1,2,3,4]
  assert.deepEqual(roll('2#2d6+1',()=>seq.shift()).groups.map(g=>g.sum),[4,8])
  assert.equal(roll('d%',(_min,max)=>max-1).sum,100)
  for(const sides of [2,3,4,6,8,10,12,20,30,100,1000])assert.equal(roll('d'+sides,(_min,max)=>max-1).sum,sides)
  for(const value of ['0#d20','21#d20','20#20d20','3##d20','3#','3#d1','3#d20+1001'])assert.throws(()=>roll(value))
})
test('Comando mostra cada teste de # individualmente, sem um total somado',async()=>{
  let response
  await handleDice({user:{username:'Jogador'},options:{getString:k=>k==='dados'?'3#d20+3':null},reply:async v=>response=v})
  const lines=response.embeds[0].description.split('\n').filter(l=>/→/.test(l))
  assert.equal(lines.length,3)
  assert(lines.every(line=>/^\*\*\d+\.\*\* `\d+` → \*\*\d+\*\*$/.test(line)))
  assert(!response.embeds[0].fields.some(f=>/Soma|Resultado/.test(f.name)))
  await handleDice({user:{username:'Jogador'},options:{getString:k=>k==='dados'?'20#5d1000+1000':null},reply:async v=>response=v})
  assert(response.embeds[0].description.length<4096)
})
