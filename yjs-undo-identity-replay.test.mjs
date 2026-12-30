import test from 'node:test';
import assert from 'node:assert/strict';
test('equal undo materialization does not establish equal relative anchor resolution',async t=>{
  let r;try{r=await import('./yjs-undo-identity-replay.mjs');}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND')return t.skip('optional Yjs package');throw e;}
  const result=r.replay();if(result.version!=='13.6.27')return t.skip('pinned Yjs version');
  assert.equal(result.observations,90);assert.equal(result.restored_observations,36);assert.equal(result.restored_anchor_matches,12);assert.equal(result.restored_semantic_matches,36);
  for(const c of result.cases){
    for(const stage of c.stages){const seen=stage.replicas;assert.deepEqual(seen[0].rows,seen[1].rows);assert.deepEqual(seen[0].rows,seen[2].rows);
      if(stage.stage.endsWith('undo')){assert.deepEqual(seen.map(x=>x.anchor_matches),[true,false,false]);assert.deepEqual(seen.map(x=>x.semantic_index),[c.selected,c.selected,c.selected]);}
      if(stage.stage==='delete'||stage.stage==='redo'){assert.deepEqual(seen.map(x=>x.semantic_index),[null,null,null]);}
    }
  }
  const a={key:'a',id:'A',label:'Plan'},b={key:'b',id:'B',label:'Plan'};
  assert.equal(r.stableReceipt([b,a],a),1);assert.equal(r.stableReceipt([b],a),null);assert.equal(r.stableReceipt([a,a],a),null);assert.equal(r.stableReceipt([{...a,id:'B'}],a),null);
});
