import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    setupFiles: ['./test/helpers/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: [
        'middleware/**',
        'routes/health.js',
        'routes/agents.js',
        'routes/social.js',
        'routes/tasks.js',
        'routes/trading.js',
        'routes/learn.js',
        'lib/multi-agent/webhook.js',
      ],
      exclude: ['node_modules/**', 'test/**', 'prisma/**'],
      thresholds: {
        lines: 40,
        functions: 40,
        branches: 40,
        statements: 40,
      },
    },
  },
});
