const fs=require('node:fs')
const path=require('node:path')
class ConsentStore{
  constructor(file,guildId){
    this.file=file;this.guildId=guildId;this.data={}
    if(fs.existsSync(file)){
      const d=JSON.parse(fs.readFileSync(file,'utf8'))
      if(d.version!==1||!d.guilds||typeof d.guilds!=='object')throw Error('Arquivo de autorizações inválido.')
      this.data=d.guilds
    }
  }
  has(id){return Object.hasOwn(this.data[this.guildId]||{},id)}
  set(id,allow){
    if(!/^\d{16,22}$/.test(id))throw Error('ID de usuário inválido.')
    const entries={...this.data[this.guildId]}
    if(allow)entries[id]=new Date().toISOString();else delete entries[id]
    const next={...this.data,[this.guildId]:entries}
    fs.mkdirSync(path.dirname(this.file),{recursive:true})
    const temp=this.file+'.tmp'
    fs.writeFileSync(temp,JSON.stringify({version:1,guilds:next},null,2),{mode:0o600})
    fs.renameSync(temp,this.file);this.data=next
  }
}
function rosterPlan(members,activeIds,allowed,unknownCount=0){
  const present=new Set(members.map(m=>m.id))
  return {
    empty:present.size===0&&unknownCount===0,
    add:members.filter(m=>allowed(m.id)&&!activeIds.has(m.id)),
    remove:[...activeIds].filter(id=>!present.has(id)||!allowed(id))
  }
}
module.exports={ConsentStore,rosterPlan}
