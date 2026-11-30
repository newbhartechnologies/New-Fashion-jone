import { NextRequest } from 'next/server';
import { saveClosure } from '@/lib/store-closures';

export function POST(req: NextRequest) {
  return saveClosure(req, 'reopen');
}
