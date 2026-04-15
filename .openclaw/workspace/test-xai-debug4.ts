import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });

async function callXai() {
  const key = process.env.XAI_API_KEY;
  const res = await fetch("https://api.x.ai/v1/models", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${key}`
    }
  });
  
  const text = await res.text();
  console.log("Status:", res.status);
  console.log("Body:", text);
}

callXai().catch(console.error);
