-- Legal Connect: complete database setup.
-- Run once on a NEW Supabase project: SQL Editor -> paste everything -> Run.
-- It runs as one transaction: if anything fails, nothing is changed.
--
-- How access works here:
--   * Row Level Security decides WHICH ROWS a user can touch.
--   * Column grants decide WHICH COLUMNS they can write. That is what stops
--     someone changing their own role or marking themselves as verified.
--   * Emails and phone numbers are readable only by their owner. Other users see
--     names through the lawyer_directory and consultation_details views.

begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------- tables

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null check (char_length(full_name) between 1 and 120),
  role text not null default 'client' check (role in ('lawyer', 'client', 'researcher')),
  phone text check (char_length(phone) <= 30),
  profile_picture text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lawyer_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  specialization text[] not null default '{}',
  bar_registration_number text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'verified', 'rejected')),
  years_of_experience integer check (years_of_experience between 0 and 80),
  languages text[] not null default '{}',
  working_hours jsonb,
  consultation_fee numeric(10, 2) check (consultation_fee >= 0),
  location text,
  bio text check (char_length(bio) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cases (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  lawyer_id uuid references public.profiles (id) on delete set null,
  case_title text not null,
  case_type text,
  description text,
  status text not null default 'pending'
    check (status in ('pending', 'in_review', 'active', 'completed', 'closed')),
  priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high', 'urgent')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  uploaded_by uuid not null references public.profiles (id) on delete cascade,
  case_id uuid references public.cases (id) on delete set null,
  document_name text not null check (char_length(document_name) between 1 and 255),
  document_type text not null default 'other'
    check (document_type in ('legal_notice', 'judgment', 'contract', 'property', 'evidence', 'other')),
  file_path text not null unique, -- path inside the private "documents" bucket
  file_type text,
  file_size bigint check (file_size between 0 and 10485760),
  analysis_status text not null default 'pending'
    check (analysis_status in ('pending', 'processing', 'completed', 'failed')),
  analysis_result jsonb,
  created_at timestamptz not null default now()
);

-- Written only by the server (service role) once real analysis exists.
create table if not exists public.case_insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  document_id uuid references public.documents (id) on delete cascade,
  case_id uuid references public.cases (id) on delete cascade,
  insight_type text not null default 'analysis'
    check (insight_type in ('prediction', 'precedent', 'recommendation', 'analysis')),
  case_title text,
  prediction_summary text,
  analysis_summary text,
  key_findings jsonb,
  similar_cases jsonb,
  confidence_score numeric(5, 2) check (confidence_score between 0 and 100),
  created_at timestamptz not null default now()
);

create table if not exists public.consultation_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  lawyer_id uuid not null references public.profiles (id) on delete cascade,
  case_id uuid references public.cases (id) on delete set null,
  case_type text,
  preferred_date date,
  message text check (char_length(message) <= 5000),
  lawyer_response text check (char_length(lawyer_response) <= 5000),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected', 'completed')),
  scheduled_time timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (client_id <> lawyer_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references public.consultation_requests (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  message text not null check (char_length(message) between 1 and 5000),
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.ratings (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null unique references public.consultation_requests (id) on delete cascade,
  lawyer_id uuid not null references public.profiles (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  review text check (char_length(review) <= 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.legal_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  document_id uuid references public.documents (id) on delete set null,
  consultation_id uuid references public.consultation_requests (id) on delete set null,
  session_id uuid,
  question text not null check (char_length(question) between 1 and 5000),
  ai_answer text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.research_documents (
  id uuid primary key default gen_random_uuid(),
  uploaded_by uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  document_type text,
  category text,
  tags text[] not null default '{}',
  file_path text not null,
  summary text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'system'
    check (type in ('case_update', 'message', 'consultation', 'rating', 'system')),
  read boolean not null default false,
  link text,
  created_at timestamptz not null default now()
);

-- --------------------------------------------------------------- indexes

create index if not exists idx_cases_client on public.cases (client_id);
create index if not exists idx_cases_lawyer on public.cases (lawyer_id);
create index if not exists idx_documents_owner on public.documents (uploaded_by, created_at desc);
create index if not exists idx_documents_case on public.documents (case_id);
create index if not exists idx_insights_user on public.case_insights (user_id, created_at desc);
create index if not exists idx_insights_document on public.case_insights (document_id);
create index if not exists idx_consultations_client on public.consultation_requests (client_id, created_at desc);
create index if not exists idx_consultations_lawyer on public.consultation_requests (lawyer_id, created_at desc);
create index if not exists idx_messages_consultation on public.messages (consultation_id, created_at);
create index if not exists idx_messages_receiver on public.messages (receiver_id);
create index if not exists idx_ratings_lawyer on public.ratings (lawyer_id);
create index if not exists idx_questions_user on public.legal_questions (user_id, created_at);
create index if not exists idx_notifications_user on public.notifications (user_id, created_at desc);

-- --------------------------------------------------- functions & triggers

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- A verified lawyer who edits their bar number must be verified again.
create or replace function private.reset_verification()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.bar_registration_number is distinct from old.bar_registration_number
     and new.verification_status = old.verification_status then
    new.verification_status := 'pending';
  end if;
  return new;
end $$;

create or replace function private.is_verified_lawyer(uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lawyer_profiles
    where user_id = uid and verification_status = 'verified'
  )
$$;

create or replace function private.has_role(wanted text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = wanted
  )
$$;

-- Signup metadata is user-controlled, so only known roles are accepted.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  wanted_role text := new.raw_user_meta_data ->> 'role';
begin
  if wanted_role is null or wanted_role not in ('client', 'lawyer', 'researcher') then
    wanted_role := 'client';
  end if;

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'full_name'), 120), ''), 'User'),
    wanted_role
  )
  on conflict (id) do nothing;

  if wanted_role = 'lawyer' then
    insert into public.lawyer_profiles (user_id) values (new.id)
    on conflict (user_id) do nothing;
  end if;
  return new;
end $$;

-- Keep the profile email in step when a user changes their login email.
create or replace function private.sync_user_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end $$;

revoke all on all functions in schema private from public;
grant execute on function private.is_verified_lawyer(uuid), private.has_role(text) to authenticated;

drop trigger if exists touch_updated_at on public.profiles;
create trigger touch_updated_at before update on public.profiles
  for each row execute function private.touch_updated_at();
drop trigger if exists touch_updated_at on public.lawyer_profiles;
create trigger touch_updated_at before update on public.lawyer_profiles
  for each row execute function private.touch_updated_at();
drop trigger if exists touch_updated_at on public.cases;
create trigger touch_updated_at before update on public.cases
  for each row execute function private.touch_updated_at();
drop trigger if exists touch_updated_at on public.consultation_requests;
create trigger touch_updated_at before update on public.consultation_requests
  for each row execute function private.touch_updated_at();
drop trigger if exists touch_updated_at on public.legal_questions;
create trigger touch_updated_at before update on public.legal_questions
  for each row execute function private.touch_updated_at();

drop trigger if exists reset_verification on public.lawyer_profiles;
create trigger reset_verification before update on public.lawyer_profiles
  for each row execute function private.reset_verification();

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();
drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function private.sync_user_email();

-- ------------------------------------------------------------------ views
-- These run with the owner's rights ON PURPOSE: they expose a few safe columns
-- from rows the caller cannot read directly. Never add email or phone here.

create or replace view public.lawyer_directory
with (security_barrier = true) as
select
  lp.id,
  lp.user_id,
  p.full_name,
  lp.specialization,
  lp.bar_registration_number,
  lp.years_of_experience,
  lp.languages,
  lp.consultation_fee::float8 as consultation_fee,
  lp.location,
  lp.bio,
  coalesce(r.average_rating, 0)::float8 as average_rating,
  coalesce(r.total_reviews, 0)::int as total_reviews
from public.lawyer_profiles lp
join public.profiles p on p.id = lp.user_id
left join (
  select lawyer_id, avg(rating) as average_rating, count(*) as total_reviews
  from public.ratings group by lawyer_id
) r on r.lawyer_id = lp.user_id
where lp.verification_status = 'verified';

create or replace view public.consultation_details
with (security_barrier = true) as
select
  c.id, c.client_id, c.lawyer_id, c.case_id, c.case_type, c.preferred_date,
  c.message, c.lawyer_response, c.status, c.scheduled_time, c.created_at, c.updated_at,
  l.full_name as lawyer_name,
  cl.full_name as client_name
from public.consultation_requests c
join public.profiles l on l.id = c.lawyer_id
join public.profiles cl on cl.id = c.client_id
where (select auth.uid()) in (c.client_id, c.lawyer_id);

-- ----------------------------------------------------------------- grants
-- Start from nothing, then allow exactly what the app needs. Visitors who are
-- not signed in (anon) get no access to any table.

revoke all on all tables in schema public from anon, authenticated;

grant select on
  public.profiles, public.lawyer_profiles, public.cases, public.documents,
  public.case_insights, public.consultation_requests, public.messages,
  public.ratings, public.legal_questions, public.research_documents,
  public.notifications, public.lawyer_directory, public.consultation_details
to authenticated;

grant update (full_name, phone, profile_picture) on public.profiles to authenticated;
grant update (specialization, bar_registration_number, years_of_experience, languages,
              working_hours, consultation_fee, location, bio) on public.lawyer_profiles to authenticated;
grant insert (client_id, case_title, case_type, description, priority) on public.cases to authenticated;
grant update (case_title, case_type, description, status, priority) on public.cases to authenticated;
grant insert (uploaded_by, case_id, document_name, document_type, file_path, file_type, file_size)
  on public.documents to authenticated;
grant delete on public.documents to authenticated;
grant insert (client_id, lawyer_id, case_id, case_type, preferred_date, message)
  on public.consultation_requests to authenticated;
grant update (status, lawyer_response, scheduled_time) on public.consultation_requests to authenticated;
grant insert (consultation_id, sender_id, receiver_id, message) on public.messages to authenticated;
grant update (read) on public.messages to authenticated;
grant insert (consultation_id, lawyer_id, client_id, rating, review) on public.ratings to authenticated;
grant insert (user_id, document_id, session_id, question) on public.legal_questions to authenticated;
grant update (ai_answer) on public.legal_questions to authenticated;
grant insert (uploaded_by, title, document_type, category, tags, file_path, summary, metadata)
  on public.research_documents to authenticated;
grant delete on public.research_documents to authenticated;
grant update (read) on public.notifications to authenticated;

grant all on all tables in schema public to service_role;

-- ----------------------------------------------------- row level security

alter table public.profiles enable row level security;
alter table public.lawyer_profiles enable row level security;
alter table public.cases enable row level security;
alter table public.documents enable row level security;
alter table public.case_insights enable row level security;
alter table public.consultation_requests enable row level security;
alter table public.messages enable row level security;
alter table public.ratings enable row level security;
alter table public.legal_questions enable row level security;
alter table public.research_documents enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "read own lawyer profile" on public.lawyer_profiles;
create policy "read own lawyer profile" on public.lawyer_profiles for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "update own lawyer profile" on public.lawyer_profiles;
create policy "update own lawyer profile" on public.lawyer_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "read cases" on public.cases;
create policy "read cases" on public.cases for select to authenticated
  using ((select auth.uid()) in (client_id, lawyer_id));
drop policy if exists "create own cases" on public.cases;
create policy "create own cases" on public.cases for insert to authenticated
  with check (client_id = (select auth.uid()));
drop policy if exists "update cases" on public.cases;
create policy "update cases" on public.cases for update to authenticated
  using ((select auth.uid()) in (client_id, lawyer_id))
  with check ((select auth.uid()) in (client_id, lawyer_id));

drop policy if exists "read documents" on public.documents;
create policy "read documents" on public.documents for select to authenticated
  using (
    uploaded_by = (select auth.uid())
    or exists (select 1 from public.cases c
               where c.id = case_id and (select auth.uid()) in (c.client_id, c.lawyer_id))
  );
drop policy if exists "add own documents" on public.documents;
create policy "add own documents" on public.documents for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and split_part(file_path, '/', 1) = (select auth.uid())::text
    and (case_id is null or exists (
      select 1 from public.cases c
      where c.id = case_id and (select auth.uid()) in (c.client_id, c.lawyer_id)))
  );
drop policy if exists "delete own documents" on public.documents;
create policy "delete own documents" on public.documents for delete to authenticated
  using (uploaded_by = (select auth.uid()));

drop policy if exists "read own insights" on public.case_insights;
create policy "read own insights" on public.case_insights for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "read own consultations" on public.consultation_requests;
create policy "read own consultations" on public.consultation_requests for select to authenticated
  using ((select auth.uid()) in (client_id, lawyer_id));
drop policy if exists "request a verified lawyer" on public.consultation_requests;
create policy "request a verified lawyer" on public.consultation_requests for insert to authenticated
  with check (client_id = (select auth.uid()) and private.is_verified_lawyer(lawyer_id));
drop policy if exists "lawyer answers request" on public.consultation_requests;
create policy "lawyer answers request" on public.consultation_requests for update to authenticated
  using (lawyer_id = (select auth.uid())) with check (lawyer_id = (select auth.uid()));

drop policy if exists "read own messages" on public.messages;
create policy "read own messages" on public.messages for select to authenticated
  using ((select auth.uid()) in (sender_id, receiver_id));
drop policy if exists "message within accepted consultation" on public.messages;
create policy "message within accepted consultation" on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.consultation_requests c
      where c.id = consultation_id and c.status = 'accepted'
        and ((c.client_id = sender_id and c.lawyer_id = receiver_id)
          or (c.lawyer_id = sender_id and c.client_id = receiver_id)))
  );
drop policy if exists "mark received messages read" on public.messages;
create policy "mark received messages read" on public.messages for update to authenticated
  using (receiver_id = (select auth.uid())) with check (receiver_id = (select auth.uid()));

drop policy if exists "read own ratings" on public.ratings;
create policy "read own ratings" on public.ratings for select to authenticated
  using ((select auth.uid()) in (client_id, lawyer_id));
drop policy if exists "rate a completed consultation" on public.ratings;
create policy "rate a completed consultation" on public.ratings for insert to authenticated
  with check (
    client_id = (select auth.uid())
    and exists (
      select 1 from public.consultation_requests c
      where c.id = consultation_id and c.status = 'completed'
        and c.client_id = ratings.client_id and c.lawyer_id = ratings.lawyer_id)
  );

drop policy if exists "read own questions" on public.legal_questions;
create policy "read own questions" on public.legal_questions for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "ask questions" on public.legal_questions;
create policy "ask questions" on public.legal_questions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (document_id is null or exists (
      select 1 from public.documents d
      where d.id = document_id and d.uploaded_by = (select auth.uid())))
  );
drop policy if exists "update own questions" on public.legal_questions;
create policy "update own questions" on public.legal_questions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "researchers read library" on public.research_documents;
create policy "researchers read library" on public.research_documents for select to authenticated
  using (private.has_role('researcher'));
drop policy if exists "researchers add to library" on public.research_documents;
create policy "researchers add to library" on public.research_documents for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and private.has_role('researcher'));
drop policy if exists "researchers delete own uploads" on public.research_documents;
create policy "researchers delete own uploads" on public.research_documents for delete to authenticated
  using (uploaded_by = (select auth.uid()));

drop policy if exists "read own notifications" on public.notifications;
create policy "read own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "update own notifications" on public.notifications;
create policy "update own notifications" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ----------------------------------------------------------- file storage
-- Private bucket. Every file lives in a folder named after its owner's id.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg', 'image/png'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "read own document files" on storage.objects;
create policy "read own document files" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and split_part(name, '/', 1) = (select auth.uid())::text);
drop policy if exists "upload own document files" on storage.objects;
create policy "upload own document files" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and split_part(name, '/', 1) = (select auth.uid())::text);
drop policy if exists "delete own document files" on storage.objects;
create policy "delete own document files" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and split_part(name, '/', 1) = (select auth.uid())::text);

-- --------------------------------------------------------------- backfill
-- Creates profiles for anyone who signed up before this file was run.

insert into public.profiles (id, email, full_name, role)
select u.id, coalesce(u.email, ''),
       coalesce(nullif(left(trim(u.raw_user_meta_data ->> 'full_name'), 120), ''), 'User'),
       case when u.raw_user_meta_data ->> 'role' in ('client', 'lawyer', 'researcher')
            then u.raw_user_meta_data ->> 'role' else 'client' end
from auth.users u
on conflict (id) do nothing;

insert into public.lawyer_profiles (user_id)
select id from public.profiles where role = 'lawyer'
on conflict (user_id) do nothing;

commit;

-- Tell the API about the new tables straight away.
notify pgrst, 'reload schema';
