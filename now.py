import subprocess, datetime

RPC = "https://mainnet.base.org"
def run(cmd):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    return r.stdout

# cast block-number returns DECIMAL. cast block timestamp returns decimal seconds.
now_blk = run(f"cast block-number -r {RPC}").strip()
now_ts = run(f"cast block {now_blk} --rpc-url {RPC} -f timestamp").strip()
print("now_blk:", now_blk, "now_ts(dec):", now_ts)
now_dt = datetime.datetime.fromtimestamp(int(now_ts), datetime.timezone.utc)
print("Current Base time:", now_dt.strftime('%Y-%m-%d %H:%M:%SZ'))

last_ts = run(f"cast block 49949386 --rpc-url {RPC} -f timestamp").strip()
ldt = datetime.datetime.fromtimestamp(int(last_ts), datetime.timezone.utc)
print("Last 2a11d0b0 trade at:", ldt.strftime('%Y-%m-%d %H:%M:%SZ'))
print("Minutes since last 2a11d0b0 trade:", round((now_dt-ldt).total_seconds()/60,1))
