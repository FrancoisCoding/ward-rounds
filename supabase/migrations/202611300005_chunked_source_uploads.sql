begin;

update storage.buckets set file_size_limit = 50000000 where id = 'study-materials';

create table public.study_source_uploads (
  id uuid primary key,
  owner_id uuid not null default auth.uid(),
  study_set_id uuid not null,
  filename text not null check (length(btrim(filename)) between 1 and 255),
  title text not null check (length(btrim(title)) between 1 and 200),
  byte_count integer not null check (byte_count between 1 and 50000000),
  replaces_id uuid,
  created_at timestamptz not null default now(),
  foreign key (study_set_id, owner_id) references public.study_sets (id, owner_id)
    on delete cascade,
  foreign key (replaces_id, owner_id) references public.study_sources (id, owner_id)
    on delete cascade
);

alter table public.study_source_uploads enable row level security;
revoke all on public.study_source_uploads from public, anon, authenticated;
grant select, insert on public.study_source_uploads to authenticated;

create policy study_source_uploads_owner on public.study_source_uploads
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

commit;
