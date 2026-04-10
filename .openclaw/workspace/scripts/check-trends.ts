import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });

async function run() {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) return;
  
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query: "Base network crypto news trends today",
      search_depth: "basic",
      include_answer: true,
      max_results: 3
    })
  });
  const data = await res.json();
  console.log(data.answer);
}
run();
