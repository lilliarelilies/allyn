const campanha=new URLSearchParams(location.search).get("campanha");
const tokenConta=()=>localStorage.getItem("allyn_conta_sessao");
const $=id=>document.getElementById(id);
const parametros=()=>({p_token:tokenConta(),p_campanha:campanha});
function el(tag,texto="",classe=""){const e=document.createElement(tag);e.textContent=texto;if(classe)e.className=classe;return e;}
function linkGrimorio(id){return "grimorio.html?"+new URLSearchParams(id?{campanha,personagem:id}:{campanha});}
function romano(n){let v=Math.max(1,Math.floor(Number(n)||1));if(v>1000)return String(v);let r="";for(const [x,s] of [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]])while(v>=x){r+=s;v-=x;}return r;}
function recurso(nome,atual,max,classe,percentual=false){
    const caixa=el("div","","recurso"),rotulo=el("span"),trilho=el("div","","trilho"),barra=el("div","",classe);
    atual=Number(atual)||0;max=Number(max)||0;
    rotulo.append(el("span",nome),el("strong",percentual?atual+"%":atual+"/"+max));
    barra.style.width=(max>0?Math.max(0,Math.min(100,atual/max*100)):0)+"%";
    trilho.append(barra);caixa.append(rotulo,trilho);return caixa;
}
function foto(p){return criarRetratoPersonagem(p);}
function card(p){
    const a=el("article","","personagem"),ident=el("div","","identidade"),dados=el("div");
    dados.append(el("h3",p.nome),el("p","Nível "+romano(p.nivel)),el("p",p.classe||"Sobrevivente"));
    if(p.especializacao)dados.append(el("p",p.especializacao));
    ident.append(foto(p),dados);
    a.append(ident,recurso("Vida",p.vida,p.vidaMax,"vida"),recurso("Sanidade",p.sanidade,p.sanidadeMax,"sanidade"),recurso("Exposição",p.exposicao,100,"exposicao",true));
    const estados=el("div","","condicoes");
    const classes={"Envenenado":"envenenado","Sufocando":"sufocando","Em combustão":"combustao"};
    if(p.condicoes?.length)for(const c of p.condicoes)estados.append(el("span",c,"condicao "+(classes[c]||"")));
    else estados.append(el("span","Sem condições especiais","sem-condicoes"));
    a.append(estados);return a;
}
let ultimaVisao="",consultando=false;
function renderizar(data){
    $("nome-campanha").textContent=data.nome;
    $("descricao-campanha").textContent=data.descricao||"";
    $("rodada").textContent=data.rodada;
    $("quantidade").textContent=data.personagens.length+" personagens";
    const lista=$("personagens");lista.replaceChildren();
    if(!data.personagens.length)lista.append(el("p","Nenhum personagem vinculado à campanha.","vazio"));
    for(const p of data.personagens)lista.append(card(p));
    const meus=$("meus-grimorios");meus.replaceChildren();
    const proprios=data.personagens.filter(p=>p.meu);
    for(const p of proprios){const a=el("a",p.nome+" · Abrir grimório");a.href=linkGrimorio(p.id);meus.append(a);}
    if(!proprios.length){const a=el("a","Criar grimório");a.href=linkGrimorio();meus.append(a);$("vinculos").open=true;}
}
async function atualizar(){
    if(consultando||document.hidden)return;
    if(!campanha||!tokenConta()){location.replace("../sistema/sistema.html");return;}
    consultando=true;
    try{
        const {data,error}=await supabaseClient.rpc("visao_campanha",parametros());
        if(error||!data){
            $("mesa-jogadores").hidden=true;ultimaVisao="";
            $("mensagem").textContent="Não foi possível acessar esta campanha.";
            return;
        }
        $("mensagem").textContent="";$("mesa-jogadores").hidden=false;
        const atual=JSON.stringify(data);
        if(atual!==ultimaVisao){renderizar(data);ultimaVisao=atual;}
    }catch{$("mensagem").textContent="Conexão indisponível. Tentando novamente…";}
    finally{consultando=false;}
}
let vinculando=false;
async function associarGrimorio(p){
    if(vinculando)return false;
    vinculando=true;
    const origem=p.campanha_atual_id;
    try{
        const rpc=origem?"mover_personagem_campanha":"associar_personagem_campanha";
        const params={...parametros(),p_personagem:p.id};
        if(origem)params.p_origem=origem;
        const {data,error}=await supabaseClient.rpc(rpc,params);
        if(error||!data)throw new Error(error?.message||"Não foi possível associar o grimório.");
        $("aviso-vinculo").textContent=origem?"Grimório transferido para esta campanha!":"Grimório vinculado à campanha!";
        await atualizar();
        await listarVinculos();
        return true;
    }catch(e){
        $("aviso-vinculo").textContent=e.message;
        return false;
    }finally{vinculando=false;}
}
function criarOpcaoGrimorio(p){
    const item=el("div","","opcao-grimorio");
    item.append(el("strong",p.nome));
    if(!p.campanha_atual_id){
        const b=el("button","Vincular à campanha");b.type="button";
        b.onclick=async()=>{b.disabled=true;try{await associarGrimorio(p);}finally{b.disabled=false;}};
        item.append(b);
        return item;
    }
    item.append(el("p","Em outra campanha: "+(p.campanha_atual_nome||"Campanha de origem")));
    const mover=el("button","Mover para esta campanha");mover.type="button";
    const confirmar=el("div","","confirmacao-transferencia");confirmar.hidden=true;
    confirmar.append(el("p","O grimório sairá da campanha de origem. Sua ficha, foto e inventário serão preservados; não será criada uma cópia."));
    const sim=el("button","Confirmar transferência"),nao=el("button","Cancelar");
    sim.type=nao.type="button";
    sim.onclick=async()=>{sim.disabled=nao.disabled=true;try{await associarGrimorio(p);}finally{sim.disabled=nao.disabled=false;}};
    nao.onclick=()=>{confirmar.hidden=true;mover.hidden=false;};
    mover.onclick=()=>{mover.hidden=true;confirmar.hidden=false;};
    confirmar.append(sim,nao);item.append(mover,confirmar);
    return item;
}
async function listarVinculos(){
    const lista=$("selecionar-grimorio");
    const {data,error}=await supabaseClient.rpc("listar_grimorios_para_campanha",parametros());
    if(error)throw new Error("Não foi possível consultar seus grimórios.");
    const todos=data||[];
    lista.replaceChildren();
    const disponiveis=todos.filter(p=>p.campanha_atual_id!==campanha);
    for(const p of disponiveis)lista.append(criarOpcaoGrimorio(p));
    if(!disponiveis.length&&!todos.length)lista.append(el("p","Nenhum grimório na sua conta. Use o formulário abaixo.","nota-vinculo"));
    return todos;
}
$("vincular-grimorio").onsubmit=async e=>{
    e.preventDefault();const f=e.currentTarget,b=f.querySelector("button[type=submit]");b.disabled=true;
    const nome=f.elements.nome.value.trim();
    $("aviso-vinculo").textContent="";
    try{
        const {data,error}=await supabaseClient.rpc("vincular_grimorio",{p_token:tokenConta(),p_nome:nome,p_vinculo:f.elements.vinculo.value});
        if(error||!data)throw new Error("Nome ou vínculo inválido, ou grimório já vinculado a outra conta.");
        f.reset();
        const todos=await listarVinculos();
        const p=todos.find(g=>g.nome.toLocaleLowerCase("pt-BR")===nome.toLocaleLowerCase("pt-BR"));
        if(!p){$("aviso-vinculo").textContent="Grimório vinculado à sua conta. Atualize a lista para associá-lo.";return;}
        if(p.campanha_atual_id===campanha){
            $("aviso-vinculo").textContent="Este grimório já está na campanha.";
            await atualizar();
        }else if(!p.campanha_atual_id){
            await associarGrimorio(p);
        }else{
            $("aviso-vinculo").textContent="Este grimório está em "+(p.campanha_atual_nome||"outra campanha")+". Use a opção de transferência acima se quiser movê-lo.";
            $("vinculos").open=true;
        }
    }catch(e){$("aviso-vinculo").textContent=e.message;}finally{b.disabled=false;}
};
(async()=>{await atualizar();if(!$("mesa-jogadores").hidden)await listarVinculos();})().catch(e=>$("aviso-vinculo").textContent=e.message);
setInterval(atualizar,5000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)atualizar();});
