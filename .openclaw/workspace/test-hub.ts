import { getSSLHubRpcClient } from '@farcaster/hub-nodejs';

const endpoints = [
  'hub-grpc.pinata.cloud',
  'hub.pinata.cloud:2283',
  'nemes.farcaster.xyz:2283',
  'mainnet.farcaster.xyz:2283',
  'mainnet.farcaster.xyz:443',
  'grpc.farcaster.xyz:2283'
];

async function test() {
  for (const ep of endpoints) {
    console.log("Testing", ep);
    const client = getSSLHubRpcClient(ep);
    const info = await client.getInfo({});
    if (info.isOk()) {
      console.log("SUCCESS:", ep);
      return;
    } else {
      console.error("FAIL:", ep, info.error.message);
    }
  }
}
test();
