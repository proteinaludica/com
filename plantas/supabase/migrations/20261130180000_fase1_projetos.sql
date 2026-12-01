-- Fase 1: projetos, plantas (pisos), variantes, storage e lista de emails autorizados.

-- Emails autorizados a criar conta (sem acesso pelo cliente).
create table public.allowed_emails (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table public.allowed_emails enable row level security;

-- Bloqueia a criação de contas com emails não autorizados.
create or replace function public.check_allowed_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null or not exists (
    select 1 from public.allowed_emails a where a.email = lower(new.email)
  ) then
    raise exception 'email_not_allowed' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.check_allowed_email() from public, anon, authenticated;

create trigger check_allowed_email_before_insert
  before insert on auth.users
  for each row execute function public.check_allowed_email();

-- Projetos (um por imóvel).
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  address text,
  listing_url text,
  price_eur numeric(12, 2),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_owner_idx on public.projects (owner_id);

-- Plantas (uma por piso).
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  floor_name text not null default 'Piso 0',
  position int not null default 0,
  source_path text,
  source_name text,
  source_page int,
  image_path text,
  image_w int,
  image_h int,
  scale_x_px_per_m double precision,
  scale_y_px_per_m double precision,
  calib jsonb,
  declared_total_m2 numeric(8, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index plans_project_idx on public.plans (project_id);
create index plans_owner_idx on public.plans (owner_id);

-- Variantes (a original e as alternativas).
create table public.variants (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default 'Original',
  is_original boolean not null default false,
  locked boolean not null default false,
  data jsonb not null default '{"rooms": [], "els": []}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index variants_plan_idx on public.variants (plan_id);
create index variants_owner_idx on public.variants (owner_id);

-- updated_at automático.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger projects_touch before update on public.projects for each row execute function public.touch_updated_at();
create trigger plans_touch before update on public.plans for each row execute function public.touch_updated_at();
create trigger variants_touch before update on public.variants for each row execute function public.touch_updated_at();

-- RLS: cada utilizador só vê e altera o que é seu.
alter table public.projects enable row level security;
alter table public.plans enable row level security;
alter table public.variants enable row level security;

create policy "projects_owner_all" on public.projects
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "plans_owner_all" on public.plans
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid()))
  );

create policy "variants_owner_all" on public.variants
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.plans pl where pl.id = plan_id and pl.owner_id = (select auth.uid()))
  );

-- Storage: bucket privado; cada utilizador só mexe na sua pasta (<user id>/...).
insert into storage.buckets (id, name, public, file_size_limit)
values ('plantas', 'plantas', false, 52428800)
on conflict (id) do nothing;

create policy "plantas_owner_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'plantas' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "plantas_owner_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'plantas' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "plantas_owner_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'plantas' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "plantas_owner_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'plantas' and (storage.foldername(name))[1] = (select auth.uid())::text);
