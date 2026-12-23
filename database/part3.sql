-- Legal Connect, part 3: public lawyer profiles with their case history.
-- Run AFTER part2.sql: SQL Editor -> paste everything -> Run. Safe to run again.

begin;

alter table public.lawyer_profiles
  add column if not exists headline text check (char_length(headline) <= 160),
  add column if not exists education text check (char_length(education) <= 300),
  -- Set only by demo_lawyers.sql. Lawyers cannot change it.
  add column if not exists is_demo boolean not null default false;

grant update (headline, education) on public.lawyer_profiles to authenticated;

-- ---------------------------------------------------------- case history
-- Written by lawyers about their own past work.
create table if not exists public.lawyer_cases (
  id uuid primary key default gen_random_uuid(),
  lawyer_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 5 and 160),
  case_type text not null check (char_length(case_type) <= 60),
  outcome text not null check (outcome in ('won', 'partly_won', 'settled', 'advised', 'lost')),
  court text check (char_length(court) <= 120),
  year integer not null check (year between 1950 and 2100),
  summary text check (char_length(summary) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists idx_lawyer_cases_lawyer on public.lawyer_cases (lawyer_id);

revoke all on public.lawyer_cases from anon, authenticated;
grant select, delete on public.lawyer_cases to authenticated;
grant insert (lawyer_id, title, case_type, outcome, court, year, summary) on public.lawyer_cases to authenticated;
grant all on public.lawyer_cases to service_role;
alter table public.lawyer_cases enable row level security;

drop policy if exists "read case history" on public.lawyer_cases;
create policy "read case history" on public.lawyer_cases for select to authenticated
  using (lawyer_id = (select auth.uid()) or private.is_verified_lawyer(lawyer_id));
drop policy if exists "add own case history" on public.lawyer_cases;
create policy "add own case history" on public.lawyer_cases for insert to authenticated
  with check (lawyer_id = (select auth.uid()) and private.has_role('lawyer'));
drop policy if exists "delete own case history" on public.lawyer_cases;
create policy "delete own case history" on public.lawyer_cases for delete to authenticated
  using (lawyer_id = (select auth.uid()));

-- ------------------------------------------------------------- directory
-- Runs with the owner's rights ON PURPOSE, like the first version. Never add
-- email or phone here.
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
  coalesce(r.total_reviews, 0)::int as total_reviews,
  lp.headline,
  lp.education,
  lp.is_demo,
  p.profile_picture,
  -- Resolved cases the lawyer listed, by area: {"Family Law": 4}
  coalesce(h.resolved, '{}'::jsonb) as resolved_cases,
  -- Consultations finished through this site, so not self-reported.
  coalesce(c.completed, 0)::int as completed_here
from public.lawyer_profiles lp
join public.profiles p on p.id = lp.user_id
left join (
  select lawyer_id, avg(rating) as average_rating, count(*) as total_reviews
  from public.ratings group by lawyer_id
) r on r.lawyer_id = lp.user_id
left join (
  select lawyer_id, jsonb_object_agg(case_type, total) as resolved
  from (
    select lawyer_id, case_type, count(*) as total from public.lawyer_cases
    where outcome in ('won', 'partly_won', 'settled') group by lawyer_id, case_type
  ) t group by lawyer_id
) h on h.lawyer_id = lp.user_id
left join (
  select lawyer_id, count(*) as completed from public.consultation_requests
  where status = 'completed' group by lawyer_id
) c on c.lawyer_id = lp.user_id
where lp.verification_status = 'verified';

-- Reviews on public profiles, without the client's name or id.
create or replace view public.lawyer_reviews
with (security_barrier = true) as
select r.id, r.lawyer_id, r.rating, r.review, r.created_at
from public.ratings r
join public.lawyer_profiles lp on lp.user_id = r.lawyer_id
where lp.verification_status = 'verified';

revoke all on public.lawyer_directory, public.lawyer_reviews from anon, authenticated;
grant select on public.lawyer_directory, public.lawyer_reviews to authenticated;

-- ----------------------------------------------------------------- photos
-- Signed-in users may see the photos of verified lawyers.
create or replace function private.is_verified_lawyer_folder(folder text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lawyer_profiles
    where user_id::text = folder and verification_status = 'verified'
  )
$$;
revoke all on function private.is_verified_lawyer_folder(text) from public;
grant execute on function private.is_verified_lawyer_folder(text) to authenticated;

drop policy if exists "read verified lawyer photos" on storage.objects;
create policy "read verified lawyer photos" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and private.is_verified_lawyer_folder(split_part(name, '/', 1)));

commit;

notify pgrst, 'reload schema';
