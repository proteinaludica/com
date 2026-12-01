-- Pé direito por piso e trabalhos/preços por projeto (orçamento). Só acrescenta colunas opcionais.
alter table public.plans
  add column ceiling_h numeric(4, 2) check (ceiling_h is null or (ceiling_h > 1 and ceiling_h < 10));

alter table public.projects
  add column prices jsonb;
