import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { firestore } from '@/libs/firebaseAdmin';
import { TermData } from '@/types/database';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { LEGACY_COOKIES, SESSION_COOKIE } from '@/lib/auth/session';

// 요청 본문의 username 은 무시하고 세션 본인 계정만 삭제한다
export async function POST() {
  const cookieStore = cookies();
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { message: '인증되지 않은 사용자입니다.' },
      { status: 401 }
    );
  }

  try {
    const username = user.username;
    const profileRef = user.ref;

    // 2. 사용자가 작성한 글 찾기 (publish를 false로 변경)
    const termsSnapshot = await firestore.collection('terms').where('metadata.authors', 'array-contains', username).get();

    // 3. 사용자가 기여한 글 찾기 (contributors에서 제거)
    const contributedSnapshot = await firestore.collection('terms').where('metadata.contributors', 'array-contains', username).get();

    // GitHub 이슈 생성을 위한 데이터 수집
    const affectedTerms: { id: string, title: string, type: 'author' | 'contributor' }[] = [];

    // 작성 글 처리
    const authorBatch = firestore.batch();
    termsSnapshot.forEach((doc) => {
      const termData = doc.data() as TermData;
      authorBatch.update(doc.ref, { publish: false });
      affectedTerms.push({
        id: doc.id,
        title: termData.title?.ko || doc.id,
        type: 'author',
      });
    });

    // 기여 글 처리
    const contributorBatch = firestore.batch();
    contributedSnapshot.forEach((doc) => {
      const termData = doc.data() as TermData;
      if (termData.metadata?.contributors) {
        const updatedContributors = termData.metadata.contributors.filter((c) => c !== username);
        contributorBatch.update(doc.ref, { 'metadata.contributors': updatedContributors });

        // 이미 author로 등록된 글은 중복 추가하지 않음
        if (!affectedTerms.some((term) => term.id === doc.id)) {
          affectedTerms.push({
            id: doc.id,
            title: termData.title?.ko || doc.id,
            type: 'contributor',
          });
        }
      }
    });

    // 프로필과 학습 기록, 로그인 연결 정보 삭제
    const identities = await firestore.collection('identities').where('uid', '==', user.uid).get();
    await Promise.all([profileRef.delete(), firestore.collection('learning').doc(user.uid).delete(), ...identities.docs.map((doc) => doc.ref.delete())]);

    // 일괄 업데이트 실행
    if (termsSnapshot.size > 0) await authorBatch.commit();
    if (contributedSnapshot.size > 0) await contributorBatch.commit();

    // GitHub 이슈 생성 - 항상 생성하도록 수정
    try {
      await createGitHubIssue(username, affectedTerms);
    } catch (issueError) {
      console.error('GitHub 이슈 생성 오류:', issueError);
      // 이슈 생성 실패는 전체 요청을 실패시키지 않음
    }

    // profiles.json 은 다음 빌드에서 Firestore 기준으로 다시 만들어진다
    [SESSION_COOKIE, 'user-info', ...LEGACY_COOKIES].forEach((name) => cookieStore.delete(name));

    return NextResponse.json({
      success: true,
      message: '계정이 성공적으로 삭제되었습니다.',
    });
  } catch (error) {
    console.error('계정 삭제 오류:', error);
    const errorMessage = error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다';
    return NextResponse.json(
      { message: `계정 삭제 실패: ${ errorMessage }` },
      { status: 500 }
    );
  }
}

// GitHub 이슈 생성 함수
async function createGitHubIssue(username: string, affectedTerms: { id: string, title: string, type: 'author' | 'contributor' }[]) {
  const issueBody = formatIssueBody(username, affectedTerms);

  const issueResponse = await fetch(
    `https://api.github.com/repos/${ process.env.GITHUB_REPO_OWNER }/${ process.env.GITHUB_REPO_NAME }/issues`,
    {
      method: 'POST',
      headers: {
        'Authorization': `token ${ process.env.GITHUB_API_TOKEN }`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: `회원 탈퇴: ${ username } 사용자의 컨텐츠 처리`,
        body: issueBody,
        labels: ['delete-account', username],
      }),
    }
  );

  if (!issueResponse.ok) {
    const errorData = await issueResponse.json();
    throw new Error(`GitHub API 오류: ${ errorData.message }`);
  }

  return await issueResponse.json();
}

// 이슈 본문 마크다운 포맷팅 함수
function formatIssueBody(username: string, affectedTerms: { id: string, title: string, type: 'author' | 'contributor' }[]): string {
  const authorTerms = affectedTerms.filter((term) => term.type === 'author');
  const contributorTerms = affectedTerms.filter((term) => term.type === 'contributor');

  return `
# 회원 탈퇴로 인한 컨텐츠 처리

## 탈퇴 회원 정보
- 사용자명: ${ username }

## 영향받은 컨텐츠

### 작성한 글 (비공개 처리됨)
${ authorTerms.length > 0
  ? authorTerms.map((term) => `- ${ term.title } (ID: ${ term.id })`).join('\n')
  : '없음' }

### 기여한 글 (기여자 목록에서 제거됨)
${ contributorTerms.length > 0
  ? contributorTerms.map((term) => `- ${ term.title } (ID: ${ term.id })`).join('\n')
  : '없음' }

## 처리 내용
- 작성한 글은 비공개(publish: false)로 전환되었습니다.
- 기여한 글에서 해당 사용자는 contributors 목록에서 제거되었습니다.
- 사용자 프로필 정보는 삭제되었습니다.

## 추가 조치 사항
- 비공개 처리된 글 중 유지할 가치가 있는 컨텐츠는 검토 후 다른 관리자로 이관해 주세요.
`;
}