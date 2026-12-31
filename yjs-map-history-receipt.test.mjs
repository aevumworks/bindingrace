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
