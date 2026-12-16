import test from 'node:test';
import assert from 'node:assert/strict';
import { bind } from './bindings.mjs';

const methods = ['label_first', 'catalog_fifo', 'selection_fifo', 'explicit'];
const label = 'Field notes';

function example() {
  return {
    occurrences: [{ key: 'intro', label }, { key: 'end', label }],
    catalog: [{ id: 'A', label }, { id: 'B', label }],
    selections: [{ key: 'end', id: 'A' }, { key: 'intro', id: 'B' }],
  };
}

const expected = (first, second) => [
  { key: 'intro', id: first },
  { key: 'end', id: second },
];

test('control: all methods agree on unique labels despite reversed catalog', () => {
  const input = example();
  input.occurrences[0].label = input.catalog[1].label = 'Trail map';
  input.selections.reverse();
  for (const method of methods) {
    assert.deepEqual(bind(input, method), expected('B', 'A'), method);
  }
});

test('same-title references: insertion order can disagree with both queue orders', () => {
  assert.deepEqual(bind(example(), 'label_first'), expected('A', 'A'));
  assert.deepEqual(bind(example(), 'catalog_fifo'), expected('A', 'B'));
  assert.deepEqual(bind(example(), 'selection_fifo'), expected('A', 'B'));
  assert.deepEqual(bind(example(), 'explicit'), expected('B', 'A'));
});

test('changing selection order and catalog order independently separates the baselines', () => {
  const input = example();
  input.selections.reverse();
  assert.deepEqual(bind(input, 'selection_fifo'), expected('B', 'A'));
  assert.deepEqual(bind(input, 'catalog_fifo'), expected('A', 'B'));
  input.catalog.reverse();
  assert.deepEqual(bind(input, 'catalog_fifo'), expected('B', 'A'));
  assert.deepEqual(bind(input, 'label_first'), expected('B', 'B'));
});

test('explicit: stable identity, text-order output across 216 independent reorderings', () => {
  const placements = [
    { key: 'left', id: 'C' }, { key: 'center', id: 'A' }, { key: 'right', id: 'B' },
  ];
  const orders = [[0,1,2], [0,2,1], [1,0,2], [1,2,0], [2,0,1], [2,1,0]];
  for (const text of orders) {
    for (const catalog of orders) {
      for (const picks of orders) {
        const input = {
          occurrences: text.map(i => ({ key: placements[i].key, label })),
          catalog: catalog.map(i => ({ id: placements[i].id, label })),
          selections: picks.map(i => ({ ...placements[i] })),
        };
        assert.deepEqual(bind(input, 'explicit'), text.map(i => placements[i]),
          JSON.stringify({ text, catalog, picks }));
      }
    }
  }
});

test('explicit: two occurrences may intentionally reuse the same document', () => {
  const input = example();
  input.selections[0].id = 'B';
  assert.deepEqual(bind(input, 'explicit'), expected('B', 'B'));
});

test('explicit: missing pick leaves only that occurrence unresolved', () => {
  const input = example();
  input.selections.pop();
  assert.deepEqual(bind(input, 'explicit'), expected(null, 'A'));
  input.selections = [];
  assert.deepEqual(bind(input, 'explicit'), expected(null, null));
});

test('explicit: stale ID never falls back, even with a unique same-title candidate', () => {
  const input = example();
  input.catalog.pop();
  assert.deepEqual(bind(input, 'explicit'), expected(null, 'A'));
});

test('explicit: renamed document fails label check even when ID still exists', () => {
  const input = example();
  input.catalog[0].label = 'Field notes (revised)';
  assert.deepEqual(bind(input, 'explicit'), expected('B', null));
});

for (const [name, change] of [
  ['duplicate occurrence key', input => { input.occurrences.push({ key: 'intro', label }); }],
  ['duplicate selection key', input => { input.selections.push({ key: 'intro', id: 'A' }); }],
  ['duplicate catalog ID', input => { input.catalog.push({ id: 'A', label: 'Map' }); }],
  ['selection for unknown occurrence', input => { input.selections[0].key = 'appendix'; }],
]) {
  test('invalid input: ' + name, () => {
    for (const method of methods) {
      const input = example();
      change(input);
      assert.throws(() => bind(input, method), method);
    }
  });
}
