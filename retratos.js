// O mesmo retrato do grimório é usado em todos os painéis.
// A versão do objeto vem das consultas da campanha; só muda quando a foto muda.
function criarRetratoPersonagem(personagem, tag="div"){
    const retrato=document.createElement(tag);
    retrato.className="retrato";
    retrato.textContent="✧";
    if(!personagem?.id||!personagem.fotoVersao)return retrato;
    const {data}=supabaseClient.storage.from("retratos-personagens").getPublicUrl(personagem.id+"/retrato");
    if(!data?.publicUrl)return retrato;
    const url=new URL(data.publicUrl);
    url.searchParams.set("cacheNonce",String(personagem.fotoVersao));
    const img=document.createElement("img");
    img.alt="";
    img.loading="lazy";
    img.decoding="async";
    img.onerror=()=>img.remove();
    img.src=url.href;
    retrato.append(img);
    return retrato;
}
