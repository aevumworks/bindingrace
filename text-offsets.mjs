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
