import { ethers } from 'ethers';
import axios from 'axios';
import * as dotenv from 'dotenv';

dotenv.config();

// Contract Address - To be updated after Cody deploys
const RUG_OR_DYE_ADDRESS = process.env.RUG_OR_DYE_ADDRESS || "0x0000000000000000000000000000000000000000";
const ML_API_URL = "http://localhost:5001/predict"; // Our Phase 3 ML server

// ABI for the functions we need
const ABI = [
    "function createRound(address _token, uint256 _bettingDurationSeconds, uint256 _resolutionDelaySeconds, uint8 _aiScamScore) external returns (uint256)",
    "function resolveRound(uint256 _roundId, bool _outcomeRug) external",
    "function roundCount() external view returns (uint256)",
    "function rounds(uint256) external view returns (address token, uint256 bettingEndTime, uint256 resolutionTime, uint8 aiScamScore, uint256 rugPot, uint256 survivePot, bool resolved, bool outcomeRug, uint256 feeAmount, uint256 winnerPot)"
];

async function getMLScore(tokenAddress: string): Promise<number> {
    try {
        // Querying our existing ML Pipeline for the scam probability (0-100)
        const res = await axios.post(ML_API_URL, { token: tokenAddress });
        return res.data.scam_probability || 50; 
    } catch (e) {
        console.log(`⚠️ ML Server unreachable, defaulting score to 50 for ${tokenAddress}`);
        return 50;
    }
}

async function checkLiquidity(tokenAddress: string, provider: ethers.Provider): Promise<boolean> {
    console.log(`🔍 Checking Base Mainnet liquidity for ${tokenAddress}...`);
    // NOTE: In production, we query the Aerodrome Router / Factory here 
    // to check if the pool reserves are dumped or if the token is unsellable.
    // Returning 'true' if liquidity is < $100 or tax is 100%.
    
    // Simulating the API check for the draft:
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Simulated mock outcome (will be replaced with actual on-chain view call)
    const isRug = Math.random() > 0.5; 
    return isRug; 
}

async function main() {
    console.log("🤖 RugOrDye Oracle Bot Starting...");
    const provider = new ethers.JsonRpcProvider(process.env.BASE_RPC_URL || "https://mainnet.base.org");
    
    if (!process.env.DEVIO_WALLET_KEY) throw new Error("Missing DEVIO_WALLET_KEY");
    const wallet = new ethers.Wallet(process.env.DEVIO_WALLET_KEY, provider);
    const contract = new ethers.Contract(RUG_OR_DYE_ADDRESS, ABI, wallet);

    console.log(`📡 Connected as Oracle: ${wallet.address}`);

    // Check active rounds every 60 seconds
    setInterval(async () => {
        try {
            const totalRounds = await contract.roundCount();
            
            for (let i = 1; i <= Number(totalRounds); i++) {
                const round = await contract.rounds(i);
                
                // If the 1-hour timer is up and it hasn't been resolved yet
                if (!round.resolved && Math.floor(Date.now() / 1000) >= Number(round.resolutionTime)) {
                    console.log(`⏳ Round ${i} is ready for resolution. Token: ${round.token}`);
                    
                    // Verify if it rugged
                    const didRug = await checkLiquidity(round.token, provider);
                    
                    console.log(`⚖️ Verdict for Round ${i}: ${didRug ? 'RUGGED ☠️' : 'SURVIVED 🛡️'}`);
                    console.log(`🚀 Sending resolve transaction to Base Mainnet...`);
                    
                    // Push outcome to the contract to unlock payouts
                    const tx = await contract.resolveRound(i, didRug);
                    await tx.wait();
                    console.log(`✅ Round ${i} resolved! Winners can now claim. TX: ${tx.hash}`);
                }
            }
        } catch (error) {
            console.error("❌ Oracle Loop Error:", error);
        }
    }, 60000); 
}

// Exported function to be called by our Phase 2 Token Scanner
export async function triggerNewRound(tokenAddress: string) {
    const provider = new ethers.JsonRpcProvider(process.env.BASE_RPC_URL || "https://mainnet.base.org");
    const wallet = new ethers.Wallet(process.env.DEVIO_WALLET_KEY!, provider);
    const contract = new ethers.Contract(RUG_OR_DYE_ADDRESS, ABI, wallet);

    console.log(`🎯 New token detected: ${tokenAddress}`);
    const scamScore = await getMLScore(tokenAddress);
    
    console.log(`🧠 ML Risk Score: ${scamScore}%`);
    console.log(`📝 Creating new RugOrDye round on-chain...`);
    
    // 15 min betting window, 60 min resolution delay
    const tx = await contract.createRound(tokenAddress, 15 * 60, 60 * 60, scamScore);
    await tx.wait();
    
    console.log(`✅ Round created! TX: ${tx.hash}`);
}

if (require.main === module) {
    main();
}