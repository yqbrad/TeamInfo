import { NextRequest, NextResponse } from 'next/server';
import { getWorkspaceStore } from '@/lib/sqlite-db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function buildDateStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildTeamSlug(teamName: string): string {
  const slug = teamName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'workspace';
}

export async function GET(req: NextRequest) {
  const format = (req.nextUrl.searchParams.get('format') || 'sqlite').toLowerCase();
  const stamp = buildDateStamp();

  try {
    const store = getWorkspaceStore();
    const { data } = store.getWorkspace();
    const prefix = buildTeamSlug(data.settings.teamName || '');

    if (format === 'json') {
      const body = JSON.stringify(data, null, 2);
      return new NextResponse(body, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${prefix}-backup-${stamp}.json"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    if (format === 'sqlite' || format === 'db') {
      const buffer = store.exportSqliteBuffer();
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.sqlite3',
          'Content-Disposition': `attachment; filename="${prefix}-backup-${stamp}.sqlite"`,
          'Content-Length': String(buffer.byteLength),
          'Cache-Control': 'no-store',
        },
      });
    }

    return NextResponse.json(
      { error: 'Unsupported export format. Use sqlite or json.' },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to generate database backup.' },
      { status: 500 }
    );
  }
}
