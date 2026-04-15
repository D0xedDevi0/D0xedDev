import { pollMentions } from './skills/social-engine/scripts/mention-monitor';
import * as dotenv from 'dotenv';
dotenv.config();

console.log("Forcing manual mention poll...");
pollMentions().then(() => {
  console.log("Poll complete.");
  process.exit(0);
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
