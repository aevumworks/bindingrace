/** Native structured Slice insertion: copied occurrence keys are not unique. */
import {Schema, Slice, Fragment} from 'prosemirror-model';
import {Transform} from 'prosemirror-transform';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {bind} from './bindings.mjs';

const schema=new Schema({nodes:{doc:{content:'paragraph+'},paragraph:{content:'inline*'},
  text:{group:'inline'},mention:{inline:true,group:'inline',atom:true,attrs:{id:{},label:{},key:{}}}}});
const mention=(id,key)=>schema.nodes.mention.create({id,label:'Plan',key});
const catalog=[{id:'A',label:'Plan'},{id:'B',label:'Plan'}];
const captured=[{key:'left',id:'A'},{key:'right',id:'B'}];

function mentions(doc){
  const rows=[];
  doc.descendants((node,pos)=>{if(node.type.name==='mention') rows.push({pos,...node.attrs});});
  return rows;
}
function inspect(tr, selection){
  const occurrences=mentions(tr.doc);
  const original=tr.mapping.mapResult(1,1);
  const keyRows=occurrences.filter(r=>r.key==='left' && r.id==='A');
  let bound=null,rejected=false;
  try {bound=bind({occurrences,catalog,selections:selection},'explicit');}
  catch(e){if(!/duplicate occurrence identity/.test(e.message)) throw e;rejected=true;}
  const at=occurrences.find(r=>r.pos===original.pos);
  return {occurrences, mappedOriginal:original.pos, mappedDeleted:original.deleted,
    firstKeyPosition:keyRows[0]?.pos??null,
    positionalGuardAccepts:!original.deleted&&at?.key==='left'&&at.id==='A',
    globallyUniqueKey:keyRows.length===1,
    duplicateKeyRejected:rejected,bound};
}
export function replay(){
  const doc=schema.node('doc',null,[schema.node('paragraph',null,[
    mention('A','left'),schema.text(' / '),mention('B','right')
  ])]);
  // Real ProseMirror Slice JSON serialization; not a browser clipboard.
  const serialized=doc.slice(1,2).toJSON();
  const copied=()=>Slice.fromJSON(schema,serialized);
  const fresh=new Slice(Fragment.from(mention('A','copy')),0,0);
  const rows=[
    ['original',new Transform(doc),captured],
    ['copy_before',new Transform(doc).replaceRange(1,1,copied()),captured],
    ['copy_after',new Transform(doc).replaceRange(6,6,copied()),captured],
    ['rekey_without_receipt',new Transform(doc).replaceRange(1,1,fresh),captured],
    ['rekey_with_explicit_copy_receipt',new Transform(doc).replaceRange(1,1,fresh),
      [...captured,{key:'copy',id:'A'}]],
  ].map(([name,tr,selection])=>({name,...inspect(tr,selection)}));
  const versions=Object.fromEntries(['prosemirror-model','prosemirror-transform','orderedmap']
    .map(name=>[name,JSON.parse(readFileSync(new URL('./node_modules/'+name+'/package.json',import.meta.url))).version]));
  return {versions,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  console.log(JSON.stringify(replay(),null,2));
