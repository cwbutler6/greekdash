import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { renderSitePage } from "@/components/chapter-site/site-pages";
import { Logo } from "@/components/ui/logo";
import { loadPublishedSite } from "@/lib/chapter-site/load";
import { siteMetadata } from "@/lib/chapter-site/metadata";
import { prisma } from "@/lib/db";
import { AdminLinkButton } from "./admin-link-button";

type Props = { params: Promise<{ chapterSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = await loadPublishedSite((await params).chapterSlug);
  if (site) return siteMetadata(site, null);
  return { title: "Not published yet | GreekDash", robots: { index: false, follow: false } };
}

export default async function ChapterHomePage({ params }: Props) {
  const { chapterSlug } = await params;
  const site = await loadPublishedSite(chapterSlug);
  if (site) return renderSitePage(site, []);

  const chapter = await prisma.chapter.findUnique({ where: { slug: chapterSlug }, select: { slug: true } });
  if (!chapter) notFound();

  // Says nothing about the chapter: it hasn't chosen to show anything yet
  return (
    <main className="flex min-h-screen flex-col items-start justify-center gap-6 px-6 md:px-[15vw]">
      <Link href="/">
        <Logo />
      </Link>
      <h1 className="max-w-xl text-3xl font-bold md:text-4xl">This chapter hasn&apos;t published its website yet</h1>
      <p className="max-w-prose text-lg">If you&apos;re a member, sign in to see your chapter&apos;s events, dues and files.</p>
      <div className="flex flex-wrap items-center gap-6">
        <Link
          href={`/${chapter.slug}/portal`}
          className="rounded-bl-[10px] bg-primary px-5 py-3 font-semibold text-primary-foreground"
        >
          Member sign in
        </Link>
        <AdminLinkButton chapterSlug={chapter.slug} href={`/${chapter.slug}/admin/website`} label="Set up the website" />
      </div>
    </main>
  );
}
