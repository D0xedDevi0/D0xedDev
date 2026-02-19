import { NextRequest, NextResponse } from 'next/server';

// Proxy task-submission requests to the x402 server (POST /api/tasks is free).
export async function POST(req: NextRequest) {
  const apiBase = process.env.NEXT_PUBLIC_X402_SERVER_URL || 'https://api.d0xeddev.com';
  try {
    const body = await req.json();
    const res = await fetch(`${apiBase}/api/tasks`, {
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
