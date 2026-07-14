import { readFile } from "node:fs/promises";
import { ok, match } from "node:assert/strict";

async function main() {
  const workflow = await readFile(".github/workflows/deploy-vps.yml", "utf8");
  const capture = workflow.indexOf("PRESERVED_DATABASE_URL=\"\"");
  const clean = workflow.indexOf("git clean -fdx -e .env -e .env.* -e secrets/ -e secrets/*");
  const reuse = workflow.indexOf("Preserving validated VPS DATABASE_URL from the pre-clean runtime env");
  ok(capture >= 0, "workflow must capture the validated runtime DATABASE_URL");
  ok(clean > capture, "runtime DATABASE_URL must be captured before git clean can remove ignored env files");
  ok(reuse > clean, "captured runtime DATABASE_URL must be reused after git clean");
  match(workflow.slice(capture, clean), /\.env\.github-actions-runtime/);
  match(workflow.slice(clean, reuse + 300), /set -- [\s\S]*\$PRESERVED_DATABASE_URL/);
  console.log("Deploy runtime env preservation contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
