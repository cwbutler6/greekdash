import { PrismaAdapter } from "@auth/prisma-adapter";
import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { compare } from "bcrypt";

import { MembershipRole } from "@/generated/prisma";

import { prisma } from "@/lib/db";
import { createComponentLogger } from "@/lib/logger";
import { findUserIdByEmail } from "@/lib/user-lookup";

// Extend the built-in next-auth types
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      isNewUser?: boolean;
      memberships: {
        id: string;
        role: string;
        chapterId: string;
        chapterSlug: string;
      }[];
    };
  }
}

// NextAuth configuration options moved to a separate file for Next.js 15 compatibility
const logger = createComponentLogger('NextAuth');

export const authOptions: NextAuthOptions = {
  // Use PrismaAdapter to enable account linking between providers
  adapter: PrismaAdapter(prisma),
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
      allowDangerousEmailAccountLinking: true,
      profile(profile) {
        return {
          id: profile.sub,
          name: profile.name,
          email: profile.email,
          image: profile.picture,
          // Store whether this user was created via OAuth
          emailVerified: new Date(),
        };
      },
    }),
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Invalid credentials");
        }

        const userId = await findUserIdByEmail(credentials.email);
        const user = userId === null ? null : await prisma.user.findUnique({
          where: { id: userId },
          omit: { password: false },
        });

        if (!user || !user.password) {
          throw new Error("Invalid credentials");
        }

        const isCorrectPassword = await compare(
          credentials.password,
          user.password
        );

        if (!isCorrectPassword) {
          throw new Error("Invalid credentials");
        }

        return user;
      },
    }),
  ],
  pages: {
    signIn: "/login",
    error: "/login",
  },
  debug: process.env.NODE_ENV === "development",
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async signIn({ user, account }) {
      // Replace: console.log(`Social sign-in detected from ${account.provider}`, {...});
      if (account?.provider && account.provider !== 'credentials') {
        logger.info('Social sign-in detected', {
          metadata: {
            provider: account.provider,
            userId: user.id,
            userEmail: user.email
          }
        });
      }
      return true;
    },
    async jwt({ token, user, account }) {
      // Replace console.log statements with structured logging
      logger.debug('JWT callback received', {
        metadata: {
          hasToken: !!token,
          hasUser: !!user,
          hasAccount: !!account,
          userId: user?.id || token?.sub
        }
      });
      
      // Add extensive debug logging to trace the issue
      console.log('JWT CALLBACK RECEIVED:', {
        hasUser: !!user,
        userEmail: user?.email,
        userId: user?.id,
        hasAccount: !!account,
        accountProvider: account?.provider,
        tokenEmail: token?.email,
        initialToken: JSON.stringify(token).substring(0, 100),
      });
      
      // Handle both initial sign-in (with user) and session updates (without user)
      const userId = user?.id || token?.id;
      const userEmail = user?.email || token?.email;
      
      if (userId) {
        // Store user ID and email on token (for initial sign-in)
        if (user) {
          token.id = user.id;
          token.email = userEmail;
        }
        
        // ALWAYS refresh memberships - this is key for session updates
        console.log(`Refreshing memberships for user ${userId}`);
        
        // STEP 1: Find direct memberships by user ID
        let userMemberships = await prisma.membership.findMany({
          where: { userId: userId, isActive: true }, // Deactivated members lose access
          include: { chapter: true, user: { select: { name: true } } }
        });
        
        // STEP 2: If this is an OAuth sign-in, check for existing accounts with the same email
        if (account?.provider && userEmail) {
          console.log(`Auth: Checking account linking for ${userEmail}`);
          
          // Look for ANY users with this email that might have memberships
          // This is the key to proper account linking - when users sign in with different methods
          const existingUsers = await prisma.user.findMany({
            where: { 
              email: userEmail,
              // Don't include the current user
              NOT: { id: userId }
            },
            include: {
              memberships: { include: { chapter: true } }
            }
          });
          
          // Filter to find users who have memberships (these are the ones we care about)
          const usersWithMemberships = existingUsers.filter(u => u.memberships.length > 0);
          
          if (usersWithMemberships.length > 0) {
            console.log(`Auth: Found ${usersWithMemberships.length} existing account(s) with memberships for email ${userEmail}`);
            
            // For each user with memberships, transfer them to the current user
            for (const existingUser of usersWithMemberships) {
              console.log(`Auth: Linking accounts by transferring ${existingUser.memberships.length} memberships from user ${existingUser.id} to ${userId}`);
              
              // Transfer each membership to the current user
              for (const membership of existingUser.memberships) {
                try {
                  await prisma.membership.update({
                    where: { id: membership.id },
                    data: { userId: userId }
                  });
                } catch (error) {
                  console.error(`Error transferring membership ${membership.id}:`, error);
                }
              }
            }
            
            // After transferring, get the updated memberships
            userMemberships = await prisma.membership.findMany({
              where: { userId: userId, isActive: true },
              include: { chapter: true, user: { select: { name: true } } }
            });
          }
        }

        // Map memberships to the token format
        token.memberships = userMemberships.map((membership) => ({
          id: membership.id,
          role: membership.role,
          chapterId: membership.chapterId,
          chapterSlug: membership.chapter.slug,
        }));
        
        // Get the profile image from the user's memberships
        if (userMemberships.length > 0) {
          // So a changed name or photo shows without signing in again
          token.name = userMemberships[0].user?.name ?? token.name;

          const profileWithImage = await prisma.profile.findFirst({
            where: {
              membershipId: {
                in: userMemberships.map(m => m.id)
              },
              profileImage: {
                not: null
              }
            },
            select: {
              profileImage: true
            },
            orderBy: {
              updatedAt: 'desc'
            }
          });
          
          token.profileImage = profileWithImage?.profileImage;
        }
        
        // Set new user flag based on whether we found any memberships
        console.log('Setting user token info', { 
          userId: userId, 
          email: userEmail,
          provider: account?.provider,
          hasMemberships: userMemberships.length > 0,
          membershipCount: userMemberships.length,
          membershipIds: userMemberships.map((m) => m.id),
          profileImage: token.profileImage
        });
        
        // Determine if this is a new user from a social login
        // Only set this flag during initial sign-in (when user object is present)
        if (user) {
          const isNewUser = 
            userMemberships.length === 0 && 
            account?.provider && 
            account.provider !== 'credentials';
          
          if (isNewUser) {
            console.log(`New social user detected from ${account?.provider}`, { userId: userId, email: userEmail });
          }
          
          token.isNewUser = isNewUser ? true : false;
          
          console.log('isNewUser flag set to:', isNewUser, 
            isNewUser ? '(will be sent to signup)' : '(has existing memberships)');
          if (isNewUser) {
            console.log(`Found 0 existing memberships for ${userEmail}`);
          } else {
            console.log(`Found ${userMemberships.length} existing membership(s) for ${userEmail}`);
          }
        } else {
          // For session updates, clear the isNewUser flag if user now has memberships
          if (userMemberships.length > 0) {
            token.isNewUser = false;
            console.log('Clearing isNewUser flag - user now has memberships');
          }
          // Ensure we don't leave isNewUser as undefined when it should be explicitly false
          else if (token.isNewUser === undefined) {
            token.isNewUser = false;
          }
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        // Get memberships from token
        if (token.id) {
          session.user.id = token.id;
          session.user.memberships = token.memberships as {
            id: string;
            role: MembershipRole;
            chapterId: string;
            chapterSlug: string;
          }[];
          
          // Pass new user flag to client if present
          session.user.isNewUser = token.isNewUser === true;
          
          // Add profile image from database if available
          if (token.profileImage) {
            session.user.image = token.profileImage as string;
          }
          
          // Log the session creation for debugging
          console.log('Session created/updated for user', { 
            userId: session.user.id,
            isNewUser: session.user.isNewUser,
            tokenIsNewUser: token.isNewUser,
            profileImage: session.user.image
          });
        }
      }
      return { ...session };
    },
    async redirect({ url, baseUrl }) {
      // Enhanced logging for debugging
      console.log(`NextAuth redirect called with: ${url}`, { baseUrl });
      
      // Special handling for OAuth callbacks
      const isAuthCallback = url.includes('/api/auth/callback/');
      
      if (isAuthCallback) {
        // Extract the provider from the URL (google, github, etc.)
        const providerMatch = url.match(/\/api\/auth\/callback\/([^\/]+)/);
        const provider = providerMatch ? providerMatch[1] : 'social';
        
        console.log(`OAuth callback detected for provider: ${provider}`);
        return `${baseUrl}/social-signup?provider=${provider}`;
      }
      
      // REMOVE CIRCULAR DEPENDENCY - no longer attempting to get session within authOptions
      // since that creates a recursive call loop
      
      // SIMPLE APPROACH: Standard NextAuth redirect rules without circular references
      try {
        // For relative URLs from the app
        if (url.startsWith("/")) {
          return `${baseUrl}${url}`;
        }
        
        // For absolute URLs from the same origin
        try {
          const urlOrigin = new URL(url).origin;
          if (urlOrigin === baseUrl) {
            return url;
          }
        } catch {
          // URL parsing error, fall back to baseUrl
          console.log('Invalid URL format, falling back to base URL');
        }
        
        // Default fallback for safety
        return baseUrl;
      } catch (error) {
        console.error('Error in redirect callback:', error);
        return baseUrl; // Safe fallback in case of errors
      }
    }
  }
};
