/** Native local Yjs state-vector vs delete-only content clock experiment. */
import * as Y from 'yjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {review} from './yjs-visible-roster-receipt.mjs';
const equal=(a,b)=>Buffer.from(a).equals(Buffer.from(b));
export function replay(){
  const cases=[];
  for(const first of [0,1,2])for(const second of [null,...[0,1,2].filter(x=>x!==first)]){
    const writer=new Y.Doc(),replica=new Y.Doc();
    const a=writer.getArray('records'),b=replica.getArray('records');
    const ids=['left','middle','right'];
    a.push(ids);Y.applyUpdate(replica,Y.encodeStateAsUpdate(writer));
    try{
      a.delete(first,1);
      if(second!==null)b.delete(second,1);
      const beforeVector=equal(Y.encodeStateVector(writer),Y.encodeStateVector(replica));
      const before=review(a.toArray(),{ids:b.toArray(),equalStateVector:beforeVector});
      // Explicit independent record set from the two declared deletions.
      const expected=ids.filter((_,i)=>i!==first&&i!==second);
      const da=Y.encodeStateAsUpdate(writer,Y.encodeStateVector(replica));
      const db=Y.encodeStateAsUpdate(replica,Y.encodeStateVector(writer));
      Y.applyUpdate(replica,da);Y.applyUpdate(writer,db);
      const afterVector=equal(Y.encodeStateVector(writer),Y.encodeStateVector(replica));
      const left=review(expected,{ids:a.toArray(),equalStateVector:afterVector});
      const right=review(expected,{ids:b.toArray(),equalStateVector:afterVector});
      assert.equal(beforeVector,true);assert.equal(before.matched,false);
      assert.equal(left.matched,true);assert.equal(right.matched,true);
      cases.push({first,second,before,afterWriter:left,afterReplica:right});
    }finally{writer.destroy();replica.destroy();}
  }
  return {yjs:JSON.parse(readFileSync(new URL('./node_modules/yjs/package.json',import.meta.url))).version,
          cases,equalVectorButDifferentBefore:cases.filter(x=>x.before.equalStateVector&&!x.before.matched).length,
          bothMatchedAfter:cases.filter(x=>x.afterWriter.matched&&x.afterReplica.matched).length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(replay(),null,2));
