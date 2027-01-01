import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const I18n = require('../src/i18n.js');

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(rootDir, 'src', 'app.js'), 'utf8');

function extractPlaceholders(str) {
  return [...String(str).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

test('TR and EN dictionaries have identical keys and matching {param} placeholders', () => {
  const trKeys = Object.keys(I18n.MESSAGES.tr).sort();
  const enKeys = Object.keys(I18n.MESSAGES.en).sort();
  assert.deepEqual(enKeys, trKeys, 'TR and EN key sets must match exactly');

  for (const key of trKeys) {
    const trPh = extractPlaceholders(I18n.MESSAGES.tr[key]);
    const enPh = extractPlaceholders(I18n.MESSAGES.en[key]);
    assert.deepEqual(enPh, trPh, `Placeholder mismatch for key "${key}"`);
  }
});

test('every data-i18n* key in index.html exists in src/i18n.js', () => {
  const matches = [...html.matchAll(/data-i18n(?:-[a-z]+)?="([a-zA-Z0-9_]+)"/g)].map((m) => m[1]);
  const unique = [...new Set(matches)];
  assert.ok(unique.length > 50, 'Expected static i18n keys in index.html');
  const missing = unique.filter((k) => !Object.hasOwn(I18n.MESSAGES.tr, k));
  assert.deepEqual(missing, [], `Missing i18n keys referenced in index.html: ${missing.join(', ')}`);
});

test('every t(...) key in src/app.js exists in src/i18n.js', () => {
  const matches = [...appJs.matchAll(/\bt\('([a-zA-Z0-9_]+)'/g)].map((m) => m[1]);
  const unique = [...new Set(matches)];
  assert.ok(unique.length > 50, 'Expected dynamic i18n keys in src/app.js');
  const missing = unique.filter((k) => !Object.hasOwn(I18n.MESSAGES.tr, k));
  assert.deepEqual(missing, [], `Missing i18n keys referenced in src/app.js: ${missing.join(', ')}`);
});

test('formatDuration formats compact and full durations in TR and EN', () => {
  assert.equal(I18n.formatDuration(95, true, 'tr'), '1 sa 35 dk');
  assert.equal(I18n.formatDuration(95, false, 'tr'), '1 saat 35 dk');
  assert.equal(I18n.formatDuration(95, true, 'en'), '1h 35m');
  assert.equal(I18n.formatDuration(95, false, 'en'), '1 hr 35 min');
});
