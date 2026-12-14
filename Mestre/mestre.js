const chave="allyn.campanhas.preview";
let campanhas;
try {
    campanhas=JSON.parse(localStorage.getItem(chave))||null
}
catch {
}
if(!Array.isArray(campanhas))campanhas=[ {
    nome:"Campanha de testes",descricao:"Campanha inicial de desenvolvimento",personagens:2
}
];
const grade=document.querySelector("#campanhas"),nova=document.querySelector("#nova"),mesa=document.querySelector("#mesa"),form=document.querySelector("#form");
function elemento(tag,texto,classe) {
    const el=document.createElement(tag);
    el.textContent=texto;
    if(classe)el.className=classe;
    return el
}
function renderizar() {
    grade.replaceChildren();
    for(const campanha of campanhas) {
        const card=elemento("button","","campanha");
        card.type="button";
        card.append(elemento("span","✧","selo"),elemento("h2",campanha.nome),elemento("p",campanha.descricao||"Sem descrição"),elemento("p",campanha.personagens+" personagens"));
        card.onclick=()=> {
            document.querySelector("#mesa-nome").textContent=campanha.nome;
            document.querySelector("#mesa-descricao").textContent=campanha.descricao;
            document.querySelector("#mesa-contagem").textContent=campanha.personagens+" personagens";
            mesa.showModal()
        };
        grade.append(card)
    }
    const add=elemento("button","","campanha adicionar");
    add.type="button";
    add.append(elemento("span","+","selo"),elemento("h2","Nova campanha"));
    add.onclick=()=> {
        form.reset();
        nova.showModal()
    };
    grade.append(add)
}
document.querySelector("#cancelar").onclick=()=>nova.close();
document.querySelector("#fechar-mesa").onclick=()=>mesa.close();
form.onsubmit=e=> {
    e.preventDefault();
    const dados=new FormData(form),nome=String(dados.get("nome")).trim();
    if(!nome)return;
    campanhas.push( {
        nome,descricao:String(dados.get("descricao")).trim(),personagens:0
    });
    try {
        localStorage.setItem(chave,JSON.stringify(campanhas))
    }
    catch {
        alert("Não foi possível salvar a prévia neste navegador.")
    }
    nova.close();
    renderizar()
};
renderizar();
