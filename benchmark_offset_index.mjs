import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {createTextOffsetIndex,scalarToUtf16,utf16ToScalar} from './text-offsets.mjs';
import assert from 'node:assert/strict';

const text='a雪e\u0301🙂𐐷'.repeat(20000);
const n=[...text].length;
const spans=Array.from({length:120},(_,i)=>{const a=(i*997)%n;return [a,Math.min(n,a+17)]});
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function original(){
  return spans.map(([a,b])=>{const forward=scalarToUtf16(text,a,b);return [forward,utf16ToScalar(text,forward.from,forward.to)];});
}
function indexed(){
  const idx=createTextOffsetIndex(text);
  return spans.map(([a,b])=>{const forward=idx.scalarToUtf16(a,b);return [forward,idx.utf16ToScalar(forward.from,forward.to)];});
}
const a=original(),b=indexed();assert.deepEqual(a,b);
const timings={original:[],indexed:[]};
for(let i=0;i<3;i++)for(const [name,fn] of (i%2?[['indexed',indexed],['original',original]]:[['original',original],['indexed',indexed]])){
  const start=performance.now(),out=fn();timings[name].push(performance.now()-start);assert.equal(digest(out),digest(a));
}
for(const values of Object.values(timings))values.sort((a,b)=>a-b);
console.log(JSON.stringify({node:process.version,utf16_units:text.length,scalar_count:n,
  spans:spans.length,roundtrip_sha256:digest(a),median_ms:{original:timings.original[1],indexed:timings.indexed[1]}},null,2));
