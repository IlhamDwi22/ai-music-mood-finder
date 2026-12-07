"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Sparkles } from "lucide-react";
import { MoodInput } from "@/components/mood-input/MoodInput";
import { QuickMoodTemplates } from "@/components/mood-input/QuickMoodTemplates";
import { ProcessingState } from "@/components/mood-input/ProcessingState";
import { SafetyNotice } from "@/components/mood-input/SafetyNotice";
import { ErrorRetryState } from "@/components/mood-input/ErrorRetryState";
import { useGeneratePlaylist } from "@/hooks/useGeneratePlaylist";
import { MoodTextSchema } from "@/lib/mood-input-validation";

const PROCESS_STEPS = [
  {
    number: "1",
    step: "Langkah 1",
    title: "Ceritakan Rasamu",
    description:
      "Tulis perasaanmu dengan bahasa sehari-hari—tidak perlu tahu judul, artis, atau genre.",
    accent: "from-brand-yellow/15 via-card to-card border-brand-yellow/30",
    numColor: "text-brand-yellow/30",
  },
  {
    number: "2",
    step: "Langkah 2",
    title: "AI Memahami Mood",
    description:
      "Sistem membedakan emosi saat ini dan suasana yang ingin kamu capai, lalu mencocokkannya dengan katalog lagu nyata.",
    accent: "from-brand-blue/10 via-card to-card border-brand-blue/25",
    numColor: "text-brand-blue/20",
  },
  {
    number: "3",
    step: "Langkah 3",
    title: "Dengarkan & Pahami",
    description:
      "Nikmati playlist pilihan lengkap dengan alasan mengapa lagu terpilih dan putar langsung lewat YouTube.",
    accent: "from-brand-red/10 via-card to-card border-brand-red/25",
    numColor: "text-brand-red/20",
  },
];

export function HomeWorkspace() {
  const [moodText, setMoodText] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const statusRef = useRef<HTMLDivElement | null>(null);

  const {
    status,
    detectedMood,
    safetyNotice,
    errorMessage,
    canContinueToPlaylist,
    submit,
    retry,
    reset,
    continueToPlaylist,
  } = useGeneratePlaylist();

  useEffect(() => {
    if (status !== "idle") {
      statusRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [status]);

  function handleSelectTemplate(prompt: string) {
    setMoodText(prompt);
    setInputError(null);

    const inputEl = document.getElementById("mood-input");
    inputEl?.scrollIntoView({ behavior: "smooth", block: "center" });

    setTimeout(() => {
      textareaRef.current?.focus();
    }, 250);
  }

  function handleSubmit() {
    const parsed = MoodTextSchema.safeParse(moodText);
    if (!parsed.success) {
      setInputError(
        parsed.error.issues[0]?.message ??
          "Cerita perasaan belum valid. Silakan periksa kembali.",
      );
      return;
    }
    setInputError(null);
    void submit(parsed.data);
  }

  function handleRewrite() {
    reset();
    setTimeout(() => {
      document
        .getElementById("mood-input")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      textareaRef.current?.focus();
    }, 250);
  }

  const isIdle = status === "idle";

  return (
    <div>
      <section
        id="temukan-mood"
        className="relative overflow-hidden px-4 pt-12 pb-16 sm:px-6 sm:pt-16 sm:pb-24"
      >
        <div
          className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-brand-blue/10 blur-3xl sm:h-96 sm:w-96"
          aria-hidden="true"
        />

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="relative z-10 mx-auto flex max-w-3xl flex-col items-center text-center"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-card px-3.5 py-1.5 text-xs font-medium text-ink shadow-2xs sm:text-sm">
            <Sparkles
              className="h-3.5 w-3.5 text-brand-blue"
              aria-hidden="true"
            />
            <span>
              Temukan musik dari{" "}
              <span className="font-semibold text-brand-blue">
                cerita perasaanmu
              </span>
            </span>
          </div>

          <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-ink sm:text-5xl lg:text-6xl">
            Apa warna perasaanmu{" "}
            <span className="text-brand-blue">hari ini?</span>
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink-muted sm:text-base">
            Tuangkan isi kepala dengan bahasa sehari-hari. Kami bantu meracik
            playlist dari katalog nyata yang selaras dengan suasana hatimu.
          </p>

          <div className={`mt-8 w-full ${isIdle ? "" : "hidden"}`}>
            <MoodInput
              value={moodText}
              onChange={(val) => {
                setMoodText(val);
                if (inputError) setInputError(null);
              }}
              onSubmit={handleSubmit}
              isSubmitting={status === "processing"}
              errorMessage={inputError}
              textareaRef={textareaRef}
            />
          </div>

          {!isIdle && (
            <div ref={statusRef} className="mt-8 w-full text-left">
              {status === "processing" && (
                <ProcessingState detectedMood={detectedMood} />
              )}
              {status === "safety" && (
                <SafetyNotice
                  notice={safetyNotice}
                  canContinue={canContinueToPlaylist}
                  onContinue={continueToPlaylist}
                  onRewrite={handleRewrite}
                />
              )}
              {status === "error" && (
                <ErrorRetryState
                  errorMessage={errorMessage}
                  onRetry={retry}
                  onRewrite={handleRewrite}
                />
              )}
            </div>
          )}
        </motion.div>
      </section>

      {isIdle && <QuickMoodTemplates onSelectTemplate={handleSelectTemplate} />}

      <section
        id="cara-kerja"
        className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-20"
        aria-labelledby="cara-kerja-heading"
      >
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">
            Alur Singkat
          </p>
          <h2
            id="cara-kerja-heading"
            className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-4xl"
          >
            Cara Kerja SingSong
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-3">
          {PROCESS_STEPS.map((item, idx) => (
            <motion.div
              key={item.number}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.45,
                ease: "easeOut",
                delay: idx * 0.1,
              }}
              viewport={{ once: true }}
              className={`relative flex min-h-[210px] flex-col justify-between overflow-hidden rounded-2xl border bg-gradient-to-br p-6 ${item.accent}`}
            >
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                {item.step}
              </span>

              <div className="relative z-10 mt-6">
                <h3 className="font-display text-xl font-bold text-ink">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  {item.description}
                </p>
              </div>

              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -right-2 -bottom-5 select-none font-display text-[120px] leading-none font-bold ${item.numColor}`}
              >
                {item.number}
              </span>
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  );
}