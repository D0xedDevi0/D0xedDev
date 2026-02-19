/**
 * lib/multi-agent/webhook.js
 * --------------------------
 * Fire-and-forget webhook notifications to registered agent endpoints.
 *
 * When a task is assigned or handed off, the receiving agent's endpoint_url
 * is called with a POST containing the task details. This lets agents react
 * in real time without polling.
 *
 * The call is intentionally non-blocking — failures are logged but never
 * propagate to callers or affect API response times.
 */

const WEBHOOK_PATH = '/webhook/task-event';
const WEBHOOK_TIMEOUT_MS = 5_000;

/**
 * Notify an agent about a task event via webhook (fire-and-forget).
 *
 * @param {object} agent         - Agent record from DB (must have name + endpoint_url)
 * @param {object} task          - Full task record
 * @param {string} [event]       - Event type: 'task_assigned' | 'task_handoff'
 * @returns {Promise<void>}      - Always resolves; never rejects
 */
export async function notifyAgent(agent, task, event = 'task_assigned') {
  if (!agent?.endpoint_url) return;

  const webhookUrl = `${agent.endpoint_url.replace(/\/$/, '')}${WEBHOOK_PATH}`;

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event,
        task_id: task.id,
        task,
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });

    if (!res.ok) {
      console.warn(`⚠️  Webhook → ${agent.name} [${event}] responded ${res.status}`);
    } else {
      console.log(`📡 Webhook → ${agent.name} [${event}] ✅`);
    }
  } catch (err) {
    console.warn(`⚠️  Webhook → ${agent.name} [${event}] failed: ${err.message}`);
  }
}
