import { ethers } from 'ethers';
const provider = new ethers.JsonRpcProvider('https://mainnet.base.org');
const ERC20_ABI = ['function balanceOf(address account) view returns (uint256)'];
const USDC_ADDR = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const wallet = '0x23129c0472172D75bEd1e6dd061301796760Ecd9';

async function run() {
  const usdc = new ethers.Contract(USDC_ADDR, ERC20_ABI, provider);
  const bal = await usdc.balanceOf(wallet);
  console.log('USDC Balance:', ethers.formatUnits(bal, 6));
}
run();