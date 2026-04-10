import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });

export async function tavilySearch(query: string): Promise<string | null> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) return null;
  
  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        api_key: apiKey,
        query: query,
        search_depth: "basic",
        include_answer: true,
        max_results: 3
      })
    });
    
    if (!res.ok) return null;
    const data = await res.json();
    return data.answer || data.results?.map((r: any) => `${r.title}: ${r.content}`).join("\n") || null;
  } catch (err) {
    console.error("[tavilySearch] Error:", err);
    return null;
  }
}
