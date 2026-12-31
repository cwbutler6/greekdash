import { chapterImageSrc } from '@/lib/chapter-images';
import { cleanPublicHtml } from '@/lib/public-html';
import { getContrastTextColor } from '@/lib/utils/colors';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import Image from 'next/image';
import Link from 'next/link';
import { Logo } from '@/components/ui/logo';
import ContactForm from './contact-form';
import { LocalTime } from '@/components/ui/local-time';
import { CONTACT_EMAIL } from '@/lib/contact';
import { Metadata } from 'next';
import { AdminLinkButton } from './admin-link-button';

type PublicChapterPageProps = {
  params: Promise<{ chapterSlug: string }>;
};

// Dynamic metadata generation for SEO
export async function generateMetadata({ params }: PublicChapterPageProps): Promise<Metadata> {
  const { chapterSlug } = await params;
  
  const chapter = await prisma.chapter.findUnique({
    where: { slug: chapterSlug },
    select: {
      name: true,
      slug: true,
      publicInfo: true,
      schoolName: true,
      events: {
        where: {
          isPublic: true,
          status: { not: 'CANCELED' },
          startDate: { gte: new Date() },
        },
        take: 1,
        select: { title: true },
      },
    },
  });

  if (!chapter) {
    return {
      title: 'Chapter Not Found - GreekDash',
      description: 'The requested chapter page could not be found.',
    };
  }

  const title = `${chapter.name}${chapter.schoolName ? ` - ${chapter.schoolName}` : ''} | GreekDash`;
  const about = chapter.publicInfo?.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  const description = about
    ? about.length > 155 ? `${about.slice(0, 155)}...` : about
    : `Learn about ${chapter.name}${chapter.schoolName ? ` at ${chapter.schoolName}` : ''}. Join our fraternity/sorority chapter and become part of our community.`;
  
  const url = `https://greekdash.com/${chapter.slug}`;

  return {
    title,
    description,
    keywords: [
      chapter.name,
      chapter.schoolName || '',
      'fraternity',
      'sorority',
      'greek life',
      'chapter',
      'membership',
      'college',
      'university',
    ].filter(Boolean),
    openGraph: {
      title,
      description,
      url,
      siteName: 'GreekDash',
      type: 'website',
      locale: 'en_US',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
    alternates: {
      canonical: url,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
  };
}

export default async function PublicChapterPage({ params }: PublicChapterPageProps) {
  const { chapterSlug } = await params;

  // Fetch chapter data with public information
  const chapter = await prisma.chapter.findUnique({
    where: { slug: chapterSlug },
    select: {
      id: true,
      name: true,
      slug: true,
      publicInfo: true,
      primaryColor: true,
      logoUrl: true, // Add this line
      schoolName: true,
      createdAt: true,
      galleryImages: {
        // Photos uploaded before 2027 were saved without their address, so they can't be shown
        where: { url: { not: '/gallery/' } },
        orderBy: { createdAt: 'desc' },
        take: 12,
        select: {
          id: true,
          url: true,
          caption: true,
        },
      },
      events: {
        where: {
          isPublic: true,
          status: { not: 'CANCELED' },
          startDate: {
            gte: new Date(),
          },
        },
        orderBy: { startDate: 'asc' },
        take: 6,
        select: {
          id: true,
          title: true,
          description: true,
          startDate: true,
          location: true,
        },
      },
    },
  });

  if (!chapter) {
    notFound();
  }

  const primaryColor = chapter.primaryColor || '#0b3038';
  const onPrimary = { backgroundColor: primaryColor, color: getContrastTextColor(primaryColor) };

  return (
    <div className="min-h-screen bg-white">
      {/* Public Navigation Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap justify-between items-center gap-y-2 py-2 min-h-16">
            <div className="flex items-center">
              <Link href="/" className="flex shrink-0">
                <Logo className="text-xl" />
              </Link>
              <span className="hidden sm:inline ml-4 text-gray-500">|</span>
              <div className="hidden sm:flex ml-4 items-center space-x-3">
                {chapter.logoUrl && (
                  <Image
                    src={chapterImageSrc(chapter.logoUrl)}
                    alt={`${chapter.name} logo`}
                    width={32}
                    height={32}
                    className="object-contain"
                  />
                )}
                <span className="text-lg font-medium text-gray-700">
                  {chapter.name}
                </span>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <AdminLinkButton chapterSlug={chapterSlug} primaryColor={primaryColor} />
              <Link
                href={`/${chapter.slug}/portal`}
                className="px-4 py-2 rounded-bl-[10px] font-medium whitespace-nowrap"
                style={onPrimary}
              >
                Member Portal
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main>
        {/* Hero Section - Optimized for LCP */}
        <section 
          className="relative py-20 text-center"
          style={onPrimary}
        >
          <div className="max-w-4xl mx-auto px-4">
            {chapter.logoUrl && (
              <div className="mb-6">
                <Image
                  src={chapterImageSrc(chapter.logoUrl)}
                  alt={`${chapter.name} logo`}
                  width={120}
                  height={120}
                  className="mx-auto object-contain bg-white/10 rounded-lg p-4"
                />
              </div>
            )}
            <h1 className="text-4xl md:text-5xl font-bold mb-4 break-words">{chapter.name}</h1>
            {chapter.schoolName && (
              <p className="text-xl mb-6 opacity-90">{chapter.schoolName}</p>
            )}
            <p className="text-lg opacity-80">
              Welcome to our chapter&apos;s public page. Learn more about who we are and how to join.
            </p>
          </div>
        </section>

        {/* About Section */}
        {chapter.publicInfo && (
          <section className="py-16">
            <div className="container mx-auto px-4">
              <div className="max-w-4xl mx-auto">
                <h2 className="text-3xl font-bold text-center mb-8">About Our Chapter</h2>
                <div 
                  className="space-y-4 text-lg text-gray-600 leading-relaxed break-words [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_h1]:text-3xl [&_h1]:font-bold [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:text-xl [&_h3]:font-bold [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6"
                  dangerouslySetInnerHTML={{ __html: cleanPublicHtml(chapter.publicInfo) }}
                />
              </div>
            </div>
          </section>
        )}

        {/* Gallery Section - Lazy loading for performance */}
        {chapter.galleryImages.length > 0 && (
          <section className="py-16 bg-gray-50">
            <div className="max-w-6xl mx-auto px-4">
              <h2 className="text-3xl font-bold text-center mb-12 text-gray-900">
                Chapter Gallery
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {chapter.galleryImages.map((image, index) => (
                  <div key={image.id} className="bg-white rounded-lg shadow-md overflow-hidden">
                    <div className="relative h-64">
                      <Image
                        src={chapterImageSrc(image.url)}
                        alt={image.caption || 'Chapter gallery image'}
                        fill
                        className="object-cover"
                        loading={index < 6 ? 'eager' : 'lazy'}
                        sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                        priority={index < 2}
                      />
                    </div>
                    {image.caption && (
                      <div className="p-4">
                        <p className="text-sm text-gray-600">{image.caption}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Events Section */}
        {chapter.events.length > 0 && (
          <section className="py-16 bg-white">
            <div className="max-w-4xl mx-auto px-4">
              <h2 className="text-3xl font-bold text-center mb-12 text-gray-900">
                Upcoming Public Events
              </h2>
              <div className="grid gap-6">
                {chapter.events.map((event) => (
                  <div key={event.id} className="border border-gray-200 rounded-lg p-6 hover:shadow-md transition-shadow">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between">
                      <div className="flex-1">
                        <h3 className="text-xl font-semibold text-gray-900 mb-2">
                          <Link href={`/${chapter.slug}/events/${event.id}`} className="underline underline-offset-4">
                            {event.title}
                          </Link>
                        </h3>
                        {event.description && (
                          <p className="text-gray-600 mb-3">{event.description}</p>
                        )}
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-sm text-gray-500">
                          <span className="flex items-center">
                            📅&nbsp;<LocalTime date={event.startDate} />
                          </span>
                          {event.location && (
                            <span className="flex items-center">
                              📍 {event.location}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Contact Section */}
        <section className="py-16 bg-gray-50">
          <div className="max-w-2xl mx-auto px-4">
            <h2 className="text-3xl font-bold text-center mb-8 text-gray-900">
              Interested in Joining?
            </h2>
            <p className="text-center text-gray-600 mb-8">
              Send us a message and we&apos;ll get back to you with more information about membership opportunities.
            </p>
            <ContactForm chapterSlug={chapterSlug} primaryColor={primaryColor} />
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-gray-900 text-white py-12">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h3 className="text-lg font-semibold mb-4">{chapter.name}</h3>
          <p className="text-gray-400 mb-6">
            Powered by GreekDash - Chapter Management Made Simple
          </p>
          <div className="flex justify-center space-x-6">
            <Link href="/" className="text-gray-400 hover:text-white transition-colors">
              About GreekDash
            </Link>
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-gray-400 hover:text-white transition-colors">
              Contact GreekDash
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}