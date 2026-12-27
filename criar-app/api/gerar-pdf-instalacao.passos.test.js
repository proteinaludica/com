// Os GPT personalizados (11 Dez 2026) e os Gems das contas pessoais (17 Dez
// 2026) acabaram. Este teste impede que os passos antigos voltem ao guia.
// Correr: node --test criar-app/api/gerar-pdf-instalacao.passos.test.js
'use strict';

process.env.JWT_SECRET = 'segredo-de-teste-32-caracteres!!';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { escolherGuia } = require('./gerar-pdf-instalacao.js');
const { GUIAS } = require('../../api/_lib/guias-instalacao.js');

const ANTIGOS = /Explorar GPTs|Novo Gem|alguns Gems/;
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('nenhum guia manda para menus que já não existem', () => {
  assert.doesNotMatch(JSON.stringify(escolherGuia('gpt')), ANTIGOS);
  assert.doesNotMatch(JSON.stringify(escolherGuia('gemini')), ANTIGOS);
  assert.doesNotMatch(JSON.stringify(GUIAS), ANTIGOS);
  assert.doesNotMatch(html.match(/const ONDE_COLAR = \{[\s\S]*?\n  \};/)[0], ANTIGOS);
});

test('o guia e o kit dizem o mesmo no ChatGPT e no Gemini', () => {
  for (const chave of ['gpt', 'gemini']) {
    const guia = escolherGuia(chave);
    // A nota final do guia é própria: fala das instruções gerais.
    const passos = (g) => g.passos.filter((p) => !/^Nota/.test(p.heading));
    assert.deepStrictEqual(passos(GUIAS.find((g) => g.titulo === guia.titulo)), passos(guia));
  }
});

// ─── Os dois guias: instruções gerais e assistente para uma tarefa ───
const gerar = require('./gerar-pdf-instalacao.js');

test('o guia geral usa os mesmos menus do ecrã final', () => {
  const ecra = new Function(html.match(/const ONDE_COLAR_GERAL = \{[\s\S]*?\n  \};/)[0] + 'return ONDE_COLAR_GERAL;')();
  const menus = { gpt: ['Definições', 'Personalização', 'escolha ChatGPT'], claude: ['iniciais', 'Definições', 'Instruções'], gemini: ['Definições e ajuda', 'Inteligência pessoal', 'Instruções para o Gemini', 'Adicionar'], copilot: ['três pontos', 'personalização', 'instruções personalizadas'] };
  for (const chave of Object.keys(ecra)) {
    const guia = JSON.stringify(gerar.guiaGeral(chave, ''));
    for (const m of menus[chave]) {
      assert.ok(ecra[chave].join(' ').includes(m), chave + ' ecrã: ' + m);
      assert.ok(guia.includes(m), chave + ' PDF: ' + m);
    }
    assert.doesNotMatch(guia, /Novo projeto|Create Project|Competências|New agent/);
  }
});

test('o guia geral avisa quando o texto não cabe no ChatGPT gratuito', () => {
  assert.doesNotMatch(JSON.stringify(gerar.guiaGeral('gpt', 'a')), /1500/);
  assert.match(JSON.stringify(gerar.guiaGeral('gpt', 'a'.repeat(1501))), /1501 caracteres/);
  assert.doesNotMatch(JSON.stringify(gerar.guiaGeral('claude', 'a'.repeat(1501))), /1500/);
});

test('um emoji no texto não impede nenhum dos dois PDF', async () => {
  for (const tipo of ['geral', 'tarefa']) {
    const b = await gerar.gerarPdf({ tipo, plataforma: 'gpt', nome_assistente: 'Reservas 🏠', missao: 'x', prompt_completo: 'Tom:\nSimpático 😀 → sempre.' });
    assert.ok(b.length > 1000);
  }
});

async function pedir(tipo) {
  Object.assign(process.env, { SUPABASE_URL: 'https://bd.teste', SUPABASE_SERVICE_ROLE_KEY: 'x', RATE_LIMIT_IP_SEGREDO: 'x', RESEND_API_KEY: 'x' });
  const pedidos = [];
  const original = global.fetch;
  global.fetch = async (url, o) => {
    pedidos.push({ url: String(url), body: JSON.parse(o.body) });
    return { ok: true, json: async () => 1, text: async () => '' };
  };
  const res = { status(c) { this.codigo = c; return this; }, json(d) { this.dados = d; return this; }, setHeader() {} };
  try {
    await gerar({ method: 'POST', headers: { 'x-real-ip': '1.2.3.4' }, body: { tipo, patamar: 'kit', plataforma: 'claude', nome_assistente: tipo === 'geral' ? '' : 'Reservas', prompt_completo: 'Tom:\nSimpático.', email: 'a@b.pt' } }, res);
  } finally { global.fetch = original; }
  return { res, pedidos };
}

test('instruções gerais: o PDF segue por email e na resposta, sem ficar guardado', async () => {
  const { res, pedidos } = await pedir('geral');
  assert.strictEqual(res.codigo, 200);
  assert.ok(!pedidos.some((p) => p.url.includes('generated_pdfs')));
  assert.strictEqual(Buffer.from(res.dados.pdf, 'base64').subarray(0, 4).toString(), '%PDF');
  assert.strictEqual(res.dados.retomaUrl, undefined);
  const email = pedidos.find((p) => p.url.includes('resend')).body;
  assert.match(email.subject, /instruções gerais/);
  assert.strictEqual(email.attachments[0].filename, 'guia-instrucoes-gerais-claude.pdf');
});

test('assistente para uma tarefa: mantém o registo, a descarga e a retoma', async () => {
  const { res, pedidos } = await pedir('tarefa');
  assert.strictEqual(res.codigo, 200);
  assert.ok(pedidos.some((p) => p.url.includes('generated_pdfs')));
  assert.ok(res.dados.downloadUrl && res.dados.retomaUrl);
  assert.strictEqual(pedidos.find((p) => p.url.includes('resend')).body.attachments[0].filename, 'guia-instalacao-claude.pdf');
});
