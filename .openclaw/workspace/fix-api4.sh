sed -i "s/import ollama from 'ollama';/import { Ollama } from 'ollama';\nconst ollama = new Ollama({ host: 'http:\/\/72.61.126.246:32768' });/" devio-x402-server/routes/trump-predictor.js
