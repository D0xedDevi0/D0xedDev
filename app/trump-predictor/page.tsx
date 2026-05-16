"use client";
import { useState } from "react";

interface PredictionResult {
  error?: string;
  prediction?: "BULLISH" | "BEARISH";
  expected_move?: string;
  confidence?: number;
  reasoning?: string;
}

export default function TrumpPredictor() {
  const [tweet, setTweet] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PredictionResult | null>(null);

  const handlePredict = async () => {
    if (!tweet) return;
    setLoading(true);
    try {
      const res = await fetch(
        `https://api.d0xeddev.com/api/trump-predictor/tweet?text=${encodeURIComponent(tweet)}`,
      );
      const data = await res.json();
      setResult(data);
    } catch (e) {
      console.error(e);
      setResult({ error: "Failed to fetch prediction." });
    }
    setLoading(false);
  };

  return (
    <main className="page-container flex flex-col items-center justify-center p-4">
      <h1 className="page-title text-center text-4xl mb-4 gradient-text-ue5 glow-base">
        Trump Market Predictor
      </h1>
      <p className="page-subtitle text-center mb-8">
        Gemma 4 LoRA Fine-Tune via Unsloth. Enter a tweet to predict market
        impact.
      </p>

      <div className="glass-card w-full max-w-2xl p-6 flex flex-col gap-4">
        <textarea
          className="w-full bg-[#00020a] border border-[rgba(0,82,255,0.4)] rounded-lg p-4 text-white focus:outline-none focus:border-[rgba(0,82,255,0.8)]"
          rows={4}
          placeholder="Paste Trump tweet here (e.g., 'China is ripping us off! Short them.')"
          value={tweet}
          onChange={(e) => setTweet(e.target.value)}
        />
        <button
          onClick={handlePredict}
          disabled={loading || !tweet}
          className="btn-primary w-full disabled:opacity-50"
        >
          {loading ? "Analyzing..." : "Predict Market Move (0.01 USDC)"}
        </button>

        {result && (
          <div
            className={`mt-6 p-4 rounded-lg border ${result.prediction === "BULLISH" ? "border-green-500 bg-green-500/10" : "border-red-500 bg-red-500/10"}`}
          >
            {result.error ? (
              <p className="text-red-400">{result.error}</p>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex justify-between items-center border-b border-gray-700 pb-2">
                  <span className="font-bold text-xl">{result.prediction}</span>
                  <span className="font-mono text-lg">
                    {result.expected_move ?? "n/a"}
                  </span>
                </div>
                <div className="flex justify-between text-sm text-gray-400">
                  <span>Confidence</span>
                  <span>{((result.confidence ?? 0) * 100).toFixed(0)}%</span>
                </div>
                <div className="w-full bg-gray-800 rounded-full h-2 mt-1">
                  <div
                    className={`h-2 rounded-full ${result.prediction === "BULLISH" ? "bg-green-500" : "bg-red-500"}`}
                    style={{ width: `${(result.confidence ?? 0) * 100}%` }}
                  />
                </div>
                <p className="text-sm mt-4 text-gray-300 italic">
                  "{result.reasoning ?? "No model reasoning returned."}"
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
