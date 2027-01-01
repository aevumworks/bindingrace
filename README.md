# BindingRace

**Someone picked two documents named Plan. The text says @Plan twice.
Which one did they pick first in the document?**

A reference can point to the wrong item even when every displayed label
is correct. BindingRace is a dependency-free offline test harness for
that correctness question. It separates **which search results were
shown** from **which stable item ID was attached to each occurrence**.

## Try it on a captured editor event

From this checkout with Node.js 24, with no package install or network:

```sh
node bind-cli.mjs examples/trace.json
```

Expected JSON:

```json
[{"key":"left","id":"B"},{"key":"right","id":"A"}]
```

Both occurrences display `@Plan`. The right occurrence was selected
first and points to A, but output is in **document order**, not event
order. To try a missing record, copy [examples/trace.json](examples/trace.json)
and remove the selection with `"key":"left"`. Re-run using your copy:
the left entry becomes `{"key":"left","id":null}`, not A.

To check your own trace, export UTF-8 JSON and pass its path:

- `occurrences`: in document order, one `{key, label}` per reference.
  A key identifies the editor occurrence, not the displayed text or a
  revision-independent character offset.
- `catalog`: one `{id, label}` per distinct item in the snapshot.
- `selections`: optional `{key, id}` records linking the editor occurrence
  to its picked item ID. Record at most one per occurrence; if your
  trace logs replacements, resolve those events before exporting.
  The CLI does not guess from the order of these records.

Use nonempty strings, unique occurrence keys and unique catalog IDs.
A missing selection, missing catalog ID or label mismatch produces
`id: null`; malformed traces exit nonzero. The CLI checks a supplied
snapshot and does not infer selections from rendered text.

To reproduce the investigation instead of checking one trace:

```sh
node --test
node replay.mjs | diff -u observed-binding.json -
node async-replay.mjs
```

### Large explicit-binding traces

Explicit lookup needs only stable occurrence, catalog and selection identities.
It now skips building unused label FIFO groups, while validating all three
rosters as before. The three experimental label-based baselines still
construct their previous groups. Document order, unresolved records and
every returned binding remain unchanged.

On local Node 24.24 with 250,000 invented occurrences/catalog items,
separate process peak RSS for the ordinary explicit path fell from
280,872 to 232,144 KiB with unique labels (about 17% lower), and
261,656 to 231,088 KiB with 128 repeated labels (about 12% lower).
Two measured timing comparisons varied with the local runtime; the
primary result is memory, not a claimed universal speedup. In both
cases the complete serialized binding roster had the same SHA-256:
`254cba51f970d19256505ea319b632f7e4a42e53262f7e3e21684e82cd2266fe`.
Peak RSS includes the invented inputs and process overhead.

To reproduce using the trusted baseline at
`b2ce2151c4f373902ab04976421684513ee9a233`:
```sh
node benchmark_binding_memory.mjs /path/to/baseline/bindings.mjs
```
An additional 400 seeded traces compare all four methods with an
independent ordered-list implementation, including stale selections,
Unicode labels, intentional reuse and reordered rosters. Invalid
unused rosters remain invalid for every method.

## Same observation, opposite intent

Fix the visible document `@Plan / @Plan`, the catalog order `[A,B]`
(two distinct Plan documents), and the set of selected IDs `{A,B}`.
The left reference might be A and the right B, or the opposite.
After dropping the selection-to-occurrence mapping, both observations
are identical. A deterministic full guess cannot be correct in both.
For `k` indistinguishable occurrences with each catalog ID used once,
there are `k!` possible assignments. This is a counting result for that
model, not an estimate of how often users pick duplicates.

Eight fixture cells cross independent left/right intent, catalog order,
and event order. Label-first never gets a complete document right.
Catalog-order and selection-order FIFO each get four of eight complete
documents right. The occurrence-bound record gets eight of eight.
Report wrong slots, abstentions, and whole-document accuracy separately:
an implementation that refuses everything has no wrong bindings but
offers no coverage.

The candidate stable-binding rule takes a recorded `{key,id}` for
each occurrence and binds only when both the ID and label still agree
with the supplied snapshot. Missing receipts (e.g. pasted plain text)
or stale IDs remain unresolved; no label fallback. IDs may be reused
in distinct occurrences. The demo assumes the editor records the
correct occurrence event and gives occurrences unique keys. It does
not recover missing provenance or implement merge/edit semantics,
and reusing a key across revisions is not safe.

## Why replay ordering separately?

Asynchronous search-result order is a separate axis. A last-response-wins
picker can show an outdated result list even when each eventual pick is
correctly bound to an item. Checking request identity before updating
the list prevents that class of stale update in this model, but does
not make labels unique. Equal payloads can hide stale provenance,
so displayed list equality alone is not a complete trace audit.

These are local, deterministic editor/transport-free controls, not
real-user failure frequencies or a new UI security mechanism. In a real
test, collect request start/response IDs, the chosen item ID, an editor
occurrence ID that survives permitted edits, and a final serialized
snapshot. Don't treat request timing or catalog sort order as intent.

## Experiment: same query string, different request

For three overlapping searches `a → ab → a`, the six response orders
have final stale provenance counts of **4/6** (last response wins),
**3/6** (compare the query string only), and **0/6** (compare request
revision). Comparing the query fails when search returns to the original
string. In an equal-label control, final visible labels never differ even
when the underlying suggestion ID differs. In an equal-payload control,
old provenance alone does not imply a wrong result. Clearing the input
also invalidates outstanding replies in the revision model. The report
is reproducible with:

```sh
node async-replay.mjs | diff -u observed-async.json -
```

Stable IDs are already commonplace; for example, the
[Tiptap Mention extension](https://tiptap.dev/docs/editor/extensions/nodes/mention)
documents storing an ID separately from rendering the label.
The contribution here is the indistinguishability witness, multiple
implementation baselines, and executable comparison of independent orders.

A source motivation is [Linger #1532](https://github.com/simplexai-labs/linger/pull/1532),
which concerns pasted room-document references and duplicate visible titles.
The fixed model above is deliberately more general; its fixture results do
not establish that the upstream UI exhibits the same counts or that a patch
has merged.

## Pinned real source probe: react-select

The optional probe uses four hash-checked files at
[react-select 4b69480](https://github.com/JedWatson/react-select/tree/4b6948078684bee394e09dd8e7cdc2d7f89e0fad).
It executes selected upstream functions and callback bodies with controlled
state slots, without shipping upstream code or mounting React. The cold-cache
and clear controls agree for all six schedules. A separate **warm-cache**
sequence (successful `a`, start `ab`, return to cached `a`, let `ab`
finish late) leaves the callback state with typed input `a` but loaded
input `ab`. This reproduces a difference in loaded state, not
a React/DOM trace or proof that an end user picked the wrong option.

The option-identity control finds that default value-based selection stays
with A across a reordered list; overriding identity to use the label makes
two distinct Plan options count as selected. Reusing the focused object
preserves the Enter target on reorder, whereas cloning option objects can
change that target even when labels are distinct. Focus and selection
are distinct mechanisms, not an inevitable duplicate-name error.

```sh
git clone https://github.com/JedWatson/react-select.git /tmp/bindingrace-react-select
git -C /tmp/bindingrace-react-select checkout --detach 4b6948078684bee394e09dd8e7cdc2d7f89e0fad
node react-select-probe.mjs /tmp/bindingrace-react-select | diff -u observed-react-select.json -
```

Run with Node 24 or a version providing `stripTypeScriptTypes`; no
dependencies are installed. The executable code slices are fetched from
the pinned source checkout, not redistributed in this repository.

## Pinned Linger paste-handler replay

An independent replay executes the exact paste and token logic from the
base and two public patch heads, with hash-checked source and small stubs
for React wiring, link parsing and the clipboard.

- Paste document B named Notes when only B is known. Expand the catalog to
  include A, also named Notes, and paste A. The base then holds text
  `@Notes @Notes` and only A's reference record: the test's token lookup
  reads both as A. The pinned heads of [#1532](https://github.com/simplexai-labs/linger/pull/1532)
  and [#1547](https://github.com/simplexai-labs/linger/pull/1547) keep B then A.
- With both documents in the catalog from the start, **merely
  permuting the catalog is not enough**: base and both patch heads
  preserve B then A. The tested difference is catalog information arriving
  between two pastes, not any refresh or sort reordering.
- Only the synchronous known-document branch and immediate draft references
  are observed. No browser, real paste, send, network, or current main-branch
  behavior is claimed. Pinned patch outputs do not imply merge.

Get the source files without vendoring them:

```sh
base=apps/web/src/features/rooms/chat
for sha in 9d48448a2a4ccfc5f6c70f769ed28fbc7a6e3991 5cf748b52059a8e9318395e9d9ce65b2c12d8e51 1e6f40cd283a6c601483ab9d68fd0725bac7a38a; do
  mkdir -p "/tmp/bindingrace-linger/$sha/$base"
  for name in message-composer-references.ts use-composer-document-paste.ts; do
    curl -fL "https://raw.githubusercontent.com/simplexai-labs/linger/$sha/$base/$name" \
      -o "/tmp/bindingrace-linger/$sha/$base/$name"
  done
done
node linger-paste-probe.mjs /tmp/bindingrace-linger | diff -u observed-linger.ndjson -
```

For react-select, the warm-cache and focus behaviors have prior public
reports ([#4645](https://github.com/JedWatson/react-select/issues/4645)
and [#4432](https://github.com/JedWatson/react-select/issues/4432)).
The value of the replay is the matched controls, not a claim of first discovery.

## Actual ProseMirror edit mapping: an offset is not an occurrence ID

A separate optional replay uses real
[prosemirror-model 1.25.1](https://www.npmjs.com/package/prosemirror-model/v/1.25.1)
and [prosemirror-transform 1.10.5](https://www.npmjs.com/package/prosemirror-transform/v/1.10.5).
It builds a small document with two atomic mention nodes carrying
distinct occurrence keys, both labelled Plan. No React or browser
mount is required.

```sh
npm install --no-save --no-package-lock --ignore-scripts prosemirror-model@1.25.1 prosemirror-transform@1.10.5 orderedmap@2.1.1
node prosemirror-mapping-replay.mjs
node --test prosemirror-mapping-replay.test.mjs
```

Use a disposable checkout for the optional dependencies. The ordinary
offline harness remains dependency-free. Actual Node 24.24.0 results:

| Edit of first occurrence A | Raw offset | Mapped, left association | Mapped, right association (ignoring deletion) | Guarded occurrence |
| --- | --- | --- | --- | --- |
| Unchanged | A | A | A | A |
| Insert emoji at A's start | unresolved | unresolved | A | A |
| Insert C (same label) at A's start | C | C | A | A |
| Replace A with C (same label) | C | C | C | unresolved |
| Replace A with same item, new occurrence | new | new | new | unresolved |

The real mapping moves A's start from 1 to 3 for the emoji insertion,
and to 2 for insertion of an atomic mention. Right-associated mapping
marks both replacement cases deleted even while the mapped position
has a plausible mention. The guarded control checks deletion and the
captured occurrence key and item ID, instead of accepting any same-label
node at a mapped position. The second original occurrence B remains
correctly mapped in all five scenarios.

Relative to the independently declared desired outcomes, the four
strategies match 1/5, 1/5, 3/5 and 5/5 cases; the guarded one has three
correct surviving bindings and two correct abstentions. This is a small
authored editor-model counterexample, not real-user error frequencies,
a ProseMirror defect, or a claim that right association always matches
the application intent. Applications have to define what constitutes
the same occurrence, record its identity, and choose how edits map it.
The optional test does not install dependencies automatically.

## Actual ProseMirror scalar offsets are not UTF-16 positions
[Reusable sparse text-offset index](TEXT-OFFSET-INDEX.md): build once for repeated range queries on the same immutable snapshot.

A selection produced by an agent or text tool may be measured in
Unicode scalar values, while JavaScript text positions count UTF-16
code units. This is separate from revision mapping or occurrence
identity. A wrong unit may change the selected text even when the
document revision has not changed.

The [actual local replay](prosemirror-offset-replay.mjs) uses the same
pinned ProseMirror packages above, one authored paragraph with one
text node, and a half-open scalar span covering its final "B". Both
the raw and converted spans are used in real replaceWith transactions.
Node 24.24.0, prosemirror-model 1.25.1, prosemirror-transform 1.10.5:

| Text fixture | Scalar start | UTF-16 start | Raw scalar-as-position edit |
| --- | ---: | ---: | --- |
| AB | 1 | 1 | correct |
| A😀B | 2 | 3 | leaves isolated surrogate |
| A𠀀B | 2 | 3 | leaves isolated surrogate |
| A👩‍💻B | 4 | 6 | leaves isolated surrogate |
| Ae + combining acute + B | 3 | 3 | correct |
| A😀e + combining acute + B | 4 | 5 | replaces accent, leaves B |

The numeric offsets are relative to the text node, not ProseMirror's
document structure. In the first three malformed cases, an ordinary
UTF-8 encoding replaces the surviving isolated surrogate with U+FFFD.
The last incorrect edit is still well-formed Unicode; validity alone
cannot detect its wrong selection. Converted offsets replace the B in
all six actual fixtures.

```js
import {scalarToUtf16, utf16ToScalar} from "./text-offsets.mjs";
const range = scalarToUtf16("A😀B", 2, 3); // {from: 3, to: 4}
utf16ToScalar("A😀B", range.from, range.to); // {from: 2, to: 3}
```

The converter accepts half-open spans of the **exact same** well-formed
text snapshot, up to 1,000,000 UTF-16 units, and refuses a UTF-16
boundary inside a surrogate pair. It does not infer grapheme-cluster
intent, text-node location, inline atom positions, paragraph
structure, revision or occurrence identity. Bind the text node and
revision separately before applying any edit. The optional replay's
known text-node start is 1; this is not a universal document offset.
No editor defect is asserted.

```sh
node prosemirror-offset-replay.mjs
node --test text-offsets.test.mjs prosemirror-offset-replay.test.mjs
```

The native ProseMirror test needs the pinned optional dependencies
listed above. The dependency-free offset test compares all 10,791
half-open spans over strings of length 0–4 from five authored scalar
values with an independent array-of-code-points slice and round trip.

## Actual structured copy can duplicate an occurrence key

The offset guard above checks the mapped original occurrence. It does
not establish that the same key is globally unique: a structured copy
may carry the original node's attributes. The optional replay uses the
same pinned ProseMirror packages and real `Slice.toJSON`,
`Slice.fromJSON` and `Transform.replaceRange` operations, without
mounting a browser or handling clipboard data.

```sh
node prosemirror-copy-identity-replay.mjs
node --test prosemirror-copy-identity-replay.test.mjs
```

On a document with two Plan references A and B, copying A before the
original produces two occurrences with key "left" and item A. The
native mapping still correctly tracks the original at position 2; a
lookup for the first matching key finds the **copy** at position 1.
Inserting after the original keeps its position 1 but still duplicates
the key. The existing BindingRace explicit binder rejects both
ambiguous snapshots, as intended.

| Fixture | Mapped original passes local key guard | Global uniqueness | Binding of new copy |
|---|---|---|---|
| Original | yes | yes | not applicable |
| Copy before | yes | no | snapshot refused |
| Copy after | yes | no | snapshot refused |
| Copy with a fresh occurrence key | yes | yes | unresolved without selection receipt |
| Fresh occurrence key and explicit trusted copy record | yes | yes | A |

The last two controls are application-defined toy operations. Do not
infer a trustworthy selection record solely from copied node attributes:
the application's trusted copy semantics must establish that intent.
Rekeying alone restores uniqueness but does not supply the missing
provenance. Moves, undo, collaborative history, external clipboard
parsing, and actual UI behavior are not tested, and this is not a
ProseMirror defect claim.

## Native mark-only edits preserve text and offsets, not selected structure

With the same pinned ProseMirror packages, a pending operation on a link
may encounter a different link target even when its mapped range and
selected visible text are unchanged. Native `removeMark` and `addMark`
steps need not map any positions. A structural precondition is useful
when the operation depends on formatting or link attributes.

```sh
node prosemirror-mark-replay.mjs
node --test prosemirror-mark-replay.test.mjs
```

Actual Node 24.24.0 / ProseMirror 1.25.1 and 1.10.5, an invented
paragraph containing a link with text "Plan" and a separate tail:

| Edit | Same mapped range (1–5) and visible text | Native slice equality |
| --- | --- | --- |
| No change | yes | yes |
| Change link target | yes | no |
| Remove link | yes | no |
| Add bold inside selection | yes | no |
| Add bold only outside selection | yes | yes |
| Remove and restore identical link | yes | yes |

All mark-step position maps are empty. No destination was accessed.
The optional helper captures trusted JSON-compatible slice content under
the application schema, then reconstructs and compares it using native
`Slice.eq`, including mark attributes:

```js
import {captureSlice, sliceMatches} from "./prosemirror-slice-guard.mjs";
const captured = captureSlice(originalDoc, from, to);
// First map the original range, verify its occurrence and current identity.
const contentStillMatches = sliceMatches(currentDoc, mappedFrom, mappedTo, captured);
```

This is an additional structural precondition, **not** a replacement for
revision mapping, stable occurrence identity, schema/version agreement,
or a trusted selection receipt. The restored-link control intentionally
passes: equality does not establish edit history, same occurrence,
ancestor context or authorization. Keep captures immutable and within the
same application schema; do not use this as an untrusted JSON admission
or URL safety check. The optional replay has no browser, clipboard,
collaboration or model API dependency.

### Add only the context the pending action actually depends on

The same native replay now includes a separate, application-defined
language precondition. For the invented two-paragraph fixture, the
effective language is the selected paragraph's explicit override, or
the document-root default. ProseMirror itself does not implement this
inheritance rule; the application declares it.

Actual `setNodeAttribute` and `setDocAttribute` steps have empty
position maps. Each case keeps range 1–5 and ordinary native slice
equality. The diagnostic `doc.slice(from,to,true)` also includes the
enclosing paragraph's structure, but does not capture the root node's
attributes.

| Edit | Ordinary slice equal | Parent-inclusive slice equal | Declared language precondition |
| --- | --- | --- | --- |
| No change | yes | yes | pass |
| Sibling paragraph language change | yes | yes | pass |
| Selected paragraph presentation change | yes | no | pass |
| Explicit override equal to inherited language | yes | no | pass |
| Selected paragraph effective language en → fr | yes | no | revalidate |
| Root fallback language en → fr | yes | yes | revalidate |

The language-dependent action accepts the four irrelevant/equivalent
cases and requires revalidation in the two changed-meaning cases.
Parent-inclusive equality would both reject two harmless edits and
miss the changed root fallback. The lesson is to capture explicitly
declared effective dependencies, not to hash the whole ancestor tree
or invalidate on every edit. The example checks one authored
single-paragraph selection and a declared language value; it is not
a general context extractor, language detector, permission check,
or proof that a translation/edit is safe. Other actions require their
own context contract and the separate occurrence/identity checks above.

## Actual Yjs relative positions survive deletions without preserving target identity

A collaborative editor may receive an agent's pending reference action
after edits arrive from another replica. Yjs
[relative positions](https://docs.yjs.dev/api/relative-positions)
track positions across document changes; they are not an application
occurrence or selection receipt.

The optional replay uses actual Yjs 13.6.27 encoded document updates,
state vectors, and encoded/decoded relative positions between separate
documents. Each invented mention is a Y.Map holding an occurrence key,
item ID, and displayed label. It checks the converged data on both
replicas and compares the captured target with the newly resolved slot.

```sh
npm install --no-save --no-package-lock --ignore-scripts yjs@13.6.27 lib0@0.2.121 isomorphic.js@0.2.5
node yjs-relative-identity-replay.mjs
node --test yjs-relative-identity-replay.test.mjs
```

| Remote edit | Right-associated resolved key | Left-associated resolved key | Right guard accepts? |
| --- | --- | --- | --- |
| Unchanged | left | left | yes |
| Insert C before A | left | extra | yes |
| Insert C after A | left | left | yes |
| Delete A | right | right | no |
| Replace A with C | right | extra | no |
| Replace A with same item, fresh occurrence | right | new-left | no |
| Duplicate original key | left | left | no |
| Delete A, append a record with its old key | right | right | no |
| Change selected item's ID | left | left | no |
| Change selected visible label | left | left | no |

All but the last case retain the expected displayed label at the
right-associated position. The guard accepts three independently
expected surviving cases, requiring the same key, item ID and label
and a unique occurrence key. It does not search for an alternative
target after deletion. A legitimate application-defined move may
require a separate trusted move receipt; simply reusing the old key
is not sufficient evidence.

Two further observers receive an independent deletion and insertion
from different writers in opposite delivery order. The resulting
records agree (C, B). Both right-associated positions resolve at B,
which still says Plan; the identity precondition rejects both.
The replay does not model a user-facing editor, actual paste/undo,
authorization, key allocation, or every possible concurrent edit.
This is a narrow application-level acceptance test, not a claim
of a Yjs defect. The application must define trusted identity and
history semantics; a recycled key is not proof of the same occurrence.

### Nested anchors require current tree membership, not just a non-null position

A follow-up uses a separate Y.Text for each mention label. It captures
both the parent array slot and an encoded relative position inside the
nested label. Each remote edit is replayed with garbage collection on
and off, and the final binary document is loaded into a fresh observer.

With GC on, replacing/deleting the original nested type yields an
unresolved nested position. With GC off, that position can still resolve
to a **detached type**. A non-null result is therefore insufficient.
In both modes the parent-slot guard accepts a replacement with exactly
the old key, ID and label, and accepts replacement of just the nested
label by a new identical Y.Text. The nested live-membership guard
rejects both, even though the serialized visible document is identical.

```js
import {captureNestedMention, resolveNestedMention} from './yjs-nested-guard.mjs';

// The application owns an integrated Y.Array of Y.Map mentions.
// Each map has unique "key", "id" and a nested Y.Text "label".
const receipt = captureNestedMention(mentions, selectedIndex);
const result = resolveNestedMention(mentions, receipt);
if (result.status === 'matched') {
  // The same nested label object still belongs to a live mention
  // with the expected key, ID and label. Revalidate action rights separately.
}
```

```sh
node --test yjs-nested-identity-replay.test.mjs
```

The real Yjs 13.6.27 replay checks nine edits in each GC mode, then
reloads each of the 18 snapshots from the actual binary update.
The nested guard accepts unchanged, insertion before, and an in-place
edit restoring the identical label. It declines deletion/replacement,
nested-object replacement, changed ID, duplicate key and delete/append.
It intentionally cannot distinguish every intervening text edit or
prove authorization; for this action, replacing the nested label is
a conservative reason to revalidate. Use only trusted captures from
the same document lineage. No key lookup fallback; no claim that this
helper detects all possible edits or that Yjs loses CRDT consistency.

## Native undo restores content, not necessarily the same relative anchor on another replica

Yjs 13.6.27 actual UndoManager, with either plain JSON records or nested Y.Map records, deletes the first, middle or last of three identical-label occurrences. For each of six cases, observe initial state, delete, undo, redo and second undo on the local writer, a continuously synchronized replica, and a fresh document reconstructed from actual encoded updates (90 observations). All replica snapshots agree at each stage. For the 36 undo-stage observations, **12** old relative anchors resolve to the intended item; **24** resolve to the next occurrence or past the end, despite the restored snapshots being equal. This is a bounded observation of native history/anchor behavior, not a CRDT convergence failure or a claim of a faulty upstream implementation.

A separate semantic check of the explicit `(occurrence key, item ID, label)` and unique key roster recognizes all 36 restored observations and refuses all 36 delete/redo observations. It does not prove that reuse of the old occurrence key was authorized by the application, or that the same physical CRDT item survives. The caller must explicitly establish undo semantics before using semantic recognition; the checker performs no editor mutation or action. Missing keys, duplicate keys and changed IDs remain unresolved.

```sh
node yjs-undo-identity-replay.mjs
node --test yjs-undo-identity-replay.test.mjs
```

[Native observations](observed-yjs-undo.json). The existing native workflow pins Yjs 13.6.27 and requires all tests without skips; no browser or remote service is needed.

### Equal Yjs state vectors do not certify visible document equality

Yjs state vectors summarize insertion clocks; deletions can alter visible
content without incrementing those clocks. Actual Yjs 13.6.27 local
fixtures use three distinct synthetic records and two isolated replicas.
For each of three writer deletions, test a receiver with no deletion or
one of the two other deletions: nine cases. **All nine** have equal
state vectors but different visible rosters before the delete-set update
exchange. Applying actual encoded state updates to both replicas
produces exactly the independently expected remaining record roster in
all nine. This is expected CRDT synchronization behavior, not a security
or convergence defect. The test does not skip update exchange merely
because clocks agree.

For a trusted, separately approved ordered list of visible record IDs,
use the dependency-free receipt:

```json
["left","right"]
```

and a separate observed capture:

```json
{"ids":["left","middle","right"],"equalStateVector":true}
```

```sh
node yjs-visible-roster-receipt.mjs approved.json observed.json --require-approved-sha256 APPROVED_DIGEST
```

Exit 0 means the declared visible roster matches, 1 means a difference,
2 unavailable/invalid. The state-vector flag is diagnostic, not an
acceptance criterion. No synchronization, writes or editor actions are
performed by the receiver. It does not certify complete CRDT state,
other content, provenance, authorization, or history convergence.
Use exact independently captured record identities in ordinary local
trusted JSON, at most 4,096 distinct IDs and 1 MiB per input. The actual
native replay is separate:

```sh
npm install --no-save --no-package-lock --ignore-scripts yjs@13.6.27 lib0@0.2.121 isomorphic.js@0.2.5
node yjs-delete-vector-replay.mjs
node --test yjs-delete-vector-replay.test.mjs
```

[Native observed results](observed-yjs-delete-vector.json).

### Concurrent moves can converge to duplicated record IDs

In a local Yjs 13.6.27 experiment, two replicas independently move an
item to opposite ends of a four-record list using delete + reinsert.
Eight cases cross the moved IDs B/C and the chosen endpoints. Both
writers and two fresh documents applying updates in opposite order
(32 observations) converge. When both writers move the same ID, all
four cases contain a duplicate ID. The four disjoint-target cases
preserve membership. This is an application data-model observation,
not a CRDT implementation defect.

Using a separate rank map keyed by stable record ID preserves the
four distinct IDs in all eight cases. For same-ID moves, the converged
rank is one of the two proposed ranks, but the application still lacks
evidence to decide which intent should win. The pure
`planMoves(ids, moves)` helper accepts two explicit endpoint moves:
identical intents are idempotent, disjoint opposite endpoints commute,
and competing destinations or same-endpoint ordering remain unresolved.
It does not mutate documents or resolve arbitrary reorder conflicts.
For the four disjoint-target native cases the keyed order matches
the independent plan; the four conflicting cases require a decision.

```sh
node --test concurrent-move-plan.test.mjs yjs-move-identity-replay.test.mjs
node yjs-move-identity-replay.mjs
```

The planner has no dependencies. The native replay requires the pinned
Yjs dependencies in the CI workflow. [Observed cases](observed-yjs-move-identity.json).

## A new local edit must not erase an earlier approved undo intent

[One single-writer scalar-map history report](https://github.com/yjs/yjs/issues/878)
compares a conventional branch-clearing undo stack with actual Y.Map snapshots.
The plan is an initial map of bounded safe integers and ordered `set`, `delete`,
`undo`, `redo` operations, with each edit a distinct undo step. An observed
array contains the initial snapshot followed by the actual snapshot after
**every** operation. A new edit clears redo only. The checker identifies
mismatched stages and keys (including lost keys or sibling changes), never
alters the map, and does not model remote collaboration or physical CRDT identity.

```sh
node --test yjs-map-history-receipt.test.mjs
node yjs-map-history-receipt.mjs plan.json actual.json --plan-sha256 APPROVED_SHA256
```

Exit 0 matches, 1 discrepancy, 2 evidence unavailable. Use ordinary generated
UTF-8 JSON objects with unique names, not untrusted executable inputs.

Native Yjs 13.6.27 and 13.6.33 each ran 24 synthetic single-client histories
(three initial values, two keys, four branch forms). All six no-branch controls
restored the original map; all 18 histories with an intervening unrelated
new/edit/delete operation lost the original key on the final undo. The
observed full ordered rows agree across versions. This is observed local data
behavior, not a replacement algorithm or a recommendation to ignore remote
edits. [13.6.27](observed-map-history-27.json), [13.6.33](observed-map-history-33.json).

```sh
npm install --no-save --no-package-lock --ignore-scripts yjs@13.6.33 lib0@0.2.121 isomorphic.js@0.2.5
node yjs-map-history-native.mjs
```
