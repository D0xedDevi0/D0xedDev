#!/bin/bash
# ==============================================================================
# DEVIO TOTAL UPKEEP - DEPLOY WITH FAIL-SAFE TIMER (10 MIN)
# Designed for Cody / Scott
# ==============================================================================
set -e

WORKSPACE="/data/.openclaw/workspace"
RECOVERY_SCRIPT="/data/.openclaw/workspace/scripts/recover-devio.sh"
BACKUP_ARCHIVE=$(ls -t /data/.openclaw/workspace/docs/Devio-Total-Upkeep-*.tar.gz.enc | head -n 1)

if [ -z "$BACKUP_ARCHIVE" ]; then
    echo "❌ ERROR: No encrypted backup found in docs/ to use for the fail-safe timer."
    exit 1
fi

echo "====================================================="
echo "🚨 INITIATING LIVE DEPLOYMENT WITH 10-MIN FAIL-SAFE 🚨"
echo "====================================================="
echo "If the deployment breaks the system or I (Devio) go unresponsive,"
echo "this node will AUTOMATICALLY rollback using: $BACKUP_ARCHIVE"
echo "in exactly 10 minutes."
echo "To cancel the rollback, I must execute: touch /tmp/deploy_success"
echo ""

# Cleanup previous success flags
rm -f /tmp/deploy_success

# Spin up a background watcher that waits 10 minutes (600 seconds)
# and checks if the success flag was created.
(
    sleep 600
    if [ ! -f /tmp/deploy_success ]; then
        echo ""
        echo "🚨 [FAIL-SAFE TIMER EXPIRED] - DEPLOY_SUCCESS FLAG NOT FOUND! 🚨"
        echo "Initiating automatic rollback protocol..."
        # NOTE: Automated rollback requires the key. Since it's automated, we must supply the key directly from credentials.
        KEY_FILE=$(ls -t /data/.openclaw/credentials/devio_backup_key_*.txt | head -n 1)
        if [ -f "$KEY_FILE" ]; then
            DECRYPT_KEY=$(cat "$KEY_FILE")
            
            # Stop services
            pm2 stop all 2>/dev/null || true
            
            DECRYPTED_TAR="/tmp/auto_recovery_payload_$(date +%s).tar.gz"
            if openssl enc -d -aes-256-cbc -in "$BACKUP_ARCHIVE" -out "$DECRYPTED_TAR" -k "$DECRYPT_KEY" -pbkdf2; then
                # Quarantine
                CORRUPT_DIR="/tmp/corrupted_workspace_auto_$(date +"%Y%m%d_%H%M%S")"
                mv /data/.openclaw/workspace "$CORRUPT_DIR" || true
                
                # Restore
                tar -xzf "$DECRYPTED_TAR" -C /data/.openclaw/
                rm -f "$DECRYPTED_TAR"
                
                # Restart (OpenClaw will restart automatically on exit if running under PM2/systemd, but we'll try to kick it anyway)
                cd /data/.openclaw/workspace
                pm2 restart all 2>/dev/null || true
                echo "✅ AUTOMATIC ROLLBACK COMPLETE."
            else
                echo "❌ FAIL-SAFE AUTO-DECRYPT FAILED."
            fi
        else
            echo "❌ FAIL-SAFE ERROR: Cannot find encryption key."
        fi
    else
        echo "✅ [FAIL-SAFE TIMER] Success flag detected. Auto-rollback cancelled."
    fi
) &

WATCHER_PID=$!
echo "⏳ Fail-safe timer started (PID: $WATCHER_PID). You have 10 minutes."
echo "Executing /scripts/deploy.sh now..."

cd "$WORKSPACE"
chmod +x scripts/deploy.sh
# Execute the actual deploy script
./scripts/deploy.sh

echo ""
echo "====================================================="
echo "🚀 DEPLOY SCRIPT COMPLETED."
echo "Devio must now run system checks (verify-mainnet, pm2 logs)."
echo "Once verified, Devio must run: 'touch /tmp/deploy_success'"
echo "to cancel the fail-safe rollback."
echo "====================================================="
