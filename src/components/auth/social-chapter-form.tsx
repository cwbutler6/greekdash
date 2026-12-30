"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, Check, Loader2 } from "lucide-react";

import { createChapterForGoogleUser } from "@/app/actions/auth";
import { chapterNameSchema, suggestChapterSlug } from "@/lib/validations/chapter";

import { createComponentLogger } from "@/lib/logger";
import Link from "next/link";

interface SlugAvailabilityResponse {
  available: boolean;
}

const socialChapterSchema = z.object({
  chapterName: chapterNameSchema,
  chapterSlug: z
    .string()
    .min(3, "Chapter URL must be at least 3 characters")
    .max(30, "Chapter URL must be at most 30 characters")
    .regex(/^[a-z0-9-]+$/, "Chapter URL must only contain lowercase letters, numbers, and hyphens")
    .transform(val => val.toLowerCase()),
});

const isValidSlug = (slug: string) => socialChapterSchema.shape.chapterSlug.safeParse(slug).success;

type SocialChapterFormValues = z.infer<typeof socialChapterSchema>;

export function SocialChapterForm() {
  const logger = createComponentLogger('SocialChapterForm');
  const { data: session, update } = useSession();
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [slugAvailable, setSlugAvailable] = useState<boolean | null>(null);
  const latestSlug = useRef('');

  // Form for creating a new chapter (for social login users)
  const { 
    register,
    handleSubmit,
    formState: { errors, dirtyFields },
    setValue,
    watch
  } = useForm<SocialChapterFormValues>({
    resolver: zodResolver(socialChapterSchema),
    defaultValues: {
      chapterName: "",
      chapterSlug: "",
    },
  });

  // Watch chapterSlug for validation display
  const chapterSlug = watch('chapterSlug');

  // Function to check slug availability
  const checkSlugAvailability = async (slug: string): Promise<void> => {
    setSlugAvailable(null);
    latestSlug.current = slug;
    if (!isValidSlug(slug)) return; // The form says what is wrong with it
    try {
      const response = await fetch(`/api/chapters/check-slug?slug=${encodeURIComponent(slug)}`);
      const data = await response.json() as SlugAvailabilityResponse;
      if (latestSlug.current === slug) setSlugAvailable(data.available);
    } catch (error: unknown) {
      logger.error('Failed to check slug availability', error instanceof Error ? error : undefined);
      setSlugAvailable(null);
    }
  };
  
  // Simplified handler for social users creating a new chapter
  const onSubmit = async (data: SocialChapterFormValues): Promise<void> => {
    setIsLoading(true);
    setError(null);
  
    try {
      const formData = new FormData();
      formData.append('chapterName', data.chapterName);
      formData.append('chapterSlug', data.chapterSlug);
      const result = await createChapterForGoogleUser(formData);
      if ('error' in result) {
        setError(result.error);
        setIsLoading(false);
        return;
      }

      // The session has to know about the new chapter first
      await update();
      window.location.href = result.redirectUrl;
    } catch (error: unknown) {
      logger.error('Chapter creation failed', error instanceof Error ? error : undefined);
      setError('Could not create your chapter. Please try again.');
      setIsLoading(false);
    }
  };

  // If no session, show loading or redirect
  if (!session?.user) {
    return (
      <Card className="w-full max-w-md mx-auto">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold">Loading...</CardTitle>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader className="space-y-1">
        <CardTitle className="text-2xl font-bold">Create Your Chapter</CardTitle>
        <CardDescription>Set up your chapter profile to get started</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="chapterName">Chapter Name</Label>
            <Input
              id="chapterName"
              type="text"
              placeholder="The name your members know"
              {...register('chapterName', {
                onChange: (event) => {
                  // Suggest a URL until they write their own
                  if (!dirtyFields.chapterSlug) {
                    const slug = suggestChapterSlug(event.target.value);
                    setValue('chapterSlug', slug);
                    checkSlugAvailability(slug);
                  }
                },
              })}
            />
            {errors.chapterName && (
              <p className="text-sm text-red-600">{errors.chapterName.message}</p>
            )}
          </div>

          {/* Chapter URL Field */}
          <div className="space-y-2">
            <Label htmlFor="chapterSlug">Chapter URL</Label>
            <div className="flex items-center space-x-2">
              <span className="text-sm text-gray-500">greekdash.com/</span>
              <Input
                id="chapterSlug"
                type="text"
                placeholder="your-chapter-name"
                {...register('chapterSlug')}
                onChange={(e) => {
                  register('chapterSlug').onChange(e);
                  checkSlugAvailability(e.target.value);
                }}
              />
            </div>
            {errors.chapterSlug && (
              <p className="text-sm text-red-600">{errors.chapterSlug.message}</p>
            )}
            
            {/* Slug availability indicator */}
            {isValidSlug(chapterSlug) && (
              <div className="flex items-center space-x-2">
                {slugAvailable === true && (
                  <>
                    <Check className="h-4 w-4 text-green-600" />
                    <span className="text-sm text-green-600">Available</span>
                  </>
                )}
                {slugAvailable === false && (
                  <>
                    <AlertCircle className="h-4 w-4 text-red-600" />
                    <span className="text-sm text-red-600">Already taken</span>
                  </>
                )}
                {slugAvailable === null && (
                  <span className="text-sm text-gray-500">Checking availability...</span>
                )}
              </div>
            )}
          </div>

          {/* Submit Button */}
          <Button 
            type="submit" 
            className="w-full" 
            disabled={isLoading || slugAvailable === false}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating Chapter...
              </>
            ) : (
              'Create Chapter'
            )}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="text-center">
        <p className="text-xs text-gray-500">
          By creating a chapter, you agree to our{' '}
          <Link href="/terms" className="underline">Terms of Service</Link>{' '}
          and{' '}
          <Link href="/privacy" className="underline">Privacy Policy</Link>
        </p>
      </CardFooter>
    </Card>
  );
}
