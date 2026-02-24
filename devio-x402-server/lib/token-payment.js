/**
 * Token Payment Verification
 * Validates on-chain ERC20 token transfers for x402 dual-token endpoints.
 */

import { JsonRpcProvider, AbiCoder, parseUnits, id as ethersId } from 'ethers';

const DEVIO_TOKEN_ADDRESS = process.env.DEVIO_TOKEN_ADDRESS;
const USDC_TOKEN_ADDRESS = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'; // Base USDC (6 decimals)

// ERC20 Transfer event topic: keccak256("Transfer(address,address,uint256)")
const TRANSFER_TOPIC = ethersId('Transfer(address,address,uint256)');

/**
 * Verify an on-chain ERC20 transfer by inspecting the transaction receipt logs.
 *
 * @param {string} tokenAddress - ERC20 contract address
 * @param {number} tokenDecimals - Decimal places for the token (6 for USDC, 18 for DEVIO)
 * @param {string} fromAddress - Expected sender wallet
 * @param {string} toAddress - Expected recipient (treasury)
 * @param {string} amount - Human-readable amount (e.g. "0.02" USDC or "50" DEVIO)
 * @param {string} txHash - Transaction hash to inspect
 * @returns {Promise<boolean>}
 */
export async function verifyTokenTransfer(tokenAddress, tokenDecimals, fromAddress, toAddress, amount, txHash) {
  const rpcUrl = process.env.BASE_RPC_URL;
  if (!rpcUrl) {
    console.error('❌ BASE_RPC_URL is not configured');
    return false;
  }

  try {
    const provider = new JsonRpcProvider(rpcUrl);
    const receipt = await provider.getTransactionReceipt(txHash);

    if (!receipt) {
      console.log(`❌ Transaction not found: ${txHash}`);
      return false;
    }

    if (!receipt.logs || receipt.logs.length === 0) {
      console.log(`❌ No logs in transaction: ${txHash}`);
      return false;
    }

    const abiCoder = AbiCoder.defaultAbiCoder();

    // Find a Transfer log that matches all criteria
    const transferLog = receipt.logs.find((log) => {
      if (log.topics[0] !== TRANSFER_TOPIC) return false;
      if (log.address.toLowerCase() !== tokenAddress.toLowerCase()) return false;

      try {
        const sender = abiCoder.decode(['address'], log.topics[1])[0];
        const recipient = abiCoder.decode(['address'], log.topics[2])[0];
        return (
          sender.toLowerCase() === fromAddress.toLowerCase() &&
          recipient.toLowerCase() === toAddress.toLowerCase()
        );
      } catch {
        return false;
      }
    });

    if (!transferLog) {
      console.log(`❌ Matching Transfer log not found for ${fromAddress} → ${toAddress} in ${txHash}`);
      return false;
    }

    // Verify the transferred amount meets the minimum required
    const decodedAmount = abiCoder.decode(['uint256'], transferLog.data)[0];
    const expectedAmount = parseUnits(amount, tokenDecimals);

    if (decodedAmount < expectedAmount) {
      console.log(`❌ Insufficient amount: expected ${expectedAmount}, got ${decodedAmount}`);
      return false;
    }

    console.log(`✅ Token transfer verified: ${txHash}`);
    return true;
  } catch (err) {
    console.error(`❌ Verification error for ${txHash}:`, err.message);
    return false;
  }
}

/**
 * Verify a USDC transfer (6 decimals).
 */
export async function verifyUSDCTransfer(fromAddress, toAddress, amount, txHash) {
  return verifyTokenTransfer(USDC_TOKEN_ADDRESS, 6, fromAddress, toAddress, amount, txHash);
}

/**
 * Verify a $DEVIO transfer (18 decimals).
 */
export async function verifyDEVIOTransfer(fromAddress, toAddress, amount, txHash) {
  if (!DEVIO_TOKEN_ADDRESS) {
    console.error('❌ DEVIO_TOKEN_ADDRESS not configured');
    return false;
  }
  return verifyTokenTransfer(DEVIO_TOKEN_ADDRESS, 18, fromAddress, toAddress, amount, txHash);
}
