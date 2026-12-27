// Instruções gerais: cada opção muda o exemplo à vista, e o texto cabe nos
// 1500 caracteres do ChatGPT gratuito.
// Correr: node --test criar-app/api/instrucoes-gerais.test.js
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const janela = {};
new Function('window', ler('exemplos.js'))(janela);
const html = ler('index.html');
const NUMS = JSON.parse(html.match(/const NUMS_GERAIS = (\[[^\]]+\])/)[1]);

test('o guia tem cinco perguntas e os exemplos do assistente continuam iguais', () => {
  assert.strictEqual(NUMS.length, 5);
  assert.match(janela.PL_EXEMPLOS.obter('escritorio', 1), /Assistente de Prazos/);
});

test('os passos finais dizem onde colar e não limitam o texto às conversas novas', () => {
  assert.doesNotMatch(html, /conversas novas/);
  const passos = html.match(/const ONDE_COLAR_GERAL = \{([\s\S]*?)\n  \};/)[1];
  assert.match(passos, /gpt: .*escolha ChatGPT.*guarde/);
  assert.match(passos, /gemini: .*Instruções para o Gemini.*plano pago/);
});

// As opções juntam e retiram frases por procura no texto da caixa.
const fonte = html.match(/const GERAIS = (\{[\s\S]*?\n  \});/)[1];
const GERAIS = new Function('return ' + fonte)();
const frasesDe = (n, filtro) => GERAIS[n].grupos.flatMap((g) => g.opcoes).filter(filtro || (() => true)).map((o) => o.frase);

test('nenhuma frase das opções está contida noutra da mesma caixa', () => {
  for (const n of NUMS) {
    const frases = frasesDe(n);
    frases.forEach((a, i) => frases.forEach((b, j) => assert.ok(i === j || !b.includes(a), a)));
  }
});

test('com todas as opções escolhidas, o texto cabe no ChatGPT gratuito', () => {
  const texto = NUMS.map((n) => GERAIS[n].cab + ':\n' + frasesDe(n).join(' ')).join('\n\n');
  assert.ok(texto.length <= 1500, String(texto.length));
});

test('"Não sei" responde a todas as perguntas menos a primeira', () => {
  assert.deepStrictEqual(NUMS.map((n) => frasesDe(n, (o) => o.r).length > 0), [false, true, true, true, true]);
});

test('cada opção muda a resposta de exemplo da sua pergunta', () => {
  const EFEITOS = new Function('return ' + html.match(/const EFEITOS = (\{[\s\S]*?\n  \});/)[1])();
  for (const n of NUMS) {
    assert.ok(EFEITOS[n].pedido);
    const ver = (tem) => JSON.stringify(EFEITOS[n].resposta(tem));
    const nada = ver(() => false);
    GERAIS[n].grupos.forEach((g, a) => g.opcoes.forEach((o, b) => {
      assert.notStrictEqual(ver((x, y) => x === a && y === b), nada, o.nome);
    }));
  }
});
