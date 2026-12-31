import type { NextConfig } from "next";
import { withSentryConfig } from '@sentry/nextjs';
import { PrismaPlugin } from '@prisma/nextjs-monorepo-workaround-plugin';

const storageUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost:54321');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@greekdash/shared'],
  
  // Chapter data must not stay on a phone after its owner logs out, so nothing
  // may keep a copy of it.
  async headers() {
    return [
      {
        source: '/api/:area(chapters|members|mobile)/:path*',
        headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
      },
    ];
  },

  images: {
    // Only our own file storage and Google profile photos. Do not add a
    // wildcard: it lets anyone run any file through our image processing.
    remotePatterns: [
      {
        protocol: storageUrl.protocol === 'http:' ? 'http' : 'https',
        hostname: storageUrl.hostname,
        port: storageUrl.port,
        pathname: '/storage/v1/object/public/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        pathname: '/**',
      },
    ],
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  
  // Move outputFileTracingIncludes to top level (not in experimental)
  outputFileTracingIncludes: {
    '/api/**/*': ['./src/generated/prisma/**/*'],
    '/**/*': ['./node_modules/.prisma/client/**/*'],
  },
  
  serverExternalPackages: ['@prisma/client', '@prisma/engines'],
  
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.plugins = [...config.plugins, new PrismaPlugin()];
      config.externals.push('@prisma/client');
      config.resolve.alias = {
        ...config.resolve.alias,
        '.prisma/client/index-browser': './node_modules/.prisma/client/index-browser.js',
      };
    }
    return config;
  },
}

// Sentry configuration options
const sentryWebpackPluginOptions = {
  // Suppresses source map uploading logs during build
  silent: true,
  
  // Upload source maps in production only
  dryRun: process.env.NODE_ENV !== 'production',
  
  // Automatically tree-shake Sentry logger statements
  disableLogger: true,
  
  // Hides source maps from generated client bundles
  hideSourceMaps: true,
  
  // Automatically instrument Next.js API routes
  automaticVercelMonitors: true,
};

export default withSentryConfig(nextConfig, sentryWebpackPluginOptions);
