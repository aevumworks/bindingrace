import test from 'node:test';
import assert from 'node:assert/strict';

test('actual pinned ProseMirror mapping does not itself preserve mention identity', async t => {
  let replay;
  try { ({replay}=await import('./prosemirror-mapping-replay.mjs')); }
  catch(e) { if(e.code==='ERR_MODULE_NOT_FOUND') return t.skip('optional ProseMirror packages'); throw e; }
  const observed=replay();
  if(observed.versions['prosemirror-model']!=='1.25.1' ||
     observed.versions['prosemirror-transform']!=='1.10.5' ||
     observed.versions.orderedmap!=='2.1.1') return t.skip('pinned framework versions');
  assert.deepEqual(observed.expectedExact,{raw:1,left:1,rightWithoutDeletion:3,occurrenceGuard:5});
  assert.deepEqual(observed.rows.map(x=>x.right.pos),[1,3,2,1,1]);
  assert.deepEqual(observed.rows.map(x=>x.right.deleted),[false,false,false,true,true]);
  assert.deepEqual(observed.rows.map(x=>x.unaffectedSecond),Array(5).fill('B'));
  assert.equal(observed.rows[4].right.key,'new');
});
