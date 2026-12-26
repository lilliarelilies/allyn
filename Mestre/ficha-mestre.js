/* Consulta de grimórios pelo mestre. Nenhuma operação de escrita. */
const abrirFichaMestre=(()=>{
    const dialog=document.getElementById("ficha-mestre-dialogo");
    const titulo=document.getElementById("ficha-mestre-titulo");
    const status=document.getElementById("ficha-mestre-status");
    const cabecalho=document.getElementById("ficha-mestre-identidade");
    const secao=document.getElementById("ficha-mestre-conteudo");
    const abas=[...dialog.querySelectorAll("[data-ficha-mestre-aba]")];
    const atualizar=document.getElementById("ficha-mestre-atualizar");
    const grupos={"Força":["Atletismo","Briga","Intimidação física"],"Destreza":["Acrobacia","Armas brancas","Furtividade","Pontaria","Prestidigitação"],"Constituição":["Resistência","Sobrevivência física"],"Inteligência":["Alquimia","Ciências naturais","Erudição","História","Investigação","Medicina"],"Presença":["Atuação","Enganação","Etiqueta","Liderança","Persuasão"],"Ocultismo":["Percepção sobrenatural","Presságios","Rituais","Simbologia","Tradições esotéricas"]};
    const habilidades={"Último fôlego":"Continuar uma ação urgente apesar do esgotamento. A aplicação da habilidade depende da natureza da ação (fala ou movimento). As condições específicas de cada tipo de ação ainda serão definidas.","Improviso":"Transformar um objeto disponível em solução temporária.","Mãos firmes":"Concluir uma tarefa delicada sob pressão. A possibilidade de concluir a tarefa depende dos atributos exigidos por ela. A habilidade não permite superar limitações incompatíveis com a tarefa: por exemplo, um personagem com Força 1 não conseguiria empurrar uma pedra sob pressão, nem um personagem com Ocultismo 1 conseguiria realizar um ritual sob pressão.","Instinto de fuga":"Reagir a uma ameaça súbita procurando abrigo.","Amparo":"Ajudar um aliado abalado a recuperar a compostura.","Lição aprendida":"Aproveitar a experiência de uma falha anterior em situação semelhante. Após uma falha, a segunda tentativa pode receber uma DT reduzida ou um bônus de +5 no resultado do dado. É obrigatório realizar uma nova rolagem.","Força emprestada":"Cooperar com um aliado em uma tarefa física difícil.","Sangue frio":"Resistir ao pânico imediato sem eliminar suas consequências."};
    const graus=["Sem treinamento","Treinado","Proficiente","Mestre"];
    const bonus=[0,3,6,10];
    let id=null, abertura=0, aba="ficha", ficha=null, buscando=false;
    const el=(tag,txt="",classe="")=>{
        const e=document.createElement(tag);e.textContent=txt;if(classe)e.className=classe;return e;
    };
    function grupo(nome){
        const s=el("section","","ficha-mestre-grupo");
        s.append(el("h3",nome));return s;
    }
    const valor=(v)=>v==null?"—":String(v);
    function registro(titulo,conteudo,classe=""){
        const item=el("article","","ficha-mestre-registro "+classe);
        item.append(el("strong",titulo),el("p",valor(conteudo),"ficha-mestre-texto"));return item;
    }
    function json(valorOriginal){
        let dado=valorOriginal;
        for(let n=0;n<2 && typeof dado==="string";n++){
            if(!dado.trim())return "";
            try{dado=JSON.parse(dado);}catch{return dado;}
        }
        return dado;
    }
    function textoDado(v){
        return v&&typeof v==="object"?JSON.stringify(v,null,2):valor(v);
    }
    function renderCabecalho(){
        const foto=criarRetratoPersonagem(ficha,"span");
        const info=el("div","","ficha-mestre-resumo");
        info.append(el("h3",ficha.nome),el("p",["Nível "+ficha.nivel,ficha.classe,ficha.especializacao].filter(Boolean).join(" · ")));
        const recursos=el("div","","ficha-mestre-recursos");
        for(const [nome,v] of [["Vida",ficha.vida+"/"+ficha.vidaMax],["Sanidade",ficha.sanidade+"/"+ficha.sanidadeMax],["Exposição",ficha.exposicao+"%"]]){
            const item=el("div");item.append(el("small",nome),el("strong",v));recursos.append(item);
        }
        const condicoes=(ficha.condicoes||[]).map(c=>c+(ficha.rodadasCondicoes?.[c]?" ("+ficha.rodadasCondicoes[c]+" rod.)":""));
        info.append(recursos,el("p",condicoes.length?"Condições: "+condicoes.join(" · "):"Sem condições ativas."));
        cabecalho.replaceChildren(foto,info);
    }
    function renderFicha(){
        const atributos=ficha.atributos||{}, pericias=ficha.pericias||{};
        const grade=el("div","","ficha-mestre-atributos");
        const usados=new Set();
        for(const [nome,lista] of Object.entries(grupos)){
            const card=grupo(nome);
            card.append(el("strong",valor(atributos[nome]??0),"ficha-mestre-valor-atributo"));
            const ul=el("ul","","ficha-mestre-pericias");
            for(const nomePericia of lista){
                usados.add(nomePericia);
                const grau=Number(pericias[nomePericia]??0);
                const total=Number(atributos[nome]??0)+(bonus[grau]??0);
                const li=el("li");
                const rotulo=el("span",nomePericia);
                rotulo.append(el("small",graus[grau]??valor(grau)));
                li.append(rotulo,el("strong",Number.isFinite(total)?(total>=0?"+":"")+total:"—"));ul.append(li);
            }
            card.append(ul);grade.append(card);
        }
        // Não omitir entradas adicionais que venham de novas regras.
        const outros=Object.entries(atributos).filter(([k])=>!Object.hasOwn(grupos,k));
        const extras=Object.entries(pericias).filter(([k])=>!usados.has(k));
        if(outros.length||extras.length){
            const card=grupo("Outros valores");for(const [k,v] of outros)card.append(registro(k,textoDado(v)));
            for(const [k,v] of extras)card.append(registro(k,graus[v]??textoDado(v)));grade.append(card);
        }
        const hab=grupo("Habilidades");
        if(!ficha.habilidades?.length)hab.append(el("p","Nenhuma habilidade registrada.","nota-ferramenta"));
        else for(const h of ficha.habilidades){
            const nome=typeof h==="string"?h:h.nome||"Habilidade";
            const descricao=typeof h==="string"?(Object.hasOwn(habilidades,h)?habilidades[h]:""):h.descricao||textoDado(h);
            hab.append(registro(nome,descricao));
        }
        secao.append(grade,hab);
    }
    function renderInventario(){
        const lista=ficha.inventario||[];
        if(!lista.length){secao.append(el("p","Nenhum item registrado.","nota-ferramenta"));return;}
        const grade=el("div","","ficha-mestre-itens");
        for(const item of lista){
            const card=el("article","","ficha-mestre-grupo ficha-mestre-item");
            // O grimório aceita somente imagens raster armazenadas como data URL.
            // Não carregar HTML, SVG arbitrário ou URLs remotas inseridas por um jogador.
            if(typeof item.imagem==="string"&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(item.imagem)){
                const img=el("img");img.alt=item.nome||"Item";img.loading="lazy";img.src=item.imagem;card.append(img);
            }else if(item.icone)card.append(el("small",item.icone,"ficha-mestre-icone"));
            const texto=el("div");
            texto.append(el("strong",(item.favorito?"✦ ":"")+(item.nome||"Item")+" ×"+valor(item.quantidade)),el("p",item.descricao||"","ficha-mestre-texto"));
            if(item.favorito)texto.append(el("small","Favorito"));
            card.append(texto);grade.append(card);
        }
        secao.append(grade);
    }
    function renderLore(){
        let dados=json(ficha.lore);
        if(typeof dados==="string")dados={historia:dados};
        const rotulos={historia:"História do personagem",aparencia:"Aparência",personalidade:"Personalidade",relacoes:"Relações importantes"};
        const resto=dados&&typeof dados==="object"?Object.keys(dados).filter(k=>!Object.hasOwn(rotulos,k)):[];
        for(const k of [...Object.keys(rotulos),...resto])secao.append(registro(rotulos[k]||k,dados?.[k]?textoDado(dados[k]):"Não preenchido."));
    }
    function renderAnotacoes(){
        let dados=json(ficha.anotacoes);
        if(dados&&typeof dados==="object"&&!Array.isArray(dados))dados=dados.anotacoes??dados.notas??[dados];
        if(typeof dados==="string"&&dados)dados=[{titulo:"Anotação anterior",texto:dados}];
        if(!Array.isArray(dados)||!dados.length){secao.append(el("p","Nenhuma anotação registrada.","nota-ferramenta"));return;}
        for(const n of dados)secao.append(registro(n?.titulo||"Anotação",n?.texto??n?.conteudo??textoDado(n)));
    }
    function renderMapa(){
        const mapa=ficha.mapa||{}, nos=Array.isArray(mapa.nodes)?mapa.nodes:[], links=Array.isArray(mapa.links)?mapa.links:[];
        if(!nos.length){secao.append(el("p","Nenhuma informação no mapa mental.","nota-ferramenta"));return;}
        const porId=new Map(nos.map(n=>[n.id,n]));
        const grade=el("div","","ficha-mestre-itens");
        for(const no of nos){
            const card=grupo(no.titulo||"Sem título");
            card.append(el("small",no.tipo==="anotacao"?"Anotação":"Informação"),el("p",no.descricao||"","ficha-mestre-texto"));
            const ligacoes=links.filter(l=>l.from===no.id||l.to===no.id).map(l=>porId.get(l.from===no.id?l.to:l.from)).filter(Boolean);
            card.append(el("small",ligacoes.length?"Conexões: "+ligacoes.map(n=>n.titulo||"Sem título").join(" · "):"Sem conexões"));
            grade.append(card);
        }
        secao.append(grade);
    }
    const renders={ficha:renderFicha,inventario:renderInventario,lore:renderLore,anotacoes:renderAnotacoes,mapa:renderMapa};
    function renderAba(){
        abas.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.fichaMestreAba===aba)));
        secao.replaceChildren();
        if(ficha)renders[aba]();
    }
    async function consultar(forcar=false){
        if(!dialog.open||!id||buscando)return;
        const atual=abertura, personagem=id;
        buscando=true;atualizar.disabled=true;
        if(!ficha||forcar)status.textContent="Carregando ficha…";
        try{
            const {data,error}=await supabaseClient.rpc("mestre_consultar_ficha",{
                ...parametros(),p_personagem:personagem,p_versao:forcar?null:(ficha?.versao??null)
            });
            if(atual!==abertura||!dialog.open)return;
            if(error||!data||(!data.inalterada&&data.id!==personagem))throw Error(error?.message||"Ficha indisponível.");
            if(!data.inalterada){
                ficha=data;titulo.textContent=ficha.nome;renderCabecalho();renderAba();
            }
            status.textContent="Atualizada às "+new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
        }catch(e){
            if(atual!==abertura||!dialog.open)return;
            // Nunca continuar exibindo detalhes quando a autorização falhar.
            ficha=null;cabecalho.replaceChildren();secao.replaceChildren();
            status.textContent="Não foi possível consultar a ficha. "+(e.message||"Tente atualizar.");
        }finally{
            if(atual===abertura){buscando=false;atualizar.disabled=false;}
        }
    }
    abas.forEach(b=>b.onclick=()=>{
        aba=b.dataset.fichaMestreAba;renderAba();
        secao.scrollIntoView({block:"nearest"});
    });
    atualizar.onclick=()=>consultar(true);
    dialog.querySelector("[data-fechar-ficha-mestre]").onclick=()=>dialog.close();
    dialog.addEventListener("close",()=>{
        ++abertura;id=null;ficha=null;buscando=false;
        titulo.textContent="Ficha completa";status.textContent="";
        cabecalho.replaceChildren();secao.replaceChildren();
    });
    setInterval(()=>{if(dialog.open&&!document.hidden)consultar();},10000);
    document.addEventListener("visibilitychange",()=>{if(dialog.open&&!document.hidden)consultar();});
    return (personagem)=>{
        ++abertura;id=personagem.id;aba="ficha";ficha=null;buscando=false;
        titulo.textContent=personagem.nome;cabecalho.replaceChildren();renderAba();
        if(!dialog.open)dialog.showModal();
        dialog.scrollTop=0;consultar(true);
    };
})();
