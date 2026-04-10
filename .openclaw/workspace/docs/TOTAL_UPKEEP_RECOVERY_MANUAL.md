# 🚨 DEVIO TOTAL UPKEEP RECOVERY MANUAL 🚨
**CLASSIFICATION: ADMIN ONLY (Cody / Scott)**

This manual details the exact protocol for triggering an emergency "Total Upkeep" rollback for D0xed Dev (Devio) using the encrypted `.tar.gz.enc` backups stored in Google Drive.

## 1. What Triggers a System Rollback?
Do not run a recovery lightly. A rollback should only be executed if Devio enters a state of unrecoverable corruption or critical failure.

**Execute a Rollback If You Observe:**
- **Database Corruption:** Prisma migrations fail midway, or production tables (`agents`, `handoff_chain`, `positions`) become inaccessible.
- **State File Wiping:** JSON trading logs, open positions, or critical `MEMORY.md` logs are zeroed out or overwritten maliciously.
- **Rogue Alignment / Execution:** Devio begins executing non-compliant code, spamming API endpoints excessively, or acting outside his ethical/Based alignment.
- **Catastrophic Deployment Failure:** A `git pull --rebase` or `npm ci` command completely breaks the VPS server architecture, causing 500/502 Bad Gateway errors across all endpoints that cannot be easily reverted via git.
- **Gateway Death Loop:** OpenClaw gateway enters a continuous reboot cycle and fails to respond to any Telegram or internal heartbeat commands.

## 2. Recovery Protocol (How to Execute)
If the above triggers are met, execute this protocol. 

**Requirements:**
1. The encrypted backup file (`Devio-Total-Upkeep-YYYYMMDD.tar.gz.enc`) from Google Drive.
2. The AES-256 Decryption Key (provided to Cody via Telegram/DM).

**Steps:**
1. Download the encrypted backup file from Google Drive to your local machine, or directly to the Hostinger VPS via `wget`/`curl`/SCP.
2. SSH into the Hostinger VPS (`ssh root@<VPS_IP>`).
3. If the backup is local, upload it to the VPS via SCP:
   ```bash
   scp path/to/Devio-Total-Upkeep...tar.gz.enc root@<VPS_IP>:/tmp/
   ```
4. On the VPS, execute the recovery script:
   ```bash
   /data/.openclaw/workspace/scripts/recover-devio.sh
   ```
5. Follow the on-screen prompts:
   - Provide the path to the backup file (e.g., `/tmp/Devio-Total-Upkeep-20260331_210802.tar.gz.enc`).
   - Paste the AES-256 Decryption Key when prompted.

## 3. What the Script Does (Under the Hood)
The script ensures zero data is permanently lost during a recovery, even the corrupted data.
- **Stops the Bleeding:** Kills all PM2 processes and the OpenClaw Gateway to prevent further writes.
- **Decryption:** Securely decrypts the tarball into `/tmp`.
- **Quarantine:** Moves the current (corrupted) `/data/.openclaw/workspace` directory to a timestamped folder in `/tmp/corrupted_workspace_YYYYMMDD` so it can be autopsied later.
- **Restoration:** Unpacks the pristine backup directly into `/data/.openclaw/`.
- **Reboot:** Automatically restarts the PM2 API servers, Social Engines, and OpenClaw Gateway.

## 4. Post-Recovery
Once the script says `TOTAL UPKEEP SUCCESSFUL`, Devio is back online. 
Send a message to Devio on Telegram to verify cognitive function: `"Status report."`

## 5. Fail-Safe Auto-Rollback Timer (10 Min)
Before pulling any PR or merging `origin/main` to the VPS, the deployment should be triggered via `/data/.openclaw/workspace/scripts/deploy-with-failsafe.sh` instead of the standard `deploy.sh`.

**How the 10-Minute Fail-Safe Works:**
1. The script automatically identifies the most recent `.tar.gz.enc` backup payload.
2. It launches a detached background watcher that sleeps for exactly 600 seconds (10 minutes).
3. It then executes the standard `./scripts/deploy.sh` (which handles `npm ci`, Prisma migrations, and building the frontend).
4. After the deployment succeeds, Devio has exactly 10 minutes to run self-diagnostics (e.g., verifying `pm2` logs, pinging mainnet API endpoints).
5. If Devio determines the architecture is stable, he must execute `touch /tmp/deploy_success`.
6. If the 10-minute timer expires and `/tmp/deploy_success` does **not** exist (e.g., Devio goes offline, SSH crashes, or PM2 fails), the watcher automatically retrieves the encryption key from `/data/.openclaw/credentials/`, decrypts the payload, quarantines the corrupted workspace, and automatically restores the system to the backup state.

This ensures absolutely zero downtime if a deployment fatally severs Devio's connection to the world.
