import { prisma } from '@/lib/db';
import { sendEmail } from '@/lib/mail';
import { ACTIVE_MEMBER } from '@/lib/chapter-access';
import { DUES_OWED } from '@/lib/services/finance-service';
import { formatCurrency, formatDate } from '@/lib/utils/format';
import type { DuesReminderStage } from '@/generated/prisma';

const DAY = 24 * 60 * 60 * 1000;

/** When each reminder goes out, in days after the due date */
const STAGES: { stage: DuesReminderStage; day: number }[] = [
  { stage: 'WEEK_BEFORE', day: -7 },
  { stage: 'DUE_DAY', day: 0 },
  { stage: 'WEEK_LATE', day: 7 },
  { stage: 'MONTH_LATE', day: 30 },
];

/**
 * Days a reminder may still go out late, when the daily limit held it back or
 * dues were assigned close to the due date. Past that it is dropped, so turning
 * reminders on never emails people about dues from long ago.
 */
const CATCH_UP_DAYS = 7;

/** Room for the other emails in Resend's 100 a day, see .env.example */
const DEFAULT_PER_DAY = 50;

/** The function is cut off at 30 seconds (vercel.json). What's left goes out the next day. */
const TIME_LIMIT_MS = 20_000;

const utcDay = (date: Date) => Math.floor(date.getTime() / DAY);

/** The reminder a due calls for today, and how many days it has been waiting */
export function reminderStage(dueDate: Date, now: Date) {
  const daysLate = utcDay(now) - utcDay(dueDate);
  const match = STAGES.find(({ day }) => daysLate >= day && daysLate < day + CATCH_UP_DAYS);
  return match ? { stage: match.stage, waited: daysLate - match.day } : null;
}

/** Members without an account have the address an officer typed in contactEmail */
export function memberEmail(user: { email: string | null; contactEmail?: string | null }) {
  return user.email ?? user.contactEmail ?? null;
}

function describeDueDate(dueDate: Date, now: Date) {
  // Due dates are a day, saved in UTC
  const day = formatDate(dueDate, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  const daysLate = utcDay(now) - utcDay(dueDate);
  if (daysLate === 0) return `${day} (today)`;
  return daysLate > 0 ? `${day} (past due)` : day;
}

/**
 * Sends today's dues reminders for every chapter that turned them on. One email
 * per member and chapter, whatever number of dues it covers. Safe to run twice.
 */
export async function sendDueReminders(now = new Date()) {
  const today = utcDay(now);
  const payments = await prisma.duesPayment.findMany({
    where: {
      ...DUES_OWED,
      chapter: { duesRemindersEnabled: true },
      dueDate: {
        gte: new Date((today - STAGES[STAGES.length - 1].day - CATCH_UP_DAYS) * DAY),
        lt: new Date((today - STAGES[0].day + 1) * DAY),
      },
    },
    include: {
      chapter: { select: { name: true } },
      duesPlan: { select: { name: true } },
      reminders: { select: { stage: true, dueDate: true } },
      user: { include: { memberships: { where: ACTIVE_MEMBER, select: { chapterId: true } } } },
    },
    orderBy: { dueDate: 'asc' },
  });

  const emails = new Map<string, {
    to: string;
    waited: number;
    dues: { payment: (typeof payments)[number]; stage: DuesReminderStage }[];
  }>();
  for (const payment of payments) {
    const due = reminderStage(payment.dueDate, now);
    const to = memberEmail(payment.user);
    const stillMember = payment.user.memberships.some((m) => m.chapterId === payment.chapterId);
    const alreadySent = payment.reminders.some(
      (r) => r.stage === due?.stage && r.dueDate.getTime() === payment.dueDate.getTime()
    );
    if (!due || !to || !stillMember || alreadySent) continue;

    const key = `${payment.chapterId}:${payment.userId}`;
    const email = emails.get(key) ?? { to, waited: 0, dues: [] };
    email.waited = Math.max(email.waited, due.waited);
    email.dues.push({ payment, stage: due.stage });
    emails.set(key, email);
  }

  // Resend's day also starts at midnight UTC
  const claimedToday = await prisma.duesReminder.count({ where: { createdAt: { gte: new Date(today * DAY) } } });
  const limit = Math.max(0, (Number(process.env.DUES_REMINDERS_PER_DAY) || DEFAULT_PER_DAY) - claimedToday);
  const queue = [...emails.values()].sort((a, b) => b.waited - a.waited);
  const startedAt = Date.now();
  let sent = 0;
  let failed = 0;
  let handled = 0;

  for (const { to, dues } of queue.slice(0, limit)) {
    if (Date.now() - startedAt > TIME_LIMIT_MS) break;
    handled++;

    // Claim before sending: if two runs overlap, only one gets the row. A run cut
    // off mid-send loses that one reminder, which beats sending it twice.
    const claimed = await prisma.duesReminder.createManyAndReturn({
      data: dues.map(({ payment, stage }) => ({ duesPaymentId: payment.id, stage, dueDate: payment.dueDate })),
      skipDuplicates: true,
    });
    const mine = dues.filter(({ payment }) => claimed.some((row) => row.duesPaymentId === payment.id));
    if (mine.length === 0) continue;

    const { user, chapter } = mine[0].payment;
    const result = await sendEmail(to, 'duesReminder', {
      memberName: user.name || undefined,
      chapterName: chapter.name,
      dues: mine.map(({ payment }) => ({
        planName: payment.duesPlan.name,
        formattedAmount: formatCurrency(payment.amount),
        dueDate: describeDueDate(payment.dueDate, now),
      })),
    });
    if (result.success) {
      sent++;
    } else {
      failed++;
      await prisma.duesReminder.deleteMany({ where: { id: { in: claimed.map((row) => row.id) } } });
    }
  }

  return { sent, failed, waiting: queue.length - handled };
}

export type ReceiptResult = 'sent' | 'off' | 'not_paid' | 'no_email' | 'already_sent' | 'failed';

/**
 * Emails a member the receipt for dues that are saved as paid, if the chapter
 * has receipts on. Call it after the payment is saved. It never throws, and
 * calling it again for the same payment sends nothing. Dues that were marked
 * not paid and then paid again get a new receipt.
 */
export async function sendDuesReceipt(duesPaymentId: string): Promise<ReceiptResult> {
  try {
    const payment = await prisma.duesPayment.findUnique({
      where: { id: duesPaymentId },
      include: { user: true, chapter: true, duesPlan: true },
    });
    if (!payment || payment.status !== 'PAID' || !payment.paidAt) return 'not_paid';
    if (!payment.chapter.duesReceiptsEnabled) return 'off';
    const to = memberEmail(payment.user);
    if (!to) return 'no_email';

    const claimed = await prisma.duesPayment.updateMany({
      where: {
        id: duesPaymentId,
        status: 'PAID',
        OR: [{ receiptSentAt: null }, { receiptSentAt: { lt: prisma.duesPayment.fields.paidAt } }],
      },
      data: { receiptSentAt: new Date() },
    });
    if (claimed.count === 0) return 'already_sent';

    const result = await sendEmail(to, 'duesReceipt', {
      memberName: payment.user.name || undefined,
      chapterName: payment.chapter.name,
      planName: payment.duesPlan.name,
      formattedAmount: formatCurrency(payment.amount),
      // The server runs on UTC, where a US evening is already tomorrow
      paidDate: formatDate(payment.paidAt, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/New_York' }),
      reference: payment.id,
    });
    if (result.success) return 'sent';

    await prisma.duesPayment.updateMany({ where: { id: duesPaymentId }, data: { receiptSentAt: null } });
    return 'failed';
  } catch (error) {
    console.error('Error sending dues receipt:', error);
    return 'failed';
  }
}
