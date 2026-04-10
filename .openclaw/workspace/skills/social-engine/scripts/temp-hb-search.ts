import { tavilySearch } from './web-search.js';

async function run() {
  const res = await tavilySearch('Base network AI agents latest crypto trends news');
  console.log(res);
}
run();
