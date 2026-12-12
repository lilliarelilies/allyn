
console.log("Allyn RPG iniciado!");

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

let paginaAtual = 0;
let personagemAtual = null;
let criandoPersonagem = false;
let vinculoAtual = null;

// =========================================
// MEMÓRIA DO ÚLTIMO PERSONAGEM NESTE COMPUTADOR
// =========================================

const CHAVE_ULTIMO_PERSONAGEM = "allyn_ultimo_personagem";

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
const ultimoPersonagemSalvo = localStorage.getItem(CHAVE_ULTIMO_PERSONAGEM);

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
    document.querySelectorAll('input.valor-atributo').forEach(campo => { campo.value = '0'; });
    document.querySelectorAll('.seletor-pericia').forEach(botao => definirGrauPericia(botao, 0));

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
    }
    atualizarPontosDisponiveis();
    preencherStatusPersonagem(personagem);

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

        try {

            let data;
            let error;

            // =====================================
            // NOVO PERSONAGEM
            // =====================================

            if (criandoPersonagem) {

                ({ data, error } = await supabaseClient
                    .rpc("criar_personagem", {

                        p_nome: nomePersonagem,
                        p_vinculo: vinculoPersonagem

                    }));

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

                alert(
                    data?.erro ||
                    "Não foi possível concluir o vínculo."
                );

                return;

            }

            // =====================================
            // PERSONAGEM CARREGADO
            // =====================================

            personagemAtual = data;
            vinculoAtual = vinculoPersonagem;

            // Salva apenas o nome neste computador. O vínculo nunca é armazenado.
            localStorage.setItem(CHAVE_ULTIMO_PERSONAGEM, personagemAtual.nome);

            // Mantém capa e ficha sincronizadas com o registro do Supabase.
            atualizarCapa(personagemAtual);
            preencherFichaPersonagem(personagemAtual);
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

        } catch (erro) {

            console.error("Erro no vínculo:", erro);

            alert("Ocorreu um erro ao comunicar com o Supabase.");

        } finally {

            vinculo.disabled = false;

        }

    });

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
        campo.max = String(Math.max(0, Math.min(limites.limiteAtributo, limites.atributos - usadosA + valorAtributo(campo))));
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
        const outros = camposAtributos.filter(item => item !== campo).reduce((soma, item) => soma + valorAtributo(item), 0);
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

// STATUS — edição local para testes, sem gravação no Supabase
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
    }
}

function preencherStatusPersonagem(personagem) {
    for (const tipo of ["vida", "sanidade"]) {
        document.getElementById(tipo + "-max").value = 20;
        document.getElementById(tipo + "-atual").value = 20;
    }
    document.getElementById("exposicao-atual").value = inteiroStatus(personagem.exposicao ?? 0, 0, 100);
    document.querySelectorAll(".status-recurso").forEach(atualizarStatus);
}

document.querySelectorAll(".status-recurso").forEach(secao => {
    const tipo = secao.dataset.status;
    const atual = document.getElementById(tipo + "-atual");
    secao.querySelectorAll("input").forEach(campo => {
        campo.addEventListener("input", () => atualizarStatus(secao));
        campo.addEventListener("change", () => {
            if (campo.value === "") campo.value = campo.id.endsWith("-max") ? 1 : 0;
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
