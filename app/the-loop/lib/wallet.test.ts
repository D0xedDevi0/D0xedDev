import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Native Node TS tests require an explicit extension.
import { walletError, sameWallet } from './wallet.ts';
test('wallet cancellation is readable even when nested',()=>assert.equal(walletError({cause:{code:4001}}),'Sign-in cancelled. No transaction was sent.'));
test('session wallet comparisons ignore checksum casing',()=>assert.equal(sameWallet('0xABC','0xabc'),true));
test('missing wallets do not match a restored session',()=>assert.equal(sameWallet(undefined,'0xabc'),false));
