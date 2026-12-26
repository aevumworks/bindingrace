/** Explicit structural precondition for a trusted captured ProseMirror slice. */
import {Slice} from 'prosemirror-model';

function nonemptySlice(doc, from, to) {
  if (!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<=from||to>doc.content.size)
    throw new RangeError('expected a valid nonempty document range');
  return doc.slice(from,to);
}

export function captureSlice(doc,from,to) {
  const selected=nonemptySlice(doc,from,to);
  // Serialize/parse so later mutations of caller-owned attribute objects
  // cannot retroactively change a previously captured JSON value.
  return JSON.parse(JSON.stringify(selected.toJSON()));
}

export function sliceMatches(doc,from,to,captured) {
  const current=nonemptySlice(doc,from,to);
  if (!captured || typeof captured!=='object'||Array.isArray(captured))
    throw new TypeError('expected trusted captured nonempty slice JSON');
  // Reconstruct the exact selected structure under the same application
  // schema, then use native fragment/mark equality, not just visible text.
  const expected=Slice.fromJSON(doc.type.schema,captured);
  if (!expected.size) throw new TypeError('empty captured slice');
  return current.eq(expected);
}
