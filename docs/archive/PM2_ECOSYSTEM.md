# PM2 Ecosystem Guide — D0xedDev Agent Hub

> ⚠️ **STALE — superseded.** PM2 is no longer the process manager: production
> runs in Docker under systemd on the dev-VPS. See
> [`deployment-architecture.md`](../deployment-architecture.md) for the live
> topology. Kept only as historical reference.


This document covers the PM2 process management setup for the D0xedDev platform,
which runs two long-lived services:

| Process | Runtime | Script | Default Port |
|---|---|---|---|
| `x402-server` | Node.js | `devio-x402-server/index.js` | 4020 |
| `ml-server` | Python 3 | `ml/server.py` | 5001 |

Both processes are defined in **`ecosystem.config.js`** at the repo root.

---

## Prerequisites

```bash
# PM2 (install globally once)
npm install -g pm2

# Python dependencies (for ml-server)
pip install -r ml/requirements.txt
```

---

## Starting Services

```bash
# Start all processes defined in the ecosystem file
pm2 start ecosystem.config.js

# Start a single process
pm2 start ecosystem.config.js --only ml-server
pm2 start ecosystem.config.js --only x402-server
```

---

## Day-to-Day Operations

```bash
# View all running processes
pm2 status

# Tail all logs (live)
pm2 logs

# Tail logs for a specific service
pm2 logs x402-server
pm2 logs ml-server

# Real-time dashboard (CPU, memory, logs)
pm2 monit

# Graceful reload — zero-downtime for Node, clean restart for Python
pm2 reload ecosystem.config.js

# Restart a specific service (hard restart)
pm2 restart ml-server
pm2 restart x402-server

# Stop all services
pm2 stop ecosystem.config.js

# Remove processes from PM2 registry
pm2 delete ecosystem.config.js

# Clear log files
pm2 flush
```

---

## Persist Across Reboots

Run these once after first deployment on the VPS:

```bash
pm2 save          # Save current process list
pm2 startup       # Install OS init script (follow the printed command)
```

After OS updates or manual `pm2 kill`, restore with:

```bash
pm2 resurrect
```

---

## Remote Deployment

Deploy directly from your local machine using the `deploy` block in
`ecosystem.config.js`:

```bash
# First-time setup (creates remote directory, clones repo)
pm2 deploy ecosystem.config.js production setup

# Deploy latest main branch
pm2 deploy ecosystem.config.js production
```

Or deploy manually on the VPS:

```bash
cd /data/.openclaw/workspace
git pull origin main
npm install
pm2 reload ecosystem.config.js --env production
```

---

## Health Checks

```bash
# x402 Express server
curl http://localhost:4020/health

# ML inference server
curl http://localhost:5001/health
```

Expected ML health response:

```json
{
  "status": "ok",
  "service": "ml-inference",
  "model_ready": true,
  "model_path": "/data/.openclaw/workspace/ml/models/model.joblib"
}
```

---

## Log Files

PM2 writes structured logs to `/var/log/pm2/`:

| File | Contents |
|---|---|
| `/var/log/pm2/x402-server-out.log` | x402 server stdout |
| `/var/log/pm2/x402-server-error.log` | x402 server stderr |
| `/var/log/pm2/ml-server-out.log` | ML server stdout |
| `/var/log/pm2/ml-server-error.log` | ML server stderr |

All timestamps use the format `YYYY-MM-DD HH:mm:ss Z`.

Create the log directory on a fresh VPS before starting PM2:

```bash
sudo mkdir -p /var/log/pm2
sudo chown ubuntu:ubuntu /var/log/pm2
```

---

## Scaling the ML Server

> ⚠️ Python's `fork` mode does **not** share memory across workers.
> Each worker loads the model independently — account for RAM usage
> (`~400 MB × workers`).

To run multiple ML inference workers, edit `ecosystem.config.js`:

```javascript
{
  name: 'ml-server',
  script: 'ml/server.py',
  interpreter: 'python3',
  instances: 3,        // ← increase from 1
  exec_mode: 'fork',   // keep 'fork' for Python
  // ... rest of config unchanged
}
```

Then reload:

```bash
pm2 reload ecosystem.config.js
```

Nginx (already configured in `nginx/`) will round-robin requests across
all ML worker ports automatically when you update the upstream block.

---

## Graceful Shutdown

`ml/server.py` registers SIGTERM and SIGINT handlers so PM2's
`pm2 stop` / `pm2 reload` commands trigger a clean shutdown:

1. PM2 sends `SIGTERM` to the Python process.
2. The handler sets `_is_shutting_down = True`.
3. Any new requests receive `503 Service Unavailable`.
4. The process exits cleanly.

This prevents mid-flight predictions from being silently dropped.

---

## Resource Limits

| Process | `max_memory_restart` | `max_restarts` | `min_uptime` |
|---|---|---|---|
| `x402-server` | 500 MB | 5 | 10 s |
| `ml-server` | 800 MB | 10 | 15 s |

If a process exceeds `max_memory_restart`, PM2 will automatically
restart it. If it restarts more than `max_restarts` times within
`min_uptime`, PM2 marks it as **errored** and stops restarting.

Monitor memory usage with:

```bash
pm2 status          # shows current memory
pm2 monit           # live dashboard
```
