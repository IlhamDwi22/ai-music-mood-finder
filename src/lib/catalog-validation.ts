import { z } from "zod";

export const CatalogStatusSchema = z.enum([
    "CANDIDATE",
    "NEEDS_REVIEW",
    "READY",
    "REJECTED",
]);

export type CatalogStatusType = z.infer<typeof CatalogStatusSchema>;

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Mengubah nilai kosong / "null" / "NaN" menjadi null asli.
 * GUARDRAIL: Nilai kosong TIDAK BOLEH pernah berubah menjadi 0!
 */
export function parseNullableNumber(value: unknown): number | null {
    if (value === null || value === undefined) return null;
    if (typeof value === "number") {
        return Number.isFinite(value) ? value : null;
    }
    const trimmed = String(value).trim();
    if (
        trimmed === "" ||
        trimmed.toLowerCase() === "null" ||
        trimmed.toLowerCase() === "nan" ||
        trimmed.toLowerCase() === "n/a" ||
        trimmed === "-"
    ) {
        return null;
    }
    const parsed = Number(trimmed.replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Membulatkan durationSeconds (mendukung angka detik seperti "214.7" atau format "3:35").
 */
export function roundDurationSeconds(value: unknown): number | null {
    if (value === null || value === undefined) return null;
    const trimmed = String(value).trim();
    if (!trimmed) return null;

    // Format mm:ss atau hh:mm:ss
    if (trimmed.includes(":")) {
        const parts = trimmed.split(":").map((part) => Number(part.trim()));
        if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
        if (parts.length === 2) {
            return Math.round(parts[0] * 60 + parts[1]);
        }
        if (parts.length === 3) {
            return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
        }
        return null;
    }

    const num = parseNullableNumber(trimmed);
    if (num === null || num <= 0) return null;
    return Math.round(num);
}

/**
 * Mengekstrak 4 digit releaseYear dari angka atau tanggal (mis. "2021-08-17" -> 2021).
 */
export function extractReleaseYear(value: unknown): number | null {
    if (value === null || value === undefined) return null;
    const trimmed = String(value).trim();
    if (!trimmed) return null;

    const match = trimmed.match(/\b(19\d{2}|20\d{2})\b/);
    if (!match) return null;

    const year = Number(match[1]);
    const maxYear = new Date().getFullYear() + 1;
    return year >= 1900 && year <= maxYear ? year : null;
}

/**
 * Mengekstrak ID video YouTube 11 karakter yang valid dari ID mentah atau URL.
 */
export function extractYoutubeVideoId(value: unknown): string | null {
    if (value === null || value === undefined) return null;
    const trimmed = String(value).trim();
    if (!trimmed) return null;

    if (YOUTUBE_ID_REGEX.test(trimmed)) return trimmed;

    try {
        const url = new URL(trimmed);
        const vParam = url.searchParams.get("v");
        if (vParam && YOUTUBE_ID_REGEX.test(vParam)) return vParam;

        const pathSegments = url.pathname.split("/").filter(Boolean);
        const lastSegment = pathSegments[pathSegments.length - 1];
        if (lastSegment && YOUTUBE_ID_REGEX.test(lastSegment)) return lastSegment;
    } catch {
        return null;
    }

    return null;
}

export function normalizeTagArray(value: unknown): string[] {
    if (Array.isArray(value)) {
        return Array.from(
            new Set(
                value
                    .map((item) => String(item).trim().toLowerCase())
                    .filter(Boolean)
            )
        );
    }
    if (typeof value !== "string") return [];
    return Array.from(
        new Set(
            value
                .split(/[,;|]/)
                .map((item) => item.trim().toLowerCase())
                .filter(Boolean)
        )
    );
}

export function parseBooleanStrict(value: unknown): boolean {
    if (typeof value === "boolean") return value;
    const normalized = String(value ?? "").trim().toLowerCase();
    return normalized === "true" || normalized === "1" || normalized === "yes";
}

/**
 * Skema baris CSV mentah sebelum dimasukkan ke tabel Song.
 */
export const RawCatalogRowSchema = z.object({
    sourceTrackId: z.string().trim().min(1).optional(),
    title: z.string().trim().min(1, { error: "Judul lagu wajib diisi" }),
    artist: z.string().trim().min(1, { error: "Nama artis wajib diisi" }),
    album: z.string().trim().optional().nullable(),
    durationSeconds: z.unknown().optional().transform(roundDurationSeconds),
    releaseYear: z.unknown().optional().transform(extractReleaseYear),

    // Fitur audio terverifikasi (nullable, tidak pernah difabrikasi)
    energy: z
        .unknown()
        .optional()
        .transform(parseNullableNumber)
        .refine((v) => v === null || (v >= 0 && v <= 1), {
            error: "energy harus di rentang 0..1",
        }),
    valence: z
        .unknown()
        .optional()
        .transform(parseNullableNumber)
        .refine((v) => v === null || (v >= 0 && v <= 1), {
            error: "valence harus di rentang 0..1",
        }),
    tempoBpm: z
        .unknown()
        .optional()
        .transform(parseNullableNumber)
        .refine((v) => v === null || (v > 0 && v <= 300), {
            error: "tempoBpm harus bernilai positif (1..300)",
        }),
    acousticness: z
        .unknown()
        .optional()
        .transform(parseNullableNumber)
        .refine((v) => v === null || (v >= 0 && v <= 1), {
            error: "acousticness harus di rentang 0..1",
        }),

    moodTags: z.unknown().optional().transform(normalizeTagArray),
    genreTags: z.unknown().optional().transform(normalizeTagArray),
    language: z.string().trim().min(1).optional().nullable(),

    // Data YouTube
    youtubeVideoId: z.unknown().optional().transform(extractYoutubeVideoId),
    youtubeUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
    youtubeVerified: z.unknown().optional().transform(parseBooleanStrict),

    // Provenance, lisensi, dan metode fitur
    sourceName: z
        .string()
        .trim()
        .min(1, { error: "sourceName wajib ada demi provenance" }),
    sourceUrl: z.string().trim().optional().nullable(),
    sourceLicense: z.string().trim().optional().nullable(),
    attribution: z.string().trim().optional().nullable(),
    featureMethod: z.string().trim().optional().nullable(),
    featureConfidence: z
        .unknown()
        .optional()
        .transform(parseNullableNumber)
        .refine((v) => v === null || (v >= 0 && v <= 1), {
            error: "featureConfidence harus di rentang 0..1",
        }),

    rawStatus: z.string().trim().optional().nullable(),
});

export type ParsedCatalogRow = z.infer<typeof RawCatalogRowSchema>;

/**
 * Menentukan CatalogStatus secara deterministik.
 * Meskipun CSV menuliskan "READY", status akan diturunkan ke NEEDS_REVIEW
 * apabila fitur numerik belum lengkap atau YouTube belum terverifikasi.
 */
export function resolveCatalogStatus(row: ParsedCatalogRow): CatalogStatusType {
    const requested = row.rawStatus?.toUpperCase();
    if (requested === "REJECTED") {
        return "REJECTED";
    }

    const hasAllAudioFeatures =
        row.energy !== null &&
        row.valence !== null &&
        row.tempoBpm !== null &&
        row.acousticness !== null;

    const hasVerifiedYoutube =
        row.youtubeVerified === true && row.youtubeVideoId !== null;

    const hasFeatureProvenance = Boolean(row.featureMethod && row.featureMethod.trim());

    if (hasAllAudioFeatures && hasVerifiedYoutube && hasFeatureProvenance) {
        return "READY";
    }

    if (
        requested === "NEEDS_REVIEW" ||
        requested === "READY" ||
        hasAllAudioFeatures ||
        hasVerifiedYoutube
    ) {
        return "NEEDS_REVIEW";
    }

    return "CANDIDATE";
}

/**
 * Skema ketat lagu eligible yang BOLEH masuk ke Recommendation Engine & GET /api/songs.
 */
export const EligibleSongSchema = z.object({
    id: z.string().min(1),
    sourceTrackId: z.string().nullable().optional(),
    title: z.string().min(1),
    artist: z.string().min(1),
    album: z.string().nullable().optional(),
    durationSeconds: z.number().int().positive().nullable().optional(),
    releaseYear: z.number().int().nullable().optional(),
    energy: z.number().min(0).max(1),
    valence: z.number().min(0).max(1),
    tempoBpm: z.number().positive(),
    acousticness: z.number().min(0).max(1),
    moodTags: z.array(z.string()),
    genreTags: z.array(z.string()),
    language: z.string().nullable().optional(),
    youtubeVideoId: z.string().regex(YOUTUBE_ID_REGEX),
    youtubeUrl: z.string().url(),
    youtubeVerified: z.literal(true),
    sourceName: z.string().min(1),
    sourceUrl: z.string().nullable().optional(),
    sourceLicense: z.string().nullable().optional(),
    attribution: z.string().nullable().optional(),
    featureMethod: z.string().nullable().optional(),
    featureConfidence: z.number().min(0).max(1).nullable().optional(),
    catalogStatus: z.literal("READY"),
});

export type EligibleSong = z.infer<typeof EligibleSongSchema>;