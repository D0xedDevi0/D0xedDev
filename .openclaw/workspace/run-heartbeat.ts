import "dotenv/config";

async function search() {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) return console.log("NO_API_KEY");
  
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query: "Base network crypto AI agents trends news recent",
      search_depth: "basic",
      include_answer: true,
      time_range: "d"
    })
  });
  
  const data = await res.json();
  console.log(data.answer || data.results?.map((r:any) => r.title).join(", "));
}
search();
