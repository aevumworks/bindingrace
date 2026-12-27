/** A nested relative position is stronger than an array slot, but live membership still matters. */
import * as Y from 'yjs';
import {captureNestedMention,resolveNestedMention} from './yjs-nested-guard.mjs';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

function mention(key,id){
  const m=new Y.Map();
  m.set('key',key);m.set('id',id);m.set('label',new Y.Text('Plan'));
  return m;
}
function inspect(doc,outer,nested,captured){
  const arr=doc.getArray('mentions');
  const parent=Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(outer),doc);
  const inner=Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(nested),doc);
  const rows=arr.toArray(), at=parent?.type===arr?rows[parent.index]:undefined;
  const candidates=inner?rows.filter(row=>row.get('label')===inner.type):[];
  const target=candidates.length===1?candidates[0]:undefined;
  const matches=row=>row?.get('key')===captured.key&&row.get('id')===captured.id
    &&row.get('label')?.toString()===captured.label;
  const unique=rows.filter(row=>row.get('key')===captured.key).length===1;
  return {
    outerGuard:matches(at)&&unique,
    nestedResolves:!!inner,
    nestedLiveIndex:target?rows.indexOf(target):null,
    nestedGuard:matches(target)&&unique,
    // Membership is checked on this exact document's live objects, not
    // by comparing labels or serialized external object references.
    visibleSnapshot:arr.toJSON(),
  };
}
const edits=[
  ['unchanged',()=>{}],
  ['insert_before',a=>a.insert(0,[mention('extra','C')])],
  ['delete_replace_same',a=>{a.delete(0,1);a.insert(0,[mention('left','A')]);}],
  ['delete_replace_other',a=>{a.delete(0,1);a.insert(0,[mention('extra','C')]);}],
  ['replace_nested_same',a=>a.get(0).set('label',new Y.Text('Plan'))],
  ['edit_label_restore',a=>{const t=a.get(0).get('label');t.delete(0,4);t.insert(0,'Plan');}],
  ['change_id',a=>a.get(0).set('id','C')],
  ['duplicate_key',a=>a.insert(0,[mention('left','A')])],
  ['delete_append_same',a=>{a.delete(0,1);a.push([mention('left','A')]);}],
];
export function replay(){
  const rows=[];
  for(const gc of [true,false])for(const [name,edit] of edits){
    const local=new Y.Doc({gc}), remote=new Y.Doc({gc}), reopened=new Y.Doc({gc});
    try{
      const arr=local.getArray('mentions');
      arr.push([mention('left','A'),mention('right','B')]);
      const captured=arr.get(0).toJSON();
      const outer=Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(arr,0,-1));
      const receipt=captureNestedMention(arr,0);
      const nested=receipt.position;
      Y.applyUpdate(remote,Y.encodeStateAsUpdate(local));
      edit(remote.getArray('mentions'));
      Y.applyUpdate(local,Y.encodeStateAsUpdate(remote,Y.encodeStateVector(local)));
      Y.applyUpdate(reopened,Y.encodeStateAsUpdate(local));
      const live=inspect(local,outer,nested,captured);
      const reloaded=inspect(reopened,outer,nested,captured);
      rows.push({gc,name,live,reloaded,guard:resolveNestedMention(arr,receipt),
        reopenedGuard:resolveNestedMention(reopened.getArray('mentions'),receipt)});
    }finally{local.destroy();remote.destroy();reopened.destroy();}
  }
  const version=JSON.parse(readFileSync(new URL('./node_modules/yjs/package.json',import.meta.url))).version;
  return {version,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  console.log(JSON.stringify(replay(),null,2));
