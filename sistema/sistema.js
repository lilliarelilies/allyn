const grade=document.querySelector("#campanhas"),nova=document.querySelector("#nova"),form=document.querySelector("#form"),entrada=document.querySelector("#entrar-campanha");
const tokenConta=()=>localStorage.getItem("allyn_conta_sessao");
function elemento(tag,texto,classe){const el=document.createElement(tag);el.textContent=texto;if(classe)el.className=classe;return el;}
function gerarCodigo(){const a="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";let s="";while(s.length<6){const n=crypto.getRandomValues(new Uint8Array(1))[0];if(n<252)s+=a[n%36];}return s;}
document.querySelector("#copiar-codigo").onclick=async()=>{try{await navigator.clipboard.writeText(form.elements.codigo.value);}catch{form.elements.codigo.select();}};
const formEntrada=document.querySelector("#form-entrada");
const avisoEntrada=document.querySelector("#erro-entrada");
document.querySelector("#acesso-campanha").onclick=()=>{
    formEntrada.reset();
    avisoEntrada.textContent="";
    entrada.showModal();
};
formEntrada.elements.codigo.addEventListener("input",e=>{
    e.target.value=e.target.value.toUpperCase();
});
function comMestre(acao){window.acaoMestre=acao;document.querySelector("#senha-mestre").showModal();}
async function carregarCampanhas(){
 const {data,error}=await supabaseClient.rpc("minhas_campanhas",{p_token:tokenConta()});
 grade.replaceChildren();
 if(error){grade.append(elemento("p",error.message));return;}
 for(const c of data||[]){
 const card=elemento("button","","campanha");card.type="button";
 card.append(elemento("span","✧","selo"),elemento("h2",c.nome),elemento("p",c.descricao||"Sem descrição"),elemento("p",c.personagens+" personagens"));
 card.onclick=()=>{if(c.mestre){comMestre(()=>location.href="../Mestre/campanhas.html?campanha="+encodeURIComponent(c.id));}else{location.href="../Jogadores/campanha.html?campanha="+encodeURIComponent(c.id);}};
 grade.append(card);
 }
 for(const [nome,acao] of [["Nova campanha",()=>comMestre(()=>{form.reset();form.elements.codigo.value=gerarCodigo();nova.showModal();})]]){
 const b=elemento("button","","campanha adicionar");b.type="button";b.append(elemento("span","+","selo"),elemento("h2",nome));b.onclick=acao;grade.append(b);}
 const retorno=new URLSearchParams(location.search).get("campanha");
 if(retorno){
   history.replaceState(null,"",location.pathname);
   const c=(data||[]).find(c=>c.id===retorno&&!c.mestre);
   if(c)location.href="../Jogadores/campanha.html?campanha="+encodeURIComponent(c.id);
 }
}
document.querySelector("#cancelar").onclick=()=>nova.close();
form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector("button[type=submit]");b.disabled=true;try{const {error}=await supabaseClient.rpc("criar_campanha",{p_token:tokenConta(),p_mestre_token:sessionStorage.getItem("allyn_mestre_sessao"),p_nome:form.elements.nome.value,p_descricao:form.elements.descricao.value,p_codigo:form.elements.codigo.value});if(error)throw error;nova.close();await carregarCampanhas();}catch(e){alert(e.message);}finally{b.disabled=false;}};
document.querySelector("#form-entrada").onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector("button[type=submit]");b.disabled=true;avisoEntrada.textContent="";try{const {data,error}=await supabaseClient.rpc("entrar_campanha",{p_token:tokenConta(),p_codigo:f.elements.codigo.value.trim().toUpperCase()});if(error)throw error;if(!data)throw new Error("Código inválido ou limite de tentativas atingido. Aguarde 15 minutos se necessário.");entrada.close();location.href="../Jogadores/campanha.html?campanha="+encodeURIComponent(data);}catch(e){avisoEntrada.textContent=e.message;}finally{b.disabled=false;}};

