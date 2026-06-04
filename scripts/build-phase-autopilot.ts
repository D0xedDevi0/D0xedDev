import { renderAutopilotMarkdown, summarizeAutopilotPlan } from "../app/lib/build-phase-autopilot";

const mode = process.argv.includes("--json") ? "json" : "markdown";

if (mode === "json") {
  console.log(JSON.stringify(summarizeAutopilotPlan(), null, 2));
} else {
  console.log(renderAutopilotMarkdown());
}
