-- Protect The Plate private training schema.
-- Candidate only: do not apply to production until launch-readiness review approves it.

create extension if not exists pgcrypto;

create table if not exists public.protect_plate_challenges (
  id text primary key,
  slug text not null unique,
  version integer not null check (version > 0),
  title text not null,
  difficulty text not null,
  scenario text not null,
  objective text not null,
  required_documents jsonb not null check (jsonb_typeof(required_documents) = 'array'),
  suggested_documents jsonb not null check (jsonb_typeof(suggested_documents) = 'array'),
  scoring_rules jsonb not null check (jsonb_typeof(scoring_rules) = 'object'),
  safety_reference jsonb not null default '{}'::jsonb,
  time_limit_seconds integer check (time_limit_seconds is null or time_limit_seconds > 0),
  active boolean not null default false,
  available_from timestamptz,
  available_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (slug, version)
);

create table if not exists public.protect_plate_submissions (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references auth.users(id) on delete restrict,
  challenge_id text not null references public.protect_plate_challenges(id) on delete restrict,
  challenge_version integer not null,
  idempotency_key text not null unique,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  elapsed_seconds integer check (elapsed_seconds is null or elapsed_seconds >= 0),
  grading_status text not null default 'pending' check (grading_status in ('pending','in_review','graded','failed')),
  grading_provider text,
  grading_details jsonb not null default '{}'::jsonb,
  accuracy_score numeric(7,2) check (accuracy_score is null or accuracy_score between 0 and 100),
  speed_score numeric(7,2) check (speed_score is null or speed_score between 0 and 100),
  bonus_score numeric(7,2) check (bonus_score is null or bonus_score between 0 and 100),
  overall_score numeric(7,2) check (overall_score is null or overall_score between 0 and 100),
  graded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (operator_id, challenge_id, challenge_version)
);

create table if not exists public.protect_plate_documents (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.protect_plate_submissions(id) on delete cascade,
  operator_id uuid not null references auth.users(id) on delete restrict,
  document_type text not null,
  requirement_level text not null check (requirement_level in ('required','suggested')),
  storage_path text not null unique,
  original_filename text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  uploaded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (submission_id, document_type)
);

create index if not exists protect_plate_submissions_challenge_scores_idx
  on public.protect_plate_submissions(challenge_id, challenge_version, grading_status, overall_score desc);
create index if not exists protect_plate_documents_submission_idx
  on public.protect_plate_documents(submission_id);

create or replace function public.protect_plate_guard_document_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare target_submission uuid; locked_at timestamptz;
begin
  if tg_op = 'DELETE' then target_submission := old.submission_id;
  else target_submission := new.submission_id;
  end if;
  select submitted_at into locked_at from public.protect_plate_submissions where id = target_submission;
  if locked_at is not null then raise exception 'Submitted QA documents are immutable'; end if;
  if tg_op <> 'DELETE' and new.operator_id <> (select operator_id from public.protect_plate_submissions where id = target_submission) then
    raise exception 'Document owner must match submission owner';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists protect_plate_documents_locked on public.protect_plate_documents;
create trigger protect_plate_documents_locked before insert or update or delete on public.protect_plate_documents
for each row execute function public.protect_plate_guard_document_change();

create or replace function public.protect_plate_guard_speed_score()
returns trigger language plpgsql security definer set search_path = public as $$
declare threshold numeric;
begin
  if new.speed_score is null then return new; end if;
  select coalesce((scoring_rules->>'minimumAccuracyForSpeedPoints')::numeric, 100)
    into threshold from public.protect_plate_challenges where id = new.challenge_id;
  if new.accuracy_score is null or new.accuracy_score < threshold then
    raise exception 'Speed points require the configured minimum accuracy';
  end if;
  return new;
end $$;

drop trigger if exists protect_plate_speed_requires_accuracy on public.protect_plate_submissions;
create trigger protect_plate_speed_requires_accuracy before insert or update of speed_score,accuracy_score on public.protect_plate_submissions
for each row execute function public.protect_plate_guard_speed_score();

alter table public.protect_plate_challenges enable row level security;
alter table public.protect_plate_submissions enable row level security;
alter table public.protect_plate_documents enable row level security;

-- All access is mediated by authenticated server endpoints. No browser role can query these tables directly.
revoke all on public.protect_plate_challenges, public.protect_plate_submissions, public.protect_plate_documents from public, anon, authenticated;
grant select, insert, update, delete on public.protect_plate_challenges, public.protect_plate_submissions, public.protect_plate_documents to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'protect-the-plate-qa',
  'protect-the-plate-qa',
  false,
  10485760,
  array['application/pdf','image/jpeg','image/png','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv','application/csv']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Direct storage access remains default-deny. The server service role creates, replaces, and removes objects after identity checks.

insert into public.protect_plate_challenges (
  id, slug, version, title, difficulty, scenario, objective,
  required_documents, suggested_documents, scoring_rules, safety_reference, active
) values (
  'chicken-sandwich-incident-v1',
  'the-chicken-sandwich-incident',
  1,
  'The Chicken Sandwich Incident',
  'Intermediate',
  E'A customer has reported becoming ill after eating a grilled chicken sandwich at your restaurant. The customer claims the chicken was undercooked and alleges that improper food handling caused the illness.\n\nYour task is to investigate the claim using the appropriate food safety QA documentation.\n\nUpload the required records to demonstrate whether the chicken was received, stored, handled, and cooked according to food safety standards.\n\nProtect the Plate. Defend your documentation.',
  'Submit the appropriate QA logs to support your food safety investigation.',
  '[{"type":"receiving-temperature-log","name":"Receiving Temperature Log"},{"type":"cold-storage-temperature-log","name":"Cold Storage Temperature Log"},{"type":"station-cold-holding-log","name":"Station-Specific Cold Holding Log"},{"type":"grill-final-temperature-log","name":"Grill Final Temperature Log"}]'::jsonb,
  '[{"type":"preparation-handling-log","name":"Preparation / Handling Log"},{"type":"equipment-calibration-log","name":"Equipment Calibration Log"},{"type":"sanitization-log","name":"Sanitization Log"}]'::jsonb,
  '{"accuracyWeight":0.75,"speedWeight":0.15,"bonusWeight":0.10,"minimumAccuracyForSpeedPoints":70,"speed":{"model":"configurable-decay","targetSeconds":600,"maximumPoints":15},"accuracy":{"maximumPoints":75},"bonus":{"maximumPoints":10}}'::jsonb,
  '{"fahrenheit":165,"celsius":74,"caveat":"Confirm applicable jurisdiction and current platform food safety policy."}'::jsonb,
  false
)
on conflict (id) do update set
  title = excluded.title,
  difficulty = excluded.difficulty,
  scenario = excluded.scenario,
  objective = excluded.objective,
  required_documents = excluded.required_documents,
  suggested_documents = excluded.suggested_documents,
  scoring_rules = excluded.scoring_rules,
  safety_reference = excluded.safety_reference,
  active = false,
  updated_at = now();

