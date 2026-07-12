import assert from 'node:assert/strict';
import { acquireSocialWriterLock } from '../scripts/social-writer-lock.js';

const first = await acquireSocialWriterLock({ port: 39481 });
await assert.rejects(
  () => acquireSocialWriterLock({ port: 39481 }),
  /already active/,
);
await first.release();

const second = await acquireSocialWriterLock({ port: 39481 });
await second.release();

console.log('social writer lock contract passed');
