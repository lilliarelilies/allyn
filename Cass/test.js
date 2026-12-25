const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {Window30,saveEvent,updateEvent,validateEvent,names}=require('./core')
test('30 segundos reais, isolamento e expiração em silêncio',()=>{
 const a=new Window30(),b=new Window30()
 for(let i=1;i<=1600;i++)a.push(Buffer.alloc(640,i<=100?2:1),i*20)
 const wav=a.clip(32000)
 assert.equal(wav.length,960044);assert.equal(wav.readUInt32LE(24),16000)
 assert.ok(wav.subarray(44).every(n=>n===1))
 assert.equal(b.clip(32000),null)
 assert.equal(a.clip(62000),null)
})
test('silêncio entre pacotes e descarte',()=>{
 const a=new Window30();a.push(Buffer.alloc(640,2),2000);a.push(Buffer.alloc(640,1),4000)
 const w=a.clip(4000);assert.equal(w.at(-1),1);assert.equal(w.at(-32000),0);assert.equal(w.at(-64001),2)
 a.clear();assert.equal(a.clip(4000),null)
})
test('ponto e classe são recebidos do site; registro automático e atualização',()=>{
 const dir=fs.mkdtempSync(require('node:os').tmpdir()+'/cass-')
 const raw={eventId:'aabbccdd-1122-3344-5566-aabbccddeeff',usuario:'123456789012345678',campanha:'camp',personagemId:'p1',personagem:'Teste',classe:names[2],delta:-1}
 try{
  const row=validateEvent(raw)
  assert.equal(row.pontos,-1)
  assert.throws(()=>validateEvent({...raw,classe:'outra'}))
  assert.throws(()=>validateEvent({...raw,delta:2}))
  const j={...row,wav:Buffer.alloc(44),texto:''}
  saveEvent(j,dir);assert.throws(()=>saveEvent(j,dir))
  j.texto='fala';updateEvent(j,dir);assert.equal(JSON.parse(fs.readFileSync(dir+'/'+row.id+'.json')).texto,'fala')
 }finally{fs.rmSync(dir,{recursive:true})}
})
test('Opus do Discord em mono, 20 ms de silêncio',()=>{
 const O=require('opusscript'),d=new O(16000,1,O.Application.AUDIO)
 try{assert.equal(d.decode(Buffer.from([248,255,254])).length,640)}finally{d.delete()}
})

test('autorização única persiste entre sessões, pode ser revogada e é isolada por servidor',()=>{
 const {ConsentStore}=require('./consent')
 const dir=fs.mkdtempSync(require('node:os').tmpdir()+'/cass-consent-'),file=dir+'/consentimentos.json',id='123456789012345678'
 try{
  const a=new ConsentStore(file,'guild1')
  assert.equal(a.has(id),false);a.set(id,true)
  const b=new ConsentStore(file,'guild1')
  assert.equal(b.has(id),true);assert.equal(new ConsentStore(file,'guild2').has(id),false)
  b.set(id,false);assert.equal(new ConsentStore(file,'guild1').has(id),false)
 }finally{fs.rmSync(dir,{recursive:true})}
})
test('entrada e saída não encerram enquanto houver humanos, mesmo sem autorização',()=>{
 const {rosterPlan}=require('./consent')
 const a={id:'a'},b={id:'b'},c={id:'c'},allows=id=>id==='a'||id==='c'
 assert.deepEqual(rosterPlan([a,b],new Set(),allows),{empty:false,add:[a],remove:[]})
 assert.deepEqual(rosterPlan([b,c],new Set(['a']),allows),{empty:false,add:[c],remove:['a']})
 assert.deepEqual(rosterPlan([b],new Set(['c']),allows),{empty:false,add:[],remove:['c']})
 assert.deepEqual(rosterPlan([],new Set(['a']),allows),{empty:true,add:[],remove:['a']})
 assert.equal(rosterPlan([],new Set(),allows,1).empty,false)
})

test('histórico durável é isolado por campanha e ficha, com áudio acessível após reiniciar',()=>{
 const {archiveHistory,archiveAudio}=require('./archive')
 const dir=fs.mkdtempSync(require('node:os').tmpdir()+'/cass-history-')
 try{
  const id='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',wav=Buffer.alloc(44)
  wav.write('RIFF')
  const row={id,campanha:'camp',personagemId:'ficha',servidor:'guild',quando:'2026-12-24T18:00:00Z',classe:'Guardião',pontos:1,wav,texto:'ação de teste',busy:false}
  saveEvent(row,dir)
  const query={campanha:'camp',personagemId:'ficha',eventId:id}
  const old=archiveHistory(dir,query,'guild')
  assert.equal(old.total,1);assert.equal(old.records[0].texto,'ação de teste');assert.equal(old.records[0].hasAudio,true)
  assert.equal(archiveHistory(dir,{...query,personagemId:'outra'},'guild').total,0)
  assert.equal(archiveHistory(dir,query,'outro').total,0)
  assert.deepEqual(archiveAudio(dir,query,'guild'),wav)
  assert.throws(()=>archiveAudio(dir,{...query,personagemId:'outra'},'guild'))
  assert.throws(()=>archiveAudio(dir,{...query,eventId:'../.env'},'guild'))
 }finally{fs.rmSync(dir,{recursive:true})}
})

test('O detector descarta um trecho sem fala', {
 skip: !fs.existsSync(process.env.WHISPER_BIN||'/usr/local/bin/whisper-cli')
},async()=>{
 const {transcribe}=require('./core')
 const ring=new Window30()
 ring.push(Buffer.alloc(640,1),100)
 assert.equal(await transcribe(ring.clip(100)),'')
})

test('Falha no executável não apaga o áudio da ação',async()=>{
 const {transcribe}=require('./core')
 const old=process.env.WHISPER_BIN
 const dir=fs.mkdtempSync(require('node:os').tmpdir()+'/cass-voice-')
 try{
  process.env.WHISPER_BIN=dir+'/ausente'
  const ring=new Window30()
  ring.push(Buffer.alloc(640,2),100)
  const j={id:'test',wav:ring.clip(100),busy:true}
  saveEvent(j,dir)
  await assert.rejects(transcribe(j.wav))
  j.busy=false
  updateEvent(j,dir)
  assert.deepEqual(fs.readFileSync(dir+'/test.wav'),j.wav)
 }finally{
  if(old===undefined)delete process.env.WHISPER_BIN
  else process.env.WHISPER_BIN=old
  fs.rmSync(dir,{recursive:true})
 }
})
