
import { AudioLines, Music, Timer, Zap } from "lucide-react";
import type { MusicNuance } from "@/types/mood";

interface MusicNuancePanelProps {
  nuance: MusicNuance;
}

export function MusicNuancePanel({
  nuance,
}: MusicNuancePanelProps) {
  return (
    <section
      aria-labelledby="music-nuance-heading"
      className="rounded-2xl border border-border-subtle bg-card p-5 sm:p-6"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 text-brand-blue">
          <AudioLines className="h-5 w-5" aria-hidden="true" />
        </div>

        <div>
          <h2
            id="music-nuance-heading"
            className="font-display text-lg font-bold text-ink"
          >
            Nuansa Musik Pilihan
          </h2>
          <p className="text-xs text-ink-muted">
            Karakter musik untuk mood-mu
          </p>
        </div>
      </div>

      <dl className="mt-5 divide-y divide-border-subtle border-t border-border-subtle">
        <div className="flex items-center gap-3 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-yellow/20 text-ink">
            <Zap className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="min-w-0 flex-1">
            <dt className="text-xs text-ink-muted">
              Energi
            </dt>
            <dd className="mt-1 text-sm font-semibold text-ink">
              {nuance.energyLabel}
            </dd>
          </div>
        </div>

        <div className="flex items-center gap-3 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 text-brand-blue">
            <Timer className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="min-w-0 flex-1">
            <dt className="text-xs text-ink-muted">
              Tempo
            </dt>
            <dd className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">
                {nuance.tempoLabel}
              </span>

              <span className="text-xs text-ink-muted">
                {Math.round(nuance.tempoBpm)} BPM
              </span>
            </dd>
          </div>
        </div>

        <div className="flex items-center gap-3 pt-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-red/10 text-brand-red">
            <Music className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="min-w-0 flex-1">
            <dt className="text-xs text-ink-muted">
              Suasana musik
            </dt>
            <dd className="mt-1 text-sm font-semibold leading-relaxed text-ink">
              {nuance.moodLabel}
            </dd>
          </div>
        </div>
      </dl>
    </section>
  );
}
