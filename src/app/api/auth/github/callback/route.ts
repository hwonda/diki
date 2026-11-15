import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { firestore } from '@/libs/firebaseAdmin';
import path from 'path';
import fs from 'fs';
import { Profile } from '@/types';
import { resolveRole } from '@/utils/role';
import {
  createSessionToken,
  getSessionSecret,
  LEGACY_COOKIES,
  SESSION_COOKIE,
  sessionCookieOptions,
  STATE_COOKIE,
  verifyOAuthState,
} from '@/lib/auth/session';

interface GitHubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
  visibility: string | null;
}

// github OAuth 코드 검증 및 토큰 발급
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');
  const mode = verifyOAuthState(searchParams.get('state'), cookies().get(STATE_COOKIE)?.value);
  const isSignupFlow = mode === 'signup';
  cookies().delete(STATE_COOKIE);

  // 이 브라우저에서 시작하지 않은 OAuth 응답은 받지 않는다 (로그인 CSRF 방지)
  if (!mode) {
    return NextResponse.redirect(new URL('/login?error=invalid_state', process.env.NEXT_PUBLIC_BASE_URL || ''));
  }
  const sessionSecret = getSessionSecret();
  if (!sessionSecret) {
    console.error('AUTH_SESSION_SECRET is missing or shorter than 32 characters');
    return NextResponse.redirect(new URL(`${ isSignupFlow ? '/signup' : '/login' }?error=auth_unavailable`, process.env.NEXT_PUBLIC_BASE_URL || ''));
  }

  if (!code) {
    return NextResponse.redirect(new URL('/login?error=github_code_missing', process.env.NEXT_PUBLIC_BASE_URL || ''));
  }

  try {
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
      }),
    });

    const tokenData = await tokenResponse.json();

    if (tokenData.error) {
      console.error('GitHub OAuth error:', tokenData.error);
      const errorRoute = isSignupFlow ? '/signup' : '/login';
      return NextResponse.redirect(new URL(`${ errorRoute }?error=${ tokenData.error }`, process.env.NEXT_PUBLIC_BASE_URL || ''));
    }

    const accessToken = tokenData.access_token;

    // GitHub 사용자 정보 요청
    const userResponse = await fetch('https://api.github.com/user', {
      headers: {
        'Authorization': `token ${ accessToken }`,
      },
    });

    const userData = await userResponse.json();

    // 사용자 이메일 가져오기
    const emailResponse = await fetch('https://api.github.com/user/emails', {
      headers: {
        'Authorization': `token ${ accessToken }`,
      },
    });

    const emailData = await emailResponse.json() as GitHubEmail[];
    const primaryEmail = emailData.find((email: GitHubEmail) => email.primary)?.email || emailData[0]?.email;

    if (!primaryEmail) {
      const errorRoute = isSignupFlow ? '/signup' : '/login';
      return NextResponse.redirect(new URL(`${ errorRoute }?error=no_email`, process.env.NEXT_PUBLIC_BASE_URL || ''));
    }

    // username으로 사용할 값
    const username = userData.login;

    // 기존 프로필 데이터에서 사용자 확인
    let existingProfile: Profile | undefined;
    let profiles: Profile[] = [];

    try {
      const profilesFilePath = path.join(process.cwd(), 'src', 'data', 'profiles.json');
      if (fs.existsSync(profilesFilePath)) {
        const profilesContent = fs.readFileSync(profilesFilePath, 'utf8');
        profiles = JSON.parse(profilesContent) as Profile[];
        existingProfile = profiles.find((profile) => profile.username === username);
      }
    } catch (error) {
      console.error('Error reading profiles data:', error);
    }

    const profilesRef = firestore.collection('profiles');
    const fetchedDoc = await profilesRef.doc(username).get();
    const userDoc = fetchedDoc.exists ? fetchedDoc : undefined;
    const githubProvider = { id: userData.id, login: username };

    // 회원가입/로그인 구분 처리
    if (isSignupFlow && (userDoc || existingProfile)) {
      // 회원가입 시도했는데 이미 사용자가 존재하는 경우
      return NextResponse.redirect(new URL('/login?error=user_already_exists', process.env.NEXT_PUBLIC_BASE_URL || ''));
    } else if (!isSignupFlow && !userDoc && !existingProfile) {
      // 로그인 시도했는데 사용자가 존재하지 않는 경우 - 회원가입으로 리다이렉트하고 OAuth 연결 중단
      return NextResponse.redirect(new URL('/signup?error=user_not_found', process.env.NEXT_PUBLIC_BASE_URL || ''));
    }

    let firestoreData;
    let cookieUserInfo;
    let newId = 1;

    if (existingProfile || userDoc) {
      // 기존 사용자 정보 업데이트
      const existingData = userDoc ? userDoc.data() : existingProfile;
      const role = resolveRole(existingData?.username || username, existingData?.role);
      firestoreData = {
        ...existingData,
        role,
        updatedAt: new Date().toISOString(),
      };

      cookieUserInfo = {
        id: existingData?.id || newId,
        username: existingData?.username || username,
        name: existingData?.name || userData.name || userData.login,
        thumbnail: existingData?.thumbnail || userData.avatar_url,
        email: existingData?.email || primaryEmail,
        role,
        social: existingData?.social || {
          github: username,
          linkedin: username,
        },
        rank: existingData?.rank || { current: 0, postsCount: 0, remainingForNextRank: 1 },
        intro: existingData?.intro || '',
        showLinks: existingData?.showLinks || {
          email: true,
          github: true,
          linkedin: true,
        },
      };
    } else if (isSignupFlow) {
      // 회원가입 플로우에서만 신규 사용자 정보 생성

      // 신규 사용자 ID 계산: 가장 큰 id 한 건만 읽는다
      const lastSnapshot = await profilesRef.orderBy('id', 'desc').limit(1).get();
      const lastId = lastSnapshot.docs[0]?.data().id;
      if (typeof lastId === 'number') newId = Math.max(newId, lastId + 1);

      firestoreData = {
        id: newId,
        email: primaryEmail,
        username: username,
        name: userData.name || userData.login,
        role: 'contributor',
        social: {
          github: username,
          linkedin: username,
        },
        thumbnail: userData.avatar_url,
        providers: { github: githubProvider },
        updatedAt: new Date().toISOString(),
        rank: { current: 0, postsCount: 0, remainingForNextRank: 1 },
        intro: '',
        showLinks: {
          email: true,
          github: true,
          linkedin: true,
        },
      };

      cookieUserInfo = {
        id: newId,
        username: username,
        name: userData.name || userData.login,
        thumbnail: userData.avatar_url,
        email: primaryEmail,
        social: {
          github: username,
          linkedin: username,
        },
        rank: { current: 0, postsCount: 0, remainingForNextRank: 1 },
        intro: '',
        showLinks: {
          email: true,
          github: true,
          linkedin: true,
        },
      };
    } else {
      // 로그인 플로우인데 여기까지 왔다면 오류 (이미 위에서 처리했지만 안전장치)
      return NextResponse.redirect(new URL('/signup?error=user_not_found', process.env.NEXT_PUBLIC_BASE_URL || ''));
    }

    // Firestore에 사용자 정보 저장 또는 업데이트
    if (existingProfile || userDoc) {
      // 기존 사용자 업데이트
      if (!userDoc) {
        await profilesRef.doc(username).set({ ...firestoreData, providers: { github: githubProvider } });
      } else {
        // 빌드 시점 스냅샷으로 Firestore를 덮어쓰지 않도록 필요한 필드만 갱신한다
        await userDoc.ref.update({
          role: firestoreData.role,
          updatedAt: firestoreData.updatedAt,
          id: userDoc.data()?.id || existingProfile?.id || newId,
          'providers.github': githubProvider,
        });
      }
    } else if (isSignupFlow) {
      // 회원가입 플로우에서만 새 사용자 추가
      await profilesRef.doc(username).set(firestoreData);
    }

    // 서버가 서명한 세션만 신뢰한다. GitHub 토큰은 보관하지 않는다
    const cookieStore = cookies();
    cookieStore.set(SESSION_COOKIE, createSessionToken(username, 'github', sessionSecret), sessionCookieOptions(process.env.NODE_ENV === 'production'));
    LEGACY_COOKIES.forEach((name) => cookieStore.delete(name));
    cookieStore.set('user-info', JSON.stringify(cookieUserInfo), {
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    });

    // 로그인 성공 후 리다이렉트
    return NextResponse.redirect(new URL('/', process.env.NEXT_PUBLIC_BASE_URL || ''));
  } catch (error) {
    console.error('GitHub OAuth error:', error);
    const errorRoute = isSignupFlow ? '/signup' : '/login';
    return NextResponse.redirect(new URL(`${ errorRoute }?error=github_auth_failed`, process.env.NEXT_PUBLIC_BASE_URL || ''));
  }
}