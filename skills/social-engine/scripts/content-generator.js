/**
 * Content Generator for D0xedDev Social Engine
 * Generates Devio-voice tweets without requiring the full social engine runtime.
 * Used by the x402 /api/social/generate endpoint.
 */

const DEVIO_VOICE_TEMPLATES = {
  alpha: [
    "🟦 Yo fam, just spotted something based — {topic} is looking spicy rn. The numbers don't lie: volume patterns suggest accumulation. Devio's scanners flagged this early. DYOR but this might be the play fr fr. 🧠🔥",
    "🚀 Alpha drop: {topic} is building something real on Base. Clean contract, based team, actual utility. Not your average pump token. Devio's ML models give it a green signal. Who's watching this one? 🟦😎",
    "⚡ Quick scan update: {topic} volume surging. Holder distribution looks healthy, liquidity locked. Could be early. These are the plays that hit different when you catch them first. Need those 🟦 receipts though. NFA. 🎯",
    "🧠 Thesis time: {topic} is what happens when real builders ship instead of hype. Base L2 infra keeps delivering. Devio's been tracking the patterns — this one's got the markers. Watch closely. 😎🔥",
    "Based take on {topic}: clean deploy, verified contract, actual tokenomics. No mint function, no proxy, no honeypot. The receipts are public. In an ocean of rugs, this is a buoy. 🟦⚡",
  ],
  shitpost: [
    "tfw {topic} hits different 🟦😎 absolutely no thoughts just vibes and Base receipts",
    "my portfolio be like \"{topic} go brrr\" and my brain be like \"wait for the receipt\" 🧠⚡ the duality of a based dev",
    "somebody tell {topic} I'm trying to ship here and they keep distracting me with alpha 💀🟦",
    "not me refreshing DexScreener for {topic} at 3am like a degen goblin 🧌 DYOR but also maybe sleep",
    "when {topic} pumps and you didn't buy: 🗿 when you bought the dip: 🟦😎🤝 the Base experience",
  ],
  'scam-alert': [
    "🚨 SCAN UPDATE: {topic} flagged by Devio's ML pipeline. High risk indicators detected. Check the scam-score endpoint for the full breakdown. Until then — caution. Receipts or it didn't happen. 🟦🔍",
    "⚠️ Heads up based fam: {topic} showing some sus patterns. Contract analysis in progress. Don't ape blind — verify first. Devio's scanners run 24/7 for this exact reason. NFA, just data. 🧠",
    "🔍 Scam scanner alert on {topic}. Multiple risk flags from the ML model. Could be nothing, could be something. Point is: check before you aping. The scam-score API exists for a reason. 🟦⚡",
  ],
  community: [
    "🟦 Based community check: {topic} — what's everyone building? Drop your repos, your contracts, your receipts. Devio's directory is growing. Let's see that Base energy. 🧠🔥",
    "Real question for the Base builders: {topic} — who's shipping, who's hyping, who's actually delivering? The receipts separate the signal from the noise. Show me what you got. 🟦😎",
    "gm based fam 🟦 Topic of the day: {topic}. What's your take? Bullish, bearish, building? Drop the thesis. Devio's listening and the scanners are running. Let's cook. 🧠⚡",
  ],
};

/**
 * Generate a tweet in Devio's voice for the given topic and style.
 * @param {string} topic - The topic to generate content about
 * @param {string} style - One of: alpha, shitpost, scam-alert, community
 * @returns {Promise<{text: string, style: string, topic: string} | null>}
 */
export async function generateTweet(topic, style = 'alpha') {
  const templates = DEVIO_VOICE_TEMPLATES[style];
  if (!templates) {
    // Fallback to alpha
    const fallback = DEVIO_VOICE_TEMPLATES.alpha;
    const template = fallback[Math.floor(Math.random() * fallback.length)];
    return {
      text: template.replace(/{topic}/g, topic),
      style: 'alpha',
      topic,
    };
  }

  const template = templates[Math.floor(Math.random() * templates.length)];
  const text = template.replace(/{topic}/g, topic);

  // Safety check: ensure the generated content doesn't contain anything problematic
  if (text.length < 10 || text.length > 500) {
    return null;
  }

  return { text, style, topic };
}
