// A due date is a day, not a moment. It is saved as midday UTC, so every US time
// zone and the server show the same day.

/** The day picked on a calendar, ready to save */
export function toDueDate(day: Date): Date {
  return new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), 12));
}

/** True once the due day is over across the US. Someone can still pay on the day itself. */
export function isPastDue(dueDate: Date | string, now = new Date()): boolean {
  const dayIsOver = new Date(dueDate);
  dayIsOver.setUTCHours(36, 0, 0, 0);
  return now >= dayIsOver;
}
