'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import type { BroadcastFilter } from '@/lib/broadcast-audience';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AlertCircle, CheckCircle, Loader2 } from 'lucide-react';

// Schema for broadcast form
const formSchema = z.object({
  subject: z.string()
    .trim()
    .min(1, 'Subject is required')
    .max(100, 'Subject cannot exceed 100 characters'),
  message: z.string()
    .trim()
    .min(1, 'Message content is required')
    .max(5000, 'Message cannot exceed 5000 characters'),
  recipientFilter: z.enum(['all', 'admins', 'members']),
});

type FormValues = z.infer<typeof formSchema>;

const recipientOptions: { value: BroadcastFilter; label: string }[] = [
  { value: 'all', label: 'All Members' },
  { value: 'admins', label: 'Administrators Only' },
  { value: 'members', label: 'Regular Members Only' },
];

const people = (count: number) => `${count} ${count === 1 ? 'person' : 'people'}`;

const resultText = ({ sentCount, failedCount }: { sentCount: number; failedCount: number }) =>
  `Sent to ${people(sentCount)}.` +
  (failedCount > 0 ? ` It could not be sent to ${people(failedCount)}.` : '');

interface BroadcastFormProps {
  chapterSlug: string;
  counts: Record<BroadcastFilter, number>;
}

export function BroadcastForm({ chapterSlug, counts }: BroadcastFormProps) {
  const router = useRouter();
  const [preview, setPreview] = useState(false);
  // Set at once, so a double-click can't send the email twice
  const sending = useRef(false);

  // Initialize form
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      subject: '',
      message: '',
      recipientFilter: 'all',
    },
  });

  // Define mutation for sending broadcast
  const { mutate, isPending, data: result, isError, error } = useMutation({
    mutationFn: async (data: FormValues) => {
      return apiRequest<{ sentCount: number; failedCount: number }>(`/api/chapters/${chapterSlug}/broadcasts`, { body: data });
    },
    onSuccess: (data) => {
      if (data.failedCount > 0) {
        toast.warning(resultText(data));
      } else {
        toast.success(resultText(data));
      }
      form.reset();
      setPreview(false);
      router.refresh(); // Shows it under Recent Broadcasts
    },
    onError: (error: Error | unknown) => {
      const errorMessage = error instanceof Error 
        ? error.message 
        : 'An unexpected error occurred';
      
      toast.error('Error sending broadcast', {
        description: errorMessage
      });
    },
  });

  // Handle form submission
  function onSubmit(values: FormValues) {
    if (preview) {
      // If in preview mode, send the broadcast
      if (sending.current) return;
      sending.current = true;
      mutate(values, { onSettled: () => { sending.current = false; } });
    } else {
      // Otherwise, show preview first
      setPreview(true);
    }
  }

  const recipientsText = (filter: BroadcastFilter) =>
    `${recipientOptions.find((option) => option.value === filter)?.label} (${people(counts[filter])})`;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {/* Show status messages */}
        {result && !preview && (
          <div role="status" className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-md p-4 mb-6 flex items-start">
            <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400 mr-3 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-green-700 dark:text-green-400">{resultText(result)}</p>
          </div>
        )}

        {isError && (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md p-4 mb-6 flex items-start">
            <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 mr-3 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-medium text-red-800 dark:text-red-300">Failed to send broadcast</h3>
              <p className="mt-1 text-sm text-red-700 dark:text-red-400">
                {error instanceof Error ? error.message : 'An unexpected error occurred'}
              </p>
            </div>
          </div>
        )}
        
        {preview ? (
          <div className="space-y-6">
            <div className="border-b pb-4 mb-4">
              <h2 className="text-xl font-semibold mb-2">Message Preview</h2>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Review your message before sending
              </p>
            </div>
            
            <div className="rounded-md border border-gray-200 dark:border-gray-700 p-4 [overflow-wrap:anywhere]">
              <h3 className="text-lg font-medium">{form.getValues('subject')}</h3>
              <div className="mt-2 text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line">
                {form.getValues('message')}
              </div>
              <div className="mt-4 space-y-2">
                <p className="text-xs text-gray-500">
                  Recipients: {recipientsText(form.getValues('recipientFilter'))}
                </p>
              </div>
            </div>
            
            <div className="flex space-x-4 pt-2">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setPreview(false)}
                disabled={isPending}
              >
                Edit Message
              </Button>
              <Button 
                type="submit" 
                disabled={isPending}
              >
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  'Send Broadcast'
                )}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <FormField
              control={form.control}
              name="subject"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Subject</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter email subject" {...field} />
                  </FormControl>
                  <FormDescription>
                    The subject line of the email your members will receive
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <FormField
              control={form.control}
              name="message"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Message</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Enter your message here..." 
                      className="min-h-[200px]" 
                      {...field} 
                    />
                  </FormControl>
                  <FormDescription>
                    Plain text. Line breaks are kept.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <FormField
              control={form.control}
              name="recipientFilter"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Recipients</FormLabel>
                  <Select 
                    onValueChange={field.onChange} 
                    defaultValue={field.value}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select recipients" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {recipientOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label} ({counts[option.value]})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    Choose which members will receive this broadcast
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <div className="flex justify-end pt-4">
              <Button type="submit">
                Preview Message
              </Button>
            </div>
          </>
        )}
      </form>
    </Form>
  );
}
