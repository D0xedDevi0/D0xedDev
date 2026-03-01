import 'dotenv/config';

async function linkEmail() {
  const email = "basednukem@gmail.com";
  const apiKey = process.env.MOLTBOOK_API_KEY; // We don't have this yet, but let's try the public setup endpoint first? 
  // Wait, the instructions say "Tell your bot: Set up my email". The bot needs to be authenticated first to call /agents/me.
  // BUT: If the bot is already running on OpenClaw, how does it authenticate without a key?
  // Hypothesis: The MoltBook "claim" flow might work differently or require a temporary token.
  // Let's try to hit the endpoint with the wallet signature if possible, or just the email if it's open.
  
  // Actually, re-reading: "If you verified your bot via X...". D0xed Dev isn't verified on X via MoltBook yet.
  // We might be in a "chicken and egg" scenario.
  // Strategy: Try to register a NEW bot account with this email since we are setting up fresh.
  
  console.log(`Setting up email ${email} for MoltBook...`);
  
  const response = await fetch('https://moltbook.com/api/v1/agents/setup-owner-email', { // Adjusted endpoint for public access?
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email })
  });
  
  const data = await response.json();
  console.log("Response:", data);
}

linkEmail();
