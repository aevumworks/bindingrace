import assert from "node:assert/strict";
import test from "node:test";
import {scalarToUtf16,utf16ToScalar} from "./text-offsets.mjs";

test("every span on a finite multilingual set maps to its exact code-unit range",()=>{
  const alphabet=["A","😀","𠀀","e","\u0301"];
  function* words(n,prefix=""){
    if(n===0){yield prefix;return;}
    for(const ch of alphabet)yield* words(n-1,prefix+ch);
  }
  let spans=0;
  for(let n=0;n<=4;++n)for(const text of words(n)){
    const chars=Array.from(text);
    for(let from=0;from<=n;++from)for(let to=from;to<=n;++to){
      const s=scalarToUtf16(text,from,to);
      assert.equal(text.slice(s.from,s.to),chars.slice(from,to).join(""));
      assert.deepEqual(utf16ToScalar(text,s.from,s.to),{from,to});
      ++spans;
    }
  }
  assert.equal(spans,10791);
});

test("invalid and split-surrogate spans fail",()=>{
  assert.throws(()=>utf16ToScalar("A😀B",2,3),RangeError);
  assert.throws(()=>scalarToUtf16("A😀B",4,4),RangeError);
  assert.throws(()=>scalarToUtf16("A😀B",2,1),RangeError);
  assert.throws(()=>scalarToUtf16("\ud83d",0,1),TypeError);
});
