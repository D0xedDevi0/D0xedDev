"use client";

import { useState } from 'react';
import { createReceipt, verifyReceipt, RECEIPT_MAX_BYTES } from '../lib/studio-evidence';

const field = 'block w-full rounded-xl border border-cyan-200/20 bg-[#08152c] px-4 py-3 text-white focus-visible:ring-2 focus-visible:ring-cyan-400';
const button = 'rounded-xl border border-cyan-300/40 bg-cyan-300/10 px-5 py-3 text-sm font-semibold text-cyan-100 focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:opacity-50';

export default function EvidenceHandoff() {
  const [title, setTitle] = useState('');
  const [artifact, setArtifact] = useState<File>();
  const [receiptFile, setReceiptFile] = useState<File>();
  const [candidate, setCandidate] = useState<File>();
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function exportReceipt() {
    if (!artifact || !consent || busy) return;
    setBusy(true);
    try {
      const receipt = await createReceipt(title, artifact);
      const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'd0xed-studio-receipt.json';
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice('Receipt downloaded. Share it and the artifact separately with your reviewer if both are safe to share.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not create receipt.');
    } finally { setBusy(false); }
  }

  async function checkReceipt() {
    if (!candidate || !receiptFile || busy) return;
    setBusy(true);
    try {
      if (receiptFile.size > RECEIPT_MAX_BYTES) throw new Error('Receipt exceeds 4 KiB.');
      const matches = await verifyReceipt(await receiptFile.text(), candidate);
      setNotice(matches ? 'Match: the artifact bytes match this receipt.' : 'No match: the artifact bytes differ from this receipt.');
    } catch { setNotice('Could not read the receipt. Choose a Studio receipt under 4 KiB and the artifact file.'); }
    finally { setBusy(false); }
  }

  const changed = () => { setConsent(false); setNotice(''); };

  return (
    <section aria-labelledby="studio-evidence" className="space-y-5 rounded-3xl border border-cyan-300/15 bg-white/[0.04] p-5 sm:p-8">
      <h2 id="studio-evidence" className="text-2xl font-bold">Share or check artifact evidence</h2>
      <p className="text-sm text-white/75">Files stay in this browser. The receipt contains only the title you enter, byte count and SHA-256 fingerprint. A match checks the bytes against the receipt; it does not prove authorship, time, or a Mesh checkpoint.</p>
      <fieldset disabled={busy} className="space-y-4">
        <legend id="studio-create" tabIndex={-1} className="mb-2 scroll-mt-28 font-semibold">Create a receipt</legend>
        <label className="block text-sm">Shareable title <input className={field} maxLength={100} value={title} onChange={e => { setTitle(e.target.value); changed(); }} /></label>
        <label className="block text-sm">Artifact to fingerprint (up to 16 MiB) <input type="file" className={field} onChange={e => { setArtifact(e.target.files?.[0]); changed(); }} /></label>
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> I intend to share this title and fingerprint.</label>
        <button type="button" className={button} disabled={!artifact || !title.trim() || !consent || busy} onClick={exportReceipt}>Download artifact receipt</button>
      </fieldset>
      <fieldset disabled={busy} className="space-y-4 border-t border-cyan-300/15 pt-3">
        <legend id="verify-receipt" tabIndex={-1} className="mb-2 scroll-mt-28 font-semibold">Verify a receipt</legend>
        <label className="block text-sm">Studio receipt <input type="file" accept=".json,application/json" className={field} onChange={e => { setReceiptFile(e.target.files?.[0]); setNotice(''); }} /></label>
        <label className="block text-sm">Artifact to verify <input type="file" className={field} onChange={e => { setCandidate(e.target.files?.[0]); setNotice(''); }} /></label>
        <button type="button" className={button} disabled={!receiptFile || !candidate || busy} onClick={checkReceipt}>Compare bytes</button>
        <p className="text-xs leading-5 text-white/60">
          No files handy? Download the{' '}
          <a className="underline" href="/studio-pilot/sample-artifact.receipt.json" download>sample receipt</a> and the{' '}
          <a className="underline" href="/studio-pilot/sample-artifact.txt" download>sample artifact</a>, then compare the{' '}
          <a className="underline" href="/studio-pilot/sample-artifact-altered.txt" download>altered copy</a> against the same receipt.
        </p>
      </fieldset>
      <p role="status" className="text-sm text-cyan-200">{notice}</p>
    </section>
  );
}
