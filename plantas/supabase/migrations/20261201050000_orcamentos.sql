-- Renovação 1 — Orçamentos de empreiteiros (um registo por orçamento, linhas em jsonb).
-- Sem login, como o resto da app: quem tem o link vê e altera.
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  contractor text not null default '' check (char_length(contractor) <= 200),
  quote_date date,
  vat_mode text not null default 'nao_indicado' check (vat_mode in ('incluido', 'excluido', 'nao_indicado')),
  vat_rate numeric(5, 2) check (vat_rate is null or (vat_rate >= 0 and vat_rate <= 100)),
  notes text,
  lines jsonb not null default '[]'::jsonb check (jsonb_typeof(lines) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quotes_project_idx on public.quotes (project_id);

create trigger quotes_touch before update on public.quotes for each row execute function public.touch_updated_at();

alter table public.quotes enable row level security;

create policy "quotes_link_all" on public.quotes
  for all to anon, authenticated
  using (true)
  with check (true);
