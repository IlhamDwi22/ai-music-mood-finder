import { Suspense } from "react";
import Link from "next/link";

async function PlaylistContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-brand-blue">
            Playlist Hasil Racikan
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-ink sm:text-3xl">
            Memuat Playlist #{id}
          </h1>
        </div>
        <Link
          href="/"
          className="rounded-xl border border-border-subtle bg-card px-4 py-2 text-sm font-medium text-ink hover:bg-surface"
        >
          Ceritakan Mood Baru
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-border-subtle bg-card p-6 lg:col-span-2">
          <p className="text-sm text-ink-muted">
            Placeholder daftar lagu &amp; pemutar YouTube Embed (Layar 3).
          </p>
        </div>
        <div className="rounded-2xl border border-border-subtle bg-card p-6">
          <p className="text-sm text-ink-muted">
            Placeholder panel Mood yang Kami Tangkap &amp; Nuansa Musik.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function PlaylistPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <Suspense
        fallback={
          /*TO DO: Membuat Animation Loading State */
          <div className="rounded-2xl border border-border-subtle bg-card p-6 text-sm text-ink-muted">
            Menyiapkan playlist...
          </div>
        }
      >
        <PlaylistContent params={params} />
      </Suspense>
    </div>
  );
}
