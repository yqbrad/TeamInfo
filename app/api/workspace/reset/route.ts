import { NextResponse } from 'next/server';
import { getWorkspaceStore } from '@/lib/sqlite-db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const store = getWorkspaceStore();
    const result = store.resetToSeed();
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to reset SQLite database to sample data.' },
      { status: 500 }
    );
  }
}
