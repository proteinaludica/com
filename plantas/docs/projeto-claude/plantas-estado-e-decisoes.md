# Plantas (HomeArch) — estado e decisões

*Atualizado a 1 de dezembro de 2026 (cópia do documento do Projeto «Plantas» no Claude)*

## O que é

**HomeArch** · *Interactive floor plan editor* · Armas Ornelas (nome da app desde 1 dez 2026; o repositório e o projeto continuam a chamar-se «plantas»).

Uma app web para importar qualquer planta de arquitetura (imagem ou PDF) e trabalhar sobre ela:
- calibrar a escala a partir de uma medida real;
- retraçar as divisões;
- testar variantes: mover, acrescentar e remover paredes, trocar portas e pôr móveis;
- ver as áreas em tempo real;
- comparar variantes e exportar em PDF à escala;
- comparar orçamentos de empreiteiros com as medições da planta (Renovação);
- ver em 3D e entrar nas divisões.

É para uso pessoal (Carlo e Mónica), sem login: abre-se o link e usa-se. Nasceu do projeto FX Flat (compra de um T3/T4 no centro do Funchal); o primeiro imóvel trabalhado é o das **Arcadas de São Francisco**.

## Endereços

| O quê | Link |
|---|---|
| App (produção, link para partilhar) | https://plantas-ba4n.vercel.app |
| Preview de um ramo | https://plantas-ba4n-git-NOME-DO-RAMO-orbitplus-projects.vercel.app |
| Código (GitHub) | https://github.com/usercarlo/plantas |
| Vercel (equipa orbitplus-projects) | https://vercel.com/orbitplus-projects/plantas-ba4n |
| Supabase (projeto «plantas») | https://supabase.com/dashboard/project/cdtcgjcljgevegwrwnos |

## Tecnologia

- **Next.js 16** (App Router), React 19 e Tailwind 4, alojado na **Vercel**.
- **Supabase**, região eu-west-1, plano gratuito:
  - **sem login** desde 1 dez 2026: tabelas e bucket abertos a quem tem o link (políticas `*_link_all` para `anon`);
  - tabelas `projects`, `plans`, `variants` e `quotes`;
  - bucket privado `plantas` (URLs assinados); ficheiros novos em `partilhado/`;
  - esquema **só por migrações** em `supabase/migrations`;
  - pausa ao fim de 7 dias sem uso: se a app deixar de carregar dados, ver isso primeiro.
- **Desenho:** SVG em React; geometria em `lib/geometry` com testes Vitest (106 testes no total).
- **3D:** three.js com @react-three/fiber e drei, só na página 3D.
- **PDF:** jsPDF com svg2pdf.js e Liberation Sans embutida.
- **Marca:** `components/Brand.tsx`; ícones `app/icon.png`, `app/apple-icon.png`, `app/favicon.ico`; cartão de partilha `app/opengraph-image.png` e `app/twitter-image.png`.
- **Variáveis na Vercel:** `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

## Fases e alterações

| O quê | Conteúdo | Estado |
|---|---|---|
| Fases 0–3 | Estrutura, projetos, pisos, importar, calibrar, retraçar, variantes, paredes ligadas, móveis | ✅ em produção |
| Fase 4 | Comparar, PNG, PDF A4 à escala, quadro de áreas, lista «a confirmar»; portas com dobradiça, lado e porta dupla | ✅ PR #2 |
| Sem login | Abrir o link e usar, sem contas | ✅ PR #4 + migração `sem_login` |
| Rodar vãos | Rodar 90° e encaixe na parede | ✅ PR #6 |
| Obra | Pé direito, áreas de paredes, orçamento por preço/m² | ✅ PR #7 + migração `pe_direito_orcamento` |
| Renovação 1 — Orçamentos | Comparar orçamentos de empreiteiros com as medições | ✅ PR #8 + migração `orcamentos` |
| Editor com mais espaço | Versões em cima, ecrã inteiro, caixa de medidas | ✅ PR #10 |
| Equipamento e divisões | ~40 peças; Acabamentos + À parte; acrescentar parede, mover, copiar, juntar | ✅ PR #11 |
| Aspeto premium | Vidro, ícones, relevo, materiais no chão | ✅ PR #12 |
| Vista 3D (fase 1+2) | Paredes, vãos, texturas, entrar, 360°, andar | ✅ PR #13 |
| Painel Obra limpo | Resumo, pé direito −/+, separadores | ✅ PR #14 |
| Pé direito fiável | Fica sempre guardado | ✅ PR #15 |
| Paredes ligadas + apagar | Divisões de dentro não se mexem; 🗑 apaga só a seleção; menu «⋯» da variante | ✅ PR #16 |
| HomeArch e página inicial | Nome, logo azul-planta, ícones, página inicial nova | ✅ PR #17 |
| Link com logo | Cartão HomeArch ao partilhar o link | ✅ PR #18 |
| Renovação 2–4 | Materiais, Calendário, Comunicação | ⏳ por decidir |

## Decisões principais

- **Marca:** HomeArch, *Interactive floor plan editor*, «Armas Ornelas» (sem «by»). Logo «H de paredes» azul-planta `#1D5FD6` sobre `#E3ECFB`, da família da Home App mas com cor própria.
- **Original e variantes:** a Original fica fixada 🔒 com a primeira variante; o que muda aparece a amarelo.
- **Paredes ligadas:** faces a menos de 45 cm, sobreposição ≥ 50 %, só divisões do lado de fora e viradas para a parede movida.
- **Apagar:** 🗑/Delete apaga só a seleção; variante inteira só no menu «⋯», com confirmação.
- **Portas e janelas:** no eixo da parede; encaixam até 40 cm; dobradiça, lado e porta dupla.
- **Obra:** pé direito por piso com exceção por divisão; paredes = perímetro × pé direito − portas (2,10 m) e janelas (1,20 m); preços por projeto, a começar em 0.
- **Áreas:** faces interiores, sem paredes; varandas à parte.
- **PDF:** A4, 1:50 se couber senão 1:100 (1:200 com aviso), folha por versão + quadro de áreas + «a confirmar».
- **Ícone:** abre no Safari (não em ecrã inteiro) para os PDF e PNG descarregarem.
- **Renovação:** dentro desta app, sem IA, a app não julga preços.

O documento completo e sempre atualizado está no Projeto «Plantas» no Claude.
