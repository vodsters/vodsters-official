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
import { createPodcast } from "@/lib/podcasts.functions";
import { buildOgImage, ogPathFor } from "@/lib/og-image";
import { getUserAvatar, getUserName, useAuth } from "@/hooks/useAuth";

import { PODCAST_CATEGORIES, categoryLabel } from "@/lib/categories";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import {
  MIN_DURATION_SECONDS,
  generateVideoThumbnail,
  isOwnerEmail,
  readVideoDuration,
} from "@/lib/upload-rules";
import {
  clearR2UploadSession,
  loadR2UploadSession,
  peekR2UploadSession,
  saveR2UploadSession,
  type StoredR2UploadSession,
} from "@/lib/r2-upload-session";
import { uploadR2MultipartFile } from "@/lib/r2-upload-client";
import {
  abortR2Upload,
  completeR2Upload,
  createR2UploadSession,
  deleteR2StoredObject,
  listR2UploadParts,
  signR2UploadParts,
} from "@/lib/r2-upload.functions";
import { SpeedTracker, formatMegabytes, formatTimeLeft } from "@/lib/upload-progress";
import { getMyVerification, type MyVerificationState } from "@/lib/verification.functions";
import { VerificationGate } from "@/components/vodsters/VerificationGate";
import { UploadConfirmationGate } from "@/components/vodsters/UploadConfirmationGate";
import { KYC_ENABLED } from "@/lib/kyc-config";



/** Turns an R2 upload failure into wording an uploader can act on. */
function describeUploadError(error: unknown): TranslationKey {
  const raw = error instanceof Error ? error.message : String(error);
  if (/40[13]|expired|signature/i.test(raw)) return "upload.errLinkExpired";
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
  const savePodcast = useServerFn(createPodcast);
  const createR2Session = useServerFn(createR2UploadSession);
  const signR2Parts = useServerFn(signR2UploadParts);
  const listR2Parts = useServerFn(listR2UploadParts);
  const completeR2 = useServerFn(completeR2Upload);
  const abortR2Session = useServerFn(abortR2Upload);
  const deleteR2Object = useServerFn(deleteR2StoredObject);

  const [step, setStep] = useState<"select" | "details">("select");
  const [dragging, setDragging] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(PODCAST_CATEGORIES[0]!);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [r2ObjectKey, setR2ObjectKey] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [durationSeconds, setDurationSeconds] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [retrying, setRetrying] = useState(false);
  // Byte counters and the smoothed "time left" estimate shown while sending.
  const [bytesSent, setBytesSent] = useState(0);
  const [bytesTotal, setBytesTotal] = useState(0);
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const speedRef = useRef(new SpeedTracker());
  // An unfinished session left over from a previous visit (e.g. a closed tab).
  const [recovery, setRecovery] = useState<StoredR2UploadSession | null>(null);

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
  const uploadRef = useRef<AbortController | null>(null);
  const cancelledRef = useRef(false);
  // The upload session allows the browser to resume individual multipart parts.
  const pendingR2SessionRef = useRef<StoredR2UploadSession | null>(null);
  const completedObjectRef = useRef<string | null>(null);
  // True only once THIS dialog session has actually begun sending a file. Closing
  // the dialog without starting anything must never touch a saved session.
  const attemptStartedRef = useRef(false);
  const postedRef = useRef(false);
  // The chosen file is kept so "Try again" can resume the same upload session.
  const fileRef = useRef<File | null>(null);
  const [resumed, setResumed] = useState(false);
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

  // Stop a multipart transfer or remove its completed original if the user
  // closes the dialog before saving the podcast row.
  const abortAndCleanup = () => {
    const upload = uploadRef.current;
    uploadRef.current = null;
    if (!postedRef.current) cancelledRef.current = true;
    upload?.abort();
    if (postedRef.current) return;

    const session = pendingR2SessionRef.current ?? (attemptStartedRef.current ? peekR2UploadSession() : null);
    const completedKey = completedObjectRef.current;
    pendingR2SessionRef.current = null;
    completedObjectRef.current = null;
    if (session) {
      void abortR2Session({ data: { token: session.sessionToken } })
        .then(() => clearR2UploadSession())
        .catch(() => { /* retain session so recovery remains possible */ });
    } else if (completedKey) {
      void deleteR2Object({ data: { objectKey: completedKey, bucket: "originals" } })
        .then(() => clearR2UploadSession())
        .catch(() => { /* best effort cleanup */ });
    }
  };

  const reset = () => {
    abortAndCleanup();
    setStep("select");
    setTitle("");
    setDurationSeconds(null);
    setDescription("");
    setCategory(PODCAST_CATEGORIES[0]!);
    setProgress(0);
    setUploadError(null);
    setRetrying(false);
    // The cancelled flag is intentionally NOT cleared here: a start sequence may
    // still be waiting on a network call and must see that it was cancelled.
    // startUpload clears it when a new attempt begins.
    setR2ObjectKey(null);
    setThumbFile(null);
    setPosting(false);
    postedRef.current = false;
    attemptStartedRef.current = false;
    fileRef.current = null;
    setResumed(false);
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

    setChecking(true);
    const duration = await readVideoDuration(file);
    setChecking(false);

    if (!isOwnerEmail(user?.email) && (duration === null || duration < MIN_DURATION_SECONDS)) {
      setUploadError(t("upload.minDuration"));
      toast.error(t("upload.minDuration"));
      if (fileInput.current) fileInput.current.value = "";
      return;
    }

    setDurationSeconds(duration);
    void startUpload(file);
  };

  const startUpload = async (file: File, options?: { keepTitle?: boolean }) => {
    let uploadStage = "starting";
    let isResuming = false;
    fileRef.current = file;
    if (!options?.keepTitle) setTitle(file.name.replace(/\.[^.]+$/, ""));
    setStep("details");
    setProgress(0);
    setUploadError(null);
    setRetrying(false);
    setR2ObjectKey(null);
    cancelledRef.current = false;
    attemptStartedRef.current = true;
    setBytesSent(0);
    setBytesTotal(file.size);
    setEtaSeconds(null);
    speedRef.current.reset();
    setSending(true);
    console.info("[r2-upload] selected file", { fileSizeBytes: file.size, contentType: file.type });

    try {
      const stored = loadR2UploadSession(file);
      isResuming = Boolean(stored);
      let session: StoredR2UploadSession;
      if (stored) {
        uploadStage = "resume saved multipart session";
        session = stored;
        setResumed(true);
      } else {
        const orphan = peekR2UploadSession();
        if (orphan) {
          clearR2UploadSession();
          toast.info(t("upload.freshStart"));
          void abortR2Session({ data: { token: orphan.sessionToken } }).catch(() => {});
        }
        uploadStage = "create multipart session";
        const created = await createR2Session({
          data: { fileName: file.name, contentType: file.type, fileSize: file.size },
        });
        console.info("[r2-upload] multipart session created", {
          objectKey: created.objectKey,
          partSizeBytes: created.partSizeBytes,
          partCount: created.partCount,
        });
        session = { ...created, fingerprint: "", fileName: file.name, createdAt: Date.now() };
        saveR2UploadSession(created, file);
        setResumed(false);
      }
      pendingR2SessionRef.current = session;
      setRecovery(null);

      if (cancelledRef.current) {
        setSending(false);
        void abortR2Session({ data: { token: session.sessionToken } }).catch(() => {});
        return;
      }

      const controller = new AbortController();
      uploadRef.current = controller;
      uploadStage = "multipart transfer";
      const result = await uploadR2MultipartFile(file, session, {
        listParts: async (token) => {
          uploadStage = "list multipart parts";
          return listR2Parts({ data: { token } });
        },
        signParts: async (token, partNumbers) => {
          uploadStage = "sign multipart parts";
          return signR2Parts({ data: { token, partNumbers } });
        },
        complete: async (token, parts) => {
          uploadStage = "complete multipart upload";
          return completeR2({ data: { token, parts } });
        },
      }, (sent, total) => {
        setRetrying(false);
        setProgress(Math.min(99, Math.round((sent / total) * 100)));
        setBytesSent(sent);
        setBytesTotal(total);
        setEtaSeconds(speedRef.current.sample(sent, total));
      }, controller.signal);

      uploadRef.current = null;
      console.info("[r2-upload] multipart upload completed", {
        objectKey: result.objectKey,
        sizeBytes: result.size,
      });
      pendingR2SessionRef.current = null;
      completedObjectRef.current = result.objectKey;
      setRetrying(false);
      setSending(false);
      setProgress(100);
      setBytesSent(file.size);
      setEtaSeconds(null);
      setR2ObjectKey(result.objectKey);
      clearR2UploadSession();
} catch (error) {
  console.error("[r2-upload] FAILED", {
    stage: uploadStage,
    fileName: file.name,
    fileSizeBytes: file.size,
    contentType: file.type,
    isResuming,
    timestamp: new Date().toISOString(),
    error,
  });

  if (error instanceof Error) {
    console.error("[r2-upload] Error stack:", error.stack);
    console.error("[r2-upload] Error cause:", error.cause);
  }

  if (cancelledRef.current) {
    setSending(false);
    return;
  }

  setRetrying(false);
  setSending(false);
  setEtaSeconds(null);
  uploadRef.current = null;

  const message = t(describeUploadError(error));
  setUploadError(message);
  toast.error(message);
}}

  /** Continues the saved session for the same file — never creates a new one. */
  const handleResume = () => {
    const file = fileRef.current;
    if (!file) return;
    void startUpload(file, { keepTitle: true });
  };

  const handlePost = async () => {
    if (!r2ObjectKey || !title.trim()) return;
    setPosting(true);
    try {
      let thumbnailPath: string | null = null;
      let ogImagePath: string | null = null;
      let coverFile = thumbFile;
      if (!coverFile && fileRef.current) {
        const frame = await generateVideoThumbnail(fileRef.current);
        if (frame) coverFile = new File([frame], "video-frame.jpg", { type: "image/jpeg" });
        else console.warn("[thumbnail] Could not capture a frame from the uploaded video");
      }
      if (coverFile) {
        if (!user) throw new Error(t("upload.thumbFailed"));
        const ext = coverFile.name.split(".").pop() ?? "jpg";
        const uploadId = r2ObjectKey.split("/").at(-2) ?? crypto.randomUUID();
        const path = `${user.id}/${uploadId}.${ext}`;
        const { error } = await supabase.storage
          .from("thumbnails")
          .upload(path, coverFile, { upsert: true, contentType: coverFile.type });
        if (error) {
          // A selected cover is required; an automatic frame can fall back to
          // the processor's thumbnail generation if browser storage rejects it.
          console.error("[thumbnail-upload] Supabase Storage rejected the selected image", {
            errorName: error.name,
            errorMessage: error.message,
            fileSizeBytes: coverFile.size,
            contentType: coverFile.type || "unknown",
          });
          if (thumbFile) throw new Error(`${t("upload.thumbFailed")} ${error.message}`);
          console.warn("[thumbnail] Automatic frame upload failed; processor will generate a cover", error.message);
        } else {
          thumbnailPath = path;
          // 1200x630 copy used only for social link previews.
          const ogBlob = await buildOgImage(coverFile);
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
          r2OriginalKey: r2ObjectKey,
          sourceSizeBytes: fileRef.current?.size ?? 0,
          durationSeconds,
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
      completedObjectRef.current = null;
      toast.success(t("upload.posted"));
      onUploaded?.();
      handleOpenChange(false);
    } catch (error) {
      const raw = error instanceof Error ? error.message : "";
      toast.error(raw || t("upload.saveFailed"));
    } finally {
      setPosting(false);
    }
  };

  const uploadDone = progress === 100 && Boolean(r2ObjectKey);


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
    setRecovery(peekR2UploadSession());
  }, [open, step]);

  /** Throws away the unfinished R2 multipart upload. */
  const handleDiscardRecovery = () => {
    const session = recovery;
    setRecovery(null);
    clearR2UploadSession();
    if (session) {
      void abortR2Session({ data: { token: session.sessionToken } }).catch(() => {});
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
                    <>
                      <Upload className="size-4" />
                      {t("upload.readyToPost")}
                    </>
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
                      width: `${progress}%`,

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
                <Button
                    // Submit this source video to the FFmpeg processing queue.
                    disabled={!uploadDone || !title.trim() || posting}
                    className="w-full flex-1 rounded-full bg-foreground px-6 text-background hover:bg-foreground/90 sm:w-auto"
                    onClick={() => void handlePost()}
                  >
                    {posting ? t("upload.posting") : t("upload.post")}
                </Button>
              </div>
            </div>
          </>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
