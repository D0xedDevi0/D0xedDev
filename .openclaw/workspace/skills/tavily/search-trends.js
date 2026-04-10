const { tavily } = require("@tavily/core");
const tvly = tavily({ apiKey: process.env.TAVILY_API_KEY });

async function run() {
  const response = await tvly.search("Base L2 ecosystem news trends token launch ccip farcaster", {
    searchDepth: "advanced",
    includeAnswer: true
  });
  console.log(response.answer);
}
run();
