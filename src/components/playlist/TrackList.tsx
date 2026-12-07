
"use client";

import {
  ListMusic,
  Music,
  Play,
  Sparkles,
} from "lucide-react";
import { usePlayer } from "@/components/music-player/PlayerContext";
import type { PlaylistTrack } from "@/types/mood";

interface TrackListProps {
  tracks: PlaylistTrack[];
}

function formatDuration(
  seconds?: number | null,
): string {
  if (
    seconds == null ||
    !Number.isFinite(seconds) ||
    seconds < 0
  ) {
    return "—";
  }

  const totalSeconds = Math.floor(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;

  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

export function TrackList({ tracks }: TrackListProps) {
  const { currentTrack, playTrack } = usePlayer();

  const orderedTracks = [...tracks].sort(
    (a, b) => a.position - b.position,
  );

  return (
    <section
      aria-labelledby="track-list-heading"
      className="rounded-2xl border border-border-subtle bg-card p-4 sm:p-6"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 text-brand-blue">
          <ListMusic
            className="h-5 w-5"
            aria-hidden="true"
          />
        </div>

        <div>
          <h2
            id="track-list-heading"
            className="font-display text-lg font-bold text-ink"
          >
            Daftar Lagu
          </h2>

          <p className="text-xs text-ink-muted">
            {tracks.length} lagu pilihan untuk mood-mu
          </p>
        </div>
      </div>

      {orderedTracks.length === 0 ? (
        <p className="mt-5 rounded-xl bg-surface p-4 text-center text-sm text-ink-muted">
          Belum ada lagu dalam playlist ini.
        </p>
      ) : (
        <ol className="mt-5 divide-y divide-border-subtle border-t border-border-subtle">
          {orderedTracks.map((track) => {
            const isActive =
              currentTrack?.id === track.id;

            return (
              <li
                key={track.id}
                className="py-4 first:pt-5 last:pb-0"
              >
                <button
                  type="button"
                  onClick={() =>
                    playTrack(track, orderedTracks)
                  }
                  aria-label={`Putar ${track.title} oleh ${track.artist}`}
                  aria-current={isActive ? "true" : undefined}
                  className={`group flex w-full items-center gap-2 rounded-xl p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand-blue sm:gap-3 ${
                    isActive
                      ? "bg-brand-blue/10"
                      : "hover:bg-surface"
                  }`}
                >
                  <span
                    className={`w-5 shrink-0 text-center text-xs font-medium ${
                      isActive
                        ? "text-brand-blue"
                        : "text-ink-muted"
                    }`}
                  >
                    {track.position}
                  </span>

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 text-brand-blue sm:h-12 sm:w-12">
                    <Music
                      className="h-5 w-5"
                      aria-hidden="true"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`break-words text-sm font-semibold ${
                        isActive
                          ? "text-brand-blue"
                          : "text-ink"
                      }`}
                    >
                      {track.title}
                    </p>

                    <p className="mt-0.5 break-words text-xs text-ink-muted">
                      {track.artist}
                    </p>

                    {track.album && (
                      <p className="mt-0.5 break-words text-xs text-ink-muted">
                        {track.album}
                      </p>
                    )}

                    {isActive && (
                      <p className="mt-1 text-xs font-medium text-brand-blue">
                        Lagu aktif
                      </p>
                    )}
                  </div>

                  <span className="shrink-0 text-xs tabular-nums text-ink-muted">
                    {formatDuration(track.durationSeconds)}
                  </span>

                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-blue text-white transition-transform group-hover:scale-105 sm:h-9 sm:w-9">
                    <Play
                      className="h-4 w-4"
                      aria-hidden="true"
                    />
                  </div>
                </button>

                {track.explanation && (
                  <div className="mt-3 rounded-xl bg-surface p-3">
                    <div className="flex items-center gap-1.5">
                      <Sparkles
                        className="h-3.5 w-3.5 text-brand-blue"
                        aria-hidden="true"
                      />

                      <p className="text-xs font-semibold text-brand-blue">
                        Alasan dipilih
                      </p>
                    </div>

                    <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                      {track.explanation}
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
