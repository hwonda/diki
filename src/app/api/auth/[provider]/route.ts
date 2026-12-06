import { NextRequest } from 'next/server';
import { beginOAuth } from '@/lib/auth/oauth';

export const dynamic = 'force-dynamic';

export const GET = (request: NextRequest, { params }: { params: { provider: string } }) => beginOAuth(request, params.provider);
