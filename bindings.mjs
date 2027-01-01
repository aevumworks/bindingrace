/** Replay reference binding for benign structured editor traces, in document order. */
const methods = new Set(['label_first','catalog_fifo','selection_fifo','explicit']);
const text = x => typeof x === 'string' && x.length > 0;
function unique(rows, identity, note) {
  if (!Array.isArray(rows)) throw new TypeError('expected '+note+' array');
  const out=new Map();
  for (const row of rows) {
    if (!row || !text(row[identity])) throw new TypeError('invalid '+note+' identity');
    if (out.has(row[identity])) throw new TypeError('duplicate '+note+' identity');
    out.set(row[identity],row);
  }
  return out;
}

function append(group,key,value) {
  const values=group.get(key);
  if (values) values.push(value);
  else group.set(key,[value]);
}

export function bind({occurrences,catalog,selections=[]},method) {
  if (!methods.has(method)) throw new TypeError('unknown method');
  const byKey=unique(occurrences,'key','occurrence');
  const byId=unique(catalog,'id','catalog');
  const seen=unique(selections,'key','selection');
  for (const roster of [byKey,byId]) {
    for (const row of roster.values()) {
      if (!text(row.label)) throw new TypeError('expected nonempty labels');
    }
  }
  if (selections.some(row=>!byKey.has(row.key) || !text(row.id)))
    throw new TypeError('invalid selection: unknown occurrence or invalid ID');
  // Explicit selection is the normal CLI path. It never uses label
  // ordering, so do not allocate FIFO groups or scan the same catalog twice.
  if (method==='explicit') return occurrences.map(({key,label})=>{
    const record=seen.get(key);
    return {key,id:record && byId.get(record.id)?.label===label?record.id:null};
  });
  const catalogLists=new Map(), selectedLists=new Map(), positions=new Map();
  for (const row of byId.values()) append(catalogLists,row.label,row.id);
  for (const row of seen.values()) {
    const candidate=byId.get(row.id);
    if (candidate?.label===byKey.get(row.key)?.label) append(selectedLists,candidate.label,row.id);
  }
  return occurrences.map(({key,label})=>{
    let id=null;
    if (method==='label_first') {
      id=catalogLists.get(label)?.[0]??null;
    } else {
      const lists=method==='catalog_fifo'?catalogLists:selectedLists;
      const index=positions.get(label)??0;
      positions.set(label,index+1);
      id=lists.get(label)?.[index]??null;
    }
    return {key,id};
  });
}

/** Assess complete intended snapshots, not only the returned assignments. */
export function score(answers,truth) {
  const expected=unique(truth,'key','truth');
  const returned=unique(answers,'key','answer');
  if (expected.size!==returned.size || [...expected].some(([k,v])=>!returned.has(k) || !text(v.id)))
    throw new TypeError('answers and known truth must use the same occurrence keys');
  const result={slots:truth.length,correct:0,wrong:0,abstained:0,complete:false};
  for (const [key,{id}] of expected) {
    const got=returned.get(key).id;
    if (got===null) result.abstained++;
    else if (!text(got)) throw new TypeError('invalid answer ID');
    else if (got===id) result.correct++;
    else result.wrong++;
  }
  result.complete=result.correct===result.slots;
  return result;
}
