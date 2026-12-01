-- A app deixa de ter login: quem tiver o link vê e altera tudo.
-- Decisão do Carlo a 1 dez 2026. Os dados antigos ficam como estão (owner_id do Carlo).

-- owner_id passa a ser opcional (sem sessão, auth.uid() é nulo).
alter table public.projects alter column owner_id drop not null;
alter table public.plans alter column owner_id drop not null;
alter table public.variants alter column owner_id drop not null;

-- Acesso total sem sessão (anon) e também com uma sessão antiga ainda guardada no browser (authenticated).
create policy "projects_link_all" on public.projects
  for all to anon, authenticated
  using (true)
  with check (true);

create policy "plans_link_all" on public.plans
  for all to anon, authenticated
  using (true)
  with check (true);

create policy "variants_link_all" on public.variants
  for all to anon, authenticated
  using (true)
  with check (true);

-- Storage: acesso total ao bucket privado «plantas» (os ficheiros continuam a abrir só com URLs assinados).
create policy "plantas_link_select" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'plantas');

create policy "plantas_link_insert" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'plantas');

create policy "plantas_link_update" on storage.objects
  for update to anon, authenticated
  using (bucket_id = 'plantas');

create policy "plantas_link_delete" on storage.objects
  for delete to anon, authenticated
  using (bucket_id = 'plantas');
