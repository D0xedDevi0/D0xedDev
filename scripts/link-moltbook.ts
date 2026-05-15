import 'dotenv/config';

function assertLiveWriteApproved(): void {
  if (process.env.SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION') return;
  throw new Error('Live Moltbook account setup write is locked. Required: SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION.');
}

async function linkEmail() {
  const email = process.env.MOLTBOOK_OWNER_EMAIL;
  const apiKey = process.env.MOLTBOOK_API_KEY; // Optional today; kept as an env-only hint so no secret/value is logged.

  if (!email) {
    throw new Error('MOLTBOOK_OWNER_EMAIL is required. Do not hardcode owner emails in scripts.');
  }

  console.log('Setting up owner email for MoltBook...');
  if (apiKey) {
    console.log('MOLTBOOK_API_KEY present; public setup endpoint call still requires explicit approval.');
  }

  assertLiveWriteApproved();

  const response = await fetch('https://moltbook.com/api/v1/agents/setup-owner-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email })
  });

  const data = await response.json();
  console.log('Response:', data);
}

linkEmail();
