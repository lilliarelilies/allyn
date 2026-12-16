alter table private.campanhas add column if not exists ferramentas_mestre jsonb not null default '{"afinidades":{},"iniciativa":[],"atual":null}'::jsonb;

CREATE OR REPLACE FUNCTION public.monitor_campanha(p_token text, p_mestre_token text, p_campanha uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ declare c private.campanhas%rowtype; begin select * into c from private.campanhas where id=p_campanha and mestre_id=private.mestre_da_sessao(p_token,p_mestre_token); if not found then raise exception 'Acesso negado'; end if; return jsonb_build_object('nome',c.nome,'convite_codigo',c.convite_codigo,'rodada',c.rodada,'ferramentas',c.ferramentas_mestre,'personagens',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'podeExcluir',coalesce(p.conta_id=private.conta_da_sessao(p_token),false),'nome',p.nome,'nivel',p.nivel,'classe',p.classe,'especializacao',p.especializacao,'vida',p.vida_atual,'vidaMax',p.vida_maxima,'sanidade',p.sanidade_atual,'sanidadeMax',p.sanidade_maxima,'exposicao',p.exposicao,'condicoes',array_remove(array[case when p.envenenado then 'Envenenado' end,case when p.machucado then 'Machucado' end,case when p.sufocando then 'Sufocando' end,case when p.combustao then 'Em combustão' end,case when p.morrendo then 'Morrendo' end],null))), '[]'::jsonb) from private.personagens p where p.campanha_id=c.id)); end $function$
;

create or replace function public.mestre_ferramentas(p_token text,p_mestre_token text,p_campanha uuid,p_acao text,p_dados jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 c private.campanhas%rowtype;
 f jsonb; a jsonb; i jsonb; h jsonb; ent jsonb; pc private.personagens%rowtype;
 pid uuid; chave text; cl text; motivo text; tipo text; nome text; id_atual text;
 pontos integer; delta integer; valor integer; pos integer; total integer;
begin
 select * into c from private.campanhas where id=p_campanha and mestre_id=private.mestre_da_sessao(p_token,p_mestre_token) for update;
 if not found then raise exception 'Acesso negado'; end if;
 f:=c.ferramentas_mestre; a:=coalesce(f->'afinidades','{}'); i:=coalesce(f->'iniciativa','[]'); id_atual:=f->>'atual';
 if p_dados is null or jsonb_typeof(p_dados)<>'object' then raise exception 'Dados inválidos'; end if;
 if p_acao in ('afinidade','desvincular','excluir','iniciativa_jogador') then
   pid:=(p_dados->>'personagem')::uuid;
   select * into pc from private.personagens where id=pid and campanha_id=c.id for update;
   if not found then raise exception 'Personagem não encontrado nesta campanha'; end if;
 end if;
 case p_acao
 when 'afinidade' then
   cl:=p_dados->>'classe'; motivo:=btrim(coalesce(p_dados->>'motivo','')); delta:=(p_dados->>'delta')::int;
   if cl is null or cl not in ('Acolhedor','Alquimista','Errante','Guardião','Ocultista','Oráculo') or delta is null or delta not in (-1,1) or length(motivo) not between 1 and 240 then raise exception 'Informe a classe e o motivo (até 240 caracteres)'; end if;
   if pc.nivel>=5 then raise exception 'Tendências são registradas até o nível IV'; end if;
   h:=coalesce(a->pid::text,'{"pontos":{},"historico":[]}');
   pontos:=coalesce((h->'pontos'->>cl)::int,0)+delta;
   if pontos<0 then raise exception 'A pontuação não pode ficar negativa'; end if;
   h:=jsonb_set(h,array['pontos',cl],to_jsonb(pontos),true);
   h:=jsonb_set(h,array['historico'],coalesce(h->'historico','[]')||jsonb_build_array(jsonb_build_object('classe',cl,'delta',delta,'motivo',motivo,'data',now())));
   a:=jsonb_set(a,array[pid::text],h,true);
 when 'resetar_rodada' then
   if (p_dados->>'rodada')::bigint is distinct from c.rodada then raise exception 'Rodada desatualizada'; end if;
   update private.campanhas set rodada=0 where id=c.id;
   id_atual:=null;
 when 'desvincular','excluir' then
   if p_acao='excluir' then
      if pc.conta_id is distinct from private.conta_da_sessao(p_token) then raise exception 'Você só pode excluir definitivamente fichas da sua própria conta'; end if;
      delete from private.personagens where id=pid and campanha_id=c.id;
   else
      update private.personagens set campanha_id=null where id=pid and campanha_id=c.id;
   end if;
   a:=a-pid::text;
   select coalesce(jsonb_agg(e order by ord),'[]') into i from jsonb_array_elements(i) with ordinality as t(e,ord) where e->>'personagem' is distinct from pid::text;
 when 'iniciativa_jogador','iniciativa_npc' then
   if jsonb_array_length(i)>=100 then raise exception 'Limite de 100 participantes'; end if;
   valor:=(p_dados->>'valor')::int;
   if valor is null or valor not between -999 and 999 then raise exception 'Iniciativa inválida'; end if;
   if p_acao='iniciativa_jogador' then
     if exists(select 1 from jsonb_array_elements(i) e where e->>'personagem'=pid::text) then raise exception 'Personagem já está na iniciativa'; end if;
     nome:=pc.nome; tipo:='Jogador';
   else
     nome:=btrim(coalesce(p_dados->>'nome','')); tipo:=p_dados->>'tipo';
     if length(nome) not between 1 and 40 or tipo is null or tipo not in ('NPC','Inimigo') then raise exception 'Nome ou tipo inválido'; end if;
   end if;
   i:=i||jsonb_build_array(jsonb_build_object('id',gen_random_uuid()::text,'personagem',pid,'nome',nome,'tipo',tipo,'valor',valor));
 when 'iniciativa_editar','iniciativa_remover' then
   chave:=p_dados->>'id';
   if not exists(select 1 from jsonb_array_elements(i) e where e->>'id'=chave) then raise exception 'Participante não encontrado'; end if;
   if p_acao='iniciativa_editar' then
     valor:=(p_dados->>'valor')::int;
     if valor is null or valor not between -999 and 999 then raise exception 'Iniciativa inválida'; end if;
     select coalesce(jsonb_agg(case when e->>'id'=chave then jsonb_set(e,'{valor}',to_jsonb(valor)) else e end order by ord),'[]') into i from jsonb_array_elements(i) with ordinality t(e,ord);
   else
     select coalesce(jsonb_agg(e order by ord),'[]') into i from jsonb_array_elements(i) with ordinality t(e,ord) where e->>'id'<>chave;
   end if;
 when 'iniciativa_limpar' then
   i:='[]'; id_atual:=null;
 when 'iniciativa_proximo','iniciativa_anterior' then
   if (p_dados->>'atual') is distinct from id_atual or (p_dados->>'rodada')::bigint is distinct from c.rodada then raise exception 'Iniciativa desatualizada'; end if;
   total:=jsonb_array_length(i);
   if total=0 then raise exception 'Adicione participantes primeiro'; end if;
   select (ord-1)::int into pos from jsonb_array_elements(i) with ordinality t(e,ord) where e->>'id'=id_atual;
   if p_acao='iniciativa_anterior' then
     if pos is null or pos=0 then raise exception 'Já está no primeiro turno'; end if;
     id_atual:=i->(pos-1)->>'id';
   elsif pos is null then
     id_atual:=i->0->>'id';
   elsif pos=total-1 then
     perform public.mestre_avancar_rodada(p_token,p_mestre_token,p_campanha,c.rodada);
     id_atual:=i->0->>'id';
   else
     id_atual:=i->(pos+1)->>'id';
   end if;
 else raise exception 'Ação inválida';
 end case;
 -- A ordem é estável em empates; entradas de fichas desvinculadas são descartadas.
 select coalesce(jsonb_agg(e order by (e->>'valor')::int desc,ord),'[]') into i
 from jsonb_array_elements(i) with ordinality t(e,ord)
 where e->>'personagem' is null or exists(select 1 from private.personagens p where p.id=(e->>'personagem')::uuid and p.campanha_id=c.id);
 if not exists(select 1 from jsonb_array_elements(i) e where e->>'id'=id_atual) then id_atual:=null; end if;
 update private.campanhas set ferramentas_mestre=jsonb_build_object('afinidades',a,'iniciativa',i,'atual',id_atual) where id=c.id;
end $$;
revoke all on function public.mestre_ferramentas(text,text,uuid,text,jsonb) from public;
grant execute on function public.mestre_ferramentas(text,text,uuid,text,jsonb) to anon, authenticated;
