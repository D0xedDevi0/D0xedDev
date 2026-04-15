import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });

async function callOpenRouter() {
  const key = process.env.OPENROUTER_API_KEY;
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://d0xeddev.com",
      "X-Title": "d0xeddev"
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [{ role: "user", content: "Test ping." }],
    }),
  });
  
  const text = await res.text();
  console.log("Status:", res.status);
  console.log("Body:", text);
}

callOpenRouter().catch(console.error);
