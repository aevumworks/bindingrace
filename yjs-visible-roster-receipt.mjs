/** Compare approved ordered visible record IDs; state vector equality is diagnostic only. */
import {createHash} from 'node:crypto';
import {openSync,closeSync,readSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const LIMIT=1024*1024;
const decoder=new TextDecoder('utf-8',{fatal:true});
function read(path){
  const fd=openSync(path,'r'); const bytes=Buffer.alloc(LIMIT+1); let offset=0;
  try{while(offset<bytes.length){const n=readSync(fd,bytes,offset,bytes.length-offset,null);if(!n)break;offset+=n;}}finally{closeSync(fd);}
  if(offset>LIMIT)throw new Error('file limit');return bytes.subarray(0,offset);
}
const sha=b=>createHash('sha256').update(b).digest('hex');
function roster(rows){
  if(!Array.isArray(rows)||rows.length>4096||rows.some(x=>typeof x!=='string'||x.length<1||x.length>128)||new Set(rows).size!==rows.length)
    throw new Error('bounded distinct visible record IDs required');
  return rows;
}
export function review(approved,observed){
  const a=roster(approved),b=roster(observed.ids);
  if(typeof observed.equalStateVector!=='boolean')throw new Error('state-vector diagnostic required');
  const missing=a.filter(x=>!b.includes(x)).length,extra=b.filter(x=>!a.includes(x)).length;
  const order=a.length===b.length&&a.every((x,i)=>x===b[i]);
  return {scope:'selected_visible_record_roster',matched:order,missing,extra,exactOrder:order,
          equalStateVector:observed.equalStateVector,convergenceProven:false};
}
export function run(source,delivery,pin){
  if(!Buffer.isBuffer(source)||!Buffer.isBuffer(delivery)||source.length>LIMIT||delivery.length>LIMIT||sha(source)!==pin)
    throw new Error('bounded pinned input required');
  // JSON scalar arrays are the approved roster; no execution or CRDT writes.
  return review(JSON.parse(decoder.decode(source)),JSON.parse(decoder.decode(delivery)));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const [a,b,flag,pin]=process.argv.slice(2);
    if(!a||!b||flag!=='--require-approved-sha256'||!pin||process.argv.length!==6)throw new Error('arguments');
    const result=run(read(a),read(b),pin);
    console.log(JSON.stringify(result));process.exitCode=result.matched?0:1;
  }catch(_){console.error('Visible roster evidence unavailable');process.exitCode=2;}
}
