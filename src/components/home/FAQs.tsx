"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Plus } from "lucide-react";

const FAQ_ITEMS = [
  {
    question: "Bagaimana SingSong memilihkan lagu dari ceritaku?",
    answer:
      "AI membaca emosi dari ceritamu dan mengecek apakah kamu ingin bertahan di suasana hati itu atau beralih ke mood lain. Setelah polanya ketemu, sistem mencari lagu dengan tempo dan tingkat energi yang pas dari database SingSong.",
  },
  {
    question: "Apakah AI bisa mengarang judul lagu?",
    answer:
      "Tidak bisa. Peran AI sebatas menangkap konteks ceritamu dan menuliskan alasan kenapa sebuah lagu cocok untukmu. Sistem mengambil seluruh judul serta penyanyinya langsung dari database SingSong.",
  },
  {
    question: "Apakah teks curhatanku disimpan?",
    answer:
      "SingSong langsung menghapus teks mentah ceritamu begitu proses analisis selesai. Server kami hanya mencatat rangkuman mood-nya supaya riwayat playlist tetap bisa kamu buka lagi.",
  },
  {
    question: "Apakah aplikasi ini layanan terapi atau konseling?",
    answer:
      "Bukan. Platform ini sekadar tempat mencari lagu sesuai suasana hati, jadi jangan gunakan hasilnya sebagai patokan diagnosis maupun pengganti konsultasi dengan psikolog atau psikiater.",
  },
  {
    question: "Kenapa terkadang ada lagu yang tidak bisa diputar?",
    answer:
      "SingSong memutar lagu lewat pemutar resmi YouTube Embed. Kalau pemilik hak cipta mengunci fitur embed atau videonya terhapus, layar akan memunculkan tombol untuk buka lagu itu langsung di YouTube atau lewati ke trek selanjutnya.",
  },
];

export function FAQs() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-20"
      aria-labelledby="faq-heading"
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        viewport={{ once: true }}
        className="text-center"
      >
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">
          Informasi
        </p>
        <h2
          id="faq-heading"
          className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-4xl"
        >
          Pertanyaan yang Sering Diajukan
        </h2>
      </motion.div>

      <div className="mt-10 flex flex-col gap-3">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <motion.div
              key={item.question}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.35,
                ease: "easeOut",
                delay: idx * 0.05,
              }}
              viewport={{ once: true }}
              className="rounded-2xl border border-border-subtle bg-card transition hover:border-brand-blue/30"
            >
              <button
                type="button"
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left sm:px-6 sm:py-5"
              >
                <span className="text-sm font-semibold text-ink sm:text-base">
                  {item.question}
                </span>
                <motion.span
                  animate={{ rotate: isOpen ? 45 : 0 }}
                  transition={{ duration: 0.2 }}
                  className="shrink-0 text-ink-muted"
                >
                  <Plus className="h-5 w-5" aria-hidden="true" />
                </motion.span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25, ease: "easeInOut" }}
                    className="overflow-hidden"
                  >
                    <p className="px-5 pb-5 text-sm leading-relaxed text-ink-muted sm:px-6">
                      {item.answer}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
