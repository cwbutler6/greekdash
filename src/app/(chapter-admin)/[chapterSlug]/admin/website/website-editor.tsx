"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LocalTime } from "@/components/ui/local-time";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/api-client";
import type { SiteContent } from "@/lib/chapter-site/content";
import type { SitePageKey } from "@/lib/chapter-site/paths";
import { hasText, pageSlug } from "@/lib/chapter-site/text";
import { PhotoField, PhotoGrid, type GalleryPhoto } from "./photo-picker";

type Status = "draft" | "live" | "changed";

interface WebsiteEditorProps {
  chapterSlug: string;
  chapterName: string;
  initial: { content: SiteContent; version: number; status: Status };
  events: { id: string; title: string; location: string; startDate: Date }[];
}

const STATUS_TEXT: Record<Status, string> = {
  draft: "Not published. Only your chapter's admins can see it.",
  live: "Published. Anyone can see it.",
  changed: "Published, but your latest changes are not public yet.",
};

const link = "font-medium text-primary underline underline-offset-4";

/** Swaps an item with the one before (-1) or after it (1) */
function move<T>(items: T[], index: number, by: -1 | 1): T[] {
  const moved = [...items];
  [moved[index], moved[index + by]] = [moved[index + by], moved[index]];
  return moved;
}

const replaceAt = <T,>(items: T[], index: number, change: Partial<T>) =>
  items.map((item, i) => (i === index ? { ...item, ...change } : item));

const removeAt = <T,>(items: T[], index: number) => items.filter((_, i) => i !== index);

function Field({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Move and remove buttons for one row of a list */
function RowButtons({ name, index, count, onMove, onRemove }: {
  name: string;
  index: number;
  count: number;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex shrink-0">
      <Button type="button" variant="ghost" size="icon" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => onMove(-1)}>
        <ArrowUp />
      </Button>
      <Button type="button" variant="ghost" size="icon" aria-label={`Move ${name} down`} disabled={index === count - 1} onClick={() => onMove(1)}>
        <ArrowDown />
      </Button>
      <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${name}`} onClick={onRemove}>
        <Trash2 />
      </Button>
    </div>
  );
}

export function WebsiteEditor({ chapterSlug, chapterName, initial, events }: WebsiteEditorProps) {
  const [content, setContent] = useState(initial.content);
  const [version, setVersion] = useState(initial.version);
  const [status, setStatus] = useState(initial.status);
  const [isDirty, setIsDirty] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);

  // What is on the screen now, for a save that finishes after more typing
  const latest = useRef(content);
  useEffect(() => {
    latest.current = content;
  }, [content]);

  const address = `/${chapterSlug}`;
  const api = `/api/chapters/${chapterSlug}/website`;

  const update = (change: Partial<SiteContent>) => {
    setContent((current) => ({ ...current, ...change }));
    setIsDirty(true);
  };
  const updateContact = (change: Partial<SiteContent["contact"]>) =>
    update({ contact: { ...content.contact, ...change } });

  const loadPhotos = useCallback(async () => {
    try {
      const response = await fetch(`/api/chapters/${chapterSlug}/gallery?pageSize=1000`);
      if (!response.ok) throw new Error(`Request failed (${response.status})`);
      const data: { images: GalleryPhoto[] } = await response.json();
      // Photos uploaded before 2027 were saved without their address, so they can't be shown
      setPhotos(data.images.filter(({ url }) => url !== "/gallery/"));
    } catch (error) {
      console.error("Could not load the gallery:", error);
    }
  }, [chapterSlug]);

  // Photos are uploaded in another tab, so look again when the officer comes back
  useEffect(() => {
    loadPhotos();
    window.addEventListener("focus", loadPhotos);
    return () => window.removeEventListener("focus", loadPhotos);
  }, [loadPhotos]);

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  const save = async (publish: boolean): Promise<boolean> => {
    setIsBusy(true);
    try {
      const saved = await apiRequest<{ content: SiteContent; version: number }>(api, {
        method: "PUT",
        body: { content, version, publish },
      });
      setVersion(saved.version);
      // Anything changed while this was saving stays, and still needs saving
      if (latest.current === content) {
        setContent(saved.content);
        setIsDirty(false);
      }
      setStatus((current) => (publish ? "live" : current === "draft" ? "draft" : "changed"));
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the website");
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  const saveDraft = async () => {
    if (await save(false)) toast.success("Draft saved");
  };

  const publish = async () => {
    if (await save(true)) toast.success("Website published");
  };

  const preview = async () => {
    // Opened before saving: a browser blocks a new tab that comes later than the click
    const tab = window.open("", "_blank");
    if (isDirty && !(await save(false))) {
      tab?.close();
      return;
    }
    const url = `${address}/website-preview`;
    if (tab) tab.location.href = url;
    else window.location.href = url;
  };

  const takeDown = async () => {
    setIsBusy(true);
    try {
      await apiRequest(api, { method: "DELETE" });
      setStatus("draft");
      toast.success("Website taken down");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not take the website down");
    } finally {
      setIsBusy(false);
    }
  };

  /** The switch that puts a page on the site or leaves it off */
  const showSwitch = (page: SitePageKey, label: string) => (
    <div className="flex items-center gap-3">
      <Switch
        id={`show-${page}`}
        checked={content.show[page]}
        onCheckedChange={(checked) => update({ show: { ...content.show, [page]: checked } })}
      />
      <Label htmlFor={`show-${page}`}>{label}</Label>
    </div>
  );

  const willShow = [
    content.show.about && hasText(content.about) && "your About text",
    content.show.officers && content.officers.length > 0 &&
      `${content.officers.length} ${content.officers.length === 1 ? "officer's name" : "officers' names"}`,
    content.show.events && "the time and place of your public events",
    content.show.photos && content.photoIds.length > 0 &&
      `${content.photoIds.length} ${content.photoIds.length === 1 ? "photo" : "photos"}`,
    content.pages.length > 0 && `${content.pages.length} extra ${content.pages.length === 1 ? "page" : "pages"}`,
  ].filter(Boolean) as string[];
  const nothingToPublish = status === "live" && !isDirty;

  return (
    <div className="space-y-6">
      <div className="sticky top-16 z-10 flex flex-col gap-3 border bg-card p-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 text-sm">
          <p className="font-semibold" role="status">
            {isDirty ? "You have changes that are not saved." : STATUS_TEXT[status]}
          </p>
          {status !== "draft" && (
            <Link href={address} target="_blank" className={link}>
              Open website
            </Link>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={saveDraft} disabled={isBusy || !isDirty}>
            Save draft
          </Button>
          <Button variant="outline" onClick={preview} disabled={isBusy}>
            Preview
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button disabled={isBusy || nothingToPublish}>{status === "draft" ? "Publish" : "Publish changes"}</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{status === "draft" ? "Publish your website?" : "Publish your changes?"}</AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="space-y-3">
                    <p>
                      Anyone will be able to see it, and search engines can list it. It shows your chapter&apos;s name
                      {willShow.length > 0 ? `, ${willShow.join(", ")}` : ""}.
                    </p>
                    <p>
                      Before you publish, make sure the people you named or pictured agreed to it. Some national
                      organizations have rules for chapter websites and for using their name, letters and symbols, so
                      check yours.
                    </p>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={publish}>Publish</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <Tabs defaultValue="home">
        <TabsList className="w-full">
          <TabsTrigger value="home">Home</TabsTrigger>
          <TabsTrigger value="about">About</TabsTrigger>
          <TabsTrigger value="officers">Officers</TabsTrigger>
          <TabsTrigger value="events">Events</TabsTrigger>
          <TabsTrigger value="photos">Photos</TabsTrigger>
          <TabsTrigger value="contact">Contact</TabsTrigger>
          <TabsTrigger value="pages">More pages</TabsTrigger>
        </TabsList>

        <Card>
          <CardContent>
            <TabsContent value="home" className="space-y-6">
              <p className="text-sm">
                The home page opens with your chapter&apos;s name, <strong>{chapterName}</strong>, in your chapter&apos;s
                colors. Change the name, logo and colors in{" "}
                <Link href={`${address}/admin/settings`} className={link}>
                  Chapter Settings
                </Link>
                .
              </p>
              <Field id="headline" label="Headline" hint="One line under your chapter's name.">
                <Input id="headline" maxLength={120} value={content.headline} onChange={(e) => update({ headline: e.target.value })} />
              </Field>
              <Field id="intro" label="Introduction" hint="Two or three sentences for someone who has never heard of your chapter.">
                <Textarea id="intro" rows={4} maxLength={600} value={content.intro} onChange={(e) => update({ intro: e.target.value })} />
              </Field>
              <div className="space-y-2">
                <p className="text-sm font-medium">Main photo</p>
                <PhotoField
                  title="Main photo"
                  photos={photos}
                  chapterSlug={chapterSlug}
                  photoId={content.coverPhotoId}
                  onChange={(coverPhotoId) => update({ coverPhotoId })}
                />
              </div>
            </TabsContent>

            <TabsContent value="about" className="space-y-6">
              {showSwitch("about", "Show the About page")}
              <div className="space-y-2">
                <p className="text-sm font-medium">About your chapter</p>
                <RichTextEditor
                  content={content.about}
                  onChange={(about) => update({ about })}
                  placeholder="When your chapter started, what it does, and who it serves"
                  maxLength={5000}
                />
              </div>
            </TabsContent>

            <TabsContent value="officers" className="space-y-6">
              {showSwitch("officers", "Show the Officers page")}
              <p className="text-sm">
                Only the people you add here are shown. Your member list stays private. Ask each person first.
              </p>
              <ul className="space-y-4">
                {content.officers.map((officer, index) => {
                  const name = officer.name || `officer ${index + 1}`;
                  const change = (values: Partial<typeof officer>) =>
                    update({ officers: replaceAt(content.officers, index, values) });
                  return (
                    <li key={index} className="space-y-3 border p-4">
                      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                        <Field id={`officer-name-${index}`} label="Name">
                          <Input id={`officer-name-${index}`} maxLength={80} value={officer.name} onChange={(e) => change({ name: e.target.value })} />
                        </Field>
                        <Field id={`officer-role-${index}`} label="Position">
                          <Input id={`officer-role-${index}`} maxLength={80} value={officer.role} onChange={(e) => change({ role: e.target.value })} />
                        </Field>
                        <RowButtons
                          name={name}
                          index={index}
                          count={content.officers.length}
                          onMove={(by) => update({ officers: move(content.officers, index, by) })}
                          onRemove={() => update({ officers: removeAt(content.officers, index) })}
                        />
                      </div>
                      <PhotoField
                        title={`Photo of ${name}`}
                        photos={photos}
                        chapterSlug={chapterSlug}
                        photoId={officer.photoId}
                        onChange={(photoId) => change({ photoId })}
                      />
                    </li>
                  );
                })}
              </ul>
              <Button
                type="button"
                variant="outline"
                disabled={content.officers.length >= 40}
                onClick={() => update({ officers: [...content.officers, { name: "", role: "", photoId: null }] })}
              >
                <Plus /> Add an officer
              </Button>
            </TabsContent>

            <TabsContent value="events" className="space-y-6">
              {showSwitch("events", "Show the Events page")}
              <p className="text-sm">
                The page lists upcoming events marked as public, with their time, place and description. It updates by
                itself, without publishing again. To hide one, switch off &ldquo;Public Event&rdquo; on the event in{" "}
                <Link href={`${address}/admin/events`} className={link}>
                  Events
                </Link>
                .
              </p>
              {events.length > 0 ? (
                <ul className="divide-y border">
                  {events.map((event) => (
                    <li key={event.id} className="p-4">
                      <p className="font-semibold break-words">{event.title}</p>
                      <p className="text-sm text-muted-foreground break-words">
                        <LocalTime date={event.startDate} />
                        {event.location && `, ${event.location}`}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">You have no upcoming public events right now.</p>
              )}
            </TabsContent>

            <TabsContent value="photos" className="space-y-6">
              {showSwitch("photos", "Show the Photos page")}
              <p className="text-sm">Pick the photos to show. {content.photoIds.length} of up to 60 picked.</p>
              <PhotoGrid
                photos={photos}
                chapterSlug={chapterSlug}
                selected={content.photoIds}
                onToggle={(id) => {
                  const isPicked = content.photoIds.includes(id);
                  if (!isPicked && content.photoIds.length >= 60) {
                    toast.error("You can show up to 60 photos");
                    return;
                  }
                  update({ photoIds: isPicked ? content.photoIds.filter((p) => p !== id) : [...content.photoIds, id] });
                }}
              />
            </TabsContent>

            <TabsContent value="contact" className="space-y-6">
              {showSwitch("contact", "Show the Contact page")}
              <div className="flex items-start gap-3">
                <Switch id="contact-form" checked={content.contact.form} onCheckedChange={(form) => updateContact({ form })} />
                <div className="space-y-1">
                  <Label htmlFor="contact-form">Let visitors send a message</Label>
                  <p className="text-sm text-muted-foreground">
                    Messages are emailed to your chapter&apos;s admins. Your email addresses are not shown.
                  </p>
                </div>
              </div>
              <Field id="contact-intro" label="Text">
                <Textarea id="contact-intro" rows={3} maxLength={600} value={content.contact.intro} onChange={(e) => updateContact({ intro: e.target.value })} />
              </Field>
              <Field id="contact-location" label="Meeting place or mailing address" hint="Leave this empty to keep it private.">
                <Textarea id="contact-location" rows={2} maxLength={200} value={content.contact.location} onChange={(e) => updateContact({ location: e.target.value })} />
              </Field>
              <fieldset className="space-y-3">
                <legend className="text-sm font-medium">Links, such as your Instagram or Facebook page</legend>
                {content.contact.links.map((item, index) => {
                  const change = (values: Partial<typeof item>) =>
                    updateContact({ links: replaceAt(content.contact.links, index, values) });
                  return (
                    <div key={index} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
                      <Field id={`link-label-${index}`} label="Name">
                        <Input id={`link-label-${index}`} maxLength={40} value={item.label} onChange={(e) => change({ label: e.target.value })} />
                      </Field>
                      <Field id={`link-url-${index}`} label="Web address">
                        <Input id={`link-url-${index}`} inputMode="url" maxLength={300} value={item.url} onChange={(e) => change({ url: e.target.value })} />
                      </Field>
                      <RowButtons
                        name={item.label || `link ${index + 1}`}
                        index={index}
                        count={content.contact.links.length}
                        onMove={(by) => updateContact({ links: move(content.contact.links, index, by) })}
                        onRemove={() => updateContact({ links: removeAt(content.contact.links, index) })}
                      />
                    </div>
                  );
                })}
                <Button
                  type="button"
                  variant="outline"
                  disabled={content.contact.links.length >= 8}
                  onClick={() => updateContact({ links: [...content.contact.links, { label: "", url: "" }] })}
                >
                  <Plus /> Add a link
                </Button>
              </fieldset>
            </TabsContent>

            <TabsContent value="pages" className="space-y-6">
              <p className="text-sm">Add pages of your own, such as Scholarships, Programs or History. Each one gets a link in the menu.</p>
              <ul className="space-y-6">
                {content.pages.map((page, index) => {
                  const change = (values: Partial<typeof page>) =>
                    update({ pages: replaceAt(content.pages, index, values) });
                  return (
                    <li key={index} className="space-y-3 border p-4">
                      <div className="flex items-end gap-3">
                        <div className="min-w-0 flex-1">
                          <Field id={`page-title-${index}`} label="Page title">
                            <Input
                              id={`page-title-${index}`}
                              maxLength={60}
                              value={page.title}
                              onChange={(e) => change({ title: e.target.value, slug: pageSlug(e.target.value) })}
                            />
                          </Field>
                        </div>
                        <RowButtons
                          name={page.title || `page ${index + 1}`}
                          index={index}
                          count={content.pages.length}
                          onMove={(by) => update({ pages: move(content.pages, index, by) })}
                          onRemove={() => update({ pages: removeAt(content.pages, index) })}
                        />
                      </div>
                      <RichTextEditor
                        content={page.body}
                        onChange={(body) => change({ body })}
                        placeholder="What this page says"
                        maxLength={5000}
                      />
                    </li>
                  );
                })}
              </ul>
              <Button
                type="button"
                variant="outline"
                disabled={content.pages.length >= 10}
                onClick={() => update({ pages: [...content.pages, { title: "", slug: "", body: "" }] })}
              >
                <Plus /> Add a page
              </Button>
            </TabsContent>
          </CardContent>
        </Card>
      </Tabs>

      {status !== "draft" && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" disabled={isBusy}>
              Take the website down
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Take the website down?</AlertDialogTitle>
              <AlertDialogDescription>
                Visitors will stop seeing it right away. Your pages stay here, so you can publish again later.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={takeDown}>Take it down</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
