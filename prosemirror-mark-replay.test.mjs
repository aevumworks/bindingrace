import test from 'node:test';
import assert from 'node:assert/strict';
test('native mark changes preserve text and mapping but invalidate structural precondition',async t=>{
  let replay;
  try {({replay}=await import('./prosemirror-mark-replay.mjs'));}
  catch(e){if(e.code==='ERR_MODULE_NOT_FOUND')return t.skip('optional ProseMirror packages');throw e;}
  const result=replay();
  if(result.versions['prosemirror-model']!=='1.25.1'||
     result.versions['prosemirror-transform']!=='1.10.5'||result.versions.orderedmap!=='2.1.1')
    return t.skip('pinned framework versions');
  assert.deepEqual(result.rows.map(x=>x.positionGuard),Array(6).fill(true));
  assert.deepEqual(result.rows.map(x=>x.textMatches),Array(6).fill(true));
  assert.deepEqual(result.rows.map(x=>x.structuralSliceMatches),[true,false,false,false,true,true]);
  assert.ok(result.rows.every(x=>x.stepMaps.every(n=>n===0)));
});

test('range checks refuse empty invalid ranges; captured attributes are detached',async t=>{
  let Schema,captureSlice,sliceMatches;
  try {({Schema}=await import('prosemirror-model'));({captureSlice,sliceMatches}=await import('./prosemirror-slice-guard.mjs'));}
  catch(e){if(e.code==='ERR_MODULE_NOT_FOUND')return t.skip('optional ProseMirror packages');throw e;}
  const schema=new Schema({nodes:{doc:{content:'paragraph'},paragraph:{content:'text*'},text:{}},
    marks:{note:{attrs:{payload:{}}}}});
  const payload={name:'first'};
  const d=schema.node('doc',null,[schema.node('paragraph',null,[schema.text('A',[schema.marks.note.create({payload})])])]);
  const snapshot=captureSlice(d,1,2);
  assert.equal(sliceMatches(d,1,2,snapshot),true);
  payload.name='changed';
  assert.equal(sliceMatches(d,1,2,snapshot),false);
  for(const range of [[0,0],[1,100],[-1,2],[1.5,2]])
    assert.throws(()=>captureSlice(d,...range),RangeError);
  assert.throws(()=>sliceMatches(d,1,2,null),TypeError);
});

test('native inherited application context rejects only action-relevant changes',async t=>{
  let replay,replayLanguageContext;
  try {({replay,replayLanguageContext}=await import('./prosemirror-mark-replay.mjs'));}
  catch(e){if(e.code==='ERR_MODULE_NOT_FOUND')return t.skip('optional ProseMirror packages');throw e;}
  const {versions}=replay();
  if(versions['prosemirror-model']!=='1.25.1'||versions['prosemirror-transform']!=='1.10.5'||versions.orderedmap!=='2.1.1')
    return t.skip('pinned framework versions');
  const rows=replayLanguageContext();
  assert.deepEqual(rows.map(x=>x.positionGuard),Array(6).fill(true));
  assert.deepEqual(rows.map(x=>x.structuralSliceMatches),Array(6).fill(true));
  assert.deepEqual(rows.map(x=>x.parentInclusiveMatches),[true,true,false,false,false,true]);
  assert.deepEqual(rows.map(x=>x.effectiveLanguage),['en','en','en','en','fr','fr']);
  assert.deepEqual(rows.map(x=>x.contextPrecondition),[true,true,true,true,false,false]);
  assert.ok(rows.every(x=>x.stepMaps.every(n=>n===0)));
});
