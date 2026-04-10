import pty from 'node-pty';
import os from 'os';
import { Server } from 'socket.io';

export function setupTerminal(server) {
  const io = new Server(server, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  io.on('connection', (socket) => {
    console.log('Terminal client connected:', socket.id);
    
    const shell = os.platform() === 'win32' ? 'powershell.exe' : 'bash';
    
    const ptyProcess = pty.spawn(shell, [], {
      name: 'xterm-color',
      cols: 80,
      rows: 24,
      cwd: '/data/.openclaw/workspace',
      env: process.env
    });
    
    ptyProcess.onData(data => {
      socket.emit('output', data);
    });
    
    socket.on('input', data => {
      ptyProcess.write(data);
    });
    
    socket.on('resize', size => {
      try {
        ptyProcess.resize(size.cols, size.rows);
      } catch (e) {
        console.error('Resize error:', e);
      }
    });
    
    socket.on('disconnect', () => {
      console.log('Terminal client disconnected:', socket.id);
      ptyProcess.kill();
    });
  });

  console.log('🚀 Terminal WebSocket server ready on x402-server port');
}
