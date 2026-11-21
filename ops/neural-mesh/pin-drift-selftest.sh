#!/usr/bin/env bash
# One-shot diagnostic: WHERE does a cron `script` actually execute, and can the
# pin drift check work there? Prints environment facts + a forced clean report.
echo "=== cron script runtime probe ==="
echo "hostname : $(hostname)"
echo "date_utc : $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "whoami   : $(whoami)"
echo "HOME     : ${HOME:-<unset>}"
echo "PATH     : ${PATH:-<unset>}"
echo "python3  : $(command -v python3 || echo MISSING)"
echo "ssh      : $(command -v ssh || echo MISSING)"
echo "pin_file : /opt/data/neural-mesh-identity-pin.json readable=$([ -r /opt/data/neural-mesh-identity-pin.json ] && echo yes || echo NO)"
echo "scripts  : $(ls /opt/data/scripts/pin-drift-check.sh 2>/dev/null || echo MISSING)"
echo "sshcfg   : readable=$([ -r /opt/data/.ssh/config ] && echo yes || echo NO)"
echo
echo "=== forced drift-check run (PIN_DRIFT_ALWAYS=1) ==="
PIN_DRIFT_ALWAYS=1 bash /opt/data/scripts/pin-drift-check.sh
echo "=== drift-check exit code: $? ==="
