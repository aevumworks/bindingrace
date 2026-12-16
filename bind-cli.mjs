import { readFileSync } from 'node:fs';
import { bind } from './bindings.mjs';

const usage = `Usage: node bind-cli.mjs <trace.json>

Read a UTF-8 JSON editor trace and print occurrence-to-item bindings in
document order. Each occurrence whose recorded selection is absent or
no longer agrees with the catalog has id: null; no label fallback.

Input: { occurrences: [{ key, label }], catalog: [{ id, label }],
         selections?: [{ key, id }] }
See examples/trace.json for a working input.`;

const args = process.argv.slice(2);
if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
  console.log(usage);
} else if (args.length !== 1 || args[0].startsWith('-')) {
  console.error(usage);
  process.exitCode = 1;
} else {
  try {
    const raw = readFileSync(args[0], 'utf8');
    const trace = JSON.parse(raw.replace(/^\uFEFF/, ''));
    if (trace === null || typeof trace !== 'object' || Array.isArray(trace)) {
      throw new TypeError('expected a JSON object containing occurrences and catalog');
    }
    console.log(JSON.stringify(bind(trace, 'explicit')));
  } catch (err) {
    console.error(`bind-cli: ${err.message}`);
    process.exitCode = 1;
  }
}
