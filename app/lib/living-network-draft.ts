export const LIVING_NETWORK_KEY = "d0xeddev:living-network:draft:v1";

export type PersonDraft = {
  kind: "new" | "linked";
  name: string;
  mission: string;
  linkLabel: string;
  verification: "unverified";
  permissions: { read: false; draft: true; publish: false; spend: false; deploy: false };
};
export type StoryDraft = {
  intent: string;
  artifactUrl: string;
  attribution: "unknown";
  status: "private-draft";
};
export type LivingNetworkDraft = { version: 1; person: PersonDraft; story: StoryDraft };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function bounded(value: unknown, max: number, required: boolean): value is string {
  return typeof value === "string" && value === value.trim() && value.length <= max && (!required || value.length > 0);
}
const BLOCKED_HOSTS = new Set(["localhost", "0.0.0.0"]);
const BLOCKED_HOST_SUFFIXES = [
  ".localhost", ".local", ".internal", ".test", ".example", ".invalid",
  ".nip.io", ".sslip.io", ".xip.io", ".traefik.me", ".lvh.me", ".localtest.me",
];
function isIpLiteral(host: string): boolean {
  if (host.includes(":")) return true; // any IPv6 literal is rejected for private drafts
  const parts = host.split(".");
  return parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
}
function safeArtifactUrl(value: string): boolean {
  if (!value) return true;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return false;
  let host = url.hostname.toLowerCase();
  while (host.endsWith(".")) host = host.slice(0, -1);
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  if (!host) return false;
  if (BLOCKED_HOSTS.has(host)) return false;
  if (BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) return false;
  if (isIpLiteral(host)) return false; // reject IP literals outright (SSRF/rebinding defense)
  return true;
}

/** Validate a private draft and explicitly drop all unknown fields before persistence/export. */
export function parseLivingNetworkDraft(input: unknown): LivingNetworkDraft | null {
  if (!record(input) || input.version !== 1 || !record(input.person) || !record(input.story)) return null;
  const { person, story } = input;
  if ((person.kind !== "new" && person.kind !== "linked") ||
    !bounded(person.name, 60, true) || !bounded(person.mission, 500, true) ||
    !bounded(person.linkLabel, 120, person.kind === "linked") ||
    (person.kind === "new" && person.linkLabel !== "") ||
    person.verification !== "unverified" || !record(person.permissions)) return null;
  const permissions = person.permissions;
  if (permissions.read !== false || permissions.draft !== true || permissions.publish !== false ||
    permissions.spend !== false || permissions.deploy !== false) return null;
  if (!bounded(story.intent, 500, true) || !bounded(story.artifactUrl, 400, false) ||
    !safeArtifactUrl(story.artifactUrl) || story.attribution !== "unknown" || story.status !== "private-draft") return null;
  return {
    version: 1,
    person: {
      kind: person.kind, name: person.name, mission: person.mission, linkLabel: person.linkLabel,
      verification: "unverified", permissions: { read: false, draft: true, publish: false, spend: false, deploy: false },
    },
    story: { intent: story.intent, artifactUrl: story.artifactUrl, attribution: "unknown", status: "private-draft" },
  };
}

export function exportLivingNetworkDraft(draft: LivingNetworkDraft): string {
  const validated = parseLivingNetworkDraft(draft);
  if (!validated) throw new Error("Invalid private draft");
  return JSON.stringify(validated, null, 2);
}
