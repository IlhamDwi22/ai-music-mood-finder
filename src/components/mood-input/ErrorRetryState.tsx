"use client";

interface ErrorRetryStateProps {
  errorMessage?: string | null;
  onRetry: () => void;
  onRewrite: () => void;
}

export function ErrorRetryState({
  errorMessage = null,
  onRetry,
  onRewrite,
}: ErrorRetryStateProps) {
  return (
    <section
      role="alert"
      className="mx-auto w-full max-w-xl rounded-2xl border border-border-subtle bg-card p-6 sm:p-8"
    >
      <span aria-hidden className="mb-4 block size-6 bg-brand-red" />
      <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
        Playlist belum berhasil dibuat
      </h2>
      <p className="mt-3 text-ink-muted">
        {errorMessage ||
          "Koneksi ke server terputus atau terlalu lama menunggu. Ceritamu masih tersimpan di halaman ini, jadi kamu tidak perlu menulis ulang."}
      </p>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={onRetry}
          className="rounded-full bg-brand-blue px-6 py-3 font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
        >
          Coba lagi
        </button>
        <button
          type="button"
          onClick={onRewrite}
          className="rounded-full border border-border-subtle bg-card px-6 py-3 font-medium text-ink transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
        >
          Ubah ceritaku
        </button>
      </div>
    </section>
  );
}
