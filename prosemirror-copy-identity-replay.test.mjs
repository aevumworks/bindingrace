import test from 'node:test';
import assert from 'node:assert/strict';

test('native serialized slice duplicates occurrence identity unless explicitly rekeyed',async t=>{
  let replay;
  try {({replay}=await import('./prosemirror-copy-identity-replay.mjs'));}
  catch(e){if(e.code==='ERR_MODULE_NOT_FOUND')return t.skip('optional ProseMirror packages');throw e;}
  const result=replay();
  if(result.versions['prosemirror-model']!=='1.25.1'||
     result.versions['prosemirror-transform']!=='1.10.5'||
     result.versions.orderedmap!=='2.1.1')return t.skip('pinned framework versions');
  const rows=result.rows;
  assert.deepEqual(rows.map(x=>x.duplicateKeyRejected),[false,true,true,false,false]);
  assert.deepEqual(rows.map(x=>x.positionalGuardAccepts),[true,true,true,true,true]);
  assert.deepEqual(rows.map(x=>x.globallyUniqueKey),[true,false,false,true,true]);
  assert.equal(rows[1].firstKeyPosition,1);
  assert.equal(rows[1].mappedOriginal,2);
  assert.deepEqual(rows[3].bound,[{key:'copy',id:null},{key:'left',id:'A'},{key:'right',id:'B'}]);
  assert.deepEqual(rows[4].bound,[{key:'copy',id:'A'},{key:'left',id:'A'},{key:'right',id:'B'}]);
});
