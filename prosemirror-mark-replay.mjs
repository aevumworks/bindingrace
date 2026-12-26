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
// Application-specific language contract, not ProseMirror inheritance.
// The editor action needs the selected structure plus effective language.
const contextSchema=new Schema({nodes:{
  doc:{content:'paragraph+',attrs:{language:{default:'en'}}},
  paragraph:{content:'text*',attrs:{language:{default:null},presentation:{default:'plain'}}},
  text:{}
}});

function effectiveLanguage(doc,from,to){
  const a=doc.resolve(from),b=doc.resolve(to);
  if(!a.sameParent(b)||a.parent.type.name!=='paragraph')
    throw new RangeError('fixture requires one paragraph selection');
  const language=a.parent.attrs.language??doc.attrs.language;
  if(typeof language!=='string'||!language)
    throw new TypeError('fixture language is unavailable');
  return language;
}

export function replayLanguageContext(){
  const doc=contextSchema.node('doc',{language:'en'},[
    contextSchema.node('paragraph',null,[contextSchema.text('Plan')]),
    contextSchema.node('paragraph',null,[contextSchema.text('Tail')])
  ]);
  const start=1,end=5,sibling=doc.child(0).nodeSize;
  const captured=captureSlice(doc,start,end);
  const inclusive=doc.slice(start,end,true);
  const language=effectiveLanguage(doc,start,end);
  const cases=[
    ['unchanged',new Transform(doc)],
    ['sibling_language_changed',new Transform(doc).setNodeAttribute(sibling,'language','fr')],
    ['presentation_changed',new Transform(doc).setNodeAttribute(0,'presentation','compact')],
    ['equivalent_override',new Transform(doc).setNodeAttribute(0,'language','en')],
    ['selected_language_changed',new Transform(doc).setNodeAttribute(0,'language','fr')],
    ['root_language_changed',new Transform(doc).setDocAttribute('language','fr')]
  ];
  return cases.map(([name,tr])=>{
    const a=tr.mapping.mapResult(start,1),b=tr.mapping.mapResult(end,-1);
    const positionGuard=!a.deleted&&!b.deleted&&a.pos===start&&b.pos===end;
    const structuralSliceMatches=sliceMatches(tr.doc,a.pos,b.pos,captured);
    const parentInclusiveMatches=tr.doc.slice(a.pos,b.pos,true).eq(inclusive);
    const currentLanguage=effectiveLanguage(tr.doc,a.pos,b.pos);
    return {name,mappedRange:[a.pos,b.pos],positionGuard,structuralSliceMatches,
      parentInclusiveMatches,effectiveLanguage:currentLanguage,
      contextPrecondition:positionGuard&&structuralSliceMatches&&currentLanguage===language,
      stepMaps:tr.mapping.maps.map(m=>m.ranges.length)};
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  console.log(JSON.stringify({...replay(),languageContext:replayLanguageContext()},null,2));
