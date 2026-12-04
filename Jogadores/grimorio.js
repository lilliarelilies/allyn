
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

// =========================================
// PREENCHER FICHA DO PERSONAGEM
// =========================================

function preencherFichaPersonagem(personagem) {

    const campoNome = document.getElementById("ficha-nome");
    const campoNivel = document.getElementById("ficha-nivel");
    const campoClasse = document.getElementById("ficha-classe");

    if (campoNome) {
        campoNome.value = personagem.nome ?? "";
    }

    if (campoNivel) {
        campoNivel.value = personagem.nivel ?? 1;
    }

    if (campoClasse) {
        campoClasse.value = personagem.classe ?? "Sobrevivente";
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

            // Atualiza os campos visuais da ficha com os dados recebidos do Supabase.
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
//       PRÉ-VISUALIZAÇÃO DA FOTO
// =========================================

const inputFoto = document.getElementById("input-foto");
const fotoPreview = document.getElementById("foto-preview");
const placeholderFoto = document.getElementById("placeholder-foto");

if (inputFoto) {

    inputFoto.addEventListener("change", function() {

        const arquivo = inputFoto.files[0];

        if (!arquivo) return;

        if (!arquivo.type.startsWith("image/")) {

            alert("Selecione um arquivo de imagem.");

            inputFoto.value = "";

            return;

        }

        const imagemURL = URL.createObjectURL(arquivo);

        fotoPreview.src = imagemURL;

        fotoPreview.hidden = false;

        placeholderFoto.hidden = true;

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
