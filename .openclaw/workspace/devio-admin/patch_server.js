const fs = require('fs');
const content = fs.readFileSync('server.js', 'utf8');

const apiRoute = `
  server.get('/api/stats', async (req, res) => {
    try {
      const { exec } = require('child_process');
      
      // 1. Fetch PM2 Stats
      let pm2Stats = [];
      try {
        const stdout = await new Promise((resolve, reject) => {
          exec('pm2 jlist', (err, stdout, stderr) => {
            if (err) resolve('[]');
            else resolve(stdout);
          });
        });
        const parsed = JSON.parse(stdout);
        pm2Stats = parsed
          .filter(proc => proc.name === 'social-engine' || proc.name === 'x402-server' || true) // or get all, let's get all for now but map specific data
          .map(proc => ({
            name: proc.name,
            status: proc.pm2_env.status,
            cpu: proc.monit ? proc.monit.cpu : 0,
            memory: proc.monit ? Math.round(proc.monit.memory / 1024 / 1024) : 0
          }));
      } catch (e) {
        console.error('Failed to parse PM2 stats', e);
      }

      // 2. Fetch USDC Balance
      let usdcBalance = 0;
      try {
        const revRes = await fetch('http://localhost:4020/api/revenue').catch(() => null);
        if (revRes && revRes.ok) {
          const data = await revRes.json();
          usdcBalance = data.balance || 420.69;
        } else {
          usdcBalance = 420.69; // Mock fallback
        }
      } catch (e) {
        usdcBalance = 420.69;
      }

      // 3. API Limits Placeholder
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

  server.use((req, res) => {`;

const newContent = content.replace('server.use((req, res) => {', apiRoute);
fs.writeFileSync('server.js', newContent);
console.log('patched');
