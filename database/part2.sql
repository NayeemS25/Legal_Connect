-- Legal Connect, part 2: account features, notifications, document analysis and
-- the research library.
-- Run AFTER schema.sql: SQL Editor -> paste everything -> Run. Safe to run again.

begin;

-- ----------------------------------------------------------- preferences
alter table public.profiles
  add column if not exists preferences jsonb not null default '{}'::jsonb;

alter table public.profiles drop constraint if exists profiles_preferences_check;
alter table public.profiles add constraint profiles_preferences_check
  check (jsonb_typeof(preferences) = 'object' and length(preferences::text) <= 2000);

grant update (preferences) on public.profiles to authenticated;

-- -------------------------------------------------------- profile photos
-- Private bucket. Every file lives in a folder named after its owner's id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "read own avatar files" on storage.objects;
create policy "read own avatar files" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
drop policy if exists "upload own avatar files" on storage.objects;
create policy "upload own avatar files" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
drop policy if exists "delete own avatar files" on storage.objects;
create policy "delete own avatar files" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);

-- ------------------------------------------------------ account deletion
-- Deletes only the caller's own account; their rows go with it (on delete
-- cascade). The caller must have entered their password in the last 5 minutes,
-- so a stolen or forgotten open session is not enough.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  last_login bigint;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select max((entry ->> 'timestamp')::bigint) into last_login
  from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) as entry
  where entry ->> 'method' = 'password';

  if last_login is null or last_login < extract(epoch from now()) - 300 then
    raise exception 'Please enter your password again' using errcode = '42501';
  end if;

  delete from auth.users where id = uid;
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ----------------------------------------------------- document analysis
-- The app server analyses a document using the user's own session, so results
-- are limited to the user's own documents.
grant insert (user_id, document_id, insight_type, case_title, prediction_summary,
              analysis_summary, key_findings) on public.case_insights to authenticated;
grant delete on public.case_insights to authenticated;
grant update (analysis_status) on public.documents to authenticated;

drop policy if exists "add insights for own documents" on public.case_insights;
create policy "add insights for own documents" on public.case_insights for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.documents d
                where d.id = document_id and d.uploaded_by = (select auth.uid()))
  );
drop policy if exists "delete own insights" on public.case_insights;
create policy "delete own insights" on public.case_insights for delete to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "update own documents" on public.documents;
create policy "update own documents" on public.documents for update to authenticated
  using (uploaded_by = (select auth.uid())) with check (uploaded_by = (select auth.uid()));

-- ---------------------------------------------------- consultation rules
-- pending -> accepted or rejected; accepted -> completed. Nothing else.
create or replace function private.check_consultation_status()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status
     and not (old.status = 'pending' and new.status in ('accepted', 'rejected'))
     and not (old.status = 'accepted' and new.status = 'completed') then
    raise exception 'A % request cannot become %', old.status, new.status using errcode = '23514';
  end if;
  return new;
end $$;

drop trigger if exists check_consultation_status on public.consultation_requests;
create trigger check_consultation_status before update on public.consultation_requests
  for each row execute function private.check_consultation_status();

-- --------------------------------------------------------- notifications
-- Created by the database itself, so nobody can forge one.
create or replace function private.notify_user(
  recipient uuid, kind text, heading text, body text, target text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, title, message, link)
  select p.id, kind, heading, body, target
  from public.profiles p
  where p.id = recipient
    and coalesce(p.preferences ->> 'inAppNotifications', 'true') <> 'false'
    -- Don't pile up identical unread notifications (e.g. several messages).
    and not exists (
      select 1 from public.notifications n
      where n.user_id = recipient and not n.read
        and n.title = heading and n.message = body and n.link = target)
$$;

create or replace function private.on_consultation_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  person text;
begin
  if tg_op = 'INSERT' then
    select full_name into person from public.profiles where id = new.client_id;
    perform private.notify_user(new.lawyer_id, 'consultation', 'New consultation request',
      person || ' asked for a consultation.', '/lawyer/cases?id=' || new.id);
  elsif new.status is distinct from old.status then
    select full_name into person from public.profiles where id = new.lawyer_id;
    perform private.notify_user(new.client_id, 'consultation', 'Consultation ' || new.status,
      person || ' marked your request as ' || new.status || '.', '/client/consultations?id=' || new.id);
  end if;
  return new;
end $$;

create or replace function private.on_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  person text;
  to_lawyer boolean;
begin
  select full_name into person from public.profiles where id = new.sender_id;
  select lawyer_id = new.receiver_id into to_lawyer
  from public.consultation_requests where id = new.consultation_id;
  perform private.notify_user(new.receiver_id, 'message', 'New message',
    person || ' sent you a message.',
    case when to_lawyer then '/lawyer/cases?id=' else '/client/consultations?id=' end || new.consultation_id);
  return new;
end $$;

create or replace function private.on_rating()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify_user(new.lawyer_id, 'rating', 'New rating',
    'A client rated you ' || new.rating || ' out of 5.', '/lawyer/ratings');
  return new;
end $$;

create or replace function private.on_verification_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.verification_status is distinct from old.verification_status then
    perform private.notify_user(new.user_id, 'system', 'Verification ' || new.verification_status,
      case new.verification_status
        when 'verified' then 'You are verified. Clients can now find you.'
        when 'rejected' then 'We could not verify your bar registration. Please check your details.'
        else 'Your bar registration is waiting to be checked.' end, '/lawyer/profile');
  end if;
  return new;
end $$;

revoke all on all functions in schema private from public;

drop trigger if exists notify_consultation on public.consultation_requests;
create trigger notify_consultation after insert or update on public.consultation_requests
  for each row execute function private.on_consultation_change();
drop trigger if exists notify_message on public.messages;
create trigger notify_message after insert on public.messages
  for each row execute function private.on_message();
drop trigger if exists notify_rating on public.ratings;
create trigger notify_rating after insert on public.ratings
  for each row execute function private.on_rating();
drop trigger if exists notify_verification on public.lawyer_profiles;
create trigger notify_verification after update on public.lawyer_profiles
  for each row execute function private.on_verification_change();

-- ------------------------------------------------------ research library
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('research', 'research', false, 10485760, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "researchers read research files" on storage.objects;
create policy "researchers read research files" on storage.objects for select to authenticated
  using (bucket_id = 'research' and private.has_role('researcher'));
drop policy if exists "researchers upload research files" on storage.objects;
create policy "researchers upload research files" on storage.objects for insert to authenticated
  with check (bucket_id = 'research' and private.has_role('researcher')
              and split_part(name, '/', 1) = (select auth.uid())::text);
drop policy if exists "researchers delete own research files" on storage.objects;
create policy "researchers delete own research files" on storage.objects for delete to authenticated
  using (bucket_id = 'research' and split_part(name, '/', 1) = (select auth.uid())::text);

drop policy if exists "researchers add to library" on public.research_documents;
create policy "researchers add to library" on public.research_documents for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and private.has_role('researcher')
              and split_part(file_path, '/', 1) = (select auth.uid())::text);

commit;

notify pgrst, 'reload schema';
