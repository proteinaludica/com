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
    assert.deepStrictEqual(GUIAS.find((g) => g.titulo === guia.titulo), guia);
  }
});
