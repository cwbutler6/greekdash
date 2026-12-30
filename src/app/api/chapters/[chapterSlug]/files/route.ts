import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { MembershipRole } from '@/generated/prisma';
import { FOLDER_PLACEHOLDER, folderSpellings, normalizeFolder } from '@/lib/folder-path';
import { ACTIVE_MEMBER } from "@/lib/chapter-access";

const DEFAULT_PAGE_SIZE = 20;

/**
 * GET handler for listing files
 * Supports both regular member view and admin view (with ?admin=true)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    const { chapterSlug } = await params;
    const session = await getServerSession(authOptions);
    const searchParams = new URL(request.url).searchParams;
    
    // Get request type (admin vs regular)
    const isAdminRequest = searchParams.get('admin') === 'true';
    
    // Parse pagination and filtering parameters
    const page = Number(searchParams.get('page') || '1');
    const pageSize = Number(searchParams.get('pageSize') || DEFAULT_PAGE_SIZE);
    const uploader = searchParams.get('uploader');
    const sort = searchParams.get('sort') || 'newest';
    
    // Get folder path (if any)
    const folderPath = normalizeFolder(searchParams.get('folder'));
    
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // Find chapter by slug to get ID
    const chapter = await prisma.chapter.findUnique({
      where: { slug: chapterSlug },
    });
    
    if (!chapter) {
      return NextResponse.json({ error: 'Chapter not found' }, { status: 404 });
    }
    
    // Check if user is a member of this chapter
    const membership = await prisma.membership.findFirst({
      where: {
        userId: session.user.id,
        ...ACTIVE_MEMBER,
        chapterId: chapter.id,
      },
    });
    
    if (!membership) {
      return NextResponse.json(
        { error: 'You do not have access to this chapter' },
        { status: 403 }
      );
    }
    
    // If this is an admin request, verify the user has admin permissions
    if (isAdminRequest) {
      const isAdmin = membership.role === MembershipRole.ADMIN || 
                      membership.role === MembershipRole.OWNER;
      
      if (!isAdmin) {
        return NextResponse.json(
          { error: 'Admin access required' },
          { status: 403 }
        );
      }
    }
    
    // Build the query where clause
    const where = {
      chapterId: chapter.id,
      displayPath: { in: folderSpellings(folderPath) },
      name: { not: FOLDER_PLACEHOLDER },
      ...(uploader ? { uploaderId: uploader } : {}),
    };
    
    // Determine sort order
    let orderBy = {};
    switch (sort) {
      case 'oldest':
        orderBy = { createdAt: 'asc' };
        break;
      case 'name':
        orderBy = { name: 'asc' };
        break;
      case 'size':
        orderBy = { size: 'desc' };
        break;
      case 'newest':
      default:
        orderBy = { createdAt: 'desc' };
        break;
    }
    
    // Get total count for pagination
    const totalFiles = await prisma.file.count({
      where,
    });
    
    // Get total storage size
    const totalSize = await prisma.file.aggregate({
      where,
      _sum: { size: true },
    });
    
    // Get the files with pagination
    const files = await prisma.file.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        uploader: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
    
    // If this is an admin request, also include uploader data for filtering
    type Uploader = { id: string; name: string | null };
    let uploaders: Uploader[] = [];
    if (isAdminRequest) {
      uploaders = await prisma.user.findMany({
        where: {
          memberships: {
            some: {
              chapterId: chapter.id,
            }
          },
          uploadedFiles: {
            some: {
              chapterId: chapter.id,
            }
          }
        },
        select: {
          id: true,
          name: true,
        },
        orderBy: { name: 'asc' },
      });
    }
    
    // Get folders at this path level
    // We extract unique folder paths that are direct children of the current path
    const allChildItems = await prisma.file.findMany({
      where: {
        chapterId: chapter.id,
        displayPath: {
          startsWith: folderPath === '/' ? folderPath : `${folderPath}/`,
        },
        // Exclude items in the current folder itself
        NOT: {
          displayPath: { in: folderSpellings(folderPath) },
        },
      },
      select: {
        displayPath: true,
      },
    });
    
    // Extract immediate subfolders (one level down)
    const folders = new Set();
    
    allChildItems.forEach(item => {
      // Remove the current path prefix to get the relative path
      const relativePath = item.displayPath.replace(
        folderPath === '/' ? '/' : `${folderPath}/`, 
        ''
      );
      
      // Get the first segment of the relative path (immediate subfolder)
      const segments = relativePath.split('/');
      if (segments.length > 0 && segments[0]) {
        folders.add(segments[0]);
      }
    });
    
    // Convert to an array of folder objects
    const folderList = Array.from(folders).map(folder => ({
      name: folder,
      path: folderPath === '/' ? `/${folder}` : `${folderPath}/${folder}`,
      isFolder: true,
    }));
    
    // Return response based on request type
    return NextResponse.json({
      files,
      folders: folderList,
      ...(isAdminRequest ? { uploaders } : {}),
      pagination: {
        page,
        pageSize,
        totalPages: Math.ceil(totalFiles / pageSize),
        totalItems: totalFiles,
      },
      storage: {
        used: totalSize._sum.size || 0,
      },
      currentPath: folderPath,
    });
  } catch (error) {
    console.error('Error fetching files:', error);
    return NextResponse.json(
      { error: 'An error occurred while fetching files' },
      { status: 500 }
    );
  }
}

/**
 * POST handler for making a folder. Folders only exist as the path of a file,
 * so an empty one is held open by a placeholder. Files go to ./upload.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    const { chapterSlug } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const membership = await prisma.membership.findFirst({
      where: { userId: session.user.id, chapter: { slug: chapterSlug }, ...ACTIVE_MEMBER },
      select: { chapterId: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "You do not have access to this chapter" }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const folder = normalizeFolder(typeof body?.folderPath === "string" ? body.folderPath : "");
    if (folder === "/" || folder.length > 500) {
      return NextResponse.json({ error: "Enter a name for the folder" }, { status: 400 });
    }

    const existing = await prisma.file.findFirst({
      where: {
        chapterId: membership.chapterId,
        OR: [{ displayPath: folder }, { displayPath: { startsWith: `${folder}/` } }],
      },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json({ error: "There is already a folder with that name" }, { status: 409 });
    }

    await prisma.file.create({
      data: {
        name: FOLDER_PLACEHOLDER,
        displayPath: folder,
        path: `folder/${crypto.randomUUID()}`,
        mimeType: "text/plain",
        size: 0,
        chapterId: membership.chapterId,
        uploaderId: session.user.id,
      },
    });
    return NextResponse.json({ path: folder }, { status: 201 });
  } catch (error) {
    console.error("Error creating folder:", error);
    return NextResponse.json({ error: "Failed to create the folder" }, { status: 500 });
  }
}
