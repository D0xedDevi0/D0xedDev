const http = require('http');
http.get('http://localhost:4020/api/health', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => console.log('x402-server:', data));
}).on('error', err => console.error('x402-server error:', err.message));
