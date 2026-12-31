import * as Y from 'yjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {review} from './yjs-map-history-receipt.mjs';
const cases=[];
for(const v of [1,7,42])for(const target of ['a','choice'])for(const branch of ['none','new','edit','delete']){
  const initial={[target]:v,guard:99,...(['edit','delete'].includes(branch)?{other:10}:{})};
  const operations=[{kind:'delete',key:target},{kind:'set',key:target,value:v+1},{kind:'undo'}];
  if(branch!=='none')operations.push(branch==='delete'?{kind:'delete',key:'other'}:{kind:'set',key:'other',value:19},{kind:'undo'});
  operations.push({kind:'undo'});
  const plan={initial,operations};const d=new Y.Doc(),m=d.getMap('records');for(const [k,x] of Object.entries(initial))m.set(k,x);
  const um=new Y.UndoManager(m,{captureTimeout:0});const actual=[m.toJSON()];
  try{
    for(const op of operations){if(op.kind==='set')m.set(op.key,op.value);else if(op.kind==='delete')m.delete(op.key);else um.undo();actual.push(m.toJSON());}
    const report=review(plan,actual);if(branch==='none'&&!report.matched)throw new Error('control mismatch');cases.push({v,target,branch,actual,report});
  }finally{um.destroy();d.destroy();}
}
console.log(JSON.stringify({version:JSON.parse(readFileSync(new URL('./node_modules/yjs/package.json',import.meta.url))).version,cases:cases.length,by_branch:Object.fromEntries(['none','new','edit','delete'].map(b=>[b,{cases:cases.filter(c=>c.branch===b).length,failed:cases.filter(c=>c.branch===b&&!c.report.matched).length}])),rows_sha256:createHash('sha256').update(JSON.stringify(cases)).digest('hex')},null,2));
