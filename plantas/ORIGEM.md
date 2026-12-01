# Origem desta pasta

App **HomeArch** (editor de plantas e orçamentos da Renovação da casa), do Carlo Ornelas.

- Cópia de **1 de Dezembro de 2026**, feita a partir de `homearch-plantas-2026-12-01.zip`.
- Repositório de origem: `usercarlo/plantas`. O código aqui é um instantâneo; não há ligação git à origem.
- Os ficheiros estão como vieram, com **duas excepções**:
  - `.env.example` aponta para a base de dados da Proteína Lúdica (`plantas-homearch`, Supabase UE), e não para a do Carlo;
  - esta nota (`ORIGEM.md`).

## Base de dados
- Projecto Supabase `plantas-homearch`, referência `yxjhocioomjvoatzzxqm`, região `eu-west-1`.
- As 4 migrações de `supabase/migrations` já foram aplicadas.
- **Sem login:** quem tiver o endereço da API e a chave pública vê, altera e apaga tudo. Não ligar a um site público com dados de clientes antes de decidir como proteger os dados.

## Ainda por fazer
- Criar o projecto na Vercel (Root Directory `plantas`) e definir `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- `app/layout.tsx` ainda usa o endereço de produção do Carlo (`plantas-ba4n.vercel.app`) para a pré-visualização ao partilhar. Mudar ao publicar.
- `CLAUDE.md` e `AGENTS.md` desta pasta são as instruções do Carlo para o repositório dele. As regras sobre infraestrutura e sobre «merge tu» são dele e não substituem as do `CLAUDE.md` da raiz.

## Como correr
```
cd plantas
npm ci
npm run dev
npm test
```
