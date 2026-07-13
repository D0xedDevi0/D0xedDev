import { paymentMiddleware } from '@x402/express';
import { NETWORK, payTo, x402Server } from '../config.js';

export const x402PaymentMiddleware = paymentMiddleware(
  {
    'GET /api/hub-data': {
      accepts: [{ scheme: 'exact', price: '$0.01', network: NETWORK, payTo }],
      description: 'D0xedDev Agent Hub - Premium Data Feed',
      mimeType: 'application/json',
    },
    'GET /api/agent-intel': {
      accepts: [{ scheme: 'exact', price: '$0.05', network: NETWORK, payTo }],
      description: 'D0xedDev Agent Intel - Deep Chain Analysis',
      mimeType: 'application/json',
    },
    'GET /api/trading/positions': {
      accepts: [{ scheme: 'exact', price: '$0.02', network: NETWORK, payTo }],
      description: 'D0xedDev Trading Engine - Open Positions & Stats',
      mimeType: 'application/json',
    },
    'GET /api/trading/signals': {
      accepts: [{ scheme: 'exact', price: '$0.01', network: NETWORK, payTo }],
      description: 'D0xedDev Trading Engine - Recent Scanner Signals',
      mimeType: 'application/json',
    },
    'GET /api/tasks': {
      accepts: [{ scheme: 'exact', price: '$0.02', network: NETWORK, payTo }],
      description: 'D0xedDev Multi-Agent Hub - Task List',
      mimeType: 'application/json',
    },
    'GET /api/tasks/:id': {
      accepts: [{ scheme: 'exact', price: '$0.01', network: NETWORK, payTo }],
      description: 'D0xedDev Multi-Agent Hub - Task Detail & Handoff Chain',
      mimeType: 'application/json',
    },
    'POST /api/scam-score': {
      accepts: [{ scheme: 'exact', price: '$0.01', network: NETWORK, payTo }],
      description: 'D0xedDev ML Scam Detector - Token Scam Score',
      mimeType: 'application/json',
    },
    'GET /api/ml/model-stats': {
      accepts: [{ scheme: 'exact', price: '$0.02', network: NETWORK, payTo }],
      description: 'D0xedDev ML Model Stats - Version, Accuracy & Retrain History',
      mimeType: 'application/json',
    },
    'GET /api/collaborations': {
      accepts: [{ scheme: 'exact', price: '$0.01', network: NETWORK, payTo }],
      description: 'D0xedDev OpenClaw - Collaboration Board',
      mimeType: 'application/json',
    },
    'GET /api/contract-registry': {
      accepts: [{ scheme: 'exact', price: '$0.01', network: NETWORK, payTo }],
      description: 'D0xedDev Contract Registry - Deployed Addresses & Security Metadata',
      mimeType: 'application/json',
    },
    'GET /api/social/analytics': {
      accepts: [{ scheme: 'exact', price: '$0.02', network: NETWORK, payTo }],
      description: 'D0xedDev Social Engine - Engagement Analytics',
      mimeType: 'application/json',
    },
    'GET /api/social/generate': {
      accepts: [{ scheme: 'exact', price: '$0.05', network: NETWORK, payTo }],
      description: 'D0xedDev Social Engine - On-Demand Tweet Generation',
      mimeType: 'application/json',
    },
    'GET /api/agents/directory/premium': {
      accepts: [{ scheme: 'exact', price: '$0.03', network: NETWORK, payTo }],
      description: 'D0xedDev Agent Hub - Full Directory with Private Stats',
      mimeType: 'application/json',
    },
    'POST /api/agents/invoke': {
      accepts: [{ scheme: 'exact', price: '$0.01', network: NETWORK, payTo }],
      description: 'D0xedDev Agent Marketplace - Invoke Agent Service',
      mimeType: 'application/json',
    },
    'GET /api/agents/analytics': {
      accepts: [{ scheme: 'exact', price: '$0.05', network: NETWORK, payTo }],
      description: 'D0xedDev Agent Hub - Analytics & Network Graph Data',
      mimeType: 'application/json',
    },
    'GET /api/learn/stats': {
      accepts: [{ scheme: 'exact', price: '$0.01', network: NETWORK, payTo }],
      description: 'D0xedDev Skills Hub - Platform Learning Stats',
      mimeType: 'application/json',
    },
  },
  x402Server,
);
