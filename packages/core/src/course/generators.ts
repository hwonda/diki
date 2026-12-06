import type { TermData } from '../types';
import { curatedQuestions } from './interview';
import { courseSlug as termSlug } from './summary';
import { InterviewContent, LessonChoice, LessonItem, LessonMatch, RoleId } from './types';

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRandom(seed: string) {
  let state = hash(seed) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], seed: string): T[] {
  const random = seededRandom(seed);
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 문제에서 정답이 드러나지 않도록 설명 속 용어 이름을 가린다
function maskTermName(text: string, term: TermData): string {
  const names = [term.title?.ko, term.title?.en, ...(term.title?.etc ?? [])]
    .filter((name): name is string => !!name && name.length > 1)
    .sort((a, b) => b.length - a.length);
  return names.reduce((acc, name) => acc.replace(new RegExp(escapeRegExp(name), 'gi'), '○○'), text);
}

const BOLD = /\*\*([^*]+)\*\*/g;

function stripBold(text: string) {
  return text.replace(BOLD, '$1');
}

const normalize = (text: string) => text.replace(/\s+/g, '').toLowerCase();
const phraseCore = (phrase: string) => phrase.split('(')[0].trim();
const outsideParens = (phrase: string) => phrase.replace(/\([^)]*\)/g, '');

function namesOf(term: TermData): string[] {
  return [term.title?.ko, term.title?.en, ...(term.title?.etc ?? [])].filter((name): name is string => !!name && name.length > 1);
}

// 핵심어가 같거나 한쪽이 다른 쪽을 포함하면 같은 개념으로 본다 (정확도 / 정확도(Accuracy), AUC / ROC 곡선과 AUC)
function samePhrase(a: string, b: string) {
  const [x, y] = [normalize(phraseCore(a)), normalize(phraseCore(b))].sort((p, q) => p.length - q.length);
  if (!x) return false;
  return x === y || (x.length >= 3 ? y.includes(x) : y.startsWith(x) || y.endsWith(x));
}

// 소제목·서술 구절처럼 용어가 아닌 굵은 구절은 빈칸 후보에서 뺀다
const HEADING_LIKE = /(대표적인|대표 |주요 |종류|유형|고려 ?사항|그 밖의|세 가지|두 가지|따른|위한|대한|하는|되는|있는|없는)|(기법|사례|변형|단계|계층|접근|요소|방법)$/;
const CLAUSE_END = /(면|며|고|서|지만|하게|하고|으로|에서|처럼|가능)$/;

function isTermLike(phrase: string, title: string) {
  const plain = outsideParens(phrase).trim();
  if (phrase.length < 2 || phrase.length > 40 || plain.length > 20) return false;
  if (phrase.startsWith(title) || phrase.endsWith('.') || phrase.endsWith('다')) return false;
  if (plain.includes(',') || plain.includes('의 ') || HEADING_LIKE.test(plain) || CLAUSE_END.test(plain)) return false;
  return true;
}

// 본문에서 굵게 강조한 핵심 구절만 빈칸 후보로 쓴다
function keyPhrases(term: TermData): string[] {
  const title = term.title?.ko ?? '';
  const phrases = Array.from((term.description?.full ?? '').matchAll(BOLD), (m) => m[1].trim()).filter((p) => isTermLike(p, title));
  return Array.from(new Set(phrases));
}

function distinctCount(phrases: string[]) {
  return phrases.filter((p, i) => phrases.findIndex((q) => samePhrase(p, q)) === i).length;
}

function sentencesOf(full: string): string[] {
  return full.split(/<br\s*\/?>|\n+/).flatMap((paragraph) => paragraph.split(/(?<=다\.)\s+/)).map((s) => s.trim()).filter(Boolean);
}

// 앞 문장에 기대는 문장은 빈칸 문제로 떼어 내면 풀 수 없다
const DEPENDENT_START = /^[-*]?\s*(이는|이것|이를|이에|이러한|이런|이렇게|이 |그 |그러므로|그러나|하지만|또한|또 다른|반면|반대로|한편|따라서|특히|즉|첫째|둘째|셋째|첫 번째|두 번째|세 번째|마지막으로)/;
const LIST_HEAD = /^[-*]\s*\*\*[^*]+\*\*\s*[:：]/;

// 목록의 다른 항목 제목은 좋은 오답이지만, 이웃 문장 본문에 나온 구절은 정답의 예시·보충이라 오답으로 쓰지 않는다
function bodyOf(sentence: string) {
  return stripBold(sentence.replace(LIST_HEAD, ''));
}

function buildClozes(term: TermData, count: number, learned: TermData[]): LessonChoice[] {
  const slug = termSlug(term);
  const phrases = keyPhrases(term);
  if (distinctCount(phrases) < 4) return [];

  // 앞 Step에서 배운 용어나 별도 Step이 있는 관련 용어가 정답이면 다른 Step과 같은 문제가 반복된다
  const ownNames = namesOf(term).map(normalize).filter((name) => name.length >= 3);
  const otherTermNames = [...learned.flatMap(namesOf), ...(term.terms ?? []).filter((t) => t.internal_link).map((t) => t.term ?? '')].filter(Boolean);
  const sentences = sentencesOf(term.description?.full ?? '');
  const candidates = sentences
    .map((sentence, index) => {
      const bolds = Array.from(sentence.matchAll(BOLD), (m) => m[1].trim()).filter((b) => phrases.includes(b));
      return { sentence, index, answer: bolds[0], valid: bolds.length === 1 };
    })
    .filter(({ sentence, answer, valid }) => {
      if (!valid || sentence.length > 260) return false;
      const rest = stripBold(sentence.split(`**${ answer }**`).join(''));
      if (rest.replace(/^[-*]\s*/, '').length < 20 || DEPENDENT_START.test(stripBold(sentence))) return false;
      if (otherTermNames.some((name) => samePhrase(answer, name))) return false;
      if (ownNames.some((name) => normalize(answer).includes(name))) return false;
      return !rest.includes(phraseCore(answer));
    });

  const picked: typeof candidates = [];
  shuffle(candidates, `cloze:${ slug }`).forEach((c) => {
    if (picked.length < count && !picked.some((p) => samePhrase(p.answer, c.answer))) picked.push(c);
  });

  return picked.map(({ sentence, index, answer }, i): LessonChoice | null => {
    const plain = stripBold(sentence);
    const nearby = [sentences[index - 1], sentences[index + 1]].filter(Boolean).map(bodyOf).join(' ');
    const pool = phrases.filter((p) => !samePhrase(p, answer) && !plain.includes(phraseCore(p)) && !nearby.includes(phraseCore(p)));
    const distractors: string[] = [];
    shuffle(pool, `cloze-opt:${ slug }:${ i }`).forEach((p) => {
      if (distractors.length < 3 && !distractors.some((d) => samePhrase(d, p))) distractors.push(p);
    });
    if (distractors.length < 3) return null;
    return {
      kind: 'choice',
      id: `cloze-${ i }`,
      tag: '방금 읽은 내용',
      prompt: '빈칸에 들어갈 말로 알맞은 것은 무엇일까요?',
      context: stripBold(sentence.split(`**${ answer }**`).join('＿＿＿＿')),
      options: shuffle([answer, ...distractors], `cloze-order:${ slug }:${ i }`).map((p) => ({ slug: p, title: p, text: p })),
      answer,
      explanation: plain,
    };
  }).filter((q): q is LessonChoice => !!q);
}

function linkedSlugs(term: TermData): string[] {
  return (term.terms ?? []).map((t) => (t.internal_link ? t.internal_link.toLowerCase().replace(/\s+/g, '-').replace(/_/g, '-') : '')).filter(Boolean);
}

// 상하위·관련 개념이나 문맥에 이름이 나오는 용어가 오답 보기로 함께 나오면 정답이 둘이 된다
function confusable(target: TermData, other: TermData, context: string) {
  const a = termSlug(target);
  const b = termSlug(other);
  if (linkedSlugs(target).includes(b) || linkedSlugs(other).includes(a)) return true;
  const text = normalize(context);
  if (namesOf(other).some((name) => text.includes(normalize(name)))) return true;
  return namesOf(target).some((x) => namesOf(other).some((y) => samePhrase(x, y)));
}

function termChoice(id: string, tag: string, prompt: string, target: TermData, context: string, explanation: string, others: TermData[], seed: string): LessonChoice | null {
  const pool = others.filter((t) => t !== target && !confusable(target, t, context));
  if (pool.length < 3) return null;
  const choices = shuffle([target, ...shuffle(pool, `${ seed }:pick`).slice(0, 3)], `${ seed }:order`);
  return {
    kind: 'choice',
    id,
    tag,
    prompt,
    context,
    options: choices.map((t) => ({ slug: termSlug(t), title: t.title?.ko ?? '', text: t.title?.ko ?? '' })),
    answer: termSlug(target),
    explanation,
    linkOptions: true,
  };
}

// 코스 순서에서 고정 간격의 용어를 복습한다: 정의는 2칸 앞, 사례는 4칸 앞, 짝 맞추기는 1·3칸 앞
// 그래서 같은 용어가 같은 형태로 여러 Step에 반복되지 않는다
const REVIEW_OFFSET = { definition: 2, example: 4, match: [1, 3] };

// 이전 Step에서 배운 용어만 묻고, 지금 배우는 용어는 오답 보기로만 쓴다
function buildReview(term: TermData, earlier: TermData[]): (LessonChoice | LessonMatch)[] {
  const slug = termSlug(term);
  const at = (offset: number) => earlier[earlier.length - offset];
  const others = [term, ...earlier];
  const questions: (LessonChoice | LessonMatch)[] = [];

  const defTarget = at(REVIEW_OFFSET.definition);
  if (defTarget?.description?.short) {
    const q = termChoice(
      'review-definition', '이전 Step 복습', '앞에서 배운 용어 중, 다음 설명에 해당하는 것은 무엇일까요?', defTarget, maskTermName(defTarget.description.short, defTarget), `${ defTarget.title?.ko }: ${ defTarget.description.short }`, others, `review-def:${ slug }`
    );
    if (q) questions.push(q);
  }

  const exTarget = at(REVIEW_OFFSET.example);
  if (exTarget?.usecase?.example) {
    const q = termChoice(
      'review-example', '이전 Step 복습', '다음 사례는 앞에서 배운 어떤 개념을 활용한 것일까요?', exTarget, maskTermName(exTarget.usecase.example, exTarget), `${ exTarget.title?.ko }: ${ exTarget.usecase.example }`, others, `review-ex:${ slug }`
    );
    if (q) questions.push(q);
  }

  const matchTerms = [term, ...REVIEW_OFFSET.match.map(at)].filter((t): t is TermData => !!t?.description?.short);
  // 같은 줄에 정답 설명이 오지 않도록 고정점 없는 순서만 쓴다
  if (matchTerms.length === 3) {
    questions.push({
      kind: 'match',
      id: 'review-match',
      tag: '지금까지 배운 용어',
      prompt: '용어와 설명을 짝지어 보세요.',
      pairs: matchTerms.map((t) => ({ left: t.title?.ko ?? '', right: maskTermName(t.description?.short ?? '', t) })),
      rightOrder: shuffle([[1, 2, 0], [2, 0, 1]], `match:${ slug }`)[0],
    });
  }

  return questions;
}

export function buildLesson(term: TermData, earlier: TermData[]): LessonItem[] {
  const items: (LessonItem | null)[] = [
    { kind: 'card', id: 'definition', label: '핵심 정의', body: term.description?.short ?? '', markdown: false },
    term.description?.full ? { kind: 'card', id: 'concept', label: '개념', body: term.description.full, markdown: true } : null,
    term.usecase?.example
      ? { kind: 'card', id: 'example', label: '이런 상황에서 쓰여요', body: term.usecase.example, markdown: false, tags: term.usecase.industries ?? [] }
      : null,
    ...buildClozes(term, 2, earlier),
    ...buildReview(term, earlier),
  ];
  return items.filter((item): item is LessonItem => !!item);
}

// 같은 문장 틀을 외우지 않도록 직무별로 관점이 다른 질문을 두고, 용어마다 고정으로 하나를 고른다
const questionTemplates: Record<RoleId, ((title: string)=> string)[]> = {
  ds: [
    (title) => `'${ title }'의 핵심 원리를 설명하고, 모델링에서 언제 어떻게 활용하는지 말씀해 주세요.`,
    (title) => `모델링 과정에서 '${ title }'을(를) 고려해야 하는 상황은 언제인가요? 원리와 함께 설명해 주세요.`,
    (title) => `'${ title }'의 개념을 설명하고, 잘못 이해하거나 다루면 모델에 어떤 문제가 생기는지 말씀해 주세요.`,
  ],
  de: [
    (title) => `'${ title }'에 대해 설명하고, 데이터 시스템에서 구현하거나 운영할 때 고려할 점을 말씀해 주세요.`,
    (title) => `데이터 시스템에서 '${ title }'을(를) 고려해야 하는 상황은 언제인가요? 설계할 때의 트레이드오프와 함께 설명해 주세요.`,
    (title) => `'${ title }'의 개념을 설명하고, 운영 중 잘못 다루면 어떤 장애나 문제가 생길 수 있는지 말씀해 주세요.`,
  ],
  da: [
    (title) => `'${ title }'에 대해 설명하고, 분석 업무에서 어떻게 활용하고 결과를 해석하는지 말씀해 주세요.`,
    (title) => `분석 업무에서 '${ title }'을(를) 활용해야 하는 상황은 언제인가요? 결과를 어떻게 해석할지도 함께 설명해 주세요.`,
    (title) => `'${ title }'의 개념을 비전공자 이해관계자에게 설명한다면 어떻게 하시겠어요? 분석에서 주의할 점도 말씀해 주세요.`,
  ],
};

const roleRelevanceKey: Record<RoleId, 'scientist' | 'engineer' | 'analyst'> = {
  ds: 'scientist',
  de: 'engineer',
  da: 'analyst',
};

export function buildInterview(term: TermData, role: RoleId): InterviewContent {
  const curated = curatedQuestions[`${ role }:${ termSlug(term) }`];
  if (curated) return { ...curated, curated: true };

  const title = term.title?.ko ?? '';
  const templates = questionTemplates[role];
  const related = (term.terms ?? []).map((t) => t.term).filter(Boolean).slice(0, 3);
  const relevance = term.relevance?.[roleRelevanceKey[role]]?.description;

  const items = [
    { label: '정의', detail: term.description?.short ?? '' },
    relevance ? { label: '직무 관점', detail: relevance } : null,
    term.usecase?.example ? { label: '활용 사례', detail: term.usecase.example } : null,
    related.length ? { label: '관련 개념 연결', detail: `${ related.join(', ') } 중 하나 이상과의 관계를 설명했는가` } : null,
  ].filter((item): item is { label: string; detail: string } => !!item && !!item.detail);

  return {
    question: templates[hash(`${ role }:${ termSlug(term) }`) % templates.length](title),
    items,
    commonMisses: ['정의만 말하고 직무에서 쓰이는 맥락을 빠뜨림', '구체적인 사례 없이 추상적으로 설명함'],
    followUps: related.slice(0, 2).map((name) => `'${ name }' 개념과는 어떤 관계가 있나요?`),
    curated: false,
  };
}
