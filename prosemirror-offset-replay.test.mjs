import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import test from "node:test";
const installed=["prosemirror-model","prosemirror-transform","orderedmap"].every(name=>
  existsSync(new URL("./node_modules/"+name,import.meta.url)));
test("actual ProseMirror text-node edit with scalar vs UTF16 position",{
  skip:installed?false:"install pinned optional ProseMirror dependencies",
},async()=>{
  const {replay}=await import("./prosemirror-offset-replay.mjs");
  const result=replay();
  assert.equal(result.rawMatches,2);
  assert.equal(result.malformedRaw,3);
  assert.equal(result.correctedMatches,6);
  const last=result.rows.at(-1);
  assert.equal(last.rawWellFormed,true);
  assert.equal(last.rawMatches,false);
});
