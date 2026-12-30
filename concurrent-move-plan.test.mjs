import test from 'node:test';
import assert from 'node:assert/strict';
import {planMoves} from './concurrent-move-plan.mjs';
test('explicit concurrent endpoint moves never guess unresolved order',()=>{
  const ids=['A','B','C','D'];
  const move=(list,m)=>{const rest=list.filter(id=>id!==m.id);return m.end==='front'?[m.id,...rest]:[...rest,m.id];};
  let resolved=0,conflicts=0;
  for(const a of ids)for(const b of ids)for(const x of ['front','back'])for(const y of ['front','back']){
    const moves=[{id:a,end:x},{id:b,end:y}];
    const ab=move(move(ids,moves[0]),moves[1]),ba=move(move(ids,moves[1]),moves[0]);
    const plan=planMoves(ids,moves);
    // Identical endpoint targets are left unresolved for distinct IDs,
    // even if an application could choose a separate ordering policy.
    if(a===b?x===y:x!==y){assert.equal(plan.resolved,true);assert.deepEqual(plan.ids,ab);assert.deepEqual(plan.ids,ba);resolved++;}
    else{assert.equal(plan.resolved,false);assert.equal(plan.ids,null);conflicts++;}
  }
  assert.deepEqual([resolved,conflicts],[32,32]);
  assert.deepEqual(ids,['A','B','C','D']);
});
test('reject ambiguous baseline identity and malformed move',()=>{
  assert.throws(()=>planMoves(['A','A'],[{id:'A',end:'front'},{id:'A',end:'back'}]));
  assert.throws(()=>planMoves(['A','B'],[{id:'A',end:'front'},{id:'X',end:'back'}]));
});
