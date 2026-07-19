// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import "forge-std/Script.sol";
import "../contracts/D0xedDev.sol";

/// @title Batch-mint gas probe (the ERC721A flat-curve proof)
/// @notice Run against a local anvil node:
///   anvil &   # in another shell, or let the harness start it
///   forge script script/GasProbe.s.sol --rpc-url http://127.0.0.1:8545 -vvv
/// Prints the gas consumed by mint() at increasing batch sizes so you can see
/// the cost stays ~flat (one packed ownership write per contiguous run).
contract GasProbe is Script {
    function run() external {
        vm.startBroadcast();
        D0xedDev t = new D0xedDev(10_000, 0, 100, "ipfs://x/", 500);
        t.setMintConfig(0, 100, true);
        vm.stopBroadcast();

        uint256 start;
        uint256 used;

        start = gasleft();
        t.mint(1);
        used = start - gasleft();
        console.log("mint qty=  1  gas:", used);

        start = gasleft();
        t.mint(5);
        used = start - gasleft();
        console.log("mint qty=  5  gas:", used);

        start = gasleft();
        t.mint(25);
        used = start - gasleft();
        console.log("mint qty= 25  gas:", used);

        start = gasleft();
        t.mint(100);
        used = start - gasleft();
        console.log("mint qty=100  gas:", used);
    }
}
