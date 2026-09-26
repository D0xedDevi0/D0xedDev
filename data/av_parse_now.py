import subprocess, re, collections, json

RPC = "https://base-rpc.publicnode.com"
ADDR = "0x44914408af82bC9983bbb330e3578E1105e11d4e"
out = subprocess.run(["cast","logs","--from-block","51178800","--to-block","51180184",
  "--address",ADDR,"-r",RPC], capture_output=True, text=True, timeout=200).stdout

entries = re.split(r"\n(?=- address:)", out.strip())
topics = collections.Counter(); hashes=[]
for e in entries:
    ts = re.findall(r"^  topics:\n((?:    - 0x[0-9a-f]+\n?)+)", e, re.M)
    t0 = re.findall(r"    - (0x[0-9a-f]{66})", e)
    if t0: topics[t0[0]] += 1
    h = re.search(r"transactionHash: (0x[0-9a-f]+)", e)
    if h: hashes.append(h.group(1))
print("entries", len(entries), "uniq tx", len(set(hashes)))
print("--- topic0 distribution")
for t,c in topics.most_common(8):
    print(c, t)
# unique senders
uniq = list(dict.fromkeys(hashes))[:40]
from concurrent.futures import ThreadPoolExecutor
def sender(h):
    r = subprocess.run(["cast","tx","%s"%h,"--json","-r",RPC], capture_output=True, text=True, timeout=60)
    try:
        j = json.loads(r.stdout); return j.get("from")
    except Exception:
        return None
with ThreadPoolExecutor(8) as ex:
    senders = [s for s in ex.map(sender, uniq) if s]
print("sampled txs", len(uniq), "senders", len(set(senders)))
cnt = collections.Counter(senders)
print("top senders:", cnt.most_common(6))
# check code on top senders
def codecheck(a):
    r = subprocess.run(["cast","code","%s"%a,"-r",RPC], capture_output=True, text=True, timeout=60)
    return a, len(r.stdout.strip())
for a,_ in cnt.most_common(6):
    a,c = codecheck(a)
    print("code", a, "len", c)
