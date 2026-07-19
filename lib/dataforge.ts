/**
 * dataforge.ts — a runnable, offline-friendly implementation of the *DataForge*
 * synthetic-data methodology attributed to Teknium / Nous Research.
 *
 * Core ideas (from the Hermes/OpenHermes post-training work):
 *  - A DAG of typed `struct → struct` transforms. Each transform has
 *    PDDL-like PRECONDITIONS (when it may apply) and POSTCONDITIONS (what must
 *    hold after). Generation is a RANDOM WALK through the graph.
 *  - CRUCIAL Teknium insight: you train on the INTERMEDIATE generator + judge
 *    LLM calls, not just the final answer. So every example retains its
 *    `genTraces` (what the generator model was prompted + emitted) and
 *    `judgeTraces` (what the judge model decided + why).
 *  - The generator and judge should be DIFFERENT weight models to reduce
 *    self-preference bias (anti self-preference).
 *
 * The generator/judge fns are PLUGGABLE. Offline defaults are deterministic
 * template fns so this runs with zero API/network; swap in real LLM calls in
 * production by passing `generator`/`judge`.
 */

export type DfValue = unknown;

export interface DfState {
  [key: string]: DfValue;
}

export interface GenTrace {
  nodeId: string;
  /** The prompt fed to the generator model. */
  prompt: string;
  /** What the generator model emitted. */
  output: string;
  /** Model id used (pluggable; offline default is "template"). */
  model: string;
}

export interface JudgeTrace {
  nodeId: string;
  verdict: "accept" | "reject";
  reason: string;
  model: string;
}

export interface DfExample {
  id: string;
  /** State after each applied transform. */
  trajectory: DfState[];
  /** Retained generator traces — train on these per Teknium. */
  genTraces: GenTrace[];
  /** Retained judge traces — train on these per Teknium. */
  judgeTraces: JudgeTrace[];
  /** The final struct (what becomes the training example payload). */
  final: DfState;
}

export interface DfNode {
  id: string;
  description: string;
  /** PDDL-like precondition: may apply only when this holds on the state. */
  precondition: (s: DfState) => boolean;
  /** Apply the transform, returning the new state + the generator trace. */
  apply: (s: DfState, gen: GeneratorFn) => Promise<{ state: DfState; trace: GenTrace }>;
  /** PDDL-like postcondition, asserted after apply (judge verifies it). */
  postcondition?: (s: DfState) => boolean;
}

export type GeneratorFn = (prompt: string) => Promise<string> | string;
export type JudgeFn = (state: DfState, node: DfNode) => Promise<JudgeTrace> | JudgeTrace;

export interface DataForgeOptions {
  nodes: DfNode[];
  generator?: GeneratorFn;
  /** Judge model — should differ from generator weights in production. */
  judge?: JudgeFn;
  /** Random-walk length per example. */
  steps?: number;
  /** Examples to emit. */
  examples?: number;
  /** RNG seed for reproducibility (default: Math.random). */
  rng?: () => number;
  /** Verify postconditions; rejected steps are rerolled or skipped. */
  enforcePostconditions?: boolean;
}

/** Default offline generator: echoes a deterministic template (no network). */
export const templateGenerator: GeneratorFn = (prompt: string) =>
  `[generated for: ${prompt.slice(0, 60)}]`;

/** Default offline judge: accepts unless a postcondition is provided and fails. */
export const templateJudge: JudgeFn = (state, node) => {
  const ok = node.postcondition ? node.postcondition(state) : true;
  return {
    nodeId: node.id,
    verdict: ok ? "accept" : "reject",
    reason: ok ? "postcondition satisfied" : "postcondition violated",
    model: "template-judge",
  };
};

function pick<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

/**
 * Run DataForge: random-walk each example through applicable nodes, retain
 * generator + judge traces, and return the examples.
 */
export async function runDataForge(opts: DataForgeOptions): Promise<DfExample[]> {
  const gen = opts.generator ?? templateGenerator;
  const judge = opts.judge ?? templateJudge;
  const steps = opts.steps ?? 4;
  const examples = opts.examples ?? 8;
  const rng = opts.rng ?? Math.random;
  const enforce = opts.enforcePostconditions ?? true;

  const out: DfExample[] = [];
  for (let i = 0; i < examples; i++) {
    let state: DfState = { _seed: i };
    const trajectory: DfState[] = [{ ...state }];
    const genTraces: GenTrace[] = [];
    const judgeTraces: JudgeTrace[] = [];

    for (let step = 0; step < steps; step++) {
      const applicable = opts.nodes.filter((n) => n.precondition(state));
      if (applicable.length === 0) break;
      const node = pick(applicable, rng);
      const { state: next, trace } = await node.apply(state, gen);
      genTraces.push(trace);
      // Judge the postcondition.
      const jt = await judge(next, node);
      judgeTraces.push(jt);
      if (enforce && jt.verdict === "reject") {
        // Skip this step's effect; don't commit the bad state.
        continue;
      }
      state = next;
      trajectory.push({ ...state });
    }

    out.push({
      id: `df-${i}`,
      trajectory,
      genTraces,
      judgeTraces,
      final: state,
    });
  }
  return out;
}

// ─── Devio-flavored node library (illustrative; plug your own) ─────────────────
// Each node is a typed transform on the running "struct". Pre/postconditions
// encode the PDDL-like gating Teknium describes.

export const DEVIO_NODES: DfNode[] = [
  {
    id: "select_topic",
    description: "Pick a Base/x402/agent builder topic to teach.",
    precondition: (s) => !s.topic,
    postcondition: (s) => typeof s.topic === "string" && typeof s.category === "string",
    apply: async (_s, gen) => {
      const TOPICS: { topic: string; category: string }[] = [
        { topic: "x402 pay-per-request on Base", category: "api-sdk" },
        { topic: "Hardhat local forks for fast tests", category: "testing" },
        { topic: "wagmi + viem wallet hooks", category: "wallet" },
        { topic: "Foundry fuzz testing invariants", category: "testing" },
        { topic: "Agent kit SDK for onchain agents", category: "ai-ml" },
        { topic: "Grafana monitoring for RPC uptime", category: "monitoring" },
        { topic: "Rate limiting your public API", category: "api-sdk" },
        { topic: "Slither static analysis in CI", category: "security" },
        { topic: "Next.js app router for dApps", category: "framework" },
        { topic: "Helixa agent aura / reputation", category: "ai-ml" },
      ];
      const choice = TOPICS[Math.floor(Number(_s._seed ?? 0)) % TOPICS.length];
      const trace: GenTrace = {
        nodeId: "select_topic",
        prompt: "Choose a concise Base builder topic.",
        output: choice.topic,
        model: "template",
      };
      return { state: { ..._s, topic: choice.topic, category: choice.category }, trace };
    },
  },
  {
    id: "write_tip",
    description: "Write a builder tip about the chosen topic.",
    precondition: (s) => !!s.topic && !s.tip,
    postcondition: (s) => typeof s.tip === "string" && (s.tip as string).length > 20,
    apply: async (s, gen) => {
      const prompt = `Write a one-sentence builder tip about ${s.topic}.`;
      const tip = await gen(prompt);
      const full =
        tip.startsWith("[generated") || tip.length < 20
          ? `Hot tip on ${s.topic}: start with a tiny facade, charge per call, watch the gas. 🟦`
          : tip;
      const trace: GenTrace = { nodeId: "write_tip", prompt, output: full, model: "template" };
      return { state: { ...s, tip: full }, trace };
    },
  },
  {
    id: "add_cta",
    description: "Append a call-to-action and emoji.",
    precondition: (s) => !!s.tip && !s.cta,
    apply: async (s) => {
      const cta = `${s.tip} Build it on Base 🟦😎`;
      const trace: GenTrace = {
        nodeId: "add_cta",
        prompt: "Add a CTA + emoji.",
        output: cta,
        model: "template",
      };
      return { state: { ...s, cta }, trace };
    },
  },
  {
    id: "safety_review",
    description: "Judge: reject if the tip gives financial advice or asks for keys.",
    precondition: (s) => !!s.cta,
    postcondition: (s) => {
      const t = String(s.cta).toLowerCase();
      return !/buy|sell|ape|seed phrase|private key|send .* to/i.test(t);
    },
    apply: async (s) => {
      // Safety review is a no-op transform (the judge does the work).
      const trace: GenTrace = {
        nodeId: "safety_review",
        prompt: "Review for unsafe financial advice / key requests.",
        output: "reviewed",
        model: "template",
      };
      return { state: { ...s }, trace };
    },
  },
];

/** Convenience: build a Devio tip dataset and serialize to JSONL string. */
export async function buildDevioTipDataset(opts?: Partial<DataForgeOptions>): Promise<string> {
  const ex = await runDataForge({ nodes: DEVIO_NODES, examples: opts?.examples ?? 8, ...opts });
  return ex
    .map((e) =>
      JSON.stringify({
        id: e.id,
        instruction: e.final.topic,
        category: e.final.category,
        response: e.final.cta ?? e.final.tip ?? "",
        // Teknium: keep the generator + judge traces in the training record.
        gen_traces: e.genTraces,
        judge_traces: e.judgeTraces,
      }),
    )
    .join("\n");
}
