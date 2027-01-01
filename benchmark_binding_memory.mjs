/** Compare exact explicit-binding output and fresh-process RSS. */
import {pathToFileURL,fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';

if(process.argv[2]==='--worker'){
  const [, , ,mod,kind]=process.argv;
  const {bind}=await import(pathToFileURL(mod));
  const n=250000,catalog=[],occurrences=[],selections=[];
  for(let i=0;i<n;i++){
    const label=kind==='distinct'?'item-'+i:'label-'+i%128;
    catalog.push({id:'id-'+i,label});occurrences.push({key:'ref-'+i,label});
    if(i%13!==0)selections.push({key:'ref-'+i,id:'id-'+i});
  }
  selections.reverse();
  const t=performance.now();const result=bind({catalog,occurrences,selections},'explicit');
  const ms=performance.now()-t,rss=process.resourceUsage().maxRSS;
  console.log(JSON.stringify({kind,n,ms,max_rss_kib:rss,digest:createHash('sha256').update(JSON.stringify(result)).digest('hex')}));
}else{
  if(process.argv.length!==3)throw Error('usage: node benchmark_binding_memory.mjs /path/to/trusted-baseline/bindings.mjs');
  const old=path.resolve(process.argv[2]),candidate=fileURLToPath(new URL('./bindings.mjs',import.meta.url));
  const results=[];
  function run(file,kind){
    const r=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--worker',file,kind],{encoding:'utf8'});
    assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);
  }
  for(const kind of ['distinct','repeated']){
    const before=run(old,kind),after=run(candidate,kind);
    assert.equal(before.digest,after.digest);
    results.push({before,after});
  }
  console.log(JSON.stringify(results,null,2));
}
