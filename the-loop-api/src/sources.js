// Onchain tokenURI is untrusted input: a codex cannot nominate an internal VPS URL.
// New gateways must be explicitly reviewed/added, not blindly fetched.
const hosts = new Set(['helixa.xyz','api.helixa.xyz','arweave.net','gist.githubusercontent.com','raw.githubusercontent.com']);
export function trustedSourceUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || !hosts.has(url.hostname.toLowerCase())) throw new Error('Untrusted metadata source');
  return url.href;
}
