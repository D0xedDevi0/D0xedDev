import { searchMentions, resolveTwitterIdentity } from "./twitter-client.js";
(async () => {
  try {
    const id = await resolveTwitterIdentity();
    console.error("IDENTITY:", JSON.stringify(id));
    const m = await searchMentions();
    console.error("COUNT:", m.length);
    console.log(JSON.stringify(m, null, 2));
  } catch (e:any) {
    console.error("ERR:", e?.message || e);
    process.exit(1);
  }
})();
