import { NextRequest, NextResponse } from 'next/server';
import { firestore } from '@/libs/firebaseAdmin';
import { getCurrentUser } from '@/lib/auth/currentUser';

export const dynamic = 'force-dynamic';

const denied = () => NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 });
const identitiesOf = async (uid: string) => (await firestore.collection('identities').where('uid', '==', uid).get()).docs.filter((doc) => !doc.data().unlinked);
const providersOf = (docs: { id: string }[]) => Array.from(new Set(docs.map((doc) => doc.id.split(':')[0])));

// 본인 계정에 연결된 로그인 방법
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return denied();
  return NextResponse.json({ providers: providersOf(await identitiesOf(user.uid)) });
}

// 로그인 방법 하나를 해제한다. 자동으로 다시 연결되지 않게 해제 기록을 남기고, 마지막 하나는 남긴다
export async function DELETE(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return denied();
  const provider = request.nextUrl.searchParams.get('provider');
  const docs = await identitiesOf(user.uid);
  const mine = docs.filter((doc) => doc.id.split(':')[0] === provider);
  if (!mine.length) return NextResponse.json({ message: '연결되지 않은 로그인 방법입니다.' }, { status: 404 });
  if (mine.length === docs.length) return NextResponse.json({ message: '마지막 로그인 방법은 해제할 수 없습니다.' }, { status: 400 });
  await Promise.all(mine.map((doc) => doc.ref.set({ uid: user.uid, unlinked: true })));
  return NextResponse.json({ providers: providersOf(docs.filter((doc) => !mine.includes(doc))) });
}
