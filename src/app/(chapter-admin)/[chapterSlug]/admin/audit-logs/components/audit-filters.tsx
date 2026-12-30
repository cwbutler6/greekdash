'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel } from '@/components/ui/form';
import { CalendarIcon } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { endOfDay, format } from 'date-fns';
import { auditActionOptions } from '@/lib/audit-labels';

interface AuditFiltersProps {
  chapterSlug: string;
}

const filterSchema = z.object({
  action: z.string().optional(),
  fromDate: z.date().optional(),
  toDate: z.date().optional(),
});

type FilterValues = z.infer<typeof filterSchema>;

function parseDate(value: string | null) {
  const date = value ? new Date(value) : undefined;
  return date && !isNaN(date.getTime()) ? date : undefined;
}

export function AuditFilters({ chapterSlug }: AuditFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isOpen, setIsOpen] = useState(false);
  
  const form = useForm<FilterValues>({
    resolver: zodResolver(filterSchema),
    // Shows the filters already in the address, also after a reload
    values: {
      action: searchParams.get('action') || 'all',
      fromDate: parseDate(searchParams.get('from')),
      toDate: parseDate(searchParams.get('to')),
    },
  });
  
  const hasFilters = ['action', 'from', 'to'].some((key) => searchParams.has(key));

  function onSubmit(values: FilterValues) {
    const queryParams = new URLSearchParams();
    
    if (values.action && values.action !== 'all') queryParams.set('action', values.action);
    if (values.fromDate) queryParams.set('from', values.fromDate.toISOString());
    if (values.toDate) queryParams.set('to', endOfDay(values.toDate).toISOString());
    
    const query = queryParams.toString();
    router.push(`/${chapterSlug}/admin/audit-logs${query ? `?${query}` : ''}`);
    
    setIsOpen(false);
  }
  
  function clearFilters() {
    form.reset({
      action: 'all',
      fromDate: undefined,
      toDate: undefined,
    });
    
    router.push(`/${chapterSlug}/admin/audit-logs`);
    setIsOpen(false);
  }
  
  return (
    <div className="flex items-center justify-between">
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline">{hasFilters ? 'Filter Logs (on)' : 'Filter Logs'}</Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-96 max-w-[calc(100vw-2rem)] p-4">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="action"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Action</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="All actions" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="all">All actions</SelectItem>
                        {auditActionOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />
              
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="fromDate"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>From Date</FormLabel>
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              className={cn(
                                "pl-3 text-left font-normal",
                                !field.value && "text-muted-foreground"
                              )}
                            >
                              {field.value ? (
                                format(field.value, "PPP")
                              ) : (
                                <span>Pick a date</span>
                              )}
                              <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={field.value}
                            onSelect={field.onChange}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="toDate"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>To Date</FormLabel>
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              className={cn(
                                "pl-3 text-left font-normal",
                                !field.value && "text-muted-foreground"
                              )}
                            >
                              {field.value ? (
                                format(field.value, "PPP")
                              ) : (
                                <span>Pick a date</span>
                              )}
                              <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={field.value}
                            onSelect={field.onChange}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </FormItem>
                  )}
                />
              </div>
              
              <div className="flex justify-between">
                <Button type="button" variant="ghost" onClick={clearFilters}>
                  Clear Filters
                </Button>
                <Button type="submit">Apply Filters</Button>
              </div>
            </form>
          </Form>
        </PopoverContent>
      </Popover>
    </div>
  );
}
