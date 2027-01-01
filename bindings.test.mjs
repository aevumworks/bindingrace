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

test('all four methods match independent ordered-list oracle with stale and reused selections',()=>{
  let seed=0x1835;
  const pick=n=>Math.floor(((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32)*n);
  const labels=['Plan','plan','e\u0301','é','文档','😀'];
  for(let trial=0;trial<400;trial++){
    const catalog=Array.from({length:1+pick(16)},(_,i)=>({id:'id'+i,label:labels[pick(labels.length)]}));
    const occurrences=Array.from({length:1+pick(24)},(_,i)=>({key:'key'+i,label:labels[pick(labels.length)]}));
    const selections=occurrences.filter(()=>pick(4)>0).map(o=>({key:o.key,id:pick(7)?catalog[pick(catalog.length)].id:'stale'}));
    // Rotate and reverse without random-sort comparator instability.
    const cut=pick(selections.length+1);
    const trace={catalog:catalog.slice().reverse(),occurrences,selections:selections.slice(cut).concat(selections.slice(0,cut))};
    for(const method of methods){
      const truth=occurrences.map((o,i)=>{
        let selected;
        if(method==='explicit'){
          const s=trace.selections.find(x=>x.key===o.key);
          selected=s?trace.catalog.find(x=>x.id===s.id&&x.label===o.label):undefined;
        }else{
          const roster=method==='selection_fifo'?trace.selections.map(s=>{
            const picked=trace.catalog.find(c=>c.id===s.id);
            return picked?.label===occurrences.find(x=>x.key===s.key).label?picked:null;
          }).filter(Boolean):trace.catalog;
          const ordinal=method==='label_first'?0:occurrences.slice(0,i).filter(x=>x.label===o.label).length;
          selected=roster.filter(c=>c.label===o.label)[ordinal];
        }
        return {key:o.key,id:selected?.id??null};
      });
      assert.deepEqual(bind(trace,method),truth);
    }
  }
});

test('unused rosters still undergo the full input validation',()=>{
  for(const method of methods){
    for(const mutate of [
      x=>{x.catalog[0].label=''},
      x=>{x.occurrences[1].label=null},
      x=>{x.selections[0].id=''},
      x=>{x.selections[0].key='unknown'},
      x=>{x.selections.push({...x.selections[0]})}
    ]){
      const input=example();mutate(input);
      assert.throws(()=>bind(input,method));
    }
  }
});
