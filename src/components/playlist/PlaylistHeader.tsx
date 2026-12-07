
import Link from "next/link";
import { ArrowLeft, ListMusic } from "lucide-react";
import type { PlaylistResult } from "@/types/mood";

interface PlaylistHeaderProps {
  playlist: PlaylistResult;
}

export function PlaylistHeader({
  playlist,
}: PlaylistHeaderProps) {
  return (
    <header className="space-y-6">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-sm font-medium text-ink-muted transition-colors hover:text-brand-blue"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Ceritakan Mood Baru
      </Link>

      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border border-brand-blue/15 bg-gradient-to-br from-brand-blue/15 to-card text-brand-blue sm:h-32 sm:w-32">
          <ListMusic
            className="h-10 w-10 sm:h-14 sm:w-14"
            aria-hidden="true"
          />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">
            Playlist Hasil Racikan
          </p>

          <h1 className="mt-2 break-words font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            {playlist.title}
          </h1>

          {playlist.description && (
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
              {playlist.description}
            </p>
          )}

          {playlist.mood.moodTags.length > 0 && (
            <ul
              aria-label="Tag mood"
              className="mt-4 flex flex-wrap gap-2"
            >
              {playlist.mood.moodTags.map((tag, index) => (
                <li
                  key={`${tag}-${index}`}
                  className="rounded-full border border-brand-blue/15 bg-brand-blue/10 px-3 py-1.5 text-xs font-medium text-brand-blue"
                >
                  {tag}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </header>
  );
}
