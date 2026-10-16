import test from 'node:test';
import assert from 'node:assert/strict';
import { makeLimiter } from '../src/rate.js';
test('auth bursts are rejected and expire after the window',()=>{const allow=makeLimiter({max:2,windowMs:100});assert.equal(allow('a',0),true);assert.equal(allow('a',1),true);assert.equal(allow('a',2),false);assert.equal(allow('b',2),true);assert.equal(allow('a',101),true);});
