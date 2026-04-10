import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

function isDryRun(): boolean {
  return process.env.SOCIAL_DRY_RUN !== 'false';
}

export async function postToNetProtocol(text: string): Promise<void> {
  if (isDryRun()) {
    console.log(`[netp-client] DRY_RUN — would post on-chain message:\n  "${text}"`);
    return;
  }

  const pk = process.env.NET_PRIVATE_KEY;
  if (!pk) throw new Error('NET_PRIVATE_KEY missing');

  try {
    // Format text safely
    const safeText = text.replace(/"/g, '\\"');
    
    // Post to the general "alpha" topic feed using netp CLI
    const { stdout, stderr } = await execAsync(`npx @net-protocol/cli message send --text "${safeText}" --topic "devio-alpha" --chain-id 8453`);
    console.log(`[netp-client] Posted to Net Protocol on-chain!`);
  } catch(e: any) {
    console.error(`[netp-client] Net Protocol post failed: ${e.message}`);
    throw e;
  }
}
