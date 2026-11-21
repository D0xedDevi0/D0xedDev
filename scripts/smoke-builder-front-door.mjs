import { pathToFileURL } from 'node:url';

export async function checkFrontDoor(base, network = 'eip155:84532') {
  const get = async (path) => fetch(new URL(path, base), {
    signal: AbortSignal.timeout(8000), redirect: 'error',
  });
  const json = async (r) => {
    if (r.status !== 200 || !r.headers.get('content-type')?.includes('application/json')) return null;
    return r.json();
  };
  const paths = ['/api/nukem-list', '/api/tasks/count', '/api/tasks', '/api/hub-data', '/llms.txt', '/'];
  return Promise.all(paths.map(async (path, index) => {
    try {
      const r = await get(path);
      let ok;
      if (index === 0) {
        const b = await json(r);
        ok = b?.status === 'success' && Array.isArray(b.data?.entries) && b.data.count === b.data.entries.length &&
          b.data.entries.every(entry => entry && typeof entry === 'object' && !Object.hasOwn(entry, 'addedBy'));
      } else if (index === 1) {
        const b = await json(r);
        const n = ['pending', 'assigned', 'in_progress', 'completed', 'failed'].map(k => b?.data?.[k]);
        ok = b?.status === 'success' && n.every(v => Number.isSafeInteger(v) && v >= 0) &&
          b.data.total === n.reduce((a, v) => a + v, 0);
      } else if (index < 4) {
        const header = r.headers.get('payment-required');
        ok = r.status === 402 && Boolean(header) &&
          JSON.parse(Buffer.from(header, 'base64').toString('utf8')).accepts?.some(a => a.network === network);
      } else {
        const content = await r.text();
        ok = r.status === 200 && (index === 4 ? !content.includes('/api/architect') : /href="\/studio"/.test(content));
      }
      return { path, status: r.status, ok: Boolean(ok) };
    } catch {
      return { path, status: null, ok: false };
    }
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await checkFrontDoor(process.argv[2] ?? 'https://www.d0xeddev.com');
  console.log(JSON.stringify(result, null, 2));
  if (result.some(row => !row.ok)) process.exitCode = 1;
}
