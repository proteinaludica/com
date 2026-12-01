# Projeto: HomeArch (repositório «plantas») — app para redesenhar qualquer planta de arquitetura

*Especificação atualizada a 1 de dezembro de 2026 (até ao PR #18) para refletir o que foi construído. O estado de cada fase e as decisões de pormenor estão em «Plantas — estado e decisões» (`docs/projeto-claude/plantas-estado-e-decisoes.md`).*

## Nome e marca
**HomeArch** · *Interactive floor plan editor* · Armas Ornelas. Logo «H de paredes» azul-planta (`#1D5FD6` sobre `#E3ECFB`), em `components/Brand.tsx`. Ícones em `app/icon.png`, `app/apple-icon.png`, `app/favicon.ico`; cartão de partilha em `app/opengraph-image.png` e `app/twitter-image.png`.

## O que quero
Uma app web onde crio um projeto por imóvel, importo a planta que tiver (imagem ou PDF de um anúncio, levantamento ou licenciamento), calibro a escala com uma medida real, retraço as divisões por cima da imagem e depois testo variantes: mover, acrescentar e remover paredes, trocar portas, pôr equipamento e móveis, e ver as áreas mudar em tempo real.

A app não pode ter nenhuma planta fixa no código. Cada projeto começa vazio, com a planta que eu importar.

## Contexto
Sou o Carlo (Funchal). Uso isto para avaliar apartamentos antes de fazer proposta (projeto FX Flat), mas a app tem de servir para qualquer imóvel. Utilizadores: eu e a Mónica.

Ficheiros de referência, na pasta `/referencia` do repositório:
- `editor_prototipo.html`: protótipo funcional do editor, num só ficheiro. É a referência de comportamento (paredes ligadas, juntar/dividir divisões, tipos de vão, biblioteca de peças com encaixe, quadro antes/agora, alterações a amarelo, desfazer/refazer). O protótipo tem cerca de 60 peças; a app tem cerca de 40 (sanitários, cozinha, roupeiros, lavandaria, quarto, sala). Não copiar a planta que o protótipo traz dentro.
- `planta_imovel1.json`: uma planta já retraçada, no formato de dados do protótipo. Usa-se só como exemplo de importação e nos testes.

## Infraestrutura (já criada)
- **GitHub:** `usercarlo/plantas`.
- **Vercel:** projeto `plantas-ba4n` na equipa `orbitplus-projects`, ligado ao repositório, com preview automático em cada PR.
  - Produção: https://plantas-ba4n.vercel.app
  - Preview de um ramo: `https://plantas-ba4n-git-NOME-DO-RAMO-orbitplus-projects.vercel.app`
  - Variáveis: `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- **Supabase:** projeto `plantas`, ref `cdtcgjcljgevegwrwnos`, região `eu-west-1`, plano gratuito (pausa ao fim de 7 dias sem atividade; se a app deixar de carregar dados, verificar isso primeiro).

## Stack (como está construída)
- Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4, na Vercel.
- Supabase:
  - **sem login** (desde 1 dez 2026): quem tem o link vê e altera tudo (políticas `*_link_all` para `anon`); o Auth e `allowed_emails` já não se usam;
  - Storage: bucket privado `plantas`; ficheiros novos em `partilhado/<projeto>/<piso>/`, abertos com URLs assinados;
  - esquema **só por migrações** em `supabase/migrations`.
- Desenho em SVG com React, sem biblioteca de canvas.
- Vista 3D com three.js + @react-three/fiber + drei, carregada só na página `/projetos/<id>/pisos/<piso>/3d` (paredes geradas em `lib/geometry/walls3d.ts`).
- Estado do editor em React (sem Zustand); desfazer/refazer por snapshots (até 100 passos).
- PDF de entrada: pdf.js para escolher a página e rasterizar a alta resolução (mínimo 3000 px no lado maior); aviso quando uma imagem tem menos de 2000 px no lado maior.
- PDF de saída: jsPDF + svg2pdf.js, com Liberation Sans (OFL) embutida para «m²», «×» e acentos.
- Geometria pura em `/lib/geometry` (sem React), com testes Vitest.

## Modelo de dados
- `projects`: id, owner_id (opcional), name, address, listing_url, price_eur, notes, prices (jsonb: trabalhos e preços por m² do separador «Obra»), created_at
- `plans` (um por piso): id, project_id, floor_name, source_path (ficheiro original), image_path (imagem rasterizada), image_w, image_h, scale_x_px_per_m, scale_y_px_per_m, calib (jsonb: pontos e medidas usados), declared_total_m2, ceiling_h (pé direito)
- `variants`: id, plan_id, name, is_original (fixada 🔒 quando se cria a primeira variante), data (jsonb {rooms, els}), created_at, updated_at
- `quotes` (orçamentos de empreiteiros, Renovação 1): id, project_id, contractor, quote_date, vat_mode (incluido|excluido|nao_indicado), vat_rate (%), notes, lines (jsonb: {id, chapter, description, job_id?, qty?, unit: m2|ml|un|vb, unit_price?, total?}), created_at, updated_at
- Acesso: sem login, todas as tabelas com política `*_link_all` para `anon` e `authenticated`.
- Formato de `data`, igual ao do protótipo, em metros:
  - rooms[]: {id, name, type: sala|cozinha|quarto|wc|circ|arrumos|ext, pts:[[x,y]...], declared_area?}
  - els[]: {id, type: porta|dupla|correr|embutida|sacada|vao|janela|pilar|courette|bastidor|movel, label, x, y, ori: h|v, w, d?, h?, s?, rot?: 0-3, sym?, lock?, confirm?: bool}
  - portas: dobradiça (início/fim), lado de abertura e opção de porta dupla.

## Regras de geometria e áreas
- Áreas pelas faces interiores, sem paredes. Varandas (`ext`) contam à parte e não entram na área útil.
- Paredes ligadas: ao mover uma parede, a divisão do lado acompanha quando as faces estão a menos de 45 cm e se sobrepõem pelo menos 50 %. Portas e janelas acompanham só as paredes na mesma direção.
- Paredes ligadas só puxam divisões que estão do lado de fora da divisão movida e viradas para ela; divisões dentro dela não se mexem.
- Móveis: encostam sozinhos às paredes, rodam 90° e têm «mais um ao lado».
- Apagar: 🗑 (ou Delete) apaga só a seleção; a variante inteira apaga-se no menu «⋯», com confirmação.

## Fases do MVP (um PR por fase)
| Fase | Conteúdo | Estado (1 dez 2026) |
|---|---|---|
| 0 | Estrutura, decisões, especificação | ✅ concluída |
| 1 | Projetos com miniatura, vários pisos, importar PNG/JPG/PDF (escolher página), original no Storage | ✅ em produção |
| 2 | Zoom e pan, calibração com 2 pontos (X e Y em separado), retraço com retângulos, juntar/dividir, vãos, pilares, courettes, opacidade, área declarada com alerta >3 %, «a confirmar», anular/refazer | ✅ em produção |
| 3 | Variantes a partir da original fixada, gravação automática (1 s), quadro antes/agora, alterações a amarelo, soma de áreas, 22 móveis | ✅ em produção |
| 4 | Comparar lado a lado, PNG, PDF A4 à escala (1:50 se couber, senão 1:100; 1:200 com aviso) com título, cotas, quadro de áreas e lista «a confirmar»; portas com dobradiça, lado e porta dupla | ✅ em produção |
| Obra | Separador «Obra»: pé direito por piso (exceções por divisão), áreas de paredes, orçamento por preço/m² | ✅ em produção |
| Renovação 1 | Página «Renovação» do projeto: orçamentos de empreiteiros (colar tabela, quadro comparativo por capítulo, IVA, 6 alertas, perguntas para copiar), comparados com as medições da Obra | ✅ em produção (PR #8) |
| Editor e equipamento | Versões na barra de cima, ecrã inteiro, caixa de medidas; ~40 peças; acrescentar/mover/copiar/juntar divisões | ✅ em produção (PR #10, #11) |
| Aspeto e 3D | Acabamento premium, materiais no chão; vista 3D (rodar, entrar, 360°, andar) | ✅ em produção (PR #12, #13) |
| Correções | Painel Obra limpo, pé direito fiável, paredes ligadas corrigidas, apagar só a seleção | ✅ em produção (PR #14, #15, #16) |
| HomeArch | Nome, logo, ícones, página inicial nova, link com logo ao partilhar | ✅ em produção (PR #17, #18) |

Critério de fecho do MVP: o Carlo aprova o PDF de um imóvel real.

## Renovação (fusão com «Renovação da casa», decidida a 1 dez 2026)
- Vive dentro do Plantas, numa página por projeto (`/projetos/<id>/renovacao`). Sem IA, para já: tudo por regras em `lib/renovacao` (com testes Vitest).
- Ordem: 1) Orçamentos ✔; depois, por decidir: Escolha de materiais, Calendário da obra, Comunicação com o empreiteiro.
- Orçamentos: cada linha pode ligar-se a um trabalho da Obra; alertas: item em falta noutro orçamento, quantidade >10 % diferente da planta (m²) ou entre empreiteiros, verba sem descrição (<15 caracteres) ou linha sem quantidade, IVA não indicado ou sem taxa, total ≠ qtd × preço (>1 €). A app nunca diz se um preço é caro ou barato.
- Enquanto a tabela `quotes` não existir (preview antes do «merge tu»), os orçamentos ficam só no aparelho (localStorage) e a página avisa.

Depois do MVP (não fazer sem decisão): calibrar a partir das duas medidas de uma divisão; retraço assistido por IA; orçamento de obra por variante; verificações (áreas mínimas, passagens de 0,80 m, distância das casas de banho às prumadas); partilha por link só de leitura; mais móveis.

## Regras de trabalho
- Lê o `CLAUDE.md` antes de começar.
- Antes de começar uma fase, faz-me até 5 perguntas de esclarecimento.
- Uma fase de cada vez. No fim de cada fase, abre um PR, dá-me o link do preview da Vercel e uma lista curta do que devo testar.
- Nunca faças merge para `main` nem deploy de produção sem eu escrever exatamente «merge tu».
- Testes de geometria obrigatórios: área de polígonos em L, mover parede partilhada, dividir e juntar divisões, encaixe de portas e de móveis, calibração com escalas X/Y diferentes.
- Sem segredos no repositório: variáveis em `.env.local` e na Vercel.
- Interface em português de Portugal; medidas com vírgula decimal (4,96 m).
- Quando não tiveres a certeza de um facto ou de uma API, verifica antes de usar.
- Dá-me sempre links e valores para copiar em caixas de código.

## Próximo trabalho
Não há fase em curso. Possíveis: 3D com texturas fotográficas e luz do dia; pé direito e orçamento no PDF; aprovar o PDF de um imóvel real. A próxima é decidida no Projeto «Plantas» no Claude.
