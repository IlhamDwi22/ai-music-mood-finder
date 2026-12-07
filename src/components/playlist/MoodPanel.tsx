
import { ArrowDown, Heart, Sparkles } from "lucide-react";
import type { MoodAnalysis } from "@/types/mood";

interface MoodPanelProps {
  mood: MoodAnalysis;
}

export function MoodPanel({ mood }: MoodPanelProps) {
  const isTransform = mood.intent === "TRANSFORM";

  return (
    <section
      aria-labelledby="mood-panel-heading"
      className="rounded-2xl border border-border-subtle bg-card p-5 sm:p-6"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-red/10 text-brand-red">
          <Heart className="h-5 w-5" aria-hidden="true" />
        </div>

        <div>
          <h2
            id="mood-panel-heading"
            className="font-display text-lg font-bold text-ink"
          >
            Mood yang Kami Tangkap
          </h2>
          <p className="text-xs text-ink-muted">
            Memahami perasaanmu
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-3 border-t border-border-subtle pt-5">
        <div>
          <p className="text-xs font-medium text-ink-muted">
            Perasaan saat ini
          </p>
          <p className="mt-1 text-sm font-semibold leading-relaxed text-ink">
            {mood.currentEmotion}
          </p>
        </div>

        <div className="flex justify-center text-brand-blue">
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
        </div>

        <div className="rounded-xl border border-brand-blue/10 bg-brand-blue/5 p-4">
          <p className="text-xs font-medium text-brand-blue">
            Suasana yang ingin dicapai
          </p>
          <p className="mt-1 text-sm font-semibold leading-relaxed text-ink">
            {mood.targetState}
          </p>
        </div>
      </div>

      <div className="mt-5 border-t border-border-subtle pt-5">
        <p className="text-xs font-medium text-ink-muted">
          Tujuan playlist
        </p>

        <div className="mt-2 flex items-center gap-2">
          <Sparkles
            className="h-4 w-4 shrink-0 text-brand-blue"
            aria-hidden="true"
          />

          <p className="text-sm font-semibold text-ink">
            {isTransform
              ? "Mengubah suasana hati"
              : "Menemani suasana hati"}
          </p>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-ink-muted">
          {isTransform
            ? "Musik dipilih untuk membantumu menuju suasana hati yang diinginkan."
            : "Musik dipilih untuk menemani perasaan yang sedang kamu alami."}
        </p>
      </div>
    </section>
  );
}
