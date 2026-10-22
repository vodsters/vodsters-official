import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { updateMyPodcast } from "@/lib/podcasts.functions";
import { buildOgImage, ogPathFor } from "@/lib/og-image";
import { useAuth } from "@/hooks/useAuth";

import { PODCAST_CATEGORIES, categoryLabel } from "@/lib/categories";
import { useI18n } from "@/lib/i18n";

export type EditablePodcast = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  thumbnailUrl: string | null;
};

export function EditPodcastDialog({
  podcast,
  onOpenChange,
  onSaved,
}: {
  podcast: EditablePodcast | null;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const savePodcast = useServerFn(updateMyPodcast);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(PODCAST_CATEGORIES[0]!);
  const [existingThumbnailUrl, setExistingThumbnailUrl] = useState<string | null>(null);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const thumbInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!podcast) return;
    setTitle(podcast.title);
    setDescription(podcast.description ?? "");
    setCategory(podcast.category);
    setExistingThumbnailUrl(podcast.thumbnailUrl);
    setThumbFile(null);
  }, [podcast]);

  const [thumbPreview, setThumbPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!thumbFile) {
      setThumbPreview(null);
      return;
    }
    const url = URL.createObjectURL(thumbFile);
    setThumbPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [thumbFile]);

  const handleSave = async () => {
    if (!podcast || !title.trim()) return;
    setSaving(true);
    try {
      let thumbnailPath: string | null = null;
      let ogImagePath: string | null = null;
      if (thumbFile && user) {
        const ext = thumbFile.name.split(".").pop() ?? "jpg";
        const path = `${user.id}/${podcast.id}-${Date.now()}.${ext}`;
        const { error } = await supabase.storage
          .from("thumbnails")
          .upload(path, thumbFile, { upsert: true, contentType: thumbFile.type });
        if (error) {
          toast.error(t("upload.thumbFailedKeep"));
          console.log("eeeeeeee", error)
        }
        else {
          thumbnailPath = path;
          // Changing the cover after publishing must refresh the share-preview
          // copy as well, otherwise links keep the old image.
          const ogBlob = await buildOgImage(thumbFile);
          if (ogBlob) {
            const target = ogPathFor(path);
            const { error: ogError } = await supabase.storage
              .from("thumbnails")
              .upload(target, ogBlob, { upsert: true, contentType: "image/jpeg" });
            if (!ogError) ogImagePath = target;
          }
        }
      }

      await savePodcast({
        data: {
          id: podcast.id,
          title: title.trim(),
          description: description.trim() || null,
          category,
          thumbnailPath,
          ogImagePath,
        },
      });

      toast.success(t("upload.updated"));
      onSaved?.();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("upload.updateFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(podcast)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl border-border bg-popover p-0 text-popover-foreground">
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle className="font-display text-xl">{t("common.details")}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-6 px-6 py-6 md:grid-cols-[1.4fr_1fr]">
          <div className="flex flex-col gap-5">
            <label className="block rounded-lg border border-border bg-surface px-4 py-3">
              <span className="text-xs text-muted-foreground">{t("common.title")}</span>
              <textarea
                rows={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full resize-none bg-transparent text-sm text-foreground outline-none"
              />
            </label>
            <label className="block rounded-lg border border-border bg-surface px-4 py-3">
              <span className="text-xs text-muted-foreground">{t("common.description")}</span>
              <textarea
                rows={7}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t("upload.descriptionPlaceholder")}
                className="mt-1 w-full resize-none bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/60"
              />
            </label>
          </div>

          <div className="flex flex-col gap-6">
            <div>
              <h3 className="mb-2 font-display text-base font-semibold">{t("common.category")}</h3>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="h-12 rounded-lg border-border bg-surface">
                  <span>{categoryLabel(category, lang)}</span>
                </SelectTrigger>
                <SelectContent>
                  {PODCAST_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {categoryLabel(c, lang)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <h3 className="mb-2 font-display text-base font-semibold">{t("common.thumbnail")}</h3>
              <button
                type="button"
                onClick={() => thumbInput.current?.click()}
                className="relative flex h-40 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border border-dashed border-border text-muted-foreground transition-colors hover:bg-accent/40"
              >
                {thumbPreview || existingThumbnailUrl ? (
                  <>
                    <img
                      src={thumbPreview ?? existingThumbnailUrl!}
                      alt={t("upload.thumbPreview")}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    {thumbFile && (
                      <span className="absolute inset-x-0 bottom-0 truncate bg-background/80 px-2 py-1 text-xs text-foreground">
                        {thumbFile.name}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <ImageIcon className="size-8" />
                    <span className="text-sm">{t("common.uploadFile")}</span>
                  </>
                )}
              </button>
              <input
                ref={thumbInput}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setThumbFile(e.target.files?.[0] ?? null)}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-border px-6 py-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="rounded-full">
            {t("common.cancel")}
          </Button>
          <Button
            disabled={!title.trim() || saving}
            className="rounded-full bg-foreground px-6 text-background hover:bg-foreground/90"
            onClick={() => void handleSave()}
          >
            {saving ? t("common.saving") : t("common.save")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
