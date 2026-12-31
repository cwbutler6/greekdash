import { toast } from 'sonner';
import { repeatedDuesMessage } from '@greekdash/shared/roster';

/** Tells the officer when linking someone left them with two dues for one plan */
export function warnAboutRepeatedDues(plans: string[] | undefined) {
  if (!plans?.length) return;
  toast.warning(repeatedDuesMessage(plans), { duration: 15000 });
}
