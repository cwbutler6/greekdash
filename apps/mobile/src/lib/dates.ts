import { formatDate } from "@greekdash/shared/format";

const at = (date: string | Date) => formatDate(date, { hour: "numeric", minute: "2-digit" });
const day = (date: string | Date) => formatDate(date, { weekday: "short", month: "short", day: "numeric" });

/** "Sat, Jan 10, 7:00 PM to 9:00 PM", with the second day only when it is another one */
export function eventTime(startDate: string, endDate: string): string {
  const sameDay = new Date(startDate).toDateString() === new Date(endDate).toDateString();
  return `${day(startDate)}, ${at(startDate)} to ${sameDay ? "" : `${day(endDate)}, `}${at(endDate)}`;
}

export const eventStart = (startDate: string) => `${day(startDate)}, ${at(startDate)}`;
