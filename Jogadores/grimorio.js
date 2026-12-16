
console.log("Allyn RPG iniciado!");

// randomUUID só existe em contextos seguros (HTTPS/localhost). O domínio ainda pode abrir em HTTP.
function gerarIdLocal(){
    if(window.crypto && typeof window.crypto.randomUUID==="function") return window.crypto.randomUUID.call(window.crypto);
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{
        const r=Math.floor(Math.random()*16);
        return (c==="x"?r:(r&3|8)).toString(16);
    });
}

const DEBUG = true;

// =========================================
// ELEMENTOS
// =========================================

const nome = document.getElementById("nome");
const vinculo = document.getElementById("vinculo");

const overlay = document.getElementById("overlay");

const tituloPopup = document.getElementById("titulo-popup");
const textoPopup = document.getElementById("texto-popup");

const livro = document.querySelector(".livro");
const miolo = document.querySelector(".miolo");

const paginas = document.querySelectorAll(".pagina");

const mediaGrimorioMobile=window.matchMedia("(max-width: 899px), (pointer: coarse) and (max-width: 1200px)");
function abrirPaginaMobile(pagina){
    livro.dataset.mobilePagina=pagina;
    document.querySelectorAll("[data-pagina-mobile]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.paginaMobile===pagina)));
    if(mediaGrimorioMobile.matches)window.scrollTo({top:0,behavior:"auto"});
}
document.querySelectorAll("[data-pagina-mobile]").forEach(b=>b.addEventListener("click",()=>abrirPaginaMobile(b.dataset.paginaMobile)));
document.getElementById("mobile-confirmar-nome").addEventListener("click",()=>nome.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true})));
document.getElementById("mobile-confirmar-vinculo").addEventListener("click",()=>{if(!vinculo.disabled)vinculo.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));});
let paginaAtual = 0;
let personagemAtual = null;
let criandoPersonagem = false;
let vinculoAtual = null;

// =========================================
// MEMÓRIA DO ÚLTIMO PERSONAGEM NESTE COMPUTADOR
// =========================================

const CHAVE_ULTIMO_PERSONAGEM = "allyn_ultimo_personagem";
const CHAVE_VINCULO_TEMPORARIO = "allyn_vinculo_temporario";
const DURACAO_VINCULO_TEMPORARIO = 30 * 60 * 1000;

function formatarNivelRomano(nivel) {

    let valor = Math.floor(Number(nivel));

    if (!Number.isFinite(valor) || valor < 1) {
        valor = 1;
    }

    const simbolos = [
        [1000, "M"],
        [900, "CM"],
        [500, "D"],
        [400, "CD"],
        [100, "C"],
        [90, "XC"],
        [50, "L"],
        [40, "XL"],
        [10, "X"],
        [9, "IX"],
        [5, "V"],
        [4, "IV"],
        [1, "I"]
    ];

    let resultado = "";

    for (const [numero, simbolo] of simbolos) {
        while (valor >= numero) {
            resultado += simbolo;
            valor -= numero;
        }
    }

    return resultado;
}

function atualizarCapa(personagem) {
    const capaNivel = document.querySelector(".status .nivel strong");
    const capaClasse = document.querySelector(".status .classe strong");

    if (capaNivel) {
        capaNivel.textContent = "Nível " + formatarNivelRomano(personagem.nivel);
    }

    if (capaClasse) {
        capaClasse.textContent = personagem.classe || "Sobrevivente";
    }
}

function restaurarCapaPadrao() {
    atualizarCapa({ nivel: 1, classe: "Sobrevivente" });
}

async function carregarDadosCapa(nomePersonagem) {
    if (!nomePersonagem) {
        restaurarCapaPadrao();
        return null;
    }

    try {
        const { data, error } = await supabaseClient.rpc(
            "consultar_capa_personagem",
            { p_nome: nomePersonagem }
        );

        if (error) throw error;

        if (data && data.ok) {
            atualizarCapa(data);
            return data;
        }

        restaurarCapaPadrao();
        return null;

    } catch (erro) {
        console.error("Erro ao carregar dados da capa:", erro);
        return null;
    }
}

// Recupera o último nome salvo somente neste navegador/computador.
const parametrosCampanha = new URLSearchParams(location.search);
const campanhaOrigem = parametrosCampanha.get("campanha");
const personagemOrigem = parametrosCampanha.get("personagem");
const criarNovoGrimorio = parametrosCampanha.get("novo") === "1";
function lerAcessoTemporario(){
    try {
        const acesso=JSON.parse(localStorage.getItem(CHAVE_VINCULO_TEMPORARIO)||"null");
        if(!acesso || Number(acesso.expiraEm)<=Date.now()){
            if(acesso)localStorage.removeItem(CHAVE_VINCULO_TEMPORARIO);
            return null;
        }
        return acesso;
    } catch {
        localStorage.removeItem(CHAVE_VINCULO_TEMPORARIO);
        return null;
    }
}
const acessoInicial=lerAcessoTemporario();
// Links vindos da campanha carregam o ID na URL. Só restaura a sessão se o ID
// salvo for exatamente o mesmo, em vez de descartar a sessão por existir esse parâmetro.
const ultimoPersonagemSalvo = criarNovoGrimorio ? null
    : personagemOrigem
        ? ((acessoInicial?.personagemId===personagemOrigem ||
            (!acessoInicial?.personagemId && acessoInicial?.nome===localStorage.getItem(CHAVE_ULTIMO_PERSONAGEM)))
            ? acessoInicial.nome : null)
        : localStorage.getItem(CHAVE_ULTIMO_PERSONAGEM);

if (ultimoPersonagemSalvo && nome) {
    nome.value = ultimoPersonagemSalvo;
    carregarDadosCapa(ultimoPersonagemSalvo);
} else {
    restaurarCapaPadrao();
}


// =========================================
// PREENCHER FICHA DO PERSONAGEM
// =========================================

function preencherFichaPersonagem(personagem) {
    document.querySelectorAll('input.valor-atributo').forEach(campo => {
        campo.value = personagem.atributos?.[campo.getAttribute('aria-label')] ?? 0;
    });
    document.querySelectorAll('.seletor-pericia').forEach(botao => definirGrauPericia(botao,
    personagem.pericias?.[botao.querySelector('.nome-pericia').textContent.trim()] ?? 0));

    const campoNome = document.getElementById("ficha-nome");
    const campoNivel = document.getElementById("ficha-nivel");
    const campoClasse = document.getElementById("ficha-classe");

    const fotoPreview = document.getElementById("foto-preview");
    const placeholderFoto = document.getElementById("placeholder-foto");

    if (campoNome) {
        campoNome.value = personagem.nome ?? "";
    }

    if (campoNivel) {
        campoNivel.value = personagem.nivel ?? 1;
    }

    if (campoClasse) {
        campoClasse.value = personagem.classe ?? "Sobrevivente";
        document.getElementById("ficha-subclasse").value = personagem.especializacao ?? "";
    }
    atualizarPontosDisponiveis();
    preencherStatusPersonagem(personagem);
    itensInventario = personagem.inventario ?? [];
    paginaInventario = 0;
    renderizarInventario();

    // Recuperar foto do Supabase
    if (personagem.id && fotoPreview) {

        const caminho = `${personagem.id}/retrato`;

        const { data } = supabaseClient
            .storage
            .from("retratos-personagens")
            .getPublicUrl(caminho);

        fotoPreview.src = `${data.publicUrl}?v=${Date.now()}`;
        fotoPreview.hidden = false;

        if (placeholderFoto) {
            placeholderFoto.hidden = true;
        }

    } else {

        if (fotoPreview) {
            fotoPreview.hidden = true;
            fotoPreview.removeAttribute("src");
        }

        if (placeholderFoto) {
            placeholderFoto.hidden = false;
        }

    }

}

// =========================================
// ABRIR POPUP
// =========================================

if (nome) {

    nome.addEventListener("keydown", async function(event) {

        if (event.key !== "Enter") return;

        const nomePersonagem = nome.value.trim();

        if (!nomePersonagem) return;

        try {

            // Atualiza a capa conforme o personagem digitado, antes do vínculo.
            await carregarDadosCapa(nomePersonagem);

            const { data, error } = await supabaseClient
                .rpc("verificar_personagem", {
                    p_nome: nomePersonagem
                });

            if (error) throw error;

            criandoPersonagem = data !== true;

            if (criandoPersonagem && [...nomePersonagem].length > 40) {
                alert("O nome do personagem deve ter no máximo 40 caracteres.");
                return;
            }

            let vinculoTemporario = null;
            try {
                vinculoTemporario = JSON.parse(localStorage.getItem(CHAVE_VINCULO_TEMPORARIO) || "null");
            } catch {
                localStorage.removeItem(CHAVE_VINCULO_TEMPORARIO);
            }

            if (vinculoTemporario &&
                vinculoTemporario.nome === nomePersonagem &&
                Number(vinculoTemporario.expiraEm) > Date.now()) {
                vinculo.value = vinculoTemporario.vinculo || "";
                if (vinculo.value) {
                    vinculo.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
                    return;
                }
            } else if (vinculoTemporario) {
                localStorage.removeItem(CHAVE_VINCULO_TEMPORARIO);
            }

            if (criandoPersonagem) {

                tituloPopup.textContent = "Firmar Vínculo";

                textoPopup.textContent =
                    "Este grimório ainda não possui um portador. Escolha um vínculo que ligará sua alma a estas páginas.";

            } else {

                tituloPopup.textContent = "Confirmar Vínculo";

                textoPopup.textContent =
                    "Este grimório já possui um portador. Digite seu vínculo para abrir o grimório.";

            }

            overlay.style.display = "flex";

            vinculo.value = "";
            vinculo.focus();

        } catch (erro) {

            console.error("Erro ao verificar personagem:", erro);

            alert("Não foi possível consultar o Supabase.");

        }

    });

}

// =========================================
// ABRIR GRIMÓRIO
// =========================================

function abrirGrimorio() {

    overlay.style.display = "none";

    livro.classList.add("aberto");
    if(mediaGrimorioMobile.matches)abrirPaginaMobile("ficha");

    setTimeout(function() {

        miolo.style.pointerEvents = "auto";

    }, 1800);

}

// =========================================
// CONFIRMAR OU FIRMAR VÍNCULO
// =========================================

if (vinculo) {

    vinculo.addEventListener("keydown", async function(event) {

        if (event.key !== "Enter") return;

        const nomePersonagem = nome.value.trim();
        const vinculoPersonagem = vinculo.value;

        if (!nomePersonagem || vinculoPersonagem.length === 0) return;

        vinculo.disabled = true;

        let etapaVinculo = "validar o vínculo";
        try {

            let data;
            let error;

            // =====================================
            // NOVO PERSONAGEM
            // =====================================

            if (criandoPersonagem) {

                ({ data, error } = await supabaseClient.rpc(
                    campanhaOrigem ? "criar_grimorio_na_campanha" : "criar_grimorio_conta",
                    campanhaOrigem
                      ? { p_token: localStorage.getItem("allyn_conta_sessao"), p_campanha: campanhaOrigem, p_nome: nomePersonagem, p_vinculo: vinculoPersonagem }
                      : { p_token: localStorage.getItem("allyn_conta_sessao"), p_nome: nomePersonagem, p_vinculo: vinculoPersonagem }
                ));

            }

            // =====================================
            // PERSONAGEM EXISTENTE
            // =====================================

            else {

                ({ data, error } = await supabaseClient
                    .rpc("abrir_personagem", {

                        p_nome: nomePersonagem,
                        p_vinculo: vinculoPersonagem

                    }));

            }

            if (error) throw error;

            if (!data || data.ok !== true) {
                localStorage.removeItem(CHAVE_VINCULO_TEMPORARIO);
                alert(
                    data?.erro ||
                    "Não foi possível concluir o vínculo."
                );
                return;
            }

            etapaVinculo = "guardar o acesso temporário";
            // Guarda o vínculo apenas nesta aba, por 30 minutos, para evitar redigitá-lo em um F5.
            localStorage.setItem(CHAVE_VINCULO_TEMPORARIO, JSON.stringify({
                nome: nomePersonagem,
                personagemId: data.id || null,
                vinculo: vinculoPersonagem,
                expiraEm: Date.now() + DURACAO_VINCULO_TEMPORARIO
            }));

            // =====================================
            // PERSONAGEM CARREGADO
            // =====================================

            etapaVinculo = "carregar a ficha";
            const ficha = await supabaseClient.rpc("carregar_ficha",
            {
                p_nome:nomePersonagem,
                p_vinculo:vinculoPersonagem
            });
            if(ficha.error || !ficha.data?.ok) throw new Error("Não foi possível carregar a ficha.");
            if(personagemOrigem && ficha.data.id!==personagemOrigem){
                localStorage.removeItem(CHAVE_VINCULO_TEMPORARIO);
                tituloPopup.textContent="Confirmar outro grimório";
                textoPopup.textContent="O acesso temporário salvo pertence a outro personagem. Informe o vínculo desta ficha para continuar.";
                vinculo.value="";
                overlay.style.display="flex";
                return;
            }
            personagemAtual = ficha.data;
            vinculoAtual = vinculoPersonagem;

            // Salva apenas o nome neste computador. O vínculo nunca é armazenado.
            localStorage.setItem(CHAVE_ULTIMO_PERSONAGEM, personagemAtual.nome);

            // Mantém capa e ficha sincronizadas com o registro do Supabase.
            atualizarCapa(personagemAtual);
            preencherFichaPersonagem(personagemAtual);
            etapaVinculo = "preparar as páginas extras (Lore, Anotações, Mapa e Calendário)";
            await carregarPaginasExtras();
            etapaVinculo = "carregar habilidades";
            await carregarHabilidades();
            etapaVinculo = "abrir o grimório";
            if (DEBUG) {

                console.log(
                    criandoPersonagem
                        ? "Novo personagem criado:"
                        : "Personagem carregado:"
                );

                console.table({
                    nome: personagemAtual.nome,
                    classe: personagemAtual.classe,
                    nivel: personagemAtual.nivel,
                    exposicao: personagemAtual.exposicao
                });

            }

            abrirGrimorio();
            iniciarSincronizacaoFicha();

        } catch (erro) {

            console.error("Erro no vínculo:", erro);

            alert("Falha ao " + etapaVinculo + ": " + (erro?.message || "erro desconhecido") + ". Consulte o console para detalhes.");

        } finally {

            vinculo.disabled = false;

        }

    });

}

// Restaura o grimório após F5 por 30 minutos, inclusive nos links de campanha.
if (ultimoPersonagemSalvo && nome) {
    const acesso=lerAcessoTemporario();
    const personagemCompativel=!personagemOrigem || acesso?.personagemId===personagemOrigem ||
        (!acesso?.personagemId && acesso?.nome===localStorage.getItem(CHAVE_ULTIMO_PERSONAGEM));
    if(acesso && acesso.nome===ultimoPersonagemSalvo && personagemCompativel){
        setTimeout(()=>nome.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true})),0);
    }
}

// =========================================
// SALVAR CLASSE E NÍVEL NO SUPABASE
// =========================================

async function salvarClasseENivel() {

    if (!personagemAtual || !vinculoAtual) return;

    const campoNivel = document.getElementById("ficha-nivel");
    const campoClasse = document.getElementById("ficha-classe");

    const novoNivel = Number(campoNivel.value);
    const novaClasse = campoClasse.value.trim();

    if (!Number.isInteger(novoNivel) || novoNivel < 1) {
        alert("O nível precisa ser um número inteiro maior que zero.");
        preencherFichaPersonagem(personagemAtual);
        return;
    }

    if (!novaClasse || novaClasse.length > 80) {
        alert("A classe precisa ter entre 1 e 80 caracteres.");
        preencherFichaPersonagem(personagemAtual);
        return;
    }

    campoNivel.disabled = true;
    campoClasse.disabled = true;

    try {

        const { data, error } = await supabaseClient.rpc(
            "atualizar_personagem",
            {
                p_nome: personagemAtual.nome,
                p_vinculo: vinculoAtual,
                p_classe: novaClasse,
                p_nivel: novoNivel,
                p_exposicao: personagemAtual.exposicao ?? 0
            }
        );

        if (error) throw error;

        if (!data || data.ok !== true) {
            throw new Error(data?.erro || "Não foi possível salvar os dados.");
        }

        // Atualiza os dados locais somente depois da confirmação do Supabase.
        personagemAtual.nivel = novoNivel;
        personagemAtual.classe = novaClasse;

        atualizarCapa(personagemAtual);
        atualizarTetosRecursos();

        console.log("Classe e nível salvos no Supabase.");

    } catch (erro) {

        console.error("Erro ao salvar classe e nível:", erro);

        alert(erro.message || "Não foi possível salvar as alterações.");
        preencherFichaPersonagem(personagemAtual);
        atualizarCapa(personagemAtual);

    } finally {

        campoNivel.disabled = false;
        campoClasse.disabled = false;

    }

}

const campoNivelFicha = document.getElementById("ficha-nivel");
const campoClasseFicha = document.getElementById("ficha-classe");

if (campoNivelFicha) {
    campoNivelFicha.addEventListener("change", salvarClasseENivel);
}

if (campoClasseFicha) {
    campoClasseFicha.addEventListener("change", salvarClasseENivel);
}

// =========================================
// PÁGINAS
// =========================================

paginas.forEach(function(pagina) {

    const canto = pagina.querySelector("[class^='canto-virar']");

    if (!canto) return;

    canto.addEventListener("click", function(event) {

        virarPagina(event, pagina);

    });

});

// =========================================
// FOTO DO PERSONAGEM
// =========================================

const inputFoto = document.getElementById("input-foto");
const fotoPreview = document.getElementById("foto-preview");
const placeholderFoto = document.getElementById("placeholder-foto");

if (inputFoto) {

    inputFoto.addEventListener("change", async function() {

        const arquivo = inputFoto.files[0];

        if (!arquivo) return;

        // Verificar formato
        const tiposPermitidos = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!tiposPermitidos.includes(arquivo.type)) {

            alert("Selecione uma imagem JPG, PNG ou WebP.");

            inputFoto.value = "";
            return;

        }

        // Verificar tamanho
        if (arquivo.size > 5 * 1024 * 1024) {

            alert("A imagem deve ter no máximo 5 MB.");

            inputFoto.value = "";
            return;

        }

        // Pré-visualização
        const imagemURL = URL.createObjectURL(arquivo);

        fotoPreview.src = imagemURL;
        fotoPreview.hidden = false;

        if (placeholderFoto) {
            placeholderFoto.hidden = true;
        }

        // Verificar personagem e vínculo
        if (!personagemAtual || !vinculoAtual) {

            alert("Não foi possível identificar o personagem.");

            return;

        }

        inputFoto.disabled = true;

        try {

            const formulario = new FormData();

            formulario.append("nome", personagemAtual.nome);
            formulario.append("vinculo", vinculoAtual);
            formulario.append("foto", arquivo);

            const { data, error } = await supabaseClient.functions.invoke(
                "salvar-retrato-personagem",
                {
                    body: formulario
                }
            );

            if (error) throw error;

            if (!data || data.ok !== true) {

                throw new Error(
                    data?.erro || "Não foi possível salvar a foto."
                );

            }

            // Atualizar imagem com o endereço salvo
            fotoPreview.src = `${data.url}?v=${Date.now()}`;

            console.log("Foto salva no Supabase!");

        } catch (erro) {

            console.error("Erro ao salvar foto:", erro);

            alert(
                erro.message ||
                "Não foi possível salvar a foto."
            );

        } finally {

            inputFoto.disabled = false;

        }

    });

}

function virarPagina(event, pagina) {

    if (pagina.classList.contains("virada")) return;

    if (livro.dataset.virando === "true") return;

    // A última folha não tem próxima página; mantê-la aberta preserva o retorno.
    if (paginaAtual >= paginas.length - 1) return;

    if (paginas[paginaAtual] !== pagina) return;

    livro.dataset.virando = "true";

    pagina.classList.add("virada");

    function finalizarVirada(evento) {

        if (evento.target !== pagina) return;

        if (evento.propertyName !== "transform") return;

        pagina.removeEventListener(
            "transitionend",
            finalizarVirada
        );

        pagina.style.zIndex = "0";

        paginaAtual++;

        livro.dataset.virando = "false";

    }

    pagina.addEventListener(
        "transitionend",
        finalizarVirada
    );

}

function voltarPaginaAnterior(event) {
    event?.preventDefault();
    event?.stopPropagation();

    const botao = event?.currentTarget;
    const folhaAtual = botao?.closest(".pagina");
    if (!folhaAtual) return;

    // No mobile, the book uses direct page tabs rather than the desktop page-turn stack.
    if (mediaGrimorioMobile.matches) {
        const ordemMobile = ["ficha", "inventario", "classe", "guarda", "lore", "anotacoes", "mapa", "calendario", "missoes"];
        const nomeFolha = folhaAtual.classList.contains("pagina-ficha") ? "ficha"
            : folhaAtual.classList.contains("inventario") ? "inventario"
            : folhaAtual.classList.contains("pagina-classe") ? "classe"
            : folhaAtual.classList.contains("guarda") ? "guarda"
            : folhaAtual.dataset.paginaExtra;
        const indice = ordemMobile.indexOf(nomeFolha);
        if (indice > 0) abrirPaginaMobile(ordemMobile[indice - 1]);
        return;
    }

    if (livro.dataset.virando === "true" || paginaAtual <= 0) return;

    const indiceFolhaAtual = Array.from(paginas).indexOf(folhaAtual);
    const indiceFolhaAnterior = indiceFolhaAtual - 1;
    if (indiceFolhaAnterior < 0 || indiceFolhaAnterior !== paginaAtual - 1) return;

    const folhaAnterior = paginas[indiceFolhaAnterior];
    if (!folhaAnterior.classList.contains("virada")) return;

    livro.dataset.virando = "true";
    folhaAnterior.style.zIndex = "100";
    folhaAnterior.classList.remove("virada");

    let concluido = false;
    const finalizarRetorno = () => {
        if (concluido) return;
        concluido = true;
        folhaAnterior.removeEventListener("transitionend", aoTerminar);
        folhaAnterior.style.zIndex = "";
        paginaAtual = indiceFolhaAnterior;
        livro.dataset.virando = "false";
    };
    const aoTerminar = evento => {
        if (evento.target === folhaAnterior && evento.propertyName === "transform") finalizarRetorno();
    };

    folhaAnterior.addEventListener("transitionend", aoTerminar);
    // Fallback in case the browser suppresses transitionend (e.g. reduced motion).
    window.setTimeout(finalizarRetorno, 1200);
}

document.querySelectorAll("[data-pagina-anterior]").forEach(botao => {
    botao.addEventListener("click", voltarPaginaAnterior);
});


// =========================================
// GRAUS DE TREINAMENTO DAS PERÍCIAS
// =========================================
const grausPericia = ["Sem treinamento", "Treinado", "Proficiente", "Mestre"];
const bonusGraus = [0, 3, 6, 10];

function atualizarModificadorPericia(botao) {
    const grupo = botao.closest(".grupo-atributo");
    const campo = grupo.querySelector("input.valor-atributo");
    const atributo = Number.isInteger(campo.valueAsNumber) ? campo.valueAsNumber : 0;
    const total = atributo + bonusGraus[Number(botao.dataset.grau)];
    botao.closest("li").querySelector(".valor-pericia").textContent = (total >= 0 ? "+" : "") + total;
}

function definirGrauPericia(botao, grau) {
    botao.dataset.grau = String(grau);
    botao.querySelector(".grau-pericia").textContent = grausPericia[grau];
    botao.querySelector(".bolinhas-pericia").textContent = ["○○○", "●○○", "●●○", "●●●"][grau];
    botao.title = grausPericia[grau];
    botao.setAttribute("aria-label", botao.querySelector(".nome-pericia").textContent + ": " + grausPericia[grau]);
    atualizarModificadorPericia(botao);
}

// =========================================
// DISTRIBUIÇÃO DE PONTOS POR NÍVEL
// =========================================
const custoGraus = [0, 1, 3, 6];
const camposAtributos = [...document.querySelectorAll("input.valor-atributo")];
const botoesPericias = [...document.querySelectorAll(".seletor-pericia")];

function limitesProgressao() {
    const nivel = Math.max(1, Math.min(10, Math.floor(Number(personagemAtual?.nivel) || 1)));
    return {
        atributos: 6 + nivel - 1,
        pericias: 4 + 2 * (nivel - 1) + Number(nivel >= 5) + Number(nivel >= 10),
        limiteAtributo: nivel >= 10 ? 5 : nivel >= 5 ? 4 : 3,
        grauMaximo: nivel >= 10 ? 3 : nivel >= 5 ? 2 : 1
    };
}

function valorAtributo(campo) {
    return Math.max(0, Math.floor(Number(campo.value) || 0));
}

function atualizarPontosDisponiveis() {
    const limites = limitesProgressao();
    const usadosA = camposAtributos.reduce((soma, campo) => soma + valorAtributo(campo), 0);
    const usadosP = botoesPericias.reduce((soma, botao) => soma + custoGraus[Number(botao.dataset.grau)], 0);
    camposAtributos.forEach(campo => {
        campo.min = "0";
        campo.max = String(Math.max(0,
        Math.min(limites.limiteAtributo,
        limites.atributos - usadosA + valorAtributo(campo))));
    });
    const contadorAtributos = document.getElementById("pontos-atributos");
    const contadorPericias = document.getElementById("pontos-pericias");
    if (contadorAtributos) contadorAtributos.textContent = (limites.atributos - usadosA) + " / " + limites.atributos;
    if (contadorPericias) contadorPericias.textContent = (limites.pericias - usadosP) + " / " + limites.pericias;
}

botoesPericias.forEach(botao => {
    botao.addEventListener("click", () => {
        const limites = limitesProgressao();
        const atual = Number(botao.dataset.grau);
        const usados = botoesPericias.reduce((soma, item) => soma + custoGraus[Number(item.dataset.grau)], 0);
        let proximo = (atual + 1) % (limites.grauMaximo + 1);
        if (usados - custoGraus[atual] + custoGraus[proximo] > limites.pericias) {
            if (atual === 0) return;
            proximo = 0;
        }
        definirGrauPericia(botao, proximo);
        atualizarPontosDisponiveis();
    });
});

camposAtributos.forEach(campo => {
    function atualizarGrupo() {
        const limites = limitesProgressao();
        const outros = camposAtributos.filter(item => item !== campo).reduce((soma,
        item) => soma + valorAtributo(item),
        0);
        const maximo = Math.max(0, Math.min(limites.limiteAtributo, limites.atributos - outros));
        if (campo.value !== "") campo.value = String(Math.min(maximo, valorAtributo(campo)));
        campo.closest(".grupo-atributo").querySelectorAll(".seletor-pericia").forEach(atualizarModificadorPericia);
        atualizarPontosDisponiveis();
    }
    campo.addEventListener("input", atualizarGrupo);
    campo.addEventListener("change", () => {
        if (campo.value === "") campo.value = "0";
        atualizarGrupo();
    });
});
atualizarPontosDisponiveis();

// Progressão acumulada: os quatro primeiros níveis sempre usam Sobrevivente.
function tetosRecursos(nivel, classe) {
    const n = Math.max(1, Math.min(10, Math.floor(Number(nivel) || 1)));
    const c = String(classe || "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const regras = {
        acolhedor:[5,8,3,8], acolhedores:[5,8,3,8], acolhedora:[5,8,3,8], acolhedoras:[5,8,3,8],
        alquimista:[3,6,3,8], alquimistas:[3,6,3,8],
        errante:[5,8,2,8], errantes:[5,8,2,8],
        guardiao:[6,10,2,6], guardioes:[6,10,2,6], guardia:[6,10,2,6],
        ocultista:[3,6,4,10], ocultistas:[3,6,4,10],
        oraculo:[2,6,4,10], oraculos:[2,6,4,10]
    };
    const sobrevivente = [2,8,2,8];
    let vida = 0, sanidade = 10;
    for (let i = 1; i <= n; i++) {
        const [bv, dv, bs, ds] = i < 5 ? sobrevivente : (regras[c] || sobrevivente);
        vida += bv + dv + (i===10 ? 5 : i>=5 ? 4 : 3);
        sanidade += i===1 ? 8 : bs + ds;
    }
    sanidade += 2*(n===10 ? 5 : n>=5 ? 4 : 3);
    const [bv,dv,bs,ds] = n<5 ? sobrevivente : (regras[c] || sobrevivente);
    return {vida,sanidade,formulaVida:bv+" + d"+dv+" + Constituição",formulaSanidade:n===1?"10 + d8 + 2 × Ocultismo":bs+" + d"+ds+" (mais 2 por novo ponto de Ocultismo)"};
}
function atualizarTetosRecursos() {
    const tetos = tetosRecursos(personagemAtual?.nivel, personagemAtual?.classe);
    for (const tipo of ["vida","sanidade"]) {
        const campo = document.getElementById(tipo+"-max");
        campo.max = String(tetos[tipo]);
        campo.title = "Teto: "+tetos[tipo]+". "+tetos[tipo==="vida"?"formulaVida":"formulaSanidade"];
        campo.setAttribute("aria-label",tipo+" máxima; teto "+tetos[tipo]);
        const selo = document.getElementById(tipo+"-teto");
        if(selo) { selo.textContent="Teto "+tetos[tipo]; selo.title=campo.title; }
    }
}

// STATUS — edição com persistência no Supabase
const frasesExposicao = [
    "Você é praticamente desconhecido.",
    "Alguns inquisidores já ouviram falar de você.",
    "Seu rosto circula entre os inquisidores.",
    "Missões ficam muito mais difíceis.",
    "Sua captura passa a ser prioridade.",
    "Você foi encontrado."
];

function inteiroStatus(valor, minimo, maximo) {
    const numero = Number(valor);
    return Math.max(minimo, Math.min(maximo, Number.isFinite(numero) ? Math.floor(numero) : minimo));
}

function atualizarStatus(secao) {
    const tipo = secao.dataset.status;
    const atual = document.getElementById(tipo + "-atual");
    const maximo = document.getElementById(tipo + "-max");
    const limite = maximo ? inteiroStatus(maximo.value, 1, Number.MAX_SAFE_INTEGER) : 100;
    const valor = inteiroStatus(atual.value, 0, limite);
    if (maximo && maximo.value !== "") maximo.value = limite;
    if (atual.value !== "") atual.value = valor;
    atual.max = limite;
    const barra = secao.querySelector(".status-barra");
    const preenchimento = secao.querySelector(".status-preenchimento");
    preenchimento.style.width = (100 * valor / limite) + "%";
    barra.setAttribute("aria-valuemin", "0");
    barra.setAttribute("aria-valuemax", String(limite));
    barra.setAttribute("aria-valuenow", String(valor));
    if (tipo === "exposicao") {
        const t = valor / 100;
        const cor = "rgb(" + [184,145,53].map((c,i) => Math.round(c*(1-t)+[12,10,8][i]*t)).join(",") + ")";
        preenchimento.style.backgroundColor = cor;
        atual.style.color = cor;
        const descricao = document.getElementById("exposicao-descricao");
        descricao.textContent = frasesExposicao[Math.min(5, Math.floor(valor / 20))];
        descricao.style.color = cor;
    } else if (tipo === "vida" || tipo === "sanidade") {
        const t = valor / limite;
        const base = tipo === "vida" ? [145, 63, 63] : [116, 96, 140];
        const escuro = [12, 10, 8];
        const cor = "rgb(" + base.map((c, i) => Math.round(escuro[i] * (1 - t) + c * t)).join(",") + ")";
        preenchimento.style.backgroundColor = cor;
    }
}

const condicoesGrimorio=[
    ["envenenado","Envenenado"],["machucado","Machucado"],
    ["sufocando","Sufocando"],["combustao","Em combustão"],["morrendo","Morrendo"]
];

function atualizarCondicoes(personagem){
    const area=document.getElementById("condicoes-personagem");
    if(!area)return;
    const ativas=condicoesGrimorio.filter(([chave])=>personagem[chave]===true);
    const assinatura=ativas.map(([chave])=>chave).join(",");
    if(area.dataset.ativas===assinatura)return;
    area.replaceChildren();
    for(const [chave,nome] of ativas){
        const selo=document.createElement("span");
        selo.className="condicao "+chave;
        selo.dataset.ativa="true";
        selo.textContent=nome;
        area.append(selo);
    }
    area.dataset.ativas=assinatura;
    area.hidden=ativas.length===0;
}

function preencherStatusPersonagem(personagem) {
    // Vida e Sanidade são editáveis; Exposição é controlada pelo mestre.
    document.querySelectorAll(".status-recurso").forEach(secao=>{
        const bloquear=secao.dataset.status==="exposicao";
        secao.querySelectorAll("input,button").forEach(campo=>campo.disabled=bloquear);
    });

    atualizarTetosRecursos();
    // Condições controladas pelo mestre.
    atualizarCondicoes(personagem);



    for (const tipo of ["vida", "sanidade"]) {
        document.getElementById(tipo + "-max").value = personagem[tipo+"_maxima"] ?? 20;
        document.getElementById(tipo + "-atual").value = personagem[tipo+"_atual"] ?? 20;
    }
    document.getElementById("exposicao-atual").value = inteiroStatus(personagem.exposicao ?? 0, 0, 100);
    document.querySelectorAll(".status-recurso").forEach(atualizarStatus);
}

document.querySelectorAll(".status-recurso").forEach(secao => {
    const tipo = secao.dataset.status;
    const atual = document.getElementById(tipo + "-atual");
    secao.querySelectorAll("input").forEach(campo => {
        campo.addEventListener("input", () => { if (!campo.id.endsWith("-max")) atualizarStatus(secao); });
        campo.addEventListener("change", () => {
            if (campo.id.endsWith("-max")) {
                if (campo.value === "") campo.value = String(personagemAtual?.[tipo+"_maxima"] ?? 1);
                campo.value = String(inteiroStatus(campo.value,1,tetosRecursos(personagemAtual?.nivel,personagemAtual?.classe)[tipo]));
            } else if (campo.value === "") campo.value = "0";
            atualizarStatus(secao);
        });
    });
    secao.querySelectorAll("[data-ajuste]").forEach(botao => {
        botao.addEventListener("click", () => {
            atual.value = Number(atual.value) + Number(botao.dataset.ajuste);
            atualizarStatus(secao);
        });
    });
    atualizarStatus(secao);
});

// Inventário de teste — dados em memória
let itensInventario = [];
let paginaInventario = 0;
const gradeInventario = document.getElementById("inventario-grade");
const modalInventario = document.getElementById("inventario-modal");
const formInventario = document.getElementById("inventario-form");
function preencherCardInventario(card,item) {
    const imagem = card.querySelector(".item-imagem");
    imagem.querySelectorAll("img").forEach(el=>el.remove());
    card.querySelector(".item-quantidade").textContent = item ? "×"+item.quantidade : "";
    card.querySelector(".item-nome").textContent = item ? item.nome : "";
    card.title = item ? item.nome + (item.descricao ? "\n"+item.descricao : "") : "";
    imagem.querySelectorAll("svg").forEach(el=>el.remove());
    if(item?.icone && !item.imagem) imagem.insertAdjacentHTML("afterbegin", svgIcone(item.icone));
    if(item?.imagem) {
        const img = document.createElement("img");
        img.src = item.imagem; img.alt = item.nome;
        imagem.prepend(img);
    }
}
function renderizarInventario() {
    const favoritos = itensInventario.filter(item=>item.favorito);
    document.querySelectorAll(".inventario-favoritos .espaco-inventario").forEach((card,
    i)=>preencherCardInventario(card,
    favoritos[i]));
    document.getElementById("total-favoritos").textContent = favoritos.length+" / 9 favoritos";
    const totalPaginas = Math.floor(itensInventario.length/18)+1;
    paginaInventario = Math.max(0,Math.min(totalPaginas-1,paginaInventario));
    gradeInventario.replaceChildren();
    itensInventario.slice(paginaInventario*18,paginaInventario*18+18).forEach(item=>{
        const card=document.createElement("div");
        card.className="inventario-card";
        card.innerHTML='<div class="item-imagem"><span class="item-quantidade"></span></div><div class="item-nome"></div>';
        const estrela=document.createElement("button");
        estrela.type="button"; estrela.className="item-favorito";
        estrela.textContent=item.favorito?"✦":"✧";
        estrela.setAttribute("aria-label","Fixar ou desafixar "+item.nome);
        estrela.setAttribute("aria-pressed",String(item.favorito));
        estrela.onclick=()=>{
            if(!item.favorito && favoritos.length>=9){alert("Você pode fixar até nove itens.");return;}
            item.favorito=!item.favorito;renderizarInventario();agendarSalvamento();
        };
        const retirar=document.createElement("button");
        retirar.type="button"; retirar.className="item-retirar";
        retirar.textContent="−"; retirar.title="Retirar unidades ou excluir";
        retirar.setAttribute("aria-label","Retirar "+item.nome);
        retirar.onclick=()=>{
            const resposta=prompt("Quantas unidades de "+item.nome+" deseja retirar? (1 a "+item.quantidade+")","1");
            if(resposta===null)return;
            const quantidade=Number(resposta);
            if(!Number.isInteger(quantidade)||quantidade<1||quantidade>item.quantidade){
                alert("Quantidade inválida.");
                return;
            }
            if(quantidade===item.quantidade){
                if(!confirm("Excluir "+item.nome+" do inventário?"))return;
                if(item.imagem.startsWith("blob:"))URL.revokeObjectURL(item.imagem);
                itensInventario=itensInventario.filter(obj=>obj!==item);
            }else{item.quantidade-=quantidade;}
            renderizarInventario();agendarSalvamento();
        };
        card.append(estrela,retirar);preencherCardInventario(card,item);gradeInventario.append(card);
    });
    if(paginaInventario===totalPaginas-1){
        const adicionar=document.createElement("button");
        adicionar.type="button";adicionar.className="adicionar-item";
        adicionar.innerHTML="<span>+</span>Adicionar item";
        adicionar.onclick=()=>{
            formInventario.reset();
            iconeSelecionado="";
            renderizarIcones();
            modalInventario.hidden=false;
            formInventario.elements.nome.focus();
        };
        gradeInventario.append(adicionar);
    }
    document.getElementById("inventario-paginacao").textContent=(paginaInventario+1)+" / "+totalPaginas;
    document.getElementById("inventario-anterior").disabled=paginaInventario===0;
    document.getElementById("inventario-proximo").disabled=paginaInventario===totalPaginas-1;
}
document.getElementById("inventario-anterior").onclick=()=>{paginaInventario--;renderizarInventario();};
document.getElementById("inventario-proximo").onclick=()=>{paginaInventario++;renderizarInventario();};
document.getElementById("inventario-cancelar").onclick=()=>{modalInventario.hidden=true;};
formInventario.addEventListener("submit",async event=>{
    event.preventDefault();
    const campos=formInventario.elements;
    const item={
        nome:campos.nome.value.trim(),
        quantidade:Number(campos.quantidade.value),
        descricao:campos.descricao.value.trim(),
        imagem:"",
        icone:iconeSelecionado,
        favorito:false
    };
    if(!item.nome)return;
    const arquivo=campos.imagem.files[0];
    if(arquivo && !arquivo.type.startsWith("image/")){alert("Selecione uma imagem.");return;}
    if(arquivo){
        if(!["image/jpeg",
        "image/png",
        "image/webp"].includes(arquivo.type)||arquivo.size>512000){
            alert("Use JPG, PNG ou WebP de até 500 KB.");
            return;
        }
        try{
            item.imagem=await new Promise((resolve,
            reject)=>{
                const leitor=new FileReader();
                leitor.onload=()=>resolve(leitor.result);
                leitor.onerror=reject;
                leitor.readAsDataURL(arquivo);
            });
        }
        catch{
            alert("Erro ao ler imagem.");
            return;
        }
    }
    item.id=gerarIdLocal();
    itensInventario.push(item);
    paginaInventario=Math.floor((itensInventario.length-1)/18);
    modalInventario.hidden=true;renderizarInventario();agendarSalvamento();
});
renderizarInventario();

const bibliotecaIcones = {
 "Equipamentos": {
     "Livro":"M4 4h7v16H4z M13 4h7v16h-7z",
     "Lanterna":"M8 7h8l3 14H5z M9 7V4h6v3 M12 10v8",
     "Bolsa":"M8 7h8l4 14H4z M8 7l-2-4h12l-2 4",
     "Chave":"M9 14a5 5 0 1 1 4-8a5 5 0 0 1-4 8 M12 12l9 9 M17 17l3-3",
     "Escudo":"M12 3l8 3v7q-2 6-8 9q-6-3-8-9V6z",
     "Corda":"M7 4c14-3 14 15 0 12s-4-13 4-8s-2 12-7 13"
 },
 "Alquimia": {
     "Poção":"M9 3h6 M10 3v7l-6 9q-1 3 3 3h10q4 0 3-3l-6-9V3 M7 16h10",
     "Ervas":"M5 21Q7 7 21 3Q21 17 5 21 M5 21L16 9",
     "Cogumelo":"M3 12a9 9 0 0 1 18 0z M10 12l-2 9h8l-2-9",
     "Frasco":"M8 3h8v4l3 4v10H5V11l3-4z M5 15h14",
     "Flor":"M12 10C3 1 1 13 9 13C1 21 14 24 12 15C21 24 24 10 15 12C24 3 11 1 12 10 M12 12v10",
     "Cristal":"M12 2l7 7-7 13-7-13z M5 9h14 M12 2v20"
 },
 "Artefatos": {
     "Amuleto":"M5 3q0 9 7 11q7-2 7-11 M12 14l4 4-4 4-4-4z",
     "Anel":"M12 9a6 6 0 1 0 0 12a6 6 0 1 0 0-12 M8 6l4-4 4 4-4 3z",
     "Pergaminho":"M5 3h14v16H5z M8 7h8 M8 11h8 M8 15h5",
     "Lua":"M19 3A10 10 0 1 0 21 17A9 9 0 0 1 19 3",
     "Estrela":"M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z",
     "Moeda":"M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20 M12 6v12 M8 9h8 M8 15h8"
 }
};
let iconeSelecionado="";
const categoriaIcone=document.getElementById("categoria-icone");
function svgIcone(nome){
 const caminho=Object.values(bibliotecaIcones).map(c=>c[nome]).find(Boolean);
 return caminho ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+caminho+'"/></svg>' : "";
}
function renderizarIcones(){
 const grade=document.getElementById("grade-icones");grade.replaceChildren();
 Object.keys(bibliotecaIcones[categoriaIcone.value]||{}).forEach(nome=>{
 const b=document.createElement("button");
 b.type="button";
 b.title=nome;
 b.setAttribute("aria-label",
 nome);
 b.setAttribute("aria-pressed",
 String(nome===iconeSelecionado));
 b.innerHTML=svgIcone(nome);
 b.onclick=()=>{iconeSelecionado=nome;formInventario.elements.imagem.value="";renderizarIcones();};grade.append(b);
 });
}
Object.keys(bibliotecaIcones).forEach(nome=>categoriaIcone.add(new Option(nome,nome)));
categoriaIcone.onchange=renderizarIcones;
document.getElementById("limpar-icone").onclick=()=>{iconeSelecionado="";renderizarIcones();};
renderizarIcones();

let timerFicha, salvandoFicha=false, fichaPendente=false;
const recursosPendentes=new Set();
function registrarRecurso(campo){
 if(!personagemAtual||!vinculoAtual||!campo)return;
 const [tipo,parte]=campo.id.split("-");
 if(!["vida","sanidade"].includes(tipo)||!["atual","max"].includes(parte))return;
 recursosPendentes.add(tipo+"_"+(parte==="max"?"maxima":"atual"));
 agendarSalvamento();
}

function agendarSalvamento(){
 if(!personagemAtual||!vinculoAtual){
     ["status-lore","status-anotacoes","status-mapa"].forEach(id=>estadoPagina(id,"Grimório ainda não autenticado. Reabra o vínculo antes de editar."));
     return;
   }
 fichaPendente=true;
 clearTimeout(timerFicha);timerFicha=setTimeout(salvarFicha,350);
}
async function salvarFicha(){
 if(salvandoFicha||!fichaPendente)return;
 salvandoFicha=true;fichaPendente=false;
 const recursosEnviados=new Set(recursosPendentes);
 recursosPendentes.clear();
 const ficha={
     atributos:Object.fromEntries(camposAtributos.map(c=>[c.getAttribute("aria-label"),
     valorAtributo(c)])),
     pericias:Object.fromEntries(botoesPericias.map(b=>[b.querySelector(".nome-pericia").textContent.trim(),
     Number(b.dataset.grau)])),
     inventario:itensInventario,
     exposicao:inteiroStatus(document.getElementById("exposicao-atual").value,
     0,
     100)
 };
 for(const tipo of ["vida","sanidade"]){
     const maximo=inteiroStatus(document.getElementById(tipo+"-max").value,1,recursosEnviados.has(tipo+"_maxima")?tetosRecursos(personagemAtual?.nivel,personagemAtual?.classe)[tipo]:2147483647);
     if(recursosEnviados.has(tipo+"_maxima"))ficha[tipo+"_maxima"]=maximo;
     if(recursosEnviados.has(tipo+"_atual"))ficha[tipo+"_atual"]=inteiroStatus(document.getElementById(tipo+"-atual").value,0,maximo);
 }

 try{
 const {
     data,
     error
 }
 =await supabaseClient.rpc("salvar_ficha",
 {
     p_nome:personagemAtual.nome,
     p_vinculo:vinculoAtual,
     p_ficha:ficha
 });
 if(error||!data?.ok)throw error||new Error(data?.erro);
 // A Exposição é administrada pelo mestre.
 const ativo=document.activeElement;
 if(!fichaPendente && ativo?.matches(".valor-atributo, .status-recurso input")) ativo.dataset.valorSincronizado=ativo.value;

 }
 catch(e){
 console.error("Erro ao salvar ficha",
 e);
 fichaPendente=true;
 recursosEnviados.forEach(chave=>recursosPendentes.add(chave));
 alert("Não foi possível salvar a ficha. Uma nova alteração tentará salvar novamente.");
 return;
 }
 finally{salvandoFicha=false;}
 if(fichaPendente)salvarFicha();
}

document.addEventListener("input",
e=>{
    if(e.target.matches(".valor-atributo"))agendarSalvamento();
    else if(e.target.matches(".status-recurso input:not([id$='-max'])"))registrarRecurso(e.target);
});
document.addEventListener("change",
e=>{
    if(e.target.matches(".valor-atributo"))agendarSalvamento();
    else if(e.target.matches(".status-recurso input"))registrarRecurso(e.target);
});
document.addEventListener("click",
e=>{
    if(e.target.closest(".seletor-pericia"))agendarSalvamento();
    else if(e.target.closest(".status-recurso [data-ajuste]")){
        const secao=e.target.closest(".status-recurso");
        registrarRecurso(document.getElementById(secao.dataset.status+"-atual"));
    }
});
window.addEventListener("beforeunload",e=>{if(fichaPendente||salvandoFicha){e.preventDefault();e.returnValue="";}});

const habilidadesSobrevivente=[{
    "nome":"Último fôlego",
    "descricao":"Continuar uma ação urgente apesar do esgotamento. A aplicação da habilidade depende da natureza da ação (fala ou movimento). As condições específicas de cada tipo de ação ainda serão definidas."
},
{
    "nome":"Improviso",
    "descricao":"Transformar um objeto disponível em solução temporária."
},
{
    "nome":"Mãos firmes",
    "descricao":"Concluir uma tarefa delicada sob pressão. A possibilidade de concluir a tarefa depende dos atributos exigidos por ela. A habilidade não permite superar limitações incompatíveis com a tarefa: por exemplo, um personagem com Força 1 não conseguiria empurrar uma pedra sob pressão, nem um personagem com Ocultismo 1 conseguiria realizar um ritual sob pressão."
},
{
    "nome":"Instinto de fuga",
    "descricao":"Reagir a uma ameaça súbita procurando abrigo."
},
{
    "nome":"Amparo",
    "descricao":"Ajudar um aliado abalado a recuperar a compostura."
},
{
    "nome":"Lição aprendida",
    "descricao":"Aproveitar a experiência de uma falha anterior em situação semelhante. Após uma falha, a segunda tentativa pode receber uma DT reduzida ou um bônus de +5 no resultado do dado. É obrigatório realizar uma nova rolagem."
},
{
    "nome":"Força emprestada",
    "descricao":"Cooperar com um aliado em uma tarefa física difícil."
},
{
    "nome":"Sangue frio",
    "descricao":"Resistir ao pânico imediato sem eliminar suas consequências."
}];
let habilidadesEscolhidas=[], habilidadesSeladas=false;
const listaHabilidades=document.getElementById("habilidades-lista");
const modalHabilidades=document.getElementById("habilidades-modal");
const detalheHabilidade=document.getElementById("habilidade-detalhe");
async function carregarHabilidades(){
 const {
     data,
     error
 }
 =await supabaseClient.rpc("consultar_habilidades",
 {
     p_nome:personagemAtual.nome,
     p_vinculo:vinculoAtual
 });
 if(error||!data?.ok)throw new Error("Não foi possível carregar habilidades.");
 habilidadesEscolhidas=data.habilidades||[];
 habilidadesSeladas=habilidadesEscolhidas.length===3;
 renderizarHabilidades();
}
function renderizarHabilidades(){
 listaHabilidades.replaceChildren();
 const disponiveis=habilidadesSeladas?habilidadesSobrevivente.filter(h=>habilidadesEscolhidas.includes(h.nome)):personagemAtual?.classe==="Sobrevivente"?habilidadesSobrevivente:[];
 for(const h of disponiveis){
 const card=document.createElement("div");card.className="habilidade-card";card.dataset.nome=h.nome;
 if(!habilidadesSeladas&&habilidadesEscolhidas.includes(h.nome))card.classList.add("escolhida");
 const nome=document.createElement("button");
 nome.type="button";
 nome.textContent=h.nome;
 nome.onclick=()=>{
     detalheHabilidade.querySelector("h3").textContent=h.nome;
     detalheHabilidade.querySelector("p").textContent=h.descricao;
     detalheHabilidade.showModal();
 };
 card.append(nome);
 if(!habilidadesSeladas){
     const escolher=document.createElement("button");
     escolher.type="button";
     escolher.textContent=habilidadesEscolhidas.includes(h.nome)?"✦":"✧";
     escolher.setAttribute("aria-label",
     "Escolher "+h.nome);
     escolher.setAttribute("aria-pressed",
     String(habilidadesEscolhidas.includes(h.nome)));
     escolher.onclick=()=>{
         if(habilidadesEscolhidas.includes(h.nome))habilidadesEscolhidas=habilidadesEscolhidas.filter(n=>n!==h.nome);
         else if(habilidadesEscolhidas.length<3)habilidadesEscolhidas.push(h.nome);
         renderizarHabilidades();
     };
     card.append(escolher);
 }
 listaHabilidades.append(card);
 }
 if(!habilidadesSeladas&&disponiveis.length){
     const b=document.createElement("button");
     b.type="button";
     b.textContent="Confirmar escolha ("+habilidadesEscolhidas.length+"/3)";
     b.disabled=habilidadesEscolhidas.length!==3;
     b.onclick=()=>{
         document.getElementById("habilidades-confirmacao").textContent=habilidadesEscolhidas.join(" • ");
         modalHabilidades.showModal();
     };
     listaHabilidades.append(b);
 }

}
detalheHabilidade.querySelector("button").onclick=()=>detalheHabilidade.close();
document.getElementById("habilidades-cancelar").onclick=()=>modalHabilidades.close();
document.getElementById("habilidades-selar").onclick=async function(){
 this.disabled=true;
 try{
     const {
         data,
         error
     }
     =await supabaseClient.rpc("selar_habilidades",
     {
         p_nome:personagemAtual.nome,
         p_vinculo:vinculoAtual,
         p_habilidades:habilidadesEscolhidas
     });
     if(error||!data?.ok)throw new Error(data?.erro||error?.message);
     modalHabilidades.close();
     habilidadesSeladas=true;
     listaHabilidades.querySelectorAll(".habilidade-card").forEach(c=>{
         if(!habilidadesEscolhidas.includes(c.dataset.nome))c.classList.add("desvanecer");
         c.querySelectorAll("button").forEach(b=>b.disabled=true);
     });
     setTimeout(renderizarHabilidades,
     700);
 }
 catch(e){alert(e.message||"Não foi possível selar habilidades.");}finally{this.disabled=false;}
};




// =========================================
// SINCRONIZAÇÃO AUTOMÁTICA DA FICHA
// =========================================

let intervaloSincronizacao = null;
let consultandoFicha = false;
let versaoEdicaoLocal = 0;

document.addEventListener("focusin", e=>{
    if(e.target.matches(".valor-atributo, .status-recurso input, #ficha-nome")) e.target.dataset.valorSincronizado=e.target.value;
});
document.addEventListener("focusout",()=>{if(!fichaPendente&&!salvandoFicha)sincronizarFicha();});

document.addEventListener("input", () => {

    versaoEdicaoLocal++;

});

document.addEventListener("click", () => {

    versaoEdicaoLocal++;

});

async function sincronizarFicha() {

    if (!personagemAtual || !vinculoAtual || document.hidden) return;

    if (consultandoFicha) return;

    const versao = versaoEdicaoLocal;
    const id = personagemAtual.id;

    consultandoFicha = true;

    try {

        const { data, error } = await supabaseClient.rpc("carregar_ficha", {

            p_nome: personagemAtual.nome,
            p_vinculo: vinculoAtual

        });

        if (error || !data?.ok) return;

        if (personagemAtual?.id !== id) return;

        // Atualiza as condições independentemente de edições locais em andamento.
        atualizarCondicoes(data);
        if (versao !== versaoEdicaoLocal || salvandoFicha || fichaPendente) return;
        if (document.activeElement?.matches(".valor-atributo, .status-recurso input:not(:disabled), #ficha-nome") && document.activeElement.value !== document.activeElement.dataset.valorSincronizado) return;
        if (document.querySelector("dialog[open]") || !modalInventario.hidden) return;

        const mudouProgressao = data.nivel !== personagemAtual.nivel || data.classe !== personagemAtual.classe;

        personagemAtual = data;

        atualizarCapa(data);

        document.getElementById("ficha-nivel").value = data.nivel;
        document.getElementById("ficha-classe").value = data.classe;
        document.getElementById("ficha-subclasse").value = data.especializacao ?? "";

        preencherStatusPersonagem(data);

        for (const campo of camposAtributos) {

            campo.value = data.atributos?.[campo.getAttribute("aria-label")] ?? 0;

        }

        for (const botao of botoesPericias) {

            definirGrauPericia(botao, data.pericias?.[botao.querySelector(".nome-pericia").textContent.trim()] ?? 0);

        }

        atualizarPontosDisponiveis();

        if (JSON.stringify(itensInventario) !== JSON.stringify(data.inventario ?? [])) {

            itensInventario = data.inventario ?? [];
            renderizarInventario();

        }

        const ativo=document.activeElement;
        if(ativo?.matches(".valor-atributo, .status-recurso input")) ativo.dataset.valorSincronizado=ativo.value;
        if (mudouProgressao) renderizarHabilidades();

    } catch (erro) {

        console.warn("Sincronização temporariamente indisponível:", erro);

    } finally {

        consultandoFicha = false;

    }

}

function iniciarSincronizacaoFicha() {

    clearInterval(intervaloSincronizacao);

    intervaloSincronizacao = setInterval(sincronizarFicha, 5000);

}

document.addEventListener("visibilitychange", () => {

    if (!document.hidden) sincronizarFicha();

});

if(campanhaOrigem){
    const voltar=document.createElement("a");
    voltar.textContent="‹ Voltar à campanha";
    voltar.href="campanha.html?"+new URLSearchParams({campanha:campanhaOrigem});
    voltar.style.cssText="position:fixed;bottom:12px;left:12px;z-index:1000;background:#efe3c5;color:#704520;border:1px solid #98712d;padding:8px 12px;text-decoration:none;font:inherit";
    document.body.append(voltar);
    if(personagemOrigem){
        (async()=>{
            try {
                const {data,error}=await supabaseClient.rpc("meus_grimorios_campanha",{p_token:localStorage.getItem("allyn_conta_sessao"),p_campanha:campanhaOrigem});
                const p=(data||[]).find(x=>x.id===personagemOrigem&&x.vinculado);
                if(error||!p)throw new Error("Grimório não vinculado a esta campanha.");
                nome.value=p.nome;
                nome.readOnly=true;
                await carregarDadosCapa(p.nome);
                criandoPersonagem=false;
                tituloPopup.textContent="Confirmar Vínculo";
                textoPopup.textContent="Digite seu vínculo para abrir o grimório desta campanha.";
                overlay.style.display="flex";
                vinculo.value="";
                vinculo.focus();
            }catch(e){
                alert("Não foi possível abrir este grimório.");
                location.replace(voltar.href);
            }
        })();
    } else if(personagemOrigem){
        (async()=>{
            try{
                const {data,error}=await supabaseClient.rpc("meus_grimorios",{p_token:localStorage.getItem("allyn_conta_sessao")});
                const p=(data||[]).find(x=>x.id===personagemOrigem);
                if(error||!p)throw new Error("Grimório não encontrado na sua biblioteca.");
                nome.value=p.nome;nome.readOnly=true;
                await carregarDadosCapa(p.nome);
                criandoPersonagem=false;
                tituloPopup.textContent="Confirmar Vínculo";
                textoPopup.textContent="Digite seu vínculo para abrir seu grimório.";
                overlay.style.display="flex";vinculo.value="";vinculo.focus();
            }catch(e){alert(e.message);location.replace("biblioteca.html");}
        })();
    }
}


// =========================================
// PÁGINAS PESSOAIS E CALENDÁRIO DA CAMPANHA
// =========================================
let dadosMapaMental={nodes:[],links:[]}, dadosLore={}, dadosAnotacoes=[], paginaAnotacoes=0, timerPaginas=null, salvandoPaginas=false, revisaoPaginas=0, revisaoSalva=0;
const areaNos=document.getElementById("mapa-mental-nos");
const estadoPagina=(id,msg)=>{const e=document.getElementById(id);if(e)e.textContent=msg;};
const camposLore=()=>Array.from(document.querySelectorAll("[data-lore-campo]"));
function lerCamposLore(){const obj={};camposLore().forEach(c=>obj[c.dataset.loreCampo]=c.value);return obj;}
function aplicarCamposLore(valor){
  let obj=valor;
  if(typeof valor==="string"){try{obj=JSON.parse(valor);}catch{obj={historia:valor};}}
  dadosLore=obj&&typeof obj==="object"?obj:{};
  camposLore().forEach(c=>c.value=dadosLore[c.dataset.loreCampo]||"");
}
function lerAnotacoes(valor){
  let dado=valor;
  for(let tentativa=0;tentativa<2 && typeof dado==="string";tentativa++){
    if(!dado.trim())return [];
    try{dado=JSON.parse(dado);}catch{return [{id:gerarIdLocal(),titulo:"Anotação anterior",texto:String(dado)}];}
  }
  if(Array.isArray(dado))return dado.filter(n=>n&&typeof n==="object").map(n=>({id:n.id||gerarIdLocal(),titulo:String(n.titulo||""),texto:String(n.texto??n.conteudo??"")}));
  if(dado&&typeof dado==="object"){
    const lista=Array.isArray(dado.anotacoes)?dado.anotacoes:Array.isArray(dado.notas)?dado.notas:null;
    if(lista)return lerAnotacoes(lista);
  }
  return [];
}
function chaveRascunhoAnotacoes(){
  return personagemAtual?.id ? "allyn_rascunho_anotacoes_"+personagemAtual.id : null;
}
function salvarRascunhoAnotacoes(){
  const chave=chaveRascunhoAnotacoes();
  if(!chave)return;
  try{localStorage.setItem(chave,JSON.stringify(dadosAnotacoes));}catch(e){console.warn("Não foi possível guardar o rascunho local das anotações.",e);}
}
function agendarSalvarPaginas(){
  salvarRascunhoAnotacoes();
  revisaoPaginas++;
  clearTimeout(timerPaginas);
  ["status-lore","status-anotacoes","status-mapa"].forEach(id=>estadoPagina(id,"Alterações pendentes…"));
  timerPaginas=setTimeout(salvarPaginasExtras,350);
}
async function salvarPaginasExtras(){
  if(!personagemAtual||!vinculoAtual)return;
  if(!personagemAtual.id){
    ["status-lore","status-anotacoes","status-mapa"].forEach(id=>estadoPagina(id,"Não foi possível identificar esta ficha. Reabra o grimório."));
    console.error("[Allyn] Salvamento interrompido: personagemAtual.id ausente.",personagemAtual);
    return;
  }
  if(salvandoPaginas){clearTimeout(timerPaginas);timerPaginas=setTimeout(salvarPaginasExtras,350);return;}
  salvandoPaginas=true;
  const revisaoEnviada=revisaoPaginas;
  const payload={
    p_personagem_id:personagemAtual.id,
    p_nome:personagemAtual.nome,p_vinculo:vinculoAtual,
    p_lore:JSON.stringify(lerCamposLore()),
    p_anotacoes:JSON.stringify(dadosAnotacoes),
    p_mapa:JSON.parse(JSON.stringify(dadosMapaMental))
  };
  let falhou=false;
  try{
    const {data,error}=await supabaseClient.rpc("salvar_paginas_grimorio_por_id",payload);
    if(error||!data?.ok)throw new Error(data?.erro||error?.message||"Falha ao salvar.");
    const chaveRascunho=chaveRascunhoAnotacoes();
     // Só apaga o rascunho se esta gravação contém a versão mais recente.
     if(chaveRascunho && revisaoEnviada===revisaoPaginas){
       try{localStorage.removeItem(chaveRascunho);}catch(e){console.warn("Não foi possível limpar o rascunho local.",e);}
     }
    revisaoSalva=Math.max(revisaoSalva,revisaoEnviada);
    if(revisaoSalva===revisaoPaginas)
      ["status-lore","status-anotacoes","status-mapa"].forEach(id=>estadoPagina(id,"Salvo automaticamente."));
  }catch(e){
    falhou=true;
    ["status-lore","status-anotacoes","status-mapa"].forEach(id=>estadoPagina(id,"Falha ao salvar. Uma nova edição tentará novamente."));
    console.error("Erro ao salvar páginas do grimório:",e);
  }finally{
    salvandoPaginas=false;
    if(!falhou && revisaoSalva<revisaoPaginas){
      clearTimeout(timerPaginas);
      timerPaginas=setTimeout(salvarPaginasExtras,250);
    }
  }
}
function renderizarAnotacoes(){
  const area=document.getElementById("anotacoes-cartoes");
  if(!area){console.error("Área de cartões de anotações não encontrada no HTML.");return;}
  area.replaceChildren();
  const porPagina=4,total=Math.max(1,Math.ceil(dadosAnotacoes.length/porPagina));
  paginaAnotacoes=Math.min(paginaAnotacoes,total-1);
  const inicio=paginaAnotacoes*porPagina;
  if(!dadosAnotacoes.length){const vazio=document.createElement("p");vazio.className="anotacoes-vazio";vazio.textContent="O caderno ainda está vazio. Sua primeira anotação pode começar acima.";area.append(vazio);}
  dadosAnotacoes.slice(inicio,inicio+porPagina).forEach((nota,indice)=>{
    const card=document.createElement("article");card.className="cartao-anotacao";
    const titulo=document.createElement("input");titulo.maxLength=80;titulo.value=nota.titulo||"";titulo.setAttribute("aria-label","Título da anotação");
    titulo.addEventListener("input",()=>{nota.titulo=titulo.value;agendarSalvarPaginas();});
    const texto=document.createElement("textarea");texto.maxLength=6000;texto.value=nota.texto||"";texto.placeholder="Escreva aqui...";
    texto.addEventListener("input",()=>{nota.texto=texto.value;agendarSalvarPaginas();});
    const remover=document.createElement("button");remover.type="button";remover.textContent="Retirar página";
    remover.onclick=()=>{dadosAnotacoes=dadosAnotacoes.filter(x=>x.id!==nota.id);renderizarAnotacoes();agendarSalvarPaginas();};
    const rodape=document.createElement("small");rodape.textContent="Registro "+String(inicio+indice+1).padStart(2,"0");
    card.append(titulo,texto,rodape,remover);area.append(card);
  });
  const anterior=document.getElementById("anotacoes-anterior"),proxima=document.getElementById("anotacoes-proxima");
  if(anterior)anterior.disabled=paginaAnotacoes===0;
  if(proxima)proxima.disabled=paginaAnotacoes>=total-1;
  const indicador=document.getElementById("anotacoes-pagina");
  if(indicador)indicador.textContent=(paginaAnotacoes+1)+" / "+total;
}
document.getElementById("anotacoes-anterior").onclick=()=>{if(paginaAnotacoes>0){paginaAnotacoes--;renderizarAnotacoes();}};
document.getElementById("anotacoes-proxima").onclick=()=>{if((paginaAnotacoes+1)*4<dadosAnotacoes.length){paginaAnotacoes++;renderizarAnotacoes();}};
document.getElementById("form-nova-anotacao").onsubmit=async e=>{
  e.preventDefault();
  const f=e.currentTarget;
  const campoTitulo=f.querySelector('[name="titulo"]');
  const campoTexto=f.querySelector('[name="texto"]');
  const titulo=(campoTitulo?.value||"").trim();
  if(!titulo){campoTitulo?.focus();return;}
  if(dadosAnotacoes.length>=30){alert("O caderno comporta até 30 páginas de anotações.");return;}
  const novaNota={id:gerarIdLocal(),titulo,texto:campoTexto?.value||""};
  // Registra primeiro no estado e no armazenamento local. A interface nunca deve
  // descartar a nota por uma falha secundária de renderização ou de rede.
  dadosAnotacoes.push(novaNota);
  salvarRascunhoAnotacoes();
  paginaAnotacoes=Math.floor((dadosAnotacoes.length-1)/4);
  if(campoTitulo)campoTitulo.value="";
  if(campoTexto)campoTexto.value="";
  try{
    renderizarAnotacoes();
  }catch(erroRender){
    console.error("[Allyn] Erro ao desenhar cartão de anotação:",erroRender);
    estadoPagina("status-anotacoes","Anotação guardada localmente; houve um erro ao atualizar a visualização.");
  }
  agendarSalvarPaginas();
  clearTimeout(timerPaginas);
  await salvarPaginasExtras();
};
function desenharConexoesMapa(){
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.classList.add("linhas-mapa-mental");
  svg.setAttribute("aria-hidden","true");
  svg.style.width=areaNos.scrollWidth+"px";svg.style.height=areaNos.scrollHeight+"px";
  const base=areaNos.getBoundingClientRect();
  dadosMapaMental.links.forEach(l=>{
    const a=areaNos.querySelector('[data-no-id="'+l.from+'"]'),b=areaNos.querySelector('[data-no-id="'+l.to+'"]');
    if(!a||!b)return;
    const ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect();
    const x1=ra.left-base.left+areaNos.scrollLeft+ra.width/2;
    const y1=ra.top-base.top+areaNos.scrollTop+ra.height/2;
    const x2=rb.left-base.left+areaNos.scrollLeft+rb.width/2;
    const y2=rb.top-base.top+areaNos.scrollTop+rb.height/2;
    const linha=document.createElementNS("http://www.w3.org/2000/svg","line");
    linha.setAttribute("x1",x1);linha.setAttribute("y1",y1);linha.setAttribute("x2",x2);linha.setAttribute("y2",y2);
    linha.setAttribute("stroke","rgba(142,101,35,.78)");linha.setAttribute("stroke-width","2.5");linha.setAttribute("stroke-dasharray","6 4");
    svg.append(linha);
  });
  areaNos.prepend(svg);
}
function renderizarMapaMental(){
  areaNos.replaceChildren();
  if(!dadosMapaMental.nodes.length){const vazio=document.createElement("p");vazio.className="mapa-vazio";vazio.textContent="Seu mapa ainda está vazio. Adicione a primeira informação acima.";areaNos.append(vazio);return;}
  dadosMapaMental.nodes.forEach(no=>{
    const card=document.createElement("article");card.className="no-mapa "+(no.tipo==="anotacao"?"no-mapa-anotacao":"");card.dataset.noId=no.id;
    const selo=document.createElement("small");selo.className="tipo-no-mapa";selo.textContent=no.tipo==="anotacao"?"✎ Anotação":"✦ Informação";
    const titulo=document.createElement("input");titulo.maxLength=80;titulo.value=no.titulo||"";titulo.setAttribute("aria-label","Título do elemento");
    titulo.addEventListener("input",()=>{no.titulo=titulo.value;agendarSalvarPaginas();});
    const descricao=document.createElement("textarea");descricao.maxLength=500;descricao.rows=3;descricao.value=no.descricao||"";descricao.placeholder=no.tipo==="anotacao"?"Escreva sua anotação...":"Detalhes, pistas e relações...";
    descricao.addEventListener("input",()=>{no.descricao=descricao.value;agendarSalvarPaginas();});
    const conexoes=document.createElement("div");conexoes.className="conexoes-mapa";
    const select=document.createElement("select");select.setAttribute("aria-label","Conectar a outra informação");select.add(new Option("Traçar linha até…",""));
    dadosMapaMental.nodes.filter(x=>x.id!==no.id).forEach(x=>select.add(new Option(x.titulo||"Sem título",x.id)));
    const conectar=document.createElement("button");conectar.type="button";conectar.textContent="Conectar";
    conectar.disabled=dadosMapaMental.nodes.length<2;
    conectar.onclick=()=>{if(select.value&&!dadosMapaMental.links.some(l=>(l.from===no.id&&l.to===select.value)||(l.to===no.id&&l.from===select.value))){dadosMapaMental.links.push({from:no.id,to:select.value});agendarSalvarPaginas();renderizarMapaMental();}};
    conexoes.append(select,conectar);
    const ligacoes=dadosMapaMental.links.filter(l=>l.from===no.id||l.to===no.id).map(l=>dadosMapaMental.nodes.find(x=>x.id===(l.from===no.id?l.to:l.from))?.titulo).filter(Boolean);
    const ligados=document.createElement("small");ligados.className="legenda-conexoes";ligados.textContent=ligacoes.length?"Linhas ligadas a: "+ligacoes.join(" · "):"Ainda sem ligações";
    const remover=document.createElement("button");remover.type="button";remover.textContent="Remover elemento";
    remover.onclick=()=>{dadosMapaMental.nodes=dadosMapaMental.nodes.filter(x=>x.id!==no.id);dadosMapaMental.links=dadosMapaMental.links.filter(l=>l.from!==no.id&&l.to!==no.id);renderizarMapaMental();agendarSalvarPaginas();};
    card.append(selo,titulo,descricao,conexoes,ligados,remover);areaNos.append(card);
  });
  desenharConexoesMapa();
}
document.getElementById("form-no-mapa").onsubmit=e=>{
  e.preventDefault();const f=e.currentTarget;
  if(dadosMapaMental.nodes.length>=100){alert("O mapa mental permite até 100 elementos.");return;}
  dadosMapaMental.nodes.push({id:gerarIdLocal(),titulo:f.elements.titulo.value.trim(),descricao:f.elements.descricao.value,tipo:f.elements.tipo.value||"informacao"});
  f.reset();renderizarMapaMental();agendarSalvarPaginas();
};
camposLore().forEach(c=>c.addEventListener("input",agendarSalvarPaginas));
async function carregarPaginasExtras(){
  if(!personagemAtual||!vinculoAtual)return;
  if(!personagemAtual.id)throw new Error("A ficha carregada não possui identificador. Não é seguro carregar ou salvar páginas.");
  const {data,error}=await supabaseClient.rpc("carregar_paginas_grimorio_por_id",{p_personagem_id:personagemAtual.id,p_nome:personagemAtual.nome,p_vinculo:vinculoAtual});
  if(error||!data?.ok)throw new Error(data?.erro||error?.message||"Não foi possível carregar as páginas.");
  aplicarCamposLore(data.lore||"");
  dadosAnotacoes=lerAnotacoes(data.anotacoes??"");
  console.info("[Allyn] Anotações carregadas do grimório:",dadosAnotacoes.length);
  const chaveRascunho=chaveRascunhoAnotacoes();
  if(chaveRascunho){
    // Um rascunho local pode conter uma edição mais recente que a última resposta do servidor.
    try{
      const rascunho=localStorage.getItem(chaveRascunho);
      if(rascunho){
        const recuperado=lerAnotacoes(rascunho);
        if(recuperado.length && JSON.stringify(recuperado)!==JSON.stringify(dadosAnotacoes)){
          dadosAnotacoes=recuperado;
          console.warn("[Allyn] Recuperando anotações locais ainda não confirmadas pelo servidor.");
          agendarSalvarPaginas();
        }
      }
    }catch(e){console.warn("Falha ao recuperar rascunho local.",e);}
  }
  renderizarAnotacoes();
  requestAnimationFrame(()=>renderizarAnotacoes());
  dadosMapaMental=data.mapa||{nodes:[],links:[]};
  dadosMapaMental.nodes=(dadosMapaMental.nodes||[]).map(n=>({...n,tipo:n.tipo||"informacao"}));
  dadosMapaMental.links=dadosMapaMental.links||[];
  renderizarMapaMental();
  await carregarCalendarioGrimorio();
}
async function carregarCalendarioGrimorio(){
  const lista=document.getElementById("calendario-eventos"),missoes=document.getElementById("grimorio-missoes");
  lista.replaceChildren();missoes.replaceChildren();
  if(!campanhaOrigem){
    const p=document.createElement("p");p.textContent="Abra este grimório dentro de uma campanha para consultar o calendário do Asylum.";lista.append(p);
    missoes.append(p.cloneNode(true));return;
  }
  const {data,error}=await supabaseClient.rpc("calendario_campanha",{p_token:localStorage.getItem("allyn_conta_sessao"),p_campanha:campanhaOrigem});
  if(error||!data)throw new Error(error?.message||"Não foi possível carregar o calendário.");
  const eventos=data.eventos||[];
  const contexto=document.getElementById("calendario-contexto");
  contexto.textContent=data.data_atual
    ? "Data atual do universo: "+new Date(data.data_atual+"T12:00:00").toLocaleDateString("pt-BR")
    : "O mestre ainda não definiu a data atual do universo.";
  const criarEvento=e=>{
    const card=document.createElement("article");card.className="evento-calendario";
    const dataEvento=new Date(e.data+"T12:00:00").toLocaleDateString("pt-BR");
    const h=document.createElement("h3");h.textContent=e.titulo;
    const meta=document.createElement("small");meta.textContent=dataEvento+" · "+e.categoria+" · "+e.status;
    const desc=document.createElement("p");desc.textContent=e.descricao||"Sem detalhes adicionais.";
    card.append(meta,h,desc);return card;
  };
  const visiveis=eventos.filter(e=>e.categoria!=="Missão");
  const designacoes=eventos.filter(e=>e.categoria==="Missão");
  if(!visiveis.length)lista.append(Object.assign(document.createElement("p"),{textContent:"Nenhum evento publicado para esta campanha."}));
  visiveis.forEach(e=>lista.append(criarEvento(e)));
  if(!designacoes.length)missoes.append(Object.assign(document.createElement("p"),{textContent:"Nenhuma missão designada no momento."}));
  designacoes.forEach(e=>missoes.append(criarEvento(e)));
}

