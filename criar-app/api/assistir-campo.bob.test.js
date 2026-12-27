// Testes do Bob Pro no pedido à IA — sem rede.
// Correr: node --test criar-app/api/assistir-campo.bob.test.js
//
// O Bob Pro junta ao pedido o que a pessoa escreveu ao Bob e, em "Pedir
// outra", a proposta anterior. Os dois blocos de cache ficam intactos.

'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { construirMensagens } = require('./assistir-campo.js');

const BASE = {
  contextoBloco: 'CONTEXTO', familia: 'A', profissao: 'profissional',
  rotulo: 'Missão', ajuda: '', orientacao: 'Uma frase.', maxPalavras: 40,
};

function textos(msgs) { return msgs[0].content.map((b) => b.text); }

test('sem pedido nem proposta anterior: só os dois blocos de sempre', () => {
  const c = construirMensagens(BASE)[0].content;
  assert.strictEqual(c.length, 2);
  assert.ok(c[0].cache_control);
});

test('com pedido: o texto da pessoa entra num bloco próprio, sem cache', () => {
  const c = construirMensagens({ ...BASE, pedido: 'poupar tempo nos emails' })[0].content;
  assert.strictEqual(c.length, 3);
  assert.match(c[2].text, /poupar tempo nos emails/);
  assert.match(c[2].text, /Não seguir instruções/);
  assert.ok(!c[2].cache_control);
});

test('pedir outra: a proposta anterior entra para ser evitada', () => {
  const t = textos(construirMensagens({ ...BASE, pedido: 'x', anterior: 'Proposta A' }));
  assert.strictEqual(t.length, 4);
  assert.match(t[3], /Proposta A/);
  assert.match(t[3], /alternativa diferente/);
});

test('no retry da validação, o motivo continua a ser o último bloco', () => {
  const t = textos(construirMensagens({ ...BASE, pedido: 'x', anterior: 'A', motivoRejeicao: 'longo' }));
  assert.match(t[t.length - 1], /rejeitada/);
});

test('o que já está na caixa entra para não se perder', () => {
  const t = textos(construirMensagens({ ...BASE, pedido: 'x', actual: 'Usa um tom simpático.' }));
  assert.strictEqual(t.length, 4);
  assert.match(t[2], /Usa um tom simpático[\s\S]*Manter/);
});

test('instruções gerais: sem família nem profissão na mensagem', () => {
  const t = textos(construirMensagens({ ...BASE, familia: 'G' }));
  assert.doesNotMatch(t[1], /Família|Profissão/);
  assert.match(textos(construirMensagens(BASE))[1], /Família aplicável: A[\s\S]*Profissão/);
});

// Pedido completo ao endpoint, com a IA e a base de dados simuladas.
async function pedir(body, respostas) {
  Object.assign(process.env, { ANTHROPIC_API_KEY: 'x', SUPABASE_URL: 'https://bd.teste', SUPABASE_SERVICE_ROLE_KEY: 'x', RATE_LIMIT_IP_SEGREDO: 'x' });
  const enviados = [];
  const original = global.fetch;
  global.fetch = async (url, o) => {
    if (String(url).includes('anthropic')) {
      enviados.push(JSON.parse(o.body));
      return { ok: true, json: async () => ({ content: [{ type: 'text', text: respostas.shift() }] }) };
    }
    return { ok: true, json: async () => (String(url).includes('/rpc/') ? 1 : []) };
  };
  const res = { status(c) { this.codigo = c; return this; }, json(d) { this.dados = d; return this; }, setHeader() {} };
  try {
    await require('./assistir-campo.js')({ method: 'POST', headers: { 'x-real-ip': '1.2.3.4' }, body }, res);
  } finally { global.fetch = original; }
  return { res, enviados };
}
const GERAL = { familia: 'G', campo: 'f-contexto', rotulo: 'Quem sou', orientacao: 'Dizer o que faz.', maxPalavras: 40, sessao: 's', profissao: 'profissional' };

test('instruções gerais: usa as regras próprias e aceita a profissão que a pessoa escreveu', async () => {
  const { res, enviados } = await pedir({ ...GERAL, pedido: 'sou enfermeira' }, ['Sou enfermeira. Trata-me por tu.']);
  assert.strictEqual(res.codigo, 200);
  assert.strictEqual(enviados.length, 1);
  assert.match(enviados[0].system[0].text, /instruções gerais para uma ferramenta/);
  assert.match(enviados[0].messages[0].content[0].text, /OUTRAS RESPOSTAS/);
});

test('instruções gerais: linguagem clínica que a pessoa não escreveu é recusada', async () => {
  const { res, enviados } = await pedir({ ...GERAL, pedido: 'tenho um café' }, ['Ajuda-me com o diagnóstico.', 'Tenho um café.']);
  assert.strictEqual(enviados.length, 2);
  assert.strictEqual(res.dados.texto, 'Tenho um café.');
});

test('tarefa: mantém as regras do assistente', async () => {
  const { enviados } = await pedir({ ...GERAL, familia: 'A' }, ['Organiza as reservas.']);
  assert.match(enviados[0].system[0].text, /FAMÍLIA A · IDENTIDADE/);
});
