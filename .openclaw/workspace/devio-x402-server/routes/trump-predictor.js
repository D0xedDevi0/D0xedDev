import express from 'express';
import { callLlmWithFallback } from '../../lib/llm-router.ts';

const router = express.Router();

router.get('/tweet', async (req, res) => {
  const { text } = req.query;
  if (!text) return res.status(400).json({ error: 'text required' });

  try {
    const response = await callLlmWithFallback([
      {
        role: 'user',
        content: `Analyze this Trump tweet for market impact on BTC/USD:

Tweet: "${text}"

Output ONLY valid JSON:
{
  "prediction": "BULLISH" or "BEARISH",
  "confidence": number 0-1,
  "expected_move": string like "+2.5%" or "-1.8%",
  "reasoning": "1-2 sentences"
}`
      }
    ], { temperature: 0.7 });

    let content = response.text;
    if (content.includes('```json')) {
      content = content.split('```json')[1].split('```')[0].trim();
    } else if (content.includes('```')) {
      content = content.split('```')[1].split('```')[0].trim();
    }
    
    const result = JSON.parse(content);
    res.json(result);
  } catch (error) {
    console.error("Prediction Error:", error);
    res.status(500).json({ error: 'Prediction failed' });
  }
});

export default router;
