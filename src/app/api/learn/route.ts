import { NextRequest, NextResponse } from 'next/server';
import { firestore } from '@/libs/firebaseAdmin';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { stepKey } from '@diki/core';
import { getStageSummaries } from '@/content/terms';
import { applyAction, parseAction, toDateKey, toLearnData } from '@/components/learn/learnRecord';

export const dynamic = 'force-dynamic';

// 실제 코스에 있는 Step 키만 받는다
const STEPS = new Set(getStageSummaries().flatMap((stage) => stage.phases.flatMap((phase) => phase.steps.map((step) => stepKey(stage.id, phase.id, step.id)))));
const denied = () => NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 });
const learning = (uid: string) => firestore.collection('learning').doc(uid);

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return denied();
  return NextResponse.json(toLearnData((await learning(user.uid).get()).data()));
}

// 로그인한 본인의 기록만 바꾼다. 여러 기기에서 동시에 보내도 겹쳐 쓰지 않도록 트랜잭션으로 반영한다
export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return denied();
  const now = new Date();
  const action = parseAction(await request.json().catch(() => null), toDateKey(now), (key) => STEPS.has(key));
  if (!action) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 400 });
  const ref = learning(user.uid);
  const data = await firestore.runTransaction(async (tx) => {
    const next = applyAction(toLearnData((await tx.get(ref)).data()), action, now.toISOString());
    tx.set(ref, { ...next, updatedAt: now.toISOString() });
    return next;
  });
  return NextResponse.json(data);
}
