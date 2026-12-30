/** Resolve only explicitly unambiguous pairs of concurrent endpoint moves. */
export function planMoves(ids, moves) {
  if (!Array.isArray(ids)||ids.length<2||ids.length>4096||
      ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length||
      !Array.isArray(moves)||moves.length!==2||
      moves.some(m=>!m||!ids.includes(m.id)||!['front','back'].includes(m.end)))
    throw new TypeError('distinct baseline IDs and two explicit endpoint moves required');
  const [a,b]=moves;
  if (a.id===b.id && a.end!==b.end)
    return {resolved:false,reason:'competing_destinations',ids:null};
  if (a.id!==b.id && a.end===b.end)
    return {resolved:false,reason:'competing_endpoint_order',ids:null};
  const selected=new Set(moves.map(m=>m.id));
  const rest=ids.filter(id=>!selected.has(id));
  const front=moves.find(m=>m.end==='front')?.id;
  const back=moves.find(m=>m.end==='back')?.id;
  return {resolved:true,reason:null,ids:[...(front===undefined?[]:[front]),...rest,...(back===undefined?[]:[back])]};
}
