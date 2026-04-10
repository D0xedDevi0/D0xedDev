import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env", override: true });
import { pollFarcasterMentions } from "./farcaster-monitor.js";

async function run() {
  try {
    await pollFarcasterMentions();
    console.log("Success");
  } catch(e) {
    console.error(e);
  }
}
run();
