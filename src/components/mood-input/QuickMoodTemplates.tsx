"use client";

import { motion } from "motion/react";
import { Send, Sparkles } from "lucide-react";

interface MoodTemplate {
  id: string;
  label: string;
  accentClass: string;
  prompt: string;
}

const MOOD_TEMPLATES: MoodTemplate[] = [
  {
    id: "tenang-sore",
    label: "Kepala Penuh",
    accentClass: "bg-brand-blue",
    prompt:
      "Hari ini rasanya ramai sekali. Aku ingin pelan-pelan, menenangkan kepala, dan menikmati sore.",
  },
  {
    id: "fokus-kerja",
    label: "Butuh Fokus",
    accentClass: "bg-brand-yellow",
    prompt:
      "Lagi butuh fokus ngerjain tugas sampai malam, pengen musik yang stabil dan nggak bikin terdistraksi.",
  },
  {
    id: "lepas-penat",
    label: "Lelah & Penat",
    accentClass: "bg-brand-red",
    prompt:
      "Badan dan pikiran rasanya capek banget habis seharian beraktivitas, butuh lagu hangat buat nemenin istirahat.",
  },
  {
    id: "semangat-pagi",
    label: "Bangun Energi",
    accentClass: "bg-brand-yellow",
    prompt:
      "Lagi agak lesu tapi harus mulai aktivitas, pengen musik yang pelan-pelan naikin semangatku.",
  },
  {
    id: "rindu-nostalgia",
    label: "Nostalgia",
    accentClass: "bg-brand-blue",
    prompt:
      "Malam ini lagi kepikiran banyak kenangan lama, pengen ditemani lagu yang lembut dan terasa akrab.",
  },
  {
    id: "lagi-bahagia",
    label: "Suasana Cerah",
    accentClass: "bg-brand-red",
    prompt:
      "Hari ini lagi senang banget karena banyak hal berjalan lancar, pengen lagu yang cerah buat ngerayain momen ini.",
  },
];

interface QuickMoodTemplatesProps {
  onSelectTemplate: (prompt: string) => void;
}

export function QuickMoodTemplates({
  onSelectTemplate,
}: QuickMoodTemplatesProps) {
  return (
    <section
      id="inspirasi"
      className="w-full border-y border-border-subtle bg-surface/70 py-14 sm:py-20"
      aria-labelledby="inspirasi-heading"
    >
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          viewport={{ once: true }}
          className="mx-auto max-w-2xl text-center"
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">
            Inspirasi Cepat
          </p>
          <h2
            id="inspirasi-heading"
            className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-4xl"
          >
            Dari Momen ke Musik
          </h2>
          <p className="mt-2 text-sm text-ink-muted sm:text-base">
            Bingung mulai menulis dari mana? Pilih salah satu suasana di bawah
            untuk mengisi ceritamu secara otomatis.
          </p>
        </motion.div>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MOOD_TEMPLATES.map((item, idx) => (
            <motion.button
              key={item.id}
              type="button"
              onClick={() => onSelectTemplate(item.prompt)}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.4,
                ease: "easeOut",
                delay: idx * 0.06,
              }}
              viewport={{ once: true }}
              className="group flex min-h-[156px] flex-col justify-between rounded-2xl border border-border-subtle bg-card p-5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-brand-blue/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand-blue"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <span
                      className={`h-2 w-2 rounded-full ${item.accentClass}`}
                      aria-hidden="true"
                    />
                    {item.label}
                  </span>
                  <Sparkles
                    className="h-4 w-4 text-brand-blue/70 transition group-hover:text-brand-blue"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                  &ldquo;{item.prompt}&rdquo;
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between">
                <span className="text-xs font-medium text-brand-blue opacity-0 transition group-hover:opacity-100">
                  Pakai cerita ini
                </span>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-blue/10 text-brand-blue transition group-hover:bg-brand-blue group-hover:text-white">
                  <Send
                    className="h-3.5 w-3.5 transition-transform duration-300 ease-in-out group-hover:rotate-45"
                    aria-hidden="true"
                  />
                </span>
              </div>
            </motion.button>
          ))}
        </div>
      </div>
    </section>
  );
}
