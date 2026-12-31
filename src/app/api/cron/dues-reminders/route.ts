import { NextRequest, NextResponse } from 'next/server';
import { sendDueReminders } from '@/lib/dues-emails';

// GET: called once a day by Vercel (see "crons" in vercel.json), which sends the secret
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await sendDueReminders();
    console.log('Dues reminders:', result);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Error sending dues reminders:', error);
    return NextResponse.json({ error: 'Failed to send dues reminders' }, { status: 500 });
  }
}
