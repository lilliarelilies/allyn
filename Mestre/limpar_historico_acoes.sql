-- A mestre pode limpar só o histórico exibido, mesmo com o Cass offline.
create or replace function public.mestre_limpar_historico_acoes(
  p_token text, p_mestre_token text, p_campanha uuid, p_personagem uuid,
  p_total integer, p_ultima_data text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  caminho text[] := array['afinidades',p_personagem::text,'historico'];
  anterior jsonb;
begin
  select c.ferramentas_mestre #> caminho into anterior
    from private.campanhas c
    where c.id=p_campanha and c.mestre_id=private.mestre_da_sessao(p_token,p_mestre_token)
    for update;
  if not found then raise exception 'Acesso negado'; end if;
  if not exists (select 1 from private.campanha_personagens cp
                 where cp.campanha_id=p_campanha and cp.personagem_id=p_personagem for share) then
    raise exception 'Ficha fora desta campanha';
  end if;
  if jsonb_typeof(anterior) is distinct from 'array' or coalesce(p_total,0)<1
     or jsonb_array_length(anterior) is distinct from p_total
     or anterior->-1->>'data' is distinct from p_ultima_data then
    raise exception 'O histórico mudou. Confira as ações e tente novamente.';
  end if;
  update private.campanhas set ferramentas_mestre=jsonb_set(ferramentas_mestre,caminho,'[]'::jsonb,false)
    where id=p_campanha;
end;
$$;
revoke all on function public.mestre_limpar_historico_acoes(text,text,uuid,uuid,integer,text) from public;
grant execute on function public.mestre_limpar_historico_acoes(text,text,uuid,uuid,integer,text) to anon, authenticated;
