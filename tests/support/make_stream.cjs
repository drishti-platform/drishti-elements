// Writes an Arrow IPC stream of n rows in batches (grid parity E06's browser test): node make_stream.cjs <n> <batchRows> <out>
const fs = require('fs'), path = require('path');
const A = require(path.join(__dirname, '../../vendor/apache-arrow/21.1.0/Arrow.es2015.min.js'));
const n = +process.argv[2], batch = +process.argv[3], desks = ['Rates', 'Credit', 'FX', 'Equities'];
const t0 = A.tableFromArrays({ id: Int32Array.from({ length: n }, (_, i) => i), desk: Array.from({ length: n }, (_, i) => desks[i % 4]), 'desk$masked': Array.from({ length: n }, (_, i) => i % 10 === 3),
  'desk$reason': Array.from({ length: n }, (_, i) => (i % 10 === 3 ? 'no entitlement' : null)), qty: Float64Array.from({ length: n }, (_, i) => (i * 7) % 31),
  big: A.vectorFromArray(Array.from({ length: n }, (_, i) => (i % 50 === 0 ? 2n ** 60n + BigInt(i) : BigInt(i))), new A.Int64()) });
const parts = []; for (let k = 0; k * batch < n; k++) { parts.push(t0.slice(k * batch, (k + 1) * batch).batches[0]); }
fs.writeFileSync(process.argv[4], A.tableToIPC(new A.Table(t0.schema, parts), 'stream'));
