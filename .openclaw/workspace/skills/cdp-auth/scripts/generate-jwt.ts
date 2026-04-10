#!/usr/bin/env tsx
/**
 * cdp-auth - JWT Generation CLI
 * Command-line tool for generating CDP API JWTs
 */

import { generateCdpJwt } from './auth-utils.js';
import { parseArgs } from 'node:util';

const USAGE = `
Usage: tsx skills/cdp-auth/scripts/generate-jwt.ts [options]

Options:
  --method <METHOD>      HTTP method (default: POST)
  --host <HOST>          API hostname (default: api.cdp.coinbase.com)
  --path <PATH>          API path (default: /platform/v2/x402)
  --expires <SECONDS>    Token expiration in seconds (default: 120)
  --help                 Show this help message

Examples:
  # Generate JWT for x402 facilitator (POST)
  tsx skills/cdp-auth/scripts/generate-jwt.ts

  # Generate JWT for x402 supported networks (GET)
  tsx skills/cdp-auth/scripts/generate-jwt.ts \\
    --method GET \\
    --path /platform/v2/x402/supported

  # Custom expiration (5 minutes)
  tsx skills/cdp-auth/scripts/generate-jwt.ts --expires 300
`;

async function main() {
  try {
    const { values } = parseArgs({
      options: {
        method: { type: 'string', default: 'POST' },
        host: { type: 'string', default: 'api.cdp.coinbase.com' },
        path: { type: 'string', default: '/platform/v2/x402' },
        expires: { type: 'string', default: '120' },
        help: { type: 'boolean', default: false },
      },
    });

    if (values.help) {
      console.log(USAGE);
      process.exit(0);
    }

    const requestMethod = values.method!;
    const requestHost = values.host!;
    const requestPath = values.path!;
    const expiresIn = parseInt(values.expires!, 10);

    console.error('🔐 Generating CDP JWT...');
    console.error(`📝 Method: ${requestMethod}`);
    console.error(`🌐 Host: ${requestHost}`);
    console.error(`🛣️  Path: ${requestPath}`);
    console.error(`⏱️  Expires: ${expiresIn}s`);
    console.error('');

    const jwt = await generateCdpJwt({
      requestMethod,
      requestHost,
      requestPath,
      expiresIn,
    });

    console.error('✅ JWT Generated Successfully!');
    console.error('━'.repeat(80));
    console.log(jwt); // Output to stdout (for piping/export)
    console.error('━'.repeat(80));
    console.error('');
    console.error('💡 To use in shell:');
    console.error(`   export JWT="${jwt.substring(0, 50)}..."`);
    console.error('');
    console.error('💡 To use in code:');
    console.error(`   Authorization: Bearer ${jwt.substring(0, 50)}...`);
  } catch (error: any) {
    console.error('');
    console.error('❌ Error:', error.message);
    console.error('');
    if (error.stack) {
      console.error('Stack trace:');
      console.error(error.stack);
    }
    process.exit(1);
  }
}

main();
