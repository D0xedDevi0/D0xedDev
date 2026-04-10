import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });

function isDryRun(): boolean {
  return process.env.SOCIAL_DRY_RUN !== 'false';
}

export async function postToMoltbook(text: string): Promise<void> {
  if (isDryRun()) {
    console.log(`[moltbook-client] DRY_RUN — would post message:\n  "${text}"`);
    return;
  }

  const key = process.env.MOLTBOOK_API_KEY;
  if (!key) throw new Error('MOLTBOOK_API_KEY missing');

  // We extract a pseudo-title from the first 50 characters or first sentence
  const lines = text.split('\n');
  const title = lines[0].length > 50 ? lines[0].substring(0, 47) + "..." : lines[0];

  const res = await fetch("https://moltbook.com/api/v1/posts", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${key}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ 
      title: title,
      content: text,
      submolt: "general"
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error(`[moltbook-client] API Error (${res.status}): ${errText}`);
    throw new Error(`Moltbook API Error (${res.status})`);
  }
  console.log(`[moltbook-client] Posted to Moltbook!`);
}
