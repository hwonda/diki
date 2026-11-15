import 'server-only';
import { cookies } from 'next/headers';
import { firestore } from '@/libs/firebaseAdmin';
import { getSessionSecret, SESSION_COOKIE, verifySessionToken } from './session';

export interface CurrentUser {
  uid: string;
  username: string;
  ref: FirebaseFirestore.DocumentReference;
  data: FirebaseFirestore.DocumentData;
}

// 세션 쿠키를 검증하고 Firestore 프로필을 읽는다. 요청 본문이나 user-info 쿠키의 사용자 값은 쓰지 않는다
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const secret = getSessionSecret();
  if (!secret) return null;
  const session = verifySessionToken(cookies().get(SESSION_COOKIE)?.value, secret);
  if (!session) return null;
  const ref = firestore.collection('profiles').doc(session.uid);
  const doc = await ref.get();
  const data = doc.data();
  if (!doc.exists || !data) return null;
  return { uid: session.uid, username: typeof data.username === 'string' ? data.username : session.uid, ref, data };
}
