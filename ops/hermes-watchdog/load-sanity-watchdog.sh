#!/usr/bin/env bash
# Load sanity watchdog — the one failure mode that silently kills work: runnable
# work that the hypervisor never schedules (CPU "steal"), plus the two self-inflicted
# leaks found on this box (stale browser tabs, runaway process memory).
#
# Contract (cron no_agent):
#   - quiet            -> healthy, prints nothing
#   - one line         -> first breach of a threshold, or recovery from one
#   - always exit 0    -> it reports its own findings; non-zero is reserved for crashes
# Alerts once per episode (state file), then stays silent until values recover.
#
# Thresholds measured on this box (4 vCPU / 3.8 GiB, no swap):
#   steal > 15%      : scheduler starvation; 76% was observed when work kept dying
#   load1 > 6        : 1.5x cores
#   chrome > 1200 MB : stale-tab growth (healthy clean instance ≈ 600 MB)
#   chrome CPU > 40% : the signature of accumulated tabs (idle should be < 2%)
set -u

STATE="${LOAD_SANITY_STATE:-/opt/data/.load-sanity.state}"
STEAL_TH="${LOAD_SANITY_STEAL:-15}"
LOAD_TH="${LOAD_SANITY_LOAD:-6}"
CHROME_TH="${LOAD_SANITY_CHROME_MB:-1200}"
CHROME_CPU_TH="${LOAD_SANITY_CHROME_CPU:-40}"

PREV="ok"
[ -f "$STATE" ] && PREV="$(cat "$STATE" 2>/dev/null || echo ok)"

# --- steal over an 8s window ---
read -r STEAL LOAD1 < <(python3 - <<'PY'
import time
def s(): return [int(x) for x in open('/proc/stat').readline().split()[1:9]]
a=s(); time.sleep(8); b=s()
d=[y-x for x,y in zip(a,b)]; t=sum(d) or 1
print(f"{d[7]/t*100:.1f} {open('/proc/loadavg').read().split()[0]}")
PY
)

# --- chrome footprint: RSS and CPU% over 5s ---
read -r CHROME_MB CHROME_CPU < <(python3 - <<'PY'
import os, time
def procs():
    out={}
    for p in os.listdir('/proc'):
        if not p.isdigit(): continue
        try:
            c=open(f'/proc/{p}/cmdline','rb').read()
            if b'agent-browser/browsers/chrome' not in c: continue
            s=open(f'/proc/{p}/stat').read().rsplit(')',1)[1].split()
            rss=int(open(f'/proc/{p}/statm').read().split()[1])*4096
            out[p]=(int(s[11])+int(s[12]), rss)
        except Exception: pass
    return out
a=procs(); t0=time.time(); time.sleep(5); b=procs()
mb=sum(v[1] for v in b.values())/1048576
cpu=sum((b[p][0]-a[p][0]) for p in b if p in a)/100/(time.time()-t0)*100 if a else 0
print(f"{mb:.0f} {cpu:.0f}")
PY
)

BAD=""
ISSUES=""
awk -v v="$STEAL" -v t="$STEAL_TH" 'BEGIN{exit !(v>t)}' && { ISSUES="${ISSUES}steal,"; BAD="${BAD}steal ${STEAL}% > ${STEAL_TH}% (host is not scheduling us — tools will time out); "; }
awk -v v="$LOAD1" -v t="$LOAD_TH" 'BEGIN{exit !(v>t)}' && { ISSUES="${ISSUES}load,"; BAD="${BAD}load1 ${LOAD1} > ${LOAD_TH}; "; }
[ "${CHROME_MB:-0}" -gt "$CHROME_TH" ] 2>/dev/null && { ISSUES="${ISSUES}chrome_memory,"; BAD="${BAD}chrome RSS sum ${CHROME_MB}MB > ${CHROME_TH}MB (may include shared pages); "; }
[ "${CHROME_CPU:-0}" -gt "$CHROME_CPU_TH" ] 2>/dev/null && { ISSUES="${ISSUES}chrome_cpu,"; BAD="${BAD}chrome burning ${CHROME_CPU}% of a core; "; }

if [ -n "$ISSUES" ]; then
  # Legacy 'bad' has no category information; report the first categorized sample.
  NEW=""
  OLD_IFS="$IFS"; IFS=','
  for ISSUE in $ISSUES; do
    case ",$PREV," in *",$ISSUE,"*) ;; *) NEW=1 ;; esac
  done
  IFS="$OLD_IFS"
  printf '%s\n' "$ISSUES" > "$STATE" 2>/dev/null || true
  [ -z "$NEW" ] && exit 0
  printf '🟦 LOAD: %s(steal=%s%% load1=%s chrome=%sMB/%s%%)\n' "$BAD" "$STEAL" "$LOAD1" "$CHROME_MB" "$CHROME_CPU"
  exit 0
fi

if [ "$PREV" != "ok" ]; then
  printf 'ok\n' > "$STATE" 2>/dev/null || true
  printf '🟦 LOAD: recovered — steal %s%% load1 %s chrome %sMB/%s%%\n' "$STEAL" "$LOAD1" "$CHROME_MB" "$CHROME_CPU"
  exit 0
fi

printf 'ok\n' > "$STATE" 2>/dev/null || true
exit 0
