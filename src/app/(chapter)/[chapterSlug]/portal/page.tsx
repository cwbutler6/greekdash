import { chapterImageSrc } from '@/lib/chapter-images';
import { requireChapterAccess } from '@/lib/auth';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import Link from 'next/link';
import Image from 'next/image';
import { LocalTime } from '@/components/ui/local-time';
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

interface EventWithRSVP {
  id: string;
  title: string;
  description?: string;
  location?: string;
  startDate: Date | string;
  endDate?: Date | string;
  status: string;
  isPublic: boolean;
  chapterId: string;
  _count: { ticketTypes: number };
  rsvps: Array<{
    id: string;
    status: string;
    userId: string;
  }>;
}

export default async function PortalPage(props: { params: Promise<{ chapterSlug: string }> }) {
  // In Next.js 15, params is now a Promise that needs to be awaited
  const { chapterSlug } = await props.params;
  
  // This will redirect if user isn't authenticated or doesn't have access to this chapter
  const { membership } = await requireChapterAccess(chapterSlug);
  const isAdmin = membership.role === 'ADMIN' || membership.role === 'OWNER';
  
  // Get current user for display
  const currentUser = await getCurrentUser();

  // Get chapter details including logoUrl
  const chapter = await prisma.chapter.findUnique({
    where: {
      slug: chapterSlug,
    },
    select: {
      id: true,
      name: true,
      logoUrl: true,
    },
  });

  if (!chapter) {
    return <div>Chapter not found</div>;
  }

  // Fetch upcoming events (limited to 3)
  const now = new Date();
  const upcomingEvents = await prisma.event.findMany({
    where: {
      chapterId: chapter.id,
      // Members see every event; "public" only means it is also on the chapter's website
      startDate: {
        gte: now,
      },
      status: {
        in: ['UPCOMING', 'ONGOING'],
      },
    },
    include: {
      rsvps: {
        where: {
          userId: currentUser?.id,
        },
        take: 1,
      },
      _count: { select: { ticketTypes: true } },
    },
    orderBy: {
      startDate: 'asc',
    },
    take: 3,
  });

  return (
    <div className="space-y-8">
      <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <div className="mb-6">
          <div className="flex items-center gap-4">
            {chapter.logoUrl && (
              <div className="relative h-16 w-16 flex-shrink-0">
                <Image
                  src={chapterImageSrc(chapter.logoUrl)}
                  alt={`${chapter.name} logo`}
                  fill
                  className="object-contain rounded-lg"
                  unoptimized
                />
              </div>
            )}
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Member Portal - {chapter.name}</h1>
            </div>
          </div>
        </div>

        <div className="mb-8 rounded-md bg-gray-50 p-4">
          <h2 className="mb-2 font-medium">Welcome, {currentUser?.name || 'Member'}</h2>
          <p className="text-gray-600">
            This is your chapter portal where you can access all resources and features available to your chapter.
          </p>
        </div>

        {/* Quick Links Section */}
        <div className="mb-8 grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Member Directory</CardTitle>
              <CardDescription>Connect with chapter members</CardDescription>
            </CardHeader>
            <CardContent className="pb-2">
              <p className="text-sm text-gray-500">Search and communicate with other members of your chapter.</p>
            </CardContent>
            <CardFooter className="mt-auto">
              <Link href={`/${chapterSlug}/portal/members`} className="w-full">
                <Button className="w-full" variant="outline">
                  View Directory <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </CardFooter>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Events</CardTitle>
              <CardDescription>View and RSVP to chapter events</CardDescription>
            </CardHeader>
            <CardContent className="pb-2">
              <p className="text-sm text-gray-500">See upcoming events and manage your RSVPs.</p>
            </CardContent>
            <CardFooter className="mt-auto">
              <Link href={`/${chapterSlug}/portal/events`} className="w-full">
                <Button className="w-full" variant="outline">
                  View Events <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </CardFooter>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Files</CardTitle>
              <CardDescription>Access shared documents</CardDescription>
            </CardHeader>
            <CardContent className="pb-2">
              <p className="text-sm text-gray-500">View and download important chapter files and documents.</p>
            </CardContent>
            <CardFooter className="mt-auto">
              <Link href={`/${chapterSlug}/portal/files`} className="w-full">
                <Button className="w-full" variant="outline">
                  View Files <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </CardFooter>
          </Card>
        </div>
        
        {/* Upcoming Events Section */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold">Upcoming Events</h2>
            <Link href={`/${chapterSlug}/portal/events`}>
              <Button variant="ghost" className="text-primary p-0 h-auto font-medium">
                View all <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </Link>
          </div>
          
          {upcomingEvents.length === 0 ? (
            <div className="text-center py-8 border rounded-lg">
              <p className="text-gray-500">No upcoming events at this time.</p>
              <p className="text-gray-500 text-sm mt-1">Check back later for new events.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {upcomingEvents.map((event: EventWithRSVP) => (
                <Card key={event.id} className="border">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">{event.title}</CardTitle>
                    <CardDescription>
                      <div className="flex items-center mt-1">
                        <CalendarDays className="h-3.5 w-3.5 mr-1" />
                        <LocalTime date={event.startDate} />
                      </div>
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pb-2">
                    <div className="flex items-center text-sm text-gray-500">
                      <MapPin className="h-3.5 w-3.5 mr-1" />
                      <span className="truncate">{event.location}</span>
                    </div>
                    <div className="flex items-center mt-2">
                      {event.rsvps.length > 0 && event._count.ticketTypes === 0 && (
                        <Badge variant="outline" className="mr-2">
                          {event.rsvps[0].status === 'GOING' 
                            ? 'You\'re going'
                            : event.rsvps[0].status === 'MAYBE'
                              ? 'You might go'
                              : 'You declined'}
                        </Badge>
                      )}
                    </div>
                  </CardContent>
                  <CardFooter className="mt-auto">
                    <Link
                      href={event._count.ticketTypes > 0 ? `/${chapterSlug}/events/${event.id}` : `/${chapterSlug}/portal/events`}
                      className="w-full"
                    >
                      <Button className="w-full" variant="outline">
                        {event._count.ticketTypes > 0 ? 'Get tickets' : event.rsvps.length > 0 ? 'Update RSVP' : 'RSVP Now'}
                      </Button>
                    </Link>
                  </CardFooter>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* For administrators, show link to admin dashboard */}
        {isAdmin && (
          <div className="mt-8 rounded-md border border-gray-200 p-4">
            <h2 className="mb-2 text-lg font-semibold">Admin Access</h2>
            <p className="mb-4 text-gray-600">
              You can manage your chapter&apos;s settings from the admin dashboard.
            </p>
            <div className="mt-2">
              <Link 
                href={`/${chapterSlug}/admin`}
                className="inline-flex items-center rounded-md border border-transparent bg-primary px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
              >
                Go to Admin Dashboard
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
