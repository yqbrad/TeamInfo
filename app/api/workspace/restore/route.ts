import { NextRequest, NextResponse } from 'next/server';
import { getWorkspaceStore } from '@/lib/sqlite-db';
import {
  isSqliteHeaderValid,
  MAX_JSON_RESTORE_BYTES,
  MAX_SQLITE_RESTORE_BYTES,
} from '@/lib/workspace-validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const contentType = (req.headers.get('content-type') || '').toLowerCase();
    const store = getWorkspaceStore();

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file');
      if (!file || !(file instanceof Blob)) {
        return NextResponse.json(
          { error: 'No backup file was uploaded.' },
          { status: 400 }
        );
      }

      if (file.size === 0) {
        return NextResponse.json(
          { error: 'The uploaded file is empty.' },
          { status: 400 }
        );
      }

      if (file.size > MAX_SQLITE_RESTORE_BYTES) {
        return NextResponse.json(
          { error: 'Backup file exceeds the 10 MB size limit.' },
          { status: 413 }
        );
      }

      const fileName =
        typeof (file as File).name === 'string'
          ? (file as File).name.toLowerCase()
          : '';
      const bytes = new Uint8Array(await file.arrayBuffer());
      const looksLikeSqlite =
        fileName.endsWith('.sqlite') ||
        fileName.endsWith('.db') ||
        fileName.endsWith('.sqlite3') ||
        isSqliteHeaderValid(bytes);

      if (looksLikeSqlite) {
        const restored = store.restoreFromSqliteBuffer(bytes);
        return NextResponse.json(
          { ok: true, format: 'sqlite', ...restored },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }

      if (bytes.byteLength > MAX_JSON_RESTORE_BYTES) {
        return NextResponse.json(
          { error: 'JSON backup exceeds the 5 MB size limit.' },
          { status: 413 }
        );
      }

      let parsed: unknown;
      try {
        const text = new TextDecoder('utf-8').decode(bytes);
        parsed = JSON.parse(text);
      } catch {
        return NextResponse.json(
          { error: 'Uploaded file is neither a valid SQLite database nor valid JSON.' },
          { status: 400 }
        );
      }

      const restored = store.saveWorkspace(parsed);
      return NextResponse.json(
        { ok: true, format: 'json', ...restored },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const rawText = await req.text();
    if (Buffer.byteLength(rawText, 'utf8') > MAX_JSON_RESTORE_BYTES) {
      return NextResponse.json(
        { error: 'Backup payload exceeds maximum allowed size.' },
        { status: 413 }
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON backup structure.' },
        { status: 400 }
      );
    }

    const restored = store.saveWorkspace(parsed);
    return NextResponse.json(
      { ok: true, format: 'json', ...restored },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Failed to restore backup file.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
