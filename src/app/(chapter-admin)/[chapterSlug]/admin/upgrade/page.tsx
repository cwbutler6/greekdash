import { ONLINE_PAYMENTS_ENABLED } from "@/lib/payments-flag";
import { UpgradeClient } from "./upgrade-client";

interface PageProps {
  params: Promise<{
    chapterSlug: string;
  }>;
}

// Server component for Next.js 15 App Router
export default async function Page({ params }: PageProps) {
  // Next.js 15: params is a Promise that needs to be awaited
  const { chapterSlug } = await params;
  
  if (!ONLINE_PAYMENTS_ENABLED) {
    return (
      <div className="mx-auto max-w-xl py-12 text-center">
        <h1 className="mb-2 text-3xl font-bold">Paid plans are closed right now</h1>
        <p className="text-gray-600">
          Your chapter can keep using GreekDash on the plan it has now. Online payments
          are turned off while we work on them.
        </p>
      </div>
    );
  }

  return <UpgradeClient chapterSlug={chapterSlug} />;
}
