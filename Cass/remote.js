const delay=require('node:timers/promises').setTimeout
async function rpc(op,x={}){
  const {CASS_KEY:k,SUPABASE_KEY:apikey}=process.env
  if(!k||k.length<40||!apikey)throw Error('Configuração ausente.')
  const response=await fetch('https://pdzxumpnlbeysdckidok.supabase.co/rest/v1/rpc/cass_worker',{
    method:'POST',headers:{apikey,'Content-Type':'application/json'},
    body:JSON.stringify({k,op,x}),signal:AbortSignal.timeout(10000),redirect:'error'
  })
  if(!response.ok)throw Error('Erro ao acessar o Supabase.')
  const raw=await response.text()
  return raw?JSON.parse(raw):null
}
module.exports={rpc,delay}
