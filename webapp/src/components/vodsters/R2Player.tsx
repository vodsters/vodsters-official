import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  Settings,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import type Hls from "hls.js";
import { useI18n } from "@/lib/i18n";

type SavedVolume = { volume: number; muted: boolean };
const VOLUME_KEY = "vodsters:player-volume";
function readSaved(): SavedVolume | null {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (typeof v?.volume !== "number" || typeof v?.muted !== "boolean") return null;
    return { volume: Math.min(1, Math.max(0, v.volume)), muted: v.muted };
  } catch {
    return null;
  }
}
function writeSaved(v: SavedVolume) {
  try {
    if (Number.isNaN(v.volume)) return;
    localStorage.setItem(VOLUME_KEY, JSON.stringify(v));
  } catch {
    /* ignore */
  }
}

function fmt(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
type Level = { index: number; height: number };

export function R2Player({
  src,
  title,
  poster,
  unmuteLabel,
  onPlay,
}: {
  /** HLS master URL, or a temporary MP4 URL while HLS processing is pending. */
  src: string;
  title: string;
  poster?: string | null;
  unmuteLabel: string;
  onPlay: () => void;
}) {
  const { t } = useI18n();
  const manifest = src;
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const onPlayRef = useRef(onPlay);
  onPlayRef.current = onPlay;
  const forcedMuteRef = useRef(false);

  const [needsUnmute, setNeedsUnmute] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [levels, setLevels] = useState<Level[]>([]);
  const [level, setLevel] = useState(-1);
  const [autoHeight, setAutoHeight] = useState<number | null>(null);
  const [fs, setFs] = useState(false);
  const [showUi, setShowUi] = useState(true);
  const [menu, setMenu] = useState<null | "main" | "speed" | "quality">(null);
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Setup source + autoplay
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    const saved = readSaved();
    if (saved) {
      video.volume = saved.volume;
      video.muted = saved.muted;
    }
    setVolume(video.volume);
    setMuted(video.muted);

    const start = async () => {
      try {
        await video.play();
      } catch (error) {
        console.info("[player] autoplay attempt was rejected", error);
        if (cancelled || saved?.muted) return;
        forcedMuteRef.current = true;
        video.muted = true;
        setNeedsUnmute(true);
        try {
          await video.play();
        } catch (mutedError) {
          console.info("[player] muted autoplay attempt was rejected; user interaction is needed", mutedError);
        }
      }
    };

    const isDirectFile = /\.(mp4|m4v|mov|webm|mkv)$/i.test(new URL(manifest).pathname);
    console.info("[player] initializing source", {
      manifest,
      format: isDirectFile ? "direct-file" : "hls",
      nativeHls: Boolean(video.canPlayType("application/vnd.apple.mpegurl")),
    });
    const native = video.canPlayType("application/vnd.apple.mpegurl");
    if (isDirectFile) {
      video.src = manifest;
      void start();
    } else import("hls.js")
      .then(({ default: HlsCtor }) => {
        if (cancelled) return;
        if (HlsCtor.isSupported()) {
          const hls = new HlsCtor({ capLevelToPlayerSize: false });
          hlsRef.current = hls;
          hls.on(HlsCtor.Events.MANIFEST_PARSED, () => {
            const lv = hls.levels
              .map((l, index) => ({ index, height: l.height }))
              .filter((l) => l.height > 0)
              .sort((a, b) => b.height - a.height);
            const seen = new Set<number>();
            setLevels(lv.filter((l) => (seen.has(l.height) ? false : (seen.add(l.height), true))));
            console.info("[player] HLS manifest parsed", {
              manifest,
              levels: hls.levels.map((item) => ({ height: item.height, bitrate: item.bitrate })),
            });
            void start();
          });
          hls.on(HlsCtor.Events.ERROR, (_e, d) => {
            console.error("[player] HLS error", {
              type: d.type,
              details: d.details,
              fatal: d.fatal,
              responseCode: d.response?.code,
              reason: d.reason,
            });
            if (d.fatal && !cancelled) {
              hls.destroy();
              setFallback(true);
            }
          });
          hls.on(HlsCtor.Events.MANIFEST_LOADING, (_e, d) => {
            console.info("[player] requesting HLS manifest", { url: d.url });
          });
          hls.on(HlsCtor.Events.MANIFEST_LOADED, (_e, d) => {
            console.info("[player] HLS manifest response received", {
              url: d.url,
              levelCount: d.levels?.length ?? 0,
            });
          });
          hls.on(HlsCtor.Events.LEVEL_SWITCHED, (_e, d) => {
            setAutoHeight(hls.levels[d.level]?.height ?? null);
          });
          hls.loadSource(manifest);
          hls.attachMedia(video);
        } else {
          video.src = manifest;
          void start();
        }
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("[player] failed to load hls.js", error);
        if (native) video.src = manifest;
        else setFallback(true);
        void start();
      });

    return () => {
      cancelled = true;
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [manifest]);

  // Fullscreen state
  useEffect(() => {
    const onFs = () => setFs(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const poke = useCallback(() => {
    setShowUi(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShowUi(false), 3000);
  }, []);
  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);
  const uiVisible = showUi || !playing || menu !== null || dragging;

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  };
  const seekTo = (s: number) => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration)) return;
    v.currentTime = Math.max(0, Math.min(v.duration, s));
    setTime(v.currentTime);
  };
  const setVol = (val: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = Math.max(0, Math.min(1, val));
    v.muted = v.volume === 0;
  };
  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.muted && v.volume === 0) v.volume = 0.5;
    v.muted = !v.muted;
  };
  const unmute = () => {
    const v = videoRef.current;
    forcedMuteRef.current = false;
    setNeedsUnmute(false);
    if (v) {
      v.muted = false;
      void v.play().catch(() => {});
    }
  };
  const toggleFs = () => {
    const wrap = wrapRef.current;
    const v = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (wrap?.requestFullscreen) {
      void wrap.requestFullscreen().catch(() => v?.webkitEnterFullscreen?.());
    } else {
      v?.webkitEnterFullscreen?.();
    }
  };
  const pickLevel = (idx: number) => {
    const hls = hlsRef.current;
    if (hls) hls.currentLevel = idx;
    setLevel(idx);
    setMenu(null);
  };
  const pickRate = (r: number) => {
    if (videoRef.current) videoRef.current.playbackRate = r;
    setRate(r);
    setMenu(null);
  };

  // Keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const v = videoRef.current;
      if (!v) return;
      const k = e.key;
      if (k === " " || k === "k" || k === "K") {
        if (k === " " && el?.tagName === "BUTTON" && !wrapRef.current?.contains(el)) return;
        e.preventDefault();
        togglePlay();
      } else if (k === "ArrowRight") {
        e.preventDefault();
        seekTo(v.currentTime + 5);
      } else if (k === "ArrowLeft") {
        e.preventDefault();
        seekTo(v.currentTime - 5);
      } else if (k === "ArrowUp") {
        e.preventDefault();
        v.muted = false;
        setVol(v.volume + 0.1);
      } else if (k === "ArrowDown") {
        e.preventDefault();
        setVol(v.volume - 0.1);
      } else if (k === "f" || k === "F") {
        e.preventDefault();
        toggleFs();
      } else if (k === "m" || k === "M") {
        e.preventDefault();
        toggleMute();
      } else return;
      poke();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poke]);

  // Progress bar drag
  const barRef = useRef<HTMLDivElement>(null);
  const posToTime = (clientX: number) => {
    const r = barRef.current?.getBoundingClientRect();
    if (!r || !duration) return { x: 0, t: 0 };
    const x = Math.max(0, Math.min(r.width, clientX - r.left));
    return { x, t: (x / r.width) * duration };
  };
  const onBarDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDragging(true);
    seekTo(posToTime(e.clientX).t);
  };
  const onBarMove = (e: React.PointerEvent) => {
    const p = posToTime(e.clientX);
    setHover(p);
    if (dragging) seekTo(p.t);
  };
  const onBarUp = () => setDragging(false);

  const pct = duration ? (time / duration) * 100 : 0;
  const bufPct = duration ? (buffered / duration) * 100 : 0;
  const VolIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const qualityLabel =
    level === -1 ? `${t("player.auto")}${autoHeight ? ` (${autoHeight}p)` : ""}` : `${levels.find((l) => l.index === level)?.height ?? ""}p`;
  const rateLabel = rate === 1 ? t("player.normal") : `${rate}x`;
  const iconBtn =
    "grid size-10 shrink-0 place-items-center rounded-full text-[color:var(--player-fg)] transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

  if (fallback) {
    return (
      <div className="relative grid aspect-video place-items-center overflow-hidden bg-[color:var(--player-bg)] text-sm text-[color:var(--player-fg)]">
        {poster && <img src={poster} alt="" className="absolute inset-0 size-full object-cover opacity-30" />}
        <p className="relative rounded bg-black/70 px-4 py-2">{t("watch.notLoaded")}</p>
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      className={`player-root group/player relative select-none overflow-hidden bg-[color:var(--player-bg)] ${uiVisible ? "" : "cursor-none"}`}
      onPointerMove={(e) => {
        if (e.pointerType === "mouse") poke();
      }}
      onMouseLeave={() => playing && setShowUi(false)}
    >
      <video
        ref={videoRef}
        title={title}
        poster={poster ?? undefined}
        playsInline
        preload="auto"
        className={`w-full bg-[color:var(--player-bg)] ${fs ? "h-full" : "aspect-video"}`}
        onPlay={() => {
          setPlaying(true);
          onPlayRef.current();
          poke();
        }}
        onPause={() => setPlaying(false)}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onCanPlay={() => setWaiting(false)}
        onError={(event) => {
          const error = event.currentTarget.error;
          console.error("[player] video element error", {
            code: error?.code,
            message: error?.message,
            currentSrc: event.currentTarget.currentSrc,
            networkState: event.currentTarget.networkState,
            readyState: event.currentTarget.readyState,
          });
        }}
        onTimeUpdate={(e) => !dragging && setTime(e.currentTarget.currentTime)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onProgress={(e) => {
          const b = e.currentTarget.buffered;
          if (b.length) setBuffered(b.end(b.length - 1));
        }}
        onVolumeChange={(e) => {
          const v = e.currentTarget;
          setVolume(v.volume);
          setMuted(v.muted);
          if (forcedMuteRef.current) {
            if (v.muted) return;
            forcedMuteRef.current = false;
            setNeedsUnmute(false);
          }
          writeSaved({ volume: v.volume, muted: v.muted });
        }}
      />

      {/* Click / tap layer */}
      <button
        type="button"
        aria-label={playing ? t("player.pause") : t("player.play")}
        className="absolute inset-0 h-full w-full cursor-[inherit] focus:outline-none"
        onPointerUp={(e) => {
          if (menu) {
            setMenu(null);
            return;
          }
          if (e.pointerType !== "mouse" && !uiVisible) {
            poke();
            return;
          }
          togglePlay();
          if (e.pointerType !== "mouse") poke();
        }}
      />

      {waiting && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <Loader2 className="size-12 animate-spin text-[color:var(--player-fg)] opacity-90" />
        </div>
      )}

      {needsUnmute && (
        <button
          type="button"
          onClick={unmute}
          className="absolute top-3 left-3 z-20 flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-lg"
        >
          <VolumeX className="size-4" />
          {unmuteLabel}
        </button>
      )}

      {/* Controls */}
      <div
        className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[color:var(--player-scrim)] to-transparent px-2 pt-10 pb-1 transition-opacity duration-300 sm:px-3 ${
          uiVisible ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        {/* Progress */}
        <div
          ref={barRef}
          role="slider"
          aria-label={t("player.seek")}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(time)}
          tabIndex={-1}
          className="group/bar relative flex h-4 cursor-pointer touch-none items-center"
          onPointerDown={onBarDown}
          onPointerMove={onBarMove}
          onPointerUp={onBarUp}
          onPointerCancel={onBarUp}
          onPointerLeave={() => setHover(null)}
        >
          <div className="relative h-[3px] w-full bg-[color:var(--player-track)] transition-[height] group-hover/bar:h-[5px]">
            <div className="absolute inset-y-0 left-0 bg-[color:var(--player-buffer)]" style={{ width: `${bufPct}%` }} />
            <div className="absolute inset-y-0 left-0 bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <div
            className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary transition-transform ${
              dragging ? "scale-100" : "scale-0 group-hover/bar:scale-100"
            } max-sm:scale-100`}
            style={{ left: `${pct}%` }}
          />
          {hover && duration > 0 && (
            <div
              className="pointer-events-none absolute bottom-5 -translate-x-1/2 rounded bg-[color:var(--player-menu)] px-1.5 py-0.5 text-xs text-[color:var(--player-fg)] max-sm:hidden"
              style={{ left: hover.x }}
            >
              {fmt(hover.t)}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-1">
          <div className="flex min-w-0 items-center">
            <button type="button" className={iconBtn} onClick={togglePlay} aria-label={playing ? t("player.pause") : t("player.play")}>
              {playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
            </button>
            <div className="group/vol flex items-center">
              <button type="button" className={iconBtn} onClick={toggleMute} aria-label={t("player.mute")}>
                <VolIcon className="size-5" />
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={muted ? 0 : volume}
                aria-label={t("player.volume")}
                onChange={(e) => {
                  const v = videoRef.current;
                  if (v) v.muted = false;
                  setVol(Number(e.target.value));
                }}
                className="player-range w-0 opacity-0 transition-all duration-200 group-hover/vol:mr-2 group-hover/vol:w-20 group-hover/vol:opacity-100 focus:mr-2 focus:w-20 focus:opacity-100 max-sm:hidden"
              />
            </div>
            <span className="ml-1 truncate text-xs tabular-nums text-[color:var(--player-fg)] sm:text-sm">
              {fmt(time)} / {fmt(duration)}
            </span>
          </div>

          <div className="relative flex shrink-0 items-center">
            <button
              type="button"
              className={iconBtn}
              aria-label={t("player.settings")}
              aria-expanded={menu !== null}
              onClick={() => setMenu(menu ? null : "main")}
            >
              <Settings className={`size-5 transition-transform ${menu ? "rotate-45" : ""}`} />
            </button>
            <button type="button" className={iconBtn} onClick={toggleFs} aria-label={t("player.fullscreen")}>
              {fs ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
            </button>

            {menu && (
              <div className="absolute right-0 bottom-12 z-30 max-h-[min(16rem,70vh)] w-56 overflow-y-auto rounded-lg bg-[color:var(--player-menu)] py-2 text-sm text-[color:var(--player-fg)] shadow-xl">
                {menu === "main" && (
                  <>
                    <MenuRow label={t("player.speed")} value={rateLabel} onClick={() => setMenu("speed")} />
                    <MenuRow label={t("player.quality")} value={qualityLabel} onClick={() => setMenu("quality")} />
                  </>
                )}
                {menu !== "main" && (
                  <button
                    type="button"
                    onClick={() => setMenu("main")}
                    className="mb-1 flex w-full items-center gap-2 border-b border-[color:var(--player-track)] px-3 py-2 text-left font-medium"
                  >
                    <ChevronLeft className="size-4" />
                    {menu === "speed" ? t("player.speed") : t("player.quality")}
                  </button>
                )}
                {menu === "speed" &&
                  SPEEDS.map((s) => (
                    <Choice key={s} active={rate === s} onClick={() => pickRate(s)}>
                      {s === 1 ? t("player.normal") : `${s}x`}
                    </Choice>
                  ))}
                {menu === "quality" && (
                  <>
                    {levels.map((l) => (
                      <Choice key={l.index} active={level === l.index} onClick={() => pickLevel(l.index)}>
                        {l.height}p
                      </Choice>
                    ))}
                    <Choice active={level === -1} onClick={() => pickLevel(-1)}>
                      {t("player.auto")}
                      {autoHeight ? ` (${autoHeight}p)` : ""}
                    </Choice>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MenuRow({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-[color:var(--player-hover)]">
      <span className="font-medium">{label}</span>
      <span className="flex items-center gap-1 opacity-80">
        {value}
        <ChevronRight className="size-4" />
      </span>
    </button>
  );
}

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[color:var(--player-hover)]">
      <span className="grid size-4 place-items-center">{active && <Check className="size-4" />}</span>
      {children}
    </button>
  );
}
