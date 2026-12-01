# HomeArch (repositório «plantas») — instruções para o Claude Code

Nome da app: **HomeArch** · *Interactive floor plan editor* · Armas Ornelas (desde 1 dez 2026). Logo e cores em `components/Brand.tsx`.

App web para importar qualquer planta de arquitetura (imagem ou PDF), calibrar a escala com uma medida real, retraçar e testar variantes: mover, acrescentar e remover paredes, trocar portas, pôr equipamento e móveis, e ver as áreas em tempo real.

A especificação completa e as fases estão em `docs/prompt_claude_code.md`. Lê esse ficheiro antes de começar qualquer fase.

## Decisões tomadas (30 nov 2026)
- **Utilizadores:** uso pessoal (Carlo e Mónica). **Sem login** desde 1 dez 2026: quem tem o link vê e altera tudo (políticas `*_link_all` para `anon`). Não voltar a propor contas, palavras-passe ou emails.
- **Renovação (1 dez 2026):** fusão com o conjunto «Renovação da casa» dentro desta app, sem IA para já; começa pelos orçamentos de empreiteiros (`lib/renovacao`).
- **Motor de desenho:** SVG com React, a partir do protótipo em `/referencia`. Sem bibliotecas de canvas. A vista 3D usa three.js/@react-three/fiber, só na página 3D.
- **Infraestrutura:** repositório próprio (`usercarlo/plantas`) e projeto Supabase próprio, separado da Home App e do Orbit+.

## Infraestrutura já criada
- Supabase: projeto `plantas`, ref `cdtcgjcljgevegwrwnos`, região `eu-west-1`, plano gratuito.
  - Nota: no plano gratuito o projeto é pausado ao fim de 7 dias sem atividade. Se as chamadas falharem, verificar se está pausado.
  - Esquema da base de dados: sempre por migrações em `supabase/migrations`, versionadas no repositório. Nada de alterações manuais à base de dados.
  - Sem login: o Auth e a tabela `allowed_emails` ficaram sem uso.
- Vercel: projeto `plantas-ba4n` na equipa `orbitplus-projects`, ligado a este repositório, com preview em cada PR.
  - Produção: https://plantas-ba4n.vercel.app
  - Preview: `https://plantas-ba4n-git-NOME-DO-RAMO-orbitplus-projects.vercel.app`

O estado de cada fase e as decisões de pormenor estão em `docs/projeto-claude/plantas-estado-e-decisoes.md`.

## Regras de trabalho (obrigatórias)
1. Uma fase de cada vez, pela ordem. Cada fase termina num PR com o link do preview da Vercel e uma lista curta do que o Carlo deve testar.
2. **Nunca fazer merge para `main`, deploy de produção nem migrações na base de dados (é a mesma da produção) sem o Carlo escrever exatamente «merge tu».**
3. Antes de começar uma fase, fazer até 5 perguntas de esclarecimento, se houver dúvidas.
4. Sem segredos no repositório: variáveis em `.env.local` (no `.gitignore`) e nas variáveis de ambiente da Vercel.
5. Interface em português de Portugal; medidas com vírgula decimal (4,96 m).
6. Testes Vitest obrigatórios para a geometria em `/lib/geometry` e para as contas de `/lib/renovacao` (106 testes a 1 dez 2026).
7. Quando não houver certeza sobre um facto ou uma API, verificar antes de usar.
8. Nenhuma planta fixa no código. `referencia/planta_imovel1.json` serve só como exemplo de importação e nos testes.
