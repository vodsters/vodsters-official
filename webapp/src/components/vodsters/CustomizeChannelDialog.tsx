import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { updateMyChannelProfile, type ChannelProfile } from "@/lib/channel-profile.functions";

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-foreground/40";

export function CustomizeChannelDialog({
  open,
  onOpenChange,
  profile,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: ChannelProfile | null;
  onSaved?: (next: ChannelProfile) => void;
}) {
  const saveProfile = useServerFn(updateMyChannelProfile);
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [description, setDescription] = useState("");
  const [links, setLinks] = useState<string[]>(["", ""]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !profile) return;
    setName(profile.displayName);
    setHandle(profile.handle);
    setDescription(profile.description ?? "");
    setLinks([profile.links[0] ?? "", profile.links[1] ?? ""]);
    setError(null);
  }, [open, profile]);

  const handleSave = async () => {
    setError(null);
    if (!name.trim()) {
      setError("Please enter a channel name.");
      return;
    }
    setSaving(true);
    try {
      const next = await saveProfile({
        data: {
          displayName: name.trim(),
          handle: handle.trim(),
          description: description.trim(),
          links: links.map((l) => l.trim()),
        },
      });
      toast.success("Channel updated");
      queryClient.setQueryData(["my-channel-profile"], next);
      void queryClient.invalidateQueries();
      onSaved?.(next);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your changes.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl border-border bg-background text-foreground">
        <DialogHeader>
          <DialogTitle className="font-display text-lg font-semibold">
            Customize channel
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="cc-name" className="text-xs font-medium text-muted-foreground">
              Name
            </label>
            <input
              id="cc-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              className={inputClass}
              placeholder="Your channel name"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="cc-handle" className="text-xs font-medium text-muted-foreground">
              Handle
            </label>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">@</span>
              <input
                id="cc-handle"
                value={handle}
                onChange={(e) => setHandle(e.target.value.replace(/^@+/, "").toLowerCase())}
                maxLength={30}
                className={inputClass}
                placeholder="yourhandle"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              3–30 lowercase letters, numbers, dots or underscores. Must be unique.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="cc-description"
              className="text-xs font-medium text-muted-foreground"
            >
              Description
            </label>
            <textarea
              id="cc-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={1000}
              rows={5}
              className={`${inputClass} resize-none`}
              placeholder="Tell viewers about your channel"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Links</span>
            {links.map((value, index) => (
              <input
                key={index}
                value={value}
                onChange={(e) =>
                  setLinks((prev) => prev.map((v, i) => (i === index ? e.target.value : v)))
                }
                maxLength={300}
                className={inputClass}
                placeholder={`https://example.com (link ${index + 1})`}
                aria-label={`Link ${index + 1}`}
              />
            ))}
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <div className="flex justify-end">
            <Button
              onClick={() => void handleSave()}
              disabled={saving}
              className="rounded-full bg-foreground px-6 text-background hover:bg-foreground/90"
            >
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
