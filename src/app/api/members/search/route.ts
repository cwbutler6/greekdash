import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { z } from 'zod';
import { Prisma } from '@/generated/prisma';
import { prisma } from '@/lib/db';
import { authOptions } from '@/lib/auth-options';
import { ACTIVE_MEMBER } from '@/lib/chapter-access';
import { withProfileImageSrc } from '@/lib/profile-images';

const searchRequestSchema = z.object({
  chapterSlug: z.string().min(1),
  query: z.string().trim().max(100).default(''),
  page: z.number().int().positive().default(1),
  limit: z.number().int().positive().max(50).default(20),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized access' }, { status: 401 });
    }

    const parsed = searchRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request data' }, { status: 400 });
    }
    const { chapterSlug, query, page, limit } = parsed.data;

    const viewer = await prisma.membership.findFirst({
      where: { userId: session.user.id, chapter: { slug: chapterSlug }, ...ACTIVE_MEMBER },
      select: { chapterId: true },
    });
    if (!viewer) {
      return NextResponse.json({ error: 'You are not a member of this chapter' }, { status: 403 });
    }

    // Goes by membership, not profile: a member has no profile until they save one
    const matches = { contains: query, mode: 'insensitive' as const };
    const where: Prisma.MembershipWhereInput = {
      chapterId: viewer.chapterId,
      ...ACTIVE_MEMBER,
      ...(query && {
        OR: [
          { user: { name: matches } },
          { user: { email: matches } },
          { profile: { major: matches } },
          { profile: { lineName: matches } },
        ],
      }),
    };

    const [members, totalCount] = await Promise.all([
      prisma.membership.findMany({
        where,
        select: {
          id: true,
          role: true,
          user: { select: { name: true, email: true, image: true } },
          profile: { select: { major: true, gradYear: true, lineName: true, profileImage: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }],
      }),
      prisma.membership.count({ where }),
    ]);

    return NextResponse.json({
      members: members.map(withProfileImageSrc),
      pagination: { page, limit, totalCount, totalPages: Math.ceil(totalCount / limit) },
    });
  } catch (error) {
    console.error('Error searching members:', error);
    return NextResponse.json({ error: 'Failed to search members' }, { status: 500 });
  }
}
