/** Actual Yjs UndoManager replay. Semantic occurrence receipt is distinct from a relative anchor. */
import * as Y from 'yjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

function record(key,id){return {key,id,label:'Plan'};}
function make(row,mode){if(mode==='plain')return row;const m=new Y.Map();for(const [k,v] of Object.entries(row))m.set(k,v);return m;}
function stableReceipt(rows,target){
  // This is an observation only. A caller must separately decide whether
  // semantic identity is approved across an undo, not infer it from a label.
  if(!Array.isArray(rows)||rows.some(x=>!x||typeof x.key!=='string'||typeof x.id!=='string'||typeof x.label!=='string')||new Set(rows.map(x=>x.key)).size!==rows.length)return null;
  const index=rows.findIndex(x=>x.key===target.key&&x.id===target.id&&x.label===target.label);
  return index<0?null:index;
}
export function replay(){
  const cases=[];
  for(const mode of ['plain','map'])for(const selected of [0,1,2]){
    const doc=new Y.Doc(),remote=new Y.Doc();const arr=doc.getArray('mentions');
    const initial=[record('left','A'),record('middle','B'),record('right','C')];const target=initial[selected];arr.push(initial.map(r=>make(r,mode)));
    const undo=new Y.UndoManager(arr,{captureTimeout:0});const anchor=Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(arr,selected,0));
    const stages=[];
    const snapshot=stage=>{
      Y.applyUpdate(remote,Y.encodeStateAsUpdate(doc,Y.encodeStateVector(remote)));
      const restored=new Y.Doc();Y.applyUpdate(restored,Y.encodeStateAsUpdate(doc));
      try{const replicas=[doc,remote,restored].map(d=>{
        const a=d.getArray('mentions'),rows=a.toJSON(),absolute=Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(anchor),d);
        const index=absolute?.type===a?absolute.index:null;const hit=index===null?null:rows[index]??null;
        const semantic=stableReceipt(rows,target);return {rows,index,hit:hit?.key??null,anchor_matches:hit?.key===target.key&&hit.id===target.id&&hit.label===target.label,semantic_index:semantic};
      });assert.deepEqual(replicas[1].rows,replicas[0].rows);assert.deepEqual(replicas[2].rows,replicas[0].rows);stages.push({stage,replicas});}finally{restored.destroy();}
    };
    try{snapshot('before');arr.delete(selected,1);snapshot('delete');undo.undo();snapshot('undo');undo.redo();snapshot('redo');undo.undo();snapshot('second_undo');cases.push({mode,selected,stages});}finally{undo.destroy();doc.destroy();remote.destroy();}
  }
  const restored=cases.flatMap(c=>c.stages.filter(s=>s.stage.endsWith('undo')).map(s=>s.replicas));
  return {version:JSON.parse(readFileSync(new URL('./node_modules/yjs/package.json',import.meta.url))).version,cases,observations:cases.length*5*3,restored_observations:restored.length*3,restored_anchor_matches:restored.flat().filter(r=>r.anchor_matches).length,restored_semantic_matches:restored.flat().filter(r=>r.semantic_index!==null).length};
}
export {stableReceipt};
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)console.log(JSON.stringify(replay(),null,2));
