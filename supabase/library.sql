-- ============================================================
-- Bibliothèque de cours partagée : à exécuter UNE fois après setup.sql
-- (Supabase → SQL Editor, ou : npx supabase db query --remote --yes -f supabase/library.sql)
-- Crée : bucket privé « library », table library_files, règles de sécurité (RLS)
-- ============================================================

-- 1. Bucket privé (25 Mo max par fichier, types limités)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('library', 'library', false, 26214400, array[
  'application/pdf', 'image/png', 'image/jpeg', 'image/webp',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain', 'text/markdown'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 2. Métadonnées des fichiers
create table if not exists public.library_files (
  id bigint generated always as identity primary key,
  subject text not null,
  chapters text[] not null default '{}',
  title text not null,
  file_path text not null,
  file_name text not null,
  size bigint not null,
  mime text not null,
  uploader_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  uploader_name text,
  created_at timestamptz not null default now()
);
alter table public.library_files enable row level security;

-- Lecture et ajout : tous les comptes connectés ; suppression : l'auteur ou l'admin
drop policy if exists "lib_select" on public.library_files;
create policy "lib_select" on public.library_files for select to authenticated using (true);
drop policy if exists "lib_insert" on public.library_files;
create policy "lib_insert" on public.library_files for insert to authenticated with check (uploader_id = auth.uid());
drop policy if exists "lib_delete" on public.library_files;
create policy "lib_delete" on public.library_files for delete to authenticated using (uploader_id = auth.uid() or public.is_admin());

-- 3. Règles sur les fichiers du bucket
drop policy if exists "lib_obj_select" on storage.objects;
create policy "lib_obj_select" on storage.objects for select to authenticated using (bucket_id = 'library');
drop policy if exists "lib_obj_insert" on storage.objects;
create policy "lib_obj_insert" on storage.objects for insert to authenticated with check (bucket_id = 'library');
drop policy if exists "lib_obj_delete" on storage.objects;
create policy "lib_obj_delete" on storage.objects for delete to authenticated using (bucket_id = 'library' and (owner = auth.uid() or public.is_admin()));

-- 4. Droits d'accès
grant select, insert, delete on public.library_files to authenticated;
grant usage, select on all sequences in schema public to authenticated;
notify pgrst, 'reload schema';
