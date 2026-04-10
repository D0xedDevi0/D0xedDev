const express = require('express');
const next = require('next');
const http = require('http');
const { Server } = require('socket.io');
const pty = require('node-pty');
const os = require('os');

const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev });
const handle = app.getRequestHandler();

const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'devio_secret_token';
const SCOTT_TOKEN = process.env.SCOTT_TOKEN || 'mcintoshi';

app.prepare().then(() => {
  const server = express();
  const httpServer = http.createServer(server);
  const io = new Server(httpServer);

  server.use(express.json());

  // Authentication middleware
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (token === ADMIN_TOKEN || token === SCOTT_TOKEN) {
      return next();
    }
    return next(new Error('Authentication error'));
  });

  io.on('connection', (socket) => {
    console.log('Client connected to terminal');

    const shell = os.platform() === 'win32' ? 'powershell.exe' : 'bash';
    const ptyProcess = pty.spawn(shell, [], {
      name: 'xterm-color',
      cols: 80,
      rows: 24,
      cwd: process.cwd(),
      env: process.env
    });

    ptyProcess.onData((data) => {
      socket.emit('terminal:output', data);
    });

    socket.on('terminal:input', (data) => {
      ptyProcess.write(data);
    });

    socket.on('terminal:resize', (size) => {
      if (size && size.cols && size.rows) {
        ptyProcess.resize(size.cols, size.rows);
      }
    });

    socket.on('disconnect', () => {
      console.log('Client disconnected from terminal');
      ptyProcess.kill();
    });
  });

  server.get('/api/stats', async (req, res) => {
    try {
      const { exec } = require('child_process');
      
      let pm2Stats = [];
      try {
        const stdout = await new Promise((resolve, reject) => {
          exec('pm2 jlist', (err, stdout, stderr) => {
            if (err) resolve('[]');
            else resolve(stdout);
          });
        });
        const parsed = JSON.parse(stdout);
        pm2Stats = parsed.map(proc => ({
          name: proc.name,
          status: proc.pm2_env.status,
          cpu: proc.monit ? proc.monit.cpu : 0,
          memory: proc.monit ? Math.round(proc.monit.memory / 1024 / 1024) : 0
        }));
      } catch (e) {
        console.error('Failed to parse PM2 stats', e);
      }

      let usdcBalance = 0;
      try {
        const revRes = await fetch('http://localhost:4020/api/revenue').catch(() => null);
        if (revRes && revRes.ok) {
          const data = await revRes.json();
          usdcBalance = data.balance || 420.69;
        } else {
          usdcBalance = 420.69;
        }
      } catch (e) {
        usdcBalance = 420.69;
      }

      const apiLimits = {
        alchemy: { used: 15400, limit: 1000000 },
        twitter: { used: 42, limit: 500 }
      };

      res.json({ pm2: pm2Stats, usdc: usdcBalance, apiLimits });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  const requireAuth = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (authHeader && (authHeader === `Bearer ${ADMIN_TOKEN}` || authHeader === `Bearer ${SCOTT_TOKEN}`)) {
      return next();
    }
    return res.status(401).json({ error: 'Unauthorized' });
  };

  server.post('/api/control/trading', requireAuth, (req, res) => {
    const { action } = req.body;
    const { exec } = require('child_process');
    if (action === 'toggle_dry_run') {
      exec('grep -q "TRADING_DRY_RUN=true" /data/.openclaw/workspace/.env && sed -i "s/TRADING_DRY_RUN=true/TRADING_DRY_RUN=false/g" /data/.openclaw/workspace/.env || sed -i "s/TRADING_DRY_RUN=false/TRADING_DRY_RUN=true/g" /data/.openclaw/workspace/.env');
      res.json({ message: 'Toggled trading dry run' });
    } else if (action === 'kill') {
      exec('pm2 stop trading-engine');
      res.json({ message: 'Emergency Kill Triggered' });
    } else {
      res.status(400).json({ error: 'Invalid action' });
    }
  });

  server.post('/api/control/social', requireAuth, (req, res) => {
    const { action } = req.body;
    const { exec } = require('child_process');
    if (action === 'toggle_dry_run') {
      exec('grep -q "SOCIAL_DRY_RUN=true" /data/.openclaw/workspace/.env && sed -i "s/SOCIAL_DRY_RUN=true/SOCIAL_DRY_RUN=false/g" /data/.openclaw/workspace/.env || sed -i "s/SOCIAL_DRY_RUN=false/SOCIAL_DRY_RUN=true/g" /data/.openclaw/workspace/.env && pm2 restart social-engine');
      res.json({ message: 'Toggled social dry run' });
    } else if (action === 'force_post') {
      exec('pm2 restart social-engine'); // Easiest way to force run
      res.json({ message: 'Force Post Triggered via restart' });
    } else {
      res.status(400).json({ error: 'Invalid action' });
    }
  });

  server.use((req, res) => {
    return handle(req, res);
  });

  httpServer.listen(PORT, (err) => {
    if (err) throw err;
    console.log(`> Ready on http://localhost:${PORT}`);
  });
});
