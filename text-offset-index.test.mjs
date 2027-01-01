import test from 'node:test';
import assert from 'node:assert/strict';
import {createTextOffsetIndex,scalarToUtf16,utf16ToScalar} from './text-offsets.mjs';

test('sparse reusable index agrees with independent original mappings on every boundary',()=>{
  const alphabet=['a','雪','🙂','e','\u0301','𐐷'];
  const texts=[''];
  for(let n=0;n<4;n++){
    const preceding=texts.filter(t=>[...t].length===n);
    for(const t of preceding)for(const ch of alphabet)texts.push(t+ch);
  }
  for(const t of texts){
    const index=createTextOffsetIndex(t);
    const n=[...t].length;
    assert.equal(index.scalarLength,n);assert.equal(index.utf16Length,t.length);
    for(let a=0;a<=n;a++)for(let b=a;b<=n;b++){
      const forward=index.scalarToUtf16(a,b);
      assert.deepEqual(forward,scalarToUtf16(t,a,b));
      assert.deepEqual(index.utf16ToScalar(forward.from,forward.to),{from:a,to:b});
      assert.deepEqual(index.utf16ToScalar(forward.from,forward.to),utf16ToScalar(t,forward.from,forward.to));
    }
    for(let i=1;i<t.length;i++)if(t.charCodeAt(i)>=0xdc00&&t.charCodeAt(i)<=0xdfff)
      assert.throws(()=>index.utf16ToScalar(i,i),RangeError);
  }
});

test('index is immutable, no invalid endpoint rounding',()=>{
  const idx=createTextOffsetIndex('a🙂雪');
  assert.ok(Object.isFrozen(idx));
  for(const [a,b] of [[-1,0],[2,1],[0,4],[1.5,2],[NaN,2]])
    assert.throws(()=>idx.scalarToUtf16(a,b),RangeError);
  assert.throws(()=>idx.utf16ToScalar(2,3),RangeError);
  assert.throws(()=>createTextOffsetIndex('\ud800'),TypeError);
});

test('large mostly-BMP snapshot stores only supplementary positions',()=>{
  const idx=createTextOffsetIndex('a'.repeat(100000)+'🙂'+'雪'.repeat(100000));
  assert.equal(idx.supplementaryScalars,1);
  assert.deepEqual(idx.scalarToUtf16(100000,100001),{from:100000,to:100002});
  assert.deepEqual(idx.utf16ToScalar(100002,200002),{from:100001,to:200001});
});
