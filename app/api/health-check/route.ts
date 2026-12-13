import { NextRequest, NextResponse } from 'next/server';
import { probeExternalHealth } from '@/lib/health-probe';
import { getWorkspaceStore } from '@/lib/sqlite-db';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const fetchSite = req.headers.get('sec-fetch-site');
  if (fetchSite === 'cross-site' || fetchSite === 'same-site') {
    return NextResponse.json({ ok: false, message: 'Health checks must originate from TeamInfo' }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: 'Invalid request body' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, message: 'Invalid request body' }, { status: 400 });
  }
  const { projectId, serviceId, envId, url } = body as Record<string, unknown>;
  const fromWorkspace = typeof projectId === 'string' && typeof serviceId === 'string' && typeof envId === 'string';
  let targetUrl: string;
  if (fromWorkspace) {
    try {
      targetUrl = getWorkspaceStore().getServiceHealthUrl(projectId, serviceId, envId);
    } catch {
      return NextResponse.json({ ok: false, message: 'Could not load the saved health check' }, { status: 500 });
    }
    if (!targetUrl || targetUrl.startsWith('/')) {
      return NextResponse.json({
        ok: false,
        httpStatus: 404,
        skipped: true,
        message: 'No external health endpoint configured',
      }, { status: 404 });
    }
  } else {
    if (typeof url !== 'string' || !url.trim()) {
      return NextResponse.json({ ok: false, message: 'Service URL is required' }, { status: 400 });
    }
    targetUrl = url.trim();
  }

  const startedAt = Date.now();
  const { rejected, ...result } = await probeExternalHealth(targetUrl, fromWorkspace);
  return NextResponse.json({
    ...result,
    targetUrl,
    latencyMs: Date.now() - startedAt,
    checkedAt: new Date().toISOString(),
  }, { status: rejected ? 400 : 200 });
}
