-- PREPARED ONLY: additive migration, no canonical data rewrite. Requires explicit
-- production migration authorization and verified workspace backup before use.
begin;
create table if not exists public.ssmt_save_receipts (
 actor_id uuid not null, command_id uuid not null, request_hash text not null,
 result jsonb not null, created_at timestamptz not null default now(),
 primary key(actor_id,command_id)
);
create table if not exists public.ssmt_save_conflicts (
 actor_id uuid not null, command_id uuid not null, request_hash text not null,
 changes jsonb not null, conflicts jsonb not null, base_revision text not null,
 created_at timestamptz not null default now(), primary key(actor_id,command_id)
);
alter table public.ssmt_save_receipts enable row level security;
alter table public.ssmt_save_conflicts enable row level security;
revoke all on public.ssmt_save_receipts,public.ssmt_save_conflicts from public,anon,authenticated,service_role;
grant select on public.ssmt_save_receipts to service_role;
grant select,insert,update on public.ssmt_save_conflicts to service_role;

create or replace function public.ssmt_commit_command(p_actor uuid,p_command uuid,p_hash text,p_expected jsonb,p_next jsonb,p_events jsonb,p_role text,p_admin boolean,p_result jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare prior public.ssmt_save_receipts; member public.ssmt_members;
begin
 -- Serialize duplicate command IDs as well as ordinary workspace CAS commits.
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text || '/' || p_command::text,0));
 select * into member from public.ssmt_members where user_id=p_actor and active for share;
 if member.user_id is null or member.work_role is distinct from p_role or member.is_admin is distinct from p_admin then raise sqlstate 'PT403' using message='SSMT membership changed'; end if;
 select * into prior from public.ssmt_save_receipts where actor_id=p_actor and command_id=p_command;
 if prior.command_id is not null then
  if prior.request_hash is distinct from p_hash then raise sqlstate 'PT409' using message='Save identity reused'; end if;
  return prior.result;
 end if;
 if length(p_hash)<>64 or p_result->>'commandId' is distinct from p_command::text or p_result->>'revision' is null then raise exception 'Invalid receipt'; end if;
 perform public.ssmt_commit_workspace(p_actor,p_expected,p_next,p_events,p_role);
 insert into public.ssmt_save_receipts(actor_id,command_id,request_hash,result) values(p_actor,p_command,p_hash,p_result);
 return p_result;
end; $$;
revoke all on function public.ssmt_commit_command(uuid,uuid,text,jsonb,jsonb,jsonb,text,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.ssmt_commit_command(uuid,uuid,text,jsonb,jsonb,jsonb,text,boolean,jsonb) to service_role;
commit;
-- Keep receipts and conflict evidence. Retention changes need a separate policy;
-- deleting a receipt while a device can retry would invalidate deduplication.
