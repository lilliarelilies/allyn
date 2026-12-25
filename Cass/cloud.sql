create table private.cass_workers(
 campaign uuid primary key references private.campanhas(id) on delete cascade,
 secret_hash bytea unique not null, heartbeat timestamptz, state jsonb default '{}',
 bindings jsonb not null default '{}', consent jsonb not null default '{}');
create table private.cass_requests(
 id uuid primary key default gen_random_uuid(), campaign uuid not null references private.cass_workers on delete cascade,
 created timestamptz default now(), payload jsonb not null, claimed boolean default false, result jsonb);
create table private.cass_records(
 id uuid primary key, campaign uuid not null references private.cass_workers on delete restrict,
 ficha text not null, created timestamptz default now(), meta jsonb not null, audio bytea not null);
create index cass_ficha on private.cass_records(campaign,ficha,created desc);
alter table private.cass_workers enable row level security;
alter table private.cass_requests enable row level security;
alter table private.cass_records enable row level security;
revoke all on private.cass_workers,private.cass_requests,private.cass_records from public,anon,authenticated;

create table private.cass_access(campaign uuid primary key references private.campanhas(id) on delete cascade, mestre uuid not null);
alter table private.cass_access enable row level security;
revoke all on private.cass_access from public,anon,authenticated;
alter table private.cass_workers add constraint cass_allowed foreign key(campaign) references private.cass_access(campaign);
create or replace function public.cass_panel(p_token text,p_mestre_token text,p_campanha uuid,op text,x jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare w private.cass_workers; rid uuid; answer jsonb; f text:=x->>'personagemId'; off_n int;
begin
 if not exists(select from private.campanhas where id=p_campanha and mestre_id=private.mestre_da_sessao(p_token,p_mestre_token))
 then raise exception 'Acesso negado'; end if;
 if not exists(select from private.cass_access a join private.campanhas c on c.id=a.campaign and c.mestre_id=a.mestre where a.campaign=p_campanha) then raise exception 'Cass não autorizado'; end if;
 select * into w from private.cass_workers where campaign=p_campanha;
 if not found or w.heartbeat is null then return '{"configured":false,"allowed":true}'::jsonb; end if;
 if op='state' then
 return w.state||jsonb_build_object('allowed',true,'configured',true,'bindings',w.bindings,'online',coalesce(w.heartbeat>now()-interval '20 seconds',false));
 elsif op='history' then
 off_n:=greatest(0,(x->>'offset')::int);
 return jsonb_build_object('total',(select count(*) from private.cass_records where campaign=p_campanha and ficha=f),
 'records',coalesce((select jsonb_agg(t.meta order by t.created desc,t.id) from
 (select meta,created,id from private.cass_records where campaign=p_campanha and ficha=f order by created desc,id limit 30 offset off_n)t),'[]'));
 elsif op='history-audio' then
 select jsonb_build_object('audio',encode(audio,'base64')) into answer from private.cass_records
 where campaign=p_campanha and ficha=f and id=(x->>'eventId')::uuid;
 return answer;
 elsif op='bind' and length(f) between 1 and 120 and x->>'usuario' ~ '^([0-9]{16,22})?$' then
 update private.cass_workers set bindings=case when x->>'usuario'='' then bindings-f else bindings||jsonb_build_object(f,x->>'usuario') end where campaign=p_campanha;
 return '{"ok":true}';
 elsif op='result' then
 select result into answer from private.cass_requests where campaign=p_campanha and id=(x->>'id')::uuid;
 return answer;
 elsif op in ('start','stop','prepare','abort','commit') and w.heartbeat>now()-interval '20 seconds' and octet_length(x::text)<8000 then
 insert into private.cass_requests(campaign,payload) values(p_campanha,x||jsonb_build_object('action',op,'campanha',p_campanha))
 returning id into rid;
 return jsonb_build_object('id',rid);
 end if;
 raise exception 'Cass indisponível';
end $$;

create or replace function public.cass_worker(k text,op text,x jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c uuid; answer jsonb; m jsonb:=x->'meta';
begin
 select w.campaign into c from private.cass_workers w join private.cass_access a on a.campaign=w.campaign join private.campanhas cp on cp.id=w.campaign and cp.mestre_id=a.mestre where secret_hash=sha256(convert_to(k,'UTF8')) and length(k)>=40;
 if c is null then raise exception 'Acesso negado'; end if;
 if op='init' then
 return (select jsonb_build_object('campanha',c,'consent',consent) from private.cass_workers where campaign=c);
 elsif op='consent' then
 update private.cass_workers set consent=x where campaign=c;
 elsif op='poll' then
 if x ? 'state' then
 update private.cass_workers set state=x->'state',heartbeat=now() where campaign=c;
 delete from private.cass_requests where campaign=c and created<now()-interval '2 minutes';
 end if;
 update private.cass_requests set claimed=true where id=(select id from private.cass_requests where campaign=c
 and not claimed and created>now()-interval '12 seconds' order by created limit 1 for update skip locked)
 returning jsonb_build_object('id',id,'payload',payload) into answer;
 return answer;
 elsif op='reply' then
 update private.cass_requests set result=x->'result' where campaign=c and id=(x->>'id')::uuid;
 elsif op='save' and length(x->>'wav') between 1 and 1400000 then
 insert into private.cass_records(id,campaign,ficha,meta,audio)
 values((m->>'id')::uuid,c,m->>'personagemId',m,decode(x->>'wav','base64')) on conflict(id) do nothing;
 if not exists(select from private.cass_records where campaign=c and id=(m->>'id')::uuid) then raise exception 'Evento inválido'; end if;
 elsif op='pending' then
 select jsonb_build_object('meta',meta,'wav',encode(audio,'base64')) into answer from private.cass_records
 where campaign=c and meta->>'busy'='true' order by created limit 1;
 return answer;
 elsif op='finish' then
 update private.cass_records set meta=meta||jsonb_build_object('busy',false,'texto',x->>'texto','aviso',x->>'aviso')
 where campaign=c and id=(x->>'id')::uuid;
 else raise exception 'Operação inválida'; end if;
 return '{"ok":true}';
end $$;
revoke all on function public.cass_panel(text,text,uuid,text,jsonb),public.cass_worker(text,text,jsonb) from public;
grant execute on function public.cass_panel(text,text,uuid,text,jsonb),public.cass_worker(text,text,jsonb) to anon,authenticated;

