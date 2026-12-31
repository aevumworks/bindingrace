import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {expected,review} from './yjs-map-history-receipt.mjs';
const plan={initial:{a:1,guard:99},operations:[{kind:'delete',key:'a'},{kind:'set',key:'a',value:2},{kind:'undo'},{kind:'set',key:'b',value:3},{kind:'undo'},{kind:'undo'}]};
const exact=[{a:1,guard:99},{guard:99},{a:2,guard:99},{guard:99},{b:3,guard:99},{guard:99},{a:1,guard:99}];
test('single writer branch clearing does not remove earlier independent undo intent',()=>{
  assert.deepEqual(expected(plan),exact);assert.equal(review(plan,exact).matched,true);
  const bad=structuredClone(exact);delete bad[6].a;bad[4].guard=0;
  assert.deepEqual(review(plan,bad),{matched:false,stage_count_matches:true,discrepancies:[{stage:4,keys:['guard']},{stage:6,keys:['a']}]});
  assert.equal(review(plan,exact.slice(0,-1)).stage_count_matches,false);
});
test('redo cleared by real branch edit; absent and zero distinct',()=>{
  const p={initial:{a:0},operations:[{kind:'set',key:'a',value:1},{kind:'undo'},{kind:'set',key:'b',value:0},{kind:'redo'},{kind:'undo'}]};
  assert.deepEqual(expected(p),[{a:0},{a:1},{a:0},{a:0,b:0},{a:0,b:0},{a:0}]);
  assert.throws(()=>expected({initial:{a:0},operations:[{kind:'set',key:'a',value:0}]}));
  assert.throws(()=>review(plan,[{a:false}]));
});
test('CLI accepts only pinned plan and leaves input bytes intact',()=>{
  const dir=mkdtempSync(join(tmpdir(),'map-history-'));try{
    const a=join(dir,'approved plan.json'),b=join(dir,'实测.json');writeFileSync(a,JSON.stringify(plan));const raw=readFileSync(a);const pin=createHash('sha256').update(raw).digest('hex');
    for(const [x,h,code] of [[exact,pin,0],[exact.slice(0,-1),pin,1],[exact,'0'.repeat(64),2]]){
      writeFileSync(b,JSON.stringify(x));const bytes=readFileSync(b);const r=spawnSync(process.execPath,['yjs-map-history-receipt.mjs',a,b,'--plan-sha256',h]);assert.equal(r.status,code,r.stderr.toString());assert.deepEqual(readFileSync(a),raw);assert.deepEqual(readFileSync(b),bytes);
    }
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('exhaustive independent delta-history oracle for all five-step scalar histories',()=>{
  // The product uses whole-map snapshots. The independent oracle stores
  // only one reversible key/value delta per edit so it cannot share that
  // snapshot-stack implementation's branch-clearing mistakes.
  const keys=['a','b'];
  const ops=[{kind:'undo'},{kind:'redo'},...keys.flatMap(key=>[
    {kind:'delete',key},{kind:'set',key,value:0},{kind:'set',key,value:1}
  ])];
  const ordered=o=>Object.fromEntries(Object.entries(o).sort(([a],[b])=>a<b?-1:a>b?1:0));
  function step(state,op){
    const n={m:{...state.m},u:state.u.slice(),r:state.r.slice()};
    if(op.kind==='undo'||op.kind==='redo'){
      const src=op.kind==='undo'?n.u:n.r,dst=op.kind==='undo'?n.r:n.u;
      if(src.length){
        const d=src.pop(),v=op.kind==='undo'?d.before:d.after;
        if(v===undefined)delete n.m[d.key];else n.m[d.key]=v;
        dst.push(d);
      }
      return n;
    }
    const before=n.m[op.key],after=op.kind==='delete'?undefined:op.value;
    if(before===after)return null; // admission excludes no-op edits
    n.u.push({key:op.key,before,after});n.r=[];
    if(after===undefined)delete n.m[op.key];else n.m[op.key]=after;
    return n;
  }
  let traces=0,stages=0,negativeControls=0;
  function visit(initial,state,history,snapshots,left){
    if(left===0){
      const plan={initial,operations:history};
      assert.deepEqual(expected(plan),snapshots);
      assert.equal(review(plan,snapshots).matched,true);
      const index=traces%snapshots.length;
      const altered=snapshots.map(x=>({...x}));
      altered[index].guard=99;
      const verdict=review(plan,altered);
      assert.equal(verdict.matched,false);
      assert.deepEqual(verdict.discrepancies,[{stage:index,keys:['guard']}]);
      traces++;stages+=snapshots.length;negativeControls++;return;
    }
    for(const op of ops){
      const n=step(state,op);
      if(n)visit(initial,n,history.concat(op),snapshots.concat(ordered(n.m)),left-1);
    }
  }
  for(const initial of [{},{a:0},{b:1},{a:1,b:0}])
    visit(initial,{m:initial,u:[],r:[]},[],[initial],5);
  assert.equal(traces,31104);
  assert.equal(stages,186624);
  assert.equal(negativeControls,31104);
});
