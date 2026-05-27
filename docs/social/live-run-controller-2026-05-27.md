# Social live-run controller — 2026-05-27

This runbook adds a single safe entrypoint for bounded social-engine runs. It is designed for the first controlled live windows after the receipt-backed admin recap work.

## Why this exists

Directly launching `npm run social:start` leaves too much room for operator drift: missing max runtime, accidentally enabling backlog replies, running multiple writers, or forgetting the approval gate. The controller centralizes the safe defaults and writes a private recap after the child process exits.

## Safe defaults

The controller defaults to:

- bounded runtime via `SOCIAL_MAX_RUNTIME_MINUTES`
- `SOCIAL_AUTO_REPLY_TIER=safe_only`
- `SOCIAL_REPLY_TO_EXISTING_BACKLOG=false`
- `VISUAL_ENGINE_ENABLED=false`
- `SOCIAL_TIMER_UNREF=false` so the self-stop timer can fire
- one writer only; refuses to start if another social writer is detected
- strict `social-deploy-doctor` before launch
- redacted private log + recap paths under ignored `logs/`

## 3h bounded live run

Recommended first live validation after deploy:

```bash
SOCIAL_LIVE_POSTING_APPROVED='APPROVE EXECUTION' \
  npm run social:live:controller -- \
  --live \
  --duration-minutes 180 \
  --post-interval-minutes 60 \
  --mention-poll-seconds 180
```

This maps to:

- `SOCIAL_DRY_RUN=false`
- `SOCIAL_MAX_RUNTIME_MINUTES=180`
- one initial post unless `--no-initial-post` is provided
- scheduled posts every 60 minutes unless `--no-scheduler` is provided
- safe-only mention posture
- no existing backlog replies
- no visual engine side effects

## Dry-run rehearsal

```bash
npm run social:live:controller -- --dry-run --duration-minutes 5 --no-scheduler --no-initial-post --skip-doctor
```

Use `--skip-doctor` only for local dry-run/dev checks. Do not skip strict doctor for real live windows.

## Private recap

At exit the controller writes a private recap JSON, for example:

```json
{
  "kind": "social_live_run_controller_recap",
  "status": "completed",
  "exitCode": 0,
  "signal": null,
  "mode": "live",
  "durationMinutes": 180,
  "posture": {
    "safeOnlyReplies": true,
    "backlogRepliesEnabled": false,
    "visualEngineEnabled": false,
    "selfStopConfigured": true
  },
  "counters": {
    "postedTweetsSinceStart": 0,
    "blockedOrSkippedEventsSinceStart": 0
  }
}
```

When the controller or child process is terminated by a signal (e.g. `SIGINT`, `SIGTERM`, `SIGQUIT`, `SIGKILL`), the recap `status` is `"terminated"` and the `signal` field records the signal name:

```json
{
  "status": "terminated",
  "exitCode": null,
  "signal": "SIGTERM"
}
```

The process also exits with a shell-style exit code (`128 + signal number`), so process monitors (systemd, Docker, etc.) can distinguish signal terminations from normal exits. For example: `SIGTERM` → exit code `143`, `SIGINT` → exit code `130`, `SIGKILL` → exit code `137`.

The recap references `skills/social-engine/data/live-window-receipts.json`, `posted-tweets.json`, and `engagement-log.json` without committing those runtime files.

## Flip-on criteria

Do not start the 3h bounded live run until:

1. latest `main` is deployed and GitHub checks are green,
2. smoke checks pass for `d0xeddev.com` and `api.d0xeddev.com`,
3. no existing social writer process is running,
4. `SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION` is set only for the launch command,
5. `SOCIAL_MAX_RUNTIME_MINUTES=180` is active,
6. admin dashboard can show the private live-window recap after the run.

## Post-run checks

After the run:

1. read the controller recap under `logs/`,
2. inspect admin social Live Window Recap,
3. verify self-stop receipt exists,
4. verify no writer process remains,
5. only then consider a longer 8–12h bounded window.
