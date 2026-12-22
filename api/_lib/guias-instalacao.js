// Guias de instalação — como instalar um assistente digital IA numa plataforma.
//
// NÃO é um endpoint. É `require`-d por _lib/retiroassist.js para construir o
// PDF do kit.
//
// ⚠️ ORIGEM DO TEXTO — não reescrever à toa.
// Isto é uma cópia FIEL, palavra por palavra, das constantes GUIAS e
// GUIA_FALLBACK de criar-app/api/gerar-pdf-instalacao.js, que já está em
// produção a entregar o "Kit completo" (19€) do wizard. Nada aqui é texto
// novo: é o mesmo guia, para o mesmo preço, do mesmo produto.
//
// Está duplicado, e isso é uma dívida assumida: o wizard e o site principal
// são projectos Vercel diferentes, e apontar o wizard para este ficheiro
// significava mexer num caminho de entrega que já está a funcionar — outra
// frente, outra PR. Quando se fizer, apaga-se a cópia de lá e passa a haver
// uma fonte só. Até lá: se o guia mudar num lado, tem de mudar no outro.
//
// Os campos `copiar` são preenchidos por quem constrói o PDF:
//   nome_assistente · missao · prompt_completo

'use strict';

const GUIAS = [
  {
    titulo: 'Guia de instalação — Claude Projects',
    passos: [
      {
        heading: 'Passo 1 — Aceder',
        texto: 'Em claude.ai, na barra lateral esquerda, clicar em "Projects". Depois em "Create Project".',
      },
      {
        heading: 'Passo 2 — Campo "Nome do Projeto"',
        texto: 'Copiar e colar:',
        copiar: 'nome_assistente',
      },
      {
        heading: 'Passo 3 — Campo "Descrição" (opcional, logo abaixo do nome)',
        texto: 'Copiar e colar:',
        copiar: 'missao',
      },
      {
        heading: 'Passo 4 — Campo "Instruções" (botão "+" junto a "Instruções")',
        texto: 'Copiar e colar o texto completo abaixo:',
        copiar: 'prompt_completo',
      },
      {
        heading: 'Nota — personalização de conta (opcional)',
        texto: 'Se quiser que parte destas instruções (por exemplo, o tom de voz) se aplique também fora deste Projeto, pode colar essa parte em Definições > Perfil > Instruções de conta. Não é obrigatório.',
      },
    ],
  },
  {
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
  {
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
];

// Para qualquer outra plataforma (Copilot, Perplexity, Mistral, Outro).
const GUIA_FALLBACK = {
  titulo: 'Guia de instalação',
  passos: [
    {
      heading: null,
      texto: 'Copie o texto abaixo e cole na área de instruções/prompt do sistema da sua plataforma:',
      copiar: 'prompt_completo',
    },
  ],
};

module.exports = { GUIAS, GUIA_FALLBACK };
