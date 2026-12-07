"use client";

import type { SafetyNoticePayload } from "@/types/mood";

interface SafetyNoticeProps {
  notice?: SafetyNoticePayload | null;
  canContinue?: boolean;
  onContinue: () => void;
  onRewrite: () => void;
}

export function SafetyNotice({
  notice = null,
  canContinue = true,
  onContinue,
  onRewrite,
}: SafetyNoticeProps) {
  const title = notice?.title || "Terima kasih sudah bercerita";
  const message =
    notice?.message ||
    "Ceritamu terdengar berat. Kamu tidak harus menghadapinya sendirian. Berbicara dengan orang yang kamu percaya, atau dengan tenaga profesional seperti psikolog atau konselor, bisa sangat membantu.";
  const supportNote =
    notice?.supportNote ||
    "Jika kamu merasa dalam bahaya atau ingin menyakiti dirimu, segera hubungi layanan darurat setempat atau layanan kesehatan jiwa. Di Indonesia, kamu bisa menghubungi 119 lalu tekan 8.";

  return (
    <section
      role="region"
      aria-labelledby="safety-title"
      className="mx-auto w-full max-w-xl rounded-2xl border border-border-subtle bg-card p-6 sm:p-8"
    >
      <span aria-hidden className="mb-4 block size-6 rounded-full bg-brand-yellow" />
      <h2 id="safety-title" className="font-display text-2xl font-bold text-ink sm:text-3xl">
        {title}
      </h2>
      <p className="mt-3 text-ink">{message}</p>
      <p className="mt-3 text-sm text-ink-muted">{supportNote}</p>
      <p className="mt-3 text-sm text-ink-muted">
        SingSong hanya membantu memilih musik dan tidak menggantikan bantuan profesional.
      </p>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        {canContinue && (
          <button
            type="button"
            onClick={onContinue}
            className="rounded-full bg-brand-blue px-6 py-3 font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
          >
            Lihat playlist
          </button>
        )}
        <button
          type="button"
          onClick={onRewrite}
          className="rounded-full border border-border-subtle bg-card px-6 py-3 font-medium text-ink transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
        >
          Tulis ulang ceritaku
        </button>
      </div>
    </section>
  );
}
