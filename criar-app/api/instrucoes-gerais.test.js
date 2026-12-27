// Os dois caminhos do guia: instruções gerais e assistente para uma tarefa.
// Correr: node --test criar-app/api/instrucoes-gerais.test.js
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const janela = {};
new Function('window', ler('perguntas.js'))(janela);
const P = janela.PL_PERGUNTAS;
const html = ler('index.html');
const TODAS = P.geral.concat(P.tarefa);
const opcoesDe = (p) => p.grupos.flatMap((g) => g[2]);

test('cada caminho tem cinco essenciais e várias opcionais, sem caixas repetidas', () => {
  assert.strictEqual(P.essenciais, 5);
  assert.ok(P.geral.length > 5 && P.tarefa.length > 5);
  assert.strictEqual(new Set(TODAS.map((p) => p.campo)).size, TODAS.length);
  TODAS.forEach((p) => assert.ok(p.titulo && p.cab && p.dica && p.bob, p.campo));
});

test('os passos finais dizem onde colar e não limitam o texto às conversas novas', () => {
  assert.doesNotMatch(html, /conversas novas/);
  const passos = html.match(/const ONDE_COLAR_GERAL = \{([\s\S]*?)\n  \};/)[1];
  assert.match(passos, /gpt: .*escolha ChatGPT.*guarde/);
  assert.match(passos, /gemini: .*Instruções para o Gemini.*plano pago/);
});

// As opções juntam e retiram frases por procura no texto da caixa.
test('nenhuma frase das opções está contida noutra da mesma caixa', () => {
  for (const p of TODAS) {
    const frases = opcoesDe(p).map((o) => o[1]);
    frases.forEach((a, i) => frases.forEach((b, j) => assert.ok(i === j || !b.includes(a), a)));
  }
});

test('com todas as opções das cinco essenciais, o texto geral cabe no ChatGPT gratuito', () => {
  const texto = P.geral.slice(0, 5).map((p) => p.cab + ':\n' + opcoesDe(p).map((o) => o[1]).join(' ')).join('\n\n');
  assert.ok(texto.length <= 1500, String(texto.length));
});

test('"Não sei" responde às essenciais gerais, menos à primeira', () => {
  assert.deepStrictEqual(P.geral.slice(0, 5).map((p) => opcoesDe(p).some((o) => o[2])), [false, true, true, true, true]);
});

test('cada opção muda a resposta de exemplo da sua pergunta', () => {
  for (const p of TODAS.filter((x) => x.pedido)) {
    const ver = (tem) => JSON.stringify(p.resposta(tem));
    const nada = ver(() => false);
    p.grupos.forEach((g, a) => g[2].forEach((o, b) => {
      assert.notStrictEqual(ver((x, y) => x === a && y === b), nada, p.campo + ': ' + o[0]);
    }));
  }
});

test('um rascunho antigo passa para as perguntas novas sem perder texto', () => {
  const nomes = ['nome', 'missao', 'publico', 'contexto', 'tom', 'linguagem', 'estilo', 'onboarding', 'tarefas',
    'fontes', 'emerg', 'redline', 'continuidade', 'dados', 'fecho', 'exemplos'];
  const campos = Object.fromEntries(nomes.map((n) => ['f-' + n, 'texto de ' + n]));
  const novo = P.converterRascunho({ v: 1, modo: 'tarefa', campos });
  assert.strictEqual(novo.v, 2);
  const tudo = Object.values(novo.campos).join('\n');
  nomes.forEach((n) => assert.ok(tudo.includes('texto de ' + n), n));
  Object.keys(novo.campos).forEach((c) => assert.ok(P.tarefa.some((p) => p.campo === c), c));
  const geral = P.converterRascunho({ v: 1, modo: 'geral', campos: { 'f-contexto': 'Tenho um café.' } });
  assert.strictEqual(geral.campos['f-contexto'], 'Tenho um café.');
});

test('o Bob Pro ajuda em todas as perguntas, menos na do exemplo', () => {
  assert.deepStrictEqual(TODAS.filter((p) => !p.ia).map((p) => p.campo), ['f-exemplos']);
  P.geral.forEach((p) => assert.strictEqual(p.ia[0], 'G', p.campo));
  P.tarefa.filter((p) => p.ia).forEach((p) => assert.match(p.ia[0], /^[ABCD]$/, p.campo));
});

// O Bob mantém o que já está na caixa: as frases das opções têm de passar no
// validador e caber no tecto de palavras, uma opção por grupo de escolha única.
test('as frases das opções gerais passam na validação do Bob Pro', () => {
  const { validar } = require('./validador-campo.js');
  for (const p of P.geral) {
    for (const o of opcoesDe(p)) {
      const r = validar(o[1], { maxPalavras: p.ia[1], profissao: 'profissional', gerais: true });
      assert.ok(r.valido, p.campo + ': ' + o[1] + ' ' + JSON.stringify(r.erros));
    }
    const maximo = p.grupos.flatMap((g) => (g[1] ? g[2].map((o) => o[1])
      : [g[2].map((o) => o[1]).sort((a, b) => b.split(' ').length - a.split(' ').length)[0]])).join(' ');
    const palavras = validar(maximo, { maxPalavras: 999, gerais: true }).palavras;
    assert.ok(palavras <= p.ia[1], p.campo + ': ' + palavras + ' > ' + p.ia[1]);
  }
});
