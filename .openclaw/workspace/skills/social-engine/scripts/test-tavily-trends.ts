import { tavilySearch } from './web-search.js';

async function test() {
  const res = await tavilySearch("Base L2 crypto trends news April 2026");
  console.log(res);
}
test();
