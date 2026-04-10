'use client';

import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { Terminal as XTerm } from 'xterm';
import { FitAddon } from '@xterm/addon-fit';
import 'xterm/css/xterm.css';

interface TerminalProps {
  token: string;
}

export default function TerminalComponent({ token }: TerminalProps) {
  const terminalRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!terminalRef.current) return;

    const term = new XTerm({
      cursorBlink: true,
      theme: {
        background: '#0d1117',
        foreground: '#e6edf3',
        cursor: '#0052FF',
        selectionBackground: 'rgba(0, 82, 255, 0.3)',
      },
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      fontSize: 14,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);

    term.open(terminalRef.current);
    fitAddon.fit();

    const socket: Socket = io({
      auth: { token },
    });

    socket.on('connect_error', (err) => {
      setError(err.message);
      term.writeln(`\x1b[31mConnection error: ${err.message}\x1b[0m`);
    });

    socket.on('connect', () => {
      setError(null);
      term.writeln('\x1b[32mConnected to terminal server.\x1b[0m');
      socket.emit('terminal:resize', { cols: term.cols, rows: term.rows });
    });

    socket.on('terminal:output', (data: string) => {
      term.write(data);
    });

    term.onData((data) => {
      socket.emit('terminal:input', data);
    });

    const handleResize = () => {
      fitAddon.fit();
      socket.emit('terminal:resize', { cols: term.cols, rows: term.rows });
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      socket.disconnect();
      term.dispose();
    };
  }, [token]);

  return (
    <div className="w-full h-full flex flex-col bg-[#0d1117] rounded-lg border border-gray-800 overflow-hidden shadow-lg shadow-blue-900/10">
      <div className="flex items-center px-4 py-2 bg-gray-900 border-b border-gray-800">
        <div className="flex space-x-2">
          <div className="w-3 h-3 rounded-full bg-red-500/80"></div>
          <div className="w-3 h-3 rounded-full bg-yellow-500/80"></div>
          <div className="w-3 h-3 rounded-full bg-green-500/80"></div>
        </div>
        <span className="ml-4 text-xs font-mono text-gray-400">root@devio-admin:~</span>
        {error && <span className="ml-auto text-xs text-red-500">{error}</span>}
      </div>
      <div className="flex-1 p-2" ref={terminalRef}></div>
    </div>
  );
}
