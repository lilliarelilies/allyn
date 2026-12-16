CREATE OR REPLACE FUNCTION public.monitor_campanha(p_token text, p_mestre_token text, p_campanha uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ declare c private.campanhas%rowtype; begin select * into c from private.campanhas where id=p_campanha and mestre_id=private.mestre_da_sessao(p_token,p_mestre_token); if not found then raise exception 'Acesso negado'; end if; return jsonb_build_object('nome',c.nome,'convite_codigo',c.convite_codigo,'rodada',c.rodada,'ferramentas',c.ferramentas_mestre,'personagens',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'fotoVersao',(select concat_ws(':',o.version,o.updated_at) from storage.objects o where o.bucket_id='retratos-personagens' and o.name=p.id::text||'/retrato'),'podeExcluir',coalesce(p.conta_id=private.conta_da_sessao(p_token),false),'nome',p.nome,'nivel',p.nivel,'classe',p.classe,'especializacao',p.especializacao,'vida',p.vida_atual,'vidaMax',p.vida_maxima,'sanidade',p.sanidade_atual,'sanidadeMax',p.sanidade_maxima,'exposicao',p.exposicao,'condicoes',array_remove(array[case when p.envenenado then 'Envenenado' end,case when p.machucado then 'Machucado' end,case when p.sufocando then 'Sufocando' end,case when p.combustao then 'Em combustão' end,case when p.morrendo then 'Morrendo' end],null))), '[]'::jsonb) from private.personagens p where p.campanha_id=c.id)); end $function$;

CREATE OR REPLACE FUNCTION public.visao_campanha(p_token text, p_campanha uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare conta uuid; c private.campanhas%rowtype;
begin
 conta:=private.conta_da_sessao(p_token);
 if conta is null then raise exception 'Sessão inválida'; end if;
 select * into c from private.campanhas ca where ca.id=p_campanha and exists(select 1 from private.campanha_membros cm where cm.campanha_id=ca.id and cm.conta_id=conta);
 if not found then raise exception 'Acesso negado'; end if;
 return jsonb_build_object('nome',c.nome,'descricao',c.descricao,'rodada',c.rodada,'personagens',(
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'fotoVersao',(select concat_ws(':',o.version,o.updated_at) from storage.objects o where o.bucket_id='retratos-personagens' and o.name=p.id::text||'/retrato'),'nome',p.nome,'nivel',p.nivel,'classe',p.classe,'especializacao',p.especializacao,'vida',p.vida_atual,'vidaMax',p.vida_maxima,'sanidade',p.sanidade_atual,'sanidadeMax',p.sanidade_maxima,'exposicao',p.exposicao,'meu',coalesce(p.conta_id=conta,false),'condicoes',array_remove(array[case when p.envenenado then 'Envenenado' end,case when p.machucado then 'Machucado' end,case when p.sufocando then 'Sufocando' end,case when p.combustao then 'Em combustão' end,case when p.morrendo then 'Morrendo' end],null)) order by p.nome),'[]'::jsonb) from private.personagens p where p.campanha_id=c.id));
end $function$;
