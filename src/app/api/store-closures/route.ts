import { NextRequest } from 'next/server';
import { closureFailure, closureJson, getClosureGroups, publicClosures, salonStatus, saveClosure } from '@/lib/store-closures';
import { getSettings } from '@/lib/storage';
import { formatDateISO } from '@/lib/timezone';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const now = new Date();
    const [groups, closures, settings] = await Promise.all([
      getClosureGroups(), publicClosures(formatDateISO(now)), getSettings(),
    ]);
    return closureJson({ success: true, groups, status: salonStatus(closures, settings, now) });
  } catch (error) {
    return closureFailure(error);
  }
}

export function POST(req: NextRequest) {
  return saveClosure(req, 'create');
}
