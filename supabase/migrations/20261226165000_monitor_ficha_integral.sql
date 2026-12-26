-- Restaura os vínculos multicampanha e o cache dos retratos no monitor.
-- Apenas funções: nenhuma ficha, imagem, campanha ou histórico é regravado.
CREATE OR REPLACE FUNCTION public.monitor_campanha(p_token text, p_mestre_token text, p_campanha uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare c private.campanhas%rowtype; conta uuid;
begin
 select * into c from private.campanhas
 where id=p_campanha and mestre_id=private.mestre_da_sessao(p_token,p_mestre_token);
 if not found then raise exception 'Acesso negado'; end if;
 conta:=private.conta_da_sessao(p_token);
 return jsonb_build_object(
  'nome',c.nome,'descricao',c.descricao,'convite_codigo',c.convite_codigo,
  'rodada',c.rodada,'ferramentas',c.ferramentas_mestre,
  'personagens',(select coalesce(jsonb_agg(jsonb_build_object(
   'id',p.id,
   'fotoVersao',(select concat_ws(':',o.version,o.updated_at) from storage.objects o
       where o.bucket_id='retratos-personagens' and o.name=p.id::text||'/retrato'),
   'podeExcluir',coalesce(p.conta_id=conta,false) and not exists(
      select 1 from private.campanha_personagens cp where cp.personagem_id=p.id and cp.campanha_id<>c.id),
   'exclusaoBloqueadaPorCampanhas',coalesce(p.conta_id=conta,false) and exists(
      select 1 from private.campanha_personagens cp where cp.personagem_id=p.id and cp.campanha_id<>c.id),
   'nome',p.nome,'nivel',p.nivel,'classe',p.classe,'especializacao',p.especializacao,
   'vida',p.vida_atual,'vidaMax',p.vida_maxima,'sanidade',p.sanidade_atual,
   'sanidadeMax',p.sanidade_maxima,'exposicao',p.exposicao,
   'condicoes',array_remove(array[
    case when p.envenenado then 'Envenenado' end,
    case when p.machucado then 'Machucado' end,
    case when p.sufocando then 'Sufocando' end,
    case when p.combustao then 'Em combustão' end,
    case when p.morrendo then 'Morrendo' end],null)
  ) order by p.nome,p.id), '[]'::jsonb) from private.personagens p
  where private.personagem_na_campanha(p.id,c.id))
 );
end
$function$;

-- A aplicação autentica por sessão de conta própria (não Supabase Auth).
-- O mestre da campanha pode consultar um grimório vinculado sem a senha
-- do jogador. Nunca retornar vínculo, hash, token ou credenciais.
CREATE OR REPLACE FUNCTION public.mestre_consultar_ficha(p_token text, p_mestre_token text, p_campanha uuid, p_personagem uuid, p_versao text default null)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
declare conta uuid; p private.personagens%rowtype; paginas private.personagem_paginas%rowtype; dados jsonb; versao text;
begin
 conta:=private.conta_da_sessao(p_token);
 if conta is null or not exists (
  select 1 from private.campanhas c join private.mestres m on m.id=c.mestre_id
   where c.id=p_campanha and m.conta_id=conta
 ) then raise exception 'Acesso negado' using errcode='42501'; end if;
 select * into p from private.personagens
  where id=p_personagem and private.personagem_na_campanha(id,p_campanha);
 if not found then raise exception 'Acesso negado' using errcode='42501'; end if;
 select * into paginas from private.personagem_paginas where personagem_id=p.id;
 dados:=jsonb_build_object(
  'id',p.id,'nome',p.nome,'nivel',p.nivel,'classe',p.classe,'especializacao',p.especializacao,
  'fotoVersao',(select concat_ws(':',o.version,o.updated_at) from storage.objects o
    where o.bucket_id='retratos-personagens' and o.name=p.id::text||'/retrato'),
  'vida',p.vida_atual,'vidaMax',p.vida_maxima,'sanidade',p.sanidade_atual,
  'sanidadeMax',p.sanidade_maxima,'exposicao',p.exposicao,
  'condicoes',array_remove(array[
   case when p.envenenado then 'Envenenado' end,
   case when p.machucado then 'Machucado' end,
   case when p.sufocando then 'Sufocando' end,
   case when p.combustao then 'Em combustão' end,
   case when p.morrendo then 'Morrendo' end],null),
  'rodadasCondicoes',jsonb_build_object('Envenenado',p.envenenado_rodadas,'Machucado',p.machucado_rodadas,'Em combustão',p.combustao_rodadas),
  'atributos',coalesce(p.atributos,'{}'::jsonb),'pericias',coalesce(p.pericias,'{}'::jsonb),
  'habilidades',coalesce(p.habilidades,'[]'::jsonb),
  'inventario',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'nome',i.nome,'quantidade',i.quantidade,
    'descricao',i.descricao,'icone',i.icone,'imagem',i.imagem,'favorito',i.favorito) order by i.favorito desc,i.nome,i.id),'[]'::jsonb)
    from private.inventario i where i.personagem_id=p.id),
  'lore',coalesce(paginas.lore,''),'anotacoes',coalesce(paginas.anotacoes,''),
  'mapa',coalesce(paginas.mapa,'{"nodes":[],"links":[]}'::jsonb)
 );
 versao:=md5(dados::text);
 if versao=p_versao then return jsonb_build_object('inalterada',true,'versao',versao); end if;
 return dados||jsonb_build_object('versao',versao);
end
$function$;
revoke all on function public.mestre_consultar_ficha(text,text,uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.mestre_consultar_ficha(text,text,uuid,uuid,text) to anon, authenticated;
notify pgrst, 'reload schema';
