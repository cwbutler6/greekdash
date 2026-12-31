import { toast } from 'sonner';

/** Tells the officer when linking someone left them with two dues for one plan */
export function warnAboutRepeatedDues(plans: string[] | undefined) {
  if (!plans?.length) return;
  toast.warning(
    `They now have more than one due for ${plans.join(', ')}. Check the Dues page and delete any you don't need.`,
    { duration: 15000 }
  );
}
