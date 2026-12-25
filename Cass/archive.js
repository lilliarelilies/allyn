const fs=require('node:fs')
const path=require('node:path')
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
function readRow(dir,id){
  if(typeof id!=='string'||!uuid.test(id))return null
  try{
    const row=JSON.parse(fs.readFileSync(path.join(dir,id+'.json'),'utf8'))
    return row.id===id?row:null
  }catch{return null}
}
function matches(row,query,guildId){
  return row&&row.servidor===guildId&&row.campanha===query.campanha&&row.personagemId===query.personagemId
}
function checkQuery(q){
  if(typeof q.campanha!=='string'||!q.campanha||q.campanha.length>120||typeof q.personagemId!=='string'||!q.personagemId||q.personagemId.length>120)throw Error('Ficha ou campanha inválida.')
}
function archiveHistory(dir,query,guildId,liveJobs=new Map()){
  checkQuery(query)
  let files=[]
  try{files=fs.readdirSync(dir)}catch(e){if(e.code!=='ENOENT')throw e}
  const records=[]
  for(const file of files){
    if(!file.endsWith('.json'))continue
    const row=readRow(dir,file.slice(0,-5))
    if(!matches(row,query,guildId))continue
    const j=liveJobs.get(row.id)||row
    records.push({id:row.id,quando:row.quando,classe:row.classe,pontos:row.pontos,motivo:row.motivo,jogador:row.jogador,
      texto:j.texto||'',busy:!!(liveJobs.has(row.id)&&j.busy),
      aviso:!liveJobs.has(row.id)&&row.busy?'Transcrição interrompida · áudio preservado':j.aviso,
      hasAudio:fs.existsSync(path.join(dir,row.id+'.wav'))})
  }
  records.sort((a,b)=>String(b.quando).localeCompare(String(a.quando))||b.id.localeCompare(a.id))
  const offset=Math.max(0,Math.floor(Number(query.offset)||0)),limit=30
  return {records:records.slice(offset,offset+limit),total:records.length,offset,limit}
}
function archiveAudio(dir,query,guildId){
  checkQuery(query)
  const row=readRow(dir,query.eventId)
  if(!matches(row,query,guildId))throw Error('Gravação indisponível nesta ficha.')
  const audio=fs.readFileSync(path.join(dir,row.id+'.wav'))
  if(audio.length>2000000||audio.subarray(0,4).toString()!=='RIFF')throw Error('Áudio inválido.')
  return audio
}
module.exports={archiveHistory,archiveAudio}
