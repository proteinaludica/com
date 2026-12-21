// Função serverless (Vercel) — gera o guia de instalação (PDF) com o conteúdo
// real do profissional (plataforma escolhida, nome do assistente, missão e
// prompt completo) e envia-o por email via Resend, como parte da entrega dos
// patamares Kit completo (19€) e Pro (49€).
//
// Variáveis de ambiente a definir no painel da Vercel:
//   RESEND_API_KEY — chave da API Resend (secreta · obrigatória)
//   PDF_FROM       — remetente verificado no Resend, ex: "Proteína Lúdica <ola@proteinaludica.com>"
//                     (enquanto o domínio não estiver verificado, usar "onboarding@resend.dev")
//   JWT_SECRET     — segredo HS256 partilhado com download-pdf/retoma-dados
//                     (obrigatória · sem ela a emissão falha, por desenho)
//
// Sem dependências externas de rede: usa pdf-lib (geração de PDF em Node,
// sem browser headless) e o fetch nativo do Node 18+ na Vercel.

const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { emitirJWTdocumento, verificarJWT, configSupabase } = require('./_lib/pro-comum');
const { incrementarContagem, janelaHoje, obterIp, resumirIp } = require('./assistir-campo');

// Pagamento do Kit completo (19€) adiado. Enquanto estiver `true`, o guia do
// Kit sai sem prova de pagamento, limitado por IP para o endpoint não servir
// de canal de envio de email em massa. Quando o checkout do Kit estiver
// ligado, passar a `false` e o Kit volta a exigir token como o Pro.
const KIT_PAGAMENTO_ADIADO = true;
const LIMITE_KIT_POR_IP = 3; // guias do Kit por IP e por dia (UTC)

const LIMITES = {
  plataforma: 60,
  nome_assistente: 200,
  missao: 800,
  prompt_completo: 20000,
  email: 200,
};

function cortar(v, max) {
  return (v == null ? '' : String(v)).trim().slice(0, max);
}

// ─────────── MAPEAMENTO PLATAFORMA (Ecrã 1) → GUIA ───────────
const GUIAS = {
  claude: {
    titulo: 'Guia de instalação — Claude Projects',
    passos: [
      {
        heading: 'Passo 1 — Aceder',
        texto: 'Em claude.ai, na barra lateral esquerda, clique em "Projects" e depois em "Create Project".',
      },
      {
        heading: 'Passo 2 — Campo "Nome do Projecto"',
        texto: 'Copie e cole:',
        copiar: 'nome_assistente',
      },
      {
        heading: 'Passo 3 — Campo "Descrição" (opcional, logo abaixo do nome)',
        texto: 'Copie e cole:',
        copiar: 'missao',
      },
      {
        heading: 'Passo 4 — Campo "Instruções" (botão "+" junto a "Instruções")',
        texto: 'Copie e cole o texto completo abaixo:',
        copiar: 'prompt_completo',
      },
      {
        heading: 'Nota — personalização de conta (opcional)',
        texto: 'Para que parte destas instruções (por exemplo, o tom de voz) valha também fora deste Projecto, cole essa parte em Definições > Perfil > Instruções de conta. Este passo não é obrigatório.',
      },
    ],
  },
  gemini: {
    titulo: 'Guia de instalação — Gemini',
    passos: [
      {
        heading: 'Passo 1 — Criar a competência',
        texto: 'Em gemini.google.com, na barra lateral, clique em "Personalizar" e depois em "Competências". Se "Personalizar" não aparecer, clique primeiro em "Mais". No topo da página, clique em "Criar" e depois em "Criar manualmente".',
      },
      {
        heading: 'Passo 2 — Nome',
        texto: 'Copie e cole. O Gemini ajusta sozinho o formato do nome:',
        copiar: 'nome_assistente',
      },
      {
        heading: 'Passo 3 — Descrição',
        texto: 'A descrição diz ao Gemini quando deve usar esta competência. Copie e cole:',
        copiar: 'missao',
      },
      {
        heading: 'Passo 4 — Instruções',
        texto: 'Copie e cole o texto completo abaixo:',
        copiar: 'prompt_completo',
      },
      {
        heading: 'Por fim — Gravar e usar',
        texto: 'No topo, clique em "Criar". Para usar, escreva / na caixa da conversa e escolha a competência.',
      },
      {
        heading: 'Nota — contas de trabalho ou de escola',
        texto: 'As competências pedem uma conta Google pessoal e 18 anos ou mais. Numa conta de trabalho ou de escola que ainda mostre os Gems, crie um Gem e cole os mesmos textos.',
      },
    ],
  },
  gpt: {
    titulo: 'Guia de instalação — ChatGPT',
    passos: [
      {
        heading: 'Passo 1 — Criar o projecto',
        texto: 'Em chatgpt.com, na barra lateral, clique em "Novo projeto".',
      },
      {
        heading: 'Passo 2 — Nome do projecto',
        texto: 'Copie, cole e confirme a criação:',
        copiar: 'nome_assistente',
      },
      {
        heading: 'Passo 3 — Instruções do projecto',
        texto: 'Na página do projecto, clique nos três pontos do canto superior direito e escolha "Definições do projeto". Copie o texto completo abaixo, cole-o nas instruções e grave:',
        copiar: 'prompt_completo',
      },
      {
        heading: 'Para usar',
        texto: 'Abra o projecto e comece a conversa lá dentro. As instruções só valem nas conversas do projecto.',
      },
      {
        heading: 'Nota — instruções da conta (opcional)',
        texto: 'Para manter o mesmo tom fora deste projecto, cole parte das instruções nas instruções personalizadas da conta, em Definições > Personalização. Os projectos existem em todos os planos, incluindo o gratuito.',
      },
    ],
  },
};

// Fallback: qualquer opção do Ecrã 1 que não seja Claude Projects, Gemini ou
// ChatGPT (Copilot, Perplexity, Mistral, Proteína Lúdica "em breve", Outro).
const GUIA_FALLBACK = {
  titulo: 'Guia de instalação',
  passos: [
    {
      heading: null,
      texto: 'Copie o texto abaixo e cole-o no campo de instruções do assistente, na ferramenta escolhida:',
      copiar: 'prompt_completo',
    },
  ],
};

// ─────────── FICHEIRO DE EXEMPLOS (secção 00 do wizard) ───────────
// Quando o profissional preenche a secção 00, o wizard tira os exemplos das
// instruções e entrega-os num ficheiro à parte (exemplos.txt). As instruções
// passam a terminar com esta frase, que o wizard escreve sempre igual. O guia
// detecta-a no próprio texto, sem campo novo no pedido nem na base de dados,
// e por isso o passo extra também aparece quando o PDF é descarregado de novo.
const MARCA_EXEMPLOS = 'O ficheiro de exemplos, carregado no conhecimento do assistente';

const PASSO_EXEMPLOS = {
  claude: {
    heading: 'Passo 5 — Conhecimento do Projecto (ficheiro de exemplos)',
    texto: 'Na página do Projecto, em "Project knowledge", carregue o ficheiro exemplos.txt descarregado no fim do preenchimento.',
  },
  gemini: {
    heading: 'Passo 5 — Ficheiro de exemplos',
    texto: 'No mesmo ecrã, no topo, adicione o ficheiro exemplos.txt descarregado no fim do preenchimento.',
  },
  gpt: {
    heading: 'Passo 4 — Ficheiro de exemplos',
    texto: 'Na página do projecto, adicione aos ficheiros o exemplos.txt descarregado no fim do preenchimento.',
  },
  fallback: {
    heading: null,
    texto: 'Se a ferramenta aceitar ficheiros de conhecimento, carregue também o ficheiro exemplos.txt descarregado no fim do preenchimento.',
  },
};

function temExemplos(prompt_completo) {
  return String(prompt_completo || '').includes(MARCA_EXEMPLOS);
}

// Devolve uma cópia do guia com o passo dos exemplos logo a seguir ao passo
// das instruções. Não altera GUIAS, que é partilhado entre pedidos.
function guiaComExemplos(guia, plataforma) {
  const chave = cortar(plataforma, LIMITES.plataforma).toLowerCase();
  const extra = PASSO_EXEMPLOS[GUIAS[chave] ? chave : 'fallback'];
  const passos = guia.passos.slice();
  const i = passos.findIndex((p) => p.copiar === 'prompt_completo');
  passos.splice(i + 1, 0, extra);
  return { titulo: guia.titulo, passos: passos };
}

function escolherGuia(plataforma) {
  const chave = cortar(plataforma, LIMITES.plataforma).toLowerCase();
  if (chave === 'claude') return GUIAS.claude;
  if (chave === 'gemini') return GUIAS.gemini;
  if (chave === 'gpt') return GUIAS.gpt;
  return GUIA_FALLBACK;
}

// ─────────── GERAÇÃO DO PDF (pdf-lib) ───────────
//
// Paleta "Laurissilva Digital" já usada no resto do site (proteinaludica.com):
// fundo/texto principal quase-preto, verde-musgo e dourado-ocre como destaques.
// Tipografia do site é Arial em todo o texto, com Geist Mono só em
// código. O PDF usa as 14 fontes padrão equivalentes, sem ficheiros externos:
// Helvetica, equivalente à Arial (títulos, notas e corpo), e Courier (blocos de texto para copiar).

const COR = {
  escuro: rgb(11 / 255, 14 / 255, 12 / 255), // #0B0E0C
  verde: rgb(143 / 255, 170 / 255, 107 / 255), // #8FAA6B
  verdeClaro: rgb(169 / 255, 194 / 255, 135 / 255),
  dourado: rgb(200 / 255, 168 / 255, 107 / 255), // #C8A86B
  douradoEscuro: rgb(0.5, 0.38, 0.16),
  papel: rgb(0.968, 0.965, 0.951),
  branco: rgb(1, 1, 1),
  texto: rgb(0.11, 0.13, 0.11),
  textoSuave: rgb(0.33, 0.37, 0.31),
  textoFraco: rgb(0.48, 0.52, 0.45),
  caixaCopiarFundo: rgb(0.918, 0.936, 0.888),
  caixaCopiarLinha: rgb(0.72, 0.79, 0.62),
  notaFundo: rgb(0.973, 0.951, 0.899),
};

const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 50;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

function quebrarLinhas(texto, font, size, maxWidth) {
  const linhas = [];
  const paragrafos = String(texto).split(/\r?\n/);
  paragrafos.forEach((paragrafo) => {
    if (paragrafo === '') {
      linhas.push('');
      return;
    }
    const palavras = paragrafo.split(/\s+/).filter(Boolean);
    let atual = '';
    palavras.forEach((palavra) => {
      const candidato = atual ? atual + ' ' + palavra : palavra;
      if (font.widthOfTextAtSize(candidato, size) > maxWidth && atual) {
        linhas.push(atual);
        atual = palavra;
      } else {
        atual = candidato;
      }
    });
    if (atual) linhas.push(atual);
  });
  return linhas;
}

// Desenha texto com tracking (espaçamento entre letras) manual — usado só no
// wordmark, para simular o efeito "small caps" tracked do resto do site.
function desenharTexto(page, texto, x, y, font, size, color, tracking) {
  if (!tracking) {
    page.drawText(texto, { x, y, size, font, color });
    return;
  }
  let cursorX = x;
  for (const ch of String(texto)) {
    page.drawText(ch, { x: cursorX, y, size, font, color });
    cursorX += font.widthOfTextAtSize(ch, size) + tracking;
  }
}

async function gerarPdf({ plataforma, nome_assistente, missao, prompt_completo }) {
  const base = escolherGuia(plataforma);
  const guia = temExemplos(prompt_completo) ? guiaComExemplos(base, plataforma) : base;
  const valores = { nome_assistente, missao, prompt_completo };

  const pdf = await PDFDocument.create();
  const fontDisplay = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontDisplayItalic = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const fontDisplayBoldItalic = await pdf.embedFont(StandardFonts.HelveticaBoldOblique);
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdf.embedFont(StandardFonts.Courier);

  // ── Cabeçalho: dimensões calculadas uma vez (é igual em todas as páginas) ──
  const HEAD_PAD_TOP = 24;
  const HEAD_PAD_BOTTOM = 20;
  const WORDMARK_H = 12;
  const GAP_WORDMARK_TITULO = 10;
  const GAP_TITULO_ASSISTENTE = 6;
  const TITULO_SIZE = 21;
  const TITULO_LH = 25;
  const ASSISTENTE_SIZE = 12;
  const ASSISTENTE_LH = 15;

  const tituloLinhas = quebrarLinhas(guia.titulo, fontDisplay, TITULO_SIZE, CONTENT_WIDTH);
  const assistenteLinhas = quebrarLinhas(
    'Assistente: ' + (nome_assistente || '—'),
    fontDisplayItalic,
    ASSISTENTE_SIZE,
    CONTENT_WIDTH
  );

  const HEADER_HEIGHT =
    HEAD_PAD_TOP +
    WORDMARK_H +
    GAP_WORDMARK_TITULO +
    tituloLinhas.length * TITULO_LH +
    GAP_TITULO_ASSISTENTE +
    assistenteLinhas.length * ASSISTENTE_LH +
    HEAD_PAD_BOTTOM;

  // ── Rodapé: dimensões calculadas uma vez ──
  const FOOT_PAD_TOP = 14;
  const FOOT_PAD_BOTTOM = 16;
  const LINHA_MARCA_H = 12;
  const GAP_RODAPE = 4;
  const NOTA_RODAPE_SIZE = 7.5;
  const NOTA_RODAPE_LH = 10;
  const notaRodapeTexto = 'Gerado automaticamente a partir do assistente digital IA criado em criar.proteinaludica.com';
  const notaRodapeLinhas = quebrarLinhas(notaRodapeTexto, fontRegular, NOTA_RODAPE_SIZE, CONTENT_WIDTH);
  const FOOTER_HEIGHT =
    FOOT_PAD_TOP + LINHA_MARCA_H + GAP_RODAPE + notaRodapeLinhas.length * NOTA_RODAPE_LH + FOOT_PAD_BOTTOM;

  const CONTENT_TOP_GAP = 26;
  const CONTENT_TOP = PAGE_HEIGHT - HEADER_HEIGHT - CONTENT_TOP_GAP;
  const CONTENT_BOTTOM = FOOTER_HEIGHT + 14;

  function criarPagina() {
    const p = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    // Fundo da página (papel quente, nunca branco puro nem preto puro) —
    // tem de ser o primeiro traço na página, antes de qualquer conteúdo.
    p.drawRectangle({ x: 0, y: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, color: COR.papel });
    return p;
  }

  let page = criarPagina();
  let y = CONTENT_TOP;

  function novaPagina() {
    page = criarPagina();
    y = CONTENT_TOP;
  }

  function garantirEspaco(altura) {
    if (y - altura < CONTENT_BOTTOM) novaPagina();
  }

  function desenharLinhas(x, largura, linhas, font, size, lineHeight, color) {
    linhas.forEach((linha) => {
      garantirEspaco(lineHeight);
      if (linha) {
        page.drawText(linha, { x, y, size, font, color: color || COR.texto, maxWidth: largura });
      }
      y -= lineHeight;
    });
  }

  // ── Bloco "isto é para copiar": fundo verde muito claro, barra de destaque
  // à esquerda, tipografia monoespaçada — paginação própria porque o
  // prompt_completo pode ser bastante longo. ──
  function desenharBlocoCopiar(x, largura, conteudo) {
    const PAD_X = 12;
    const PAD_Y = 10;
    const BARRA = 4;
    const LH = 13;
    const SIZE = 9.5;
    const larguraTexto = largura - BARRA - PAD_X * 2;
    const linhas = quebrarLinhas(conteudo, fontMono, SIZE, larguraTexto);

    let idx = 0;
    while (idx < linhas.length) {
      if (y - (PAD_Y * 2 + LH) < CONTENT_BOTTOM) {
        novaPagina();
        continue;
      }
      const disponivel = y - CONTENT_BOTTOM;
      const maxLinhas = Math.max(1, Math.floor((disponivel - PAD_Y * 2) / LH));
      const linhasPagina = linhas.slice(idx, idx + maxLinhas);
      const altura = PAD_Y * 2 + linhasPagina.length * LH;

      page.drawRectangle({
        x,
        y: y - altura,
        width: largura,
        height: altura,
        color: COR.caixaCopiarFundo,
        borderColor: COR.caixaCopiarLinha,
        borderWidth: 0.75,
      });
      page.drawRectangle({ x, y: y - altura, width: BARRA, height: altura, color: COR.verde });

      let ty = y - PAD_Y - SIZE * 0.85;
      linhasPagina.forEach((linha) => {
        if (linha) {
          page.drawText(linha, { x: x + BARRA + PAD_X, y: ty, size: SIZE, font: fontMono, color: COR.escuro });
        }
        ty -= LH;
      });

      y -= altura + 10;
      idx += linhasPagina.length;
      if (idx < linhas.length) novaPagina();
    }
  }

  // ── Bloco "Nota": fundo dourado muito claro, itálico, mais discreto ──
  function desenharNota(passo) {
    const PAD_X = 12;
    const PAD_Y = 10;
    const BARRA = 4;
    const LH = 13.5;
    const larguraTexto = CONTENT_WIDTH - BARRA - PAD_X * 2;

    const headingLinhas = passo.heading
      ? quebrarLinhas(passo.heading, fontDisplayBoldItalic, 10.5, larguraTexto)
      : [];
    const textoLinhas = passo.texto ? quebrarLinhas(passo.texto, fontDisplayItalic, 10, larguraTexto) : [];
    const gapInterno = headingLinhas.length && textoLinhas.length ? 4 : 0;
    const altura = PAD_Y * 2 + headingLinhas.length * LH + gapInterno + textoLinhas.length * LH;

    garantirEspaco(altura);
    const topo = y;
    page.drawRectangle({ x: MARGIN, y: topo - altura, width: CONTENT_WIDTH, height: altura, color: COR.notaFundo });
    page.drawRectangle({ x: MARGIN, y: topo - altura, width: BARRA, height: altura, color: COR.dourado });

    let ty = topo - PAD_Y - 9;
    headingLinhas.forEach((linha) => {
      page.drawText(linha, { x: MARGIN + BARRA + PAD_X, y: ty, size: 10.5, font: fontDisplayBoldItalic, color: COR.douradoEscuro });
      ty -= LH;
    });
    ty -= gapInterno;
    textoLinhas.forEach((linha) => {
      if (linha) {
        page.drawText(linha, { x: MARGIN + BARRA + PAD_X, y: ty, size: 10, font: fontDisplayItalic, color: COR.textoSuave });
      }
      ty -= LH;
    });

    y = topo - altura - 14;
  }

  // ── Passo numerado: círculo de destaque + título ao lado ──
  const INDENT = 34; // diâmetro do círculo (22) + espaço (12)
  function desenharPassoNumerado(numero, heading) {
    const larguraHeading = CONTENT_WIDTH - INDENT;
    const headingLinhas = quebrarLinhas(heading, fontBold, 13, larguraHeading);
    const alturaBloco = Math.max(22, headingLinhas.length * 16);

    garantirEspaco(alturaBloco);
    const raio = 11;
    const cx = MARGIN + raio;
    const cy = y - alturaBloco / 2; // círculo centrado com a altura total do heading (1 ou várias linhas)
    page.drawCircle({ x: cx, y: cy, size: raio, color: COR.verde });
    const numTexto = String(numero);
    const numLargura = fontBold.widthOfTextAtSize(numTexto, 11);
    page.drawText(numTexto, { x: cx - numLargura / 2, y: cy - 4, size: 11, font: fontBold, color: COR.branco });

    let ty = y - 13 * 0.8; // baseline da 1ª linha, alinhada ao topo do bloco
    headingLinhas.forEach((linha) => {
      page.drawText(linha, { x: MARGIN + INDENT, y: ty, size: 13, font: fontBold, color: COR.texto });
      ty -= 16;
    });

    y -= alturaBloco + 6;
  }

  // ═══════════════ CONTEÚDO ═══════════════
  guia.passos.forEach((passo) => {
    const isNota = !!(passo.heading && /^Nota/i.test(passo.heading));
    const numeroMatch = !isNota && passo.heading && passo.heading.match(/^Passo\s+(\d+)/i);

    if (isNota) {
      desenharNota(passo);
      return;
    }

    const indentX = numeroMatch ? MARGIN + INDENT : MARGIN;
    const larguraIndentada = numeroMatch ? CONTENT_WIDTH - INDENT : CONTENT_WIDTH;

    if (numeroMatch) {
      desenharPassoNumerado(numeroMatch[1], passo.heading);
    } else if (passo.heading) {
      desenharLinhas(MARGIN, CONTENT_WIDTH, quebrarLinhas(passo.heading, fontBold, 13, CONTENT_WIDTH), fontBold, 13, 18);
      y -= 2;
    }

    if (passo.texto) {
      desenharLinhas(
        indentX,
        larguraIndentada,
        quebrarLinhas(passo.texto, fontRegular, 11, larguraIndentada),
        fontRegular,
        11,
        15,
        COR.textoSuave
      );
    }

    if (passo.copiar) {
      y -= 4;
      const conteudo = cortar(valores[passo.copiar], LIMITES[passo.copiar] || 20000) || '(não indicado)';
      desenharBlocoCopiar(MARGIN, CONTENT_WIDTH, conteudo);
    }

    y -= 12;
  });

  // ═══════════════ CABEÇALHO + RODAPÉ (em todas as páginas) ═══════════════
  const paginas = pdf.getPages();
  paginas.forEach((pagina, i) => {
    // Cabeçalho — faixa escura de topo a fundo, com wordmark, título do guia
    // e nome do assistente. Desenhado por cima do conteúdo (que já respeita
    // CONTENT_TOP, portanto não há sobreposição real).
    pagina.drawRectangle({ x: 0, y: PAGE_HEIGHT - HEADER_HEIGHT, width: PAGE_WIDTH, height: HEADER_HEIGHT, color: COR.escuro });

    let hy = PAGE_HEIGHT - HEAD_PAD_TOP - 9;
    desenharTexto(pagina, 'PROTEÍNA LÚDICA', MARGIN, hy, fontBold, 9.5, COR.dourado, 1.6);
    hy -= WORDMARK_H + GAP_WORDMARK_TITULO;

    tituloLinhas.forEach((linha) => {
      pagina.drawText(linha, { x: MARGIN, y: hy, size: TITULO_SIZE, font: fontDisplay, color: COR.branco });
      hy -= TITULO_LH;
    });
    hy -= GAP_TITULO_ASSISTENTE;

    assistenteLinhas.forEach((linha) => {
      pagina.drawText(linha, { x: MARGIN, y: hy, size: ASSISTENTE_SIZE, font: fontDisplayItalic, color: COR.verdeClaro });
      hy -= ASSISTENTE_LH;
    });

    // Rodapé — linha subtil, marca + domínio à esquerda, página à direita,
    // nota de proveniência por baixo.
    pagina.drawLine({
      start: { x: MARGIN, y: FOOTER_HEIGHT },
      end: { x: PAGE_WIDTH - MARGIN, y: FOOTER_HEIGHT },
      thickness: 0.75,
      color: COR.caixaCopiarLinha,
    });

    let fy = FOOTER_HEIGHT - FOOT_PAD_TOP - 8;
    pagina.drawText('Proteína Lúdica · proteinaludica.com', { x: MARGIN, y: fy, size: 8.5, font: fontRegular, color: COR.textoFraco });
    const pagLabel = (i + 1) + '/' + paginas.length;
    const pagLabelLargura = fontRegular.widthOfTextAtSize(pagLabel, 8.5);
    pagina.drawText(pagLabel, { x: PAGE_WIDTH - MARGIN - pagLabelLargura, y: fy, size: 8.5, font: fontRegular, color: COR.textoFraco });

    fy -= LINHA_MARCA_H + GAP_RODAPE;
    notaRodapeLinhas.forEach((linha) => {
      pagina.drawText(linha, { x: MARGIN, y: fy, size: NOTA_RODAPE_SIZE, font: fontRegular, color: COR.textoFraco });
      fy -= NOTA_RODAPE_LH;
    });
  });

  return pdf.save();
}

// Prova de pagamento. O guia de instalação é conteúdo pago (Kit completo e
// Pro): sem um token válido emitido pelo webhook/callback do provedor, este
// endpoint não gera nem envia nada. Só o header Authorization conta — o corpo
// do pedido vem do cliente e não é autoridade sobre o acesso.
function acessoConfirmado(req) {
  const bruto = (req.headers && (req.headers.authorization || req.headers.Authorization)) || '';
  const token = /^Bearer\s+(.+)$/i.test(bruto) ? bruto.replace(/^Bearer\s+/i, '').trim() : '';
  if (!token) return null;
  const payload = verificarJWT(token);
  if (!payload || payload.tier !== 'pro') return null;
  return payload;
}

// Kit sem pagamento: conta um pedido por IP e por dia na tabela de limites do
// assistir-campo. Devolve 'ok', 'excedido' ou 'indisponivel' (falha fechado:
// sem Supabase ou sem segredo do IP não se entrega nada).
async function kitDentroDoLimite(req) {
  const cfg = configSupabase();
  if (!cfg) return 'indisponivel';
  try {
    const janela = janelaHoje();
    const chave = 'kit:' + resumirIp(obterIp(req), janela);
    const contagem = await incrementarContagem(cfg, chave, '__pdf__', janela);
    if (typeof contagem !== 'number') return 'indisponivel';
    return contagem > LIMITE_KIT_POR_IP ? 'excedido' : 'ok';
  } catch (err) {
    console.error('Limite do Kit indisponível:', err && err.message);
    return 'indisponivel';
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Método não permitido.' });
  }

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch (_) {
    return res.status(400).json({ ok: false, error: 'Corpo do pedido inválido.' });
  }

  if (!acessoConfirmado(req)) {
    if (!(KIT_PAGAMENTO_ADIADO && body.patamar === 'kit')) {
      return res.status(401).json({ ok: false, erro: 'sessao_expirada', error: 'Acesso não confirmado.' });
    }
    const limite = await kitDentroDoLimite(req);
    if (limite === 'excedido') {
      return res.status(429).json({ ok: false, error: 'Limite diário de guias atingido.' });
    }
    if (limite !== 'ok') {
      return res.status(503).json({ ok: false, error: 'Serviço indisponível.' });
    }
  }

  try {

    const plataforma = cortar(body.plataforma, LIMITES.plataforma);
    const nome_assistente = cortar(body.nome_assistente, LIMITES.nome_assistente);
    const missao = cortar(body.missao, LIMITES.missao);
    const prompt_completo = cortar(body.prompt_completo, LIMITES.prompt_completo);
    const email = cortar(body.email, LIMITES.email);

    if (!nome_assistente || !prompt_completo) {
      return res.status(400).json({ ok: false, error: 'Indique pelo menos o nome do assistente e as instruções completas.' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ ok: false, error: 'O email não parece válido.' });
    }

    const pdfBytes = await gerarPdf({ plataforma, nome_assistente, missao, prompt_completo });
    const pdfBase64 = Buffer.from(pdfBytes).toString('base64');

    // ─── GERAR JWT PARA DOWNLOAD (30 dias, assinado por _lib/pro-comum) ───
    const jwtData = emitirJWTdocumento({
      email: email,
      plataforma: plataforma,
      nome_assistente: nome_assistente,
    });

    // ─── PERSISTIR DADOS (indexado por token_jti) — serve /api/download-pdf e /api/retoma-dados ───
    // Best-effort: não bloqueia a entrega por email do PDF. Se falhar, o download/retoma
    // ficam indisponíveis mas o utilizador já recebeu o guia em anexo.
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseKey) {
      console.error('SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY em falta.');
    } else {
      try {
        const insertResp = await fetch(`${supabaseUrl}/rest/v1/generated_pdfs`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`,
            'Prefer': 'return=minimal',
          },
          body: JSON.stringify({
            token_jti: jwtData.jti,
            email: email,
            plataforma: plataforma || '',
            nome_assistente: nome_assistente,
            missao: missao || null,
            prompt_completo: prompt_completo,
          }),
        });
        if (!insertResp.ok) {
          const detalhe = await insertResp.text();
          console.error('Erro Supabase (generated_pdfs):', insertResp.status, detalhe);
        }
      } catch (err) {
        console.error('Erro ao inserir em Supabase (generated_pdfs):', err);
      }
    }

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      console.error('RESEND_API_KEY em falta.');
      return res.status(500).json({ ok: false, error: 'Serviço de email não configurado.' });
    }

    const from = process.env.PDF_FROM || 'Proteína Lúdica <onboarding@resend.dev>';
    const nomeFicheiro = 'guia-instalacao-' + (plataforma || 'assistente').toLowerCase() + '.pdf';

    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: from,
        to: [email],
        subject: 'O guia de instalação do assistente digital IA · Proteína Lúdica',
        text: 'Obrigado pela confiança.\n\nEm anexo segue o guia de instalação do assistente digital IA, com os passos a seguir na ferramenta escolhida.\n\nO guia foi preparado para ser seguido do princípio ao fim, sem conhecimentos de informática. Basta abrir o PDF e avançar passo a passo.\n\nPara qualquer dúvida, basta responder a esta mensagem ou escrever para info@proteinaludica.com.\n\nProteína Lúdica, Lda.',
        attachments: [
          {
            filename: nomeFicheiro,
            content: pdfBase64,
          },
        ],
      }),
    });

    if (!resp.ok) {
      const detalhe = await resp.text();
      console.error('Erro Resend:', resp.status, detalhe);
      return res.status(502).json({ ok: false, error: 'Não foi possível enviar o guia agora.' });
    }

    return res.status(200).json({
      ok: true,
      message: 'PDF gerado e enviado com sucesso.',
      downloadUrl: `/api/download-pdf?token=${jwtData.token}`,
      retomaUrl: `https://criar.proteinaludica.com/retomar?token=${jwtData.token}`,
    });
  } catch (err) {
    console.error('Erro no handler de geração do PDF:', err);
    return res.status(500).json({ ok: false, error: 'Ocorreu um erro inesperado.' });
  }
};

module.exports.gerarPdf = gerarPdf;
module.exports.temExemplos = temExemplos;
module.exports.guiaComExemplos = guiaComExemplos;
module.exports.escolherGuia = escolherGuia;
