create or replace function public.mestre_editar_personagem(
 p_token text, p_mestre_token text, p_campanha uuid,
 p_personagem uuid, p_campo text, p_valor text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare n integer;
begin
 perform 1 from private.campanhas
 where id=p_campanha and mestre_id=private.mestre_da_sessao(p_token,p_mestre_token)
 for update;
 if not found then raise exception 'Acesso negado'; end if;
 if p_campo is null or p_campo not in
 ('nivel','classe','especializacao','vida','sanidade','exposicao','vida_maxima','sanidade_maxima')
 or p_valor is null then raise exception 'Dados inválidos'; end if;
 if p_campo='nivel' then
   if p_valor !~ '^(10|[1-9])$' then raise exception 'Nível inválido'; end if;
   update private.personagens set nivel=p_valor::int where id=p_personagem and private.personagem_na_campanha(id,p_campanha);
 elsif p_campo='classe' then
   if length(btrim(p_valor)) not between 1 and 80 then raise exception 'Classe inválida'; end if;
   update private.personagens set classe=btrim(p_valor) where id=p_personagem and private.personagem_na_campanha(id,p_campanha);
 elsif p_campo='especializacao' then
   if length(btrim(p_valor))>80 then raise exception 'Especialização inválida'; end if;
   update private.personagens set especializacao=nullif(btrim(p_valor),'') where id=p_personagem and private.personagem_na_campanha(id,p_campanha);
 elsif p_campo in ('vida_maxima','sanidade_maxima') then
   if p_valor !~ '^([1-9][0-9]{0,3})$' then raise exception 'O valor máximo deve estar entre 1 e 9999'; end if;
   n:=p_valor::int;
   if p_campo='vida_maxima' then
     update private.personagens set vida_maxima=n, vida_atual=least(vida_atual,n)
      where id=p_personagem and private.personagem_na_campanha(id,p_campanha);
   else
     update private.personagens set sanidade_maxima=n, sanidade_atual=least(sanidade_atual,n)
      where id=p_personagem and private.personagem_na_campanha(id,p_campanha);
   end if;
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
end;
$function$;
