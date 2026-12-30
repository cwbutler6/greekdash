'use client';

import { useEffect, useState } from 'react';

const FORMATS: Record<'date' | 'dateTime', Intl.DateTimeFormatOptions> = {
  date: { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' },
  dateTime: { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' },
};

/**
 * A date in the reader's own time zone. The server runs in UTC, so a page
 * rendered there can't write out an event's time itself.
 */
export function LocalTime({ date, show = 'dateTime' }: { date: Date | string; show?: 'date' | 'dateTime' }) {
  const iso = new Date(date).toISOString();
  const [text, setText] = useState('\u00a0');

  useEffect(() => {
    setText(new Intl.DateTimeFormat('en-US', FORMATS[show]).format(new Date(iso)));
  }, [iso, show]);

  return <time dateTime={iso}>{text}</time>;
}
