import { after, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth-options";
import { ACTIVE_ADMIN } from "@/lib/chapter-access";
import { prisma } from "@/lib/db";
import { sendBroadcast } from "@/lib/mail";
import { broadcastAudience } from "@/lib/broadcast-audience";
import { notifyPhones } from "@/lib/push";

const broadcastSchema = z.object({
  subject: z.string().trim().min(1, "Subject is required").max(100, "Subject cannot exceed 100 characters"),
  message: z.string().trim().min(1, "Message content is required").max(5000, "Message cannot exceed 5000 characters"),
  recipientFilter: z.enum(["all", "admins", "members"]).default("all"),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ chapterSlug: string }> }
) {
  try {
    const { chapterSlug } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Sign in to send a message" }, { status: 401 });
    }

    const membership = await prisma.membership.findFirst({
      where: { userId: session.user.id, chapter: { slug: chapterSlug }, ...ACTIVE_ADMIN },
      select: { chapter: { select: { id: true, name: true } }, user: { select: { name: true, email: true } } },
    });
    if (!membership) {
      return NextResponse.json({ error: "Only chapter admins can send broadcasts" }, { status: 403 });
    }
    const { chapter, user: sender } = membership;

    const parsed = broadcastSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    }
    const { subject, message, recipientFilter } = parsed.data;

    const members = await prisma.membership.findMany({
      where: { chapterId: chapter.id, ...broadcastAudience[recipientFilter] },
      select: { user: { select: { email: true } } },
    });
    const emails = members.flatMap(({ user }) => (user.email ? [user.email] : []));
    if (emails.length === 0) {
      return NextResponse.json({ error: "Nobody matches that group" }, { status: 400 });
    }

    const { sent, failed } = await sendBroadcast(
      emails,
      { chapterName: chapter.name, subject, message, senderName: sender.name || "Chapter Admin" },
      { replyTo: sender.email ?? undefined }
    );
    if (sent.length === 0) {
      return NextResponse.json(
        { error: "None of the emails could be sent. Please try again in a few minutes." },
        { status: 502 }
      );
    }

    // The emails are out, so a problem with the records must not read as a failed send
    try {
      await prisma.$transaction([
        prisma.auditLog.create({
          data: {
            userId: session.user.id,
            chapterId: chapter.id,
            action: "CHAPTER_BROADCAST",
            targetType: "CHAPTER",
            targetId: chapter.id,
            metadata: { subject, recipientFilter, recipientCount: sent.length, failedCount: failed.length },
          },
        }),
        prisma.messageLog.createMany({
          data: sent.map(({ email, id }) => ({
            messageId: id || crypto.randomUUID(),
            type: "EMAIL",
            recipient: email,
            content: message,
            status: "sent",
            chapterId: chapter.id,
          })),
        }),
      ]);
    } catch (error) {
      console.error("Broadcast sent but not recorded:", error);
    }

    after(() =>
      notifyPhones(chapter.id, broadcastAudience[recipientFilter], {
        title: chapter.name,
        body: `${subject}\nCheck your email for the full message.`,
        path: `/${chapterSlug}/portal`,
      }, session.user.id)
    );

    return NextResponse.json({ sentCount: sent.length, failedCount: failed.length });
  } catch (error) {
    console.error("Error sending broadcast:", error);
    return NextResponse.json({ error: "Something went wrong while sending the message" }, { status: 500 });
  }
}
