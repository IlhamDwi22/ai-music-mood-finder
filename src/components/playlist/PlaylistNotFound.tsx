
import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";

export function PlaylistNotFound() {
  return (
    <section
      aria-labelledby="playlist-not-found-heading"
      className="flex min-h-[60vh] items-center justify-center"
    >
      <div className="w-full max-w-lg rounded-3xl border border-border-subtle bg-card p-6 text-center sm:p-10">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-brand-blue/10 text-brand-blue">
          <SearchX
            className="h-10 w-10"
            aria-hidden="true"
          />
        </div>

        <p className="mt-6 text-sm font-semibold text-brand-blue">
          404
        </p>

        <h1
          id="playlist-not-found-heading"
          className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl"
        >
          Playlist Tidak Ditemukan
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
          Playlist yang kamu cari tidak tersedia.
          Yuk, buat playlist baru sesuai suasana hatimu.
        </p>

        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-brand-blue px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-blue/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
        >
          <ArrowLeft
            className="h-4 w-4"
            aria-hidden="true"
          />
          Ceritakan Mood Baru
        </Link>
      </div>
    </section>
  );
}
