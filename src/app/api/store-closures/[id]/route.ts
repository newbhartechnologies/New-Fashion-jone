import { NextRequest } from 'next/server';
import { closureFailure, closureJson, getClosureGroups, isUuid, saveClosure } from '@/lib/store-closures';

type Context = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Context) {
  const { id } = await params;
  if (!isUuid(id)) return closureJson({ success: false, error: 'Invalid closure identifier.' }, 400);
  try {
    const [group] = await getClosureGroups(id);
    return group ? closureJson({ success: true, group }) : closureJson({ success: false, error: 'Closure not found.' }, 404);
  } catch (error) {
    return closureFailure(error);
  }
}

export async function PATCH(req: NextRequest, { params }: Context) {
  return saveClosure(req, 'edit', (await params).id);
}
