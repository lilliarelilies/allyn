-- Lista os grimórios do dono, inclusive os que já fazem parte de outra campanha.
create or replace function public.listar_grimorios_para_campanha(p_token text,p_campanha uuid)
returns table(id uuid,nome text,campanha_atual_id uuid,campanha_atual_nome text)
language plpgsql stable security definer set search_path='' as $$
declare conta uuid;
begin
 conta:=private.conta_da_sessao(p_token);
 if conta is null or not exists(select 1 from private.campanha_membros m where m.conta_id=conta and m.campanha_id=p_campanha) then
    raise exception 'Acesso negado';
 end if;
 return query
 select p.id,p.nome,p.campanha_id,c.nome from private.personagens p
 left join private.campanhas c on c.id=p.campanha_id
 where p.conta_id=conta order by p.nome,p.id;
end $$;

-- Transferência explícita, nunca automática. Preserva a ficha e o histórico de cada campanha.
create or replace function public.mover_personagem_campanha(p_token text,p_campanha uuid,p_personagem uuid,p_origem uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare conta uuid; f jsonb; i jsonb; atual text; removido boolean;
begin
 conta:=private.conta_da_sessao(p_token);
 if conta is null or p_origem is null or p_origem=p_campanha or not exists(select 1 from private.campanha_membros m where m.conta_id=conta and m.campanha_id=p_campanha) then
    raise exception 'Acesso negado';
 end if;
 if not exists(select 1 from private.personagens p where p.id=p_personagem and p.conta_id=conta and p.campanha_id=p_origem) then
    raise exception 'O grimório não está mais disponível na campanha de origem.';
 end if;
 -- Mesma ordem de bloqueio do monitor: campanhas antes da ficha.
 perform 1 from private.campanhas where id in (p_origem,p_campanha) order by id for update;
 update private.personagens set campanha_id=p_campanha where id=p_personagem and conta_id=conta and campanha_id=p_origem;
 if not found then raise exception 'O grimório mudou de campanha. Atualize a lista.'; end if;
 -- Retira a ficha da iniciativa de origem sem apagar suas tendências ou outros dados.
 select ferramentas_mestre into f from private.campanhas where id=p_origem;
 if f is not null then
   atual:=f->>'atual';
   select exists(select 1 from jsonb_array_elements(coalesce(f->'iniciativa','[]')) e where e->>'personagem'=p_personagem::text and e->>'id'=atual) into removido;
   select coalesce(jsonb_agg(e order by ord),'[]') into i from jsonb_array_elements(coalesce(f->'iniciativa','[]')) with ordinality t(e,ord) where e->>'personagem' is distinct from p_personagem::text;
   f:=jsonb_set(f,'{iniciativa}',i,true);
   if removido then f:=jsonb_set(f,'{atual}','null'::jsonb,true); end if;
   update private.campanhas set ferramentas_mestre=f where id=p_origem;
 end if;
 return true;
end $$;

revoke all on function public.listar_grimorios_para_campanha(text,uuid) from public;
revoke all on function public.mover_personagem_campanha(text,uuid,uuid,uuid) from public;
grant execute on function public.listar_grimorios_para_campanha(text,uuid) to anon,authenticated;
grant execute on function public.mover_personagem_campanha(text,uuid,uuid,uuid) to anon,authenticated;
