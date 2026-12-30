import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync,readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {review,run} from './yjs-visible-roster-receipt.mjs';
test('equal state vectors cannot substitute for a visible roster',()=>{
  const a=['a','b'];assert.equal(review(a,{ids:['b'],equalStateVector:true}).matched,false);
  assert.equal(review(a,{ids:['b','a'],equalStateVector:true}).matched,false);
  assert.equal(review(a,{ids:['a','b'],equalStateVector:false}).matched,true);
  assert.throws(()=>review(a,{ids:['a','a'],equalStateVector:true}));
  const raw=Buffer.from(JSON.stringify(a));const pin=createHash('sha256').update(raw).digest('hex');
  assert.equal(run(raw,Buffer.from(JSON.stringify({ids:a,equalStateVector:true})),pin).matched,true);
  assert.throws(()=>run(raw,raw,'0'.repeat(64)));
  const root=mkdtempSync(join(tmpdir(),'visible-roster-'));
  try{
    const src=join(root,'approved.json'),dst=join(root,'received.json');writeFileSync(src,raw);
    const script=fileURLToPath(new URL('./yjs-visible-roster-receipt.mjs',import.meta.url));
    for(const [ids,p,code] of [[a,pin,0],[['b'],pin,1],[a,'0'.repeat(64),2]]){
      const bytes=JSON.stringify({ids,equalStateVector:true});writeFileSync(dst,bytes);
      const r=spawnSync(process.execPath,[script,src,dst,'--require-approved-sha256',p],{encoding:'utf8'});
      assert.equal(r.status,code,r.stderr);assert.equal(readFileSync(dst,'utf8'),bytes);
    }
    assert.deepEqual(readFileSync(src),raw);
  }finally{rmSync(root,{recursive:true,force:true});}
});
test('native delete-set delivery despite equal state vector',{skip:!existsSync(new URL('./node_modules/yjs/package.json',import.meta.url))},async()=>{
  const {replay}=await import('./yjs-delete-vector-replay.mjs');
  const result=replay();assert.equal(result.equalVectorButDifferentBefore,9);assert.equal(result.bothMatchedAfter,9);
  assert.deepEqual(result,JSON.parse(readFileSync(new URL('./observed-yjs-delete-vector.json',import.meta.url))));
});
