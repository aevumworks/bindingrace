// Offline source probe. Node 24+, no install. Pass the root of a clean
// JedWatson/react-select checkout (Git LF files) as the only argument.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {join} from 'node:path';

const pin = '4b6948078684bee394e09dd8e7cdc2d7f89e0fad';
const dir = process.argv[2];
if (!dir) throw new Error('Usage: node react-select-probe.mjs /path/to/react-select');
function source(file, expected) {
  const bytes = readFileSync(join(dir, 'packages/react-select/src', file));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, file + ' differs from ' + pin);
  const lines = bytes.toString('utf8').split('\n');
  return (first, last) => lines.slice(first - 1, last).join('\n');
}
const select = source('Select.tsx','c067658cdd15dc6f8a483cfdd6c57ee9db6a26faa45c2d0bab753a87dea55e79');
const built = source('builtins.ts','4a38d08ee4c894e09bb27d1fd98e7f49211fae79150b93d17285564e7b1bc832');
const util = source('utils.ts','2c531222ef06a2e47b35157255e9fb80b8f9221e9b24f13d5244d94eaeed22ac');
const hook = source('useAsync.ts','1dc5a1366f3376a0a905479264db77990d7027ff49c0efc094a7f605e78bc839');
async function load(ts) {
  const js = stripTypeScriptTypes(ts);
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
}
const builtins = await load(built(7,14));
const {Probe, buildCategorizedOptions, callback} = await load([
  util(67,73), util(141,154), util(370,384), select(372,621),
  'export {buildCategorizedOptions};',
  'export class Probe {', select(706,796), select(1562,1699), '}',
  'export function callback({lastRequest, mounted, loadOptions, cacheOptions, optionsCache,',
  'loadedInputValue, propsOnInputChange, setStateInputValue, setLoadedInputValue,',
  'setLoadedOptions, setIsLoading, setPassEmptyOptions, setOptionsCache}) {',
  'return [', hook(140,179), '][0]; }'
].join('\n'));

// Each row starts with selected and focused document A. The catalog returns
// both documents in reversed order, either reusing objects or cloning them.
// We record a call to selectOption, not a commit, DOM change or user action.
function refresh(reuse, sameLabel, useLabel) {
  const a = {value:'A', label:'Plan'};
  const b = {value:'B', label:sameLabel ? 'Plan' : 'Other'};
  const prevProps = {options:[a,b], menuIsOpen:true, isMulti:false, value:a,
    inputValue:'', filterOption:null, isOptionDisabled:builtins.isOptionDisabled,
    getOptionLabel:builtins.getOptionLabel,
    getOptionValue:useLabel ? builtins.getOptionLabel : builtins.getOptionValue};
  const view = new Probe();
  view.props = {...prevProps, options:reuse ? [b,a] : [{...b},{...a}]};
  view.state = Probe.getDerivedStateFromProps(view.props,
    {prevProps, instancePrefix:'test', isFocused:true, prevWasFocused:true,
     focusedOption:a, selectValue:[a], clearFocusValueOnUpdate:false});
  const selected = buildCategorizedOptions(view.props, view.state.selectValue)
    .filter(x => x.isSelected).map(x => x.data.value);
  const enter = [];
  view.selectOption = x => enter.push(x.value);
  view.onKeyDown({key:'Enter',keyCode:13,preventDefault(){}});
  assert.deepEqual(selected, useLabel && sameLabel ? ['B','A'] : ['A']);
  assert.deepEqual(enter, reuse ? ['A'] : ['B']);
  return {reuse, sameLabel, key:useLabel?'label (override)':'value (default)',selected,enter};
}
const catalog = [
  refresh(true,true,false), refresh(false,true,false),
  refresh(false,false,false), refresh(false,true,true)
];

// Call the upstream onInputChange callback with explicit state cells.
// Each action/response boundary refreshes the closure. No React, timers,
// network, or DOM. No default options; only inspect the loaded list.
function rig(cacheOptions) {
  const pending = [];
  const context = {cacheOptions, optionsCache:{}, lastRequest:{}, mounted:{current:true},
    loadOptions:(query, done) => { pending.push({query, done}); }};
  for (const k of ['stateInputValue','loadedInputValue','loadedOptions',
      'isLoading','passEmptyOptions','optionsCache']) {
    context['set' + k[0].toUpperCase() + k.slice(1)] = value => {context[k] = value;};
  }
  return {
    type:query => callback(context)(query, {action:'input-change'}),
    reply:i => pending[i].done([{label:'Abbey',value:String(i+1)}]),
    snapshot:() => ({typed:context.stateInputValue, loaded:context.loadedInputValue,
      ids:context.loadedOptions.map(o=>o.value),requests:pending.length})
  };
}
const orders = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
for (const order of orders) {
  for (const clear of [false,true]) {
    const r = rig(false);
    for (const q of ['a','ab','a']) r.type(q);
    if (clear) r.type('');
    for (const i of order) r.reply(i);
    assert.deepEqual(r.snapshot(), clear
      ? {typed:'',loaded:'',ids:[],requests:3}
      : {typed:'a',loaded:'a',ids:['3'],requests:3});
  }
}
const warm = rig(true);
warm.type('a'); warm.reply(0); warm.type('ab'); warm.type('a');
const beforeLate = warm.snapshot();
warm.reply(1);
const afterLate = warm.snapshot();
assert.deepEqual(beforeLate, {typed:'a',loaded:'a',ids:['1'],requests:2});
assert.deepEqual(afterLate, {typed:'a',loaded:'ab',ids:['2'],requests:2});
console.log(JSON.stringify({pin, catalog,
  cold:{finalThird:orders.length, clearStaysEmpty:orders.length},
  warm:{beforeLate,afterLate}},null,2));
