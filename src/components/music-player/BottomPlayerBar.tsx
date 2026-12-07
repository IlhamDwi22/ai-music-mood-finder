"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  ExternalLink,
  Maximize2,
  Minimize2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import { usePlayer } from "./PlayerContext";

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo?: (seconds: number, allowSeekAhead: boolean) => void;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      width?: number | string;
      height?: number | string;
      videoId: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    PLAYING?: number;
    PAUSED?: number;
    ENDED?: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytScriptPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeAPI(): Promise<YTNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Window tidak tersedia"));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytScriptPromise) {
    return ytScriptPromise;
  }

  ytScriptPromise = new Promise<YTNamespace>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );

    const previousCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previousCallback?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error("YouTube IFrame API gagal diinisialisasi"));
      }
    };

    if (!existingScript) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => {
        ytScriptPromise = null;
        reject(new Error("Gagal memuat skrip YouTube IFrame API"));
      };
      document.body.appendChild(script);
    }
  });

  return ytScriptPromise;
}

export function BottomPlayerBar() {
  const {
    currentTrack,
    queue,
    activeVideoId,
    isPlaying,
    hasPreviousTrack,
    hasNextTrack,
    playNext,
    playPrevious,
    togglePlayPause,
    setIsPlaying,
    closePlayer,
  } = usePlayer();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const isPlayerReadyRef = useRef(false);

  const trackKey = `${currentTrack?.id ?? ""}::${activeVideoId ?? ""}`;
  const [lastTrackKey, setLastTrackKey] = useState(trackKey);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  const fallbackTitleId = useId();
  const expandedHeadingId = useId();

  const isPlayingRef = useRef(isPlaying);
  const hasNextTrackRef = useRef(hasNextTrack);
  const playNextRef = useRef(playNext);
  const setIsPlayingRef = useRef(setIsPlaying);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
    hasNextTrackRef.current = hasNextTrack;
    playNextRef.current = playNext;
    setIsPlayingRef.current = setIsPlaying;
  }, [isPlaying, hasNextTrack, playNext, setIsPlaying]);

  if (trackKey !== lastTrackKey) {
    setLastTrackKey(trackKey);
    setEmbedError(null);
    setIsExpanded(false);
  }

  const missingVideoError =
    currentTrack && !activeVideoId
      ? "ID video YouTube untuk lagu ini belum tersedia atau tidak valid."
      : null;
  const resolvedError = embedError ?? missingVideoError;

  const trackIndex = currentTrack
    ? queue.findIndex((item) => item.id === currentTrack.id)
    : -1;

  function handleReplay() {
    if (
      !playerRef.current ||
      !isPlayerReadyRef.current ||
      !containerRef.current?.isConnected ||
      resolvedError
    ) {
      return;
    }

    try {
      playerRef.current.seekTo?.(0, true);
      playerRef.current.playVideo();
      setIsPlaying(true);
    } catch {
      // Abaikan jika iframe belum siap untuk seek
    }
  }

  useEffect(() => {
    function destroyExistingPlayer() {
      isPlayerReadyRef.current = false;
      try {
        playerRef.current?.destroy();
      } catch {
        // Abaikan jika instance sudah tidak menempel di DOM
      }
      playerRef.current = null;
    }

    if (!currentTrack || !activeVideoId || embedError) {
      destroyExistingPlayer();
      return;
    }

    let isCancelled = false;

    loadYouTubeIframeAPI()
      .then((YT) => {
        if (
          isCancelled ||
          !containerRef.current ||
          !containerRef.current.isConnected
        ) {
          return;
        }

        destroyExistingPlayer();
        containerRef.current.innerHTML = "";
        const mountNode = document.createElement("div");
        containerRef.current.appendChild(mountNode);

        playerRef.current = new YT.Player(mountNode, {
          width: "100%",
          height: "100%",
          videoId: activeVideoId,
          playerVars: {
            autoplay: isPlayingRef.current ? 1 : 0,
            rel: 0,
            playsinline: 1,
          },
          events: {
            onReady: () => {
              if (
                isCancelled ||
                !containerRef.current?.isConnected ||
                !playerRef.current
              ) {
                return;
              }
              isPlayerReadyRef.current = true;
              if (isPlayingRef.current) {
                try {
                  playerRef.current.playVideo();
                } catch {
                  // Tangani aman jika browser memblokir autoplay
                }
              }
            },
            onStateChange: (event) => {
              if (isCancelled) return;
              const playingState = YT.PlayerState?.PLAYING ?? 1;
              const pausedState = YT.PlayerState?.PAUSED ?? 2;
              const endedState = YT.PlayerState?.ENDED ?? 0;

              if (event.data === playingState) {
                setIsPlayingRef.current(true);
              } else if (event.data === pausedState) {
                setIsPlayingRef.current(false);
              } else if (event.data === endedState) {
                setIsPlayingRef.current(false);
                if (hasNextTrackRef.current) {
                  playNextRef.current();
                }
              }
            },
            onError: (event) => {
              if (isCancelled) return;
              destroyExistingPlayer();
              setIsPlayingRef.current(false);
              if (event.data === 101 || event.data === 150) {
                setEmbedError(
                  "Pemilik video menonaktifkan pemutaran di situs lain (embed)."
                );
              } else if (event.data === 100) {
                setEmbedError(
                  "Video YouTube ini sudah dihapus atau bersifat privat."
                );
              } else {
                setEmbedError(
                  "Video tidak dapat diputar di pemutar bawaan saat ini."
                );
              }
            },
          },
        });
      })
      .catch(() => {
        if (!isCancelled) {
          destroyExistingPlayer();
          setIsPlayingRef.current(false);
          setEmbedError(
            "Pemutar YouTube gagal dimuat. Buka langsung di YouTube atau lewati lagu."
          );
        }
      });

    return () => {
      isCancelled = true;
      destroyExistingPlayer();
    };
  }, [currentTrack, activeVideoId, embedError]);

  useEffect(() => {
    if (
      !playerRef.current ||
      !isPlayerReadyRef.current ||
      !containerRef.current?.isConnected ||
      resolvedError
    ) {
      return;
    }

    try {
      if (isPlaying) {
        playerRef.current.playVideo();
      } else {
        playerRef.current.pauseVideo();
      }
    } catch {
      // Cegah error saat iframe belum menempel sempurna
    }
  }, [isPlaying, resolvedError]);

  if (!currentTrack) {
    return null;
  }

  const youtubeWatchUrl = activeVideoId
    ? `https://www.youtube.com/watch?v=${encodeURIComponent(activeVideoId)}`
    : "https://www.youtube.com";

  return (
    <>
      {/* Wadah YT.Player selalu menempel saat !resolvedError agar tidak terlepas saat toggle tampilan penuh */}
      {!resolvedError && (
        <div
          className={
            isExpanded
              ? "fixed inset-x-0 top-0 bottom-20 z-50 overflow-y-auto bg-background/95 p-4 backdrop-blur-md sm:p-6 lg:flex lg:items-center lg:justify-center"
              : "pointer-events-none fixed -left-[9999px] h-px w-px overflow-hidden opacity-0"
          }
          role={isExpanded ? "dialog" : undefined}
          aria-modal={isExpanded ? "true" : undefined}
          aria-labelledby={isExpanded ? expandedHeadingId : undefined}
          aria-hidden={!isExpanded}
        >
          <div className="mx-auto w-full max-w-4xl rounded-2xl border border-border-subtle bg-card p-4 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-border-subtle pb-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-brand-blue">
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${
                      isPlaying ? "animate-pulse bg-brand-blue" : "bg-ink-muted"
                    }`}
                  />
                  {isPlaying ? "Sedang diputar" : "Dijeda"}
                </span>
                {trackIndex !== -1 && queue.length > 0 && (
                  <span className="text-xs text-ink-muted tabular-nums">
                    Lagu {trackIndex + 1} dari {queue.length}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                aria-label="Perkecil tampilan pemutar"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink transition hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
              >
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                Kecilkan
              </button>
            </div>

            <div className="grid gap-5 lg:grid-cols-12 lg:items-center">
              <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface lg:col-span-7">
                <div className="aspect-video w-full">
                  <div
                    ref={containerRef}
                    aria-label={`Pemutar video YouTube untuk ${currentTrack.title}`}
                    className="h-full w-full [&>iframe]:h-full [&>iframe]:w-full"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between gap-4 lg:col-span-5">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-brand-blue">
                    Sedang diputar
                  </p>
                  <h2
                    id={expandedHeadingId}
                    className="mt-1 text-xl font-bold text-ink sm:text-2xl"
                  >
                    {currentTrack.title}
                  </h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    {currentTrack.artist}
                    {currentTrack.album ? ` · ${currentTrack.album}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={playPrevious}
                    disabled={!hasPreviousTrack}
                    aria-label="Lagu sebelumnya"
                    className="rounded-lg border border-border-subtle bg-surface p-2.5 text-ink-muted transition hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
                  >
                    <SkipBack className="h-4 w-4" />
                  </button>

                  {activeVideoId && (
                    <button
                      type="button"
                      onClick={togglePlayPause}
                      aria-label={isPlaying ? "Jeda lagu" : "Putar lagu"}
                      className="inline-flex items-center gap-2 rounded-lg bg-brand-blue px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-brand-blue/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="h-4 w-4" />
                          Jeda
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4" />
                          Putar
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={playNext}
                    disabled={!hasNextTrack}
                    aria-label="Lagu berikutnya"
                    className="rounded-lg border border-border-subtle bg-surface p-2.5 text-ink-muted transition hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
                  >
                    <SkipForward className="h-4 w-4" />
                  </button>

                  {activeVideoId && (
                    <button
                      type="button"
                      onClick={handleReplay}
                      aria-label="Putar ulang lagu dari awal"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs font-medium text-ink transition hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Putar ulang
                    </button>
                  )}

                  <a
                    href={youtubeWatchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-brand-blue hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
                  >
                    Buka di YouTube
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bar pemutar bawah tetap ringkas */}
      <aside
        aria-label="Pemutar musik aktif"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border-subtle bg-card/95 shadow-lg backdrop-blur-md"
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Kiri: indikator & info lagu aktif */}
          <div className="flex min-w-0 items-center gap-3 lg:flex-1">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-brand-blue"
              aria-hidden="true"
            >
              <Music2 className="h-5 w-5" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-medium text-brand-blue">
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${
                      resolvedError
                        ? "bg-brand-red"
                        : isPlaying
                          ? "animate-pulse bg-brand-blue"
                          : "bg-ink-muted"
                    }`}
                  />
                  {resolvedError
                    ? "Kendala pemutar"
                    : isPlaying
                      ? "Sedang diputar"
                      : "Dijeda"}
                </span>

                {trackIndex !== -1 && queue.length > 0 && (
                  <span className="hidden text-[11px] text-ink-muted tabular-nums sm:inline">
                    Lagu {trackIndex + 1} dari {queue.length}
                  </span>
                )}
              </div>

              <p className="mt-0.5 truncate text-sm font-semibold text-ink">
                {currentTrack.title}
              </p>
              <p className="truncate text-xs text-ink-muted">
                {currentTrack.artist}
              </p>
            </div>
          </div>

          {/* Tengah: kontrol putar */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={playPrevious}
              disabled={!hasPreviousTrack}
              aria-label="Lagu sebelumnya"
              className="rounded-lg p-2 text-ink-muted transition hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
            >
              <SkipBack className="h-4 w-4" />
            </button>

            {!resolvedError && activeVideoId && (
              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? "Jeda lagu" : "Putar lagu"}
                className="rounded-lg bg-brand-blue p-2 text-white transition hover:bg-brand-blue/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={playNext}
              disabled={!hasNextTrack}
              aria-label="Lagu berikutnya"
              className="rounded-lg p-2 text-ink-muted transition hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          </div>

          {/* Kanan: fallback (jika error), buka tampilan penuh & tutup */}
          <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2 lg:flex-1">
            {resolvedError && (
              <div
                role="status"
                aria-labelledby={fallbackTitleId}
                className="hidden rounded-xl border border-brand-red/25 bg-surface px-3 py-1.5 text-xs text-ink sm:block lg:max-w-72"
              >
                <p id={fallbackTitleId} className="font-medium text-brand-red">
                  {resolvedError}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <a
                    href={youtubeWatchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-brand-blue underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
                  >
                    Buka di YouTube
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  {hasNextTrack && (
                    <button
                      type="button"
                      onClick={playNext}
                      className="font-semibold text-ink hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
                    >
                      Lewati
                    </button>
                  )}
                </div>
              </div>
            )}

            {!resolvedError && activeVideoId && (
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                aria-label={
                  isExpanded
                    ? "Tutup tampilan pemutar penuh"
                    : "Buka tampilan pemutar penuh"
                }
                aria-expanded={isExpanded}
                className={`rounded-lg p-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue ${
                  isExpanded
                    ? "bg-surface text-brand-blue"
                    : "text-ink-muted hover:bg-surface hover:text-ink"
                }`}
              >
                {isExpanded ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={closePlayer}
              aria-label="Tutup pemutar"
              className="rounded-lg p-2 text-ink-muted transition hover:bg-surface hover:text-brand-red focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {resolvedError && (
          <div
            role="status"
            className="border-t border-brand-red/20 bg-surface px-4 py-2 text-xs text-ink sm:hidden"
          >
            <p className="font-medium text-brand-red">{resolvedError}</p>
            <div className="mt-1 flex items-center gap-3">
              <a
                href={youtubeWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-brand-blue underline-offset-2 hover:underline"
              >
                Buka di YouTube
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              {hasNextTrack && (
                <button
                  type="button"
                  onClick={playNext}
                  className="font-semibold text-ink"
                >
                  Lewati
                </button>
              )}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}