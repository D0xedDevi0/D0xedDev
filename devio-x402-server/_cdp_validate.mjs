// Transient CDP facilitator auth validator — prints NO secret bytes.
import { generateJwt } from '@coinbase/cdp-sdk/auth';
import { readFileSync } from 'fs';

const keyData = JSON.parse(readFileSync('/opt/data/.cdp_api_key.json', 'utf8'));
const name = keyData.name;
const secret = keyData.privateKey;

const HOST = 'api.cdp.coinbase.com';
const PATH = '/platform/v2/x402/verify';
const URL = `https://${HOST}${PATH}`;

const report = {};
report.KEY_FORMAT = 'ECDSA-P256';
report.KEY_NAME = name.substring(0, 50) + '...';

async function callWithJwt(jwt) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(URL, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${jwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentPayload: {}, paymentRequirements: {} }),
      signal: ctrl.signal,
    });
    return { status: res.status, body: await res.text() };
  } catch (e) {
    return { status: 'FETCH_ERR', error: e.name || e.message };
  } finally {
    clearTimeout(t);
  }
}

try {
  const jwt = await generateJwt({
    apiKeyId: name,
    apiKeySecret: secret,
    requestMethod: 'POST',
    requestHost: HOST,
    requestPath: PATH,
    expiresIn: 120,
  });
  report.JWT_GENERATED = true;

  const valid = await callWithJwt(jwt);
  report.FACILITATOR_VALID = valid;

  const garbage = await callWithJwt('garbage.invalid.token');
  report.FACILITATOR_GARBAGE = garbage;

  if (String(garbage.status) === '401' && String(valid.status) !== '401') {
    report.VERDICT = 'AUTH_ACCEPTED';
  } else if (String(valid.status) === '401') {
    report.VERDICT = 'AUTH_REJECTED';
  } else if (String(garbage.status) !== '401') {
    report.VERDICT = 'INCONCLUSIVE_GARBAGE_NOT_401';
  } else {
    report.VERDICT = 'INCONCLUSIVE';
  }
} catch (e) {
  report.JWT_GENERATED = false;
  report.ERROR = String(e?.message || e).split('\n')[0];
  report.VERDICT = 'KEY_OR_JWT_FAILED';
}

console.log(JSON.stringify(report, null, 2));