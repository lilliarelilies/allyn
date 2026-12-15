const campanha = new URLSearchParams(location.search).get("campanha");
const condicoes = ["Envenenado", "Machucado", "Sufocando", "Em combustão", "Morrendo"];
let personagens=[], rodada=0;
let salvando=false, consultando=false, iniciado=false;
let ultimaVisao="", consultaAtual=null;
const parametros=()=>({p_token:localStorage.getItem("allyn_conta_sessao"),p_mestre_token:sessionStorage.getItem("allyn_mestre_sessao"),p_campanha:campanha});
const avisoEdicao=document.querySelector(".aviso");

function campoMonitorEmEdicao(){
    const campo=document.activeElement;
    return campo?.matches(".tabela input") && campo.value!==campo.defaultValue;
}

function bloquearEdicao(bloquear){
    document.querySelectorAll(".indicadores button, .tabela input, .tabela button").forEach(el=>el.disabled=bloquear);
}

function lerMonitor(forcar=false){
    if(consultaAtual)return consultaAtual;
    consultando=true;
    consultaAtual=(async()=>{
    try {
        const {data,error}=await supabaseClient.rpc("monitor_campanha",parametros());
        if(error||!data)throw new Error(error?.message||"Não foi possível atualizar o monitor.");
        data.personagens.sort((a,b)=>a.nome.localeCompare(b.nome)||a.id.localeCompare(b.id));
        const visao=JSON.stringify([data.rodada,data.personagens]);
        document.getElementById("nome-campanha").textContent=data.nome;
        if(forcar||(!salvando&&!campoMonitorEmEdicao()&&visao!==ultimaVisao)){
            personagens=data.personagens;rodada=data.rodada;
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
    if(salvando)return;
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
    }catch(e){
        avisoEdicao.textContent=e.message||"Não foi possível salvar.";
        renderizar();
        try{await lerMonitor(true);}catch{}
    }finally{
        salvando=false;
        bloquearEdicao(false);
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

        const foto = elemento("span", "✧", "retrato");

        identidade.append(foto, elemento("span", personagem.nome));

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

    }

    atualizarResumo();

}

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

async function iniciar(){
    await lerMonitor(true);
    iniciado=true;
    avisoEdicao.textContent="";
    document.querySelector("main").hidden=false;
    setInterval(async()=>{
        if(salvando||consultando||document.hidden||campoMonitorEmEdicao())return;
        try{await lerMonitor();}
        catch(e){avisoEdicao.textContent="Não foi possível atualizar o monitor.";}
    },5000);
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&iniciado&&!salvando)lerMonitor().catch(()=>{});});
iniciar().catch(()=>{alert("Selecione uma campanha e desbloqueie a área do mestre.");location.replace("../sistema/sistema.html");});
