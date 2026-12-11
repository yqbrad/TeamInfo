import { NextRequest, NextResponse } from 'next/server';
import { getWorkspaceStore } from '@/lib/sqlite-db';
import { MAX_JSON_RESTORE_BYTES } from '@/lib/workspace-validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const store = getWorkspaceStore();
    const result = store.getWorkspace();
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json(
      { error: 'Failed to read workspace data from SQLite.' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const rawText = await req.text();
    if (Buffer.byteLength(rawText, 'utf8') > MAX_JSON_RESTORE_BYTES) {
      return NextResponse.json(
        { error: 'Payload exceeds maximum allowed size.' },
        { status: 413 }
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON request body.' },
        { status: 400 }
      );
    }

    const store = getWorkspaceStore();
    const saved = store.saveWorkspace(parsed);
    return NextResponse.json(
      { ok: true, ...saved },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Failed to save workspace data to SQLite.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
