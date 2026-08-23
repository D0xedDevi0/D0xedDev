import sys, json, datetime, collections
# Parse cast logs from a file passed via stdin, count trades per time bucket
import re
# We'll just read block numbers
data = sys.stdin.read()
# Each log has blockNumber. Count unique and bucket by block range
blocks = re.findall(r'blockNumber: (\d+)', data)
print("Total log entries:", len(blocks))
if blocks:
    blocks = [int(b) for b in blocks]
    print("Min block:", min(blocks), "Max block:", max(blocks))
    # current base block ~49974142, ~2s per block
    cur = 49974142
    print("Blocks elapsed since oldest:", cur - min(blocks))
    hours = (cur - min(blocks)) * 2 / 3600
    print("Hours span (2s/block):", round(hours, 2))
