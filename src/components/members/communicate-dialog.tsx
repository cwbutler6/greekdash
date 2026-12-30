'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { Mail, Send } from 'lucide-react';
import { toast } from 'sonner';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

import type { Member } from './members-list';

interface CommunicateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipient: Member;
  chapterSlug: string;
}

// Define the form schema
const communicateFormSchema = z.object({
  subject: z.string().trim().min(1, "Subject is required").max(100, "Subject must be 100 characters or less"),
  message: z.string().trim().min(1, "Message is required").max(5000, "Message must be 5000 characters or less"),
});

type CommunicateFormValues = z.infer<typeof communicateFormSchema>;

export function CommunicateDialog({
  open,
  onOpenChange,
  recipient,
  chapterSlug
}: CommunicateDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Setup form
  const form = useForm<CommunicateFormValues>({
    resolver: zodResolver(communicateFormSchema),
    defaultValues: {
      subject: '',
      message: '',
    },
  });

  // Send message mutation
  const sendMessageMutation = useMutation({
    mutationFn: async (data: CommunicateFormValues) => {
      return apiRequest('/api/members/communicate', {
        body: {
          chapterSlug,
          membershipId: recipient.id,
          subject: data.subject,
          message: data.message,
        },
      });
    },
    onSuccess: () => {
      toast.success(`Email sent to ${recipient.user.name || 'the member'}`);
      form.reset();
      onOpenChange(false);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
    onSettled: () => {
      setIsSubmitting(false);
    },
  });

  // Handle form submission
  const onSubmit = (data: CommunicateFormValues) => {
    setIsSubmitting(true);
    sendMessageMutation.mutate(data);
  };



  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center">
            <Mail className="mr-2 h-5 w-5" />
            Email {recipient.user.name || 'Member'}
          </DialogTitle>
          <DialogDescription>
            Goes to {recipient.user.email}. They can reply to your email address.
          </DialogDescription>
        </DialogHeader>
        
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="subject"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Subject</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="Enter subject" 
                      {...field} 
                    />
                  </FormControl>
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
                      placeholder="Type your message here..." 
                      className="min-h-[120px]"
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button 
                type="submit"
                disabled={isSubmitting}
              >
                <Send className="mr-2 h-4 w-4" />
                {isSubmitting ? 'Sending...' : 'Send email'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
