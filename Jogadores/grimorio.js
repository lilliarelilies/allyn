console.log("Allyn RPG iniciado!");

// =========================================
// MODO DESENVOLVEDOR
// =========================================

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
const capa = document.querySelector(".capa");
const miolo = document.querySelector(".miolo");

const paginas = document.querySelectorAll(".pagina");
const cantos = document.querySelectorAll("[class^='canto-virar']");

let paginaAtual = 0;
let personagemAtual = null;
let criandoPersonagem = false;

// =========================================
// ABRIR POPUP
// =========================================

if (nome) {

    nome.addEventListener("keydown", function(event){

        if(event.key !== "Enter") return;

        if(nome.value.trim() === "") return;

        personagemAtual = JSON.parse(
            localStorage.getItem(nome.value)
        );

if(personagemAtual){

    criandoPersonagem = false;

    tituloPopup.textContent = "Confirmar Vínculo";

    textoPopup.textContent =
    "Este grimório já possui um portador. Digite seu vínculo para abrir o grimório.";

}else{

    criandoPersonagem = true;

    tituloPopup.textContent = "Firmar Vínculo";

    textoPopup.textContent =
    "Este grimório ainda não possui um portador. Escolha um vínculo que ligará sua alma a estas páginas.";

}

        overlay.style.display = "flex";

        vinculo.value = "";

        vinculo.focus();

    });

}

// =========================================
// ABRIR GRIMÓRIO
// =========================================

function abrirGrimorio(){

    // Fecha o popup
    overlay.style.display = "none";

    // Abre o livro
    livro.classList.add("aberto");

    setTimeout(function(){

        miolo.style.pointerEvents = "auto";

    },1800);

}
// =========================================
// CONFIRMAR VÍNCULO
// =========================================

if(vinculo){

    vinculo.addEventListener("keydown", function(event){

        if(event.key !== "Enter") return;

        if(vinculo.value.trim() === "") return;

        // =====================================
        // PERSONAGEM NOVO
        // =====================================

        if(criandoPersonagem){

            personagemAtual = {

                nome: nome.value,

                vinculo: vinculo.value,

                classe: "Sobrevivente",

                nivel: 1,

                exposicao: 0

            };

            localStorage.setItem(
                personagemAtual.nome,
                JSON.stringify(personagemAtual)
            );


            if(DEBUG){

                console.log("Novo personagem criado:");

                console.table(personagemAtual);

                console.log("Local Storage:");

                console.table(localStorage);

            }

        abrirGrimorio();

        return;

        }

        // =====================================
        // PERSONAGEM EXISTENTE
        // =====================================

if(personagemAtual.vinculo === vinculo.value){

    if(DEBUG){

        console.log("Personagem carregado:");

        console.table(personagemAtual);

    }

    abrirGrimorio();


        }else{

            alert("Vínculo incorreto.");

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

function virarPagina(event, pagina) {

    // Impede que um clique durante a animação
    // faça o livro avançar novamente.
    if (pagina.classList.contains("virada")) return;

    // Impede novas viradas enquanto a animação
    // anterior ainda está em andamento.
    if (livro.dataset.virando === "true") return;

    // Confirma que esta é a próxima página
    // na sequência do HTML.
    if (paginas[paginaAtual] !== pagina) return;

    livro.dataset.virando = "true";

    // Inicia a animação.
    pagina.classList.add("virada");

    // Aguarda a transição terminar.
    function finalizarVirada(evento) {

        if (evento.target !== pagina) return;
        if (evento.propertyName !== "transform") return;

        pagina.removeEventListener("transitionend", finalizarVirada);

        pagina.style.zIndex = "0";

        paginaAtual++;

        livro.dataset.virando = "false";
    }

    pagina.addEventListener("transitionend", finalizarVirada);

}

// =========================================
// CANTINHO DO DESENVOLVEDOR
// =========================================

if(DEBUG){

    console.log("Conteúdo atual do Local Storage:");

    for(let i = 0; i < localStorage.length; i++){

        const chave = localStorage.key(i);

        console.log(chave);

        console.table(
            JSON.parse(localStorage.getItem(chave))
        );

    }

}
// =========================================
// APAGAR TODOS OS PERSONAGENS (DESENVOLVIMENTO)
// =========================================

//localStorage.clear();