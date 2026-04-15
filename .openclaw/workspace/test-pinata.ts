import { getSSLHubRpcClient } from '@farcaster/hub-nodejs';
import { Metadata } from '@grpc/grpc-js';

const client = getSSLHubRpcClient('hub-grpc.pinata.cloud');
const metadata = new Metadata();
metadata.add('authorization', 'Bearer y4ARjmDFwd1OyWqXi7JVX');

async function test() {
  const info = await client.getInfo({}, metadata);
  console.log("GRPC Info Pinata:", info);
}
test();
