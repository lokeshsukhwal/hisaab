-- Hisaab: one end-to-end encrypted backup per user. The server only stores ciphertext
-- (AES-256-GCM, key derived on the phone from the user's passphrase).
create table if not exists public.hisaab_backups (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  constraint hisaab_backups_encrypted check (data ? 'ct' and data ? 'nonce' and data ? 'salt'),
  constraint hisaab_backups_size check (pg_column_size(data) < 20000000)
);

alter table public.hisaab_backups enable row level security;
alter table public.hisaab_backups force row level security;

revoke all on public.hisaab_backups from anon;
grant select, insert, update, delete on public.hisaab_backups to authenticated;

create policy "own backup: read"   on public.hisaab_backups for select to authenticated using ((select auth.uid()) = user_id);
create policy "own backup: insert" on public.hisaab_backups for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own backup: update" on public.hisaab_backups for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own backup: delete" on public.hisaab_backups for delete to authenticated using ((select auth.uid()) = user_id);
