create or replace function private.mestre_da_sessao(p_conta text, p_mestre text)
returns uuid
language plpgsql
volatile
set search_path = ''
as $function$
declare
    v_conta uuid;
    v_mestre uuid;
    v_nome text;
begin
    v_conta := private.conta_da_sessao(p_conta);
    if v_conta is null then return null; end if;
    perform pg_advisory_xact_lock(hashtextextended(v_conta::text, 1));
    select m.id into v_mestre from private.mestres m where m.conta_id = v_conta;
    if v_mestre is not null then return v_mestre; end if;
    select c.nome into v_nome from private.contas c where c.id = v_conta;
    if v_nome is null then return null; end if;
    insert into private.mestres (nome, conta_id)
    values (v_nome, v_conta)
    on conflict (conta_id) do update set nome = excluded.nome
    returning id into v_mestre;
    return v_mestre;
end;
$function$;
