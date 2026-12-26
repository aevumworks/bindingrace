/** Actual local ProseMirror edits with scalar vs UTF-16 text-node offsets. */
import {Schema} from "prosemirror-model";
import {Transform} from "prosemirror-transform";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {scalarToUtf16} from "./text-offsets.mjs";

const schema = new Schema({nodes:{doc:{content:"paragraph+"},paragraph:{content:"text*"},text:{}}});
const fixtures=["AB","A😀B","A𠀀B","A👩‍💻B","Ae\u0301B","A😀e\u0301B"];

export function replay() {
  const rows=fixtures.map(text=>{
    const doc=schema.node("doc",null,[schema.node("paragraph",null,schema.text(text))]);
    const from=Array.from(text).length-1;
    const target=scalarToUtf16(text,from,from+1);
    // Position 1 is the start of this authored single paragraph/text node.
    const raw=new Transform(doc).replaceWith(1+from,2+from,schema.text("X")).doc.textContent;
    const corrected=new Transform(doc).replaceWith(1+target.from,1+target.to,schema.text("X")).doc.textContent;
    const expected=text.slice(0,-1)+"X";
    return {text,scalarOffset:from,utf16Offset:target.from,raw,rawWellFormed:raw.isWellFormed(),
      rawUtf8RoundTrip:Buffer.from(raw).toString("utf8"),corrected,expected,
      rawMatches:raw===expected,correctedMatches:corrected===expected};
  });
  const versions=Object.fromEntries(["prosemirror-model","prosemirror-transform","orderedmap"]
    .map(name=>[name,JSON.parse(readFileSync(new URL("./node_modules/"+name+"/package.json",import.meta.url))).version]));
  return {node:process.version,versions,rows,
    rawMatches:rows.filter(x=>x.rawMatches).length,
    malformedRaw:rows.filter(x=>!x.rawWellFormed).length,
    correctedMatches:rows.filter(x=>x.correctedMatches).length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  console.log(JSON.stringify(replay(),null,2));
