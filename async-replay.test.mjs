import test from 'node:test';
import assert from 'node:assert/strict';
import {orders, replay, summary} from './async-replay.mjs';

test('all six orders; final slot is stale in four, ABA defeats query equality in three', () => {
  assert.equal(new Set(orders.map(o => o.join())).size, 6);
  for (const o of orders) {
    assert.equal(replay(o, 'last_response').staleSource, o.at(-1) !== 3);
    assert.equal(replay(o, 'query_only').staleSource, o.indexOf(1) > o.indexOf(3));
    assert.deepEqual(replay(o, 'revision').accepted, [3]);
  }
  assert.throws(() => replay([1,1,3], 'revision'), /permutation/);
});

test('controls distinguish provenance, label and suggestion identity at settlement', () => {
  const {distinct, sameLabel, identical} = summary().totals;
  assert.deepEqual(distinct.last_response, {staleSource:4, visibleLabelDiff:4, suggestionIdDiff:4});
  assert.deepEqual(sameLabel.query_only, {staleSource:3, visibleLabelDiff:0, suggestionIdDiff:3});
  assert.deepEqual(identical.last_response, {staleSource:4, visibleLabelDiff:0, suggestionIdDiff:0});
  assert.deepEqual(distinct.revision, {staleSource:0, visibleLabelDiff:0, suggestionIdDiff:0});
});

test('clear invalidates every outstanding reply without a replacement search', () => {
  for (const o of orders) {
    assert.deepEqual(replay(o, 'revision', 'clear').accepted, []);
    assert.deepEqual(replay(o, 'query_only', 'clear').accepted, []);
    assert.equal(replay(o, 'last_response', 'clear').visibleLabelDiff, true);
  }
  assert.equal(summary().totals.clear.last_response.staleSource, 6);
});
