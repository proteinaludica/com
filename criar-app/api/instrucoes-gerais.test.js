// Instruções gerais: as cinco perguntas têm exemplo em todas as áreas, e os
// exemplos cabem nos 1500 caracteres do ChatGPT gratuito.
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

test('cada área tem exemplo para as cinco perguntas, dentro do limite', () => {
  assert.strictEqual(NUMS.length, 5);
  for (const area of ['casa', 'saude', 'escritorio', 'comercio', 'outro']) {
    const textos = NUMS.map((n) => janela.PL_EXEMPLOS.obter(area, n, true));
    textos.forEach((t, i) => {
      assert.ok(t, area + ' ' + NUMS[i]);
      assert.ok(t.split(/\s+/).length <= 40, area + ' ' + NUMS[i]);
    });
    assert.ok(textos.join('\n\n').length < 1400, area);
  }
});

test('os exemplos do assistente continuam iguais', () => {
  assert.match(janela.PL_EXEMPLOS.obter('escritorio', 1), /Assistente de Prazos/);
  assert.strictEqual(janela.PL_EXEMPLOS.obter('escritorio', 1, true), null);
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
