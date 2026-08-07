/**
 * NEURAL_MESH x402 Handler — Bankr Cloud Runtime
 * 
 * Codebase intelligence & multi-agent orchestration.
 * Indexes repos, queries knowledge graphs, routes tasks to agents.
 * 
 * Forwards requests to the NEURAL_MESH MCP server at http://localhost:4021.
 * Endpoints: POST /mesh/recall (query/overview), POST /mesh/add (index).
 */

interface MeshRequest {
  action: "index" | "query" | "route" | "overview";
  repo?: string;
  query?: string;
  task?: string;
  candidates?: string[];
}

interface MeshResponse {
  success: boolean;
  data?: any;
  error?: string;
  queryCost: string;
}

const MCP_BASE = "http://localhost:4021";
const MCP_TIMEOUT_MS = 5000;

// Agent registry — which agents are best for which tasks
const AGENT_REGISTRY: Record<string, { specialization: string; confidence: number }> = {
  "agent-solidity-expert": { specialization: "Solidity smart contracts, EVM security", confidence: 0.95 },
  "agent-auditor": { specialization: "Code audits, vulnerability scanning", confidence: 0.88 },
  "agent-general": { specialization: "General-purpose development", confidence: 0.70 },
  "agent-frontend": { specialization: "React, Next.js, UI/UX", confidence: 0.92 },
  "agent-devops": { specialization: "CI/CD, deployment, infrastructure", confidence: 0.85 },
};

function routeTask(task: string, candidates: string[]): any {
  const lowerTask = task.toLowerCase();
  
  let bestAgent = candidates[0] || "agent-general";
  let bestScore = 0;
  let reason = "";

  for (const candidate of candidates) {
    const agent = AGENT_REGISTRY[candidate];
    if (!agent) continue;

    let score = 0;

    if (lowerTask.includes("solidity") || lowerTask.includes("contract")) {
      score = candidate === "agent-solidity-expert" ? 0.9 : 0.3;
    } else if (lowerTask.includes("audit") || lowerTask.includes("vulnerab")) {
      score = candidate === "agent-auditor" ? 0.9 : 0.4;
    } else if (lowerTask.includes("frontend") || lowerTask.includes("ui")) {
      score = candidate === "agent-frontend" ? 0.9 : 0.3;
    } else if (lowerTask.includes("deploy") || lowerTask.includes("ci")) {
      score = candidate === "agent-devops" ? 0.9 : 0.3;
    } else {
      score = agent.confidence;
    }

    const adjusted = score * agent.confidence;

    if (adjusted > bestScore) {
      bestScore = adjusted;
      bestAgent = candidate;
      reason = `Best match: ${agent.specialization} (confidence: ${agent.confidence})`;
    }
  }

  return {
    task,
    bestAgent,
    confidence: Math.round(bestScore * 100) / 100,
    reason,
    alternatives: candidates.filter(c => c !== bestAgent)
  };
}

async function mcpFetch(endpoint: string, body: Record<string, any>): Promise<any> {
  const response = await fetch(`${MCP_BASE}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(MCP_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`MCP server returned ${response.status}`);
  }

  return response.json();
}

export async function handler(req: Request): Promise<Response> {
  try {
    const body = await req.json() as MeshRequest;
    const { action, repo, query, task, candidates = [] } = body;

    let result: any;

    switch (action) {
      case "index": {
        if (!repo) {
          return jsonResponse({ success: false, error: "repo URL required for index", queryCost: "0" }, 400);
        }
        try {
          const mcpResult = await mcpFetch('/mesh/add', { repo });
          result = {
            repo,
            status: "indexed",
            mcpResponse: mcpResult,
          };
        } catch (e: any) {
          result = {
            repo,
            status: "index_failed",
            error: e?.message ?? "MCP server unreachable",
          };
        }
        break;
      }

      case "overview": {
        if (!repo) {
          return jsonResponse({ success: false, error: "repo required for overview", queryCost: "0" }, 400);
        }
        try {
          const mcpResult = await mcpFetch('/mesh/recall', { repo, type: 'metadata' });
          result = {
            repo,
            status: "overview_retrieved",
            mcpResponse: mcpResult,
          };
        } catch (e: any) {
          result = {
            repo,
            status: "overview_failed",
            error: e?.message ?? "MCP server unreachable",
          };
        }
        break;
      }

      case "query": {
        if (!query || !repo) {
          return jsonResponse({ success: false, error: "query and repo required for query", queryCost: "0" }, 400);
        }
        try {
          const mcpResult = await mcpFetch('/mesh/recall', { repo, query });
          result = {
            repo,
            query,
            status: "query_completed",
            mcpResponse: mcpResult,
          };
        } catch (e: any) {
          result = {
            repo,
            query,
            status: "query_failed",
            error: e?.message ?? "MCP server unreachable",
          };
        }
        break;
      }

      case "route": {
        if (!task) {
          return jsonResponse({ success: false, error: "task description required for route", queryCost: "0" }, 400);
        }
        const routeCandidates = candidates.length > 0 ? candidates : Object.keys(AGENT_REGISTRY);
        result = routeTask(task, routeCandidates);
        break;
      }

      default:
        return jsonResponse({
          success: false,
          error: `Unknown action: ${action}. Try: index, overview, query, route`,
          queryCost: "0"
        }, 400);
    }

    return jsonResponse({
      success: true,
      data: result,
      queryCost: "0.03"
    });

  } catch (e: any) {
    return jsonResponse({
      success: false,
      error: e?.message ?? "Internal error",
      queryCost: "0"
    }, 500);
  }
}

function jsonResponse(body: MeshResponse, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}
