//  ____   ___             _ ____            
// |  _ \ / _ \__  _____  __| |  _ \  _____   __
// | | | | | | \ \/ / _ \/ _` | | | |/ _ \ \ / /
// | |_| | |_| |>  <  __/ (_| | |_| |  __/\ V / 
// |____/ \___//_/\_\___|\__,_|____/ \___| \_/  
//
// D0xedDev — Based AI Builder on Base L2
// https://d0xeddev.xyz
//
// NOTE: This file is mirrored in devio-contracts/contracts/ (Hardhat compilation target).
// contracts/ is the canonical reference; devio-contracts/contracts/ is the working build dir.
// Keep both in sync when editing this file.

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/governance/Governor.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorSettings.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorCountingSimple.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorVotes.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorVotesQuorumFraction.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorTimelockControl.sol";

/**
 * @title DevioGovernor
 * @author D0xedDev (d0xeddev.xyz)
 * @notice On-chain DAO governance for the D0xedDev platform.
 *
 * $DEVIO token holders vote on protocol changes including:
 *  - Flywheel burn-percentage adjustments
 *  - Agent registry policies
 *  - Treasury allocation
 *  - Protocol upgrades
 *
 * Governance parameters (all adjustable via governance proposals):
 *  - Voting delay:    1 block  (~2 s on Base L2)
 *  - Voting period:   50400 blocks (~7 days on Base L2)
 *  - Proposal threshold: 100,000 DEVIO (0.01% of total supply)
 *  - Quorum:          4% of total supply (GovernorVotesQuorumFraction)
 *
 * Execution is guarded by a DevioTimelock (minimum 48-hour delay).
 */
contract DevioGovernor is
    Governor,
    GovernorSettings,
    GovernorCountingSimple,
    GovernorVotes,
    GovernorVotesQuorumFraction,
    GovernorTimelockControl
{
    // ── Constructor ───────────────────────────────────────────────────

    /**
     * @param _token    Address of the DEVIO ERC20Votes token.
     * @param _timelock Address of the DevioTimelock controller.
     */
    constructor(IVotes _token, TimelockController _timelock)
        Governor("DevioGovernor")
        GovernorSettings(
            1,      // votingDelay: 1 block (~2 s on Base L2)
            50400,  // votingPeriod: 50,400 blocks (~7 days at 2 s/block)
            100_000e18 // proposalThreshold: 100,000 DEVIO
        )
        GovernorVotes(_token)
        GovernorVotesQuorumFraction(4) // 4% quorum
        GovernorTimelockControl(_timelock)
    {}

    // ── Overrides required by Solidity ────────────────────────────────

    /// @inheritdoc IGovernor
    function votingDelay()
        public
        view
        override(Governor, GovernorSettings)
        returns (uint256)
    {
        return super.votingDelay();
    }

    /// @inheritdoc IGovernor
    function votingPeriod()
        public
        view
        override(Governor, GovernorSettings)
        returns (uint256)
    {
        return super.votingPeriod();
    }

    /// @inheritdoc Governor
    function quorum(uint256 blockNumber)
        public
        view
        override(Governor, GovernorVotesQuorumFraction)
        returns (uint256)
    {
        return super.quorum(blockNumber);
    }

    /// @inheritdoc IGovernor
    function proposalThreshold()
        public
        view
        override(Governor, GovernorSettings)
        returns (uint256)
    {
        return super.proposalThreshold();
    }

    /// @inheritdoc Governor
    function state(uint256 proposalId)
        public
        view
        override(Governor, GovernorTimelockControl)
        returns (ProposalState)
    {
        return super.state(proposalId);
    }

    /// @inheritdoc Governor
    function proposalNeedsQueuing(uint256 proposalId)
        public
        view
        override(Governor, GovernorTimelockControl)
        returns (bool)
    {
        return super.proposalNeedsQueuing(proposalId);
    }

    /// @inheritdoc Governor
    function _queueOperations(
        uint256 proposalId,
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        bytes32 descriptionHash
    ) internal override(Governor, GovernorTimelockControl) returns (uint48) {
        return super._queueOperations(proposalId, targets, values, calldatas, descriptionHash);
    }

    /// @inheritdoc Governor
    function _executeOperations(
        uint256 proposalId,
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        bytes32 descriptionHash
    ) internal override(Governor, GovernorTimelockControl) {
        super._executeOperations(proposalId, targets, values, calldatas, descriptionHash);
    }

    /// @inheritdoc Governor
    function _cancel(
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        bytes32 descriptionHash
    ) internal override(Governor, GovernorTimelockControl) returns (uint256) {
        return super._cancel(targets, values, calldatas, descriptionHash);
    }

    /// @inheritdoc Governor
    function _executor()
        internal
        view
        override(Governor, GovernorTimelockControl)
        returns (address)
    {
        return super._executor();
    }
}
