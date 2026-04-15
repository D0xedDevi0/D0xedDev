import { getSSLHubRpcClient, getInsecureHubRpcClient } from '@farcaster/hub-nodejs';

const endpoints = [
  'hub-grpc.pinata.cloud',
  'hub.farcaster.standardcrypto.vc:2283',
  'hoyt.farcaster.xyz:2283',
  'lamia.farcaster.xyz:2283'
];

async function test() {
  for (const ep of endpoints) {
    try {
      console.log("Testing SSL:", ep);
      const client = getSSLHubRpcClient(ep);
      const info = await client.getInfo({});
      if (info.isOk()) {
         console.log("SUCCESS SSL:", ep);
         return;
      }
    } catch(e) {}
    try {
      console.log("Testing INSECURE:", ep);
      const client = getInsecureHubRpcClient(ep);
      const info = await client.getInfo({});
      if (info.isOk()) {
         console.log("SUCCESS INSECURE:", ep);
         return;
      }
    } catch(e) {}
  }
}
test();
