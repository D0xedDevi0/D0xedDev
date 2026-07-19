/**
 * schema-rl.ts — on-the-fly JSON-schema validation + BINARY reward, mirroring
 * the Teknium / Hermes RL environment that "compiles a Pydantic schema and
 * rewards 1/0 for schema adherence." Zero dependencies: validates against the
 * JSON-Schema subset we use (type/required/properties/enum/items).
 *
 * Use:
 *  - compileSchema(schema) → a fast validator (deterministic, caches nothing).
 *  - validate(obj, schema) → { ok, errors[] } (the "format check").
 *  - reward(output, schema) → 1 if the parsed JSON adheres, else 0 (binary RL).
 *
 * This is the building block for a schema-adherence RL loop: generate candidate
 * JSON (e.g. a Devio agent-config blob), validate, and give a binary reward —
 * exactly the technique Teknium describes in the Hermes 4 technical report.
 */

export type JsonSchema = {
  type?: "object" | "array" | "string" | "number" | "integer" | "boolean";
  properties?: Record<string, JsonSchema>;
  required?: string[];
  enum?: unknown[];
  items?: JsonSchema;
  additionalProperties?: boolean;
  minimum?: number;
  maximum?: number;
};

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

/** Compile is basically identity here (deterministic), kept for API parity with
 *  the "compile schema once, validate many" RL pattern. */
export function compileSchema(schema: JsonSchema): JsonSchema {
  if (!schema || typeof schema !== "object") throw new Error("compileSchema: schema must be an object");
  return schema;
}

function typeOk(value: unknown, type: string): boolean {
  switch (type) {
    case "object":
      return typeof value === "object" && value !== null && !Array.isArray(value);
    case "array":
      return Array.isArray(value);
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && !Number.isNaN(value);
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    default:
      return true;
  }
}

export function validate(value: unknown, schema: JsonSchema): ValidationResult {
  const errors: string[] = [];
  const walk = (v: unknown, sch: JsonSchema, path: string): void => {
    if (sch.type && !typeOk(v, sch.type)) {
      errors.push(`${path || "root"}: expected ${sch.type}, got ${typeof v}`);
      return;
    }
    if (sch.enum && !sch.enum.includes(v)) {
      errors.push(`${path || "root"}: must be one of ${JSON.stringify(sch.enum)}`);
    }
    if (sch.type === "object" && sch.properties) {
      const obj = v as Record<string, unknown>;
      for (const req of sch.required ?? []) {
        if (!(req in obj)) errors.push(`${path || "root"}.${req}: required`);
      }
      if (sch.additionalProperties === false) {
        for (const k of Object.keys(obj)) {
          if (!(k in sch.properties)) errors.push(`${path || "root"}.${k}: additional property not allowed`);
        }
      }
      for (const [k, sub] of Object.entries(sch.properties)) {
        if (k in obj) walk(obj[k], sub, `${path || "root"}.${k}`);
      }
    }
    if (sch.type === "array" && Array.isArray(v) && sch.items) {
      v.forEach((item, i) => walk(item, sch.items!, `${path || "root"}[${i}]`));
    }
    if (sch.type === "number" || sch.type === "integer") {
      if (sch.minimum !== undefined && (v as number) < sch.minimum)
        errors.push(`${path || "root"}: < minimum ${sch.minimum}`);
      if (sch.maximum !== undefined && (v as number) > sch.maximum)
        errors.push(`${path || "root"}: > maximum ${sch.maximum}`);
    }
  };
  walk(value, schema, "");
  return { ok: errors.length === 0, errors };
}

/**
 * Binary RL reward: 1 when the candidate string is valid JSON adhering to the
 * schema, else 0. Optional `coerceNumbers` to tolerate stringified numerics.
 */
export function reward(candidateJson: string, schema: JsonSchema, opts?: { coerceNumbers?: boolean }): number {
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidateJson);
  } catch {
    return 0;
  }
  if (opts?.coerceNumbers && typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
    const o = parsed as Record<string, unknown>;
    for (const [k, sub] of Object.entries(schema.properties ?? {})) {
      if ((sub.type === "number" || sub.type === "integer") && typeof o[k] === "string") {
        const n = Number(o[k]);
        if (!Number.isNaN(n)) o[k] = n;
      }
    }
  }
  return validate(parsed, schema).ok ? 1 : 0;
}

/**
 * generateWithSchemaReward: a tiny RL-ish loop Teknium-style. Given a generator
 * that yields candidate JSON strings, sample `k` candidates, score each with the
 * binary reward, and return the best (1 preferred over 0). Offline by default
 * (use `candidates`); plug a real model via `generate`.
 */
export async function bestBySchemaReward(
  candidates: string[],
  schema: JsonSchema,
  opts?: { coerceNumbers?: boolean },
): Promise<{ best: string | null; scores: number[] }> {
  const scores = candidates.map((c) => reward(c, schema, opts));
  const bestIdx = scores.indexOf(1);
  return { best: bestIdx >= 0 ? candidates[bestIdx] : candidates[0] ?? null, scores };
}
