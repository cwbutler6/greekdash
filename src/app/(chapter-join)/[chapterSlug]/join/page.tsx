import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import JoinForm from './join-form';

interface PageProps {
  params: Promise<{
    chapterSlug: string;
  }>;
}

// Server component for Next.js 15 App Router
export default async function Page({ params }: PageProps) {
  // Next.js 15: params is a Promise that needs to be awaited
  const { chapterSlug } = await params;
  
  const chapter = await prisma.chapter.findUnique({
    where: { slug: chapterSlug },
    select: { id: true },
  });
  if (!chapter) notFound();

  // Pass the chapter slug to the client component
  return <JoinForm chapterSlug={chapterSlug} />;
}
