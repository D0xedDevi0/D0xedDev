import { getSSLHubRpcClient } from '@farcaster/hub-nodejs';

async function test() {
  const client = getSSLHubRpcClient('api.noderpc.xyz');
  const info = await client.getInfo({});
  console.log("GRPC Info:", info);
}
test();
