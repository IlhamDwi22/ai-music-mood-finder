"use client";

import { Music2, SkipBack, SkipForward, X } from "lucide-react";
import { usePlayer } from "./PlayerContext";

export function BottomPlayerBar() {
  const { currentTrack, playNext, playPrevious, closePlayer } = usePlayer();

  /*TO DO: Menyematkan Youtube IFrame Embed */

  if (!currentTrack) {
    return null;
  }

  return (
    <aside
      aria-label="Pemutar musik aktif"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border-subtle bg-card/95 backdrop-blur-md shadow-lg"
    >
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-brand-blue">
            <Music2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">
              {currentTrack.title}
            </p>
            <p className="truncate text-xs text-ink-muted">
              {currentTrack.artist}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={playPrevious}
            aria-label="Lagu sebelumnya"
            className="rounded-lg p-2 text-ink-muted hover:bg-surface hover:text-ink"
          >
            <SkipBack className="h-4 w-4" />
          </button>

          {/* TO DO : Play and Pause Button*/}
          
          <button
            type="button"
            onClick={playNext}
            aria-label="Lagu berikutnya"
            className="rounded-lg p-2 text-ink-muted hover:bg-surface hover:text-ink"
          >
            <SkipForward className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={closePlayer}
            aria-label="Tutup pemutar"
            className="rounded-lg p-2 text-ink-muted hover:bg-surface hover:text-brand-red"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
