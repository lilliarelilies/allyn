const grade=document.getElementById("campanhas");
const status=document.getElementById("status");
const token=localStorage.getItem("allyn_conta_sessao");
const mestre= sessionStorage.getItem("allyn_mestre_sessao");
function el(tag,text,classe=""){const n=document.createElement(tag);n.textContent=text;if(classe)n.className=classe;return n;}
function abrirCampanha(id){location.href="campanhas.html?campanha="+encodeURIComponent(id);}
async function carregar(){
 if(!token||!mestre){location.replace("../sistema/sistema.html");return;}
 try{
  const {data,error}=await supabaseClient.rpc("minhas_campanhas",{p_token:token});
  if(error)throw error;
  const minhas=(data||[]).filter(c=>c.mestre);
  grade.replaceChildren();
  if(!minhas.length){
   status.textContent="Você ainda não está mestrando nenhuma campanha.";
   return;
  }
  status.textContent=minhas.length+" "+(minhas.length===1?"campanha":"campanhas")+" sob sua administração.";
  for(const c of minhas){
   const card=el("button","","campanha");
   card.type="button";
   card.append(el("span","✧","selo"),el("h2",c.nome),el("p",c.descricao||"Sem descrição"),el("p",c.personagens+" "+(c.personagens===1?"personagem":"personagens"),"quantidade"));
   card.addEventListener("click",()=>abrirCampanha(c.id));
   grade.append(card);
  }
 }catch(e){status.textContent=e.message||"Não foi possível carregar suas campanhas.";}
}
carregar();
