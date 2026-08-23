#!/bin/bash
RPC="https://mainnet.base.org"
for addr in 0x5421f8fae4dd5e1242870a5e4fe81d63327dcaa1 0x58b8bd0ca4ec75f1 0x8bc297653709e7128be8562b87c53563c4793dc0 0x68f39a46ae67f083 0xe5ea59c2e1644a840a0f46a3b7ff9a8689c6d602 0x01f8b9484b95f9e118a5b0593e513bdba47ad7da 0xd8a26ece43abd869c1d3fcf99fc90868864bac2b; do
  code=$(cast code "$addr" -r "$RPC" 2>/dev/null)
  if [ -z "$code" ] || [ "$code" = "0x" ]; then
    kind="EOA"
  else
    clen=$(( ${#code} - 2 ))
    kind="CONTRACT (${clen} bytes code)"
  fi
  echo "$addr -> $kind"
done
