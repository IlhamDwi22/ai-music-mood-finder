import { z } from "zod";

export const MOOD_INPUT_MIN_LENGTH = 1;
export const MOOD_INPUT_MAX_LENGTH = 500;
const RAW_PAYLOAD_HARD_CAP = 5000;

/**
 * Sanitasi dasar untuk teks perasaan bebas pengguna:
 * 1. Menormalisasi bentuk Unicode (NFC) agar panjang karakter konsisten.
 * 2. Menghapus karakter kontrol tak terlihat (null byte, zero-width space) yang sering dipakai bypass trim.
 * 3. Menghapus tag HTML/XML seperti <script>...</script> tanpa merusak emotikon seperti "<3".
 * 4. Merapikan spasi/tab berlebih dan membatasi baris baru beruntun maksimal 2.
 */
export function sanitizeMoodText(raw: string): string {
    return raw
        .normalize("NFC")
        // Hapus blok <script>...</script> atau <style>...</style> beserta isinya
        .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
        // Hapus tag HTML/XML tersisa (hanya yang diawali huruf, aman untuk "<3" atau "5 < 10")
        .replace(/<\/?[a-zA-Z][^>]*>/g, " ")
        // Hapus null byte & ASCII control characters kecuali newline (\n) dan tab (\t)
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        // Hapus karakter zero-width / invisible unicode
        .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, "")
        // Samakan format newline Windows (\r\n) ke \n
        .replace(/\r\n?/g, "\n")
        // Rapikan spasi/tab beruntun di dalam baris
        .replace(/[ \t]+/g, " ")
        // Hapus spasi tepat sebelum/sesudah newline
        .replace(/ *\n */g, "\n")
        // Batasi baris kosong berturut-turut maksimal 2
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

/**
 * Skema validasi string mood murni (bisa dipakai ulang di Frontend maupun Backend).
 * Menggunakan sintaks Zod v4.
 */
export const MoodTextSchema = z
    .string({ error: "Cerita perasaan harus berupa teks." })
    .max(RAW_PAYLOAD_HARD_CAP, {
        error: `Teks terlalu panjang. Maksimal ${MOOD_INPUT_MAX_LENGTH} karakter.`,
    })
    .transform((value) => sanitizeMoodText(value))
    .refine((value) => value.length >= MOOD_INPUT_MIN_LENGTH, {
        error: "Ceritakan sedikit perasaanmu dulu sebelum mencari musik.",
    })
    .refine((value) => value.length <= MOOD_INPUT_MAX_LENGTH, {
        error: `Cerita maksimal ${MOOD_INPUT_MAX_LENGTH} karakter ya.`,
    });

/**
 * Skema request body standar untuk endpoint input mood (mis. POST /api/mood/analyze).
 */
export const MoodInputSchema = z.object({
    text: MoodTextSchema,
});

export type ValidatedMoodInput = z.infer<typeof MoodInputSchema>;

/**
 * Helper praktis untuk parsing & sanitasi di Route Handler.
 * Melempar ZodError yang otomatis dipetakan menjadi HTTP 400 oleh handleApiError().
 */
export function parseMoodInput(payload: unknown): ValidatedMoodInput {
    return MoodInputSchema.parse(payload);
}