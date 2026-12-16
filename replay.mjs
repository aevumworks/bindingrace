import {bind,score} from './bindings.mjs';

const occurrences=[{key:'left',label:'Plan'},{key:'right',label:'Plan'}];
const assignment = reversed => [
  {key:'left',id:reversed?'B':'A'},{key:'right',id:reversed?'A':'B'}
];
const methods=['label_first','catalog_fifo','selection_fifo','explicit'];

const cases=[];
for (const intentReversed of [false,true]) {
  // Truth comes from the fixture intent, not output of any binder.
  const truth=assignment(intentReversed);
  for (const catalogReversed of [false,true]) {
    const catalog=(catalogReversed?['B','A']:['A','B']).map(id=>({id,label:'Plan'}));
    for (const selectionReversed of [false,true]) {
      const selections=selectionReversed?[...truth].reverse():truth;
      cases.push({occurrences,catalog,selections,truth});
    }
  }
}
const totals=Object.fromEntries(methods.map(method=>[method,{complete:0,correct:0,wrong:0,abstained:0}]));
for (const fixture of cases) {
  const {truth,...inputs}=fixture;
  for (const method of methods) {
    const got=score(bind(inputs,method),truth);
    for (const key of Object.keys(totals[method])) totals[method][key]+=Number(got[key]);
  }
}
const unlabeled={occurrences,catalog:[{id:'A',label:'Plan'},{id:'B',label:'Plan'}],multiset:['A','B']};
const independentPairs=[{observed:unlabeled,possibleIntentAssignments:[assignment(false),assignment(true)],
  explicitWithoutSelections:bind({...unlabeled,selections:[]},'explicit')}];
if (totals.explicit.complete!==8 || totals.explicit.wrong!==0 ||
    independentPairs[0].explicitWithoutSelections.some(({id})=>id!==null)) {
  throw new Error('unexpected identity calibration');
}
console.log(JSON.stringify({cases:cases.length,totalOccurrencesPerMethod:2*cases.length,
  totals,indistinguishableWithoutOccurrenceProvenance:independentPairs},null,2));
