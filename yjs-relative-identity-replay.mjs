/** Native Yjs synchronization: a relative position is not an item identity. */
import * as Y from 'yjs';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

function mention(key, id, label='Plan') {
  const m=new Y.Map();
  m.set('key',key);m.set('id',id);m.set('label',label);
  return m;
}

function inspect(doc, array, encoded, captured) {
  const relative=Y.decodeRelativePosition(encoded);
  const absolute=Y.createAbsolutePositionFromRelativePosition(relative,doc);
  const at=absolute?.type===array ? array.get(absolute.index)?.toJSON() : undefined;
  const keys=array.toArray().filter(node=>node.get('key')===captured.key);
  const local=at?.key===captured.key && at.id===captured.id && at.label===captured.label;
  return {index:absolute?.type===array ? absolute.index : null,
    key:at?.key??null,id:at?.id??null,
    labelMatches:at?.label===captured.label,
    localIdentityMatches:local,uniqueKey:keys.length===1,
    guardAccepts:local&&keys.length===1};
}

const cases=[
  ['unchanged',()=>{}],
  ['insert_before',a=>a.insert(0,[mention('extra','C')])],
  ['insert_after',a=>a.insert(1,[mention('extra','C')])],
  ['delete',a=>a.delete(0,1)],
  ['replace',a=>{a.delete(0,1);a.insert(0,[mention('extra','C')]);}],
  ['replace_same_item',a=>{a.delete(0,1);a.insert(0,[mention('new-left','A')]);}],
  ['duplicate_key',a=>a.insert(0,[mention('left','A')])],
  ['delete_then_append_same_key',a=>{a.delete(0,1);a.push([mention('left','A')]);}],
  ['change_id',a=>a.get(0).set('id','C')],
  ['change_label',a=>a.get(0).set('label','Revised')],
];

export function replay() {
  const rows=[];
  for(const [name,edit] of cases) {
    const observer=new Y.Doc(),remote=new Y.Doc();
    try {
      const array=observer.getArray('mentions');
      array.push([mention('left','A'),mention('right','B')]);
      const captured=array.get(0).toJSON();
      const right=Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(array,0,0));
      const left=Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(array,0,-1));
      // These are actual encoded CRDT updates on separate documents, not
      // shared-object mutation or a synthetic position-mapping model.
      Y.applyUpdate(remote,Y.encodeStateAsUpdate(observer));
      edit(remote.getArray('mentions'));
      const update=Y.encodeStateAsUpdate(remote,Y.encodeStateVector(observer));
      Y.applyUpdate(observer,update);
      const state=array.toJSON();
      if(JSON.stringify(state)!==JSON.stringify(remote.getArray('mentions').toJSON()))
        throw new Error('replica values differ');
      rows.push({name,state,right:inspect(observer,array,right,captured),
        left:inspect(observer,array,left,captured)});
    } finally {observer.destroy();remote.destroy();}
  }
  // Two independent writers share the same predecessor state. Deliver
  // their updates to two new observers in opposite arrival orders.
  const base=new Y.Doc(),writer1=new Y.Doc(),writer2=new Y.Doc();
  const observers=[new Y.Doc(),new Y.Doc()];
  let concurrent;
  try {
    const arr=base.getArray('mentions');
    arr.push([mention('left','A'),mention('right','B')]);
    const initial=Y.encodeStateAsUpdate(base),vector=Y.encodeStateVector(base);
    const captured=arr.get(0).toJSON();
    const position=Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(arr,0,0));
    for(const doc of [writer1,writer2,...observers])Y.applyUpdate(doc,initial);
    writer1.getArray('mentions').delete(0,1);
    writer2.getArray('mentions').insert(0,[mention('extra','C')]);
    const updates=[writer1,writer2].map(doc=>Y.encodeStateAsUpdate(doc,vector));
    concurrent=observers.map((doc,i)=>{
      for(const update of i===0?updates:[...updates].reverse())Y.applyUpdate(doc,update);
      const a=doc.getArray('mentions');
      return {state:a.toJSON(),right:inspect(doc,a,position,captured)};
    });
  } finally {for(const doc of [base,writer1,writer2,...observers])doc.destroy();}
  const version=JSON.parse(readFileSync(new URL('./node_modules/yjs/package.json',import.meta.url))).version;
  return {version,rows,concurrent};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  console.log(JSON.stringify(replay(),null,2));
