import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('native concurrent moves distinguish convergence from unique record membership',async t=>{
  let replay;
  try{({replay}=await import('./yjs-move-identity-replay.mjs'));}
  catch(error){if(error.code==='ERR_MODULE_NOT_FOUND'){t.skip('optional native Yjs dependency absent');return;}throw error;}
  const observed=replay();
  assert.equal(observed.cases.length,8);
  assert.equal(observed.observations,32);
  assert.equal(observed.arrayMembershipFailures,4);
  assert.equal(observed.keyedMembershipFailures,0);
  assert.deepEqual(observed,JSON.parse(readFileSync(new URL('./observed-yjs-move-identity.json',import.meta.url))));
});
