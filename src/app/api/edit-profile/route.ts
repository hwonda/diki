import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { resolveRole } from '@/utils/role';

interface ProfileEditData {
  profile_data?: {
    name?: unknown;
    intro?: unknown;
    social?: { github?: unknown; linkedin?: unknown };
    showLinks?: { email?: unknown; github?: unknown; linkedin?: unknown };
  };
}

const MAX_NAME = 50;
const MAX_INTRO = 500;
const MAX_HANDLE = 100;

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);

// 세션 본인의 프로필만, 화면에서 수정할 수 있는 필드만 바꾼다
export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ message: '인증되지 않은 사용자입니다.' }, { status: 401 });
  }

  try {
    const { profile_data: input = {} } = await request.json() as ProfileEditData;
    const name = text(input.name, MAX_NAME);
    if (!name) {
      return NextResponse.json({ message: '이름을 입력해 주세요.' }, { status: 400 });
    }

    const showLinks = {
      email: flag(input.showLinks?.email, user.data.showLinks?.email ?? true),
      github: flag(input.showLinks?.github, user.data.showLinks?.github ?? true),
      linkedin: flag(input.showLinks?.linkedin, user.data.showLinks?.linkedin ?? true),
    };
    const changes = {
      name,
      intro: text(input.intro, MAX_INTRO),
      social: {
        github: text(input.social?.github, MAX_HANDLE),
        linkedin: text(input.social?.linkedin, MAX_HANDLE),
      },
      showLinks,
      role: resolveRole(user.username, user.data.role),
      updatedAt: new Date().toISOString(),
    };
    await user.ref.update(changes);
    const profile = { ...user.data, ...changes, username: user.username };

    // 화면 표시용 쿠키도 같은 값으로 맞춘다 (서버는 이 쿠키를 신뢰하지 않는다)
    const cookieStore = cookies();
    const userInfoCookie = cookieStore.get('user-info')?.value;
    if (userInfoCookie) {
      try {
        const userInfo = JSON.parse(userInfoCookie);
        cookieStore.set('user-info', JSON.stringify({ ...userInfo, name: profile.name, intro: profile.intro, social: profile.social, showLinks: profile.showLinks }), {
          path: '/',
          maxAge: 60 * 60 * 24 * 7,
          httpOnly: false,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
        });
      } catch {
        cookieStore.delete('user-info');
      }
    }

    return NextResponse.json({ success: true, message: '프로필이 성공적으로 업데이트되었습니다.', profile });
  } catch (error) {
    console.error('프로필 업데이트 오류:', error instanceof Error ? error.message : error);
    return NextResponse.json({ message: '프로필 업데이트 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
