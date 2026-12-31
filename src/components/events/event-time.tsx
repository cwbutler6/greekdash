'use client';

import { useEffect, useState } from 'react';
import { format } from 'date-fns';

/** When an event is, in the reader's own time zone. Empty until the browser knows it, since the server runs in UTC. */
export function EventTime({ start, end }: { start: string; end: string }) {
  const [text, setText] = useState('\u00a0');

  useEffect(() => {
    const from = new Date(start);
    const to = new Date(end);
    setText(
      from.toDateString() === to.toDateString()
        ? `${format(from, 'EEEE, MMMM d, yyyy')}, ${format(from, 'p')} to ${format(to, 'p')}`
        : `${format(from, 'PPP p')} to ${format(to, 'PPP p')}`
    );
  }, [start, end]);

  return <time dateTime={start}>{text}</time>;
}
