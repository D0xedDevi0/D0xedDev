import { tavilySearch } from './web-search.js';

async function test() {
  const res = await tavilySearch("Twitter developer API v2 pay as you go add credits top up free tier");
  console.log(res);
}
test();
