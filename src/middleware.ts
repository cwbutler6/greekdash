import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { NextRequestWithAuth, withAuth } from "next-auth/middleware";
import { isChapterSiteSubpage } from "@/lib/chapter-site/paths";

// This middleware handles chapter-based routing and authentication
// IMPORTANT: Don't use Prisma or direct database access in Edge Middleware
export default withAuth(
  async function middleware(request: NextRequestWithAuth) {
    const token = await getToken({ req: request });
    const isAuthenticated = !!token;
    
    // Get the pathname from the URL
    let pathname: string;
    try {
      pathname = decodeURIComponent(request.nextUrl.pathname);
    } catch {
      return NextResponse.json({ message: "Bad request" }, { status: 400 });
    }
    
    // Check if this request is coming from a session refresh or OAuth callback
    const referer = request.headers.get('referer');
    const isFromSessionRefresh = referer && referer.includes('/api/auth/refresh-session');
    const isFromOAuthCallback = referer && referer.includes('/api/auth/callback/');
    const isOAuthFlow = pathname.includes('/api/auth/') || isFromOAuthCallback;

    // Allow public routes
    // Check if the path is just a chapterSlug (e.g., /alpha-beta-gamma) - this should be public
    const isChapterPublicPage = /^\/[a-zA-Z0-9-]+$/.test(pathname) && !pathname.startsWith("/api/");
    
    // People joining a chapter don't have an account yet
    const isJoinRoute =
      /^\/[a-zA-Z0-9-]+\/join$/.test(pathname) ||
      /^\/api\/chapters\/[a-zA-Z0-9-]+\/join$/.test(pathname) ||
      pathname === "/api/invites/validate" ||
      pathname === "/api/invites/accept";

    const isPublicRoute = 
      isJoinRoute ||
      /^\/[a-zA-Z0-9-]+\/donations$/.test(pathname) ||
      isChapterSiteSubpage(pathname) ||
      // Event pages and tickets, for guests without an account. The pages check who may see what.
      /^\/[a-zA-Z0-9-]+\/(events|tickets)\/[a-zA-Z0-9_-]+$/.test(pathname) ||
      pathname.startsWith("/api/event-tickets/") ||
      pathname === "/" || 
      pathname === "/login" || 
      pathname === "/signup" || 
      pathname === "/social-signup" ||
      pathname === "/forgot-password" ||
      pathname === "/reset-password" ||
      pathname === "/api/auth" ||
      pathname.startsWith("/api/webhooks/stripe") || // Stripe has no account here; each message is signed
      pathname === "/api/feedback" || // The feedback button is on the public pages too
      pathname.startsWith("/api/cron/") || // The scheduler has no login; each job checks its own secret
      isChapterPublicPage ||
      isOAuthFlow;
      
    // Special handling for OAuth flows and session refreshes
    // The referer is set by the caller, so it must never open up chapter data
    if ((isOAuthFlow || isFromSessionRefresh) && !pathname.startsWith("/api/chapters/")) {
      return NextResponse.next();
    }
      
    // Redirect authenticated users away from login/signup pages
    if (isAuthenticated && (pathname === "/login" || pathname === "/signup" || pathname === "/social-signup")) {
      if (token.memberships && token.memberships.length > 0) {
        // User has memberships - redirect to their dashboard
        const membership = token.memberships[0];
        const redirectPath = membership.role === 'ADMIN' || membership.role === 'OWNER' 
          ? `/${membership.chapterSlug}/admin`
          : `/${membership.chapterSlug}/portal`;
        
        return NextResponse.redirect(new URL(redirectPath, request.url));
      } else {
        // User is authenticated but has no memberships - allow access to auth pages
        // This prevents redirect loops with AuthGuard
        return NextResponse.next();
      }
    }
    
    if (!isAuthenticated && !isPublicRoute) {
      // Redirect to login if trying to access protected route without authentication
      const loginUrl = new URL("/login", request.url);
      if (!pathname.startsWith("/api/")) {
        // Signing in brings them back to the page they wanted
        loginUrl.searchParams.set("callbackUrl", pathname + request.nextUrl.search);
      }
      return NextResponse.redirect(loginUrl);
    }

    if (isJoinRoute) {
      return NextResponse.next();
    }

    // Chapter data is only for approved members. Someone waiting for approval
    // can check their own request and nothing else.
    const chapterApi = pathname.match(/^\/api\/chapters\/([^/]+)\/([^/]+)/);
    if (chapterApi && !["membership", "donations"].includes(chapterApi[2])) {
      const isApproved = token?.memberships?.some(
        (m: { chapterSlug: string; role: string }) =>
          m.chapterSlug === chapterApi[1] && m.role !== "PENDING_MEMBER"
      );
      if (!isApproved) {
        return NextResponse.json({ message: "You don't have access to this chapter" }, { status: 403 });
      }
    }

    // Extract chapterSlug from URL for any chapter-specific routes
    const chapterRouteRegex = /^\/([^/]+)\/(admin|portal|profile|pending)/;
    
    let chapterSlugFromUrl: string | null = null;
    
    // Check if path matches a chapter-specific route pattern (e.g., /theta-iota/admin)
    const chapterRouteMatch = pathname.match(chapterRouteRegex);
    if (chapterRouteMatch && chapterRouteMatch[1]) {
      chapterSlugFromUrl = chapterRouteMatch[1];
    }
    
    // If we have a chapter slug in the URL, verify user belongs to that chapter
    // All membership data should be included in the JWT token
    if (chapterSlugFromUrl && isAuthenticated && token.memberships) {
      // Check access using the memberships data from the token
      // No database queries here - only use data from JWT token
      const chapterMembership = token.memberships.find(
        (m: { chapterSlug: string; role: string }) => m.chapterSlug === chapterSlugFromUrl
      );
      const hasAccess = !!chapterMembership;

      if (chapterMembership?.role === "PENDING_MEMBER" && chapterRouteMatch?.[2] !== "pending") {
        return NextResponse.redirect(new URL(`/${chapterSlugFromUrl}/pending`, request.url));
      }
      
      if (!hasAccess) {
        // If user doesn't have access to this specific chapter, redirect to their first available chapter
        if (token.memberships.length > 0) {
          const availableChapter = token.memberships[0].chapterSlug;
          // Maintain the same section (admin/portal) they were trying to access
          const section = chapterRouteMatch ? chapterRouteMatch[2] : 'admin';
          return NextResponse.redirect(new URL(`/${availableChapter}/${section}`, request.url));
        } else {
          // If user has no memberships, redirect to signup
          return NextResponse.redirect(new URL("/signup", request.url));
        }
      }
    }
    
    // Special handling for chapter routes when user has no memberships but might be in OAuth flow
    if (chapterSlugFromUrl && isAuthenticated && (!token.memberships || token.memberships.length === 0)) {
      // If this might be part of an OAuth flow or recent session update, allow it to proceed
      // The AuthGuard will handle the final redirect logic
      return NextResponse.next();
    }

    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: () => {
        // This function is only used to check if user is authenticated
        // Actual authorization logic is in the middleware function above
        return true;
      },
    },
  }
);

// Configure which paths require authentication
export const config = {
  matcher: [
    // Match all paths that require authentication
    "/:chapterSlug/admin/:path*",
    "/:chapterSlug/portal/:path*",
    "/:chapterSlug/pending/:path*", // Pending approval workflow is protected
    
    // Check auth pages to prevent logged-in users from going there
    "/login",
    "/signup",
    "/social-signup",
    "/settings/:path*",
    
    // Skip authentication check for API routes, public routes, and static files
    "/((?!forgot-password|reset-password|api/auth|api/chapters/check-slug|api/contact|api/webhooks/stripe|api/chapter-images|api/profile-images|_next/static|_next/image|images|icons|og-image.png|favicon.ico|sitemap.xml|robots.txt|[a-zA-Z0-9-]+$).*)",
  ],
};
