import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, Loader2, Upload } from "lucide-react";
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
import { cancelUpload, createUploadUrl, getVideoStatus } from "@/lib/stream.functions";
import { createPodcast } from "@/lib/podcasts.functions";
import { buildOgImage, ogPathFor } from "@/lib/og-image";
import { getUserAvatar, getUserName, useAuth } from "@/hooks/useAuth";

import { PODCAST_CATEGORIES, categoryLabel } from "@/lib/categories";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import {
  MIN_DURATION_SECONDS,
  isOwnerEmail,
  readVideoDuration,
} from "@/lib/upload-rules";
import {
  clearUploadSession,
  fileFingerprint,
  isPermanentUploadFailure,
  loadUploadSession,
  peekUploadSession,
  pickChunkSize,
  saveUploadSession,
  type StoredUploadSession,
} from "@/lib/upload-session";
import { SpeedTracker, formatMegabytes, formatTimeLeft } from "@/lib/upload-progress";
import { getMyVerification, type MyVerificationState } from "@/lib/verification.functions";
import { VerificationGate } from "@/components/vodsters/VerificationGate";
import { UploadConfirmationGate } from "@/components/vodsters/UploadConfirmationGate";
import { KYC_ENABLED } from "@/lib/kyc-config";


/** Turns a tus/upload failure into wording an uploader can act on. */
function describeUploadError(error: unknown): TranslationKey {
  const raw = error instanceof Error ? error.message : String(error);
  if (/40[13]|expired|Location/i.test(raw)) return "upload.errLinkExpired";
  if (/413|too large|Upload-Length/i.test(raw)) return "upload.errTooLarge";
  if (/network|failed to fetch|Load failed|0\b/i.test(raw)) return "upload.errConnection";
  return "upload.errGeneric";
}

export function UploadDialog({
  open,
  onOpenChange,
  onUploaded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUploaded?: () => void;
}) {
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const getUploadUrl = useServerFn(createUploadUrl);
  const savePodcast = useServerFn(createPodcast);
  const cancelStreamUpload = useServerFn(cancelUpload);

  const [step, setStep] = useState<"select" | "details">("select");
  const [dragging, setDragging] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(PODCAST_CATEGORIES[0]!);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [videoUid, setVideoUid] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [retrying, setRetrying] = useState(false);
  // Set when the video behind this upload no longer exists on Cloudflare, so
  // Post must not be offered against a dead video id.
  const [postBlocked, setPostBlocked] = useState(false);
  // Byte counters and the smoothed "time left" estimate shown while sending.
  const [bytesSent, setBytesSent] = useState(0);
  const [bytesTotal, setBytesTotal] = useState(0);
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const speedRef = useRef(new SpeedTracker());
  // An unfinished session left over from a previous visit (e.g. a closed tab).
  const [recovery, setRecovery] = useState<StoredUploadSession | null>(null);

  // Identity-verification gate: null = still checking, false = gate shown,
  // true = the user may upload (approved or exempt).
  const [verifAllowed, setVerifAllowed] = useState<boolean | null>(null);
  const [verifState, setVerifState] = useState<MyVerificationState | null>(null);
  const [verificationCheckFailed, setVerificationCheckFailed] = useState(false);
  const fetchVerification = useServerFn(getMyVerification);

  useEffect(() => {
    if (!open || !user) {
      setVerifAllowed(null);
      setVerifState(null);
      setVerificationCheckFailed(false);
      return;
    }
    let cancelled = false;
    setVerifAllowed(null);
    setVerificationCheckFailed(false);
    fetchVerification()
      .then((s) => {
        if (cancelled) return;
        setVerifState(s);
        setVerifAllowed(s.canUpload);
      })
      .catch(() => {
        // Fail closed: a failed status check must never unlock the upload UI.
        if (!cancelled) {
          setVerifAllowed(false);
          setVerificationCheckFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, user, fetchVerification]);


  const fileInput = useRef<HTMLInputElement>(null);
  const thumbInput = useRef<HTMLInputElement>(null);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const uploadRef = useRef<{ abort: (shouldTerminate?: boolean) => Promise<void> } | null>(null);
  const cancelledRef = useRef(false);
  // Cloudflare video id reserved for this upload, known as soon as the direct
  // upload URL is created (before the bytes finish sending).
  const pendingUidRef = useRef<string | null>(null);
  // True only once THIS dialog session has actually begun sending a file. Closing
  // the dialog without starting anything must never touch a saved session.
  const attemptStartedRef = useRef(false);
  const postedRef = useRef(false);
  // The chosen file is kept so "Try again" can resume the same upload session.
  const fileRef = useRef<File | null>(null);
  const permanentFailureRef = useRef(false);
  const [resumed, setResumed] = useState(false);
  // Cloudflare encoding progress, polled after the bytes finish sending.
  const [processPct, setProcessPct] = useState<number | null>(null);
  const [processReady, setProcessReady] = useState(false);
  const [processState, setProcessState] = useState<string | null>(null);
  const fetchVideoStatus = useServerFn(getVideoStatus);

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

  // Aborts the in-flight browser upload and asks Cloudflare Stream to delete the
  // incomplete video so an abandoned upload never consumes storage.
  const abortAndCleanup = () => {
    const upload = uploadRef.current;
    uploadRef.current = null;
    // Mark the attempt cancelled even when the transfer object does not exist
    // yet: the start sequence checks this flag after every await, so a cancel
    // during those first seconds can no longer keep running in the background.
    if (!postedRef.current) cancelledRef.current = true;
    if (upload) {
      void upload.abort(true).catch(() => {
        /* already stopped */
      });
    }

    // The id may not be in memory yet (cancelled while the slot was being
    // created); the saved session knows it in that case.
    // The saved session is only a fallback for an upload started here whose id is
    // not in memory yet. Without an attempt, a leftover session belongs to the
    // recovery notice and must survive an ordinary dialog close.
    const uid =
      pendingUidRef.current ?? (attemptStartedRef.current ? peekUploadSession()?.uid : null) ?? null;
    pendingUidRef.current = null;
    if (uid && !postedRef.current) {
      // Only forget the saved session once the delete is confirmed; if it fails
      // the session survives so the recovery notice can still discard it.
      void cancelStreamUpload({ data: { uid } })
        .then(() => {
          clearUploadSession();
        })
        .catch(() => {
          /* best effort cleanup — session kept for the recovery notice */
        });
    }
  };

  const reset = () => {
    abortAndCleanup();
    setStep("select");
    setTitle("");
    setDescription("");
    setCategory(PODCAST_CATEGORIES[0]!);
    setProgress(0);
    setUploadError(null);
    setRetrying(false);
    // The cancelled flag is intentionally NOT cleared here: a start sequence may
    // still be waiting on a network call and must see that it was cancelled.
    // startUpload clears it when a new attempt begins.
    setVideoUid(null);
    setThumbFile(null);
    setPosting(false);
    postedRef.current = false;
    attemptStartedRef.current = false;
    fileRef.current = null;
    permanentFailureRef.current = false;
    setResumed(false);
    setPostBlocked(false);
    setSending(false);
    setBytesSent(0);
    setBytesTotal(0);
    setEtaSeconds(null);
    setRecovery(null);
    speedRef.current.reset();
  };


  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) reset();
  };

  // Runs the moment a file is chosen — validates duration locally BEFORE any
  // server call or upload begins. Short/unreadable videos never leave the browser.
  // The owner account is exempt; the server re-checks this against the session.
  const handleFileSelect = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      toast.error(t("upload.chooseVideo"));
      return;
    }

    if (isOwnerEmail(user?.email)) {
      void startUpload(file);
      return;
    }

    setChecking(true);
    const duration = await readVideoDuration(file);
    setChecking(false);

    if (duration === null || duration < MIN_DURATION_SECONDS) {
      setUploadError(t("upload.minDuration"));
      toast.error(t("upload.minDuration"));
      if (fileInput.current) fileInput.current.value = "";
      return;
    }

    void startUpload(file);
  };

  const startUpload = async (file: File, options?: { keepTitle?: boolean }) => {
    fileRef.current = file;
    if (!options?.keepTitle) setTitle(file.name.replace(/\.[^.]+$/, ""));
    setStep("details");
    setProgress(0);
    setUploadError(null);
    setRetrying(false);
    setVideoUid(null);
    setProcessPct(null);
    setProcessReady(false);
    setProcessState(null);
    cancelledRef.current = false;
    attemptStartedRef.current = true;
    permanentFailureRef.current = false;
    setBytesSent(0);
    setBytesTotal(file.size);
    setEtaSeconds(null);
    speedRef.current.reset();
    setSending(true);

    try {
      // Reuse the session saved for this exact file, so a retry (or a reopened
      // page) continues the SAME Cloudflare upload instead of creating another
      // "pending upload" copy.
      const stored = loadUploadSession(file);
      let uploadUrl: string;
      let uid: string;
      if (stored) {
        uploadUrl = stored.uploadUrl;
        uid = stored.uid;
        setResumed(true);
      } else {
        // A saved session for a DIFFERENT file can never be continued: delete
        // its half-uploaded video instead of orphaning it on Cloudflare.
        const orphan = peekUploadSession();
        if (orphan) {
          clearUploadSession();
          toast.info(t("upload.freshStart"));
          void cancelStreamUpload({ data: { uid: orphan.uid } }).catch(() => {
            /* best effort cleanup */
          });
        }
        const created = await getUploadUrl({
          data: { fileName: file.name, fileSize: file.size },
        });
        uploadUrl = created.uploadUrl;
        uid = created.uid;
        setResumed(false);
        saveUploadSession({
          fingerprint: fileFingerprint(file),
          uid,
          uploadUrl,
          fileName: file.name,
        });
      }
      setRecovery(null);

      pendingUidRef.current = uid;

      // Cancelled while the upload slot was being created: delete the entry that
      // was just made instead of starting a transfer nobody is watching.
      if (cancelledRef.current) {
        pendingUidRef.current = null;
        setSending(false);
        void cancelStreamUpload({ data: { uid } })
          .then(() => {
            clearUploadSession();
          })
          .catch(() => {
            /* best effort cleanup */
          });
        return;
      }

      // Resumable (tus) upload: the file is sent in chunks straight to
      // Cloudflare Stream, so a dropped mobile connection, a locked screen or a
      // very large file no longer fails the whole upload.
      const { Upload: TusUpload } = await import("tus-js-client");

      // Cancelled while the transfer library was loading: same treatment.
      if (cancelledRef.current) {
        pendingUidRef.current = null;
        setSending(false);
        void cancelStreamUpload({ data: { uid } })
          .then(() => {
            clearUploadSession();
          })
          .catch(() => {
            /* best effort cleanup */
          });
        return;
      }

      await new Promise<void>((resolve, reject) => {
        const upload = new TusUpload(file, {
          uploadUrl,
          chunkSize: pickChunkSize(),
          retryDelays: [0, 3000, 6000, 12000, 24000],
          metadata: { name: file.name, filetype: file.type },
          onShouldRetry: (error) => {
            // A dead or expired session can never accept more bytes — stop
            // instead of hammering it and later starting a duplicate upload.
            if (isPermanentUploadFailure(error)) {
              permanentFailureRef.current = true;
              return false;
            }
            setRetrying(true);
            return true;
          },
          onProgress: (sent, total) => {
            setRetrying(false);
            setProgress(Math.min(99, Math.round((sent / total) * 100)));
            setBytesSent(sent);
            setBytesTotal(total);
            setEtaSeconds(speedRef.current.sample(sent, total));
          },

          onSuccess: () => resolve(),
          onError: (error) => reject(error),
        });
        uploadRef.current = upload;
        upload.start();
      });

      uploadRef.current = null;
      setRetrying(false);
      setSending(false);
      setProgress(100);
      setBytesSent(file.size);
      setEtaSeconds(null);
      setVideoUid(uid);
      clearUploadSession();
    } catch (error) {
      if (cancelledRef.current) {
        setSending(false);
        return;
      }
      setRetrying(false);
      setSending(false);
      setEtaSeconds(null);
      uploadRef.current = null;


      const permanent = permanentFailureRef.current || isPermanentUploadFailure(error);
      if (permanent) {
        // Session is unusable: drop it and delete the half-uploaded video so it
        // cannot linger on Cloudflare as a stuck "pending upload".
        const uid = pendingUidRef.current;
        pendingUidRef.current = null;
        fileRef.current = null;
        clearUploadSession();
        if (uid) {
          void cancelStreamUpload({ data: { uid } }).catch(() => {
            /* best effort cleanup */
          });
        }
        const message = t("upload.errSendAgain");
        setUploadError(message);
        toast.error(message);
        return;
      }

      const message = t(describeUploadError(error));
      setUploadError(message);
      toast.error(message);
    }
  };

  /** Continues the saved session for the same file — never creates a new one. */
  const handleResume = () => {
    const file = fileRef.current;
    if (!file) return;
    void startUpload(file, { keepTitle: true });
  };

  const handlePost = async () => {
    if (!videoUid || !title.trim() || !processReady || postBlocked) return;
    setPosting(true);
    try {
      let thumbnailPath: string | null = null;
      let ogImagePath: string | null = null;
      if (thumbFile && user) {
        const ext = thumbFile.name.split(".").pop() ?? "jpg";
        const path = `${user.id}/${videoUid}.${ext}`;
        const { error } = await supabase.storage
          .from("thumbnails")
          .upload(path, thumbFile, { upsert: true, contentType: thumbFile.type });
        if (error) {
          toast.error(t("upload.thumbFailed"));
        } else {
          thumbnailPath = path;
          // 1200x630 copy used only for social link previews.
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
          cloudflareUid: videoUid,
          title: title.trim(),
          description: description.trim() || null,
          category,
          visibility: "Public",
          thumbnailPath,
          ogImagePath,
          channelName: getUserName(user),
          channelAvatar: getUserAvatar(user),
        },
      });

      postedRef.current = true;
      toast.success(t("upload.posted"));
      onUploaded?.();
      handleOpenChange(false);
    } catch (error) {
      const raw = error instanceof Error ? error.message : "";
      // The video is gone on Cloudflare (deleted or expired): posting this id can
      // never succeed, so stop offering it and say so in plain words.
      if (/not found|404/i.test(raw)) {
        setPostBlocked(true);
        setUploadError(t("upload.gone"));
        toast.error(t("upload.gone"));
        return;
      }
      toast.error(raw || t("upload.saveFailed"));
    } finally {
      setPosting(false);
    }
  };

  const uploadDone = progress === 100 && Boolean(videoUid);

  // Poll Cloudflare for real encoding progress once the upload finishes, so the
  // uploader can see how far processing has got instead of a blank wait.
  useEffect(() => {
    if (!uploadDone || !videoUid || processReady) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    const poll = async () => {
      try {
        const status = await fetchVideoStatus({ data: { uid: videoUid } });
        if (cancelled) return;
        setProcessState(status.state ?? null);
        if (typeof status.pctComplete === "number") setProcessPct(status.pctComplete);
        if (status.ready) {
          setProcessPct(100);
          setProcessReady(true);
          return;
        }
      } catch {
        /* transient — keep polling */
      }
      if (!cancelled) timer = setTimeout(poll, 3000);
    };

    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [uploadDone, videoUid, processReady, fetchVideoStatus]);

  // Closing the tab mid-upload loses the transfer (the browser cannot re-read
  // the file later), so confirm before leaving. Browsers show their own wording.
  useEffect(() => {
    if (!sending) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = t("upload.leaveWarning");
      return t("upload.leaveWarning");
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sending, t]);

  // On opening the picker, surface an upload left unfinished by a previous visit.
  useEffect(() => {
    if (!open || step !== "select") return;
    setRecovery(peekUploadSession());
  }, [open, step]);

  /** Throws away the unfinished upload and deletes it from Cloudflare. */
  const handleDiscardRecovery = () => {
    const session = recovery;
    setRecovery(null);
    clearUploadSession();
    if (session) {
      void cancelStreamUpload({ data: { uid: session.uid } }).catch(() => {
        /* best effort cleanup */
      });
    }
    toast.success(t("upload.discarded"));
  };



  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100vw-1rem)] overflow-y-auto border-border bg-popover p-0 text-popover-foreground sm:max-w-3xl">
        <DialogHeader className="border-b border-border px-4 py-3 sm:px-6 sm:py-4">
          <DialogTitle className="font-display text-lg sm:text-xl">
            {step === "select" ? t("upload.title") : t("common.details")}
          </DialogTitle>
        </DialogHeader>

        {user && (KYC_ENABLED ? verifAllowed !== true : verifAllowed === false) ? (
          verifAllowed === null ? (
            <div className="flex min-h-[280px] items-center justify-center sm:min-h-[380px]">
              <Loader2 className="size-8 animate-spin text-muted-foreground" />
            </div>
          ) : verificationCheckFailed ? (
            <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 px-6 text-center sm:min-h-[380px]">
              <p className="font-display text-lg text-foreground">{t("verify.errorTitle")}</p>
              <p className="max-w-md text-sm text-muted-foreground">{t("verify.errorBody")}</p>
              <Button
                variant="secondary"
                className="mt-2 rounded-full"
                onClick={() => {
                  setVerificationCheckFailed(false);
                  setVerifAllowed(null);
                  void fetchVerification()
                    .then((s) => {
                      setVerifState(s);
                      setVerifAllowed(s.canUpload);
                    })
                    .catch(() => {
                      setVerifAllowed(false);
                      setVerificationCheckFailed(true);
                    });
                }}
              >
                {t("verify.retry")}
              </Button>
            </div>
          ) : !KYC_ENABLED ? (
            <UploadConfirmationGate
              banned={verifAllowed === false}
              onConfirmed={() =>
                setVerifState((s) => (s ? { ...s, confirmed: true } : s))
              }
            />
          ) : verifState ? (
            <VerificationGate
              initial={verifState}
              onApproved={() => setVerifAllowed(true)}
            />
          ) : null
        ) : (
          step === "select" ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleFileSelect(e.dataTransfer.files?.[0]);
            }}
            className={`flex min-h-[280px] flex-col items-center justify-center gap-4 px-4 py-6 transition-colors sm:min-h-[380px] sm:gap-6 sm:px-6 sm:py-10 ${
              dragging ? "bg-accent/40" : ""
            }`}
          >
            {recovery && (
              <div className="w-full max-w-md rounded-lg border border-border bg-surface px-4 py-3 text-left">
                <p className="text-sm font-semibold text-foreground">
                  {t("upload.recoveryTitle")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                  {t("upload.recoveryBody", { file: recovery.fileName ?? "" })}
                </p>
                <Button
                  variant="ghost"
                  className="mt-2 h-8 rounded-full px-3 text-xs"
                  onClick={handleDiscardRecovery}
                >
                  {t("upload.discardUnfinished")}
                </Button>
              </div>
            )}
            <span className="grid size-24 place-items-center rounded-full bg-secondary text-secondary-foreground sm:size-32">
              <Upload className="size-10 sm:size-12" />
            </span>

            <p className="text-sm text-muted-foreground sm:text-base">
              {t("upload.dragDrop")}
            </p>
            {checking ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> {t("upload.checkingLength")}
              </p>
            ) : (
              <Button
                variant="secondary"
                className="rounded-full bg-foreground px-5 py-2 text-sm text-background hover:bg-foreground/90 sm:px-6 sm:py-2.5 sm:text-base"
                onClick={() => fileInput.current?.click()}
              >
                {t("upload.selectFiles")}
              </Button>
            )}
            {uploadError && (
              <p className="max-w-full px-2 text-center text-xs font-medium text-red-400 sm:max-w-md sm:px-0 sm:text-sm">
                {uploadError}
              </p>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                void handleFileSelect(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
        ) : (
          <>
            <div className="grid gap-3 px-4 py-3 sm:gap-6 sm:px-6 sm:py-6 md:grid-cols-[1.4fr_1fr]">
              <div className="flex flex-col gap-3 sm:gap-5">
                <label className="block rounded-lg border border-border bg-surface px-3 py-2 sm:px-4 sm:py-3">
                  <span className="text-xs text-muted-foreground">{t("common.title")}</span>
                  <textarea
                    rows={2}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="mt-1 h-16 w-full resize-none bg-transparent text-sm text-foreground outline-none sm:h-28"
                  />
                </label>
                <label className="block rounded-lg border border-border bg-surface px-3 py-2 sm:px-4 sm:py-3">
                  <span className="text-xs text-muted-foreground">{t("common.description")}</span>
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t("upload.descriptionPlaceholder")}
                    className="mt-1 h-28 w-full resize-none bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/60 sm:h-48"
                  />
                </label>
              </div>

              <div className="flex flex-col gap-3 sm:gap-6">
                <div>
                  <h3 className="mb-1 font-display text-sm font-semibold sm:mb-2 sm:text-base">
                    {t("common.category")}
                  </h3>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger className="h-9 rounded-lg border-border bg-surface sm:h-12">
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
                  <h3 className="mb-1 font-display text-sm font-semibold sm:mb-2 sm:text-base">
                    {t("common.thumbnail")}
                  </h3>
                  <button
                    type="button"
                    onClick={() => thumbInput.current?.click()}
                    className="relative flex h-28 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border border-dashed border-border text-muted-foreground transition-colors hover:bg-accent/40 sm:h-40"
                  >
                    {thumbPreview ? (
                      <>
                        <img
                          src={thumbPreview}
                          alt={t("upload.thumbPreview")}
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                        <span className="absolute inset-x-0 bottom-0 truncate bg-background/80 px-2 py-1 text-xs text-foreground">
                          {thumbFile?.name}
                        </span>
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

            <div className="flex flex-col items-start justify-between gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:py-4">
              <div className="min-w-0 w-full sm:flex-1">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  {uploadError ? (
                    <span className="text-destructive">{uploadError}</span>
                  ) : uploadDone ? (
                    processReady ? (
                      <>
                        <Upload className="size-4" />
                        {t("upload.readyToPost")}
                      </>
                    ) : (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                    {processState === "queued"
                      ? t("upload.queued")
                      : t("upload.processingPct", { pct: Math.round(processPct ?? 0) })}

                      </>
                    )
                  ) : retrying ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      {t("upload.retryingFrom", { pct: progress })}
                    </>
                  ) : (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span className="min-w-0">
                        {resumed ? t("upload.continuing") : t("upload.uploading")} {progress}%
                        {bytesTotal > 0 && (
                          <>
                            {" · "}
                            {t("upload.ofTotal", {
                              done: formatMegabytes(bytesSent),
                              total: formatMegabytes(bytesTotal),
                            })}
                          </>
                        )}
                        {" · "}
                        {etaSeconds === null
                          ? t("upload.calculating")
                          : t("upload.timeLeft", { time: formatTimeLeft(etaSeconds, lang) })}
                      </span>
                    </>
                  )}

                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary sm:max-w-xs">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{
                      width: `${uploadDone ? (processReady ? 100 : Math.round(processPct ?? 0)) : progress}%`,

                    }}
                  />
                </div>
                {sending && (
                  <p className="mt-2 text-xs text-muted-foreground">{t("upload.keepTabOpen")}</p>
                )}

              </div>
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <Button
                  variant="ghost"
                  disabled={posting}
                  className="w-full flex-1 rounded-full px-5 sm:w-auto"
                  onClick={() => handleOpenChange(false)}
                >
                  {t("common.cancel")}
                </Button>
                {uploadError && fileRef.current && !uploadDone && (
                  <Button
                    variant="secondary"
                    className="w-full flex-1 rounded-full px-5 sm:w-auto"
                    onClick={handleResume}
                  >
                    {t("common.tryAgain")}
                  </Button>
                )}
                {!postBlocked && (
                  <Button
                    // Posting before processing finishes would read a provisional
                    // video length, so wait for Cloudflare to report "ready".
                    disabled={!uploadDone || !processReady || !title.trim() || posting}
                    title={uploadDone && !processReady ? t("upload.waitProcessing") : undefined}
                    className="w-full flex-1 rounded-full bg-foreground px-6 text-background hover:bg-foreground/90 sm:w-auto"
                    onClick={() => void handlePost()}
                  >
                    {posting ? t("upload.posting") : t("upload.post")}
                  </Button>
                )}
              </div>
            </div>
          </>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
