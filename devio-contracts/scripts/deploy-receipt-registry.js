async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deployer:", await deployer.getAddress());

  const DevioX402ReceiptRegistry = await ethers.getContractFactory("DevioX402ReceiptRegistry");
  const registry = await DevioX402ReceiptRegistry.deploy();
  const tx = registry.deploymentTransaction();
  if (!tx) throw new Error("no deployment tx");

  console.log("Tx:", tx.hash);
  const receipt = await registry.waitForDeployment();
  if (!receipt) throw new Error("no receipt");
  const addr = await registry.getAddress();
  console.log("Deployed to:", addr);

  const services = [
    "agent-intel",
    "scam-score",
    "trading-signals",
    "social-generate",
    "agent-directory-premium",
  ];
  for (const svc of services) {
    const rt = await registry.registerService(svc);
    await rt.wait();
    console.log("  registered:", svc);
  }
  console.log("All 5 services registered. Address:", addr);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});