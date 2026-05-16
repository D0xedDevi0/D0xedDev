"use client";

import { useState } from "react";

interface SponsorsClientProps {
  requestTypes: readonly string[];
}

export default function SponsorsClient({ requestTypes }: SponsorsClientProps) {
  const [form, setForm] = useState({
    projectName: "",
    tokenAddress: "",
    chain: "Base",
    website: "",
    twitter: "",
    telegramOrDiscord: "",
    teamContact: "",
    requestType: requestTypes[0] ?? "community-allocation",
    budgetOrAllocation: "",
    lpDetails: "",
    whyFit: "",
    disclaimerAccepted: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null,
  );

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setResult(null);

    try {
      const res = await fetch("/api/sponsorships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await res.json()) as {
        status?: string;
        message?: string;
        reviewState?: "submitted" | "screening" | "approved" | "rejected";
        screening?: { summary?: string; riskLevel?: string; flags?: string[] };
      };

      if (!res.ok) {
        setResult({
          ok: false,
          message: data.message || "Failed to submit sponsorship request.",
        });
      } else {
        const reviewState = data.reviewState
          ? `Review state: ${data.reviewState}. `
          : "";
        const riskLevel = data.screening?.riskLevel
          ? `Risk: ${data.screening.riskLevel}. `
          : "";
        setResult({
          ok: true,
          message:
            data.message ||
            `${reviewState}${riskLevel}${data.screening?.summary || "Submission received. We’ll review it through the sponsor lane."}`,
        });
        setForm({
          projectName: "",
          tokenAddress: "",
          chain: "Base",
          website: "",
          twitter: "",
          telegramOrDiscord: "",
          teamContact: "",
          requestType: requestTypes[0] ?? "community-allocation",
          budgetOrAllocation: "",
          lpDetails: "",
          whyFit: "",
          disclaimerAccepted: false,
        });
      }
    } catch {
      setResult({
        ok: false,
        message: "Network error while submitting sponsorship request.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  function update<K extends keyof typeof form>(
    key: K,
    value: (typeof form)[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <div className="rounded-2xl border border-base-blue/20 bg-black/50 p-6 lg:p-8">
      <h2 className="text-2xl font-bold text-white mb-2">Apply for review</h2>
      <p className="text-sm text-white/55 mb-6">
        Real communities only. If it doesn’t pass risk review, it doesn’t touch
        the audience.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Project name"
          value={form.projectName}
          onChange={(v) => update("projectName", v)}
          required
        />
        <Input
          label="Token contract (optional)"
          value={form.tokenAddress}
          onChange={(v) => update("tokenAddress", v)}
        />
        <Input
          label="Chain"
          value={form.chain}
          onChange={(v) => update("chain", v)}
          required
        />
        <Input
          label="Website"
          value={form.website}
          onChange={(v) => update("website", v)}
          required
        />
        <Input
          label="X / Twitter"
          value={form.twitter}
          onChange={(v) => update("twitter", v)}
        />
        <Input
          label="Telegram / Discord"
          value={form.telegramOrDiscord}
          onChange={(v) => update("telegramOrDiscord", v)}
        />
        <Input
          label="Team contact"
          value={form.teamContact}
          onChange={(v) => update("teamContact", v)}
          required
        />

        <label className="block text-sm">
          <span className="block text-white/70 mb-2">Request type</span>
          <select
            value={form.requestType}
            onChange={(e) => update("requestType", e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none focus:border-base-blue"
          >
            {requestTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>

        <Textarea
          label="Budget / allocation details"
          value={form.budgetOrAllocation}
          onChange={(v) => update("budgetOrAllocation", v)}
          required
        />
        <Textarea
          label="LP / liquidity details"
          value={form.lpDetails}
          onChange={(v) => update("lpDetails", v)}
        />
        <Textarea
          label="Why it fits D0xedDev / Base"
          value={form.whyFit}
          onChange={(v) => update("whyFit", v)}
          required
        />

        <label className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-sm text-white/70">
          <input
            type="checkbox"
            checked={form.disclaimerAccepted}
            onChange={(e) => update("disclaimerAccepted", e.target.checked)}
            className="mt-1"
          />
          <span>
            I understand that review is not endorsement, approval is
            discretionary, and submissions may be rejected or watchlisted if
            risk signals are present.
          </span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="w-full px-6 py-3 bg-base-blue text-white font-semibold rounded-xl hover:bg-base-blue/80 transition disabled:opacity-50"
        >
          {submitting ? "⏳ Submitting…" : "🚀 Submit for review"}
        </button>

        {result && (
          <div
            className={`rounded-xl px-4 py-3 text-sm ${
              result.ok
                ? "border border-green-500/30 bg-green-500/10 text-green-300"
                : "border border-red-500/30 bg-red-500/10 text-red-300"
            }`}
          >
            {result.message}
          </div>
        )}
      </form>
    </div>
  );
}

function Input({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span className="block text-white/70 mb-2">
        {label}
        {required ? " *" : ""}
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none focus:border-base-blue"
      />
    </label>
  );
}

function Textarea({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span className="block text-white/70 mb-2">
        {label}
        {required ? " *" : ""}
      </span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={4}
        className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none focus:border-base-blue"
      />
    </label>
  );
}
