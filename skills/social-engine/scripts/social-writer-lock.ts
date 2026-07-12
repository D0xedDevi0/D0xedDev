import type { EventEmitter } from 'node:events';
import { createServer, type Server } from 'node:net';

export interface SocialWriterLockOptions {
  host?: string;
  port?: number;
}

export interface SocialWriterLock {
  host: string;
  port: number;
  release(): Promise<void>;
}

export type SocialShutdownSignal = 'SIGINT' | 'SIGTERM';

/** Wait for a real process shutdown request before releasing the writer lock. */
export function waitForSocialShutdownSignal(
  signalSource: EventEmitter = process,
): Promise<SocialShutdownSignal> {
  return new Promise((resolve) => {
    const finish = (signal: SocialShutdownSignal) => {
      signalSource.off('SIGINT', onSigint);
      signalSource.off('SIGTERM', onSigterm);
      resolve(signal);
    };
    const onSigint = () => finish('SIGINT');
    const onSigterm = () => finish('SIGTERM');

    signalSource.once('SIGINT', onSigint);
    signalSource.once('SIGTERM', onSigterm);
  });
}

function listen(server: Server, host: string, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (error: NodeJS.ErrnoException) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen({ host, port, exclusive: true });
  });
}

export async function runWithSocialWriterLock<T>(
  operation: () => Promise<T>,
  options: SocialWriterLockOptions = {},
): Promise<T> {
  const writerLock = await acquireSocialWriterLock(options);
  try {
    return await operation();
  } finally {
    await writerLock.release();
  }
}

export async function acquireSocialWriterLock(
  options: SocialWriterLockOptions = {},
): Promise<SocialWriterLock> {
  const host = options.host ?? process.env.SOCIAL_WRITER_LOCK_HOST ?? '127.0.0.1';
  const port = options.port ?? Number(process.env.SOCIAL_WRITER_LOCK_PORT ?? '39480');
  if (host !== '127.0.0.1' && host !== '::1') {
    throw new Error('Social writer lock must bind to a loopback address.');
  }
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('SOCIAL_WRITER_LOCK_PORT must be an integer between 1024 and 65535.');
  }

  const server = createServer((socket) => socket.destroy());
  try {
    await listen(server, host, port);
  } catch (error) {
    server.close();
    if ((error as NodeJS.ErrnoException).code === 'EADDRINUSE') {
      throw new Error(`Another social writer is already active on ${host}:${port}.`);
    }
    throw error;
  }

  let releasePromise: Promise<void> | undefined;
  return {
    host,
    port,
    release() {
      if (releasePromise) return releasePromise;
      releasePromise = new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
      return releasePromise;
    },
  };
}
