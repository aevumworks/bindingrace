import {pathToFileURL} from 'node:url';

// All keystrokes precede all responses. Returning to the first query (ABA)
// need not return the same result, e.g. after a catalog update.
const queries = ['a', 'ab', 'a'];
const fixtures = {
  distinct: [['A', 'Azure'], ['B', 'Abbey'], ['C', 'Amber']],
  sameLabel: [['A', 'Abbey'], ['B', 'Abbey'], ['C', 'Abbey']],
  identical: [['B', 'Abbey'], ['B', 'Abbey'], ['B', 'Abbey']],
  clear: [['A', 'Azure'], ['B', 'Abbey'], ['C', 'Amber']]
};
const policies = {
  last_response: () => true,
  query_only: (reply, intent) => reply.query === intent.query,
  revision: (reply, intent) => reply.rev === intent.rev
};
export const orders = [[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1]];

export function replay(order, policy, fixture = 'distinct') {
  if (!Array.isArray(order) || order.length !== 3 || ![1,2,3].every(n => order.includes(n)))
    throw new TypeError('expected a permutation of 1,2,3');
  if (!Object.hasOwn(policies, policy) || !Object.hasOwn(fixtures, fixture))
    throw new TypeError('unknown policy or fixture');
  const replies = fixtures[fixture].map(([id,label], i) =>
    ({rev:i+1, query:queries[i], id, label}));
  // Clear advances the revision even though it issues no new request.
  const intent = fixture === 'clear' ? {rev:4, query:''} : replies[2];
  let shown;
  const accepted = [];
  for (const n of order) {
    const reply = replies[n-1];
    if (policies[policy](reply, intent)) {
      shown = reply;
      accepted.push(n);
    }
  }
  return {
    accepted,
    staleSource: !!shown && shown.rev !== intent.rev,
    visibleLabelDiff: shown?.label !== intent.label,
    suggestionIdDiff: shown?.id !== intent.id
  };
}

export function summary() {
  const totals = {};
  for (const fixture of Object.keys(fixtures)) {
    totals[fixture] = {};
    for (const policy of Object.keys(policies)) {
      const counts = {staleSource:0, visibleLabelDiff:0, suggestionIdDiff:0};
      for (const order of orders) {
        const result = replay(order, policy, fixture);
        for (const key of Object.keys(counts)) counts[key] += Number(result[key]);
      }
      totals[fixture][policy] = counts;
    }
  }
  return {queries, ordersPerCell:orders.length,
    endpoint:'Final suggestion after all replies. Clear expects no suggestion. No selection or binding measured.',
    totals};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(summary(), null, 2));
