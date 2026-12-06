import { NextRequest } from 'next/server';
import { finishOAuth } from '@/lib/auth/oauth';

export const dynamic = 'force-dynamic';

export const GET = (request: NextRequest, { params }: { params: { provider: string } }) => finishOAuth(request, params.provider);
