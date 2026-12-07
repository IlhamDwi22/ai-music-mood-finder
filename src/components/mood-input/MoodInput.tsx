"use client";

import type { FormEvent, RefObject } from "react";
import { ArrowRight, Lock, Sparkles } from "lucide-react";
import { MOOD_INPUT_MAX_LENGTH } from "@/lib/mood-input-validation";

const MAX_LENGTH = MOOD_INPUT_MAX_LENGTH;

interface MoodInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
}

export function MoodInput({
  value,
  onChange,
  onSubmit,
  isSubmitting = false,
  errorMessage = null,
  textareaRef,
}: MoodInputProps) {
  const charCount = value.length;
  const isOverLimit = charCount > MAX_LENGTH;
  const isEmpty = value.trim().length === 0;

  function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isEmpty || isOverLimit || isSubmitting) return;
    onSubmit();
  }

  return (
    <form
      id="mood-input"
      onSubmit={handleFormSubmit}
      className="w-full rounded-2xl border border-border-subtle bg-card p-4 shadow-sm transition-shadow focus-within:border-brand-blue/50 focus-within:shadow-md sm:p-5"
    >
      <div className="flex items-start gap-3">
        <Sparkles
          className="mt-1 h-5 w-5 shrink-0 text-brand-blue"
          aria-hidden="true"
        />
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={MAX_LENGTH}
          rows={4}
          disabled={isSubmitting}
          aria-label="Ceritakan suasana hatimu"
          placeholder="Contoh: Hari ini rasanya ramai sekali. Aku ingin pelan-pelan, menenangkan kepala, dan menikmati sore..."
          className="w-full resize-none bg-transparent text-sm leading-relaxed text-ink placeholder:text-ink-muted/70 focus:outline-none sm:text-base"
        />
      </div>

      {errorMessage && (
        <p role="alert" className="mt-2 text-left text-xs font-medium text-brand-red">
          {errorMessage}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3 border-t border-border-subtle pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-muted sm:justify-start">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            Ceritamu tetap milikmu.
          </span>
          <span
            className={`font-medium tabular-nums ${
              charCount >= 450 ? "text-brand-red" : "text-ink-muted"
            }`}
          >
            {charCount} / {MAX_LENGTH}
          </span>
        </div>

        <button
          type="submit"
          disabled={isEmpty || isOverLimit || isSubmitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-brand-blue px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-blue/90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {isSubmitting ? "Meracik mood..." : "Temukan musikku"}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}