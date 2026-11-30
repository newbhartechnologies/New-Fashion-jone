import { closureFailure, closureJson, getClosureGroups } from '@/lib/store-closures';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return closureJson({ success: true, groups: await getClosureGroups() });
  } catch (error) {
    return closureFailure(error);
  }
}
