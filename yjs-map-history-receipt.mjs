/** Conventional single-writer scalar-map undo/redo contract; no CRDT edits. */
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

function key(k){if(typeof k!=='string'||!(/^[a-z][a-z0-9_-]{0,63}$/).test(k))throw new Error('bounded key required');return k;}
function value(v){if(!Number.isSafeInteger(v))throw new Error('safe integer required');return v;}
function map(record){if(!record||typeof record!=='object'||Array.isArray(record)||Object.keys(record).length>256)throw new Error('bounded scalar map required');return new Map(Object.entries(record).map(([k,v])=>[key(k),value(v)]));}
function snapshot(m){return Object.fromEntries([...m].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0));}
export function expected(plan){
  if(!plan||Object.keys(plan).sort().join(',')!=='initial,operations'||!Array.isArray(plan.operations)||plan.operations.length>256)throw new Error('explicit bounded plan required');
  let m=map(plan.initial);const undo=[],redo=[],stages=[snapshot(m)];
  for(const op of plan.operations){
    if(!op||typeof op!=='object'||Array.isArray(op))throw new Error('operation required');
    const fields=Object.keys(op).sort().join(',');
    if(op.kind==='set'&&fields==='key,kind,value'){
      const k=key(op.key),v=value(op.value);if(m.get(k)===v)throw new Error('actual change required');
      undo.push(new Map(m));redo.length=0;m.set(k,v);
    }else if(op.kind==='delete'&&fields==='key,kind'){
      const k=key(op.key);if(!m.has(k))throw new Error('existing key required');
      undo.push(new Map(m));redo.length=0;m.delete(k);
    }else if(op.kind==='undo'&&fields==='kind'){
      if(undo.length){redo.push(new Map(m));m=undo.pop();}
    }else if(op.kind==='redo'&&fields==='kind'){
      if(redo.length){undo.push(new Map(m));m=redo.pop();}
    }else throw new Error('unknown operation');
    if(m.size>256)throw new Error("map size budget");
    stages.push(snapshot(m));
  }return stages;
}
export function review(plan,observations){
  const want=expected(plan);if(!Array.isArray(observations)||observations.length>257)throw new Error('bounded snapshots required');
  const got=observations.map(x=>snapshot(map(x)));const discrepancies=[];
  for(let i=0;i<Math.min(want.length,got.length);i++){
    const keys=[...new Set([...Object.keys(want[i]),...Object.keys(got[i])])].sort();
    const changed=keys.filter(k=>Object.hasOwn(want[i],k)!==Object.hasOwn(got[i],k)||want[i][k]!==got[i][k]);
    if(changed.length)discrepancies.push({stage:i,keys:changed});
  }
  return {matched:want.length===got.length&&!discrepancies.length,stage_count_matches:want.length===got.length,discrepancies};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const [planFile,obsFile,flag,pin]=process.argv.slice(2);
    if(flag!=='--plan-sha256'||!(/^[a-f0-9]{64}$/).test(pin||''))throw new Error('pin required');
    const read=p=>{const b=readFileSync(p);if(b.length>2**20)throw new Error('input budget');return b;};
    const raw=read(planFile);if(createHash('sha256').update(raw).digest('hex')!==pin)throw new Error('pin mismatch');
    const r=review(JSON.parse(raw.toString('utf8')),JSON.parse(read(obsFile).toString('utf8')));console.log(JSON.stringify(r));process.exitCode=r.matched?0:1;
  }catch(e){console.error('Scalar map history evidence unavailable');process.exitCode=2;}
}
