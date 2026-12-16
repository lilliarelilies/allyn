const lista=document.getElementById("lista-grimorios");
const token=localStorage.getItem("allyn_conta_sessao");
function el(tag,text,cls){const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;}
(async()=>{
 if(!token){location.replace("../sistema/sistema.html");return;}
 const {data,error}=await supabaseClient.rpc("meus_grimorios",{p_token:token});
 if(error)throw error;
 lista.replaceChildren();
 if(!data?.length){lista.append(el("p","Sua biblioteca ainda está vazia.","vazio"));return;}
 for(const p of data){
  const card=el("article","","grimorio-card");
  card.append(el("h2",p.nome),el("p",(p.classe||"Sobrevivente")+" · Nível "+p.nivel));
  const a=el("a","Abrir grimório");a.href="grimorio.html?personagem="+encodeURIComponent(p.id);card.append(a);lista.append(card);
 }
})().catch(e=>{lista.replaceChildren(el("p","Não foi possível carregar a biblioteca: "+e.message));});
