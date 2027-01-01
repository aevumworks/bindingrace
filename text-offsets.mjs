/** Map offsets within one exact, well-formed JavaScript text snapshot.
 * No document structure, grapheme offsets, or occurrence identity is inferred.
 */
function validate(text, from, to) {
  if (typeof text !== "string" || text.length > 1_000_000 || !text.isWellFormed())
    throw new TypeError("require a well-formed text snapshot of at most 1000000 UTF-16 units");
  if (![from,to].every(Number.isSafeInteger) || from < 0 || to < from)
    throw new RangeError("invalid ordered half-open span");
}

export function scalarToUtf16(text, from, to) {
  validate(text, from, to);
  let scalar=0, utf16=0, start, end;
  for (const ch of text) {
    if(scalar===from) start=utf16;
    if(scalar===to) end=utf16;
    ++scalar;
    utf16+=ch.length;
  }
  if(scalar===from) start=utf16;
  if(scalar===to) end=utf16;
  if(start===undefined||end===undefined) throw new RangeError("scalar offset out of bounds");
  return {from:start,to:end};
}

export function utf16ToScalar(text, from, to) {
  validate(text,from,to);
  let scalar=0, utf16=0, start, end;
  for(const ch of text){
    if(utf16===from) start=scalar;
    if(utf16===to) end=scalar;
    ++scalar;
    utf16+=ch.length;
  }
  if(utf16===from) start=scalar;
  if(utf16===to) end=scalar;
  if(start===undefined||end===undefined)
    throw new RangeError("UTF-16 offset out of bounds or inside surrogate pair");
  return {from:start,to:end};
}

/** Build a reusable sparse scalar/UTF-16 index for this immutable snapshot.
 * Stores positions of supplementary scalars only. It never infers
 * grapheme clusters, document structure or identity across revisions.
 */
export function createTextOffsetIndex(text) {
  validate(text,0,0);
  const scalarStarts=[], utf16Starts=[];
  let scalar=0, units=0;
  for (const ch of text) {
    if (ch.length===2) {
      scalarStarts.push(scalar);
      utf16Starts.push(units);
    }
    scalar++;
    units+=ch.length;
  }
  const scalarLength=scalar, utf16Length=units;
  function lowerBound(values,pos) {
    let lo=0,hi=values.length;
    while(lo<hi) {
      const mid=lo+Math.floor((hi-lo)/2);
      if(values[mid]<pos) lo=mid+1;
      else hi=mid;
    }
    return lo;
  }
  function span(from,to,length) {
    if (![from,to].every(Number.isSafeInteger) || from<0 || to<from || to>length)
      throw new RangeError("invalid ordered half-open span");
  }
  function toUtf16(pos) {
    return pos+lowerBound(scalarStarts,pos);
  }
  function toScalar(pos) {
    const n=lowerBound(utf16Starts,pos);
    if(n && utf16Starts[n-1]+1===pos)
      throw new RangeError("UTF-16 offset inside surrogate pair");
    return pos-n;
  }
  return Object.freeze({
    scalarLength,utf16Length,supplementaryScalars:scalarStarts.length,
    scalarToUtf16(from,to) {
      span(from,to,scalarLength);
      return {from:toUtf16(from),to:toUtf16(to)};
    },
    utf16ToScalar(from,to) {
      span(from,to,utf16Length);
      return {from:toScalar(from),to:toScalar(to)};
    }
  });
}
