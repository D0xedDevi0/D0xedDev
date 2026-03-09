import { beforeEach, describe, expect, it, vi } from 'vitest';
import { notifyAgent } from '../lib/multi-agent/webhook.js';

describe('notifyAgent', () => {
  const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('returns early when agent has no endpoint_url', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await notifyAgent({ name: 'Agent' }, { id: 'task-1' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('posts to webhook endpoint and logs success', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchSpy);

    await notifyAgent({ name: 'A', endpoint_url: 'https://agent.example.com/' }, { id: 'task-1' }, 'task_assigned');

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, options] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://agent.example.com/webhook/task-event');
    expect(options.method).toBe('POST');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(options.body).toContain('"task_id":"task-1"');
    expect(console.log).toHaveBeenCalled();
  });

  it('warns when webhook responds non-2xx', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    vi.stubGlobal('fetch', fetchSpy);

    await notifyAgent({ name: 'A', endpoint_url: 'https://agent.example.com' }, { id: 'task-2' }, 'task_handoff');

    expect(console.warn).toHaveBeenCalled();
  });

  it('warns when fetch throws', async () => {
    const fetchSpy = vi.fn().mockRejectedValue(new Error('network down'));
    vi.stubGlobal('fetch', fetchSpy);

    await notifyAgent({ name: 'A', endpoint_url: 'https://agent.example.com' }, { id: 'task-3' });

    expect(console.warn).toHaveBeenCalled();
  });
});
