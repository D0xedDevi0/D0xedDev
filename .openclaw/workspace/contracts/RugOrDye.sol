// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

/**
 * @title Rug Or Dye Trying
 * @dev Prediction market for whether new Base L2 tokens will rug.
 * Powered by D0xed Dev's ML Scam Score API.
 */
contract RugOrDye is Ownable, ReentrancyGuard {
    
    struct Round {
        address token;              // The target memecoin address
        uint256 bettingEndTime;     // When betting closes (e.g., 15 mins after launch)
        uint256 resolutionTime;     // When the round can be resolved (e.g., 1 hour after launch)
        uint8 aiScamScore;          // The ML risk score (0-100) purely for frontend display
        uint256 rugPot;             // Total ETH bet on RUG
        uint256 survivePot;         // Total ETH bet on SURVIVE
        bool resolved;              // Has the round been resolved by the oracle?
        bool outcomeRug;            // The final outcome (true = rug, false = survive)
        uint256 feeAmount;          // Protocol fee collected for this round
        uint256 winnerPot;          // The net pot distributed to winners after fees
    }

    uint256 public roundCount;
    uint256 public protocolFeeBps = 500; // 5% fee (500 basis points)
    address public treasury;             // Where fees go (for $DEVIO buyback/burn)

    mapping(uint256 => Round) public rounds;
    // roundId => user => bool (betRug) => amount
    mapping(uint256 => mapping(address => mapping(bool => uint256))) public bets;
    
    // Total pending fees
    uint256 public pendingFees;

    event RoundCreated(uint256 indexed roundId, address indexed token, uint256 bettingEndTime, uint256 resolutionTime, uint8 aiScamScore);
    event BetPlaced(uint256 indexed roundId, address indexed user, bool betRug, uint256 amount);
    event RoundResolved(uint256 indexed roundId, bool outcomeRug, uint256 winnerPot, uint256 feeAmount);
    event WinningsClaimed(uint256 indexed roundId, address indexed user, uint256 amount);
    event FeesClaimed(uint256 amount);

    // Only the D0xed Dev backend oracle can create and resolve rounds
    address public oracle;

    modifier onlyOracle() {
        require(msg.sender == oracle || msg.sender == owner(), "Not authorized oracle");
        _;
    }

    constructor(address _treasury) Ownable() {
        treasury = _treasury;
        oracle = msg.sender;
    }

    /**
     * @dev Set the backend oracle address
     */
    function setOracle(address _oracle) external onlyOwner {
        oracle = _oracle;
    }

    /**
     * @dev Set the treasury address
     */
    function setTreasury(address _treasury) external onlyOwner {
        treasury = _treasury;
    }

    /**
     * @dev Update protocol fee (max 10%)
     */
    function setProtocolFeeBps(uint256 _feeBps) external onlyOwner {
        require(_feeBps <= 1000, "Fee too high");
        protocolFeeBps = _feeBps;
    }

    /**
     * @dev Create a new prediction round for a token
     */
    function createRound(
        address _token, 
        uint256 _bettingDurationSeconds, 
        uint256 _resolutionDelaySeconds, 
        uint8 _aiScamScore
    ) external onlyOracle returns (uint256) {
        roundCount++;
        uint256 bettingEndTime = block.timestamp + _bettingDurationSeconds;
        uint256 resolutionTime = block.timestamp + _resolutionDelaySeconds;

        rounds[roundCount] = Round({
            token: _token,
            bettingEndTime: bettingEndTime,
            resolutionTime: resolutionTime,
            aiScamScore: _aiScamScore,
            rugPot: 0,
            survivePot: 0,
            resolved: false,
            outcomeRug: false,
            feeAmount: 0,
            winnerPot: 0
        });

        emit RoundCreated(roundCount, _token, bettingEndTime, resolutionTime, _aiScamScore);
        return roundCount;
    }

    /**
     * @dev Place a bet in ETH on a specific round
     * @param _roundId The round ID
     * @param _betRug True if betting the token will rug, False if betting it will survive
     */
    function bet(uint256 _roundId, bool _betRug) external payable nonReentrant {
        require(msg.value > 0, "Bet amount must be > 0");
        Round storage r = rounds[_roundId];
        require(r.token != address(0), "Round does not exist");
        require(block.timestamp <= r.bettingEndTime, "Betting phase has ended");

        if (_betRug) {
            r.rugPot += msg.value;
        } else {
            r.survivePot += msg.value;
        }

        bets[_roundId][msg.sender][_betRug] += msg.value;

        emit BetPlaced(_roundId, msg.sender, _betRug, msg.value);
    }

    /**
     * @dev Resolve a round. The oracle checks the chart/liquidity off-chain and pushes the result.
     * @param _roundId The round ID
     * @param _outcomeRug True if the token rugged, False if it survived
     */
    function resolveRound(uint256 _roundId, bool _outcomeRug) external onlyOracle {
        Round storage r = rounds[_roundId];
        require(r.token != address(0), "Round does not exist");
        require(block.timestamp >= r.resolutionTime, "Too early to resolve");
        require(!r.resolved, "Round already resolved");

        r.resolved = true;
        r.outcomeRug = _outcomeRug;

        uint256 winningPot = _outcomeRug ? r.rugPot : r.survivePot;
        uint256 losingPot = _outcomeRug ? r.survivePot : r.rugPot;

        // If no one bet on the winning side, all losing funds become protocol fees (or carry over).
        // For simplicity, it goes to fees here to feed the burn flywheel.
        if (winningPot == 0) {
            r.feeAmount = losingPot;
            r.winnerPot = 0;
            pendingFees += losingPot;
        } else {
            // Take 5% fee from the losing pot (or total pot, depending on design)
            // Taking from total pot ensures protocol always earns. Let's take from total pot.
            uint256 totalPot = winningPot + losingPot;
            uint256 fee = (totalPot * protocolFeeBps) / 10000;
            
            r.feeAmount = fee;
            r.winnerPot = totalPot - fee;
            pendingFees += fee;
        }

        emit RoundResolved(_roundId, _outcomeRug, r.winnerPot, r.feeAmount);
    }

    /**
     * @dev Claim winnings for a resolved round
     */
    function claim(uint256 _roundId) external nonReentrant {
        Round storage r = rounds[_roundId];
        require(r.resolved, "Round not resolved yet");
        
        uint256 userBet = bets[_roundId][msg.sender][r.outcomeRug];
        require(userBet > 0, "No winning bet to claim");

        // Calculate user share
        uint256 winningSideTotal = r.outcomeRug ? r.rugPot : r.survivePot;
        require(winningSideTotal > 0, "No winners"); // Sanity check

        // Payout = (User's Bet / Total Winning Bets) * Net Winner Pot
        uint256 payout = (userBet * r.winnerPot) / winningSideTotal;

        // Reset user bet to prevent double claiming
        bets[_roundId][msg.sender][r.outcomeRug] = 0;

        (bool success, ) = payable(msg.sender).call{value: payout}("");
        require(success, "ETH transfer failed");

        emit WinningsClaimed(_roundId, msg.sender, payout);
    }

    /**
     * @dev Claim accumulated fees to the treasury
     */
    function claimFees() external {
        uint256 amount = pendingFees;
        require(amount > 0, "No fees to claim");
        require(treasury != address(0), "Treasury not set");

        pendingFees = 0;

        (bool success, ) = payable(treasury).call{value: amount}("");
        require(success, "ETH transfer failed");

        emit FeesClaimed(amount);
    }

    /**
     * @dev Emergency fallback to rescue stuck ETH (onlyOwner)
     */
    function emergencyWithdraw() external onlyOwner {
        uint256 balance = address(this).balance;
        (bool success, ) = payable(owner()).call{value: balance}("");
        require(success, "ETH transfer failed");
    }
}