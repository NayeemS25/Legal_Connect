-- Legal Connect, part 4: instant messages.
-- Supabase Realtime tells the apps about new messages over a WebSocket.
-- The "read own messages" rule still applies, so only the two people in a
-- consultation are told about its messages.
-- SQL Editor -> paste everything -> Run. Safe to run again.

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

-- Should show one row: messages
select tablename from pg_publication_tables
where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages';
