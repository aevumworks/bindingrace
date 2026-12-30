/** Local experiment: concurrent delete/reinsert moves versus stable keyed positions. */
import * as Y from 'yjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {planMoves} from './concurrent-move-plan.mjs';

const initial=['A','B','C','D'];
const setEqual=ids=>ids.length===initial.length&&new Set(ids).size===initial.length&&initial.every(id=>ids.includes(id));

function simulate(leftId,rightId,leftToFront){
  const left=new Y.Doc(),right=new Y.Doc(),freshLR=new Y.Doc(),freshRL=new Y.Doc();
  const docs=[left,right,freshLR,freshRL];
  try{
    left.getArray('order').push(initial);
    const ranks=left.getMap('rank');
    initial.forEach((id,i)=>ranks.set(id,(i+1)*10));
    const baseline=Y.encodeStateAsUpdate(left);
    for(const doc of docs.slice(1))Y.applyUpdate(doc,baseline);
    const vector=Y.encodeStateVector(left);
    const move=(doc,id,front)=>doc.transact(()=>{
      const a=doc.getArray('order'),index=a.toArray().indexOf(id);
      assert.ok(index>=0);
      a.delete(index,1);
      a.insert(front?0:a.length,[id]);
      // Alternative storage model: immutable record ID is the map key.
      doc.getMap('rank').set(id,front?0:50);
    });
    move(left,leftId,leftToFront);
    move(right,rightId,!leftToFront);
    const ul=Y.encodeStateAsUpdate(left,vector),ur=Y.encodeStateAsUpdate(right,vector);
    Y.applyUpdate(left,ur);Y.applyUpdate(right,ul);
    Y.applyUpdate(freshLR,ul);Y.applyUpdate(freshLR,ur);
    Y.applyUpdate(freshRL,ur);Y.applyUpdate(freshRL,ul);
    const arrays=docs.map(doc=>doc.getArray('order').toArray());
    const keyed=docs.map(doc=>[...doc.getMap('rank').entries()].sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0])));
    assert.ok(arrays.every(a=>JSON.stringify(a)===JSON.stringify(arrays[0])));
    assert.ok(keyed.every(a=>JSON.stringify(a)===JSON.stringify(keyed[0])));
    const sameId=leftId===rightId;
    const actual=new Map(keyed[0]);
    const expectedRank=(id)=>id===leftId?leftToFront?0:50:id===rightId?leftToFront?50:0:(initial.indexOf(id)+1)*10;
    const selectedOnlyProposedRanks=initial.every(id=>sameId&&id===leftId?[0,50].includes(actual.get(id)):actual.get(id)===expectedRank(id));
    const plan=planMoves(initial,[{id:leftId,end:leftToFront?'front':'back'},{id:rightId,end:leftToFront?'back':'front'}]);
    const rankOrder=keyed[0].map(([id])=>id);
    if(plan.resolved)assert.deepEqual(rankOrder,plan.ids);
    else assert.equal(plan.reason,'competing_destinations');
    const row={leftId,rightId,leftToFront,sameId,replicas:docs.length,
      arraysConverged:true,arrayMembershipMatches:setEqual(arrays[0]),arrayDuplicateCount:arrays[0].length-new Set(arrays[0]).size,
      keyedConverged:true,keyedMembershipMatches:setEqual(keyed[0].map(row=>row[0])),selectedOnlyProposedRanks,
      explicitPlanResolved:plan.resolved,explicitPlanReason:plan.reason};
    assert.equal(row.arrayMembershipMatches,!sameId);
    assert.equal(row.arrayDuplicateCount,sameId?1:0);
    assert.equal(row.keyedMembershipMatches,true);
    assert.equal(row.selectedOnlyProposedRanks,true);
    return row;
  }finally{for(const doc of docs)doc.destroy();}
}
export function replay(){
  const cases=[];
  for(const l of ['B','C'])for(const r of ['B','C'])for(const front of [true,false])cases.push(simulate(l,r,front));
  return {yjs:JSON.parse(readFileSync(new URL('./node_modules/yjs/package.json',import.meta.url))).version,
    cases,arrayMembershipFailures:cases.filter(r=>!r.arrayMembershipMatches).length,
    keyedMembershipFailures:cases.filter(r=>!r.keyedMembershipMatches).length,
    observations:cases.reduce((n,r)=>n+r.replicas,0)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(replay(),null,2));
