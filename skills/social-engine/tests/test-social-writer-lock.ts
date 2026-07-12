import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import {
  acquireSocialWriterLock,
  waitForSocialShutdownSignal,
} from '../scripts/social-writer-lock.js';

const first = await acquireSocialWriterLock({ port: 39481 });
await assert.rejects(
  () => acquireSocialWriterLock({ port: 39481 }),
  /already active/,
);
await first.release();

const second = await acquireSocialWriterLock({ port: 39481 });
await second.release();

// Regression: startSocialEngine() returns after arming its timers. The entrypoint
// must continue holding the singleton lock until the process receives a real
// shutdown signal, otherwise another writer can start alongside it.
const signalSource = new EventEmitter();
const held = await acquireSocialWriterLock({ port: 39482 });
const shutdown = waitForSocialShutdownSignal(signalSource);
let shutdownResolutionCount = 0;
void shutdown.then(() => {
  shutdownResolutionCount += 1;
});
await assert.rejects(
  () => acquireSocialWriterLock({ port: 39482 }),
  /already active/,
);
signalSource.emit('SIGTERM');
assert.equal(await shutdown, 'SIGTERM');
signalSource.emit('SIGINT');
await new Promise((resolve) => setImmediate(resolve));
assert.equal(shutdownResolutionCount, 1);
assert.equal(signalSource.listenerCount('SIGINT'), 0);
assert.equal(signalSource.listenerCount('SIGTERM'), 0);
await held.release();

const afterShutdown = await acquireSocialWriterLock({ port: 39482 });
await afterShutdown.release();

console.log('social writer lock contract passed');
