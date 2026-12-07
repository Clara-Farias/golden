const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { carregar } = require('./helpers/carregar');

const GC = carregar('formularios.js');
const campo = (validity, extra = {}) => Object.assign({
  validity: Object.assign({ valid: false }, validity),
  type: 'text',
  tagName: 'INPUT',
  getAttribute(n) { return (extra.attrs || {})[n] ?? null; },
}, extra);

test('mensagem do campo começa pelo que fazer', () => {
  assert.strictEqual(GC.mensagemDoCampo(campo({ valueMissing: true })), 'Preencha este campo.');
  assert.strictEqual(GC.mensagemDoCampo(campo({ valueMissing: true }, { tagName: 'SELECT', type: 'select-one' })), 'Escolha uma opção.');
  assert.strictEqual(GC.mensagemDoCampo(campo({ valueMissing: true }, { type: 'radio' })), 'Escolha uma das opções.');
  assert.strictEqual(GC.mensagemDoCampo(campo({ typeMismatch: true }, { type: 'email' })), 'Digite um e-mail como nome@exemplo.com.');
  assert.strictEqual(GC.mensagemDoCampo(campo({ tooShort: true }, { attrs: { minlength: '8' } })), 'Use pelo menos 8 caracteres.');
  assert.strictEqual(GC.mensagemDoCampo(campo({ rangeUnderflow: true }, { type: 'date', attrs: { min: '2026-11-05' } })), 'Escolha uma data a partir de 05/11/2026.');
  assert.strictEqual(GC.mensagemDoCampo(campo({ rangeOverflow: true }, { type: 'number', attrs: { max: '90' } })), 'Use um valor até 90.');
});

test('mensagem própria e a do setCustomValidity têm vez', () => {
  assert.strictEqual(GC.mensagemDoCampo(campo({ valueMissing: true }, { attrs: { 'data-erro': 'Digite o protocolo.' } })), 'Digite o protocolo.');
  assert.strictEqual(GC.mensagemDoCampo(campo({ customError: true }, { validationMessage: 'Essa questão já está na sala.' })), 'Essa questão já está na sala.');
  assert.strictEqual(GC.mensagemDoCampo(campo({ valid: true })), '');
});

test('nenhum botão de enviar nasce desabilitado', () => {
  const pasta = path.join(__dirname, '..', 'js');
  const arquivos = fs.readdirSync(pasta, { recursive: true }).filter((f) => String(f).endsWith('.js'));
  const achados = [];
  for (const f of arquivos) {
    const texto = fs.readFileSync(path.join(pasta, f), 'utf8');
    // type="submit" com disabled no mesmo botão (o carregamento, que liga e desliga no envio, não conta)
    if (/<button[^>]*type="submit"[^>]*\$\{[^}]*' disabled'[^}]*\}/.test(texto)) achados.push(String(f));
  }
  assert.deepStrictEqual(achados, []);
});

test('as páginas com formulário carregam a validação na linha', () => {
  for (const pagina of ['index.html', 'cidadao.html', 'servidor.html']) {
    const html = fs.readFileSync(path.join(__dirname, '..', pagina), 'utf8');
    assert.ok(html.includes('js/formularios.js'), `${pagina} sem js/formularios.js`);
    assert.ok(html.includes('css/formularios.css'), `${pagina} sem css/formularios.css`);
  }
});
