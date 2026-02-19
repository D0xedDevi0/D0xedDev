import { NextRequest, NextResponse } from 'next/server';

const apiBase = () =>
  process.env.NEXT_PUBLIC_X402_SERVER_URL || 'https://api.d0xeddev.com';

// GET /api/agents — proxy the public agent list to avoid CORS in the browser.
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const qs = searchParams.toString();
    const res = await fetch(`${apiBase()}/api/agents${qs ? `?${qs}` : ''}`, {
      next: { revalidate: 30 },
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { status: 'error', message: 'Could not reach x402 server.' },
      { status: 503 },
    );
  }
}

// POST /api/agents — proxy agent registration (free endpoint).
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const res = await fetch(`${apiBase()}/api/agents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { status: 'error', message: 'Could not reach x402 server.' },
      { status: 503 },
    );
  }
}
