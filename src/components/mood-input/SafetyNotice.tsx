"use client";

interface SafetyNoticeProps {
  /** Lanjut melihat playlist yang sudah dibuat. */
  onContinue: () => void;
  /** Kembali menulis ulang cerita. */
  onRewrite: () => void;
}

/**
 * FR-13: tampil saat riskFlag = true. Nada empatik, non-medis,
 * tidak mendiagnosis, dan mengarahkan ke dukungan profesional.
 */
export default function SafetyNotice({ onContinue, onRewrite }: SafetyNoticeProps) {
  return (
    <section
      role="region"
      aria-labelledby="safety-title"
      className="mx-auto w-full max-w-xl rounded-2xl border border-border-subtle bg-card p-6 sm:p-8"
    >
      <span aria-hidden className="mb-4 block size-6 rounded-full bg-brand-yellow" />
      <h2 id="safety-title" className="font-display text-2xl font-bold text-ink sm:text-3xl">
        Terima kasih sudah bercerita
      </h2>
      <p className="mt-3 text-ink">
        Ceritamu terdengar berat. Kamu tidak harus menghadapinya sendirian. Berbicara dengan
        orang yang kamu percaya, atau dengan tenaga profesional seperti psikolog atau konselor,
        bisa sangat membantu.
      </p>
      <p className="mt-3 text-sm text-ink-muted">
        Jika kamu merasa dalam bahaya atau ingin menyakiti dirimu, segera hubungi layanan darurat
        setempat atau layanan kesehatan jiwa. Di Indonesia, kamu bisa menghubungi 119 lalu
        tekan 8.
      </p>
      <p className="mt-3 text-sm text-ink-muted">
        SingSong hanya membantu memilih musik dan tidak menggantikan bantuan profesional.
      </p>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={onContinue}
          className="rounded-full bg-brand-blue px-6 py-3 font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
        >
          Lihat playlist
        </button>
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