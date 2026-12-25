const campanha = new URLSearchParams(location.search).get("campanha");
const condicoes = ["Envenenado", "Machucado", "Sufocando", "Em combustão", "Morrendo"];
let personagens=[], rodada=0;
let ferramentas={afinidades:{},iniciativa:[],atual:null};
const paineisAbertos=new Map(), motivosRascunho=new Map();
const classesAfinidade=["Acolhedor","Alquimista","Errante","Guardião","Ocultista","Oráculo"];
let salvando=false, consultando=false, iniciado=false;
let ultimaVisao="", consultaAtual=null;
const parametros=()=>({p_token:localStorage.getItem("allyn_conta_sessao"),p_mestre_token:sessionStorage.getItem("allyn_mestre_sessao"),p_campanha:campanha});
const avisoEdicao=document.querySelector(".aviso");

function campoMonitorEmEdicao(){
    const campo=document.activeElement;
    return !!(campo?.matches(".tabela input") && campo.value!==campo.defaultValue || campo?.matches(".ferramenta input, .ferramenta select, .ferramenta textarea"));
}

function bloquearEdicao(bloquear){
    document.querySelectorAll(".indicadores button, .tabela input, .tabela button, .ferramenta input, .ferramenta button, .ferramenta select").forEach(el=>{
        if(bloquear){el.dataset.bloqueioAnterior=String(el.disabled);el.disabled=true;}
        else if(el.dataset.bloqueioAnterior!==undefined){el.disabled=el.dataset.bloqueioAnterior==="true";delete el.dataset.bloqueioAnterior;}
    });
}

function lerMonitor(forcar=false){
    if(consultaAtual)return consultaAtual;
    consultando=true;
    consultaAtual=(async()=>{
    try {
        const {data,error}=await supabaseClient.rpc("monitor_campanha",parametros());
        if(error||!data)throw new Error(error?.message||"Não foi possível atualizar o monitor.");
        data.personagens.sort((a,b)=>a.nome.localeCompare(b.nome)||a.id.localeCompare(b.id));
        const visao=JSON.stringify([data.rodada,data.personagens,data.ferramentas]);
        document.getElementById("nome-campanha").textContent=data.nome;
        const formCampanha=document.getElementById("form-editar-campanha");
        if(formCampanha && !formCampanha.contains(document.activeElement)){
            formCampanha.elements.nome.value=data.nome||"";
            formCampanha.elements.descricao.value=data.descricao||"";
        }
        if(forcar||(!salvando&&!campoMonitorEmEdicao()&&visao!==ultimaVisao)){
            personagens=data.personagens;rodada=data.rodada;ferramentas=data.ferramentas||{afinidades:{},iniciativa:[],atual:null};
            document.getElementById("rodada").textContent=rodada;
            renderizar();
            ultimaVisao=visao;
        }
        if(!iniciado)mostrarCodigo(data.convite_codigo);
        return true;
    } finally {consultando=false;consultaAtual=null;}
    })();
    return consultaAtual;
}

async function editar(rpc,campos){
    if(salvando)return false;
    salvando=true;
    bloquearEdicao(true);
    avisoEdicao.textContent="Salvando…";
    try{
        if(consultaAtual)await consultaAtual.catch(()=>{});
        const {error}=await supabaseClient.rpc(rpc,{...parametros(),...campos});
        if(error)throw new Error(error.message);
        avisoEdicao.textContent="Alteração salva.";
        try {await lerMonitor(true);}
        catch {avisoEdicao.textContent="Alteração salva. Atualizando o monitor…";}
        return true;
    }catch(e){
        avisoEdicao.textContent=e.message||"Não foi possível salvar.";
        renderizar();
        try{await lerMonitor(true);}catch{}
        return false;
    }finally{
        salvando=false;
        bloquearEdicao(false);
        renderIniciativa();
    }
}

function editarPersonagem(p,campo,valor){
    return editar("mestre_editar_personagem",{p_personagem:p.id,p_campo:campo,p_valor:String(valor)});
}


function elemento(tag, texto, classe) {

    const el = document.createElement(tag);

    el.textContent = texto;

    if (classe) el.className = classe;

    return el;

}

function atualizarResumo() {

    document.getElementById("total").textContent = personagens.length;

    document.getElementById("afetados").textContent = personagens.filter(p => p.condicoes.length).length;

}

function criarRecurso(personagem, chave, maximo, cor) {

    const celula = elemento("td", "");

    const controles = elemento("div", "", "controles");

    const menos = elemento("button", "−");

    const valor = elemento("span", "");

    const mais = elemento("button", "+");

    const barra = elemento("div", "", "barra");

    const preenchimento = elemento("div", "", cor);

    barra.append(preenchimento);

    function atualizar() {

        valor.textContent = chave === "exposicao" ? personagem[chave] + "%" : personagem[chave] + "/" + maximo;

        preenchimento.style.width = (100 * personagem[chave] / maximo) + "%";

    }

    menos.onclick = () => editarPersonagem(personagem,chave,-1);
    mais.onclick = () => editarPersonagem(personagem,chave,1);

    controles.append(menos, valor, mais);

    celula.append(controles, barra);

    atualizar();

    return celula;

}

function renderizar() {

    const corpo = document.getElementById("personagens");

    corpo.replaceChildren();

    for (const personagem of personagens) {

        const linha = elemento("tr", "");

        const identidade = elemento("td", "");

        const foto = criarRetratoPersonagem(personagem,"span");

        const dadosIdentidade=elemento("div","","dados-identidade");
        dadosIdentidade.append(elemento("span",personagem.nome,"nome-personagem"));
        const acoes=elemento("div","","acoes-personagem");
        for(const [chave,rotulo] of [["classes","Classes"],["gerenciar","Gerenciar ficha"]]){
            const b=botao(rotulo,()=>{
                if(paineisAbertos.get(personagem.id)===chave)paineisAbertos.delete(personagem.id);
                else paineisAbertos.set(personagem.id,chave);
                renderizar();
            });
            b.setAttribute("aria-expanded",String(paineisAbertos.get(personagem.id)===chave));
            acoes.append(b);
        }
        dadosIdentidade.append(acoes);
        const blocoIdentidade=elemento("div","","identidade-mestre");
        blocoIdentidade.append(foto,dadosIdentidade);
        identidade.append(blocoIdentidade);

        const nivel = elemento("td", "");

        const campoNivel = elemento("input", "");

        campoNivel.type = "number";

        campoNivel.min = 1;

        campoNivel.max = 10;

        campoNivel.defaultValue = String(personagem.nivel);

        campoNivel.onchange = () => editarPersonagem(personagem,"nivel",Math.max(1,Math.min(10,Math.floor(Number(campoNivel.value)||1))));

        nivel.append(campoNivel);

        const classe = elemento("td", "");

        for (const chave of ["classe", "especializacao"]) {

            const campo = elemento("input", "");

            campo.defaultValue = personagem[chave] ?? "";
            campo.maxLength=80;
            campo.disabled=personagem.nivel<5;
            if(campo.disabled)campo.title="Classe e especialização liberadas no nível V.";

            campo.setAttribute("aria-label", chave);

            campo.onchange = () => editarPersonagem(personagem,chave,campo.value.trim());

            classe.append(campo);

        }

        const estados = elemento("td", "", "estados");

        condicoes.forEach((nome, indice) => {

            const botao = elemento("button", nome, "condicao");

            botao.dataset.cor = indice;

            botao.setAttribute("aria-pressed", String(personagem.condicoes.includes(nome)));

            botao.onclick = () => editar("mestre_definir_condicao",{
                p_personagem:personagem.id,
                p_condicao:["envenenado","machucado","sufocando","combustao","morrendo"][indice],
                p_ativa:!personagem.condicoes.includes(nome)
            });

            estados.append(botao);

        });

        linha.append(identidade, nivel, classe);

        linha.append(criarRecurso(personagem, "vida", personagem.vidaMax, "vida"));

        linha.append(criarRecurso(personagem, "sanidade", personagem.sanidadeMax, "sanidade"));

        linha.append(criarRecurso(personagem, "exposicao", 100, "exposicao"));

        linha.append(estados);

        corpo.append(linha);
        const painel=paineisAbertos.get(personagem.id);
        if(painel){
            const abaixo=elemento("tr","","linha-ferramentas");
            const td=elemento("td","","celula-ferramentas");
            td.colSpan=7;
            td.append(painel==="classes"?renderAfinidades(personagem):renderGerenciar(personagem));
            abaixo.append(td);corpo.append(abaixo);
        }

    }

    atualizarResumo();
    renderIniciativa();

}

function botao(rotulo,acao,classe=""){
    const b=elemento("button",rotulo,classe);
    b.type="button"; b.onclick=acao;return b;
}
const executarFerramenta=(acao,dados={})=>editar("mestre_ferramentas",{p_acao:acao,p_dados:dados});

function renderAfinidades(p){
    const painel=elemento("section","","ferramenta afinidades");
    painel.append(elemento("h3","Tendências de classe · "+p.nome));
    const info=ferramentas.afinidades?.[p.id]||{pontos:{},historico:[]};
    const ranking=classesAfinidade.map(classe=>({classe,pontos:Number(info.pontos?.[classe]||0)})).sort((a,b)=>b.pontos-a.pontos);
    const melhores=ranking.filter(x=>x.pontos>0);
    const limite=melhores.length>1?melhores[1].pontos:melhores[0]?.pontos;
    const sugestoes=melhores.filter(x=>x.pontos>=limite);
    painel.append(elemento("p",sugestoes.length?"Tendências em destaque: "+sugestoes.map(x=>x.classe+" ("+x.pontos+")").join(" · "):"Nenhuma tendência registrada.","destaque-afinidade"));
    painel.append(elemento("p",p.nivel<5?"Registre as ações do Sobrevivente até o nível IV. As tendências orientam a escolha no nível V.":"Histórico das ações até o nível IV. A decisão de classe continua com o mestre.","nota-ferramenta"));
    const motivo=elemento("input","");
    motivo.type="text";motivo.maxLength=240;motivo.placeholder="Ação / motivo para a alteração";
    motivo.setAttribute("aria-label","Ação ou motivo");
    motivo.value=motivosRascunho.get(p.id)||"";
    motivo.oninput=()=>motivosRascunho.set(p.id,motivo.value);
    if(p.nivel<5){if(cassAllowed)painel.append(cassLink(p));painel.append(motivo);}
    const grade=elemento("div","","grade-afinidades");
    const max=Math.max(1,...ranking.map(x=>x.pontos));
    for(const classe of classesAfinidade){
        const pontos=Number(info.pontos?.[classe]||0);
        const card=elemento("article","","afinidade-card");
        card.append(elemento("strong",classe));
        const controles=elemento("div","","controles");
        const ajustar=delta=>{
            if(salvando||cassScoring)return;
            if(cassSaving.has(p.id)){avisoEdicao.textContent="Aguarde o vínculo ser salvo.";return;}
            const texto=motivo.value.trim()||(cassAllowed&&cassBindings.has(p.id)?"Registro de afinidade pela mestre · Cass":"");
            if(!texto){motivo.focus();avisoEdicao.textContent=cassAllowed?"Informe o motivo ou vincule o jogador ao Cass.":"Informe o motivo.";return;}
            motivosRascunho.delete(p.id);
            cassAfinidade(p,classe,delta,texto);
        };
        const menos=botao("−",()=>ajustar(-1));menos.disabled=p.nivel>=5||pontos<=0;
        menos.setAttribute("aria-label","Reduzir tendência de "+classe);
        const mais=botao("+",()=>ajustar(1));mais.disabled=p.nivel>=5;
        mais.setAttribute("aria-label","Aumentar tendência de "+classe);
        controles.append(menos,elemento("strong",String(pontos)),mais);
        const barra=elemento("div","","barra");const fill=elemento("div","","exposicao");fill.style.width=(100*pontos/max)+"%";barra.append(fill);
        card.append(controles,barra);grade.append(card);
    }
    painel.append(grade,elemento("h4","Histórico de ações"));
    const historico=elemento("ol","","historico-afinidade");
    for(const registro of [...(info.historico||[])].reverse()){
        const li=elemento("li","");
        li.append(elemento("strong",registro.classe+" "+(registro.delta>0?"+":"")+registro.delta),elemento("span",registro.motivo),elemento("small",new Date(registro.data).toLocaleString("pt-BR")));
        historico.append(li);
    }
    if(!historico.children.length)painel.append(elemento("p","Nenhuma ação registrada.","nota-ferramenta"));
    else painel.append(historico);
    if(cassAllowed)painel.append(cassHistory(p));
    return painel;
}
function renderGerenciar(p){
    const painel=elemento("section","","ferramenta gerenciamento");
    painel.append(elemento("h3","Gerenciar ficha · "+p.nome));
    painel.append(elemento("p","Ajuste os valores-base da ficha. Ao reduzir um máximo, a quantidade atual será limitada ao novo valor."));
    const bases=elemento("div","","form-conteudo-mestre");
    for(const [campo,titulo,valorAtual] of [
        ["vida_maxima","Vida máxima / base",p.vidaMax],
        ["sanidade_maxima","Sanidade máxima / base",p.sanidadeMax]
    ]){
        const grupo=elemento("label",titulo);
        const entrada=elemento("input","");
        entrada.type="number";entrada.min="1";entrada.max="9999";entrada.step="1";
        entrada.value=String(valorAtual);entrada.setAttribute("aria-label",titulo);
        const salvar=botao("Salvar",()=>{
            const n=Number(entrada.value);
            if(!Number.isInteger(n)||n<1||n>9999){alert("Informe um valor entre 1 e 9999.");entrada.value=String(valorAtual);return;}
            salvar.disabled=true;
            editarPersonagem(p,campo,n).finally(()=>salvar.disabled=false);
        });
        grupo.append(entrada,salvar);bases.append(grupo);
    }
    painel.append(bases);
    painel.append(elemento("p","Desvincular remove a ficha somente desta campanha, sem afetar os outros vínculos nem apagar o grimório."));
    painel.append(botao("Desvincular da campanha",()=>{if(confirm("Desvincular "+p.nome+"? As tendências e a entrada na iniciativa desta campanha serão removidas."))executarFerramenta("desvincular",{personagem:p.id});}));
    if(p.podeExcluir){
        const confirmar=elemento("input","");
        confirmar.placeholder="Digite EXCLUIR para confirmar";confirmar.setAttribute("aria-label","Confirmação de exclusão");
        const excluir=botao("Excluir ficha definitivamente",()=>{if(confirmar.value==="EXCLUIR")executarFerramenta("excluir",{personagem:p.id});},"perigo");
        excluir.disabled=true;confirmar.oninput=()=>excluir.disabled=confirmar.value!=="EXCLUIR";
        painel.append(elemento("p","Fichas da sua própria conta podem ser apagadas permanentemente, incluindo inventário e histórico."),confirmar,excluir);
    }else if(p.exclusaoBloqueadaPorCampanhas) painel.append(elemento("p","Esta ficha está vinculada a outras campanhas. Desvincule-a delas antes de excluir definitivamente.","nota-ferramenta"));
    else painel.append(elemento("p","Apenas o dono da ficha pode excluí-la definitivamente.","nota-ferramenta"));
    return painel;
}
function renderIniciativa(){
    const area=document.getElementById("iniciativa-lista");
    const estado=ferramentas.iniciativa||[];
    const lista=estado.filter(e=>!e.personagem||personagens.some(p=>p.id===e.personagem));
    area.replaceChildren();
    const atual=lista.findIndex(e=>e.id===ferramentas.atual);
    document.getElementById("turno-atual").textContent=atual<0?"Iniciativa não iniciada":"Turno de "+(personagens.find(p=>p.id===lista[atual].personagem)?.nome||lista[atual].nome);
    const anterior=document.getElementById("turno-anterior"), proximo=document.getElementById("turno-proximo");
    anterior.disabled=atual<=0;proximo.disabled=!lista.length;
    proximo.textContent=atual<0?"Iniciar iniciativa":atual===lista.length-1?"Próxima rodada":"Próximo turno";
    document.getElementById("iniciativa-limpar").disabled=!estado.length;
    document.getElementById("avancar").disabled=atual>=0;
    document.getElementById("avancar").title=atual>=0?"Avance os turnos pela iniciativa para passar de rodada.":"";
    lista.forEach((e,indice)=>{
        const linha=elemento("li","",indice===atual?"turno-ativo":"");
        const nome=elemento("div","","participante-iniciativa");
        nome.append(elemento("strong",(indice+1)+". "+(personagens.find(p=>p.id===e.personagem)?.nome||e.nome)),elemento("small",e.tipo+(indice===atual?" · Turno atual":"")));
        const valor=elemento("input","");valor.type="number";valor.min=-999;valor.max=999;valor.defaultValue=String(e.valor);valor.setAttribute("aria-label","Iniciativa de "+e.nome);
        valor.onchange=()=>{const n=Number(valor.value);if(valor.value===""||!Number.isInteger(n)||n < -999||n>999){valor.value=String(e.valor);return;}executarFerramenta("iniciativa_editar",{id:e.id,valor:n});};
        linha.append(nome,valor,botao("Remover",()=>executarFerramenta("iniciativa_remover",{id:e.id})));area.append(linha);
    });
    if(!lista.length)area.append(elemento("li","Nenhum participante na iniciativa.","nota-ferramenta"));
    const sel=document.getElementById("iniciativa-personagem"), selecionado=sel.value;
    sel.replaceChildren(new Option("Escolher personagem",""));
    for(const p of personagens.filter(p=>!lista.some(e=>e.personagem===p.id)))sel.add(new Option(p.nome,p.id));
    if([...sel.options].some(o=>o.value===selecionado))sel.value=selecionado;
    document.getElementById("adicionar-jogador").disabled=sel.options.length<=1;
}
const turnoDados=()=>({atual:ferramentas.atual||null,rodada});
document.getElementById("turno-anterior").onclick=()=>executarFerramenta("iniciativa_anterior",turnoDados());
document.getElementById("turno-proximo").onclick=()=>executarFerramenta("iniciativa_proximo",turnoDados());
document.getElementById("iniciativa-limpar").onclick=()=>{if(confirm("Limpar a lista de iniciativa? A rodada e as condições serão mantidas."))executarFerramenta("iniciativa_limpar");};
document.getElementById("resetar-rodada").onclick=()=>{if(confirm("Zerar o contador de rodadas e reiniciar a iniciativa? Vida, sanidade e condições serão mantidas."))executarFerramenta("resetar_rodada",{rodada});};
document.getElementById("form-iniciativa-jogador").onsubmit=e=>{
    e.preventDefault();
    const pessoa=document.getElementById("iniciativa-personagem").value;
    const campo=document.getElementById("iniciativa-valor-jogador");
    if(pessoa&&campo.value!==""&&campo.checkValidity())executarFerramenta("iniciativa_jogador",{personagem:pessoa,valor:Number(campo.value)});
};
document.getElementById("form-iniciativa-npc").onsubmit=e=>{
    e.preventDefault();
    const nome=document.getElementById("iniciativa-nome"),tipo=document.getElementById("iniciativa-tipo"),valor=document.getElementById("iniciativa-valor-npc");
    if(nome.value.trim()&&valor.value!==""&&valor.checkValidity())executarFerramenta("iniciativa_npc",{nome:nome.value.trim(),tipo:tipo.value,valor:Number(valor.value)});
};
document.getElementById("avancar").onclick = () => editar("mestre_avancar_rodada",{p_rodada_esperada:rodada});

const campoCodigo = document.getElementById("codigo-campanha");
const copiarCodigo = document.getElementById("copiar-codigo");
const gerarCodigo = document.getElementById("gerar-codigo");
const avisoConvite = document.getElementById("aviso-convite");
let temporizadorConvite;

function avisarConvite(texto, temporario = false) {
    clearTimeout(temporizadorConvite);
    avisoConvite.textContent = texto;
    if (temporario) temporizadorConvite = setTimeout(() => avisoConvite.textContent = "", 3000);
}

function mostrarCodigo(codigo) {
    campoCodigo.value = codigo || "";
    copiarCodigo.disabled = !codigo;
    gerarCodigo.hidden = Boolean(codigo);
    avisarConvite(codigo ? "" : "O código antigo não pode ser recuperado.");
}

copiarCodigo.onclick = async () => {
    if (!campoCodigo.value) return;
    try {
        await navigator.clipboard.writeText(campoCodigo.value);
        avisarConvite("Código copiado!", true);
    } catch {
        campoCodigo.focus();
        campoCodigo.select();
        try {
            if (!document.execCommand("copy")) throw new Error();
            avisarConvite("Código copiado!", true);
        } catch {
            avisarConvite("Código selecionado. Copie manualmente.");
        }
    }
};

gerarCodigo.onclick = async () => {
    if (!confirm("Gerar um novo código? O convite antigo deixará de funcionar, mas os jogadores já vinculados permanecerão na campanha.")) return;
    gerarCodigo.disabled = true;
    try {
        const {data,error} = await supabaseClient.rpc("gerar_codigo_campanha", {
            p_token: localStorage.getItem("allyn_conta_sessao"),
            p_mestre_token: sessionStorage.getItem("allyn_mestre_sessao"),
            p_campanha: campanha
        });
        if (error || !data) throw new Error();
        mostrarCodigo(data);
        avisarConvite("Novo código gerado.", true);
    } catch {
        avisarConvite("Não foi possível gerar o código. Tente novamente.");
    } finally {
        gerarCodigo.disabled = false;
    }
};

let cassCloud=false,cassAllowed=false;
async function cassRPC(op,x={}){
    const {data,error}=await supabaseClient.rpc("cass_panel",{...parametros(),op,x});
    if(error)throw Error("Não foi possível consultar o Cass. Confira sua sessão de mestre.");
    return data;
}
async function cassRemote(action,fields){
    const result=await cassRPC(action,fields);
    if(action==="history-audio"){
        if(!result?.audio)throw Error("Trecho indisponível.");
        return {audio:new Blob([Uint8Array.from(atob(result.audio),c=>c.charCodeAt(0))],{type:"audio/wav"})};
    }
    if(["state","history","bind"].includes(action))return result;
    if(!result?.id)throw Error("Cass indisponível.");
    const until=Date.now()+18000;
    while(Date.now()<until){
        await new Promise(resolve=>setTimeout(resolve,500));
        const reply=await cassRPC("result",{id:result.id});
        if(reply?.error)throw Error(reply.error);
        if(reply)return reply;
    }
    throw Error("Sem confirmação do Cass. Confira o estado e o histórico.");
}
async function cassDetect(){
    if(cassWindow||cassCloud)return;
    try{
        const state=await cassRPC("state");
        if(!state?.allowed||cassWindow)return;
        cassAllowed=true;
        avisoEdicao.after(cassUI);
        if(!state.configured)return;
        cassCloud=true;
        cassConnect.textContent="Atualizar Cass";
        cassPoll();
    }catch{}
}

const CASS_ORIGIN="http://127.0.0.1:37831", CASS_LAUNCHER="http://127.0.0.1:37830";
let cassWindow=null,cassPlayers=[],cassOnline=false,cassBridgeReady=false,cassLaunchTimer=null,cassStarting=false;
const cassRequests=new Map(),cassBindings=new Map();
const cassStorageKey="allyn_cass_vinculos_"+campanha;
try{for(const [k,v] of Object.entries(JSON.parse(localStorage.getItem(cassStorageKey)||sessionStorage.getItem(cassStorageKey)||"{}")))cassBindings.set(k,v);}catch{}
const cassUI=document.createElement("section");
cassUI.className="ferramenta";
cassUI.append(elemento("h3","Cass · Discord"));
const cassConnect=botao("Ligar Cass",()=>{
    if(!cassAllowed)return;
    if(cassCloud){cassPoll();return;}
    if(cassBridgeReady&&cassWindow&&!cassWindow.closed){cassPoll();return;}
    cassBridgeReady=false;cassOnline=false;cassPlayers=[];cassRoster();
    cassWindow=window.open(CASS_LAUNCHER+"/","CassAllynLocal","popup,width=560,height=300");
    if(!cassWindow){cassStatus.textContent="Permita a abertura da janela de conexão do Cass.";return;}
    cassStatus.textContent="Ligando o Cass no seu computador…";
    clearTimeout(cassLaunchTimer);
    cassLaunchTimer=setTimeout(()=>{if(!cassBridgeReady)cassStatus.textContent="Não foi possível abrir o Cass. Instale a conexão local uma única vez ou confira o arquivo iniciador.log.";},10000);
});
const cassStart=botao("Iniciar captura",async()=>{
    if(!cassOnline||cassStarting)return;
    cassStarting=true;cassStart.disabled=true;
    cassEventStatus.textContent="Entrando no canal de voz da mestre…";
    try{await cassRequest("start");cassEventStatus.textContent="Sessão solicitada. Aguarde a conexão do Discord.";}
    catch(e){cassEventStatus.textContent=e.message;}
    finally{cassStarting=false;cassPoll();}
});
const cassStop=botao("Encerrar captura",async()=>{
    if(!cassOnline)return;
    cassStop.disabled=true;
    try{await cassRequest("stop");cassEventStatus.textContent="Captura encerrada.";}
    catch(e){cassEventStatus.textContent=e.message;}
    finally{cassPoll();}
});
cassStart.disabled=true;cassStop.disabled=true;
const cassStatus=elemento("p","Cass desligado. Clique em Ligar Cass. A pontuação normal continua disponível.");
cassStatus.setAttribute("role","status");
const cassEventStatus=elemento("p","");
cassEventStatus.setAttribute("role","status");
const cassNotice=elemento("a","Abrir aceite no Discord");
cassNotice.target="_blank";cassNotice.rel="noopener noreferrer";
let cassNoticeId="",cassResending=false;
const cassResend=botao("Reenviar aceite no Discord",async()=>{
    if(!cassNoticeId||cassResending)return;
    cassResending=true;cassResend.disabled=true;
    try{
        const reply=await cassRequest("start",{resend:cassNoticeId});
        if(!reply.noticeUrl)throw Error("Reenvio não confirmado. Use /cass-voz no Discord.");
        cassShowNotice(reply.noticeUrl);
        cassEventStatus.textContent="Aviso reenviado no chat da chamada.";
    }catch(e){cassEventStatus.textContent=e.message;}
    finally{cassResending=false;cassResend.disabled=false;cassPoll();}
});
function cassShowNotice(url){
    const match=/^https:\/\/discord\.com\/channels\/\d+\/\d+\/(\d+)$/.exec(url||"");
    cassNoticeId=match?match[1]:"";
    cassNotice.hidden=cassResend.hidden=!match;
    if(match)cassNotice.href=url;
}
cassShowNotice();
let cassSelfBusy=false;
async function cassSetSelfVoice(feedback=cassEventStatus){
    if(cassSelfBusy||!cassNoticeId)return;
    const me=cassPlayers.find(p=>p.isMaster);
    if(!me)return;
    const allow=!me.authorized;
    cassSelfBusy=true;cassShowSelf();cassRoster();
    feedback.textContent="Habilitando…";
    try{
        const reply=await cassRequest("start",{selfVoice:allow,noticeId:cassNoticeId});
        if(!reply.ok||reply.authorized!==allow)throw Error("Alteração não confirmada.");
        me.authorized=allow;
        if(!allow){me.capturing=false;me.audioRecent=false;}
        feedback.textContent=allow?"Sua voz foi habilitada. Fale alguns segundos antes de marcar o ponto.":"Sua voz foi desativada.";
    }catch(e){feedback.textContent=e.message;}
    finally{cassSelfBusy=false;cassShowSelf();cassRoster();cassPoll();}
}
const cassSelfVoice=botao("Habilitar minha voz",()=>cassSetSelfVoice());
cassSelfVoice.hidden=true;
function cassShowSelf(){
    const me=cassPlayers.find(p=>p.isMaster);
    cassSelfVoice.hidden=!(cassOnline&&cassActive&&cassNoticeId&&me);
    cassSelfVoice.textContent=me?.authorized?"Desativar minha voz":"Habilitar minha voz";
    cassSelfVoice.disabled=cassSelfBusy;
}
cassUI.append(cassConnect,cassStart,cassStop,cassStatus,cassNotice,cassResend,cassSelfVoice,cassEventStatus);
function cassRequest(action,fields={}){
    if(!cassAllowed)return Promise.reject(Error("Cass indisponível."));
    if(cassCloud)return cassRemote(action,fields);
    return new Promise((resolve,reject)=>{
        if(!cassWindow||cassWindow.closed)return reject(Error("Cass não conectado."));
        const request=crypto.randomUUID();
        const timer=setTimeout(()=>{cassRequests.delete(request);reject(Error("Cass não respondeu."));},["history","history-audio","start"].includes(action)?10000:3000);
        cassRequests.set(request,{resolve,reject,timer});
        cassWindow.postMessage({app:"allyn-cass",request,action,fields},CASS_ORIGIN);
    });
}
window.addEventListener("message",e=>{
    if(!cassAllowed||!cassWindow||e.source!==cassWindow)return;
    if(e.origin===CASS_LAUNCHER&&e.data?.app==="cass-launcher"&&e.data.status==="ready"){
        cassWindow.postMessage({app:"allyn-launcher",action:"start"},CASS_LAUNCHER);
        cassStatus.textContent="Iniciador conectado. Abrindo Cass…";
        clearTimeout(cassLaunchTimer);cassLaunchTimer=setTimeout(()=>{if(!cassBridgeReady)cassStatus.textContent="O Cass não abriu. Confira cass.log na pasta do bot.";},50000);return;
    }
    if(e.origin!==CASS_ORIGIN)return;
    if(e.data?.app==="cass-bridge"&&e.data.status==="ready"){
        cassBridgeReady=true;clearTimeout(cassLaunchTimer);cassPoll();return;
    }
    if(e.data?.app!=="cass-allyn")return;
    const p=cassRequests.get(e.data.request);if(!p)return;
    cassRequests.delete(e.data.request);clearTimeout(p.timer);
    if(e.data.ok)p.resolve(e.data);else p.reject(Error(e.data.error||"Cass indisponível."));
});
const cassSaving=new Set();
let cassRevision=0,cassActive=false;
function cassFill(select){
    if(cassSaving.has(select.dataset.cassPersonagem))return;
    const id=select.dataset.cassPersonagem,linked=cassBindings.get(id)||"";
    select.replaceChildren(new Option(cassOnline&&!cassPlayers.length&&!linked?"Entre no canal de voz com os jogadores":"Selecione o jogador do Discord",""));
    for(const p of cassPlayers)select.add(new Option(p.name+(p.capturing===false?" (sem captura)":""),p.id));
    if(linked&&!cassPlayers.some(p=>p.id===linked))select.add(new Option("Jogador vinculado (fora do canal)",linked));
    select.value=linked;select.disabled=!cassOnline;
    const player=cassPlayers.find(p=>p.id===linked);
    if(select.selfVoice){
        select.selfVoice.hidden=!(cassCloud&&cassOnline&&cassActive&&cassNoticeId&&player?.isMaster);
        select.selfVoice.disabled=cassSelfBusy;
        select.selfVoice.textContent=player?.authorized?"Desativar minha voz":"Habilitar minha voz";
    }
    select.voiceHint.textContent=!player||!cassCloud?"":!cassActive?"Para gravar, clique em Iniciar captura.":player.capturing?(player.audioRecent?"Áudio recebido nos últimos 30 segundos. Pode marcar o ponto.":"Voz habilitada. Aguardando áudio do Discord."):player.authorized?"Voz autorizada. Aguardando conexão de áudio.":player.isMaster?"Habilite sua voz para gravar.":"Sem áudio. No chat da chamada, o jogador pode tocar em Autorizar voz (uma vez) ou usar /cass-voz. O ponto será salvo mesmo sem áudio.";
}
function cassRoster(){
    document.querySelectorAll("select[data-cass-personagem]").forEach(cassFill);
}
let cassPolling=false;
async function cassPoll(){
    if(cassPolling||(!cassCloud&&(!cassWindow||!cassBridgeReady)))return;
    if(!cassCloud&&cassWindow.closed){cassBridgeReady=false;cassOnline=false;cassPlayers=[];cassStart.disabled=cassStop.disabled=true;cassRoster();cassHistoryPoll();cassStatus.textContent="Conexão fechada. Clique em Ligar Cass para reabrir.";return;}
    cassPolling=true;
    try{
        const revision=cassRevision;
        const result=await cassRequest("state");
        if(revision!==cassRevision||cassSaving.size)return;
        if(cassCloud){
            const bindings=Object.entries(result.bindings||{});
            if(JSON.stringify(bindings)!==JSON.stringify([...cassBindings])){
                cassBindings.clear();
                bindings.forEach(([id,value])=>cassBindings.set(id,value));
                cassRoster();
            }
            if(!result.online){
                cassOnline=false;cassPlayers=[];cassStart.disabled=cassStop.disabled=true;
                cassStatus.textContent="Cass offline · histórico na nuvem disponível. Pontos sem áudio.";
                cassRoster();return;
            }
        }
        const next=Array.isArray(result.players)?result.players:[];
        const changed=!cassOnline||cassActive!==!!result.active||JSON.stringify(cassPlayers)!==JSON.stringify(next);
        cassActive=!!result.active;
        const prevNotice=cassNoticeId;
        if(!cassResending)cassShowNotice(cassActive?result.noticeUrl:null);
        cassOnline=true;cassPlayers=next;cassStatus.textContent="Cass conectado · "+result.status;
        if(result.ready&&!next.length)cassStatus.textContent+=" Entre no mesmo canal de voz dos jogadores e aguarde alguns segundos. A lista funciona sem iniciar a captura.";
        cassStart.disabled=!result.ready||result.active||result.starting||cassStarting;
        cassStop.disabled=!result.active&&!result.starting;
        if(changed||prevNotice!==cassNoticeId)cassRoster();
    }catch(e){
        const changed=cassOnline;cassOnline=false;cassPlayers=[];
        cassBridgeReady=false;cassStart.disabled=cassStop.disabled=true;
        cassStatus.textContent="Cass indisponível. Confira a conexão.";
        if(changed)cassRoster();
    }finally{if(!cassOnline)cassShowNotice();cassShowSelf();cassPolling=false;cassHistoryPoll();}
}
setInterval(()=>{if(!document.hidden)cassPoll();},2500);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)cassPoll();});
function cassLink(p){
    const label=elemento("label","Jogador no Discord");
    const select=document.createElement("select");
    select.dataset.cassPersonagem=p.id;select.setAttribute("aria-label","Jogador no Discord de "+p.nome);
    const feedback=elemento("small","","nota-ferramenta");
    feedback.setAttribute("role","status");
    select.voiceHint=elemento("small","","nota-ferramenta");
    select.selfVoice=botao("Habilitar minha voz",()=>cassSetSelfVoice(feedback));
    cassFill(select);
    select.onchange=async()=>{
        if(cassCloud){
            const usuario=select.value;
            if(cassSaving.has(p.id))return;
            cassSaving.add(p.id);cassRevision++;
            select.disabled=true;feedback.textContent="Salvando…";
            try{
                const saved=await cassRPC("bind",{personagemId:p.id,usuario});
                if(!saved?.ok)throw Error("O Cass não confirmou o vínculo. Tente novamente.");
                if(usuario)cassBindings.set(p.id,usuario);else cassBindings.delete(p.id);
                feedback.textContent=usuario?"Vínculo salvo na campanha.":"Vínculo removido.";
            }catch(e){feedback.textContent=e.message;}
            finally{cassSaving.delete(p.id);cassRevision++;cassFill(select);cassPoll();}
            return;
        }
        if(select.value)cassBindings.set(p.id,select.value);else cassBindings.delete(p.id);
        try{localStorage.setItem(cassStorageKey,JSON.stringify(Object.fromEntries(cassBindings)));}catch{}
    };
    const wrap=elemento("div","");
    label.append(select);
    wrap.append(label,select.selfVoice,feedback,select.voiceHint);
    return wrap;
}
async function cassAfinidade(p,classe,delta,motivo){
    if(salvando||cassScoring)return;
    cassScoring=true;
    const usuario=cassBindings.get(p.id),linked=cassOnline&&usuario&&cassPlayers.some(x=>x.id===usuario&&x.capturing!==false);
    const fields={eventId:crypto.randomUUID(),usuario,personagemId:p.id,personagem:p.nome,campanha,classe,delta,motivo};
    let prepared=false,warning="";
    try{
        if(linked){
            try{await cassRequest("prepare",fields);prepared=true;}catch(e){warning=e.message;}
        }else if(cassOnline){warning=usuario?"Voz desligada ou jogador fora do canal.":"Ficha sem vínculo com o Discord.";}
        const ok=await executarFerramenta("afinidade",{personagem:p.id,classe,delta,motivo});
        if(!ok){
            if(prepared)await cassRequest("abort",fields).catch(()=>{});
            cassEventStatus.textContent="Ponto não salvo; nenhum registro de voz foi confirmado.";
            return;
        }
        if(prepared){
            try{await cassRequest("commit",fields);cassHistoryPoll();cassEventStatus.textContent="Ponto salvo e trecho registrado · "+p.nome+" · "+classe+" "+(delta>0?"+":"")+delta+".";}
            catch(e){cassEventStatus.textContent="Ponto salvo, mas o Cass não confirmou o áudio: "+e.message;}
        }else cassEventStatus.textContent="Ponto salvo sem gravação"+(warning?": "+warning:".");
    }finally{cassScoring=false;}
}
let cassScoring=false;

/* Histórico de voz privado, consultado no Cass por campanha e ficha. */
function cassHistory(p){
    const section=elemento("section","","cass-historico");
    section.dataset.cassHistory=p.id;
    section.append(elemento("h4","Gravações das ações"));
    const status=elemento("p","Conecte o Cass para consultar o histórico de voz.","nota-ferramenta");
    status.setAttribute("role","status");
    const list=elemento("ol","","historico-afinidade");
    const paging=elemento("div","","controles");
    const prev=botao("Mais recentes",()=>{section.offset=Math.max(0,section.offset-30);cassHistoryRefresh(section);});
    const next=botao("Mais antigas",()=>{section.offset+=30;cassHistoryRefresh(section);});
    prev.disabled=true;next.disabled=true;
    paging.append(prev,next);
    section.append(status,list,paging);
    section.offset=0;section.historyUI={status,list,prev,next};
    return section;
}
async function cassHistoryRefresh(section){
    if(!section?.isConnected||section.fetching)return;
    const {status,list,prev,next}=section.historyUI;
    if(!cassOnline&&!cassCloud){
        status.textContent="Conecte o Cass para consultar o histórico de voz.";
        prev.disabled=next.disabled=true;
        return;
    }
    const offset=section.offset;
    section.fetching=true;
    try{
        const result=await cassRequest("history",{campanha,personagemId:section.dataset.cassHistory,offset});
        if(!section.isConnected||section.offset!==offset)return;
        const records=Array.isArray(result.records)?result.records:[];
        const total=Number(result.total)||0;
        status.textContent=total?(offset+1)+"–"+Math.min(offset+records.length,total)+" de "+total+" gravações privadas":"Nenhuma gravação registrada para esta ficha.";
        prev.disabled=offset===0;next.disabled=offset+records.length>=total;
        const version=JSON.stringify(records);
        if(section.historyVersion===version)return;
        section.historyVersion=version;
        const old=new Map([...list.children].map(n=>[n.dataset.id,n]));
        const items=[];
        for(const r of records){
            let li=old.get(r.id);
            if(!li){
                li=elemento("li","");li.dataset.id=r.id;
                li.heading=elemento("strong","");
                li.meta=elemento("small","");
                li.transcript=elemento("p","");
                li.transcript.style.whiteSpace="pre-wrap";
                li.transcript.style.overflowWrap="anywhere";
                li.playback=document.createElement("audio");
                li.playback.controls=true;li.playback.hidden=true;li.playback.style.width="100%";
                li.listen=botao("Ouvir trecho",async()=>{
                    li.listen.disabled=true;
                    try{
                        if(!li.playback.src){
                            const answer=await cassRequest("history-audio",{campanha,personagemId:section.dataset.cassHistory,eventId:r.id});
                            if(!(answer.audio instanceof Blob)||answer.audio.type!=="audio/wav")throw Error("Resposta de áudio inválida.");
                            li.playback.src=URL.createObjectURL(answer.audio);
                        }
                        li.playback.hidden=false;
                        await li.playback.play();
                    }catch(e){li.listen.title=e.message;status.textContent="Não foi possível ouvir o trecho: "+e.message;}
                    finally{li.listen.disabled=false;}
                });
                li.append(li.heading,li.meta,li.transcript,li.listen,li.playback);
            }
            li.heading.textContent=r.classe+" "+(r.pontos>0?"+":"")+r.pontos+(r.jogador?" · "+r.jogador:"");
            li.meta.textContent=new Date(r.quando).toLocaleString("pt-BR")+" · "+(r.aviso||"Gravado");
            li.transcript.textContent=r.texto||(r.busy?"Transcrevendo…":"Transcrição não disponível.");
            li.listen.disabled=!r.hasAudio;
            old.delete(r.id);items.push(li);
        }
        for(const li of old.values()){
            if(li.playback?.src)URL.revokeObjectURL(li.playback.src);
            li.remove();
        }
        // Não recriar o elemento de áudio quando a transcrição ou o status mudar.
        for(let i=0;i<items.length;i++){if(list.children[i]!==items[i])list.insertBefore(items[i],list.children[i]||null);}
    }catch(e){status.textContent="Histórico indisponível: "+e.message;prev.disabled=next.disabled=true;}
    finally{section.fetching=false;if(section.isConnected&&section.offset!==offset)cassHistoryRefresh(section);}
}
function cassHistoryPoll(){
    document.querySelectorAll("[data-cass-history]").forEach(cassHistoryRefresh);
}


async function iniciar(){
    await cassDetect();
    await lerMonitor(true);
    await carregarConteudoMestre();
    iniciado=true;
    avisoEdicao.textContent="";
    document.querySelector("main").hidden=false;
    setInterval(async()=>{
        if(salvando||consultando||document.hidden||campoMonitorEmEdicao())return;
        try{await lerMonitor();await carregarConteudoMestre();}
        catch(e){avisoEdicao.textContent="Não foi possível atualizar o monitor.";}
    },5000);
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&iniciado&&!salvando)lerMonitor().catch(()=>{});});
iniciar().catch(()=>{alert("Selecione uma campanha e desbloqueie a área do mestre.");location.replace("../sistema/sistema.html");});


// =========================================
// CALENDÁRIO, NPCs E ANOTAÇÕES DA CAMPANHA
// =========================================
let conteudoMestre={eventos:[],npcs:[],anotacoes:[]}, editandoConteudo=null;

const npcAtributos=["Força","Destreza","Constituição","Inteligência","Presença","Ocultismo"];
const npcPericias=["Acrobacia","Alquimia","Armas brancas","Atletismo","Atuação","Briga","Ciências naturais","Enganação","Erudição","Etiqueta","Furtividade","História","Intimidação física","Investigação","Liderança","Medicina","Percepção sobrenatural","Persuasão","Pontaria","Presságios","Prestidigitação","Resistência","Rituais","Simbologia","Sobrevivência física","Tradições esotéricas"];
const npcForm=document.getElementById("form-npc-mestre");
let npcEditando=null,npcSalvando=false,npcUltimaLista=null;
const npcCampos=[["nivel","Nível",1,999,1],["vida","Vida atual",0,9999,1],["vidaMax","Vida máxima",1,9999,1],["sanidade","Sanidade atual",0,9999,1],["sanidadeMax","Sanidade máxima",1,9999,1],["exposicao","Exposição (%)",0,100,0]];
function npcCampo(pai,nome,rotulo,min,max,padrao){
 const label=elemento("label",rotulo),input=elemento("input","");
 input.type="number";input.name=nome;input.min=min;input.max=max;input.step=1;input.required=true;input.defaultValue=String(padrao);label.append(input);pai.append(label);
}
function npcGrupo(titulo){
 const campo=elemento("fieldset","","npc-ficha-grupo"),grade=elemento("div","","npc-ficha-grade");
 campo.append(elemento("legend",titulo),grade);return {campo,grade};
}
const npcFicha=elemento("div","","npc-ficha");
const nr=npcGrupo("Recursos");npcCampos.forEach(args=>npcCampo(nr.grade,...args));
const na=npcGrupo("Atributos");npcAtributos.forEach((a,i)=>npcCampo(na.grade,"at"+i,a,-10,30,0));
const np=npcGrupo("Perícias — bônus");
npcPericias.forEach((p,i)=>{const label=elemento("label",p),sel=elemento("select","");sel.name="pe"+i;for(const [val,txt] of [[0,"Sem bônus"],[3,"Treinado (+3)"],[6,"Proficiente (+6)"],[10,"Mestre (+10)"]])sel.add(new Option(txt,String(val)));label.append(sel);np.grade.append(label);});
const detalhes=elemento("details","");detalhes.append(elemento("summary","Perícias"),np.campo);
const hab=elemento("label","Ataques, habilidades e dados de dano"),habText=elemento("textarea","");
habText.name="habilidades";habText.rows=3;habText.maxLength=10000;habText.placeholder="Ex.: Garras — 1d6+2; resistência a magia...";hab.append(habText);
const cancelNpc=botao("Cancelar edição",()=>resetNpc());cancelNpc.type="button";cancelNpc.hidden=true;
const npcStatus=elemento("p","","nota-ferramenta");npcStatus.setAttribute("role","status");
npcFicha.append(nr.campo,na.campo,detalhes,hab,cancelNpc,npcStatus);
npcForm.insertBefore(npcFicha,npcForm.querySelector("button[type=submit]"));
const npcRoll=elemento("div","","npc-rolagem");npcRoll.setAttribute("role","status");
npcRoll.textContent="Rolagens privadas aparecerão aqui.";
document.getElementById("lista-npcs-mestre").before(npcRoll);
function npcDados(n){return n.atributos?.ficha||{};}
function resetNpc(){npcEditando=null;npcForm.reset();npcForm.querySelector("button[type=submit]").textContent="Cadastrar NPC / inimigo";cancelNpc.hidden=true;}
function editarNpc(n){
 if(npcSalvando)return;
 npcEditando=n;const d=npcDados(n);npcForm.elements.nome.value=n.nome;npcForm.elements.tipo.value=n.tipo;npcForm.elements.descricao.value=n.descricao||"";npcForm.elements.anotacoes.value=n.anotacoes||"";
 npcCampos.forEach(([k,,, ,padrao])=>npcForm.elements[k].value=d[k]??padrao);
 npcAtributos.forEach((a,i)=>npcForm.elements["at"+i].value=d.atributos?.[a]??0);
 npcPericias.forEach((p,i)=>npcForm.elements["pe"+i].value=String(d.pericias?.[p]??0));
 habText.value=d.habilidades||"";cancelNpc.hidden=false;npcStatus.textContent="Editando "+n.nome;npcForm.querySelector("button[type=submit]").textContent="Salvar ficha";npcForm.scrollIntoView({behavior:"smooth",block:"start"});
}
function coletarNpc(){
 const f=npcForm.elements,d={atributos:{},pericias:{},habilidades:habText.value};
 npcCampos.forEach(([k])=>d[k]=Number(f[k].value));
 npcAtributos.forEach((a,i)=>d.atributos[a]=Number(f["at"+i].value));
 npcPericias.forEach((p,i)=>d.pericias[p]=Number(f["pe"+i].value));
 if(d.vida>d.vidaMax||d.sanidade>d.sanidadeMax)throw Error("Vida e sanidade atuais não podem ultrapassar o máximo.");
 return {...(npcEditando?.atributos||{}),ficha:d};
}
function rolarNpcDados(q,l,b){return Array.from({length:q},()=>1+Math.floor(Math.random()*l)).map(n=>({dado:n,total:n+b}));}
function fichaNpc(n){
 const d=npcDados(n),card=caixaConteudo(n.nome+" · "+n.tipo,n.descricao||"",[
  {label:"Editar ficha",fn:()=>editarNpc(n)},
  {label:"Excluir",fn:async()=>{if(npcSalvando)return;await excluirConteudo("mestre_npc_excluir",n.id);if(npcEditando?.id===n.id&&!conteudoMestre.npcs.some(x=>x.id===n.id))resetNpc();}}
 ]);
 if(!n.atributos?.ficha){card.append(elemento("p","Ficha ainda sem atributos. Clique em Editar ficha.","nota-ferramenta"));if(n.anotacoes)card.append(elemento("p",n.anotacoes));return card;}
 card.append(elemento("p","Nível "+d.nivel+" · Vida "+d.vida+"/"+d.vidaMax+" · Sanidade "+d.sanidade+"/"+d.sanidadeMax+" · Exposição "+d.exposicao+"%"));
 card.append(elemento("p",npcAtributos.map(a=>a+" "+(d.atributos?.[a]??0)).join(" · ")));
 const info=elemento("details","");info.append(elemento("summary","Perícias, habilidades e anotações"));
 const treinadas=npcPericias.filter(p=>d.pericias?.[p]).map(p=>p+" +"+d.pericias[p]);
 info.append(elemento("p",treinadas.join(" · ")||"Nenhuma perícia com bônus."));if(d.habilidades)info.append(elemento("p",d.habilidades));if(n.anotacoes)info.append(elemento("p",n.anotacoes));card.append(info);
 const roll=elemento("div","","npc-ficha-grade npc-rolagem-controles");
 const qtd=elemento("label","Quantidade"),q=elemento("input","");q.type="number";q.min=1;q.max=20;q.value=1;qtd.append(q);
 const lados=elemento("label","Dado"),l=elemento("select","");[4,6,8,10,12,20,100].forEach(x=>l.add(new Option("d"+x,String(x))));l.value="20";lados.append(l);
 const bonusLabel=elemento("label","Bônus de perícia"),sel=elemento("select","");sel.add(new Option("Nenhum","0"));npcPericias.filter(p=>d.pericias?.[p]).forEach(p=>sel.add(new Option(p+" +"+d.pericias[p],String(d.pericias[p]))));bonusLabel.append(sel);
 const extraLabel=elemento("label","Outro modificador"),extra=elemento("input","");extra.type="number";extra.min=-999;extra.max=999;extra.step=1;extra.value=0;extraLabel.append(extra);
 const btn=botao("Rolar dados",()=>{if(!q.checkValidity()||!extra.checkValidity()||!q.value||!extra.value)return;const b=Number(sel.value)+Number(extra.value),r=rolarNpcDados(Number(q.value),Number(l.value),b);npcRoll.textContent=n.nome+" · "+q.value+"d"+l.value+" · "+r.map(x=>x.dado+(b?" → "+x.total:"")).join(" / ")+(b?" (modificador "+(b>0?"+":"")+b+")":"")+" · Cada dado exibido separadamente.";npcRoll.scrollIntoView({block:"nearest"});});btn.type="button";
 roll.append(qtd,lados,bonusLabel,extraLabel,btn);card.append(roll);return card;
}

const paramsMestre=()=>({p_token:localStorage.getItem("allyn_conta_sessao"),p_mestre_token:sessionStorage.getItem("allyn_mestre_sessao"),p_campanha:campanha});
async function carregarConteudoMestre(){
 const {data,error}=await supabaseClient.rpc("mestre_painel_conteudo",paramsMestre());
 if(error||!data)throw new Error(error?.message||"Não foi possível carregar os registros da campanha.");
 conteudoMestre=data;
 const dataAtual=document.getElementById("data-atual-campanha");
 if(dataAtual && document.activeElement!==dataAtual)dataAtual.value=data.data_atual||"";
 renderConteudoMestre();
}
function caixaConteudo(titulo,descricao,acoes=[]){
 const card=elemento("article","","registro-conteudo");card.append(elemento("h3",titulo));
 if(descricao)card.append(elemento("p",descricao));
 const botoes=elemento("div","","acoes-registro");acoes.forEach(a=>botoes.append(botao(a.label,a.fn)));
 if(acoes.length)card.append(botoes);return card;
}
function renderConteudoMestre(){
 const eventos=document.getElementById("lista-eventos-mestre"),npcs=document.getElementById("lista-npcs-mestre"),notas=document.getElementById("lista-anotacoes-mestre");
 eventos.replaceChildren();notas.replaceChildren();
 conteudoMestre.eventos.forEach(e=>eventos.append(caixaConteudo(e.titulo,e.data_evento+" · "+e.categoria+" · "+e.status+(e.visivel?" · visível aos jogadores":" · privado"),[
  {label:"Editar",fn:()=>prepararEdicao("evento",e)},
  {label:"Excluir",fn:()=>excluirConteudo("mestre_evento_excluir",e.id)}
 ])));
 const chaveNpc=JSON.stringify(conteudoMestre.npcs);
 if(chaveNpc!==npcUltimaLista){npcs.replaceChildren();conteudoMestre.npcs.forEach(n=>npcs.append(fichaNpc(n)));npcUltimaLista=chaveNpc;}
 conteudoMestre.anotacoes.forEach(a=>notas.append(caixaConteudo(a.titulo+" · "+a.categoria,a.conteudo,[
  {label:"Editar",fn:()=>prepararEdicao("anotacao",a)},
  {label:"Excluir",fn:()=>excluirConteudo("mestre_anotacao_excluir",a.id)}
 ])));
 if(!eventos.children.length)eventos.append(elemento("p","Nenhum evento cadastrado.","nota-ferramenta"));
 if(!npcs.children.length)npcs.append(elemento("p","Nenhum NPC ou inimigo cadastrado.","nota-ferramenta"));
 if(!notas.children.length)notas.append(elemento("p","Nenhuma anotação cadastrada.","nota-ferramenta"));
}
function prepararEdicao(tipo,item){
 editandoConteudo={tipo,id:item.id};
 const formId=tipo==="evento"?"form-evento-mestre":tipo==="npc"?"form-npc-mestre":"form-anotacao-mestre";
 const f=document.getElementById(formId);
 if(tipo==="evento"){f.elements.titulo.value=item.titulo;f.elements.data.value=item.data_evento;f.elements.categoria.value=item.categoria;f.elements.status.value=item.status;f.elements.descricao.value=item.descricao||"";f.elements.visivel.checked=!!item.visivel;}
 if(tipo==="npc"){f.elements.nome.value=item.nome;f.elements.tipo.value=item.tipo;f.elements.descricao.value=item.descricao||"";f.elements.anotacoes.value=item.anotacoes||"";}
 if(tipo==="anotacao"){f.elements.titulo.value=item.titulo;f.elements.categoria.value=item.categoria;f.elements.conteudo.value=item.conteudo||"";}
 f.querySelector("button[type=submit]").textContent="Atualizar registro";
 f.scrollIntoView({behavior:"smooth",block:"center"});
}
function limparEdicao(form){
 editandoConteudo=null;form.reset();
 const b=form.querySelector("button[type=submit]");
 if(b)b.textContent=form.id==="form-evento-mestre"?"Publicar no calendário":form.id==="form-npc-mestre"?"Cadastrar NPC / inimigo":"Salvar anotação";
 if(form.id==="form-evento-mestre")form.elements.visivel.checked=true;
}
async function excluirConteudo(rpc,id){
 if(!confirm("Excluir este registro?"))return;
 const {error}=await supabaseClient.rpc(rpc,{...paramsMestre(),p_id:id});
 if(error){avisoEdicao.textContent=error.message;return;}
 await carregarConteudoMestre();
}
document.getElementById("form-evento-mestre").onsubmit=async e=>{
 e.preventDefault();const f=e.currentTarget,b=f.querySelector("button[type=submit]");b.disabled=true;
 try{
  const {error}=await supabaseClient.rpc("mestre_evento_salvar",{...paramsMestre(),p_id:editandoConteudo?.tipo==="evento"?editandoConteudo.id:null,p_titulo:f.elements.titulo.value,p_descricao:f.elements.descricao.value,p_data:f.elements.data.value,p_categoria:f.elements.categoria.value,p_status:f.elements.status.value,p_visivel:f.elements.visivel.checked});
  if(error)throw error;limparEdicao(f);await carregarConteudoMestre();
 }catch(err){avisoEdicao.textContent=err.message;}finally{b.disabled=false;}
};
npcForm.onsubmit=async e=>{
 e.preventDefault();if(npcSalvando)return;const f=e.currentTarget,b=f.querySelector("button[type=submit]");npcSalvando=true;b.disabled=true;npcStatus.textContent="Salvando ficha…";
 try{
  const atributos=coletarNpc();
  const {error}=await supabaseClient.rpc("mestre_npc_salvar",{...paramsMestre(),p_id:npcEditando?.id??null,p_nome:f.elements.nome.value,p_tipo:f.elements.tipo.value,p_descricao:f.elements.descricao.value,p_atributos:atributos,p_anotacoes:f.elements.anotacoes.value});
  if(error)throw error;resetNpc();npcStatus.textContent="Ficha salva.";await carregarConteudoMestre();
 }catch(err){npcStatus.textContent=err.message||"Não foi possível salvar.";}finally{npcSalvando=false;b.disabled=false;}
};
document.getElementById("form-anotacao-mestre").onsubmit=async e=>{
 e.preventDefault();const f=e.currentTarget,b=f.querySelector("button[type=submit]");b.disabled=true;
 try{
  const {error}=await supabaseClient.rpc("mestre_anotacao_salvar",{...paramsMestre(),p_id:editandoConteudo?.tipo==="anotacao"?editandoConteudo.id:null,p_titulo:f.elements.titulo.value,p_conteudo:f.elements.conteudo.value,p_categoria:f.elements.categoria.value});
  if(error)throw error;limparEdicao(f);await carregarConteudoMestre();
 }catch(err){avisoEdicao.textContent=err.message;}finally{b.disabled=false;}
};

document.getElementById("salvar-data-campanha").onclick=async()=>{
 const campo=document.getElementById("data-atual-campanha"),status=document.getElementById("status-data-campanha");
 if(!campo.value){status.textContent="Escolha uma data para o universo.";return;}
 const b=document.getElementById("salvar-data-campanha");b.disabled=true;
 try{
  const {error}=await supabaseClient.rpc("mestre_definir_data_campanha",{...paramsMestre(),p_data:campo.value});
  if(error)throw error;status.textContent="Data do universo atualizada.";await carregarConteudoMestre();
 }catch(e){status.textContent=e.message;}finally{b.disabled=false;}
};


document.getElementById("form-editar-campanha").onsubmit=async e=>{
 e.preventDefault();
 const f=e.currentTarget,b=f.querySelector('button[type="submit"]'),status=document.getElementById("status-edicao-campanha");
 b.disabled=true;status.textContent="Salvando alterações…";
 try{
  const {error}=await supabaseClient.rpc("mestre_editar_campanha",{
   ...parametros(),p_nome:f.elements.nome.value.trim(),p_descricao:f.elements.descricao.value
  });
  if(error)throw error;
  status.textContent="Campanha atualizada.";
  ultimaVisao="";
  await lerMonitor(true);
 }catch(err){status.textContent=err.message||"Não foi possível atualizar a campanha.";}
 finally{b.disabled=false;}
};
