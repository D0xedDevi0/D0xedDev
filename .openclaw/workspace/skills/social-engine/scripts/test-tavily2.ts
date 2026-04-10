import { tavilySearch } from './web-search.js';
async function test() {
  const res = await tavilySearch("Base L2 news OR Farcaster AI agents OR Clanker");
  console.log(res);
}
test();
