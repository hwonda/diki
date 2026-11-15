import RecentTerms from '@/components/posts/RecentTerms';
import { readPublishedTerms, sortByCreatedDesc } from '@/utils/termsServer';
import HomeClient from '@/components/home/HomeClient';
import type { DeckCard } from '@/components/home/LessonDeck';
import Reveal from '@/components/common/Reveal';
import { getStageSummaries, getTerm } from '@/content/terms';
import { buildLesson } from '@/content/generators';
import type { LessonChoice } from '@/content/types';
import { Metadata } from 'next';
import ContentBackdrop from '@/components/home/ContentBackdrop';
import { dikiMetadata } from '@/constants';
import JsonLdSchema, { generateWebSiteSchema, generateOrganizationSchema } from '@/components/meta/JsonLdSchema';

export function generateMetadata(): Metadata {
  return {
    title: dikiMetadata.title,
    description: dikiMetadata.description,
    alternates: {
      canonical: dikiMetadata.url,
    },
    openGraph: {
      title: dikiMetadata.title,
      description: dikiMetadata.description,
      url: dikiMetadata.url,
      siteName: dikiMetadata.title,
      locale: 'ko_KR',
      type: 'website',
      images: [
        {
          url: dikiMetadata.thumbnailURL,
          width: 1200,
          height: 630,
          alt: dikiMetadata.title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: dikiMetadata.title,
      description: dikiMetadata.description,
      images: [dikiMetadata.thumbnailURL],
    },
  };
}

const DECK_SIZE = 5;

// 코스 앞쪽 Step 중 빈칸 문제가 있는 용어로 첫 화면 카드를 만든다
function buildDeck(): DeckCard[] {
  const cards: DeckCard[] = [];
  for (const stage of getStageSummaries()) {
    for (const phase of stage.phases) {
      for (const step of phase.steps) {
        if (cards.length >= DECK_SIZE) return cards;
        const term = getTerm(step.id);
        const cloze = term && buildLesson(term, []).find((item): item is LessonChoice => item.kind === 'choice' && item.id.startsWith('cloze'));
        if (cloze?.context) cards.push({ tag: stage.label, title: step.title, question: cloze.context, options: cloze.options.map((o) => o.text) });
      }
    }
  }
  return cards;
}

export default async function Home() {
  const stages = getStageSummaries();
  const totalSteps = stages.reduce((sum, stage) => sum + stage.phases.reduce((n, phase) => n + phase.steps.length, 0), 0);
  const recentTerms = sortByCreatedDesc(readPublishedTerms())
    .slice(0, 10)
    .map(({ id, url, title, metadata }) => ({ id, url, title, metadata }));

  return (
    <>
      <JsonLdSchema
        id="website-schema"
        schema={generateWebSiteSchema()}
      />
      <JsonLdSchema
        id="organization-schema"
        schema={generateOrganizationSchema()}
      />
      <HomeClient stages={stages} deck={buildDeck()} totalSteps={totalSteps}>
        <div data-ascii-calm className="relative mx-auto mb-16 mt-28 max-w-5xl px-4 md:mb-24 md:mt-44">
          <ContentBackdrop />
          <Reveal>
            <RecentTerms initialTerms={recentTerms} />
          </Reveal>
        </div>
      </HomeClient>
    </>
  );
}
