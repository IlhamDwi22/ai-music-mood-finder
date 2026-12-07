"use client";

import { useEffect, useState } from "react";

const STAGES = [
  { title: "Membaca ceritamu", hint: "Kami menyimak perasaan di balik kata-katamu." },
  { title: "Menangkap mood", hint: "Menentukan suasana, energi, dan tempo yang cocok." },
  { title: "Memilih nuansa musik", hint: "Mencari lagu yang selaras dengan nuansa itu." },
  { title: "Menyusun playlist", hint: "Merapikan urutan dan menulis alasan tiap lagu." },
] as const;

const STEP_MS = 2200;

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

export default function ProcessingState() {
  const [current, setCurrent] = useState(0);

  // Berhenti di tahap terakhir; tidak pura-pura selesai sebelum API menjawab.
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