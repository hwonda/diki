import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import MockInterviewClient from '@/components/interview/MockInterviewClient';
import { interviewRoles } from '@/content/interview';
import { buildInterview } from '@/content/generators';
import { getRoleSummaries, getTerm } from '@/content/terms';
import type { InterviewContent } from '@/content/types';

interface Props {
  params: { role: string };
}

export const dynamicParams = false;

export function generateStaticParams() {
  return interviewRoles.map((role) => ({ role: role.id }));
}

export function generateMetadata({ params }: Props): Metadata {
  const role = interviewRoles.find((r) => r.id === params.role);
  return {
    title: role ? `${ role.fullLabel } 모의 면접` : '모의 면접',
    robots: { index: false, follow: true },
  };
}

export default function MockInterviewPage({ params }: Props) {
  const role = getRoleSummaries().find((r) => r.id === params.role);
  if (!role) notFound();

  const contents: Record<string, InterviewContent> = {};
  role.phases.forEach((phase) => phase.steps.forEach((step) => {
    const term = getTerm(step.id);
    if (term) contents[step.id] = buildInterview(term, role.id);
  }));

  return <MockInterviewClient role={role} contents={contents} />;
}
