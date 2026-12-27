import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const files = readdirSync(join(root, 'js'), { recursive: true }).filter(f => f.endsWith('.js')).map(f => join('js', f));
const read = f => readFileSync(join(root, f), 'utf8');

test('each part of the game uses only the parts it may', () => {
  const allowed = { sim: ['sim'], view: ['sim', 'view', 'vendor'], ui: ['sim', 'view', 'ui', 'vendor'], app: ['sim', 'view', 'ui', 'app', 'vendor'] };
  for (const f of files) {
    const part = f.split(sep)[1];
    for (const [, from] of read(f).matchAll(/from '([^']+)'/g)) {
      const to = relative(root, join(root, dirname(f), from));
      assert.ok(existsSync(join(root, to)), `${f} imports ${from}, which does not exist`);
      if (!allowed[part]) continue;
      const top = to.split(sep)[0] === 'vendor' ? 'vendor' : to.split(sep)[1];
      assert.ok(allowed[part].includes(top), `${f} should not use ${to}`);
    }
  }
});

test('the rules never touch the browser', () => {
  for (const f of files.filter(f => f.startsWith(join('js', 'sim')))) assert.doesNotMatch(read(f), /\b(document|window|localStorage|navigator)\./, f);
});

test('nothing is loaded from other servers', () => {
  for (const f of [...files, 'index.html', join('css', 'style.css')]) assert.doesNotMatch(read(f), /https?:\/\//, f);
});
