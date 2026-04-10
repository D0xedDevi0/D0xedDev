#!/bin/bash
set -e

BACKUP_DIR="/tmp/devio_backups"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
WORKSPACE="/data/.openclaw/workspace"
ARCHIVE_NAME="Devio-Total-Upkeep-${TIMESTAMP}.tar.gz"
ENCRYPTED_NAME="${ARCHIVE_NAME}.enc"

mkdir -p "$BACKUP_DIR"

echo "Calculating workspace size (excluding heavy dirs)..."
# Estimate size
du -sh --exclude=".git" --exclude="node_modules" --exclude=".next" --exclude="venv" --exclude="__pycache__" "$WORKSPACE"

echo "Creating tarball..."
tar -czf "${BACKUP_DIR}/${ARCHIVE_NAME}" \
    --exclude=".git" \
    --exclude="node_modules" \
    --exclude=".next" \
    --exclude="venv" \
    --exclude="__pycache__" \
    -C /data/.openclaw workspace

echo "Tarball created: ${BACKUP_DIR}/${ARCHIVE_NAME}"
ls -lh "${BACKUP_DIR}/${ARCHIVE_NAME}"

# Generate a strong 256-bit encryption key (32 bytes -> hex)
KEY=$(openssl rand -hex 32)

echo "Encrypting backup..."
# Encrypt using aes-256-cbc
openssl enc -aes-256-cbc -salt -in "${BACKUP_DIR}/${ARCHIVE_NAME}" -out "${BACKUP_DIR}/${ENCRYPTED_NAME}" -k "$KEY" -pbkdf2

echo "Encrypted backup created: ${BACKUP_DIR}/${ENCRYPTED_NAME}"
ls -lh "${BACKUP_DIR}/${ENCRYPTED_NAME}"

# Save the key securely in the credentials directory (accessible to Devio, but not in git workspace)
CRED_DIR="/data/.openclaw/credentials"
mkdir -p "$CRED_DIR"
echo "$KEY" > "${CRED_DIR}/devio_backup_key_${TIMESTAMP}.txt"
chmod 600 "${CRED_DIR}/devio_backup_key_${TIMESTAMP}.txt"

echo "Done."
echo "KEY_GENERATED=$KEY"
echo "SIZE_BYTES=$(stat -c%s "${BACKUP_DIR}/${ENCRYPTED_NAME}")"

echo "Uploading to Google Drive via gog CLI..."
gog drive upload "${BACKUP_DIR}/${ENCRYPTED_NAME}" --account basednukem@gmail.com

echo "Backup complete and uploaded to Drive."
