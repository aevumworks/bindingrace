import test from 'node:test';
import assert from 'node:assert/strict';

test('native replica updates preserve relative positions but can change the target',async t=>{
  let replay;
  try {({replay}=await import('./yjs-relative-identity-replay.mjs'));}
  catch(e){if(e.code==='ERR_MODULE_NOT_FOUND')return t.skip('optional Yjs package');throw e;}
  const result=replay();
  if(result.version!=='13.6.27')return t.skip('pinned Yjs version');
  // Independently declared expected target tuples; do not derive them
  // from the relative position that is being evaluated.
  const expected=[
    ['unchanged','left','left',true,true],
    ['insert_before','left','extra',true,false],
    ['insert_after','left','left',true,true],
    ['delete','right','right',false,false],
    ['replace','right','extra',false,false],
    ['replace_same_item','right','new-left',false,false],
    ['duplicate_key','left','left',false,false],
    ['delete_then_append_same_key','right','right',false,false],
    ['change_id','left','left',false,false],
    ['change_label','left','left',false,false],
  ];
  assert.deepEqual(result.rows.map(r=>[r.name,r.right.key,r.left.key,
    r.right.guardAccepts,r.left.guardAccepts]),expected);
  const [base,before,,deleted,replaced,same,duplicate,,,label]=result.rows;
  assert.equal(base.right.index,0);
  assert.equal(before.right.index,1);
  assert.equal(deleted.right.id,'B');
  assert.equal(replaced.left.id,'C');
  assert.equal(same.left.id,'A');
  assert.equal(duplicate.right.localIdentityMatches,true);
  assert.equal(duplicate.right.uniqueKey,false);
  assert.equal(label.right.labelMatches,false);
  assert.equal(result.rows.filter(r=>r.right.labelMatches).length,9);
  assert.equal(result.rows.filter(r=>r.right.guardAccepts).length,3);
  assert.deepEqual(result.concurrent[0],result.concurrent[1]);
  assert.deepEqual(result.concurrent[0].state.map(r=>r.key),['extra','right']);
  assert.equal(result.concurrent[0].right.labelMatches,true);
  assert.equal(result.concurrent[0].right.id,'B');
  assert.equal(result.concurrent[0].right.guardAccepts,false);
});
