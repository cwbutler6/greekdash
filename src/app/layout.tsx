import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

import AuthProvider from "@/components/providers/auth-provider";
import Providers from "@/components/providers";

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

export const metadata: Metadata = {
  title: "GreekDash",
  description: "One place to run your chapter.",
  keywords: ["GreekDash", "chapter management", "Greek community", "chapter operations"],
  openGraph: {
    type: "website",
    locale: "en",
    siteName: "GreekDash",
    url: "https://greekdash.com",
    images: [
      {
        url: "https://greekdash.com/og-image.png",
        width: 1200,
        height: 630,
        alt: "GreekDash. Officers change. The books stay.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "GreekDash",
    description: "One place to run your chapter.",
    images: ["https://greekdash.com/og-image.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icons/icon.svg", type: "image/svg+xml", sizes: "any" },
    ],
    apple: [
      { url: "/icons/apple-icon.png" }
    ],
    shortcut: "/favicon.ico",
  },
  manifest: "/icons/site.webmanifest",
  appleWebApp: { capable: true, title: "GreekDash", statusBarStyle: "default" },
  // iPhones only open full screen on the older name for this setting
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  themeColor: "#0b3038",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${archivo.variable} font-sans antialiased`}
      >
        <Providers>
          <AuthProvider>{children}</AuthProvider>
        </Providers>
      </body>
    </html>
  );
}
