begin;

create table public.study_sets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 100),
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.study_sources (
  id uuid primary key default gen_random_uuid(),
  study_set_id uuid not null,
  owner_id uuid not null default auth.uid(),
  title text not null check (length(btrim(title)) between 1 and 200),
  kind text not null check (kind in ('text', 'pdf', 'pptx', 'image')),
  object_path text,
  is_selected boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (study_set_id, owner_id) references public.study_sets (id, owner_id)
    on delete cascade,
  check (
    (kind = 'text' and object_path is null)
    or (object_path is not null and object_path = owner_id || '/' || id)
  )
);

create table public.study_source_sections (
  source_id uuid not null,
  owner_id uuid not null default auth.uid(),
  position integer not null check (position between 1 and 250),
  label text not null check (length(label) between 1 and 60),
  body text check (length(body) <= 30000),
  status text not null check (status in ('ready', 'needs_visual_read', 'unreadable')),
  primary key (source_id, position),
  foreign key (source_id, owner_id) references public.study_sources (id, owner_id) on delete cascade
);

create index study_sets_owner_created_at on public.study_sets (owner_id, created_at desc, id);
create index study_sources_set_created_at
  on public.study_sources (study_set_id, owner_id, created_at, id);

alter table public.study_sets enable row level security;
alter table public.study_sources enable row level security;
alter table public.study_source_sections enable row level security;

revoke all on public.study_sets, public.study_sources, public.study_source_sections
  from anon, authenticated;
grant select, insert on public.study_sets, public.study_sources, public.study_source_sections
  to authenticated;
grant update (is_selected) on public.study_sources to authenticated;

create policy study_sets_owner on public.study_sets for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy study_sources_owner on public.study_sources for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy study_source_sections_owner on public.study_source_sections for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create function public.save_study_source(
  source_id uuid, set_id uuid, source_title text, source_kind text,
  source_path text, sections jsonb, replaces_id uuid default null
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if replaces_id is not null then
    update public.study_sources set is_selected = false
    where id = replaces_id and study_set_id = set_id;
    if not found then
      raise exception 'Source to replace was not found' using errcode = 'P0002';
    end if;
  end if;

  insert into public.study_sources (id, study_set_id, title, kind, object_path)
  values (source_id, set_id, source_title, source_kind, source_path);

  insert into public.study_source_sections (source_id, position, label, body, status)
  select source_id, section.position, section.label, section.body, section.status
  from jsonb_to_recordset(sections) as section(position integer, label text, body text, status text);
end;
$$;

revoke execute on function public.save_study_source(uuid, uuid, text, text, text, jsonb, uuid)
  from public, anon;
grant execute on function public.save_study_source(uuid, uuid, text, text, text, jsonb, uuid)
  to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('study-materials', 'study-materials', false, 6291456, array[
  'application/pdf', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg', 'image/png', 'image/webp', 'text/plain'
]);

create policy study_materials_read on storage.objects for select to authenticated
  using (bucket_id = 'study-materials' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy study_materials_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'study-materials'
    and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy study_materials_delete on storage.objects for delete to authenticated
  using (bucket_id = 'study-materials' and (storage.foldername(name))[1] = (select auth.uid()::text));

commit;
