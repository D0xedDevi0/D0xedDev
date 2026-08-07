#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const STORE = '/opt/data/D0XEDDEV/x402-receipts.json';

function load() {
  return JSON.parse(fs.readFileSync(STORE, 'utf8'));
}

function save(data) {
  data.updatedAt = new Date().toISOString();
  fs.writeFileSync(STORE, JSON.stringify(data, null, 2));
}

const cmd = process.argv[2];
const args = process.argv.slice(3);

if (cmd === 'add') {
  const store = load();
  const entry = {
    id: `rec_${String(store.receipts.length + 1).padStart(3,'0')}`,
    service: args[0] || 'unknown',
    requestId: args[1] || '',
    receiptId: args[2] || '',
    solanaTxHash: args[3] || '',
    baseTxHash: args[4] || '',
    amount: args[5] || '0.002',
    asset: args[6] || 'USDC',
    network: args[7] || 'solana',
    wallet: args[8] || 'AoUw4WHrDR2K4Wju1jLEak4cNNTStxtV8PGRqz16hVw1',
    payTo: args[9] || 'AX1TzKChcrgjVW2JMtcYFLgxerfH1XfW7etuSdMSUKh5',
    timestamp: new Date().toISOString(),
    status: 'settled'
  };
  store.receipts.push(entry);
  save(store);
  console.log(JSON.stringify(entry, null, 2));
} else if (cmd === 'list') {
  const store = load();
  store.receipts.forEach(r => {
    console.log(`${r.id} | ${r.timestamp} | ${r.solanaTxHash.substring(0,20)}... | ${r.amount} ${r.asset} | ${r.status}`);
  });
} else if (cmd === 'last') {
  const store = load();
  const last = store.receipts[store.receipts.length - 1];
  console.log(JSON.stringify(last, null, 2));
} else {
  console.log(`Usage: receipt-store <add|list|last> [args]`);
  console.log(`  add <service> <requestId> <receiptId> <solTx> <baseTx> <amount> <asset> <network> <wallet> <payTo>`);
}
