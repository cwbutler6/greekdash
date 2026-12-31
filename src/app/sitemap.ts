import { MetadataRoute } from 'next';
import { prisma } from '@/lib/db';

// Read chapters when the page is asked for, not while the site is being built.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://greekdash.com';
  
  // Only chapters that chose to publish a website
  const websites = await prisma.chapterWebsite.findMany({
    where: { publishedAt: { not: null } },
    select: {
      publishedAt: true,
      chapter: { select: { slug: true } },
    },
    orderBy: {
      publishedAt: 'desc',
    },
  });

  // Static pages
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];

  // Dynamic chapter pages
  const chapterPages: MetadataRoute.Sitemap = websites.map(({ chapter, publishedAt }) => ({
    url: `${baseUrl}/${chapter.slug}`,
    lastModified: publishedAt ?? undefined,
    changeFrequency: 'weekly' as const,
    priority: 0.9,
  }));

  return [...staticPages, ...chapterPages];
}