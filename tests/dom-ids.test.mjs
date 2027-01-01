import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(rootDir, 'src', 'app.js'), 'utf8');
const modelJs = fs.readFileSync(path.join(rootDir, 'src', 'model.js'), 'utf8');
const storageJs = fs.readFileSync(path.join(rootDir, 'src', 'storage.js'), 'utf8');
const i18nJs = fs.readFileSync(path.join(rootDir, 'src', 'i18n.js'), 'utf8');
const css = fs.readFileSync(path.join(rootDir, 'styles.css'), 'utf8');
const readme = fs.readFileSync(path.join(rootDir, 'README.md'), 'utf8');

test('every static #id queried in src/app.js exists in index.html', () => {
  const matches = [...appJs.matchAll(/\$\('#([a-zA-Z0-9_-]+)'\)/g)].map((m) => m[1]);
  const uniqueIds = [...new Set(matches)];
  assert.ok(uniqueIds.length > 50, 'Expected to find UI element IDs in src/app.js');

  const missing = uniqueIds.filter((id) => !new RegExp(`id="${id}"`).test(html));
  assert.deepEqual(missing, [], `Missing IDs in index.html: ${missing.join(', ')}`);
});

test('no innerHTML usage in application scripts', () => {
  for (const [name, content] of [
    ['src/app.js', appJs],
    ['src/model.js', modelJs],
    ['src/storage.js', storageJs],
    ['src/i18n.js', i18nJs]
  ]) {
    assert.equal(content.includes('innerHTML'), false, `${name} should not use innerHTML`);
  }
});

test('no personal data or ChatGPT/university references in application source files', () => {
  const combined = [html, appJs, modelJs, storageJs, i18nJs, css].join('\n').toLowerCase();
  for (const forbidden of [
    'mira',
    'güneş',
    'chatgpt',
    'openai',
    'agu.edu.tr',
    'anadolu.edu.tr',
    'november-focus',
    'comp1001',
    'math101',
    'phys101'
  ]) {
    assert.equal(combined.includes(forbidden), false, `Found forbidden string in app source: ${forbidden}`);
  }
});

test('README contains public GitHub Pages URL and no ChatGPT links', () => {
  assert.equal(readme.includes('https://miragunesorhan.github.io/yorunge/'), true);
  assert.equal(readme.toLowerCase().includes('chatgpt'), false);
});
