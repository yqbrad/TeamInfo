import { NextRequest, NextResponse } from 'next/server';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  const serviceKey = (slug || []).join('/');
  const isSimulatedDown = serviceKey.includes('-down');
  const isProbe = req.nextUrl.searchParams.get('probe') === '1';

  if (isSimulatedDown) {
    return NextResponse.json(
      {
        ok: false,
        httpStatus: 503,
        status: 'Unhealthy',
        service: serviceKey,
        reason: 'Queue consumer heartbeat missed',
        timestamp: new Date().toISOString(),
      },
      { status: isProbe ? 200 : 503 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      httpStatus: 200,
      status: 'Healthy',
      service: serviceKey,
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
