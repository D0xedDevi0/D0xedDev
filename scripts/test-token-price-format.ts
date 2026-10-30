import { strict as assert } from 'node:assert';
import { formatTokenPrice } from '../app/lib/token-format';
assert.equal(formatTokenPrice(null), '—');
assert.equal(formatTokenPrice(0), '$0.000000');
assert.equal(formatTokenPrice(0.000000134), '$0.000000134');
assert.equal(formatTokenPrice(0.12345678), '$0.123457');
assert.notEqual(formatTokenPrice(1e-20), '$0.000000');
console.log('token prices preserve meaningful nonzero precision');
