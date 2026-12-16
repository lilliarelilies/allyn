-- Um grimório pode participar de várias campanhas, sem duplicar a ficha.
create table if not exists private.campanha_personagens (
 campanha_id uuid not null references private.campanhas(id) on delete cascade,
 personagem_id uuid not null references private.personagens(id) on delete cascade,
 primary key(campanha_id,personagem_id)
);
create index if not exists campanha_personagens_personagem_idx on private.campanha_personagens(personagem_id,campanha_id);
alter table private.campanha_personagens enable row level security;
revoke all on private.campanha_personagens from public,anon,authenticated;

insert into private.campanha_personagens(campanha_id,personagem_id)
select campanha_id,id from private.personagens where campanha_id is not null on conflict do nothing;

create or replace function private.personagem_na_campanha(p_personagem uuid,p_campanha uuid)
returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from private.campanha_personagens cp where cp.personagem_id=p_personagem and cp.campanha_id=p_campanha)
$$;
revoke all on function private.personagem_na_campanha(uuid,uuid) from public,anon,authenticated;

create or replace function public.associar_personagem_campanha(p_token text,p_campanha uuid,p_personagem uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare conta uuid;
begin
 conta:=private.conta_da_sessao(p_token);
 if conta is null or not exists(select 1 from private.campanha_membros where conta_id=conta and campanha_id=p_campanha) then raise exception 'Acesso negado'; end if;
 perform 1 from private.campanhas where id=p_campanha for update;
 if not found then raise exception 'Campanha não encontrada'; end if;
 perform 1 from private.personagens where id=p_personagem and conta_id=conta for update;
 if not found then return false; end if;
 insert into private.campanha_personagens(campanha_id,personagem_id) values(p_campanha,p_personagem) on conflict do nothing;
 -- Mantém o ponteiro legado apenas para clientes antigos, sem substituir vínculos.
 update private.personagens set campanha_id=p_campanha where id=p_personagem and campanha_id is null;
 return true;
end $$;

create or replace function public.listar_grimorios_para_campanha(p_token text,p_campanha uuid)
returns table(id uuid,nome text,campanha_atual_id uuid,campanha_atual_nome text)
language plpgsql stable security definer set search_path='' as $$
declare conta uuid;
begin
 conta:=private.conta_da_sessao(p_token);
 if conta is null or not exists(select 1 from private.campanha_membros m where m.conta_id=conta and m.campanha_id=p_campanha) then raise exception 'Acesso negado'; end if;
 -- Compatibilidade: a coluna campanha_atual_id indica somente a campanha consultada.
 return query select p.id,p.nome,cp.campanha_id,c.nome
 from private.personagens p
 left join private.campanha_personagens cp on cp.personagem_id=p.id and cp.campanha_id=p_campanha
 left join private.campanhas c on c.id=cp.campanha_id
 where p.conta_id=conta order by p.nome,p.id;
end $$;

create or replace function public.meus_grimorios_campanha(p_token text,p_campanha uuid)
returns table(id uuid,nome text,vinculado boolean)
language sql stable security definer set search_path='' as $$
 select p.id,p.nome,private.personagem_na_campanha(p.id,p_campanha)
 from private.personagens p where p.conta_id=private.conta_da_sessao(p_token)
 and exists(select 1 from private.campanha_membros m where m.conta_id=p.conta_id and m.campanha_id=p_campanha)
$$;

-- Não executa solicitações antigas de transferência que poderiam remover uma associação.
create or replace function public.mover_personagem_campanha(p_token text,p_campanha uuid,p_personagem uuid,p_origem uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 raise exception 'Atualize a página. Agora um grimório pode ser vinculado a várias campanhas sem transferência.';
end $$;

CREATE OR REPLACE FUNCTION public.avancar_rodada(p_campanha uuid, p_rodada_esperada bigint)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r bigint;
begin
update private.campanhas set rodada=rodada+1 where id=p_campanha and mestre_id=auth.uid() and rodada=p_rodada_esperada returning rodada into r;
if not found then raise exception 'Acesso negado ou rodada desatualizada'; end if;
update private.personagens set vida_atual=greatest(0,vida_atual-case when machucado and machucado_rodadas=1 then 1 else 0 end-case when combustao and combustao_rodadas=1 then 2 else 0 end-case when envenenado and envenenado_rodadas=4 then 2 else 0 end), envenenado_rodadas=case when envenenado then (envenenado_rodadas+1)%5 else 0 end,
machucado_rodadas=case when machucado then (machucado_rodadas+1)%2 else 0 end,
combustao_rodadas=case when combustao then (combustao_rodadas+1)%2 else 0 end
where private.personagem_na_campanha(id,p_campanha);
return r;
end $function$;

CREATE OR REPLACE FUNCTION public.mestre_avancar_rodada(p_token text, p_mestre_token text, p_campanha uuid, p_rodada_esperada bigint)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r bigint;
begin
update private.campanhas set rodada=rodada+1 where id=p_campanha and mestre_id=private.mestre_da_sessao(p_token,p_mestre_token) and rodada=p_rodada_esperada returning rodada into r;
if not found then raise exception 'Acesso negado ou rodada desatualizada'; end if;
update private.personagens set vida_atual=greatest(0,vida_atual-case when machucado and machucado_rodadas=1 then 1 else 0 end-case when combustao and combustao_rodadas=1 then 2 else 0 end-case when envenenado and envenenado_rodadas=4 then 2 else 0 end), envenenado_rodadas=case when envenenado then (envenenado_rodadas+1)%5 else 0 end,
machucado_rodadas=case when machucado then (machucado_rodadas+1)%2 else 0 end,
combustao_rodadas=case when combustao then (combustao_rodadas+1)%2 else 0 end
where private.personagem_na_campanha(id,p_campanha);
return r;
end $function$;

CREATE OR REPLACE FUNCTION public.definir_condicao(p_campanha uuid, p_personagem uuid, p_condicao text, p_ativa boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
if auth.uid() is null or not exists(select 1 from private.campanhas where id=p_campanha and mestre_id=auth.uid()) then raise exception 'Acesso negado'; end if;
perform 1 from private.campanhas where id=p_campanha for update;
if p_ativa is null or p_condicao is null or p_condicao not in ('machucado','combustao','sufocando','envenenado','morrendo') then raise exception 'Condição inválida'; end if;
update private.personagens set
machucado_rodadas=case when p_condicao='machucado' and machucado is distinct from p_ativa then 0 else machucado_rodadas end,
combustao_rodadas=case when p_condicao='combustao' and combustao is distinct from p_ativa then 0 else combustao_rodadas end,
machucado=case when p_condicao='machucado' then p_ativa else machucado end,
combustao=case when p_condicao='combustao' then p_ativa else combustao end,
sufocando=case when p_condicao='sufocando' then p_ativa else sufocando end,
envenenado=case when p_condicao='envenenado' then p_ativa else envenenado end,
morrendo=case when p_condicao='morrendo' then p_ativa else morrendo end
where id=p_personagem and private.personagem_na_campanha(id,p_campanha);
if not found then raise exception 'Personagem não encontrado'; end if;
end $function$;

CREATE OR REPLACE FUNCTION public.mestre_definir_condicao(p_token text, p_mestre_token text, p_campanha uuid, p_personagem uuid, p_condicao text, p_ativa boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
if not exists(select 1 from private.campanhas where id=p_campanha and mestre_id=private.mestre_da_sessao(p_token,p_mestre_token)) then raise exception 'Acesso negado'; end if;
perform 1 from private.campanhas where id=p_campanha for update;
if p_ativa is null or p_condicao is null or p_condicao not in ('machucado','combustao','sufocando','envenenado','morrendo') then raise exception 'Condição inválida'; end if;
update private.personagens set
machucado_rodadas=case when p_condicao='machucado' and machucado is distinct from p_ativa then 0 else machucado_rodadas end,
combustao_rodadas=case when p_condicao='combustao' and combustao is distinct from p_ativa then 0 else combustao_rodadas end,
machucado=case when p_condicao='machucado' then p_ativa else machucado end,
combustao=case when p_condicao='combustao' then p_ativa else combustao end,
sufocando=case when p_condicao='sufocando' then p_ativa else sufocando end,
envenenado=case when p_condicao='envenenado' then p_ativa else envenenado end,
morrendo=case when p_condicao='morrendo' then p_ativa else morrendo end
where id=p_personagem and private.personagem_na_campanha(id,p_campanha);
if not found then raise exception 'Personagem não encontrado'; end if;
end $function$;

CREATE OR REPLACE FUNCTION public.mestre_editar_personagem(p_token text, p_mestre_token text, p_campanha uuid, p_personagem uuid, p_campo text, p_valor text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
 perform 1 from private.campanhas where id=p_campanha and mestre_id=private.mestre_da_sessao(p_token,p_mestre_token) for update;
 if not found then raise exception 'Acesso negado'; end if;
 if p_campo is null or p_campo not in ('nivel','classe','especializacao','vida','sanidade','exposicao') or p_valor is null then raise exception 'Dados inválidos'; end if;
 if p_campo='nivel' then
   if p_valor !~ '^(10|[1-9])$' then raise exception 'Nível inválido'; end if;
   update private.personagens set nivel=p_valor::int where id=p_personagem and private.personagem_na_campanha(id,p_campanha);
 elsif p_campo='classe' then
   if length(btrim(p_valor)) not between 1 and 80 then raise exception 'Classe inválida'; end if;
   update private.personagens set classe=btrim(p_valor) where id=p_personagem and private.personagem_na_campanha(id,p_campanha);
 elsif p_campo='especializacao' then
   if length(btrim(p_valor))>80 then raise exception 'Especialização inválida'; end if;
   update private.personagens set especializacao=nullif(btrim(p_valor),'') where id=p_personagem and private.personagem_na_campanha(id,p_campanha);
 else
   if p_valor not in ('-1','1') then raise exception 'Ajuste inválido'; end if;
   n:=p_valor::int;
   update private.personagens set
     vida_atual=case when p_campo='vida' then greatest(0,least(vida_maxima::bigint,vida_atual::bigint+n))::int else vida_atual end,
     sanidade_atual=case when p_campo='sanidade' then greatest(0,least(sanidade_maxima::bigint,sanidade_atual::bigint+n))::int else sanidade_atual end,
     exposicao=case when p_campo='exposicao' then greatest(0,least(100,exposicao::bigint+n))::int else exposicao end
   where id=p_personagem and private.personagem_na_campanha(id,p_campanha);
 end if;
 if not found then raise exception 'Personagem não encontrado'; end if;
end $function$;

CREATE OR REPLACE FUNCTION public.monitor_campanha(p_token text, p_mestre_token text, p_campanha uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ declare c private.campanhas%rowtype; begin select * into c from private.campanhas where id=p_campanha and mestre_id=private.mestre_da_sessao(p_token,p_mestre_token); if not found then raise exception 'Acesso negado'; end if; return jsonb_build_object('nome',c.nome,'convite_codigo',c.convite_codigo,'rodada',c.rodada,'ferramentas',c.ferramentas_mestre,'personagens',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'fotoVersao',(select concat_ws(':',o.version,o.updated_at) from storage.objects o where o.bucket_id='retratos-personagens' and o.name=p.id::text||'/retrato'),'podeExcluir',coalesce(p.conta_id=private.conta_da_sessao(p_token),false) and not exists(select 1 from private.campanha_personagens cp where cp.personagem_id=p.id and cp.campanha_id<>c.id),'exclusaoBloqueadaPorCampanhas',coalesce(p.conta_id=private.conta_da_sessao(p_token),false) and exists(select 1 from private.campanha_personagens cp where cp.personagem_id=p.id and cp.campanha_id<>c.id),'nome',p.nome,'nivel',p.nivel,'classe',p.classe,'especializacao',p.especializacao,'vida',p.vida_atual,'vidaMax',p.vida_maxima,'sanidade',p.sanidade_atual,'sanidadeMax',p.sanidade_maxima,'exposicao',p.exposicao,'condicoes',array_remove(array[case when p.envenenado then 'Envenenado' end,case when p.machucado then 'Machucado' end,case when p.sufocando then 'Sufocando' end,case when p.combustao then 'Em combustão' end,case when p.morrendo then 'Morrendo' end],null))), '[]'::jsonb) from private.personagens p where private.personagem_na_campanha(p.id,c.id))); end $function$;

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
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'fotoVersao',(select concat_ws(':',o.version,o.updated_at) from storage.objects o where o.bucket_id='retratos-personagens' and o.name=p.id::text||'/retrato'),'nome',p.nome,'nivel',p.nivel,'classe',p.classe,'especializacao',p.especializacao,'vida',p.vida_atual,'vidaMax',p.vida_maxima,'sanidade',p.sanidade_atual,'sanidadeMax',p.sanidade_maxima,'exposicao',p.exposicao,'meu',coalesce(p.conta_id=conta,false),'condicoes',array_remove(array[case when p.envenenado then 'Envenenado' end,case when p.machucado then 'Machucado' end,case when p.sufocando then 'Sufocando' end,case when p.combustao then 'Em combustão' end,case when p.morrendo then 'Morrendo' end],null)) order by p.nome),'[]'::jsonb) from private.personagens p where private.personagem_na_campanha(p.id,c.id)));
end $function$;

CREATE OR REPLACE FUNCTION public.minhas_campanhas(p_token text)
 RETURNS TABLE(id uuid, nome text, descricao text, mestre boolean, personagens bigint)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ select ca.id,ca.nome,ca.descricao,coalesce(m.conta_id=private.conta_da_sessao(p_token),false),(select count(*) from private.campanha_personagens cp where cp.campanha_id=ca.id) from private.campanhas ca join private.mestres m on m.id=ca.mestre_id where m.conta_id=private.conta_da_sessao(p_token) or exists(select 1 from private.campanha_membros cm where cm.campanha_id=ca.id and cm.conta_id=private.conta_da_sessao(p_token)) $function$;

CREATE OR REPLACE FUNCTION public.mestre_ferramentas(p_token text, p_mestre_token text, p_campanha uuid, p_acao text, p_dados jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
   select * into pc from private.personagens where id=pid and private.personagem_na_campanha(id,c.id) for update;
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
      if exists(select 1 from private.campanha_personagens cp where cp.personagem_id=pid and cp.campanha_id<>c.id) then raise exception 'Desvincule a ficha das outras campanhas antes de excluí-la definitivamente'; end if;
      delete from private.personagens where id=pid and private.personagem_na_campanha(id,c.id);
   else
      delete from private.campanha_personagens where personagem_id=pid and campanha_id=c.id;
      update private.personagens set campanha_id=(select cp.campanha_id from private.campanha_personagens cp where cp.personagem_id=pid order by cp.campanha_id limit 1) where id=pid and campanha_id=c.id;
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
 where e->>'personagem' is null or exists(select 1 from private.personagens p where p.id=(e->>'personagem')::uuid and private.personagem_na_campanha(p.id,c.id));
 if not exists(select 1 from jsonb_array_elements(i) e where e->>'id'=id_atual) then id_atual:=null; end if;
 update private.campanhas set ferramentas_mestre=jsonb_build_object('afinidades',a,'iniciativa',i,'atual',id_atual) where id=c.id;
end $function$;
