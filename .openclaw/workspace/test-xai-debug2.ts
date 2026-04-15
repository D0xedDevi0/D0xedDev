import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });

async function callXai() {
  const key = process.env.XAI_API_KEY;
  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "grok-2-1212",
      messages: [{ role: "user", content: "Test ping." }],
    }),
  });
  
  const text = await res.text();
  console.log("Status:", res.status);
  console.log("Body:", text);
}

callXai().catch(console.error);
