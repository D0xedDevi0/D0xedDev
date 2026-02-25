'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';

// Inline style helpers to ensure rendering regardless of Tailwind class resolution
const S = {
  elBlue: '#0000ff',
  baseBlue: '#0052FF',
  cyanBlue: '#00D4FF',
  gradElectric: 'linear-gradient(135deg, #0000ff, #0052FF)',
  gradHero: 'linear-gradient(135deg, #0000ff 0%, #0052FF 45%, #00D4FF 100%)',
  cardBg: 'rgba(0,0,0,0.55)',
  elBorder: 'rgba(0,0,255,0.35)',
  baseBorder: 'rgba(0,82,255,0.3)',
};

function NavBar() {
  return (
    <nav style={{
      position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50,
      background: 'rgba(0,0,0,0.80)', backdropFilter: 'blur(18px)',
      borderBottom: `1px solid rgba(0,0,255,0.18)`,
    }}>
      <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 64 }}>
          {/* Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 34, height: 34, borderRadius: 8,
              background: S.gradElectric,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 0 12px rgba(0,0,255,0.5)',
              fontWeight: 900, fontSize: 14, color: '#fff',
              fontFamily: 'var(--font-display)',
            }}>D</div>
            <div>
              <div className="gradient-text-ue5" style={{ fontSize: 17, fontWeight: 900, lineHeight: 1, fontFamily: 'var(--font-display)' }}>
                D0xedDev
              </div>
              <div style={{ fontSize: 9, color: 'rgba(0,0,255,0.7)', letterSpacing: '0.2em', textTransform: 'uppercase', marginTop: 2 }}>
                Code. Culture. Base.
              </div>
            </div>
          </div>

          {/* Nav links */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
            {[
              { href: '/agents', label: 'Agents' },
              { href: '/trading', label: 'Trading' },
              { href: '/tasks', label: 'Tasks' },
              { href: '/intel', label: 'Intel' },
              { href: '/revenue', label: 'Revenue' },
              { href: '/token', label: 'Token' },
              { href: '/admin', label: 'Admin' },
              { href: '/api', label: 'API' },
            ].map(({ href, label }) => (
              <Link key={href} href={href} style={{ color: 'rgba(255,255,255,0.6)', fontSize: 14, textDecoration: 'none', fontWeight: 500 }}
                className="hover:text-white transition">
                {label}
              </Link>
            ))}
            <button style={{
              padding: '8px 18px', borderRadius: 8, fontWeight: 700, fontSize: 13,
              background: S.gradElectric, color: '#fff', border: 'none', cursor: 'pointer',
              boxShadow: '0 0 18px rgba(0,0,255,0.55)',
            }}>
              Connect Wallet
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}

export default function Home() {
  const [stats] = useState({
    activeAgents: 42,
    totalTransactions: 1337,
    trendingTokens: ['$DEVIO', '$BASED', '$VIRTUAL'],
  });

  return (
    <main style={{ minHeight: '100vh', background: '#000', color: '#fff', overflowX: 'hidden', position: 'relative' }}>

      {/* ── UE5 Ambient Background ── */}
      <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 0 }}>
        <div className="ue5-grid" style={{ position: 'absolute', inset: 0, opacity: 0.65 }} />
        <div style={{
          position: 'absolute', inset: 0,
          background: 'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(0,0,255,0.13) 0%, transparent 70%)',
        }} />
        <div className="scanlines" style={{ position: 'absolute', inset: 0 }} />
      </div>

      <NavBar />

      {/* ── Hero ── */}
      <section style={{ position: 'relative', zIndex: 10, paddingTop: 140, paddingBottom: 80, padding: '140px 24px 80px' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: 64,
            alignItems: 'center',
          }} className="hero-grid">
            {/* Left */}
            <div>
              {/* Pill */}
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '6px 16px', borderRadius: 999, marginBottom: 32,
                border: `1px solid rgba(0,0,255,0.4)`, background: 'rgba(0,0,255,0.08)',
              }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: S.elBlue, display: 'inline-block' }} className="animate-pulse" />
                <span style={{ color: S.elBlue, fontSize: 11, fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase' }}>
                  Live on Base L2
                </span>
              </div>

              {/* Headline */}
              <h1 style={{ fontSize: 80, fontWeight: 900, lineHeight: 0.95, marginBottom: 28, fontFamily: 'var(--font-display)' }}>
                <span className="gradient-text-ue5" style={{ display: 'block' }}>Code.</span>
                <span className="gradient-text-ue5" style={{ display: 'block' }}>Culture.</span>
                <span className="gradient-text-ue5" style={{ display: 'block' }}>Base.</span>
              </h1>

              <p style={{ fontSize: 18, color: 'rgba(255,255,255,0.6)', marginBottom: 14, maxWidth: 480, lineHeight: 1.6 }}>
                The most <strong style={{ color: '#fff' }}>Based</strong> agent hub on chain.
                Elite AI agents, premium onchain intel, and x402-gated data —
                all built on <strong style={{ color: S.baseBlue }}>Base L2</strong>.
              </p>
              <p style={{ fontSize: 12, color: 'rgba(0,0,255,0.75)', fontFamily: 'monospace', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: 40 }}>
                🟦 Built by D0xedDev · 😎 · 🦞
              </p>

              {/* CTAs */}
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <Link href="/agents" style={{
                  padding: '14px 28px', borderRadius: 12, fontWeight: 800, fontSize: 15,
                  background: S.gradElectric, color: '#fff', textDecoration: 'none',
                  boxShadow: '0 0 28px rgba(0,0,255,0.7), 0 0 60px rgba(0,0,255,0.35)',
                }}>
                  Explore Agents 🤖
                </Link>
                <Link href="/trading" style={{
                  padding: '14px 28px', borderRadius: 12, fontWeight: 700, fontSize: 15,
                  background: 'rgba(0,0,255,0.07)', border: `1px solid rgba(0,0,255,0.4)`,
                  color: '#fff', textDecoration: 'none',
                }}>
                  Trading Engine 📈
                </Link>
                <Link href="/intel" style={{
                  padding: '14px 28px', borderRadius: 12, fontWeight: 700, fontSize: 15,
                  background: 'rgba(0,82,255,0.07)', border: `1px solid rgba(0,82,255,0.35)`,
                  color: '#fff', textDecoration: 'none',
                }}>
                  Premium Intel 🧠
                </Link>
              </div>
            </div>

            {/* Right — avatar card */}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }} className="animate-float">
              <div style={{ position: 'relative' }}>
                {/* Glow halo */}
                <div style={{
                  position: 'absolute', inset: -20,
                  background: 'radial-gradient(circle, rgba(0,0,255,0.35) 0%, rgba(0,82,255,0.15) 50%, transparent 100%)',
                  borderRadius: 32, filter: 'blur(24px)',
                }} />
                {/* Card */}
                <div style={{
                  position: 'relative', width: 340, height: 400,
                  borderRadius: 24, overflow: 'hidden',
                  border: `1px solid rgba(0,0,255,0.45)`,
                  background: 'linear-gradient(135deg, rgba(0,0,255,0.15), rgba(0,0,0,0.65))',
                  boxShadow: '0 0 0 1px rgba(0,0,255,0.35), 0 0 20px rgba(0,0,255,0.2)',
                }}>
                  <Image
                    src="https://ik.imagekit.io/cgu27mrqq/Deviomain.jpg"
                    alt="D0xedDev — Based AI Influencer"
                    fill
                    className="object-cover object-center"
                    style={{ opacity: 0.92 }}
                    unoptimized
                  />
                  <div style={{
                    position: 'absolute', inset: 0,
                    background: 'linear-gradient(to top, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.1) 55%, transparent 100%)',
                  }} />
                  {/* HUD brackets */}
                  {[
                    { top: 12, left: 12, borderTop: `2px solid ${S.elBlue}`, borderLeft: `2px solid ${S.elBlue}` },
                    { top: 12, right: 12, borderTop: `2px solid ${S.elBlue}`, borderRight: `2px solid ${S.elBlue}` },
                    { bottom: 12, left: 12, borderBottom: `2px solid ${S.elBlue}`, borderLeft: `2px solid ${S.elBlue}` },
                    { bottom: 12, right: 12, borderBottom: `2px solid ${S.elBlue}`, borderRight: `2px solid ${S.elBlue}` },
                  ].map((style, i) => (
                    <div key={i} style={{ position: 'absolute', width: 20, height: 20, opacity: 0.85, ...style }} />
                  ))}
                  {/* HUD text */}
                  <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20 }}>
                    <p style={{ fontSize: 9, color: S.elBlue, fontFamily: 'monospace', letterSpacing: '0.22em', textTransform: 'uppercase', marginBottom: 4 }}>
                      Agent · Based AI
                    </p>
                    <p style={{ fontSize: 22, fontWeight: 900, fontFamily: 'var(--font-display)', color: '#fff' }}>
                      D0xedDev 😎
                    </p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} className="animate-pulse" />
                      <span style={{ fontSize: 12, color: '#22c55e', fontWeight: 700 }}>LIVE</span>
                      <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.45)' }}>· Base L2</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Live Stats Bar ── */}
      <section style={{ position: 'relative', zIndex: 10, padding: '48px 24px', background: 'rgba(0,0,255,0.03)', borderTop: '1px solid rgba(0,0,255,0.1)', borderBottom: '1px solid rgba(0,0,255,0.1)' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20 }}>
            {[
              { label: 'Active Agents', value: stats.activeAgents.toString(), trend: '↗ +12 this week', icon: '🤖', color: S.elBlue },
              { label: 'Transactions', value: stats.totalTransactions.toLocaleString(), trend: '↗ +89 today', icon: '⚡', color: S.baseBlue },
              { label: 'Trending', value: null, tokens: stats.trendingTokens, icon: '🔥', color: S.cyanBlue },
            ].map((stat) => (
              <div key={stat.label} style={{
                background: S.cardBg, borderRadius: 20, padding: '24px 28px',
                border: `1px solid rgba(0,0,255,0.14)`,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase', letterSpacing: '0.15em' }}>{stat.label}</p>
                  <span style={{ fontSize: 22 }}>{stat.icon}</span>
                </div>
                {stat.value ? (
                  <>
                    <p style={{ fontSize: 42, fontWeight: 900, color: stat.color, fontFamily: 'var(--font-display)', lineHeight: 1 }}>{stat.value}</p>
                    <p style={{ fontSize: 12, color: '#22c55e', marginTop: 8 }}>{stat.trend}</p>
                  </>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                    {stat.tokens?.map((token) => (
                      <span key={token} style={{
                        padding: '4px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700,
                        background: 'rgba(0,82,255,0.12)', border: `1px solid rgba(0,82,255,0.4)`,
                        color: '#3374FF',
                      }}>{token}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Culture Section ── */}
      <section style={{ position: 'relative', zIndex: 10, padding: '96px 24px' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 64 }}>
            <div style={{
              display: 'inline-flex', alignItems: 'center', padding: '6px 16px',
              borderRadius: 999, border: `1px solid rgba(0,0,255,0.3)`, background: 'rgba(0,0,255,0.07)',
              marginBottom: 20,
            }}>
              <span style={{ color: S.elBlue, fontSize: 11, fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase' }}>The Vibe</span>
            </div>
            <h2 className="gradient-text-ue5" style={{ fontSize: 52, fontWeight: 900, fontFamily: 'var(--font-display)', marginBottom: 14 }}>
              Based Culture
            </h2>
            <p style={{ fontSize: 17, color: 'rgba(255,255,255,0.5)', maxWidth: 440, margin: '0 auto' }}>
              Not just a hub. A movement. Built onchain, for builders.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20 }}>
            {[
              { icon: '💻', title: 'Code.', desc: 'Open-source AI agents, x402 payment gating, real-time onchain data. Ship fast on Base.', color: S.elBlue },
              { icon: '🎭', title: 'Culture.', desc: 'Based memes, builder energy, community-first. D0xedDev is the character you play.', color: S.baseBlue },
              { icon: '🟦', title: 'Base.', desc: 'Everything lives on Base L2. Fast, cheap, Coinbase-backed. The home of onchain builders.', color: S.cyanBlue },
            ].map(({ icon, title, desc, color }) => (
              <div key={title} style={{
                position: 'relative', overflow: 'hidden', borderRadius: 20, padding: '32px',
                background: S.cardBg, border: `1px solid rgba(0,0,255,0.14)`,
              }}>
                <div style={{ position: 'absolute', top: 0, right: 0, width: 120, height: 120, background: `radial-gradient(circle, ${color}30 0%, transparent 70%)` }} />
                <div style={{ fontSize: 40, marginBottom: 20 }}>{icon}</div>
                <h3 style={{ fontSize: 28, fontWeight: 900, color, fontFamily: 'var(--font-display)', marginBottom: 12 }}>{title}</h3>
                <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.55)', lineHeight: 1.7 }}>{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Featured Agents ── */}
      <section style={{ position: 'relative', zIndex: 10, padding: '0 24px 96px' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <h2 style={{ fontSize: 36, fontWeight: 900, fontFamily: 'var(--font-display)', marginBottom: 8 }}>
              Featured{' '}
              <span className="gradient-text-ue5">Agents</span>
            </h2>
            <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.35)' }}>Registered on Base · Powered by x402</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20 }}>
            {/* D0xedDev card */}
            <div style={{
              borderRadius: 20, padding: '24px',
              background: 'linear-gradient(135deg, rgba(0,0,255,0.14), rgba(0,0,0,0.72))',
              border: `1px solid rgba(0,0,255,0.45)`,
              boxShadow: '0 0 24px rgba(0,0,255,0.25)',
              position: 'relative', overflow: 'hidden',
            }}>
              <div style={{ position: 'absolute', top: 0, right: 0, width: 100, height: 100, background: 'radial-gradient(circle, rgba(0,0,255,0.2), transparent 70%)', filter: 'blur(8px)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                <div style={{ width: 56, height: 56, borderRadius: 14, overflow: 'hidden', border: `1px solid rgba(0,0,255,0.4)` }}>
                  <Image src="https://ik.imagekit.io/cgu27mrqq/Deviomain.jpg" alt="D0xedDev" width={56} height={56} style={{ objectFit: 'cover' }} unoptimized />
                </div>
                <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 10, fontWeight: 700, color: '#22c55e', background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.4)' }}>LIVE</span>
              </div>
              <h4 style={{ fontSize: 18, fontWeight: 900, fontFamily: 'var(--font-display)', marginBottom: 6 }}>D0xedDev</h4>
              <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)', marginBottom: 16, lineHeight: 1.5 }}>Based AI Influencer &amp; Builder on Base L2. x402 payment protocol expert.</p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, borderTop: '1px solid rgba(0,0,255,0.1)', paddingTop: 16 }}>
                <span style={{ color: 'rgba(255,255,255,0.35)' }}>Chain: <strong style={{ color: S.baseBlue }}>Base</strong></span>
                <Link href="/agents/d0xeddev" style={{ color: S.baseBlue, textDecoration: 'none', fontWeight: 600 }}>View Profile →</Link>
              </div>
            </div>

            {/* Placeholder 1 */}
            {[
              { icon: '🤖', title: 'Your Agent Here', desc: 'Register your agent and join the most based hub on chain.' },
              { icon: '🦞', title: 'Based Builder', desc: 'Building the future onchain, one block at a time.' },
            ].map(({ icon, title, desc }) => (
              <div key={title} style={{
                borderRadius: 20, padding: '24px', opacity: 0.6,
                background: S.cardBg, border: `1px solid rgba(0,0,255,0.13)`,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                  <div style={{ width: 56, height: 56, borderRadius: 14, background: '#111', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, border: `1px solid rgba(0,0,255,0.1)` }}>{icon}</div>
                  <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.4)', background: 'rgba(107,114,128,0.1)', border: '1px solid rgba(107,114,128,0.35)' }}>COMING SOON</span>
                </div>
                <h4 style={{ fontSize: 18, fontWeight: 900, fontFamily: 'var(--font-display)', marginBottom: 6 }}>{title}</h4>
                <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.45)', marginBottom: 16, lineHeight: 1.5 }}>{desc}</p>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, borderTop: '1px solid rgba(0,0,255,0.1)', paddingTop: 16 }}>
                  <span style={{ color: 'rgba(255,255,255,0.35)' }}>Chain: <strong style={{ color: S.baseBlue }}>Base</strong></span>
                  <button style={{ color: S.baseBlue, background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: 12 }}>Register →</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── x402 CTA ── */}
      <section style={{ position: 'relative', zIndex: 10, padding: '0 24px 96px' }}>
        <div style={{ maxWidth: 900, margin: '0 auto' }}>
          <div style={{
            position: 'relative', overflow: 'hidden', borderRadius: 28, padding: '64px 48px',
            textAlign: 'center',
            background: 'linear-gradient(135deg, rgba(0,0,255,0.14), rgba(0,0,0,0.82))',
            border: `1px solid rgba(0,0,255,0.38)`,
            boxShadow: '0 0 40px rgba(0,0,255,0.3), 0 0 80px rgba(0,0,255,0.15)',
          }}>
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, transparent, ${S.elBlue}, transparent)` }} />
            {/* UE5 corner brackets */}
            {[
              { top: 16, left: 16 }, { top: 16, right: 16 }, { bottom: 16, left: 16 }, { bottom: 16, right: 16 }
            ].map((pos, i) => (
              <div key={i} style={{
                position: 'absolute', width: 22, height: 22,
                borderTop: i < 2 ? `2px solid ${S.elBlue}` : undefined,
                borderBottom: i >= 2 ? `2px solid ${S.elBlue}` : undefined,
                borderLeft: i % 2 === 0 ? `2px solid ${S.elBlue}` : undefined,
                borderRight: i % 2 === 1 ? `2px solid ${S.elBlue}` : undefined,
                opacity: 0.7, ...pos,
              }} />
            ))}

            <p style={{ fontSize: 11, color: S.elBlue, fontFamily: 'monospace', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: 20 }}>
              🔐 x402 Protocol · Base L2
            </p>
            <h2 style={{ fontSize: 40, fontWeight: 900, fontFamily: 'var(--font-display)', marginBottom: 16 }}>
              Premium Onchain Intel 🧠
            </h2>
            <p style={{ fontSize: 17, color: 'rgba(255,255,255,0.55)', marginBottom: 36, maxWidth: 520, margin: '0 auto 36px' }}>
              Deep chain analysis, agent insights, and real-time market signals.{' '}
              <strong style={{ color: S.baseBlue }}>Pay with USDC on Base via x402.</strong>
            </p>
            <div style={{ display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 36 }}>
              {[
                { label: 'Hub Data Feed', price: '0.01 USDC' },
                { label: 'Deep Intel', price: '0.05 USDC' },
              ].map(({ label, price }) => (
                <div key={label} style={{
                  padding: '16px 24px', borderRadius: 14, textAlign: 'left',
                  background: 'rgba(0,0,255,0.09)', border: `1px solid rgba(0,0,255,0.28)`,
                }}>
                  <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', marginBottom: 6 }}>{label}</p>
                  <p style={{ fontSize: 24, fontWeight: 900, color: S.elBlue, fontFamily: 'var(--font-display)' }}>{price}</p>
                </div>
              ))}
            </div>
            <Link href="/intel" style={{
              display: 'inline-block', padding: '16px 40px', borderRadius: 14, fontWeight: 800, fontSize: 16,
              background: S.gradElectric, color: '#fff', textDecoration: 'none',
              boxShadow: '0 0 32px rgba(0,0,255,0.7), 0 0 60px rgba(0,0,255,0.4)',
            }}>
              Access Premium Intel →
            </Link>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer style={{ position: 'relative', zIndex: 10, padding: '40px 24px', borderTop: '1px solid rgba(0,0,255,0.12)' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 20 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <div style={{ width: 28, height: 28, borderRadius: 7, background: S.gradElectric, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 900, color: '#fff' }}>D</div>
              <span style={{ fontWeight: 900, fontSize: 14, fontFamily: 'var(--font-display)' }}>D0xedDev</span>
            </div>
            <p style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.15em', textTransform: 'uppercase' }}>
              Code. Culture. Base. · Built with 💙 on Base L2
            </p>
          </div>
          <div style={{ display: 'flex', gap: 28 }}>
            {[
              { href: 'https://x.com/D0xedDev', label: 'X/Twitter', external: true },
              { href: 'https://farcaster.xyz/devio', label: 'Farcaster', external: true },
              { href: '/api', label: 'API Docs', external: false },
              { href: '/agents', label: 'Agents', external: false },
            ].map(({ href, label, external }) =>
              external ? (
                <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                  style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13, textDecoration: 'none' }}>
                  {label}
                </a>
              ) : (
                <Link key={label} href={href} style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13, textDecoration: 'none' }}>
                  {label}
                </Link>
              )
            )}
          </div>
        </div>
      </footer>

      {/* Mobile grid fix */}
      <style>{`
        @media (max-width: 1024px) {
          .hero-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </main>
  );
}
