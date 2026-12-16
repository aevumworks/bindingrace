import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('./bind-cli.mjs', import.meta.url));
const fixture = fileURLToPath(new URL('./examples/trace.json', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

test('CLI help needs no input', () => {
  const { status, stdout, stderr } = run('--help');
  assert.equal(status, 0);
  assert.match(stdout, /Usage: node bind-cli/);
  assert.equal(stderr, '');
});

test('CLI accepts the documented example and emits JSON in document order', () => {
  const { status, stdout, stderr } = run(fixture);
  assert.equal(status, 0);
  assert.equal(stderr, '');
  assert.deepEqual(JSON.parse(stdout), [{ key: 'left', id: 'B' }, { key: 'right', id: 'A' }]);
});

test('CLI handles missing and stale selections, UTF-8 BOM, and Unicode path', t => {
  const dir = mkdtempSync(join(tmpdir(), 'bindingrace-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = JSON.parse(readFileSync(fixture, 'utf8'));
  input.selections.pop();
  input.selections[0].id = 'removed';
  const path = join(dir, '用户 trace.json');
  writeFileSync(path, '\uFEFF' + JSON.stringify(input), 'utf8');
  const { status, stdout, stderr } = run(path);
  assert.equal(status, 0);
  assert.equal(stderr, '');
  assert.deepEqual(JSON.parse(stdout), [{ key: 'left', id: null }, { key: 'right', id: null }]);
});

test('CLI rejects malformed trace shape rather than emitting an empty mapping', t => {
  const dir = mkdtempSync(join(tmpdir(), 'bindingrace-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'bad.json');
  writeFileSync(path, '{"occurrences":[],"catalog":42}', 'utf8');
  const { status, stdout, stderr } = run(path);
  assert.equal(status, 1);
  assert.equal(stdout, '');
  assert.match(stderr, /expected catalog array/);
});
