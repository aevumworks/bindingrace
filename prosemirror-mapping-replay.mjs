/** Actual ProseMirror transforms of one small document with atomic mentions. */
import { Schema } from 'prosemirror-model';
import { Transform } from 'prosemirror-transform';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const schema = new Schema({nodes:{
  doc:{content:'paragraph+'}, paragraph:{content:'inline*',group:'block'},
  text:{group:'inline'},
  mention:{inline:true,group:'inline',atom:true,attrs:{id:{},label:{},key:{}}}
}});
const mention = (id,key=id) => schema.nodes.mention.create({id,label:'Plan',key});

function at(doc,pos) {
  const node = doc.nodeAt(pos);
  return node?.type.name === 'mention' ? {...node.attrs} : null;
}

export function replay() {
  const original = schema.node('doc',null,[schema.node('paragraph',null,[
    mention('A'),schema.text(' / '),mention('B')
  ])]);
  const scenarios = [
    ['unchanged', d=>new Transform(d), 'A'],
    ['insert-emoji-at-start', d=>new Transform(d).insert(1,schema.text('😀')), 'A'],
    ['insert-same-label-at-start', d=>new Transform(d).insert(1,mention('C')), 'A'],
    ['replace-with-same-label', d=>new Transform(d).replaceWith(1,2,mention('C')), null],
    ['replace-with-same-item-new-occurrence', d=>new Transform(d).replaceWith(1,2,mention('A','new')), null],
  ];
  const rows = scenarios.map(([name,make,expected])=>{
    const tr = make(original);
    const left = tr.mapping.mapResult(1,-1), right = tr.mapping.mapResult(1,1);
    const l = at(tr.doc,left.pos), r = at(tr.doc,right.pos);
    // The captured occurrence key is independent from the item label and ID.
    const guarded = !right.deleted && r?.key === 'A' && r.id === 'A' ? r.key : null;
    const b = at(tr.doc,tr.mapping.map(5,1));
    return {name, expected, raw:at(tr.doc,1)?.key??null,
      left:{pos:left.pos,deleted:left.deleted,key:l?.key??null},
      right:{pos:right.pos,deleted:right.deleted,key:r?.key??null},
      guarded, unaffectedSecond:b?.key??null};
  });
  const versions = Object.fromEntries(['prosemirror-model','prosemirror-transform','orderedmap'].map(name=>
    [name,JSON.parse(readFileSync(new URL('./node_modules/'+name+'/package.json',import.meta.url))).version]));
  return {node:process.version, versions, rows,
    expectedExact:{
      raw:rows.filter(r=>r.raw===r.expected).length,
      left:rows.filter(r=>r.left.key===r.expected).length,
      rightWithoutDeletion:rows.filter(r=>r.right.key===r.expected).length,
      occurrenceGuard:rows.filter(r=>r.guarded===r.expected).length
    }};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(JSON.stringify(replay(),null,2));
}
