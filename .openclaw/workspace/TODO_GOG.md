# Google Workspace Integration Tasks
- [ ] Receive Google `client_secret.json` for `basednukem@gmail.com`.
- [ ] Authenticate `gog` CLI: `gog auth credentials <file>` and `gog auth add basednukem@gmail.com`.
- [ ] Modify `scripts/backup-devio.sh` to upload the encrypted `.tar.gz` to Google Drive via `gog drive upload`.
- [ ] Test calendar integration via `gog calendar` to log deployments or milestones.
