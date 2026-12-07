"use client";

import { useEffect, useState } from "react";
import type { MoodAnalysisResult } from "@/types/mood";

const STAGES = [
  { title: "Membaca ceritamu", hint: "Kami menyimak perasaan di balik kata-katamu." },
  { title: "Menangkap mood", hint: "Menentukan suasana, energi, dan tempo yang cocok." },
  { title: "Memilih nuansa musik", hint: "Mencari lagu yang selaras dengan nuansa itu." },
  { title: "Menyusun playlist", hint: "Merapikan urutan dan menulis alasan tiap lagu." },
] as const;

const STEP_MS = 2200;

interface ProcessingStateProps {
  detectedMood?: MoodAnalysisResult | null;
}

function Shape({ index, active, done }: { index: number; active: boolean; done: boolean }) {
  const base = "block size-6 shrink-0 transition-colors duration-300";
  const color = active || done ? "" : "bg-border-subtle";
  const pulse = active ? "motion-safe:animate-pulse" : "";

  if (index % 3 === 0)
    return <span aria-hidden className={`${base} ${pulse} rounded-full ${color || "bg-brand-blue"}`} />;
  if (index % 3 === 1)
    return <span aria-hidden className={`${base} ${pulse} ${color || "bg-brand-red"}`} />;
  return (
    <span
      aria-hidden
      className={`${base} ${pulse} ${color || "bg-brand-yellow"}`}
      style={{ clipPath: "polygon(50% 0, 100% 100%, 0 100%)" }}
    />
  );
}

export function ProcessingState({ detectedMood = null }: ProcessingStateProps) {
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (current >= STAGES.length - 1) return;
    const t = setTimeout(() => setCurrent((c) => c + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [current]);

  return (
    <section
      aria-live="polite"
      aria-busy="true"
      className="mx-auto w-full max-w-xl rounded-2xl border border-border-subtle bg-card p-6 sm:p-8"
    >
      <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
        Sedang meracik playlist-mu
      </h2>
      <p className="mt-2 text-ink-muted">Biasanya hanya butuh beberapa detik.</p>

      {detectedMood && (
        <div className="mt-5 rounded-xl border border-brand-blue/15 bg-brand-blue/5 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-blue">
            Mood yang terbaca
          </p>
          <p className="mt-1 text-sm font-semibold text-ink">
            {detectedMood.currentEmotion} → {detectedMood.targetState}
          </p>
          {detectedMood.moodTags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {detectedMood.moodTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-card px-2.5 py-0.5 text-xs font-medium text-brand-blue"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <ol className="mt-6 space-y-4">
        {STAGES.map((stage, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <li
              key={stage.title}
              aria-current={active ? "step" : undefined}
              className={`flex items-start gap-4 ${i > current ? "opacity-50" : ""}`}
            >
              <Shape index={i} active={active} done={done} />
              <div>
                <p className="font-medium text-ink">
                  {stage.title}
                  {done && <span className="sr-only"> (selesai)</span>}
                </p>
                {active && <p className="text-sm text-ink-muted">{stage.hint}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}