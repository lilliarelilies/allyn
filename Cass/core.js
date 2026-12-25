const rules=require('./regras.json')
const {spawn}=require('node:child_process')
const fs=require('node:fs')
const names=rules.map(r=>r.name)
class Window30 {
  frames=[]
  prune(now){
    while(this.frames.length && this.frames[0].t<=now-30000) this.frames.shift().data.fill(0)
  }
  push(data,t){
    this.prune(t)
    this.frames.push({t,data:Buffer.from(data)})
  }
  clear(){for(const f of this.frames) f.data.fill(0);this.frames=[]}
  clip(now){
    this.prune(now)
    if(!this.frames.length)return null
    // Mono PCM16 at 16 kHz. Place packets backwards to handle bursts without overlap.
    const out=Buffer.alloc(960000)
    let edge=out.length
    for(let i=this.frames.length-1;i>=0 && edge>0;i--){
      const {t,data}=this.frames[i]
      const end=Math.min(edge,out.length-2*Math.round((now-t)*16))
      edge=end-data.length
      if(end>0)data.copy(out,Math.max(0,edge),Math.max(0,-edge))
    }
    if(!out.some(x=>x))return null
    const h=Buffer.alloc(44)
    h.write('RIFF');h.writeUInt32LE(out.length+36,4);h.write('WAVEfmt ',8)
    ;[16,1,1,16000,32000,2,16].forEach((n,i)=>h[[0,3,4].includes(i)?'writeUInt32LE':'writeUInt16LE'](n,[16,20,22,24,28,32,34][i]))
    h.write('data',36);h.writeUInt32LE(out.length,40)
    return Buffer.concat([h,out])
  }
}
function transcribe(wav){
  return new Promise((resolve,reject)=>{
    const bin=process.env.WHISPER_BIN || '/usr/local/bin/whisper-cli'
    const models=process.env.WHISPER_DIR || '/opt/whisper'
    const p=spawn(bin,[
      '-m',models+'/ggml-base-q5_1.bin','--vad','-vm',models+'/vad.bin',
      '-t','1','-l','pt','-bs','2','-bo','1','-nf','-np','-nt','-of','cass','-f','-'
    ],{timeout:120000,env:{LANG:'C.UTF-8',MALLOC_ARENA_MAX:'2'}})
    let result=''
    p.stdout.setEncoding('utf8').on('data',s=>result+=s)
    p.stderr.resume()
    p.on('error',reject)
    p.stdin.on('error',()=>{})
    p.on('close',c=>c===0?resolve(result.trim().replace(/\s+/g,' ')):reject(Error('Whisper indisponível')))
    p.stdin.end(wav)
  })
}
function saveEvent(job,dir){
  fs.mkdirSync(dir,{recursive:true})
  const file=dir+'/'+job.id
  const {wav,...row}=job
  fs.writeFileSync(file+'.wav',wav,{flag:'wx'})
  try{fs.writeFileSync(file+'.json',JSON.stringify(row,null,2),{flag:'wx'})}
  catch(e){fs.unlinkSync(file+'.wav');throw e}
}
function updateEvent(job,dir){
  const {wav,...row}=job,file=dir+'/'+job.id+'.json',tmp=file+'.tmp'
  fs.writeFileSync(tmp,JSON.stringify(row,null,2))
  fs.renameSync(tmp,file)
}
function validateEvent(x){
  const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):''
  const id=clean(x.eventId,80),personagemId=clean(x.personagemId,120),campanha=clean(x.campanha,120)
  if(!/^[a-f0-9-]{36}$/i.test(id)||!/^\d{16,22}$/.test(x.usuario)||!personagemId||!campanha||!names.includes(x.classe)||![1,-1].includes(x.delta))throw Error('Evento de afinidade inválido.')
  return {id,usuario:x.usuario,personagemId,personagem:clean(x.personagem,120),campanha,classe:x.classe,pontos:x.delta,motivo:clean(x.motivo,240)}
}
module.exports={Window30,transcribe,saveEvent,updateEvent,validateEvent,names}
