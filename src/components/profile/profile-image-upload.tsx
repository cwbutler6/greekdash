'use client';

import { useState, useRef, ChangeEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { sendFile } from '@/lib/storage/send-file';
import { toast } from 'sonner';
import { Camera, Upload, X } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { PROFILE_IMAGE_TYPES } from '@/lib/validations/profile';

interface ProfileImageUploadProps {
  chapterSlug: string;
  profileImage?: string | null;
  userName?: string | null;
  onImageUpdate?: (imageUrl: string | null) => void;
  size?: 'sm' | 'md' | 'lg';
  editable?: boolean;
}

export function ProfileImageUpload({
  chapterSlug,
  profileImage,
  userName,
  onImageUpdate,
  size = 'md',
  editable = true,
}: ProfileImageUploadProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Size mapping
  const sizeMap = {
    sm: 'h-12 w-12',
    md: 'h-20 w-20',
    lg: 'h-32 w-32',
  };

  // Upload mutation
  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const uploadId = await sendFile(chapterSlug, file, 'profile');
      return apiRequest(`/api/chapters/${chapterSlug}/profile/image`, { body: { uploadId, fileName: file.name } });
    },
    onSuccess: (data) => {
      clearSelection();
      toast.success('Profile image updated successfully');
      if (onImageUpdate) {
        onImageUpdate(data.profileImage);
      }
    },
    onError: (error: Error) => {
      toast.error(
        `Failed to upload image: ${error.message}`
      );
    },
    onSettled: () => {
      setIsUploading(false);
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async () => {
      return apiRequest(`/api/chapters/${chapterSlug}/profile/image`, { method: 'DELETE' });
    },
    onSuccess: () => {
      toast.success('Profile image removed');
      if (onImageUpdate) {
        onImageUpdate(null);
      }
    },
    onError: (error: Error) => {
      toast.error(
        `Failed to remove image: ${error.message}`
      );
    },
    onSettled: () => {
      setShowDeleteDialog(false);
    },
  });

  const clearSelection = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
  };

  // Handle file selection
  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // So the same file can be picked again
    if (!file) return;
    clearSelection();

    if (!PROFILE_IMAGE_TYPES.includes(file.type)) {
      toast.error('Please choose a JPG, PNG, WebP or GIF picture');
      return;
    }

    // Validate file size (5MB max)
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be less than 5MB');
      return;
    }

    // A damaged file, or something else renamed to look like a picture
    const picture = await createImageBitmap(file).catch(() => null);
    if (!picture) {
      toast.error('That picture could not be opened. Please choose another one.');
      return;
    }
    picture.close();

    // Show preview
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => setPreviewUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  // Upload selected file
  const handleUpload = () => {
    if (!selectedFile) return;

    setIsUploading(true);
    uploadMutation.mutate(selectedFile);
  };

  // Remove profile image
  const handleRemove = () => {
    deleteMutation.mutate();
  };

  // Get initials for fallback
  const getInitials = (name?: string | null) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  };

  return (
    <div className="flex flex-col items-center space-y-3">
      <div className="relative">
        <Avatar className={`${sizeMap[size]} border-2`}>
          <AvatarImage
            src={previewUrl || profileImage || undefined}
            alt={userName || 'User profile'}
          />
          <AvatarFallback>{getInitials(userName)}</AvatarFallback>
        </Avatar>

        {editable && (
          <div className="absolute -right-2 -bottom-2 flex gap-1">
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="h-8 w-8 rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              aria-label="Choose a profile photo"
            >
              <Camera className="h-4 w-4" />
            </Button>
            {profileImage && (
              <Button
                type="button"
                variant="destructive"
                size="icon"
                className="h-8 w-8 rounded-full"
                onClick={() => setShowDeleteDialog(true)}
                disabled={isUploading}
                aria-label="Remove profile photo"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Hidden file input */}
      <input
        aria-label="Upload profile image"
        title="Choose a profile image to upload"
        placeholder="Choose a profile image"
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept={PROFILE_IMAGE_TYPES.join(',')}
        onChange={handleFileChange}
      />

      {/* Preview and upload controls */}
      {previewUrl && (
        <div className="flex w-full gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="flex-1"
            onClick={clearSelection}
            disabled={isUploading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            className="flex-1"
            onClick={handleUpload}
            disabled={isUploading}
          >
            <Upload className="mr-1 h-4 w-4" />
            {isUploading ? 'Uploading...' : 'Save'}
          </Button>
        </div>
      )}

      {/* Delete confirmation dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove profile picture?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove your profile picture. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowDeleteDialog(false)}
              disabled={deleteMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleRemove}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? 'Removing...' : 'Remove'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
