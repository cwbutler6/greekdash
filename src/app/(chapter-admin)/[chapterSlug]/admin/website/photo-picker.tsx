"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { chapterImageSrc } from "@/lib/chapter-images";
import { cn } from "@/lib/utils";

export interface GalleryPhoto {
  id: string;
  url: string;
  caption: string | null;
}

interface PhotoGridProps {
  photos: GalleryPhoto[];
  chapterSlug: string;
  selected: string[];
  onToggle: (id: string) => void;
}

const nameOf = (photo: GalleryPhoto, index: number) => photo.caption || `Photo ${index + 1}`;

/** The chapter's gallery as buttons that switch each photo on or off */
export function PhotoGrid({ photos, chapterSlug, selected, onToggle }: PhotoGridProps) {
  const galleryLink = (
    <Link
      href={`/${chapterSlug}/admin/gallery`}
      target="_blank"
      className="font-medium text-primary underline underline-offset-4"
    >
      {photos.length ? "Upload more in Gallery" : "Upload photos in Gallery"}
    </Link>
  );
  return (
    <div className="space-y-4">
      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((photo, index) => {
            const isSelected = selected.includes(photo.id);
            return (
              <li key={photo.id}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={nameOf(photo, index)}
                  onClick={() => onToggle(photo.id)}
                  className={cn(
                    "relative block aspect-square w-full overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                    isSelected && "ring-4 ring-primary"
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={chapterImageSrc(photo.url)} alt="" loading="lazy" className="size-full object-cover" />
                  {isSelected && (
                    <span className="absolute top-1 right-1 bg-primary p-1 text-primary-foreground">
                      <Check className="size-4" aria-hidden="true" />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-sm text-muted-foreground">
        {galleryLink}. It opens in a new tab, and new photos show up here when you come back.
      </p>
    </div>
  );
}

interface PhotoFieldProps {
  photos: GalleryPhoto[];
  chapterSlug: string;
  photoId: string | null;
  onChange: (id: string | null) => void;
  title: string;
}

/** One picture, picked from the gallery in a dialog */
export function PhotoField({ photos, chapterSlug, photoId, onChange, title }: PhotoFieldProps) {
  const photo = photos.find(({ id }) => id === photoId);
  return (
    <div className="flex items-center gap-3">
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={chapterImageSrc(photo.url)} alt="" className="size-14 shrink-0 object-cover" />
      )}
      <Dialog>
        <DialogTrigger asChild>
          <Button type="button" variant="outline" size="sm">
            {photo ? "Change photo" : "Add photo"}
            <span className="sr-only"> ({title})</span>
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>Pick one photo from your chapter&apos;s gallery.</DialogDescription>
          </DialogHeader>
          <PhotoGrid
            photos={photos}
            chapterSlug={chapterSlug}
            selected={photo ? [photo.id] : []}
            onToggle={(id) => onChange(id === photoId ? null : id)}
          />
        </DialogContent>
      </Dialog>
      {photo && (
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
          Remove photo<span className="sr-only"> ({title})</span>
        </Button>
      )}
    </div>
  );
}
