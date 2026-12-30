import { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireChapterAdmin } from "@/lib/auth";
import { broadcastAudience, type BroadcastFilter } from "@/lib/broadcast-audience";
import { BroadcastForm } from "./broadcast-form";
import { LocalTime } from "@/components/ui/local-time";

export const metadata: Metadata = {
  title: "Send Chapter Broadcast | GreekDash",
  description: "Send an email to all members of your chapter",
};

export default async function BroadcastPage({
  params,
}: {
  params: Promise<{ chapterSlug: string }>;
}) {
  const { chapterSlug } = await params;
  const { chapter } = await requireChapterAdmin(chapterSlug);

  const countReached = (filter: BroadcastFilter) =>
    prisma.membership.count({
      where: { chapterId: chapter.id, ...broadcastAudience[filter], user: { email: { not: null } } },
    });
  const [all, admins, members] = await Promise.all([
    countReached("all"),
    countReached("admins"),
    countReached("members"),
  ]);

  // Get broadcast history (recent broadcasts)
  const recentBroadcasts = await prisma.auditLog.findMany({
    where: {
      chapterId: chapter.id,
      action: "CHAPTER_BROADCAST",
    },
    orderBy: {
      createdAt: "desc",
    },
    take: 5,
    select: {
      id: true,
      createdAt: true,
      user: {
        select: {
          name: true,
        },
      },
      metadata: true,
    },
  });

  return (
    <div className="container mx-auto py-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Send Chapter Broadcast</h1>
        <p className="text-muted-foreground mt-2">
          Write an email to the members of {chapter.name}
        </p>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="md:col-span-2">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
            <BroadcastForm chapterSlug={chapterSlug} counts={{ all, admins, members }} />
          </div>
        </div>
        
        <div>
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold mb-4">Recent Broadcasts</h2>
            
            {recentBroadcasts.length > 0 ? (
              <div className="space-y-4">
                {recentBroadcasts.map((broadcast) => {
                  // Older entries used another name for the count
                  const metadata = broadcast.metadata as {
                    subject?: string;
                    recipientCount?: number;
                    emailRecipientCount?: number;
                  } | null;
                  const count = metadata?.recipientCount ?? metadata?.emailRecipientCount;
                  
                  return (
                    <div key={broadcast.id} className="border-b border-gray-200 dark:border-gray-700 pb-3 last:border-0">
                      <p className="font-medium [overflow-wrap:anywhere]">{metadata?.subject || "No subject"}</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Sent by {broadcast.user?.name || "Unknown"}
                        {count !== undefined && ` to ${count} ${count === 1 ? "person" : "people"}`}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-500">
                        <LocalTime date={broadcast.createdAt} show="dateTime" />
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-gray-600 dark:text-gray-400">
                No broadcasts have been sent yet.
              </p>
            )}
          </div>
          
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6 mt-6">
            <h2 className="text-xl font-semibold mb-2">Tips</h2>
            <ul className="list-disc list-inside text-sm text-gray-600 dark:text-gray-400 space-y-2">
              <li>Keep subjects clear and concise</li>
              <li>Format your message with paragraphs for better readability</li>
              <li>Preview your message before sending</li>
              <li>Avoid sending too many emails to prevent member fatigue</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
