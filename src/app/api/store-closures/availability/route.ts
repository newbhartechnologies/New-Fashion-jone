import { closureFailure, closureJson, publicClosures } from '@/lib/store-closures';
import { formatDateISO } from '@/lib/timezone';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return closureJson({ success: true, closures: await publicClosures(formatDateISO(new Date())) });
  } catch (error) {
    return closureFailure(error);
  }
}
