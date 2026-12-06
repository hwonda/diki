import 'server-only';
import { firestore } from '@/libs/firebaseAdmin';
import { OWNER_USERNAMES, resolveRole } from '@/utils/role';
import type { AuthProvider } from './session';

export interface Identity {
  id: string;
  login?: string;
  email: string;
  emailVerified: boolean;
  name: string;
  thumbnail: string;
}

type Data = FirebaseFirestore.DocumentData;
export type AccountResult = { uid: string; data: Data } | 'user_not_found' | 'user_already_exists' | 'email_exists' | 'no_email';

const DEFAULT_RANK = { current: 0, postsCount: 0, remainingForNextRank: 1 };
const profiles = () => firestore.collection('profiles');
const identityRef = (provider: AuthProvider, id: string) => firestore.collection('identities').doc(`${ provider }:${ id }`);

const slugify = (value: string) => {
  const slug = value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
  return slug.length >= 3 ? slug : `user-${ slug }`.replace(/-$/, '');
};

// 로그인 수단의 고유 ID로 회원을 찾는다. 연결된 적이 없으면 확인된 이메일로 한 번 연결한다
async function findProfile(provider: AuthProvider, identity: Identity) {
  const linked = await identityRef(provider, identity.id).get();
  if (linked.exists) {
    // 직접 해제한 수단은 이메일이 같아도 다시 연결하지 않는다
    if (linked.data()?.unlinked) return null;
    const doc = await profiles().doc(String(linked.data()?.uid)).get();
    return doc.exists ? doc : null;
  }
  return linkByEmail(provider, identity);
}

// 다른 수단으로 가입한 회원이 같은 이메일로 들어오면 그 계정에 연결한다. 확인된 이메일이고 회원이 한 명일 때만 한다
async function linkByEmail(provider: AuthProvider, identity: Identity) {
  if (!identity.emailVerified) return null;
  const emails = Array.from(new Set([identity.email, identity.email.toLowerCase()]));
  const found = (await Promise.all(emails.map((email) => profiles().where('email', '==', email).limit(2).get()))).flatMap((result) => result.docs);
  if (new Set(found.map((doc) => doc.id)).size !== 1) return null;
  await identityRef(provider, identity.id).set({ uid: found[0].id });
  return found[0];
}

export async function signIn(provider: AuthProvider, identity: Identity): Promise<AccountResult> {
  const doc = await findProfile(provider, identity);
  const data = doc?.data();
  if (!doc || !data) return 'user_not_found';
  const change = { role: resolveRole(data.username, data.role), updatedAt: new Date().toISOString() };
  await doc.ref.update(change);
  return { uid: doc.id, data: { ...data, ...change } };
}

export async function signUp(provider: AuthProvider, identity: Identity): Promise<AccountResult> {
  if (await findProfile(provider, identity)) return 'user_already_exists';
  // 확인되지 않은 이메일로 가입해 두고 남의 계정 연결을 가로채는 일을 막는다
  if (!identity.emailVerified) return 'no_email';
  const base = identity.login ?? slugify(identity.email.split('@')[0]);
  const emails = Array.from(new Set([identity.email, identity.email.toLowerCase()]));
  // 트랜잭션은 읽기를 모두 마친 뒤에 쓴다
  return firestore.runTransaction(async (tx): Promise<AccountResult> => {
    const linked = await tx.get(identityRef(provider, identity.id));
    if (linked.exists && !linked.data()?.unlinked && (await tx.get(profiles().doc(String(linked.data()?.uid)))).exists) return 'user_already_exists';
    for (const email of emails) if (!(await tx.get(profiles().where('email', '==', email).limit(1))).empty) return 'email_exists';
    const last = await tx.get(profiles().orderBy('id', 'desc').limit(1));
    let username = base;
    // GitHub 아이디가 아닌 자동 생성 이름은 관리자 이름을 쓸 수 없고, 이미 있으면 번호를 붙인다
    for (let n = 2; (!identity.login && OWNER_USERNAMES.includes(username)) || (await tx.get(profiles().doc(username))).exists; n++) username = `${ base }-${ n }`;
    const data = {
      id: (Number(last.docs[0]?.data().id) || 0) + 1,
      email: identity.email,
      username,
      name: identity.name,
      role: resolveRole(username),
      social: identity.login ? { github: identity.login, linkedin: identity.login } : {},
      thumbnail: identity.thumbnail,
      authProvider: provider,
      updatedAt: new Date().toISOString(),
      rank: DEFAULT_RANK,
      intro: '',
      showLinks: { email: !!identity.login, github: !!identity.login, linkedin: !!identity.login },
    };
    tx.set(profiles().doc(username), data);
    tx.set(identityRef(provider, identity.id), { uid: username });
    return { uid: username, data };
  });
}

// 로그인한 회원에게 다른 로그인 수단을 직접 연결한다. 이미 다른 회원이 쓰고 있으면 거부한다
export async function linkIdentity(provider: AuthProvider, identity: Identity, uid: string): Promise<'already_linked' | null> {
  const ref = identityRef(provider, identity.id);
  return firestore.runTransaction(async (tx) => {
    const linked = (await tx.get(ref)).data();
    const owner = linked?.unlinked ? null : linked?.uid;
    if (owner && owner !== uid && (await tx.get(profiles().doc(String(owner)))).exists) return 'already_linked';
    tx.set(ref, { uid });
    return null;
  });
}

// 화면 표시용 쿠키에 담는 값. 권한 확인에는 쓰지 않는다
export const toUserInfo = (data: Data) => ({
  id: data.id,
  username: data.username,
  name: data.name,
  thumbnail: data.thumbnail,
  email: data.email,
  role: data.role,
  social: data.social ?? {},
  rank: data.rank ?? DEFAULT_RANK,
  intro: data.intro ?? '',
  showLinks: data.showLinks ?? { email: true, github: true, linkedin: true },
});
