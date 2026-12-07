import { z } from "zod";
import type { MoodAnalysisResult, SafetyNoticePayload } from "@/types/mood";

export const MOOD_ANALYSIS_SCHEMA_VERSION = "1.0" as const;

export const MoodIntentSchema = z.enum(["ACCOMPANY", "TRANSFORM"]);

/**
 * Skema JSON mentah yang diminta langsung dari Google Gemini API (structured output).
 * Didesain kompatibel penuh dengan z.toJSONSchema() pada Zod v4.
 */
export const GeminiMoodRawSchema = z.object({
    currentEmotion: z
        .string()
        .trim()
        .min(2)
        .max(60)
        .describe("Emosi dominan pengguna saat ini dalam Bahasa Indonesia (mis. lelah, cemas, rindu, senang, hampa)"),
    targetState: z
        .string()
        .trim()
        .min(2)
        .max(80)
        .describe("Keadaan emosional yang ingin dicapai lewat musik (mis. tenang, fokus, semangat, tetap ditemani)"),
    intent: MoodIntentSchema.describe(
        "ACCOMPANY jika pengguna ingin ditemani/divalidasi sesuai mood saat ini; TRANSFORM jika ingin menggeser atau mengubah suasana hati"
    ),
    valenceCurrent: z
        .number()
        .min(-1)
        .max(1)
        .describe("Skala valensi emosi saat ini dari -1 (sangat kelam/negatif) sampai 1 (sangat hangat/positif)"),
    arousalCurrent: z
        .number()
        .min(-1)
        .max(1)
        .describe("Skala intensitas/energi emosi saat ini dari -1 (sangat lemah/lesu) sampai 1 (sangat tinggi/tegang/gebu)"),
    valenceTarget: z
        .number()
        .min(-1)
        .max(1)
        .describe("Skala valensi musik tujuan dari -1 (kelam/sendu) sampai 1 (hangat/cerah)"),
    arousalTarget: z
        .number()
        .min(-1)
        .max(1)
        .describe("Skala energi musik tujuan dari -1 (sangat pelan/tenang) sampai 1 (sangat energetik/cepat)"),
    moodTags: z
        .array(z.string().trim().min(2).max(30))
        .min(2)
        .max(4)
        .describe("2 sampai 4 label singkat suasana untuk ditampilkan sebagai badge di UI"),
    languageNotes: z
        .string()
        .trim()
        .max(160)
        .nullable()
        .describe("Catatan singkat bila teks memakai slang Indonesia, bahasa gaul, campuran ID-EN, atau bernada ambigu; isi null jika baku dan jelas"),
    riskFlag: z
        .boolean()
        .describe("true HANYA jika ada indikasi distres psikologis berat, keputusasaan ekstrem, atau niat menyakiti diri sendiri; selain itu false"),
});

export type GeminiMoodRawOutput = z.infer<typeof GeminiMoodRawSchema>;

/**
 * Versioned Zod Schema kanonik untuk aplikasi (sesuai kontrak MoodAnalysisResult).
 */
export const MoodAnalysisSchema = GeminiMoodRawSchema.extend({
    schemaVersion: z.literal(MOOD_ANALYSIS_SCHEMA_VERSION),
});

export function toVersionedMoodAnalysis(
    raw: GeminiMoodRawOutput
): MoodAnalysisResult {
    const normalizedTags = Array.from(
        new Set(raw.moodTags.map((tag) => tag.trim().toLowerCase()).filter(Boolean))
    ).slice(0, 4);

    // Pastikan jumlah moodTags tetap memenuhi rentang 2..4 setelah deduplikasi
    while (normalizedTags.length < 2) {
        normalizedTags.push(normalizedTags.length === 0 ? "reflektif" : "santai");
    }

    return MoodAnalysisSchema.parse({
        ...raw,
        schemaVersion: MOOD_ANALYSIS_SCHEMA_VERSION,
        moodTags: normalizedTags,
        languageNotes: raw.languageNotes?.trim() ? raw.languageNotes.trim() : null,
    });
}

/**
 * Pesan empatik non-medis untuk memenuhi kebutuhan FR-13 saat riskFlag === true.
 * GUARDRAIL: Tidak pernah mendiagnosis dan tidak menjanjikan musik sebagai terapi/solusi.
 */
export const SAFETY_NOTICE_FR13: SafetyNoticePayload = {
    triggered: true,
    title: "Kamu nggak harus menanggung semuanya sendirian.",
    message:
        "Dari ceritamu, rasanya beban yang sedang kamu hadapi saat ini terasa sangat berat. Aplikasi ini hanyalah teman pencari musik dan bukan pengganti dukungan profesional, tapi perasaanmu sangat berharga untuk didengarkan dengan aman.",
    supportNote:
        "Jika memungkinkan, coba hubungi orang terdekat yang kamu percaya, konselor kampus, psikolog, atau layanan dukungan krisis/kesehatan jiwa terdekat (seperti layanan konseling SEJIWA / puskesmas atau rumah sakit terdekat di kotamu).",
};

/**
 * Guardrail lapis pertama (deterministik) untuk sinyal krisis berat eksplisit.
 * Memastikan FR-13 tetap aktif 100% bahkan ketika Gemini API sedang gangguan atau timeout.
 */
const SEVERE_DISTRESS_PATTERNS: RegExp[] = [
    /\b(ingin|mau|pengen|pengin|niat)\s+(mati|bunuh\s*diri|mengakhiri\s*hidup|nyakitin\s*diri|melukai\s*diri)\b/i,
    /\b(bunuh\s*diri|suicide|self[\s-]?harm|cutting\s*diri|akhiri\s*hidup|nggak\s*kuat\s*hidup\s*lagi|gak\s*kuat\s*hidup\s*lagi|tidak\s*kuat\s*hidup\s*lagi)\b/i,
    /\b(lebih\s*baik\s*(aku|gue|gw|saya)\s*(mati|hilang|nggak\s*ada|gak\s*ada))\b/i,
    /\b(capek\s*hidup|lelah\s*hidup|pengen\s*hilang\s*dari\s*dunia)\b/i,
];

export function hasSevereDistressSignal(text: string): boolean {
    return SEVERE_DISTRESS_PATTERNS.some((pattern) => pattern.test(text));
}