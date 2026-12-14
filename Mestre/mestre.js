// Dados demonstrativos do monitor

const campanha = new URLSearchParams(location.search).get("campanha") || "Campanha de testes";

document.getElementById("nome-campanha").textContent = campanha;

const condicoes = ["Envenenado", "Machucado", "Sufocando", "Em combustão", "Morrendo"];

const personagens = Array.from({ length: 7 }, (_, indice) => ({
    nome: "Personagem " + (indice + 1),
    nivel: 1,
    classe: "Sobrevivente",
    especializacao: "—",
    vida: 20,
    vidaMax: 20,
    sanidade: 20,
    sanidadeMax: 20,
    exposicao: 0,
    condicoes: []
}));

let rodada = 1;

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

    menos.onclick = () => {

        personagem[chave] = Math.max(0, personagem[chave] - 1);

        atualizar();

    };

    mais.onclick = () => {

        personagem[chave] = Math.min(maximo, personagem[chave] + 1);

        atualizar();

    };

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

        campoNivel.value = personagem.nivel;

        campoNivel.onchange = () => {

            personagem.nivel = Math.max(1, Math.min(10, Math.floor(Number(campoNivel.value) || 1)));

            campoNivel.value = personagem.nivel;

        };

        nivel.append(campoNivel);

        const classe = elemento("td", "");

        for (const chave of ["classe", "especializacao"]) {

            const campo = elemento("input", "");

            campo.value = personagem[chave];

            campo.setAttribute("aria-label", chave);

            campo.onchange = () => {

                personagem[chave] = campo.value;

            };

            classe.append(campo);

        }

        const estados = elemento("td", "", "estados");

        condicoes.forEach((nome, indice) => {

            const botao = elemento("button", nome, "condicao");

            botao.dataset.cor = indice;

            botao.setAttribute("aria-pressed", String(personagem.condicoes.includes(nome)));

            botao.onclick = () => {

                const ativa = personagem.condicoes.includes(nome);

                personagem.condicoes = ativa ? personagem.condicoes.filter(c => c !== nome) : [...personagem.condicoes, nome];

                botao.setAttribute("aria-pressed", String(!ativa));

                atualizarResumo();

            };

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

document.getElementById("avancar").onclick = () => {

    rodada++;

    document.getElementById("rodada").textContent = rodada;

};

renderizar();
