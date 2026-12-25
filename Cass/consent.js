// Cloud state is loaded from the private campaign and updated only after the
// participant's own Discord command is confirmed by Supabase. No local file.
class CloudVoicePermissions {
  constructor(guildId,data){
    this.guildId=guildId
    this.data=data&&typeof data==='object'&&!Array.isArray(data)?structuredClone(data):{}
  }
  has(id){
    const entries=this.data[this.guildId]
    return !!(entries&&typeof entries==='object'&&Object.hasOwn(entries,id)&&typeof entries[id]==='string'&&entries[id].length)
  }
  set(id,allow){
    if(!/^\d{16,22}$/.test(id))throw Error('ID de usuário inválido.')
    const entries={...this.data[this.guildId]}
    if(allow)entries[id]=new Date().toISOString()
    else delete entries[id]
    this.data={...this.data,[this.guildId]:entries}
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
module.exports={CloudVoicePermissions,rosterPlan}
