#!/usr/bin/env tsx
/**
 * x402-server - CLI Starter
 * Start the D0xedDev x402 payment server
 */

import { startServer } from './server.js';
import * as dotenv from 'dotenv';

dotenv.config();

// Start the server with default config
startServer();
