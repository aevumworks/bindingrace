# Reuse one sparse Unicode offset index for a document snapshot

Editors often need to convert many annotation ranges between Unicode
scalar positions and UTF-16 code-unit offsets. Scanning the entire
same immutable snapshot for each range is unnecessary. BindingRace
now exports a reusable sparse index from the existing offset module:

```js
import {createTextOffsetIndex} from './text-offsets.mjs';
const index = createTextOffsetIndex('A🙂雪');
index.scalarToUtf16(1, 2); // {from: 1, to: 3}
index.utf16ToScalar(1, 3); // {from: 1, to: 2}
```

Build once per exact text snapshot and discard it when text changes.
The index stores only supplementary scalar start positions in both
coordinate systems, not a dense map for every character. One initial
linear scan validates well-formed UTF-16 and builds the index; each
endpoint query then uses binary search in O(log(s+1)) time for s
supplementary scalar positions. It refuses offsets inside a surrogate
pair, preserves empty and half-open spans, and uses the prior
1,000,000-code-unit snapshot bound. The original single-query functions
are still exported. This is not grapheme segmentation, editor
document-position mapping or persistent identity across revisions.

## Independent actual benchmark

```sh
node --test text-offset-index.test.mjs text-offsets.test.mjs
node benchmark_offset_index.mjs
```

On Node 24.24.0, an invented 160,000-UTF-16-unit multilingual snapshot
(120,000 scalars), 120 range queries in both directions, median of
three interleaved local runs:

| Method | Median |
|---|---:|
| Previous repeated scans | 290.93 ms |
| Sparse index, including rebuild | 4.60 ms |

The actual ordered output hash is identical, and the indexed run
is approximately 63× faster in this local workload. It is not a
guaranteed speedup for a single lookup, arbitrary text or all machines.

The new tests exhaustively compare every span in a finite corpus of
1,555 multilingual strings, including empty strings, combining marks
and supplementary scalars; every split surrogate is refused. They also
verify the sparse index contains just one supplementary position for
a 200,002-unit mostly-BMP snapshot.

[Raw measured observation](text-offset-index-observed.json).
