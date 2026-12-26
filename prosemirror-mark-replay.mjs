/** Actual ProseMirror marks can change selected meaning without moving offsets. */
import {Schema} from 'prosemirror-model';
import {Transform} from 'prosemirror-transform';
import {captureSlice,sliceMatches} from './prosemirror-slice-guard.mjs';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const schema=new Schema({
  nodes:{doc:{content:'paragraph+'},paragraph:{content:'text*'},text:{}},
  marks:{link:{attrs:{href:{},title:{default:null}}},strong:{}}
});
const link=href=>schema.marks.link.create({href});
const oldLink=link('https://example.invalid/old');
const newLink=link('https://example.invalid/new');
const from=1,to=5;

export function replay(){
  const doc=schema.node('doc',null,[schema.node('paragraph',null,[
      schema.text('Plan',[oldLink]),schema.text(' tail')])]);
  const captured=captureSlice(doc,from,to);
  const originalText=doc.textBetween(from,to,' ');
  const cases=[
    ['unchanged',new Transform(doc)],
    ['link_target_changed',new Transform(doc).removeMark(from,to,oldLink).addMark(from,to,newLink)],
    ['link_removed',new Transform(doc).removeMark(from,to,oldLink)],
    ['bold_added',new Transform(doc).addMark(from,to,schema.marks.strong.create())],
    ['outside_mark_changed',new Transform(doc).addMark(6,10,schema.marks.strong.create())],
    ['mark_change_reverted',new Transform(doc).removeMark(from,to,oldLink).addMark(from,to,oldLink)]
  ];
  const rows=cases.map(([name,tr])=>{
    const a=tr.mapping.mapResult(from,1),b=tr.mapping.mapResult(to,-1);
    const text=tr.doc.textBetween(a.pos,b.pos,' ');
    const positionGuard=!a.deleted&&!b.deleted&&a.pos===from&&b.pos===to;
    return {name,mappedRange:[a.pos,b.pos],positionGuard,textMatches:text===originalText,
      structuralSliceMatches:sliceMatches(tr.doc,a.pos,b.pos,captured),
      stepMaps:tr.mapping.maps.map(m=>m.ranges.length)};
  });
  const versions=Object.fromEntries(['prosemirror-model','prosemirror-transform','orderedmap']
    .map(name=>[name,JSON.parse(readFileSync(new URL('./node_modules/'+name+'/package.json',import.meta.url))).version]));
  return {versions,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  console.log(JSON.stringify(replay(),null,2));
