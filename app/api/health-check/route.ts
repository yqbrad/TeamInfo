import { NextRequest, NextResponse } from 'next/server';
import { validateExternalHealthUrl } from '@/lib/team-logic';

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: 'Invalid request body' },
      { status: 400 }
    );
  }

  const rawUrl =
    typeof body === 'object' && body !== null && 'url' in body
      ? (body as { url?: unknown }).url
      : undefined;

  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return NextResponse.json(
      { ok: false, message: 'Service URL is required' },
      { status: 400 }
    );
  }

  const validation = validateExternalHealthUrl(rawUrl);
  if (!validation.valid || !validation.normalizedUrl) {
    return NextResponse.json(
      {
        ok: false,
        httpStatus: 0,
        latencyMs: 0,
        message: validation.reason || 'URL is not allowed',
        checkedAt: new Date().toISOString(),
      },
      { status: 400 }
    );
  }

  const startedAt = Date.now();
  try {
    const response = await fetch(validation.normalizedUrl, {
      method: 'GET',
      redirect: 'manual',
      cache: 'no-store',
      headers: {
        Accept: 'application/json, text/plain, */*',
        'User-Agent': 'NightHub-HealthCheck/1.0',
      },
      signal: AbortSignal.timeout(5000),
    });

    const latencyMs = Date.now() - startedAt;
    const isOk = response.status >= 200 && response.status < 300;

    return NextResponse.json({
      ok: isOk,
      httpStatus: response.status,
      latencyMs,
      message: isOk ? 'Healthy' : `HTTP Error ${response.status}`,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    return NextResponse.json({
      ok: false,
      httpStatus: 0,
      latencyMs,
      message: isTimeout ? 'Request timed out' : 'Service unreachable',
      checkedAt: new Date().toISOString(),
    });
  }
}
