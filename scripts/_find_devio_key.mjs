/// <reference types="node" />
import { Wallet } from "ethers";
const DEVIO_WALLET = "0x23129c0472172D75bEd1e6dd061301796760Ecd9".toLowerCase();
const keys = Object.entries(process.env).filter(
  ([k, v]) => v && v.startsWith("0x") && /KEY|PRIVATE|WALLET/i.test(k)
);
console.log("var -> derived address (public)");
let found = null;
for (const [k, v] of keys) {
  try {
    const a = new Wallet(v).address;
    const hit = a.toLowerCase() === DEVIO_WALLET ? "  <-- DEVIO WALLET" : "";
    console.log(`${k} -> ${a}${hit}`);
    if (hit) found = k;
  } catch { console.log(`${k} -> (not a valid key)`); }
}
console.log(found ? `\n✅ DEVIO signing key var: ${found}` : `\n❌ No env var derives to DEVIO wallet.`);
