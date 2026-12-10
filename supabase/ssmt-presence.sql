-- Prepared only. Separate approval is required before production activation.
-- Advisory presence is isolated from canonical SSMT menus, drafts and receipts.
begin;
create table if not exists public.ssmt_presence (
  user_id uuid not null references public.ssmt_members(user_id) on delete cascade,
  session_id uuid not null,
  screen text not null check (screen in ('menus','editor','pricing','assignments','home','members','history')),
  menu_id text not null default '' check (length(menu_id) <= 200),
  field text not null default '',
  activity text not null check (activity in ('viewing','editing','idle')),
  updated_at timestamptz not null default now(),
  primary key (user_id, session_id)
);
alter table public.ssmt_presence enable row level security;
revoke all on public.ssmt_presence from public, anon, authenticated;
grant all on public.ssmt_presence to service_role;
create index if not exists ssmt_presence_updated_at on public.ssmt_presence(updated_at);
commit;
-- Expired rows are excluded by the API. Retention cleanup may delete only this
-- transient table's expired rows; never workspace history or device recovery.
