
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

document.querySelectorAll(".seletor-pericia").forEach(function(botao) {
    botao.addEventListener("click", function() {
        definirGrauPericia(botao, (Number(botao.dataset.grau) + 1) % 4);
    });
});

document.querySelectorAll("input.valor-atributo").forEach(function(campo) {
    function atualizarGrupo() {
        campo.closest(".grupo-atributo").querySelectorAll(".seletor-pericia").forEach(atualizarModificadorPericia);
    }
    campo.addEventListener("input", atualizarGrupo);
    campo.addEventListener("change", function() {
        if (campo.value === "" || !Number.isInteger(campo.valueAsNumber)) campo.value = "0";
        atualizarGrupo();
    });
});
