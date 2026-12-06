// 로그인·회원가입 화면에 보여 주는 오류 문구
export const AUTH_ERRORS: Record<string, string> = {
  code_missing: '인증 코드를 받지 못했습니다. 다시 시도해 주세요.',
  cancelled: '로그인을 취소했습니다.',
  auth_failed: '인증에 실패했습니다. 다시 시도해 주세요.',
  invalid_state: '로그인 요청이 만료되었거나 올바르지 않습니다. 다시 시도해 주세요.',
  auth_unavailable: '지금은 이 방법으로 로그인할 수 없습니다. 잠시 뒤 다시 시도해 주세요.',
  no_email: '계정에서 확인된 이메일을 찾을 수 없습니다.',
  login_required: '로그인이 필요합니다.',
  privacy_required: '개인정보 처리방침 동의가 필요합니다.',
  user_not_found: '가입되지 않은 계정입니다. 회원가입을 먼저 진행해 주세요.',
  user_already_exists: '이미 가입된 계정입니다. 로그인해 주세요.',
  already_linked: '이미 다른 계정에 연결된 로그인 방법입니다.',
  email_exists: '이미 다른 방법으로 가입한 이메일입니다. 가입할 때 쓴 방법으로 로그인한 뒤 프로필 편집에서 이 방법을 연결해 주세요.',
};

export const authError = (code: string | null) => (code ? AUTH_ERRORS[code] ?? '인증 오류가 발생했습니다. 다시 시도해 주세요.' : null);
