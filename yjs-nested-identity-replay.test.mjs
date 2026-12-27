import test from 'node:test';
import assert from 'node:assert/strict';

test('native nested Yjs position must resolve to a current member, even with GC disabled',async t=>{
  let replay;
  try {({replay}=await import('./yjs-nested-identity-replay.mjs'));}
  catch(e){if(e.code==='ERR_MODULE_NOT_FOUND')return t.skip('optional Yjs package');throw e;}
  const result=replay();
  if(result.version!=='13.6.27')return t.skip('pinned Yjs version');
  const expected=[
    ['unchanged',true,true,0],
    ['insert_before',false,true,1],
    ['delete_replace_same',true,false,null],
    ['delete_replace_other',false,false,null],
    ['replace_nested_same',true,false,null],
    ['edit_label_restore',true,true,0],
    ['change_id',false,false,0],
    ['duplicate_key',false,false,1],
    ['delete_append_same',false,false,null],
  ];
  for(const gc of [true,false]){
    const rows=result.rows.filter(r=>r.gc===gc);
    assert.deepEqual(rows.map(r=>[r.name,r.live.outerGuard,r.live.nestedGuard,r.live.nestedLiveIndex]),expected);
    for(const row of rows){
      assert.deepEqual(row.live,row.reloaded);
      assert.deepEqual(row.guard,row.reopenedGuard);
      assert.equal(row.guard.status==='matched',row.live.nestedGuard);
      // Deleted nested types can still resolve with GC disabled,
      // but no current array element owns the resolved type.
      const detached=row.live.nestedLiveIndex===null;
      assert.equal(row.live.nestedResolves,!detached||!gc,row.name);
    }
    assert.deepEqual(rows.map(r=>r.guard.status),['matched','matched','detached','detached',
      'detached','matched','changed','ambiguous','detached']);
    assert.deepEqual(rows[0].live.visibleSnapshot,rows[2].live.visibleSnapshot);
    assert.deepEqual(rows[0].live.visibleSnapshot,rows[4].live.visibleSnapshot);
  }
});

test('nested guard refuses invalid context, capture and nonmember array',async t=>{
  let Y,guard;
  try{Y=await import('yjs');guard=await import('./yjs-nested-guard.mjs');}
  catch(e){if(e.code==='ERR_MODULE_NOT_FOUND')return t.skip('optional Yjs package');throw e;}
  const doc=new Y.Doc();
  try{
    const arr=doc.getArray('mentions'),other=doc.getArray('other');
    const mention=(key,id)=>{const m=new Y.Map();m.set('key',key);m.set('id',id);m.set('label',new Y.Text('Plan'));return m;};
    arr.push([mention('left','A')]);other.push([mention('left','A')]);
    const receipt=guard.captureNestedMention(arr,0);
    assert.equal(guard.resolveNestedMention(arr,receipt).status,'matched');
    assert.equal(guard.resolveNestedMention(other,receipt).status,'detached');
    assert.equal(guard.resolveNestedMention(arr,{...receipt,position:new Uint8Array(1025)}).status,'unavailable');
    assert.equal(guard.resolveNestedMention(arr,{...receipt,position:new Uint8Array()}).status,'unavailable');
    assert.equal(guard.resolveNestedMention(arr,{...receipt,id:'other'}).status,'changed');
    assert.throws(()=>guard.captureNestedMention(arr,-1),RangeError);
    arr.push([mention('left','A')]);
    assert.throws(()=>guard.captureNestedMention(arr,0),/ambiguous/);
    assert.equal(guard.resolveNestedMention(arr,receipt).status,'ambiguous');
  }finally{doc.destroy();}
});
