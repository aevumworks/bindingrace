/** Narrow helper for trusted mention captures in a Y.Array<Y.Map>. */
import * as Y from 'yjs';

const MAX_MENTIONS=10_000;
const MAX_POSITION_BYTES=1024;
const MAX_FIELD_UNITS=10_000;
const present=value=>typeof value==='string'&&value.length>0&&value.length<=MAX_FIELD_UNITS;

function liveRows(array){
  if(!(array instanceof Y.Array)||!array.doc||array.length>MAX_MENTIONS)
    throw new TypeError('integrated bounded mention array required');
  const rows=array.toArray();
  for(const row of rows) {
    if(!(row instanceof Y.Map)||!present(row.get('key'))||!present(row.get('id'))
        ||!(row.get('label') instanceof Y.Text)||row.get('label').length>MAX_FIELD_UNITS)
      throw new TypeError('expected mention maps with nested labels');
  }
  return rows;
}

export function captureNestedMention(array,index){
  const rows=liveRows(array);
  if(!Number.isInteger(index)||index<0||index>=rows.length)throw new RangeError('invalid mention index');
  const row=rows[index],key=row.get('key'),id=row.get('id'),label=row.get('label');
  if(rows.filter(candidate=>candidate.get('key')===key).length!==1)
    throw new TypeError('ambiguous occurrence key');
  const position=Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(label,0,0));
  if(position.length>MAX_POSITION_BYTES)throw new TypeError('relative position too large');
  return {position,key,id,label:label.toString()};
}

/** Revalidate against the current live array. No fallback to a matching key. */
export function resolveNestedMention(array,capture){
  let rows,absolute;
  try{
    rows=liveRows(array);
    if(!(capture?.position instanceof Uint8Array)||capture.position.length>MAX_POSITION_BYTES
        ||!present(capture.key)||!present(capture.id)||typeof capture.label!=='string'
        ||capture.label.length>MAX_FIELD_UNITS)return {status:'unavailable'};
    absolute=Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(capture.position),array.doc);
  }catch{return {status:'unavailable'};}
  const matchingType=absolute?rows.filter(row=>row.get('label')===absolute.type):[];
  if(matchingType.length!==1)return {status:'detached'};
  const target=matchingType[0];
  if(target.get('key')!==capture.key||target.get('id')!==capture.id
      ||target.get('label').toString()!==capture.label)return {status:'changed'};
  if(rows.filter(row=>row.get('key')===capture.key).length!==1)return {status:'ambiguous'};
  return {status:'matched',index:rows.indexOf(target),key:capture.key,id:capture.id};
}
